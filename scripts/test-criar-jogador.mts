/**
 * CREATE YOUR PLAYER (docs/CREATE-YOUR-PLAYER.md) — o que dá pra provar sem câmera nem navegador:
 *  - o reducer cria UM jogador por conta, refazer troca o mesmo, apagar tira do elenco e da escalação;
 *  - força de entrada igual pra todos (OVR ~60), não vai pro mercado, vitalício;
 *  - a partida reconhece o criado (visual3d = meu:<id>) e os Genesis (o 3D deles);
 *  - os 12 cortes montam receita válida, barba e cor caem no lugar;
 *  - o cabelo simplificado cabe no orçamento (lâmina e dread);
 *  - a assinatura de forma: a mesma face girada/escalada dá 0, outra face não.
 * O gerador inteiro (rosto da foto → forma/textura) é provado no navegador: /dev/criar-jogador-teste?id=007 compara com
 * o arquivo do Genesis (diferença média 0,00017 na forma, < 1/255 na textura).
 *
 * Uso: npm run test:criar-jogador
 */
import { gameReducer } from '../src/game/reducer';
import type { OlefootGameState } from '../src/game/types';
import type { PlayerEntity } from '../src/entities/types';
import { overallFromAttributes } from '../src/entities/player';
import { POSICOES_DO_CRIADO, atributosDoCriado, ehIdDeCriado, jogadorCriadoDe, nomeValido, novoIdDeCriado } from '../src/criarJogador/jogador';
import { BARBAS, CORES_DE_CABELO, ESTILOS, corMaisPerto, receitaDoEstilo } from '../src/criarJogador/estilos';
import { simplificarCabelo, type CabeloGerado } from '../src/criarJogador/cabeloLeve';
import { assinatura, distanciaDeForma } from '../src/criarJogador/deteccao';
import { visual3dDe } from '../src/partidaViva/escalacao';

let fail = 0;
const check = (l: string, ok: boolean, d = '') => { console.log(ok ? `  ✅ ${l}` : `  ❌ ${l} ${d}`); if (!ok) fail++; };

const mk = (id: string, num: number): PlayerEntity => ({ id, name: id.toUpperCase(), pos: 'ATA', num, attrs: { passe: 70, marcacao: 70, velocidade: 70, drible: 70, finalizacao: 70, fisico: 70, tatico: 70, mentalidade: 70, confianca: 70, fairPlay: 70 }, fatigue: 0, injuryRisk: 5, outForMatches: 0, evolutionXp: 0 } as unknown as PlayerEntity);
const base = (): OlefootGameState => ({
  club: { id: 'c1', name: 'Ole FC', shortName: 'OLE' },
  finance: { ole: 1000, broCents: 0, expLifetimeEarned: 0, expHistory: [] },
  players: { a: mk('a', 10), b: mk('b', 9) }, playerHealth: {}, lineup: { ATA1: 'a' }, inbox: [], results: [], form: [],
} as unknown as OlefootGameState);

console.log('\n— reducer');
const id1 = novoIdDeCriado();
let s = gameReducer(base(), { type: 'CRIAR_JOGADOR_POR_FOTO', id: id1, nome: 'Teste Silva', pos: 'MC', pe: 'left' });
let c = jogadorCriadoDe(s.players);
check('cria o jogador', !!c && c.id === id1 && c.name === 'Teste Silva' && c.pos === 'MC' && c.strongFoot === 'left');
check('número livre (não repete 9/10)', !!c && c.num !== 9 && c.num !== 10, String(c?.num));
check('não vai pro mercado, vitalício', !!c && !c.listedOnMarket && !!c.contractIsLifetime);
const ovr = c ? overallFromAttributes(c.attrs, c.pos) : 0;
check('força de entrada ~60 (55–66)', ovr >= 55 && ovr <= 66, String(ovr));
s = gameReducer(s, { type: 'CRIAR_JOGADOR_POR_FOTO', id: novoIdDeCriado(), nome: 'Outro Nome', pos: 'ATA', pe: 'right' });
const criados = Object.values(s.players).filter((p) => p.criadoPorFoto);
check('um por conta: refazer troca o mesmo', criados.length === 1 && criados[0]!.id === id1 && criados[0]!.name === 'Outro Nome' && criados[0]!.pos === 'ATA', JSON.stringify(criados.map((p) => [p.id, p.name])));
s = { ...s, lineup: { ...s.lineup, MC1: id1 } };
s = gameReducer(s, { type: 'APAGAR_JOGADOR_POR_FOTO', id: id1 });
check('apagar tira do elenco e da escalação', !s.players[id1] && !Object.values(s.lineup).includes(id1));
const s2 = gameReducer(s, { type: 'APAGAR_JOGADOR_POR_FOTO', id: 'a' });
check('apagar não mexe em jogador comum', !!s2.players.a);

console.log('\n— jogador');
check('ids', ehIdDeCriado(novoIdDeCriado()) && !ehIdDeCriado('genesis-GEN-007') && !ehIdDeCriado('foto_../x'));
check('nomes', nomeValido('João da Silva') && nomeValido("D'Ávila") && !nomeValido('x') && !nomeValido('<script>') && !nomeValido('a'.repeat(30)));
const ovrs = POSICOES_DO_CRIADO.map((p) => overallFromAttributes(atributosDoCriado(p) as PlayerEntity['attrs'], p));
check('toda posição nasce na mesma faixa (±4)', Math.max(...ovrs) - Math.min(...ovrs) <= 8, ovrs.join(','));

console.log('\n— a partida reconhece');
check('criado → meu:<id>', visual3dDe({ ...mk(id1, 1), criadoPorFoto: { em: '' } } as PlayerEntity) === `meu:${id1}`);
check('Genesis do catálogo → o 3D dele', visual3dDe({ ...mk('genesis-GEN-007', 7), genesisCatalogId: 'GEN-007' } as PlayerEntity) === '007');
check('jogador comum → nada (corpo padrão)', visual3dDe(mk('a', 1)) === undefined);

console.log('\n— cortes, barba, cor');
for (const e of ESTILOS) {
  const r = receitaDoEstilo(e.id, 'media');
  if (!Array.isArray(r.linha) || r.linha.length < 3 || (r.tipo !== 'lamina' && r.tipo !== 'dread')) check(`receita ${e.id}`, false, JSON.stringify(r).slice(0, 80));
}
check(`${ESTILOS.length} cortes com receita`, ESTILOS.length === 12);
check('barba entra na receita', receitaDoEstilo('curto', 'cheia').barba === BARBAS.find((b) => b.id === 'cheia')!.barba && receitaDoEstilo('curto', 'sem').barba === 0);
check('cor: preto perto do preto, loiro perto do loiro', corMaisPerto([0.05, 0.04, 0.04]).id === 'preto' && corMaisPerto([0.85, 0.68, 0.42]).id === 'loiro', `${corMaisPerto([0.05, 0.04, 0.04]).id}/${corMaisPerto([0.85, 0.68, 0.42]).id}`);
check('6 cores', CORES_DE_CABELO.length === 6);

console.log('\n— cabelo leve');
const lamina = (fios: number): CabeloGerado => {
  // um fio = 2 triângulos por segmento × 6 segmentos, com 'c' marcando o fio
  const p: number[] = [], n: number[] = [], u: number[] = [], cc: number[] = [], i: number[] = [];
  for (let f = 0; f < fios; f++) {
    const v0 = p.length / 3;
    for (let k = 0; k <= 6; k++) for (const lado of [0, 1]) { p.push(f * 0.001 + lado * 0.002, k * 0.01, 0); n.push(0, 0, 1); u.push(lado, k / 6); cc.push(f, k / 6, 0, 1); }
    for (let k = 0; k < 6; k++) { const a = v0 + k * 2; i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  return { tipo: 'lamina', cor: [0.1, 0.08, 0.07], p, n, u, c: cc, i, faixa: { p: [], n: [], i: [] } };
};
const g = lamina(800), antes = g.i.length / 3;
const leve = await simplificarCabelo(g, 2200);
check(`lâmina ${antes} → ${leve.i.length / 3} tris (≤ ~2.200)`, leve.i.length / 3 <= 2600 && leve.i.length / 3 > 0);

console.log('\n— assinatura de forma');
const pts: [number, number, number][] = Array.from({ length: 468 }, (_, k) => [Math.sin(k * 1.7) * 0.2 + 0.5, Math.cos(k * 2.3) * 0.25 + 0.5, Math.sin(k * 0.9) * 0.05]);
const girar = (q: [number, number, number][], a: number, esc: number, dx: number): [number, number, number][] => q.map(([x, y, z]) => [(x * Math.cos(a) - y * Math.sin(a)) * esc + dx, (x * Math.sin(a) + y * Math.cos(a)) * esc + dx, z * esc]);
const d0 = distanciaDeForma(assinatura(pts), assinatura(girar(pts, 0.2, 1.3, 0.1)));
const outro = pts.map(([x, y, z], k): [number, number, number] => [x + Math.sin(k) * 0.03, y * 1.08, z]);
const d1 = distanciaDeForma(assinatura(pts), assinatura(outro));
check(`mesma face girada/escalada ≈ 0 (${d0.toFixed(4)})`, d0 < 0.002);
check(`outra face > limite (${d1.toFixed(4)})`, d1 > 0.036);

console.log(fail ? `\n❌ ${fail} falha(s)` : '\n✅ Create Your Player: tudo certo');
process.exit(fail ? 1 : 0);
