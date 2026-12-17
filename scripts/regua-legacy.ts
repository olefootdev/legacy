/**
 * RÉGUA DO LEGACY — a nota da partida de 0 a 10 (docs/match-engine/LEGACY-BETA-PLANO.md §5, 09/12).
 *
 * Toca N partidas reais do motor no coreógrafo (o mesmo campo do LEGACY LIVE, ritmo da tela) e dá nota a 10 itens
 * de mesmo peso. Os itens 1–7 são medidos aqui, no campo. Os itens 8–10 dependem do navegador e do manager (decisão
 * com consequência, tempo de tela, produção) e vêm de `scripts/regua-legacy-manual.json`, conferido à mão a cada fase
 * — a régua diz de onde veio cada nota.
 *
 *   1 REAÇÃO        um dos 2 rivais mais perto do ponto do passe vai nele quando a bola sai? (atraso do 1º passo; antecipar = 0)
 *   2 CONTINUIDADE  saltos da bola e dos jogadores, bola parada sem ninguém
 *   3 CONSTRUÇÃO    plano §4 Fase 4: toda partida mostra 1+ jogada de 5+ passes até o chute, inteira; e os subtipos encenados (tabela, enfiada, inversão, recuo)
 *   4 CRUZAMENTO    cruzamentos por time (no plano) e o cabeceio visto depois de cada cruzamento na tela (≥ 90%)
 *   5 SEM BOLA      opções de passe de quem tem a bola, jogadores perdidos, linha de 4 junta
 *   6 DUELOS        disputas de corpo por partida (rival a menos de 1,5 m de quem tem a bola, indo nele)
 *   7 GOLEIRO       goleiro de frente pra bola no campo dele
 *   8–10            manuais (ver o JSON)
 *
 *   npm run regua:legacy                (30 partidas; o arquivo dos planos vem no 1º argumento; N=10 só as 10 primeiras)
 *   Toca como o aparelho: o LEGACY LIVE no Estendido, com o diretor (MODO=relampago | MODO=sem = o ritmo antigo).
 *   NOTA 8 = média ≥ 8, nenhum item < 6 e as 10 partidas assistidas sem "erro de IA" em aberto.
 */
import { arcosDaPartida } from '../src/partidaViva/arco';
import { readFileSync, existsSync } from 'node:fs';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { montarFichas } from '../src/partidaViva/escalacao';
import { msParaMostrar } from '../src/partidaViva/cronograma';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { fatorDoMinuto } from '../src/partidaViva/ritmo';
import { comprimirEventos } from '../src/partidaViva/compressao';
import { ESPERA_MAX_MS } from '../src/partidaViva/relogio';
import { msDoTrecho, roteiroDaPartida, VINHETA_MS, type ModoDeAssistir } from '../src/partidaViva/diretor';
import { chaveDoMomento } from '../src/partida3d/momentos3d';
import { C, L } from '../src/partidaViva/fisica';
import { difAng, rumo, virarCorpo } from '../src/partidaViva/corpo';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan, MatchPlanEvent } from '../src/match/quickPlanTypes';

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const DIAGL = new Map<string, number>();
const DUMP = process.env.DUMP ? process.env.DUMP.split(':').map(Number) : null;
const DIAGO = new Map<string, number>();
const arquivo = process.argv[2] ?? 'olefoot-legacy.json';
const partidas = (JSON.parse(readFileSync(arquivo, 'utf8')) as Entrada[]).slice(Number(process.env.DE) || 0, Number(process.env.N) || undefined);
const PASSOS_POR_MINUTO = Math.round(1.1 / DT);
/** Como o aparelho toca (09/12): o LEGACY LIVE abre no Estendido, com o diretor. MODO=sem = o ritmo antigo (uma posse por minuto). */
const MODO: ModoDeAssistir | null = process.env.MODO === 'sem' ? null : process.env.MODO === 'relampago' ? 'relampago' : 'estendido';
const media = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);
const pct = (v: number[], p: number) => { if (!v.length) return 0; const o = [...v].sort((a, b) => a - b); return o[Math.min(o.length - 1, Math.floor(p * o.length))]!; };
/** Nota linear: `bom` vale 10, `ruim` vale 0 (funciona nos dois sentidos). */
const nota = (v: number, bom: number, ruim: number) => Math.max(0, Math.min(10, 10 * (v - ruim) / (bom - ruim)));

const FALTAS = { n: 0 };
const ORIGEM = new Map<string, number>();
const DFALTA: string[] = [];
/** DEBUG_ROUBO=1: de onde vem a roubada sem bote. */
const ROUBOS = new Map<string, number>();
/** DEBUG_REACAO=1: de onde vem a reação lenta (> 0,25 s). */
const DIAGS = new Map<string, [number, number]>();
const DIAGL3 = new Map<string, [number, number]>();
const DIAGO2 = new Map<string, number>();
const DIAGO3 = new Map<string, [number, number]>();
let donoOpc: unknown = null, donoOpcDesde = 0;
process.on('exit', () => { if (process.env.DIAG_OPC3) { const tot = [...DIAGO3.values()].reduce((a, b) => a + b[0], 0); for (const [k, [n, ok]] of [...DIAGO3].sort()) console.log(`${k}: ${(n / tot * 100).toFixed(1)}% das amostras · 2+ opções ${(ok / n * 100).toFixed(0)}%`); } });
process.on('exit', () => { if (process.env.DIAG_OPC2 || process.env.DIAG_OPC4 || process.env.DIAG_OPC6) { const tot = [...DIAGO2.values()].reduce((a, b) => a + b, 0); for (const [k, n] of [...DIAGO2].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`${(n / tot * 100).toFixed(1)}% ${k}`); } });
process.on('exit', () => { if (process.env.DIAG_LINHA3) for (const [k, [n, a]] of [...DIAGL3].sort()) console.log(`${k}: ${n} amostras · aberta ${(a / n * 100).toFixed(0)}%`); });
const DIAG = (k: string, t: number) => { if (!process.env.DEBUG_REACAO) return; const v = DIAGS.get(k) ?? [0, 0]; v[0]++; if (t > 0.25) v[1]++; DIAGS.set(k, v); };
interface M {
  reacoes: number[]; passesNaPosse: number[]; construcoes: number; cruzComCabeca: number; subtipos: number; perigosas: number; cruzamentos: number; cabecadas: number; cruzamentosNoPlano: number; cabeceiosNoPlano: number;
  amostrasDono: number; comDuasOpcoes: number; amostrasTime: number; perdidos: number; linhaJunta: number; amostrasLinha: number;
  duelos: number; saltos: number; parada: number; passosEmJogo: number; goleiroDeCostas: number; goleiroAmostras: number;
  // LEGACY 5 · F1 (10/12) — o duelo com corpo: queda com contato, roubada com bote, sem trava.
  tombos: number; tombosSemContato: number; botes: number; boteVirouDominio: number; roubadas: number; roubadasComBote: number; travas: number; tiposDeBote: Set<string>; trancos: number; trancosLonge: number; roletas: number;
}

function tocar(e: Entrada, n: number): M {
  const CLASSES = ['regista', 'maestro', 'ponta_driblador', 'velocista', 'box_to_box', 'matador', undefined];
  const perfil = (i: number) => ({ classe: CLASSES[(i + n) % CLASSES.length], passe: 70 + ((i * 7 + n) % 25), drible: 65 + ((i * 11 + n) % 30) });
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20, classe: perfil(i).classe }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20, classe: perfil(i + 3).classe }))),
  ].map((f, i) => ({ ...f, passe: perfil(i).passe, drible: perfil(i).drible }));
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  const m: M = { reacoes: [], passesNaPosse: [], construcoes: 0, cruzComCabeca: 0, subtipos: 0, perigosas: 0, cruzamentos: 0, cabecadas: 0, cruzamentosNoPlano: 0, cabeceiosNoPlano: 0, amostrasDono: 0, comDuasOpcoes: 0, amostrasTime: 0, perdidos: 0, linhaJunta: 0, amostrasLinha: 0, duelos: 0, saltos: 0, parada: 0, passosEmJogo: 0, goleiroDeCostas: 0, goleiroAmostras: 0, tombos: 0, tombosSemContato: 0, botes: 0, boteVirouDominio: 0, roubadas: 0, roubadasComBote: 0, travas: 0, tiposDeBote: new Set(), trancos: 0, trancosLonge: 0, roletas: 0 };
  // F1: cada gesto de contato é conferido na hora em que sai (o 3D toca o que o coreógrafo manda).
  const BOTES = new Set(['desarme', 'carrinho', 'falta', 'boteEmPe', 'ombro']);
  const botesRecentes: { t: number; id: string; lado: string; valido: boolean; falta?: boolean }[] = [];
  if (process.env.DEBUG_ROUBO) {
    let dono = co.dono;
    Object.defineProperty(co, 'dono', { configurable: true, get: () => dono, set: (v) => { if (v && v !== dono) (co as unknown as { _origem?: string })._origem = (new Error().stack ?? '').split(/\r?\n/).slice(2, 4).map((l) => l.replace(/^.*[\\/]/, '').replace(/\)$/, '')).join(' < '); dono = v; } });
  }
  if (process.env.DEBUG_FALTA) {
    const p0 = co.perseguir.bind(co);
    co.perseguir = (au, vi, seg, enc) => {
      const d0 = au && vi ? Math.hypot(au.x - vi.x, au.z - vi.z) : -1;
      let trocou = 0; const t0 = co.t;
      p0(au, vi, seg, enc);
      const meu = au?.alvo;
      co.depois(Math.min(seg, 0.5), () => { if (au && au.alvo !== meu) trocou = 1; });
      co.depois(seg, () => DFALTA.push(`P seg=${seg.toFixed(1)} d0=${d0.toFixed(1)} dfim=${au && vi ? Math.hypot(au.x - vi.x, au.z - vi.z).toFixed(1) : '-'} trocou=${trocou} va=${au ? au.vmax.toFixed(1) : '-'} enc=${enc ? 1 : 0} gk=${au?.f.slot}`));
    };
    const c0 = co.contato.bind(co);
    co.contato = (au, vi, faz, max) => {
      const t0 = co.t, d0 = au && vi ? Math.hypot(au.x - vi.x, au.z - vi.z) : -1;
      c0(au, vi, (tocou) => { if (new Error().stack?.includes('falta') || true) DFALTA.push(`${tocou ? 'T' : 'n'} d0=${d0.toFixed(1)} dfim=${au && vi ? Math.hypot(au.x - vi.x, au.z - vi.z).toFixed(1) : '-'} dt=${(co.t - t0).toFixed(1)} va=${au ? Math.hypot(au.vx, au.vz).toFixed(1) : '-'} vv=${vi ? Math.hypot(vi.vx, vi.vz).toFixed(1) : '-'} alvo=${au?.alvo ? Math.hypot(au.alvo.x - (vi?.x ?? 0), au.alvo.z - (vi?.z ?? 0)).toFixed(1) : 'null'}`); faz(tocou); }, max);
    };
  }
  const gesto0 = co.gesto.bind(co);
  co.gesto = (c, g) => {
    if (medindo && c && !co.festa && !co.expulsos.has(c)) {
      if (g === 'falta') { FALTAS.n++; if (process.env.DEBUG_ORIGEM) { const k = (new Error().stack ?? '').split(/\r?\n/).slice(2, 5).map((l) => l.replace(/^.*[\\/]/, '').replace(/:\d+\)?$/, '')).join('<'); ORIGEM.set(k, (ORIGEM.get(k) ?? 0) + 1); } }
      if (g === 'roleta') m.roletas++;
      if (g === 'tranco') { m.trancos++; const d = Math.min(...co.corpos.filter((o) => o.f.lado !== c.f.lado && !co.expulsos.has(o)).map((o) => Math.hypot(o.x - c.x, o.z - c.z))); if (d > 1.5) m.trancosLonge++; }
      if (g === 'tombo') {
        m.tombos++;
        const d = Math.min(...co.corpos.filter((o) => o.f.lado !== c.f.lado && !co.expulsos.has(o)).map((o) => Math.hypot(o.x - c.x, o.z - c.z)));
        if (d > 1.2) m.tombosSemContato++;
      } else if (BOTES.has(g)) {
        m.botes++; m.tiposDeBote.add(g);
        // (o 3D troca o bote de quem já é o dono por um domínio: mixamo3d.ts — o bote some)
        const virou = g === 'desarme' && co.dono === c;
        if (virou) m.boteVirouDominio++;
        botesRecentes.push({ t: co.t, id: c.f.id, lado: c.f.lado, valido: !virou, falta: g === 'falta' });
      }
    }
    gesto0(c, g);
  };
  const parados = new Map<string, number>();

  // No plano: cruzamentos e cabeceios (posse comum + cadeias dos lances).
  for (const j of e.plan.jogadas ?? []) for (const a of j.acoes ?? []) { if (a.t === 'cruzamento') m.cruzamentosNoPlano++; if (a.t === 'cabeceio') m.cabeceiosNoPlano++; }
  for (const ev of e.plan.events) for (const a of ev.cadeia?.acoes ?? []) { if (a.t === 'cruzamento') m.cruzamentosNoPlano++; if (a.t === 'cabeceio') m.cabeceiosNoPlano++; }

  const jogadas = new Map<number, NonNullable<typeof e.plan.jogadas>[number]>();
  for (const j of [...(e.plan.jogadas ?? [])].reverse()) jogadas.set(j.m, j); // a 1ª posse de cada minuto
  const angs = new Map<string, number>(co.corpos.map((c) => [c.f.id, c.f.lado === 'home' ? Math.PI / 2 : -Math.PI / 2]));
  let minuto = 0, placarCasa = 0, placarFora = 0, medindo = false;
  // Reação: o passe que saiu e ainda espera o 1º passo de quem recebe.
  let esperando: { quem: (typeof co.corpos)[number][]; x1: number; z1: number; t0: number; tag: string } | null = null;
  // Construção: passes seguidos do mesmo time até a bola trocar de lado.
  let ladoDaPosse: 'home' | 'away' | null = null, passes = 0, x0Posse = 0, avancoMax = 0;
  const prof = (lado: 'home' | 'away', x: number) => (lado === 'home' ? x : C - x);
  // A posse acabou: entra na conta; é CONSTRUÇÃO com 5+ passes e 35 m+ rumo ao gol.
  const possesVistas: string[] = [];
  const fecharPosse = () => { if (passes) { if (process.env.DIAG_CONSTR && passes >= 3) possesVistas.push(`${minuto}'·${passes}p·${Math.round(avancoMax)}m`); m.passesNaPosse.push(passes); if (passes >= 5 && avancoMax >= 35) m.construcoes++; } };
  // Duelo: um encontro conta uma vez (o mesmo par só conta de novo depois de 3 s separados).
  const encontros = new Map<string, number>();
  let ultimo: { bola: { x: number; z: number }; pos: Map<string, { x: number; z: number }> } | null = null;
  // (o corte de transmissão — bola parada, reinício — reposiciona de propósito: não é salto)
  let corteVisto = co.cortesN;
  const seqPerdido = new Map<object, number>();
  let possePrev = co.posse, posseDesde = 0;
  // 4: o cruzamento visto espera a cabeça (uma bola que sai da altura da cabeça até 1,5 s depois do pouso)
  let cruz: { ate: number } | null = null;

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
    // (pelo número de cortes: dois no mesmo instante — a saída do 2º tempo e a entrada do diretor — têm o mesmo corteEm)
    const cortou = co.cortesN !== corteVisto;
    corteVisto = co.cortesN;
    if (ultimo && !cortou) {
      if (!co.voo && !vooAntes && Math.hypot(co.bola.x - ultimo.bola.x, co.bola.z - ultimo.bola.z) > 5) m.saltos++;
      for (const c of vivos) { const p = ultimo.pos.get(c.f.id); if (p && Math.hypot(c.x - p.x, c.z - p.z) > 1.6) m.saltos++; }
    }
    ultimo = { bola: { x: co.bola.x, z: co.bola.z }, pos: new Map(vivos.map((c) => [c.f.id, { x: c.x, z: c.z }])) };
    const perto = Math.min(...vivos.map((c) => Math.hypot(c.x - co.bola.x, c.z - co.bola.z)));
    if (!co.voo && co.bola.h < 0.3 && perto > 2.5 && !vivos.some((c) => { const dx = co.bola.x - c.x, dz = co.bola.z - c.z, d = Math.hypot(dx, dz); return d < 25 && d > 0.01 && (c.vx * dx + c.vz * dz) / d > 2; })) { m.parada++; if (process.env.DEBUG_PARADA && m.parada % (Number(process.env.DEBUG_PARADA) || 20) === 0) console.log('PARADA', (globalThis as unknown as { __n?: number }).__n ?? '', co.t.toFixed(1), 'dono', co.dono?.f.slot ?? '-', co.dono?.f.lado ?? '', 'posse', co.posse, 'perto', perto.toFixed(1), 'cobr', co.cobranca?.tipo ?? '-', 'reinicio', (co.reinicioAte - co.t).toFixed(1), 'pos', co.posicionados.size, 'bola', co.bola.x.toFixed(0), co.bola.z.toFixed(0), 'vel', Math.hypot(co.bola.vx ?? 0, co.bola.vz ?? 0).toFixed(1), 'donoD', co.dono ? Math.hypot(co.dono.x - co.bola.x, co.dono.z - co.bola.z).toFixed(1) : '-', 'donoV', co.dono ? Math.hypot(co.dono.vx, co.dono.vz).toFixed(1) : '-', 'chutes', co.chutes.length, 'fora', co.bola.x < 0 || co.bola.x > 105 || co.bola.z < 0 || co.bola.z > 68 ? 'S' : 'N'); }

    // (16/12: o goleiro que SAI e encaixa o cruzamento no alto também é a disputa aérea — a bola não some; antes só a
    //  cabeça contava, e o goleiro mais ativo das partidas épicas — inteligencia.py gk_cruz — derrubava o item. GOL_NAO_CONTA=1 = antes)
    if (cruz && co.t <= cruz.ate && co.dono?.f.slot === 'gol' && co.bola.h > 0.8 && !process.env.GOL_NAO_CONTA) { m.cruzComCabeca++; cruz = null; }
    // Voo novo: passe (reação de quem recebe, construção) ou bola de cabeça.
    if (co.voo && co.voo !== vooAntes) {
      const v = co.voo;
      // 3 CONSTRUÇÃO (plano §4 Fase 4): a finalização que fecha 5+ passes seguidos do mesmo time, todos vistos.
      if (v.chute && v.de && v.de.f.lado === ladoDaPosse && passes >= 5) m.perigosas++;
      if (v.chute && (process.env.DIAG_CHUTE || (DUMP && DUMP[0] === (globalThis as { __n?: number }).__n && Math.abs(minuto - DUMP[1]!) <= 1))) console.log(`  ${minuto}' t${co.t.toFixed(1)} CHUTE ${v.de?.f.lado} ${v.de?.f.slot} · posse ${ladoDaPosse} ${passes}p`);
      if (hAntes > 1.5) { m.cabecadas++; if (cruz && co.t <= cruz.ate) { m.cruzComCabeca++; cruz = null; } }
      // 4 CRUZAMENTO: bola alta do corredor pra área de quem ataca (quem recebe pode ser o zagueiro que corta).
      const ladoCruz = v.de?.f.lado;
      if (ladoCruz && !v.chute && !v.rola && v.altura > 1.8 && Math.abs(v.z0 - L / 2) > L * 0.28 && (ladoCruz === 'home' ? v.x0 > C * 0.66 && v.x1 > C - 22 : v.x0 < C * 0.34 && v.x1 < 22) && Math.abs(v.z1 - L / 2) < 22) {
        m.cruzamentos++;
        cruz = { ate: co.t + v.dur + 1.5 };
      }
      if (v.para && !v.chute && !v.rola && v.de && v.para.f.lado === v.de.f.lado) {
        const lado = v.de.f.lado;
        if (lado !== ladoDaPosse) { if (ladoDaPosse) fecharPosse(); ladoDaPosse = lado; passes = 0; x0Posse = prof(lado, v.x0); avancoMax = 0; }
        passes++;
        avancoMax = Math.max(avancoMax, prof(lado, v.x1) - x0Posse);
        if (DUMP && DUMP[0] === (globalThis as { __n?: number }).__n && Math.abs(minuto - DUMP[1]!) <= 1) console.log(`  ${minuto}' t${co.t.toFixed(1)} passe ${lado} ${v.de.f.slot}→${v.para.f.slot} x ${prof(lado, v.x0).toFixed(0)}→${prof(lado, v.x1).toFixed(0)} · posse ${passes}p x0 ${x0Posse.toFixed(0)}`);
        // 1 REAÇÃO (plano §4 Fase 2: "do evento até o 1º jogador envolvido"): os 2 rivais mais perto do ponto onde a bola vai
        // cair (1–25 m dele); reagiu quando o 1º deles vai pra lá (> 1,5 m/s) ou já está nele. Já indo quando a bola sai = 0.
        if (Math.hypot(v.x1 - v.x0, v.z1 - v.z0) > 8) {
          const perto = vivos.filter((c) => c.f.lado !== lado && c.f.slot !== 'gol').map((c) => ({ c, d: Math.hypot(c.x - v.x1, c.z - v.z1) })).filter((o) => o.d > 1 && o.d < 25).sort((a, b) => a.d - b.d).slice(0, 2);
          const rival = perto[0];
          if (rival) esperando = { quem: perto.map((o) => o.c), x1: v.x1, z1: v.z1, t0: co.t, tag: `${rival.c.alvo ? 'com alvo' : 'livre'}${co.envolvidos ? ' · lance' : ''}${co.gravando ? ' · gol' : ''} · d ${rival.d < 8 ? '<8' : rival.d < 15 ? '8–15' : '15+'} · dur ${v.dur < 0.6 ? '<0,6' : v.dur < 1.2 ? '<1,2' : '1,2+'}` };
        }
      }
    }
    // A posse mudou de lado (o dono agora é do outro time).
    if (co.dono && co.dono !== donoAntes && ladoDaPosse && co.dono.f.lado !== ladoDaPosse && DUMP && DUMP[0] === (globalThis as { __n?: number }).__n && Math.abs(minuto - DUMP[1]!) <= 1) console.log(`  ${minuto}' t${co.t.toFixed(1)} TROCA → ${co.dono.f.lado} ${co.dono.f.slot} x ${co.bola.x.toFixed(0)}`);
    if (co.dono && co.dono !== donoAntes && ladoDaPosse && co.dono.f.lado !== ladoDaPosse) { fecharPosse(); ladoDaPosse = co.dono.f.lado; passes = 0; x0Posse = prof(ladoDaPosse, co.bola.x); avancoMax = 0; }
    // 1 REAÇÃO: um dos 2 rivais começou a ir pro ponto do passe (> 1,5 m/s na direção dele) ou já está nele.
    if (esperando) {
      const ex = esperando.x1, ez = esperando.z1;
      if (esperando.quem.some((r) => { const dx = ex - r.x, dz = ez - r.z, d = Math.hypot(dx, dz); return d < 2 || (r.vx * dx + r.vz * dz) / Math.max(d, 0.01) > 1.5; })) { m.reacoes.push(co.t - esperando.t0); DIAG(esperando.tag, co.t - esperando.t0); esperando = null; }
      else if (co.t - esperando.t0 > 3 || !co.voo) { m.reacoes.push(3); DIAG(esperando.tag + (co.voo ? '' : ' · pousou'), 3); esperando = null; }
    }

    // 5 SEM BOLA: opções de passe de quem tem a bola (companheiro a 8–30 m com a linha livre de rival a 2 m).
    if (co.dono && !co.voo && co.posicionados.size === 0 && co.t >= co.reinicioAte) {
      const d0 = co.dono, rivais = vivos.filter((c) => c.f.lado !== d0.f.lado);
      let opcoes = 0, naFaixa = 0, bate = 0, chega = 0, perto = 0, longe = 0;
      for (const c of vivos) {
        if (c === d0 || c.f.lado !== d0.f.lado) continue;
        const dx = c.x - d0.x, dz = c.z - d0.z, dd = Math.hypot(dx, dz);
        if (dd < 8) { perto++; continue; } if (dd > 30) { longe++; continue; } naFaixa++;
        // (CICLO 2: o passe está fechado se a bola BATE no rival — a 0,9 m da linha, na frente do portador — ou se ele
        // CHEGA num ponto da linha antes dela: 0,25 s de reação + 7 m/s × bola a 15 m/s — "quem chega primeiro", a ideia
        // do pitch control. Antes, qualquer rival a 2 m da linha fechava: o pressionador a 1 m fechava o passe pra todo lado.)
        let quemFecha: (typeof rivais)[number] | null = null, como = '';
        const livre = !rivais.some((o) => {
          const ox = o.x - d0.x, oz = o.z - d0.z, proj = (ox * dx + oz * dz) / dd, perp = Math.abs(ox * dz - oz * dx) / dd;
          if (proj > 0 && proj < dd && perp < 0.9) { bate++; quemFecha = o; como = 'bate'; return true; }
          for (let sAt = 1; sAt <= dd; sAt += 1) { const px = d0.x + (dx / dd) * sAt, pz = d0.z + (dz / dd) * sAt; if (0.25 + Math.hypot(o.x - px, o.z - pz) / 7 <= sAt / 15) { chega++; quemFecha = o; como = sAt > dd * 0.7 ? 'chega-no-fim' : 'chega-no-meio'; return true; } }
          return false;
        });
        if (!livre && process.env.DIAG_OPC4) {
          const cc = co as unknown as { alvoDaForma: (c: unknown) => { x: number; z: number }; linhaLivre: (a: unknown, b: unknown, l: string) => boolean };
          const a = cc.alvoDaForma(c);
          const dist = Math.hypot(a.x - c.x, a.z - c.z);
          const k = `O4 ${c.alvo ? 'ROTEIRO' : 'forma  '} posse há ${co.t - posseDesde < 3 ? '<3s' : co.t - posseDesde < 6 ? '3-6s' : '6s+'} · alvo ${cc.linhaLivre(d0, a, c.f.lado) ? 'LIVRE' : 'fechado'} · a ${dist < 2 ? '<2' : dist < 5 ? '2-5' : dist < 10 ? '5-10' : '10+'} m dele · v ${Math.hypot(c.vx, c.vz) < 2 ? '<2' : Math.hypot(c.vx, c.vz) < 4 ? '2-4' : '4+'}`;
          DIAGO2.set(k, (DIAGO2.get(k) ?? 0) + 1);
        }
        if (!livre && process.env.DIAG_OPC2 && quemFecha) {
          const o = quemFecha as (typeof rivais)[number];
          const cc = co as unknown as { papeis: Map<unknown, { tipo: string; colada?: boolean; de?: unknown }>; pressionando: Set<unknown>; fechando: Map<unknown, unknown> };
          const p = cc.papeis.get(o);
          const papel = cc.pressionando.has(o) ? (cc.fechando.has(o) ? 'fecha' : 'press') : p ? p.tipo + (p.colada ? '*' : '') + (p.tipo === 'marca' ? (p.de === c ? '(dele)' : '(outro)') : '') : 'sem';
          const k = `O2 ${Math.floor((d0.f.lado === 'home' ? d0.x : 105 - d0.x) / 35) >= 2 ? 'ATA' : 'mei'} recebe:${cc.papeis.get(c)?.tipo ?? 'sem'}${(cc.papeis.get(c) as { recua?: boolean } | undefined)?.recua ? '(recua)' : ''} ${como} ${papel} · passe ${dd < 15 ? '8-15' : dd < 22 ? '15-22' : '22-30'} · rival a ${Math.min(12, Math.round(Math.hypot(o.x - c.x, o.z - c.z) / 3) * 3)} m de quem recebe`;
          DIAGO2.set(k, (DIAGO2.get(k) ?? 0) + 1);
        }
        if (livre) opcoes++;
      }
      m.amostrasDono++;
      if (opcoes >= 2) m.comDuasOpcoes++;
      if (process.env.DIAG_OPC6 && opcoes < 2) {
        const pertos = rivais.filter((o) => Math.hypot(o.x - d0.x, o.z - d0.z) < 2.5).length;
        const k = `O6 rivais a < 2,5 m do portador: ${pertos} · faixa ${Math.min(naFaixa, 5)} · bate ${Math.min(bate, 4)} chega ${Math.min(chega, 4)}`;
        DIAGO2.set(k, (DIAGO2.get(k) ?? 0) + 1);
      }
      else if (process.env.DIAG_OPC5 && Math.random() < 0.004) {
        const dirA = d0.f.lado === 'home' ? 1 : -1, P = (o: { x: number; z: number }) => `(${((o.x - d0.x) * dirA).toFixed(0)},${((o.z - d0.z) * dirA).toFixed(0)})`;
        console.log(`O5 ${minuto}' ${d0.f.slot} em x${(d0.f.lado === 'home' ? d0.x : 105 - d0.x).toFixed(0)} z${d0.z.toFixed(0)} v${Math.hypot(d0.vx, d0.vz).toFixed(1)} · ${co.envolvidos ? 'LANCE' : 'jogo'} · opções ${opcoes}`);
        console.log('   nossos: ' + vivos.filter((c) => c !== d0 && c.f.lado === d0.f.lado && c.f.slot !== 'gol').map((c) => `${c.f.slot}${P(c)}${c.alvo ? 'A' : ''}`).join(' '));
        console.log('   deles:  ' + rivais.filter((c) => c.f.slot !== 'gol').map((c) => `${c.f.slot}${P(c)}`).join(' '));
      }
      if (process.env.DIAG_OPC3) {
        if (d0 !== donoOpc) { donoOpc = d0; donoOpcDesde = co.t; }
        const dt = co.t - donoOpcDesde, terco = Math.floor((d0.f.lado === 'home' ? d0.x : 105 - d0.x) / 35);
        const k = `O3 ${co.envolvidos ? 'lance' : 'jogo '} · com a bola há ${dt < 0.5 ? '0-0,5' : dt < 1 ? '0,5-1' : dt < 2 ? '1-2  ' : '2+   '} s · ${['def', 'meio', 'ata'][Math.min(2, terco)]}`;
        const v = DIAGO3.get(k) ?? [0, 0]; v[0]++; if (opcoes >= 2) v[1]++; DIAGO3.set(k, v);
      }
      else if (process.env.DIAG_OPC) { const pr = Math.min(...rivais.map((o) => Math.hypot(o.x - d0.x, o.z - d0.z))); const terco = Math.floor((d0.f.lado === 'home' ? d0.x : 105 - d0.x) / 35); const k = `opc${opcoes} faixa${Math.min(naFaixa, 4)} perto${Math.min(perto, 3)} | ${terco === 0 ? 'def' : terco === 1 ? 'meio' : 'ata'} ${pr < 2 ? 'pressionado' : pr < 5 ? 'rival<5' : 'livre'} ${d0.f.slot === 'gol' ? 'GK' : ''}`; DIAGO.set(k, (DIAGO.get(k) ?? 0) + 1); DIAGO.set('_bate', (DIAGO.get('_bate') ?? 0) + bate); DIAGO.set('_chega', (DIAGO.get('_chega') ?? 0) + chega); }
      // 6 DUELOS: um rival a menos de 1,5 m de quem tem a bola, indo nele.
      for (const o of rivais) {
        const dx = d0.x - o.x, dz = d0.z - o.z, dd = Math.hypot(dx, dz);
        const k = `${d0.f.id}|${o.f.id}`;
        if (dd < 1.5 && (o.vx * dx + o.vz * dz) / Math.max(dd, 0.01) > 0.5) { if (co.t - (encontros.get(k) ?? -99) > 3) m.duelos++; encontros.set(k, co.t); }
      }
    }
    // F1: a roubada no chão (o dono muda de time sem a bola voar) tem um bote visível do time que roubou (até 1,2 s antes)?
    // (a reposição — lateral, tiro de meta — não é roubada: a bola estava parada fora do jogo)
    if (donoAntes && co.dono && co.dono !== donoAntes && co.dono.f.lado !== donoAntes.f.lado && !co.voo && !vooAntes && !co.jeitos.has(co.dono) && co.t >= co.reinicioAte && !co.cobranca && !botesRecentes.some((b) => b.falta && co.t - b.t <= 1.5)) {
      m.roubadas++;
      const lado = co.dono.f.lado;
      if (botesRecentes.some((b) => b.valido && b.lado === lado && co.t - b.t <= 1.25)) m.roubadasComBote++;
      else if (process.env.DEBUG_ROUBO) { const k = (co as unknown as { _origem?: string })._origem ?? '?'; ROUBOS.set(k, (ROUBOS.get(k) ?? 0) + 1); }
    }
    while (botesRecentes.length && co.t - botesRecentes[0]!.t > 2) botesRecentes.shift();
    // F1: a TRAVA — o dono quase parado (< 1 m/s) com um rival a menos de 2,5 m por mais de 1 s, sem bote nem troca
    // (o que o fundador viu: o rival chega, os dois ficam ali, ninguém tenta nada).
    if (co.dono && !co.voo) {
      const d0 = co.dono;
      for (const o of vivos) {
        if (o.f.lado === d0.f.lado) continue;
        const k = d0.f.id + '|' + o.f.id;
        const colados = Math.hypot(o.x - d0.x, o.z - d0.z) < 2.5 && Math.hypot(d0.vx, d0.vz) < 1 && co.t >= co.reinicioAte && !co.cobranca && !co.festa && !botesRecentes.some((b) => co.t - b.t <= 1.2);
        if (!colados) { parados.delete(k); continue; }
        const t0 = parados.get(k) ?? co.t; parados.set(k, t0);
        if (co.t - t0 > 1 && t0 > -1) { m.travas++; parados.set(k, -99); if (process.env.DEBUG_TRAVA) console.log('TRAVA', co.minuto ?? '', d0.f.slot, d0.f.lado, 'rival', o.f.slot, 'd', Math.hypot(o.x - d0.x, o.z - d0.z).toFixed(1), 'v', Math.hypot(d0.vx, d0.vz).toFixed(1), Math.hypot(o.vx, o.vz).toFixed(1), 'alvo', d0.alvo ? 'sim' : 'nao', 'rivalAlvo', o.alvo ? 'sim' : 'nao', 'jogada', co.jogadaAlvos.has(d0) ? 'J' : '-', 'fila', co.fila.length, 'prox', (co.proxToque - co.t).toFixed(1), 'dono-gk', d0.f.slot === 'gol' ? 1 : 0, 'encen', (co.encenandoAte - co.t).toFixed(1)); }
      }
    } else parados.clear();
    if (co.posse !== possePrev) { possePrev = co.posse; posseDesde = co.t; }
    // 5 SEM BOLA: perdidos (a mais de 25 m da âncora E da bola) e a linha de 4 junta (desvio ≤ 3 m), a cada 1 s.
    if (Math.round(co.t / DT) % 10 === 0 && co.posicionados.size === 0) {
      for (const lado of ['home', 'away'] as const) {
        const time = vivos.filter((c) => c.f.lado === lado && c.f.slot !== 'gol');
        // (FASE 5: "da função" = onde a forma com o bloco o põe agora — a âncora fixa contava o zagueiro na linha alta como perdido)
        for (const c of time) { m.amostrasTime++; const nf = co.naFormaDe(c); // ("sem motivo", plano §4 Fase 5: quem já VOLTA correndo pro lugar — > 3 m/s na direção dele — está em transição, não perdido)
          const dfx = nf.x - c.x, dfz = nf.z - c.z, volta = (c.vx * dfx + c.vz * dfz) / Math.max(0.01, Math.hypot(dfx, dfz)) > 3;
          // (e PERSISTE: 3 amostras seguidas, 2 s — quem acabou de ganhar um alvo novo ainda está arrancando)
          const agora = Math.hypot(dfx, dfz) > 25 && Math.hypot(c.x - co.bola.x, c.z - co.bola.z) > 25 && !volta;
          const seq = agora ? (seqPerdido.get(c) ?? 0) + 1 : 0; seqPerdido.set(c, seq);
          if (seq >= 3) m.perdidos++;
        }
        const linha = time.filter((c) => /^(zag|lat|ld|le|zd|ze)/i.test(c.f.slot)).slice(0, 4);
        // (a linha de 4 do time SEM a bola: com ela, o lateral sobe — é o futebol certo, não linha aberta)
        // DEFESA ORGANIZADA (Fase 5): o time sem a bola há 3+ s, com a bola fora do terço dele (na área a linha vira
        // marcação individual) e sem reinício armando — é aí que "a linha sobe e desce junta".
        const golX = lado === 'home' ? 0 : 105;
        if (linha.length >= 3 && co.posse !== lado && co.t - posseDesde >= 3 && Math.abs(co.bola.x - golX) > 35 && co.t >= co.reinicioAte) {
          const xm = media(linha.map((c) => c.x));
          m.amostrasLinha++;
          if (process.env.DIAG_LINHA4 && Math.sqrt(media(linha.map((c) => (c.x - xm) ** 2))) > 3 && co.t - posseDesde > 6 && Math.random() < 0.15) {
            const cc = co as unknown as { papeis: Map<unknown, { tipo: string; colada?: boolean }>; pressionando: Set<unknown>; envolvidos?: Set<unknown>; alturaDaLinha: Record<string, number>; alvoDaForma: (c: unknown) => { x: number; z: number } };
            const dirL = lado === 'home' ? 1 : -1;
            console.log(`L4 ${minuto}' ${lado} bola ${((co.bola.x - (lado === 'home' ? 0 : 105)) * dirL).toFixed(0)}m do gol · altura ${((cc.alturaDaLinha[lado]! - xm) * dirL).toFixed(1)} · ` + linha.map((c) => { const p = cc.papeis.get(c); const a = cc.alvoDaForma(c); return `${c.f.slot}:${((c.x - xm) * dirL).toFixed(1)}→${((a.x - xm) * dirL).toFixed(1)} ${cc.pressionando.has(c) ? 'PRESS' : c.alvo ? 'ALVO' : p ? p.tipo + (p.colada ? '*' : '') : 'sem'} v${Math.hypot(c.vx, c.vz).toFixed(1)}`; }).join(' | '));
          }
          if (process.env.DIAG_LINHA3) { const aberta = Math.sqrt(media(linha.map((c) => (c.x - xm) ** 2))) > 3; const dt = co.t - posseDesde; const k = `L3 ${dt < 5 ? '3-5s' : dt < 8 ? '5-8s' : dt < 12 ? '8-12s' : '12s+'} · ${co.envolvidos ? 'lance' : 'jogo'}`; const v = DIAGL3.get(k) ?? [0, 0]; v[0]++; if (aberta) v[1]++; DIAGL3.set(k, v); }
          if (Math.sqrt(media(linha.map((c) => (c.x - xm) ** 2))) <= 3) m.linhaJunta++;
          else if (process.env.DIAG_LINHA2) {
            // cada um dos 4: o papel, se pressiona/está no lance/tem alvo, e quanto está fora da altura da linha (+ = à frente)
            const cc = co as unknown as { papeis: Map<unknown, { tipo: string; colada?: boolean }>; pressionando: Set<unknown>; envolvidos?: Set<unknown>; alturaDaLinha: Record<string, number> };
            const dirL = lado === 'home' ? 1 : -1, al = cc.alturaDaLinha[lado]!;
            const fora = linha.map((c) => ({ c, d: (c.x - al) * dirL })).filter((o) => Math.abs(o.d) > 3);
            const k = fora.map(({ c, d }) => { const p = cc.papeis.get(c); return `${cc.pressionando.has(c) ? 'PRESS' : cc.envolvidos?.has(c) ? 'LANCE' : c.alvo ? 'ALVO' : p ? p.tipo + (p.colada ? '*' : '') : 'sem'}${d > 0 ? '+' : '-'}${Math.min(20, Math.round(Math.abs(d) / 5) * 5)}`; }).sort().join(' ');
            DIAGL.set('L2 ' + (k || 'todos perto da altura, ela longe deles'), (DIAGL.get('L2 ' + (k || 'todos perto da altura, ela longe deles')) ?? 0) + 1);
          }
          else if (process.env.DIAG_OPC) console.log('POUCAS OPÇÕES:', [...DIAGO].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n} ${k}`).join('\n  '));
if (process.env.DIAG_LINHA) { const pior = linha.reduce((a, c) => (Math.abs(c.x - xm) > Math.abs(a.x - xm) ? c : a)); const cc = co as unknown as { papeis: Map<unknown, { tipo: string; colada?: boolean }>; pressionando: Set<unknown>; envolvidos?: Set<unknown>; alturaDaLinha: Record<string, number> }; const p = cc.papeis.get(pior); const k = `${p ? p.tipo + (p.colada ? '*' : '') : 'sem'}${cc.pressionando.has(pior) ? '+press' : ''}${cc.envolvidos?.has(pior) ? '+env' : ''}${pior.alvo ? '+alvo' : ''} ${(pior.x - xm) * (lado === 'home' ? 1 : -1) > 0 ? 'frente' : 'atras'} ${pior.f.slot} | ${Math.min(20, Math.round(Math.abs(pior.x - cc.alturaDaLinha[lado]!) / 4) * 4)}m v${Math.round(Math.hypot(pior.vx, pior.vz))} ${(pior.vx * (cc.alturaDaLinha[lado]! - pior.x)) > 0 ? 'voltando' : 'parado/indo'}`; DIAGL.set(k, (DIAGL.get(k) ?? 0) + 1); }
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
  const doMinuto = new Map<number, NonNullable<typeof e.plan.jogadas>>();
  for (const j of e.plan.jogadas ?? []) doMinuto.set(j.m, [...(doMinuto.get(j.m) ?? []), j]);
  const eventosC = comprimirEventos(e.plan.events);
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  medindo = true;
  const lance = (ev: MatchPlanEvent, extra: Partial<QuadroAoVivo>) => {
    const base = ev.kind.replace(/_(home|away)$/, '');
    if (base === 'goal' && ev.cadeia) {
      entregar(quadro({ ...extra, gol: { chave: `g-${minuto}-${ev.actor_id}`, nome: 'x', lado: ev.actor_side, actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg } }));
      for (let i = 0; i < 160; i++) passo();
      if (ev.actor_side === 'home') placarCasa++; else placarFora++;
      entregar(quadro({ ...extra, aVista: null }));
    } else if (base === 'penalty' && ev.cadeia) {
      entregar(quadro({ ...extra, lance: ev }));
      for (let i = 0; i < 130; i++) passo();
    } else if (ev.cadeia || base === 'red') {
      entregar(quadro({ ...extra, lance: ev }));
      esperar(Math.max(10, Math.round(msParaMostrar(ev.cadeia) / 1000 / DT)));
    }
  };
  if (MODO) {
    // O DIRETOR (src/partidaViva/diretor.ts), na ordem do aparelho — como a régua da continuidade com MODO.
    const r = roteiroDaPartida(eventosC, e.plan.jogadas ?? [], MODO, { arcos: process.env.SEM_ARCO ? [] : arcosDaPartida(eventosC, e.plan.jogadas ?? [], 'home'), momento: e.plan.momentum_curve, beats: (e.plan.analyst_beats ?? []).map((b) => b.minute) });
    const emCena = eventosC.filter((x) => r.encenados.has(chaveDoMomento(x)));
    const proxEmCena = (mm: number, cedo: boolean): QuadroAoVivo['aVista'] => {
      const ev = emCena.find((x) => x.minute === (cedo ? mm + 1 : mm) && x.cadeia?.acoes.length && !x.kind.startsWith('penalty_'));
      return ev && ev.cadeia ? { chave: `${ev.minute}-${ev.kind}-${ev.actor_id ?? ''}`, lado: ev.actor_side, cadeia: ev.cadeia, gol: ev.kind.startsWith('goal_'), autorId: ev.actor_id ?? undefined, cedo } : null;
    };
    for (minuto = 1; minuto <= 90; minuto++) {
      const tr = r.minutos.get(minuto) ?? { tipo: 'jogo' as const };
      const posses = tr.posses;
      const extra: Partial<QuadroAoVivo> = {
        diretor: { modo: MODO, tipo: tr.tipo, entrada: tr.entrada, inicio: tr.inicio, orcamentos: tr.orcamentos, construcao: tr.construcao },
        jogada: tr.tipo === 'lance' ? null : posses?.[0] ?? jogadas.get(minuto) ?? null,
        jogadasDoMinuto: tr.tipo === 'lance' ? null : posses ?? doMinuto.get(minuto) ?? null,
        aVista: proxEmCena(minuto, false) ?? proxEmCena(minuto, true),
      };
      entregar(quadro(extra));
      esperar(Math.max(1, Math.round((msDoTrecho(r, minuto, jogadas.get(minuto), 1100) + (tr.entrada ? VINHETA_MS : 0)) / 1000 / DT)));
      for (let i = 0; i < ESPERA_MAX_MS / 1000 / DT && (tr.tipo === 'preRoll' || tr.tipo === 'lance') && co.posseNoAr; i++) passo();
      for (const ev of emCena.filter((x) => x.minute === minuto)) lance(ev as MatchPlanEvent, extra);
    }
  } else {
    for (minuto = 1; minuto <= 90; minuto++) {
      entregar(quadro({ jogadasDoMinuto: doMinuto.get(minuto) ?? null }));
      for (const ev of eventosC.filter((x) => x.minute === minuto)) lance(ev as MatchPlanEvent, { jogadasDoMinuto: doMinuto.get(minuto) ?? null });
      entregar(quadro({ jogadasDoMinuto: doMinuto.get(minuto) ?? null }));
      esperar(Math.round(PASSOS_POR_MINUTO * fatorDoMinuto(jogadas.get(minuto))));
    }
  }
  if (ladoDaPosse) fecharPosse();
  if (process.env.DIAG_CONSTR && !m.perigosas) console.log(`SEM CHUTE APÓS 5+ PASSES #${(globalThis as { __n?: number }).__n}`);
  if (process.env.DIAG_CONSTR && !m.construcoes) {
    const noPlano = (e.plan.jogadas ?? []).filter((j) => { let n = 0; const xs: number[] = []; for (const a of j.acoes ?? []) { if ((a as { ok?: number }).ok === 0) break; if (a.t === 'passe') n++; xs.push(j.lado === 'h' ? a.x : C - a.x); } return n >= 5 && Math.max(...xs) - xs[0]! >= 35; }).map((j) => `${j.m}'(${j.acoes.filter((a) => a.t === 'passe').length}p, ${jogadas.get(j.m) === j ? '1ª do minuto' : 'NÃO é a 1ª'})`);
    console.log(`SEM CONSTRUÇÃO #${(globalThis as { __n?: number }).__n} · plano: ${noPlano.join(' ')} · vistas 3+: ${possesVistas.slice(0, 40).join(' ')}`);
  }
  m.subtipos = [...co.subtiposVistos.values()].reduce((s, x) => s + x, 0);
  return m;
}

const todas: M[] = partidas.map((e, n) => { (globalThis as { __n?: number }).__n = n + (Number(process.env.DE) || 0); return tocar(e, n + (Number(process.env.DE) || 0)); });
const soma = (k: keyof M) => todas.reduce((s, x) => s + (x[k] as number), 0);
const N = todas.length;
const reacoes = todas.flatMap((x) => x.reacoes);
const posses = todas.flatMap((x) => x.passesNaPosse);
const reac50 = pct(reacoes, 0.5), reac90 = pct(reacoes, 0.9);
const comCinco = posses.filter((p) => p >= 5).length / Math.max(1, posses.length);
const construcao = soma('construcoes') / Math.max(1, posses.length);
const comPerigosa = todas.filter((x) => x.perigosas > 0).length / N, perigosas = soma('perigosas') / N;
const seqCinco = posses.filter((p) => p >= 5).length / N, progressivas = soma('construcoes') / N, subtipos = soma('subtipos') / N;
const cruzPorTime = soma('cruzamentosNoPlano') / N / 2;
const cabecaPorPartida = soma('cabecadas') / N;
const cruzVistos = soma('cruzamentos'), cabecaNoCruz = soma('cruzComCabeca') / Math.max(1, cruzVistos);
if (process.env.DIAG_LINHA || process.env.DIAG_LINHA2) console.log('LINHA ABERTA:', [...DIAGL].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n} ${k}`).join('\n  '));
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
  { n: 3, nome: 'Construção (jogada de 5+ passes até o chute)', valor: `${(comPerigosa * 100).toFixed(0)}% das partidas com 1+ (${perigosas.toFixed(1)}/partida) · ${seqCinco.toFixed(1)} sequências de 5+ passes · ${progressivas.toFixed(1)} com 35 m+ · ${subtipos.toFixed(1)} subtipos encenados`, nota: (nota(comPerigosa, 1, 0.5) * 2 + nota(subtipos, 4, 0)) / 3, meta: '100% das partidas com 1+ jogada de 5+ passes até o chute, inteira (plano §4 Fase 4) · ≥ 4 subtipos/partida', fonte: 'campo' },
  { n: 4, nome: 'Cruzamento e cabeceio', valor: `${cruzPorTime.toFixed(1)} cruzamentos/time no plano · ${(cruzVistos / N).toFixed(1)} vistos/partida, ${(cabecaNoCruz * 100).toFixed(0)}% com cabeceio · ${cabecaPorPartida.toFixed(1)} bolas de cabeça/partida`, nota: (nota(cruzPorTime, 10, 0) + nota(cabecaNoCruz, 0.9, 0.3)) / 2, meta: '≥ 10 cruzamentos/time no plano · cabeceio em ≥ 90% dos vistos (plano §4 Fase 3)', fonte: 'campo' },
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
const tombos = soma('tombos'), botes = soma('botes'), roubadas = soma('roubadas');
const tresBotes = todas.filter((x) => x.tiposDeBote.size >= 3).length / N;
if (process.env.DEBUG_FALTA) console.log(DFALTA.slice(0, 40).join('\n'));
if (process.env.DEBUG_ORIGEM) console.log([...ORIGEM]);
console.log(`\nfaltas encenadas ${FALTAS.n} · quedas ${tombos}`);
console.log(`REAÇÃO NO CONTATO (LEGACY 5 · F5): tranco ${soma('trancos')} (${(soma('trancos') / N).toFixed(1)}/partida, sem rival a ≤ 1,5 m: ${soma('trancosLonge')}) · roleta ${soma('roletas')} (${(soma('roletas') / N).toFixed(1)}/partida)  [meta: tranco ≥ 1/partida, 0 sem rival perto]`);
console.log(`CORPO NO DUELO (LEGACY 5 · F1): quedas sem contato ${(100 * soma('tombosSemContato') / Math.max(1, tombos)).toFixed(0)}% (${soma('tombosSemContato')}/${tombos}) · roubadas no chão com bote ${(100 * soma('roubadasComBote') / Math.max(1, roubadas)).toFixed(0)}% (${soma('roubadasComBote')}/${roubadas}) · bote que vira domínio no 3D ${soma('boteVirouDominio')}/${botes} · travas ${(soma('travas') / N).toFixed(1)}/partida · 3 tipos de bote em ${(tresBotes * 100).toFixed(0)}% das partidas  [meta 0% · 100% · 0 · 0 · ≥ 80%]`);
console.log(`\nNOTA ${notaFinal.toFixed(1)} / 10 · pior item ${pior.toFixed(1)} · ${itens.length} itens${itens.length < 10 ? ' (faltam itens manuais)' : ''}`);
console.log(notaFinal >= 8 && pior >= 6 ? '✓ nota 8 atingida (falta conferir 10 partidas assistidas)' : '✗ ainda não é nota 8');
if (process.env.DEBUG_ROUBO) console.log('roubadas sem bote por origem:', [...ROUBOS]);
if (process.env.DEBUG_REACAO) for (const [k, [n, l]] of [...DIAGS].sort((a, b) => b[1][1] - a[1][1])) console.log(`  ${k}: ${n} passes, ${l} lentos`);
