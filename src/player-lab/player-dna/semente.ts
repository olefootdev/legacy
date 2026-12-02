/** Sorteio reproduzível: a mesma semente dá sempre a mesma sequência (mulberry32). */
export interface Sorte { n(): number; entre(a: number, b: number): number; int(a: number, b: number): number; um<T>(l: readonly T[]): T; pesado<T extends string>(p: Partial<Record<T, number>>): T; normal(desvio?: number): number }

export function sorteDe(semente: number): Sorte {
  let a = (semente >>> 0) || 0x9e3779b9;
  const n = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const s: Sorte = {
    n,
    entre: (x, y) => x + (y - x) * n(),
    int: (x, y) => Math.floor(x + (y - x + 1) * n()),
    um: (l) => l[Math.floor(n() * l.length)]!,
    pesado: (p) => {
      const itens = Object.entries(p) as [string, number][];
      const total = itens.reduce((t, [, w]) => t + Math.max(0, w), 0);
      let r = n() * total;
      for (const [k, w] of itens) { r -= Math.max(0, w); if (r <= 0) return k as never; }
      return itens[itens.length - 1]![0] as never;
    },
    // soma de 3 uniformes ≈ sino, em −1..1
    normal: (desvio = 1) => ((n() + n() + n()) / 1.5 - 1) * desvio,
  };
  return s;
}

export function hashTexto(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
