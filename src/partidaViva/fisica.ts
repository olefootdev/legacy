/**
 * PARTIDA VIVA — física simples do coreógrafo: corpos, passo fixo, sorteio
 * por seed e o movimento natural (aceleração limitada, chegada suave,
 * separação entre fichas). Sem Math.random: tudo determinístico.
 */
import { FORMATION_BASES } from '@/match-engine/formations/catalog';
import type { FormationSchemeId } from '@/match-engine/types';
import type { Ficha } from './tipos';

export const DT = 0.1;
/**
 * TELEPORTE_ANTIGO=1 (13/12, bateria do corpo §8): volta os reinícios em que um jogador só pulava de lugar — quem dá a saída
 * aparecendo no centro depois do gol, o goleiro entrando pelo corte no tiro de meta, o cobrador que chegava a tempo
 * entrando pelo corte. Só pra comparar antes × depois.
 */
export const TELEPORTE_ANTIGO = typeof process !== 'undefined' && !!process.env?.TELEPORTE_ANTIGO;
export const C = 105;
export const L = 68;
/** Bola "no pé" de quem a tem (mais longe que isso, ele vai buscá-la). */
export const BOLA_PERTO = 2.5;
/** Pé na bola: a esta distância alguém pode chutá-la. */
export const PE_NA_BOLA = 1.6;

export interface Corpo {
  f: Ficha;
  x: number; z: number; vx: number; vz: number;
  px: number; pz: number; // posição no passo anterior (interpolação)
  /** Posição dois passos atrás (Match Director S4: a curva entre os décimos sai suave, sem quebra de velocidade). */
  ppx?: number; ppz?: number;
  ancora: { x: number; z: number };
  alvo: { x: number; z: number } | null;
  vmax: number;
}

/** `fixo`: a bola vai ao PONTO (jogada contada), não persegue o receptor. */
export interface Voo { x0: number; z0: number; x1: number; z1: number; t: number; dur: number; altura: number; para: Corpo | null; fixo?: boolean; /** A ponte de antes do lance (pode correr mais). */ ponte?: boolean; /** Não é chute: a bola rolando pro lugar da falta/cobrança. */ rola?: boolean; /** Altura de onde a bola sai (lateral com a mão, goleiro). */ h0?: number; /** Quem chuta (diagnóstico da régua). */ de?: Corpo | null; /** Desvio de rota aplicado até agora (a bola encontra o pé). */ ox?: number; oz?: number; /** Finalização (chega no gol na hora: não entra na trava do passo). */ chute?: boolean; /** FASE 3 (09/12): altura em que a bola CHEGA (a cabeça, no cruzamento disputado). */ h1?: number; /** LEGACY 5 · F2: defesa de MERGULHO — a bola vai aonde a mão do clipe chega: `lado` m pro lado e `frente` m pra frente do goleiro. */ mergulho?: { lado: number; frente: number } }

export function semente(str: string): () => number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function esquema(f: string): FormationSchemeId {
  return (f in FORMATION_BASES ? f : '4-3-3') as FormationSchemeId;
}

/** Um passo de movimento: vai pro alvo com inércia e se afasta de quem está colado. */
export function moverCorpo(c: Corpo, alvo: { x: number; z: number }, todos: readonly Corpo[]): void {
  const dx = alvo.x - c.x, dz = alvo.z - c.z;
  const d = Math.hypot(dx, dz) || 1e-6;
  // Freia como gente (27/11): só o que precisa pra parar no alvo (v² = 2·a·d, a = 7 m/s²). Antes freava linear
  // desde 5 m e os últimos metros levavam mais de 1 s — quem ia receber chegava depois da bola (a bola fantasma).
  const v = Math.min(c.vmax, Math.sqrt(2 * 7 * Math.max(0, d - 0.15)));
  let ax = (dx / d) * v - c.vx, az = (dz / d) * v - c.vz;
  for (const o of todos) {
    if (o === c) continue;
    const ex = c.x - o.x, ez = c.z - o.z, e = Math.hypot(ex, ez);
    if (e < 2.2 && e > 0.01) { ax += (ex / e) * (2.2 - e) * 2.5; az += (ez / e) * (2.2 - e) * 2.5; }
  }
  const m = Math.hypot(ax, az), A = 10 * DT;
  if (m > A) { ax = (ax / m) * A; az = (az / m) * A; }
  const s0 = Math.hypot(c.vx, c.vz);
  c.vx += ax; c.vz += az;
  // O empurrão de quem está perto não vira velocidade de desenho (bateria 27/11: 10–11 m/s com o teto em 9,5): ninguém
  // passa do próprio teto — só quem já vinha mais rápido (o teto caiu agora) desacelera aos poucos, sem tranco.
  const s = Math.hypot(c.vx, c.vz), teto = Math.max(c.vmax, s0 - A);
  if (s > teto) { c.vx *= teto / s; c.vz *= teto / s; }
  c.x = lim(c.x + c.vx * DT, -2, C + 2);
  c.z = lim(c.z + c.vz * DT, -2, L + 2);
}
