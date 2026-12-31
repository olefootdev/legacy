/** Missões do dia (31/12): valem em qualquer partida e fecham de verdade. npx tsx scripts/test-missoes-do-dia.mts */
import { createInitialGameState } from '../src/game/initialState';
import { gameReducer } from '../src/game/reducer';
import { createPlayer } from '../src/entities/player';
import { desafiosDepoisDaPartida, generateDailyChallenges, type ChallengeType, type DailyChallenge } from '../src/game/dailyChallenges';
let ok = 0, ruim = 0;
const check = (n: string, c: boolean) => { if (c) ok++; else { ruim++; console.log('✗', n); } };
const m = (type: ChallengeType, target: number, progress = 0): DailyChallenge => ({ id: type, type, title: '', description: '', target, progress, reward: 1, completed: false, claimed: false });
const um = (c: DailyChallenge, p: Parameters<typeof desafiosDepoisDaPartida>[1]) => desafiosDepoisDaPartida([c], p)[0]!;
check('goleada por 3 fecha numa partida', um(m('dominant_win', 3), { gols: 3, sofridos: 0 }).completed);
check('duas vitórias por 2 não viram goleada', !um(um(m('dominant_win', 3), { gols: 2, sofridos: 0 }), { gols: 2, sofridos: 0 }).completed);
check('sequência fecha no alvo', um(m('win_streak', 3), { gols: 1, sofridos: 0, seguidas: 3 }).completed);
check('derrota zera a sequência', um(m('win_streak', 3, 2), { gols: 0, sofridos: 1, seguidas: 0 }).progress === 0);
check('derrota não conta vitória, mas conta gol', um(m('win_matches', 2), { gols: 2, sofridos: 3 }).progress === 0 && um(m('score_goals', 4), { gols: 2, sofridos: 3 }).progress === 2);
check('virada só com vitória', um(m('comeback', 1), { gols: 2, sofridos: 1, perdia: true }).completed && !um(m('comeback', 1), { gols: 1, sofridos: 1, perdia: true }).completed);
check('sem levar gol', um(m('clean_sheet', 1), { gols: 1, sofridos: 0 }).completed && !um(m('clean_sheet', 1), { gols: 2, sofridos: 1 }).completed);
check('fechada não anda mais', (() => { const f = { ...m('score_goals', 2, 2), completed: true }; return um(f, { gols: 5, sofridos: 0 }) === f; })());
for (let d = 1; d <= 60; d++) { const t = generateDailyChallenges(`2027-01-${d}`); if (t.length !== 3 || new Set(t.map((x) => x.type)).size !== 3 || t.some((x) => /Global/.test(x.description))) { check(`dia ${d}`, false); } }
let s = createInitialGameState() as never as Record<string, unknown>;
const jogadores = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`p${i}`, createPlayer({ id: `p${i}`, num: i + 1, name: `P${i}`, pos: 'MC' } as never)]));
s = gameReducer({ ...s, players: jogadores, lineup: Object.fromEntries(Object.keys(jogadores).map((p, i) => [`s${i}`, p])) } as never, { type: 'RESET_DAILY_CHALLENGES' }) as never;
const fim = (e: unknown, g: number, c: number) => gameReducer(e as never, { type: 'FINALIZE_QUICK_PLAN', homeScore: g, awayScore: c, reading: { good: 0, total: 0 }, homeStats: {}, homeOnPitch: Object.keys(jogadores), agg: { shots: 9, possessionHome: 60, wasLosing: true }, formation: '4-3-3' } as never);
for (let i = 0; i < 4; i++) s = fim(s, 3, i ? 0 : 1) as never;
const st = s as never as ReturnType<typeof createInitialGameState>;
check('quatro vitórias por 3 fecham as três missões do dia', !!st.dailyChallenges && st.dailyChallenges.challenges.every((c) => c.completed));
const velho = { ...st, dailyChallenges: { ...st.dailyChallenges!, lastResetDate: '2026-01-01T00:00:00Z' } };
check('dia virado: renova e conta só a partida nova', (() => { const n = fim(velho, 1, 0).dailyChallenges!; return n.lastResetDate > '2026-02' && n.challenges.every((c) => c.progress <= 1 || c.type === 'win_streak'); })());
console.log(`missões do dia: ${ok} ok, ${ruim} ruins`); process.exit(ruim ? 1 : 0);
