/**
 * TECIDO E ESTAMPA DO UNIFORME (PLAYER-LAB § 12).
 *
 * Duas camadas por cima do shader de `uniforme3d.ts`, as duas projetadas pela POSIÇÃO DE REPOUSO
 * (a malha não tem UV de propósito):
 *  - TECIDO: textura de pano de jogo (scripts/atleta3d/tecidos.py) em projeção triplanar, ladrilhada.
 *    R = altura (vira relevo pelo mesmo caminho de `gAltura`), G = aspereza. Um arquivo por TIPO de
 *    tecido, dividido por todos os jogadores. Só é lido no close: de longe o ramo nem amostra.
 *  - ESTAMPA: desenho sublimado em tons de cinza (máscara), desenhado aqui em canvas. A cor vem do
 *    uniforme (`corEstampa`) ou é um tom da própria cor da camisa: nunca uma cor gravada.
 *
 * Sem os campos novos no `Uniforme`, nada disto entra no shader (o código sai idêntico ao de antes).
 */
import * as THREE from 'three';

import type { EstampaId, TecidoId } from './tecidoCatalogo';
export * from './tecidoCatalogo';

/** Tamanho do ladrilho de cada tecido em metros (a textura tem 512 px). */
export const LADRILHO: Record<TecidoId, number> = { dryfit: 0.032, piquet: 0.026, microfibra: 0.018 };
/** Menor detalhe de cada tecido, em texels (carreira do dry-fit, favo do piquet, sarja da microfibra). Abaixo de ~2 pixels ele cintila: some. */
export const DETALHE_TEXELS: Record<TecidoId, number> = { dryfit: 32, piquet: 32, microfibra: 16 };
/** Quanto do pano a estampa cobre: largura do ladrilho e altura (da barra pra cima), em metros. */
export const ESTAMPA_LARGURA = 0.6;
export const ESTAMPA_ALTURA = 0.62;

const tecidos = new Map<string, THREE.Texture>();
/** Textura do tecido (uma por pasta e tecido, dividida por todos; `soltarAtleta` não libera). */
export function texturaDeTecido(pasta: string, id: TecidoId): THREE.Texture {
  const chave = pasta + id;
  let t = tecidos.get(chave);
  if (!t) {
    t = new THREE.TextureLoader().load(`${pasta}tecido_${id}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;   // é dado (altura/aspereza), não cor
    t.anisotropy = 4;
    t.userData.compartilhada = true;
    tecidos.set(chave, t);
  }
  return t;
}

/** Máscara da estampa, 0 (cor da camisa) a 1 (cor da estampa). `u` repete; `v` = 0 na barra, 1 no alto. */
export function mascaraDaEstampa(id: EstampaId, u: number, v: number): number {
  const fr = (a: number) => a - Math.floor(a);
  const liso = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const PX = 512;   // as contas são em pixels do ladrilho (todo período divide 512: emenda sem degrau)
  const x = u * PX, y = v * PX;
  switch (id) {
    case 'listras-finas': return liso(0.62, 0.66, Math.abs(fr(x / 32) - 0.5) * 2) * 0.9;
    case 'pinstripe': return liso(0.86, 0.94, Math.abs(fr(x / (512 / 12)) - 0.5) * 2);
    case 'degrade': return liso(0.62, 0.0, v);
    case 'degrade-diagonal': {
      // riscas a 45° que engrossam pra baixo: degradê de meio-tom, emenda nos dois lados
      const larg = liso(0.85, 0.05, v) * 0.9;
      return 1 - liso(larg - 0.06, larg + 0.06, Math.abs(fr((x + y) / 16) - 0.5) * 2);
    }
    case 'geometrico': {
      // triângulos alternados (losangos cortados), tonal
      const cx = fr(x / 64), cy = fr(y / 64), lado = (Math.floor(x / 64) + Math.floor(y / 64)) % 2;
      const tri = lado ? cx > cy : cx + cy < 1;
      const borda = Math.min(Math.abs(cx - cy), Math.abs(cx + cy - 1));
      return (tri ? 0.75 : 0.15) * liso(0.0, 0.03, borda) + (1 - liso(0.0, 0.03, borda)) * 0.45;
    }
    case 'xadrez': {
      const a = Math.floor(x / 64) % 2, b = Math.floor(y / 64) % 2;
      const fio = Math.max(1 - liso(0.0, 0.05, Math.abs(fr(x / 64) - 0.5) * 2 - 0.9), 1 - liso(0.0, 0.05, Math.abs(fr(y / 64) - 0.5) * 2 - 0.9));
      return (a === b ? 0.55 : 0.05) + 0.35 * fio;
    }
    case 'torcida': {
      // meio-tom de bolinhas que crescem e somem numa onda grande (lê como multidão estampada)
      const onda = 0.5 + 0.5 * Math.sin((2 * Math.PI * x) / 256 + 2.2 * Math.sin((2 * Math.PI * y) / 512)) * Math.cos((2 * Math.PI * y) / 256);
      const raio = 0.08 + 0.26 * onda * liso(0.9, 0.2, v);
      const dx = fr(x / 12) - 0.5, dy = fr((y + (Math.floor(x / 12) % 2) * 6) / 12) - 0.5;
      return 1 - liso(raio - 0.05, raio + 0.05, Math.hypot(dx, dy));
    }
    case 'ondas': {
      const fase = (2 * Math.PI * x) / 256;
      const d = fr((y + 18 * Math.sin(fase) + 8 * Math.sin(2 * fase + 1)) / 40);
      return liso(0.78, 0.88, Math.abs(d - 0.5) * 2) * 0.85;
    }
  }
}

const estampas = new Map<EstampaId, THREE.Texture>();
/** Ladrilho da estampa (512 px, cinza), desenhado uma vez e dividido por todos os jogadores. */
export function texturaDeEstampa(id: EstampaId): THREE.Texture {
  let t = estampas.get(id);
  if (!t) {
    const N = 512;
    const cv = document.createElement('canvas'); cv.width = N; cv.height = N;
    const g = cv.getContext('2d')!;
    const img = g.createImageData(N, N);
    // linha 0 do canvas = alto da camisa (a textura sobe com flipY): v = 1 - linha / N
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      // 2 × 2 amostras por pixel: borda limpa sem depender do mipmap
      let s = 0;
      for (const [a, b] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] as const) s += mascaraDaEstampa(id, (i + a) / N, 1 - (j + b) / N);
      const k = (j * N + i) * 4, c = Math.round(Math.min(1, Math.max(0, s / 4)) * 255);
      img.data[k] = img.data[k + 1] = img.data[k + 2] = c; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    t = new THREE.CanvasTexture(cv);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    t.userData.compartilhada = true;
    estampas.set(id, t);
  }
  return t;
}

/**
 * Cor da estampa: a pedida, ou (sem pedido) um TOM da própria cor — mais escuro numa camisa clara,
 * mais claro numa escura. Espelha o que o shader faz por pixel quando `tonal` = 1.
 */
export function tomDaEstampa(base: string, pedida?: string): { cor: THREE.Color; tonal: boolean } {
  if (pedida) return { cor: new THREE.Color(pedida), tonal: false };
  const c = new THREE.Color(base);
  const l = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  return { cor: l > 0.45 ? c.clone().multiplyScalar(0.8) : c.clone().lerp(new THREE.Color(1, 1, 1), 0.2), tonal: true };
}

/** GLSL: declarações e funções (só entram no shader de quem usa tecido/estampa). */
export const GLSL_TECIDO = `
uniform sampler2D uTecido; uniform float uTecK, uTecFino;
// Triplanar sobre a posição de repouso. Devolve (altura - 0,5, aspereza - 0,5) e um peso que vai a 0
// quando o menor detalhe do pano fica abaixo de ~2 pixels (ali o relevo só cintila: nem amostra).
vec3 tecidoEm(vec3 p, vec3 n) {
  float texelsPorPixel = max(length(fwidth(p)), 1e-6) * uTecK * 512.0;
  float perto = 1.0 - smoothstep(0.28, 0.5, texelsPorPixel / uTecFino);
  if (perto <= 0.0) return vec3(0.0);
  vec3 w = abs(n); w = w * w * w; w /= (w.x + w.y + w.z + 1e-5);
  vec2 a = texture2D(uTecido, p.xy * uTecK).rg;
  vec2 b = texture2D(uTecido, p.zy * uTecK).rg;
  vec2 c = texture2D(uTecido, p.xz * uTecK).rg;
  vec2 t = a * w.z + b * w.x + c * w.y - 0.5;
  return vec3(t, perto);
}`;

export const GLSL_ESTAMPA = `
uniform sampler2D uEstampa; uniform vec3 uCorEst; uniform vec3 uEstampaP; // (base y, altura, força)
uniform float uEstTonal;
float estampaEm(vec3 p, vec3 n) {
  float v = (p.y - uEstampaP.x) / uEstampaP.y;
  vec3 w = abs(n); w = w * w; w /= (w.x + w.y + w.z + 1e-5);
  float a = texture2D(uEstampa, vec2(p.x / ${ESTAMPA_LARGURA.toFixed(3)} + 0.5, v)).r;
  float b = texture2D(uEstampa, vec2(p.z / ${ESTAMPA_LARGURA.toFixed(3)} + 0.5, v)).r;
  return (a * (w.y + w.z) + b * w.x) * uEstampaP.z;
}
// tonal: escurece a cor clara e clareia a escura (a cor do pixel, então listras/painéis também ganham tom)
vec3 corComEstampa(vec3 cor, float m) {
  float l = dot(cor, vec3(0.299, 0.587, 0.114));
  vec3 tom = l > 0.45 ? cor * 0.8 : mix(cor, vec3(1.0), 0.2);
  return mix(cor, uEstTonal > 0.5 ? tom : uCorEst, m);
}`;
