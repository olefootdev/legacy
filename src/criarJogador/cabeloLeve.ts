/**
 * CREATE YOUR PLAYER — o cabelo em três níveis, como o scripts/digitalizar/cabelo-leve.mts faz pros Genesis:
 * inteiro (prévia), "meio" (corpo completo na partida, ~4 mil triângulos) e "leve" (corpo de longe, ~2 mil).
 * Lâminas: fica 1 mecha em cada N, mais larga pra cobrir o mesmo couro. Dreads: fica 1 trança em cada N (sem o
 * meshoptimizer do script, que no aparelho seria mais um pacote).
 */
export interface CabeloGerado { tipo: 'lamina' | 'dread'; cor: number[]; p: number[]; n: number[]; u: number[]; c: number[]; i: number[]; faixa: { p: number[]; n: number[]; i: number[] } }

export async function simplificarCabelo(c: CabeloGerado, ALVO: number): Promise<CabeloGerado> {
  const V = c.p.length / 3, pai = Array.from({ length: V }, (_, i) => i), raiz = (x: number): number => { while (pai[x] !== x) x = pai[x] = pai[pai[x]!]!; return x; };
  for (let t = 0; t < c.i.length; t += 3) { pai[raiz(c.i[t]!)] = raiz(c.i[t + 1]!); pai[raiz(c.i[t + 2]!)] = raiz(c.i[t + 1]!); }
  const comp = new Map<number, { v: number[]; t: number[] }>();
  for (let v = 0; v < V; v++) { const r = raiz(v); let x = comp.get(r); if (!x) { x = { v: [], t: [] }; comp.set(r, x); } x.v.push(v); }
  for (let t = 0; t < c.i.length; t += 3) comp.get(raiz(c.i[t]!))!.t.push(t);
  const out: CabeloGerado = { tipo: c.tipo, cor: c.cor, p: [], n: [], u: [], c: [], i: [], faixa: c.faixa };
  const m: number[] = [];
  const P = (v: number): number[] => c.p.slice(v * 3, v * 3 + 3);
  const por = (v: number, p: number[]) => { if (m[v] === undefined) { m[v] = out.p.length / 3; out.p.push(...p); out.n.push(...c.n.slice(v * 3, v * 3 + 3)); out.u.push(...c.u.slice(v * 2, v * 2 + 2)); out.c.push(c.c[v]!); } return m[v]!; };
  if (c.tipo === 'dread') {
    const { MeshoptSimplifier: Simp } = await import('meshoptimizer');
    await Simp.ready;
    const [fim] = Simp.simplify(new Uint32Array(c.i), new Float32Array(c.p), 3, ALVO * 3, 0.2);
    for (const v of fim) out.i.push(por(v, P(v)));
    return out;
  }
  const tris = c.i.length / 3, passo = Math.max(1, tris / ALVO), larg = Math.min(2.1, Math.sqrt(passo) * 1.12);
  let s = 7; const rd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (const x of comp.values()) {
    if (!x.t.length || rd() > 1 / passo) continue;
    const q = new Map<number, number[]>();
    {
      // alarga em volta do meio da mecha, altura por altura (mesmo v da textura = mesma altura)
      const alt = new Map<string, number[]>();
      for (const v of x.v) { const k = c.u[v * 2 + 1]!.toFixed(3); let l = alt.get(k); if (!l) { l = []; alt.set(k, l); } l.push(v); }
      for (const vs of alt.values()) { const meio = [0, 1, 2].map((a) => vs.reduce((t, v) => t + P(v)[a]!, 0) / vs.length); for (const v of vs) q.set(v, P(v).map((y, a) => meio[a]! + (y - meio[a]!) * larg)); }
    }
    for (const t of x.t) for (let k = 0; k < 3; k++) { const v = c.i[t + k]!; out.i.push(por(v, q.get(v) ?? P(v))); }
  }
  return out;
}
