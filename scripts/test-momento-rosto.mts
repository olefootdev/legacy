/**
 * O momento no rosto (src/player-lab/digital/momentoRosto.ts): 20 lances, a expressão esperada em cada um,
 * e as marcas (suor, barro, corte) indo para o lado certo. npx tsx scripts/test-momento-rosto.mts
 */
import { camadasDoMomento, expressaoDoMomento, type MomentoDoJogador } from '../src/player-lab/digital/momentoRosto';

const casos: [string, MomentoDoJogador, string][] = [
  ['fez o gol', { minuto: 34, evento: 'gol_meu' }, 'alegria'],
  ['gol do companheiro', { minuto: 60, evento: 'gol_do_time', placar: [2, 1] }, 'alegria'],
  ['sofreu gol no 1º tempo, empatado antes', { minuto: 20, evento: 'gol_sofrido', placar: [0, 1] }, 'raiva'],
  ['sofreu gol cedo, ainda ganhando', { minuto: 25, evento: 'gol_sofrido', placar: [2, 1] }, 'tristeza'],
  ['sofreu gol no fim', { minuto: 88, evento: 'gol_sofrido', placar: [1, 1] }, 'raiva'],
  ['tomou amarelo', { minuto: 50, evento: 'cartao_amarelo' }, 'raiva'],
  ['expulso', { minuto: 70, evento: 'cartao_vermelho' }, 'raiva'],
  ['sofreu falta', { minuto: 15, evento: 'falta_sofrida', confianca: 60 }, 'raiva'],
  ['perdeu gol feito', { minuto: 40, evento: 'chance_perdida' }, 'tristeza'],
  ['goleiro fez defesa', { minuto: 55, evento: 'defesa_dele', goleiro: true }, 'alegria'],
  ['pênalti, confiante', { minuto: 77, evento: 'penalti_cobrar', confianca: 70 }, 'concentrado'],
  ['pênalti, inseguro', { minuto: 77, evento: 'penalti_cobrar', confianca: 35 }, 'nervoso'],
  ['goleiro no pênalti, firme', { minuto: 30, evento: 'penalti_defender', confianca: 60, goleiro: true }, 'concentrado'],
  ['apito final, vitória', { minuto: 94, evento: 'apito_final', placar: [2, 0] }, 'alegria'],
  ['apito final, derrota', { minuto: 94, evento: 'apito_final', placar: [0, 1] }, 'tristeza'],
  ['começo de jogo, inseguro', { minuto: 3, confianca: 38 }, 'nervoso'],
  ['começo de jogo, confiante', { minuto: 3, confianca: 80 }, 'confiante'],
  ['goleando', { minuto: 60, placar: [3, 0] }, 'confiante'],
  ['perdendo no fim', { minuto: 86, placar: [0, 1] }, 'nervoso'],
  ['jogo normal', { minuto: 45, placar: [1, 1], confianca: 55 }, 'concentrado'],
];
let ok = 0;
for (const [nome, m, esperado] of casos) {
  const e = expressaoDoMomento(m);
  const bate = e.expressao === esperado;
  ok += +bate;
  console.log(`${bate ? 'OK ' : 'ERRO'}  ${nome.padEnd(42)} → ${e.expressao} (${e.intensidade.toFixed(2)})${bate ? '' : `   esperado ${esperado}`}`);
}
// marcas: vão para o lado certo
const cedo = camadasDoMomento({ minuto: 5 }), tarde = camadasDoMomento({ minuto: 88, fadiga: 80 });
const seco = camadasDoMomento({ minuto: 70, quedas: 2 }), chuva = camadasDoMomento({ minuto: 70, quedas: 2, clima: 'chuva' });
const marcas = [
  ['suor cresce com o jogo', tarde.suor! > cedo.suor! + 0.4],
  ['barro: chuva suja mais que seco', chuva.barro! > seco.barro! + 0.2],
  ['barro: sem queda e sem chuva = limpo', camadasDoMomento({ minuto: 70 }).barro === 0],
  ['corte só com pancada', camadasDoMomento({ minuto: 70, pancada: true }).corte === 1 && seco.corte === 0],
] as const;
for (const [n, b] of marcas) { console.log(`${b ? 'OK ' : 'ERRO'}  ${n}`); ok += +b; }
const total = casos.length + marcas.length;
console.log(`\n${ok}/${total}`);
if (ok !== total) process.exit(1);
