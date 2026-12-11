import { TEMPORADA_ATUAL } from './temporada';
import type { FormationSchemeId } from '@/match-engine/types';
import type { LiveMatchSnapshot } from '@/engine/types';
import type { FinanceState } from '@/entities/types';
import type { ManagerProspectMarketState, OlefootGameState } from './types';
import { EMPTY_CONSEQUENCE_STORE } from '@/systems/consequences/store';
import { DEFAULT_MANAGER_PROSPECT_CREATE_COST_EXP } from '@/entities/managerProspect';
import { defaultUserSettings } from '@/settings/defaultUserSettings';
import { FORMATION_SCHEME_LIST } from '@/match-engine/formations/catalog';
import { createInitialSquad, defaultFixture, DEFAULT_CLUB } from '@/entities/team';
import { createDefaultStructures } from '@/clubStructures/upgrade';
import { createInitialWalletState } from '@/wallet/initial';
import { STYLE_PRESETS } from '@/tactics/playingStyle';
import { createInitialLeagueSeason } from '@/match/leagueSeason';
import { createDefaultAdminLeagues } from '@/match/adminLeagues';
import { buildRoundRobinSchedule, createEmptyLeagueScheduleState } from '@/match/leagueSchedule';
import { createInitialStaffState } from '@/systems/staff';
import { pickHomeCaptainPlayerId } from '@/match/impactRules';
import { grantEarnedExp } from '@/systems/economy';
import { createInitialExpExchangeState } from '@/economy/expExchange';
import { defaultShopCatalog } from './shopCatalog';
import { createDefaultCoachAgent } from '@/coach/defaultCoach';
import { healthFromLegacyPlayer } from '@/systems/playerHealth/reducer';
import type { PlayerHealth } from '@/systems/playerHealth/types';
import type { PlayerMoral } from '@/systems/playerMoral/types';
import { createDefaultMoral } from '@/systems/playerMoral/types';
import { createEmptyOlefootRankedState } from '@/olefootLeague/types';
import { L } from '@/i18n/L';

function startingExpBonusForTests(): number {
  // `?.`: fora do Vite (self-tests no tsx) import.meta.env não existe.
  const raw = import.meta.env?.VITE_STARTING_EXP;
  if (raw !== undefined && String(raw).trim() !== '') {
    const n = Number(String(raw).replace(/\s/g, ''));
    if (Number.isFinite(n) && n > 0) return Math.min(Math.floor(n), 999_999_999);
  }
  if (import.meta.env?.DEV) return 10_000_000;
  return 0;
}

function createInitialManagerProspectMarket(): ManagerProspectMarketState {
  return {
    ownListings: [],
    npcOffers: [],
  };
}

export function createInitialGameState(): OlefootGameState {
  const players = createInitialSquad();
  const adminLeagues = createDefaultAdminLeagues();
  const primaryLeague = adminLeagues.find((l) => l.id === 'lg_ole_serie_a') ?? adminLeagues[0];
  const leagueSchedule =
    primaryLeague && primaryLeague.format === 'round_robin'
      ? {
          byLeagueId: {
            ...createEmptyLeagueScheduleState().byLeagueId,
            [primaryLeague.id]: buildRoundRobinSchedule(primaryLeague, DEFAULT_CLUB),
          },
        }
      : createEmptyLeagueScheduleState();
  const baseFinance: FinanceState = {
    ole: 0,
    broCents: 0,
    expLifetimeEarned: 0,
    expHistory: [],
    companyTreasuryBroCents: 0,
    friendlyChallengeEscrowBroCents: 0,
    wallet: createInitialWalletState(),
  };
  const bonusExp = startingExpBonusForTests();
  const finance = bonusExp > 0 ? grantEarnedExp(baseFinance, bonusExp) : baseFinance;
  const playerHealth: Record<string, PlayerHealth> = {};
  const playerMoral: Record<string, PlayerMoral> = {};
  const _now = Date.now();
  for (const [id, p] of Object.entries(players)) {
    playerHealth[id] = healthFromLegacyPlayer(p);
    playerMoral[id] = createDefaultMoral(id, _now);
  }
  return {
    version: 1,
    temporada: TEMPORADA_ATUAL,
    club: DEFAULT_CLUB,
    cardCollections: {},
    players,
    lineup: {},
    finance,
    crowd: { supportPercent: 0, moodLabel: L('Desconhecido', 'Unknown') },
    form: [],
    results: [],
    leagueSeason: createInitialLeagueSeason(),
    adminLeagues,
    leagueSchedule,
    adminPrimaryLeagueId: 'lg_ole_serie_a',
    inbox: [],
    nextFixture: defaultFixture(),
    liveMatch: null,
    manager: {
      formationScheme: '4-3-3',
      tacticalMentality: 75,
      defensiveLine: 80,
      tempo: 65,
      tacticalStyle: STYLE_PRESETS.balanced,
      savedTactics: [],
      activeMatchTacticId: null,
      activeTrainingTacticId: null,
      trainingPlans: [],
      treatmentPlans: [],
      staff: createInitialStaffState(),
      coach: createDefaultCoachAgent(),
    },
    lastWorldRealMs: Date.now(),
    clubLogistics: { lastTripKm: 0 },
    structures: createDefaultStructures(),
    memorableTrophyUnlockedIds: [],
    userSettings: { ...defaultUserSettings },
    uiBanners: {},
    managerProspectMarket: createInitialManagerProspectMarket(),
    managerProspectConfig: { createCostExp: DEFAULT_MANAGER_PROSPECT_CREATE_COST_EXP },
    managerProspectArtQueue: [],
    expExchange: createInitialExpExchangeState(),
    playerHealth,
    playerMoral,
    olefootRanked: createEmptyOlefootRankedState(),
    playerSeasonLedger: {},
    playerEvolutionTimeline: {},
    shopCatalog: defaultShopCatalog(),
    shopInventory: {},
    streakChallenges: {
      challenges: [],
      lastRefreshDate: new Date().toISOString(),
    },
    quickMatchIntensity: {
      current: 'counter',
      changedAtMinute: 0,
    },
    // OLEFOOT PYTHON MODE — sistemas A + E
    consequenceStore: EMPTY_CONSEQUENCE_STORE,
    managerPresence: undefined,
  };
}

export function defaultLiveMatchShell(
  homeShort: string,
  awayShort: string,
  homePlayers: import('@/engine/types').PitchPlayerState[],
  matchLineupBySlot: Record<string, string>,
  travelKm: number,
  homeFormationScheme: FormationSchemeId,
  displayNames?: { homeName: string; awayName: string },
  competitiveMetadata?: { isCompetitive: boolean; opponentType: 'bot' | 'human' },
): LiveMatchSnapshot {
  return {
    mode: 'quick',
    phase: 'pregame',
    minute: 0,
    homeScore: 0,
    awayScore: 0,
    homeShort,
    awayShort,
    ...(displayNames
      ? { homeName: displayNames.homeName, awayName: displayNames.awayName }
      : {}),
    possession: 'home',
    ball: { x: 52, y: 48 },
    homeFormationScheme,
    awayFormationScheme: FORMATION_SCHEME_LIST[
      Math.floor(Math.random() * FORMATION_SCHEME_LIST.length)
    ],
    homePlayers,
    events: [
      {
        id: 'warmup',
        minute: 0,
        text: L(`Pré-jogo — Aquecimento em ${homeShort}. Viagem de ~${Math.round(travelKm)} km.`, `Pre-match — Warm-up at ${homeShort}. Travel ~${Math.round(travelKm)} km.`),
        kind: 'narrative',
      },
    ],
    homeStats: {},
    matchLineupBySlot: { ...matchLineupBySlot },
    substitutionsUsed: 0,
    awaySubstitutionsUsed: 0,
    travelKm,
    engineSimPhase: 'LIVE',
    causalLog: { nextSeq: 1, entries: [] },
    homeImpactLedger: [],
    homeCaptainPlayerId: pickHomeCaptainPlayerId(homePlayers),
    footballElapsedSec: 0,
    spiritPhase: 'open_play',
    spiritOverlay: null,
    penalty: null,
    spiritBuildupGkTicksRemaining: 0,
    spiritMomentumClamp01: null,
    preGoalHint: null,
    isCompetitive: competitiveMetadata?.isCompetitive ?? false,
    opponentType: competitiveMetadata?.opponentType ?? 'bot',
  };
}
