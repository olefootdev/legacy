/** Quem vence cada chefe da história, por tipo de clube. `npm run estudo:historia` (N=1000 para fechar números). */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createPlayer, overallFromAttributes } from '../src/entities/player';
import type { PlayerEntity } from '../src/entities/types';
import { TIMES, elencoDoChefe } from '../src/historia/chefes';
import { awayPayloadsFromPlayers } from '../src/match/quickEngaged/buildQuickPlanInputs';
import { sorteador } from '../src/elenco/elencoVivo';

// O catálogo Genesis de verdade (semente do banco): o clube grátis sai daqui.
const sql = readFileSync('supabase/SEED_GENESIS_WITH_PORTRAITS.sql', 'utf8');
const rows = [...sql.matchAll(/\('(GEN-\d+)', \d+, '[^']*(?:''[^']*)*', '(\w+)',.*?'(\{"passe".*?\})'::jsonb.*?'genesis', '([^']+)'/g)].map((m) => ({ id: m[1]!, pos: m[2]!, attrs: JSON.parse(m[3]!), raro: m[4]! }));
const PAPEL: Record<string, string[]> = { GOL: ['GOL'], ZAG: ['ZAG'], LE: ['LE', 'LD', 'ZAG'], LD: ['LD', 'LE', 'ZAG'], VOL: ['VOL', 'MC'], MC: ['MC', 'MEI', 'VOL'], PE: ['PE', 'PD', 'ATA'], PD: ['PD', 'PE', 'ATA'], ATA: ['ATA', 'PE', 'PD'] };
const XI = ['GOL', 'ZAG', 'ZAG', 'LE', 'LD', 'VOL', 'MC', 'MC', 'PE', 'PD', 'ATA'];

function clube(mais: number, craques: number, seed: string): PlayerEntity[] {
  const r = sorteador(seed);
  return XI.map((pos, i) => {
    const pool = rows.filter((g) => PAPEL[pos]!.includes(g.pos) && ['Basic', 'Rare'].includes(g.raro));
    const g = (pool.length ? pool : rows)[Math.floor(r() * (pool.length || rows.length))]!;
    const craque = [10, 6, 2].indexOf(i) >= 0 && [10, 6, 2].indexOf(i) < craques;
    const a = Object.fromEntries(Object.entries(g.attrs as Record<string, number>).map(([k, v]) => [k, Math.min(95, craque ? Math.max(82, v) : v + mais)]));
    return createPlayer({ id: `eu-${i}`, num: i + 1, name: `J${i}`, pos, attrs: a });
  });
}
const CLUBES: [string, number, number][] = [['Grátis, sem craque', 0, 0], ['Grátis, 1 craque', 0, 1], ['Preparado (+6)', 6, 1], ['Montado (+14)', 14, 2], ['Forte (+24)', 24, 3]];
const n = Number(process.env.N ?? 300);
const media = (t: PlayerEntity[]) => Math.round(t.reduce((s, p) => s + Object.values(p.attrs).filter((v) => typeof v === 'number').reduce((x, y) => x + y, 0) / Object.values(p.attrs).filter((v) => typeof v === 'number').length, 0) / t.length);
const ovr = (t: PlayerEntity[]) => Math.round(t.reduce((s, p) => s + overallFromAttributes(p.attrs, p.pos), 0) / t.length);
const SORTEIOS = ['a', 'b', 'c', 'd', 'e'];
const time = (mais: number, craques: number, k: string) => clube(mais, craques, `clube-${k}`);
const confrontos = TIMES.flatMap((t, i) => CLUBES.flatMap(([nome, mais, craques]) => SORTEIOS.map((k) => {
  const eu = time(mais, craques, k);
  return { cap: i + 1, clube: nome, entrada: { nivel: 'instantanea', home_short: 'EU', away_short: t.sigla, home_team: { strength: ovr(eu), lineup: awayPayloadsFromPlayers(eu) }, away_team: { strength: t.base, lineup: awayPayloadsFromPlayers(elencoDoChefe(i + 1)) } } };
})));
const out = JSON.parse(execFileSync('python3', ['server/smartfield/estudo_historia.py'], { input: JSON.stringify({ n: Math.ceil(n / SORTEIOS.length), confrontos }), maxBuffer: 1e8 }).toString()) as { cap: number; clube: string; v: number; gf: number; gc: number }[];
const de = (cap: number, nome: string) => { const o = out.filter((x) => x.cap === cap && x.clube === nome); const m = (f: (x: (typeof o)[0]) => number) => o.reduce((a, x) => a + f(x), 0) / o.length; return { v: m((x) => x.v), gf: m((x) => x.gf), gc: m((x) => x.gc) }; };
console.log(`${rows.length} cartas do catálogo · ${n} partidas por confronto, 5 clubes sorteados · % de vitória (pênaltis meio a meio)\n`);
console.log('Clube'.padEnd(22) + 'média '.padStart(8) + 'OVR'.padStart(5) + TIMES.map((t) => t.sigla.padStart(8)).join(''));
for (const [nome, mais, craques] of CLUBES) {
  const times = SORTEIOS.map((k) => time(mais, craques, k));
  const m = (f: (t: PlayerEntity[]) => number) => Math.round(times.reduce((a, t) => a + f(t), 0) / times.length);
  console.log(nome.padEnd(22) + String(m(media)).padStart(7) + String(m(ovr)).padStart(6) + TIMES.map((_, i) => `${Math.round(de(i + 1, nome).v * 100)}%`.padStart(8)).join(''));
}
console.log('Chefe (média/OVR)'.padEnd(35) + TIMES.map((_, i) => { const t = elencoDoChefe(i + 1); return `${media(t)}/${ovr(t)}`.padStart(8); }).join(''));
console.log('Gols por jogo, clube preparado'.padEnd(35) + TIMES.map((_, i) => { const o = de(i + 1, CLUBES[2]![0]); return `${o.gf.toFixed(1)}-${o.gc.toFixed(1)}`.padStart(8); }).join(''));
