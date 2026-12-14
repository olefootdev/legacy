/**
 * CAIMENTO ATLÉTICO — a camisa e o calção vêm do arquivo com folga de roupa de loja (barriga mais à frente que o
 * peito, barra da camisa abrindo, perna do calção 2–3 cm longe da coxa). Uniforme de jogo é justo: tronco em V,
 * barriga reta, calção rente à coxa e um pouco mais curto.
 *
 * Mexe na GEOMETRIA de repouso (pose T, a mesma `position` que vira `vRep` no shader), uma vez por malha, antes de
 * `marcosDe`. Por isso: segue o esqueleto na animação, a pintura (número, listras, tecido) acompanha, e o texto do
 * shader não muda (os hashes do uniforme antigo continuam valendo).
 *
 * Tudo é medido na própria malha (fatias de 2 cm), não em números de um corpo só: vale pro JOHN e pro corpo livre.
 * A pele que fica por baixo (coxa) limita o aperto: a roupa nunca chega a menos de FOLGA da pele.
 * `?caimento=0` desliga (comparar antes × depois).
 */
import * as THREE from 'three';
import type { Marcos } from './uniforme3d';

const FOLGA = 0.011;           // 1,1 cm entre o pano e a pele (menos que isso a coxa fura o calção na corrida)
const FATIA = 0.02;
const ENCURTA_CALCAO = 0.02;   // a barra do calção sobe 2 cm (o calção de jogo mostra mais coxa)

export const caimentoLigado = (): boolean => typeof location === 'undefined' || !/[?&]caimento=0/.test(location.search);

type V3 = [number, number, number];
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const fatia = (y: number) => Math.floor(y / FATIA);

/** Pontos de repouso de todas as malhas cujo material começa com um dos prefixos (no espaço da cena). */
function pontos(cena: THREE.Object3D, teste: (nome: string) => boolean): V3[] {
  const out: V3[] = [];
  cena.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const nome = ((m.userData.matOriginal as string | undefined) ?? (m.material as THREE.Material).name ?? '').toLowerCase();
    if (!teste(nome)) return;
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) out.push([p.getX(i), p.getY(i), p.getZ(i)]);
  });
  return out;
}

/** Meia-largura (x) e frente/fundo (z) de cada fatia de altura, de um conjunto de pontos. */
function perfil(ps: V3[], filtro: (p: V3) => boolean = () => true) {
  const f = new Map<number, { x0: number; x1: number; z0: number; z1: number }>();
  for (const p of ps) {
    if (!filtro(p)) continue;
    const k = fatia(p[1]), s = f.get(k) ?? { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    s.x0 = Math.min(s.x0, p[0]); s.x1 = Math.max(s.x1, p[0]); s.z0 = Math.min(s.z0, p[2]); s.z1 = Math.max(s.z1, p[2]);
    f.set(k, s);
  }
  return f;
}

/** A coxa (pele da perna) de um lado: centro e meio-tamanho por fatia; acima da pele, repete a fatia mais alta. */
function coxa(pele: V3[], lado: 1 | -1) {
  const f = perfil(pele, (p) => p[0] * lado > 0);
  const topo = Math.max(...f.keys());
  return (y: number) => {
    const s = f.get(Math.min(fatia(y), topo));
    return s ? { cx: (s.x0 + s.x1) / 2, cz: (s.z0 + s.z1) / 2, rx: (s.x1 - s.x0) / 2, rz: (s.z1 - s.z0) / 2 } : null;
  };
}

function cada(cena: THREE.Object3D, prefixo: string, faz: (p: THREE.BufferAttribute) => void) {
  cena.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const nome = ((m.userData.matOriginal as string | undefined) ?? (m.material as THREE.Material).name ?? '').toLowerCase();
    if (!nome.startsWith(prefixo)) return;
    const g = m.geometry;
    if (g.userData.caimento) return;    // geometria dividida entre clones: ajusta uma vez só
    g.userData.caimento = true;
    faz(g.getAttribute('position') as THREE.BufferAttribute);
    g.attributes.position!.needsUpdate = true;
    g.computeBoundingBox(); g.computeBoundingSphere();
  });
}

/**
 * Aperta camisa e calção no corpo, com os marcos lidos do arquivo.
 */
function ajustar(cena: THREE.Object3D, mc: Marcos): void {
  let jaFeito = false;
  cena.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry.userData.caimento) jaFeito = true; });
  if (jaFeito || !caimentoLigado()) return;

  const pele = pontos(cena, (n) => /^(comprado|livre)_perna/.test(n));
  const calcao = pontos(cena, (n) => n.startsWith('calcao'));
  const camisa = pontos(cena, (n) => n.startsWith('camisa'));
  if (!calcao.length || !camisa.length) return;

  // ── CALÇÃO ──────────────────────────────────────────────────────────────────────────────────
  // Pernas: cada fatia abaixo do gancho encosta na coxa (centro da coxa, meio-tamanho + FOLGA). Acima do gancho
  // só o cós afina um pouco (a camisa cobre). A barra sobe ENCURTA_CALCAO.
  const coxas = { 1: pele.length ? coxa(pele, 1) : null, [-1]: pele.length ? coxa(pele, -1) : null } as Record<number, ReturnType<typeof coxa> | null>;
  const pernaCal = { 1: perfil(calcao, (p) => p[0] > 0), [-1]: perfil(calcao, (p) => p[0] < 0) } as Record<number, ReturnType<typeof perfil>>;
  const peleLado = { 1: pele.filter((p) => p[0] > 0), [-1]: pele.filter((p) => p[0] < 0) } as Record<number, V3[]>;
  // PERFORMANCE (14/12): a pele de cada lado por fatia de 2 cm. `folgaEm` olhava a perna INTEIRA pra cada ponto, em cada
  // passo da busca (segundos por corpo); o palmo de 4 cm cabe em 3 fatias vizinhas — mesmo resultado, uma fração da conta.
  const peleFatias = { 1: new Map<number, V3[]>(), [-1]: new Map<number, V3[]>() } as Record<number, Map<number, V3[]>>;
  for (const lado of [1, -1]) for (const q of peleLado[lado]!) { const k = fatia(q[1]), l = peleFatias[lado]!.get(k); if (l) l.push(q); else peleFatias[lado]!.set(k, [q]); }
  const peleEm = (lado: number, y: number): V3[] => {
    const k = fatia(y), f = peleFatias[lado]!, out: V3[] = [];
    for (let d = -1; d <= 1; d++) { const l = f.get(k + d); if (l) for (const q of l) if (Math.abs(q[1] - y) < 0.02) out.push(q); }
    return out;
  };
  const topoY = { 1: Math.max(...peleLado[1]!.map((p) => p[1])), [-1]: Math.max(...peleLado[-1]!.map((p) => p[1])) } as Record<number, number>;
  // O aperto é UM por fatia de 2 cm e por perna (centro + escala), misturado entre fatias vizinhas pela altura:
  // ponto a ponto o pano rasgava (vizinhos andando diferente). Em cada fatia a força é a maior que não deixa
  // nenhum ponto chegar a menos de FOLGA da coxa (ou de onde ele já estava, se o arquivo vinha mais justo).
  const sobe = (y: number) => y + ENCURTA_CALCAO * sm(mc.barraCalcaoY + 0.08, mc.barraCalcaoY, y);
  const quadril = (x: number, y2: number, z: number): [number, number] => {
    const q = sm(mc.ganchoY - 0.04, mc.ganchoY + 0.06, y2);
    return [x * (1 - 0.03 * q), z > 0.03 ? z - 0.01 * q * sm(0.03, 0.10, z) : z];
  };
  /** folga até a pele na direção do ponto (centro = média da pele num palmo de 4 cm), ou null se não há pele ali */
  const folgaEm = (lado: number, x: number, y2: number, z: number): number | null => {
    const viz = peleEm(lado, Math.min(y2, topoY[lado]! - 0.005));
    if (viz.length < 4) return null;
    let mx = 0, mz = 0;
    for (const q of viz) { mx += q[0]; mz += q[2]; }
    mx /= viz.length; mz /= viz.length;
    const dx = x - mx, dz = z - mz, r = Math.hypot(dx, dz), ux = r > 1e-4 ? dx / r : 1, uz = r > 1e-4 ? dz / r : 0;
    let pl = -Infinity;
    for (const q of viz) pl = Math.max(pl, (q[0] - mx) * ux + (q[2] - mz) * uz);
    return r - pl;
  };
  type Aperto = { cx: number; cz: number; ncx: number; ncz: number; kx: number; kz: number };
  const NADA: Aperto = { cx: 0, cz: 0, ncx: 0, ncz: 0, kx: 1, kz: 1 };
  const aplica = (a: Aperto, x: number, z: number): [number, number] => [a.ncx + (x - a.cx) * a.kx, a.ncz + (z - a.cz) * a.kz];
  const apertos = { 1: new Map<number, Aperto>(), [-1]: new Map<number, Aperto>() } as Record<number, Map<number, Aperto>>;
  const pos0 = calcao;   // pontos do arquivo
  for (const lado of [1, -1]) {
    for (const [k, sCal] of pernaCal[lado]!) {
      const yc = (k + 0.5) * FATIA, naPerna = sm(mc.ganchoY + 0.03, mc.ganchoY - 0.07, yc), c = coxas[lado]?.(sobe(yc));
      if (!c || naPerna <= 0) continue;
      const rx = (sCal.x1 - sCal.x0) / 2, rz = (sCal.z1 - sCal.z0) / 2, cx = (sCal.x0 + sCal.x1) / 2, cz = (sCal.z0 + sCal.z1) / 2;
      const kx0 = Math.min(1, (c.rx + FOLGA) / Math.max(rx, 1e-4)), kz0 = Math.min(1, (c.rz + FOLGA) / Math.max(rz, 1e-4));
      const daFatia = pos0.filter((p) => (p[0] >= 0 ? 1 : -1) === lado && Math.abs(fatia(p[1]) - k) <= 1);
      const comForca = (t: number): Aperto => ({ cx, cz, ncx: cx + (c.cx - cx) * 0.6 * t, ncz: cz + (c.cz - cz) * 0.6 * t, kx: 1 - t * (1 - kx0), kz: 1 - t * (1 - kz0) });
      const cabe = (a: Aperto) => daFatia.every((p) => {
        const y2 = sobe(p[1]), antes = folgaEm(lado, p[0], y2, p[2]);
        if (antes === null) return true;
        const [x1, z1] = aplica(a, p[0], p[2]), [x2, z2] = quadril(x1, y2, z1), agora = folgaEm(lado, x2, y2, z2)!;
        return agora >= Math.min(FOLGA, antes) - 0.0003;
      });
      let lo = 0, hi = naPerna * 0.85;
      if (cabe(comForca(hi))) lo = hi;
      else for (let it = 0; it < 8; it++) { const m = (lo + hi) / 2; if (cabe(comForca(m))) lo = m; else hi = m; }
      apertos[lado]!.set(k, comForca(lo));
    }
  }
  const apertoEm = (lado: number, y: number): Aperto => {
    // mistura linear entre os centros das duas fatias vizinhas (sem degrau entre fatias)
    const f = y / FATIA - 0.5, k0 = Math.floor(f), w = f - k0;
    const a = apertos[lado]!.get(k0) ?? NADA, b = apertos[lado]!.get(k0 + 1) ?? NADA;
    const usa = (u: Aperto, ref: Aperto) => (u === NADA ? { ...ref, kx: 1, kz: 1, ncx: ref.cx, ncz: ref.cz } : u);
    const A = usa(a, b), B = usa(b, a), l = (p: number, q: number) => p + (q - p) * w;
    return { cx: l(A.cx, B.cx), cz: l(A.cz, B.cz), ncx: l(A.ncx, B.ncx), ncz: l(A.ncz, B.ncz), kx: l(A.kx, B.kx), kz: l(A.kz, B.kz) };
  };
  cada(cena, 'calcao', (pos) => {
    for (let i = 0; i < pos.count; i++) {
      const x0 = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i), lado = x0 >= 0 ? 1 : -1, y2 = sobe(y0);
      const [x1, z1] = aplica(apertoEm(lado, y0), x0, z0), [x, z] = quadril(x1, y2, z1);
      pos.setXYZ(i, x, y2, z);
    }
  });

  // Como o calção ficou (a camisa não pode entrar nele).
  const calNovo = pontos(cena, (n) => n.startsWith('calcao'));
  const pCal = perfil(calNovo);

  // ── CAMISA ──────────────────────────────────────────────────────────────────────────────────
  // Tronco em V: abaixo da axila, a meia-largura vai fechando até 88% da do peito e a frente da barriga recua até
  // a linha do peito. As mangas (|x| além do ombro) ficam como estão. Nunca entra no calção (folga de 8 mm).
  const noTronco = (p: V3) => Math.abs(p[0]) < mc.ombroX * 0.85;
  const pCam = perfil(camisa, noTronco);
  let peitoX = 0, peitoZ = -Infinity;
  for (const [k, s] of pCam) {
    const y = (k + 0.5) * FATIA;
    if (y > mc.axilaY - 0.1 && y < mc.axilaY) { peitoX = Math.max(peitoX, Math.max(-s.x0, s.x1)); peitoZ = Math.max(peitoZ, s.z1); }
  }
  if (!peitoX || !isFinite(peitoZ)) return;
  const alvoX = peitoX * 0.88, alvoZ = peitoZ - 0.004;
  cada(cena, 'camisa', (pos) => {
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), z = pos.getZ(i);
      const y = pos.getY(i);
      const desce = sm(mc.axilaY, mc.axilaY - 0.18, y);                         // 0 na axila → 1 18 cm abaixo
      const tronco = 1 - sm(mc.ombroX - 0.03, mc.ombroX + 0.02, Math.abs(x));     // some na manga
      const s = pCam.get(fatia(y));
      if (!s || desce * tronco <= 0) continue;
      const c = pCal.get(fatia(y));
      const meia = Math.max(-s.x0, s.x1), cz = (s.z0 + s.z1) / 2;
      // largura: não abaixo do calção + 8 mm
      const minX = c ? Math.max(-c.x0, c.x1) + 0.008 : 0;
      const alvo = Math.max(alvoX, minX);
      if (meia > alvo) x *= 1 - desce * tronco * (1 - alvo / meia);
      // frente da barriga: recua até a linha do peito, sem passar da frente do calção + 8 mm
      if (z > cz && s.z1 > alvoZ) {
        const fr = Math.max(alvoZ, c ? c.z1 + 0.008 : -Infinity);
        if (s.z1 > fr) z = cz + (z - cz) * (1 - desce * tronco * (1 - (fr - cz) / (s.z1 - cz)));
      }
      pos.setX(i, x); pos.setZ(i, z);
    }
  });
}

/** O marco da barra do calção (a faixa pintada) sobe junto com a barra. Idempotente: guarda o valor do arquivo. */
function marcoDaBarra(cena: THREE.Object3D, ligado: boolean): void {
  cena.traverse((o) => {
    const d = o.userData as Record<string, number | undefined>;
    if (d.pescoco_y === undefined) return;
    d.barra_calcao_y_arquivo ??= d.barra_calcao_y ?? 0.71;
    d.barra_calcao_y = d.barra_calcao_y_arquivo + (ligado ? ENCURTA_CALCAO : 0);
  });
}

/** Ajusta (uma vez por geometria) e acerta os marcos desta cena. Chamar antes de `marcosDe`. */
export function vestirJusto(cena: THREE.Object3D, mc: Marcos): void {
  ajustar(cena, mc);
  let feito = false;
  cena.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry.userData.caimento) feito = true; });
  marcoDaBarra(cena, feito);
}

/** Eixo do braço dentro da manga (y, z), medido na própria camisa entre 5 e 12 cm depois do ombro. */
export function eixoDaManga(cena: THREE.Object3D, ombroX: number): [number, number] | null {
  const ps = pontos(cena, (n) => n.startsWith('camisa')).filter((p) => Math.abs(p[0]) > ombroX + 0.05 && Math.abs(p[0]) < ombroX + 0.12);
  if (ps.length < 8) return null;
  let y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of ps) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  return [(y0 + y1) / 2, (z0 + z1) / 2];
}
