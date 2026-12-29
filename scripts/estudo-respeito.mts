/** Estudo: quanto cada coisa paga de EXP hoje e o ritmo do Respeito por perfil. `npm run estudo:respeito` */
import { LEGENDS_CUP_PHASE_EXP, EXP_MULTIPLIER_CAP } from '../src/match/legendsCup/legendsCupModel';
import { LIGA_OLE_ROUND_REWARDS } from '../src/match/ligaOle/ligaOleModel';
import { STARTER_EXP_TIERS } from '../src/onboarding/rollStarterExp';
import { EXP_UPGRADE_COSTS } from '../src/clubStructures/expCosts';
import { trilhaGratis } from '../src/eventos/eventos';
import { computeCareerTier } from '../src/systems/careerTiers';
import { MEDALHAS, PONTOS_DO_DEGRAU } from '../src/respeito/medalhas';
import { NIVEIS, TETO_POR_DIA } from '../src/respeito/respeito';
import { expBaseDaPartida } from '../src/systems/economy';
import { sorteador } from '../src/elenco/elencoVivo';

const soma = (x: readonly number[]) => x.reduce((a, b) => a + b, 0);
const nf = (n: number) => Math.round(n).toLocaleString('pt-BR');
const vitoria = expBaseDaPartida(2, true); // creditQuickPlan: 2 gols, vitória, sem bônus nem sequência
const cup = soma(LEGENDS_CUP_PHASE_EXP);
const linhas: [string, number][] = [
  ['Vitória comum (2 gols)', vitoria], ['Passe grátis inteiro (30 níveis)', soma(trilhaGratis().map((p) => p.exp))],
  ['Campanha campeã da Liga Olé', soma(LIGA_OLE_ROUND_REWARDS)], ['1ª campanha campeã da Legends Cup', cup], ['Legends Cup no teto (depois do 1º título)', cup * EXP_MULTIPLIER_CAP],
  ['Todas as estruturas até o nível 3', soma(Object.values(EXP_UPGRADE_COSTS).map((c) => c.level1to2 + c.level2to3))],
];
console.log('EXP HOJE'); for (const [k, v] of linhas) console.log(`  ${k.padEnd(40)} ${nf(v).padStart(14)}  = ${nf(v / vitoria)} vitórias`);
const peso = soma(STARTER_EXP_TIERS.map((t) => t.weight));
console.log('  Sorteio de boas-vindas:'); for (const t of STARTER_EXP_TIERS) console.log(`    ${((t.weight / peso) * 100).toFixed(0).padStart(3)}% começam com ${nf(t.amount)} na carteira (carreira zero)`);
console.log(`  Cargo depois de 1 Legends Cup: ${computeCareerTier(cup).name}; depois de 2: ${computeCareerTier(cup * 3).name}; para Lenda: ${Math.ceil((250e6 - cup) / (cup * EXP_MULTIPLIER_CAP)) + 1} copas`);

// Dias (típicos) até cada tipo de medalha, por perfil. Suposição de ritmo, não medição: calibrar com jogador real.
const PERFIS = [
  { nome: 'Casual (2 por dia, 4 dias)', jogos: 2, dias: 4 / 7, v: 0.45, treino: 0.5, ritmo: 3 },
  { nome: 'Regular (5 por dia, 6 dias)', jogos: 5, dias: 6 / 7, v: 0.55, treino: 1, ritmo: 1.4 },
  { nome: 'Dedicado (12 por dia)', jogos: 12, dias: 1, v: 0.6, treino: 1, ritmo: 1 },
];
const ESPERA = { chao: 6, corre: 40, respeito: 130, lenda: 420 } as const;
console.log('\nRESPEITO: dia em que cada nível chega (com a história no ar; mediana de 60 sorteios)');
for (const p of PERFIS) {
  const quando: number[][] = NIVEIS.map(() => []);
  for (let k = 0; k < 60; k++) {
    const r = sorteador(`${p.nome}|${k}`);
    const med = MEDALHAS.map((m) => ({ em: -Math.log(1 - r()) * ESPERA[m.degrau] * p.ritmo, v: PONTOS_DO_DEGRAU[m.degrau] })).sort((a, b) => a.em - b.em);
    let pts = 0, n = 0, i = 0;
    for (let d = 1; d <= 1500 && n < 9; d++) {
      if (r() < p.dias) { let h = r() < p.treino ? 8 : 0; for (let j = 0; j < p.jogos; j++) h += r() < p.v ? (r() < 0.2 ? 25 : 10) : 2; pts += Math.min(TETO_POR_DIA, h); }
      while (i < med.length && med[i]!.em <= d) pts += med[i++]!.v;
      while (n < 9 && pts >= NIVEIS[n]!) quando[n++]!.push(d);
    }
  }
  console.log(`  ${p.nome.padEnd(30)} ${quando.map((q, i) => `N${i + 1}:${q.length ? q.sort((a, b) => a - b)[q.length >> 1] : '—'}`).join('  ')}`);
}
