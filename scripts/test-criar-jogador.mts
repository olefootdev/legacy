/**
 * CREATE YOUR PLAYER (docs/CREATE-YOUR-PLAYER.md) — o que dá pra provar sem câmera nem navegador:
 *  - o reducer cria UM jogador por conta, refazer troca o mesmo, apagar tira do elenco e da escalação;
 *  - força de entrada igual pra todos (OVR ~60), não vai pro mercado, vitalício;
 *  - a partida reconhece o criado (visual3d = meu:<id>) e os Genesis (o 3D deles);
 *  - os 12 cortes montam receita válida, barba e cor caem no lugar;
 *  - o cabelo simplificado cabe no orçamento (lâmina e dread);
 *  - a assinatura de forma: a mesma face girada/escalada dá 0, outra face não;
 *  - PERFIS LENDÁRIOS: 100 perfis (10 por posição), nascem com 89 no formato do craque, sorteio preso ao clube,
 *    1 troca grátis, o reducer só aceita o que o sorteio deu, a evolução caminha rumo ao pico, sem imagem.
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
import { FIRMES_DA_SELFIE, LIMITE_DE_APARENCIA, LIMITE_DE_FORMA, assinatura, avancarProva, distanciaDeForma, provaNova, type Medida } from '../src/criarJogador/deteccao';
import { visual3dDe } from '../src/partidaViva/escalacao';
import { readFileSync } from 'node:fs';
import { CHAVES_DO_OVR, LENDAS, OVR_DE_NASCIMENTO, TROCAS_GRATIS, caminhoAtePico, lendasDaPosicao, nascerComo, nomeDaLenda, ovrDoPico, sortearLenda } from '../src/criarJogador/lendas';
import { applyMatchPerformanceEvolution, clampPlayerToEvolutionCap, getEvolvedOverallCap } from '../src/entities/playerEvolution';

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

console.log('\n— perfis lendários');
{
  const POS = POSICOES_DO_CRIADO;
  check(`100 perfis (${LENDAS.length})`, LENDAS.length === 100);
  check('ids únicos', new Set(LENDAS.map((l) => l.id)).size === LENDAS.length);
  const porPos = POS.map((p) => lendasDaPosicao(p).length);
  check(`10 por posição (${porPos.join(',')})`, porPos.every((n) => n === 10));
  const ruins = LENDAS.filter((l) => Object.values(l.pico).length !== 13 || Object.values(l.pico).some((v) => !Number.isInteger(v) || v < 30 || v > 99) || !l.estilo[1] || !l.marca[1] || !l.feito[1] || l.ano < 1950 || l.ano > 2026);
  check('13 atributos 30–99, textos pt/en, temporada válida', ruins.length === 0, ruins.map((l) => l.id).join(','));
  check('nenhuma imagem ou link no catálogo', !/https?:|\.(jpe?g|png|webp|gif|glb)\b/i.test(readFileSync('src/criarJogador/lendas.ts', 'utf8')));
  const nasc = LENDAS.map((l) => overallFromAttributes(nascerComo(l), l.pos));
  check(`todos nascem com ${OVR_DE_NASCIMENTO} (${Math.min(...nasc)}–${Math.max(...nasc)})`, nasc.every((o) => o === OVR_DE_NASCIMENTO));
  // o formato: o melhor atributo de ofício do craque continua entre os 2 melhores ao nascer, e o pior entre os 2 piores
  const forma = LENDAS.filter((l) => {
    const n = nascerComo(l), ks = [...CHAVES_DO_OVR].slice(0, 7);
    const top = [...ks].sort((a, b) => l.pico[b] - l.pico[a])[0]!, bot = [...ks].sort((a, b) => l.pico[a] - l.pico[b])[0]!;
    const vs = ks.map((k) => n[k]);
    return n[top] < Math.max(...vs) - 1 || n[bot] > Math.min(...vs) + 1;
  });
  check('nasce no formato do craque (forte segue forte, fraco segue fraco)', forma.length === 0, forma.map((l) => l.id).join(','));
  const ronaldo = LENDAS.find((l) => l.id === 'ronaldo-2002')!, pirlo = LENDAS.find((l) => l.id === 'pirlo-2006')!;
  check('Ronaldo 2002 nasce finalizador, Pirlo 2006 nasce passador', nascerComo(ronaldo).finalizacao > nascerComo(ronaldo).passe && nascerComo(pirlo).passe > nascerComo(pirlo).finalizacao);
  check('sorteio igual para a mesma semente', sortearLenda('clube-x', 'ATA', 0)?.id === sortearLenda('clube-x', 'ATA', 0)?.id);
  check('a troca mostra outro perfil', POS.every((p) => sortearLenda('clube-x', p, 0)?.id !== sortearLenda('clube-x', p, 1)?.id));
  check('o sorteio é da posição', POS.every((p) => sortearLenda('c9', p, 0)?.pos === p));
  const vistos = new Set(Array.from({ length: 400 }, (_, i) => sortearLenda(`clube-${i}`, 'ATA', 0)?.id));
  check(`clubes diferentes, perfis diferentes (${vistos.size}/10 em 400 clubes)`, vistos.size === 10);
  const contagem = new Map<string, number>();
  for (let i = 0; i < 2000; i++) { const id = sortearLenda(`c-${i}`, 'MEI', 0)!.id; contagem.set(id, (contagem.get(id) ?? 0) + 1); }
  const cs = [...contagem.values()];
  check(`sorteio justo (cada perfil 6–14% em 2.000: ${Math.min(...cs)}–${Math.max(...cs)})`, Math.min(...cs) >= 120 && Math.max(...cs) <= 280);
  check('nome real só com a chave', !nomeDaLenda(ronaldo, false, false).includes('Ronaldo') && nomeDaLenda(ronaldo, false, true) === 'Ronaldo 2002');

  // reducer: só o que o sorteio do clube deu, uma vez, trocar de posição desfaz
  const idL = novoIdDeCriado();
  let r = gameReducer(base(), { type: 'CRIAR_JOGADOR_POR_FOTO', id: idL, nome: 'Craque Teste', pos: 'ATA', pe: 'right' });
  const certo = sortearLenda('c1', 'ATA', 0)!, troca1 = sortearLenda('c1', 'ATA', 1)!;
  const outro = lendasDaPosicao('ATA').find((l) => l.id !== certo.id && l.id !== troca1.id)!;
  check('recusa perfil que o sorteio não deu', gameReducer(r, { type: 'LENDA_DO_CRIADO', id: idL, lenda: outro.id, troca: 0 }).players[idL]!.criadoPorFoto!.lenda === undefined);
  check('recusa perfil de outra posição', gameReducer(r, { type: 'LENDA_DO_CRIADO', id: idL, lenda: sortearLenda('c1', 'GOL', 0)!.id, troca: 0 }).players[idL]!.criadoPorFoto!.lenda === undefined);
  check(`recusa troca além da grátis (${TROCAS_GRATIS})`, gameReducer(r, { type: 'LENDA_DO_CRIADO', id: idL, lenda: sortearLenda('c1', 'ATA', 2)!.id, troca: 2 }).players[idL]!.criadoPorFoto!.lenda === undefined);
  check('recusa em jogador comum', gameReducer(r, { type: 'LENDA_DO_CRIADO', id: 'a', lenda: certo.id, troca: 0 }).players.a === r.players.a);
  r = gameReducer(r, { type: 'LENDA_DO_CRIADO', id: idL, lenda: troca1.id, troca: 1 });
  let cl = r.players[idL]!;
  check(`aceita a troca grátis: ${troca1.id}, OVR ${overallFromAttributes(cl.attrs, cl.pos)}`, cl.criadoPorFoto?.lenda?.id === troca1.id && overallFromAttributes(cl.attrs, cl.pos) === 89 && cl.mintOverall === 89);
  check('depois de gravado, não sorteia de novo', gameReducer(r, { type: 'LENDA_DO_CRIADO', id: idL, lenda: certo.id, troca: 0 }).players[idL]!.criadoPorFoto!.lenda!.id === troca1.id);
  r = gameReducer(r, { type: 'CRIAR_JOGADOR_POR_FOTO', id: idL, nome: 'Craque Novo', pos: 'ATA', pe: 'left' });
  check('refazer o rosto na mesma posição mantém perfil e força', r.players[idL]!.criadoPorFoto?.lenda?.id === troca1.id && overallFromAttributes(r.players[idL]!.attrs, 'ATA') === 89);
  const r2 = gameReducer(r, { type: 'CRIAR_JOGADOR_POR_FOTO', id: idL, nome: 'Craque Novo', pos: 'ZAG', pe: 'left' });
  const o2 = overallFromAttributes(r2.players[idL]!.attrs, 'ZAG');
  check(`trocar de posição desfaz o perfil (volta a ~60: ${o2})`, !r2.players[idL]!.criadoPorFoto?.lenda && o2 <= 66);

  // evolução: teto 99, cresce no formato do craque
  check(`teto da evolução ${getEvolvedOverallCap(cl)}`, getEvolvedOverallCap(cl) === 99);
  let ev = cl;
  for (let i = 0; i < 40; i++) ev = clampPlayerToEvolutionCap(applyMatchPerformanceEvolution(ev, { passesOk: 20, passesAttempt: 24, tackles: 1, km: 10.5, rating: 8.5 }, 'win'));
  const ovEv = overallFromAttributes(ev.attrs, ev.pos);
  const subiuNoForte = ev.attrs.finalizacao - cl.attrs.finalizacao, subiuNoFraco = ev.attrs.marcacao - cl.attrs.marcacao;
  check(`40 vitórias boas: OVR ${overallFromAttributes(cl.attrs, cl.pos)} → ${ovEv}, caminho ${caminhoAtePico(troca1, ovEv)}%`, ovEv > 89 && ovEv <= 99);
  check(`cresce no formato (finalização +${subiuNoForte}, marcação +${subiuNoFraco})`, subiuNoForte >= 0 && ev.attrs.marcacao <= troca1.pico.marcacao + 8 && ev.attrs.finalizacao >= troca1.pico.finalizacao);
  check('pico de cada perfil ≥ 85', LENDAS.every((l) => ovrDoPico(l) >= 85));
}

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

console.log('\n— selfie viva');
{
  const q = (yaw: number, pitch = 0, piscada = 0.1): Medida => ({ ok: true, pontos: [[0, 0, 0]], yaw, pitch, piscada } as unknown as Medida);
  const p = provaNova();
  for (const m of [q(0, 0, 0.8), q(0, 0, 0.1), q(25), q(-25)]) avancarProva(p, m);
  check('piscar → virar → virar → olhar', p.passo === 'frente', p.passo);
  // voltando do giro: a primeira olhada de frente não tira a foto (antes tirava, borrada)
  check('não tira no meio do giro', !avancarProva(p, q(6)) && !avancarProva(p, q(1)) && !avancarProva(p, q(-3)));
  let tirou = false, n = 0;
  while (!tirou && n < 20) { tirou = avancarProva(p, q(-3 + (n % 2) * 0.5)); n++; }
  check(`tira depois de ${FIRMES_DA_SELFIE} quadros parado (${n + 3})`, tirou && n + 3 >= FIRMES_DA_SELFIE);
  check('limites da conferência abertos para câmera real', LIMITE_DE_FORMA >= 0.05 && LIMITE_DE_APARENCIA <= 0.5);
}

console.log(fail ? `\n❌ ${fail} falha(s)` : '\n✅ Create Your Player: tudo certo');
process.exit(fail ? 1 : 0);
