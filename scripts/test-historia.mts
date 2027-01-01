/** MODO HISTÓRIA (docs/HISTORIA.md): ordem, prêmio único, escolhas, missões, medalhas, save. `npm run test:historia` */
import { existsSync, readFileSync } from 'node:fs';
import { createInitialGameState } from '../src/game/initialState';
import { rehydrateGameState } from '../src/game/persistence';
import { gameReducer } from '../src/game/reducer';
import type { OlefootGameState } from '../src/game/types';
import { createPlayer } from '../src/entities/player';
import { CAPITULOS, FINAIS } from '../src/historia/capitulos';
import { apelidoValido, cardDe, comCapitulos } from '../src/historia/card';
import { protegido } from '../src/elenco/elencoVivo';
import { naoSaiDoClube as naoSaiNoServidor } from '../server/src/routes/squadMarket';
import { naoSaiDoClube } from '../src/onboarding/sorteioFundacao';
import { TIMES, adversarioDoCapitulo, capituloDoAdversario, elencoDoChefe } from '../src/historia/chefes';
import { ESCOLHAS, PREMIO, ajusteDoChefe, hidratarHistoria, juntarHistoria, limparNome, venceuCapitulo } from '../src/historia/historia';
import { CARDS, CHEFES, LUGANO, cardFechado, nivelDoCard, quantosCards } from '../src/album/album';
import { medalhaPorId } from '../src/respeito/medalhas';

let ok = 0, ruim = 0;
const check = (n: string, c: boolean, d: unknown = '') => { if (c) { ok++; console.log('  ✅', n); } else { ruim++; console.log('  ❌', n, d); } };
const attrs = Object.fromEntries(['passe', 'marcacao', 'velocidade', 'drible', 'finalizacao', 'fisico', 'tatico', 'mentalidade', 'confianca', 'fairPlay'].map((k) => [k, 50]));
const base = (): OlefootGameState => {
  const s = createInitialGameState();
  const players = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`p${i}`, createPlayer({ id: `p${i}`, num: i + 1, name: `P${i}`, pos: 'MC', attrs: attrs as never })]));
  return { ...s, players, lineup: Object.fromEntries(Object.keys(players).map((p, i) => [`s${i}`, p])) };
};
const jogo = (s: OlefootGameState, cap: number, h: number, a: number, extra: Record<string, unknown> = {}) => {
  const opponent = adversarioDoCapitulo(cap);
  const m = gameReducer(s, { type: 'ADMIN_PATCH_NEXT_FIXTURE', partial: { opponent, awayName: opponent.name } });
  return gameReducer(m, { type: 'FINALIZE_QUICK_PLAN', homeScore: h, awayScore: a, reading: { good: 0, total: 0 }, homeStats: {}, homeOnPitch: [], agg: { shots: 5, possessionHome: 50, wasLosing: false }, formation: '4-3-3', adversarioId: opponent.id, ...extra } as never);
};
const tem = (s: OlefootGameState, id: string) => !!s.respeito?.medalhas[id];
const pago = (s: OlefootGameState) => (s.finance.expHistory ?? []).filter((e) => /^(História: capítulo|Story: chapter) 1$/.test(e.source)).reduce((x, e) => x + e.amount, 0);

console.log('\n══ catálogo');
check('7 capítulos, 7 times, 7 prêmios', CAPITULOS.length === 7 && TIMES.length === 7 && PREMIO.length === 7);
check('o texto e a regra têm as mesmas escolhas', CAPITULOS.every((c) => c.opcoes.map((o) => o.id).join() === ESCOLHAS[c.n]!.join()) && FINAIS.map((o) => o.id).join() === ESCOLHAS.final!.join());
check('cada capítulo tem medalha que se ganha', CAPITULOS.every((c) => medalhaPorId(c.medalha) && !medalhaPorId(c.medalha)!.emBreve));
check('11 jogadores por chefe, ids próprios e iguais sempre', TIMES.every((_, i) => { const e = elencoDoChefe(i + 1); return e.length === 11 && new Set(e.map((p) => p.id)).size === 11 && JSON.stringify(e) === JSON.stringify(elencoDoChefe(i + 1)); }));
check('id do chefe vai e volta; outros não', capituloDoAdversario('historia-c3') === 3 && capituloDoAdversario('classico-2027-01-03') === null && capituloDoAdversario('historia-c8') === null);
check('a arte não entra no repositório público', readFileSync('.gitignore', 'utf8').includes('public/historia-arte/'));
check('arte presente, ou fora do git', !existsSync('public/historia-arte') || CAPITULOS.every((c) => existsSync(`public/historia-arte/cena-${c.n}.webp`) && existsSync(`public/historia-arte/chefe-${c.n}.webp`)));

console.log('\n══ jogar');
let s = jogo(base(), 2, 5, 0);
check('capítulo fechado não conta', !s.historia?.ultimo && !tem(s, 'dono-do-morro'));
s = jogo(base(), 1, 0, 1);
check('derrota conta tentativa e não vence', s.historia!.tentativas[1] === 1 && !venceuCapitulo(s.historia, 1) && s.historia!.ultimo!.venceu === false);
s = jogo(s, 1, 2, 1);
check('vitória: capítulo, medalha e 20.000 EXP', venceuCapitulo(s.historia, 1) && tem(s, 'dono-do-terrao') && pago(s) === 20_000, pago(s));
check('sofreu gol: missão fica aberta', s.historia!.missoes.length === 0);
s = jogo(s, 1, 1, 0);
check('vencer de novo não paga de novo, mas fecha a missão', pago(s) === 20_000 && s.historia!.missoes.join() === '1' && s.historia!.ultimo!.primeira === false);
const pen = jogo(base(), 1, 1, 1, { shootoutWin: 'home' });
check('empate vencido nos pênaltis vale', venceuCapitulo(pen.historia, 1));
check('perder nos pênaltis não vale', !venceuCapitulo(jogo(base(), 1, 1, 1, { shootoutWin: 'away' }).historia, 1));
check('outra partida com o chefe na agenda não conta (sala)', jogo(base(), 1, 3, 0, { adversarioId: 'sala-ABC' }).historia === undefined);
const saiu = gameReducer(s, { type: 'HISTORIA_SAIR' });
check('sair da história libera a Partida Rápida', saiu.nextFixture.opponent.id === 'placeholder-opponent', saiu.nextFixture.opponent.id);
check('contar o resultado limpa o aviso', gameReducer(s, { type: 'HISTORIA_CONTADA' }).historia!.ultimo === undefined);

console.log('\n══ nome e escolhas');
s = gameReducer(s, { type: 'HISTORIA_NOME', nome: '  Vó Lurdes <b>http://x' });
check('nome limpo, medalha Meu 9', !/[<>:/]/.test(s.historia!.nome9!) && s.historia!.nome9!.length <= 18 && tem(s, 'meu-9'), s.historia!.nome9);
check('acento fica, vazio não vale', limparNome('José Antônio') === 'José Antônio' && gameReducer(s, { type: 'HISTORIA_NOME', nome: '  ' }) === s);
const vida = s.finance.expLifetimeEarned;
let e = gameReducer(s, { type: 'HISTORIA_ESCOLHER', onde: '2', opcao: 'aceitar' });
check('envelope: 30.000 na carteira, zero na carreira', e.finance.ole - s.finance.ole === 30_000 && e.finance.expLifetimeEarned === vida);
check('escolha é uma vez só', gameReducer(e, { type: 'HISTORIA_ESCOLHER', onde: '2', opcao: 'aceitar' }) === e && gameReducer(e, { type: 'HISTORIA_ESCOLHER', onde: '2', opcao: 'recusar' }) === e);
check('capítulo fechado e resposta inventada não valem', gameReducer(s, { type: 'HISTORIA_ESCOLHER', onde: '5', opcao: 'ler' }) === s && gameReducer(s, { type: 'HISTORIA_ESCOLHER', onde: '2', opcao: 'x' }) === s);
check('o dinheiro do Ícaro pesa no capítulo 7', ajusteDoChefe(e.historia, 7) === 2 && ajusteDoChefe(s.historia, 7) === 0);
const todas = (r: number) => { const h = { vencidos: {}, missoes: [], tentativas: {}, escolhas: Object.fromEntries(Object.entries(ESCOLHAS).map(([k, v]) => [k, v[r]!])) }; return CAPITULOS.map((c) => ajusteDoChefe(h, c.n)); };
check('escolha nenhuma mexe mais que 3 pontos', [...todas(0), ...todas(1)].every((x) => Math.abs(x) <= 3), [todas(0), todas(1)]);

console.log('\n══ até o fim');
const como: [number, number, Record<string, unknown>][] = [[1, 0, {}], [2, 1, {}], [2, 1, { agg: { shots: 5, possessionHome: 50, wasLosing: true } }], [3, 0, {}], [1, 0, { formation: '4-4-2' }], [1, 0, { agg: { shots: 5, possessionHome: 60, wasLosing: false } }], [2, 0, {}]];
let f = base();
como.forEach(([a, b, x], i) => { f = jogo(f, i + 1, a, b, x); });
check('7 vitórias e 7 missões', Object.keys(f.historia!.vencidos).length === 7 && f.historia!.missoes.length === 7, f.historia);
check('falta o nome: 9 de Respeito já sai, Meu 9 não', tem(f, '9-de-respeito') && tem(f, 'capa-da-resenha') && !tem(f, 'meu-9'));
const semMissao = [1, 2, 3, 4, 5, 6, 7].reduce((x, n) => jogo(x, n, 1, 1, { shootoutWin: 'home' }), base());
check('vitória nos pênaltis fica marcada e volta do save', semMissao.historia!.vencidos[7]!.pen === true && semMissao.historia!.ultimo!.pen === true && hidratarHistoria(semMissao.historia)!.vencidos[7]!.pen === true && !f.historia!.vencidos[7]!.pen);
check('sem as missões, 9 de Respeito não sai', tem(semMissao, 'dono-da-cidade') && !tem(semMissao, '9-de-respeito'));
f = gameReducer(f, { type: 'HISTORIA_ESCOLHER', onde: 'final', opcao: 'menino' });
check('o final fica guardado', f.historia!.escolhas.final === 'menino');

console.log('\n══ cansaço');
const cansados = (s: OlefootGameState, f: number) => ({ ...s, players: Object.fromEntries(Object.entries(s.players).map(([id, p]) => [id, { ...p, fatigue: f }])), playerHealth: {} }) as OlefootGameState;
const fad = (s: OlefootGameState) => [...Object.keys(s.players).map((id) => s.players[id]!.fatigue), ...Object.values(s.playerHealth ?? {}).map((x) => x.fatigue)];
const XI11 = { homeOnPitch: Array.from({ length: 11 }, (_, i) => `p${i}`) };
const perdeu = jogo(cansados(base(), 30), 1, 0, 2, XI11);
check('perder o capítulo aberto não cansa', Math.max(...fad(perdeu)) <= 30, fad(perdeu));
const ganhou = jogo(cansados(base(), 70), 1, 1, 0, XI11);
check('a primeira vitória descansa o time inteiro', fad(ganhou).every((x) => x === 0), fad(ganhou));
check('jogar de novo um capítulo vencido cansa', Math.max(...fad(jogo(ganhou, 1, 3, 0, XI11))) === 20, fad(jogo(ganhou, 1, 3, 0, XI11)));

console.log('\n══ card');
const pedido = { type: 'HISTORIA_CARD', id: 'card_abc123xyz', rosto: 3, apelido: '  Faísca ', pos: 'ATA' } as const;
const comAta = { ...base(), lineup: { ...base().lineup, ata: 'p9' } } as OlefootGameState;
const k1 = gameReducer(comAta, pedido);
const cd = cardDe(k1.players)!;
check('nasce com ~60, sem contrato que vença, no lugar do titular mais fraco', !!cd && cd.name === 'Faísca' && cd.contractIsLifetime === true && Math.abs(cd.mintOverall! - 62) <= 4 && k1.lineup.ata === cd.id, cd?.mintOverall);
check('um por conta: mudar mexe no mesmo jogador', (() => { const k2 = gameReducer(k1, { ...pedido, id: 'card_outro999', rosto: 5, apelido: 'Beto', pos: 'ZAG' }); const c = cardDe(k2.players)!; return Object.keys(k2.players).length === 12 && c.id === cd.id && c.name === 'Beto' && c.pos === 'ZAG' && c.cardDaHistoria!.rosto === 5 && c.portraitUrl === '/historia-arte/rosto-05.webp'; })());
check('ir e voltar de posição não dá força', JSON.stringify(cardDe(gameReducer(gameReducer(k1, { ...pedido, pos: 'GOL' }), pedido).players)!.attrs) === JSON.stringify(cd.attrs));
const pior = [{ rosto: 0 }, { rosto: 17 }, { rosto: 2.5 }, { apelido: 'x' }, { apelido: 'c4r4lh0' }, { apelido: 'a.com' }, { pos: 'REI' }, { id: 'genesis-1' }];
check('pedido inventado não entra', pior.every((x) => gameReducer(base(), { ...pedido, ...x } as never).players === undefined || !cardDe(gameReducer(base(), { ...pedido, ...x } as never).players)));
check('apelido: acento e nome composto valem, palavrão não', apelidoValido('Zé Carlos Lima') === 'Zé Carlos Lima' && apelidoValido('Vó Lu') === 'Vó Lu' && apelidoValido('puta') === null);
const forte = jogo(jogo(k1, 1, 1, 0), 1, 2, 0);
check('capítulo vencido dá força uma vez só', cardDe(forte.players)!.cardDaHistoria!.capitulos === 1 && cardDe(jogo(k1, 1, 1, 0).players)!.attrs.passe === cd.attrs.passe + 2 && comCapitulos(cardDe(forte.players)!, 1) === cardDe(forte.players));
check('montar depois conta o que já venceu', cardDe(gameReducer(forte, { ...pedido }).players)!.cardDaHistoria!.capitulos === 1 && cardDe(gameReducer(jogo(base(), 1, 1, 0), pedido).players)!.cardDaHistoria!.capitulos === 1);
check('não se vende, não se aposenta, vale a medalha', naoSaiDoClube(cd) && naoSaiNoServidor(cd) && naoSaiNoServidor({ id: 'foto_abc123' }) && !naoSaiNoServidor({ id: 'genesis-1' }) && protegido(cd) && tem(k1, 'meu-craque'));
check('o card volta do save', JSON.stringify(cardDe(rehydrateGameState(JSON.parse(JSON.stringify(k1))).players)!.cardDaHistoria) === JSON.stringify(cd.cardDaHistoria));

console.log('\n══ save');
const volta = rehydrateGameState(JSON.parse(JSON.stringify(f)));
check('recarregar não perde nada', JSON.stringify(volta.historia) === JSON.stringify(hidratarHistoria(f.historia)) && Object.keys(volta.historia!.vencidos).length === 7);
const velha = rehydrateGameState(JSON.parse(JSON.stringify({ ...f, temporada: 'antiga' })));
check('virar a temporada não apaga a história', Object.keys(velha.historia!.vencidos).length === 7 && tem(velha, '9-de-respeito'));
check('save quebrado ou furado não derruba nem pula capítulo', hidratarHistoria('x') === undefined && Object.keys(hidratarHistoria({ vencidos: { 1: { dia: 'a' }, 3: { dia: 'b' } }, missoes: 7, escolhas: null })!.vencidos).join() === '1');
const a1 = hidratarHistoria({ nome9: 'Vó', vencidos: { 1: { dia: '2027-01-01' }, 2: { dia: '2027-01-03' } }, missoes: ['1'], escolhas: { 2: 'recusar' } });
const b1 = hidratarHistoria({ vencidos: { 1: { dia: '2027-01-02' } }, missoes: [], escolhas: { 1: 'joga', 2: 'aceitar' }, tentativas: { 1: 4 } });
const j1 = juntarHistoria(b1, a1)!;
check('dois aparelhos: soma tudo', Object.keys(j1.vencidos).length === 2 && j1.vencidos[1]!.dia === '2027-01-01' && j1.nome9 === 'Vó' && j1.missoes.length === 1 && j1.tentativas[1] === 4 && j1.escolhas[1] === 'joga');

console.log('\n══ álbum de cards');
{
  let s = base();
  check('começa vazio, e virar card que não se tem não faz nada', quantosCards(s.historia) === 0 && gameReducer(s, { type: 'ALBUM_VIRAR', n: 1 }) === s);
  s = jogo(s, 1, 2, 1);
  check('vencer o chefe dá o card de Prata, de costas', nivelDoCard(s.historia, 1) === 1 && cardFechado(s.historia, 1) && nivelDoCard(s.historia, 2) === 0);
  const antes = s;
  s = gameReducer(s, { type: 'ALBUM_VIRAR', n: 1 });
  check('virar vale uma vez e não mexe em EXP nem no elenco', !cardFechado(s.historia, 1) && gameReducer(s, { type: 'ALBUM_VIRAR', n: 1 }) === s && s.finance === antes.finance && s.players === antes.players);
  s = jogo(s, 1, 0, 1);
  check('perder a revanche não tira o card', nivelDoCard(s.historia, 1) === 1 && !cardFechado(s.historia, 1));
  s = jogo(s, 1, 2, 0);
  check('cumprir a missão depois passa para Ouro, e ele volta de costas', nivelDoCard(s.historia, 1) === 2 && cardFechado(s.historia, 1));
  s = gameReducer(s, { type: 'ALBUM_VIRAR', n: 1 });
  check('o save guarda o que já foi virado', rehydrateGameState(JSON.parse(JSON.stringify(s)))?.historia?.cards?.[1] === 2);
  check('save mexido não inventa card', !hidratarHistoria({ cards: { 1: 2, 7: 2 } })?.cards && !hidratarHistoria({ vencidos: { 1: { dia: 'x', gf: 1, gc: 0 } }, cards: { 1: 2, 2: 1 } })?.cards);
  check('dois aparelhos: fica o nível mais alto já virado', juntarHistoria(s.historia, antes.historia)?.cards?.[1] === 2 && juntarHistoria(antes.historia, s.historia)?.cards?.[1] === 2);
  // Embaixador: Prata com o primeiro chefe, Ouro com os sete
  check('Lugano: o primeiro chefe dá Prata, de costas; sem vitória não há card', nivelDoCard(antes.historia, LUGANO) === 1 && cardFechado(antes.historia, LUGANO) && nivelDoCard(base().historia, LUGANO) === 0 && quantosCards(antes.historia) === 2);
  const virado = gameReducer(antes, { type: 'ALBUM_VIRAR', n: LUGANO });
  check('Lugano: virar não mexe em EXP nem no elenco, e o save guarda', virado.finance === antes.finance && virado.players === antes.players && rehydrateGameState(JSON.parse(JSON.stringify(virado)))?.historia?.cards?.[LUGANO] === 1);
  const sete = { ...virado.historia!, vencidos: Object.fromEntries(CHEFES.map((n) => [n, { dia: '2027-01-03', gf: 1, gc: 0 }])) };
  check('Lugano: os sete vencidos passam para Ouro, e ele volta de costas', nivelDoCard(sete, LUGANO) === 3 && cardFechado(sete, LUGANO) && quantosCards(sete) === CARDS.length);
  const tudo = { ...sete, missoes: CHEFES.map(String), cards: { [LUGANO]: 3 as const } };
  check('Lugano: com as sete missões vira Celeste, volta de costas, e o save guarda', nivelDoCard(tudo, LUGANO) === 4 && cardFechado(tudo, LUGANO) && hidratarHistoria(gameReducer({ ...virado, historia: tudo }, { type: 'ALBUM_VIRAR', n: LUGANO }).historia)?.cards?.[LUGANO] === 4);
  check('Lugano: seis missões não bastam, e nenhum chefe passa de Ouro', nivelDoCard({ ...tudo, missoes: ['1', '2', '3', '4', '5', '6'] }, LUGANO) === 3 && CHEFES.every((n) => nivelDoCard(tudo, n) === 2) && !hidratarHistoria({ ...sete, cards: { 8: 4 } })?.cards?.[LUGANO]);
  const quatro = (k: number) => ({ ...sete, vencidos: Object.fromEntries(CHEFES.slice(0, k).map((n) => [n, { dia: '2027-01-03', gf: 1, gc: 0 }])) });
  check('Lugano: o quarto chefe dá a Rara; o terceiro ainda é Prata', nivelDoCard(quatro(3), LUGANO) === 1 && nivelDoCard(quatro(4), LUGANO) === 2 && cardFechado(quatro(4), LUGANO));
  check('Lugano: save mexido não inventa Ouro', !hidratarHistoria({ vencidos: { 1: { dia: 'x', gf: 1, gc: 0 } }, cards: { 8: 2 } })?.cards && !hidratarHistoria({ cards: { 8: 1 } })?.cards);
  check('arte dos cards presente, ou fora do git', !existsSync('public/historia-arte') || [...CHEFES.map((n) => `card-${n}`), ...[1, 2, 3, 4].flatMap((n) => [`card-lugano-${n}`, `cena-lugano-${n}`, `busto-lugano-${n}`, `figurinha-lugano-${n}`, `figurinha-fundo-${n}`])].every((a) => existsSync(`public/historia-arte/${a}.webp`)));
}

console.log(`\n${ok} ok, ${ruim} com problema\n`);
process.exit(ruim ? 1 : 0);
