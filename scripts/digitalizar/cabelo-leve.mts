/**
 * Cabelo do corpo leve: npx tsx scripts/digitalizar/cabelo-leve.mts
 * Lê arte-comprada/digital-john/cabelo_XXX.json (o rosto do JOHN; o corpo livre foi apagado em 11/12) e grava cabelo_XXX.bin (inteiro, laboratório), cabelo_meio_XXX.bin
 * (corpo completo na partida) e cabelo_leve_XXX.bin (corpo leve), fora do git.
 * Binário com inteiros de 16 bits: ~1/4 do JSON. Quem lê é `carregarCabelo` (rostoDigital.ts). Lâminas: fica 1 mecha em cada N, mais
 * larga pra cobrir o mesmo couro. Dreads: a malha simplificada. Alvo ~2 mil triângulos.
 */
import fs from 'node:fs';
import { MeshoptSimplifier as Simp } from 'meshoptimizer';
const D = 'public/partida3d/comprado/digital/', FONTE = 'arte-comprada/digital-john/';
/** u32 tamanho do cabeçalho + cabeçalho + blocos alinhados em 4. Posição ×16000, normal ×127, uv ×3000, tom ×100. */
function empacotar(c: { tipo: string; cor?: number[]; mecha?: number[]; atlas?: number; franja?: number; p: number[]; n: number[]; u: number[]; c: number[]; i: number[]; faixa: { p: number[]; n: number[]; i: number[] } }): Buffer {
  const b: Record<string, [number, number]> = {}, partes: Buffer[] = []; let o = 0;
  const por = (k: string, a: ArrayBufferView) => { const x = Buffer.alloc(Math.ceil(a.byteLength / 4) * 4); Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(x); b[k] = [o, a.byteLength]; o += x.length; partes.push(x); };
  const i16 = (a: number[], s: number) => Int16Array.from(a, (x) => { const v = Math.round(x * s); if (Math.abs(v) > 32767) throw new Error(`fora da faixa: ${x}`); return v; });
  por('p', i16(c.p, 16000)); por('n', Int8Array.from(c.n, (x) => Math.round(x * 127))); por('u', i16(c.u, 3000)); por('c', Uint8Array.from(c.c, (x) => Math.min(255, Math.round(x * 100)))); por('i', Uint16Array.from(c.i));
  por('fp', i16(c.faixa.p, 16000)); por('fn', Int8Array.from(c.faixa.n, (x) => Math.round(x * 127))); por('fi', Uint16Array.from(c.faixa.i));
  let h = JSON.stringify({ tipo: c.tipo, cor: c.cor, mecha: c.mecha, atlas: c.atlas, franja: c.franja, b }); h += ' '.repeat((4 - (h.length % 4)) % 4);
  const t = Buffer.alloc(4); t.writeUInt32LE(h.length);
  return Buffer.concat([t, Buffer.from(h), ...partes]);
}
await Simp.ready;
for (const id of fs.readdirSync(FONTE).map((f) => /^cabelo_(\d+)\.json$/.exec(f)?.[1]).filter(Boolean)) {
  const c = JSON.parse(fs.readFileSync(`${FONTE}cabelo_${id}.json`, 'utf8'));
  const simplificar = (ALVO: number) => {
  const V = c.p.length / 3, pai = Array.from({ length: V }, (_, i) => i), raiz = (x: number): number => { while (pai[x] !== x) x = pai[x] = pai[pai[x]!]!; return x; };
  for (let t = 0; t < c.i.length; t += 3) { pai[raiz(c.i[t])] = raiz(c.i[t + 1]); pai[raiz(c.i[t + 2])] = raiz(c.i[t + 1]); }
  const comp = new Map<number, { v: number[]; t: number[] }>();
  for (let v = 0; v < V; v++) { const r = raiz(v); (comp.get(r) ?? comp.set(r, { v: [], t: [] }).get(r)!).v.push(v); }
  for (let t = 0; t < c.i.length; t += 3) comp.get(raiz(c.i[t]))!.t.push(t);
  const out = { tipo: c.tipo, p: [] as number[], n: [] as number[], u: [] as number[], c: [] as number[], i: [] as number[], faixa: c.faixa };
  const m: number[] = [];
  const por = (v: number, p: number[]) => { if (m[v] === undefined) { m[v] = out.p.length / 3; out.p.push(...p.map((x) => +x.toFixed(4))); out.n.push(...c.n.slice(v * 3, v * 3 + 3).map((x: number) => +x.toFixed(3))); out.u.push(...c.u.slice(v * 2, v * 2 + 2).map((x: number) => +x.toFixed(4))); out.c.push(+c.c[v].toFixed(2)); } return m[v]!; };
  const P = (v: number): number[] => c.p.slice(v * 3, v * 3 + 3);
  let tris = c.i.length / 3;
  if (c.tipo === 'lamina') {
    const todos = [...comp.values()].filter((x) => x.t.length), passo = Math.max(1, tris / ALVO), larg = Math.min(2.1, Math.sqrt(passo) * 1.12);
    let s = 7; const rd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (const x of todos) {
      if (rd() > 1 / passo) continue;
      // alarga em volta do meio da mecha, altura por altura (mesmo v da textura = mesma altura)
      const alt = new Map<string, number[]>();
      for (const v of x.v) { const k = c.u[v * 2 + 1].toFixed(3); (alt.get(k) ?? alt.set(k, []).get(k)!).push(v); }
      const q = new Map<number, number[]>();
      for (const vs of alt.values()) { const meio = [0, 1, 2].map((a) => vs.reduce((t, v) => t + P(v)[a]!, 0) / vs.length); for (const v of vs) q.set(v, P(v).map((y, a) => meio[a]! + (y - meio[a]!) * larg)); }
      for (const t of x.t) for (let k = 0; k < 3; k++) { const v = c.i[t + k]; out.i.push(por(v, q.get(v)!)); }
    }
  } else {
    const [fim] = Simp.simplify(new Uint32Array(c.i), new Float32Array(c.p), 3, ALVO * 3, 0.2);
    for (const v of fim) out.i.push(por(v, P(v)));
  }
  return { ...out, cor: c.cor, mecha: c.mecha, atlas: c.atlas };
  };
  // cabelo da foto (real/cabelo_foto.py): casca contínua, os níveis já vêm prontos no JSON
  const out = c.leve ?? simplificar(2200), meio = c.meio ?? simplificar(4200);
  console.log(id, c.tipo, c.i.length / 3, '→ meio', meio.i.length / 3, '→ leve', out.i.length / 3);
  fs.writeFileSync(`${D}cabelo_meio_${id}.bin`, empacotar(meio));
  fs.writeFileSync(`${D}cabelo_${id}.bin`, empacotar(c));
  fs.writeFileSync(`${D}cabelo_leve_${id}.bin`, empacotar(out));
}
