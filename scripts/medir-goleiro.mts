/**
 * RÉGUA DO GOLEIRO (fundador 06/12): "ao chutar no gol, o goleiro parece burro, tomou um gol que passou no corpo dele".
 *
 * Toca os gols de partidas reais do motor no coreógrafo e no ANIMADOR DE VERDADE (Mixamo3D, sem tela), como o
 * regua:corpo-3d. No voo do chute que vira gol, mede a menor folga entre a bola e o corpo do goleiro que sofre o gol
 * (cápsulas: tronco, cabeça, braços, pernas). Folga < 0 = a bola ATRAVESSOU o corpo dele.
 *
 *   G1 gols em que a bola atravessa o goleiro (%)          meta 0
 *   G2 gols em que a bola raspa (folga < 15 cm) (%)        só pra ver
 *   G3 o gesto do goleiro nos gols (pega/bloqueio/voo/erra/nenhum)
 *
 *   python scripts/gerar-planos-estresse.py planos.json 60 && npx tsx scripts/medir-goleiro.mts planos.json
 *   VER=1 lista cada gol furado. SEM_CORRECAO=1 desliga a correção do goleiro (antes × depois).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { montarFichas } from '../src/partidaViva/escalacao';
import { Diretor3D } from '../src/partida3d/diretor3d';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan } from '../src/match/quickPlanTypes';

const fetchOriginal = globalThis.fetch;
globalThis.fetch = (async (u: RequestInfo | URL, init?: RequestInit) => {
  const s = u instanceof Request ? u.url : String(u);
  if (s.startsWith('http://local/')) return new Response(readFileSync(join('public', s.slice('http://local/'.length))));
  return fetchOriginal(u, init);
}) as typeof fetch;
(globalThis as unknown as { ProgressEvent: unknown }).ProgressEvent ??= class { constructor(public type: string, o: object) { Object.assign(this, o); } };
const { Mixamo3D } = await import('../src/partida3d/mixamo3d');

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const partidas = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Entrada[];
const FPS = 30;
const C = 105, L = 68;
const scene = new THREE.Scene();
const mix = new Mixamo3D(scene, { home: { camisa: '#e9e4d8', calcao: '#c8102e' }, away: { camisa: '#1f4fbf', calcao: '#ffffff' } }, 10, false);
await mix.carregar('http://local/partida3d/jogador.glb');
mix.medindo = true;
if (process.env.SEM_CORRECAO) mix.semGoleiroBatido = true;
interface CorpoVisto { dono: string | null; boneco: THREE.Object3D; golpeNome: string | null }
const corpos = (mix as unknown as { corpos: CorpoVisto[] }).corpos;

// O corpo em cápsulas (osso a osso, com o raio da carne): é o que a bola não pode atravessar.
const CAPSULAS: [string, string, number][] = [
  ['Hips', 'Spine2', 0.16], ['Spine2', 'Neck', 0.15], ['Neck', 'Head', 0.09], ['Head', 'HeadTop_End', 0.11],
  ['LeftArm', 'LeftForeArm', 0.06], ['LeftForeArm', 'LeftHand', 0.05], ['RightArm', 'RightForeArm', 0.06], ['RightForeArm', 'RightHand', 0.05],
  ['LeftUpLeg', 'LeftLeg', 0.08], ['LeftLeg', 'LeftFoot', 0.06], ['RightUpLeg', 'RightLeg', 0.08], ['RightLeg', 'RightFoot', 0.06],
];
const ossosDe = new Map<CorpoVisto, Record<string, THREE.Object3D>>();
for (const c of corpos) {
  const o: Record<string, THREE.Object3D> = {};
  c.boneco.traverse((b) => { const m = /(?:mixamorig\d*:?|_)?([A-Za-z_]+)$/.exec(b.name); const n = m?.[1]; if (n && CAPSULAS.some(([a, z]) => a === n || z === n) && !o[n]) o[n] = b; });
  ossosDe.set(c, o);
}
const RAIO_BOLA = 0.11;
const pa = new THREE.Vector3(), pb = new THREE.Vector3(), ab = new THREE.Vector3(), ap = new THREE.Vector3();
/** Folga entre a bola (centro p) e o corpo: < 0 = dentro. Também diz qual parte chegou mais perto. */
function folga(c: CorpoVisto, p: THREE.Vector3): { d: number; parte: string } {
  const o = ossosDe.get(c)!;
  let melhor = { d: Infinity, parte: '' };
  for (const [a, z, r] of CAPSULAS) {
    if (!o[a] || !o[z]) continue;
    o[a].getWorldPosition(pa); o[z].getWorldPosition(pb);
    ab.subVectors(pb, pa); ap.subVectors(p, pa);
    const t = THREE.MathUtils.clamp(ap.dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
    const d = pa.addScaledVector(ab, t).distanceTo(p) - r - RAIO_BOLA;
    if (d < melhor.d) melhor = { d, parte: a };
  }
  return melhor;
}

const resultados: { folga: number; parte: string; gesto: string; h: number; lateral: number; dist: number; tag: string }[] = [];
let semCorpo = 0, golsVistos = 0;

for (const [n, e] of partidas.entries()) {
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20 }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20 }))),
  ];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  co.preparoDoCorpo = true;
  if (process.env.SEM_CORRECAO) co.semGoleiroBatido = true;
  const d = new Diretor3D();
  d.externo = true;
  const jogadas = new Map((e.plan.jogadas ?? []).map((j) => [j.m, j] as const));
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  let segundo = false;
  const quadro = (minuto: number, extra: Partial<QuadroAoVivo>): QuadroAoVivo => {
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === minuto);
    return {
      minuto, fase: 'playing', placarCasa: 0, placarFora: 0, momento: e.plan.momentum_curve[Math.max(0, minuto - 1)] ?? 50,
      lance: null, gol: null, narracao: [],
      posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null,
      jogada: jogadas.get(minuto) ?? null, ...extra,
    };
  };
  for (const ev of e.plan.events) {
    if (!ev.kind.startsWith('goal_') || !ev.cadeia?.acoes.length) continue;
    const ladoGoleiro = ev.actor_side === 'home' ? 'away' : 'home';
    const goleiro = fichas.find((f) => f.lado === ladoGoleiro && f.slot === 'gol');
    const avista = { chave: `av-${n}-${ev.minute}`, lado: ev.actor_side, cadeia: ev.cadeia, gol: true, autorId: ev.actor_id };
    const pre: QuadroAoVivo[] = [];
    if (ev.minute - 1 >= 46 && !segundo) { segundo = true; pre.push(quadro(46, {})); }
    if (ev.minute > 1) pre.push(quadro(ev.minute - 1, { aVista: { ...avista, cedo: true } }));
    let acumulado = 0;
    let medir = false;
    let pior: (typeof resultados)[number] | null = null;
    const gestosVistos = new Set<string>();
    const mergAntes = mix.mergulhoVisto.length; let viuEntra = false;
    const umQuadro = () => {
      acumulado += (1 / FPS) * co.escalaDoTempo();
      let entrou = false;
      while (acumulado >= DT) { co.passo(); acumulado -= DT; if (co.consumirCongelamento()) { entrou = true; acumulado = 0; break; } }
      const q = co.quadro(acumulado / DT);
      d.quadro(q, co.t, 1 / FPS);
      mix.atualizar(q, (1 / FPS) * co.escalaDoTempo(), d.emFoco);
      scene.updateMatrixWorld(true);
      const voo = (co as unknown as { voo: { chute?: boolean } | null }).voo;
      if (medir && q.chuteEntra) viuEntra = true;
      if (medir && goleiro) {
        const ck = corpos.find((k) => k.dono === goleiro.id);
        if (ck?.golpeNome) gestosVistos.add(ck.golpeNome);
      }
      if (medir && voo?.chute && goleiro) {
        const c = corpos.find((k) => k.dono === goleiro.id);
        const gj = q.jogadores.find((j) => j.f.id === goleiro.id);
        if (c && gj) {
          const p = new THREE.Vector3(q.bola.x - C / 2, q.bola.h + RAIO_BOLA, q.bola.z - L / 2);
          // só perto do goleiro (2 m na profundidade): é a passagem da bola por ele
          if (Math.abs(q.bola.x - gj.x) < 2) {
            const f = folga(c, p);
            if (!pior || f.d < pior.folga) pior = { folga: f.d, parte: f.parte, gesto: c.golpeNome ?? 'nenhum', h: q.bola.h, lateral: Math.abs(q.bola.z - gj.z), dist: Math.abs((ladoGoleiro === 'home' ? 0 : C) - gj.x), tag: `partida ${n} ${ev.minute}'` };
          }
        }
      }
      return entrou;
    };
    for (const pq of pre) { entregarQuadro(co, pq, []); for (let i = 0; i < 2.2 * FPS; i++) umQuadro(); }
    entregarQuadro(co, quadro(ev.minute, { fase: 'leadin', aVista: avista }), []);
    for (let i = 0; i < 1.5 * FPS; i++) umQuadro();
    d.reiniciar(true);
    medir = true;
    entregarQuadro(co, quadro(ev.minute, { gol: { chave: `g-${n}-${ev.minute}-${ev.actor_id}`, nome: 'x', lado: ev.actor_side, actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg } }), []);
    for (let i = 0; i < 12 * FPS; i++) { const q0 = co.quadro(0); if (umQuadro()) { d.golEntrou(q0, ev.actor_id); break; } }
    medir = false;
    golsVistos++;
    if (process.env.DBG) console.log('DBG', n, ev.minute, 'viuEntra', viuEntra, 'mergulhos', mix.mergulhoVisto.slice(mergAntes).map((m) => `${m.g}@${m.chega.toFixed(2)}`).join(','), 'gestos', [...gestosVistos].join('+'));
    if (pior) { pior.gesto = [...gestosVistos].filter((g) => /defesa|pega|gk|goleiro/i.test(g)).join('+') || 'nenhum'; resultados.push(pior); } else semCorpo++;
  }
}

const pct = (k: number) => (100 * k / Math.max(1, resultados.length)).toFixed(1);
const fura = resultados.filter((r) => r.folga < 0), raspa = resultados.filter((r) => r.folga >= 0 && r.folga < 0.15);
console.log(`\nRÉGUA DO GOLEIRO — ${partidas.length} partidas, ${golsVistos} gols (${resultados.length} com o goleiro animado no voo; ${semCorpo} sem medida)`);
console.log(`  G1 a bola atravessa o goleiro: ${fura.length} (${pct(fura.length)}%)   meta 0`);
console.log(`  G2 a bola raspa (< 15 cm):     ${raspa.length} (${pct(raspa.length)}%)`);
const porGesto: Record<string, [number, number]> = {};
for (const r of resultados) { const g = (porGesto[r.gesto] ??= [0, 0]); g[0]++; if (r.folga < 0) g[1]++; }
console.log('  G3 gesto do goleiro no lance do gol (total · furados):', Object.entries(porGesto).map(([g, [t, f]]) => `${g} ${t}·${f}`).join('  '));
const partes: Record<string, number> = {};
for (const r of fura) partes[r.parte] = (partes[r.parte] ?? 0) + 1;
console.log('  onde fura:', Object.entries(partes).map(([p, k]) => `${p} ${k}`).join('  ') || '—');
if (process.env.VER) for (const r of fura) console.log(`   ${r.tag}: folga ${(r.folga * 100).toFixed(0)} cm em ${r.parte}, gesto ${r.gesto}, bola a ${r.h.toFixed(2)} m de altura, ${r.lateral.toFixed(2)} m do lado, goleiro a ${r.dist.toFixed(1)} m da linha`);
process.exit(0);
