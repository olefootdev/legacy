/**
 * OLEFOOT ENGAJADO — régua das fases do manager (docs/MANAGER-FASES.md).
 * Cada fase tem os seus itens; a nota da fase = itens que passaram / total × 10.
 *
 * Uso: npm run test:manager-fases           (todas)
 *      FASE=0 npm run test:manager-fases    (só uma)
 */
import { gameReducer } from '../src/game/reducer';
import { createInitialGameState } from '../src/game/initialState';
import type { OlefootGameState } from '../src/game/types';
import type { PlayerEntity } from '../src/entities/types';
import { createPlayer } from '../src/entities/player';
import { REGRAS_DOS_PACOTES, reembolsarPacotesNaoEntregues, sortearPacote } from '../src/game/pacotesDaLoja';
import { chaveDoResgate } from '../src/progression/missions/chaveDoResgate';
import { MISSION_CATALOG } from '../src/progression/missions/catalog';
import { diaDeBrasilia, sequenciaAoResgatar, sequenciaNaVirada } from '../src/game/dailyChallenges';
import { computeCareerTier } from '../src/systems/careerTiers';
import { rehydrateGameState } from '../src/game/persistence';
import { existsSync, readFileSync } from 'node:fs';
import { reputacao, vantagens, temVantagem, resumoDaTemporada, comTemporada, estadoDaSemana, tarefasDaPrimeiraSemana, chaveDaSemana, semanaCompleta } from '../src/carreira/carreira';
import { semPontosDeTemporadaVelha } from '../src/game/temporada';
import { placarDoPeriodo, managersDoMes, doMes, doAno, mesAnterior, mesBRT, anoBRT, premioDoMes, BONUS_POR_LENDA, motivoDoMes, motivoDoAno } from '../server/src/lib/premiosDoManager';
import { avisosDaHora, destinatarios, chaveDoAviso } from '../server/src/lib/avisos';

const SO = process.env.FASE;
const notas: Record<string, { ok: number; total: number }> = {};
let faseAtual = '';
function fase(n: string, titulo: string) { faseAtual = n; notas[n] = { ok: 0, total: 0 }; console.log(`\n══ Fase ${n} — ${titulo}`); }
function check(l: string, ok: boolean, d = '') {
  const n = notas[faseAtual]!; n.total++; if (ok) n.ok++;
  console.log(ok ? `  ✅ ${l}` : `  ❌ ${l} ${d}`);
}
const roda = (n: string) => !SO || SO === n;

export function attrs(v: number) {
  return { passe: v, marcacao: v, velocidade: v, drible: v, finalizacao: v, fisico: v, tatico: v, mentalidade: v, confianca: v, fairPlay: v };
}
export function genesis(i: number, v: number): PlayerEntity {
  return createPlayer({ id: `genesis-${i}`, num: (i % 98) + 1, name: `G${i}`, pos: 'MC', attrs: attrs(v) as never, mintOverall: v });
}
export function estadoBase(): OlefootGameState {
  const s = createInitialGameState();
  return { ...s, finance: { ...s.finance, ole: 100_000, broCents: 100_00, expLifetimeEarned: 0 } };
}

// ───────────────────────────────── FASE 0 ─────────────────────────────────
if (roda('0')) {
  fase('0', 'consertar o que existe');
  const catalogo = Array.from({ length: 30 }, (_, i) => genesis(i, 60 + i)); // OVR 60..89
  const s0 = estadoBase();
  const regra = REGRAS_DOS_PACOTES['pack-elite']!;
  const sorteio = sortearPacote(catalogo, s0.players, regra, () => 0.3);
  check('pacote Elite sorteia 3 jogadores 72+ do catálogo', !!sorteio && sorteio.length === 3 && sorteio.every((p) => (p.mintOverall ?? 0) >= 72));

  const semJog = gameReducer(s0, { type: 'SHOP_PURCHASE_ITEM', itemId: 'pack-elite', currency: 'bro' });
  check('pacote sem jogadores não cobra', semJog.finance.broCents === s0.finance.broCents);

  const comJog = gameReducer(s0, { type: 'SHOP_PURCHASE_ITEM', itemId: 'pack-elite', currency: 'bro', packPlayers: sorteio! });
  const preco = s0.shopCatalog.find((i) => i.id === 'pack-elite')!.priceBroCents!;
  check('pacote com jogadores cobra o preço e entrega os 3', comJog.finance.broCents === s0.finance.broCents - preco && sorteio!.every((p) => !!comJog.players[p.id]));

  const fraco = [genesis(100, 60), genesis(101, 61), genesis(102, 62)];
  const golpe = gameReducer(s0, { type: 'SHOP_PURCHASE_ITEM', itemId: 'pack-elite', currency: 'bro', packPlayers: fraco });
  check('reducer recusa jogadores abaixo do OVR do pacote', golpe.finance.broCents === s0.finance.broCents && !golpe.players['genesis-100']);

  const repetido = gameReducer(comJog, { type: 'SHOP_PURCHASE_ITEM', itemId: 'pack-elite', currency: 'bro', packPlayers: sorteio! });
  check('reducer recusa jogador que o clube já tem', repetido.finance.broCents === comJog.finance.broCents);

  check('esgotado: sem candidatos suficientes devolve null', sortearPacote(catalogo.slice(0, 5), s0.players, regra) === null);

  // Reembolso de quem pagou antes da entrega existir.
  const antigo: OlefootGameState = {
    ...s0,
    finance: {
      ...s0.finance,
      broCents: 0,
      wallet: { ...(s0.finance.wallet as object), ledger: [
        { id: 'L1', userId: 'self', type: 'PURCHASE', currency: 'BRO', amount: -2499, status: 'confirmed', source: 'loja', createdAt: '2026-11-01T00:00:00Z', metadata: { itemId: 'pack-elite', itemTitle: 'Pack Elite Draft' } },
        { id: 'L2', userId: 'self', type: 'PURCHASE', currency: 'EXP', amount: -1200, status: 'confirmed', source: 'loja', createdAt: '2026-11-02T00:00:00Z', metadata: { itemId: 'pack-starter', itemTitle: 'Pack Arranque' } },
        { id: 'L3', userId: 'self', type: 'PURCHASE', currency: 'EXP', amount: -450, status: 'confirmed', source: 'loja', createdAt: '2026-11-03T00:00:00Z', metadata: { itemId: 'booster-fatigue' } },
      ] } as never,
    },
  };
  const r1 = reembolsarPacotesNaoEntregues(antigo.finance);
  check('reembolsa os 2 pacotes não entregues (não o booster)', r1.devolvidos === 2 && r1.finance.broCents === 2499 && r1.finance.ole === antigo.finance.ole + 1200, `${r1.devolvidos} ${r1.finance.broCents}`);
  const r2 = reembolsarPacotesNaoEntregues(r1.finance);
  check('reembolso é uma vez só', r2.devolvidos === 0 && r2.finance.broCents === 2499);
  const hid = rehydrateGameState(JSON.parse(JSON.stringify(antigo)));
  check('reembolso acontece ao carregar o save', !!hid && hid.finance.broCents === 2499);
  check('pacote entregue não é reembolsado', reembolsarPacotesNaoEntregues(comJog.finance).devolvidos === 0);

  // Missões: pagas uma vez por chave, mesmo com recarga.
  const onb = MISSION_CATALOG.find((m) => m.kind === 'onboarding')!;
  const ch = chaveDoResgate(onb);
  const m1 = gameReducer(s0, { type: 'CLAIM_MISSION_REWARD', chave: ch, amount: onb.rewardExp, historySource: 'x' });
  const m2 = gameReducer(m1, { type: 'CLAIM_MISSION_REWARD', chave: ch, amount: onb.rewardExp, historySource: 'x' });
  check('missão de boas-vindas paga uma vez', m1.finance.ole === s0.finance.ole + onb.rewardExp && m2.finance.ole === m1.finance.ole);
  const m3 = rehydrateGameState(JSON.parse(JSON.stringify(m1)));
  const m4 = gameReducer(m3!, { type: 'CLAIM_MISSION_REWARD', chave: ch, amount: onb.rewardExp, historySource: 'x' });
  check('depois de recarregar o save, continua paga', m4.finance.ole === m3!.finance.ole);
  const diaria = MISSION_CATALOG.find((m) => m.kind === 'daily')!;
  check('diária vale por dia (chaves diferentes em dias diferentes)', chaveDoResgate(diaria, new Date('2026-12-28T12:00:00')) !== chaveDoResgate(diaria, new Date('2026-12-29T12:00:00')));
  check('missão paga sobe o EXP da carreira (cargo)', m1.finance.expLifetimeEarned === onb.rewardExp);
  check('a página de missões lê o cargo do save do jogo', readFileSync('src/pages/Missions.tsx', 'utf8').includes('finance.expLifetimeEarned'));
  check('cargo 2 (Juvenil) destrava com 100 mil EXP da carreira', computeCareerTier(100_000).id === 2);
  check('progresso das missões é salvo no aparelho', readFileSync('src/progression/progressionStore.ts', 'utf8').includes("name: 'olefoot-missoes-v1'"));

  // Sequência dos desafios diários.
  let q = { streak: 0, ultimoDiaDaSequencia: undefined as string | undefined };
  q = sequenciaAoResgatar(q, '2026-12-27');
  q = sequenciaAoResgatar(q, '2026-12-27');
  q = sequenciaAoResgatar(q, '2026-12-28');
  check('sequência soma 1 por dia (não por resgate)', q.streak === 2, String(q.streak));
  check('sequência se mantém na virada se ontem contou', sequenciaNaVirada(q, '2026-12-29') === 2);
  check('sequência zera se pulou um dia', sequenciaNaVirada(q, '2026-12-30') === 0 && sequenciaAoResgatar(q, '2026-12-30').streak === 1);
  check('dia do jogo é o de Brasília', diaDeBrasilia(new Date('2026-12-29T02:00:00Z')) === '2026-12-28');

  check('Renome aparece na página do manager', readFileSync('src/pages/Manager.tsx', 'utf8').includes('renownTitle('));
  check('rota morta /ligas-locais redireciona', !existsSync('src/pages/LocalLeagues.tsx') && readFileSync('src/App.tsx', 'utf8').includes('path="/ligas-locais" element={<Navigate'));
  check('a loja esconde pacote que o catálogo não consegue cumprir', readFileSync('src/pages/Store.tsx', 'utf8').includes('pacotesPossiveis?.has(it.id)'));
  check('a loja não fala mais em "entrega em desenvolvimento"', !readFileSync('src/game/reducer.ts', 'utf8').includes('entrega de pack em desenvolvimento'));
}

// ───────────────────────────────── FASE 1 ─────────────────────────────────
if (roda('1')) {
  fase('1', 'carreira que conta');
  const vs = vantagens();
  check('8 cargos, 8 vantagens (uma por cargo, em ordem)', vs.length === 8 && vs.every((v, i) => v.cargo === i + 1));
  const s0 = estadoBase();
  check('Fraldinha tem a primeira semana e não tem o olheiro', temVantagem(s0, 'primeira_semana') && !temVantagem(s0, 'olheiro'));
  check('Juvenil (100 mil EXP) ganha o olheiro', temVantagem({ finance: { ...s0.finance, expLifetimeEarned: 100_000 } }, 'olheiro'));

  const base = { form: [] as ('W' | 'D' | 'L')[], clubRenown: undefined, memorableTrophyUnlockedIds: [] as string[], ligaOleTitles: 0, legendsCupTitles: 0 };
  const r0 = reputacao(base);
  const rTop = reputacao({ ...base, form: Array(10).fill('W'), clubRenown: { total: 1000 } as never, memorableTrophyUnlockedIds: Array(9).fill('x'), conselho: { metasBatidas: 3, metasTotal: 3 } });
  check('reputação vai de 0 (começo) a 100 (tudo no máximo)', r0.total === 0 && rTop.total === 100, `${r0.total}/${rTop.total}`);
  const rV = reputacao({ ...base, form: ['W', 'W', 'W', 'W', 'W'] });
  const rD = reputacao({ ...base, form: ['W', 'W', 'W', 'W', 'W', 'L', 'L', 'L', 'L', 'L'] });
  check('reputação cai com derrotas (forma)', rD.total < rV.total, `${rV.total}→${rD.total}`);
  check('título da Lenda conta na reputação', reputacao(base, { titulosDaLenda: 1 }).total === 3);

  // Histórico sobrevive à virada da temporada.
  const velho = { ...estadoBase(), temporada: '2026-01-01', results: [{ result: 'win' }, { result: 'win' }, { result: 'loss' }] as never, ligaOleTitles: 2, finance: { ...s0.finance, expLifetimeEarned: 600_000 } };
  const virado = semPontosDeTemporadaVelha(velho);
  const linha = virado.carreiraHistorico?.[0];
  check('virada da temporada guarda uma linha do histórico', !!linha && linha.temporada === '2026-01-01' && linha.vitorias === 2 && linha.derrotas === 1 && linha.titulos === 2 && linha.cargo === 3);
  const rehid = rehydrateGameState(JSON.parse(JSON.stringify(virado)));
  check('o histórico sobrevive a recarregar o save', rehid?.carreiraHistorico?.length === 1);
  check('virar de novo a mesma temporada não duplica', comTemporada(virado.carreiraHistorico, resumoDaTemporada(velho)).length === 1);
  check('o histórico vai pra nuvem (onboarding_flags)', readFileSync('src/supabase/managerGameState.ts', 'utf8').includes('carreiraHistorico: s.carreiraHistorico'));

  // Primeira semana.
  check('primeira semana: 7 tarefas, uma por dia', tarefasDaPrimeiraSemana().length === 7);
  const dia1 = estadoDaSemana('2026-12-29', '2026-12-29', [], () => false);
  check('no dia 1 só a tarefa 1 está aberta', dia1[0]!.estado === 'fazendo' && dia1.slice(1).every((t) => t.estado === 'amanha'));
  const dia3 = estadoDaSemana('2026-12-29', '2026-12-31', [chaveDaSemana(1)], (t) => t.dia === 2);
  check('no dia 3: 1 feita, 2 pronta pra resgatar, 3 fazendo', dia3[0]!.estado === 'feita' && dia3[1]!.estado === 'pronta' && dia3[2]!.estado === 'fazendo' && dia3[3]!.estado === 'amanha');
  let s = gameReducer(estadoBase(), { type: 'INICIAR_PRIMEIRA_SEMANA', dia: '2026-12-29' });
  const s2 = gameReducer(s, { type: 'INICIAR_PRIMEIRA_SEMANA', dia: '2027-01-05' });
  check('a semana começa uma vez só', s.primeiraSemanaInicio === '2026-12-29' && s2.primeiraSemanaInicio === '2026-12-29');
  const ole0 = s.finance.ole;
  for (const t of tarefasDaPrimeiraSemana()) {
    s = gameReducer(s, { type: 'CLAIM_MISSION_REWARD', chave: chaveDaSemana(t.dia), amount: t.exp, historySource: 'x' });
    s = gameReducer(s, { type: 'CLAIM_MISSION_REWARD', chave: chaveDaSemana(t.dia), amount: t.exp, historySource: 'x' });
  }
  const totalSemana = tarefasDaPrimeiraSemana().reduce((a, t) => a + t.exp, 0);
  check('as 7 tarefas pagam uma vez cada e fecham a semana (troféu)', s.finance.ole - ole0 === totalSemana && semanaCompleta(s.missoesResgatadas ?? []), `${s.finance.ole - ole0} vs ${totalSemana}`);
  check('a tarefa só conta o que acontece depois de abrir (marca do evento)', readFileSync('src/carreira/PrimeiraSemanaCard.tsx', 'utf8').includes('(contadores[t.evento] ?? 0) > marca'));

  // Prêmios: Manager do Mês e Best Manager of the Year.
  const P = (dono: string, iso: string, pontos: number) => ({ dono, criado_em: iso, pontos });
  const partidas = [
    P('a', '2026-12-10T15:00:00Z', 25), P('a', '2026-12-10T16:00:00Z', 25), // mesmo dia: só 30 contam
    P('b', '2026-12-11T15:00:00Z', 20), P('b', '2026-12-12T15:00:00Z', 20),
    P('c', '2026-12-01T02:00:00Z', 30), // 23h de 30/11 em Brasília: é de novembro
  ];
  const dez = placarDoPeriodo(partidas, [], doMes('2026-12'));
  check('teto de 30 pontos por dia no prêmio', dez.find((l) => l.dono === 'a')?.pontos === 30);
  check('o dia é o de Brasília (23h do dia 30/11 é novembro)', !dez.some((l) => l.dono === 'c') && placarDoPeriodo(partidas, [], doMes('2026-11'))[0]?.dono === 'c');
  check('quem fez mais pontos lidera (b 40 × a 30)', dez[0]?.dono === 'b');
  const comLenda = placarDoPeriodo(partidas, [{ dono: 'a', quando: '2026-12-20T15:00:00Z' }], doAno('2026'));
  check(`troféu da Lenda vale +${BONUS_POR_LENDA} no ano`, comLenda[0]?.dono === 'a' && comLenda[0]?.total === 30 + BONUS_POR_LENDA);
  const empate = placarDoPeriodo([P('x', '2026-12-05T15:00:00Z', 10), P('y', '2026-12-04T15:00:00Z', 10)], [], doMes('2026-12'));
  check('empate: quem chegou primeiro leva', empate[0]?.dono === 'y');
  const porDiv = managersDoMes(dez, (d) => (d === 'a' ? 300 : 50));
  check('um Manager do Mês por divisão', porDiv.length === 2 && porDiv.find((x) => x.divisao === 'varzea')?.vencedor.dono === 'b' && porDiv.find((x) => x.nivel === 3)?.vencedor.dono === 'a', JSON.stringify(porDiv.map((x) => [x.divisao, x.vencedor.dono])));
  check('prêmio do mês cresce com a divisão (100 mil → 700 mil)', premioDoMes(1) === 100_000 && premioDoMes(7) === 700_000);
  check('virada de ano: mês anterior a janeiro é dezembro', mesAnterior('2027-01') === '2026-12' && mesBRT(Date.parse('2027-01-01T02:00:00Z')) === '2026-12' && anoBRT(Date.parse('2027-01-01T02:00:00Z')) === '2026');
  check('motivos únicos usam o índice que paga uma vez', motivoDoMes('2026-12').startsWith('legacy_league:') && motivoDoAno('2026').startsWith('legacy_league:'));
  check('página /manager/carreira existe e está na rota', existsSync('src/pages/Carreira.tsx') && readFileSync('src/App.tsx', 'utf8').includes('path="/manager/carreira"'));
  check('a Home mostra a primeira semana e a cerimônia', /PrimeiraSemanaCard \/>[\s\S]*CerimoniaDePremios \/>/.test(readFileSync('src/pages/Home.tsx', 'utf8')));
  check('a sala de troféus tem Manager do Mês e Best Manager', readFileSync('src/pages/Ligas.tsx', 'utf8').includes('Best Manager of the Year'));

  // Avisos no celular.
  const brt = (h: number, m: number) => Date.parse(`2026-12-29T${String(h + 3).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
  check('18h35 manda o aviso do mata-mata; 20h05 o de quem não jogou; 15h nada', avisosDaHora(brt(18, 35)).join() === 'mata_mata' && avisosDaHora(brt(20, 5)).join() === 'ausente' && avisosDaHora(brt(15, 0)).length === 0);
  const ch = chaveDoAviso('ausente', brt(20, 5));
  const ins = [{ endpoint: 'e1', user_id: 'u1', enviados: [] }, { endpoint: 'e2', user_id: 'u2', enviados: [] }, { endpoint: 'e3', user_id: 'u3', enviados: [ch] }];
  check('lembrete só pra quem não jogou e nunca duas vezes no dia', destinatarios('ausente', ins, new Set(['u1']), ch).join() === 'e2');
  check('service worker e agendador existem', existsSync('public/sw-avisos.js') && existsSync('.github/workflows/avisos.yml') && existsSync('supabase/migrations/20261229120000_push_inscricoes.sql'));
}

// ──────────────────────────────── NOTAS ────────────────────────────────
console.log('\n══ Notas');
let falhou = false;
for (const [n, { ok, total }] of Object.entries(notas)) {
  const nota = total ? Math.round((ok / total) * 100) / 10 : 0;
  console.log(`  Fase ${n}: ${ok}/${total} → nota ${nota.toFixed(1)}`);
  if (ok < total) falhou = true;
}
process.exit(falhou ? 1 : 0);
