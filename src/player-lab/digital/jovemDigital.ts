/**
 * JOVENS DA BASE SEM CLONES (11/12/2026) — rosto novo a partir de uma semente, dentro do espaço de rostos reais
 * do nosso DNA facial (motorRosto.ts). Mesma semente = mesmo rosto, em qualquer aparelho.
 *
 * - Forma: genes sorteados (normal, limitados a ±2,2 desvios: nada de "monstro") e puxados 20% para um rosto do
 *   elenco (o "parecido", só para a pele e o cabelo combinarem com a forma).
 * - Pele, cabelo, olhos: do elenco (o "parecido"), por enquanto — a forma é que faz o rosto novo.
 * - Sem clones: o sorteio é refeito enquanto o rosto ficar perto demais de alguém do elenco ou dos jovens já criados.
 * Jogador real (id 9xx) nunca entra: não está no modelo nem pode ser o "parecido".
 */
import type { ModeloDNA } from './motorRosto';

export interface JovemDigital { semente: number; genes: number[]; parecido: string; distanciaMinima: number }

function rng(s: number): () => number {
  let a = s >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const normal = (r: () => number) => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());
const dist = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, x, i) => s + (x - (b[i] ?? 0)) ** 2, 0));

/** Distância mínima para não ser clone, em desvios (o par mais parecido do elenco fica em ~2,8; a mediana em ~6). */
export const SEM_CLONE = 3.0;

export function gerarJovem(m: ModeloDNA, semente: number, jaCriados: number[][] = [], opcoes: { parecido?: string; puxa?: number } = {}): JovemDigital {
  const ids = Object.keys(m.elenco).filter((i) => !i.startsWith('9'));
  const r = rng(semente);
  let melhor: JovemDigital | undefined;
  for (let tentativa = 0; tentativa < 40; tentativa++) {
    const parecido = opcoes.parecido ?? ids[Math.floor(r() * ids.length)]!, base = m.elenco[parecido]!, puxa = opcoes.puxa ?? 0.2;
    const genes = Array.from({ length: m.k }, (_, i) => {
      const g = (1 - puxa) * normal(r) + puxa * base[i]!;
      return Math.max(-2.2, Math.min(2.2, g));
    });
    const dmin = Math.min(...ids.map((i) => dist(genes, m.elenco[i]!)), ...jaCriados.map((g) => dist(genes, g)));
    const j = { semente, genes, parecido, distanciaMinima: dmin };
    if (!melhor || dmin > melhor.distanciaMinima) melhor = j;
    if (dmin >= SEM_CLONE) return j;
  }
  return melhor!;
}

/** Uma turma de N jovens sem clones entre si nem com o elenco. */
export function gerarTurma(m: ModeloDNA, semente: number, n: number): JovemDigital[] {
  const t: JovemDigital[] = [];
  for (let i = 0; i < n; i++) t.push(gerarJovem(m, semente * 7919 + i * 104729, t.map((j) => j.genes)));
  return t;
}
