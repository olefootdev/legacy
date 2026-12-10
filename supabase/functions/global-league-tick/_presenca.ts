/**
 * LIGA GLOBAL — PRESENÇA, PAUSA E AUSÊNCIA (fase 3 do Olefoot engajado,
 * docs/OLEFOOT-ENGAJADO.md §1.6 e §6). Regras puras, sem banco e sem import:
 * este arquivo tem uma CÓPIA EXATA em supabase/functions/global-league-tick/_presenca.ts
 * (o Deno não importa de server/); `npm run test:liga-global-presenca` confere.
 *
 *   · Dia = Brasília. Entrar no jogo no dia (abrir o app ou terminar uma partida
 *     com custódia válida) marca presença.
 *   · Dia fechado sem presença: o time PAUSA (não joga: W.O. pro adversário, fora
 *     do mata-mata do dia) e perde 3 × dias seguidos fora, nunca abaixo de 0.
 *   · Reativar = abrir o jogo E ganhar 1 partida (vitória com custódia válida).
 *     Abrir sem ganhar já para a perda de pontos daquele dia, mas o time segue pausado.
 */

export const PERDA_POR_DIA_FORA_GLOBAL = 3;

/** 'AAAA-MM-DD' do dia em Brasília (UTC−3). */
export function diaBrasilia(ms: number): string {
  return new Date(ms - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

function diaMs(dia: string): number {
  return Date.parse(`${dia}T00:00:00.000Z`);
}

export function somarDias(dia: string, n: number): string {
  return new Date(diaMs(dia) + n * 86400000).toISOString().slice(0, 10);
}

export function diasEntre(de: string, ate: string): number {
  return Math.round((diaMs(ate) - diaMs(de)) / 86400000);
}

export interface PresencaDoTime {
  /** Último dia (Brasília) em que o manager entrou. */
  presenca_dia: string;
  /** Até que dia a perda por ausência já foi cobrada (idempotência). */
  ausencia_aplicada_ate: string | null;
  /** Desde quando o time está pausado (null = jogando). */
  pausado_desde: string | null;
  points: number;
  perdidos_por_ausencia: number;
}

export interface ViradaDoDia {
  perda: number;
  mudou: boolean;
  novo: Pick<PresencaDoTime, 'ausencia_aplicada_ate' | 'pausado_desde' | 'points' | 'perdidos_por_ausencia'>;
}

/**
 * Na virada pro dia `hoje`, cobra os dias FECHADOS sem presença ainda não cobrados
 * (de presenca_dia+1 até ontem) — o dia d custa 3 × (d − presenca_dia) — e pausa
 * quem ficou um dia inteiro fora. Rodar duas vezes no mesmo dia não cobra de novo.
 */
export function viradaDoDia(t: PresencaDoTime, hoje: string): ViradaDoDia {
  const ontem = somarDias(hoje, -1);
  const novo = {
    ausencia_aplicada_ate: t.ausencia_aplicada_ate,
    pausado_desde: t.pausado_desde,
    points: t.points,
    perdidos_por_ausencia: t.perdidos_por_ausencia,
  };
  if (t.presenca_dia >= ontem) return { perda: 0, mudou: false, novo };

  const primeiroFora = somarDias(t.presenca_dia, 1);
  let d = t.ausencia_aplicada_ate && t.ausencia_aplicada_ate >= primeiroFora ? somarDias(t.ausencia_aplicada_ate, 1) : primeiroFora;
  let perdaBruta = 0;
  for (; d <= ontem; d = somarDias(d, 1)) perdaBruta += PERDA_POR_DIA_FORA_GLOBAL * diasEntre(t.presenca_dia, d);
  const perda = Math.min(Math.max(0, t.points), perdaBruta);
  novo.points = t.points - perda;
  novo.perdidos_por_ausencia = t.perdidos_por_ausencia + perda;
  novo.ausencia_aplicada_ate = ontem;
  novo.pausado_desde = t.pausado_desde ?? primeiroFora;
  const mudou = perda > 0 || novo.pausado_desde !== t.pausado_desde || novo.ausencia_aplicada_ate !== t.ausencia_aplicada_ate;
  return { perda, mudou, novo };
}

/** O manager entrou hoje (abriu o app ou terminou partida); `venceu` = vitória com custódia válida. */
export function registrarPresenca(t: Pick<PresencaDoTime, 'presenca_dia' | 'pausado_desde'>, hoje: string, venceu: boolean) {
  return {
    presenca_dia: t.presenca_dia > hoje ? t.presenca_dia : hoje,
    pausado_desde: venceu ? null : t.pausado_desde,
  };
}

/** Quanto o time perde na próxima virada se o manager não entrar hoje. */
export function perdeNaVirada(t: Pick<PresencaDoTime, 'presenca_dia'>, hoje: string): number {
  return t.presenca_dia >= hoje ? 0 : PERDA_POR_DIA_FORA_GLOBAL * diasEntre(t.presenca_dia, hoje);
}
