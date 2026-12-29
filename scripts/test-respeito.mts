/** RESPEITO (docs/RESPEITO.md): medalhas, níveis, virada de temporada, dois aparelhos. `npm run test:respeito` */
import { createInitialGameState } from '../src/game/initialState';
import { rehydrateGameState } from '../src/game/persistence';
import { gameReducer } from '../src/game/reducer';
import type { OlefootGameState } from '../src/game/types';
import { snapshotDaTemporada, type ManagerGameStateSnapshot } from '../src/supabase/managerGameState';
import { createPlayer } from '../src/entities/player';
import { MEDALHAS, PONTOS_DO_DEGRAU, medalhasMerecidas } from '../src/respeito/medalhas';
import { NIVEIS, TETO_POR_DIA, comRotina, eventosNovos, hidratarRespeito, juntarRespeito, medalhasPorMostrar, nivelDeRespeito, pontosDeRespeito, respeitoVazio } from '../src/respeito/respeito';
import { existsSync, readFileSync } from 'node:fs';

let ok = 0, ruim = 0;
const check = (n: string, c: boolean, d: unknown = '') => { if (c) { ok++; console.log('  ✅', n); } else { ruim++; console.log('  ❌', n, d); } };
const attrs = Object.fromEntries(['passe', 'marcacao', 'velocidade', 'drible', 'finalizacao', 'fisico', 'tatico', 'mentalidade', 'confianca', 'fairPlay'].map((k) => [k, 60]));
const pl = (i: number) => createPlayer({ id: `p${i}`, num: i + 1, name: `P${i}`, pos: 'MC', attrs: attrs as never });
const base = (): OlefootGameState => {
  const s = createInitialGameState();
  const players = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`p${i}`, pl(i)]));
  return { ...s, players, lineup: Object.fromEntries(Object.keys(players).map((p, i) => [`s${i}`, p])), finance: { ...s.finance, ole: 50_000, expLifetimeEarned: 0 } };
};
const partida = (h: number, a: number, extra = {}) => ({ type: 'FINALIZE_QUICK_PLAN', homeScore: h, awayScore: a, reading: { good: 0, total: 0 }, homeStats: {}, homeOnPitch: [], agg: { shots: 5, possessionHome: 50, wasLosing: false }, ...extra }) as never;
const tem = (s: OlefootGameState, id: string) => !!s.respeito?.medalhas[id];

console.log('\n══ catálogo');
check('47 medalhas, ids únicos', MEDALHAS.length === 47 && new Set(MEDALHAS.map((m) => m.id)).size === 47);
const conta = (d: string) => MEDALHAS.filter((m) => m.degrau === d).length;
check('13 chão, 14 corre, 14 respeito, 6 lenda', [conta('chao'), conta('corre'), conta('respeito'), conta('lenda')].join() === '13,14,14,6', [conta('chao'), conta('corre'), conta('respeito'), conta('lenda')]);
check('arte presente, ou fora do git (repositório privado)', !existsSync('public/respeito') || MEDALHAS.every((m) => existsSync(`public/respeito/m-${m.id}.webp`)));
check('a arte não entra no repositório público', readFileSync('.gitignore', 'utf8').includes('public/respeito/'));

console.log('\n══ partidas');
let s = gameReducer(base(), partida(5, 0));
check('5×0 dá Primeira vitória e Goleada', tem(s, 'primeira-vitoria') && tem(s, 'goleada'));
check('vitória soma 10 na rotina', s.respeito!.rotina === 10, s.respeito);
const antes = s.respeito;
s = gameReducer(s, partida(0, 1));
check('derrota não tira nada e soma 2', s.respeito!.rotina === 12 && Object.keys(s.respeito!.medalhas).length === Object.keys(antes!.medalhas).length);
check('medalha guarda o primeiro dia', s.respeito!.medalhas['goleada'] === antes!.medalhas['goleada']);
let inv = base();
for (let i = 0; i < 4; i++) inv = gameReducer(inv, partida(1, 0));
check('4 jogos sem perder ainda não é Muralha', !tem(inv, 'muralha'));
inv = gameReducer(inv, partida(2, 1));
check('5 jogos sem perder é Muralha', tem(inv, 'muralha'));
for (let i = 0; i < 40; i++) inv = gameReducer(inv, partida(1, 0));
check(`teto de ${TETO_POR_DIA} por dia`, inv.respeito!.rotina === TETO_POR_DIA, inv.respeito!.rotina);
check('no outro dia volta a somar', comRotina(inv.respeito!, [{ kind: 'vitoria_oficial', points: 25, label: '', atMs: 1 }], '2099-01-01').rotina === TETO_POR_DIA + 25);
const pen = gameReducer(gameReducer(base(), partida(1, 1, { shootoutWin: 'away', shootoutKicks: [{ kickerId: 'p1', scored: false }] })), partida(1, 1, { shootoutWin: 'home', shootoutKicks: [{ kickerId: 'p1', scored: true }], lateHeroIds: ['p2'] }));
check('perdeu o pênalti e converteu depois: Redenção; gol aos 85: Nos acréscimos', tem(pen, 'redencao') && tem(pen, 'nos-acrescimos'));

console.log('\n══ não se compra');
for (const kind of ['compra_jogador', 'compra_legend', 'venda_jogador', 'upgrade_estrutura', 'upgrade_staff'] as const)
  check(`${kind} não dá respeito`, comRotina(respeitoVazio(), [{ kind, points: 60, label: '', atMs: 1 }], '2027-01-01').rotina === 0);
check('ganhar EXP não sobe a rotina', (gameReducer(base(), { type: 'GRANT_EARNED_EXP', amount: 90_000 }).respeito?.rotina ?? 0) === 0);
const log = Array.from({ length: 40 }, (_, i) => ({ kind: 'vitoria_oficial' as const, points: 25, label: '', atMs: i }));
check('importar save não vira ponto', eventosNovos({ total: 0, todayKey: '', today: 0, log: [{ ...log[0]! }] }, { total: 1, todayKey: '', today: 0, log }).length === 0 && eventosNovos(undefined, { total: 1, todayKey: '', today: 0, log }).length === 0);
check('medalha "em breve" ninguém ganha', !medalhasMerecidas({ ...base(), finance: { ...base().finance, expLifetimeEarned: 9e9 }, ligaOleTitles: 9, legendsCupTitles: 9 }).some((id) => MEDALHAS.find((m) => m.id === id)!.emBreve));
check('o aparelho só registra as 3 do servidor', (() => { const x = gameReducer(base(), { type: 'REGISTRAR_MEDALHAS_DO_SERVIDOR', ids: ['topo-da-escada', '9-de-respeito', 'dinastia'] }); return tem(x, 'topo-da-escada') && !tem(x, '9-de-respeito') && !tem(x, 'dinastia'); })());

console.log('\n══ virada de temporada e aparelhos');
const velho = { ...base(), temporada: '2020-01-01', respeito: undefined, ligaOleTitles: 3, legendsCupTitles: 1, quickBestWin: { homeScore: 6, awayScore: 0, opponentName: 'X' } } as OlefootGameState;
const virou = rehydrateGameState(JSON.parse(JSON.stringify(velho)))!;
check('os títulos zeram', (virou.ligaOleTitles ?? 0) === 0 && (virou.legendsCupTitles ?? 0) === 0);
check('as medalhas ficam', ['dinastia', 'liga-ole', 'legends-cup', 'goleada'].every((id) => tem(virou, id)), virou.respeito);
check('e levam a temporada em que foram ganhas', virou.respeito!.medalhas['dinastia']!.temporada === '2020-01-01');
const outra = rehydrateGameState(JSON.parse(JSON.stringify(virou)))!;
check('abrir de novo não duplica nem muda', JSON.stringify(outra.respeito) === JSON.stringify(virou.respeito));
const nuvem = snapshotDaTemporada({ results: [{ home: 'a', away: 'b', scoreHome: 5, scoreAway: 0, status: 'FT', result: 'win' }], onboardingFlags: { temporada: '2020-01-01', respeito: { ...respeitoVazio(), rotina: 77 } } } as unknown as ManagerGameStateSnapshot);
check('a nuvem velha também vira medalha antes de zerar', nuvem.results === null && !!nuvem.onboardingFlags?.respeito?.medalhas['goleada'] && nuvem.onboardingFlags.respeito.rotina === 77);
const A = { ...respeitoVazio(), rotina: 50, medalhas: { goleada: { dia: '2027-02-02', temporada: 't' } }, vistas: ['goleada'] };
const B = { ...respeitoVazio(), rotina: 90, medalhas: { goleada: { dia: '2027-01-01', temporada: 't' }, muralha: { dia: '2027-03-03', temporada: 't' } } };
const J = juntarRespeito(A, B);
check('dois aparelhos: união, data mais antiga, maior rotina', J.rotina === 90 && J.medalhas['goleada']!.dia === '2027-01-01' && !!J.medalhas['muralha'] && J.vistas.includes('goleada'));
check('save corrompido não quebra', nivelDeRespeito(hidratarRespeito({ rotina: 'x', medalhas: { lixo: 1, goleada: { dia: 3 } }, vistas: 5 })).nivel === 1);

console.log('\n══ níveis e cerimônia');
check('9 níveis crescentes', NIVEIS.length === 9 && NIVEIS.every((n, i) => !i || n > NIVEIS[i - 1]!));
check('nível 9 no último degrau', nivelDeRespeito({ ...respeitoVazio(), rotina: NIVEIS[8]! }).nivel === 9 && nivelDeRespeito({ ...respeitoVazio(), rotina: NIVEIS[8]! - 1 }).nivel === 8);
const total = MEDALHAS.reduce((t, m) => t + PONTOS_DO_DEGRAU[m.degrau], 0);
check('todas as medalhas sozinhas não chegam ao nível 9: precisa jogar', total < NIVEIS[8]!, total);
const visto = gameReducer(s, { type: 'MARCAR_MEDALHAS_VISTAS', ids: medalhasPorMostrar(s.respeito) });
check('cerimônia vista não volta', medalhasPorMostrar(s.respeito).length > 0 && medalhasPorMostrar(visto.respeito).length === 0 && pontosDeRespeito(visto.respeito) === pontosDeRespeito(s.respeito));
const app = readFileSync('src/App.tsx', 'utf8');
check('álbum na rota, cerimônia na casca, cartão no Manager', app.includes('/manager/medalhas') && app.includes('<CerimoniaDaMedalha />') && readFileSync('src/pages/Manager.tsx', 'utf8').includes('<CartaoDoRespeito />'));
console.log(`\n${ok} certos, ${ruim} errados`);
process.exit(ruim ? 1 : 0);
