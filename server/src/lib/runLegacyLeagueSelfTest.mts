/**
 * LEGACY LEAGUE — regras puras. npm run test:legacy-league
 */
import { campeaoDaEscada, diaBRT, divisaoDe, idDaEscada, motivoDoPremio, proximosPremios, fimDaTemporada, linhaDaEscada, montarEscada, montarTabela, pontosDe, seedDaPartida, temporadaAnterior, temporadaDe, veredito, type PartidaDaEscada } from './legacyLeague.js';

let ok = 0, falhas = 0;
function confere(cond: boolean, msg: string) {
  console.log(`  ${cond ? '✅' : '❌'} ${msg}`);
  if (cond) ok++; else falhas++;
}

console.log('\n📅 Temporada = semana ISO (segunda a domingo, UTC)');
confere(temporadaDe(new Date('2026-10-10T12:00:00Z')) === '2026-W41', `sábado 10/10/2026 → ${temporadaDe(new Date('2026-10-10T12:00:00Z'))}`);
confere(temporadaDe(new Date('2026-10-05T00:00:00Z')) === '2026-W41', 'segunda 05/10 00:00 já é a mesma semana');
confere(temporadaDe(new Date('2026-10-04T23:59:59Z')) === '2026-W40', 'domingo 04/10 23:59 é a semana anterior');
confere(temporadaDe(new Date('2027-01-01T12:00:00Z')) === '2026-W53', `virada de ano: 01/01/2027 (sexta) → ${temporadaDe(new Date('2027-01-01T12:00:00Z'))}`);
confere(temporadaDe(new Date('2026-01-01T12:00:00Z')) === '2026-W01', '01/01/2026 (quinta) → 2026-W01');
confere(temporadaAnterior(new Date('2026-10-10T12:00:00Z')) === '2026-W40', 'temporada anterior');
confere(fimDaTemporada(new Date('2026-10-10T12:00:00Z')).toISOString() === '2026-10-11T23:59:59.999Z', 'a temporada termina domingo 23:59:59 UTC');

console.log('\n🏆 Tabela');
confere(pontosDe(2, 1) === 3 && pontosDe(1, 1) === 1 && pontosDe(0, 2) === 0, 'vitória 3, empate 1, derrota 0');
const t = montarTabela([
  { dono: 'a', gols_pro: 2, gols_contra: 0, pontos: 3 }, { dono: 'a', gols_pro: 0, gols_contra: 1, pontos: 0 },
  { dono: 'b', gols_pro: 1, gols_contra: 0, pontos: 3 },
  { dono: 'c', gols_pro: 3, gols_contra: 3, pontos: 1 }, { dono: 'c', gols_pro: 1, gols_contra: 1, pontos: 1 }, { dono: 'c', gols_pro: 1, gols_contra: 1, pontos: 1 },
]);
confere(t.map((l) => l.dono).join('') === 'abc', `ordem: pontos, depois saldo, gols, menos jogos (${t.map((l) => `${l.dono}:${l.pontos}/${l.saldo}`).join(' ')})`);
confere(t[0]!.v === 1 && t[0]!.d === 1 && t[0]!.jogos === 2 && t[2]!.e === 3, 'vitórias, derrotas e jogos contados');

console.log('\n⚖️ Veredito (vale só com custódia válida + filme)');
const adv = '22222222-2222-4222-8222-222222222222', pid = '33333333-3333-4333-8333-333333333333';
const seed = `OLE-RIV-${adv}-1791605189377-LL${pid}`;
confere(seedDaPartida(seed, pid, adv), 'a seed carrega a partida e o adversário');
confere(veredito({ seed: `OLE-RIV-${adv}-1`, partidaId: pid, adversario: adv, sombra: null, filme: null }).status === 'invalida', 'seed de outra partida: inválida');
confere(veredito({ seed, partidaId: pid, adversario: adv, sombra: null, filme: null }).status === 'aguardando', 'sem custódia ainda: aguardando');
confere(veredito({ seed, partidaId: pid, adversario: adv, sombra: { custodia: 'valida', resultado: 'win' }, filme: null }).status === 'aguardando', 'sem filme ainda: aguardando');
const s1 = veredito({ seed, partidaId: pid, adversario: adv, sombra: { custodia: 'suspeita', resultado: 'win' }, filme: { placarCasa: 2, placarFora: 0 } });
confere(s1.status === 'invalida', 'custódia suspeita: inválida (0 pontos)');
const v = veredito({ seed, partidaId: pid, adversario: adv, sombra: { custodia: 'valida', resultado: 'win' }, filme: { placarCasa: 2, placarFora: 1 } });
confere(v.status === 'valida' && v.pontos === 3 && v.gols_pro === 2, 'custódia válida + filme 2×1 + vitória: 3 pontos');
confere(veredito({ seed, partidaId: pid, adversario: adv, sombra: { custodia: 'valida', resultado: 'loss' }, filme: { placarCasa: 3, placarFora: 0 } }).status === 'invalida', 'filme diz vitória, custódia diz derrota: inválida');
// Revisão de 11/12: com o placar conferido pela custódia, o filme tem de bater EXATAMENTE.
const conf = (placar: number[], casa: number, fora: number, resultado = 'loss') =>
  veredito({ seed, partidaId: pid, adversario: adv, sombra: { custodia: 'valida', resultado, placar }, filme: { placarCasa: casa, placarFora: fora } });
confere(conf([0, 2], 0, 0).status === 'invalida', 'derrota de 0×2 enviada como empate 0×0: inválida');
confere(conf([1, 0], 9, 0, 'win').status === 'invalida', 'vitória de 1×0 enviada como 9×0: inválida');
const certo = conf([2, 1], 2, 1, 'win');
confere(certo.status === 'valida' && certo.pontos === 3 && certo.gols_pro === 2, 'filme igual ao placar conferido: vale');
confere(conf([1, 1], 1, 1, 'win').status === 'valida', 'empate que foi aos pênaltis: vale como empate');
const pen = veredito({ seed, partidaId: pid, adversario: adv, sombra: { custodia: 'valida', resultado: 'win' }, filme: { placarCasa: 1, placarFora: 1 } });
confere(pen.status === 'valida' && pen.pontos === 1, 'empate que foi aos pênaltis: vale, 1 ponto');

console.log('\n🪜 A escada (docs/OLEFOOT-ENGAJADO.md)');
confere(diaBRT(Date.parse('2026-12-11T02:59:00Z')) === '2026-12-10', '23:59 de Brasília ainda é o mesmo dia');
confere(diaBRT(Date.parse('2026-12-11T03:00:00Z')) === '2026-12-11', '00:00 de Brasília vira o dia');
// Partida às 15h de Brasília (18h UTC) do dia `d`.
const P = (dono: string, d: string, pontos: 0 | 1 | 3, i = 0): PartidaDaEscada => ({
  dono, gols_pro: pontos === 3 ? 2 : pontos === 1 ? 1 : 0, gols_contra: pontos === 0 ? 1 : pontos === 1 ? 1 : 0, pontos,
  criado_em: new Date(Date.parse(`${d}T18:00:00Z`) + i * 60000).toISOString(),
});
const NOITE = (d: string) => Date.parse(`${d}T23:00:00Z`); // 20h de Brasília

const doze = Array.from({ length: 12 }, (_, i) => P('a', '2026-12-01', 3, i));
const l12 = linhaDaEscada('a', doze, NOITE('2026-12-01'));
confere(l12.pontos === 30 && l12.jogos === 10, `12 vitórias no dia: só 10 somam (${l12.pontos} pts, ${l12.jogos} jogos)`);
confere(l12.hoje.validas === 12 && l12.hoje.restamQuePontuam === 0, 'hoje: 12 jogadas, nenhuma mais soma');
confere(l12.diasAtivos === 1 && l12.perdeSeNaoJogarHoje === 0, '1 dia ativo; já jogou hoje, não perde nada');

const uma = linhaDaEscada('a', [P('a', '2026-12-01', 0)], NOITE('2026-12-01'));
confere(uma.diasAtivos === 1 && uma.pontos === 0, '1 partida (mesmo perdida) já deixa o dia ativo');

// 10 vitórias no dia 1 (30 pts), some 3 dias, volta no dia 5.
const base = Array.from({ length: 10 }, (_, i) => P('b', '2026-12-01', 3, i));
const fora3 = linhaDaEscada('b', base, NOITE('2026-12-04'));
confere(fora3.pontos === 30 - 3 - 6 && fora3.diasFora === 2, `fora 2 dias fechados: −3 −6 (${fora3.pontos} pts, ${fora3.diasFora} dias fora)`);
confere(fora3.perdeSeNaoJogarHoje === 9, `fechar hoje sem jogar custa 9 (${fora3.perdeSeNaoJogarHoje})`);
const volta = linhaDaEscada('b', [...base, P('b', '2026-12-05', 3)], NOITE('2026-12-05'));
confere(volta.pontos === 30 - 3 - 6 - 9 + 3 && volta.diasFora === 0, `voltou no dia 5: −18 e +3 (${volta.pontos})`);
const longe = linhaDaEscada('b', base, NOITE('2026-12-20'));
confere(longe.pontos === 0 && longe.perdidosPorAusencia === 30, 'sumiu de vez: cai a 0, nunca negativo');

const mil = Array.from({ length: 34 }, (_, d) => Array.from({ length: 10 }, (_, i) => P('c', new Date(Date.parse('2026-11-01T00:00:00Z') + d * 86400000).toISOString().slice(0, 10), 3, i))).flat();
const lc = linhaDaEscada('c', mil, NOITE('2026-12-04'));
confere(lc.pontos === 1000 && !!lc.chegouAMetaEm && lc.divisao === 'lenda', `10 vitórias por dia por 34 dias: chega a 1.000, Lenda (${lc.pontos})`);
confere(lc.sequencia === 34, `sequência de 34 dias ativos (${lc.sequencia})`);
confere(divisaoDe(99).atual.id === 'varzea' && divisaoDe(100).atual.id === 'terrao' && divisaoDe(849).atual.id === 'serie_a', 'faixas: 99 Várzea, 100 Terrão, 849 Série A');

// Desempate: mesmos pontos — quem tem mais dias ativos fica na frente.
const maratona = Array.from({ length: 2 }, (_, i) => P('m', '2026-12-03', 3, i));
const constante = [P('k', '2026-12-02', 3), P('k', '2026-12-03', 3)];
const e = montarEscada([...maratona, ...constante], NOITE('2026-12-03'));
confere(e[0]!.dono === 'k', `6 pts em 2 dias passa 6 pts em 1 dia (${e.map((x) => `${x.dono}:${x.pontos}/${x.diasAtivos}d`).join(' ')})`);

console.log('\n💰 Prêmios em EXP (§7)');
const soma = (ps: { exp: number }[]) => ps.reduce((t, x) => t + x.exp, 0);
const tipo = (l: { premios: { tipo: string }[] }, t: string) => l.premios.filter((x) => x.tipo === t).length;
const p1 = linhaDaEscada('a', [P('a', '2026-12-01', 0)], NOITE('2026-12-01'));
confere(p1.premios.length === 1 && p1.premios[0]!.chave === 'dia_ativo:2026-12-01' && p1.premios[0]!.exp === 5_000, 'perdeu a única do dia na Várzea: dia ativo, 5 mil');
confere(tipo(l12, 'dia_ativo') === 1 && tipo(l12, 'dia_cheio') === 1 && soma(l12.premios) === 5_000 + 25_000, `12 no dia: 1 dia ativo + 1 dia cheio (${soma(l12.premios)})`);
const nove = linhaDaEscada('a', Array.from({ length: 9 }, (_, i) => P('a', '2026-12-01', 3, i)), NOITE('2026-12-01'));
confere(tipo(nove, 'dia_cheio') === 0, '9 no dia: sem dia cheio');
confere(tipo(lc, 'campeao') === 1 && tipo(lc, 'subiu') === 5, `até 1.000: sobe 5 vezes e é campeão 1 vez (${lc.premios.filter((x) => x.tipo !== 'dia_ativo' && x.tipo !== 'dia_cheio').map((x) => x.chave).join(' ')})`);
confere(lc.premios.filter((x) => x.tipo === 'sequencia').map((x) => x.chave.split(':')[1]).join(',') === '7,14,30', 'sequências 7, 14 e 30 pagas uma vez cada');
confere(new Set(lc.premios.map((x) => x.chave)).size === lc.premios.length, 'nenhuma chave repetida');
const diaTerrao = lc.premios.find((x) => x.chave === 'dia_ativo:2026-11-05');
confere(diaTerrao?.exp === 10_000, `dia que começa no Terrão (120 pts) paga 5 mil × 2 (${diaTerrao?.exp})`);
// Sobe pro Terrão, cai por ausência, volta a subir: o Terrão paga uma vez só.
const sobe = Array.from({ length: 4 }, (_, d) => Array.from({ length: 10 }, (_, i) => P('s', `2026-12-0${d + 1}`, 3, i))).flat();
const volta2 = [...sobe, ...Array.from({ length: 10 }, (_, i) => P('s', '2026-12-09', 3, i))];
const ls = linhaDaEscada('s', volta2, NOITE('2026-12-09'));
confere(ls.premios.filter((x) => x.chave === 'subiu:terrao').length === 1, `caiu do Terrão e voltou: Terrão pago uma vez (${ls.pontos} pts)`);

const px = proximosPremios(linhaDaEscada('a', [P('a', '2026-12-01', 3)], NOITE('2026-12-01')));
confere(!px.some((x) => x.tipo === 'dia_ativo') && px.find((x) => x.tipo === 'dia_cheio')?.falta === '9 partidas hoje' && px.find((x) => x.tipo === 'sequencia')?.falta === '6 dias' && px.find((x) => x.tipo === 'subiu')?.falta === '97 pontos',
  `próximos depois de 1 vitória: ${px.map((x) => `${x.rotulo} (${x.falta})`).join(' · ')}`);
const pxNada = proximosPremios(linhaDaEscada('z', [], NOITE('2026-12-01')));
confere(pxNada[0]?.tipo === 'dia_ativo' && pxNada[0].exp === 5_000, 'sem jogar hoje: o primeiro próximo é o dia ativo');

console.log('\n🏆 Campeão e escada nova (fundador, 10/12)');
const corrida = montarEscada([...mil, ...Array.from({ length: 10 }, (_, i) => P('a', '2026-12-04', 3, i))], NOITE('2026-12-04'));
confere(campeaoDaEscada(corrida)?.dono === 'c', 'o primeiro a chegar a 1.000 é o campeão');
confere(campeaoDaEscada(montarEscada(doze, NOITE('2026-12-01'))) === null, 'ninguém em 1.000: sem campeão, a escada segue');
confere(idDaEscada(2) === 'E2', 'a próxima escada é E2');
confere(motivoDoPremio('E1', { tipo: 'dia_ativo', chave: 'dia_ativo:2026-12-10' }) === motivoDoPremio('E2', { tipo: 'dia_ativo', chave: 'dia_ativo:2026-12-10' }),
  'dia ativo no dia da virada de escada paga uma vez só');
confere(motivoDoPremio('E1', { tipo: 'subiu', chave: 'subiu:terrao' }) !== motivoDoPremio('E2', { tipo: 'subiu', chave: 'subiu:terrao' }),
  'subir pro Terrão paga de novo na escada nova');

console.log(`\n${falhas ? '🔴' : '🟢'} ${ok} passaram, ${falhas} falharam`);
if (falhas) process.exit(1);
