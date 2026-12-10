/**
 * RÉGUA DO ARCO DO JOGADOR (LEGACY 5 · F7 inovar 6, 10/12).   npx tsx scripts/estudo-arco.ts node_modules/olefoot-diretor.json
 *
 * Nos planos do motor, com o diretor do aparelho (mesmas funções):
 *   A1 gols sofridos pelo manager que nasceram de um erro de alguém (o culpado: desarmado, perdeu a bola, fez a falta);
 *   A2 desses, quantos têm lance de volta do culpado no plano (gol, assistência, chute, roubada que vira chance);
 *   A3 desses, quantos o diretor põe na tela (Relâmpago e Estendido) — meta ≥ 90%;
 *   A4 a redenção nunca vem antes do erro, e nunca é de outro jogador (conferência das funções).
 * SEM_ARCO=1 = o diretor sem saber dos arcos (o antes).
 */
import { readFileSync } from 'node:fs';
import { comprimirEventos } from '../src/partidaViva/compressao';
import { chaveDoMomento } from '../src/partida3d/momentos3d';
import { roteiroDaPartida, type ModoDeAssistir } from '../src/partidaViva/diretor';
import { arcosDaPartida } from '../src/partidaViva/arco';
import type { JogadaDoPlano, MatchPlan } from '../src/match/quickPlanTypes';

const arquivo = process.argv[2] ?? 'node_modules/olefoot-diretor.json';
const planos = (JSON.parse(readFileSync(arquivo, 'utf8')) as { plan: MatchPlan }[]).map((x) => x.plan);

let gols = 0, comCulpado = 0, comVolta = 0, ruins = 0;
const naTela: Record<string, number> = { relampago: 0, estendido: 0 };
const papeis: Record<string, number> = {};
const erros: Record<string, number> = {};
for (const p of planos) {
  const jogadas = (p.jogadas ?? []) as JogadaDoPlano[];
  const evs = comprimirEventos(p.events);
  gols += evs.filter((e) => e.kind === 'goal_away').length;
  const arcos = arcosDaPartida(evs, jogadas, 'home');
  comCulpado += arcos.length;
  for (const a of arcos) {
    erros[a.erro] = (erros[a.erro] ?? 0) + 1;
    if (!a.redencao) continue;
    comVolta++;
    papeis[a.papel!] = (papeis[a.papel!] ?? 0) + 1;
    if (a.redencao.minute <= a.gol.minute || a.redencao.actor_side !== 'home') ruins++;
  }
  for (const modo of ['relampago', 'estendido'] as ModoDeAssistir[]) {
    const r = roteiroDaPartida(evs, jogadas, modo, { beats: (p.analyst_beats ?? []).map((b) => b.minute), momento: p.momentum_curve, arcos: process.env.SEM_ARCO ? [] : arcos });
    // (uma redenção por partida é a meta do diretor: conta a partida que tinha uma e a mostrou)
    if (arcos.some((a) => a.redencao) && arcos.some((a) => a.redencao && r.encenados.has(chaveDoMomento(a.redencao)))) naTela[modo]!++;
  }
}
const partidasComVolta = planos.filter((p) => arcosDaPartida(comprimirEventos(p.events), (p.jogadas ?? []) as JogadaDoPlano[]).some((a) => a.redencao)).length;
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '—');
console.log(`RÉGUA DO ARCO — ${planos.length} partidas, ${gols} gols sofridos pelo manager`);
console.log(`  A1 gol sofrido com culpado: ${comCulpado} (${pct(comCulpado, gols)}) · ${JSON.stringify(erros)}`);
console.log(`  A2 culpado com lance de volta no plano: ${comVolta} (${pct(comVolta, comCulpado)}) · ${JSON.stringify(papeis)} · partidas com redenção: ${partidasComVolta}`);
for (const m of ['relampago', 'estendido']) console.log(`  A3 ${m}: redenção na tela em ${naTela[m]}/${partidasComVolta} (${pct(naTela[m]!, partidasComVolta)})   meta ≥ 90%`);
console.log(`  A4 redenção antes do erro ou de outro time: ${ruins}   meta 0`);
