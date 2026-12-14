/**
 * MOMENTOS 3D — Fase 0: o palco 3D (prova no celular).
 *
 * Desenha o MESMO `QuadroDoPalco` que o palco 2D (PixiJS) desenha: 22 posições
 * + bola, em metros (x 0–105, z 0–68). Nunca decide nada — só troca o desenho.
 * Ver docs/PARTIDA-3D-PLANO.md.
 *
 * Fase 1A: os jogadores são corpos articulados instanciados (atletas3d.ts);
 * estádio de verdade em estadio3d.ts (Fase 2).
 */
import * as THREE from 'three';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import { Atletas3D, type CoresDoTime } from './atletas3d';
import { Mixamo3D } from './mixamo3d';
import { Estadio3D } from './estadio3d';
import { Diretor3D, type ModoCamera } from './diretor3d';
import { Leitura3D, type LeituraNoQuadro } from './leitura3d';
import { Bola3D, Redes3D } from './bola3d';
import { Cartao3D } from './cartao3d';
import { Acabamento3D, type Nivel } from './acabamento3d';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { criarGrama, texturaDasLinhas, type Grama } from './grama3d';
import { Clima3D, type Clima } from './clima3d';
import { Festa3D } from './festa3d';
import type { Pose } from './diretor3d';

export type { ModoCamera, Clima };

const C = 105;
const L = 68;
/** Metros do campo → mundo 3D (centro do campo na origem, y pra cima). */
const mx = (x: number) => x - C / 2;
const mz = (z: number) => z - L / 2;
/** Meia largura (m) da caixa de sombra do refletor — cobre o lance, não o campo. */
const SOMBRA_R = 16;

export type { CoresDoTime };

export interface Medidas { fps: number; p10: number; drawCalls: number; triangulos: number; pixelRatio: number; nivel?: Nivel }
/** S6 (Match Director 2.0): o resumo de um momento 3D — o que o aparelho aguentou do começo ao fim do lance. */
export interface ResumoDoMomento { quadros: number; p50ms: number; p95ms: number; fps: number; nivel: Nivel; desceu: number; pixelRatio: number; largura: number; altura: number }

export class Palco3D {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.5, 600);
  private atletas: Atletas3D;
  readonly estadio: Estadio3D;
  /** Corpos com movimento captado pros mais perto da bola (null = desligado). */
  readonly mixamo: Mixamo3D | null;
  /** Os corpos de atleta já carregaram e aqueceram (ou não vão carregar: aí vale o corpo leve). Antes disso o lance fica no 2D. */
  prontoPraCena = false;
  /** Bola com gomos, giro, quique e rastro; redes que estufam (bola3d.ts). */
  private bola!: Bola3D;
  private cartao!: Cartao3D;
  private redes!: Redes3D;
  private leitura!: Leitura3D;
  /** O que a cabine mostra por cima do gramado (null = nada). Quem monta o quadro é a partida (naPartida.ts). */
  leituraDoQuadro: LeituraNoQuadro | null = null;
  /** O diretor de TV: plano de câmera, replay, câmera lenta, congelamento (diretor3d.ts). */
  readonly diretor = new Diretor3D();
  get modo(): ModoCamera { return this.diretor.modo; }
  set modo(m: ModoCamera) { this.diretor.modo = m; }
  /** Bloom, lente, SMAA/FXAA e o nível que se ajusta ao aparelho (acabamento3d.ts). */
  readonly acabamento: Acabamento3D;
  private quadros: number[] = [];
  private ultimo = performance.now();
  /** NOITE DE FINAL: céu e tempo (noite/entardecer/chuva), a grama de estádio e a festa (papel, fumaça, fogos). */
  clima!: Clima3D;
  readonly festa: Festa3D;
  private grama: Grama | null = null;
  private festaAntes: 'home' | 'away' | null = null;

  constructor(private host: HTMLElement, private cores: { home: CoresDoTime; away: CoresDoTime }, animados = 10) {
    // Tela OPACA (12/12): o three sempre pede tela com transparência, e a borda do cabelo e da torcida (alpha-to-coverage)
    // saía com alpha < 1 — o campo 2D, que fica embaixo, vazava em pontinhos verdes e brancos.
    const tela = document.createElement('canvas');
    const contexto = tela.getContext('webgl2', { alpha: false, antialias: true, depth: true, stencil: false, powerPreference: 'high-performance' });
    this.renderer = new THREE.WebGLRenderer({ canvas: tela, ...(contexto ? { context: contexto } : {}), antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';

    this.scene.background = new THREE.Color(0x0a0d14);
    this.scene.fog = new THREE.Fog(0x0a0d14, 160, 420);
    this.montarLuz();
    this.acabamento = new Acabamento3D(this.renderer, this.scene, this.camera, this.celular);
    this.acabamento.aoMudar = (n) => this.sombraDoNivel(n);

    this.montarCampo();
    this.montarGols();
    this.estadio = new Estadio3D(this.scene, { cores });
    // (o estádio pinta o céu de noite; o clima entra por cima e manda daqui pra frente)
    this.clima = new Clima3D({ scene: this.scene, renderer: this.renderer, refletor: this.refletor, dirRefletor: this.dirRefletor, contra: this.contra, hemi: this.hemi, grama: this.grama?.chuva ?? { value: 0 } });
    this.festa = new Festa3D(this.scene, cores);
    this.atletas = new Atletas3D(this.scene, cores);
    this.mixamo = animados > 0 ? new Mixamo3D(this.scene, cores, animados, !(import.meta.env.DEV && window.location.search.includes('xbot=1'))) : null;
    if (this.mixamo) this.mixamo.olho = { camera: this.camera, alturaPx: () => this.renderer.domElement.height };
    this.mixamo?.carregar()
      .then(async () => {
        // Compila os shaders do uniforme e desenha cada corpo uma vez (camada ainda escondida),
        // um por quadro — não na entrada do primeiro lance, e sem travar a partida 2D.
        const t0 = performance.now();
        const dev = (o: string) => { if (import.meta.env.DEV) console.info(`[palco3d] aquecimento: ${o} em ${Math.round(performance.now() - t0)} ms`); };
        const { corpos, esconder } = this.mixamo!.preaquecer();
        dev('vestidos');
        try {
          await this.renderer.compileAsync(this.scene, this.camera);
          // Os mesmos materiais desenhados no alvo do pós-processamento são outro programa (sem ACES/sRGB):
          // compila os dois — o nível pode descer pro desenho direto no meio da partida sem engasgar.
          const alvo = this.acabamento.alvo;
          if (alvo) {
            const antes = this.renderer.getRenderTarget();
            this.renderer.setRenderTarget(alvo);
            await this.renderer.compileAsync(this.scene, this.camera);
            this.renderer.setRenderTarget(antes);
          }
          dev('shaders compilados');
          for (const c of corpos) c.visible = false;
          for (const c of corpos) {
            c.visible = true;
            const tr = performance.now();
            this.acabamento.render(0, false);
            if (import.meta.env.DEV) console.info(`[palco3d] aquecimento: 1º desenho de um corpo ${Math.round(performance.now() - tr)} ms`);
            c.visible = false;
            // Um corpo a cada ~¼ s: o custo do primeiro desenho fica espalhado, não num tranco só.
            await new Promise((r) => setTimeout(r, 250));
          }
        } finally { esconder(); }
        // As medidas dos clipes (passada, viradas) também saem agora, em fatias de ~6 ms: no meio da partida travavam.
        const medidas = this.mixamo!.medidasPendentes();
        const tm = performance.now();
        while (medidas.length) {
          const ini = performance.now();
          while (medidas.length && performance.now() - ini < 6) medidas.shift()!();
          await new Promise((r) => setTimeout(r, 0));
        }
        dev(`clipes medidos (${Math.round(performance.now() - tm)} ms)`);
        this.prontoPraCena = true;
        if (import.meta.env.DEV) console.info('[palco3d] corpos prontos e aquecidos em', Math.round(performance.now()), 'ms', this.mixamo!.portes.join(','));
      })
      .catch((e) => { this.prontoPraCena = true; console.warn('[palco3d] mixamo não carregou — segue com o corpo leve', e); });
    if (!this.mixamo) this.prontoPraCena = true;

    this.bola = new Bola3D(this.scene);
    this.cartao = new Cartao3D(this.scene);
    this.leitura = new Leitura3D(this.scene);

    this.redimensionar();
    if (import.meta.env.DEV) (window as unknown as { __palco3d?: unknown }).__palco3d = { THREE, scene: this.scene, camera: this.camera, palco: this };
  }

  /**
   * LUZ DE ESTÁDIO (noite). Quatro torres de refletor nos cantos:
   *  - o refletor principal (canto de cima à esquerda) faz SOMBRA DE VERDADE — só dos corpos
   *    animados e da bola, numa caixa de 2·SOMBRA_R m que segue a câmera (mapa pequeno = barato);
   *  - o canto oposto entra fraco e frio, contornando o jogador (o "recorte" da TV à noite);
   *  - céu/gramado baixos e um ambiente de reflexo suave (pele e tecido deixam de parecer plástico);
   *  - as outras 3 torres viram as sombras em X no gramado (atletas3d.ts), sem custo de luz.
   * Sem SSAO: no celular custa mais que o lance inteiro. A "oclusão" é a sombra de contato no pé.
   */
  private refletor!: THREE.DirectionalLight;
  private contra!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  /** De onde vem o refletor principal (unitário, apontando pra luz). */
  private dirRefletor = new THREE.Vector3(-0.42, 1, -0.3).normalize();
  private texelSombra = 1;
  readonly celular = Math.min(window.innerWidth, window.innerHeight) < 600 || /Android|iPhone|iPad/i.test(navigator.userAgent);

  /** No nível baixo a sombra cai pra 1024 (na partida o nível só desce; o laboratório pode subir de novo). */
  private sombraDoNivel(n: Nivel): void {
    const tam = n === 'baixo' || this.celular ? 1024 : 2048;
    if (this.refletor.shadow.mapSize.x === tam) return;
    this.refletor.shadow.mapSize.set(tam, tam);
    this.refletor.shadow.map?.dispose();
    (this.refletor.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
    this.texelSombra = (2 * SOMBRA_R) / tam;
    this.refletor.shadow.needsUpdate = true;
  }

  private montarLuz(): void {
    const r = this.renderer;
    // DEV: ?semsombra=1 desliga a sombra real (comparar quadros com e sem).
    const comSombra = !(import.meta.env.DEV && window.location.search.includes('semsombra=1'));
    r.shadowMap.enabled = comSombra;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    const tam = this.celular ? 1024 : 2048;

    const ref = new THREE.DirectionalLight(0xfff1dc, 1.95);
    ref.castShadow = comSombra;
    ref.shadow.mapSize.set(tam, tam);
    const sc = ref.shadow.camera;
    sc.left = -SOMBRA_R; sc.right = SOMBRA_R; sc.top = SOMBRA_R; sc.bottom = -SOMBRA_R;
    sc.near = 5; sc.far = 160;
    ref.shadow.bias = -0.0005;
    ref.shadow.normalBias = 0.025;
    this.texelSombra = (2 * SOMBRA_R) / tam;
    // A sombra é redesenhada a cada 2 quadros (os corpos animados entram duas vezes no
    // desenho quando ela atualiza): a 30 Hz não se nota, e o custo cai pela metade.
    ref.shadow.autoUpdate = false;
    ref.shadow.needsUpdate = true;
    this.scene.add(ref, ref.target);
    this.refletor = ref;

    // Canto oposto: contorno frio, sem sombra.
    const contra = new THREE.DirectionalLight(0xc9d8ff, 0.75);
    contra.position.set(45, 70, 32);
    this.scene.add(contra);
    this.contra = contra;
    // Céu de noite / gramado: só o preenchimento (era 1,25 — lavava o volume do corpo).
    this.hemi = new THREE.HemisphereLight(0xb9ccf0, 0x2c3a24, 0.55);
    this.scene.add(this.hemi);
    // LUZ DE RETRATO (close de rosto da cerimônia): chave quente do lado da câmera + recorte frio por trás. Desligadas
    // (intensidade 0) fora do close; sem sombra.
    this.chave = new THREE.DirectionalLight(0xffe2c4, 0);
    this.recorte = new THREE.DirectionalLight(0xcfe0ff, 0);
    this.scene.add(this.chave, this.chave.target, this.recorte, this.recorte.target);
    // Reflexo suave (ambiente neutro pré-filtrado uma vez).
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.32;
    pm.dispose();
  }

  /** A caixa da sombra segue o ponto que a câmera olha, presa à grade do mapa (sem tremer). */
  private quadroDaSombra = 0;
  private seguirSombra(alvo: THREE.Vector3): void {
    if ((this.quadroDaSombra++ & 1) === 1) return;
    this.refletor.shadow.needsUpdate = true;
    const t = this.texelSombra;
    const cx = Math.round(alvo.x / t) * t, cz = Math.round(alvo.z / t) * t;
    this.refletor.target.position.set(cx, 0, cz);
    this.refletor.position.set(cx + this.dirRefletor.x * 80, this.dirRefletor.y * 80, cz + this.dirRefletor.z * 80);
  }

  /** Grama listrada + linhas do campo numa textura só (1 draw call). */
  private montarCampo(): void {
    // NOITE DE FINAL: grama de estádio (grama3d.ts). DEV `?grama=antiga` volta a textura listrada com Lambert.
    if (!(import.meta.env.DEV && window.location.search.includes('grama=antiga'))) {
      this.grama = criarGrama(texturaDasLinhas());
      const campo = new THREE.Mesh(new THREE.PlaneGeometry(C + 10, L + 10), this.grama.material);
      campo.rotation.x = -Math.PI / 2;
      campo.receiveShadow = true;
      this.scene.add(campo);
      const pista = new THREE.Mesh(new THREE.PlaneGeometry(C + 60, L + 60), new THREE.MeshLambertMaterial({ color: 0x1d2a1c }));
      pista.rotation.x = -Math.PI / 2;
      pista.position.y = -0.02;
      this.scene.add(pista);
      return;
    }
    const cv = document.createElement('canvas');
    const esc = 10; // px por metro
    cv.width = (C + 10) * esc;
    cv.height = (L + 10) * esc;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#2f7a35';
    g.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 14; i++) {
      if (i % 2) continue;
      g.fillStyle = '#358a3c';
      g.fillRect(5 * esc + (i * C * esc) / 14, 0, (C * esc) / 14, cv.height);
    }
    const P = (x: number, z: number): [number, number] => [(x + 5) * esc, (z + 5) * esc];
    g.strokeStyle = 'rgba(255,255,255,0.92)';
    g.lineWidth = 0.12 * esc;
    const ret = (x0: number, z0: number, x1: number, z1: number) => { const [a, b] = P(x0, z0); const [c, d] = P(x1, z1); g.strokeRect(a, b, c - a, d - b); };
    ret(0, 0, C, L);
    g.beginPath(); g.moveTo(...P(C / 2, 0)); g.lineTo(...P(C / 2, L)); g.stroke();
    g.beginPath(); g.arc(...P(C / 2, L / 2), 9.15 * esc, 0, Math.PI * 2); g.stroke();
    for (const lado of [0, 1]) {
      const x0 = lado ? C - 16.5 : 0, x1 = lado ? C : 16.5;
      ret(x0, L / 2 - 20.16, x1, L / 2 + 20.16);
      ret(lado ? C - 5.5 : 0, L / 2 - 9.16, lado ? C : 5.5, L / 2 + 9.16);
      const px = lado ? C - 11 : 11;
      g.beginPath(); g.arc(...P(px, L / 2), 0.3 * esc, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
      g.beginPath();
      const ini = lado ? Math.PI - 0.93 : -0.93;
      g.arc(...P(px, L / 2), 9.15 * esc, ini, ini + 1.86);
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const campo = new THREE.Mesh(new THREE.PlaneGeometry(C + 10, L + 10), new THREE.MeshLambertMaterial({ map: tex }));
    campo.rotation.x = -Math.PI / 2;
    campo.receiveShadow = true;
    this.scene.add(campo);
    // Entorno (pista escura até a arquibancada).
    const pista = new THREE.Mesh(new THREE.PlaneGeometry(C + 60, L + 60), new THREE.MeshLambertMaterial({ color: 0x1d2a1c }));
    pista.rotation.x = -Math.PI / 2;
    pista.position.y = -0.02;
    this.scene.add(pista);
  }

  private montarGols(): void {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    for (const lado of [0, 1]) {
      const g = new THREE.Group();
      const poste = new THREE.CylinderGeometry(0.07, 0.07, 2.44, 8);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(poste, mat); p.position.set(0, 1.22, s * 3.66); g.add(p); }
      const trave = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 7.32, 8), mat);
      trave.rotation.x = Math.PI / 2;
      trave.position.set(0, 2.44, 0);
      g.add(trave);
      g.position.set(lado ? mx(C) : mx(0), 0, 0);
      this.scene.add(g);
    }
    this.redes = new Redes3D(this.scene);
  }

  /**
   * Um quadro do coreógrafo → cena 3D. `dt` em segundos reais; `tJogo` = relógio do
   * coreógrafo (o diretor grava por ele pra reprisar). Quem roda o coreógrafo
   * multiplica o tempo do jogo por `diretor.escala()`.
   */
  desenhar(vivo: QuadroDoPalco, dt: number, tJogo = 0, dtImagem?: number): void {
    const q = this.diretor.quadro(vivo, tJogo, dt);
    // Na partida o 2D manda no tempo: a animação anda no passo do jogo (câmera lenta, congelado).
    const dtImg = dtImagem ?? dt * this.diretor.escalaDaImagem();
    // A LUZ respira com a tensão: o estádio escurece um nada na calma e acende no perigo.
    this.renderer.toneMappingExposure += (this.clima.exposicao * (0.93 + 0.115 * (this.diretor.tensao / 100)) - this.renderer.toneMappingExposure) * Math.min(1, dt * 2);
    this.estadio.atualizar(dt, vivo, this.diretor.tensao);
    // NOITE DE FINAL: o gol acende a festa (papel, fumaça, sinalizador, fogos) — uma vez por gol.
    const festa = vivo.festa?.lado ?? null;
    if (festa && festa !== this.festaAntes) this.festa.gol(festa);
    this.festaAntes = festa;
    this.festa.atualizar(dt);
    if (this.mixamo) this.mixamo.chuva = this.clima.atual === 'chuva' ? 1 : 0;
    this.mixamo?.atualizar(q, dtImg, this.diretor.emFoco);
    this.atletas.soSombra = !!this.mixamo?.leve;
    this.atletas.atualizar(q, dtImg, this.mixamo?.animados);
    this.bola.atualizar(q, dtImg);
    this.bola.segurar(this.mixamo?.bolaPresa ?? null);
    this.bola.mostrar(true);
    this.cartao.atualizar(q);
    this.redes.atualizar(q, dtImg, this.bola.velocidade);
    this.leitura.atualizar(this.leituraDoQuadro, dt);
    const p = this.diretor.pose(q, dt);
    this.camera.position.copy(p.pos);
    this.camera.fov = p.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(p.olhar);
    if (p.rolo) this.camera.rotateZ(p.rolo);
    this.seguirSombra(p.olhar);
    this.clima.atualizar(dt, this.camera);
    // NOITE DE FINAL: na hora da escolha do manager o fundo desfoca (o foco fica em quem decide).
    this.acabamento.foco = this.diretor.emDecisao() ? this.camera.position.distanceTo(this.vFoco.set(this.diretor.emFoco.x, 1.2, this.diretor.emFoco.z)) : null;
    this.acabamento.render(dt);
    this.medir();
  }
  private vFoco = new THREE.Vector3();

  /**
   * NOITE DE FINAL — CÂMERA LIVRE (cerimônia, cerimonia3d.ts): desenha um quadro com a câmera de um roteiro, sem o
   * diretor de TV. `bola` = false esconde a bola. `foco` = pra onde a câmera olha (os corpos animados vão pra lá).
   */
  private chave: THREE.DirectionalLight;
  private recorte: THREE.DirectionalLight;
  desenharLivre(q: QuadroDoPalco, pose: Pose, dt: number, o: { bola: boolean; nevoa?: number }): void {
    this.renderer.toneMappingExposure += (this.clima.exposicao * 0.98 - this.renderer.toneMappingExposure) * Math.min(1, dt * 2);
    this.estadio.atualizar(dt, q, 25);
    this.festa.atualizar(dt);
    this.clima.abrir(o.nevoa ?? 0);
    this.mixamo?.atualizar(q, dt, { id: null, x: pose.olhar.x, z: pose.olhar.z });
    this.atletas.soSombra = !!this.mixamo?.leve;
    this.atletas.atualizar(q, dt, this.mixamo?.animados);
    this.bola.atualizar(q, dt);
    this.bola.segurar(this.mixamo?.bolaPresa ?? null);
    this.bola.mostrar(o.bola);
    this.redes.atualizar(q, dt, 0);
    this.camera.position.copy(pose.pos);
    this.camera.fov = pose.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(pose.olhar);
    if (pose.rolo) this.camera.rotateZ(pose.rolo);
    this.seguirSombra(pose.olhar);
    this.clima.atualizar(dt, this.camera);
    // retrato: a chave vem de cima e da esquerda da câmera; o recorte vem de trás do rosto, do lado oposto
    const ret = pose.retrato ?? 0;
    this.chave.intensity = 2.2 * ret;
    this.recorte.intensity = 3.2 * ret;
    if (ret > 0) {
      const frente = new THREE.Vector3().subVectors(pose.pos, pose.olhar).setY(0).normalize();
      const lado = new THREE.Vector3(frente.z, 0, -frente.x);
      this.chave.target.position.copy(pose.olhar);
      this.chave.position.copy(pose.olhar).addScaledVector(frente, 3).addScaledVector(lado, 2.6).add(new THREE.Vector3(0, 2.4, 0));
      this.recorte.target.position.copy(pose.olhar);
      this.recorte.position.copy(pose.olhar).addScaledVector(frente, -3).addScaledVector(lado, -2.2).add(new THREE.Vector3(0, 2.2, 0));
    }
    this.acabamento.foco = pose.foco ?? null;
    this.acabamento.render(dt);
    this.medir();
  }

  /** S6: tempos de quadro do momento em curso (null = fora de um momento). */
  private momento: number[] | null = null;
  private trocasAntes = 0;
  iniciarMomento(): void { this.momento = []; this.trocasAntes = this.acabamento.trocas.length; }
  /** Fecha o momento e devolve o resumo (P50/P95 do tempo de quadro, nível, quantas vezes a qualidade desceu). */
  fimDoMomento(): ResumoDoMomento | null {
    const m = this.momento;
    this.momento = null;
    if (!m || m.length < 10) return null;
    const ord = [...m].sort((a, b) => a - b);
    const p50 = ord[Math.floor(ord.length * 0.5)]!, p95 = ord[Math.min(ord.length - 1, Math.floor(ord.length * 0.95))]!;
    return {
      quadros: m.length, p50ms: +p50.toFixed(1), p95ms: +p95.toFixed(1), fps: +(1000 / p50).toFixed(1), nivel: this.acabamento.nivel,
      desceu: this.acabamento.trocas.length - this.trocasAntes, pixelRatio: this.renderer.getPixelRatio(),
      largura: this.host.clientWidth, altura: this.host.clientHeight,
    };
  }
  /** O P95 do momento em curso (o painel de medida mostra ao vivo). */
  get p95DoMomento(): number {
    const m = this.momento;
    if (!m || m.length < 10) return 0;
    const ord = [...m].sort((a, b) => a - b);
    return ord[Math.min(ord.length - 1, Math.floor(ord.length * 0.95))]!;
  }

  private medir(): void {
    const agora = performance.now();
    // (o 3D parado entre um lance e outro não é quadro lento)
    if (this.momento && agora - this.ultimo > 0 && agora - this.ultimo < 600) this.momento.push(agora - this.ultimo);
    this.quadros.push(agora - this.ultimo);
    this.ultimo = agora;
    if (this.quadros.length > 600) this.quadros.shift();
  }

  medidas(): Medidas {
    if (this.quadros.length < 10) return { fps: 0, p10: 0, drawCalls: 0, triangulos: 0, pixelRatio: this.renderer.getPixelRatio(), nivel: this.acabamento.nivel };
    const ult = this.quadros.slice(-60);
    const media = ult.reduce((s, v) => s + v, 0) / Math.max(1, ult.length);
    const ord = [...this.quadros].sort((a, b) => b - a);
    const p10ms = ord[Math.floor(ord.length * 0.1)] ?? media;
    const info = this.renderer.info.render;
    return { fps: 1000 / media, p10: 1000 / p10ms, drawCalls: info.calls, triangulos: info.triangles, pixelRatio: this.renderer.getPixelRatio(), nivel: this.acabamento.nivel };
  }

  private vTela = new THREE.Vector3();
  /** Onde um ponto do campo (m) cai na camada (px). null = fora do quadro. */
  naTela(x: number, h: number, z: number, prender = false): { x: number; y: number } | null {
    this.vTela.set(mx(x), h, mz(z)).project(this.camera);
    // (preso: o ponto fora do quadro encosta na borda — a opção da decisão não pode sumir)
    if (prender && this.vTela.z <= 1) { this.vTela.x = THREE.MathUtils.clamp(this.vTela.x, -1, 1); this.vTela.y = THREE.MathUtils.clamp(this.vTela.y, -0.9, 1); }
    if (this.vTela.z > 1 || Math.abs(this.vTela.x) > 1.02 || Math.abs(this.vTela.y) > 1.02) return null;
    return { x: ((this.vTela.x + 1) / 2) * this.tela.w, y: ((1 - this.vTela.y) / 2) * this.tela.h };
  }
  /** Tamanho da tela guardado no `redimensionar` (o ResizeObserver chama). PERFORMANCE (14/12): ler `clientWidth` a cada
   *  etiqueta, logo depois de mexer no estilo da anterior, forçava o navegador a refazer o layout da página inteira (até 77 ms). */
  tela = { w: 1, h: 1 };

  definirPixelRatio(pr: number): void {
    this.renderer.setPixelRatio(pr);
    this.redimensionar();
  }

  /** O palco muda de lugar na página (foi montado antes do campo abrir, fora da tela, pra carregar adiantado). */
  mudarDeCasa(host: HTMLElement): void {
    this.host = host;
    host.appendChild(this.renderer.domElement);
    this.redimensionar();
  }

  redimensionar(): void {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.tela = { w, h };
    this.acabamento.setSize(w, h);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  destruir(): void {
    this.acabamento.dispose();
    this.renderer.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose?.();
    });
    this.renderer.domElement.remove();
  }
}
