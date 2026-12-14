/**
 * CRIAR PARTIDA (14/12, docs/CRIAR-PARTIDA.md) — a prova do duelo entre dois managers.
 *
 *   1. MOTOR: no duelo (`pvp: true`) todo gol do time de fora vem com as opções de ATAQUE e todo pênalti de
 *      fora com a tabela por batedor; fora do duelo, o plano é o mesmo de antes (byte a byte).
 *   2. ESPELHO: a partida vista do convidado tem o MESMO placar trocado, para qualquer escolha; espelhar duas
 *      vezes devolve o plano; todo ponto continua dentro do campo.
 *   3. SALA: entrar (ids repetidos viram outro corpo), pronto, só quem ataca decide o lance dele, a primeira
 *      escolha vale, o batedor do convidado chega no id dele, o placar oficial é a conta da custódia e o W.O.
 *
 *   npx tsx scripts/test-criar-partida.ts            (N=30 partidas)
 *   PYTHON_BIN=…python.exe npx tsx scripts/test-criar-partida.ts
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { contarPartida, escolhaAutomatica, lanceDoEvento, type Escolhas, type LanceDaVerdade } from '../server/src/lib/partida/placar';
import { espelharPlano } from '../server/src/lib/partida/espelho';
import {
  AUSENCIA_WO_MS, DURACAO_MAXIMA_MS, _limparSalas, criarSala, entrarNaSala, fecharSala, limparTime, marcarPronto, registrarEscolha, verPresenca, vistaDaSala,
  type Sala,
} from '../server/src/lib/sala';

const N = Number(process.env.N ?? 30);
const PY = process.env.PYTHON_BIN ?? (process.platform === 'win32' ? 'python' : 'python3');
const MOTOR = path.resolve('server/smartfield/match_simulator.py');

let falhas = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) { falhas++; console.log(`  ✗ ${msg}`); }
  return cond;
};

type Plano = Record<string, unknown> & { events: Record<string, unknown>[] };
function motor(pedido: Record<string, unknown>): Plano {
  const r = spawnSync(PY, [MOTOR], { input: JSON.stringify(pedido), cwd: path.dirname(MOTOR), encoding: 'utf-8', maxBuffer: 64 << 20, env: { ...process.env, PYTHONUTF8: '1' } });
  if (r.status !== 0) throw new Error(`motor: ${r.stderr?.slice(0, 400)}`);
  return JSON.parse(r.stdout) as Plano;
}

// Mesmo gerador de time dos testes do motor (forte o bastante pra ter gols dos dois lados).
const POS: [string, string][] = [['GOL', 'gk'], ['LD', 'def'], ['ZAG', 'def'], ['ZAG', 'def'], ['LE', 'def'], ['VOL', 'mid'], ['MC', 'mid'], ['MEI', 'mid'], ['PE', 'attack'], ['ATA', 'attack'], ['PD', 'attack']];
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}
function time(prefixo: string, ovr: number, seed: string) {
  const r = rng(seed);
  const a = () => Math.max(35, Math.min(95, Math.round(ovr + (r() - 0.5) * 16)));
  return POS.map(([pos, role], i) => ({
    id: `${prefixo}${i}`, name: `${prefixo.toUpperCase()} ${i}`, pos, role,
    finalizacao: a(), passe: a(), marcacao: a(), velocidade: a(), fisico: a(), confianca: a(), drible: a(), tatico: a(), mentalidade: a(), fatigue: 10,
  }));
}
function pedido(i: number, pvp: boolean) {
  return {
    seed: `duelo-teste-${i}`, mode: 'full', home_short: 'CAS', away_short: 'VIS', ...(pvp ? { pvp: true, tecnico_fora: false, aprende: false } : {}),
    home_team: { strength: 74, intensity: 'balanced', lineup: time('h', 74, `h${i}`) },
    away_team: { strength: 74, lineup: time('a', 74, `a${i}`) },
  };
}
const lancesDo = (p: Plano): LanceDaVerdade[] => p.events.map(lanceDoEvento).filter((l): l is LanceDaVerdade => !!l);

/** Escolhas ao acaso pra todos os lances decididos (gol e pênalti, dos dois lados). */
function escolhasAoAcaso(lances: LanceDaVerdade[], r: () => number): Escolhas {
  const e: Escolhas = { decisivos: {}, penaltis: {} };
  for (const l of lances) {
    if (l.k === 'goal' && l.decisivo) { const o = Object.keys(l.decisivo.opcoes); e.decisivos[String(l.m)] = o[Math.floor(r() * o.length)]!; }
    if (l.k === 'penalty' && l.penalti?.por_batedor) { const o = Object.keys(l.penalti.por_batedor); e.penaltis[String(l.m)] = o[Math.floor(r() * o.length)]!; }
  }
  return e;
}

function parteMotor() {
  console.log('1. MOTOR — duelo × partida normal');
  let golsFora = 0, golsForaAtaque = 0, pensFora = 0, pensForaTabela = 0, normalIgual = 0;
  const planos: Plano[] = [];
  for (let i = 0; i < N; i++) {
    const duelo = motor(pedido(i, true));
    planos.push(duelo);
    for (const e of duelo.events) {
      if (e.kind === 'goal_away') { golsFora++; if ((e.decisivo as { intent?: string } | undefined)?.intent === 'attack') golsForaAtaque++; }
      if (e.kind === 'penalty_away') { pensFora++; if ((e.penalti as { por_batedor?: object } | undefined)?.por_batedor) pensForaTabela++; }
    }
    // Fora do duelo nada muda: o mesmo pedido sem `pvp` duas vezes dá o mesmo plano, e nenhum gol de fora é de ataque.
    if (i < 6) {
      const a = motor(pedido(i, false)), b = motor(pedido(i, false));
      const limpo = (p: Plano) => JSON.stringify({ ...p, generated_at_ms: 0, duration_ms: 0 });
      const semAtaqueFora = a.events.every((e) => e.kind !== 'goal_away' || (e.decisivo as { intent?: string } | undefined)?.intent === 'defend');
      const semTabelaFora = a.events.every((e) => e.kind !== 'penalty_away' || !(e.penalti as { por_batedor?: object } | undefined)?.por_batedor);
      if (limpo(a) === limpo(b) && semAtaqueFora && semTabelaFora) normalIgual++;
    }
  }
  ok(golsFora > 0 && golsForaAtaque === golsFora, `gols de fora com opções de ataque: ${golsForaAtaque}/${golsFora}`);
  ok(pensForaTabela === pensFora, `pênaltis de fora com tabela por batedor: ${pensForaTabela}/${pensFora}`);
  ok(normalIgual === Math.min(N, 6), `partida normal intocada: ${normalIgual}/${Math.min(N, 6)}`);
  console.log(`   ${golsForaAtaque}/${golsFora} gols de fora decididos por quem ataca · ${pensForaTabela}/${pensFora} pênaltis de fora com batedor · ${normalIgual} partidas normais iguais`);
  return planos;
}

function parteEspelho(planos: Plano[]) {
  console.log('2. ESPELHO — a partida do convidado');
  const r = rng('espelho');
  let placarOk = 0, voltaOk = 0, dentro = 0, contas = 0;
  for (const p of planos) {
    const lances = lancesDo(p);
    const m = espelharPlano(p);
    const lancesM = lancesDo(m);
    for (let k = 0; k < 8; k++) {
      const e = escolhasAoAcaso(lances, r);
      const a = contarPartida(lances, e).placar, b = contarPartida(lancesM, e).placar;
      contas++;
      if (a[0] === b[1] && a[1] === b[0]) placarOk++;
    }
    // Sem escolha nenhuma (prazo vencido dos dois lados) também.
    const a0 = contarPartida(lances, { decisivos: {}, penaltis: {} }).placar, b0 = contarPartida(lancesM, { decisivos: {}, penaltis: {} }).placar;
    contas++;
    if (a0[0] === b0[1] && a0[1] === b0[0]) placarOk++;
    const volta = espelharPlano(m);
    if (JSON.stringify(volta) === JSON.stringify(p)) voltaOk++;
    const pts: { x: number; z: number }[] = [];
    for (const j of (m.jogadas as { acoes: { x: number; z: number }[] }[] | undefined) ?? []) pts.push(...j.acoes);
    for (const ev of m.events) { const c = ev.cadeia as { acoes?: { x: number; z: number }[] } | undefined; if (c?.acoes) pts.push(...c.acoes); }
    if (pts.every((q) => q.x >= 0 && q.x <= 105 && q.z >= 0 && q.z <= 68)) dentro++;
  }
  ok(placarOk === contas, `placar espelhado = placar trocado: ${placarOk}/${contas}`);
  ok(voltaOk === planos.length, `espelhar duas vezes devolve o plano: ${voltaOk}/${planos.length}`);
  ok(dentro === planos.length, `todo ponto dentro do campo: ${dentro}/${planos.length}`);
  console.log(`   ${placarOk}/${contas} contas iguais · ${voltaOk}/${planos.length} voltas exatas · ${dentro}/${planos.length} campos dentro`);
}

async function parteSala(planos: Plano[]) {
  console.log('3. SALA — entrar, pronto, escolhas, fim, W.O.');
  _limparSalas();
  const casa = limparTime({ nome: 'Casa FC', short: 'CAS', strength: 74, lineup: time('g', 74, 'c'), banco: [] }, 'home')!;
  // O convidado tem 3 jogadores com o MESMO id do dono (o mesmo Genesis).
  const foraLineup = time('v', 74, 'f').map((p, i) => (i < 3 ? { ...p, id: `g${i}` } : p));
  const fora = limparTime({ nome: 'Visita EC', short: 'VIS', strength: 74, lineup: foraLineup, banco: [] }, 'away')!;
  ok(!!casa && !!fora, 'os dois times limpos');
  ok(limparTime({ lineup: time('x', 70, 'x').slice(0, 5) }, 'home') === null, 'time com menos de 7 é recusado');

  const sala: Sala = criarSala(casa, 'Vem perder de novo.', 'dono-1');
  ok(sala.codigo.length === 5 && sala.fase === 'esperando', 'sala criada esperando o rival');
  ok('recusa' in (await marcarPronto(sala, 'home', async () => null)), 'pronto sem rival é recusado');
  ok('recusa' in entrarNaSala(sala, fora, 'dono-1'), 'não joga contra si mesmo');
  const ent = entrarNaSala(sala, fora, 'dono-2');
  ok('chave' in ent && sala.fase === 'pronta', 'o convidado entra');
  ok('recusa' in entrarNaSala(sala, fora, 'dono-3'), 'terceiro não entra');
  const idsFora = sala.fora!.time.lineup.map((p) => String(p.id));
  ok(idsFora.filter((id) => id.endsWith('~2')).length === 3, 'ids repetidos viram outro corpo no plano');

  // O plano do duelo vem do motor de verdade, com o pedido que a sala monta.
  let pedidos = 0;
  const gerar = async (ped: Record<string, unknown>) => { pedidos++; return motor(ped) as Record<string, unknown>; };
  const r1 = await marcarPronto(sala, 'home', gerar);
  ok(!('recusa' in r1) && sala.fase === 'pronta' && pedidos === 0, 'um pronto só não começa');
  await marcarPronto(sala, 'away', gerar);
  ok(sala.fase === 'jogando' && pedidos === 1 && !!sala.plano && !!sala.inicioEm, 'os dois prontos: um plano só, apito marcado');
  await marcarPronto(sala, 'away', gerar);
  ok(pedidos === 1, 'pronto repetido não pede outro plano');

  const vCasa = vistaDaSala(sala, 'home'), vFora = vistaDaSala(sala, 'away');
  ok(vCasa.plano === sala.plano && !!vFora.plano && vFora.plano !== sala.plano, 'o convidado recebe o plano espelhado');
  const meusIdsNaVisao = (vFora.meuElenco?.lineup ?? []).map((p) => String(p.id));
  ok(meusIdsNaVisao.slice(0, 3).join() === 'g0,g1,g2', 'na visão do convidado, os jogadores dele têm o id de verdade');
  ok((vFora.elencoRival?.lineup ?? []).slice(0, 3).every((p) => String(p.id).endsWith('~2')), '…e os repetidos do dono é que mudam');
  const golsVisaoFora = ((vFora.plano as Plano).events).filter((e) => e.kind === 'goal_home').length;
  const golsForaCanon = (sala.plano!.events as Record<string, unknown>[]).filter((e) => e.kind === 'goal_away').length;
  ok(golsVisaoFora === golsForaCanon, 'os gols do convidado viram "da casa" na visão dele');

  // Escolhas: só quem ataca decide; a primeira vale; o batedor do convidado é traduzido.
  const lances = sala.lances;
  const gCasa = lances.find((l) => l.k === 'goal' && l.lado === 'home' && l.decisivo);
  const gFora = lances.find((l) => l.k === 'goal' && l.lado === 'away' && l.decisivo);
  if (gCasa) {
    const o = Object.keys(gCasa.decisivo!.opcoes);
    ok('recusa' in registrarEscolha(sala, 'away', 'decisivo', gCasa.m, o[0]), 'o rival não decide o lance do dono');
    ok('escolhas' in registrarEscolha(sala, 'home', 'decisivo', gCasa.m, o[0]), 'o dono decide o lance dele');
    ok('escolhas' in registrarEscolha(sala, 'home', 'decisivo', gCasa.m, o[0]), 'repetir a mesma escolha é ok');
    ok('recusa' in registrarEscolha(sala, 'home', 'decisivo', gCasa.m, o[1]), 'mudar a escolha não vale');
    ok('recusa' in registrarEscolha(sala, 'home', 'decisivo', gCasa.m, 'voar'), 'opção que não existe é recusada');
  }
  if (gFora) {
    const o = Object.keys(gFora.decisivo!.opcoes);
    ok(o.includes('chutar'), 'o lance do convidado tem as opções de ataque');
    ok('escolhas' in registrarEscolha(sala, 'away', 'decisivo', gFora.m, o[2]), 'o convidado decide o lance dele');
  }
  const pFora = lances.find((l) => l.k === 'penalty' && l.lado === 'away' && l.penalti?.por_batedor);
  if (pFora) {
    // Na visão dele, o batedor `g0` é dele; no plano, é `g0~2`.
    const naVisao = Object.keys(pFora.penalti!.por_batedor!).map((id) => (id.endsWith('~2') ? id.slice(0, -2) : id))[0]!;
    const r = registrarEscolha(sala, 'away', 'penalti', pFora.m, naVisao);
    ok('escolhas' in r && Object.values(sala.escolhas.penaltis).some((v) => v in pFora.penalti!.por_batedor!), 'o batedor do convidado chega no id do plano');
  }

  // Fim: a conta oficial; o convidado vê o placar trocado.
  const fim = fecharSala(sala);
  const conta = contarPartida(lances, sala.escolhas).placar;
  ok(!('recusa' in fim) && sala.resultado!.placar.join() === conta.join(), `placar oficial = a conta (${conta.join('×')})`);
  const pf = vistaDaSala(sala, 'away').resultado!.placar;
  ok(pf[0] === conta[1] && pf[1] === conta[0], 'o convidado vê o placar do lado dele');
  // A automática dos lances sem resposta é a mesma do jogo solo.
  if (gFora) ok(sala.escolhas.decisivos[String(gFora.m)] !== undefined || !!escolhaAutomatica(gFora.decisivo!), 'lance sem resposta = escolha automática');

  // W.O. só no apito (a regra da Liga ao vivo): quem não estava no apito toma 3 × 0; quem cai depois não.
  const montar = (vistoCasa: number, vistoFora: number) => {
    const s = criarSala(casa, null, null, 1_000);
    entrarNaSala(s, fora, null, 1_000);
    s.fase = 'jogando'; s.inicioEm = 200_000; s.plano = planos[0]!; s.lances = lancesDo(planos[0]!);
    s.casa.vistoEm = vistoCasa; s.fora!.vistoEm = vistoFora;
    return s;
  };
  const s2 = montar(199_000, 199_000 - AUSENCIA_WO_MS - 5_000);
  verPresenca(s2, null, 150_000);
  ok(s2.fase === 'jogando', 'antes do apito ninguém toma W.O.');
  verPresenca(s2, 'home', 201_000);
  ok(s2.fase === 'fim' && s2.resultado?.wo === 'away' && s2.resultado.placar.join() === '3,0', 'o convidado não estava no apito: W.O. 3 × 0 pro dono');
  ok(vistaDaSala(s2, 'away').resultado?.wo === 'eu', 'quem tomou o W.O. fica sabendo');
  const s3 = montar(199_000, 199_000);
  verPresenca(s3, 'home', 201_000);
  verPresenca(s3, 'home', 200_000 + 10 * 60_000);
  ok(s3.fase === 'jogando', 'o convidado caiu com a bola rolando: sem W.O., a partida segue');
  verPresenca(s3, 'home', 200_000 + DURACAO_MAXIMA_MS + 1_000);
  const c3 = contarPartida(s3.lances, s3.escolhas).placar;
  ok(s3.fase === 'fim' && s3.resultado?.wo === null && s3.resultado.placar.join() === c3.join(), `ninguém fechou: o servidor fecha sozinho com a conta (${c3.join('×')})`);
}

async function main() {
  const planos = parteMotor();
  parteEspelho(planos);
  await parteSala(planos);
  console.log(falhas ? `\n✗ ${falhas} falha(s)` : '\n✓ CRIAR PARTIDA: tudo certo');
  process.exit(falhas ? 1 : 0);
}
void main();
