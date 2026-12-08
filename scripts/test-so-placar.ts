/**
 * test-so-placar.ts — a régua do SÓ PLACAR (Etapa 8, server/src/lib/partida/soPlacar.ts).
 *   npx tsx scripts/test-so-placar.ts            (RMM=0 pula a medida do runMatchMinute)
 *
 *  1. IGUAL AO MOTOR: por diferença de força (−20 a +20), a vitória da casa, o empate e os gols de cada lado batem com
 *     a curva medida no motor de posses (server/smartfield/niveis_curva.json): ±5 pp e ±0,15 gol (a curva tem
 *     800 partidas por diferença: o desvio dela é ~1,6 pp).
 *  2. O FIO É DA PARTIDA: mesma partida = mesmo placar; uma rodada simulada em outra ordem, ou com partidas a mais
 *     antes, dá os mesmos placares.
 *  3. UMA LIGA INTEIRA (20 times, forças de 68 a 85 como as das ligas do aparelho, turno e returno): gols por partida,
 *     vitória da casa e empates, contra as metas da bancada (server/smartfield/bancada.py).
 *  4. A PARTIDA DO AUSENTE: o runMatchMinute (modo auto) sozinho, medido nas mesmas diferenças, e com o só placar
 *     por cima (src/match/ausenteSoPlacar.ts, ligado em 07/12): o placar é o do só placar, um evento por gol, autor
 *     em campo e nunca o goleiro, os outros eventos (cartões, lesões) ficam, mesma partida = mesmo resultado.
 */
(globalThis as { import?: { meta?: { env?: Record<string, string> } } }).import = { meta: { env: {} } };
import { readFileSync } from 'node:fs';
import { mediaDeGols, placarSoPlacar } from '../server/src/lib/partida/soPlacar';
import { simAiVersusAi, syntheticOpponentStrength } from '../src/match/leagueStandingsPatch';

type Linha = { vitoria_casa: number; empate: number; gols_casa: number; gols_fora: number };
const curva = JSON.parse(readFileSync('server/smartfield/niveis_curva.json', 'utf8')).curva as Record<string, Linha>;

let falhas = 0;
const check = (nome: string, ok: boolean, detalhe = '') => {
  if (!ok) falhas += 1;
  console.log(`${ok ? '✓' : '✗'} ${nome}${detalhe ? ` — ${detalhe}` : ''}`);
};
const pct = (x: number, n: number) => (100 * x) / n;

// ── 1. igual ao motor ────────────────────────────────────────────────────────────────────────────────────────────
console.log('1) SÓ PLACAR × MOTOR, por diferença de força (20.000 partidas por diferença)');
console.log('   dif   vitória (só placar | motor)   empate (só placar | motor)   gols casa       gols fora');
let pior = { v: 0, e: 0, g: 0 };
for (const [k, m] of Object.entries(curva).sort((a, b) => Number(a[0]) - Number(b[0]))) {
  const d = Number(k);
  const N = 20000;
  let v = 0, e = 0, gh = 0, ga = 0;
  for (let i = 0; i < N; i++) {
    const p = placarSoPlacar({ competicao: 'regua', casa: `c${i}`, fora: `f${i}`, data: d, forcaCasa: 70 + d / 2, forcaFora: 70 - d / 2 });
    v += p.casa > p.fora ? 1 : 0; e += p.casa === p.fora ? 1 : 0; gh += p.casa; ga += p.fora;
  }
  const dv = pct(v, N) - m.vitoria_casa, de = pct(e, N) - m.empate;
  const dg = Math.max(Math.abs(gh / N - m.gols_casa), Math.abs(ga / N - m.gols_fora));
  pior = { v: Math.max(pior.v, Math.abs(dv)), e: Math.max(pior.e, Math.abs(de)), g: Math.max(pior.g, dg) };
  console.log(`   ${String(d).padStart(3)}   ${pct(v, N).toFixed(1).padStart(5)} | ${m.vitoria_casa.toFixed(1).padStart(5)} (${dv >= 0 ? '+' : ''}${dv.toFixed(1)})`
    + `        ${pct(e, N).toFixed(1).padStart(5)} | ${m.empate.toFixed(1).padStart(5)} (${de >= 0 ? '+' : ''}${de.toFixed(1)})`
    + `        ${(gh / N).toFixed(2)} | ${m.gols_casa.toFixed(2)}    ${(ga / N).toFixed(2)} | ${m.gols_fora.toFixed(2)}`);
}
check('vitória da casa igual à do motor (±5 pp)', pior.v <= 5, `pior ${pior.v.toFixed(1)} pp`);
check('empate igual ao do motor (±5 pp)', pior.e <= 5, `pior ${pior.e.toFixed(1)} pp`);
check('gols de cada lado iguais aos do motor (±0,15)', pior.g <= 0.15, `pior ${pior.g.toFixed(2)}`);
const m0 = mediaDeGols(70, 70);
check('a média em forças iguais é a do motor', Math.abs(m0.casa - curva['0']!.gols_casa) < 0.1 && Math.abs(m0.fora - curva['0']!.gols_fora) < 0.1,
  `${m0.casa.toFixed(2)} × ${m0.fora.toFixed(2)}`);

// ── 2. o fio é da partida ────────────────────────────────────────────────────────────────────────────────────────
console.log('\n2) O FIO DE SORTEIO É DA PARTIDA');
const times = Array.from({ length: 20 }, (_, i) => `ia-${i}`);
const rodada = times.flatMap((c, i) => times.filter((_, j) => j !== i).map((f) => ({ c, f })));
const jogar = (lista: typeof rodada) => new Map(lista.map(({ c, f }) => {
  const r = simAiVersusAi({ teamId: c, name: c, played: 0, points: 0, goalsFor: 0, goalsAgainst: 0 },
    { teamId: f, name: f, played: 0, points: 0, goalsFor: 0, goalsAgainst: 0 }, { competicao: 'liga-x', data: '2026-12-07' });
  return [`${c}|${f}`, `${r.scoreHome}-${r.scoreAway}`];
}));
const a = jogar(rodada);
const b = jogar([...rodada].reverse());
// a tabela muda no meio (pontos/gols), e o placar não pode mudar por isso: a força não é a tabela.
const c2 = new Map(rodada.map(({ c, f }) => {
  const r = simAiVersusAi({ teamId: c, name: c, played: 9, points: 27, goalsFor: 30, goalsAgainst: 2 },
    { teamId: f, name: f, played: 9, points: 0, goalsFor: 1, goalsAgainst: 25 }, { competicao: 'liga-x', data: '2026-12-07' });
  return [`${c}|${f}`, `${r.scoreHome}-${r.scoreAway}`];
}));
const iguais = (x: Map<string, string>, y: Map<string, string>) => [...x].every(([k, v]) => y.get(k) === v);
check(`mesma partida, mesmo placar (${rodada.length} partidas, duas vezes)`, iguais(a, jogar(rodada)));
check('a ordem da rodada não muda nada (de trás pra frente)', iguais(a, b));
check('a tabela não muda o placar (o líder não ganha por ser líder)', iguais(a, c2));
const outraData = jogar(rodada.map((x) => x)); // mesma data → igual; outra data → outro fio
const d2 = new Map(rodada.map(({ c, f }) => {
  const r = simAiVersusAi({ teamId: c, name: c, played: 0, points: 0, goalsFor: 0, goalsAgainst: 0 },
    { teamId: f, name: f, played: 0, points: 0, goalsFor: 0, goalsAgainst: 0 }, { competicao: 'liga-x', data: '2026-12-14' });
  return [`${c}|${f}`, `${r.scoreHome}-${r.scoreAway}`];
}));
const difs = [...outraData].filter(([k, v]) => d2.get(k) !== v).length;
check('outra data, outro sorteio (o returno não repete o turno)', difs > rodada.length * 0.5, `${difs}/${rodada.length} placares mudaram`);

// ── 3. uma liga inteira ──────────────────────────────────────────────────────────────────────────────────────────
console.log('\n3) UMA LIGA INTEIRA (20 times, turno e returno, 50 temporadas)');
let jogos = 0, gols = 0, vc = 0, emp = 0;
const forcas = times.map(syntheticOpponentStrength);
for (let t = 0; t < 50; t++) {
  for (const { c, f } of rodada) {
    const r = simAiVersusAi({ teamId: c, name: c, played: 0, points: 0, goalsFor: 0, goalsAgainst: 0 },
      { teamId: f, name: f, played: 0, points: 0, goalsFor: 0, goalsAgainst: 0 }, { competicao: `liga-${t}`, data: t });
    jogos += 1; gols += r.scoreHome + r.scoreAway; vc += r.scoreHome > r.scoreAway ? 1 : 0; emp += r.scoreHome === r.scoreAway ? 1 : 0;
  }
}
console.log(`   forças dos 20 times: ${Math.min(...forcas)}–${Math.max(...forcas)}`);
console.log(`   gols por partida ${(gols / jogos).toFixed(2)} · vitória da casa ${pct(vc, jogos).toFixed(1)}% · empates ${pct(emp, jogos).toFixed(1)}%`);
check('gols por partida na meta da bancada (2,555–3,123, medida [OF])', gols / jogos >= 2.555 && gols / jogos <= 3.123);
check('vitória da casa na meta da bancada (41,8–48,4%, medida [OF])', pct(vc, jogos) >= 41.8 && pct(vc, jogos) <= 48.4);
check('empates na orientação da bancada (22–30%)', pct(emp, jogos) >= 22 && pct(emp, jogos) <= 30);

// ── 4. o runMatchMinute ──────────────────────────────────────────────────────────────────────────────────────────
async function medirRunMatchMinute() {
  if (process.env.RMM === '0') return;
  const { advanceMatchToPostgame } = await import('../src/engine/matchBulk');
  const { pitchPlayersFromLineup } = await import('../src/engine/pitchFromLineup');
  const { aplicarSoPlacarNoAusente } = await import('../src/match/ausenteSoPlacar');
  let errosAusente = 0, golsAusente = 0, semAutor = 0;
  const N = Number(process.env.RMM_N ?? 120);
  const POS = ['GOL', 'ZAG', 'ZAG', 'LE', 'LD', 'VOL', 'MC', 'MEI', 'PE', 'PD', 'ATA'];
  const SLOTS = ['gol', 'zag1', 'zag2', 'le', 'ld', 'vol', 'mc1', 'mc2', 'pe', 'pd', 'ata'];
  const elenco = (ovr: number) => POS.map((pos, i) => ({
    id: `h-${i}`, num: i + 1, name: `${pos}-${i}`, pos, archetype: 'profissional', behavior: 'equilibrado',
    zone: pos === 'GOL' ? 'gol' : pos === 'ZAG' ? 'defesa' : pos === 'LE' ? 'lateral_esq' : pos === 'LD' ? 'lateral_dir' : /P[ED]|ATA/.test(pos) ? 'ataque' : 'meio',
    attrs: { passe: ovr, marcacao: ovr, velocidade: ovr, drible: ovr, finalizacao: ovr, fisico: ovr, tatico: ovr, mentalidade: ovr, confianca: ovr, fairPlay: ovr },
    fatigue: 0, injuryRisk: 0, evolutionXp: 0, outForMatches: 0,
  }));
  console.log(`\n4) A PARTIDA DO AUSENTE — runMatchMinute sozinho (antes) e com o só placar (agora) × MOTOR, ${N} por diferença`);
  for (const d of [-10, 0, 10]) {
    let v = 0, e = 0, gh = 0, ga = 0;
    let av = 0, ae = 0, agh = 0, aga = 0;
    for (let i = 0; i < N; i++) {
      const sq = elenco(72 + d / 2) as never[];
      const porId = Object.fromEntries((sq as { id: string }[]).map((p) => [p.id, p]));
      const lineup = Object.fromEntries(SLOTS.map((s, k) => [s, (sq[k] as { id: string }).id]));
      const snapshot = {
        minute: 0, homeScore: 0, awayScore: 0, possession: 'home', ball: { x: 50, y: 50 }, events: [], phase: 'playing', mode: 'auto',
        homeFormationScheme: '4-3-3', homePlayers: pitchPlayersFromLineup(lineup, porId as never, '4-3-3'), homeStats: {}, homePlayerSlot: {},
        awayPlayers: [], impactEvents: [], matchLineupBySlot: {}, homeImpactLedger: [], awayImpactLedger: [], substitutionsUsed: 0, travelKm: 0,
        homeName: 'CAS', awayName: 'VIS', homeShort: 'CAS', awayShort: 'VIS',
      } as never;
      const out = advanceMatchToPostgame({
        snapshot, homeRoster: sq, allPlayers: porId as never, crowdSupport: 70, tacticalMentality: 50,
        opponentStrength: 72 - d / 2, awayShort: 'VIS',
      } as never);
      const s = out.snapshot as { homeScore: number; awayScore: number };
      v += s.homeScore > s.awayScore ? 1 : 0; e += s.homeScore === s.awayScore ? 1 : 0; gh += s.homeScore; ga += s.awayScore;
      // agora: o só placar por cima (usuário em casa nos pares, fora nos ímpares; a força dele é a do elenco)
      const emCasa = i % 2 === 0;
      const fu = 72 + d / 2, fa = 72 - d / 2;
      const fio = { competicao: 'regua-ausente', casa: emCasa ? 'usr' : `adv${i}`, fora: emCasa ? `adv${i}` : 'usr', data: `${d}|${i}`,
        usuarioEmCasa: emCasa, forcaUsuario: fu, forcaAdversario: fa };
      const r = aplicarSoPlacarNoAusente(out.snapshot as never, fio);
      const sp = placarSoPlacar({ competicao: fio.competicao, casa: fio.casa, fora: fio.fora, data: fio.data,
        forcaCasa: emCasa ? fu : fa, forcaFora: emCasa ? fa : fu });
      const snapA = r.snapshot as unknown as { homeScore: number; awayScore: number; events: { kind: string; playerId?: string }[]; homePlayers: { playerId: string; role: string }[] };
      const meus = emCasa ? sp.casa : sp.fora, deles = emCasa ? sp.fora : sp.casa;
      const evGols = snapA.events.filter((x) => x.kind === 'goal_home');
      const outros = (out.snapshot as unknown as { events: { kind: string }[] }).events.filter((x) => !x.kind.startsWith('goal_')).length;
      const papel = new Map(snapA.homePlayers.map((h) => [h.playerId, h.role]));
      const ok = r.casa === sp.casa && r.fora === sp.fora && snapA.homeScore === meus && snapA.awayScore === deles
        && evGols.length === meus && snapA.events.filter((x) => x.kind === 'goal_away').length === deles
        && evGols.every((x) => !!x.playerId && papel.has(x.playerId) && papel.get(x.playerId) !== 'gk')
        && snapA.events.filter((x) => !x.kind.startsWith('goal_')).length === outros
        && JSON.stringify(aplicarSoPlacarNoAusente(out.snapshot as never, fio)) === JSON.stringify(r);
      errosAusente += ok ? 0 : 1; golsAusente += evGols.length; semAutor += evGols.filter((x) => !x.playerId).length;
      // pelo lado do usuário (a diferença d é a força dele − a do adversário)
      av += meus > deles ? 1 : 0; ae += meus === deles ? 1 : 0; agh += meus; aga += deles;
    }
    const m = curva[String(d)]!;
    console.log(`   dif ${String(d).padStart(3)}: vitória ${pct(v, N).toFixed(1)}% (motor ${m.vitoria_casa}) · empate ${pct(e, N).toFixed(1)}% (motor ${m.empate})`
      + ` · gols ${(gh / N).toFixed(2)} × ${(ga / N).toFixed(2)} (motor ${m.gols_casa} × ${m.gols_fora})  ← antes`);
    console.log(`            vitória ${pct(av, N).toFixed(1)}% · empate ${pct(ae, N).toFixed(1)}% · gols ${(agh / N).toFixed(2)} × ${(aga / N).toFixed(2)}  ← agora (metade em casa, metade fora)`);
  }
  check('ausente: placar = só placar, um evento por gol, autor em campo e não goleiro, cartões/lesões ficam, determinístico',
    errosAusente === 0, `${errosAusente} erro(s) em ${3 * N} partidas; ${golsAusente} gols do usuário, ${semAutor} sem autor`);
}

// ── 5. a fórmula da Liga Global ──────────────────────────────────────────────────────────────────────────────────
// supabase/functions/global-league-tick (e o espelho server/src/services/globalLeague/simulate.ts), quando os dois
// times não têm escalação sincronizada: λ = max(0,2; 1,4 ± (d + 3)/16), Poisson. Conta exata, sem nota.
function formulaDaLigaGlobal() {
  const pois = (l: number, k: number) => { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; };
  console.log('\n5) A FÓRMULA DA LIGA GLOBAL (Edge, sem escalação sincronizada) × MOTOR — conta exata, sem nota');
  for (const d of [-20, -10, 0, 10, 20]) {
    const lh = Math.max(0.2, 1.4 + (d + 3) / 16), la = Math.max(0.2, 1.4 - (d + 3) / 16);
    let v = 0, e = 0;
    for (let i = 0; i < 15; i++) for (let j = 0; j < 15; j++) { const p = pois(lh, i) * pois(la, j); if (i > j) v += p; else if (i === j) e += p; }
    const m = curva[String(d)]!;
    console.log(`   dif ${String(d).padStart(3)}: vitória ${(100 * v).toFixed(1)}% (motor ${m.vitoria_casa}) · empate ${(100 * e).toFixed(1)}% (motor ${m.empate})`
      + ` · gols ${lh.toFixed(2)} × ${la.toFixed(2)} (motor ${m.gols_casa} × ${m.gols_fora})`);
  }
}
formulaDaLigaGlobal();

medirRunMatchMinute().then(() => {
  console.log(falhas ? `\n🔴 ${falhas} item(ns) reprovado(s)` : '\n🟢 passou');
  process.exit(falhas ? 1 : 0);
}).catch((e) => { console.error(e); process.exit(1); });
