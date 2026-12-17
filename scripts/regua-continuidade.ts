/**
 * RÉGUA DA CONTINUIDADE — Etapa 0 do roadmap (docs/match-engine/ROADMAP.md).
 *
 * O que o fundador viu (06/12): "a bola está num lugar e de repente está em outro". A régua da partida dava 10 no fio
 * da bola porque mede saltos DENTRO do campo; esta mede o que o olho vê ENTRE as coisas, no mesmo ritmo da tela:
 *   - FIO ENTRE COISAS: quando chega a posse do minuto ou um lance, a que distância a bola está de onde a coisa nova
 *     começa (o pé de quem faz a 1ª ação, ou o `inicio` da cadeia do lance). Corte de transmissão é contado à parte.
 *   - VELOCIDADE DA BOLA: P50/P95/P99 da bola andando (m/s de jogo), fora a comemoração. Real: passe 15–25, chute ~30.
 *   - REINÍCIO VISÍVEL: tiro de meta e saída com a bola chegando ao lugar à vista (sem corte nos 3 s depois).
 *   - PAPEL QUE PISCA: jogador que troca de papel sem bola e volta ao anterior em ≤ 1,5 s (A→B→A), SEM um evento que
 *     explique (a bola mudar de pé — passe, roubo —, corte, bola parada armada — a trava de compromisso do roadmap deixa trocar na hora).
 *     `papel_pisca_bruto` conta todos.
 *   - CORTES: por partida, com a bola em jogo × bola parada.
 *   - GRAFO DE PAPÉIS: papel→papel do 2D (`server/smartfield/bancada/grafo-papeis.dot`) e quem troca > 3 vezes em 1 s.
 *
 *   python3 scripts/gerar-planos-estresse.py /tmp/olefoot-cont.json 30 && npx tsx scripts/regua-continuidade.ts /tmp/olefoot-cont.json
 *   RITMO=lances (padrão) | completa — o orçamento de tela por minuto (1,1 s ou 2,6 s).
 *   MODO=relampago | estendido — ETAPA 5: o diretor (src/partidaViva/diretor.ts) na ordem do aparelho: o minuto toca o
 *   trecho do roteiro (ponte, pré-roll, jogo) pelo tempo dele e SÓ DEPOIS vem o lance; só os lances do roteiro entram em
 *   cena. O fio é medido nos lances mostrados (a ponte corta sob a vinheta: não conta como corte em jogo).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { montarFichas } from '../src/partidaViva/escalacao';
import { msParaMostrar } from '../src/partidaViva/cronograma';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { fatorDoMinuto } from '../src/partidaViva/ritmo';
import { comprimirEventos, origemDoLance } from '../src/partidaViva/compressao';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import { ESPERA_CENA_MAX_MS, ESPERA_MAX_MS } from '../src/partidaViva/relogio';
import { msDoTrecho, roteiroDaPartida, VINHETA_MS, type ModoDeAssistir } from '../src/partidaViva/diretor';
import { chaveDoMomento } from '../src/partida3d/momentos3d';
import type { MatchPlan, MatchPlanEvent, JogadaDoPlano } from '../src/match/quickPlanTypes';

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const arquivo = process.argv[2] ?? '/tmp/olefoot-cont.json';
const partidas = JSON.parse(readFileSync(arquivo, 'utf8')) as Entrada[];
const S_POR_MINUTO = process.env.RITMO === 'completa' ? 2.6 : 1.1;
const PASSOS_POR_MINUTO = Math.round(S_POR_MINUTO / DT);
const MODO = (process.env.MODO === 'relampago' || process.env.MODO === 'estendido' ? process.env.MODO : null) as ModoDeAssistir | null;

interface Medida {
  fioPosse: number[]; fioLance: number[]; fioCorte: number;
  /** Etapa 3.2: até onde a jogada do lance começa de verdade (`origemDoLance`: antes da compressão; a ponte voa dali). */
  fioLanceMostra: number[];
  /** Etapa 5: o fio dos lances com a BOLA ROLANDO (a posse do lance não começa num reinício — tiro de meta, escanteio, lateral, falta, impedimento: esses têm corte de bola parada). */
  fioLanceRolando: number[];
  /** Etapa 5: quanto o relógio esperou a posse do pré-roll acabar (s de jogo). */
  esperaPreRoll: number;
  /** C3 (estudo da cronologia): o relógio espera o lance em cena (RelogioDaPartida.segurarCena). */
  esperaCena: number;
  vel: number[]; velLance: number[]; velChute: number[];
  reinicios: number; reiniciosComCorte: number;
  pisca: number; trocasDePapel: number;
  cortesEmJogo: number; cortesParada: number; tempo: number;
  rajadas: number;
  /** A→B→A com A e B papéis de verdade (sem passar por "sem papel"): o corpo muda de alvo e volta. */
  piscaReal: number;
  /** Todo A→B→A em ≤ 1,5 s, até os que um evento (perda, roubo, corte, bola parada) explica. */
  piscaBruto: number;
}

function tocar(e: Entrada): Medida {
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20 }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20 }))),
  ];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  const m: Medida = { fioPosse: [], fioLance: [], fioLanceMostra: [], fioLanceRolando: [], esperaPreRoll: 0, esperaCena: 0, fioCorte: 0, vel: [], velLance: [], velChute: [], reinicios: 0, reiniciosComCorte: 0, pisca: 0, trocasDePapel: 0, cortesEmJogo: 0, cortesParada: 0, tempo: 0, rajadas: 0, piscaReal: 0, piscaBruto: 0 };
  const trocasRecentes = new Map<string, number[]>();
  // Etapa 3 (minuto inteiro): o minuto pode ter várias posses; `jogada` é a 1ª, `jogadasDoMinuto` todas, em ordem.
  const doMinuto = new Map<number, NonNullable<typeof e.plan.jogadas>>();
  for (const j of e.plan.jogadas ?? []) doMinuto.set(j.m, [...(doMinuto.get(j.m) ?? []), j]);
  const jogadas = new Map([...doMinuto].map(([m, l]) => [m, l[0]!] as const));
  let minuto = 0, placarCasa = 0, placarFora = 0, medindo = false;
  let bolaAntes = { ...co.bola }, corteAntes = co.corteEm;
  // reinício em observação: até quando, e se cortou
  let reinicioAte = -1, reinicioCortou = false;
  // papéis: último papel e o anterior de cada jogador, com a hora da troca
  const papel = new Map<string, { atual: string; antes: string; em: number; noEvento: boolean }>();
  // EVENTO (a trava de compromisso do roadmap deixa o papel trocar na hora): virada de posse, corte, bola parada armada.
  let eventoEm = -9, donoAntes: unknown = null, armadoAntes = false;
  const papeisDe = (): Map<unknown, { tipo: string }> => (co as unknown as { papeis: Map<unknown, { tipo: string }> }).papeis;

  const passo = () => {
    co.passo();
    if (!medindo) return;
    const d = Math.hypot(co.bola.x - bolaAntes.x, co.bola.z - bolaAntes.z);
    const cortou = co.corteEm !== corteAntes;
    if (cortou) { if (co.corteEmJogo) m.cortesEmJogo++; else m.cortesParada++; if (co.t < reinicioAte) reinicioCortou = true; }
    // Etapa 4: o chute tem régua própria (≤ 35 m/s); passe, lançamento e condução ficam em vel / velLance.
    const chuteNoAr = !!(co as unknown as { voo?: { chute?: boolean } }).voo?.chute;
    if (!cortou && !co.festa && d > 0.02) (chuteNoAr ? m.velChute : co.envolvidos ? m.velLance : m.vel).push(d / DT);
    bolaAntes = { ...co.bola }; corteAntes = co.corteEm;
    if (reinicioAte > 0 && co.t >= reinicioAte) { m.reinicios++; if (reinicioCortou) m.reiniciosComCorte++; reinicioAte = -1; }
    const armado = co.posicionados.size > 0 || co.festa;
    // a bola muda de pé (passe, roubo), corte ou bola parada armada: os papéis são relativos a quem tem a bola
    if ((co.dono && co.dono !== donoAntes) || cortou || (armado && !armadoAntes)) eventoEm = co.t;
    if (co.dono) donoAntes = co.dono;
    armadoAntes = armado;
    const noEvento = co.t - eventoEm <= 0.2;
    const ps = papeisDe();
    for (const c of co.corpos) {
      const tipo = ps.get(c)?.tipo ?? '-';
      // Tarefa da jogada no próprio corpo (recebe/tem a bola, alvo da encenação, sai pressionando) também é evento.
      const tarefa = c === co.dono || !!c.alvo || co.voo?.para === c || co.pressionando.has(c);
      const p = papel.get(c.f.id);
      if (!p) { papel.set(c.f.id, { atual: tipo, antes: '', em: co.t, noEvento: noEvento || tarefa }); continue; }
      if (tipo !== p.atual) {
        m.trocasDePapel++;
        transicoes.set(`${p.atual}→${tipo}`, (transicoes.get(`${p.atual}→${tipo}`) ?? 0) + 1);
        const rec = (trocasRecentes.get(c.f.id) ?? []).filter((t) => co.t - t < 1);
        if (!noEvento && !tarefa) rec.push(co.t); // a mesma regra do pisca: troca puxada por evento não é rajada
        trocasRecentes.set(c.f.id, rec);
        if (rec.length === 4) m.rajadas++; // a 4ª troca dentro de 1 s: pisca de verdade
        if (tipo === p.antes && co.t - p.em <= 1.5 && tipo !== '-') {
          m.piscaBruto++;
          if (!noEvento && !tarefa && !p.noEvento) { m.pisca++; if (p.atual !== '-') m.piscaReal++; }
        }
        papel.set(c.f.id, { atual: tipo, antes: p.atual, em: co.t, noEvento: noEvento || tarefa });
      }
    }
  };
  let acumulado = 0;
  const esperar = (n: number) => { for (let i = 0; i < n; i++) { acumulado += DT * co.escalaDoTempo(); while (acumulado >= DT) { passo(); acumulado -= DT; } } };
  const quadro = (extra: Partial<QuadroAoVivo>): QuadroAoVivo => {
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === minuto);
    return {
      minuto, fase: 'playing', placarCasa, placarFora, momento: e.plan.momentum_curve[Math.max(0, minuto - 1)] ?? 50,
      lance: null, gol: null, narracao: [],
      posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null,
      jogada: jogadas.get(minuto) ?? null, jogadasDoMinuto: doMinuto.get(minuto) ?? null,
      // (o aparelho avisa o lance do minuto SEGUINTE — QuickPlanPlayer.aVistaDe(…, cedo) — e o campo se prepara)
      aVista: aVistaCedo(minuto), ...extra,
    };
  };
  const eventosC = comprimirEventos(e.plan.events);
  const aVistaCedo = (m: number): QuadroAoVivo['aVista'] => {
    const ev = eventosC.find((x) => x.minute === m + 1 && x.cadeia?.acoes.length && !x.kind.startsWith('penalty_'));
    return ev && ev.cadeia ? { chave: `${ev.minute}-${ev.kind}-${ev.actor_id ?? ''}`, lado: ev.actor_side, cadeia: ev.cadeia, gol: ev.kind.startsWith('goal_'), autorId: ev.actor_id ?? undefined, cedo: true } : null;
  };
  const pe = (id: string | null | undefined) => (id ? co.corpos.find((c) => c.f.id === id) : undefined);
  /** O fio da posse que chega: a bola até o pé de quem faz a 1ª ação (no ritmo da tela, é o que a bola tem de atravessar). */
  const fioDaPosse = (j: JogadaDoPlano | undefined) => {
    const a = j?.acoes.find((x) => x.de);
    const c = pe(a?.de);
    if (!c || co.festa) return;
    const corteAntesDaPosse = co.corteEm;
    m.fioPosse.push(Math.hypot(co.bola.x - c.x, co.bola.z - c.z));
    if (j && (j.inicio === 'tiro_meta' || j.inicio === 'saida')) { reinicioAte = co.t + 3; reinicioCortou = false; }
    return corteAntesDaPosse;
  };
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  medindo = true;
  if (MODO) { tocarComDiretor(MODO); m.tempo = co.t; return m; }
  function tocarComDiretor(modo: ModoDeAssistir) {
    const r = roteiroDaPartida(eventosC, e.plan.jogadas ?? [], modo, { momento: e.plan.momentum_curve, beats: (e.plan.analyst_beats ?? []).map((b) => b.minute) });
    const emCena = eventosC.filter((x) => r.encenados.has(chaveDoMomento(x)));
    const proxEmCena = (mm: number, cedo: boolean): QuadroAoVivo['aVista'] => {
      const ev = emCena.find((x) => x.minute === (cedo ? mm + 1 : mm) && x.cadeia?.acoes.length && !x.kind.startsWith('penalty_'));
      return ev && ev.cadeia ? { chave: `${ev.minute}-${ev.kind}-${ev.actor_id ?? ''}`, lado: ev.actor_side, cadeia: ev.cadeia, gol: ev.kind.startsWith('goal_'), autorId: ev.actor_id ?? undefined, cedo } : null;
    };
    for (minuto = 1; minuto <= 90; minuto++) {
      const tr = r.minutos.get(minuto) ?? { tipo: 'jogo' as const };
      const posses = tr.posses;
      const extra: Partial<QuadroAoVivo> = {
        diretor: { modo, tipo: tr.tipo, entrada: tr.entrada, inicio: tr.inicio, orcamentos: tr.orcamentos },
        jogada: tr.tipo === 'lance' ? null : posses?.[0] ?? jogadas.get(minuto) ?? null, jogadasDoMinuto: tr.tipo === 'lance' ? null : posses ?? doMinuto.get(minuto) ?? null,
        aVista: proxEmCena(minuto, false) ?? proxEmCena(minuto, true),
      };
      if (tr.tipo !== 'ponte') fioDaPosse(posses?.[0] ?? jogadas.get(minuto));
      entregarQuadro(co, quadro(extra), []);
      // o minuto toca pelo tempo do trecho; o lance vem DEPOIS (como no aparelho)
      const ms = msDoTrecho(r, minuto, jogadas.get(minuto), 1100) + (tr.entrada ? VINHETA_MS : 0);
      esperar(Math.max(1, Math.round(ms / 1000 / DT)));
      // (o relógio espera a posse do pré-roll terminar — RelogioDaPartida.segurar, até ESPERA_MAX_MS)
      // (C3: antes, o minuto espera o lance que ainda está em cena — RelogioDaPartida.segurarCena; RELOGIO_ANTIGO=1 = antes)
      const esperaCena = () => { for (let i = 0; !process.env.RELOGIO_ANTIGO && i < ESPERA_CENA_MAX_MS / 1000 / DT && co.lanceEmCena; i++) { passo(); m.esperaCena += DT; } };
      esperaCena();
      for (let i = 0; i < ESPERA_MAX_MS / 1000 / DT && (tr.tipo === 'preRoll' || tr.tipo === 'lance') && co.posseNoAr; i++) { passo(); m.esperaPreRoll += DT; }
      for (const ev of emCena.filter((x) => x.minute === minuto)) {
        const base = ev.kind.replace(/_(home|away)$/, '');
        if (ev.cadeia?.inicio && !co.festa) {
          const ini = ev.cadeia.inicio;
          m.fioLance.push(Math.hypot(co.bola.x - ini.x, co.bola.z - ini.z));
          const p0 = origemDoLance(ev.cadeia);
          m.fioLanceMostra.push(Math.hypot(co.bola.x - p0.x, co.bola.z - p0.z));
          const propria = (doMinuto.get(minuto) ?? []).find((j) => (j.k ?? 0) === (ev.k ?? 0));
          if (!propria || ['normal', 'roubada', 'saida'].includes(propria.inicio)) m.fioLanceRolando.push(Math.hypot(co.bola.x - p0.x, co.bola.z - p0.z));
        }
        if (base === 'goal' && ev.cadeia) {
          entregarQuadro(co, quadro({ ...extra, gol: { chave: `g-${minuto}-${ev.actor_id}`, nome: 'x', lado: ev.actor_side, actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg } }), []);
          for (let i = 0; i < 160; i++) passo();
          if (ev.actor_side === 'home') placarCasa++; else placarFora++;
          entregarQuadro(co, quadro({ ...extra, aVista: null }), []);
        } else if (base === 'penalty' && ev.cadeia) {
          entregarQuadro(co, quadro({ ...extra, lance: ev }), []);
          for (let i = 0; i < 130; i++) passo();
        } else if (ev.cadeia || base === 'red') {
          const c0 = co.corteEm;
          entregarQuadro(co, quadro({ ...extra, lance: ev as MatchPlanEvent }), []);
          esperar(Math.max(10, Math.round(msParaMostrar(ev.cadeia) / 1000 / DT)));
          esperaCena();
          if (co.corteEm !== c0) m.fioCorte++;
        }
      }
    }
  }
  for (minuto = 1; minuto <= 90; minuto++) {
    const j = jogadas.get(minuto);
    fioDaPosse(j);
    entregarQuadro(co, quadro({}), []);
    for (const ev of comprimirEventos(e.plan.events.filter((x) => x.minute === minuto))) {
      const base = ev.kind.replace(/_(home|away)$/, '');
      if (ev.cadeia?.inicio && !co.festa) {
        const ini = ev.cadeia.inicio;
        // o plano fala no campo da casa atacando pra +x (a cadeia já vem nesse sistema)
        m.fioLance.push(Math.hypot(co.bola.x - ini.x, co.bola.z - ini.z));
        const p0 = origemDoLance(ev.cadeia);
        m.fioLanceMostra.push(Math.hypot(co.bola.x - p0.x, co.bola.z - p0.z));
      }
      if (base === 'goal' && ev.cadeia) {
        entregarQuadro(co, quadro({ gol: { chave: `g-${minuto}-${ev.actor_id}`, nome: 'x', lado: ev.actor_side, actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg } }), []);
        for (let i = 0; i < 160; i++) passo();
        if (ev.actor_side === 'home') placarCasa++; else placarFora++;
        entregarQuadro(co, quadro({}), []);
      } else if (base === 'penalty' && ev.cadeia) {
        entregarQuadro(co, quadro({ lance: ev }), []);
        for (let i = 0; i < 130; i++) passo();
      } else if (ev.cadeia || base === 'red') {
        const c0 = co.corteEm;
        entregarQuadro(co, quadro({ lance: ev as MatchPlanEvent }), []);
        esperar(Math.max(10, Math.round(msParaMostrar(ev.cadeia) / 1000 / DT)));
        if (co.corteEm !== c0) m.fioCorte++;
      }
    }
    entregarQuadro(co, quadro({}), []);
    esperar(Math.round(PASSOS_POR_MINUTO * fatorDoMinuto(j)));
  }
  m.tempo = co.t;
  for (const [k, v] of co.subtiposVistos) vistosNoCampo.set(k, (vistosNoCampo.get(k) ?? 0) + v);
  return m;
}

/** papel→papel do 2D, somado em todas as partidas (vai pro grafo). */
const transicoes = new Map<string, number>();
/** INTELIGÊNCIA NO CAMPO (16/12): o que o campo encenou do motor — corridas, segunda bola, goleiro, rasteiro, corta-luz. */
const vistosNoCampo = new Map<string, number>();
const pc = (v: number[], q: number) => { if (!v.length) return NaN; const o = [...v].sort((a, b) => a - b); return o[Math.min(o.length - 1, Math.floor(q * o.length))]!; };
const t0 = Date.now();
const res = partidas.map(tocar);
const N = res.length;
const junta = (k: keyof Medida) => res.flatMap((r) => r[k] as number[]);
const soma = (k: keyof Medida) => res.reduce((s, r) => s + (r[k] as number), 0);
const fioP = junta('fioPosse'), fioL = junta('fioLance'), fioM = junta('fioLanceMostra'), fioR = junta('fioLanceRolando'), vel = junta('vel'), velL = junta('velLance'), velC = junta('velChute');
const acima = (v: number[], x: number) => (100 * v.filter((d) => d > x).length) / Math.max(1, v.length);
const linhas = {
  fio_posse_mediana: pc(fioP, 0.5), fio_posse_acima25: acima(fioP, 25),
  fio_lance_mediana: pc(fioL, 0.5), fio_lance_acima25: acima(fioL, 25),
  fio_lance_mostra_mediana: pc(fioM, 0.5), fio_lance_mostra_acima25: acima(fioM, 25),
  ...(MODO ? { espera_preroll_s_por_partida: soma('esperaPreRoll') / N, espera_cena_s_por_partida: soma('esperaCena') / N, fio_rolando_mediana: pc(fioR, 0.5), fio_rolando_acima25: acima(fioR, 25), fio_rolando_pct: (100 * fioR.length) / Math.max(1, fioM.length) } : {}),
  vel_p50: pc(vel, 0.5), vel_p95: pc(vel, 0.95), vel_p99: pc(vel, 0.99), vel_lance_p95: pc(velL, 0.95), vel_chute_p95: pc(velC, 0.95),
  reinicio_com_corte: (100 * soma('reiniciosComCorte')) / Math.max(1, soma('reinicios')),
  papel_pisca_bruto: (100 * soma('piscaBruto')) / Math.max(1, soma('trocasDePapel')),
  papel_pisca: (100 * soma('pisca')) / Math.max(1, soma('trocasDePapel')),
  papel_pisca_real: (100 * soma('piscaReal')) / Math.max(1, soma('trocasDePapel')),
  cortes_em_jogo: soma('cortesEmJogo') / N, cortes_parada: soma('cortesParada') / N,
  papel_rajada_por_partida: soma('rajadas') / N,
};
console.log(`\nRÉGUA DA CONTINUIDADE — ${N} partidas, ${MODO ? `diretor: ${MODO}` : `ritmo ${S_POR_MINUTO} s/minuto`} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
const meta: Record<string, [string, (v: number) => boolean]> = {
  fio_posse_mediana: ['< 8 m', (v) => v < 8], fio_posse_acima25: ['< 10%', (v) => v < 10],
  fio_lance_mediana: ['< 8 m', (v) => v < 8], fio_lance_acima25: ['< 10%', (v) => v < 10],
  fio_lance_mostra_mediana: ['< 8 m', (v) => v < 8], fio_lance_mostra_acima25: ['< 10%', (v) => v < 10],
  fio_rolando_mediana: ['< 8 m', (v) => v < 8], fio_rolando_acima25: ['< 10%', (v) => v < 10],
  vel_p95: ['≤ 28 m/s', (v) => v <= 28], vel_p99: ['≤ 35 m/s', (v) => v <= 35], vel_lance_p95: ['≤ 28 m/s (sem o chute)', (v) => v <= 28], vel_chute_p95: ['≤ 35 m/s', (v) => v <= 35],
  reinicio_com_corte: ['< 20%', (v) => v < 20], papel_pisca: ['< 1%', (v) => v < 1], papel_rajada_por_partida: ['0', (v) => v === 0], cortes_em_jogo: ['0', (v) => v === 0],
};
let ok = 0, tot = 0;
for (const [k, v] of Object.entries(linhas)) {
  const mt = meta[k];
  const passa = mt ? mt[1](v) : undefined;
  if (mt) { tot++; ok += passa ? 1 : 0; }
  console.log(`${passa === undefined ? ' ' : passa ? '✓' : '✗'} ${k.padEnd(22)} ${Number.isFinite(v) ? v.toFixed(1).padStart(7) : '    —'}  ${mt ? `(meta ${mt[0]})` : ''}`);
}
console.log(`\ncontinuidade: ${ok}/${tot} metas`);
console.log(`encenado no campo (por partida): ${[...vistosNoCampo].sort().map(([k, v]) => `${k} ${(v / N).toFixed(1)}`).join(' · ') || '—'}`);
{
  const total = [...transicoes.values()].reduce((a, b) => a + b, 0) || 1;
  const maior = Math.max(1, ...transicoes.values());
  const arestas = [...transicoes.entries()].sort((a, b) => b[1] - a[1]).filter(([, c]) => c / total >= 0.001).map(([k, c]) => {
    const [de, para] = k.split('→');
    return `  "${de}" -> "${para}" [label="${((100 * c) / total).toFixed(1)}%", penwidth=${(1 + (6 * c) / maior).toFixed(1)}];`;
  });
  mkdirSync('server/smartfield/bancada', { recursive: true });
  writeFileSync('server/smartfield/bancada/grafo-papeis.dot', `digraph papeis {\n  rankdir=LR; node [shape=box, fontname=Helvetica];\n${arestas.join('\n')}\n}\n`);
  console.log(`grafo dos papéis em server/smartfield/bancada/grafo-papeis.dot (${transicoes.size} transições)`);
}
if (process.env.JSON) console.log(JSON.stringify(linhas));
