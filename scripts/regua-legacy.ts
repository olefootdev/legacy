/**
 * RÉGUA DO LEGACY — a nota da partida de 0 a 10 (docs/match-engine/LEGACY-BETA-PLANO.md §5, 09/12).
 *
 * Toca N partidas reais do motor no coreógrafo (o mesmo campo do LEGACY LIVE, ritmo da tela) e dá nota a 10 itens
 * de mesmo peso. Os itens 1–7 são medidos aqui, no campo. Os itens 8–10 dependem do navegador e do manager (decisão
 * com consequência, tempo de tela, produção) e vêm de `scripts/regua-legacy-manual.json`, conferido à mão a cada fase
 * — a régua diz de onde veio cada nota.
 *
 *   1 REAÇÃO        o rival mais perto do ponto do passe vai nele quando a bola sai? (atraso do 1º passo; antecipar = 0)
 *   2 CONTINUIDADE  saltos da bola e dos jogadores, bola parada sem ninguém
 *   3 CONSTRUÇÃO    posses com 5+ passes seguidos E 35 m+ de avanço rumo ao gol, vistas no campo
 *   4 CRUZAMENTO    cruzamentos por time (no plano) e bola de cabeça vista no campo
 *   5 SEM BOLA      opções de passe de quem tem a bola, jogadores perdidos, linha de 4 junta
 *   6 DUELOS        disputas de corpo por partida (rival a menos de 1,5 m de quem tem a bola, indo nele)
 *   7 GOLEIRO       goleiro de frente pra bola no campo dele
 *   8–10            manuais (ver o JSON)
 *
 *   npm run regua:legacy                (30 partidas; o arquivo dos planos vem no 1º argumento)
 *   NOTA 8 = média ≥ 8, nenhum item < 6 e as 10 partidas assistidas sem "erro de IA" em aberto.
 */
import { readFileSync, existsSync } from 'node:fs';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { montarFichas } from '../src/partidaViva/escalacao';
import { msParaMostrar } from '../src/partidaViva/cronograma';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { fatorDoMinuto } from '../src/partidaViva/ritmo';
import { comprimirEventos } from '../src/partidaViva/compressao';
import { C, L } from '../src/partidaViva/fisica';
import { difAng, rumo, virarCorpo } from '../src/partidaViva/corpo';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan, MatchPlanEvent } from '../src/match/quickPlanTypes';

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const arquivo = process.argv[2] ?? 'olefoot-legacy.json';
const partidas = JSON.parse(readFileSync(arquivo, 'utf8')) as Entrada[];
const PASSOS_POR_MINUTO = Math.round(1.1 / DT);
const media = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);
const pct = (v: number[], p: number) => { if (!v.length) return 0; const o = [...v].sort((a, b) => a - b); return o[Math.min(o.length - 1, Math.floor(p * o.length))]!; };
/** Nota linear: `bom` vale 10, `ruim` vale 0 (funciona nos dois sentidos). */
const nota = (v: number, bom: number, ruim: number) => Math.max(0, Math.min(10, 10 * (v - ruim) / (bom - ruim)));

interface M {
  reacoes: number[]; passesNaPosse: number[]; construcoes: number; cruzamentos: number; cabecadas: number; cruzamentosNoPlano: number; cabeceiosNoPlano: number;
  amostrasDono: number; comDuasOpcoes: number; amostrasTime: number; perdidos: number; linhaJunta: number; amostrasLinha: number;
  duelos: number; saltos: number; parada: number; passosEmJogo: number; goleiroDeCostas: number; goleiroAmostras: number;
}

function tocar(e: Entrada, n: number): M {
  const CLASSES = ['regista', 'maestro', 'ponta_driblador', 'velocista', 'box_to_box', 'matador', undefined];
  const perfil = (i: number) => ({ classe: CLASSES[(i + n) % CLASSES.length], passe: 70 + ((i * 7 + n) % 25), drible: 65 + ((i * 11 + n) % 30) });
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20, classe: perfil(i).classe }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20, classe: perfil(i + 3).classe }))),
  ].map((f, i) => ({ ...f, passe: perfil(i).passe, drible: perfil(i).drible }));
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  const m: M = { reacoes: [], passesNaPosse: [], construcoes: 0, cruzamentos: 0, cabecadas: 0, cruzamentosNoPlano: 0, cabeceiosNoPlano: 0, amostrasDono: 0, comDuasOpcoes: 0, amostrasTime: 0, perdidos: 0, linhaJunta: 0, amostrasLinha: 0, duelos: 0, saltos: 0, parada: 0, passosEmJogo: 0, goleiroDeCostas: 0, goleiroAmostras: 0 };

  // No plano: cruzamentos e cabeceios (posse comum + cadeias dos lances).
  for (const j of e.plan.jogadas ?? []) for (const a of j.acoes ?? []) { if (a.t === 'cruzamento') m.cruzamentosNoPlano++; if (a.t === 'cabeceio') m.cabeceiosNoPlano++; }
  for (const ev of e.plan.events) for (const a of ev.cadeia?.acoes ?? []) { if (a.t === 'cruzamento') m.cruzamentosNoPlano++; if (a.t === 'cabeceio') m.cabeceiosNoPlano++; }

  const jogadas = new Map((e.plan.jogadas ?? []).map((j) => [j.m, j] as const));
  const angs = new Map<string, number>(co.corpos.map((c) => [c.f.id, c.f.lado === 'home' ? Math.PI / 2 : -Math.PI / 2]));
  let minuto = 0, placarCasa = 0, placarFora = 0, medindo = false;
  // Reação: o passe que saiu e ainda espera o 1º passo de quem recebe.
  let esperando: { para: (typeof co.corpos)[number]; x1: number; z1: number; t0: number } | null = null;
  // Construção: passes seguidos do mesmo time até a bola trocar de lado.
  let ladoDaPosse: 'home' | 'away' | null = null, passes = 0, x0Posse = 0, avancoMax = 0;
  const prof = (lado: 'home' | 'away', x: number) => (lado === 'home' ? x : C - x);
  // A posse acabou: entra na conta; é CONSTRUÇÃO com 5+ passes e 35 m+ rumo ao gol.
  const fecharPosse = () => { if (passes) { m.passesNaPosse.push(passes); if (passes >= 5 && avancoMax >= 35) m.construcoes++; } };
  // Duelo: um encontro conta uma vez (o mesmo par só conta de novo depois de 3 s separados).
  const encontros = new Map<string, number>();
  let ultimo: { bola: { x: number; z: number }; pos: Map<string, { x: number; z: number }> } | null = null;
  // (o corte de transmissão — bola parada, reinício — reposiciona de propósito: não é salto)
  let corteVisto = co.corteEm;

  const passo = () => {
    {
      const q = co.quadro(1);
      for (const j of q.jogadores) {
        const a = virarCorpo(angs.get(j.f.id) ?? 0, j, q, DT);
        angs.set(j.f.id, a);
        if (medindo && j.f.slot === 'gol' && !co.festa && co.t >= co.entradaAte) {
          const gx = j.f.lado === 'home' ? 0 : C;
          if (Math.abs(co.bola.x - gx) < 45 && Math.hypot(co.bola.x - j.x, co.bola.z - j.z) > 1.5) {
            m.goleiroAmostras++;
            if (Math.abs(difAng(rumo(co.bola.x - j.x, co.bola.z - j.z), a)) > Math.PI / 2) m.goleiroDeCostas++;
          }
        }
      }
    }
    const vooAntes = co.voo, hAntes = co.bola.h, donoAntes = co.dono;
    co.passo();
    if (!medindo || co.festa || co.t < co.entradaAte) { ultimo = null; return; }
    const vivos = co.corpos.filter((c) => !co.expulsos.has(c));
    m.passosEmJogo++;

    // 2 CONTINUIDADE: salto da bola fora do voo (> 5 m num décimo) ou de um jogador (> 1,6 m), bola parada sem ninguém.
    // (como a régua da partida: o corte de transmissão reposiciona de propósito e não conta)
    const cortou = co.corteEm !== corteVisto;
    corteVisto = co.corteEm;
    if (ultimo && !cortou) {
      if (!co.voo && !vooAntes && Math.hypot(co.bola.x - ultimo.bola.x, co.bola.z - ultimo.bola.z) > 5) m.saltos++;
      for (const c of vivos) { const p = ultimo.pos.get(c.f.id); if (p && Math.hypot(c.x - p.x, c.z - p.z) > 1.6) m.saltos++; }
    }
    ultimo = { bola: { x: co.bola.x, z: co.bola.z }, pos: new Map(vivos.map((c) => [c.f.id, { x: c.x, z: c.z }])) };
    const perto = Math.min(...vivos.map((c) => Math.hypot(c.x - co.bola.x, c.z - co.bola.z)));
    if (!co.voo && co.bola.h < 0.3 && perto > 2.5 && !vivos.some((c) => { const dx = co.bola.x - c.x, dz = co.bola.z - c.z, d = Math.hypot(dx, dz); return d < 25 && d > 0.01 && (c.vx * dx + c.vz * dz) / d > 2; })) m.parada++;

    // Voo novo: passe (reação de quem recebe, construção) ou bola de cabeça.
    if (co.voo && co.voo !== vooAntes) {
      const v = co.voo;
      if (hAntes > 1.5) m.cabecadas++;
      if (v.para && !v.chute && !v.rola && v.de && v.para.f.lado === v.de.f.lado) {
        const lado = v.de.f.lado;
        if (lado !== ladoDaPosse) { if (ladoDaPosse) fecharPosse(); ladoDaPosse = lado; passes = 0; x0Posse = prof(lado, v.x0); avancoMax = 0; }
        passes++;
        avancoMax = Math.max(avancoMax, prof(lado, v.x1) - x0Posse);
        // 1 REAÇÃO: o rival mais perto do ponto onde a bola vai cair (3–25 m dele). Já indo pra lá quando a bola sai = 0 (antecipou).
        if (Math.hypot(v.x1 - v.x0, v.z1 - v.z0) > 8) {
          const rival = vivos.filter((c) => c.f.lado !== lado && c.f.slot !== 'gol').map((c) => ({ c, d: Math.hypot(c.x - v.x1, c.z - v.z1) })).filter((o) => o.d > 3 && o.d < 25).sort((a, b) => a.d - b.d)[0];
          if (rival) esperando = { para: rival.c, x1: v.x1, z1: v.z1, t0: co.t };
        }
        if (v.altura > 1.8 && Math.abs(v.z0 - L / 2) > L * 0.28 && (lado === 'home' ? v.x0 > C * 0.66 : v.x0 < C * 0.34)) m.cruzamentos++;
      }
    }
    // A posse mudou de lado (o dono agora é do outro time).
    if (co.dono && co.dono !== donoAntes && ladoDaPosse && co.dono.f.lado !== ladoDaPosse) { fecharPosse(); ladoDaPosse = co.dono.f.lado; passes = 0; x0Posse = prof(ladoDaPosse, co.bola.x); avancoMax = 0; }
    // 1 REAÇÃO: o rival começou a ir pro ponto do passe (> 1,5 m/s na direção dele) ou já está nele.
    if (esperando) {
      const r = esperando.para, dx = esperando.x1 - r.x, dz = esperando.z1 - r.z, d = Math.hypot(dx, dz);
      if (d < 2 || (r.vx * dx + r.vz * dz) / Math.max(d, 0.01) > 1.5) { m.reacoes.push(co.t - esperando.t0); esperando = null; }
      else if (co.t - esperando.t0 > 3) { m.reacoes.push(3); esperando = null; }
    }

    // 5 SEM BOLA: opções de passe de quem tem a bola (companheiro a 8–30 m com a linha livre de rival a 2 m).
    if (co.dono && !co.voo && co.posicionados.size === 0 && co.t >= co.reinicioAte) {
      const d0 = co.dono, rivais = vivos.filter((c) => c.f.lado !== d0.f.lado);
      let opcoes = 0;
      for (const c of vivos) {
        if (c === d0 || c.f.lado !== d0.f.lado) continue;
        const dx = c.x - d0.x, dz = c.z - d0.z, dd = Math.hypot(dx, dz);
        if (dd < 8 || dd > 30) continue;
        const livre = !rivais.some((o) => { const t = Math.max(0, Math.min(1, ((o.x - d0.x) * dx + (o.z - d0.z) * dz) / (dd * dd))); return Math.hypot(d0.x + t * dx - o.x, d0.z + t * dz - o.z) < 2; });
        if (livre) opcoes++;
      }
      m.amostrasDono++;
      if (opcoes >= 2) m.comDuasOpcoes++;
      // 6 DUELOS: um rival a menos de 1,5 m de quem tem a bola, indo nele.
      for (const o of rivais) {
        const dx = d0.x - o.x, dz = d0.z - o.z, dd = Math.hypot(dx, dz);
        const k = `${d0.f.id}|${o.f.id}`;
        if (dd < 1.5 && (o.vx * dx + o.vz * dz) / Math.max(dd, 0.01) > 0.5) { if (co.t - (encontros.get(k) ?? -99) > 3) m.duelos++; encontros.set(k, co.t); }
      }
    }
    // 5 SEM BOLA: perdidos (a mais de 25 m da âncora E da bola) e a linha de 4 junta (desvio ≤ 3 m), a cada 1 s.
    if (Math.round(co.t / DT) % 10 === 0 && co.posicionados.size === 0) {
      for (const lado of ['home', 'away'] as const) {
        const time = vivos.filter((c) => c.f.lado === lado && c.f.slot !== 'gol');
        for (const c of time) { m.amostrasTime++; if (Math.hypot(c.x - c.ancora.x, c.z - c.ancora.z) > 25 && Math.hypot(c.x - co.bola.x, c.z - co.bola.z) > 25) m.perdidos++; }
        const linha = time.filter((c) => /^(zag|lat|ld|le|zd|ze)/i.test(c.f.slot)).slice(0, 4);
        if (linha.length >= 3) {
          const xm = media(linha.map((c) => c.x));
          m.amostrasLinha++;
          if (Math.sqrt(media(linha.map((c) => (c.x - xm) ** 2))) <= 3) m.linhaJunta++;
        }
      }
    }
  };
  let acumulado = 0;
  const esperar = (passosDeRelogio: number) => {
    for (let i = 0; i < passosDeRelogio; i++) {
      acumulado += DT * co.escalaDoTempo();
      while (acumulado >= DT) { passo(); acumulado -= DT; }
    }
  };
  const quadro = (extra: Partial<QuadroAoVivo>): QuadroAoVivo => {
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === minuto);
    return {
      minuto, fase: 'playing', placarCasa, placarFora, momento: e.plan.momentum_curve[Math.max(0, minuto - 1)] ?? 50,
      lance: null, gol: null, narracao: [],
      posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null,
      jogada: jogadas.get(minuto) ?? null,
      ...extra,
    };
  };
  const entregar = (q: QuadroAoVivo) => entregarQuadro(co, q, []);
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  medindo = true;
  for (minuto = 1; minuto <= 90; minuto++) {
    entregar(quadro({}));
    for (const ev of comprimirEventos(e.plan.events.filter((x) => x.minute === minuto))) {
      const base = ev.kind.replace(/_(home|away)$/, '');
      if (base === 'goal' && ev.cadeia) {
        entregar(quadro({ gol: { chave: `g-${minuto}-${ev.actor_id}`, nome: 'x', lado: ev.actor_side, actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg } }));
        for (let i = 0; i < 160; i++) passo();
        if (ev.actor_side === 'home') placarCasa++; else placarFora++;
        entregar(quadro({}));
      } else if (ev.cadeia || base === 'red') {
        entregar(quadro({ lance: ev as MatchPlanEvent }));
        esperar(Math.max(10, Math.round(msParaMostrar(ev.cadeia) / 1000 / DT)));
      }
    }
    entregar(quadro({}));
    esperar(Math.round(PASSOS_POR_MINUTO * fatorDoMinuto(jogadas.get(minuto))));
  }
  if (ladoDaPosse) fecharPosse();
  return m;
}

const todas: M[] = partidas.map((e, n) => tocar(e, n));
const soma = (k: keyof M) => todas.reduce((s, x) => s + (x[k] as number), 0);
const N = todas.length;
const reacoes = todas.flatMap((x) => x.reacoes);
const posses = todas.flatMap((x) => x.passesNaPosse);
const reac50 = pct(reacoes, 0.5), reac90 = pct(reacoes, 0.9);
const comCinco = posses.filter((p) => p >= 5).length / Math.max(1, posses.length);
const construcao = soma('construcoes') / Math.max(1, posses.length);
const cruzPorTime = soma('cruzamentosNoPlano') / N / 2;
const cabecaPorPartida = soma('cabecadas') / N;
const opcoes = soma('comDuasOpcoes') / Math.max(1, soma('amostrasDono'));
const perdidos = soma('perdidos') / Math.max(1, soma('amostrasTime'));
const linhaJunta = soma('linhaJunta') / Math.max(1, soma('amostrasLinha'));
const duelos = soma('duelos') / N;
const saltos = soma('saltos') / N;
const parada = soma('parada') / Math.max(1, soma('passosEmJogo'));
const deCostas = soma('goleiroDeCostas') / Math.max(1, soma('goleiroAmostras'));

type Item = { n: number; nome: string; valor: string; nota: number; meta: string; fonte: 'campo' | 'manual' };
const itens: Item[] = [
  { n: 1, nome: 'Reação (rival indo no passe)', valor: `mediana ${reac50.toFixed(2)} s · p90 ${reac90.toFixed(2)} s`, nota: (nota(reac50, 0, 0.8) + nota(reac90, 0.25, 1.5)) / 2, meta: 'mediana ≤ 0 · p90 ≤ 0,25 s', fonte: 'campo' },
  { n: 2, nome: 'Continuidade (saltos, bola sem ninguém)', valor: `${saltos.toFixed(1)} saltos/partida · parada ${(parada * 100).toFixed(1)}%`, nota: (nota(saltos, 0, 10) + nota(parada, 0, 0.03)) / 2, meta: '0 saltos · ≤ 0,5% parada', fonte: 'campo' },
  { n: 3, nome: 'Construção (5+ passes e 35 m+ rumo ao gol)', valor: `${(construcao * 100).toFixed(1)}% de ${posses.length} posses (5+ passes: ${(comCinco * 100).toFixed(1)}%) · média ${media(posses).toFixed(1)} passes`, nota: nota(construcao, 0.12, 0), meta: '≥ 12%', fonte: 'campo' },
  { n: 4, nome: 'Cruzamento e cabeceio', valor: `${cruzPorTime.toFixed(1)} cruzamentos/time no plano · ${(soma('cruzamentos') / N).toFixed(1)} vistos · ${cabecaPorPartida.toFixed(1)} bolas de cabeça/partida`, nota: (nota(cruzPorTime, 10, 0) + nota(cabecaPorPartida, 6, 0)) / 2, meta: '≥ 10 cruzamentos/time · ≥ 6 cabeçadas vistas', fonte: 'campo' },
  { n: 5, nome: 'Sem bola (opções, perdidos, linha)', valor: `2+ opções ${(opcoes * 100).toFixed(0)}% · perdidos ${(perdidos * 100).toFixed(1)}% · linha junta ${(linhaJunta * 100).toFixed(0)}%`, nota: (nota(opcoes, 0.8, 0.3) + nota(perdidos, 0, 0.05) + nota(linhaJunta, 0.9, 0.4)) / 3, meta: '≥ 80% · 0% · ≥ 90%', fonte: 'campo' },
  { n: 6, nome: 'Duelos visíveis', valor: `${duelos.toFixed(1)} por partida`, nota: nota(duelos, 25, 0), meta: '≥ 25', fonte: 'campo' },
  { n: 7, nome: 'Goleiro de frente pra bola', valor: `de costas ${(deCostas * 100).toFixed(1)}% do tempo`, nota: nota(deCostas, 0, 0.1), meta: '0%', fonte: 'campo' },
];
// 8–10: conferidos à mão (navegador e manager), com a data e o porquê.
const MANUAL = 'scripts/regua-legacy-manual.json';
const manual = existsSync(MANUAL) ? (JSON.parse(readFileSync(MANUAL, 'utf8')) as { itens: { n: number; nome: string; nota: number; porque: string; data: string }[] }) : { itens: [] };
for (const x of manual.itens) itens.push({ n: x.n, nome: x.nome, valor: `${x.porque} (${x.data})`, nota: x.nota, meta: 'ver o plano §5', fonte: 'manual' });

console.log(`\nRÉGUA DO LEGACY — ${N} partidas no campo (docs/match-engine/LEGACY-BETA-PLANO.md §5)\n`);
for (const i of itens.sort((a, b) => a.n - b.n)) console.log(`${i.nota >= 8 ? '✓' : i.nota >= 6 ? '~' : '✗'} ${String(i.n).padStart(2)} ${i.nome.padEnd(42)} ${i.nota.toFixed(1).padStart(4)}  ${i.valor}  [meta ${i.meta}${i.fonte === 'manual' ? ' · manual' : ''}]`);
const notaFinal = media(itens.map((i) => i.nota));
const pior = Math.min(...itens.map((i) => i.nota));
console.log(`\nNOTA ${notaFinal.toFixed(1)} / 10 · pior item ${pior.toFixed(1)} · ${itens.length} itens${itens.length < 10 ? ' (faltam itens manuais)' : ''}`);
console.log(notaFinal >= 8 && pior >= 6 ? '✓ nota 8 atingida (falta conferir 10 partidas assistidas)' : '✗ ainda não é nota 8');
