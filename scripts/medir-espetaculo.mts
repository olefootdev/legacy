/**
 * RÉGUA DO ESPETÁCULO (pacote C, 30/11) — a festa junta o time? a roubada vira onda?  npm run test:espetaculo
 * ONDA: medido em 30/11 — o campo JÁ manda 9 pra frente na roubada; a "onda de ataque" que eu escrevi baixava pra 7 e saiu.
 */
import { readFileSync } from 'node:fs';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { montarFichas } from '../src/partidaViva/escalacao';
import { MapaDeTensao } from '../src/partidaViva/tensao';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan } from '../src/match/quickPlanTypes';
type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const partidas = (JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Entrada[]).slice(0, Number(process.env.N ?? 20));
const med = (a: number[], p = 0.5) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)] ?? 0;
const perto2: number[] = [], perto4: number[] = [], rivais: number[] = [], emPe: number[] = [], onda: number[] = [], imped: number[] = [];
let nan = 0, viradas = 0, presos = 0;
for (const [n, e] of partidas.entries()) {
  const fichas = [...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `C${i}`, pos: p.pos, fadiga: 20 }))), ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `F${i}`, pos: p.pos, fadiga: 20 })))];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true), mapa = new MapaDeTensao(), jog = new Map((e.plan.jogadas ?? []).map((j) => [j.m, j] as const));
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  for (let m = 1; m <= 90; m++) {
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === m), gol = e.plan.events.find((x) => x.minute === m && x.kind.startsWith('goal_') && x.cadeia?.acoes.length);
    const q0 = { minuto: m, fase: 'playing', placarCasa: 0, placarFora: 0, momento: 50, lance: null, gol: gol ? { chave: `g${n}-${m}`, nome: 'x', lado: gol.actor_side, actorId: gol.actor_id, cadeia: gol.cadeia, xg: gol.xg } : null, narracao: [], posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null, jogada: jog.get(m) ?? null } as QuadroAoVivo;
    entregarQuadro(co, q0, []);
    let festaEm = -1, vEm = -1, lado: 'home' | 'away' = 'home', desde = 99, pico = 0;
    for (let i = 0; i < (gol ? 170 : 28); i++) {
      co.passo(); co.consumirCongelamento();
      const q = co.quadro(1);
      mapa.atualizar(q, DT);
      if (q.jogadores.some((j) => !Number.isFinite(j.x) || !Number.isFinite(j.z))) nan++;
      const a = q.festa ? q.jogadores.find((j) => j.f.id === q.festa!.id)! : null;
      if (a && festaEm < 0) festaEm = co.t;
      if (a) {
        const d = co.t - festaEm, mates = q.jogadores.filter((j) => j.f.lado === a.f.lado && j !== a && j.f.slot !== 'gol');
        const k = mates.filter((j) => Math.hypot(j.x - a.x, j.z - a.z) < 8).length;
        if (Math.abs(d - 2) < DT / 2) perto2.push(k);
        if (Math.abs(d - 4.5) < DT / 2) { perto4.push(k); rivais.push(med(q.jogadores.filter((j) => j.f.lado !== a.f.lado && j.f.slot !== 'gol').map((j) => Math.hypot(j.vx, j.vz)))); let mn = 99; for (const x of mates) for (const y of mates) if (x !== y) mn = Math.min(mn, Math.hypot(x.x - y.x, x.z - y.z)); emPe.push(mn); }
        continue;
      }
      if (mapa.desdeAVirada < desde && mapa.desdeAVirada < 0.15) { vEm = co.t; lado = mapa.lado; pico = 0; viradas++; }
      desde = mapa.desdeAVirada;
      if (vEm > 0 && co.t - vEm < 3.5 && !q.cobranca) {
        const s = lado === 'home' ? 1 : -1;
        pico = Math.max(pico, q.jogadores.filter((j) => j.f.lado === lado && j.f.slot !== 'gol' && s * j.vx > 4.2).length);
      } else if (vEm > 0) { onda.push(pico); vEm = -1; }
      if (mapa.lado && co.dono && !q.cobranca) {
        const s = mapa.lado === 'home' ? 1 : -1, zs = q.jogadores.filter((j) => j.f.lado !== mapa.lado && j.f.slot !== 'gol').map((j) => s * j.x).sort((x, y) => y - x);
        const linha = Math.max(zs[0] ?? 0, s * q.bola.x);
        imped.push(q.jogadores.filter((j) => j.f.lado === mapa.lado && j.f.slot !== 'gol' && s * j.x > linha + 1).length);
      }
    }
    if (gol) { entregarQuadro(co, { ...q0, gol: null } as QuadroAoVivo, []); for (let k = 0; k < 12; k++) co.passo(); if (co.festa || co.corpos.some((c) => c.alvo && c !== co.dono && c.vmax < 2)) presos++; }
  }
}
console.log(`festa (${perto4.length} gols): companheiros a menos de 8 m do autor: 2 s ${med(perto2)} · 4,5 s ${med(perto4)} (P10 ${med(perto4, 0.1)}) · rivais andando a ${med(rivais).toFixed(1)} m/s · dois mais colados na roda ${med(emPe).toFixed(2)} m`);
console.log(`onda: ${viradas} roubadas · correndo pra frente (> 4,2 m/s) nos 3,5 s: mediana ${med(onda)} · P75 ${med(onda, 0.75)} · P90 ${med(onda, 0.9)} · em impedimento, em média ${(imped.reduce((a, b) => a + b, 0) / imped.length).toFixed(2)}`);
console.log(`NaN ${nan} · presos na festa ${presos}`);
const ruim = [med(perto4) < 5 && 'a festa não junta o time', med(rivais) > 2.2 && 'rival correndo na festa', nan && 'NaN', presos && 'presos'].filter(Boolean);
console.log(ruim.length ? `✗ ${ruim.join(' · ')}` : '✓ o espetáculo acontece');
if (ruim.length) process.exitCode = 1;
