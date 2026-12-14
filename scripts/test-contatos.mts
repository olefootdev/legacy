/**
 * PLAYER FACTORY · validador de animação (12/12): a marca de CONTATO de cada golpe de pé confere com o clipe?
 * Mede no próprio clipe o pé que bate (o que mais anda antes da marca), o pé de apoio e o instante em que o pé que bate
 * passa mais rápido para a frente na altura da bola. Falha se a marca de `clipesMixamo.ts` estiver a mais de 0,06 s.
 * (Em 12/12 seis marcas estavam até 0,23 s fora e a bola saía com a perna ainda atrás.)
 * Rodar: npm run test:contatos   ·   --json imprime a ficha de cada clipe (pé, apoio, hora, altura).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';

const fetchOriginal = globalThis.fetch;
globalThis.fetch = (async (u: RequestInfo | URL, init?: RequestInit) => {
  const s = u instanceof Request ? u.url : String(u);
  if (s.endsWith('mixamo/epic.glb')) return new Response('não', { status: 404 });   // (as animações do site)
  if (s.startsWith('http://local/')) return new Response(readFileSync(join('public', s.slice('http://local/'.length))));
  return fetchOriginal(u, init);
}) as typeof fetch;
(globalThis as unknown as { ProgressEvent: unknown }).ProgressEvent ??= class { constructor(public type: string, o: object) { Object.assign(this, o); } };
const { Mixamo3D } = await import('../src/partida3d/mixamo3d');
const { CLIPES } = await import('../src/partida3d/clipesMixamo');

const mix = new Mixamo3D(new THREE.Scene(), { home: { camisa: '#e9e4d8', calcao: '#c8102e' }, away: { camisa: '#1f4fbf', calcao: '#ffffff' } }, 10, false);
await mix.carregar('http://local/partida3d/jogador.glb');
interface Corpo { tipo: string; raiz: THREE.Object3D; boneco: THREE.Object3D; clipes: Record<string, THREE.AnimationClip | undefined> }
const corpos = (mix as unknown as { corpos: Corpo[] }).corpos;
const c = corpos.find((x) => x.tipo !== 'goleiro') ?? corpos[0]!;
const ossos: Record<string, THREE.Object3D> = {};
c.boneco.traverse((o) => { const m = /(LeftToeBase|RightToeBase)$/.exec(o.name); if (m && !ossos[m[1]!]) ossos[m[1]!] = o; });
if (!ossos.LeftToeBase || !ossos.RightToeBase) { console.error('✗ o corpo não tem os ossos da ponta do pé'); process.exit(1); }

/** Golpes de pé com a bola no chão (a bicicleta bate no ar: a conta da altura não vale pra ela). */
const GOLPES = ['passe', 'passe2', 'chute', 'chuteCorrendo', 'cobranca', 'lancamento', 'chutao'] as const;
const TOLERANCIA = 0.06, DT = 1 / 60;
const fichas: Record<string, unknown>[] = [];
let erros = 0;
for (const g of GOLPES) {
  const clip = c.clipes[g], marca = CLIPES[g].contato ?? 0;
  if (!clip) { console.log(`  –  ${g}: clipe ausente neste pacote`); continue; }
  const m = new THREE.AnimationMixer(c.boneco), a = m.clipAction(clip); a.play();
  const P: [THREE.Vector3, THREE.Vector3][] = [];
  for (let t = 0; t <= clip.duration; t += DT) {
    m.setTime(t); c.raiz.updateMatrixWorld(true);
    P.push([c.raiz.worldToLocal(ossos.LeftToeBase!.getWorldPosition(new THREE.Vector3())), c.raiz.worldToLocal(ossos.RightToeBase!.getWorldPosition(new THREE.Vector3()))]);
  }
  a.stop(); m.uncacheRoot(c.boneco);
  let melhor: { v: number; pe: 0 | 1; t: number; y: number; z: number } | null = null;
  for (const pe of [0, 1] as const) for (let i = 1; i < P.length; i++) {
    const p = P[i]![pe]!, v = (p.z - P[i - 1]![pe]!.z) / DT;
    if (p.y < 0.36 && p.z > 0.1 && (!melhor || v > melhor.v)) melhor = { v, pe, t: i * DT, y: p.y, z: p.z };
  }
  if (!melhor) { console.log(`  ✗  ${g}: nenhum pé passa pela bola`); erros++; continue; }
  const dif = marca - melhor.t, ok = Math.abs(dif) <= TOLERANCIA;
  if (!ok) erros++;
  fichas.push({ animation: CLIPES[g].arq, action: g, contactFoot: melhor.pe ? 'right' : 'left', supportFoot: melhor.pe ? 'left' : 'right', contactTimeSeconds: +melhor.t.toFixed(3), markSeconds: marca, footSpeed: +melhor.v.toFixed(1), footHeight: +melhor.y.toFixed(2), reach: +melhor.z.toFixed(2) });
  console.log(`  ${ok ? '✓' : '✗'}  ${g.padEnd(14)} pé ${melhor.pe ? 'direito ' : 'esquerdo'} · medido ${melhor.t.toFixed(2)} s · marca ${marca.toFixed(2)} s · diferença ${(dif * 1000).toFixed(0).padStart(4)} ms · pé a ${melhor.v.toFixed(1)} m/s`);
}
if (process.argv.includes('--json')) console.log(JSON.stringify(fichas, null, 1));
if (erros) { console.error(`\n✗ ${erros} marca(s) de contato fora do clipe (tolerância ${TOLERANCIA * 1000} ms)`); process.exit(1); }
console.log('\n✓ as marcas de contato conferem com os clipes');
process.exit(0);
