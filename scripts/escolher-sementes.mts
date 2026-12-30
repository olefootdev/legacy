/**
 * Escolhe as partidas do desafio "Segura a bronca": as que dependem da decisão.
 * Joga cada semente pelos 27 caminhos (3 jeitos × 3 paradas) com a escolha automática nos lances.
 *   npx tsx scripts/escolher-sementes.mts           mede
 *   GRAVAR=1 npx tsx scripts/escolher-sementes.mts  grava src/historia/seguraSementes.ts
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { corpoDoMotor } from '../src/match/quickPlanClient';
import { classesDaPartida } from '../server/src/lib/smartProfile/classesDaPartida';
import { JEITOS, PARADAS, escolhasVazias, lerTrecho, pedido, segurou, situacao, type Jeito, type Trecho } from '../src/historia/segura';

const N = Number(process.env.N ?? 160);
interface Caminho { semente: string; jeitos: Jeito[]; trechos: Trecho[] }
let vivos: Caminho[] = Array.from({ length: N }, (_, i) => ({ semente: `segura-${i}`, jeitos: [], trechos: [] }));
for (const de of PARADAS) {
  const novos = vivos.flatMap((c) => JEITOS.map((j) => ({ ...c, jeitos: [...c.jeitos, j] })));
  const pedidos = novos.map((c) => { const p = pedido(c.semente, c.trechos, c.jeitos, escolhasVazias()); return { ...JSON.parse(JSON.stringify(corpoDoMotor(p))), classes: classesDaPartida([p.homeLineup, p.awayLineup, []]) }; });
  const planos = JSON.parse(execFileSync('python3', ['server/smartfield/lote.py'], { input: JSON.stringify(pedidos), maxBuffer: 1e9 }).toString());
  vivos = novos.map((c, i) => ({ ...c, trechos: [...c.trechos, lerTrecho(de, planos[i])] }));
}
const por = new Map<string, number[]>();
const porJeito: Record<string, number[]> = {};
for (const c of vivos) {
  const m = segurou(situacao(c.trechos, escolhasVazias(), 90).caiu);
  por.set(c.semente, [...(por.get(c.semente) ?? []), m]);
  if (new Set(c.jeitos).size === 1) (porJeito[c.jeitos[0]!] ??= []).push(m);
}
const taxa = (x: number[]) => x.filter((m) => m === 20).length / x.length;
console.log('segura até o fim, por jeito fixo:', Object.fromEntries(Object.entries(porJeito).map(([k, v]) => [k, `${Math.round(taxa(v) * 100)}%`])));
const todas = [...por].map(([s, v]) => ({ s, t: taxa(v), pior: Math.min(...v) }));
console.log(`todas: média ${Math.round(todas.reduce((a, x) => a + x.t, 0) / N * 100)}% · nunca segura ${todas.filter((x) => x.t === 0).length} · sempre segura ${todas.filter((x) => x.t === 1).length} de ${N}`);
const boas = todas.filter((x) => x.t >= 0.25 && x.t <= 0.56).sort((a, b) => a.s.localeCompare(b.s, 'en', { numeric: true }));
console.log(`dependem da decisão: ${boas.length}`, boas.slice(0, 40).map((x) => `${x.s}:${Math.round(x.t * 100)}%`).join(' '));
const nas = new Set(boas.slice(0, 24).map((x) => x.s));
console.log('nas 24, por jeito fixo:', Object.fromEntries(JEITOS.map((j) => { const v = vivos.filter((c) => nas.has(c.semente) && c.jeitos.every((x) => x === j)); return [j, `${Math.round(taxa(v.map((c) => segurou(situacao(c.trechos, escolhasVazias(), 90).caiu))) * 100)}%`]; })));
if (process.env.GRAVAR) writeFileSync('src/historia/seguraSementes.ts', `/** Sementes escolhidas por scripts/escolher-sementes.mts: decidir bem segura, decidir mal entrega. */\nexport const SEMENTES: readonly string[] = [\n  ${boas.slice(0, 24).map((x) => `'${x.s}'`).join(', ')},\n];\n`);
