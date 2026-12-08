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
interface Cabelo { tipo: 'lamina' | 'dread'; cor: number[]; /** Cor da mecha tingida: os vértices dela têm tom 2,5. */ mecha?: number[]; p: number[]; n: number[]; u: number[]; c: number[]; i: number[]; faixa: { p: number[]; n: number[]; i: number[] } }
export interface RostoDigital { forma: Float32Array; normal: Float32Array; rosto: THREE.Texture; cabelo: Cabelo; tom: number[]; olhos: number[][]; palp: number[]; /** Na partida só o dread faz sombra: a da mecha curta cai em cima da da cabeça. */ sombraDoCabelo: boolean }

async function baixar(url: string): Promise<Response> { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r; }

/** Lê o binário de scripts/digitalizar/cabelo-leve.mts. */
async function carregarCabelo(nome: string): Promise<Cabelo> {
  const a = await (await baixar(`${PASTA}${nome}.bin`)).arrayBuffer(), n = new DataView(a).getUint32(0, true);
  if (n > 4096 || new Uint8Array(a, 4, 1)[0] !== 123) throw new Error(`${nome}.bin não veio`);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 4, n))) as { tipo: Cabelo['tipo']; cor: number[]; mecha?: number[]; b: Record<string, [number, number]> };
  const f = (k: string, T: { new (b: ArrayBuffer): ArrayLike<number> }, s: number): number[] => Array.from(new T(a.slice(4 + n + h.b[k]![0], 4 + n + h.b[k]![0] + h.b[k]![1])), (x) => x / s);
  return { tipo: h.tipo, cor: h.cor, mecha: h.mecha, p: f('p', Int16Array, 16000), n: f('n', Int8Array, 127), u: f('u', Int16Array, 3000), c: f('c', Uint8Array, 100), i: f('i', Uint16Array, 1), faixa: { p: f('fp', Int16Array, 16000), n: f('fn', Int8Array, 127), i: f('fi', Uint16Array, 1) } };
}

/** `alta`: textura de 2048 (close do laboratório); na partida vai a de 1024 (¼ da memória, o rosto tem poucos pixels). */
export async function carregarRosto(id: string, alta = true): Promise<RostoDigital> {
  const bin = async (n: string) => new Float32Array(await (await baixar(`${PASTA}${n}_${id}.bin`)).arrayBuffer());
  const [forma, normal, rosto, cabelo, t] = await Promise.all([bin('forma'), bin('normal'), new THREE.TextureLoader().loadAsync(`${PASTA}rosto${alta ? '' : '1k'}_${id}.jpg`),
    carregarCabelo(`cabelo_${alta ? '' : 'meio_'}${id}`), baixar(`${PASTA}tom_${id}.json`).then((r) => r.json() as Promise<{ tom: number[]; olhos: number[][]; palp: number[] }>)]);
  rosto.flipY = false; rosto.colorSpace = THREE.SRGBColorSpace; rosto.anisotropy = 8;
  return { forma, normal, rosto, cabelo, tom: t.tom, olhos: t.olhos, palp: t.palp, sombraDoCabelo: alta || cabelo.tipo === 'dread' };
}

/** O cabelo simplificado do corpo leve (scripts/digitalizar/cabelo-leve.mts). */
export const carregarCabeloLeve = (id: string): Promise<Cabelo> => carregarCabelo(`cabelo_leve_${id}`);
export const texturaDoCabelo = (tipo: 'lamina' | 'dread'): THREE.Texture => (tipo === 'lamina' ? texturaDeFio() : texturaDeTranca());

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
    const x0 = c * C + 5 + rd() * (C - 10), alvo = c * C + C / 2 + (x0 - c * C - C / 2) * (0.35 + rd() * 0.5), fim = L * (0.62 + 0.38 * rd()), v = 70 + 185 * rd(), fs = rd() * 6, amp = rd() * 3;
    for (let y = 0; y < fim; y += 0.8) { const t = y / fim, x = x0 + (alvo - x0) * t * t + amp * Math.sin(t * 5 + fs) * t; ponto(Math.max(c * C + 3, Math.min(c * C + C - 4, x)), y, 1.9 * (1 - 0.75 * t), v); }
  }
  for (let c = 4; c < 6; c++) for (let n = 0; n < 15; n++) {
    const cx = c * C + 14 + rd() * (C - 28), cy0 = rd() * L * 0.3, r = 6 + rd() * 7, v = 60 + 195 * rd(), voltas = 3 + rd() * 3, sobe = L * (0.4 + 0.3 * rd()), fs = rd() * 6;
    for (let t = 0; t < 1; t += 0.0016) ponto(Math.max(c * C + 3, Math.min((c + 1) * C - 4, cx + r * Math.cos(t * voltas * 6.28 + fs))), cy0 + sobe * t + r * 5 * Math.sin(t * voltas * 6.28 + fs) * 0.6 + r * 3, 1.7, v);
  }
  fio = new THREE.DataTexture(d, L, L); fio.magFilter = THREE.LinearFilter; fio.minFilter = THREE.LinearMipmapLinearFilter; fio.generateMipmaps = true; fio.anisotropy = 8; fio.needsUpdate = true;
  return fio;
}

/** Cabelo: sombra pela normal do couro nos dois lados da lâmina (sem inverter no verso) e tom por mecha. */
function materialDoCabelo(c: Cabelo): THREE.MeshStandardMaterial {
  const lam = c.tipo === 'lamina', k = lam ? 1.9 : 2.2;
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(c.cor[0]! * k, c.cor[1]! * k, c.cor[2]! * k), map: lam ? texturaDeFio() : texturaDeTranca(), roughness: lam ? 0.88 : 0.95, envMapIntensity: 0.3, side: lam ? THREE.DoubleSide : THREE.FrontSide, alphaTest: lam ? 0.3 : 0, alphaToCoverage: lam });
  m.customProgramCacheKey = () => `cabelo-digital-2-${c.tipo}`;
  const uMecha = { value: new THREE.Color(...((c.mecha ?? [0, 0, 0]) as [number, number, number])) };
  // Caixa do cabelo (espaço da cabeça): o degradê raspa as laterais de baixo e a nuca.
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < c.p.length; i += 3) { x0 = Math.min(x0, c.p[i]!); x1 = Math.max(x1, c.p[i]!); y0 = Math.min(y0, c.p[i + 1]!); y1 = Math.max(y1, c.p[i + 1]!); }
  const uCaixa = { value: new THREE.Vector4((x0 + x1) / 2, Math.max(1e-3, (x1 - x0) / 2), y0, Math.max(1e-3, y1 - y0)) };
  const fade = lam && c.mecha ? 1 : 0;   // só o corte curto com mecha (o 001); os outros cortes ficam como vieram
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMecha = uMecha; sh.uniforms.uCaixa = uCaixa;
    sh.vertexShader = `attribute float tomMecha; varying float vTom; varying vec3 vPosCab;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTom = tomMecha; vPosCab = position;')}`;
    sh.fragmentShader = `varying float vTom; varying vec3 vPosCab; uniform vec3 uMecha; uniform vec4 uCaixa;\n${sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
 float fio = dot(sampledDiffuseColor.rgb, vec3(0.333));
 // mecha tingida: vermelho fechado com o claro/escuro de cada fio (antes era uma mancha chapada)
 diffuseColor.rgb = vTom > 2.3 ? uMecha * (0.45 + 1.5 * fio * fio) : diffuseColor.rgb * vTom;${lam ? '' : ' diffuseColor.rgb *= mix(vec3(1.0), vec3(2.3, 1.45, 0.85), smoothstep(0.85, 1.7, vTom));'}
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
   totalEmissiveRadiance += diffuseColor.rgb * 0.18 * pow(rasa, 4.0);
 }`)}`;
  };
  return m;
}

/**
 * Rosto que pisca: o olho é pintura, então a pálpebra desce no shader, dentro da elipse de cada olho (na UV), com a
 * linha dos cílios. `boneco.userData.piscar` (0–1) manda; `piscarSozinho` cuida do ritmo.
 */
function materialDoRosto(r: RostoDigital, boneco: THREE.Object3D): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: r.rosto, roughness: 0.78, envMapIntensity: 0.8, side: THREE.DoubleSide });
  // `palp` e `tom` vêm medidos da foto (sRGB): sem converter, a pálpebra entrava ~2× mais clara que a pele (olho "branco" na piscada)
  const palp = new THREE.Color().setRGB(...(r.palp as [number, number, number]), THREE.SRGBColorSpace);
  const tom = new THREE.Color().setRGB(...(r.tom.map((x) => Math.min(1, x)) as [number, number, number]), THREE.SRGBColorSpace);
  palp.lerp(tom.multiplyScalar(0.8), 0.45);   // pálpebra = pele em volta do olho, um pouco mais escura
  const u = { uPisca: { value: 0 }, uOlho: { value: r.olhos.map((o) => new THREE.Vector4(o[0], o[1], o[2], o[3])) }, uPalp: { value: palp } };
  boneco.userData.uPisca = u.uPisca;
  m.customProgramCacheKey = () => 'rosto-digital-2';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = `uniform float uPisca; uniform vec4 uOlho[2]; uniform vec3 uPalp;
float gPoro = 0.0; float gTZona = 0.0;
float hashP(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruidoP(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashP(i), hashP(i + vec2(1, 0)), f.x), mix(hashP(i + vec2(0, 1)), hashP(i + vec2(1, 1)), f.x), f.y); }
${sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  if (uPisca > 0.01) for (int i = 0; i < 2; i++) {
    vec2 e = (vMapUv - uOlho[i].xy) / uOlho[i].zw;           // v cresce pra baixo: -1 = pálpebra de cima
    float x2 = clamp(1.0 - e.x * e.x / 1.1, 0.0, 1.0), topo = -1.35 * x2, base = 1.05 * x2, y = mix(topo, base, uPisca);
    float dentro = smoothstep(1.06, 0.96, abs(e.x)) * smoothstep(topo - 0.5, topo, e.y);
    float w = dentro * (1.0 - smoothstep(y - 0.06, y + 0.06, e.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, uPalp * (0.86 + 0.14 * smoothstep(1.0, -1.0, e.y)), w);
    diffuseColor.rgb *= 1.0 - 0.75 * dentro * (1.0 - smoothstep(0.10, 0.28, abs(e.y - y))) * smoothstep(0.15, 0.5, uPisca);
  }
  {
    // Pele: poro (relevo fino que só aparece de perto) e zona T (testa, nariz) mais lisa e com brilho de suor.
    vec2 olhoM = 0.5 * (uOlho[0].xy + uOlho[1].xy), dOlho = vMapUv - olhoM;
    float lOlho = max(abs(uOlho[1].x - uOlho[0].x), 0.02);
    float testa = smoothstep(-0.2, -0.9, dOlho.y / lOlho) * smoothstep(1.6, 0.6, abs(dOlho.x) / lOlho);
    float nariz = smoothstep(0.42, 0.12, abs(dOlho.x) / lOlho) * smoothstep(-0.1, 0.25, dOlho.y / lOlho) * smoothstep(1.4, 0.9, dOlho.y / lOlho);
    gTZona = max(testa, nariz);
    vec2 q = vMapUv * 1400.0;
    float some = 1.0 - smoothstep(0.35, 0.9, max(fwidth(q.x), fwidth(q.y)));
    gPoro = (ruidoP(q) * 0.65 + ruidoP(q * 2.7) * 0.35 - 0.5) * some;
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - 0.30 * gTZona + 0.10 * gPoro, 0.3, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float gAlt = gPoro * 0.00012;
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
    if (CORPO_COMPRADO && ehPeca(nome, 'perna')) semMeiaPintada(m.material as THREE.MeshStandardMaterial);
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
  cabeca.material = P.mat; boneco.userData.uPisca = P.pisca;
  if (!prenderCabelo) return [];
  const osso = cabeca.skeleton.bones.findIndex((b) => b.name.endsWith('Head'));
  const postas: THREE.Object3D[] = [];
  const por = (h: THREE.BufferGeometry, mat: THREE.Material) => {
    const s = new THREE.SkinnedMesh(h, mat);
    s.bind(cabeca.skeleton, cabeca.bindMatrix); s.frustumCulled = false; s.castShadow = r.sombraDoCabelo; s.userData.semSombra = !r.sombraDoCabelo; s.receiveShadow = true;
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
  if (c.i.length) prender(c.p, c.n, c.i, comCor0(materialDoCabelo(c)), c.u, c.c);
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

