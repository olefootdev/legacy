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

/**
 * Tamanho do ladrilho de cada tecido em metros (a textura tem 512 px). Pedido do fundador (06/12): a malha tem que
 * LER no close do peito (~0,8 m) e do calção (~1 m), como na vitrine bem de perto. Com 1,8 cm a sarja do calção
 * tinha 0,6 mm e sumia antes de 1 m (calção de plástico); agora a sarja tem ~1,7 mm e o furinho do dry-fit ~2,5 mm.
 */
export const LADRILHO: Record<TecidoId, number> = { dryfit: 0.04, piquet: 0.034, microfibra: 0.055 };
/** Menor detalhe de cada tecido, em texels (carreira do dry-fit, favo do piquet, sarja da microfibra). Abaixo de ~2 pixels ele cintila: some. */
export const DETALHE_TEXELS: Record<TecidoId, number> = { dryfit: 32, piquet: 32, microfibra: 16 };
/**
 * Aspereza que o relevo vira quando some de longe (Toksvig/LEAN, versão barata): o furinho que deixa de ser
 * desenhado continua espalhando a luz. Sem isto o pano ficava mais liso (e mais brilhante) ao afastar e "piscava"
 * na faixa em que o relevo some. Medido a olho no lab: o brilho de perto × de longe fica parecido.
 */
export const ASPEREZA_DE_LONGE: Record<TecidoId, number> = { dryfit: 0.06, piquet: 0.09, microfibra: 0.04 };
/** Brilho de pano no ângulo rasante (sheen barato): poliéster de jogo brilha na borda; o piquet é mais fosco. */
export const BRILHO_RASANTE: Record<TecidoId, number> = { dryfit: 0.22, piquet: 0.12, microfibra: 0.28 };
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
      // triângulos alternados (losangos cortados), tonal. Contraste baixo: em camisa com listra ele tomava o pano
      // (0,75 × 0,15 lia como camisa cinza); sublimado de verdade é sutil.
      const cx = fr(x / 64), cy = fr(y / 64), lado = (Math.floor(x / 64) + Math.floor(y / 64)) % 2;
      const tri = lado ? cx > cy : cx + cy < 1;
      const borda = Math.min(Math.abs(cx - cy), Math.abs(cx + cy - 1));
      return (tri ? 0.55 : 0.1) * liso(0.0, 0.03, borda) + (1 - liso(0.0, 0.03, borda)) * 0.3;
    }
    case 'xadrez': {
      const a = Math.floor(x / 64) % 2, b = Math.floor(y / 64) % 2;
      const fio = Math.max(1 - liso(0.0, 0.05, Math.abs(fr(x / 64) - 0.5) * 2 - 0.9), 1 - liso(0.0, 0.05, Math.abs(fr(y / 64) - 0.5) * 2 - 0.9));
      // xadrez SUTIL: a casa cheia em 0,35 (era 0,55 e virava camisa xadrez cinza) e o fio de costura por cima
      return (a === b ? 0.35 : 0.04) + 0.25 * fio;
    }
    case 'torcida': {
      // meio-tom de bolinhas que crescem e somem numa onda grande (lê como multidão estampada)
      const onda = 0.5 + 0.5 * Math.sin((2 * Math.PI * x) / 256 + 2.2 * Math.sin((2 * Math.PI * y) / 512)) * Math.cos((2 * Math.PI * y) / 256);
      const raio = 0.08 + 0.26 * onda * liso(0.9, 0.2, v);
      // grade de 42 colunas (512/42 px): 12 px não divide 512 e deixava um degrau na emenda das costas; 42 é par,
      // então o desencontro das colunas também fecha
      const P = 512 / 42;
      const dx = fr(x / P) - 0.5, dy = fr((y + (Math.floor(x / P + 1e-6) % 2) * P / 2) / P) - 0.5;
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
uniform sampler2D uTecido; uniform float uTecK, uTecFino, uTecLonge, uTecBrilho;
// Triplanar sobre a posição de repouso. Devolve (altura - 0,5, aspereza - 0,5) e um peso que vai a 0
// quando o menor detalhe do pano fica abaixo de ~2 pixels (ali o relevo só cintila: nem amostra).
vec3 tecidoEm(vec3 p, vec3 n) {
  float texelsPorPixel = max(length(fwidth(p)), 1e-6) * uTecK * 512.0;
  // inteiro com o detalhe ≥ ~2,9 px, some até ~1,7 px (abaixo disso o relevo só cintila). Da câmera de jogo é 0.
  float perto = 1.0 - smoothstep(0.35, 0.6, texelsPorPixel / uTecFino);
  if (perto <= 0.0) return vec3(0.0);
  vec3 w = abs(n); w = w * w * w; w /= (w.x + w.y + w.z + 1e-5);
  vec2 a = texture2D(uTecido, p.xy * uTecK).rg;
  vec2 b = texture2D(uTecido, p.zy * uTecK).rg;
  vec2 c = texture2D(uTecido, p.xz * uTecK).rg;
  vec2 t = a * w.z + b * w.x + c * w.y - 0.5;
  return vec3(t, perto);
}
// sheen: a luz que o pano devolve no rasante. Macro (não função): vNormal e vViewPosition são declarados DEPOIS
// deste trecho no shader do MeshStandard, mas já existem onde o corpo do uniforme roda.
#define RASANTE_DO_PANO pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0)`;

export const GLSL_ESTAMPA = `
uniform sampler2D uEstampa; uniform vec3 uCorEst; uniform vec3 uEstampaP; // (base y, altura, força)
uniform float uEstTonal, uEstFase;
uniform vec4 uManga; // (x onde a manga começa, y e z do eixo do braço, 1 = camisa / 0 = calção)
float estampaEm(vec3 p, vec3 n) {
  float v = (p.y - uEstampaP.x) / uEstampaP.y;
  vec3 w = abs(n); w = w * w; w /= (w.x + w.y + w.z + 1e-5);
  // fase por jogador (uns centímetros): o elenco não parece carimbado e o desenho do clube segue o mesmo
  float a = texture2D(uEstampa, vec2((p.x + uEstFase) / ${ESTAMPA_LARGURA.toFixed(3)} + 0.5, v)).r;
  float b = texture2D(uEstampa, vec2((p.z + uEstFase) / ${ESTAMPA_LARGURA.toFixed(3)} + 0.5, v)).r;
  float m = a * (w.y + w.z) + b * w.x;
  // MANGA: o braço corre em X na pose T, então a projeção plana esticava o desenho ao longo da manga.
  // Em volta do braço (cilíndrica) a listra e o grafismo contornam a manga como numa camisa costurada.
  float naManga = uManga.w * smoothstep(uManga.x - 0.01, uManga.x + 0.03, abs(p.x));
  if (naManga > 0.0) {
    vec2 r = p.yz - uManga.yz;
    float volta = atan(r.y, r.x) * 0.055;   // 5,5 cm de raio médio: a volta da manga em metros
    float mc = texture2D(uEstampa, vec2((volta + uEstFase) / ${ESTAMPA_LARGURA.toFixed(3)} + 0.5, (abs(p.x) - uManga.x) / uEstampaP.y + clamp(v, 0.0, 1.0))).r;
    m = mix(m, mc, naManga);
  }
  return m * uEstampaP.z;
}
// tonal: escurece a cor clara e clareia a escura (a cor do pixel, então listras/painéis também ganham tom)
vec3 corComEstampa(vec3 cor, float m) {
  float l = dot(cor, vec3(0.299, 0.587, 0.114));
  vec3 tom = l > 0.45 ? cor * 0.8 : mix(cor, vec3(1.0), 0.2);
  return mix(cor, uEstTonal > 0.5 ? tom : uCorEst, m);
}`;
