/**
 * VIRADA DE TEMPORADA (game/temporada.ts) — um save de antes da virada perde
 * só pontos e conquistas; EXP, elenco e clube ficam. `npm run test:temporada`
 */
import { createInitialGameState } from './initialState';
import { rehydrateGameState } from './persistence';
import { CAMPOS_DA_TEMPORADA, TEMPORADA_ATUAL } from './temporada';
import { snapshotDaTemporada, type ManagerGameStateSnapshot } from '@/supabase/managerGameState';
import type { OlefootGameState } from './types';

let ok = 0;
let falhou = 0;
function check(nome: string, cond: boolean) {
  if (cond) { ok++; console.log('  ✓', nome); } else { falhou++; console.error('  ✗', nome); }
}

const novo = createInitialGameState();
check('save novo já nasce na temporada atual', novo.temporada === TEMPORADA_ATUAL);

// Um save "velho" (sem marca) com pontos, conquistas, EXP e elenco.
const velho = {
  ...novo,
  temporada: undefined,
  finance: { ...novo.finance, ole: 777_000, expLifetimeEarned: 999_000 },
  club: { ...novo.club, name: 'Ben Sports' },
  memorableTrophyUnlockedIds: ['liga_ole_serie_a'],
  results: [{ id: 'r1' } as unknown as OlefootGameState['results'][number]],
  form: ['W', 'W'] as unknown as OlefootGameState['form'],
  ligaOleTitles: 3,
  legendsCupTitles: 2,
  quickMatchStreak: { current: 5, best: 9 } as unknown as OlefootGameState['quickMatchStreak'],
  quickBestWin: { homeScore: 7, awayScore: 0, opponentName: 'X' },
  globalLeagueMilestonesClaimed: ['gl_matches_10'],
  localLeagues: { fast: { played: 9, points: 27 } } as unknown as OlefootGameState['localLeagues'],
  managerScore: { total: 5000 } as unknown as OlefootGameState['managerScore'],
  leagueSeason: { ...novo.leagueSeason, played: 12, points: 30 } as unknown as OlefootGameState['leagueSeason'],
} as OlefootGameState;

const zerado = rehydrateGameState(JSON.parse(JSON.stringify(velho)))!;
check('save velho carrega', zerado !== null);
check('ganha a marca da temporada', zerado.temporada === TEMPORADA_ATUAL);
check('troféus zeram', zerado.memorableTrophyUnlockedIds.length === 0);
check('resultados e forma zeram', zerado.results.length === 0 && zerado.form.length === 0);
check('títulos da Liga Ole e do Legends Cup zeram', !zerado.ligaOleTitles && !zerado.legendsCupTitles);
check('sequência e recorde zeram', !zerado.quickMatchStreak && !zerado.quickBestWin);
check('marcos da Liga Global zeram', !(zerado.globalLeagueMilestonesClaimed?.length));
check('ligas Classic/Fast zeram', !zerado.localLeagues);
check('pontuação do manager zera', !zerado.managerScore);
check('tabela da liga volta à de um clube novo',
  JSON.stringify(zerado.leagueSeason) === JSON.stringify(novo.leagueSeason));
check('calendário da liga volta ao de um clube novo',
  Object.keys(zerado.leagueSchedule.byLeagueId).join() === Object.keys(novo.leagueSchedule.byLeagueId).join());
check('EXP fica', zerado.finance.expLifetimeEarned === 999_000 && zerado.finance.ole === 777_000);
check('clube fica', zerado.club.name === 'Ben Sports');
check('elenco fica', Object.keys(zerado.players).length === Object.keys(novo.players).length);

// Um save JÁ da temporada atual não perde nada.
const atual = { ...velho, temporada: TEMPORADA_ATUAL } as OlefootGameState;
const mantido = rehydrateGameState(JSON.parse(JSON.stringify(atual)))!;
check('save da temporada atual mantém os troféus', mantido.memorableTrophyUnlockedIds.length === 1);
check('save da temporada atual mantém os títulos', mantido.ligaOleTitles === 3);
check('recarregar de novo não zera outra vez',
  rehydrateGameState(JSON.parse(JSON.stringify(zerado)))!.temporada === TEMPORADA_ATUAL);

// Toda chave da lista existe no tipo (o `satisfies` garante na compilação).
check('lista de campos não está vazia', CAMPOS_DA_TEMPORADA.length > 20);

// Snapshot do servidor de antes da virada não devolve pontos.
const snapVelho = {
  trophyIds: ['x'], localLeagues: { fast: {} }, results: [{}], leagueSeason: {},
  competitiveRanking: {}, olefootRanked: {}, playerSeasonLedger: {}, olefootLeague: {},
  globalLeagueMilestonesClaimed: ['gl'], finance: { ole: 5 }, structures: { estadio: 3 },
  onboardingFlags: { hasDoneOnboarding: true },
} as unknown as ManagerGameStateSnapshot;
const s1 = snapshotDaTemporada(snapVelho);
check('snapshot velho: pontos e conquistas somem',
  s1.trophyIds === null && s1.localLeagues === null && s1.results === null && s1.globalLeagueMilestonesClaimed === null);
check('snapshot velho: EXP, estruturas e onboarding ficam',
  s1.finance !== null && s1.structures !== null && s1.onboardingFlags?.hasDoneOnboarding === true);
const s2 = snapshotDaTemporada({ ...snapVelho, onboardingFlags: { temporada: TEMPORADA_ATUAL } });
check('snapshot da temporada atual fica inteiro', s2.trophyIds?.length === 1);

console.log(`\nvirada de temporada: ${ok} passaram, ${falhou} falharam`);
if (falhou > 0) process.exit(1);
