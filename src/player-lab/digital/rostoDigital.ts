/**
 * ROSTO DIGITAL (piloto, 2ª rodada 30/11) — o jogador com rosto tirado da foto do card, em cima do corpo padrão
 * JOHN: forma e normais próprias da cabeça, textura própria (pele do John + traços da foto) e cabelo em peça só
 * quando é comprido. Arquivos gerados por scripts/digitalizar. Só o laboratório (/dev/digital) usa.
 */
import * as THREE from 'three';
import { CORPO_COMPRADO, PASTA_CORPO, ehPeca } from '../character/corpoBase';

let PASTA = `${PASTA_CORPO}digital/`;
/** Outra pasta pros rostos (a vitrine solta lê por caminho relativo). */
export function pastaDosRostos(p: string): void { PASTA = p; }
interface Cabelo { tipo: 'lamina' | 'dread'; /** 1 = cabelo2 (scripts/digitalizar/cabelo2.py): lâminas em pé com o atlas de fios do Blender. */ atlas?: number; cor: number[]; /** Cor da mecha tingida: os vértices dela têm tom 2,5. */ mecha?: number[]; /** Dono da textura (atlas 3). */ dono?: string; /** Atlas 3: os últimos N índices são a franja (fio fino, com transparência de verdade). */ franja?: number; p: number[]; n: number[]; u: number[]; c: number[]; i: number[]; faixa: { p: number[]; n: number[]; i: number[] } }
export interface RostoDigital { forma: Float32Array; normal: Float32Array; rosto: THREE.Texture; cabelo: Cabelo; tom: number[]; olhos: number[][]; palp: number[]; /** Cor da pele de verdade (sRGB). `tom` é o multiplicador da pele do JOHN: como cor, na pele clara, a pálpebra saía branca. */ pele?: number[]; /** Rosto feito por foto (Create Your Player): barba fosca, brilho do nariz curto. */ criado?: boolean; /** Na partida só o dread faz sombra: a da mecha curta cai em cima da da cabeça. */ sombraDoCabelo: boolean }

async function baixar(url: string): Promise<Response> { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r; }

/** cabelo2 (em teste no laboratório: ?cabelo2=1) — scripts/digitalizar/cabelo2.py + atlas_cabelo.py. */
/** Laboratório: ?tz=0 tira o brilho da zona T (testa/nariz) pra conferir relevo. */
const TZ = Number(new URLSearchParams(globalThis.location?.search ?? '').get('tz') ?? 1);
/** Laboratório: ?cabelo=antigo volta o cabelo de antes (brilho de casca, recorte mole) pra comparar. */
const FIO_ANTIGO = new URLSearchParams(globalThis.location?.search ?? '').get('cabelo') === 'antigo' ? 1 : 0;
const CABELO2 = new URLSearchParams(globalThis.location?.search ?? '').get('cabelo2') === '1';
let atlasFios: THREE.Texture | undefined;
function texturaDoAtlas(): THREE.Texture {
  if (atlasFios) return atlasFios;
  atlasFios = new THREE.TextureLoader().load(`${PASTA}atlas_fios.png`);
  atlasFios.colorSpace = THREE.SRGBColorSpace; atlasFios.anisotropy = 8;
  return atlasFios;
}

/** atlas 2 (scripts/digitalizar/atlas_ondulado.py): mechas onduladas finas do cabelo3.py; linha 0 = raiz. */
let atlasOnd: THREE.Texture | undefined;
function texturaOndulada(): THREE.Texture {
  if (atlasOnd) return atlasOnd;
  atlasOnd = new THREE.TextureLoader().load(`${PASTA}atlas_ondulado.png`);
  atlasOnd.colorSpace = THREE.SRGBColorSpace; atlasOnd.anisotropy = 8; atlasOnd.flipY = false;
  return atlasOnd;
}

/** atlas 3 (scripts/digitalizar/real/cabelo_foto.py): o cabelo das FOTOS do jogador real, uma textura por jogador. */
const atlasFoto = new Map<string, THREE.Texture>();
function texturaDaFoto(id: string): THREE.Texture {
  let t = atlasFoto.get(id);
  if (!t) { t = new THREE.TextureLoader().load(`${PASTA}cabelofoto_${id}.png`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; atlasFoto.set(id, t); }
  return t;
}

/** Lê o binário de scripts/digitalizar/cabelo-leve.mts. */
async function carregarCabelo(nome: string): Promise<Cabelo> {
  const a = await (await baixar(`${PASTA}${nome}.bin`)).arrayBuffer(), n = new DataView(a).getUint32(0, true);
  if (n > 4096 || new Uint8Array(a, 4, 1)[0] !== 123) throw new Error(`${nome}.bin não veio`);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 4, n))) as { tipo: Cabelo['tipo']; cor: number[]; mecha?: number[]; atlas?: number; franja?: number; b: Record<string, [number, number]> };
  const f = (k: string, T: { new (b: ArrayBuffer): ArrayLike<number> }, s: number): number[] => Array.from(new T(a.slice(4 + n + h.b[k]![0], 4 + n + h.b[k]![0] + h.b[k]![1])), (x) => x / s);
  return { tipo: h.tipo, cor: h.cor, mecha: h.mecha, atlas: h.atlas, franja: h.franja, dono: /(\w+)$/.exec(nome.replace(/.*_/, ''))?.[1], p: f('p', Int16Array, 16000), n: f('n', Int8Array, 127), u: f('u', Int16Array, 3000), c: f('c', Uint8Array, 100), i: f('i', Uint16Array, 1), faixa: { p: f('fp', Int16Array, 16000), n: f('fn', Int8Array, 127), i: f('fi', Uint16Array, 1) } };
}

/** `alta`: textura de 2048 (close do laboratório); na partida vai a de 1024 (¼ da memória, o rosto tem poucos pixels). */
export async function carregarRosto(id: string, alta = true): Promise<RostoDigital> {
  const bin = async (n: string) => new Float32Array(await (await baixar(`${PASTA}${n}_${id}.bin`)).arrayBuffer());
  const [forma, normal, rosto, cabelo, t] = await Promise.all([bin('forma'), bin('normal'), new THREE.TextureLoader().loadAsync(`${PASTA}rosto${alta ? '' : '1k'}_${id}.jpg`),
    (CABELO2 && alta ? carregarCabelo(`cabelo2_${id}`).catch(() => carregarCabelo(`cabelo_${id}`)) : carregarCabelo(`cabelo_${alta ? '' : 'meio_'}${id}`)), baixar(`${PASTA}tom_${id}.json`).then((r) => r.json() as Promise<{ tom: number[]; olhos: number[][]; palp: number[]; pele?: number[] }>)]);
  rosto.flipY = false; rosto.colorSpace = THREE.SRGBColorSpace; rosto.anisotropy = 8;
  return { forma, normal, rosto, cabelo, tom: t.tom, olhos: t.olhos, palp: t.palp, pele: t.pele, sombraDoCabelo: alta || cabelo.tipo === 'dread' };
}

/** Os dados de um rosto já em memória (o jogador criado pelas fotos: src/criarJogador, guardado no aparelho). */
export interface DadosDeRosto { forma: Float32Array; normal: Float32Array; textura: Blob | HTMLCanvasElement; tom: { tom: number[]; olhos: number[][]; palp: number[] }; cabelo: Omit<Cabelo, 'atlas' | 'dono' | 'franja' | 'mecha'> }
/** Mesmo RostoDigital dos arquivos, montado de dados (sem rede). `alta` = prévia (sombra do cabelo sempre). */
export async function rostoDeDados(d: DadosDeRosto, alta = false): Promise<RostoDigital> {
  const img = d.textura instanceof Blob ? await createImageBitmap(d.textura) : d.textura;
  const rosto = d.textura instanceof Blob ? new THREE.Texture(img as ImageBitmap) : new THREE.CanvasTexture(img as HTMLCanvasElement);
  rosto.flipY = false; rosto.colorSpace = THREE.SRGBColorSpace; rosto.anisotropy = 8; rosto.needsUpdate = true;
  const cabelo: Cabelo = { ...d.cabelo };
  return { forma: d.forma, normal: d.normal, rosto, cabelo, tom: d.tom.tom, olhos: d.tom.olhos, palp: d.tom.palp, criado: true, sombraDoCabelo: alta || cabelo.tipo === 'dread' };
}

/** O cabelo simplificado do corpo leve (scripts/digitalizar/cabelo-leve.mts). */
export const carregarCabeloLeve = (id: string): Promise<Cabelo> => carregarCabelo(`cabelo_leve_${id}`);
export const texturaDoCabelo = (tipo: 'lamina' | 'dread', c?: Cabelo): THREE.Texture => (c?.atlas === 3 && c.dono ? texturaDaFoto(c.dono) : tipo === 'lamina' ? texturaDeFio() : texturaDeTranca());

/** Tom de pele (hex) pros braços e pernas, que seguem no shader do padrão JOHN. */
export const tomHex = (r: RostoDigital): string => `#${new THREE.Color(...(r.tom.map((x) => Math.min(1, x)) as [number, number, number])).getHexString()}`;

/**
 * Atlas de fios (8 colunas): 0–3 mechas lisas que afinam na ponta, 4–5 cachos, 6–7 livres. RGB = claro/escuro do
 * fio; alfa = recorte. O fundo leva a cor média (sem borda branca nos níveis menores).
 */
let fio: THREE.DataTexture | undefined;
function texturaDeFio(): THREE.DataTexture {
  if (fio) return fio;
  const L = 512, C = L / 8, d = new Uint8Array(L * L * 4); let s = 11;
  const rd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < L * L; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 150; }
  const ponto = (x: number, y: number, r: number, v: number) => {
    for (let yy = Math.floor(y - r); yy <= y + r; yy++) for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
      if (xx < 0 || yy < 0 || xx >= L || yy >= L) continue;
      const f = Math.max(0, Math.min(1, r + 0.5 - Math.hypot(xx - x, yy - y))), k = (yy * L + xx) * 4;
      if (f > 0.2) { d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = Math.max(d[k + 3]!, f * 255); }
    }
  };
  for (let c = 0; c < 4; c++) for (let n = 0; n < 26; n++) {
    const x0 = c * C + 5 + rd() * (C - 10), alvo = c * C + C / 2 + (x0 - c * C - C / 2) * (0.35 + rd() * 0.5), fim = L * (0.62 + 0.38 * rd()), v = 105 + 105 * rd(), fs = rd() * 6, amp = rd() * 3;
    for (let y = 0; y < fim; y += 0.8) { const t = y / fim, x = x0 + (alvo - x0) * t * t + amp * Math.sin(t * 5 + fs) * t; ponto(Math.max(c * C + 3, Math.min(c * C + C - 4, x)), y, 2.4 * (1 - 0.6 * t), v); }
  }
  for (let c = 4; c < 6; c++) for (let n = 0; n < 15; n++) {
    const cx = c * C + 14 + rd() * (C - 28), cy0 = rd() * L * 0.3, r = 6 + rd() * 7, v = 60 + 195 * rd(), voltas = 3 + rd() * 3, sobe = L * (0.4 + 0.3 * rd()), fs = rd() * 6;
    for (let t = 0; t < 1; t += 0.0016) ponto(Math.max(c * C + 3, Math.min((c + 1) * C - 4, cx + r * Math.cos(t * voltas * 6.28 + fs))), cy0 + sobe * t + r * 5 * Math.sin(t * voltas * 6.28 + fs) * 0.6 + r * 3, 1.7, v);
  }
  fio = new THREE.DataTexture(d, L, L); fio.magFilter = THREE.LinearFilter; fio.minFilter = THREE.LinearMipmapLinearFilter; fio.generateMipmaps = true; fio.anisotropy = 8; fio.needsUpdate = true;
  return fio;
}

/** Cabelo: sombra pela normal do couro nos dois lados da lâmina (sem inverter no verso) e tom por mecha. */
function materialDoCabelo(c: Cabelo, franja = false): THREE.MeshStandardMaterial {
  const lam = c.tipo === 'lamina', atl = lam && c.atlas === 1, daFoto = lam && c.atlas === 3 && !!c.dono, k = daFoto ? 0.62 : atl ? 2.0 : lam ? 1.9 : 2.2;
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(c.cor[0]! * k, c.cor[1]! * k, c.cor[2]! * k), map: daFoto ? texturaDaFoto(c.dono!) : atl ? texturaDoAtlas() : lam && c.atlas === 2 ? texturaOndulada() : lam ? texturaDeFio() : texturaDeTranca(), roughness: lam ? 0.88 : 0.95, envMapIntensity: 0.3, side: lam ? THREE.DoubleSide : THREE.FrontSide, alphaTest: franja ? 0.02 : lam ? 0.3 : 0, alphaToCoverage: lam && !franja, transparent: franja, depthWrite: !franja });
  m.customProgramCacheKey = () => `cabelo-digital-6-${c.tipo}-${atl ? 'atlas' : daFoto ? 'foto' : c.atlas === 2 ? 'ondulado' : 'fio'}-${FIO_ANTIGO}${franja ? '-franja' : ''}`;
  // sombra que o cabelo projeta no rosto: pelo recorte dos fios (antes saía o retângulo inteiro de cada lâmina)
  if (lam) m.userData.profundidade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: 0.5, side: THREE.DoubleSide });
  const uMecha = { value: new THREE.Color(...((c.mecha ?? [0, 0, 0]) as [number, number, number])) }, uGrisalho = { value: 0 };
  m.userData.uGrisalho = uGrisalho;   // motorRosto.ts: idade → fios brancos
  // Caixa do cabelo (espaço da cabeça): o degradê raspa as laterais de baixo e a nuca.
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < c.p.length; i += 3) { x0 = Math.min(x0, c.p[i]!); x1 = Math.max(x1, c.p[i]!); y0 = Math.min(y0, c.p[i + 1]!); y1 = Math.max(y1, c.p[i + 1]!); }
  const uCaixa = { value: new THREE.Vector4((x0 + x1) / 2, Math.max(1e-3, (x1 - x0) / 2), y0, Math.max(1e-3, y1 - y0)) };
  const fade = lam && c.mecha ? 1 : 0;   // só o corte curto com mecha (o 001); os outros cortes ficam como vieram
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMecha = uMecha; sh.uniforms.uCaixa = uCaixa; sh.uniforms.uGrisalho = uGrisalho;
    sh.vertexShader = `attribute float tomMecha; varying float vTom; varying vec3 vPosCab;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTom = tomMecha; vPosCab = position;')}`;
    sh.fragmentShader = `varying float vTom; varying vec3 vPosCab; uniform vec3 uMecha; uniform vec4 uCaixa; uniform float uGrisalho;\n${sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
 float fio = dot(sampledDiffuseColor.rgb, vec3(0.333));${lam && !franja && (atl || !FIO_ANTIGO) ? `
 // recorte afiado (alpha-to-coverage): o fio fino não some com a distância nem vira borrão
 diffuseColor.a = clamp((diffuseColor.a - 0.35) / max(fwidth(diffuseColor.a), 1e-4) + 0.5, 0.0, 1.0);` : ''}${daFoto ? `
 // plano dos fios do contorno (tom 0,9): visto de quina era um risco na testa
 if (abs(vTom - 0.9) < 0.02) { vec3 nP = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(0.87, 0.97, abs(dot(nP, normalize(vViewPosition)))); }` : ''}
 // mecha tingida: vermelho fechado com o claro/escuro de cada fio (antes era uma mancha chapada)
 diffuseColor.rgb = vTom > 2.3 ? uMecha * (0.45 + 1.5 * fio * fio) : diffuseColor.rgb * vTom;${lam ? '' : ' diffuseColor.rgb *= mix(vec3(1.0), vec3(2.3, 1.45, 0.85), smoothstep(0.85, 1.7, vTom));'}
 if (uGrisalho > 0.001) { float h = fract(sin(dot(floor(vMapUv * vec2(90.0, 3.0)), vec2(12.9898, 78.233))) * 43758.5453);
   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.45, 0.43) * (0.7 + 0.6 * fio), 0.85 * smoothstep(1.0 - 0.6 * uGrisalho, 1.0 - 0.6 * uGrisalho + 0.15, h)); }
 ${fade ? `{
   // degradê: nas laterais e na nuca o fio fica curto e ralo até sumir na altura da orelha
   float lx = abs(vPosCab.x - uCaixa.x) / uCaixa.y, ly = (vPosCab.y - uCaixa.z) / uCaixa.w;
   float raspa = smoothstep(0.55, 0.85, lx) * smoothstep(0.55, 0.15, ly) + smoothstep(0.35, 0.05, ly);
   diffuseColor.a *= 1.0 - 0.9 * clamp(raspa, 0.0, 1.0);
   diffuseColor.rgb *= 1.0 - 0.35 * clamp(raspa, 0.0, 1.0);
 }` : ''}`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 {
   // brilho de fio (faixa de luz que corre pelo cabelo, como no crespo de verdade, bem contido)
   float rasa = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
   totalEmissiveRadiance += diffuseColor.rgb * ${lam && !FIO_ANTIGO ? '0.05' : '0.18'} * pow(rasa, 4.0);
 }${lam && !daFoto && (atl || !FIO_ANTIGO) ? `
 {
   // BRILHO DE FIO (Kajiya-Kay): o brilho do cabelo corre ATRAVÉS dos fios (faixa), não é uma mancha redonda de casca.
   // Tangente = direção em que o v do atlas cresce (raiz → ponta); 2 brilhos: branco e estreito, e um da cor do fio, largo.
   vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
   vec3 T = normalize(dpx * dFdy(vMapUv.x) - dpy * dFdx(vMapUv.x) + 1e-6);
   vec3 Vv = normalize(vViewPosition), Lv = normalize((viewMatrix * vec4(0.25, 1.0, 0.45, 0.0)).xyz), Hv = normalize(Lv + Vv);
   vec3 nn = normalize(normal);
   // o 2º brilho anda com o fio (claro/escuro do atlas): quebra a faixa em mechas em vez de uma tira lisa
   float t1 = dot(normalize(T + 0.12 * nn), Hv), t2 = dot(normalize(T - (0.10 + 0.25 * (fio - 0.5)) * nn), Hv);
   float s1 = pow(sqrt(max(0.0, 1.0 - t1 * t1)), 120.0), s2 = pow(sqrt(max(0.0, 1.0 - t2 * t2)), 24.0);
   float luz = 0.35 + 0.65 * max(dot(nn, Lv), 0.0);
   // cabelo escuro: o brilho branco é o que mostra o fio (com 0,05 sumia no castanho/preto); o da cor, mais claro que a base
   ${atl ? 'totalEmissiveRadiance += (vec3(0.05) * s1 + diffuseColor.rgb * 0.9 * s2) * luz * fio;' : 'totalEmissiveRadiance += (vec3(0.12) * s1 + (diffuseColor.rgb * 2.2 + 0.025) * s2) * luz * fio;'}
 }` : ''}`)
      .replace('#include <aomap_fragment>', lam && !FIO_ANTIGO ? `#include <aomap_fragment>${daFoto ? '\n // a foto já traz o brilho do fio: o do material só punha um véu cinza\n reflectedLight.directSpecular *= 0.2; reflectedLight.indirectSpecular *= 0.1;' : ''}
 {
   // sombra por dentro: o lado da lâmina que não vê a luz fica mais escuro na luz ambiente (sem isso o volume fica chapado)
   vec3 Lc = normalize((viewMatrix * vec4(0.25, 1.0, 0.45, 0.0)).xyz);
   reflectedLight.indirectDiffuse *= 0.55 + 0.45 * max(dot(normalize(normal), Lc), 0.0);
 }` : '#include <aomap_fragment>')}`;
  };
  return m;
}

/**
 * COR DA PÁLPEBRA (13/12), lida da foto de cada rosto: a pele logo acima e logo abaixo do olho, numa faixa do meio
 * (sem os cantos), sem o mais escuro (sobrancelha, cílio, vinco) nem o mais claro (branco do olho, reflexo). Um
 * ponto só caía na sobrancelha em uns rostos e num reflexo em outros (pálpebra de 0,43× a 1,44× a pele em volta).
 * Devolve a cor de cada olho (sRGB 0–1) ou null (sem a imagem, ou no Node da bateria).
 */
function corDaPalpebra(r: RostoDigital): [number, number, number][] | null {
  try {
    const img = r.rosto.image as (CanvasImageSource & { width: number; height: number }) | undefined;
    if (!img?.width || typeof document === 'undefined') return null;
    const W = img.width, H = img.height, cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    const lin = (v: number) => (r.rosto.flipY ? 1 - v : v) * H;
    return r.olhos.map((o) => {
      const [u, v, z, w] = o as [number, number, number, number];
      const x0 = Math.floor((u - 0.8 * z) * W), x1 = Math.ceil((u + 0.8 * z) * W), ya = lin(v - 2.0 * w), yb = lin(v + 2.8 * w);
      const y0 = Math.floor(Math.min(ya, yb)), y1 = Math.ceil(Math.max(ya, yb)), cw = Math.max(1, x1 - x0), ch = Math.max(1, y1 - y0);
      cv.width = cw; cv.height = ch; g.drawImage(img, x0, y0, cw, ch, 0, 0, cw, ch);
      const d = g.getImageData(0, 0, cw, ch).data, px: [number, number, number, number][] = [];
      for (let y = 0; y < ch; y++) {
        const vv = (r.rosto.flipY ? 1 - (y0 + y + 0.5) / H : (y0 + y + 0.5) / H), ey = (vv - v) / w;
        if (!((ey > -2.0 && ey < -1.15) || (ey > 1.45 && ey < 2.8))) continue;   // acima (pálpebra) e abaixo (olheira leve), fora do olho
        for (let x = 0; x < cw; x++) { const k = (y * cw + x) * 4, R_ = d[k]! / 255, G = d[k + 1]! / 255, B = d[k + 2]! / 255; px.push([R_, G, B, 0.299 * R_ + 0.587 * G + 0.114 * B]); }
      }
      if (px.length < 12) throw new Error('pouco');
      px.sort((a, b) => a[3] - b[3]);
      const meio = px.slice(Math.floor(px.length * 0.3), Math.ceil(px.length * 0.85)), c: [number, number, number] = [0, 0, 0];
      for (const p of meio) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
      return c.map((x) => x / meio.length) as [number, number, number];
    });
  } catch { return null; }
}

/**
 * Rosto que pisca: o olho é pintura, então a pálpebra desce no shader, dentro da elipse de cada olho (na UV), com a
 * linha dos cílios. `boneco.userData.piscar` (0–1) manda; `piscarSozinho` cuida do ritmo.
 */
function materialDoRosto(r: RostoDigital, boneco: THREE.Object3D): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: r.rosto, roughness: 0.78, envMapIntensity: 0.8, side: THREE.DoubleSide });
  // `palp` e `tom` vêm medidos da foto (sRGB): sem converter, a pálpebra entrava ~2× mais clara que a pele (olho "branco" na piscada)
  const palp = new THREE.Color().setRGB(...(r.palp as [number, number, number]), THREE.SRGBColorSpace);
  const tom = new THREE.Color().setRGB(...((r.pele ?? r.tom).map((x) => Math.min(1, x)) as [number, number, number]), THREE.SRGBColorSpace);
  const tomPele = tom.clone();   // linear, pra achar o cabelo pintado no couro (bem mais escuro que a pele)
  palp.lerp(tom.multiplyScalar(0.8), 0.45);   // pálpebra = pele em volta do olho, um pouco mais escura
  const corP = r.pele ? null : corDaPalpebra(r);
  const uPalpG = { value: (corP ?? [[0, 0, 0], [0, 0, 0]]).map((c) => { const k = new THREE.Color().setRGB(c[0]!, c[1]!, c[2]!, THREE.SRGBColorSpace); return new THREE.Vector3(k.r, k.g, k.b); }) };
  const u = { uPalpG, uTemPalpG: { value: corP ? 1 : 0 }, uPalpK: { value: Number(new URLSearchParams(globalThis.location?.search ?? '').get('palpk') ?? 0.68) }, uPisca: { value: 0 }, uOlho: { value: r.olhos.map((o) => new THREE.Vector4(o[0], o[1], o[2], o[3])) }, uPalp: { value: palp },
    // camadas do motorRosto.ts: x rugas da idade, y suor, z barro, w grisalho (barba); uCorte = supercílio aberto
    uPele: { value: new THREE.Vector4(0, 0, 0, 0) }, uCorte: { value: 0 },
    // camada de detalhes (rugas, poros, marcas finas da foto): 1 = como veio, 0 = pele lisa, 2 = marcado (idade)
    uDetalhe: { value: r.pele ? 1.4 : 1 },
    // cabelo pintado no couro: 1 = vira fio (grão, fosco, relevo); 0 = como era (a casca lisa, "capacete")
    uTomPele: { value: tomPele }, uFio: { value: Number(new URLSearchParams(globalThis.location?.search ?? '').get('fio') ?? 1) } };
  boneco.userData.uPisca = u.uPisca; boneco.userData.uPele = u.uPele; boneco.userData.uCorte = u.uCorte; boneco.userData.uDetalhe = u.uDetalhe; m.userData.camadas = { uPele: u.uPele, uCorte: u.uCorte, uDetalhe: u.uDetalhe };
  m.customProgramCacheKey = () => `rosto-digital-18-${TZ}-${r.pele ? "real" : "genesis"}${r.criado ? "-criado" : ""}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = `uniform vec3 uPalpG[2]; uniform float uTemPalpG; uniform float uPalpK; uniform float uPisca; uniform vec4 uOlho[2]; uniform vec3 uPalp; uniform vec4 uPele; uniform float uCorte; uniform float uDetalhe; uniform vec3 uTomPele; uniform float uFio;
float gPalpF = 0.0; float gCab = 0.0; float gFio = 0.0; float gBrilhoFio = 0.0;
float gPoro = 0.0; float gDet = 0.0; float gTZona = 0.0; float gCouro = 0.0; float gRuga = 0.0; float gSuor = 0.0; float gBarro = 0.0;
float hashP(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruidoP(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashP(i), hashP(i + vec2(1, 0)), f.x), mix(hashP(i + vec2(0, 1)), hashP(i + vec2(1, 1)), f.x), f.y); }
${sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  {
    // CAMADA DE DETALHES: a textura menos a versão borrada dela (mip mais alto) = só o fino (ruga, poro, marca).
    // Separada, ela liga/desliga/reforça sem mexer na cor de base do rosto; e vira relevo quando reforçada.
    vec3 lisoD = texture2D(map, vMapUv, 2.5).rgb;
    vec3 fino = sampledDiffuseColor.rgb - lisoD;
    gDet = dot(fino, vec3(0.333));
    // olhos e sobrancelhas ficam como vieram (sem eles nítidos, o rosto perde a identidade)
    float lO = max(abs(uOlho[1].x - uOlho[0].x), 0.02);
    vec2 e0 = (vMapUv - uOlho[0].xy) / lO, e1 = (vMapUv - uOlho[1].xy) / lO;
    float olhos = max(smoothstep(0.55, 0.3, length(e0 * vec2(1.0, 0.9) + vec2(0.0, 0.12))), smoothstep(0.55, 0.3, length(e1 * vec2(1.0, 0.9) + vec2(0.0, 0.12))));
${r.pele ? '    gDet *= 1.0 - olhos;   // olho pintado não vira relevo na pálpebra fechada\n' : ''}    diffuseColor.rgb += fino * (uDetalhe - 1.0) * (${r.pele ? '1.0 - olhos' : 'uDetalhe < 1.0 ? 1.0 - olhos : 1.0'});
  }
  if (uPisca > 0.01) for (int i = 0; i < 2; i++) {
    vec2 e = (vMapUv - uOlho[i].xy) / uOlho[i].zw;           // v cresce pra baixo: -1 = pálpebra de cima
    float x2 = clamp(1.0 - e.x * e.x / 1.1, 0.0, 1.0), topo = -1.35 * x2, base = 1.05 * x2, y = mix(topo, base, uPisca);
    float dentro = smoothstep(1.06, 0.96, abs(e.x)) * smoothstep(topo - 0.5, topo, e.y);
    float w = dentro * (1.0 - smoothstep(y - 0.06, y + 0.06, e.y));
    // (13/12) nos Genesis tom é o multiplicador da pele, não a cor: misturada na pálpebra ela saía clara e esverdeada
    // (o "olho branco" na piscada). A pálpebra deles é a própria pele da foto, lida logo acima do olho, borrada.
    // (a cor vem medida da foto, em corDaPalpebra; sem ela, um ponto acima do olho)
    vec3 corP = ${r.pele ? 'uPalp' : 'uTemPalpG > 0.5 ? uPalpG[i] * diffuse * uPalpK : texture2D(map, uOlho[i].xy + vec2(0.0, -2.3 * uOlho[i].w), 3.0).rgb * diffuse * 0.8'};
    diffuseColor.rgb = mix(diffuseColor.rgb, corP * (0.86 + 0.14 * smoothstep(1.0, -1.0, e.y)), w);
    gPalpF = max(gPalpF, w);   // a pálpebra fechada é fosca (em cima do globo do olho, de frente pra luz, ela brilhava e lia clara e cinza)
    diffuseColor.rgb *= 1.0 - 0.75 * dentro * (1.0 - smoothstep(0.10, 0.28, abs(e.y - y))) * smoothstep(0.15, 0.5, uPisca);
  }
  {
    // Pele: poro (relevo fino que só aparece de perto) e zona T (testa, nariz) mais lisa e com brilho de suor.
    vec2 olhoM = 0.5 * (uOlho[0].xy + uOlho[1].xy), dOlho = vMapUv - olhoM;
    float lOlho = max(abs(uOlho[1].x - uOlho[0].x), 0.02);
    float testa = smoothstep(-0.2, -0.9, dOlho.y / lOlho) * smoothstep(1.6, 0.6, abs(dOlho.x) / lOlho);
    float nariz = smoothstep(0.42, 0.12, abs(dOlho.x) / lOlho) * smoothstep(-0.1, 0.25, dOlho.y / lOlho) * smoothstep(${r.criado ? '0.85, 0.68' : '1.4, 0.9'}, dOlho.y / lOlho);   // rosto da foto: o brilho do nariz não desce pro bigode (lia cinza)
    gTZona = max(testa, nariz);
    // Couro cabeludo (bem acima da testa): cabelo raspado/pintado é fosco — sem isto vira capacete de plástico.
    gCouro = smoothstep(-1.55, -2.25, dOlho.y / lOlho);
    if (uFio > 0.001) {
      // CABELO PINTADO NO COURO: o corte curto/crespo vem da foto pintado na cabeça, liso e com o brilho da foto — de
      // longe e de perto lia como capacete. Onde o couro é bem mais escuro que a pele (acima da testa e nas laterais),
      // vira fio: grão de cachinho (claro/escuro), fosco e com relevo; a borda (linha do cabelo) se desfaz em fios.
      float fyC = dOlho.y / lOlho, fxC = abs(dOlho.x) / lOlho;
      float regiao = max(smoothstep(-0.75, -1.05, fyC), smoothstep(1.45, 1.85, fxC) * smoothstep(0.9, 0.4, fyC));
      float lumP = dot(sampledDiffuseColor.rgb, vec3(0.3, 0.59, 0.11)), lumT = max(dot(uTomPele, vec3(0.3, 0.59, 0.11)), 1e-3);
      vec2 qc = vMapUv * 1150.0;
      float grao = ruidoP(qc) * 0.55 + ruidoP(qc * 2.3 + 7.0) * 0.3 + ruidoP(qc * 0.35) * 0.15;
      float escuro = smoothstep(${r.pele ? '0.36, 0.20' : '0.62, 0.36'}, lumP / lumT + 0.35 * (grao - 0.5));
      gCab = regiao * escuro * uFio;
      ${r.criado ? `// BARBA (rosto da foto, 24/12): abaixo do nariz, o que é bem mais escuro que a pele é pelo — fosco e com grão.
      // Com o brilho da pele (rugosidade 0,78) a barba escura refletia o céu e lia cinza-esverdeada.
      // a referência é a bochecha (debaixo de cada olho, borrada): no rosto criado o uTomPele é multiplicador, não cor
      vec3 boch = 0.5 * (texture2D(map, uOlho[0].xy + vec2(0.0, 0.5 * lOlho), 4.0).rgb + texture2D(map, uOlho[1].xy + vec2(0.0, 0.5 * lOlho), 4.0).rgb);
      float lumB = max(dot(boch, vec3(0.3, 0.59, 0.11)), 1e-3);
      float escuroB = smoothstep(0.55, 0.3, lumP / lumB + 0.2 * (grao - 0.5));
      gCab = max(gCab, smoothstep(0.6, 0.78, fyC) * escuroB * uFio);` : ''}
      float perto = 1.0 - smoothstep(0.4, 1.0, max(fwidth(qc.x), fwidth(qc.y)));   // grão só onde tem pixel pra ele
      diffuseColor.rgb *= mix(1.0, 0.5 + 1.0 * grao, gCab * mix(0.35, 1.0, perto));
      gFio = (grao - 0.5) * gCab * perto;
      gBrilhoFio = pow(clamp(grao, 0.0, 1.0), 3.0) * gCab;   // o topo de cada cachinho brilha; o vão entre eles, não
    }
    vec2 q = vMapUv * 1400.0;
    float some = 1.0 - smoothstep(0.35, 0.9, max(fwidth(q.x), fwidth(q.y)));
    gPoro = (ruidoP(q) * 0.65 + ruidoP(q * 2.7) * 0.35 - 0.5) * some;
    // ── camadas do motor do rosto (coordenadas do rosto: x em larguras de olho, y pra baixo a partir da linha dos olhos)
    vec2 f = vec2(dOlho.x, dOlho.y) / lOlho;
    if (uPele.x > 0.001) {
      // rugas: pés de galinha (canto de fora dos olhos), testa (linhas horizontais), sulco nariz–boca
      float galinha = smoothstep(0.55, 0.75, abs(f.x)) * smoothstep(1.25, 0.8, abs(f.x)) * smoothstep(0.35, 0.0, abs(f.y + 0.02))
                    * (0.5 + 0.5 * sin(atan(f.y, abs(f.x) - 0.55) * 22.0));
      float testaR = smoothstep(-0.75, -1.05, f.y) * smoothstep(-1.75, -1.35, f.y) * smoothstep(1.0, 0.5, abs(f.x))
                   * pow(0.5 + 0.5 * sin(f.y * 30.0 + ruidoP(vec2(f.x * 4.0, 0.0)) * 2.0), 2.0);
      float sx = abs(f.x) - (0.28 + 0.22 * clamp((f.y - 0.55) / 0.6, 0.0, 1.0));
      float sulco = smoothstep(0.06, 0.0, abs(sx)) * smoothstep(0.45, 0.65, f.y) * smoothstep(1.4, 1.1, f.y);
      gRuga = uPele.x * clamp(0.7 * galinha + 1.1 * testaR + 0.9 * sulco, 0.0, 1.0);
      diffuseColor.rgb *= 1.0 - 0.5 * gRuga;
      // pele mais velha: um pouco mais opaca e manchada
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.03, 0.97, 0.94), 0.5 * uPele.x * ruidoP(vMapUv * 90.0));
    }
    if (uPele.w > 0.001) {
      // barba grisalha: o pelo escuro da textura (abaixo da boca/maxilar) clareia para cinza
      // barba grisalha: só os pelos (pontos escuros e finos da barba por fazer) clareiam, a pele fica
      float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
      float barba = smoothstep(0.8, 1.1, f.y) * smoothstep(1.5, 1.0, abs(f.x)) * step(0.62, ruidoP(vMapUv * 900.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(min(0.75, lum * 1.6 + 0.18)), barba * uPele.w * 0.6);
    }
    if (uPele.y > 0.001) gSuor = uPele.y * (0.55 + 0.45 * smoothstep(0.55, 0.85, ruidoP(vMapUv * 160.0))) * (0.6 + 0.4 * gTZona);
    if (uPele.z > 0.001) {
      // barro: manchas no queixo, bochecha e testa (respingo de carrinho), com borda irregular
      // área: queixo e mandíbula, bochecha de um lado (o do carrinho) e um respingo na testa
      float area = max(max(smoothstep(0.75, 1.15, f.y), smoothstep(0.35, 0.8, f.x) * smoothstep(-0.3, 0.3, f.y)),
                       0.8 * smoothstep(0.35, 0.0, length((f - vec2(0.45, -1.05)) * vec2(1.0, 1.6))));
      float n = ruidoP(vMapUv * 18.0) * 0.55 + ruidoP(vMapUv * 60.0) * 0.3 + ruidoP(vMapUv * 200.0) * 0.15;
      float mancha = smoothstep(0.50, 0.42, n - 0.10 * area * uPele.z);
      gBarro = mancha * clamp(area, 0.0, 1.0) * smoothstep(0.0, 0.3, uPele.z);
      // terra molhada: marrom escuro (valores LINEARES: sRGB ~#4a3220 a #6b4a2e), com grão
      vec3 terra = mix(vec3(0.045, 0.024, 0.011), vec3(0.11, 0.065, 0.028), ruidoP(vMapUv * 300.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, terra, gBarro * 0.95);
    }
    if (uCorte > 0.001) {
      // supercílio aberto (acima da sobrancelha esquerda dele): risco vermelho-escuro com inchaço arroxeado em volta
      vec2 c = f - vec2(-0.62, -0.55);
      float risco = smoothstep(0.05, 0.0, abs(c.y + 0.18 * c.x)) * smoothstep(0.3, 0.16, abs(c.x));
      float roxo = smoothstep(0.42, 0.0, length(c * vec2(0.8, 1.3)));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.85, 0.62, 0.7), roxo * 0.5 * uCorte);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38, 0.03, 0.03), risco * uCorte);
      gSuor = max(gSuor, risco * uCorte);
    }
  }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= 1.0 - 0.85 * gPalpF; reflectedLight.indirectSpecular *= 1.0 - 0.85 * gPalpF;')
      .replace('#include <aomap_fragment>', r.pele ? `#include <aomap_fragment>
 {
   // jogador real (foto): costeleta e couro pintados são fosco — o brilho da pele em cima deles saía cinza-azulado de lado
   // contraluz azulada do estádio deixava o lado do nariz e a têmpora lilás: o brilho puxa pro tom da pele
   reflectedLight.directSpecular *= vec3(0.62, 0.50, 0.40); reflectedLight.indirectSpecular *= vec3(0.75, 0.62, 0.52);
   float cabPintado = smoothstep(0.42, 0.2, dot(sampledDiffuseColor.rgb, vec3(0.3, 0.59, 0.11)) / max(dot(uTomPele, vec3(0.3, 0.59, 0.11)), 1e-3));
   reflectedLight.directSpecular *= 1.0 - 0.9 * cabPintado; reflectedLight.indirectSpecular *= 1.0 - 0.95 * cabPintado;
 }` : '#include <aomap_fragment>')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor - ' + (0.3 * TZ).toFixed(3) + ' * gTZona + 0.10 * gPoro, 0.3, 1.0), 0.97, gCouro);\nroughnessFactor = mix(roughnessFactor, mix(0.95, 0.5, gBrilhoFio), gCab); roughnessFactor = mix(roughnessFactor, 0.22, gSuor); roughnessFactor = mix(roughnessFactor, 1.0, gBarro); roughnessFactor = mix(roughnessFactor, 1.0, gPalpF);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float gAlt = gPoro * 0.00012 + gFio * 0.0016 + gDet * 0.004 * max(uDetalhe - 1.0, 0.0) - gRuga * 0.0007 + gBarro * 0.0002 + gSuor * 0.00006 * ruidoP(vMapUv * 400.0);
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dFdx(gAlt) * r1 + dFdy(gAlt) * r2);
  normal = normalize(abs(det) * normal - grad);
}`)}`;
  };
  return m;
}

/** Piscada a cada 2–6 s: fecha rápido (70 ms), fica fechada 30 ms e abre em 110 ms — quase nunca pega o olho no meio. */
export function piscarSozinho(boneco: THREE.Object3D, t: number, fase: number): void {
  const u = boneco.userData.uPisca as { value: number } | undefined;
  if (!u) return;
  const p = 3.1 + 1.7 * Math.sin(fase * 12.9898), k = (t + fase * 1.7) % p;
  const ss = (a: number, b: number, x: number) => { const y = Math.min(1, Math.max(0, (x - a) / (b - a))); return y * y * (3 - 2 * y); };
  u.value = k < 0.07 ? ss(0, 0.07, k) : k < 0.1 ? 1 : k < 0.21 ? 1 - ss(0.1, 0.21, k) : 0;
}

/** A perna comprada traz a meia BRANCA pintada: sobrava uma faixa acima do meião. Vira pele (uma textura pra todos). */
let pernaLimpa: THREE.CanvasTexture | undefined;
function semMeiaPintada(m: THREE.MeshStandardMaterial): void {
  const im = m.map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!im) return;
  if (!pernaLimpa) {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d')!; x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data, soma: [number, number, number] = [0, 0, 0]; let n = 0;
    const meia = (i: number) => { const r = p[i]!, g = p[i + 1]!, b = p[i + 2]!; return r + g + b > 60 && (b > r * 0.8 || (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b, 1) < 0.2); };
    for (let i = 0; i < p.length; i += 4) if (!meia(i) && p[i]! > 110 && p[i]! > p[i + 2]! * 1.25) { for (let k = 0; k < 3; k++) soma[k as 0 | 1 | 2] += p[i + k]!; n++; }
    if (n) for (let i = 0; i < p.length; i += 4) if (meia(i)) for (let k = 0; k < 3; k++) p[i + k] = soma[k]! / n;
    x.putImageData(d, 0, 0);
    pernaLimpa = new THREE.CanvasTexture(c); pernaLimpa.flipY = false; pernaLimpa.colorSpace = THREE.SRGBColorSpace; pernaLimpa.anisotropy = 4;
  }
  m.map = pernaLimpa;
}

/** Geometria nova que DIVIDE os atributos com a original (só o que for trocado sobe pra placa de novo). */
export function mesmaMalha(o: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setIndex(o.index);
  for (const k of Object.keys(o.attributes)) g.setAttribute(k, o.attributes[k]!);
  for (const q of o.groups) g.addGroup(q.start, q.count, q.materialIndex);
  if (o.userData.indiceDeLonge) g.userData.indiceDeLonge = o.userData.indiceDeLonge;
  return g;
}

/** Chamar DEPOIS de vestir: troca forma e textura da cabeça e prende o cabelo no osso da cabeça. */
/** Peças prontas de cada rosto: o segundo corpo do mesmo jogador reusa geometria e material (sem trava na troca). */
interface Pronto { geo: Map<string, THREE.BufferGeometry>; mat?: THREE.MeshStandardMaterial; pisca?: { value: number }; cabelo?: { h: THREE.BufferGeometry; m: THREE.Material }[] }
const prontos = new WeakMap<RostoDigital, Pronto>();
let segundaPele: THREE.MeshStandardMaterial | undefined;
const comCor0 = <M extends THREE.MeshStandardMaterial>(m: M): M => { m.userData.cor0 = m.color.clone(); return m; };

export function aplicarRostoDigital(boneco: THREE.Object3D, r: RostoDigital, prenderCabelo = true): THREE.Object3D[] {
  let pr = prontos.get(r);
  if (!pr) { pr = { geo: new Map() }; prontos.set(r, pr); }
  const P = pr;
  let cab: THREE.SkinnedMesh | undefined;
  boneco.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const nome = String(m.userData.matOriginal ?? '');
    if (ehPeca(nome, 'cabeca')) cab = m;
    if (nome.startsWith('cabelo_')) m.visible = false;
    // braço e perna com o mesmo fosco do rosto (com o brilho da base, a pele escura lia mais clara que o rosto)
    if (ehPeca(nome, 'braco|perna')) { const mm = m.material as THREE.MeshStandardMaterial; mm.roughness = 0.88; mm.envMapIntensity = 0.8; }
    if (CORPO_COMPRADO && ehPeca(nome, 'perna') && !(m.material as THREE.Material).userData.atleta) semMeiaPintada(m.material as THREE.MeshStandardMaterial);
    // goleiro: a manga longa vira SEGUNDA PELE preta (na cor da camisa, o degrau da manga curta lia como braço inchado)
    if (/^manga_/.test(m.name)) m.material = segundaPele ??= comCor0(new THREE.MeshStandardMaterial({ color: '#15161a', roughness: 0.9, envMapIntensity: 0.4 }));
  });
  if (!cab) throw new Error('corpo sem a cabeça do padrão JOHN');
  if (cab.geometry.attributes.position!.count * 3 !== r.forma.length) throw new Error('a forma não é desta cabeça');
  const cabeca = cab;
  let g = P.geo.get(cabeca.geometry.uuid);
  if (!g) {
    g = mesmaMalha(cabeca.geometry);
    g.setAttribute('position', new THREE.BufferAttribute(r.forma, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.normal, 3));
    P.geo.set(cabeca.geometry.uuid, g);
  }
  cabeca.geometry = g;   // (os pesos de morph da malha ficam: sem morph na geometria não fazem nada)
  if (!P.mat) { P.mat = comCor0(materialDoRosto(r, boneco)); P.pisca = boneco.userData.uPisca as { value: number }; }
  cabeca.material = P.mat; boneco.userData.uPisca = P.pisca; Object.assign(boneco.userData, P.mat.userData.camadas);
  if (!prenderCabelo) return [];
  const osso = cabeca.skeleton.bones.findIndex((b) => b.name.endsWith('Head'));
  const postas: THREE.Object3D[] = [];
  const por = (h: THREE.BufferGeometry, mat: THREE.Material) => {
    const s = new THREE.SkinnedMesh(h, mat);
    if (mat.userData.uGrisalho) boneco.userData.uGrisalho = mat.userData.uGrisalho;
    s.bind(cabeca.skeleton, cabeca.bindMatrix); s.frustumCulled = false; s.castShadow = r.sombraDoCabelo; if (mat.userData.profundidade && !FIO_ANTIGO) s.customDepthMaterial = mat.userData.profundidade as THREE.Material; s.userData.semSombra = !r.sombraDoCabelo; s.receiveShadow = true;
    s.position.copy(cabeca.position); s.quaternion.copy(cabeca.quaternion); s.scale.copy(cabeca.scale);
    cabeca.parent!.add(s); postas.push(s);
  };
  if (P.cabelo) { for (const x of P.cabelo) por(x.h, x.m); return postas; }
  P.cabelo = [];
  const prender = (p: number[], n: number[], i: number[], mat: THREE.Material, u?: number[], tom?: number[]) => {
    const q = p.length / 3, h = new THREE.BufferGeometry(), si = new Uint16Array(q * 4), sw = new Float32Array(q * 4);
    for (let k = 0; k < q; k++) { si[k * 4] = osso; sw[k * 4] = 1; }
    h.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    if (u) h.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    if (tom) h.setAttribute('tomMecha', new THREE.Float32BufferAttribute(tom, 1));
    h.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); h.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); h.setIndex(i);
    P.cabelo!.push({ h, m: mat }); por(h, mat);
  };
  const c = r.cabelo;
  // a franja sai da casca: recorte duro (alphaTest) engrossava o fio fino; ela mistura com a testa por transparência
  const corpo = c.i.length - (c.franja ?? 0);
  if (corpo) prender(c.p, c.n, corpo === c.i.length ? c.i : c.i.slice(0, corpo), comCor0(materialDoCabelo(c)), c.u, c.c);
  if (c.franja) prender(c.p, c.n, c.i.slice(corpo), comCor0(materialDoCabelo(c, true)), c.u, c.c);
  if (c.faixa.i.length) prender(c.faixa.p, c.faixa.n, c.faixa.i, comCor0(new THREE.MeshStandardMaterial({ color: '#0d0d0e', roughness: 0.95, envMapIntensity: 0.3, side: THREE.DoubleSide })));
  return postas;
}

/** Trança: espiral com ruído fino (dread). */
let tranca: THREE.DataTexture | undefined;
function texturaDeTranca(): THREE.DataTexture {
  if (tranca) return tranca;
  const L = 128, d = new Uint8Array(L * L * 4); let s = 5;
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = 0.45 + 0.35 * Math.abs(Math.sin(Math.PI * (x / L + (y / L) * 2))) + 0.3 * (s / 4294967296), k = (y * L + x) * 4;
    d[k] = d[k + 1] = d[k + 2] = Math.min(255, 255 * v * 0.9); d[k + 3] = 255;
  }
  tranca = new THREE.DataTexture(d, L, L); tranca.wrapS = tranca.wrapT = THREE.RepeatWrapping; tranca.magFilter = THREE.LinearFilter; tranca.minFilter = THREE.LinearMipmapLinearFilter; tranca.generateMipmaps = true; tranca.needsUpdate = true;
  return tranca;
}

