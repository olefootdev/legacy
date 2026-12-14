/**
 * CORPO DE ATLETA (12/12/2026, docs/PLANO-CORPO-ATLETA.md) — o JOHN com corpo de jogador, por cima do arquivo:
 *
 *   malha      perna e calção com 4× os triângulos, músculo e joelho esculpidos, bainha com espessura (uma vez por geometria)
 *   pele       braço e perna: sombra pintada fora, poro/veia/pelo, marca de sol, sombra sob a roupa, suor, barro, rubor
 *   movimento  joelho e cotovelo dobram sem afundar, músculo contrai, barra do calção e da camisa balançam, peito respira
 *   uniforme   dobras que seguem a pose, pano molhado, barro no calção e no meião
 *   chuteira   couro com relevo, costura, "Ó" do Olefoot no lugar do símbolo do arquivo, três modelos
 *
 * Tudo sai do arquivo do JOHN em tempo de execução: nenhuma arte nova pra publicar. A roupa e a pele usam a posição de
 * repouso (`vRep`, a mesma de uniforme3d.ts). `?corpo=0` desliga tudo (comparar antes × depois).
 */
import * as THREE from 'three';
import type { Marcos, Uniforme } from './uniforme3d';

export const corpoLigado = (): boolean => typeof location === 'undefined' || !/[?&]corpo=0/.test(location.search);
const nomeDe = (m: THREE.Mesh): string => ((m.userData.matOriginal as string | undefined) ?? (m.material as THREE.Material).name ?? '').toLowerCase();
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ── MALHA ────────────────────────────────────────────────────────────────────────────────────────────────────────
type Campos = Record<string, { n: number; v: number[]; tipo: THREE.TypedArray; norm: boolean }>;
function abrir(g: THREE.BufferGeometry): { c: Campos; i: number[] } {
  const c: Campos = {};
  for (const k of Object.keys(g.attributes)) {
    const a = g.attributes[k] as THREE.BufferAttribute, v: number[] = [];
    for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) v.push(a.getComponent(i, j));
    c[k] = { n: a.itemSize, v, tipo: a.array, norm: a.normalized };
  }
  const i = g.index ? Array.from(g.index.array) : Array.from({ length: c.position!.v.length / 3 }, (_, k) => k);
  return { c, i };
}
function fechar(g: THREE.BufferGeometry, c: Campos, i: number[]): void {
  for (const k of Object.keys(c)) {
    const { n, v, tipo, norm } = c[k]!;
    const flut = k === 'position' || k === 'normal' || k === 'uv' || k === 'skinWeight';
    if (flut) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(v), n));
    else {
      const T = tipo.constructor as new (x: number) => THREE.TypedArray, arr = new T(v.length), a = new THREE.BufferAttribute(arr, n, norm);
      for (let q = 0; q < v.length; q++) a.setComponent(Math.floor(q / n), q % n, v[q]!);
      g.setAttribute(k, a);
    }
  }
  g.setIndex(i); g.computeBoundingBox(); g.computeBoundingSphere();
}
const chaveP = (p: number[], i: number) => `${Math.round(p[i * 3]! * 2e4)}|${Math.round(p[i * 3 + 1]! * 2e4)}|${Math.round(p[i * 3 + 2]! * 2e4)}`;

/** A normal de pontos iguais (emenda de textura) vira uma só: sem isso a subdivisão abriria fresta. */
function soldarNormais(c: Campos): void {
  const p = c.position!.v, n = c.normal!.v, s = new Map<string, [number, number, number]>();
  for (let i = 0; i < p.length / 3; i++) { const k = chaveP(p, i), a = s.get(k) ?? [0, 0, 0]; for (let q = 0; q < 3; q++) a[q as 0] += n[i * 3 + q]!; s.set(k, a); }
  for (let i = 0; i < p.length / 3; i++) { const a = s.get(chaveP(p, i))!, l = Math.hypot(...a) || 1; for (let q = 0; q < 3; q++) n[i * 3 + q] = a[q as 0] / l; }
}
function normaisDaForma(c: Campos, idx: number[]): void {
  const p = c.position!.v, n = c.normal!.v.fill(0), u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, d] = [idx[t]! * 3, idx[t + 1]! * 3, idx[t + 2]! * 3];
    u.set(p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!); v.set(p[d]! - p[a]!, p[d + 1]! - p[a + 1]!, p[d + 2]! - p[a + 2]!); u.cross(v);
    for (const k of [a, b, d]) { n[k]! += u.x; n[k + 1]! += u.y; n[k + 2]! += u.z; }
  }
  soldarNormais(c);
}

/** 1 triângulo → 4; o ponto novo vai pra cima da curva que as normais pedem (tesselação de Phong): os antigos não saem do lugar. */
function subdividir(c: Campos, idx: number[], alfa = 0.75): number[] {
  soldarNormais(c);
  const meio = new Map<number, number>(), total0 = c.position!.v.length / 3, P = c.position!.v, N = c.normal!.v;
  const ponto = (a: number, b: number): number => {
    const k = Math.min(a, b) * total0 + Math.max(a, b), ja = meio.get(k);
    if (ja !== undefined) return ja;
    const novo = P.length / 3; meio.set(k, novo);
    const m = [0, 1, 2].map((q) => (P[a * 3 + q]! + P[b * 3 + q]!) / 2);
    const da = [0, 1, 2].reduce((s, q) => s + (m[q]! - P[a * 3 + q]!) * N[a * 3 + q]!, 0), db = [0, 1, 2].reduce((s, q) => s + (m[q]! - P[b * 3 + q]!) * N[b * 3 + q]!, 0);
    for (const nome of Object.keys(c)) {
      const { n, v } = c[nome]!;
      if (nome === 'position') for (let q = 0; q < 3; q++) v.push(m[q]! - (alfa * (da * N[a * 3 + q]! + db * N[b * 3 + q]!)) / 2);
      else if (nome === 'skinIndex') continue;
      else if (nome === 'skinWeight') {
        const I = c.skinIndex!, s = new Map<number, number>();
        for (const x of [a, b]) for (let q = 0; q < n; q++) { const w = v[x * n + q]!; if (w > 0) s.set(I.v[x * n + q]!, (s.get(I.v[x * n + q]!) ?? 0) + w / 2); }
        const o = [...s].sort((x, y) => y[1] - x[1]).slice(0, 4), t = o.reduce((x, y) => x + y[1], 0) || 1;
        for (let q = 0; q < 4; q++) { I.v.push(o[q]?.[0] ?? 0); v.push((o[q]?.[1] ?? 0) / t); }
      } else for (let q = 0; q < n; q++) v.push((v[a * n + q]! + v[b * n + q]!) / 2);
    }
    const l = Math.hypot(N[novo * 3]!, N[novo * 3 + 1]!, N[novo * 3 + 2]!) || 1;
    for (let q = 0; q < 3; q++) N[novo * 3 + q]! /= l;
    return novo;
  };
  const out: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, d] = [idx[t]!, idx[t + 1]!, idx[t + 2]!], x = ponto(a, b), y = ponto(b, d), z = ponto(d, a);
    out.push(a, x, z, x, b, y, z, y, d, x, y, z);
  }
  return out;
}

/** Bordas abertas da malha, em pares de vértices (na ordem da face). */
function bordas(c: Campos, idx: number[]): [number, number][] {
  const p = c.position!.v, vistos = new Map<string, number>(), par = (a: number, b: number) => { const x = chaveP(p, a), y = chaveP(p, b); return x < y ? `${x}/${y}` : `${y}/${x}`; };
  for (let t = 0; t < idx.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) { const k = par(idx[t + a]!, idx[t + b]!); vistos.set(k, (vistos.get(k) ?? 0) + 1); }
  const r: [number, number][] = [];
  for (let t = 0; t < idx.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) if (vistos.get(par(idx[t + a]!, idx[t + b]!)) === 1) r.push([idx[t + a]!, idx[t + b]!]);
  return r;
}

/** Peça espelhada no arquivo vem do avesso, face e normal (o meião direito): vira pra fora do eixo da peça. */
function desvirar(c: Campos, idx: number[]): void {
  const p = c.position!.v, n = c.normal!.v, u = new THREE.Vector3(), v = new THREE.Vector3(); let s = 0, mx = 0, mz = 0;
  for (let k = 0; k < p.length; k += 3) { mx += p[k]!; mz += p[k + 2]!; } mx /= p.length / 3; mz /= p.length / 3;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, d] = [idx[t]! * 3, idx[t + 1]! * 3, idx[t + 2]! * 3];
    u.set(p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!); v.set(p[d]! - p[a]!, p[d + 1]! - p[a + 1]!, p[d + 2]! - p[a + 2]!); u.cross(v);
    s += u.x * (p[a]! - mx) + u.z * (p[a + 2]! - mz);
  }
  if (s < 0) for (let t = 0; t < idx.length; t += 3) { const q = idx[t + 1]!; idx[t + 1] = idx[t + 2]!; idx[t + 2] = q; }
  if (s < 0) for (let k = 0; k < n.length; k++) n[k] = -n[k]!;
}

/** A barra ganha espessura: o pano vira pra dentro (grossura + forro), na direção do meio da boca. O vazio da barra some. */
function bainha(c: Campos, idx: number[], quais: (y: number) => boolean, grossura: number, forro: number, separa = true): void {
  const p = c.position!.v, boca = bordas(c, idx).filter(([a, b]) => quais(p[a * 3 + 1]!) && quais(p[b * 3 + 1]!)), centro = new Map<number, [number, number]>();
  for (const l of [1, -1]) { let x = 0, z = 0, k = 0; for (const [a] of boca) if (!separa || p[a * 3]! * l >= 0) { x += p[a * 3]!; z += p[a * 3 + 2]!; k++; } centro.set(l, [x / (k || 1), z / (k || 1)]); }
  const anel = (v: number, dentro: number, sobe: number, nrm: 'baixo' | 'dentro'): number => {
    const novo = p.length / 3, m = centro.get(p[v * 3]! < 0 && separa ? -1 : 1)!, n = [p[v * 3]! - m[0], 0, p[v * 3 + 2]! - m[1]], l = Math.hypot(n[0]!, n[2]!) || 1;
    for (const k of Object.keys(c)) {
      const { n: t, v: a } = c[k]!;
      if (k === 'position') a.push(p[v * 3]! - (n[0]! / l) * dentro, p[v * 3 + 1]! + sobe, p[v * 3 + 2]! - (n[2]! / l) * dentro);
      else if (k === 'normal') { if (nrm === 'baixo') a.push(0, -1, 0); else a.push(-n[0]! / l, 0, -n[2]! / l); }
      else for (let q = 0; q < t; q++) a.push(a[v * t + q]!);
    }
    return novo;
  };
  const cache = new Map<string, [number, number, number]>(), de = (v: number) => {
    const k = chaveP(p, v); let r = cache.get(k);
    if (!r) { r = [anel(v, 0, 0, 'baixo'), anel(v, grossura, 0.0004, 'baixo'), anel(v, grossura * 1.5, forro, 'dentro')]; cache.set(k, r); }
    return r;
  };
  for (const [a, b] of boca) {
    const A = de(a), B = de(b);
    for (const q of [0, 1] as const) idx.push(B[q], A[q], B[q + 1]!, A[q], A[q + 1]!, B[q + 1]!);
  }
}

// ── MÚSCULO ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** Eixo da perna do JOHN em repouso (medido na malha): altura → centro (|x|, z). */
const EIXO: [number, number, number][] = [[0.10, 0.160, -0.045], [0.30, 0.154, -0.038], [0.42, 0.150, -0.032], [0.46, 0.146, -0.020], [0.50, 0.139, -0.010], [0.54, 0.128, 0.002], [0.60, 0.120, 0.004], [0.66, 0.119, 0.005], [0.76, 0.122, 0.010], [0.96, 0.110, 0.010]];
function eixo(y: number): [number, number] {
  const E = EIXO; let k = 0;
  while (k < E.length - 2 && y > E[k + 1]![0]) k++;
  const a = E[k]!, b = E[k + 1]!, t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
/** [altura, ângulo (0 = frente, + = fora, π = trás), abertura na altura, abertura no ângulo, milímetros] */
type Musculo = [number, number, number, number, number];
const COXA_E_JOELHO: Musculo[] = [
  [0.557, 0.05, 0.021, 0.36, 6.0],     // patela
  [0.512, 0.05, 0.020, 0.17, 3.2],     // tendão da patela
  [0.532, 0.78, 0.018, 0.26, -3.4],    // covinha de fora
  [0.532, -0.72, 0.018, 0.26, -3.4],   // covinha de dentro
  [0.596, 0.05, 0.014, 0.40, -3.0],    // sulco acima da patela (tendão do quadríceps)
  [0.622, -0.78, 0.032, 0.40, 7.5],    // vasto medial (a gota)
  [0.664, 0.74, 0.050, 0.38, 5.0],     // vasto lateral
  [0.706, 0.02, 0.050, 0.34, 3.6],     // reto femoral
  [0.655, -0.18, 0.050, 0.12, -1.8],   // divisão dos vastos
  [0.640, 1.45, 0.060, 0.18, -2.2],    // banda iliotibial
  [0.585, 2.42, 0.050, 0.17, 4.4],     // tendão do bíceps femoral
  [0.585, -2.36, 0.050, 0.17, 4.4],    // tendão do semitendíneo
  [0.552, Math.PI, 0.034, 0.46, -6.5], // cavado atrás do joelho
  [0.690, 2.62, 0.050, 0.30, 4.5], [0.690, -2.62, 0.050, 0.30, 4.0],   // posteriores da coxa
  [0.690, Math.PI, 0.045, 0.14, -2.2],
];
const PANTURRILHA: Musculo[] = [
  [0.392, -2.62, 0.056, 0.46, 7.0],    // gastrocnêmio medial (maior e mais baixo)
  [0.408, 2.66, 0.050, 0.44, 5.0],     // gastrocnêmio lateral
  [0.375, Math.PI, 0.045, 0.14, -2.0],
  [0.290, 2.2, 0.045, 0.5, 1.5], [0.290, -2.2, 0.045, 0.5, 1.5],       // sóleo
  [0.185, Math.PI, 0.050, 0.5, -1.5],
];
const volta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export function musculoDaPerna(y: number, ang: number, lista: Musculo[] = COXA_E_JOELHO): number {
  let s = 0;
  for (const [my, ma, sy, sa, mm] of lista) { const a = (y - my) / sy, b = volta(ang - ma) / sa; s += mm * Math.exp(-0.5 * (a * a + b * b)); }
  return s / 1000;
}
function esculpirPerna(c: Campos, idx: number[], meiao: boolean): void {
  const p = c.position!.v, topo = 0.476, borda = new Set(meiao ? [] : bordas(c, idx).flat().filter((v) => p[v * 3 + 1]! < topo + 0.01).map((v) => chaveP(p, v)));
  // o arquivo tem um degrau de meia na pele (3 mm, y 0,48–0,49): ali o contorno passa a ser o de 2 cm acima
  const anel = new Map<number, [number, number][]>([[1, []], [-1, []]]);
  if (!meiao) for (let i = 0; i < p.length / 3; i++) { const y = p[i * 3 + 1]!; if (y < 0.496 || y > 0.521) continue; const l = p[i * 3]! < 0 ? -1 : 1, [cx, cz] = eixo(y), dx = Math.abs(p[i * 3]!) - cx, dz = p[i * 3 + 2]! - cz; anel.get(l)!.push([Math.atan2(dx, dz), Math.hypot(dx, dz)]); }
  const raioEm = (l: number, a: number) => { let s = 0, w = 0; for (const [b, r] of anel.get(l)!) { const k = Math.exp(-0.5 * (volta(a - b) / 0.22) ** 2); s += r * k; w += k; } return w > 1e-6 ? s / w : 0; };
  for (let i = 0; i < p.length / 3; i++) {
    const l = p[i * 3]! < 0 ? -1 : 1, x = Math.abs(p[i * 3]!), y = p[i * 3 + 1]!, z = p[i * 3 + 2]!, naBorda = borda.has(chaveP(p, i));
    const [cx, cz] = eixo(y), dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz) || 1e-4, ang = Math.atan2(dx, dz);
    const alvo = !meiao && y < 0.508 ? raioEm(l, ang) : 0;
    let d = alvo ? Math.min(0.0004, alvo - r) * sm(0.508, 0.490, y) : 0;
    d += musculoDaPerna(y, ang, meiao ? PANTURRILHA : COXA_E_JOELHO);
    if (!meiao) {
      d -= 0.0065 * sm(0.515, 0.478, y);                       // some por dentro do meião
      d *= y > 0.62 ? 1 - 0.45 * sm(0.66, 0.75, y) : 1;         // debaixo do calção, mais discreto
    } else d += 0.0022 * sm(0.455, 0.476, y);                  // o elástico do meião fica por fora da pele
    const e = (r + d) / r;
    p[i * 3] = l * (cx + dx * e); p[i * 3 + 2] = cz + dz * e;
    if (naBorda) p[i * 3 + 1] = y - 0.016;                      // a pele entra 1,6 cm no meião: dobrar o joelho não abre fresta
  }
}

// camisa: a manga fecha no bíceps (a boca larga lia como sino)
function ajustarManga(c: Campos, mc: Marcos, braco: number[]): void {
  const p = c.position!.v, zona = (x: number) => sm(mc.ombroX + 0.05, mc.punhoX - 0.02, x);
  for (const l of [1, -1]) {
    const pele: [number, number][] = [];
    for (let i = 0; i < braco.length; i += 3) if (braco[i]! * l > mc.punhoX - 0.035 && braco[i]! * l < mc.punhoX + 0.01) pele.push([braco[i + 1]!, braco[i + 2]!]);
    if (pele.length < 8) continue;
    const cy = (Math.min(...pele.map((q) => q[0])) + Math.max(...pele.map((q) => q[0]))) / 2, cz = (Math.min(...pele.map((q) => q[1])) + Math.max(...pele.map((q) => q[1]))) / 2;
    const raio = (a: number) => { let r = 0; for (const [y, z] of pele) r = Math.max(r, (y - cy) * Math.sin(a) + (z - cz) * Math.cos(a)); return r; };
    for (let i = 0; i < p.length / 3; i++) {
      const ax = p[i * 3]! * l; if (ax < mc.ombroX + 0.05) continue;
      const k = zona(ax), dy = p[i * 3 + 1]! - cy, dz = p[i * 3 + 2]! - cz, r = Math.hypot(dy, dz), alvo = raio(Math.atan2(dy, dz)) + 0.0085;
      if (r <= alvo) continue;
      const e = 1 - k * 0.62 * (1 - alvo / r);
      p[i * 3 + 1] = cy + dy * e; p[i * 3 + 2] = cz + dz * e;
    }
  }
}

/** Uma vez por geometria (clones dividem). Chamar DEPOIS do caimento (vestirJusto), que mede a roupa contra a pele do arquivo. */
export function melhorarMalhas(cena: THREE.Object3D, mc: Marcos): void {
  if (!corpoLigado()) return;
  const malhas: THREE.Mesh[] = [], braco: number[] = [];
  cena.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { malhas.push(m); if (/^comprado_braco/.test(nomeDe(m))) { const a = m.geometry.attributes.position!; for (let i = 0; i < a.count; i++) if (Math.abs(a.getX(i)) < mc.punhoX + 0.02) braco.push(a.getX(i), a.getY(i), a.getZ(i)); } } });
  if (!malhas.some((m) => /^comprado_perna/.test(nomeDe(m)))) return;   // só no padrão JOHN: a escultura é medida nele
  for (const m of malhas) {
    const g = m.geometry, n = nomeDe(m);
    if (g.userData.atleta || Object.keys(g.morphAttributes).length) continue;
    const perna = /^comprado_perna/.test(n), meiao = n.startsWith('meiao'), calcao = n.startsWith('calcao'), camisa = n.startsWith('camisa');
    if (!perna && !meiao && !calcao && !camisa) continue;
    g.userData.atleta = true;
    const { c } = abrir(g); let { i } = abrir(g); desvirar(c, i);
    g.userData.indiceDeLonge = [...i];
    if (perna || meiao) { i = subdividir(c, i); esculpirPerna(c, i, meiao); normaisDaForma(c, i); if (meiao) bainha(c, i, (y) => y > 0.46, 0.003, -0.006); }
    if (calcao) {
      // o cós entra: debaixo da camisa ele furava a barra na frente
      const p = c.position!.v; for (let k = 0; k < p.length; k += 3) { const e = 1 - 0.10 * sm(mc.barraY - 0.012, mc.barraY + 0.03, p[k + 1]!); p[k]! *= e; p[k + 2] = 0.005 + (p[k + 2]! - 0.005) * e; }
      i = subdividir(c, i, 0.6); bainha(c, i, (y) => y < mc.ganchoY - 0.05, 0.003, 0.005); }
    if (camisa) { if (braco.length) ajustarManga(c, mc, braco); bainha(c, i, (y) => y < mc.barraY + 0.03, 0.003, 0.005, false); }
    fechar(g, c, i);
  }
}

// ── DE LONGE ─────────────────────────────────────────────────────────────────────────────────────────────────────
// A subdivisão só acrescenta pontos no fim: os triângulos originais, sobre os mesmos pontos (já esculpidos), são a malha de longe.
const deLonge = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const cheia = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const indices = new WeakMap<number[], THREE.BufferAttribute>();
function malhaDeLonge(g: THREE.BufferGeometry): THREE.BufferGeometry | null {
  if (cheia.has(g)) return g;   // já é a de longe
  const i = g.userData.indiceDeLonge as number[] | undefined;
  if (!i) return null;
  let l = deLonge.get(g);
  if (!l) {
    l = new THREE.BufferGeometry();
    // PERFORMANCE (14/12, fundador: "injogável, trava constantemente" num iMac): a de longe divide os PONTOS da cheia,
    // mas nascia com as marcas vazias (`atleta`, `caimento`). Quem era vestido de longe — quase todo mundo na cabine —
    // passava de novo pelo caimento (5–15 s parado, por troca de dono) e pela escultura, e o aperto somava de novo nos
    // mesmos pontos. As marcas agora são as mesmas da cheia.
    l.userData = g.userData;
    for (const k of Object.keys(g.attributes)) l.setAttribute(k, g.attributes[k]!);
    let a = indices.get(i); if (!a) { l.setIndex(i); a = l.index!; indices.set(i, a); }
    l.setIndex(a); l.boundingBox = g.boundingBox; l.boundingSphere = g.boundingSphere;
    deLonge.set(g, l); cheia.set(l, g);
  }
  return l;
}
/** Malha cheia de perto, a original de longe. `px` = altura do atleta na tela. Folga entre ir e voltar pra não ficar trocando. */
export function detalheDoCorpo(boneco: THREE.Object3D, px: number): void {
  const u = boneco.userData as { corpoLonge?: boolean; pecasCorpo?: THREE.Mesh[] };
  const longe = u.corpoLonge ? px < 230 : px < 190;
  if (!longe && !u.corpoLonge) return;
  if (!u.pecasCorpo) { const l: THREE.Mesh[] = []; boneco.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.geometry.userData.indiceDeLonge || cheia.has(m.geometry))) l.push(m); }); u.pecasCorpo = l; }
  u.corpoLonge = longe;
  for (const m of u.pecasCorpo) { const g = longe ? malhaDeLonge(m.geometry) : cheia.get(m.geometry); if (g) m.geometry = g; }
}
/** Antes de trocar de jogador no mesmo corpo: volta a malha cheia. */
export const malhaCheia = (boneco: THREE.Object3D): void => detalheDoCorpo(boneco, Infinity);

// ── ESTADO DO CORPO (por boneco) ─────────────────────────────────────────────────────────────────────────────────
/** Uniforms que todos os materiais do MESMO boneco dividem; `poseDoCorpo` escreve uma vez por quadro. */
export interface EstadoDoCorpo {
  uJoelho: { value: THREE.Vector2 }; uDobra: { value: THREE.Vector2 }; uCoxa: { value: THREE.Vector2 }; uCotovelo: { value: THREE.Vector2 }; uBraco: { value: THREE.Vector2 };
  uTronco: { value: THREE.Vector3 };   // giro, dobra pra frente, respiração
  uBarraCam: { value: THREE.Vector3 }; uBarraE: { value: THREE.Vector3 }; uBarraD: { value: THREE.Vector3 };
  uSuorC: { value: number }; uBarroC: { value: THREE.Vector3 };   // suor; barro no joelho, na roupa, na chuteira
  uTorce: { value: THREE.Vector4 };
  uVirilha: { value: THREE.Vector2 };   // PLAYER FACTORY: quanto cada coxa sobe (0–1) pra a correção da virilha   // MOVIMENTO 2 · etapa 3: quanto o braço (xy = esq, dir) e o punho (zw) torcem (1 − cos)
  uChoque: { value: THREE.Vector2 };   // tremor da coxa/panturrilha no apoio
  uCos: { value: number };   // BATERIA DO CORPO · P11: quanto o tronco dobra ou torce sobre o quadril (0–1): o cós se recolhe debaixo da camisa
}
export function estadoDoCorpo(cena: THREE.Object3D): EstadoDoCorpo {
  return (cena.userData.estadoCorpo ??= {
    uJoelho: { value: new THREE.Vector2() }, uDobra: { value: new THREE.Vector2(99, 99) }, uCoxa: { value: new THREE.Vector2() }, uCotovelo: { value: new THREE.Vector2() }, uBraco: { value: new THREE.Vector2() },
    uTronco: { value: new THREE.Vector3() }, uBarraCam: { value: new THREE.Vector3() }, uBarraE: { value: new THREE.Vector3() }, uBarraD: { value: new THREE.Vector3() },
    uSuorC: { value: 0 }, uBarroC: { value: new THREE.Vector3() }, uChoque: { value: new THREE.Vector2() }, uTorce: { value: new THREE.Vector4() }, uVirilha: { value: new THREE.Vector2() }, uCos: { value: 0 },
  } satisfies EstadoDoCorpo) as EstadoDoCorpo;
}

interface Ossos { ok: boolean; hips: THREE.Object3D; peito: THREE.Object3D; l: { cx: THREE.Object3D; jo: THREE.Object3D; pe: THREE.Object3D; br: THREE.Object3D; an: THREE.Object3D; mao: THREE.Object3D }[]; inv: Map<THREE.Object3D, THREE.Matrix4>; mola: { p: THREE.Vector3; v: THREE.Vector3; vivo: boolean }[]; pe: { y: number; v: number; t: number }[] }
const cacheOssos = new WeakMap<THREE.Object3D, Ossos>();
function ossosDe(raiz: THREE.Object3D): Ossos {
  let r = cacheOssos.get(raiz);
  if (r) return r;
  let sk: THREE.Skeleton | undefined;
  raiz.traverse((o) => { if (!sk && (o as THREE.SkinnedMesh).isSkinnedMesh) sk = (o as THREE.SkinnedMesh).skeleton; });
  const acha = (f: string) => sk?.bones.find((b) => b.name.endsWith(f)) as THREE.Object3D, inv = new Map<THREE.Object3D, THREE.Matrix4>();
  sk?.bones.forEach((b, i) => inv.set(b, sk!.boneInverses[i]!));
  const l = ['Left', 'Right'].map((n) => ({ cx: acha(`${n}UpLeg`), jo: acha(`${n}Leg`), pe: acha(`${n}Foot`), br: acha(`${n}Arm`), an: acha(`${n}ForeArm`), mao: acha(`${n}Hand`) }));
  r = { hips: acha('Hips'), peito: acha('Spine2'), l, inv, ok: false, mola: [0, 1, 2].map(() => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), vivo: false })), pe: [{ y: 0, v: 0, t: 9 }, { y: 0, v: 0, t: 9 }] };
  r.ok = !!r.hips && !!r.peito && l.every((x) => Object.values(x).every(Boolean));
  cacheOssos.set(raiz, r);
  return r;
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), M = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), CIMA = new THREE.Vector3(), LADO = new THREE.Vector3(), FRENTE = new THREE.Vector3();
const pos = (o: THREE.Object3D, v: THREE.Vector3) => v.setFromMatrixPosition(o.matrixWorld);
/** Barra de pano como pêndulo amortecido: devolve o atraso (m), no espaço de REPOUSO do osso que leva o pano. */
function balanco(o: Ossos, k: number, osso: THREE.Object3D, ponta: THREE.Vector3, dt: number, teto: number, saida: THREE.Vector3): void {
  const m = o.mola[k]!;
  if (!m.vivo || dt <= 0 || m.p.distanceToSquared(ponta) > 1) { m.p.copy(ponta); m.v.set(0, 0, 0); m.vivo = true; if (dt > 0) saida.set(0, 0, 0); return; }
  const passos = Math.max(1, Math.ceil(dt / 0.012)), h = dt / passos;
  for (let s = 0; s < passos; s++) { m.v.addScaledVector(D.copy(ponta).sub(m.p), 420 * h).multiplyScalar(Math.exp(-26 * h)); m.p.addScaledVector(m.v, h); }
  D.copy(m.p).sub(ponta).multiplyScalar(0.32).clampLength(0, teto);
  M.multiplyMatrices(osso.matrixWorld, o.inv.get(osso)!); Q1.setFromRotationMatrix(M).invert();
  saida.lerp(D.applyQuaternion(Q1), Math.min(1, dt * 30));
}
/**
 * Lê a pose do esqueleto (com as matrizes do quadro prontas) e escreve o estado do corpo. `resp`: 0–1 do ciclo do peito.
 * Custa ~0,02 ms por corpo: só contas de ângulo.
 */
const T1 = new THREE.Quaternion(), T2 = new THREE.Quaternion(), TE = new THREE.Vector3();
const repousoLocal = new WeakMap<THREE.Object3D, THREE.Quaternion>();
/** A torção (rad) de `osso` em torno do próprio comprimento (direção de `filho`), contra a pose de repouso. */
function torcaoDe(osso: THREE.Object3D, eixo: THREE.Vector3, o: Ossos, doFilho = false): number {
  let r = repousoLocal.get(osso);
  if (!r) {
    const ip = o.inv.get(osso.parent!), io = o.inv.get(osso);
    r = new THREE.Quaternion();
    if (ip && io) { M.copy(ip).multiply(new THREE.Matrix4().copy(io).invert()); M.decompose(new THREE.Vector3(), r, new THREE.Vector3()); }
    repousoLocal.set(osso, r);
  }
  if (doFilho) eixo.applyQuaternion(r);   // (o eixo veio na direção do filho: leva pro referencial do pai, em repouso)
  // giro relativo no referencial do PAI: q · repouso⁻¹, e a parte dele em torno do eixo
  T1.copy(osso.quaternion).multiply(T2.copy(r).invert());
  if (T1.w < 0) T1.set(-T1.x, -T1.y, -T1.z, -T1.w);
  return 2 * Math.atan2(T1.x * eixo.x + T1.y * eixo.y + T1.z * eixo.z, T1.w);
}
/** Régua e bancada: desliga os reforços de torção. */
export const torcao = { ligada: true };
/** PLAYER FACTORY (12/12): a correção da virilha (régua de deformação). Desligar = como era. */
export const virilha = { ligada: true };
/**
 * BATERIA DO CORPO · P11 (12/12): o cós do calção se recolhe debaixo da camisa quando o tronco dobra. DESLIGADO por padrão:
 * nas fotos (lançamento, passe de chapa, levantar) não mudou o defeito — a mancha escura ali é a própria camisa (listra
 * e avesso da barra), não o calção. Fica pra quem for comparar (`?cos=1` no laboratório).
 */
export const cos = { ligado: false };
/**
 * O ANTEBRAÇO GIRA COM A MÃO (rádio sobre ulna): no esqueleto a mão torcia sozinha e o punho afinava. Metade do giro da
 * mão sobe pro antebraço; a mão não sai do lugar nem muda de rumo. Chamar com a pose pronta, antes de `poseDoCorpo`.
 */
export function torcerAntebraco(raiz: THREE.Object3D): void {
  if (!torcao.ligada || !corpoLigado() || !raiz.userData.estadoCorpo) return;
  const o = ossosDe(raiz);
  if (!o.ok) return;
  for (const j of o.l) {
    TE.copy(j.mao.position).normalize();
    const t = torcaoDe(j.mao, TE, o) * 0.55;
    if (Math.abs(t) < 0.02) continue;
    j.an.quaternion.multiply(T1.setFromAxisAngle(TE, t));
    j.mao.quaternion.premultiply(T1.setFromAxisAngle(TE, -t));
    j.an.updateMatrixWorld(true);
  }
}
export function poseDoCorpo(raiz: THREE.Object3D, dt: number, x: { suor?: number; barro?: [number, number, number]; resp?: number } = {}): void {
  if (!corpoLigado() || !raiz.userData.estadoCorpo) return;
  const o = ossosDe(raiz), e = estadoDoCorpo(raiz);
  if (!o.ok) return;
  o.hips.getWorldQuaternion(Q1); CIMA.set(0, 1, 0).applyQuaternion(Q1);
  LADO.copy(pos(o.l[0]!.cx, A)).sub(pos(o.l[1]!.cx, B)).normalize(); FRENTE.crossVectors(LADO, CIMA).normalize();
  for (const k of [0, 1] as const) {
    const j = o.l[k]!, eixoP = k === 0 ? 'x' : 'y';
    const q = pos(j.cx, A).clone(), jo = pos(j.jo, A).clone(), pe = pos(j.pe, A).clone(), coxa = B.copy(jo).sub(q).normalize().clone(), canela = D.copy(pe).sub(jo).normalize();
    const fl = Math.acos(Math.min(1, Math.max(-1, coxa.dot(canela))));
    e.uJoelho.value[eixoP] = sm(0.15, 2.2, fl); e.uDobra.value[eixoP] = 1 / Math.max(0.01, Math.tan(Math.min(2.6, fl) / 2));
    e.uCoxa.value[eixoP] = Math.min(1, Math.max(-0.6, Math.atan2(coxa.dot(FRENTE), -coxa.dot(CIMA)) / 1.4));
    e.uVirilha.value[eixoP] = virilha.ligada ? Math.max(0, e.uCoxa.value[eixoP]) : 0;
    const br = pos(j.br, A).clone(), an = pos(j.an, A).clone(), mao = pos(j.mao, A).clone(), sup = an.clone().sub(br).normalize(), inf = mao.sub(an).normalize();
    e.uCotovelo.value[eixoP] = sm(0.2, 2.2, Math.acos(Math.min(1, Math.max(-1, sup.dot(inf)))));
    e.uBraco.value[eixoP] = sm(-0.85, 0.7, sup.dot(CIMA));
    if (torcao.ligada) {
      TE.copy(j.mao.position).normalize(); const tp = 1 - Math.cos(torcaoDe(j.mao, TE, o));
      TE.copy(j.an.position).normalize(); const tb = 1 - Math.cos(torcaoDe(j.br, TE, o, true));
      if (k === 0) { e.uTorce.value.x = tb; e.uTorce.value.z = tp; } else { e.uTorce.value.y = tb; e.uTorce.value.w = tp; }
    } else e.uTorce.value.set(0, 0, 0, 0);
    // apoio: o pé que descia e parou sacode a coxa (6 Hz, some em 0,25 s)
    const p = o.pe[k]!, v = dt > 0 ? (pe.y - p.y) / dt : 0;
    if (dt > 0) { if (p.v < -0.9 && v > -0.35 && p.t > 0.2) p.t = 0; p.t += dt; p.y = pe.y; p.v = v; }
    e.uChoque.value[eixoP] = p.t < 0.3 ? Math.exp(-p.t * 13) * Math.sin(p.t * 48) : 0;
    const ponta = q.lerp(jo, 0.62);
    balanco(o, k, j.cx, ponta, dt, 0.016, (k === 0 ? e.uBarraE : e.uBarraD).value);
  }
  o.peito.getWorldQuaternion(Q2);
  const giro = LADO.clone().applyQuaternion(Q2.clone().multiply(Q1.clone().invert()));
  e.uTronco.value.set(Math.max(-1, Math.min(1, giro.dot(FRENTE) * -1.6)), Math.max(0, Math.min(1, A.set(0, 1, 0).applyQuaternion(Q2).dot(FRENTE) * 1.5)), x.resp ?? 0);
  // P11: o tronco dobrado pra qualquer lado (seno do ângulo entre o peito e o quadril) ou torcido — o cós se recolhe
  { const cimaP = A.set(0, 1, 0).applyQuaternion(Q2), d = cimaP.dot(CIMA); e.uCos.value = cos.ligado ? Math.min(1, 1.5 * Math.sqrt(Math.max(0, 1 - d * d)) + 0.5 * Math.abs(giro.dot(FRENTE))) : 0; }
  balanco(o, 2, o.hips, pos(o.hips, A).clone(), dt, 0.012, e.uBarraCam.value);
  if (x.suor !== undefined) e.uSuorC.value = x.suor;
  if (x.barro) e.uBarroC.value.set(...x.barro);
}

// ── SHADER ───────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * MOVIMENTO 2 · etapa 3 — TORÇÃO SEM AFINAR: a pele presa a dois ossos que torcem um contra o outro murcha no meio (o
 * "papel de bala"). A conta do que ela murcha é conhecida: o ponto abre de volta em torno do eixo do braço.
 * Eixos na pose de repouso do arquivo: ombro (0,199; 1,463; −0,062) → cotovelo (0,407; 1,410; −0,069) → punho (0,616; 1,357; −0,026).
 */
/**
 * VIRILHA (régua de deformação, 12/12): com a coxa subindo, a faixa da frente na altura do quadril (barra da camisa e cós
 * do calção) amassava contra a barriga — 21% dos triângulos no agachamento fundo. A faixa desce e abre um pouco ANTES da
 * dobra; depois dela o pano fica estendido sobre a coxa. Os mesmos números de `regua_deformacao.py` (CORRECAO_VIRILHA).
 */
const VERT_VIRILHA = `
  { float fVi = mix(uVirilha.y, uVirilha.x, ladoV) * smoothstep(0.0, 0.04, position.z) * sinoV(position.y, 0.93, 0.055) * smoothstep(0.0, 0.03, abs(position.x));
    transformed.y -= 0.055 * fVi; transformed.x += sign(position.x) * 0.02 * fVi; }`;
const VERT_TORCE = `
  { float axT = abs(position.x), tB = mix(uTorce.y, uTorce.x, ladoV), tP = mix(uTorce.w, uTorce.z, ladoV);
    vec2 cB = vec2(1.463 - (axT - 0.199) * 0.255, -0.062 - (axT - 0.199) * 0.034), cP = vec2(1.410 - (axT - 0.407) * 0.2536, -0.069 + (axT - 0.407) * 0.206);
    transformed.yz += (position.yz - cB) * 0.23 * tB * sinoV(axT, 0.225, 0.055) * smoothstep(0.165, 0.205, axT) + (position.yz - cP) * 0.25 * tP * sinoV(axT, 0.612, 0.018); }`;
const DECL_ESTADO = `uniform vec2 uJoelho, uDobra, uCoxa, uCotovelo, uBraco, uChoque; uniform vec3 uTronco, uBarraCam, uBarraE, uBarraD, uBarroC; uniform float uSuorC; uniform vec4 uTorce; uniform vec2 uVirilha; uniform float uCos;`;
const RUIDO = `
float rC(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 a = i.x + i.y * 57.0 + i.z * 113.0 + vec4(0.0, 1.0, 57.0, 58.0), b = a + 113.0;
  vec4 h = fract(sin(a) * 43758.5453), g = fract(sin(b) * 43758.5453);
  vec4 m = mix(h, g, f.z); vec2 n = mix(m.xz, m.yw, f.x); return mix(n.x, n.y, f.y); }
// barro de jogo: mancha grande quebrada por respingo e raspão miúdo (uma mancha lisa lia como tinta). k = 0–1 de sujeira no lugar
float sujoC(vec3 p, float k) {
  if (k < 0.01) return 0.0;
  float g = rC(p * vec3(34.0, 20.0, 34.0)), m = rC(p * 120.0), f = rC(p * 430.0), x = 0.44 * g + 0.32 * m + 0.24 * f;
  return clamp(smoothstep(0.74 - 0.40 * k, 0.92 - 0.34 * k, x) * (0.55 + 0.45 * f) + 0.16 * k * smoothstep(0.3, 0.7, g), 0.0, 1.0); }
vec3 corDoBarro(vec3 p) { return mix(vec3(0.105, 0.066, 0.036), vec3(0.060, 0.088, 0.024), smoothstep(0.40, 0.66, rC(p * 64.0))); }
float friso2(float d, float w) { float a = fwidth(d) * 0.8; return 1.0 - smoothstep(w - a, w + a, abs(d)); }
float sinoC(float x, float c, float s) { float d = (x - c) / s; return exp(-0.5 * d * d); }`;

interface Soma { chave: string; vert?: string; declV?: string; decl?: string; cor?: string; luz?: string; relevo?: boolean; un?: Record<string, THREE.IUniform> }
/** Soma um trecho ao shader que o material já tem (o do uniforme ou o da pele). `gAltura`/`gRug` vêm de uniforme3d ou daqui. */
function somar(m: THREE.MeshStandardMaterial, e: EstadoDoCorpo, s: Soma): void {
  const antes = m.onBeforeCompile, chave0 = m.customProgramCacheKey();
  m.customProgramCacheKey = () => `${chave0}|atleta5-${s.chave}`;
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    Object.assign(sh.uniforms, e, s.un);
    const tem = sh.vertexShader.includes('varying vec3 vRep');
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${DECL_ESTADO}\nfloat sinoV(float x, float c, float s) { float d = (x - c) / s; return exp(-0.5 * d * d); }${tem ? '' : '\nvarying vec3 vRep, vNRep;'}\n${s.declV ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${tem ? '' : '\nvRep = position; vNRep = normal;'}\n{ float ladoV = position.x > 0.0 ? 1.0 : 0.0;\n${s.vert ?? ''}\n}`);
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\n${DECL_ESTADO}\n${tem ? '' : 'varying vec3 vRep, vNRep; float gAltura = 0.0, gRug = 0.0;'}\n${RUIDO}\n${s.decl ?? ''}`)
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>\n{ float ladoC = vRep.x > 0.0 ? 1.0 : 0.0;\n${s.cor ?? ''}\n}`);
    if (!f.includes('roughnessFactor + gRug')) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + gRug, 0.04, 1.0);');
    if (!f.includes('dFdx(gAltura)')) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(gAltura) * r1 + dFdy(gAltura) * r2)); }`);
    if (s.luz) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{\n${s.luz}\n}`);
    sh.fragmentShader = f;
  };
}

/** Joelho dobrado: a patela salta, a dobra de trás entra (pele e meião na mesma conta) e a panturrilha enche. */
const VERT_PERNA = `
  float jV = mix(uJoelho.y, uJoelho.x, ladoV), chV = mix(uChoque.y, uChoque.x, ladoV), cxV = max(0.0, mix(uCoxa.y, uCoxa.x, ladoV));
  vec2 eV = vec2(sign(position.x) * 0.134, -0.004); vec2 dV = position.xz - eV; float trasV = smoothstep(0.01, -0.05, dV.y), frV = smoothstep(0.0, 0.05, dV.y);
  // atrás do joelho: coxa e panturrilha se encostam no plano do meio do ângulo — o ponto que passaria dele para ali
  // (o osso fica na frente, z = 0,035: sem isso a pele de trás amassava pra fora do meião)
  float dobV = mix(uDobra.y, uDobra.x, ladoV), fundV = 0.035 - position.z, limV = abs(position.y - 0.533) * dobV + 0.032, passaV = max(0.0, fundV - limV);
  transformed.z += passaV * 0.86 * smoothstep(0.42, 0.92, jV) + jV * (1.0 - jV) * 0.06 * trasV * sinoV(position.y, 0.525, 0.04) + jV * 0.010 * frV * sinoV(position.y, 0.552, 0.028);
  transformed.xz += normal.xz * (jV * 0.005 * trasV * sinoV(position.y, 0.39, 0.05) + cxV * 0.004 * frV * sinoV(position.y, 0.67, 0.06)
    + chV * (0.0035 * sinoV(position.y, 0.68, 0.07) + 0.0030 * trasV * sinoV(position.y, 0.38, 0.06)));`;

const PELE_COR = `
  float suorP = uSuorC, perto = 1.0 - smoothstep(0.00045, 0.0016, max(fwidth(vRep.y), fwidth(vRep.x)));
  vec3 cP = diffuseColor.rgb;
  // variação de cor da pele: manchas largas de ±4% e sardas miúdas
  float mP = rC(vRep * 46.0) * 0.6 + rC(vRep * 130.0) * 0.4;
  cP *= mix(vec3(0.97, 0.955, 0.945), vec3(1.035, 1.045, 1.05), mP);`;
const PELE_FIM = `
  // rubor do esforço e brilho do suor: a gota espalhada alisa a pele em manchas
  cP *= mix(vec3(1.0), vec3(1.05, 0.945, 0.925), clamp(sanguP + suorP * 0.30, 0.0, 1.0));
  float molhaP = suorP * smoothstep(0.30, 0.72, rC(vRep * vec3(70.0, 38.0, 70.0)) + 0.28 * suorP);
  float poroP = rC(vRep * 1500.0);
  gAltura += perto * (0.00016 * poroP + 0.00013 * molhaP * smoothstep(0.66, 0.82, rC(vRep * 640.0)));
  gRug += 0.06 * (poroP - 0.5) * perto - 0.42 * molhaP - 0.06;
  diffuseColor.rgb = cP;`;
/** A luz atravessa a pele na borda da sombra: um halo quente, o mesmo no braço e na perna. */
const PELE_LUZ = `float rP = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.5);
  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.16, 0.055, 0.035) * rP;`;

export function peleDoCorpo(m: THREE.MeshStandardMaterial, cena: THREE.Object3D, parte: 'braco' | 'perna', mc: Marcos, u: Uniforme): void {
  if (!corpoLigado()) return;
  const e = estadoDoCorpo(cena);
  m.map = peleSemPintura(m.map, parte) ?? m.map; m.userData.atleta = true;
  if (parte === 'perna') {
    somar(m, e, {
      chave: 'perna', un: { uBarraP: { value: mc.barraCalcaoY }, uMeiaP: { value: mc.meiaoTopoY } }, decl: 'uniform float uBarraP, uMeiaP;', luz: PELE_LUZ, vert: VERT_PERNA,
      cor: `${PELE_COR}
  vec2 dP = vec2(abs(vRep.x) - mix(0.142, 0.120, smoothstep(0.49, 0.60, vRep.y)), vRep.z - mix(-0.014, 0.005, smoothstep(0.49, 0.60, vRep.y)));
  float aP = atan(dP.x, dP.y), frP = smoothstep(0.9, 0.2, abs(aP)), trP = smoothstep(2.2, 2.9, abs(aP));
  float joP = mix(uJoelho.y, uJoelho.x, ladoC);
  // joelho: sangue e ruga fina na patela (estica quando dobra); dobra atrás
  float pat = sinoC(vRep.y, 0.556, 0.024) * sinoC(aP, 0.05, 0.42);
  float sanguP = 0.75 * pat + 0.25 * trP * sinoC(vRep.y, 0.55, 0.03);
  float rugaP = sin((vRep.y + 0.004 * sin(aP * 9.0) + 0.10 * dP.x * dP.x) * 900.0) * sinoC(vRep.y, 0.585, 0.013) * smoothstep(0.75, 0.3, abs(aP)) * (1.0 - joP);
  float dobraP = friso2(vRep.y - 0.548 - 0.012 * cos(aP * 2.0), 0.0028) * trP * smoothstep(0.3, 0.7, rC(vec3(aP * 6.0, vRep.y * 60.0, 1.0))) + 0.6 * friso2(vRep.y - 0.534 + 0.004 * sin(aP * 3.0), 0.0012) * trP;
  gAltura += perto * 0.00010 * rugaP - 0.00025 * dobraP;
  cP *= 1.0 - 0.07 * dobraP - 0.018 * rugaP * perto;
  // músculo: o vão entre os vastos, as covinhas da patela e o cavado de trás seguram sombra (onde o molde cava)
  float vao = sinoC(vRep.y, 0.532, 0.016) * (sinoC(aP, 0.78, 0.22) + sinoC(aP, -0.72, 0.22)) + 0.8 * sinoC(vRep.y, 0.597, 0.012) * sinoC(aP, 0.05, 0.4)
    + 0.7 * trP * sinoC(vRep.y, 0.55, 0.030) * smoothstep(0.6, 0.1, 3.1416 - abs(aP)) + 0.5 * sinoC(vRep.y, 0.65, 0.04) * sinoC(aP, -0.18, 0.09);
  cP *= mix(vec3(1.0), vec3(0.80, 0.70, 0.66), clamp(vao, 0.0, 1.0) * 0.55);
  // sombra de contato debaixo da barra e na boca do meião; a pele que o calção cobre é mais clara (marca de sol)
  float barP = smoothstep(uBarraP - 0.040, uBarraP + 0.006, vRep.y);
  cP *= mix(vec3(1.0), vec3(0.52, 0.42, 0.38), barP * barP) * mix(vec3(1.0), vec3(0.72, 0.62, 0.58), smoothstep(uMeiaP + 0.014, uMeiaP, vRep.y));
  cP *= 1.0 + 0.07 * smoothstep(uBarraP - 0.034, uBarraP - 0.018, vRep.y);
  // pelo curto da canela e da coxa, descendo: só de perto
  float fioP = pow(rC(vec3(aP * 210.0 + sin(vRep.y * 60.0) * 1.6, vRep.y * 190.0, 3.0)), 6.0) * perto * smoothstep(0.70, 0.60, vRep.y) * (1.0 - pat);
  cP *= 1.0 - 0.26 * fioP;
  // barro e grama no joelho depois do carrinho
  float barroP = sujoC(vRep, uBarroC.x * (0.95 * frP * sinoC(vRep.y, 0.54, 0.05) + 0.22));
  cP = mix(cP, corDoBarro(vRep), barroP * 0.82); gRug += 0.25 * barroP;
${PELE_FIM}` });
    return;
  }
  const faixa = u.segundaPele ? 1 : 0, fita = u.esparadrapo ?? 0;
  somar(m, e, {
    chave: `bracoT`, un: { uPunhoP: { value: mc.punhoX }, uExtraP: { value: new THREE.Vector4(faixa, fita, 0, 0) }, uCorSeg: { value: new THREE.Color(u.segundaPele ?? '#15161a') } }, decl: 'uniform float uPunhoP; uniform vec4 uExtraP; uniform vec3 uCorSeg;', luz: PELE_LUZ,
    vert: `
  float coV = mix(uCotovelo.y, uCotovelo.x, ladoV), axV = abs(position.x);
  // bíceps enche e o cotovelo não afunda quando o braço dobra; antebraço firme (e a torção não afina)${VERT_TORCE}
  transformed += normal * (coV * (0.0055 * sinoV(axV, 0.345, 0.030) * smoothstep(-0.2, 0.7, normal.z + normal.y * 0.4) + 0.0045 * sinoV(axV, 0.407, 0.018) + 0.0025 * sinoV(axV, 0.46, 0.035)));`,
    cor: `${PELE_COR}
  float axP = abs(vRep.x), naMaoP = smoothstep(0.600, 0.625, axP), coP = mix(uCotovelo.y, uCotovelo.x, ladoC);
  float noP = sinoC(axP, 0.407, 0.018) * smoothstep(0.2, -0.5, vNRep.z);
  float sanguP = 0.55 * noP + 0.35 * naMaoP;
  // veias do antebraço: duas linhas tortas que correm pro punho, do lado de cima
  float vA = vRep.z + 0.045 - 0.010 * sin(axP * 34.0) - 0.004 * sin(axP * 91.0), vB = vRep.z + 0.030 - 0.012 * sin(axP * 27.0 + 1.7) + 0.10 * (axP - 0.5);
  float veiaP = (exp(-vA * vA / 0.0000065) + 0.8 * exp(-vB * vB / 0.0000055)) * smoothstep(0.0, 0.5, vNRep.y + 0.35 * vNRep.z) * smoothstep(0.43, 0.47, axP) * smoothstep(0.66, 0.60, axP);
  gAltura += 0.00075 * veiaP * (0.7 + 0.6 * uSuorC);
  cP *= mix(vec3(1.0), vec3(0.93, 0.955, 0.985), veiaP * 0.7);
  // sombra da manga no braço + marca de sol
  float manP = smoothstep(uPunhoP + 0.040, uPunhoP - 0.004, axP);
  cP *= mix(vec3(1.0), vec3(0.50, 0.40, 0.36), manP * manP); cP *= 1.0 + 0.06 * smoothstep(uPunhoP + 0.03, uPunhoP + 0.018, axP);
  // pelo do antebraço (lado de fora)
  float angP = atan(vRep.y - 1.385, vRep.z + 0.045);
  float fioP = pow(rC(vec3(angP * 150.0 + sin(axP * 50.0), axP * 170.0, 7.0)), 6.0) * perto * smoothstep(0.43, 0.48, axP) * (1.0 - naMaoP) * smoothstep(-0.3, 0.5, vNRep.y);
  cP *= 1.0 - 0.26 * fioP;
  // barro na mão e no antebraço
  float barroP = sujoC(vRep.yxz, uBarroC.x * (0.30 + 0.30 * naMaoP + 0.30 * noP) * smoothstep(0.39, 0.44, axP));
  cP = mix(cP, corDoBarro(vRep), barroP * 0.7);
${PELE_FIM}
  // segunda pele (manga térmica) e esparadrapo no punho
  float mangaP = uExtraP.x * smoothstep(0.604, 0.601, axP), fitaP = step(abs(axP - 0.585), 0.016) * (uExtraP.y > 1.5 ? 1.0 : uExtraP.y > 0.5 ? ladoC : 0.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, uCorSeg * (0.9 + 0.2 * rC(vRep * 900.0)), mangaP); gRug += 0.1 * mangaP;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.79, 0.76) * (0.9 + 0.1 * step(0.5, fract(axP * 95.0))), fitaP); gRug += 0.1 * fitaP;` });
}

/** A roupa vive: dobra onde a pose aperta, balança na barra, molha e suja. Entra por cima do shader do uniforme. */
export function panoVivo(m: THREE.MeshStandardMaterial, cena: THREE.Object3D, peca: 'camisa' | 'calcao' | 'meiao', mc: Marcos): void {
  if (!corpoLigado()) return;
  const e = estadoDoCorpo(cena), AVESSO = '\n  if (!gl_FrontFacing) diffuseColor.rgb *= 0.30;';
  if (peca === 'camisa') {
    somar(m, e, {
      chave: 'camisaT', un: { uMC: { value: new THREE.Vector4(mc.barraY, mc.axilaY, mc.ombroX, mc.punhoX) } }, decl: 'uniform vec4 uMC;',
      vert: `${VERT_TORCE}${VERT_VIRILHA}
  float pendeV = smoothstep(1.16, 0.97, position.y), troV = 1.0 - smoothstep(0.17, 0.22, abs(position.x));
  transformed += uBarraCam * pendeV * troV * (0.55 + 0.45 * sin(atan(position.x, position.z) * 2.0 + 0.6));
  // respira: o peito abre e a barriga acompanha menos
  transformed += normal * uTronco.z * troV * (0.0060 * sinoV(position.y, 1.36, 0.08) * step(0.0, position.z) + 0.0035 * sinoV(position.y, 1.16, 0.07));
  // coxa pra frente: a barra da frente sai junto (o calção furava a camisa na passada)
  float cxV = max(0.0, mix(uCoxa.y, uCoxa.x, smoothstep(-0.07, 0.07, position.x)));
  transformed.z += troV * smoothstep(1.06, 0.975, position.y) * smoothstep(0.0, 0.06, position.z) * cxV * 0.034;
  // braço erguido puxa a barra do lado dele
  transformed.y += troV * pendeV * mix(uBraco.y, uBraco.x, smoothstep(-0.12, 0.12, position.x)) * 0.022;
  // BATERIA DO CORPO · P11 (experimento, uCos = 0 por padrão): tronco dobrado ou torcido — atrás e dos lados a barra abre um pouco
  transformed += normal * 0.012 * uCos * troV * smoothstep(1.12, 1.0, position.y) * smoothstep(0.09, 0.02, position.z);`,
      cor: `
  float axC = abs(vRep.x), erC = mix(uBraco.y, uBraco.x, ladoC), noC = 1.0 - smoothstep(uMC.z - 0.01, uMC.z + 0.03, axC);
  // torção: dobras na diagonal que atravessam a barriga; inclinado: sanfona na cintura; braço erguido: raios da axila
  float tC = abs(uTronco.x), sC = sign(uTronco.x);
  float dT = dobras(vec2((vRep.y + sC * vRep.x * 0.85 * (vRep.z > 0.0 ? 1.0 : -1.0)) * 62.0, vRep.x * 22.0), 1.4) * tC * smoothstep(1.40, 1.22, vRep.y) * smoothstep(uMC.x, uMC.x + 0.08, vRep.y);
  float dI = dobras(vec2((vRep.y + 1.3 * vRep.x * vRep.x) * 80.0, vRep.x * 16.0), 1.7) * uTronco.y * sinoC(vRep.y, 1.11, 0.07) * smoothstep(-0.06, 0.06, vRep.z);
  vec2 qC = vec2(axC - uMC.z * 0.92, vRep.y - uMC.y + 0.01); float rA = length(qC);
  float dB = dobras(vec2(atan(qC.y, qC.x) * 11.0, rA * 16.0), 1.0) * (0.25 + 0.75 * erC) * smoothstep(0.20, 0.05, rA) * smoothstep(0.012, 0.035, rA);
  gAltura += (dT * 0.0030 + dI * 0.0032) * noC + dB * 0.0022;
  float valeC = (dT + dI) * noC + dB;
  diffuseColor.rgb *= 1.0 + 0.09 * clamp(valeC, -1.0, 0.6);
  // sombra que o próprio pano faz: axila e debaixo da gola
  diffuseColor.rgb *= 1.0 - 0.30 * smoothstep(0.085, 0.01, rA) * smoothstep(0.25, -0.35, vNRep.y);
  // suor: peito, espinha, axila e gola escurecem e assentam
  float mC = 0.95 * sinoC(vRep.y, 1.36, 0.085) * smoothstep(0.13, 0.02, axC) + 0.9 * step(vRep.z, -0.03) * smoothstep(0.07, 0.01, axC) * smoothstep(1.02, 1.2, vRep.y) + 1.0 * smoothstep(0.10, 0.02, rA) + 0.5 * smoothstep(1.46, 1.53, vRep.y);
  float molC = smoothstep(0.50, 0.95, mC * uSuorC * 1.15 + 0.38 * rC(vRep * 26.0) * uSuorC);
  diffuseColor.rgb *= 1.0 - 0.34 * molC; gRug -= 0.20 * molC;
  float barC = sujoC(vRep * 0.8, uBarroC.y * (0.10 + 0.42 * smoothstep(0.06, 0.17, axC) + 0.30 * smoothstep(1.15, 0.98, vRep.y)));
  diffuseColor.rgb = mix(diffuseColor.rgb, corDoBarro(vRep), barC * 0.62);${AVESSO}` });
    return;
  }
  if (peca === 'calcao') {
    somar(m, e, {
      chave: 'calcao', un: { uMK: { value: new THREE.Vector4(mc.barraCalcaoY, mc.ganchoY, mc.barraY, mc.cosY) } }, decl: 'uniform vec4 uMK;', declV: 'uniform vec4 uMK;',
      vert: `${VERT_VIRILHA}
  float bV = smoothstep(0.86, 0.67, position.y), cV = mix(uCoxa.y, uCoxa.x, ladoV);
  transformed += mix(uBarraD, uBarraE, ladoV) * bV * (0.7 + 0.3 * sin(atan(position.x - sign(position.x) * 0.11, position.z) * 2.0));
  // o cós debaixo da camisa recua na passada
  transformed.z -= (0.004 + max(0.0, cV) * 0.036) * smoothstep(0.915, 0.975, position.y) * smoothstep(0.0, 0.05, position.z);
  // coxa pra frente: a barra da frente sobe e cola na coxa, a de trás solta
  transformed.y += bV * max(0.0, cV) * (position.z > 0.0 ? 0.016 : -0.004);
  transformed.z += bV * max(0.0, cV) * (position.z > 0.0 ? 0.0 : -0.008);
  // BATERIA DO CORPO · P11 (experimento, uCos = 0 por padrão): tronco dobrado ou torcido — a faixa do cós que fica DEBAIXO
  // da camisa (acima da barra dela) se recolhe pra dentro, atrás e dos lados
  transformed -= normal * 0.034 * uCos * smoothstep(uMK.z - 0.004, uMK.z + 0.03, position.y) * smoothstep(0.09, 0.02, position.z);`,
      cor: `
  float cxC = mix(uCoxa.y, uCoxa.x, ladoC), axC = abs(vRep.x), frC = smoothstep(-0.02, 0.05, vRep.z);
  // a coxa sobe: as dobras nascem na virilha e cruzam a frente; atrás o pano estica na horizontal
  vec2 vC = vec2(axC - 0.015, vRep.y - uMK.y + 0.02);
  float dV = dobras(vec2((vRep.y - 0.42 * axC) * 74.0, axC * 20.0), 1.5) * max(0.0, cxC) * frC * sinoC(vRep.y, uMK.y + 0.005, 0.055);
  float dE = dobras(vec2(atan(vC.x, -vC.y + 0.03) * 10.0, length(vC) * 26.0), 1.0) * abs(cxC) * smoothstep(0.22, 0.04, length(vC));
  gAltura += dV * 0.0034 + dE * 0.0022;
  diffuseColor.rgb *= 1.0 + 0.10 * clamp(dV + dE, -1.0, 0.6);
  // a camisa faz sombra no calção; entre as pernas também
  diffuseColor.rgb *= 1.0 - 0.42 * smoothstep(uMK.z - 0.050, uMK.z - 0.002, vRep.y) - 0.30 * smoothstep(0.045, 0.0, axC) * smoothstep(uMK.y + 0.01, uMK.y - 0.05, vRep.y);
  float molC = uSuorC * 0.5 * smoothstep(0.45, 0.8, rC(vRep * 24.0) + 0.3 * smoothstep(0.95, 1.04, vRep.y)); diffuseColor.rgb *= 1.0 - 0.25 * molC;
  float barC = sujoC(vRep * 0.8, uBarroC.y * (0.22 + 0.62 * smoothstep(0.09, 0.19, axC)));
  diffuseColor.rgb = mix(diffuseColor.rgb, corDoBarro(vRep) * 1.25, barC * 0.74); gRug += 0.1 * barC;${AVESSO}` });
    return;
  }
  somar(m, e, {
    chave: 'meiao', un: { uMT: { value: mc.meiaoTopoY } }, decl: 'uniform float uMT;', vert: VERT_PERNA,
    cor: `
  vec2 dC = vec2(abs(vRep.x) - 0.152, vRep.z + 0.036); float aC = atan(dC.x, dC.y), dtC = uMT - vRep.y;
  // caneleira por baixo: placa na canela, com a borda marcando no pano
  float plC = max(abs(aC + 0.05) / 0.95, abs(vRep.y - 0.305) / 0.085); float naC = smoothstep(1.02, 0.90, plC);
  gAltura += 0.0026 * naC; diffuseColor.rgb *= 1.0 - 0.10 * (smoothstep(0.86, 0.98, plC) * smoothstep(1.12, 1.0, plC));
  // pano esticado na panturrilha e elástico no topo
  gAltura += 0.0008 * smoothstep(0.020, 0.017, dtC); diffuseColor.rgb *= 1.0 - 0.16 * friso(dtC - 0.0195, 0.0011);
  // o cano da chuteira faz sombra na boca do pé
  diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(0.118, 0.088, vRep.y);
  float barC = sujoC(vRep, max(uBarroC.x, uBarroC.y) * (0.30 + 0.40 * smoothstep(0.24, 0.09, vRep.y) + 0.25 * smoothstep(0.02, 0.05, dC.x)) + 0.35 * uBarroC.z * smoothstep(0.17, 0.09, vRep.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, corDoBarro(vRep), barC * 0.74);${AVESSO}` });
}

// ── TEXTURAS DO ARQUIVO, LIMPAS ──────────────────────────────────────────────────────────────────────────────────
const limpas = new Map<string, THREE.CanvasTexture>();
type Img = CanvasImageSource & { width: number; height: number };
/** Cor média da pele do braço do arquivo (sRGB): a perna sai no mesmo tom. */
const TOM_DA_PELE = [206, 141, 118] as const;
/**
 * A sombra do músculo vem PINTADA na textura do arquivo (luz de estúdio congelada): tira a parte larga dela e deixa o
 * detalhe fino. O músculo passa a ser da malha e da luz do jogo. A meia branca pintada na perna vira pele.
 */
function peleSemPintura(t: THREE.Texture | null, parte: 'braco' | 'perna'): THREE.CanvasTexture | null {
  const im = t?.image as Img | undefined;
  if (!im || typeof document === 'undefined') return null;
  const chave = `${parte}|${t!.source.uuid}`, ja = limpas.get(chave);
  if (ja) return ja;
  const W = im.width, H = im.height, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, W, H), p = d.data, pele = (i: number) => p[i]! > 70 && p[i]! > p[i + 2]! * 1.22;
  if (parte === 'perna') {
    // a meia pintada (e 9 px da borda dela, que é um risco escuro) vira pele
    const fora = new Uint8Array(W * H), R = 9;
    for (let y = 0; y < H; y++) { let ate = -1; for (let q = 0; q < W; q++) { if (!pele((y * W + q) * 4)) { for (let a = Math.max(0, q - R, ate + 1); a <= Math.min(W - 1, q + R); a++) fora[y * W + a] = 1; ate = Math.min(W - 1, q + R); } } }
    for (let q = 0; q < W; q++) { let v = -99; for (let y = 0; y < H; y++) if (!pele((y * W + q) * 4)) v = y; else if (y - v <= R) fora[y * W + q] = 1; v = H + 99; for (let y = H - 1; y >= 0; y--) if (!pele((y * W + q) * 4)) v = y; else if (v - y <= R) fora[y * W + q] = 1; }
    for (let k = 0; k < W * H; k++) if (fora[k]) { p[k * 4] = TOM_DA_PELE[0]; p[k * 4 + 1] = TOM_DA_PELE[1]; p[k * 4 + 2] = TOM_DA_PELE[2]; }
  }
  // média larga (grade de 40×40 células, com os vazios preenchidos pelos vizinhos)
  const G = 40, s = new Float32Array(G * G * 4);
  for (let y = 0; y < H; y += 2) for (let q = 0; q < W; q += 2) { const i = (y * W + q) * 4; if (parte === 'braco' && !pele(i)) continue; const k = (Math.floor((y / H) * G) * G + Math.floor((q / W) * G)) * 4; s[k]! += p[i]!; s[k + 1]! += p[i + 1]!; s[k + 2]! += p[i + 2]!; s[k + 3]!++; }
  for (let v = 0; v < 6; v++) { const a = s.slice(); for (let k = 0; k < G * G; k++) if (a[k * 4 + 3]! < 20) for (const o of [-1, 1, -G, G]) { const n = k + o; if (n >= 0 && n < G * G && a[n * 4 + 3]! >= 20) for (let q = 0; q < 4; q++) s[k * 4 + q]! += a[n * 4 + q]!; } }
  for (let k = 0; k < G * G; k++) { const n = s[k * 4 + 3]!; for (let q = 0; q < 3; q++) s[k * 4 + q] = n ? s[k * 4 + q]! / n : TOM_DA_PELE[q as 0]; }
  const em = (gx: number, gy: number, q: number) => s[(Math.min(G - 1, Math.max(0, gy)) * G + Math.min(G - 1, Math.max(0, gx))) * 4 + q]!;
  for (let y = 0; y < H; y++) for (let a = 0; a < W; a++) {
    const i = (y * W + a) * 4, u = (a / W) * G - 0.5, v = (y / H) * G - 0.5, x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
    const forca = parte === 'perna' ? 0.9 : 0.62 * (1 - 0.6 * sm(0.60, 0.66, a / W));
    for (let q = 0; q < 3; q++) {
      const m = (em(x0, y0, q) * (1 - fx) + em(x0 + 1, y0, q) * fx) * (1 - fy) + (em(x0, y0 + 1, q) * (1 - fx) + em(x0 + 1, y0 + 1, q) * fx) * fy;
      const k = Math.min(1.9, Math.max(0.6, TOM_DA_PELE[q as 0] / Math.max(20, m)));
      p[i + q] = p[i + q]! * (1 + (k - 1) * forca);
    }
  }
  x.putImageData(d, 0, 0);
  const r = new THREE.CanvasTexture(c); r.flipY = false; r.colorSpace = THREE.SRGBColorSpace; r.anisotropy = 8; r.wrapS = t!.wrapS; r.wrapT = t!.wrapT; r.userData.compartilhada = true;
  limpas.set(chave, r);
  return r;
}

/** Onde o símbolo do arquivo está na textura da chuteira (fração): some e vira couro liso. */
const SIMBOLOS: [number, number, number, number][] = [[0.405, 0.03, 0.645, 0.25], [0.808, 0.34, 0.985, 0.61]];
/**
 * Chuteira: do arquivo fica só o relevo (couro, costura, cadarço) em tons de cinza; canal R = claro/escuro do couro,
 * G = peça de acabamento (cano, forro, calcanhar), B = altura para o relevo.
 */
function couroDaChuteira(t: THREE.Texture | null): THREE.CanvasTexture | null {
  const im = t?.image as Img | undefined;
  if (!im || typeof document === 'undefined') return null;
  const chave = `chuteira|${t!.source.uuid}`, ja = limpas.get(chave);
  if (ja) return ja;
  const W = im.width, H = im.height, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, W, H), p = d.data, azul = (i: number) => p[i + 2]! > p[i]! * 1.22 + 8;
  for (const [x0, y0, x1, y1] of SIMBOLOS) {
    const X0 = Math.round(x0 * W), X1 = Math.round(x1 * W), Y0 = Math.round(y0 * H), Y1 = Math.round(y1 * H), w = X1 - X0, h = Y1 - Y0;
    const ruim = new Uint8Array(w * h), n = 7;
    for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) if (azul(((Y0 + y) * W + X0 + q) * 4)) for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) { const yy = y + b, qq = q + a; if (yy >= 0 && yy < h && qq >= 0 && qq < w) ruim[yy * w + qq] = 1; }
    // preenche de fora pra dentro com a média dos vizinhos bons, mais o grão do couro
    const v = new Float32Array(w * h); for (let k = 0; k < w * h; k++) { const i = ((Y0 + Math.floor(k / w)) * W + X0 + (k % w)) * 4; v[k] = (p[i]! + p[i + 1]! + p[i + 2]!) / 3; }
    let falta = ruim.slice(), resta = true;
    for (let volta2 = 0; resta && volta2 < 200; volta2++) {
      resta = false; const prox = falta.slice();
      for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) { const k = y * w + q; if (!falta[k]) continue; let soma = 0, t2 = 0; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]] as const) { const yy = y + b, qq = q + a; if (yy < 0 || yy >= h || qq < 0 || qq >= w) continue; const z = yy * w + qq; if (!falta[z]) { soma += v[z]!; t2++; } } if (t2) { v[k] = soma / t2; prox[k] = 0; } else resta = true; }
      falta = prox;
    }
    for (let volta2 = 0; volta2 < 24; volta2++) for (let y = 1; y < h - 1; y++) for (let q = 1; q < w - 1; q++) { const k = y * w + q; if (ruim[k]) v[k] = (v[k - 1]! + v[k + 1]! + v[k - w]! + v[k + w]!) / 4; }
    for (let k = 0; k < w * h; k++) if (ruim[k]) { const i = ((Y0 + Math.floor(k / w)) * W + X0 + (k % w)) * 4, g = v[k]! + (((k * 2654435761) >>> 24) / 255 - 0.5) * 7; p[i] = p[i + 1] = p[i + 2] = g; }
  }
  for (let i = 0; i < p.length; i += 4) { const a = azul(i), l = (p[i]! + p[i + 1]! + p[i + 2]!) / 3; p[i] = a ? Math.min(255, 150 + l * 0.8) : l; p[i + 1] = a ? 255 : 0; p[i + 2] = l; p[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  const r = new THREE.CanvasTexture(c); r.flipY = false; r.colorSpace = THREE.NoColorSpace; r.anisotropy = 8; r.userData.compartilhada = true;
  limpas.set(chave, r);
  return r;
}

export type ModeloChuteira = 'classica' | 'veloz' | 'controle';
export const MODELOS_CHUTEIRA: ModeloChuteira[] = ['classica', 'veloz', 'controle'];
/** Três modelos do Olefoot no mesmo molde: clássica (couro liso), veloz (faixas cortadas), controle (malha com nervuras). */
export function chuteiraOlefoot(m: THREE.MeshStandardMaterial, cena: THREE.Object3D, u: Uniforme): void {
  if (!corpoLigado()) return;
  const t = couroDaChuteira(m.map);
  if (!t) return;
  m.map = null; m.color.set('#ffffff'); m.roughness = 0.42; m.metalness = 0;
  const cor = new THREE.Color(u.chuteira ?? '#121316'), det = new THREE.Color(u.chuteira2 ?? u.detalhe ?? '#f1f1ee'), claro = (c: THREE.Color) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
  if (Math.abs(claro(cor) - claro(det)) < 0.12) det.set(claro(cor) > 0.4 ? '#15161a' : '#f1f1ee');
  somar(m, estadoDoCorpo(cena), {
    chave: 'chuteira', un: { uCouro: { value: t }, uCorB: { value: cor }, uDetB: { value: det }, uModB: { value: MODELOS_CHUTEIRA.indexOf(u.modeloChuteira ?? 'classica') } },
    decl: 'uniform sampler2D uCouro; uniform vec3 uCorB, uDetB; uniform float uModB; varying vec2 vUvB;\nfloat fxB(float d, float w) { float a = fwidth(d) * 0.8; return 1.0 - smoothstep(w - a, w + a, abs(d)); }',
    declV: 'varying vec2 vUvB;', vert: 'vUvB = uv;',
    cor: `
  vec3 tB = texture2D(uCouro, vUvB).rgb;
  // coordenadas do pé: frente (z), altura (y); o pé abre um pouco pra fora
  float sB = sign(vRep.x), zB = vRep.z + 0.11 * (abs(vRep.x) - 0.165), yB = vRep.y, lB = smoothstep(0.35, 0.6, abs(vNRep.x));
  float solaB = 1.0 - smoothstep(0.0185, 0.0205, yB + 0.10 * max(0.0, -zB - 0.02) * 0.0);
  float claB = tB.r, couroB = mix(0.50, 1.06, smoothstep(0.25, 0.95, claB));
  vec3 cB = uCorB * couroB + vec3(0.012) * claB;
  float detB = tB.g;
  if (uModB < 0.5) {            // clássica: filete duplo no calcanhar
    detB = max(detB, lB * fxB(zB + 0.048 + 0.25 * (yB - 0.05), 0.0016) * step(0.024, yB));
  } else if (uModB < 1.5) {     // veloz: calcanhar na segunda cor, que se desfaz em pontos até o meio do pé
    vec2 g = mat2(0.866, 0.5, -0.5, 0.866) * vec2(zB, yB) / 0.0052, c = fract(g) - 0.5;
    float k = smoothstep(0.004, -0.056, zB - 0.35 * (yB - 0.05)), d = length(c), w = fwidth(g.x) * 0.8;
    detB = max(detB, max(smoothstep(0.78, 0.84, k), 1.0 - smoothstep(0.74 * k - w, 0.74 * k + w, d)) * step(0.02, k) * smoothstep(0.2, 0.5, abs(vNRep.x) + step(zB, -0.05)));
  } else {                      // controle: nervuras no peito do pé
    float n = sin((zB + 0.35 * abs(abs(vRep.x) - 0.175)) * 620.0) * smoothstep(0.045, 0.07, zB) * smoothstep(0.3, 0.8, vNRep.y); gAltura += 0.0007 * n; cB *= 1.0 + 0.16 * n;
    detB = max(detB, smoothstep(0.128, 0.134, zB + 0.2 * (yB - 0.04)));
  }
  // o Ó do Olefoot nos dois lados (elipse + acento), no lugar do símbolo do arquivo
  vec2 oB = vec2(zB - 0.018, yB - 0.052); oB = mat2(0.97, 0.24, -0.24, 0.97) * oB;
  float anel = fxB(length(oB * vec2(1.0, 1.28)) - 0.0118, 0.0026), ac = fxB(length(vec2(oB.x - 0.004 - 0.55 * (oB.y - 0.018), oB.y - clamp(oB.y, 0.0155, 0.0215))), 0.0024) * step(0.012, oB.y);
  float marcaB = lB * max(anel, ac);
  cB = mix(cB, uDetB * (0.75 + 0.3 * claB), clamp(max(detB, marcaB), 0.0, 1.0));
  vec3 corSola = mix(uDetB, vec3(0.75), 0.25) * mix(0.55, 1.0, claB);
  cB = mix(cB, corSola, solaB);
  gAltura += tB.b * 0.0022 * (1.0 - solaB) + marcaB * 0.0003;
  gRug += 0.12 * (0.6 - claB) - 0.08 * marcaB + 0.25 * solaB;
  cB *= 1.0 - 0.45 * smoothstep(0.076, 0.092, yB) * detB * 0.5;
  // grama e barro: sola sempre, bico e lateral com o jogo
  float sujaB = sujoC(vRep * 1.5, uBarroC.z * (0.28 + 0.95 * smoothstep(0.050, 0.014, yB) + 0.30 * smoothstep(0.08, 0.15, zB)));
  cB = mix(cB, corDoBarro(vRep * 1.3), sujaB * 0.84); gRug += 0.3 * sujaB;
  diffuseColor.rgb = cB * diffuse;` });
}

/** Pequena diferença de corpo entre jogadores do mesmo porte (±), sempre a mesma pro mesmo id. */
export function variacaoDoCorpo(id: string): number[] {
  let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Array.from({ length: 6 }, (_, k) => { h = Math.imul(h ^ (h >>> 13), 1540483477 + k * 2) >>> 0; return (h / 4294967296) * 2 - 1; });
}
