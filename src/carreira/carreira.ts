/**
 * CARREIRA DO MANAGER (Fase 1 do plano "Olefoot engajado").
 *
 *  - VANTAGENS: cada um dos 8 cargos (systems/careerTiers.ts) dá uma vantagem nova.
 *    Nada que já é de todos fica travado: o cargo só acrescenta.
 *  - REPUTAÇÃO 0–100: sobe e desce com o resultado (forma, títulos, metas do conselho).
 *    O renome (systems/renown.ts) é a fama que nunca cai; a reputação é o momento.
 *  - HISTÓRICO: cada temporada vira uma linha que sobrevive à virada (game/temporada.ts).
 *  - PRIMEIRA SEMANA: 7 dias, uma tarefa por dia, troféu no fim.
 * PURO: sem React, sem relógio próprio.
 */
import type { OlefootGameState } from '@/game/types';
import type { MissionEvent } from '@/progression/types';
import { computeCareerTier } from '@/systems/careerTiers';
import { L } from '@/i18n/L';

// ───────────────────────────── VANTAGENS ─────────────────────────────

export type IdDaVantagem =
  | 'primeira_semana' | 'olheiro' | 'joia_da_base' | 'especializacao'
  | 'copa_fim_de_semana' | 'copa_continental' | 'sala_da_fama' | 'estatua';

export interface Vantagem { id: IdDaVantagem; cargo: number; titulo: string; descricao: string }

export function vantagens(): Vantagem[] {
  return [
    { id: 'primeira_semana', cargo: 1, titulo: L('Primeira semana guiada', 'Guided first week'), descricao: L('Uma tarefa por dia durante 7 dias, com EXP e o troféu da primeira semana.', 'One task a day for 7 days, with EXP and the first-week trophy.') },
    { id: 'olheiro', cargo: 2, titulo: L('Olheiro com relatório semanal', 'Weekly scout report'), descricao: L('Toda semana o olheiro indica jogadores que cabem no seu time.', 'Every week the scout recommends players that fit your team.') },
    { id: 'joia_da_base', cargo: 3, titulo: L('A academia revela joias', 'The academy reveals gems'), descricao: L('A cada temporada a base revela jovens; mais nível na academia, mais joias.', 'Each season the academy reveals youngsters; a better academy, more gems.') },
    { id: 'especializacao', cargo: 4, titulo: L('Especialização do manager', 'Manager specialization'), descricao: L('Escolha um caminho: tático, mercado, base ou motivador. Cada um dá um bônus.', 'Pick a path: tactician, dealmaker, academy or motivator. Each gives a bonus.') },
    { id: 'copa_fim_de_semana', cargo: 5, titulo: L('Copa de fim de semana', 'Weekend cup'), descricao: L('Mata-mata ranqueado aos sábados e domingos, com troféu.', 'Ranked knockout on Saturdays and Sundays, with a trophy.') },
    { id: 'copa_continental', cargo: 6, titulo: L('Copa continental', 'Continental cup'), descricao: L('Só para quem já foi campeão: os melhores da temporada se enfrentam.', 'Champions only: the season’s best face off.') },
    { id: 'sala_da_fama', cargo: 7, titulo: L('Sala da fama', 'Hall of fame'), descricao: L('Seu nome na sala da fama e o selo Raro no perfil.', 'Your name in the hall of fame and the Rare badge on your profile.') },
    { id: 'estatua', cargo: 8, titulo: L('Selo eterno de Lenda', 'Eternal Legend badge'), descricao: L('O selo de Lenda para sempre no perfil e no clube.', 'The Legend badge forever on your profile and club.') },
  ];
}

/** Vantagens que já funcionam no jogo (as outras aparecem como "em breve"). */
const NO_AR: ReadonlySet<IdDaVantagem> = new Set<IdDaVantagem>(['primeira_semana', 'olheiro', 'joia_da_base', 'copa_fim_de_semana', 'sala_da_fama', 'estatua']);
export function vantagemNoAr(id: IdDaVantagem): boolean { return NO_AR.has(id); }

export function cargoAtual(state: Pick<OlefootGameState, 'finance'>): number {
  return computeCareerTier(state.finance?.expLifetimeEarned ?? 0).id;
}

export function temVantagem(state: Pick<OlefootGameState, 'finance'>, id: IdDaVantagem): boolean {
  const v = vantagens().find((x) => x.id === id);
  return !!v && cargoAtual(state) >= v.cargo;
}

// ───────────────────────────── REPUTAÇÃO ─────────────────────────────

export interface Reputacao { total: number; forma: number; renome: number; conquistas: number; metas: number }

/**
 * Reputação 0–100 (conta pública, mostrada no perfil):
 *   forma       até 35 — pontos das últimas partidas (V 3, E 1, D 0)
 *   renome      até 25 — renome do clube, até 1.000
 *   conquistas  até 25 — 3 por troféu/título (Liga Olé, Legends Cup, troféus memoráveis, Lenda)
 *   metas       até 15 — metas do conselho batidas na temporada (Fase 3)
 */
export function reputacao(
  state: Pick<OlefootGameState, 'form' | 'clubRenown' | 'memorableTrophyUnlockedIds' | 'ligaOleTitles' | 'legendsCupTitles'> & { conselho?: { metasBatidas?: number; metasTotal?: number } },
  extras: { titulosDaLenda?: number } = {},
): Reputacao {
  const f = (state.form ?? []).slice(-10);
  const pts = f.reduce((t, x) => t + (x === 'W' ? 3 : x === 'D' ? 1 : 0), 0);
  const forma = f.length ? Math.round((pts / (3 * f.length)) * 35) : 0;
  const renome = Math.round((Math.min(1000, state.clubRenown?.total ?? 0) / 1000) * 25);
  const titulos = (state.memorableTrophyUnlockedIds?.length ?? 0) + (state.ligaOleTitles ?? 0) + (state.legendsCupTitles ?? 0) + (extras.titulosDaLenda ?? 0);
  const conquistas = Math.min(25, titulos * 3);
  const mt = state.conselho?.metasTotal ?? 0;
  const metas = mt > 0 ? Math.round(((state.conselho?.metasBatidas ?? 0) / mt) * 15) : 0;
  return { total: Math.max(0, Math.min(100, forma + renome + conquistas + metas)), forma, renome, conquistas, metas };
}

export function rotuloDaReputacao(total: number): string {
  if (total >= 85) return L('Referência mundial', 'World reference');
  if (total >= 65) return L('Respeitado', 'Respected');
  if (total >= 45) return L('Em ascensão', 'Rising');
  if (total >= 25) return L('Promissor', 'Promising');
  return L('Desconhecido', 'Unknown');
}

// ───────────────────────────── HISTÓRICO ─────────────────────────────

export interface TemporadaDaCarreira {
  temporada: string;
  cargo: number;
  expDaCarreira: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  titulos: number;
  renome: number;
  reputacao: number;
}

/** O resumo de uma temporada tirado do save antes da virada zerar os pontos. */
export function resumoDaTemporada(
  s: Partial<OlefootGameState> & { temporada?: string },
): TemporadaDaCarreira {
  const res = s.results ?? [];
  const rep = reputacao({
    form: s.form ?? [], clubRenown: s.clubRenown, memorableTrophyUnlockedIds: s.memorableTrophyUnlockedIds ?? [],
    ligaOleTitles: s.ligaOleTitles, legendsCupTitles: s.legendsCupTitles,
  });
  return {
    temporada: s.temporada ?? 'antes-de-2026-12-10',
    cargo: computeCareerTier(s.finance?.expLifetimeEarned ?? 0).id,
    expDaCarreira: s.finance?.expLifetimeEarned ?? 0,
    vitorias: res.filter((r) => r.result === 'win').length,
    empates: res.filter((r) => r.result === 'draw').length,
    derrotas: res.filter((r) => r.result === 'loss').length,
    titulos: (s.ligaOleTitles ?? 0) + (s.legendsCupTitles ?? 0) + (s.memorableTrophyUnlockedIds?.length ?? 0),
    renome: s.clubRenown?.total ?? 0,
    reputacao: rep.total,
  };
}

/** Acrescenta uma temporada ao histórico (uma por marca, a mais nova no fim, até 60). */
export function comTemporada(hist: TemporadaDaCarreira[] | undefined, t: TemporadaDaCarreira): TemporadaDaCarreira[] {
  return [...(hist ?? []).filter((x) => x.temporada !== t.temporada), t].slice(-60);
}

// ─────────────────────────── PRIMEIRA SEMANA ───────────────────────────

export interface TarefaDaSemana { dia: number; titulo: string; como: string; evento: MissionEvent | null; exp: number; link: string }

export function tarefasDaPrimeiraSemana(): TarefaDaSemana[] {
  return [
    { dia: 1, titulo: L('Monte o seu time', 'Build your team'), como: L('Salve a escalação com os 11 titulares.', 'Save the lineup with your starting 11.'), evento: 'lineup_saved', exp: 10_000, link: '/clube/elenco' },
    { dia: 2, titulo: L('Estreia na liga', 'League debut'), como: L('Jogue uma partida até o fim.', 'Play a match to the end.'), evento: 'fast_match_completed', exp: 15_000, link: '/legacy-league' },
    { dia: 3, titulo: L('Ponha o time pra treinar', 'Get the team training'), como: L('Comece um plano de treino.', 'Start a training plan.'), evento: 'training_session', exp: 10_000, link: '/clube/treino' },
    { dia: 4, titulo: L('Conheça o mercado', 'Get to know the market'), como: L('Abra o mercado e veja quem está à venda.', 'Open the market and see who is for sale.'), evento: 'screen_market_hub', exp: 10_000, link: '/mercado' },
    { dia: 5, titulo: L('Primeira vitória', 'First win'), como: L('Vença uma partida.', 'Win a match.'), evento: 'match_won', exp: 20_000, link: '/legacy-league' },
    { dia: 6, titulo: L('Invista no clube', 'Invest in the club'), como: L('Melhore uma estrutura do clube.', 'Upgrade a club facility.'), evento: 'structure_upgraded', exp: 15_000, link: '/clube/estruturas' },
    { dia: 7, titulo: L('Fecha a semana', 'Close out the week'), como: L('Jogue mais uma partida e leve o troféu da primeira semana.', 'Play one more match and take the first-week trophy.'), evento: 'fast_match_completed', exp: 30_000, link: '/legacy-league' },
  ];
}

export const chaveDaSemana = (dia: number) => `semana1:d${dia}`;
export const TROFEU_PRIMEIRA_SEMANA = 'primeira_semana';

function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400_000);
}

export type EstadoDaTarefa = 'feita' | 'pronta' | 'fazendo' | 'amanha';

/**
 * O estado de cada tarefa. A tarefa do dia N abre N−1 dias depois do início
 * (quem atrasa faz as abertas em qualquer ordem). O evento só conta depois que
 * a tarefa abriu (`eventosDesde[dia]` = quantas vezes o evento aconteceu desde então).
 */
export function estadoDaSemana(
  inicio: string,
  hoje: string,
  resgatadas: readonly string[],
  feitoDesdeAbertura: (t: TarefaDaSemana) => boolean,
): { tarefa: TarefaDaSemana; estado: EstadoDaTarefa }[] {
  const passados = diasEntre(inicio, hoje);
  return tarefasDaPrimeiraSemana().map((t) => {
    if (resgatadas.includes(chaveDaSemana(t.dia))) return { tarefa: t, estado: 'feita' };
    if (t.dia - 1 > passados) return { tarefa: t, estado: 'amanha' };
    return { tarefa: t, estado: feitoDesdeAbertura(t) ? 'pronta' : 'fazendo' };
  });
}

export function semanaCompleta(resgatadas: readonly string[]): boolean {
  return tarefasDaPrimeiraSemana().every((t) => resgatadas.includes(chaveDaSemana(t.dia)));
}
