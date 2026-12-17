/**
 * RÉGUA DA ADRENALINA (30/11) — a câmera de longe muda com o jogo? Toca partidas reais do motor e separa os quadros por
 * tensão: calma (< 25) × perigo (≥ 60). Se zoom, velocidade e inclinação forem parecidos nos dois, falhou.
 *   npm run regua:adrenalina     (SEM=1 → sem a adrenalina; PERTO=1 → os planos antigos)
 * Portão: cabeça ≤ 12 px (tela de 720) · bola no quadro ≥ 99% · zoom do perigo ≥ 1,4× o da calma · tensão separa os lances.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { montarFichas } from '../src/partidaViva/escalacao';
import { Diretor3D, maiorCabeca } from '../src/partida3d/diretor3d';
import { MapaDeTensao } from '../src/partidaViva/tensao';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan } from '../src/match/quickPlanTypes';

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const partidas = (JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Entrada[]).slice(0, Number(process.env.N ?? 12));
const FPS = 30, cam = new THREE.PerspectiveCamera(40, Number(process.env.ASPECTO ?? 1.6), 0.1, 500), v = new THREE.Vector3(), frente = new THREE.Vector3();
interface Q { n: number; fov: number; vel: number; ang: number; rolo: number; zoom: number[] }
const faixa = (): Q => ({ n: 0, fov: 0, vel: 0, ang: 0, rolo: 0, zoom: [] });
const F = { calma: faixa(), meio: faixa(), perigo: faixa() };
let total = 0, fora = 0, cabMax = 0, acima = 0, nMerg = 0;
const cabs: number[] = [], foraDe: Record<string, number> = {}, cabDe: Record<string, number> = {};
const porLance: { ev: number[]; nada: number[] } = { ev: [], nada: [] };
const tensoes: number[] = [];
const ouroEm: Record<number, number> = { 50: 0, 56: 0, 62: 0, 70: 0, 80: 0 }; const seg: Record<string, number> = {}; let aranhas = 0, viradasDeOuro = 0, minutos = 0, trancos = 0, roloMax = 0;
for (const [n, e] of partidas.entries()) {
  const fichas = [...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `C${i}`, pos: p.pos, fadiga: 20 }))), ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `F${i}`, pos: p.pos, fadiga: 20 })))];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true), d = new Diretor3D(), mapa = new MapaDeTensao();
  d.externo = true; d.cardNoGol = true; d.semAdrenalina = process.env.SEM === '1'; d.deLonge = process.env.PERTO !== '1';
  const jogadas = new Map((e.plan.jogadas ?? []).map((j) => [j.m, j] as const));
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  d.reiniciar();
  let ac = 0, antes: THREE.Vector3 | null = null, dirAntes: THREE.Vector3 | null = null, planoAntes = '', tAntes = co.t, ouro = 0, ou: Record<number, number> = {}, golAte = -1, placar: [number, number] = [0, 0];
  for (let m = 1; m <= 90; m++) {
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === m);
    const q0: QuadroAoVivo = { minuto: m, fase: 'playing', placarCasa: placar[0], placarFora: placar[1], momento: 50, lance: null, gol: null, narracao: [], posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null, jogada: jogadas.get(m) ?? null };
    const gol = e.plan.events.find((x) => x.minute === m && x.kind.startsWith('goal_') && x.cadeia?.acoes.length);
    const grande = e.plan.events.some((x) => x.minute === m && (x.kind.startsWith('goal_') || ['chance', 'save', 'woodwork', 'shot'].includes(x.kind)));
    if (gol) { q0.gol = { chave: `g${n}-${m}`, nome: 'x', lado: gol.actor_side, actorId: gol.actor_id, cadeia: gol.cadeia, xg: gol.xg }; placar = gol.actor_side === 'home' ? [placar[0] + 1, placar[1]] : [placar[0], placar[1] + 1]; }
    entregarQuadro(co, q0, []);
    let pico = 0;
    for (let i = 0; i < FPS * (gol ? 9 : 2.8); i++) {
      ac += co.escalaDoTempo() / FPS;
      while (ac >= DT) { co.passo(); ac -= DT; if (co.consumirCongelamento()) { ac = 0; d.golEntrou(co.quadro(0), gol?.actor_id); golAte = co.t + 3.6; } }
      if (golAte > 0 && co.t > golAte) { golAte = -1; d.fimDoGol(); }
      const q = co.quadro(ac / DT), dtj = Math.max(0, co.t - tAntes + 0); tAntes = co.t;
      const T = mapa.atualizar(q, dtj || 1e-9, { minuto: m, placarCasa: placar[0], placarFora: placar[1] });
      d.tensaoDeFora = T;
      d.quadro(q, co.t + ac, 1 / FPS);
      const p = d.pose(q, 1 / FPS);
      pico = Math.max(pico, T); tensoes.push(T);
      for (const k of Object.keys(ouroEm).map(Number)) if (!gol && !q.cobranca && !co.festa && T >= k && co.t - (ou[k] ?? -99) > 14) { ou[k] = co.t; ouroEm[k]!++; }
      if (T >= 80 && co.t - ouro > 12) { ouro = co.t; viradasDeOuro++; }
      if (d.plano === 'mergulho') { nMerg++; antes = null; continue; }
      cam.fov = p.fov; cam.position.copy(p.pos); cam.lookAt(p.olhar); if (p.rolo) cam.rotateZ(p.rolo); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      // (no plano-sequência quem tem que estar no quadro é o autor)
      const alvo = d.plano === 'golSequencia' && gol ? q.jogadores.find((j) => j.f.id === gol.actor_id) : null;
      v.set((alvo?.x ?? q.bola.x) - 52.5, alvo ? 1 : q.bola.h, (alvo?.z ?? q.bola.z) - 34).project(cam);
      total++;
      // (o corte pra torcida é de bola MORTA, depois do chute — a TV faz; não conta)
      if (d.plano !== 'torcida' && (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1)) { fora++; foraDe[d.plano] = (foraDe[d.plano] ?? 0) + 1; }
      const c = maiorCabeca(p, q) * 720; cabMax = Math.max(cabMax, c); cabs.push(c); if (c > 12.05) acima++; cabDe[d.plano] = Math.max(cabDe[d.plano] ?? 0, c);
      seg[d.plano] = (seg[d.plano] ?? 0) + 1 / FPS; if (d.plano === 'aranha' && planoAntes !== 'aranha') aranhas++;
      roloMax = Math.max(roloMax, Math.abs(p.rolo ?? 0));
      cam.getWorldDirection(frente);
      if (antes && planoAntes === d.plano && d.plano === 'transmissao' && !q.festa) {
        const k = T < 25 ? F.calma : T >= 60 ? F.perigo : F.meio;
        k.n++; k.fov += p.fov; k.vel += p.pos.distanceTo(antes) * FPS; k.ang += frente.angleTo(dirAntes!) * 57.3 * FPS; k.rolo += Math.abs(p.rolo ?? 0) * 57.3;
      }
      if (antes && planoAntes === d.plano && p.pos.distanceTo(antes) > 2.5) trancos++;
      antes = p.pos.clone(); dirAntes = frente.clone(); planoAntes = d.plano;
    }
    (grande ? porLance.ev : porLance.nada).push(pico); minutos++;
  }
}
const med = (a: number[], p = 0.5) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)] ?? 0;
const linha = (n: string, q: Q) => console.log(`${n.padEnd(8)} ${String(q.n).padStart(6)} quadros · zoom ${(q.fov / q.n).toFixed(1)}° · câmera ${(q.vel / q.n).toFixed(1)} m/s · giro ${(q.ang / q.n).toFixed(1)} °/s · inclinação ${(q.rolo / q.n).toFixed(2)}°`);
console.log(`${partidas.length} partidas, ${minutos} minutos`);
linha('calma', F.calma); linha('meio', F.meio); linha('perigo', F.perigo);
console.log(`tensão: P10 ${med(tensoes, 0.1).toFixed(0)} · P50 ${med(tensoes).toFixed(0)} · P90 ${med(tensoes, 0.9).toFixed(0)} · pico do minuto com lance grande ${med(porLance.ev).toFixed(0)} × sem ${med(porLance.nada).toFixed(0)} · janelas de ouro ${(viradasDeOuro / partidas.length).toFixed(1)} por partida`);
console.log(`janelas em jogo corrido (sem gol) por partida: ${Object.entries(ouroEm).map(([k, x]) => `≥${k}: ${(x / partidas.length).toFixed(1)}`).join(' · ')}`);
console.log(`cabeça: P50 ${med(cabs).toFixed(1)} · P99 ${med(cabs, 0.99).toFixed(1)} · máx ${cabMax.toFixed(1)} px · acima de 12: ${acima} quadros · por plano ${Object.entries(cabDe).map(([k, x]) => `${k} ${x.toFixed(1)}`).join(', ')}`);
console.log(`bola fora do quadro: ${((100 * fora) / total).toFixed(2)}% · ${JSON.stringify(foraDe)} · saltos da câmera > 2,5 m: ${trancos} · inclinação máx ${(roloMax * 57.3).toFixed(1)}°`);
const tan = (g: number) => Math.tan((g * Math.PI) / 360), zoom = tan(F.calma.fov / F.calma.n) / tan(F.perigo.fov / F.perigo.n);
console.log(`tempo por plano: ${Object.entries(seg).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k} ${((100 * x) / Object.values(seg).reduce((p, y) => p + y, 0)).toFixed(0)}%`).join(' · ')} · câmera aranha ${(aranhas / partidas.length).toFixed(1)} vezes por partida`);
console.log(`zoom do perigo: ${zoom.toFixed(2)}× o da calma`);
const ruim = [acima > 0 && 'cabeça > 12 px', fora / total > 0.01 && 'bola fora > 1%', zoom < 1.4 && 'zoom < 1,4×', med(porLance.ev) - med(porLance.nada) < 15 && 'a tensão não separa os lances'].filter(Boolean);
console.log(ruim.length ? `✗ ${ruim.join(' · ')}` : '✓ a câmera de longe tem pulso');
if (ruim.length) process.exitCode = 1;
