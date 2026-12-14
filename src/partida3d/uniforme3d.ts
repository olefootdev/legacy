/**
 * ATLETA 3D — veste o atleta (scripts/atleta3d/gerar_atleta.py).
 *
 * As peças chegam com nome de material (pele, cabelo, olhos, sobrancelha, dentes,
 * chuteira, camisa, calcao, meiao, luva) e os MARCOS do corpo nos extras do arquivo.
 * Tudo é pintado no shader pela POSIÇÃO DE REPOUSO (pose T, metros, frente = +Z;
 * a esquerda DO JOGADOR é +X): painéis, frisos dourados nas costuras, gola V com
 * acabamento, número com contorno na frente e nas costas, nome, calção com faixa e
 * número, meião com listras, chuteira com detalhe, luvas do goleiro, trama do tecido.
 * Só dois canvases pequenos por jogador (frente e costas).
 */
import { IRIS_NA_TEXTURA, PASTA_CORPO, ehPeca } from '@/player-lab/character/corpoBase';
import { eixoDaManga, vestirJusto } from './caimento';
import { chuteiraOlefoot, corpoLigado, melhorarMalhas, panoVivo, peleDoCorpo, type ModeloChuteira } from './corpoAtleta';
import * as THREE from 'three';
import { ASPEREZA_DE_LONGE, BRILHO_RASANTE, DETALHE_TEXELS, ESTAMPA_ALTURA, GLSL_ESTAMPA, GLSL_TECIDO, LADRILHO, texturaDeEstampa, texturaDeTecido, tomDaEstampa, type EstampaId, type TecidoId } from './tecido3d';

export interface Uniforme {
  /** Cor principal (no estilo 'paineis', o painel do meio). */
  camisa: string;
  /** Lado direito do jogador (e manga direita). */
  camisa2?: string;
  /** Lado esquerdo do jogador (e manga esquerda); padrão = camisa2. */
  camisa3?: string;
  padrao?: 'liso' | 'listras' | 'faixa' | 'paineis';
  /** Tecido da camisa (textura de pano, aparece no close). Com tecido, o calção vai de microfibra. Sem nada = a trama calculada de antes. */
  tecido?: TecidoId;
  /** Estampa sublimada (máscara em tons de cinza, tecido3d.ts). */
  estampa?: EstampaId;
  /** Cor da estampa; sem nada = um tom da própria cor da camisa. */
  corEstampa?: string;
  /** Força da estampa, 0–1 (padrão 1). */
  estampaForca?: number;
  /** A estampa também no calção (padrão: sim). */
  estampaCalcao?: boolean;
  calcao: string;
  /** Faixa lateral do calção. */
  calcao2?: string;
  meiao?: string;
  /** Duas cores das listras do meião. */
  listrasMeiao?: [string, string];
  /** Frisos, número, acabamento (o dourado das referências). */
  detalhe?: string;
  /** Contorno do número. */
  contorno?: string;
  chuteira?: string;
  /** Sola e calcanhar da chuteira. */
  chuteira2?: string;
  luva?: string;
  numero?: number;
  nome?: string;
  /** Sigla no escudo (sem sigla = sem escudo). */
  sigla?: string;
  patrocinador?: string;
  /** Gola: V (padrão) ou redonda em ribana. */
  gola?: 'v' | 'redonda';
  /** Braçadeira de capitão no braço esquerdo. */
  capitao?: boolean;
  /** Corpo de atleta (corpoAtleta.ts): manga térmica nesta cor, esparadrapo (1 = punho esquerdo, 2 = os dois), modelo da chuteira. */
  segundaPele?: string; esparadrapo?: 0 | 1 | 2; modeloChuteira?: ModeloChuteira;
  barba?: number;
  estiloBarba?: 'rala' | 'cheia' | 'cavanhaque' | 'bigode';
  corCabelo?: string;
  /** Cor da íris (textura `olhos_<cor>.jpg`); sem nada = castanho. */
  olhos?: CorOlhos;
  /** Sobrancelha (só o padrão JOHN, onde ela é pintura): sem nada = a dele. */
  sobrancelha?: 'fina' | 'grossa';
  /** Corte (malha `cabelo_<corte>` do arquivo) ou 'careca'; sem nada = o corte padrão do corpo. */
  cabelo?: string;
  /** Pele do MakeHuman (textura `pele_<pele>.jpg` na pasta de texturas); sem nada = a do arquivo. */
  pele?: string;
  /** Pele em 2048 px (`pele_<pele>_2k.jpg`): só pra close — laboratório e Player Lab. Na partida fica a de 1024 (memória do celular). */
  peleAlta?: boolean;
  /** Tom multiplicado na pele (meio-termo entre as texturas: pardo, moreno…). */
  tomPele?: string;
  /** Pasta das texturas compartilhadas (padrão: /partida3d/atletas/texturas/). */
  pastaTexturas?: string;
}

export const CORES_OLHOS = ['castanho', 'castanho_claro', 'mel', 'verde', 'azul', 'cinza'] as const;
export type CorOlhos = (typeof CORES_OLHOS)[number];

export interface Marcos {
  pescocoY: number; ombroX: number; ombroY: number; axilaY: number; narizY: number; narizZ: number; barraY: number; punhoX: number;
  cosY: number; ganchoY: number; barraCalcaoY: number; meiaoTopoY: number; vFundo: number; vIncl: number; frentePescocoZ: number; luvaX: number;
  /** eixo do braço na manga (y, z): só quando há estampa (ver eixoDaManga) */
  eixoManga?: [number, number];
}

export function marcosDe(cena: THREE.Object3D): Marcos {
  const m: Marcos = { pescocoY: 1.54, ombroX: 0.2, ombroY: 1.43, axilaY: 1.33, narizY: 0, narizZ: 0, barraY: 0.91, punhoX: 0.37, cosY: 1.06, ganchoY: 0.88,
    barraCalcaoY: 0.71, meiaoTopoY: 0.45, vFundo: 1.44, vIncl: 1.25, frentePescocoZ: 0.0, luvaX: 0 };
  cena.traverse((o) => {
    const d = o.userData as Record<string, number | undefined>;
    if (d.pescoco_y === undefined) return;
    const n = (k: string, padrao: number) => (typeof d[k] === 'number' ? d[k]! : padrao);
    Object.assign(m, {
      pescocoY: d.pescoco_y, ombroX: n('ombro_x', m.ombroX), ombroY: n('ombro_y', m.ombroY), axilaY: n('axila_y', m.axilaY),
      narizY: n('nariz_y', 0), narizZ: n('nariz_z', 0), barraY: n('barra_y', m.barraY), punhoX: n('punho_x', m.punhoX), cosY: n('cos_y', m.cosY),
      ganchoY: n('gancho_y', m.ganchoY), barraCalcaoY: n('barra_calcao_y', m.barraCalcaoY), meiaoTopoY: n('meiao_topo_y', m.meiaoTopoY),
      vFundo: n('v_fundo', d.pescoco_y - 0.095), vIncl: n('v_incl', 1.25), frentePescocoZ: n('frente_pescoco_z', 0), luvaX: n('luva_x', 0),
    });
  });
  return m;
}

function canvas(w: number, h: number, pinta: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  pinta(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Número esportivo: preenchido na cor do detalhe, com contorno fino escuro. */
export function numeroCom(g: CanvasRenderingContext2D, txt: string, x: number, y: number, px: number, cor: string, contorno: string) {
  g.font = `900 ${px}px "Oswald", "Archivo Narrow", "Arial Narrow", Inter, system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = px * 0.09; g.strokeStyle = contorno; g.strokeText(txt, x, y);
  g.fillStyle = cor; g.fillText(txt, x, y);
}

/** Costas: nome + número grande. 256×256 ↔ 30×30 cm. */
function texCostas(u: Uniforme, cor: string, contorno: string): THREE.CanvasTexture {
  return canvas(256, 256, (g) => {
    g.fillStyle = cor; g.textAlign = 'center'; g.textBaseline = 'middle';
    // Nome na MESMA família do número e grande o bastante pra ler de longe (era 30 px e sumia perto do 14).
    const nome = (u.nome ?? '').toUpperCase().slice(0, 12);
    g.font = `900 ${nome.length > 8 ? 34 : 44}px "Oswald", "Archivo Narrow", "Arial Narrow", Inter, system-ui, sans-serif`;
    g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = contorno; g.strokeText(nome, 128, 32);
    g.fillText(nome, 128, 32);
    numeroCom(g, String(u.numero ?? 10), 128, 156, 172, cor, contorno);
  });
}

/** Marca do fornecedor — fictícia, do próprio jogo: um "Ó" com o acento. 64×64. */
function texMarca(cor: string): THREE.CanvasTexture {
  return canvas(64, 64, (g) => {
    g.strokeStyle = cor; g.lineCap = 'round';
    g.lineWidth = 7; g.beginPath(); g.ellipse(32, 38, 15, 12, 0, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(29, 16); g.lineTo(45, 6); g.stroke();
  });
}

/** Frente: número no meio do peito, escudo do lado do coração, patrocinador. 512×384 ↔ 36×27 cm. */
function texFrente(u: Uniforme, cor: string, contorno: string): THREE.CanvasTexture {
  return canvas(512, 384, (g) => {
    numeroCom(g, String(u.numero ?? 10), 256, 132, 120, cor, contorno);
    if (u.sigla) {
      // Coração do jogador = esquerda dele = direita da imagem.
      const ex = 410, ey = 66;
      g.beginPath();
      g.moveTo(ex - 26, ey - 32); g.lineTo(ex + 26, ey - 32); g.lineTo(ex + 26, ey + 6);
      g.quadraticCurveTo(ex + 23, ey + 30, ex, ey + 38); g.quadraticCurveTo(ex - 23, ey + 30, ex - 26, ey + 6); g.closePath();
      g.fillStyle = cor; g.fill(); g.lineWidth = 3; g.strokeStyle = contorno; g.stroke();
      // bordado: segunda linha por dentro (o escudo costurado tem borda dupla)
      g.save(); g.translate(ex, ey); g.scale(0.8, 0.8); g.translate(-ex, -ey);
      g.beginPath();
      g.moveTo(ex - 26, ey - 32); g.lineTo(ex + 26, ey - 32); g.lineTo(ex + 26, ey + 6);
      g.quadraticCurveTo(ex + 23, ey + 30, ex, ey + 38); g.quadraticCurveTo(ex - 23, ey + 30, ex - 26, ey + 6); g.closePath();
      g.setLineDash([4, 3]); g.lineWidth = 2; g.strokeStyle = contorno; g.stroke(); g.restore();
      g.fillStyle = contorno; g.font = '900 20px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(u.sigla.toUpperCase().slice(0, 3), ex, ey - 2);
    }
    // Marca do fornecedor — fictícia, do próprio jogo: um "Ó" com o acento (nunca marca real).
    {
      // espelho do escudo (mesma altura e mesma distância do meio) e menor: lia como "solto" no peito
      const mx = 512 - 410, my = 66, k = 0.72;
      g.strokeStyle = cor; g.lineCap = 'round';
      g.lineWidth = 7 * k; g.beginPath(); g.ellipse(mx, my + 6 * k, 15 * k, 12 * k, 0, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 6 * k; g.beginPath(); g.moveTo(mx - 3 * k, my - 16 * k); g.lineTo(mx + 13 * k, my - 26 * k); g.stroke();
    }
    if (u.patrocinador) {
      g.fillStyle = cor; g.font = '900 46px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(u.patrocinador.toUpperCase().slice(0, 10), 256, 300);
    }
  });
}

const VARY_V = '#include <common>\nvarying vec3 vRep; varying vec3 vNRep;';
const VARY_SET = '#include <begin_vertex>\nvRep = position; vNRep = normal;';
/**
 * Tecido: relevo e brilho calculados no shader (a malha não tem UV — tudo pela posição de repouso).
 * `gAltura` (metros) vira relevo na luz por derivada de tela; `gRug` soma na aspereza.
 * A trama fina some com a distância (senão cintila); as dobras grandes ficam.
 */
const COMUM = `
float gAltura = 0.0;
float gRug = 0.0;
// Malha de poliéster de camisa de jogo: colunas de laçadas em V, ~4 mm. \`some\` = 0 quando fica menor que o pixel.
float malhaDe(vec3 p, float escala, out float some) {
  vec2 q = vec2(p.x + p.z * 0.6, p.y) * escala;
  // só aparece quando a laçada tem ~8–14 pixels (close de verdade); abaixo disso vira listra/moiré
  some = 1.0 - smoothstep(0.07, 0.13, max(fwidth(q.x), fwidth(q.y)) / 6.2832);
  float col = fract(q.x / 6.2832) - 0.5;
  float lacada = 0.5 + 0.5 * cos(6.2832 * (q.y / 6.2832 + abs(col) * 0.9));
  return lacada * (1.0 - 0.5 * smoothstep(0.3, 0.5, abs(col)));
}
// Dobras de pano: ondas largas e tortas (nunca uma senoide limpa — isso lê como telha).
float dobras(vec2 q, float torce) {
  // De longe (onda menor que ~5 pixels) a dobra só cintila: sai sem calcular nada. É o caso da
  // câmera de jogo com 22 em campo — o custo das dobras fica só no close.
  float passo = fwidth(q.x);
  if (passo > 1.2) return 0.0;
  float longe = 1.0 - smoothstep(0.5, 1.2, passo);
  float a = sin(q.x + torce * sin(q.y * 0.61 + 1.7) + 0.6 * sin(q.x * 0.37 - q.y * 0.23));
  float b = sin(q.x * 1.73 + q.y * 0.4 + 2.1 + torce * 0.7 * sin(q.y * 0.93));
  float v = a * 0.65 + b * 0.35;
  // manchas: dobra de verdade vem em grupos, com trechos de pano liso entre eles
  float mancha = 0.5 + 0.5 * sin(q.x * 0.17 + 1.3 * sin(q.y * 0.29 + 0.4) + 2.0);
  return v * abs(v) * 1.5 * smoothstep(0.15, 0.75, mancha) * longe;
}
float friso(float d, float meia) {
  float w = fwidth(d) * 0.8;
  return 1.0 - smoothstep(meia - w, meia + w, abs(d));
}
float distSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}`;

/** Só no dev: `?semtecido=1` desliga relevo e brilho do tecido (pra comparar custo e visual). */
const COM_TECIDO = !(import.meta.env?.DEV && typeof location !== 'undefined' && location.search.includes('semtecido=1'));

/** `tinge`: depois do corpo, multiplica pela cor do material (o palco escurece quem está fora do lance). */
function prepara(m: THREE.MeshStandardMaterial, uniforms: Record<string, THREE.IUniform>, decl: string, corpo: string, tinge = true, sombra = true, contorno = '') {
  // O three.js reaproveita o programa pela FONTE do onBeforeCompile — e todas as peças passam
  // por esta mesma função. Sem chave própria, meião e chuteira herdavam o shader de outra peça.
  const chave = decl + corpo + contorno;
  m.customProgramCacheKey = () => chave;
  // Texturas feitas só pra este material (número, nome): `soltarAtleta` libera junto com ele.
  m.userData.proprias = Object.values(uniforms).map((u) => u.value).filter((v): v is THREE.CanvasTexture => v instanceof THREE.CanvasTexture && !v.userData.compartilhada);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VARY_V).replace('#include <begin_vertex>', VARY_SET);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRep; varying vec3 vNRep;\n${decl}\n${COMUM}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{\n${corpo}\n}${tinge ? '\ndiffuseColor.rgb *= diffuse;' : ''}${sombra ? '' : '\n#if 0'}\n#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )\n  diffuseColor.rgb *= vColor.rgb; // sombra de contato gravada pelo gerador\n#endif${sombra ? '' : '\n#endif'}`);
    if (contorno) {
      // Contorno de luz: no ângulo rasante o pano tem penugem e a pele deixa a luz atravessar.
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float rasante = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
  totalEmissiveRadiance += diffuseColor.rgb * ${contorno} * rasante;
}`);
    }
    if (COM_TECIDO && (corpo.includes('gAltura') || corpo.includes('gRug'))) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + gRug, 0.04, 1.0);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // relevo pela derivada de tela (o mesmo de um bumpMap, sem textura e sem UV)
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dFdx(gAltura) * r1 + dFdy(gAltura) * r2);
  normal = normalize(abs(det) * normal - grad);
}`);
    }
  };
}

// ── Shader da camisa e do calção ─────────────────────────────────────────────────────────
// O texto é FIXO; tecido e estampa (tecido3d.ts) entram em pontos marcados só quando pedidos.
// Sem eles a fonte sai idêntica à de antes (o teste confere pelo hash).
const DECL_CAMISA = 'uniform vec3 uCor1, uCorD, uCorE, uDet, uOmbro, uV; uniform int uPadrao; uniform sampler2D uCostas, uFrente; uniform float uPescoco, uBarra, uPunho, uGola, uCap;';
const CORPO_CAMISA = `
  float ax = abs(vRep.x);
  bool frente = vRep.z > uV.z - 0.004;
  vec3 lado = vRep.x > 0.0 ? uCorE : uCorD;
  vec3 cor = uCor1;
  float ouro = 0.0; float estampa = 0.0;
  if (uPadrao == 1) {
    float s = abs(fract(vRep.x / 0.11 + 0.5) - 0.5);
    cor = mix(uCor1, uCorD, smoothstep(0.24, 0.26, s));
  } else if (uPadrao == 2) {
    cor = mix(uCorD, uCor1, smoothstep(0.045, 0.05, abs(vRep.y - (uOmbro.y - 0.13))));
  } else if (uPadrao == 3) {
    // Painel do meio (frente e costas); laterais e mangas na cor de cada lado; frisos nas costuras.
    float meio = 0.088;
    cor = ax < meio ? uCor1 : lado;
    ouro = max(ouro, friso(ax - meio, 0.0022));
    ouro = max(ouro, friso(distSeg(vec2(ax, vRep.y), vec2(0.095, uPescoco - 0.02), vec2(uOmbro.x + 0.035, uOmbro.z + 0.01)), 0.0018));
  }
  // Gola V (frente) / redonda (costas): faixa de acabamento + friso.
  // Boca da gola CONTÍNUA em volta do pescoço (a mesma conta do gerador, _linha_da_gola): a linha da
  // frente vira a de trás numa faixa de 5 cm no lado do pescoço — trocar num plano dava um degrau serrilhado.
  float tCostas = smoothstep(uV.z + 0.025, uV.z - 0.025, vRep.z);
  float dxG = max(0.0, ax - 0.06);
  float dGola = vRep.y - min(mix(uGola > 0.5 ? uV.x + 0.055 + 7.1 * ax * ax : uV.x + uV.y * ax, uPescoco - 0.03 + 60.0 * dxG * dxG, tCostas), uPescoco + 0.004);
  if (dGola > -0.024) cor = uPadrao == 3 ? (frente ? lado : uCor1) : uDet;
  ouro = max(ouro, friso(dGola + 0.024, 0.0016));
  // Punho: faixa + friso.
  float dPunho = uPunho - ax;
  if (dPunho < 0.016) cor = uPadrao == 3 ? uCor1 : uDet;
  ouro = max(ouro, friso(dPunho - 0.016, 0.0016));
  // Braçadeira de capitão: faixa elástica no braço esquerdo, por cima da manga.
  float bracadeira = uCap * step(0.0, vRep.x) * smoothstep(0.050, 0.047, dPunho) * smoothstep(0.016, 0.019, dPunho);
  cor = mix(cor, uDet, bracadeira);
  // Barra: bainha de duas agulhas.
  float bainha = max(friso(vRep.y - (uBarra + 0.012), 0.0009), friso(vRep.y - (uBarra + 0.018), 0.0009));
  cor *= 1.0 - 0.2 * bainha;
  // Confecção de camisa de jogo: costura raglan (da gola até a axila), costura lateral e painel
  // de tela debaixo do braço. É o que dá "cara de camisa" de perto.
  float noCorpo = 1.0 - smoothstep(uOmbro.x + 0.0, uOmbro.x + 0.03, ax);
  float abaixoAxila = smoothstep(uOmbro.z + 0.015, uOmbro.z - 0.02, vRep.y);
  float raglan = friso(distSeg(vec2(ax, vRep.y), vec2(0.07, uPescoco - 0.012), vec2(uOmbro.x + 0.02, uOmbro.z + 0.005)), 0.0011)
    * step(uOmbro.z - 0.005, vRep.y);
  float lateral = friso(vNRep.z * 0.02, 0.0011) * abaixoAxila * step(0.08, ax) * noCorpo;
  float tela = (1.0 - smoothstep(0.30, 0.38, abs(vNRep.z))) * abaixoAxila * step(0.08, ax) * noCorpo;
  float costuraPunho = max(friso(dPunho - 0.004, 0.0008), friso(dPunho - 0.009, 0.0008));
  float costuras = max(max(raglan, lateral), costuraPunho);
  cor *= 1.0 - 0.18 * costuras - 0.07 * tela;
  cor = mix(cor, uDet, ouro);
  // Costas: nome + número.
  float topo = uPescoco - 0.115;
  if (vNRep.z < -0.2 && ax < 0.15 && vRep.y > topo - 0.30 && vRep.y < topo) {
    vec4 c = texture2D(uCostas, vec2((0.15 - vRep.x) / 0.30, (vRep.y - (topo - 0.30)) / 0.30));
    cor = mix(cor, c.rgb, c.a); estampa = max(estampa, c.a);
  }
  // Frente: número, escudo, patrocinador.
  float topoF = uV.x - 0.012;
  if (vNRep.z > 0.2 && ax < 0.18 && vRep.y > topoF - 0.27 && vRep.y < topoF) {
    vec4 c = texture2D(uFrente, vec2((vRep.x + 0.18) / 0.36, (vRep.y - (topoF - 0.27)) / 0.27));
    cor = mix(cor, c.rgb, c.a); estampa = max(estampa, c.a);
  }
  // Tecido: trama de laçadas + dobras que pendem nos últimos 16 cm até a barra.
  float some;
  float mh = malhaDe(vRep, 1500.0, some);
  float ang = atan(vRep.z, vRep.x);
  float dobra = sin(ang * 7.0 + sin(ang * 3.0 + 1.3) * 1.2) * smoothstep(uBarra + 0.18, uBarra + 0.03, vRep.y);
  // Dobras do corpo da camisa: puxam da axila em diagonal pro meio (o pano pendurado no ombro),
  // somem no peito e nas costas altas (ali o pano está esticado) e crescem na cintura.
  float lado1 = sign(vRep.x);
  float noTronco = 1.0 - smoothstep(uOmbro.x - 0.01, uOmbro.x + 0.04, ax);
  float baixo = smoothstep(uOmbro.z + 0.02, uOmbro.z - 0.16, vRep.y);
  float pelaAxila = smoothstep(0.02, 0.16, ax) * baixo;
  // (onda de ~5 cm: com 18 cm, como estava, não lia como dobra)
  float diag = dobras(vec2((vRep.y + ax * 1.5) * 66.0 + lado1 * 1.3, vRep.y * 40.0 + vRep.z * 22.0), 1.9);
  // barriga: dobras em U (o pano pendurado entre os dois lados faz barriga pra baixo no meio)
  float emU = dobras(vec2((vRep.y - 2.6 * ax * ax) * 72.0 + lado1 * 0.9, vRep.x * 34.0 + vRep.z * 14.0), 2.0)
    * smoothstep(uOmbro.z - 0.10, uOmbro.z - 0.22, vRep.y) * smoothstep(uBarra + 0.03, uBarra + 0.10, vRep.y);
  float cint = dobras(vec2(vRep.y * 95.0 + vRep.z * 20.0, ang * 5.0), 1.7) * smoothstep(uBarra + 0.20, uBarra + 0.10, vRep.y) * smoothstep(uBarra + 0.02, uBarra + 0.07, vRep.y);
  // Manga: anéis tortos perto da axila e na boca.
  float naManga = smoothstep(uOmbro.x + 0.01, uOmbro.x + 0.05, ax);
  float anel = dobras(vec2(ax * 120.0 + vRep.y * 50.0, vRep.z * 40.0), 1.8) * naManga * smoothstep(uOmbro.y + 0.03, uOmbro.y - 0.05, vRep.y);
  // Gola e punho em ribana: um degrau de 1,2 mm + canelado.
  float ribana = max(smoothstep(-0.024, -0.0225, dGola), 1.0 - smoothstep(0.0145, 0.016, dPunho));
  float canel = sin((frente ? ax : ang) * (frente ? 900.0 : 150.0)) * ribana;
  float costura = max(bainha, costuras);
  // tela: furinhos em colmeia que só aparecem de perto
  vec2 tq = vec2(vRep.y, vRep.z + vRep.x * 0.3) * 520.0;
  float furo = smoothstep(0.25, 0.4, length(fract(tq + vec2(0.0, 0.5 * floor(tq.x))) - 0.5))
    * (1.0 - smoothstep(0.1, 0.3, max(fwidth(tq.x), fwidth(tq.y))));
  // Jacquard tonal: espinha de peixe de 2,4 cm tecida no pano — quase não muda a cor, muda o brilho.
  float jq = step(0.5, fract((vRep.y + abs(fract(vRep.x / 0.048) - 0.5) * 0.048) / 0.024));
  float jqSome = 1.0 - smoothstep(0.15, 0.4, fwidth(vRep.y / 0.024));
  // estampa (escudo, número, patrocínio, nome): aplicada a quente — salta 0,5 mm do pano e brilha mais
  gAltura = mh * 0.0003 * some * (1.0 - estampa) + estampa * 0.0005 + bracadeira * 0.0012 + dobra * 0.0022
    + (diag * pelaAxila * 0.0018 + emU * 0.0016 + cint * 0.0016) * noTronco + anel * 0.0010
    + ribana * 0.0012 + canel * 0.00018 - costura * 0.0006 - tela * (1.0 - furo) * 0.0004;
  gRug = 0.10 * (0.5 - mh) * some + 0.04 * (jq - 0.5) * jqSome * noTronco - 0.2 * estampa;
  // o fundo da dobra escurece um pouco (sombra do próprio pano): a dobra aparece mesmo com luz chapada
  float vale = ((diag * pelaAxila * 1.2 + emU + cint) * noTronco + anel * 0.7);
  cor *= 1.0 + 0.015 * clamp(vale, -1.0, 1.0);
  diffuseColor.rgb = cor * (1.0 - 0.05 * (1.0 - mh) * some);
  // Gola recortada no shader: a borda da malha é serrilhada; aqui o decote vira uma linha limpa.
  // borda da gola suavizada pelo antialias (cobertura); sem antialias, recorte simples
  float aGola = 1.0 - smoothstep(-0.006 - fwidth(dGola), -0.006 + fwidth(dGola), dGola);
  if (aGola < 0.03) discard;
  diffuseColor.a = aGola;`;
const DECL_CALCAO = 'uniform vec3 uCor, uCor2, uDet; uniform sampler2D uNum, uMarca; uniform float uBarraC, uGancho;';
const CORPO_CALCAO = `
  vec3 cor = uCor;
  float ouro = 0.0; float estampa = 0.0;
  // Painel do lado de fora de cada perna.
  if (abs(vRep.x) > 0.13 && abs(vRep.z) < 0.045) cor = uCor2;
  // Barra na cor do painel + friso 2 cm acima.
  if (vRep.y < uBarraC + 0.012) cor = uCor2;
  ouro = max(ouro, friso(vRep.y - (uBarraC + 0.02), 0.0016));
  cor = mix(cor, uDet, ouro);
  // Número na frente da perna esquerda do jogador.
  vec2 c0 = vec2(0.115, uGancho - 0.07);
  if (vNRep.z > 0.3 && abs(vRep.x - c0.x) < 0.032 && abs(vRep.y - c0.y) < 0.032) {
    vec4 c = texture2D(uNum, vec2((vRep.x - c0.x + 0.032) / 0.064, (vRep.y - c0.y + 0.032) / 0.064));
    cor = mix(cor, c.rgb, c.a); estampa = max(estampa, c.a);
  }
  // Marca do fornecedor (fictícia) na barra da perna direita.
  vec2 c1 = vec2(-0.115, uBarraC + 0.05);
  if (vNRep.z > 0.3 && abs(vRep.x - c1.x) < 0.022 && abs(vRep.y - c1.y) < 0.022) {
    vec4 c = texture2D(uMarca, vec2((vRep.x - c1.x + 0.022) / 0.044, (vRep.y - c1.y + 0.022) / 0.044));
    cor = mix(cor, c.rgb, c.a); estampa = max(estampa, c.a);
  }
  // Tecido do calção: microfibra mais fechada (trama menor, um pouco mais brilhante).
  float some;
  float mh = malhaDe(vRep, 2100.0, some);
  // Dobras do calção: saem do fundilho em leque (o pano é puxado dali) e correm na horizontal no quadril.
  vec2 dF = vec2(abs(vRep.x), vRep.y - (uGancho - 0.075));
  float leque = dobras(vec2(atan(dF.x, -dF.y + 0.02) * 9.0 + sign(vRep.x) * 0.8, length(dF) * 40.0), 1.5)
    * smoothstep(0.20, 0.03, length(dF)) * smoothstep(0.004, 0.03, abs(vRep.x));
  float quad = dobras(vec2(vRep.y * 90.0 + abs(vRep.x) * 40.0, vRep.z * 25.0), 1.8) * smoothstep(uGancho - 0.05, uGancho + 0.03, vRep.y) * 0.7;
  // pernas do calção: dobras em diagonal que descem do fundilho pro lado de fora
  float perna = dobras(vec2((vRep.y + abs(vRep.x) * 0.9) * 78.0, vRep.z * 30.0 + abs(vRep.x) * 20.0), 1.9)
    * smoothstep(uGancho - 0.02, uGancho - 0.10, vRep.y) * smoothstep(uBarraC + 0.01, uBarraC + 0.05, vRep.y);
  float bainha = max(friso(vRep.y - (uBarraC + 0.010), 0.0009), friso(vRep.y - (uBarraC + 0.016), 0.0009));
  // costura lateral do painel e do fundilho (meio, frente e costas)
  float cLado = friso(abs(vRep.z) - 0.045, 0.001) * step(0.13, abs(vRep.x));
  float cMeio = friso(vRep.x, 0.0009) * step(uGancho - 0.075, vRep.y);
  bainha = max(bainha, max(cLado, cMeio));
  cor *= 1.0 - 0.16 * bainha;
  gAltura = mh * 0.00025 * some + estampa * 0.0005 + leque * 0.0012 + quad * 0.0012 + perna * 0.0012 - bainha * 0.0005;
  cor *= 1.0 + 0.012 * clamp(leque + quad + perna, -1.0, 1.0);
  gRug = 0.08 * (0.5 - mh) * some;
  diffuseColor.rgb = cor * (1.0 - 0.04 * (1.0 - mh) * some);`;

const troca = (txt: string, de: string, por: string) => { if (!txt.includes(de)) throw new Error(`shader do uniforme: trecho sumiu (${de.slice(0, 40)}…)`); return txt.replace(de, por); };
/** Tecido de verdade no close: a textura toma o lugar da trama calculada e soma relevo, aspereza e o escuro dos furinhos. */
const TECIDO_NO_PANO = (txt: string, mh: string, fim: string) => troca(troca(txt, mh, `${mh}
  vec3 tx = tecidoEm(vRep, vNRep);
  some *= 1.0 - tx.z;`), fim, `
  // relevo e furinho mais fortes: a malha lê no close como pano de jogo (era 0,0007 e 0,14 — quase liso no JOHN)
  gAltura += tx.x * 0.0011 * tx.z * (1.0 - estampa);
  gRug += tx.y * 0.5 * tx.z * (1.0 - estampa);
  // de longe o relevo some mas a aspereza dele fica (senão o pano alisa e pisca ao afastar)
  gRug += uTecLonge * (1.0 - tx.z) * (1.0 - estampa);
  cor *= 1.0 + 0.24 * tx.x * tx.z * (1.0 - estampa);
  // no pano escuro (calção preto, listra preta) escurecer não aparece: o fio de cima pega luz e clareia um pouco
  cor += vec3(0.045) * (tx.x + 0.5) * (tx.x + 0.5) * tx.z * (1.0 - estampa) * (1.0 - smoothstep(0.08, 0.45, dot(cor, vec3(0.299, 0.587, 0.114))));
  // brilho de pano no rasante (o número e o escudo, que são plástico, ficam de fora)
  cor *= 1.0 + uTecBrilho * RASANTE_DO_PANO * (1.0 - estampa);${fim}`);

export function shaderDaCamisa(o: { tecido?: boolean; estampa?: boolean } = {}): { decl: string; corpo: string } {
  let corpo = CORPO_CAMISA;
  if (o.estampa) corpo = troca(corpo, '  // Gola V (frente)', '  cor = corComEstampa(cor, estampaEm(vRep, vNRep));\n  // Gola V (frente)');
  if (o.tecido) corpo = TECIDO_NO_PANO(corpo, 'float mh = malhaDe(vRep, 1500.0, some);', '\n  diffuseColor.rgb = cor * (1.0 - 0.05');
  return { decl: DECL_CAMISA + (o.tecido ? GLSL_TECIDO : '') + (o.estampa ? GLSL_ESTAMPA : ''), corpo };
}

export function shaderDoCalcao(o: { tecido?: boolean; estampa?: boolean } = {}): { decl: string; corpo: string } {
  let corpo = CORPO_CALCAO;
  // a estampa vem antes do painel lateral e da barra: a faixa fica por cima
  if (o.estampa) corpo = troca(corpo, '  vec3 cor = uCor;\n', '  vec3 cor = uCor;\n  cor = corComEstampa(cor, estampaEm(vRep, vNRep));\n');
  if (o.tecido) corpo = TECIDO_NO_PANO(corpo, 'float mh = malhaDe(vRep, 2100.0, some);', '\n  diffuseColor.rgb = cor * (1.0 - 0.04');
  return { decl: DECL_CALCAO + (o.tecido ? GLSL_TECIDO : '') + (o.estampa ? GLSL_ESTAMPA : ''), corpo };
}

/** Uniforms de tecido/estampa (vazio quando não pedidos). */
/** Fase da estampa por jogador: 0–6 cm, pelo número da camisa (o mesmo jogador sai sempre igual). */
export function faseDaEstampa(u: Pick<Uniforme, 'numero'>): number {
  const n = Math.abs(Math.round(u.numero ?? 0));
  return ((n * 37) % 13) / 12 * 0.06;
}

function unifsDoPano(u: Uniforme, tecido: TecidoId | undefined, estampa: boolean, baseY: number, forca = 1, manga?: Marcos): Record<string, THREE.IUniform> {
  const r: Record<string, THREE.IUniform> = {};
  if (tecido) {
    r.uTecido = { value: texturaDeTecido(u.pastaTexturas ?? '/partida3d/atletas/texturas/', tecido) };
    r.uTecK = { value: 1 / LADRILHO[tecido] }; r.uTecFino = { value: DETALHE_TEXELS[tecido] };
    r.uTecLonge = { value: ASPEREZA_DE_LONGE[tecido] }; r.uTecBrilho = { value: BRILHO_RASANTE[tecido] };
  }
  if (estampa && u.estampa) {
    const t = tomDaEstampa(u.camisa, u.corEstampa);
    r.uEstampa = { value: texturaDeEstampa(u.estampa) };
    r.uCorEst = { value: t.cor }; r.uEstTonal = { value: t.tonal ? 1 : 0 };
    r.uEstampaP = { value: new THREE.Vector3(baseY, ESTAMPA_ALTURA, Math.min(1, Math.max(0, u.estampaForca ?? 1)) * forca) };
    r.uEstFase = { value: faseDaEstampa(u) };
    r.uManga = { value: manga?.eixoManga ? new THREE.Vector4(manga.ombroX, manga.eixoManga[0], manga.eixoManga[1], 1) : new THREE.Vector4(9, 0, 0, 0) };
  }
  return r;
}

function materialDaCamisa(base: THREE.MeshStandardMaterial, u: Uniforme, mc: Marcos): THREE.MeshStandardMaterial {
  const m = base.clone();
  m.side = THREE.DoubleSide; m.color.set('#ffffff'); m.roughness = 0.62; m.metalness = 0; m.alphaToCoverage = true;
  const det = u.detalhe ?? '#d4b06a', cont = u.contorno ?? '#1a1d24';
  const shCamisa = shaderDaCamisa({ tecido: !!u.tecido, estampa: !!u.estampa });
  prepara(m, {
    ...unifsDoPano(u, u.tecido, true, mc.barraY, 1, mc),
    uCor1: { value: new THREE.Color(u.camisa) }, uCorD: { value: new THREE.Color(u.camisa2 ?? u.camisa) },
    uCorE: { value: new THREE.Color(u.camisa3 ?? u.camisa2 ?? u.camisa) }, uDet: { value: new THREE.Color(det) },
    uPadrao: { value: u.padrao === 'listras' ? 1 : u.padrao === 'faixa' ? 2 : u.padrao === 'paineis' ? 3 : 0 },
    uCostas: { value: texCostas(u, det, cont) }, uFrente: { value: texFrente(u, det, cont) },
    uPescoco: { value: mc.pescocoY }, uOmbro: { value: new THREE.Vector3(mc.ombroX, mc.ombroY, mc.axilaY) }, uBarra: { value: mc.barraY },
    uPunho: { value: mc.punhoX }, uV: { value: new THREE.Vector3(mc.vFundo, mc.vIncl, mc.frentePescocoZ) },
    uGola: { value: u.gola === 'redonda' ? 1 : 0 }, uCap: { value: u.capitao ? 1 : 0 },
  }, shCamisa.decl, shCamisa.corpo, true, true, 'vec3(0.22)');
  return m;
}

function materialDoCalcao(base: THREE.MeshStandardMaterial, u: Uniforme, mc: Marcos): THREE.MeshStandardMaterial {
  const m = base.clone();
  m.side = THREE.DoubleSide; m.color.set('#ffffff'); m.roughness = 0.6;
  const det = u.detalhe ?? '#d4b06a', cont = u.contorno ?? '#1a1d24';
  const num = canvas(128, 128, (g) => numeroCom(g, String(u.numero ?? 10), 64, 66, 96, det, cont));
  // calção: microfibra sempre que o uniforme pede tecido; estampa junto, a não ser que peça pra tirar
  const tecCalcao = u.tecido ? 'microfibra' as const : undefined, estCalcao = !!u.estampa && u.estampaCalcao !== false;
  const shCalcao = shaderDoCalcao({ tecido: !!tecCalcao, estampa: estCalcao });
  prepara(m, {
    ...unifsDoPano(u, tecCalcao, estCalcao, mc.barraCalcaoY, 0.5),
    uCor: { value: new THREE.Color(u.calcao) }, uCor2: { value: new THREE.Color(u.calcao2 ?? u.camisa2 ?? u.calcao) }, uDet: { value: new THREE.Color(det) },
    uNum: { value: num }, uBarraC: { value: mc.barraCalcaoY }, uGancho: { value: mc.ganchoY }, uMarca: { value: texMarca(det) },
  }, shCalcao.decl, shCalcao.corpo, true, true, 'vec3(0.22)');
  return m;
}

function materialDoMeiao(base: THREE.MeshStandardMaterial, u: Uniforme, mc: Marcos): THREE.MeshStandardMaterial {
  const m = base.clone();
  m.side = THREE.DoubleSide; m.color.set('#ffffff'); m.roughness = 0.75;
  const [l1, l2] = u.listrasMeiao ?? [u.camisa3 ?? u.camisa2 ?? '#1a2a5a', u.camisa2 ?? '#b3122b'];
  prepara(m, {
    uCor: { value: new THREE.Color(u.meiao ?? u.camisa) }, uL1: { value: new THREE.Color(l1) }, uL2: { value: new THREE.Color(l2) },
    uDet: { value: new THREE.Color(u.detalhe ?? '#d4b06a') }, uTopo: { value: mc.meiaoTopoY },
  }, 'uniform vec3 uCor, uL1, uL2, uDet; uniform float uTopo;', `
  float d = uTopo - vRep.y;
  vec3 cor = uCor;
  // Canhão: listra fina, listra larga.
  if (d > 0.022 && d < 0.034) cor = uL1;
  if (d > 0.034 && d < 0.052) cor = uL2;
  // Eixo da canela (no JOHN, 0,152). O chevron da frente saiu em 12/12: caía fora do meio e lia como um risco no meião.
  float cx = vRep.x - sign(vRep.x) * 0.152;
  // Canelado: relevo de verdade (some de longe pra não cintilar).
  float a = atan(vRep.z, cx) * 70.0;
  float some = 1.0 - smoothstep(0.07, 0.13, fwidth(a) / 6.2832);
  float rib = sin(a);
  // sanfona do tornozelo: o meião enruga onde o pé dobra
  float sanfona = sin(vRep.y * 520.0 + 1.5 * sin(atan(vRep.z, cx) * 3.0)) * smoothstep(0.20, 0.13, vRep.y) * (1.0 - smoothstep(0.6, 1.4, fwidth(vRep.y) * 520.0));
  gAltura = rib * 0.0005 * some + sanfona * 0.0009;
  gRug = 0.06 * rib * some;
  cor *= 1.0 + 0.04 * rib * some;
  diffuseColor.rgb = cor;`);
  return m;
}

function materialDaChuteira(base: THREE.MeshStandardMaterial, u: Uniforme): THREE.MeshStandardMaterial {
  const m = base.clone();
  m.color.set('#ffffff'); m.roughness = 0.3; m.metalness = 0.05;
  // Chuteira clássica por padrão: cabedal preto, sola e detalhe brancos (a branca inteira lia como tênis).
  prepara(m, {
    uCor: { value: new THREE.Color(u.chuteira ?? '#121316') }, uSola: { value: new THREE.Color(u.chuteira2 ?? '#f1f1ee') }, uDet: { value: new THREE.Color(u.detalhe ?? '#d4b06a') },
  }, 'uniform vec3 uCor, uSola, uDet;', `
  vec3 cor = uCor;
  float cxp = vRep.x - sign(vRep.x) * 0.105;
  float lado = step(0.35, abs(vNRep.x));
  // Sola e travas.
  float naSola = 1.0 - smoothstep(0.015, 0.018, vRep.y);
  cor = mix(cor, uSola, naSola);
  cor = mix(cor, uSola * 0.72, 1.0 - smoothstep(0.001, 0.004, vRep.y));
  // Contraforte do calcanhar e puxador.
  float calc = (1.0 - smoothstep(-0.062, -0.052, vRep.z)) * step(0.018, vRep.y) * (1.0 - smoothstep(0.05, 0.056, vRep.y));
  cor = mix(cor, uSola, calc * 0.9);
  // Marca própria na lateral: uma cunha larga que desce do cadarço pra sola, com filete na cor do detalhe.
  float s = (vRep.z - 0.012) - (vRep.y - 0.018) * 1.25;
  float cunha = smoothstep(0.0, 0.003, s) * (1.0 - smoothstep(0.02, 0.023, s)) * lado * step(0.018, vRep.y) * (1.0 - smoothstep(0.058, 0.066, vRep.y));
  cor = mix(cor, uSola, cunha);
  cor = mix(cor, uDet, friso(s - 0.03, 0.0022) * lado * step(0.018, vRep.y) * (1.0 - smoothstep(0.05, 0.058, vRep.y)));
  // Cadarço: laçadas cruzando o peito do pé, com relevo; língua um tom acima do cabedal.
  float peito = step(0.3, vNRep.y) * step(abs(cxp), 0.02) * smoothstep(-0.005, 0.01, vRep.z) * (1.0 - smoothstep(0.07, 0.085, vRep.z));
  float laco = friso(fract(vRep.z / 0.012 + abs(cxp) * 9.0) - 0.5, 0.17) * peito;
  cor = mix(cor, uCor * 1.6 + 0.03, peito * 0.6);
  cor = mix(cor, uSola, laco);
  // Boca do cano: debrum.
  cor = mix(cor, uCor * 0.5, smoothstep(0.074, 0.08, vRep.y) * (1.0 - peito));
  // Costuras do bico (duas linhas atravessadas) e linha da sola.
  float bico = friso(fract((vRep.z - 0.10) / 0.022) - 0.5, 0.05) * step(0.10, vRep.z) * step(vRep.z, 0.146) * step(0.2, vNRep.y);
  float sola = friso(vRep.y - 0.0175, 0.0012);
  cor *= 1.0 - 0.3 * sola * (1.0 - naSola) - 0.25 * bico;
  gAltura = laco * 0.0012 - sola * 0.0006 - bico * 0.0004 + cunha * 0.0003;
  gRug = 0.25 * naSola - 0.06 * cunha;
  diffuseColor.rgb = cor;`);
  return m;
}

function materialDaLuva(base: THREE.MeshStandardMaterial, u: Uniforme, mc: Marcos): THREE.MeshStandardMaterial {
  const m = base.clone();
  m.color.set('#ffffff'); m.roughness = 0.7;
  prepara(m, {
    uCor: { value: new THREE.Color(u.luva ?? '#f2f2f2') }, uDet: { value: new THREE.Color(u.detalhe ?? '#d4b06a') }, uLuva: { value: mc.luvaX },
  }, 'uniform vec3 uCor, uDet; uniform float uLuva;', `
  vec3 cor = uCor;
  float d = abs(vRep.x) - uLuva;
  // Punho elástico escuro + friso; palma acinzentada (látex).
  if (d < 0.03) cor = vec3(0.12);
  cor = mix(cor, uDet, friso(d - 0.03, 0.0015));
  if (vNRep.y < -0.4 && d > 0.05) cor *= 0.78;
  diffuseColor.rgb = cor;`);
  return m;
}

/** Barba no shader da pele: pontilhado a partir da ponta do nariz (marco do gerador). */
/**
 * PELE: barba, couro cabeludo e relevo — tudo pela posição de repouso (o rosto não tem textura por jogador).
 *  - barba por estilo (como antes);
 *  - couro cabeludo: debaixo do cabelo a pele puxa pra cor do fio, com grão de cabelo raspado. Sem isso
 *    a linha da testa era pele clara → cabelo escuro num degrau só, e o corte lia como touca;
 *  - poros: relevo fino que só aparece de perto; a zona T (testa, nariz) brilha um pouco mais.
 */
function barbaNaPele(m: THREE.MeshStandardMaterial, mc: Marcos, forca: number, estilo: 'rala' | 'cheia' | 'cavanhaque' | 'bigode', cor: string | undefined, comCabelo: boolean): void {
  if (!mc.narizY) return;
  prepara(m, {
    uNariz: { value: new THREE.Vector2(mc.narizY, mc.narizZ) }, uBarba: { value: Math.max(0, forca) }, uEstilo: { value: estilo === 'cheia' ? 1 : estilo === 'cavanhaque' ? 2 : estilo === 'bigode' ? 3 : 0 },
    uPelo: { value: new THREE.Color(cor ?? '#1a120c') }, uCouro: { value: comCabelo ? 1 : 0 }, uJoelho: { value: mc.meiaoTopoY + 0.07 },
  }, 'uniform vec2 uNariz; uniform float uBarba, uCouro, uJoelho; uniform int uEstilo; uniform vec3 uPelo;', `
  float ax = abs(vRep.x);
  float dy = uNariz.x - vRep.y;
  float frente = vRep.z - (uNariz.y - 0.15);
  float labio = step(ax, 0.026) * step(0.034, dy) * step(dy, 0.056);
  float queixo = smoothstep(0.012, 0.03, dy) * (1.0 - smoothstep(0.105, 0.125, dy)) * smoothstep(0.035, 0.06, frente);
  float zona = queixo;
  if (uEstilo == 1) zona = max(queixo, smoothstep(0.045, 0.06, ax) * step(dy, 0.13) * step(-0.045, dy) * smoothstep(0.0, 0.04, frente));
  else if (uEstilo == 2) zona = queixo * (1.0 - smoothstep(0.03, 0.045, ax));
  zona *= 1.0 - labio;
  // Bigode: só a faixa entre o nariz e o lábio de cima.
  if (uEstilo == 3) zona = step(ax, 0.04) * smoothstep(0.006, 0.014, dy) * (1.0 - smoothstep(0.03, 0.037, dy)) * smoothstep(0.035, 0.06, frente);
  float grao = fract(sin(dot(floor(vRep * 1400.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float dens = uEstilo == 0 ? (0.25 + 0.35 * grao) : uEstilo == 3 ? (0.65 + 0.35 * grao) : (0.4 + 0.5 * grao * grao);
  diffuseColor.rgb = mix(diffuseColor.rgb, uPelo * 1.3, clamp(zona * uBarba * dens, 0.0, 0.7));
  // Couro cabeludo: acima de um plano inclinado (alto na testa, baixo na nuca), só na cabeça.
  float naCabeca = step(uNariz.x - 0.10, vRep.y);
  float couro = smoothstep(0.0, 0.022, (vRep.y - (uNariz.x + 0.1)) + 0.72 * ((uNariz.y - 0.03) - vRep.z)) * naCabeca * uCouro;
  diffuseColor.rgb = mix(diffuseColor.rgb, uPelo * 1.15, couro * (0.5 + 0.22 * grao));
  // Poros + zona T.
  vec3 pc = vRep * 2600.0;
  float poro = fract(sin(dot(floor(pc), vec3(41.3, 289.1, 113.7))) * 9173.31);
  float perto = 1.0 - smoothstep(0.25, 0.6, max(fwidth(pc.x), max(fwidth(pc.y), fwidth(pc.z))));
  gAltura = 0.0;
  float zonaT = naCabeca * smoothstep(0.03, 0.0, ax) * smoothstep(0.02, 0.05, frente + 0.02) * (1.0 - couro);
  gRug = -0.12 * zonaT + 0.05 * (poro - 0.5) * perto;
  // Calor da pele: sangue mais perto da superfície no nariz, bochecha, orelha, joelho e nós dos dedos.
  vec3 pn = vec3(ax, vRep.y - uNariz.x, vRep.z - uNariz.y);
  float calor = 0.32 * exp(-dot(pn, pn) / 0.0004)
    + 0.3 * exp(-dot(pn - vec3(0.045, -0.012, -0.05), pn - vec3(0.045, -0.012, -0.05)) / 0.0008)
    + 0.5 * smoothstep(0.066, 0.082, ax) * step(abs(pn.y - 0.02), 0.04) * naCabeca
    + 0.4 * exp(-pow((vRep.y - uJoelho) / 0.045, 2.0)) * step(vRep.y, uJoelho + 0.12) * smoothstep(-0.2, 0.5, vNRep.z);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.07, 0.88, 0.83), clamp(calor, 0.0, 1.0) * (1.0 - couro));
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
  // a sombra de contato na pele é quente (a luz atravessa a carne), não cinza
  float so = 1.0 - vColor.r;
  diffuseColor.rgb *= vec3(1.0 - 0.25 * so, 1.0 - 0.42 * so, 1.0 - 0.48 * so);
#endif`, false, false, 'vec3(0.55, 0.26, 0.18)');
}

const texturas = new Map<string, THREE.Texture>();
/** Textura de pele compartilhada (uma por pele, pra todos os corpos: a UV do MakeHuman é a mesma). */
function texturaDePele(pasta: string, pele: string, alta = false): THREE.Texture {
  const url = `${pasta}pele_${pele}${alta ? '_2k' : ''}.jpg`;
  let t = texturas.get(url);
  if (!t) {
    t = new THREE.TextureLoader().load(url);
    t.flipY = false; // convenção do glTF
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texturas.set(url, t);
  }
  return t;
}

/** Íris por jogador: seis texturas de 512 px (CC0, MakeHuman), no mesmo desenho de UV dos olhos do arquivo. */
function texturaDeOlhos(pasta: string, cor: CorOlhos): THREE.Texture {
  const url = `${pasta}olhos_${cor}.jpg`;
  let t = texturas.get(url);
  if (!t) {
    t = new THREE.TextureLoader().load(url);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    texturas.set(url, t);
  }
  return t;
}

/** Faixa de luminância (linear, p10–p90) da textura de cada corte: o shader normaliza o desenho do fio por ela. */
const FAIXA_DO_FIO: Record<string, [number, number]> = {
  afro01: [0.001, 0.041], culturalibre_hair_02: [0.058, 0.226], long01: [0.0, 0.23], ponytail01: [0.08, 0.39],
  short01: [0.031, 0.125], short02: [0.161, 0.287], short03: [0.106, 0.33], short04: [0.067, 0.171],
};

/** Cabelo em 1024 px (`cabelo_<corte>_1k.png`): só pra close — laboratório e Player Lab, como a pele em 2048. */
function texturaDeCabelo(pasta: string, corte: string, base: THREE.Texture | null, alta = true): THREE.Texture | null {
  if (!(corte in FAIXA_DO_FIO)) return base;
  const url = `${pasta}cabelo_${corte}${alta ? '_1k' : ''}.png`;
  let t = texturas.get(url);
  if (!t) {
    t = new THREE.TextureLoader().load(url);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texturas.set(url, t);
  }
  return t;
}

/** Cor da íris pintada na cabeça do JOHN (o castanho é o dele, reforçado). */
const IRIS_JOHN: Record<CorOlhos, string> = { castanho: '#4a2c16', castanho_claro: '#75491f', mel: '#8a6426', verde: '#5a6b45', azul: '#56728c', cinza: '#6c767c' };

/** Rosto do JOHN sem barba (uma textura só, 106 KB): a outra ponta da mistura dos níveis de barba. */
export function texturaLisaDoJohn(): THREE.Texture {
  const url = `${PASTA_CORPO}cabeca_lisa.jpg`;
  let t = texturas.get(url);
  if (!t) {
    t = new THREE.TextureLoader().load(url);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texturas.set(url, t);
  }
  return t;
}

let relevoDaPele: THREE.Texture | undefined;
/**
 * Relevo de pele (mapa de normais do pacote Skins 02 do MakeHuman, CC0): músculo, clavícula, joelho,
 * rugas finas do rosto. A UV do MakeHuman é a mesma em toda pele, então um arquivo serve pra todos.
 */
function texturaDeRelevo(pasta: string): THREE.Texture {
  if (!relevoDaPele) {
    relevoDaPele = new THREE.TextureLoader().load(`${pasta}pele_relevo.jpg`);
    relevoDaPele.flipY = false;
    relevoDaPele.anisotropy = 4;
  }
  return relevoDaPele;
}

/** Corte padrão do arquivo (o gerador grava nos extras). */
function cortePadrao(cena: THREE.Object3D): string | undefined {
  let c: string | undefined;
  cena.traverse((o) => { const v = (o.userData as { cabelo_padrao?: string }).cabelo_padrao; if (v && !c) c = v; });
  return c;
}

/**
 * Escurece (fator < 1) ou devolve (1) o atleta inteiro — o palco apaga quem está fora do lance.
 * Usa a cor-base guardada em `vestirAtleta`.
 */
export function apagarAtleta(cena: THREE.Object3D, fator: number): void {
  cena.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    const c0 = m?.userData?.cor0 as THREE.Color | undefined;
    if (m && c0) m.color.copy(c0).multiplyScalar(fator);
  });
}

/**
 * Libera os materiais que `vestirAtleta` criou (e as texturas de número/nome deles). O editor
 * veste o mesmo boneco muitas vezes; sem isso cada troca de cor deixava duas texturas na placa.
 * A partida não precisa: lá cada corpo guarda o que vestiu pra reusar.
 */
export function soltarAtleta(cena: THREE.Object3D): void {
  cena.traverse((o) => {
    const malha = o as THREE.Mesh;
    if (!malha.isMesh) return;
    const m = malha.material as THREE.Material | undefined;
    if (!m || m === malha.userData.matBase) return;
    for (const t of (m.userData.proprias as THREE.Texture[] | undefined) ?? []) t.dispose();
    m.dispose();
  });
}

const temCorte = (cena: THREE.Object3D, corte: string): boolean => { let r = false; cena.traverse((o) => { if (String(o.userData.matOriginal ?? ((o as THREE.Mesh).material as THREE.Material | undefined)?.name ?? '').toLowerCase() === `cabelo_${corte}`) r = true; }); return r; };

/** Aplica o uniforme e acerta pele/olhos/cabelo (cada atleta com materiais próprios). */
export function vestirAtleta(cena: THREE.Object3D, u: Uniforme): void {
  vestirJusto(cena, marcosDe(cena)); melhorarMalhas(cena, marcosDe(cena));   // caimento atlético (caimento.ts): mexe na malha e no marco da barra, antes de medir
  const mc = marcosDe(cena);
  if (u.estampa) mc.eixoManga = eixoDaManga(cena, mc.ombroX) ?? undefined;   // a estampa contorna a manga em volta deste eixo
  // corte que o arquivo não traz vira o curto: o culturalibre_hair_02 vem marcado AGPL3 e sai dos arquivos publicados
  // (o JOHN do site, olefootdev/olefoot-arte, já vem sem ele)
  const pedido = u.cabelo ?? cortePadrao(cena), corte = pedido && pedido !== 'careca' && !temCorte(cena, pedido) ? 'short01' : pedido;
  const pasta = u.pastaTexturas ?? '/partida3d/atletas/texturas/';
  let john = false;   // corpo de atleta (corpoAtleta.ts): só no padrão JOHN, e desligável com ?corpo=0
  cena.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh && /^comprado_/i.test(String(q.userData.matOriginal ?? (q.material as THREE.Material).name))) john = corpoLigado(); });
  cena.traverse((o) => {
    const malha = o as THREE.Mesh;
    if (!malha.isMesh) return;
    // O arquivo traz vários cortes (cabelo_<corte>): só um aparece.
    const nomeOriginal = ((malha.userData.matOriginal as string | undefined) ?? (malha.material as THREE.Material).name ?? '').toLowerCase();
    malha.userData.matOriginal = nomeOriginal;
    if (nomeOriginal.startsWith('cabelo_')) malha.visible = !!corte && nomeOriginal === `cabelo_${corte}`;
    // Sempre a partir do material que veio no arquivo (vestir de novo não herda o jogador anterior).
    const mat = (malha.userData.matBase ??= malha.material) as THREE.MeshStandardMaterial;
    const nome = nomeOriginal;
    malha.castShadow = true;
    malha.receiveShadow = true;
    malha.frustumCulled = false;
    if (nome.startsWith('camisa')) { const mm = materialDaCamisa(mat, u, mc); if (john) panoVivo(mm, cena, 'camisa', mc); malha.material = mm; return; }
    if (nome.startsWith('calcao')) { const mm = materialDoCalcao(mat, u, mc); if (john) panoVivo(mm, cena, 'calcao', mc); malha.material = mm; return; }
    if (nome.startsWith('meiao')) { const mm = materialDoMeiao(mat, u, mc); if (john) panoVivo(mm, cena, 'meiao', mc); malha.material = mm; return; }
    if (nome.startsWith('chuteira')) { malha.material = materialDaChuteira(mat, u); return; }
    if (nome.startsWith('luva')) { malha.material = materialDaLuva(mat, u, mc); return; }
    const m = mat.clone();
    if (ehPeca(nome)) {
      // PADRÃO JOHN (corpo comprado, convertido): pele, cabelo e barba vêm numa textura só. O tom de pele
      // multiplica só o que é pele (o branco do olho e o dente ficam); o que é escuro (cabelo, barba,
      // sobrancelha) recebe a cor do cabelo do jogador. Chuteira: a cor do time multiplica a textura.
      if (ehPeca(nome, 'chuteira')) { m.color.set(u.chuteira ?? '#121316'); m.roughness = 0.45; if (john) chuteiraOlefoot(m, cena, u); malha.material = m; return; }
      const tom = u.tomPele ? new THREE.Color(u.tomPele) : null;
      const naCabeca = ehPeca(nome, 'cabeca');
      const pelo = u.corCabelo && naCabeca ? new THREE.Color(u.corCabelo) : null;
      // BARBA: a pintura dele É a barba cheia. Os outros níveis misturam essa pintura com o rosto liso
      // (comprado/cabeca_lisa.jpg, de scripts/atleta3d/barba_john.py), por região da textura da cabeça.
      // Sem barba pedida (jogador sem DNA de barba) fica a pintura dele.
      const [estilo, forca] = !naCabeca || u.barba === undefined ? [0, 1]
        : u.barba <= 0 ? [0, 0]
        : u.estiloBarba === 'cheia' ? [0, 0.55 + 0.45 * u.barba]
        : u.estiloBarba === 'cavanhaque' ? [1, 0.55 + 0.45 * u.barba]
        : u.estiloBarba === 'bigode' ? [2, 0.6 + 0.4 * u.barba]
        : [3, 0.42 + 0.4 * u.barba];
      // ROSTO: olhos e sobrancelha também são pintura. Íris: recolorida nos dois círculos da textura (sem cor
      // pedida fica o castanho dele). Sobrancelha: fina = mistura com a lisa; grossa = escurece a franja do pelo.
      const iris = naCabeca && u.olhos ? new THREE.Color(IRIS_JOHN[u.olhos]) : null;
      const sobr = !naCabeca ? 0 : u.sobrancelha === 'fina' ? -1 : u.sobrancelha === 'grossa' ? 1 : 0;
      m.roughness = 0.55;
      if (tom || pelo || naCabeca) {
        const un = {
          uTom: { value: tom ?? new THREE.Color('#ffffff') }, uPelo: { value: pelo ?? new THREE.Color('#000000') }, uTemPelo: { value: pelo ? 1 : 0 },
          uLisa: { value: naCabeca ? texturaLisaDoJohn() : null }, uBarbaJ: { value: new THREE.Vector2(estilo, forca) },
          uIrisJ: { value: iris ?? new THREE.Color('#000000') }, uRostoJ: { value: new THREE.Vector2(iris ? 1 : 0, sobr) },
        };
        m.customProgramCacheKey = () => (naCabeca ? 'padrao-john-rosto' : 'padrao-john-pele');
        m.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, un);
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform vec3 uTom, uPelo, uIrisJ; uniform float uTemPelo; uniform sampler2D uLisa; uniform vec2 uBarbaJ, uRostoJ;')
            .replace('#include <map_fragment>', `#include <map_fragment>
  #ifdef USE_MAP
  vec3 cJ = sampledDiffuseColor.rgb;
  float olhoJ = 0.0;
  ${naCabeca ? `{
    // posição na textura da cabeça dele, em pixels de 1024 (x, y a partir do topo)
    vec2 pJ = vMapUv * 1024.0;
    float zJ = 1.0;
    if (uBarbaJ.x > 0.5 && uBarbaJ.x < 1.5) {        // cavanhaque: bigode + queixo
      vec2 eJ = (pJ - vec2(506.0, 668.0)) / vec2(58.0, 76.0);
      zJ = 1.0 - smoothstep(0.72, 1.0, dot(eJ, eJ));
    } else if (uBarbaJ.x > 1.5 && uBarbaJ.x < 2.5) { // bigode: só entre o nariz e o lábio, até o canto da boca
      zJ = (1.0 - smoothstep(44.0, 54.0, abs(pJ.x - 506.0))) * smoothstep(598.0, 604.0, pJ.y) * (1.0 - smoothstep(630.0, 640.0, pJ.y + 0.12 * abs(pJ.x - 506.0)));
    } else if (uBarbaJ.x > 2.5) {                    // por fazer: o pescoço fica limpo
      zJ = 1.0 - smoothstep(735.0, 790.0, pJ.y);
    }
    float kJ = clamp(zJ * uBarbaJ.y, 0.0, 1.0);
    // acima da costeleta a lisa só difere na sobrancelha: ali quem manda é o nível de sobrancelha
    if (pJ.y < 545.0) kJ = uRostoJ.y < -0.5 ? 0.8 : 1.0;
    cJ = mix(texture2D(uLisa, vMapUv).rgb, cJ, kJ);
    if (uRostoJ.y > 0.5) {
      float fxJ = max(smoothstep(424.0, 432.0, pJ.x) * (1.0 - smoothstep(492.0, 500.0, pJ.x)), smoothstep(510.0, 518.0, pJ.x) * (1.0 - smoothstep(592.0, 600.0, pJ.x)));
      float fyJ = smoothstep(513.0, 518.0, pJ.y) * (1.0 - smoothstep(536.0, 541.0, pJ.y));
      float lJ = dot(cJ, vec3(0.299, 0.587, 0.114));
      cJ *= 1.0 - 0.62 * fxJ * fyJ * (1.0 - smoothstep(0.16, 0.42, lJ));
    }
    // olhos (centros da íris na pintura; raio ~6 px)
    float rJ = min(distance(pJ, vec2(${IRIS_NA_TEXTURA.e.map((x) => x.toFixed(1)).join()})), distance(pJ, vec2(${IRIS_NA_TEXTURA.d.map((x) => x.toFixed(1)).join()}))) * ${(6 / IRIS_NA_TEXTURA.raio).toFixed(4)};
    olhoJ = 1.0 - smoothstep(9.0, 13.0, rJ);
    if (uRostoJ.x > 0.5) {
      float lI = dot(cJ, vec3(0.299, 0.587, 0.114));
      // a pupila (bem escura) e o brilho (claro e sem cor) ficam; o anel da íris ganha a cor
      float wI = (1.0 - smoothstep(4.6, 6.6, rJ)) * smoothstep(0.012, 0.05, lI) * (1.0 - smoothstep(0.30, 0.50, lI));
      cJ = mix(cJ, uIrisJ * (0.3 + 3.6 * lI), wI * 0.9);
    }
  }` : ''}
  float mxJ = max(cJ.r, max(cJ.g, cJ.b)), mnJ = min(cJ.r, min(cJ.g, cJ.b));
  float satJ = mxJ > 0.0 ? (mxJ - mnJ) / mxJ : 0.0;
  float lumJ = dot(cJ, vec3(0.299, 0.587, 0.114));
  // (no olho nem o tom de pele nem a cor do cabelo entram: a íris clara virava marrom e a pupila, loira)
  cJ = mix(cJ, cJ * uTom, smoothstep(0.10, 0.28, satJ) * smoothstep(0.02, 0.10, lumJ) * (1.0 - olhoJ));
  cJ = mix(cJ, uPelo * (0.5 + 9.0 * lumJ), (1.0 - smoothstep(0.035, 0.11, lumJ)) * uTemPelo * (1.0 - olhoJ));
  // × diffuse: o escurecido de quem está fora do lance (apagarAtleta) vale pra pele também — sem isso o braço ficava aceso
  diffuseColor.rgb = cJ * diffuse;
  #endif`);
        };
      }
      if (john && ehPeca(nome, 'braco|perna')) peleDoCorpo(m, cena, ehPeca(nome, 'perna') ? 'perna' : 'braco', mc, u);
      malha.material = m;
      return;
    }
    if (nome.startsWith('cabelo') || nome.startsWith('sobrancelha')) {
      // O arquivo marca cabelo como transparente (sem escrita de profundidade): aqui é recorte e TEM que
      // escrever profundidade — senão a pele é desenhada por cima e o jogador sai careca.
      m.alphaTest = 0.4; m.alphaToCoverage = true; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide; m.roughness = 0.8;
      // (alphaToCoverage testado em 21/11: a borda do fio puxava o branco da textura — pior que o recorte)
      if (u.corCabelo) m.color.set(u.corCabelo);
      // A textura do fio é branca onde é transparente: com a borda pontilhada isso virava caspa
      // branca em volta do corte. A ponta do fio herda a cor escura da raiz.
      // FIO: a textura do pacote é quase preta e, multiplicada pela cor do cabelo, virava uma mancha chapada.
      // Aqui a textura só dá o DESENHO do fio (claro/escuro, normalizado pela faixa de cada corte); a cor é a do jogador.
      const ehCabelo = nome.startsWith('cabelo_');
      const faixa = FAIXA_DO_FIO[nome.slice(7)] ?? [0.05, 0.25];
      if (ehCabelo && u.peleAlta) m.map = texturaDeCabelo(pasta, nome.slice(7), m.map);
      // padrão JOHN: o corte vem sem textura no arquivo (é a compartilhada dos atletas gerados)
      else if (ehCabelo && !m.map) m.map = texturaDeCabelo(pasta, nome.slice(7), null, false);
      // crespo é fosco (com brilho, as placas do corte apareciam na têmpora); liso tem um pouco de brilho
      if (ehCabelo) m.roughness = nome.slice(7) === 'afro01' ? 0.95 : 0.62;
      m.customProgramCacheKey = () => (ehCabelo ? `fio-${nome}` : 'fio-sem-branco');
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  ${ehCabelo ? `float lFio = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));   // linear, como a faixa medida
  float fio = clamp((lFio - ${faixa[0].toFixed(3)}) / ${(faixa[1] - faixa[0]).toFixed(3)}, 0.0, 1.25);
  diffuseColor.rgb = diffuse * mix(0.55, ${(nome.slice(7) === 'afro01' ? 1.2 : 1.7).toFixed(2)}, fio);` : ''}
  diffuseColor.rgb = mix(diffuse * 0.35, diffuseColor.rgb, smoothstep(0.3, 0.85, diffuseColor.a));`);
      };
    } else if (nome.startsWith('cilios')) {
      // Cílios: recorte escuro em volta do olho, sem sombra (184 faces).
      m.alphaTest = 0.35; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide; m.roughness = 0.9; m.color.set('#0c0a09');
      malha.castShadow = false; malha.receiveShadow = false;
    } else if (nome.startsWith('olhos')) {
      m.roughness = 0.08; m.envMapIntensity = 1.6; malha.castShadow = false;
      m.map = texturaDeOlhos(pasta, u.olhos ?? 'castanho');
    }
    else if (nome.startsWith('dentes')) { m.roughness = 0.3; m.color.set('#d9d4c8'); malha.castShadow = false; }
    else if (nome.startsWith('pele')) {
      m.roughness = 0.5;
      // sem pele pedida, a do arquivo: o nome dela vem na imagem (texturas/pele_<pele>.jpg)
      const daMalha = /pele_([a-z0-9_]+?)(?:\.jpg)?$/i.exec((mat.map?.name || (mat.map?.source?.data as { src?: string } | undefined)?.src || '').split('/').pop() ?? '')?.[1];
      const pele = u.pele ?? (u.peleAlta ? daMalha : undefined);
      if (pele) m.map = texturaDePele(pasta, pele, !!u.peleAlta);
      m.normalMap = texturaDeRelevo(pasta); m.normalScale.set(0.36, 0.36); // inteiro (1,0) envelhece: é pele de 40 anos
      if (u.tomPele) m.color.set(u.tomPele);
      barbaNaPele(m, mc, u.barba ?? 0.6, u.estiloBarba ?? 'rala', u.corCabelo, !!corte && corte !== 'careca');
    }
    malha.material = m;
  });
  // Cor-base de cada material (apagarAtleta escurece a partir dela).
  cena.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.color) m.userData.cor0 = m.color.clone(); });
}
