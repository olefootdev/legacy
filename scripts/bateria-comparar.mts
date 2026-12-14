/**
 * npx tsx scripts/bateria-comparar.mts antes.json depois.json [--md]
 * Compara duas fichas da bateria do corpo (BATERIA_SAIDA): por item, % de corpos-quadro antes → depois e quanto melhorou.
 * A nota de cada família é o % de corpos-quadro SEM nenhum item dela.
 */
import { readFileSync } from 'node:fs';
type Conta = { familia: string; unidade: string; quadros: number; episodios: number; pior: number; soma: number };
type Ficha = { partidas: number; corposQuadro: number; limpos: number; sujoPor: Record<string, number>; contas: Record<string, Conta> };
const [a, b] = [process.argv[2]!, process.argv[3]!].map((f) => JSON.parse(readFileSync(f, 'utf8')) as Ficha), md = process.argv.includes('--md');
const pc = (f: Ficha, n: number) => (n / Math.max(1, f.corposQuadro)) * 100;
const melhora = (x: number, y: number) => (x <= 0 ? (y <= 0 ? '=' : 'novo') : `${y <= x ? '−' : '+'}${Math.abs(((y - x) / x) * 100).toFixed(0)}%`);
const linhas: string[][] = [];
for (const fam of ['fantasma', 'gramado', 'irregular']) {
  linhas.push([`**${fam.toUpperCase()}** (corpos-quadro com algum item)`, pc(a, a.sujoPor[fam] ?? 0).toFixed(2) + '%', pc(b, b.sujoPor[fam] ?? 0).toFixed(2) + '%', melhora(pc(a, a.sujoPor[fam] ?? 0), pc(b, b.sujoPor[fam] ?? 0)), '', '']);
  const nomes = [...new Set([...Object.keys(a.contas), ...Object.keys(b.contas)])].filter((n) => (a.contas[n] ?? b.contas[n])!.familia === fam)
    .sort((x, y) => (a.contas[y]?.quadros ?? 0) - (a.contas[x]?.quadros ?? 0));
  for (const n of nomes) {
    const x = a.contas[n], y = b.contas[n], px = x ? pc(a, x.quadros) : 0, py = y ? pc(b, y.quadros) : 0, u = (x ?? y)!.unidade;
    linhas.push([n, px.toFixed(2) + '%', py.toFixed(2) + '%', melhora(px, py), `${((x?.episodios ?? 0) / a.partidas).toFixed(1)} → ${((y?.episodios ?? 0) / b.partidas).toFixed(1)}`, `${(x?.pior ?? 0).toFixed(1)}${u} → ${(y?.pior ?? 0).toFixed(1)}${u}`]);
  }
}
linhas.push(['**CORPOS-QUADRO LIMPOS** (nenhum item)', (a.limpos * 100).toFixed(2) + '%', (b.limpos * 100).toFixed(2) + '%', `${b.limpos >= a.limpos ? '+' : '−'}${Math.abs((b.limpos - a.limpos) * 100).toFixed(1)} pp`, '', '']);
const cab = ['item', 'antes', 'depois', 'mudou', 'vezes por partida', 'pior caso'];
if (md) { console.log(`| ${cab.join(' | ')} |\n|${cab.map(() => '---').join('|')}|`); for (const l of linhas) console.log(`| ${l.join(' | ')} |`); }
else for (const l of [cab, ...linhas]) console.log(l[0]!.replace(/\*\*/g, '').padEnd(52), l[1]!.padStart(8), l[2]!.padStart(8), l[3]!.padStart(7), ' ', l[4]!.padEnd(16), l[5]);
console.log(`\n${a.partidas} × ${b.partidas} partidas · ${(a.corposQuadro / 1800).toFixed(0)} × ${(b.corposQuadro / 1800).toFixed(0)} min de corpo em cena`);
