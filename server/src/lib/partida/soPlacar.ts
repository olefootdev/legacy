/**
 * SÓ PLACAR (Etapa 8 — docs/match-engine/ROADMAP.md, "Três níveis de simulação") — o placar de uma partida que
 * ninguém assiste, sem motor: um Poisson pela força de cada time.
 *
 * Os três níveis (server/smartfield/niveis.py):
 *   - COMPLETA: o motor de posses, para a partida que o jogador vê ou comanda;
 *   - INSTANTÂNEA: o mesmo motor, sem o que só serve para assistir (`nivel: "instantanea"`);
 *   - SÓ PLACAR: este arquivo, para ligas fora do foco.
 *
 * A curva é a do MOTOR: os gols médios de cada lado por diferença de força (casa − fora), medidos no motor de
 * posses com times gerados em volta da força (niveis.time_da_forca), 800 partidas por diferença, −20 a +20, em 07/12.
 * O log da média é uma parábola na diferença; os coeficientes abaixo são o ajuste por mínimos quadrados. Com eles, o
 * Poisson acerta a vitória da casa do motor por diferença com erro ≤ 1,6 pp (só no −5, 4 pp) e o empate com ≤ 3 pp
 * (estudo: server/smartfield/estudo_niveis.py e scripts/test-so-placar.ts).
 *
 * Cada partida tem o SEU fio de sorteio: a chave competição|casa|fora|data vira a semente. O placar não depende da
 * ordem em que as partidas são simuladas, nem de quantas rodaram antes — e é o mesmo no aparelho e no servidor.
 *
 * PURO e sem importações, como placar.ts: o cliente importa direto daqui.
 */

/** ln(gols médios) = a + b·d + c·d², d = força da casa − força de fora (o mando já está no `a` da casa). */
export const CURVA_DO_MOTOR = {
  casa: [0.433623, 0.041101, -0.000258] as const,
  fora: [0.235916, -0.034291, -0.000064] as const,
};
/** A curva foi medida de −20 a +20; fora disso ela é estendida até ±30 e para. */
export const TETO_DA_DIFERENCA = 30;
/** Nenhum time faz mais que isto numa partida só placar. No teto da diferença (média 4,2) a chance de 10+ é 1,1%;
 *  na diferença 20 (média 3,2), 0,16%. */
export const TETO_DE_GOLS = 9;

export interface PartidaSoPlacar {
  /** id da competição (liga, copa) — entra no fio. */
  competicao: string;
  /** id do time da casa e do de fora — entram no fio. */
  casa: string;
  fora: string;
  /** a data da partida (kickoff em ms ou AAAA-MM-DD) — entra no fio. */
  data: string | number;
  /** força de cada time, a mesma escala do motor (overall 40–99). */
  forcaCasa: number;
  forcaFora: number;
}

/** A chave do fio de sorteio de uma partida. */
export function chaveDaPartida(p: Pick<PartidaSoPlacar, 'competicao' | 'casa' | 'fora' | 'data'>): string {
  return `${p.competicao}|${p.casa}|${p.fora}|${p.data}`;
}

/** FNV-1a de 32 bits (a semente) + mulberry32 (o fio): determinístico, rápido, igual em qualquer motor JS. */
export function fioDoSorteio(chave: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < chave.length; i++) {
    h ^= chave.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  let s = h >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gols médios de cada lado pela diferença de força (a curva do motor). */
export function mediaDeGols(forcaCasa: number, forcaFora: number): { casa: number; fora: number } {
  const d = Math.max(-TETO_DA_DIFERENCA, Math.min(TETO_DA_DIFERENCA, forcaCasa - forcaFora));
  const ln = (k: readonly [number, number, number]) => k[0] + k[1] * d + k[2] * d * d;
  return { casa: Math.exp(ln(CURVA_DO_MOTOR.casa)), fora: Math.exp(ln(CURVA_DO_MOTOR.fora)) };
}

/** Poisson pela inversa da acumulada: um sorteio por time (o fio anda sempre 2 passos). */
function golsDoPoisson(media: number, u: number): number {
  let p = Math.exp(-media);
  let acumulada = p;
  let k = 0;
  while (u > acumulada && k < TETO_DE_GOLS) {
    k += 1;
    p *= media / k;
    acumulada += p;
  }
  return k;
}

/** O placar da partida, só pela força. Mesma partida (mesma chave e forças) = mesmo placar, sempre. */
export function placarSoPlacar(p: PartidaSoPlacar): { casa: number; fora: number } {
  const fio = fioDoSorteio(chaveDaPartida(p));
  const media = mediaDeGols(p.forcaCasa, p.forcaFora);
  return { casa: golsDoPoisson(media.casa, fio()), fora: golsDoPoisson(media.fora, fio()) };
}
