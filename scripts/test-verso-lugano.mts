/** O verso das cartas do Lugano diz a verdade do jogo? (src/album/lugano.ts × legend.json × skills.py) */
import { readFileSync } from 'node:fs';
import type { Habilidade } from '../src/album/lugano';

Object.defineProperty(globalThis, 'navigator', { value: { language: 'pt-BR', languages: ['pt-BR'] }, configurable: true });
const { versoDoLugano } = await import('../src/album/lugano');
const { edicaoDe, LUGANO } = await import('../src/album/album');

let falhas = 0;
const ok = (t: string, v: boolean, x?: unknown) => { if (!v) falhas++; console.log(v ? '✅' : '❌', t, v ? '' : JSON.stringify(x)); };
const fases = JSON.parse(readFileSync('legends/lugano/legend.json', 'utf8')).phases;
const py = readFileSync('server/smartfield/skills.py', 'utf8');
const limiar = Object.fromEntries([...py.matchAll(/"(\w+)": \("(\w+)", (\d+)\)/g)].map((m) => [m[1]!, [m[2]!, +m[3]!] as const]));
const BONUS: Record<string, string> = { defense_pct: 'Defesa', attack_pct: 'Ataque', possession_pct: 'Posse' };
ok('leu os limiares das habilidades', Object.keys(limiar).length === 7, limiar);
const vistos = new Set<string>();
for (const nivel of [1, 2, 3, 4] as const) {
  const v = versoDoLugano(edicaoDe(LUGANO, nivel)), e = fases.find((f: { phase: string }) => f.phase === v.fase).entity;
  ok(`${v.fase}: força, camisa e frase`, v.forca === e.mintOverall && v.camisa === e.num && v.frase === e.tagline, v);
  ok(`${v.fase}: os 13 atributos`, Object.keys(e.attrs).length === 13 && Object.entries(e.attrs).every(([k, n]) => v.attrs[k as keyof typeof v.attrs] === n), e.attrs);
  const tem = Object.entries(limiar).filter(([t, [a, n]]) => (t === 'cruzamento' ? Math.max(e.attrs.passe - 4, e.attrs.bolaParada) : e.attrs[a]) >= n).map(([t]) => t);
  ok(`${v.fase}: exatamente as habilidades que disparam na partida`, tem.length === v.habilidades.length && tem.every((t) => v.habilidades.includes(t as Habilidade)), tem);
  const [k, n] = Object.entries(e.legacyTeamBooster as Record<string, number>).sort((a, b) => b[1] - a[1])[0]!;
  ok(`${v.fase}: bônus do time`, BONUS[k] === v.time[0] && n === v.time[1], [k, n]);
  vistos.add([v.tipo, v.feito, v.onde, v.marca.join()].join('|'));
}
ok('nenhum verso repete o outro', vistos.size === 4);
console.log(falhas ? `❌ ${falhas} falharam` : '✅ tudo certo');
process.exit(falhas ? 1 : 0);
