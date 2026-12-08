/**
 * TORCIDA VIVA (Fase C do relatório "Partida 3D Vendável").
 *
 * Cada torcedor é um quadrado instanciado virado pra câmera, que mostra um QUADRO de um atlas
 * pintado em código (8 poses: sentado, em pé, palmas ×2, braços pra cima ×2, mãos na cabeça,
 * cachecol esticado). O atlas guarda luz (R), máscara (G: camisa / pele / escuro) e recorte (A);
 * a cor da camisa, a pele, a altura e a pose saem por instância no shader → 1 draw call pra ~9 mil.
 *
 * O HUMOR vem do quadro da partida (só leitura, nada volta pro coreógrafo):
 *   calma · tensão (ataque perigoso: levanta) · "uuuh" (bola perto da trave: mãos na cabeça)
 *   · festa (gol: pula, braços pra cima, cachecol) · lamento (quem sofreu senta / mãos na cabeça)
 *   · ola (time ganhando por 2+ e jogo calmo).
 * Cada um muda com um atraso próprio (até 0,7 s), então a arquibancada "se levanta" em onda, não de uma vez.
 *
 * Mais 2 draw calls: flashes de celular (Points; pênalti e gol acendem) e bandeiras que tremulam no shader.
 */
import * as THREE from 'three';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';

const C = 105;
const L = 68;

/** Poses do atlas (a ordem é o índice do quadro). */
const P = { sentado: 0, empe: 1, palmasA: 2, palmasB: 3, bracosA: 4, bracosB: 5, cabeca: 6, cachecol: 7 } as const;
const QUADROS = 8;
/** Uma célula: 0,8 m × 2,4 m (160 px/m). */
const CEL_W = 128, CEL_H = 384, PXM = 160;
const LARG = CEL_W / PXM, ALT = CEL_H / PXM;

/** Humores (o shader escolhe a pose por eles). */
export const HUMOR = { calma: 0, tensao: 1, uuuh: 2, festa: 3, lamento: 4 } as const;
type Humor = (typeof HUMOR)[keyof typeof HUMOR];

type Pt = [number, number];
interface Pose { sentado: boolean; maos: [Pt, Pt]; cotovelos: [Pt, Pt]; cachecol?: boolean }

function poses(): Pose[] {
  const em = (sentado: boolean, e: [Pt, Pt], m: [Pt, Pt], cachecol = false): Pose => ({ sentado, cotovelos: e, maos: m, cachecol });
  return [
    em(true, [[-0.24, 1.15], [0.24, 1.15]], [[-0.16, 0.92], [0.16, 0.92]]),
    em(false, [[-0.25, 1.15], [0.25, 1.15]], [[-0.24, 0.88], [0.24, 0.88]]),
    em(false, [[-0.27, 1.17], [0.27, 1.17]], [[-0.02, 1.3], [0.02, 1.3]]),
    em(false, [[-0.28, 1.17], [0.28, 1.17]], [[-0.15, 1.32], [0.15, 1.32]]),
    em(false, [[-0.33, 1.72], [0.33, 1.72]], [[-0.4, 2.02], [0.4, 2.02]]),
    em(false, [[-0.22, 1.78], [0.22, 1.78]], [[-0.14, 2.14], [0.14, 2.14]]),
    em(false, [[-0.34, 1.6], [0.34, 1.6]], [[-0.09, 1.7], [0.09, 1.7]]),
    em(false, [[-0.32, 1.7], [0.32, 1.7]], [[-0.34, 1.98], [0.34, 1.98]], true),
  ];
}

/**
 * O atlas: R = luz, G = máscara (255 camisa, 128 pele, 0 calça/cabelo), A = recorte.
 * Desenhado uma vez no carregamento (~1 ms), sem arquivo.
 */
function atlas(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = CEL_W * QUADROS; cv.height = CEL_H;
  const g = cv.getContext('2d')!;
  const cor = (luz: number, mascara: number) => `rgb(${Math.round(luz * 255)},${mascara},0)`;
  poses().forEach((p, i) => {
    const ox = i * CEL_W + CEL_W / 2;
    const X = (m: number) => ox + m * PXM, Y = (m: number) => CEL_H - m * PXM;
    const d = p.sentado ? 0.42 : 0; // sentado: tudo desce
    const y = (m: number) => Y(m - d);
    // Pernas/calça (escuro). Sentado: só o começo das coxas (a fileira da frente esconde o resto).
    g.fillStyle = cor(0.55, 0);
    if (p.sentado) g.fillRect(X(-0.19), y(0.95), 0.38 * PXM, 0.25 * PXM);
    else { g.fillRect(X(-0.19), Y(0.9), 0.17 * PXM, 0.9 * PXM); g.fillRect(X(0.02), Y(0.9), 0.17 * PXM, 0.9 * PXM); }
    // Tronco (camisa) com luz de cima.
    const gr = g.createLinearGradient(0, y(1.46), 0, y(0.86));
    gr.addColorStop(0, cor(0.95, 255)); gr.addColorStop(1, cor(0.62, 255));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(X(-0.21), y(1.44)); g.lineTo(X(0.21), y(1.44)); g.lineTo(X(0.18), y(0.86)); g.lineTo(X(-0.18), y(0.86)); g.closePath();
    g.fill();
    // Braços: braço (manga, camisa) e antebraço (pele).
    g.lineCap = 'round';
    for (const s of [0, 1] as const) {
      const om: Pt = [s ? 0.19 : -0.19, 1.4];
      const e = p.cotovelos[s]!, m = p.maos[s]!;
      g.strokeStyle = cor(0.8, 255); g.lineWidth = 0.1 * PXM;
      g.beginPath(); g.moveTo(X(om[0]), y(om[1])); g.lineTo(X(e[0]), y(e[1])); g.stroke();
      g.strokeStyle = cor(0.85, 128); g.lineWidth = 0.08 * PXM;
      g.beginPath(); g.moveTo(X(e[0]), y(e[1])); g.lineTo(X(m[0]), y(m[1])); g.stroke();
      g.fillStyle = cor(0.9, 128);
      g.beginPath(); g.arc(X(m[0]), y(m[1]), 0.05 * PXM, 0, Math.PI * 2); g.fill();
    }
    // Pescoço e cabeça (pele), cabelo (escuro).
    g.fillStyle = cor(0.7, 128); g.fillRect(X(-0.05), y(1.54), 0.1 * PXM, 0.12 * PXM);
    const hg = g.createRadialGradient(X(-0.03), y(1.66), 2, X(0), y(1.63), 0.12 * PXM);
    hg.addColorStop(0, cor(1, 128)); hg.addColorStop(1, cor(0.66, 128));
    g.fillStyle = hg;
    g.beginPath(); g.ellipse(X(0), y(1.63), 0.1 * PXM, 0.12 * PXM, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = cor(0.4, 0);
    g.beginPath(); g.ellipse(X(0), y(1.7), 0.105 * PXM, 0.07 * PXM, 0, Math.PI, 0); g.fill();
    // Cachecol esticado entre as mãos (cor do time, listrado na luz).
    if (p.cachecol) {
      const [a, b] = p.maos;
      for (let k = 0; k < 8; k++) {
        const t0 = k / 8, t1 = (k + 1) / 8;
        g.fillStyle = cor(k % 2 ? 0.55 : 0.95, 255);
        const xa = a[0] + (b[0] - a[0]) * t0, xb = a[0] + (b[0] - a[0]) * t1;
        g.fillRect(X(xa), y(a[1] + 0.03), (xb - xa) * PXM + 0.5, 0.14 * PXM);
      }
    }
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

const VERT = /* glsl */ `
attribute vec3 aPos;
attribute vec4 aInfo;   // fase, torce (+1 casa / -1 fora), escala, ângulo no estádio
attribute vec3 aCor;
attribute vec3 aPele;
uniform float uTempo;
uniform vec3 uCasa;     // humor agora, humor antes, quando mudou
uniform vec3 uFora;
uniform vec2 uOla;      // ligada (0–1), frente da onda (rad)
attribute vec2 aTifo;   // onde o torcedor cai no mosaico (−1 = fora dele)
uniform vec2 uTifo;     // ligado (0/1), quando mudou
uniform float uHino;    // 1 = todo mundo de pé, cachecol esticado
uniform sampler2D uTifoMapa;
varying vec3 vTifo;
varying float vNoTifo;
varying vec2 vUv;
varying vec3 vCor;
varying vec3 vPele;
varying float vEscuro;
varying float vLuz;
#include <fog_pars_vertex>

float h1(float x) { return fract(sin(x * 91.7) * 43758.5453); }

float pose(float humor, float h, float f, float t) {
  float bate = step(0.5, fract(t * 2.2 + f));           // palmas no ritmo
  float alterna = step(0.5, fract(t * 1.6 + f * 0.7));  // braços A/B
  if (humor < 0.5) {               // calma
    if (h < 0.55) return 0.0;
    if (h < 0.82) return 1.0;
    if (h < 0.93) return 2.0 + bate;
    return 7.0;
  } else if (humor < 1.5) {        // tensão: levanta
    if (h < 0.12) return 0.0;
    if (h < 0.6) return 1.0;
    if (h < 0.9) return 2.0 + step(0.5, fract(t * 3.2 + f));
    return 4.0;
  } else if (humor < 2.5) {        // uuuh
    return h < 0.78 ? 6.0 : 1.0;
  } else if (humor < 3.5) {        // festa
    if (h < 0.2) return 7.0;
    return 4.0 + alterna;
  }
  return h < 0.5 ? 0.0 : (h < 0.8 ? 6.0 : 1.0);   // lamento
}

void main() {
  float f = aInfo.x, h = h1(f), torce = aInfo.y, esc = aInfo.z, ang = aInfo.w;
  vec3 hum = torce > 0.0 ? uCasa : uFora;
  // Cada um reage com um atraso próprio: a arquibancada se levanta em onda, não de uma vez.
  float humor = (uTempo - hum.z) < h * 0.7 ? hum.y : hum.x;
  float q = pose(humor, h, f, uTempo);
  float pulo = 0.0;
  if (humor > 2.5 && humor < 3.5) pulo = abs(sin(uTempo * 8.5 + f * 6.28)) * 0.42;
  else if (humor > 0.5 && humor < 1.5) pulo = abs(sin(uTempo * 5.0 + f * 6.28)) * 0.04;
  // Ola: a onda passa pelo ângulo do torcedor.
  if (uOla.x > 0.0) {
    float d = abs(mod(ang - uOla.y + 3.14159, 6.28318) - 3.14159);
    float o = (1.0 - smoothstep(0.08, 0.26, d)) * uOla.x;
    if (o > 0.35) q = 5.0;
    pulo = max(pulo, o * 0.5);
  }
  // HINO: de pé, metade com o cachecol esticado. TIFO: quem está no mosaico ergue a placa (com um atraso próprio).
  if (uHino > 0.5) { q = h < 0.55 ? 7.0 : 1.0; pulo = 0.0; }
  vNoTifo = 0.0; vTifo = vec3(0.0);
  float ergue = uTifo.x > 0.5 ? step(h * 0.9, uTempo - uTifo.y) : 1.0 - step(h * 0.6, uTempo - uTifo.y);
  if (aTifo.x >= 0.0 && ergue > 0.5) {
    q = 5.0; pulo = 0.0;
    vNoTifo = 1.0;
    vTifo = texture2D(uTifoMapa, aTifo).rgb;
  }
  vUv = vec2((q + uv.x) / ${QUADROS}.0, uv.y);
  vCor = aCor; vPele = aPele;
  vEscuro = h1(f + 3.1);
  vLuz = 0.82 + 0.25 * h1(f + 7.3);
  vec4 mv = modelViewMatrix * vec4(aPos + vec3(0.0, pulo, 0.0), 1.0);
  // Virado pra câmera (billboard): o quadrado cresce no plano da tela, com o pé no degrau.
  // No mosaico vira uma PLACA cheia (0,95 × 1,1 m, da cintura pra cima): as placas encostam e o desenho fecha.
  if (vNoTifo > 0.5) mv.xy += vec2(position.x * 0.98, position.y * 1.15 + 0.9);
  else mv.xy += vec2(position.x * ${LARG.toFixed(3)}, position.y * ${ALT.toFixed(3)}) * esc;
  gl_Position = projectionMatrix * mv;
  vec4 mvPosition = mv;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec3 vCor;
varying vec3 vPele;
varying float vEscuro;
varying float vLuz;
varying vec3 vTifo;
varying float vNoTifo;
#include <fog_pars_fragment>
void main() {
  if (vNoTifo > 0.5) {
    gl_FragColor = vec4(vTifo * 0.92, 1.0);
    gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.0), vec3(2.2));
    #include <colorspace_fragment>
    #include <fog_fragment>
    return;
  }
  vec4 t = texture2D(uAtlas, vUv);
  // Alpha-to-coverage com borda afiada: recorte limpo e sem serrilhado com o MSAA.
  float a = clamp((t.a - 0.5) / max(fwidth(t.a), 1e-4) + 0.5, 0.0, 1.0);
  if (a < 0.01) discard;
  vec3 escuro = vEscuro < 0.35 ? vec3(0.13, 0.17, 0.28) : vec3(0.07, 0.07, 0.08);  // jeans ou preto
  vec3 base = t.g > 0.75 ? vCor : (t.g > 0.25 ? vPele : escuro);
  gl_FragColor = vec4(base * t.r * 1.15 * vLuz, a);
  gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.0), vec3(2.2));
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const FLASH_VERT = /* glsl */ `
attribute float aFase;
uniform float uTempo;
uniform float uTaxa;
varying float vOn;
#include <fog_pars_vertex>
float hh(float x) { return fract(sin(x) * 43758.5453); }
void main() {
  float slot = floor(uTempo * 9.0 + aFase * 37.0);
  vOn = step(1.0 - uTaxa, hh(slot * 12.9898 + aFase * 78.233));
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = vOn * clamp(420.0 / -mvPosition.z, 2.0, 9.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FLASH_FRAG = /* glsl */ `
varying float vOn;
#include <fog_pars_fragment>
void main() {
  if (vOn < 0.5) discard;
  vec2 c = gl_PointCoord - 0.5;
  float r = 1.0 - smoothstep(0.0, 0.5, length(c));
  gl_FragColor = vec4(vec3(1.0, 0.98, 0.92) * r * 1.6, r);
  gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.0), vec3(2.2));
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const BANDEIRA_VERT = /* glsl */ `
attribute float aFase;
uniform float uTempo;
uniform float uForca;
varying vec2 vUv;
varying float vSombra;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec3 p = position;
  // Tremula: onda que corre da haste (uv.x = 0) pra ponta, mais forte na ponta.
  float w = sin(uTempo * (3.0 + uForca * 3.0) - uv.x * 6.0 + aFase) * uv.x;
  p += normal * w * (0.25 + 0.35 * uForca);
  p.y += sin(uTempo * 2.0 + uv.x * 3.0 + aFase) * 0.06 * uv.x;
  vSombra = 0.75 + 0.25 * cos(uTempo * (3.0 + uForca * 3.0) - uv.x * 6.0 + aFase);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const BANDEIRA_FRAG = /* glsl */ `
uniform sampler2D uMapa;
varying vec2 vUv;
varying float vSombra;
#include <fog_pars_fragment>
void main() {
  gl_FragColor = vec4(texture2D(uMapa, vUv).rgb * vSombra, 1.0);
  gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.0), vec3(2.2));
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export interface LugarDoTorcedor { x: number; y: number; z: number; torce: 1 | -1; cor: THREE.Color; pele: THREE.Color; fase: number; escala: number; /** Onde cai no mosaico (0–1), se cair. */ tifo?: [number, number] }

/** O mosaico da arquibancada norte: listras do clube, o nome OLEFOOT em dourado e a marca. */
function mapaDoTifo(cores: { home: { camisa: string; calcao: string } }): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 160;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#121317'; g.fillRect(0, 0, 512, 160);
  for (let k = 0; k < 12; k++) { g.fillStyle = k % 2 ? cores.home.camisa : cores.home.calcao; g.fillRect(k * 512 / 12, 0, 512 / 12, 26); g.fillRect(k * 512 / 12, 134, 512 / 12, 26); }
  g.fillStyle = '#d8b25a';
  g.font = '900 78px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('OLEFOOT', 256, 82);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.flipY = false;
  return t;
}
export interface LugarDaBandeira { x: number; y: number; z: number; rot: number; torce: 1 | -1 }

export class Torcida3D {
  readonly quantos: number;
  private u = {
    uTempo: { value: 0 },
    uCasa: { value: new THREE.Vector3(0, 0, -10) },
    uFora: { value: new THREE.Vector3(0, 0, -10) },
    uOla: { value: new THREE.Vector2(0, 0) },
    uAtlas: { value: null as THREE.Texture | null },
    uTifo: { value: new THREE.Vector2(0, -10) },
    uHino: { value: 0 },
    uTifoMapa: { value: null as THREE.Texture | null },
  };
  private uFlash = { uTempo: { value: 0 }, uTaxa: { value: 0.004 } };
  private uBand = { uTempo: { value: 0 }, uForca: { value: 0.3 } };
  private tempo = 0;
  private humor: { casa: Humor; fora: Humor } = { casa: HUMOR.calma, fora: HUMOR.calma };
  /** Leitura da partida. */
  private bolaAntes: { x: number; z: number; h: number } | null = null;
  private uuuhAte = { casa: -1, fora: -1 };
  private festaAntes: 'home' | 'away' | null = null;
  private gols = { home: 0, away: 0 };
  private calmaDesde = 0;
  private ola = { ate: -1, proxima: 25 };

  constructor(scene: THREE.Scene, lugares: LugarDoTorcedor[], bandeiras: LugarDaBandeira[], cores: { home: { camisa: string; calcao: string }; away: { camisa: string; calcao: string } }) {
    this.quantos = lugares.length;
    this.u.uAtlas.value = atlas();
    this.u.uTifoMapa.value = mapaDoTifo(cores);

    // ── Torcedores: um quadrado (0..1 em y, centrado em x) por instância ──
    const base = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setAttribute('uv', base.getAttribute('uv'));
    const n = lugares.length;
    const aPos = new Float32Array(n * 3), aInfo = new Float32Array(n * 4), aCor = new Float32Array(n * 3), aPele = new Float32Array(n * 3), aTifo = new Float32Array(n * 2).fill(-1);
    lugares.forEach((l, i) => {
      aPos.set([l.x, l.y, l.z], i * 3);
      aInfo.set([l.fase, l.torce, l.escala, Math.atan2(l.z, l.x)], i * 4);
      aCor.set([l.cor.r, l.cor.g, l.cor.b], i * 3);
      aPele.set([l.pele.r, l.pele.g, l.pele.b], i * 3);
      if (l.tifo) aTifo.set(l.tifo, i * 2);
    });
    geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(aPos, 3));
    geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(aInfo, 4));
    geo.setAttribute('aCor', new THREE.InstancedBufferAttribute(aCor, 3));
    geo.setAttribute('aPele', new THREE.InstancedBufferAttribute(aPele, 3));
    geo.setAttribute('aTifo', new THREE.InstancedBufferAttribute(aTifo, 2));
    geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
      vertexShader: VERT, fragmentShader: FRAG, fog: true,
    });
    Object.assign(mat.uniforms, this.u);
    mat.alphaToCoverage = true;
    const malha = new THREE.Mesh(geo, mat);
    malha.frustumCulled = false;
    scene.add(malha);

    // ── Flashes de celular: um ponto a cada ~6 torcedores ──
    const fp: number[] = [], ff: number[] = [];
    for (let i = 0; i < n; i += 6) { const l = lugares[i]!; fp.push(l.x, l.y + 1.5, l.z); ff.push(l.fase); }
    const gf = new THREE.BufferGeometry();
    gf.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    gf.setAttribute('aFase', new THREE.Float32BufferAttribute(ff, 1));
    const mf = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
      vertexShader: FLASH_VERT, fragmentShader: FLASH_FRAG, fog: true,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    Object.assign(mf.uniforms, this.uFlash);
    const pontos = new THREE.Points(gf, mf);
    pontos.frustumCulled = false;
    scene.add(pontos);

    // ── Bandeiras (todas numa geometria; a textura tem as duas listras, uma por metade) ──
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const g = cv.getContext('2d')!;
    const listras = (x0: number, c1: string, c2: string) => { for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? c2 : c1; g.fillRect(x0, k * 16, 128, 16); } };
    listras(0, cores.home.camisa, cores.home.calcao);
    listras(128, cores.away.camisa, cores.away.calcao);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const partes: THREE.BufferGeometry[] = [];
    const fases: number[] = [];
    bandeiras.forEach((b, i) => {
      const pg = new THREE.PlaneGeometry(3.2, 2, 12, 4).translate(1.6, 0, 0);
      // Metade da textura do time da bandeira.
      const uv = pg.getAttribute('uv') as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * 0.5 + (b.torce > 0 ? 0 : 0.5));
      pg.rotateY(b.rot).translate(b.x, b.y, b.z);
      partes.push(pg);
      for (let k = 0; k < pg.getAttribute('position').count; k++) fases.push(i * 1.7);
    });
    if (partes.length) {
      const gb = new THREE.BufferGeometry();
      // Junta à mão (todas têm position/normal/uv e índice).
      let off = 0;
      const pos: number[] = [], nor: number[] = [], uvs: number[] = [], idx: number[] = [];
      for (const pg of partes) {
        pos.push(...(pg.getAttribute('position').array as Float32Array));
        nor.push(...(pg.getAttribute('normal').array as Float32Array));
        uvs.push(...(pg.getAttribute('uv').array as Float32Array));
        for (const k of Array.from(pg.index!.array)) idx.push(k + off);
        off += pg.getAttribute('position').count;
      }
      gb.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      gb.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      gb.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      gb.setAttribute('aFase', new THREE.Float32BufferAttribute(fases, 1));
      gb.setIndex(idx);
      const mb = new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
        vertexShader: BANDEIRA_VERT, fragmentShader: BANDEIRA_FRAG, fog: true, side: THREE.DoubleSide,
      });
      Object.assign(mb.uniforms, this.uBand, { uMapa: { value: tex } });
      scene.add(new THREE.Mesh(gb, mb));
      // Hastes.
      const hastes = bandeiras.map((b) => new THREE.CylinderGeometry(0.03, 0.03, 3, 5).translate(b.x, b.y - 0.5, b.z));
      const gh = new THREE.BufferGeometry();
      const hp: number[] = [], hi: number[] = [];
      let o2 = 0;
      for (const h of hastes) { hp.push(...(h.getAttribute('position').array as Float32Array)); for (const k of Array.from(h.index!.array)) hi.push(k + o2); o2 += h.getAttribute('position').count; }
      gh.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
      gh.setIndex(hi);
      scene.add(new THREE.Mesh(gh, new THREE.MeshBasicMaterial({ color: 0x9a9a9a })));
    }
  }

  /** O mosaico sobe (true) ou desce (false), em onda. */
  tifo(on: boolean): void { if ((this.u.uTifo.value.x > 0.5) !== on) this.u.uTifo.value.set(on ? 1 : 0, this.tempo); }
  /** O hino: todo mundo de pé, cachecóis esticados. */
  hino(on: boolean): void { this.u.uHino.value = on ? 1 : 0; this.uBand.uForca.value = on ? 0.8 : this.uBand.uForca.value; }

  private mudar(lado: 'casa' | 'fora', h: Humor): void {
    if (this.humor[lado] === h) return;
    const u = lado === 'casa' ? this.u.uCasa.value : this.u.uFora.value;
    u.set(h, this.humor[lado], this.tempo);
    this.humor[lado] = h;
  }

  /** `vivo`: o quadro da partida (não o do replay). `dt` em segundos reais. */
  atualizar(dt: number, vivo: QuadroDoPalco | null, tensao = 0): void {
    this.tempo += dt;
    const t = this.tempo;
    this.u.uTempo.value = t;
    this.uFlash.uTempo.value = t;
    this.uBand.uTempo.value = t;
    if (!vivo) return;
    const b = vivo.bola;
    const festa = vivo.festa?.lado ?? null;
    if (festa && festa !== this.festaAntes) this.gols[festa]++;
    this.festaAntes = festa;

    // "Uuuh": a bola passou da linha de fundo perto da trave (ou por cima), sem gol.
    const a = this.bolaAntes;
    if (a && !festa) {
      const v = Math.hypot(b.x - a.x, b.z - a.z) / Math.max(dt, 1e-3);
      for (const [linha, ataca] of [[C, 'casa'], [0, 'fora']] as const) {
        const saiu = linha ? a.x <= C && b.x > C : a.x >= 0 && b.x < 0;
        const perto = Math.abs(b.z - L / 2) < 9;
        const dentro = Math.abs(b.z - L / 2) < 3.66 && b.h < 2.44;
        if (saiu && perto && !dentro && v > 8) this.uuuhAte[ataca] = t + 2.6;
      }
    }
    this.bolaAntes = { ...b };

    // Perigo: quem tem a posse e a bola perto do gol que ele ataca.
    const posse = vivo.posse ?? null;
    const ateGolCasa = C - b.x, ateGolFora = b.x;
    const penalti = vivo.cobranca?.tipo === 'penalti';
    const humorDe = (lado: 'casa' | 'fora'): Humor => {
      const eu = lado === 'casa' ? 'home' : 'away';
      if (festa) return festa === eu ? HUMOR.festa : HUMOR.lamento;
      if (t < this.uuuhAte[lado]) return HUMOR.uuuh;
      if (penalti) return HUMOR.tensao;
      const ateAtaque = lado === 'casa' ? ateGolCasa : ateGolFora;
      const ateDefesa = lado === 'casa' ? ateGolFora : ateGolCasa;
      if (posse === eu && (ateAtaque < 30 || tensao > 58)) return HUMOR.tensao;
      if (posse && posse !== eu && ateDefesa < 17) return HUMOR.tensao;
      return HUMOR.calma;
    };
    this.mudar('casa', humorDe('casa'));
    this.mudar('fora', humorDe('fora'));

    // Ola: alguém ganha por 2+, jogo calmo há 8 s → uma volta e meia no estádio.
    const calmo = this.humor.casa === HUMOR.calma && this.humor.fora === HUMOR.calma;
    if (!calmo) this.calmaDesde = t;
    const folga = Math.abs(this.gols.home - this.gols.away) >= 2;
    if (this.ola.ate < t && folga && calmo && t - this.calmaDesde > 8 && t > this.ola.proxima) { this.ola.ate = t + 14; this.ola.proxima = t + 50; }
    const olaOn = t < this.ola.ate && calmo;
    const alvoOla = olaOn ? 1 : 0;
    const uo = this.u.uOla.value;
    uo.x += (alvoOla - uo.x) * Math.min(1, dt * 2);
    uo.y = (uo.y + dt * 0.75) % (Math.PI * 2);

    // Flashes e bandeiras: acendem com o momento.
    const taxa = festa ? 0.05 : penalti ? 0.035 : this.humor.casa === HUMOR.tensao || this.humor.fora === HUMOR.tensao ? 0.006 + 0.012 * (tensao / 100) : 0.003;
    this.uFlash.uTaxa.value += (taxa - this.uFlash.uTaxa.value) * Math.min(1, dt * 3);
    const forca = festa ? 1 : this.humor.casa === HUMOR.tensao ? 0.6 : 0.3;
    this.uBand.uForca.value += (forca - this.uBand.uForca.value) * Math.min(1, dt * 1.5);
  }
}

export { LARG as LARGURA_DO_TORCEDOR };
