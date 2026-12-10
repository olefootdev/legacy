/**
 * RÉGUA DO DIRETOR (Etapa 5, docs/match-engine/ROADMAP.md).   npm run estudo:diretor
 *
 * Toca N planos do motor (padrão 50) em cada modo de assistir, pelas MESMAS regras e números do aparelho (importados),
 * com o manager típico, e confere:
 *   - duração dentro do orçamento (±15%): Relâmpago 3 min, Estendido 5 min — a mediana e ≥ 90% das partidas;
 *   - todo gol visto (e todo pênalti);
 *   - pelo menos 1 lance de cada time;
 *   - 0 cortes secos: toda imagem que vem de uma ponte entra pela vinheta;
 *   - Completa: quanto o time-lapse tira (sem orçamento).
 *   - COMANDOS (09/12): 3 comandos por partida (20', 55', 75'); os lances "só com o comando" são metade das nossas
 *     finalizações da janela de 10 minutos (a prova de causa real tem 1–3). Mede quantos comandos chegam à tela com 1+
 *     desses lances (é onde o campo cola o selo "EFEITO DO SEU COMANDO"). SEM_COMANDO=1 = o diretor sem saber deles.
 *
 *   python3 scripts/gerar-planos-estresse.py /tmp/olefoot-diretor.json 50 && npx tsx scripts/estudo-diretor.ts /tmp/olefoot-diretor.json
 */
import { readFileSync } from 'node:fs';
import { comprimirEventos } from '../src/partidaViva/compressao';
import { chaveDoMomento } from '../src/partida3d/momentos3d';
import {
  MODOS_DE_ASSISTIR, ORCAMENTO_MS, custoDeTela, ehDoComando, msDoPreRoll, roteiroDaPartida, type ModoDeAssistir, type MomentoDoComando,
} from '../src/partidaViva/diretor';
import type { JogadaDoPlano, MatchPlan } from '../src/match/quickPlanTypes';
import { arcosDaPartida } from '../src/partidaViva/arco';

const arquivo = process.argv[2] ?? '/tmp/olefoot-diretor.json';
const planos = (JSON.parse(readFileSync(arquivo, 'utf8')) as { plan: MatchPlan }[]).map((x) => x.plan);

interface Medida { cmds: number; cmdsVistos: number; ms: number; golsVistos: boolean; doisTimes: boolean; cortesSecos: number; chances: number; pontes: number; preRollS: number[] }

function tocar(p: MatchPlan, modo: ModoDeAssistir): Medida {
  const jogadas = (p.jogadas ?? []) as JogadaDoPlano[];
  // (o aparelho mostra os lances comprimidos: src/partidaViva/compressao.ts)
  const evs = comprimirEventos(p.events);
  const fin = /^(goal|shot|chance|save|woodwork|penalty)$/;
  const grupos: MomentoDoComando[][] = [20, 55, 75].map((c) => evs
    .filter((e) => e.minute > c && e.minute <= c + 10 && e.actor_side === 'home' && fin.test(e.kind.replace(/_(home|away)$/, '')))
    .filter((e, i) => i % 2 === 0)
    .map((e) => ({ m: e.minute, k: e.kind.replace(/_(home|away)$/, ''), lado: e.actor_side, a: e.actor_id })));
  const r = roteiroDaPartida(evs, jogadas, modo, { beats: (p.analyst_beats ?? []).map((b) => b.minute), momento: p.momentum_curve, doComando: process.env.SEM_COMANDO ? [] : grupos, arcos: process.env.SEM_ARCO ? [] : arcosDaPartida(evs, jogadas, 'home') });
  const comLance = grupos.filter((g) => g.length);
  const cmdsVistos = comLance.filter((g) => evs.some((e) => r.encenados.has(chaveDoMomento(e)) && g.some((x) => ehDoComando(e, x)))).length;
  let pontes = 0, cortesSecos = 0;
  const preRollS: number[] = [];
  for (let m = 1; m <= 90; m++) {
    const tr = r.minutos.get(m);
    const antes = r.minutos.get(m - 1);
    if (tr?.tipo === 'ponte' && antes?.tipo !== 'ponte') pontes++;
    // corte seco = a imagem volta da ponte sem a vinheta (o 46' não: entre os dois está a tela do intervalo e a saída de bola)
    if (m !== 46 && tr && tr.tipo !== 'ponte' && antes?.tipo === 'ponte' && !tr.entrada) cortesSecos++;
    if (tr?.tipo === 'preRoll') preRollS.push(msDoPreRoll(tr) / 1000);
  }
  const vistos = evs.filter((e) => r.encenados.has(chaveDoMomento(e)));
  const chances = vistos.filter((e) => !/^(goal|penalty|red)_/.test(e.kind) && e.kind !== 'injury_home').length;
  const golsVistos = evs.filter((e) => e.kind.startsWith('goal_') || e.kind.startsWith('penalty_')).every((e) => r.encenados.has(chaveDoMomento(e)));
  const doisTimes = vistos.some((e) => e.actor_side === 'home') && vistos.some((e) => e.actor_side === 'away');
  return { cmds: comLance.length, cmdsVistos, ms: custoDeTela(evs, jogadas, r, { momento: p.momentum_curve }), golsVistos, doisTimes, cortesSecos, chances, pontes, preRollS };
}

const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))]!;
const fmt = (ms: number) => { const seg = Math.round(ms / 1000); return `${Math.floor(seg / 60)}min${String(seg % 60).padStart(2, '0')}s`; };
const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

console.log(`\n🎬 RÉGUA DO DIRETOR — ${planos.length} partidas por modo (manager típico, 1×)\n`);
let falhou = false;
const ok = (b: boolean) => (b ? '✓' : '✗');
for (const modo of MODOS_DE_ASSISTIR) {
  const ms = planos.map((p) => tocar(p, modo));
  const ts = ms.map((m) => m.ms);
  console.log(`  ${modo.toUpperCase()}`);
  console.log(`    tela: mediana ${fmt(q(ts, 0.5))} · p10 ${fmt(q(ts, 0.1))} · p90 ${fmt(q(ts, 0.9))} · máx ${fmt(q(ts, 1))}`);
  console.log(`    chances encenadas ${media(ms.map((m) => m.chances)).toFixed(1)} · pontes ${media(ms.map((m) => m.pontes)).toFixed(1)} · pré-roll mediano ${q(ms.flatMap((m) => m.preRollS), 0.5)?.toFixed(1) ?? '-'} s`);
  const gols = ms.every((m) => m.golsVistos);
  const nC = ms.reduce((a, m) => a + m.cmds, 0), vC = ms.reduce((a, m) => a + m.cmdsVistos, 0);
  console.log(`    comandos com lance na tela: ${vC}/${nC} (${(100 * vC / Math.max(1, nC)).toFixed(0)}%)${process.env.SEM_COMANDO ? ' · SEM_COMANDO' : ''}`);
  const dois = ms.filter((m) => m.doisTimes).length;
  const secos = ms.reduce((s, m) => s + m.cortesSecos, 0);
  if (modo !== 'completa') {
    const orc = ORCAMENTO_MS[modo];
    const dentro = ts.filter((x) => Math.abs(x - orc) <= 0.15 * orc).length;
    const medOk = Math.abs(q(ts, 0.5) - orc) <= 0.15 * orc;
    const pctOk = dentro / ts.length >= 0.9;
    console.log(`    ${ok(medOk)} mediana dentro de ${fmt(orc)} ±15% · ${ok(pctOk)} ${(100 * dentro / ts.length).toFixed(0)}% das partidas dentro (meta ≥ 90%)`);
    if (!medOk || !pctOk) falhou = true;
  }
  console.log(`    ${ok(gols)} todo gol e pênalti visto · ${ok(dois === ms.length)} 1+ lance de cada time (${dois}/${ms.length}) · ${ok(secos === 0)} cortes secos: ${secos}`);
  if (!gols || dois !== ms.length || secos) falhou = true;
}
console.log(`\n${falhou ? 'FORA' : 'DENTRO'}\n`);
if (falhou) process.exitCode = 1;
