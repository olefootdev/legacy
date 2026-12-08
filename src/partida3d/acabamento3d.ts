/**
 * MOMENTOS 3D — Fase D (28/11): o acabamento de transmissão e a qualidade que se ajusta.
 *
 * Três níveis:
 *  - ALTO (desktop): render → brilho dos refletores (bloom em ½ resolução) → ACES/sRGB (OutputPass)
 *    → lente (vinheta + grão leve) → SMAA. Sombra 2048, resolução até 2×.
 *  - MÉDIO (celular bom; ponto de partida no celular): o mesmo com bloom em ¼ e FXAA no lugar do SMAA,
 *    resolução até 1,5×.
 *  - BAIXO: sem pós-processamento (desenho direto com o antialias nativo), resolução 1×, sombra 1024.
 *
 * O nível sobe NUNCA e desce sozinho: a cada janela de ~2 s de lance desenhado, a MEDIANA do tempo entre
 * quadros (picos isolados, como o 1º desenho de um corpo, não contam) é comparada com o piso do nível
 * (alto ≥ 50 fps, médio ≥ 28 fps). Abaixo dele, desce um degrau e espera 2,5 s pra medir de novo — quem
 * joga vê a imagem ficar um pouco mais simples, nunca o jogo travar. Intervalos > 600 ms (o 3D fica
 * parado entre um lance e outro) não entram na conta.
 *
 * DEV: `?qualidade=alto|medio|baixo` trava o nível (sem descer).
 */
import * as THREE from 'three';
import { EFEITOS } from './efeitos';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';

/** Etapa 6: quanto dura a rampa do foco em toda troca de plano (s). */
export const RAMPA_DO_FOCO_S = 0.55;

export type Nivel = 'alto' | 'medio' | 'baixo';
const ORDEM: Nivel[] = ['alto', 'medio', 'baixo'];
const PISO_FPS: Record<Nivel, number> = { alto: 50, medio: 28, baixo: 0 };
const RESOLUCAO: Record<Nivel, number> = { alto: 2, medio: 1.5, baixo: 1 };
/** Fração da tela em que o bloom é calculado (o UnrealBloomPass ainda divide por 2 no 1º nível). */
const BLOOM_RES: Record<Nivel, number> = { alto: 0.5, medio: 0.25, baixo: 0 };

/** Vinheta + grão: a "lente" da câmera de TV. Roda depois do OutputPass (já em sRGB). */
const LENTE = {
  uniforms: { tDiffuse: { value: null }, uVinheta: { value: 0.28 }, uGrao: { value: 0.022 }, uTempo: { value: 0 }, uAspecto: { value: 1 } },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uVinheta, uGrao, uTempo, uAspecto;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  vec2 d = (vUv - 0.5) * vec2(uAspecto, 1.0) / max(uAspecto, 1.0);
  float v = smoothstep(0.78, 0.22, length(d) * 1.12);
  c.rgb *= mix(1.0 - uVinheta, 1.0, v);
  float n = fract(sin(dot(vUv * 913.7 + fract(uTempo * 7.13), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  c.rgb += n * uGrao * (1.0 - 0.6 * dot(c.rgb, vec3(0.333)));
  gl_FragColor = c;
}`,
};

export class Acabamento3D {
  nivel: Nivel;
  /** O nível foi travado pela URL (dev): não desce. */
  private travado: boolean;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private lente: ShaderPass | null = null;
  private smaa: SMAAPass | null = null;
  private fxaa: ShaderPass | null = null;
  /** NOITE DE FINAL: profundidade de campo (só na hora da escolha do manager; desenha a cena de novo em profundidade). */
  private bokeh: BokehPass | null = null;
  /** Distância (m) de quem está em foco; null = sem desfoque. */
  foco: number | null = null;
  /** A distância de foco de verdade (corre até `foco` na rampa). */
  private focoSuave: number | null = null;
  private desfoque = 0;
  private w = 1;
  private h = 1;
  /** Janela de medida (ms entre quadros desenhados) e quando ela pode começar de novo. */
  private janela: number[] = [];
  private ultimo = 0;
  private medirDepois = 0;
  /** Quem quer saber da troca (o palco ajusta a sombra). */
  aoMudar: ((n: Nivel) => void) | null = null;
  /** Registro das trocas (dev/medida). */
  readonly trocas: { de: Nivel; para: Nivel; fps: number; em: number }[] = [];

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.Camera, celular: boolean) {
    const pedido = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('qualidade') : null;
    this.travado = pedido === 'alto' || pedido === 'medio' || pedido === 'baixo';
    this.nivel = this.travado ? (pedido as Nivel) : celular ? 'medio' : 'alto';
    this.medirDepois = performance.now() + 1500;
  }

  /** Monta (ou desmonta) a cadeia de passes do nível atual. */
  private montar(): void {
    const n = this.nivel;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, RESOLUCAO[n]));
    if (n === 'baixo') {
      this.composer?.dispose();
      this.composer = null; this.bloom = null; this.lente = null; this.smaa = null; this.fxaa = null; this.bokeh = null;
      return;
    }
    if (!this.composer) {
      const c = new EffectComposer(this.renderer);
      c.addPass(new RenderPass(this.scene, this.camera));
      this.bokeh = new BokehPass(this.scene, this.camera as THREE.PerspectiveCamera, { focus: 30, aperture: 0.0005, maxblur: 0.018 });
      this.bokeh.enabled = false;
      c.addPass(this.bokeh);
      // Só o que passa de 1,0 em luz linear brilha: a faixa de refletores, os brilhos dela, flashes e o LED.
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.38, 0.35, 1.0);
      const sz = this.bloom.setSize.bind(this.bloom);
      this.bloom.setSize = (w: number, h: number) => sz(Math.max(32, Math.round(w * BLOOM_RES[this.nivel] * 2)), Math.max(32, Math.round(h * BLOOM_RES[this.nivel] * 2)));
      this.bloom.enabled = EFEITOS;
      c.addPass(this.bloom);
      c.addPass(new OutputPass());
      this.lente = new ShaderPass(LENTE);
      if (!EFEITOS) this.lente.enabled = false;
      c.addPass(this.lente);
      this.smaa = new SMAAPass(1, 1);
      c.addPass(this.smaa);
      this.fxaa = new ShaderPass(FXAAShader);
      c.addPass(this.fxaa);
      this.composer = c;
    }
    this.smaa!.enabled = n === 'alto';
    this.fxaa!.enabled = n === 'medio';
  }

  private pronto = false;
  setSize(w: number, h: number): void {
    this.w = w; this.h = h;
    if (!this.pronto) { this.pronto = true; this.montar(); }
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      const pr = this.renderer.getPixelRatio();
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
      this.fxaa!.material.uniforms.resolution!.value.set(1 / (w * pr), 1 / (h * pr));
      this.lente!.material.uniforms.uAspecto!.value = w / h;
    }
  }

  /** Um alvo com o mesmo formato do que a cena é desenhada (pra compilar os shaders do pós antes do 1º lance). */
  get alvo(): THREE.WebGLRenderTarget | null { if (!this.pronto) this.setSize(this.w, this.h); return this.composer?.readBuffer ?? null; }

  /** `medir` = false no aquecimento (o 1º desenho de cada corpo não é o FPS do aparelho). */
  render(dt: number, medir = true): void {
    if (!this.pronto) this.setSize(this.w, this.h);
    if (this.composer) {
      this.lente!.material.uniforms.uTempo!.value += dt;
      // ETAPA 6 — A RAMPA DE FOCO: o desfoque entra e sai em 0,55 s, em rampa (não corta seco), e a distância de foco
      // também corre até a nova em 0,55 s (o foco "puxa" de um plano pro outro, como o foquista na TV).
      const alvoDoDesfoque = this.foco !== null ? 1 : 0;
      this.desfoque += Math.sign(alvoDoDesfoque - this.desfoque) * Math.min(Math.abs(alvoDoDesfoque - this.desfoque), dt / RAMPA_DO_FOCO_S);
      if (this.foco !== null) this.focoSuave = this.focoSuave === null ? this.foco : this.focoSuave + (this.foco - this.focoSuave) * Math.min(1, (dt * 3) / RAMPA_DO_FOCO_S);
      if (this.bokeh) {
        this.bokeh.enabled = EFEITOS && this.desfoque > 0.02;
        if (this.focoSuave !== null) (this.bokeh.uniforms as Record<string, THREE.IUniform>).focus!.value = this.focoSuave;
        (this.bokeh.uniforms as Record<string, THREE.IUniform>).maxblur!.value = 0.018 * this.desfoque;
      }
      this.composer.render(dt);
    } else this.renderer.render(this.scene, this.camera);
    if (medir) this.observar(); else this.ultimo = performance.now();
  }

  /** Mede o quadro desenhado e desce um nível se não couber. */
  private observar(): void {
    const agora = performance.now();
    const passo = agora - this.ultimo;
    this.ultimo = agora;
    if (this.travado || this.nivel === 'baixo' || agora < this.medirDepois) return;
    // > 600 ms = o 3D estava parado entre um lance e outro (um aparelho a 2 fps ainda conta e desce).
    if (passo <= 0 || passo > 600) return;
    this.janela.push(passo);
    if (this.janela.length < 90) return;
    const ord = [...this.janela].sort((a, b) => a - b);
    const fps = 1000 / ord[Math.floor(ord.length / 2)]!;
    this.janela = [];
    if (fps >= PISO_FPS[this.nivel]) return;
    const de = this.nivel;
    this.nivel = ORDEM[ORDEM.indexOf(de) + 1]!;
    this.trocas.push({ de, para: this.nivel, fps: Math.round(fps), em: Math.round(agora) });
    if (import.meta.env.DEV) console.info(`[acabamento3d] ${de} → ${this.nivel} (mediana ${fps.toFixed(1)} fps)`);
    this.montar();
    this.setSize(this.w, this.h);
    this.aoMudar?.(this.nivel);
    this.medirDepois = agora + 2500;
  }

  /** Força um nível (Lab3d / dev). */
  definir(n: Nivel): void {
    this.nivel = n;
    this.montar();
    this.setSize(this.w, this.h);
    this.aoMudar?.(n);
  }

  dispose(): void { this.composer?.dispose(); }
}
