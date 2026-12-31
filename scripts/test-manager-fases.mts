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
import { virarTemporadaDoElenco, propostasDaSemana, avaliarContra, moralDoPapel, relatorioDoOlheiro, linhaMaisFraca, jovensPorNivel, protegido, valorEmExp, semanaISO, hidratarElencoVivo, ovrDe } from '../src/elenco/elencoVivo';
import { metasDaTemporada, progressoDaMeta, confiancaDoConselho, torcedoresDepois, fecharSemana, folhaSalarial, hidratarConselho, conselhoVazio } from '../src/clube/conselho';
import { nivelDoPasse, trilhaGratis, trilhaPremium, rivalDoClube, copaDepois, copaDaSemana, adversarioDaCopa, eDomingo, eFimDeSemana, podeJogarClassico, eventosVazio, eventoDe, noEvento, hidratarEventos, idDoClassico, idDaCopa, chaveDoPasse, XP, PREMIO_DA_COPA, premioDoClassico } from '../src/eventos/eventos';
import { TEMPORADA_ATUAL } from '../src/game/temporada';
import { marcosAlcancados, marcoPendente, textoDoConvite } from '../src/social/marcos';
import { amigosDe, tabelaDosAmigos } from '../server/src/lib/ligaDosAmigos';
import { comMoralDosPapeis, comPartidaNoConselho, comPartidaNosEventos, comXpDoPasse } from '../src/game/reducer';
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
  check('a primeira semana está em Missões e no próximo passo; a cerimônia, na Home', readFileSync('src/pages/Missions.tsx', 'utf8').includes('<PrimeiraSemanaCard />') && readFileSync('src/components/home/useProximoPasso.ts', 'utf8').includes('usePrimeiraSemana()') && readFileSync('src/pages/Home.tsx', 'utf8').includes('<CerimoniaDePremios />'));
  check('a sala de troféus tem Manager do Mês e Best Manager', readFileSync('src/pages/Ligas.tsx', 'utf8').includes('Best Manager of the Year'));

  // Avisos no celular.
  const brt = (h: number, m: number) => Date.parse(`2026-12-29T${String(h + 3).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
  check('18h35 manda o aviso do mata-mata; 20h05 o de quem não jogou; 15h nada', avisosDaHora(brt(18, 35)).join() === 'mata_mata' && avisosDaHora(brt(20, 5)).join() === 'ausente' && avisosDaHora(brt(15, 0)).length === 0);
  const ch = chaveDoAviso('ausente', brt(20, 5));
  const ins = [{ endpoint: 'e1', user_id: 'u1', enviados: [] }, { endpoint: 'e2', user_id: 'u2', enviados: [] }, { endpoint: 'e3', user_id: 'u3', enviados: [ch] }];
  check('lembrete só pra quem não jogou e nunca duas vezes no dia', destinatarios('ausente', ins, new Set(['u1']), ch).join() === 'e2');
  check('service worker e agendador existem', existsSync('public/sw-avisos.js') && existsSync('.github/workflows/avisos.yml') && existsSync('supabase/migrations/20261229120000_push_inscricoes.sql'));
}

// ───────────────────────────────── FASE 2 ─────────────────────────────────
if (roda('2')) {
  fase('2', 'elenco vivo');
  const mk = (i: number, v: number, extra: Partial<PlayerEntity> = {}) => ({ ...genesis(i, v), ...extra });
  const elenco: Record<string, PlayerEntity> = {};
  for (let i = 0; i < 14; i++) elenco[`genesis-${i}`] = mk(i, 55 + i, { age: 20 + i });
  elenco['genesis-90'] = mk(90, 70, { age: 37, marketValueExp: 400_000 });
  elenco['genesis-91'] = mk(91, 70, { age: 37, criadoPorFoto: { em: '2026-12-01' } });
  elenco['genesis-92'] = mk(92, 70); // sem idade

  const pri = virarTemporadaDoElenco(elenco, { clubeId: 'c1', temporada: 'T1', nivelDaAcademia: 1, primeira: true });
  check('primeira virada: ninguém envelhece, quem não tinha ganha idade', pri.players['genesis-0']!.age === 20 && typeof pri.players['genesis-92']!.age === 'number' && pri.envelheceram === 0);
  check('primeira virada já revela pelo menos 1 jovem (meta: todo manager recebe)', pri.jovens.length >= 1 && pri.jovens.every((j) => (j.age ?? 0) >= 16 && (j.age ?? 99) <= 18));
  const v = virarTemporadaDoElenco(pri.players, { clubeId: 'c1', temporada: 'T2', nivelDaAcademia: 4, primeira: false });
  check('idade sobe 1 por temporada', v.players['genesis-0']!.age === 21);
  check('aos 38 aposenta e paga o valor de mercado', !v.players['genesis-90'] && v.indenizacao === 400_000 && v.aposentados[0]?.nome === 'G90');
  check('o jogador criado pela foto nunca se aposenta', !!v.players['genesis-91'] && protegido(v.players['genesis-91']!));
  const antes = pri.players['genesis-13']!.attrs.passe; // 33 → 34
  check('a partir de 33 o corpo pesa (−1 por temporada)', v.players['genesis-13']!.attrs.passe === antes - 1 && v.players['genesis-0']!.attrs.passe === pri.players['genesis-0']!.attrs.passe);
  check('academia nível 4 revela 3 jovens; nível 1 revela 1', v.jovens.length === 3 && jovensPorNivel(1) === 1 && jovensPorNivel(2) === 2);
  const v2 = virarTemporadaDoElenco(pri.players, { clubeId: 'c1', temporada: 'T2', nivelDaAcademia: 4, primeira: false });
  check('jovens determinísticos (mesmo clube e temporada = mesmos jovens em todo aparelho)', v2.jovens.map((j) => j.id + j.name).join() === v.jovens.map((j) => j.id + j.name).join());
  const joia = virarTemporadaDoElenco(pri.players, { clubeId: 'c1', temporada: 'T2', nivelDaAcademia: 4, primeira: false, joia: true });
  check('cargo Amador: um jovem nasce joia (OVR maior)', (joia.jovens[0]!.mintOverall ?? 0) > (v.jovens[0]!.mintOverall ?? 0));

  // Reducer: virada uma vez por temporada.
  let s = { ...estadoBase(), players: elenco, lineup: { gk: 'genesis-90' } };
  s = gameReducer(s, { type: 'VIRAR_TEMPORADA_DO_ELENCO', temporada: 'T1' });
  const n1 = Object.keys(s.players).length;
  s = gameReducer(s, { type: 'VIRAR_TEMPORADA_DO_ELENCO', temporada: 'T1' });
  check('a virada roda uma vez por temporada', Object.keys(s.players).length === n1 && s.elencoVivo?.temporada === 'T1');
  const ole = s.finance.ole;
  s = gameReducer(s, { type: 'VIRAR_TEMPORADA_DO_ELENCO', temporada: 'T2' });
  check('aposentado sai da escalação e a indenização entra no saldo', !Object.values(s.lineup).includes('genesis-90') && s.finance.ole === ole + 400_000);
  check('jovens da base entram como promessa e com aviso na caixa', (s.elencoVivo?.daBase.length ?? 0) >= 2 && s.elencoVivo!.daBase.every((id) => s.elencoVivo!.papeis[id] === 'promessa') && s.inbox.some((i) => i.id === 'base-T2'));

  // Propostas da IA.
  const props = propostasDaSemana(s.players, s.club.id, '2026-W52');
  check('2 propostas por semana (meta), por jogadores diferentes', props.length === 2 && props[0]!.playerId !== props[1]!.playerId);
  check('a IA nunca faz proposta pelo jogador da foto', !propostasDaSemana({ a: mk(1, 60, { criadoPorFoto: { em: 'x' } }) }, 'c', 'W1').length);
  s = gameReducer(s, { type: 'GERAR_PROPOSTAS_DA_SEMANA', semana: '2026-W52' });
  s = gameReducer(s, { type: 'GERAR_PROPOSTAS_DA_SEMANA', semana: '2026-W52' });
  check('propostas da semana geradas uma vez', s.elencoVivo!.propostas.filter((p) => p.status === 'aberta').length === 2);
  const [pa, pb] = s.elencoVivo!.propostas.filter((p) => p.status === 'aberta');
  const ole2 = s.finance.ole;
  let s3 = gameReducer(s, { type: 'RESPONDER_PROPOSTA_DA_IA', id: pa!.id, resposta: { tipo: 'aceitar' } });
  check('aceitar: o jogador sai e o valor entra', !s3.players[pa!.playerId] && s3.finance.ole === ole2 + pa!.valor);
  s3 = gameReducer(s3, { type: 'RESPONDER_PROPOSTA_DA_IA', id: pa!.id, resposta: { tipo: 'aceitar' } });
  check('não dá pra aceitar a mesma proposta duas vezes', s3.finance.ole === ole2 + pa!.valor);
  const sC = gameReducer(s, { type: 'RESPONDER_PROPOSTA_DA_IA', id: pb!.id, resposta: { tipo: 'contra', valor: pb!.teto } });
  const sX = gameReducer(s, { type: 'RESPONDER_PROPOSTA_DA_IA', id: pb!.id, resposta: { tipo: 'contra', valor: pb!.teto + 1000 } });
  check('contraproposta até o teto fecha pelo valor pedido; acima, encerra', sC.finance.ole === ole2 + pb!.teto && !!sX.players[pb!.playerId] && sX.elencoVivo!.propostas.find((p) => p.id === pb!.id)?.status === 'recusada');
  const sL = { ...s, players: { ...s.players, [pb!.playerId]: { ...s.players[pb!.playerId]!, listedOnMarket: true } } };
  check('jogador anunciado no mercado não pode ser vendido pra IA', !!gameReducer(sL, { type: 'RESPONDER_PROPOSTA_DA_IA', id: pb!.id, resposta: { tipo: 'aceitar' } }).players[pb!.playerId] && readFileSync('src/elenco/PropostasDaIA.tsx', 'utf8').includes('presoNoMercado'));
  check('teto ≥ oferta (contrapropor nunca é armadilha)', props.every((p) => p.teto >= p.valor) && avaliarContra(props[0]!, props[0]!.valor) === 'aceita');
  const s4 = gameReducer(s, { type: 'GERAR_PROPOSTAS_DA_SEMANA', semana: '2027-W01' });
  check('na semana seguinte as abertas expiram e chegam novas', s4.elencoVivo!.propostas.filter((p) => p.status === 'expirada').length === 2 && s4.elencoVivo!.propostas.filter((p) => p.status === 'aberta').length === 2);

  // Papéis e moral.
  check('titular fora perde moral; promessa que joga ganha', moralDoPapel('titular', false) < 0 && moralDoPapel('promessa', true) > 0 && moralDoPapel(undefined, false) === 0);
  let sp = gameReducer(s, { type: 'DEFINIR_PAPEL', playerId: 'genesis-0', papel: 'titular' });
  sp = comMoralDosPapeis(sp, {});
  check('depois da partida o titular que ficou fora fica chateado', (sp.playerMoral?.['genesis-0']?.moral ?? 50) < 50);
  check('a moral dos papéis roda no fim da partida (FINALIZE_MATCH e FINALIZE_QUICK_PLAN)', readFileSync('src/game/reducer.ts', 'utf8').includes("(action.type === 'FINALIZE_MATCH' || action.type === 'FINALIZE_QUICK_PLAN')"));

  // Olheiro.
  const fraco: PlayerEntity[] = [mk(1, 70, { pos: 'GOL' }), mk(2, 70, { pos: 'ZAG' }), mk(3, 70, { pos: 'ZAG' }), mk(4, 50, { pos: 'ATA' }), mk(5, 50, { pos: 'ATA' }), mk(6, 70, { pos: 'MC' }), mk(7, 70, { pos: 'MC' })];
  check('olheiro acha a linha mais fraca', linhaMaisFraca(fraco) === 'ataque');
  const cat = [mk(20, 65, { pos: 'ATA' }), mk(21, 45, { pos: 'ATA' }), mk(22, 80, { pos: 'MC' }), mk(23, 60, { pos: 'PE' }), mk(24, 75, { pos: 'PD' }), mk(4, 90, { pos: 'ATA' })];
  const rel = relatorioDoOlheiro(fraco, cat, '2026-W52');
  check('olheiro indica até 3 da linha fraca, melhores que o elenco e que você não tem', rel.indicados.length === 3 && rel.indicados.every((p) => ['ATA', 'PE', 'PD'].includes(p.pos) && ovrDe(p) > 50 && p.id !== 'genesis-4'));
  check('semana ISO certa na virada do ano', semanaISO('2026-12-31') === '2026-W53' && semanaISO('2027-01-04') === '2027-W01');
  check('elenco vivo sobrevive ao save e à nuvem', hidratarElencoVivo(JSON.parse(JSON.stringify(s.elencoVivo))).propostas.length === s.elencoVivo!.propostas.length && readFileSync('src/supabase/managerGameState.ts', 'utf8').includes('elencoVivo: s.elencoVivo'));
  check('valor de quem não tem preço sai do OVR', valorEmExp(mk(1, 60)) > 0);
  check('página /clube/elenco-vivo na rota e atalho no elenco', readFileSync('src/App.tsx', 'utf8').includes('path="/clube/elenco-vivo"') && readFileSync('src/pages/Team.tsx', 'utf8').includes('to="/clube/elenco-vivo"'));
}

// ───────────────────────────────── FASE 3 ─────────────────────────────────
if (roda('3')) {
  fase('3', 'metas do conselho e caixa do clube');
  const metas = metasDaTemporada(2, 40, true);
  check('3 metas por temporada (esportiva, torcida, projeto)', metas.length === 3 && metas.map((m) => m.tipo).join() === 'vitorias,torcida,base');
  check('clube maior, meta maior (cargo 1 → 10 vitórias, cargo 5 → 18)', metasDaTemporada(1, 40, false)[0]!.alvo === 10 && metasDaTemporada(5, 40, false)[0]!.alvo === 18);
  check('sem jovem da base, a meta de projeto é melhorar uma estrutura', metasDaTemporada(1, 40, false)[2]!.tipo === 'estrutura');
  const zero = { vitorias: 0, partidas: 0, jogosDaBase: 0, estruturas: 0 };
  check('meta de torcida mede o quanto subiu desde o começo', progressoDaMeta(metas[1]!, zero, 45) === 0.5 && progressoDaMeta(metas[1]!, zero, 60) === 1);
  const cheio = { vitorias: 99, partidas: 99, jogosDaBase: 9, estruturas: 1 };
  check('confiança vai de baixa (nada feito, só derrotas) a alta (tudo batido, só vitórias)', confiancaDoConselho(metas, zero, 40, ['L', 'L', 'L', 'L', 'L']) === 40 && confiancaDoConselho(metas, cheio, 60, ['W', 'W', 'W', 'W', 'W']) === 100);
  check('torcedores: vitória traz, derrota afasta, nunca abaixo de 100', torcedoresDepois(1000, 'W', 50) > 1000 && torcedoresDepois(1000, 'L', 50) < 1000 && torcedoresDepois(100, 'L', 0) === 100);
  const elenco = Array.from({ length: 15 }, (_, i) => genesis(i, 65));
  const f0 = fecharSemana('W1', { partidas: 0, vitorias: 0 }, 1000, 1, 60, elenco);
  const f5 = fecharSemana('W1', { partidas: 5, vitorias: 3 }, 1000, 1, 60, elenco);
  check('semana sem jogo não rende nada (e não cobra)', f0.lucro === 0);
  check('manager iniciante ativo (5 jogos) tem lucro na semana', f5.lucro > 0, JSON.stringify(f5));
  check('a folha nunca deixa o clube devendo', fecharSemana('W1', { partidas: 1, vitorias: 0 }, 100, 1, 0, Array.from({ length: 40 }, (_, i) => genesis(i, 90))).lucro === 0);
  check('folha sobe com a qualidade do elenco', folhaSalarial([genesis(1, 80)]) > folhaSalarial([genesis(1, 60)]));
  check('confiança alta paga mais patrocínio', fecharSemana('W', { partidas: 3, vitorias: 0 }, 1000, 3, 90, elenco).patrocinio > fecharSemana('W', { partidas: 3, vitorias: 0 }, 1000, 3, 20, elenco).patrocinio);

  // Reducer.
  let s = { ...estadoBase(), players: Object.fromEntries(elenco.map((p) => [p.id, p])) };
  s = gameReducer(s, { type: 'ABRIR_TEMPORADA_DO_CONSELHO', temporada: 'T1' });
  const metas1 = s.conselho!.metas;
  s = gameReducer(s, { type: 'ABRIR_TEMPORADA_DO_CONSELHO', temporada: 'T1' });
  check('metas definidas uma vez por temporada, com aviso na caixa', s.conselho!.metas === metas1 && metas1.length === 3 && s.inbox.some((i) => i.id === 'conselho-T1'));
  const sW = comPartidaNoConselho({ ...s, form: [...s.form.slice(1), 'W'] }, {});
  check('vitória conta na meta e na semana do caixa', sW.conselho!.contadores.vitorias === 1 && sW.conselho!.daSemana.partidas === 1 && sW.conselho!.torcedores > s.conselho!.torcedores);
  const comJovem = { ...s, elencoVivo: { ...(s.elencoVivo ?? { papeis: {}, propostas: [], aposentados: [], daBase: [] }), daBase: ['genesis-3'] }, form: [...s.form.slice(1), 'L' as const] };
  check('jovem da base escalado conta na meta de projeto', comPartidaNoConselho(comJovem, { a: 'genesis-3' }).conselho!.contadores.jogosDaBase === 1);
  const up = gameReducer({ ...s }, { type: 'FECHAR_SEMANA_DO_CAIXA', semana: 'W1' });
  check('primeiro fechamento só marca a semana (não paga do nada)', up.finance.ole === s.finance.ole && up.conselho!.semana === 'W1');
  const comJogos = { ...up, conselho: { ...up.conselho!, daSemana: { partidas: 5, vitorias: 3 } } };
  const pago = gameReducer(comJogos, { type: 'FECHAR_SEMANA_DO_CAIXA', semana: 'W2' });
  const pago2 = gameReducer(pago, { type: 'FECHAR_SEMANA_DO_CAIXA', semana: 'W2' });
  const lucro = pago.conselho!.fechamentos[0]!.lucro;
  check('a semana fecha uma vez, paga o lucro e zera a contagem', lucro > 0 && pago.finance.ole === up.finance.ole + lucro && pago2.finance.ole === pago.finance.ole && pago.conselho!.daSemana.partidas === 0);
  const sT2 = gameReducer({ ...s, conselho: { ...s.conselho!, contadores: { vitorias: 99, partidas: 99, jogosDaBase: 9, estruturas: 1 } } }, { type: 'ABRIR_TEMPORADA_DO_CONSELHO', temporada: 'T2' });
  check('na virada a temporada vai pro histórico com as metas batidas', sT2.conselho!.historico[0]?.temporada === 'T1' && (sT2.conselho!.historico[0]?.metasBatidas ?? 0) >= 2 && sT2.conselho!.contadores.vitorias === 0);
  check('metas batidas entram na reputação', reputacao({ form: [], clubRenown: undefined, memorableTrophyUnlockedIds: [], ligaOleTitles: 0, legendsCupTitles: 0, conselho: { metasBatidas: 3, metasTotal: 3 } }).metas === 15);
  check('o conselho sobrevive ao save e à nuvem', hidratarConselho(JSON.parse(JSON.stringify(pago.conselho)))?.fechamentos.length === 1 && readFileSync('src/supabase/managerGameState.ts', 'utf8').includes('conselho: s.conselho'));
  check('estrutura melhorada conta na meta (gancho no reducer)', readFileSync('src/game/reducer.ts', 'utf8').includes('out.structures !== state.structures'));
  check('o dono nunca é demitido (nenhuma ação de demissão no jogo)', !/DEMITIR|FIRE_MANAGER|managerFired|demitirManager/.test(readFileSync('src/game/reducer.ts', 'utf8') + readFileSync('src/clube/conselho.ts', 'utf8') + readFileSync('src/game/types.ts', 'utf8')));
  check('página /clube/conselho na rota e no hub do clube', readFileSync('src/App.tsx', 'utf8').includes('path="/clube/conselho"') && readFileSync('src/pages/ClubHub.tsx', 'utf8').includes('to="/clube/conselho"'));
  void conselhoVazio;
}

// ───────────────────────────────── FASE 4 ─────────────────────────────────
if (roda('4')) {
  fase('4', 'passe e eventos');
  check('passe: 30 níveis de 100 XP', nivelDoPasse(0) === 0 && nivelDoPasse(250) === 2 && nivelDoPasse(99_999) === 30);
  const tg = trilhaGratis();
  check('trilha grátis paga em todo nível, sempre ≤ 100 mil (cabe no resgate)', tg.length === 30 && tg.every((p) => p.exp > 0 && p.exp <= 100_000));
  check('trilha premium só visual (nada de força) e sem compra no código', trilhaPremium().every((p) => !/OVR|força|atribut/i.test(p.descricao)) && !readFileSync('src/pages/PasseEEventos.tsx', 'utf8').includes('SHOP_PURCHASE'));
  check('dias: 03/01/2027 é domingo, 02/01 é sábado, 04/01 não é fim de semana', eDomingo('2027-01-03') && eFimDeSemana('2027-01-02') && !eFimDeSemana('2027-01-04'));
  const rv = rivalDoClube('clube-x');
  check('rival fixo: o mesmo clube tem sempre o mesmo rival', rivalDoClube('clube-x').nome === rv.nome && rv.sigla.length >= 2);

  let s = estadoBase();
  const lastW = (st: typeof s) => ({ ...st, form: [...st.form.slice(1), 'W' as const] });
  const lastL = (st: typeof s) => ({ ...st, form: [...st.form.slice(1), 'L' as const] });
  const s1 = comPartidaNosEventos(lastW(s), 'qualquer', '2027-01-05');
  check('jogar e vencer soma XP no passe da temporada', s1.eventos!.passe.xp === XP.jogo + XP.vitoria && s1.eventos!.passe.temporada === TEMPORADA_ATUAL);
  const velho = { ...s1, eventos: { ...s1.eventos!, passe: { temporada: '2020-01-01', xp: 2_000 } } };
  check('o passe recomeça na temporada nova', comXpDoPasse(velho, 10).eventos!.passe.xp === 10);

  // Clássico.
  const dom = '2027-01-03';
  check('clássico só no domingo e uma vez por domingo', podeJogarClassico(eventosVazio(), dom) && !podeJogarClassico(eventosVazio(), '2027-01-04') && !podeJogarClassico({ ...eventosVazio(), classico: { v: 0, e: 0, d: 0, ultimoDomingo: dom } }, dom));
  const ole0 = s.finance.ole;
  const c1 = comPartidaNosEventos(lastW(s), idDoClassico(dom), dom);
  const c2 = comPartidaNosEventos(lastW(c1), idDoClassico(dom), dom);
  check('vitória no clássico paga o prêmio uma vez e soma no retrospecto', c1.finance.ole === ole0 + premioDoClassico(1) && c1.eventos!.classico.v === 1 && c2.finance.ole === c1.finance.ole && c2.eventos!.classico.v === 1);
  check('clássico dá XP extra no passe', c1.eventos!.passe.xp === XP.jogo + XP.vitoria + XP.classico);
  const cL = comPartidaNosEventos(lastL(s), idDoClassico(dom), dom);
  check('derrota no clássico conta no retrospecto e não paga', cL.eventos!.classico.d === 1 && cL.finance.ole === ole0);

  // Copa de fim de semana.
  let c = copaDaSemana(eventosVazio().copa, '2027-W01');
  let campeao = false;
  for (let i = 0; i < 4; i++) { const r = copaDepois(c, 'W'); c = r.copa; campeao = r.campeao; }
  check('4 vitórias = campeão da copa (troféu)', campeao && c.titulos === 1 && c.rodada === 4);
  const el = copaDepois(copaDaSemana(eventosVazio().copa, 'W'), 'D');
  check('empate ou derrota elimina', el.copa.eliminado && !copaDepois(el.copa, 'W').campeao);
  check('semana nova, copa nova (títulos ficam)', copaDaSemana({ ...c, semana: '2027-W01' }, '2027-W02').rodada === 0 && copaDaSemana({ ...c, semana: '2027-W01' }, '2027-W02').titulos === 1);
  check('adversário mais forte a cada fase', adversarioDaCopa('W', 3, 60).forca > adversarioDaCopa('W', 0, 60).forca);
  let sc = s;
  for (let i = 0; i < 4; i++) sc = comPartidaNosEventos(lastW(sc), idDaCopa('2027-W01', i), '2027-01-02');
  check('copa no reducer: 4 vitórias pagam o prêmio do campeão', sc.eventos!.copa.titulos === 1 && sc.finance.ole - ole0 === PREMIO_DA_COPA);
  const replay = comPartidaNosEventos(lastW(sc), idDaCopa('2027-W01', 3), '2027-01-02');
  check('repetir o jogo da final não paga de novo', replay.eventos!.copa.titulos === 1 && replay.finance.ole === sc.finance.ole);

  // Evento da temporada.
  const evento = eventoDe(TEMPORADA_ATUAL);
  check('a temporada atual tem um evento com janela e 3 marcos', !!evento && evento.marcos.length === 3 && noEvento(evento, '2027-01-10') && !noEvento(evento, '2027-02-10'));
  const f1 = comPartidaNosEventos(lastW(s), 'x', '2027-01-10');
  const f2 = comPartidaNosEventos(lastW(s), 'x', '2027-02-10');
  check('vitória dentro da janela conta pro evento; fora, não', f1.eventos!.festival.vitorias === 1 && f2.eventos!.festival.vitorias === 0);

  // Resgates e persistência.
  const k = chaveDoPasse(TEMPORADA_ATUAL, 1);
  const r1 = gameReducer(s, { type: 'CLAIM_MISSION_REWARD', chave: k, amount: tg[0]!.exp, historySource: 'x' });
  const r2 = gameReducer(r1, { type: 'CLAIM_MISSION_REWARD', chave: k, amount: tg[0]!.exp, historySource: 'x' });
  check('nível do passe resgata uma vez', r1.finance.ole === ole0 + tg[0]!.exp && r2.finance.ole === r1.finance.ole);
  check('resgatar desafio diário dá XP no passe', readFileSync('src/game/reducer.ts', 'utf8').includes("action.type === 'CLAIM_CHALLENGE_REWARD' && next !== state) out = comXpDoPasse(out, XP.desafio)"));
  check('eventos sobrevivem ao save e à nuvem', hidratarEventos(JSON.parse(JSON.stringify(sc.eventos)))?.copa.titulos === 1 && readFileSync('src/supabase/managerGameState.ts', 'utf8').includes('eventos: s.eventos'));
  check('a partida especial usa o rival de verdade (adversário escolhido + partida rápida)', readFileSync('src/pages/PasseEEventos.tsx', 'utf8').includes("type: 'ADMIN_PATCH_NEXT_FIXTURE'") && readFileSync('src/game/reducer.ts', 'utf8').includes('action.adversarioId : undefined) ?? state.nextFixture?.opponent?.id') && readFileSync('src/game/reducer.ts', 'utf8').includes('comPartidaNosEventos(out, adversario,'));
  check('página /eventos na rota, no Perfil e no próximo passo; copa na sala de troféus', readFileSync('src/App.tsx', 'utf8').includes('path="/eventos"') && readFileSync('src/pages/Manager.tsx', 'utf8').includes('to="/eventos"') && readFileSync('src/components/home/useProximoPasso.ts', 'utf8').includes("to: '/eventos'") && readFileSync('src/pages/Ligas.tsx', 'utf8').includes('Copa de fim de semana'));
}

// ───────────────────────────────── FASE 5 ─────────────────────────────────
if (roda('5')) {
  fase('5', 'social e viral');
  const am = amigosDe('eu', [
    { requester_id: 'eu', addressee_id: 'a', status: 'accepted' }, { requester_id: 'b', addressee_id: 'eu', status: 'accepted' },
    { requester_id: 'eu', addressee_id: 'c', status: 'pending' }, { requester_id: 'x', addressee_id: 'y', status: 'accepted' }, { requester_id: 'a', addressee_id: 'eu', status: 'accepted' },
  ]);
  check('liga dos amigos: só amigos aceitos, sem repetir', am.sort().join() === 'a,b');
  const linha = (dono: string, pontos: number, v: number, jogos: number) => ({ dono, pontos, v, jogos, divisao: 'varzea', nivel: 1, sequencia: 0 }) as never;
  const tab = tabelaDosAmigos(['eu', 'a', 'b'], [linha('a', 120, 5, 8), linha('eu', 120, 6, 9)]);
  check('tabela: todos aparecem (quem não jogou com 0), ordenados por pontos e vitórias', tab.map((l) => l.dono).join() === 'eu,a,b' && tab[2]!.pontos === 0 && tab[0]!.posicao === 1);
  check('a rota da liga não devolve o id dos managers (só clube)', readFileSync('server/src/routes/legacyLeague.ts', 'utf8').includes("dono: undefined, voce: l.dono === eu"));
  check('ranking por temporada: campeões das escadas fechadas', readFileSync('server/src/routes/legacyLeague.ts', 'utf8').includes(".not('campeao', 'is', null)"));

  // Marcos e convites.
  const base = estadoBase();
  check('save novo não tem marco pra mostrar', marcoPendente(marcosAlcancados(base), []) === null);
  const juvenil = { ...base, finance: { ...base.finance, expLifetimeEarned: 600_000 }, eventos: { ...eventosVazio(), classico: { v: 2, e: 0, d: 0 } } };
  const ms = marcosAlcancados(juvenil);
  check('subir de cargo e ganhar clássico viram marcos', ms.some((m) => m.id === 'cargo-2') && ms.some((m) => m.id === 'cargo-3') && ms.some((m) => m.id === 'classico-1'));
  const p1 = marcoPendente(ms, []);
  check('mostra o marco mais novo; visto, passa pro próximo', !!p1 && marcoPendente(ms, [p1!.id])?.id !== p1!.id);
  const sv = gameReducer(juvenil, { type: 'MARCAR_MARCO_VISTO', id: 'cargo-2' });
  const sv2 = gameReducer(sv, { type: 'MARCAR_MARCO_VISTO', id: 'cargo-2' });
  check('marco visto fica salvo uma vez', sv.marcosVistos?.join() === 'cargo-2' && sv2 === sv);
  check('marcos vistos sobrevivem ao save e à nuvem', rehydrateGameState(JSON.parse(JSON.stringify(sv)))?.marcosVistos?.join() === 'cargo-2' && readFileSync('src/supabase/managerGameState.ts', 'utf8').includes('marcosVistos: s.marcosVistos'));
  const txt = textoDoConvite(ms[0]!, 'Olé FC', 'https://game.olefoot.ai/register/ABC123');
  check('o texto do convite leva o link de indicação', txt.includes('/register/ABC123') && txt.includes('Olé FC'));
  check('sem código de indicação, o texto sai sem link (não inventa)', !textoDoConvite(ms[0]!, 'Olé FC', '').includes('http'));
  const cartao = readFileSync('src/social/cartao.ts', 'utf8');
  check('o cartão é só arte do jogo: nada de foto nem retrato', !/portrait|foto|photo|selfie|drawImage|<img|new Image/i.test(cartao.replace(/nada de foto do manager nem retrato de jogador/g, '')));
  check('o cartão de marco usa o compartilhar do aparelho (com imagem)', readFileSync('src/social/MarcoCard.tsx', 'utf8').includes('shareImageWithText({ imageUrl: url'));
  check('páginas na rota e atalhos (Perfil, Amigos)', readFileSync('src/App.tsx', 'utf8').includes('path="/manager/liga-dos-amigos"') && readFileSync('src/pages/Manager.tsx', 'utf8').includes('<MarcoCard />') && readFileSync('src/pages/ManagerAmigos.tsx', 'utf8').includes('to="/manager/liga-dos-amigos"'));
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
