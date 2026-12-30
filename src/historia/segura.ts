/**
 * SEGURA A BRONCA — o desafio por link (docs/HISTORIA.md). PURO.
 * Aos 70 minutos, o Terrão da Cida ganha por 1×0 do Corre do Morro, o time do Mola. Todo mundo joga a MESMA partida: mesmos times e mesma sorte
 * (a semente vai no link); só mudam as decisões. O resultado é do motor, como em qualquer partida.
 */
import { elencoDoChefe } from './chefes';
import { SEMENTES } from './seguraSementes';
import { awayPayloadsFromPlayers } from '@/match/quickEngaged/buildQuickPlanInputs';
import type { MatchPlanEvent } from '@/match/quickPlanTypes';
import type { FetchQuickPlanInput } from '@/match/quickPlanClient';
import { contarPartida, escolhasVazias, golDoLance, lanceDoEvento, type Escolhas, type LanceDaVerdade } from '../../server/src/lib/partida/placar';

export const INICIO = 70;
export const FIM = 90;
/** Os três momentos em que se escolhe como segurar. */
export const PARADAS = [70, 77, 84] as const;
export type Jeito = 'defend' | 'possession' | 'counter';
export const JEITOS: readonly Jeito[] = ['defend', 'possession', 'counter'];
/** Ajuste de força do Mola aqui: o desafio tem de ser difícil de segurar. */
export const AJUSTE = 6;

type EventoDoPlano = MatchPlanEvent;
export interface Trecho { de: number; eventos: EventoDoPlano[]; momentum: number[] }

const meu = () => awayPayloadsFromPlayers(elencoDoChefe(1, 8)).map((p) => ({ ...p, id: p.id.replace('historia-c1', 'segura') }));

export const sementeDe = (j: number): string => SEMENTES[(((j | 0) % SEMENTES.length) + SEMENTES.length) % SEMENTES.length]!;

/** Costura: cada trecho manda do minuto dele em diante. */
export function eventosAte(trechos: readonly Trecho[]): EventoDoPlano[] {
  return trechos.flatMap((t, i) => t.eventos.filter((e) => e.minute >= t.de && e.minute < (trechos[i + 1]?.de ?? FIM + 1)));
}
const lances = (trechos: readonly Trecho[]): LanceDaVerdade[] => eventosAte(trechos).map(lanceDoEvento).filter((l): l is LanceDaVerdade => !!l);

/** O pedido ao motor para o próximo trecho. `jeitos` inclui o que acabou de ser escolhido. */
export function pedido(semente: string, trechos: readonly Trecho[], jeitos: readonly Jeito[], escolhas: Escolhas): FetchQuickPlanInput {
  const de = PARADAS[jeitos.length - 1]!;
  const c = contarPartida(lances(trechos), escolhas, de);
  const ultimo = trechos[trechos.length - 1];
  return {
    seed: semente, homeShort: 'TER', awayShort: 'COR', homeStrength: 40, awayStrength: 42 + AJUSTE,
    homeLineup: meu(), awayLineup: awayPayloadsFromPlayers(elencoDoChefe(2, AJUSTE)),
    mode: 'from_minute', fromMinute: de,
    estado: {
      home_score: 1 + c.placar[0], away_score: c.placar[1], momentum_end: ultimo?.momentum[de - 1 - ultimo.de] ?? 42,
      cards_home: c.cartoes.home, cards_away: c.cartoes.away, sent_off_home: c.expulsos.home, sent_off_away: c.expulsos.away,
      expulsos: c.expulsosIds, amarelados: c.amareladosIds, choque: Math.round(c.choque * 100) / 100,
    } as FetchQuickPlanInput['estado'],
    comandos: jeitos.map((estilo, i) => ({ minuto: PARADAS[i]!, tipo: 'estilo' as const, estilo })),
  };
}


export function lerTrecho(de: number, plano: { events?: unknown; momentum_curve?: unknown }): Trecho {
  return { de, eventos: Array.isArray(plano.events) ? plano.events as EventoDoPlano[] : [], momentum: Array.isArray(plano.momentum_curve) ? plano.momentum_curve as number[] : [] };
}

export interface Situacao { nos: number; eles: number; /** Minuto do empate; null = ainda vencendo. */ caiu: number | null }
/** Placar até o minuto (inclusive), só com gols decididos pela mesma conta da partida. */
export function situacao(trechos: readonly Trecho[], escolhas: Escolhas, ate: number): Situacao {
  let nos = 1, eles = 0;
  for (const l of lances(trechos)) {
    if (l.m > ate) break;
    if (!golDoLance(l, escolhas)) continue;
    if (l.lado === 'home') nos++; else eles++;
    if (nos <= eles) return { nos, eles, caiu: l.m };
  }
  return { nos, eles, caiu: null };
}
export const segurou = (caiu: number | null) => (caiu == null ? FIM - INICIO : Math.max(0, caiu - INICIO));
export { escolhasVazias };
