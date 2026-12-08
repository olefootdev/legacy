/**
 * MOMENTOS 3D (Fase 4) — o portão.   npm run test:momentos-3d   (N=1000; `-- 200` pra rápido)
 *
 * Em N partidas reais do motor (motor residente), com escolhas ALEATÓRIAS no
 * momento decisivo e no pênalti:
 *  (a) toda partida tem 3 a 5 momentos 3D (só passa de 5 se tiver mais de 5
 *      lances que podem virar gol — aí são todos eles);
 *  (b) NUNCA um gol fora deles: todo gol que a custódia conta está num momento;
 *  (c) escolher os momentos não muda nada: o plano sai idêntico e o placar
 *      (`contarPartida`, a função da custódia) é o mesmo antes e depois.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contarPartida, escolhasVazias, golDoLance, lanceDoEvento, type Escolhas } from '../server/src/lib/partida/placar';
import type { MatchPlan } from '../src/match/quickPlanTypes';
import { chaveDoMomento, escolherMomentos3D, MAX_MOMENTOS, MIN_MOMENTOS, MomentosDaPartida } from '../src/partida3d/momentos3d';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const N = Number(process.argv[2] ?? 1000);

class Motor {
  private proc = spawn(process.env.PYTHON_BIN ?? 'python3', [path.join(RAIZ, 'scripts/fase0/motor-residente.py')], { stdio: ['pipe', 'pipe', 'inherit'] });
  private fila: Array<(linha: string) => void> = [];
  private resto = '';
  constructor() {
    this.proc.stdout.on('data', (chunk: Buffer) => {
      this.resto += chunk.toString();
      let i: number;
      while ((i = this.resto.indexOf('\n')) >= 0) {
        const linha = this.resto.slice(0, i);
        this.resto = this.resto.slice(i + 1);
        this.fila.shift()?.(linha);
      }
    });
  }
  pedir<T>(corpo: unknown): Promise<T> {
    return new Promise((ok, erro) => {
      this.fila.push((linha) => { const r = JSON.parse(linha); if (r?.error) erro(new Error(r.error)); else ok(r as T); });
      this.proc.stdin.write(JSON.stringify(corpo) + '\n');
    });
  }
  fechar() { this.proc.stdin.end(); }
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const motor = new Motor();
const dist = new Map<number, number>();
let foraDaFaixa = 0, acimaPorGols = 0, golsFora = 0, golsTotal = 0, mudouPlano = 0, mudouPlacar = 0, obrigTotal = 0, extrasTotal = 0;
const t0 = Date.now();
// EMENDA (Etapa 1): o plano da partida anterior faz o papel do "2º tempo replanejado" desta.
let anterior: MatchPlan | null = null;
let emendaErrada = 0, emendas = 0, extrasNoFuturo = 0;
for (let i = 0; i < N; i++) {
  const entrada = await motor.pedir<Record<string, unknown>>({ entrada: i });
  delete entrada.mode; delete entrada.first_half;
  const plan = await motor.pedir<MatchPlan>(entrada);
  const antes = JSON.stringify(plan.events);
  const sorte = rng(7000 + i);
  // Escolhas aleatórias (o manager pode escolher qualquer opção).
  const escolhas: Escolhas = escolhasVazias();
  for (const e of plan.events) {
    const l = lanceDoEvento(e);
    if (l?.decisivo) { const ops = Object.keys(l.decisivo.opcoes); if (ops.length) escolhas.decisivos[String(l.m)] = ops[Math.floor(sorte() * ops.length)]!; }
  }
  const lances = plan.events.map(lanceDoEvento).filter((l) => l !== null);
  const placarAntes = contarPartida(lances, escolhas).placar.join('x');

  const m = escolherMomentos3D(plan.events);
  if (anterior) {
    const vivos = new MomentosDaPartida(plan.events);
    const ref = vivos.extras;
    const passado = [...ref].filter((k) => Number(k.split('|')[0]) < 46).sort().join(',');
    vivos.emendar(anterior.events, 46);
    const emendada = [...plan.events.filter((e) => e.minute < 46), ...anterior.events.filter((e) => e.minute >= 46)];
    const futuro = escolherMomentos3D(emendada).extras.filter((k) => Number(k.split('|')[0]) >= 46).sort().join(',');
    const chavesNovas = new Set(anterior.events.map(chaveDoMomento));
    const fut = [...vivos.extras].filter((k) => Number(k.split('|')[0]) >= 46);
    extrasNoFuturo += fut.length;
    emendas++;
    if (vivos.extras !== ref
      || [...vivos.extras].filter((k) => Number(k.split('|')[0]) < 46).sort().join(',') !== passado
      || fut.sort().join(',') !== futuro
      || fut.some((k) => !chavesNovas.has(k))) emendaErrada++;
  }
  anterior = plan;
  const todos = new Set([...m.obrigatorios, ...m.extras]);
  const n = todos.size;
  obrigTotal += m.obrigatorios.length; extrasTotal += m.extras.length;
  dist.set(n, (dist.get(n) ?? 0) + 1);
  if (m.obrigatorios.length > MAX_MOMENTOS) { acimaPorGols++; if (n !== m.obrigatorios.length) foraDaFaixa++; }
  else if (n < MIN_MOMENTOS || n > MAX_MOMENTOS) foraDaFaixa++;

  for (const e of plan.events) {
    const l = lanceDoEvento(e);
    if (!l || !golDoLance(l, escolhas)) continue;
    golsTotal++;
    if (!todos.has(chaveDoMomento(e))) golsFora++;
  }
  if (JSON.stringify(plan.events) !== antes) mudouPlano++;
  const lancesDepois = plan.events.map(lanceDoEvento).filter((l) => l !== null);
  if (contarPartida(lancesDepois, escolhas).placar.join('x') !== placarAntes) mudouPlacar++;
  if ((i + 1) % 200 === 0) console.log(`  … ${i + 1}/${N}`);
}
motor.fechar();

let falhas = 0;
const confere = (ok: boolean, msg: string) => { if (!ok) falhas++; console.log(`${ok ? '✓' : '✗'} ${msg}`); };
console.log(`\n${N} partidas em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(`momentos por partida: ${[...dist.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}→${v}`).join('  ')}`);
console.log(`média: ${(obrigTotal / N).toFixed(2)} que podem virar gol + ${(extrasTotal / N).toFixed(2)} extras`);
confere(foraDaFaixa === 0, `toda partida tem ${MIN_MOMENTOS}–${MAX_MOMENTOS} momentos (${acimaPorGols} com mais de ${MAX_MOMENTOS} lances de gol: todos eles)${foraDaFaixa ? ` — ${foraDaFaixa} fora` : ''}`);
confere(golsFora === 0, `nunca um gol fora dos momentos (${golsTotal} gols, ${golsFora} fora)`);
confere(mudouPlano === 0, `escolher os momentos não muda o plano (${mudouPlano} mudaram)`);
confere(emendaErrada === 0, `replan emenda os extras: mesmo Set, passado intacto, futuro do plano novo (${emendas} emendas, ${(extrasNoFuturo / Math.max(1, emendas)).toFixed(2)} extras no 2º tempo novo)`);
confere(mudouPlacar === 0, `placar da custódia igual antes e depois (${mudouPlacar} mudaram)`);
process.exit(falhas ? 1 : 0);
