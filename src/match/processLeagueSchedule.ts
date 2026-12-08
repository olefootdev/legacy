import { advanceMatchToPostgame } from '@/engine/matchBulk';
import { defaultLiveMatchShell } from '@/game/initialState';
import type { OlefootGameState } from '@/game/types';
import { makeInboxItem } from '@/game/inboxItem';
import { buildPostMatchStaffInboxItem } from '@/game/postMatchStaffInbox';
import type { FinanceState } from '@/entities/types';
import type { Fixture, OpponentStub } from '@/entities/types';
import { mergeLineupWithDefaults } from '@/entities/lineup';
import { pitchPlayersFromLineup } from '@/engine/pitchFromLineup';
import { tripKmForFixture, applyTravelFatigueToSquad } from '@/systems/logistics';
import { buildFatigueByIdMap } from '@/systems/fatigue';
import { addBroCents, grantEarnedExp } from '@/systems/economy';
import { diffNewMemorableTrophyIds, memorableTrophyFinanceReward } from '@/trophies/memorablePrizes';
import { tickRecoveryMatches } from '@/systems/injury';
import { tickHealthRecovery } from '@/systems/playerHealth/reducer';
import { selectEffectiveTeamStrength } from '@/match/availabilityReport';
import { computeMatchContextModifiers, daysSinceLastMatchFromHistory } from '@/match/contextFactors';
import { effectiveCrowdSupportPercent, structureMatchExpBonuses } from '@/clubStructures/benefits';
import { applyResultToLeagueSeason } from '@/match/leagueSeason';
import { appendMemorableTrophyUnlocks } from '@/trophies/memorableCatalog';
import { evaluateOfficialSquad } from '@/match/squadEligibility';
import {
  fixtureKickoffMs,
  fixtureInvolvesUser,
  userIsHomeInFixture,
  userTeamIdForLeague,
  type LeagueScheduleBucket,
  type ScheduledLeagueFixture,
} from '@/match/leagueSchedule';
import {
  patchStandingsAfterResult,
  simAiVersusAi,
  standingRowByTeamId,
  syntheticOpponentStrength,
} from '@/match/leagueStandingsPatch';
import { normalizeOpponentStub } from '@/entities/team';
import type { LiveMatchSnapshot } from '@/engine/types';
import type { FormLetter } from '@/entities/types';
import {
  ledgerTouchMarketAfterMatch,
  marketBroSnapshotFromPlayers,
  mergeLedgerAfterMatch,
} from '@/team/playerSeasonLedger';
import { appendEvolutionTimelinePoints } from '@/team/playerEvolutionTimeline';
import { applyHomeContractsAfterMatch } from '@/playerContracts/playerContracts';
import { aplicarSoPlacarNoAusente } from '@/match/ausenteSoPlacar';
import { L } from '@/i18n/L';

/** Evita simular meses de uma vez no mesmo WORLD_CATCH_UP; o resto fica para a próxima sincronização. */
export const MAX_LEAGUE_FIXTURES_PER_WORLD_CATCHUP = 12;

function appendExpHistory(finance: FinanceState, amount: number, source: string): FinanceState {
  if (!amount) return finance;
  const next = [
    {
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amount: Math.round(amount),
      source,
      createdAt: new Date().toISOString(),
    },
    ...(finance.expHistory ?? []),
  ].slice(0, 120);
  return { ...finance, expHistory: next };
}

function homeRosterFromLineupState(state: OlefootGameState): import('@/entities/types').PlayerEntity[] {
  const fatigueById = buildFatigueByIdMap(state.players, state.playerHealth);
  const lu = mergeLineupWithDefaults(state.lineup, state.players, { fatigueById });
  const ids = new Set<string>(Object.values(lu));
  return Array.from(ids)
    .map((id) => state.players[id])
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
}

function buildTempFixture(
  state: OlefootGameState,
  fx: ScheduledLeagueFixture,
  userTeamId: string,
  opponentName: string,
  opponentTeamId: string,
): Fixture {
  const userHome = userIsHomeInFixture(fx, userTeamId);
  const short = opponentName.length > 8 ? opponentName.slice(0, 8).toUpperCase() : opponentName.toUpperCase();
  const opponent: OpponentStub = normalizeOpponentStub({
    id: opponentTeamId,
    name: opponentName,
    shortName: short,
    strength: syntheticOpponentStrength(opponentTeamId),
  });
  return {
    id: fx.id,
    kickoffLabel: `${fx.dateIso} ${fx.kickoffHHmm}`,
    venue: state.club.stadium,
    competition: state.adminLeagues.find((l) => l.id === fx.leagueId)?.name ?? L('Liga', 'League'),
    homeName: userHome ? state.club.name : opponentName,
    awayName: userHome ? opponentName : state.club.name,
    opponent,
    isHome: userHome,
  };
}

function woSnapshot(state: OlefootGameState, homeScore: number, awayScore: number): LiveMatchSnapshot {
  const fatigueById = buildFatigueByIdMap(state.players, state.playerHealth);
  const lu = mergeLineupWithDefaults(state.lineup, state.players, { fatigueById });
  const fs = state.manager.formationScheme;
  const homePlayers = pitchPlayersFromLineup(lu, state.players, fs);
  return {
    ...defaultLiveMatchShell(
      state.club.shortName,
      'WO',
      homePlayers,
      lu,
      0,
      fs,
      { homeName: state.club.name, awayName: 'WO' },
    ),
    mode: 'auto',
    phase: 'postgame',
    minute: 90,
    footballElapsedSec: 90 * 60,
    homeScore,
    awayScore,
    events: [
      {
        id: `wo-${Date.now()}`,
        minute: 0,
        text: L(`WO — Equipe não cumpriu requisitos mínimos de inscrição (11 titulares + 5 no banco).`, `Walkover — team didn't meet the minimum registration requirements (11 starters + 5 subs).`),
        kind: 'whistle',
      },
    ],
  };
}

function applyUserMatchResolution(
  state: OlefootGameState,
  fx: ScheduledLeagueFixture,
  leagueId: string,
  userTeamId: string,
  walkover: boolean,
  walkoverUserLoses: boolean,
): OlefootGameState {
  const league = state.adminLeagues.find((l) => l.id === leagueId);
  if (!league) return state;

  const marketBeforeMatch = marketBroSnapshotFromPlayers(state.players);

  const userHome = userIsHomeInFixture(fx, userTeamId);
  const oppTeamId = userHome ? fx.awayTeamId : fx.homeTeamId;
  const oppName = userHome ? fx.awayName : fx.homeName;
  const tempFx = buildTempFixture(state, fx, userTeamId, oppName, oppTeamId);

  let players = state.players;
  let liveMatch: LiveMatchSnapshot;
  let officialSH: number;
  let officialSA: number;

  if (walkover && walkoverUserLoses) {
    if (userHome) {
      officialSH = 0;
      officialSA = 3;
    } else {
      officialSH = 3;
      officialSA = 0;
    }
    liveMatch = woSnapshot(state, userHome ? officialSH : officialSA, userHome ? officialSA : officialSH);
  } else {
    const travelKm = tripKmForFixture(tempFx);
    players = applyTravelFatigueToSquad(players, travelKm);
    const fatigueById = buildFatigueByIdMap(players, state.playerHealth);
    const lu = mergeLineupWithDefaults(state.lineup, players, { fatigueById });
    const fs = state.manager.formationScheme;
    const homePlayers = pitchPlayersFromLineup(lu, players, fs);
    liveMatch = defaultLiveMatchShell(
      state.club.shortName,
      tempFx.opponent.shortName,
      homePlayers,
      lu,
      travelKm,
      fs,
      { homeName: state.club.name, awayName: tempFx.opponent.name },
    );
    liveMatch = { ...liveMatch, mode: 'auto', phase: 'playing' };
    const roster = homeRosterFromLineupState({ ...state, players });
    // Fase 3 — catch-up offline aplica mando + desfalques.
    // (rest/daysSince fica fora: simulação em sequência sem timestamps reais.)
    const catchUpEffective = selectEffectiveTeamStrength({ players, health: state.playerHealth });
    const catchUpMods = catchUpEffective.startersCounted > 0
      ? computeMatchContextModifiers({
          isHome: userHome,
          effectiveTeamStrength: catchUpEffective,
        })
      : undefined;
    const out = advanceMatchToPostgame({
      snapshot: liveMatch,
      homeRoster: roster,
      allPlayers: players,
      crowdSupport: effectiveCrowdSupportPercent(state.crowd.supportPercent, state.structures, userHome),
      tacticalMentality: state.manager.tacticalMentality,
      tacticalStyle: state.manager.tacticalStyle,
      opponentStrength: tempFx.opponent.strength,
      awayShort: tempFx.opponent.shortName,
      opponentId: tempFx.opponent.id,
      contextModifiers: catchUpMods,
    });
    players = { ...players, ...out.updatedPlayers };
    // Etapa 8 (decisão do fundador, 07/12): o PLACAR do ausente é o do só placar (a curva do motor de posses), não
    // o do runMatchMinute — que dava ~0,5 gol por partida e 50% de vitória com qualquer força. Fadiga, lesões e
    // cartões continuam vindo do runMatchMinute acima. Ver src/match/ausenteSoPlacar.ts.
    const soPlacar = aplicarSoPlacarNoAusente(out.snapshot, {
      competicao: leagueId,
      casa: fx.homeTeamId,
      fora: fx.awayTeamId,
      data: fixtureKickoffMs(fx),
      usuarioEmCasa: userHome,
      forcaUsuario: catchUpEffective.startersCounted > 0 ? catchUpEffective.effectiveOverall : tempFx.opponent.strength,
      forcaAdversario: tempFx.opponent.strength,
    });
    liveMatch = soPlacar.snapshot;
    officialSH = soPlacar.casa;
    officialSA = soPlacar.fora;
  }

  const userFor = userHome ? officialSH : officialSA;
  const userAgainst = userHome ? officialSA : officialSH;
  const userWin = userFor > userAgainst;
  const draw = userFor === userAgainst;
  const oleGainBase = 80 + userFor * 35 + (userWin ? 120 : 0);
  const structBonuses = structureMatchExpBonuses({
    structures: state.structures,
    baseCrowdSupportPercent: state.crowd.supportPercent,
    isHomeFixture: userHome,
    userWin,
  });
  const oleGain = oleGainBase + structBonuses.totalExtra;

  const staffNote = buildPostMatchStaffInboxItem(state, liveMatch);
  const financeNote = makeInboxItem(`finance-${fx.id}`, 'FINANCE_EXP_GAIN', 'FINANCEIRO', L(`+${oleGain} EXP (jogo simulado)`, `+${oleGain} EXP (simulated match)`), {
    body:
      structBonuses.totalExtra > 0
        ? L(`Resultado processado automaticamente pelo GameSpirit. Bónus de estruturas: estádio +${structBonuses.stadiumExp}${userWin ? `, Megaloja +${structBonuses.megastoreExp}` : ''} EXP.`, `Result processed automatically by GameSpirit. Facility bonus: stadium +${structBonuses.stadiumExp}${userWin ? `, Megastore +${structBonuses.megastoreExp}` : ''} EXP.`)
        : L('Resultado processado automaticamente pelo GameSpirit.', 'Result processed automatically by GameSpirit.'),
    deepLink: '/wallet',
    hideFromHomeFeed: true,
  });
  const simNote = makeInboxItem(
    `league-sim-${fx.id}`,
    'LEAGUE_MATCH_SIMULATED',
    'COMPETIÇÃO',
    `${fx.homeName} ${officialSH}–${officialSA} ${fx.awayName}`,
    {
      body: L(`Você não estava em campo na hora marcada — o GameSpirit jogou a partida. ${walkover && walkoverUserLoses ? 'WO por elenco incompleto.' : 'Veja o calendário da próxima rodada.'}`, `You weren't there at kick-off — GameSpirit played the match. ${walkover && walkoverUserLoses ? 'Walkover: incomplete squad.' : 'Check the calendar for the next matchday.'}`),
      deepLink: '/calendar',
    },
  );

  const nextResult: FormLetter = userWin ? 'W' : draw ? 'D' : 'L';
  const form = [...state.form.slice(1), nextResult];
  const lastRow = {
    home: state.club.name,
    away: oppName,
    scoreHome: userFor,
    scoreAway: userAgainst,
    status: 'FT',
    result: userWin ? ('win' as const) : draw ? ('draw' as const) : ('loss' as const),
  };
  const results = [lastRow, ...state.results].slice(0, 8);
  players = tickRecoveryMatches(players, state.structures.medical_dept ?? 1);
  // SSOT shadow-write: WO/auto-resolve avança contadores de saúde unificados.
  const playerHealth = tickHealthRecovery(state.playerHealth, {
    medicalBonusPct: state.structures.medical_dept ? state.structures.medical_dept * 10 : 0,
  });
  players = applyHomeContractsAfterMatch(players, liveMatch);

  let leagueSeason = state.leagueSeason;
  const prevMem = state.memorableTrophyUnlockedIds ?? [];
  let memorableTrophyUnlockedIds = prevMem;
  if (league.syncStatsFromSeason && league.id === state.adminPrimaryLeagueId) {
    leagueSeason = applyResultToLeagueSeason(leagueSeason, lastRow);
    memorableTrophyUnlockedIds = appendMemorableTrophyUnlocks(prevMem, {
      homeWin: userWin,
      competition: league.name,
      leaguePoints: leagueSeason.points,
      leaguePlayed: leagueSeason.played,
    });
  }
  const newTrophies = diffNewMemorableTrophyIds(prevMem, memorableTrophyUnlockedIds);

  let finance = grantEarnedExp(state.finance, oleGain);
  finance = appendExpHistory(finance, oleGain, L('Jornada (GameSpirit)', 'Matchday (GameSpirit)'));
  for (const tid of newTrophies) {
    const { exp: te, broCents: tb } = memorableTrophyFinanceReward(tid);
    if (te > 0) {
      finance = grantEarnedExp(finance, te);
      finance = appendExpHistory(finance, te, L('Prémio de competição (troféu)', 'Competition prize (trophy)'));
    }
    if (tb > 0) finance = addBroCents(finance, tb);
  }

  let adminLeagues = patchStandingsAfterResult(state.adminLeagues, leagueId, fx.homeTeamId, fx.awayTeamId, officialSH, officialSA);

  let inbox = [simNote, staffNote, financeNote, ...state.inbox].slice(0, 20);
  if (newTrophies.length > 0) {
    const trophyNote = makeInboxItem(
      `trophy-${fx.id}-${Date.now()}`,
      'FINANCE_EXP_GAIN',
      'COMPETIÇÃO',
      L('Prémios de título memorável creditados.', 'Memorable title prizes credited.'),
      {
        body: L(`Novos troféus: ${newTrophies.join(', ')}. EXP e BRO na carteira de jogo.`, `New trophies: ${newTrophies.join(', ')}. EXP and BRO in your game wallet.`),
        deepLink: '/manager',
      },
    );
    inbox = [trophyNote, ...inbox].slice(0, 20);
  }

  const resolvedFx: ScheduledLeagueFixture = {
    ...fx,
    status: walkover && walkoverUserLoses ? 'walkover' : 'finished',
    scoreHome: officialSH,
    scoreAway: officialSA,
    walkoverWinner: walkover && walkoverUserLoses ? (userHome ? 'away' : 'home') : undefined,
    walkoverNote: walkover && walkoverUserLoses ? 'Plantel incompleto (11+5)' : undefined,
    resolvedAtMs: Date.now(),
  };

  const bucket = state.leagueSchedule.byLeagueId[leagueId];
  if (!bucket) return state;
  const nextBucket: LeagueScheduleBucket = {
    ...bucket,
    fixtures: bucket.fixtures.map((f) => (f.id === fx.id ? resolvedFx : f)),
  };

  const nextSchedule = {
    ...state.leagueSchedule,
    byLeagueId: { ...state.leagueSchedule.byLeagueId, [leagueId]: nextBucket },
  };

  const nextFixture = pickNextFixtureFromSchedule({ ...state, adminLeagues, leagueSchedule: nextSchedule });

  let playerSeasonLedger = mergeLedgerAfterMatch(state.playerSeasonLedger, liveMatch, marketBeforeMatch);
  const playedIds =
    Object.keys(liveMatch.homeStats ?? {}).length > 0
      ? Object.keys(liveMatch.homeStats ?? {})
      : (liveMatch.homePlayers ?? []).map((h) => h.playerId).filter(Boolean);
  const playedUnique = [...new Set(playedIds)];
  const marketAfterMatch = marketBroSnapshotFromPlayers(players);
  playerSeasonLedger = ledgerTouchMarketAfterMatch(playerSeasonLedger, playedUnique, marketAfterMatch);

  const playerEvolutionTimeline = appendEvolutionTimelinePoints(
    state.playerEvolutionTimeline,
    playedUnique,
    players,
    playerSeasonLedger,
    'match',
    userWin,
  );

  return {
    ...state,
    players,
    playerHealth,
    finance,
    inbox,
    form,
    results,
    leagueSeason,
    memorableTrophyUnlockedIds,
    adminLeagues,
    leagueSchedule: nextSchedule,
    liveMatch: null,
    nextFixture: nextFixture ?? state.nextFixture,
    playerSeasonLedger,
    playerEvolutionTimeline,
  };
}

function pickNextFixtureFromSchedule(state: OlefootGameState): import('@/entities/types').Fixture | undefined {
  const league = state.adminLeagues.find((l) => l.id === state.adminPrimaryLeagueId);
  const bucket = league ? state.leagueSchedule.byLeagueId[league.id] : undefined;
  const uid = league ? userTeamIdForLeague(league, state.club) : undefined;
  if (!league || !bucket || !uid) return undefined;
  const now = Date.now();
  const upcoming = bucket.fixtures
    .filter((f) => f.status === 'scheduled' && fixtureInvolvesUser(f, uid))
    .sort((a, b) => fixtureKickoffMs(a) - fixtureKickoffMs(b))
    .find((f) => fixtureKickoffMs(f) > now);
  if (!upcoming) return undefined;
  const oppName = upcoming.homeTeamId === uid ? upcoming.awayName : upcoming.homeName;
  const oppId = upcoming.homeTeamId === uid ? upcoming.awayTeamId : upcoming.homeTeamId;
  return buildTempFixture(state, upcoming, uid, oppName, oppId);
}

function resolveAiOnlyMatch(
  state: OlefootGameState,
  fx: ScheduledLeagueFixture,
  leagueId: string,
): OlefootGameState {
  const league = state.adminLeagues.find((l) => l.id === leagueId);
  if (!league) return state;
  const homeRow = standingRowByTeamId(league, fx.homeTeamId);
  const awayRow = standingRowByTeamId(league, fx.awayTeamId);
  if (!homeRow || !awayRow) return state;
  const { scoreHome, scoreAway } = simAiVersusAi(homeRow, awayRow, { competicao: leagueId, data: fixtureKickoffMs(fx) });
  let adminLeagues = patchStandingsAfterResult(state.adminLeagues, leagueId, fx.homeTeamId, fx.awayTeamId, scoreHome, scoreAway);

  const resolvedFx: ScheduledLeagueFixture = {
    ...fx,
    status: 'finished',
    scoreHome,
    scoreAway,
    resolvedAtMs: Date.now(),
  };
  const bucket = state.leagueSchedule.byLeagueId[leagueId];
  if (!bucket) return state;
  const nextBucket: LeagueScheduleBucket = {
    ...bucket,
    fixtures: bucket.fixtures.map((f) => (f.id === fx.id ? resolvedFx : f)),
  };
  return {
    ...state,
    adminLeagues,
    leagueSchedule: {
      ...state.leagueSchedule,
      byLeagueId: { ...state.leagueSchedule.byLeagueId, [leagueId]: nextBucket },
    },
  };
}

/**
 * Processa jogos agendados cuja hora de início já passou (GameSpirit corre sozinho).
 * Não corre jogo do utilizador se já houver `liveMatch` em curso.
 */
export function processLeagueScheduleDue(state: OlefootGameState, nowMs: number): OlefootGameState {
  const primaryId = state.adminPrimaryLeagueId;
  const bucket = state.leagueSchedule.byLeagueId[primaryId];
  const league = state.adminLeagues.find((l) => l.id === primaryId);
  if (!bucket?.fixtures.length || !league || league.format !== 'round_robin') {
    return state;
  }

  const userTeamId = userTeamIdForLeague(league, state.club);
  const due = bucket.fixtures
    .filter((f) => f.status === 'scheduled' && fixtureKickoffMs(f) <= nowMs)
    .sort((a, b) => fixtureKickoffMs(a) - fixtureKickoffMs(b));

  let next = state;
  let processed = 0;
  let stoppedByCatchUpLimit = false;
  for (const fx of due) {
    if (processed >= MAX_LEAGUE_FIXTURES_PER_WORLD_CATCHUP) {
      stoppedByCatchUpLimit = true;
      break;
    }
    const playingUser = next.liveMatch && next.liveMatch.phase === 'playing';
    if (fixtureInvolvesUser(fx, userTeamId)) {
      if (playingUser) break;
      const squad = evaluateOfficialSquad(next.lineup, next.players);
      const wo = !squad.ok;
      next = applyUserMatchResolution(next, fx, primaryId, userTeamId!, wo, wo);
      processed += 1;
      continue;
    }
    next = resolveAiOnlyMatch(next, fx, primaryId);
    processed += 1;
  }

  if (stoppedByCatchUpLimit) {
    const inboxRest = next.inbox.filter((i) => i.id !== 'league-catchup-pending');
    const queueNote = makeInboxItem(
      'league-catchup-pending',
      'FIXTURE_REMINDER',
      'COMPETIÇÃO',
      L('Calendário: ainda há jogos por processar', 'Calendar: matches still to process'),
      {
        body: L(`Foram simulados até ${MAX_LEAGUE_FIXTURES_PER_WORLD_CATCHUP} jogos nesta sincronização (para não sobrecarregar o jogo de uma vez). Os restantes entram na próxima abertura do app ou no próximo ciclo de tempo real.`, `Up to ${MAX_LEAGUE_FIXTURES_PER_WORLD_CATCHUP} matches were simulated in this sync (so the game isn't overloaded at once). The rest will run next time you open the app or in the next real-time cycle.`),
        deepLink: '/calendar',
      },
    );
    next = { ...next, inbox: [queueNote, ...inboxRest].slice(0, 24) };
  }

  const nf = pickNextFixtureFromSchedule(next);
  if (nf) next = { ...next, nextFixture: nf };
  return next;
}
