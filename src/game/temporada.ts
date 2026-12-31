/**
 * VIRADA DE TEMPORADA — todo mundo recomeça os pontos e as conquistas do zero.
 *
 * Decisão do fundador (10/12): "zerar todas as ligas, todos os pontos e
 * recomeçar todos os pontos e conquistas do zero a partir de hoje". Ficam o
 * EXP (carteira), o elenco, o clube, as estruturas e a staff. Só pontos e
 * conquistas zeram.
 *
 * Como funciona: cada save carrega a marca da temporada em que nasceu. Um save
 * com marca diferente de `TEMPORADA_ATUAL` (ou sem marca: todo save de antes
 * de hoje) perde os campos de `CAMPOS_DA_TEMPORADA` ao ser carregado, e a
 * hidratação normal os recria nos valores de um clube novo. Vale pro save do
 * aparelho (localStorage) e pro do servidor (`manager_game_state`): a marca
 * do servidor mora em `onboarding_flags.temporada` (jsonb, sem migration).
 *
 * Virada de 2027 (31/12): "Resetar todos os pontos", com a abertura em 03/01/2027.
 * Respeito e medalhas atravessam a virada (docs/RESPEITO.md).
 *
 * Pra zerar de novo no futuro: troque `TEMPORADA_ATUAL` e rode o SQL do servidor
 * (docs/OLEFOOT-ENGAJADO.md §8).
 */
import type { OlefootGameState } from './types';
import { respeitoConferido } from '@/respeito/conferir';
import { diaDeBrasilia } from './dailyChallenges';
import { comTemporada, resumoDaTemporada } from '@/carreira/carreira';

export const TEMPORADA_ATUAL = '2027-01-03';

/** Campos de pontos e conquistas: recomeçam do zero na virada. */
export const CAMPOS_DA_TEMPORADA = [
  // Liga offline (tabela, calendário, forma, histórico de resultados)
  'form',
  'results',
  'leagueSeason',
  'leagueSchedule',
  'nextFixture',
  // Troféus, títulos e recordes
  'memorableTrophyUnlockedIds',
  'ligaOle',
  'ligaOleResultFlash',
  'ligaOleTitles',
  'ligaOleNemesis',
  'ligaOleLastDefeated',
  'legendsCup',
  'legendsCupResultFlash',
  'legendsCupTitles',
  'quickBestWin',
  'lastQuickNewRecord',
  // Rankings e ligas cumulativas
  'competitiveRanking',
  'olefootRanked',
  'olefootLeague',
  'localLeagues',
  'globalLeague',
  'globalLeagueMVP',
  'globalLeagueMilestonesClaimed',
  'lastProcessedGlobalRound',
  // Sequências, desafios e pontuação de carreira
  'quickMatchStreak',
  'dailyChallenges',
  'streakChallenges',
  'managerScore',
  'clubRenown',
  // Números da temporada dos jogadores (gols, jogos, notas)
  'playerSeasonLedger',
] as const satisfies readonly (keyof OlefootGameState)[];

export function eDaTemporadaAtual(marca: unknown): boolean {
  return marca === TEMPORADA_ATUAL;
}

/**
 * Tira os campos da temporada de um save velho. Devolve o mesmo objeto se o
 * save já é da temporada atual. Não recria nada: quem chama hidrata depois.
 */
export function semPontosDeTemporadaVelha<T extends Partial<OlefootGameState>>(raw: T): T {
  if (eDaTemporadaAtual(raw.temporada)) return raw;
  const limpo: Record<string, unknown> = { ...raw };
  // Respeito: o que a temporada velha provou vira medalha ANTES de os títulos zerarem.
  limpo.respeito = respeitoConferido(raw, diaDeBrasilia(), raw.temporada ?? 'antes-de-2026-12-10');
  // Fase 1: antes de zerar, a temporada que acabou vira uma linha do histórico da carreira.
  if ((raw.results?.length ?? 0) > 0 || (raw.finance?.expLifetimeEarned ?? 0) > 0) {
    limpo.carreiraHistorico = comTemporada(raw.carreiraHistorico, resumoDaTemporada(raw));
  }
  for (const campo of CAMPOS_DA_TEMPORADA) delete limpo[campo];
  return limpo as T;
}
