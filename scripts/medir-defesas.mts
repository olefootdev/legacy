/**
 * RÉGUA DAS DEFESAS (LEGACY 5 · F2, 10/12) — fundador: "o goleiro defende o chute e ainda pula; se já pegou, segura".
 *
 * Toca as DEFESAS (save_*) de partidas reais do motor no coreógrafo e no animador de verdade (Mixamo3D, sem tela), como
 * o medir-goleiro faz com os gols. Na chegada da bola:
 *
 *   D1 mergulho numa bola no alcance (a < 1,8 m do lado, defesa): meta 0%
 *   D2 bola na mão: a mão mais perto a ≤ 35 cm da bola no fim do voo (até 0,3 s depois): meta ≥ 95%
 *   D3 a defesa que a narração conta como voo ("voou", "milagre") tem mergulho: só pra ver (meta ≥ 80%)
 *   D4 o gesto: pega × mergulho × bloqueio
 *
 *   npx tsx scripts/medir-defesas.mts node_modules/olefoot-camera3d.json      (planos do gerar-planos-estresse.py)
 *   ANTES=1 desliga a defesa na linha da bola (2D) e a pega no alcance (3D). VER=1 lista as que falham.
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
const partidas = (JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Entrada[]).slice(0, Number(process.env.N ?? 40));
const FPS = 30, C = 105, L = 68;
const ANTES = !!process.env.ANTES;
const scene = new THREE.Scene();
const mix = new Mixamo3D(scene, { home: { camisa: '#e9e4d8', calcao: '#c8102e' }, away: { camisa: '#1f4fbf', calcao: '#ffffff' } }, 10, false);
await mix.carregar('http://local/partida3d/jogador.glb');
mix.medindo = true;
if (ANTES) mix.semPegaNoAlcance = true;
interface CorpoVisto { dono: string | null; boneco: THREE.Object3D; golpeNome: string | null }
const corpos = (mix as unknown as { corpos: CorpoVisto[] }).corpos;
const maos = new Map<CorpoVisto, THREE.Object3D[]>();
for (const c of corpos) { const m: THREE.Object3D[] = []; c.boneco.traverse((b) => { if (/(Left|Right)Hand$/.test(b.name)) m.push(b); }); maos.set(c, m); }
const MERGULHO = new Set(['defesaEsq', 'defesaDir', 'gkErra']);
const pm = new THREE.Vector3();

const r = { defesas: 0, decididas: 0, mergulhoNoAlcance: 0, noAlcance: 0, naMao: 0, medidasMao: 0, deVoo: 0, deVooComMergulho: 0 };
const gestos: Record<string, number> = {};
const falhas: string[] = [];

for (const [n, e] of partidas.entries()) {
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20 }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20 }))),
  ];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  co.preparoDoCorpo = true;
  if (ANTES) co.semDefesaNaLinha = true;
  const d = new Diretor3D();
  d.externo = true;
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  const quadro = (minuto: number, extra: Partial<QuadroAoVivo>): QuadroAoVivo => ({
    minuto, fase: 'playing', placarCasa: 0, placarFora: 0, momento: 50, lance: null, gol: null, narracao: [], posse: null, jogada: null, ...extra,
  });
  let acumulado = 0;
  const umQuadro = () => {
    acumulado += (1 / FPS) * co.escalaDoTempo();
    while (acumulado >= DT) { co.passo(); acumulado -= DT; co.consumirCongelamento(); }
    const q = co.quadro(acumulado / DT);
    d.quadro(q, co.t, 1 / FPS);
    mix.atualizar(q, (1 / FPS) * co.escalaDoTempo(), d.emFoco);
    scene.updateMatrixWorld(true);
    return q;
  };
  for (const ev of e.plan.events) {
    if (!ev.kind.startsWith('save_') || !ev.cadeia?.acoes.length) continue;
    const ladoGoleiro = ev.actor_side === 'home' ? 'away' : 'home';
    const goleiro = fichas.find((f) => f.lado === ladoGoleiro && f.slot === 'gol');
    if (!goleiro) continue;
    r.defesas++;
    const voo = /voou|milagre|espalm|voa |voando/i.test(ev.text ?? '');
    const mergAntes = mix.mergulhoVisto.length;
    entregarQuadro(co, quadro(ev.minute, { fase: 'leadin', aVista: { chave: `av-${n}-${ev.minute}`, lado: ev.actor_side, cadeia: ev.cadeia, gol: false, autorId: ev.actor_id } }), []);
    for (let i = 0; i < 1.2 * FPS; i++) umQuadro();
    d.reiniciar(true);
    entregarQuadro(co, quadro(ev.minute, { lance: ev }), []);
    let viuChute = false, fimDoVoo = -1, melhorMao = Infinity, info = '';
    const vistos = new Set<string>();
    for (let i = 0; i < 14 * FPS; i++) {
      const q = umQuadro();
      const vo = (co as unknown as { voo: { chute?: boolean } | null }).voo;
      const ck = corpos.find((k) => k.dono === goleiro.id);
      if (ck?.golpeNome) vistos.add(ck.golpeNome);
      if (vo?.chute) viuChute = true;
      else if (viuChute && fimDoVoo < 0) {
        fimDoVoo = i;
        const gj = q.jogadores.find((x) => x.f.id === goleiro.id);
        const gg = (ck as unknown as { golpe?: { time: number } } | undefined)?.golpe;
        const hp = new THREE.Vector3(); ck?.boneco.traverse((b) => { if (b.name.endsWith('Hips')) b.getWorldPosition(hp); });
        info = `bola z ${q.bola.z.toFixed(1)} h ${q.bola.h.toFixed(2)} · gk2D z ${gj?.z.toFixed(1)} x ${gj?.x.toFixed(1)} · quadril3D z ${(hp.z + L / 2).toFixed(1)} · clipe ${ck?.golpeNome}@${gg?.time.toFixed(2)} · mãos ${(maos.get(ck!) ?? []).map((m) => { const w = new THREE.Vector3(); m.getWorldPosition(w); return `${m.name.slice(-9)}(z ${(w.z + L / 2).toFixed(1)} x ${(w.x + C / 2).toFixed(1)} y ${w.y.toFixed(2)})`; }).join(' ')} · bola x ${q.bola.x.toFixed(1)} · quadril x ${(hp.x + C / 2).toFixed(1)}`;
      }
      if (fimDoVoo >= 0 && ck) {
        const p = new THREE.Vector3(q.bola.x - C / 2, (q.bola.h ?? 0) + 0.11, q.bola.z - L / 2);
        for (const h of maos.get(ck) ?? []) { h.getWorldPosition(pm); melhorMao = Math.min(melhorMao, pm.distanceTo(p)); }
        if (i - fimDoVoo > 0.3 * FPS) break;
      }
    }
    const novas = mix.mergulhoVisto.slice(mergAntes);
    const dec = novas[novas.length - 1];
    if (dec) {
      r.decididas++;
      gestos[dec.g] = (gestos[dec.g] ?? 0) + 1;
      const alcance = (dec.lateral ?? 9) < 1.8 && !dec.batido && !voo;   // (a defesa narrada como voo vai longe de propósito)
      if (alcance) { r.noAlcance++; if (MERGULHO.has(dec.g)) { r.mergulhoNoAlcance++; falhas.push(`D1 partida ${n} ${ev.minute}': ${dec.g} a ${dec.lateral?.toFixed(2)} m`); } }
      if (voo) { r.deVoo++; if (MERGULHO.has(dec.g)) r.deVooComMergulho++; else falhas.push(`D3 partida ${n} ${ev.minute}': ${dec.g} lateral ${dec.lateral?.toFixed(2)} h ${dec.h?.toFixed(2)} batido ${dec.batido}`); }
    }
    if (fimDoVoo >= 0) {
      r.medidasMao++;
      if (melhorMao <= 0.35) r.naMao++;
      else falhas.push(`D2 partida ${n} ${ev.minute}': mão a ${(melhorMao * 100).toFixed(0)} cm (${[...vistos].join('+')}) ${info}`);
    }
  }
}
const p = (a: number, b: number) => `${(100 * a / Math.max(1, b)).toFixed(0)}% (${a}/${b})`;
console.log(`\nRÉGUA DAS DEFESAS (LEGACY 5 · F2${ANTES ? ', ANTES' : ''}) — ${partidas.length} partidas, ${r.defesas} defesas, ${r.decididas} com o goleiro decidindo no 3D`);
console.log(`  D1 mergulho numa bola no alcance: ${p(r.mergulhoNoAlcance, r.noAlcance)}   meta 0%`);
console.log(`  D2 bola na mão no fim do voo:     ${p(r.naMao, r.medidasMao)}   meta ≥ 95%`);
console.log(`  D3 "voou"/"milagre" com mergulho:  ${p(r.deVooComMergulho, r.deVoo)}   meta ≥ 80%`);
console.log(`  D4 gestos: ${Object.entries(gestos).sort((a, b) => b[1] - a[1]).map(([g, k]) => `${g} ${k}`).join(' · ')}`);
if (process.env.VER) console.log(falhas.slice(0, 40).join('\n'));
