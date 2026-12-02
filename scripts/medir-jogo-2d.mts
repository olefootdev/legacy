/**
 * ESTUDO — o que o campo 2D MOSTRA entre os lances (fundador 24/11: "tem que ter um jogo no 2D").
 * Toca as posses do plano no coreógrafo, com o relógio do modo Lances (ritmo.ts), e conta os passes que
 * aparecem: quantos, de que tamanho, e se a bola chega no pé de quem recebe ou num ponto vazio.
 *
 *   python3 scripts/gerar-planos-estresse.py /tmp/planos.json 40 && npx tsx scripts/medir-jogo-2d.mts /tmp/planos.json
 *   RITMO=fixo → todo minuto com 1,1 s (como era antes de 24/11)
 */
import { readFileSync } from 'node:fs';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { montarFichas } from '../src/partidaViva/escalacao';
import { fatorDoMinuto } from '../src/partidaViva/ritmo';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan } from '../src/match/quickPlanTypes';

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const partidas = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Entrada[];
const fixo = process.env.RITMO === 'fixo';
const N = partidas.length;
let voos = 0, curtos = 0, medios = 0, longos = 0, somaDist = 0, vazio = 0, somaFolga = 0, tabelas = 0, tela = 0, seq3 = 0;
const tam: number[] = [];

for (const [n, e] of partidas.entries()) {
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20 }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20 }))),
  ];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  const jogadas = new Map((e.plan.jogadas ?? []).map((j) => [j.m, j] as const));
  const lances = new Set(e.plan.events.filter((x) => x.cadeia?.acoes.length).map((x) => x.minute));
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  let voo: unknown = null, seguidos = 0, ladoSeq: string | null = null;
  const fitasVistas = new Set<string>();
  for (let minuto = 1; minuto <= 90; minuto++) {
    if (lances.has(minuto)) continue;                      // o lance tem encenação própria: aqui é o jogo ENTRE eles
    const j = jogadas.get(minuto) ?? null;
    if (!j) continue;                                      // plano que começa no intervalo: só os minutos com posse do motor
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === minuto);
    const q: QuadroAoVivo = {
      minuto, fase: 'playing', placarCasa: 0, placarFora: 0, momento: e.plan.momentum_curve[Math.max(0, minuto - 1)] ?? 50,
      lance: null, gol: null, narracao: [],
      posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null,
      jogada: j,
    };
    entregarQuadro(co, q, []);
    const passos = Math.round((1.1 * (fixo ? 1 : fatorDoMinuto(j))) / DT);
    tela += passos * DT;
    for (let i = 0; i < passos; i++) {
      const antes = co.voo;
      co.passo();
      if (co.voo && co.voo !== voo) {
        voo = co.voo;
        const v = co.voo, d = Math.hypot(v.x1 - v.x0, v.z1 - v.z0);
        voos++; somaDist += d; tam.push(d);
        if (d <= 20) curtos++; else if (d <= 32) medios++; else longos++;
      }
      if (antes && !co.voo) {
        // a bola chegou: a que distância do corpo de quem ficou com ela?
        const dono = co.dono;
        const folga = dono ? Math.hypot(antes.x1 - dono.x, antes.z1 - dono.z) : 99;
        somaFolga += Math.min(folga, 30);
        if (folga > 4) vazio++;
        const lado = dono?.f.lado ?? null;
        if (lado && lado === ladoSeq) { seguidos++; if (seguidos === 3) seq3++; } else { seguidos = 1; ladoSeq = lado; }
      }
      for (const ft of co.quadro(1).fitas) {
        const k = `${n}|${minuto}|${ft.texto}`;
        if ((ft.texto === 'TABELA' || ft.texto === 'ONE-TWO') && !fitasVistas.has(k)) { fitasVistas.add(k); tabelas++; }
      }
    }
  }
}
tam.sort((a, b) => a - b);
const pc = (p: number) => tam[Math.floor(tam.length * p)]!.toFixed(0);
console.log(`ritmo ${fixo ? 'fixo (1,1 s por minuto)' : 'pela jogada'} — ${N} partidas, só os minutos sem lance`);
console.log(`  tela desses minutos: ${(tela / N).toFixed(0)} s por partida`);
console.log(`  bolas tocadas na tela: ${(voos / N).toFixed(1)} por partida (${(voos / tela * 60).toFixed(0)} por minuto de tela)`);
console.log(`  tamanho: mediana ${pc(0.5)} m, p90 ${pc(0.9)} m | até 20 m ${(100 * curtos / voos).toFixed(0)}% · 20–32 m ${(100 * medios / voos).toFixed(0)}% · mais de 32 m ${(100 * longos / voos).toFixed(0)}%`);
console.log(`  bola que chega a mais de 4 m de quem fica com ela: ${(100 * vazio / voos).toFixed(0)}% (folga média ${(somaFolga / voos).toFixed(1)} m)`);
console.log(`  sequências de 3 toques seguidos do mesmo time: ${(seq3 / N).toFixed(1)} por partida | tabelas: ${(tabelas / N).toFixed(1)} por partida`);
