/**
 * SONDA DOS PULOS NO 2D — "corpo pula de lugar" da bateria do corpo (docs/BATERIA-CORPO.md §7), sem o 3D.
 * Toca as partidas do mesmo jeito que a bateria (scripts/medir-corpo-3d.mts: minuto anterior com o lance à vista,
 * leadin, o lance, 30 quadros por segundo com a escala do tempo) e conta, por quadro, quem andou > 0,6 m num quadro
 * só (menos de 3 de uma vez — 3 ou mais a bateria trata como corte). Diz QUEM moveu: cada atribuição de x/z que pula
 * > 1,2 m guarda a linha do código; o pulo do quadro herda a última delas daquele jogador.
 *
 *   npx tsx scripts/sonda-pulos-2d.mts planos.json      (N=20 partidas, como a bateria; VER=1 lista cada pulo)
 */
import { readFileSync } from 'node:fs';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { montarFichas } from '../src/partidaViva/escalacao';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan } from '../src/match/quickPlanTypes';

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const partidas = (JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Entrada[]).slice(0, Number(process.env.N ?? 20));
const FPS = 30;
const VER = !!process.env.VER;

let onde = new WeakMap<object, { linha: string; t: number }>();
let tAgora = 0;
function quemMoveu(): string {
  const pilha = (new Error().stack ?? '').split('\n').slice(3);
  const fmt = (l: string) => { const m = l.match(/at (?:([\w.<>]+) )?\(?.*[\\/]([\w]+\.ts):(\d+)/); return m ? `${m[2]}:${m[3]} ${m[1] ?? ''}`.trim() : l.trim(); };
  const i = pilha.findIndex((s) => /partidaViva[\\/]/.test(s));
  if (i < 0) return fmt(pilha[0] ?? '?');
  const a = fmt(pilha[i]!);
  // quem chamou o cortar / cobradorNaBola (até 2 níveis)
  const extra = /cortar|cobradorNaBola/.test(a) ? pilha.slice(i + 1, i + 3).filter((s) => /partidaViva[\\/]/.test(s)).map(fmt).join(' ← ') : '';
  return extra ? `${a} ← ${extra}` : a;
}
function vigiar(c: Record<string, unknown>): void {
  for (const k of ['x', 'z'] as const) {
    let v = c[k] as number;
    Object.defineProperty(c, k, {
      get: () => v,
      set: (n: number) => { if (Math.abs(n - v) > 1.2) onde.set(c, { linha: quemMoveu(), t: tAgora }); v = n; },
      enumerable: true, configurable: true,
    });
  }
}

const porLinha = new Map<string, { n: number; d: number[]; gol: number }>();
const comCorte = { n: 0 };
let pulos = 0, quadros = 0;
for (const [n, e] of partidas.entries()) {
  onde = new WeakMap();
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20 }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20 }))),
  ];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  co.preparoDoCorpo = true;
  for (const c of co.corpos) vigiar(c as unknown as Record<string, unknown>);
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
    } as QuadroAoVivo;
  };
  const antes = new Map<string, { x: number; z: number; q: number }>();
  let qn = 0, acumulado = 0, fase = '', corteVisto = co.cortesN;
  const umQuadro = (): boolean => {
    acumulado += (1 / FPS) * co.escalaDoTempo();
    let entrou = false;
    while (acumulado >= DT) { tAgora = co.t; co.passo(); acumulado -= DT; if (co.consumirCongelamento()) { entrou = true; acumulado = 0; break; } }
    const q = co.quadro(acumulado / DT);
    qn++; quadros++;
    if (process.env.TRACE_P && Number(process.env.TRACE_P) === n && Math.abs(co.t - Number(process.env.TRACE_T)) < 1.2) { const j = q.jogadores.find((x) => x.f.id === process.env.TRACE_ID)!; const c = co.corpos.find((x) => x.f.id === process.env.TRACE_ID)!; console.log(`TR t=${co.t.toFixed(2)} ${j.x.toFixed(2)},${j.z.toFixed(2)} alvo=${c.alvo ? c.alvo.x.toFixed(1) + ',' + c.alvo.z.toFixed(1) : '-'} dono=${co.dono?.f.id ?? '-'} bola=${q.bola.x.toFixed(1)},${q.bola.z.toFixed(1)} voo=${!!co.voo} cortes=${co.cortesN}`); }
    const saltos: { id: string; d: number; c: object }[] = [];
    for (const j of q.jogadores) {
      const a = antes.get(j.f.id);
      if (a && a.q === qn - 1) { const d = Math.hypot(j.x - a.x, j.z - a.z); if (d > 0.6) saltos.push({ id: j.f.id, d, c: co.corpos.find((c) => c.f.id === j.f.id)! }); }
      antes.set(j.f.id, { x: j.x, z: j.z, q: qn });
    }
    if (saltos.length && saltos.length < 3) {
      const cortou = co.cortesN !== corteVisto;
      for (const s of saltos) {
        pulos++;
        if (cortou) comCorte.n++;
        const o = onde.get(s.c);
        const linha = (o && co.t - o.t < 1.0 ? o.linha : 'sem atribuição grande (andou rápido)') + (cortou ? ' [com corte]' : '');
        const r = porLinha.get(linha) ?? { n: 0, d: [], gol: 0 };
        r.n++; r.d.push(s.d); if ((s.c as { f: { slot?: string } }).f.slot === 'gol') r.gol++;
        porLinha.set(linha, r);
        if (VER) console.log(`p${n} ${fase} t=${co.t.toFixed(1)} esc=${co.escalaDoTempo().toFixed(2)} ${s.id} ${(s.c as { f: { slot?: string } }).f.slot} ${s.d.toFixed(1)} m  ← ${linha}`);
      }
    }
    corteVisto = co.cortesN;
    return entrou;
  };
  for (const ev of e.plan.events) {
    const eGol = ev.kind.startsWith('goal_');
    if (!(eGol || /^(shot|save|buildup|counter|chance)_/.test(ev.kind)) || !ev.cadeia?.acoes.length) continue;
    const avista = { chave: `av-${n}-${ev.minute}`, lado: ev.actor_side, cadeia: ev.cadeia, gol: eGol, autorId: ev.actor_id };
    const pre: QuadroAoVivo[] = [];
    if (ev.minute - 1 >= 46 && !segundo) { segundo = true; pre.push(quadro(46, {})); }
    if (ev.minute > 1) pre.push(quadro(ev.minute - 1, { aVista: { ...avista, cedo: true } } as Partial<QuadroAoVivo>));
    acumulado = 0;
    for (const pq of pre) { fase = `pre${pq.minuto}`; entregarQuadro(co, pq, []); for (let i = 0; i < (pq.minuto === 46 && pq.minuto !== ev.minute - 1 ? 4 : 2.2) * FPS; i++) umQuadro(); }
    fase = `leadin${ev.minute}`;
    entregarQuadro(co, quadro(ev.minute, { fase: 'leadin', aVista: avista } as Partial<QuadroAoVivo>), []);
    for (let i = 0; i < 1.5 * FPS; i++) umQuadro();
    fase = `${eGol ? 'gol' : 'lance'}${ev.minute}`;
    entregarQuadro(co, quadro(ev.minute, eGol ? { gol: { chave: `g-${n}-${ev.minute}-${ev.actor_id}`, nome: 'x', lado: ev.actor_side, actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg } } as Partial<QuadroAoVivo> : { lance: ev }), []);
    for (let i = 0; i < (eGol ? 12 : 8) * FPS; i++) if (umQuadro()) break;
    fase = `fim${ev.minute}`;
    for (let i = 0; i < 0.5 * FPS; i++) umQuadro();
  }
}
const N = partidas.length;
console.log(`\n${N} partidas · ${quadros} quadros · pulos de 1–2 jogadores: ${pulos} (${(pulos / N).toFixed(1)} por partida) · ${comCorte.n} no quadro de um corte`);
for (const [l, r] of [...porLinha].sort((a, b) => b[1].n - a[1].n)) {
  const d = r.d.sort((a, b) => a - b);
  console.log(`${String(r.n).padStart(4)}  (${(r.n / N).toFixed(2)}/partida, goleiro ${r.gol})  mediana ${d[d.length >> 1]!.toFixed(1)} m  máx ${d[d.length - 1]!.toFixed(1)} m   ${l}`);
}
