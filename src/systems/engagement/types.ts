/**
 * OLEFOOT PYTHON MODE — Tipos do Sistema E (Engajamento).
 *
 * Rastreia presença do manager, calcula penalidades por ausência e
 * gerencia o ciclo de bônus 3h/1h. Foco: trazer o manager de volta
 * 3-5x por dia, sem ser invasivo.
 */

export interface ManagerPresence {
  managerId: string;
  /** Último timestamp em que o manager abriu o app. */
  lastLoginAt: number;
  /** Última vez que a sessão terminou (close/idle). */
  lastSessionEndAt?: number;
  /** Total de sessões desde o registro. */
  totalSessions: number;
  /** Último claim do bonus 3h/1h. */
  lastBonusClaimAt?: number;
  /** Slots de bonus reivindicados consecutivamente (sem perder janela). */
  bonusStreakSlots: number;
  /** Última vez que aplicamos penalidade de ausência. */
  absencePenaltyLastAppliedAt?: number;
  /** Última tier registrada — pra UI mostrar evolução. */
  lastAbsenceTier?: AbsenceTier;
  /** Score de engajamento 0-100 — buff de +0% a +20% na Liga Global. */
  engagementScore?: number;
}

/**
 * Presença zerada — o estado de quem NUNCA fez check-in.
 *
 * `lastLoginAt: 0` é intencional (era `Date.now()`, e isso era um bug): com o
 * timestamp de agora, `recordCheckIn` via a janela de 5 min como "mesma sessão"
 * e NÃO contava a primeira — todo manager começava a carreira uma sessão a
 * menos, pra sempre, e isso descontava pontos no `computeEngagementScore`.
 *
 * Zero é seguro: todo leitor de `lastLoginAt` já trata o valor falsy (ver
 * `hoursSinceLastLogin`, `isFirstLoginToday`), e o valor nunca escapa daqui —
 * `recordCheckIn` o sobrescreve na mesma expressão. Bônus: a fábrica virou pura.
 */
export const EMPTY_PRESENCE = (managerId: string): ManagerPresence => ({
  managerId,
  lastLoginAt: 0,
  totalSessions: 0,
  bonusStreakSlots: 0,
});

// ─── Absence ────────────────────────────────────────────────────────

export type AbsenceTier =
  | 'normal'        // <12h
  | 'warning_12h'   // 12-24h
  | 'mild_24h'      // 24-36h
  | 'moderate_36h' // 36-48h
  | 'heavy_48h'    // 48-72h
  | 'crisis_72h';  // 72h+

export interface AbsencePenaltyEffect {
  tier: AbsenceTier;
  /** Multiplicador no ganho de treino (1.0 = normal, 0 = parado). */
  trainingMultiplier: number;
  /** Atributos podem evoluir? */
  attrEvolutionEnabled: boolean;
  /** Pontos somados ao injury risk de todos jogadores. */
  injuryRiskAdditive: number;
  /** Fadiga regenera fora de partida? */
  fatigueRegenEnabled: boolean;
  /** Mercado processa atividade automática? */
  marketActivityEnabled: boolean;
  /** Quantas lesões leves aleatórias forçar nesta aplicação. */
  randomInjuryCount: number;
  /** Delta no apoio da torcida (%, negativo). */
  crowdSupportDelta: number;
  /** Apoio da torcida pode chegar a zero? */
  starPlayerDepartureRisk: boolean;
  /** Texto pt-BR pra UI. */
  message: string;
}

