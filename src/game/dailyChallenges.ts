import { L } from '@/i18n/L';
export type ChallengeType =
  | 'win_matches'
  | 'score_goals'
  | 'win_streak'
  | 'clean_sheet'
  | 'comeback'
  | 'dominant_win'
  | 'quick_goals';

export interface DailyChallenge {
  id: string;
  type: ChallengeType;
  title: string;
  description: string;
  target: number;
  progress: number;
  reward: number;
  completed: boolean;
  claimed: boolean;
}

export interface DailyChallengesState {
  challenges: DailyChallenge[];
  lastResetDate: string;
  streak: number;
  /** Último dia (Brasília) que entrou na sequência. */
  ultimoDiaDaSequencia?: string;
}

/** Valem em QUALQUER partida (31/12): antes só a Liga Global contava, e conta nova não fechava nenhuma. */
const CHALLENGE_TEMPLATES: Record<ChallengeType, { title: string; description: string; targetRange: [number, number]; rewardBase: number }> = {
  win_matches: { title: L('Vencedor', 'Winner'), description: L('Vitórias hoje: {target}', 'Wins today: {target}'), targetRange: [2, 3], rewardBase: 1500 },
  score_goals: { title: L('Artilheiro', 'Top scorer'), description: L('Gols hoje: {target}', 'Goals today: {target}'), targetRange: [4, 8], rewardBase: 1000 },
  win_streak: { title: L('Imparável', 'Unstoppable'), description: L('Vitórias seguidas: {target}', 'Wins in a row: {target}'), targetRange: [2, 3], rewardBase: 2500 },
  clean_sheet: { title: L('Muralha', 'The Wall'), description: L('Vitórias sem levar gol: {target}', 'Wins without conceding: {target}'), targetRange: [1, 2], rewardBase: 2000 },
  comeback: { title: L('Virada', 'Comeback'), description: L('Vitórias de virada: {target}', 'Comeback wins: {target}'), targetRange: [1, 1], rewardBase: 3000 },
  dominant_win: { title: L('Goleada', 'Thrashing'), description: L('Vença por {target} gols', 'Win by {target} goals'), targetRange: [3, 3], rewardBase: 2000 },
  quick_goals: { title: L('Faro de gol', 'Eye for goal'), description: L('Partidas com gol seu: {target}', 'Matches you score in: {target}'), targetRange: [2, 4], rewardBase: 1500 },
};

export function generateDailyChallenges(seed: string): DailyChallenge[] {
  let s = seed.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) || 1;
  const rng = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  const types = Object.keys(CHALLENGE_TEMPLATES) as ChallengeType[];
  const selectedTypes: ChallengeType[] = [];

  while (selectedTypes.length < 3) {
    const idx = Math.floor(rng() * types.length);
    const type = types[idx];
    if (!selectedTypes.includes(type)) {
      selectedTypes.push(type);
    }
  }

  return selectedTypes.map((type, index) => {
    const template = CHALLENGE_TEMPLATES[type];
    const [min, max] = template.targetRange;
    const target = Math.floor(min + rng() * (max - min + 1));
    const reward = template.rewardBase + Math.floor(rng() * 500);

    return {
      id: `daily_${seed}_${index}`,
      type,
      title: template.title,
      description: template.description.replace('{target}', target.toString()),
      target,
      progress: 0,
      reward,
      completed: false,
      claimed: false,
    };
  });
}

export function shouldResetDailyChallenges(lastResetDate: string): boolean {
  const last = new Date(lastResetDate);
  const now = new Date();
  return (
    last.getUTCFullYear() !== now.getUTCFullYear() ||
    last.getUTCMonth() !== now.getUTCMonth() ||
    last.getUTCDate() !== now.getUTCDate()
  );
}

export function getTodaySeed(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
}

export interface PartidaDoDia { gols: number; sofridos: number; /** Esteve perdendo em algum momento. */ perdia?: boolean; /** Vitórias seguidas, contando esta. */ seguidas?: number }

/** O que UMA partida faz nas missões do dia. Sequência e goleada são marca (o melhor até agora), não soma. */
export function desafiosDepoisDaPartida(challenges: DailyChallenge[], p: PartidaDoDia): DailyChallenge[] {
  const venceu = p.gols > p.sofridos;
  return challenges.map((c) => {
    if (c.completed) return c;
    let progress = c.progress;
    switch (c.type) {
      case 'win_matches': progress += venceu ? 1 : 0; break;
      case 'score_goals': progress += p.gols; break;
      case 'clean_sheet': progress += venceu && p.sofridos === 0 ? 1 : 0; break;
      case 'comeback': progress += venceu && p.perdia ? 1 : 0; break;
      case 'quick_goals': progress += p.gols > 0 ? 1 : 0; break;
      case 'dominant_win': progress = Math.max(progress, venceu ? p.gols - p.sofridos : 0); break;
      case 'win_streak': progress = venceu ? (p.seguidas ?? progress + 1) : 0; break;
    }
    progress = Math.min(progress, c.target);
    return progress === c.progress ? c : { ...c, progress, completed: progress >= c.target };
  });
}

/** Chave do dia no fuso de Brasília (a virada do dia do jogo, decisão de 10/12). */
export function diaDeBrasilia(agora = new Date()): string {
  return new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
}

function diaAnterior(dia: string): string {
  return new Date(Date.parse(`${dia}T12:00:00Z`) - 86400_000).toISOString().slice(0, 10);
}

/**
 * Sequência de dias com pelo menos um desafio resgatado (Fase 0).
 * O primeiro resgate do dia soma 1 se ontem também teve; senão recomeça em 1.
 */
export function sequenciaAoResgatar(s: Pick<DailyChallengesState, 'streak' | 'ultimoDiaDaSequencia'>, hoje: string): Pick<DailyChallengesState, 'streak' | 'ultimoDiaDaSequencia'> {
  if (s.ultimoDiaDaSequencia === hoje) return { streak: Math.max(1, s.streak), ultimoDiaDaSequencia: hoje };
  const continua = s.ultimoDiaDaSequencia === diaAnterior(hoje);
  return { streak: continua ? s.streak + 1 : 1, ultimoDiaDaSequencia: hoje };
}

/** Na troca do dia a sequência só se mantém se o último dia contado foi hoje ou ontem. */
export function sequenciaNaVirada(s: Pick<DailyChallengesState, 'streak' | 'ultimoDiaDaSequencia'>, hoje: string): number {
  if (!s.ultimoDiaDaSequencia) return 0;
  return s.ultimoDiaDaSequencia === hoje || s.ultimoDiaDaSequencia === diaAnterior(hoje) ? s.streak : 0;
}
