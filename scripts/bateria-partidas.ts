/**
 * BATERIA DE PARTIDAS — o que o olho vê numa partida inteira (fundador 27/11: "50 testes de partida completa").
 *
 * Toca N partidas reais do motor no coreógrafo, no ritmo do LEGACY (lances comprimidos como na tela), e anota o
 * que estraga a imagem — com o MINUTO de cada episódio, pra ir lá assistir:
 *   - corpos sobrepostos (dois jogadores a menos de 0,5 m por mais de 0,3 s: no 3D um entra no outro);
 *   - jogador fora do campo (sem ser expulso, nem cobrador do lateral/escanteio na linha);
 *   - campo congelado (ninguém de linha se mexe por 2 s com a bola em jogo, fora bola parada);
 *   - bola esquecida (parada no mesmo lugar por 5 s com o jogo correndo);
 *   - corrida irreal (acima de 9,8 m/s; o sprint é 9,5) e virada brusca (aceleração acima de 18 m/s² — o corpo "desliza");
 *   - goleiro fora do lugar (a mais de 22 m do gol com a bola a menos de 30 m dele, rival com a bola);
 *   - bolo (7 ou mais jogadores DE LINHA a menos de 8 m da bola, fora bola parada e comemoração);
 *   - lances sem gesto próprio (o lance do plano em cena sem desarme/falta/domínio/cobrança contado pro 3D).
 *
 *   python3 scripts/gerar-planos-estresse.py /tmp/olefoot-bateria.json 50 && npx tsx scripts/bateria-partidas.ts /tmp/olefoot-bateria.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { montarFichas } from '../src/partidaViva/escalacao';
import { msParaMostrar } from '../src/partidaViva/cronograma';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { fatorDoMinuto } from '../src/partidaViva/ritmo';
import { comprimirEventos } from '../src/partidaViva/compressao';
import { C, L } from '../src/partidaViva/fisica';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan, MatchPlanEvent } from '../src/match/quickPlanTypes';

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const arquivo = process.argv[2] ?? '/tmp/olefoot-bateria.json';
const partidas = JSON.parse(readFileSync(arquivo, 'utf8')) as Entrada[];
const PASSOS_POR_MINUTO = Math.round(1.1 / DT);

let dbgBolo = 0;
type Tipo = 'sobrepostos' | 'fora do campo' | 'campo congelado' | 'bola esquecida' | 'corrida irreal' | 'virada brusca' | 'goleiro fora do lugar' | 'bolo' | 'lance sem gesto';
const TIPOS: Tipo[] = ['sobrepostos', 'fora do campo', 'campo congelado', 'bola esquecida', 'corrida irreal', 'virada brusca', 'goleiro fora do lugar', 'bolo', 'lance sem gesto'];
interface Episodio { tipo: Tipo; minuto: number; t: number; detalhe: string }

function tocar(e: Entrada, n: number) {
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20 }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20 }))),
  ];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  const eps: Episodio[] = [];
  const segundos = new Map<Tipo, number>(TIPOS.map((t) => [t, 0]));
  let minuto = 0, placarCasa = 0, placarFora = 0, medindo = false;
  const jogadas = new Map((e.plan.jogadas ?? []).map((j) => [j.m, j] as const));
  // estados dos episódios (abrem quando a condição passa do limite, fecham quando some)
  const juntos = new Map<string, number>();
  const abertos = new Map<string, number>();
  let congeladoDesde = -1, bolaParadaDesde = -1, bolaAntes = { x: 0, z: 0 };
  const velAntes = new Map<string, { vx: number; vz: number }>();
  let seqGesto = 0, gestosNoLance = 0, lanceAberto: { minuto: number; kind: string } | null = null;
  let lances = 0, lancesSemGesto = 0;
  const anotar = (tipo: Tipo, chave: string, ativo: boolean, detalhe: () => string, limite = 0) => {
    const k = `${tipo}|${chave}`;
    const desde = abertos.get(k);
    if (ativo) {
      if (desde === undefined) abertos.set(k, co.t);
      else if (co.t - desde >= limite && !abertos.has(`${k}|anotado`)) { abertos.set(`${k}|anotado`, 1); eps.push({ tipo, minuto, t: co.t, detalhe: detalhe() }); }
      if (desde !== undefined && co.t - desde >= limite) segundos.set(tipo, segundos.get(tipo)! + DT);
    } else if (desde !== undefined) { abertos.delete(k); abertos.delete(`${k}|anotado`); }
  };
  const passo = () => {
    co.passo();
    if (!medindo) return;
    for (const g of co.gestos) if (g.seq > seqGesto) { seqGesto = g.seq; if (g.g !== 'dominio') gestosNoLance++; }
    const emJogo = !co.festa && co.t >= co.entradaAte && co.posicionados.size === 0 && co.t >= co.reinicioAte && !co.cobranca;
    const vivos = co.corpos.filter((c) => !co.expulsos.has(c));
    // sobrepostos
    for (let i = 0; i < vivos.length; i++) for (let k = i + 1; k < vivos.length; k++) {
      const a = vivos[i]!, b = vivos[k]!, chave = `${a.f.id}-${b.f.id}`;
      const perto = Math.hypot(a.x - b.x, a.z - b.z) < 0.5;
      if (perto) juntos.set(chave, (juntos.get(chave) ?? 0) + DT); else juntos.delete(chave);
      anotar('sobrepostos', chave, perto && (juntos.get(chave) ?? 0) >= 0.3, () => `${a.f.lado === b.f.lado ? 'mesmo time' : 'rivais'}${co.posicionados.size ? ' · bola parada' : ''}${co.envolvidos ? ' · lance' : ''}${a.alvo && b.alvo ? ' · os dois com alvo' : a.alvo || b.alvo ? ' · um com alvo' : ''}${co.dono === a || co.dono === b ? ' · um tem a bola' : ''}`);
    }
    // fora do campo
    for (const c of vivos) {
      const fora = c.x < -1.5 || c.x > C + 1.5 || c.z < -1.5 || c.z > L + 1.5;
      if (fora && process.env.DEBUG_FORA && dbgBolo++ < 6) console.log('FORA', n, co.t.toFixed(1), c.f.id, c.f.slot, c.x.toFixed(1), c.z.toFixed(1), 'alvo', c.alvo ? `${c.alvo.x.toFixed(1)},${c.alvo.z.toFixed(1)}` : '-', 'bola', co.bola.x.toFixed(1), co.bola.z.toFixed(1), 'cobr', co.cobranca?.tipo ?? '-', 'pos', co.posicionados.size, 'rein', (co.reinicioAte - co.t).toFixed(1), 'env', !!co.envolvidos);
      anotar('fora do campo', c.f.id, fora, () => `${c.f.slot}(${c.f.lado}) em ${c.x.toFixed(1)},${c.z.toFixed(1)}`, 0.5);
    }
    // velocidade e virada
    for (const c of vivos) {
      const v = Math.hypot(c.vx, c.vz);
      anotar('corrida irreal', c.f.id, v > 9.8, () => `${c.f.slot}(${c.f.lado}) a ${v.toFixed(1)} m/s${co.comHora() ? ' · jogada do gol' : co.envolvidos ? ' · lance' : ''}${c.alvo ? ' · com alvo' : ''} · vmax ${c.vmax > 9.6 ? 'acima' : 'dentro'}`);
      const a0 = velAntes.get(c.f.id);
      const acel = a0 ? Math.hypot(c.vx - a0.vx, c.vz - a0.vz) / DT : 0;
      velAntes.set(c.f.id, { vx: c.vx, vz: c.vz });
      anotar('virada brusca', c.f.id, acel > 18 && !co.festa, () => `${c.f.slot}(${c.f.lado}) ${acel.toFixed(0)} m/s² a ${v.toFixed(1)} m/s${co.envolvidos ? ' · lance' : ''}`);
    }
    // campo congelado / bola esquecida
    const linha = vivos.filter((c) => c.f.slot !== 'gol');
    const mexe = linha.some((c) => Math.hypot(c.vx, c.vz) > 0.4);
    if (emJogo && !mexe) { if (congeladoDesde < 0) congeladoDesde = co.t; } else congeladoDesde = -1;
    anotar('campo congelado', 'campo', congeladoDesde >= 0 && co.t - congeladoDesde >= 2, () => `ninguém de linha anda; bola em ${co.bola.x.toFixed(0)},${co.bola.z.toFixed(0)}`);
    const parou = Math.hypot(co.bola.x - bolaAntes.x, co.bola.z - bolaAntes.z) < 0.05;
    bolaAntes = { x: co.bola.x, z: co.bola.z };
    if (emJogo && parou) { if (bolaParadaDesde < 0) bolaParadaDesde = co.t; } else bolaParadaDesde = -1;
    anotar('bola esquecida', 'bola', bolaParadaDesde >= 0 && co.t - bolaParadaDesde >= 5, () => `bola em ${co.bola.x.toFixed(0)},${co.bola.z.toFixed(0)} · dono ${co.dono?.f.slot ?? '-'}(${co.dono?.f.lado ?? '-'})`);
    // goleiro fora do lugar
    for (const lado of ['home', 'away'] as const) {
      const g = co.achar(lado, 'gol');
      if (!g) continue;
      const gx = lado === 'home' ? 0 : C;
      const longe = Math.hypot(g.x - gx, g.z - L / 2) > 22 && Math.abs(co.bola.x - gx) < 30 && co.posse !== lado && emJogo;
      anotar('goleiro fora do lugar', lado, longe, () => `goleiro ${lado} a ${Math.hypot(g.x - gx, g.z - L / 2).toFixed(0)} m do gol, bola a ${Math.abs(co.bola.x - gx).toFixed(0)} m`, 0.5);
    }
    // bolo
    // (o goleiro na própria área não é bolo: é o lugar dele — 27/11, P1)
    const nBolo = vivos.filter((c) => c.f.slot !== 'gol' && Math.hypot(c.x - co.bola.x, c.z - co.bola.z) < 8).length;
    if (process.env.DEBUG_BOLO && emJogo && nBolo >= 7 && !co.envolvidos && dbgBolo++ < 8) { const nb = (co as unknown as { naBola: Set<unknown>; pressionando: Set<unknown> }); console.log('BOLO', co.t.toFixed(1), 'bola', co.bola.x.toFixed(0), co.bola.z.toFixed(0), vivos.filter((c) => c.f.slot !== 'gol' && Math.hypot(c.x - co.bola.x, c.z - co.bola.z) < 8).map((c) => `${c.f.lado[0]}${c.f.slot}${nb.naBola.has(c) ? '*' : ''}${nb.pressionando.has(c) ? 'P' : ''}${c.alvo ? 'A' : ''}${co.dono === c ? 'D' : ''}@${Math.hypot(c.x - co.bola.x, c.z - co.bola.z).toFixed(1)}v${Math.hypot(c.vx, c.vz).toFixed(0)}`).join(' '), 'naBola', nb.naBola.size); }
    anotar('bolo', 'bolo', emJogo && nBolo >= 7, () => { const perto = vivos.filter((c) => Math.hypot(c.x - co.bola.x, c.z - co.bola.z) < 8); const env = perto.filter((c) => co.envolvidos?.has(c)).length, alvo = perto.filter((c) => c.alvo).length; return `${nBolo} jogadores a 8 m da bola em ${co.bola.x.toFixed(0)},${co.bola.z.toFixed(0)}${co.envolvidos ? ' · lance (' + (env > 3 ? 'muitos' : 'poucos') + ' do lance)' : ' · posse'}${co.voo ? ' · bola no ar' : ''} · ${alvo > 3 ? 'muitos' : 'poucos'} com alvo · área ${Math.abs(co.bola.x - (co.bola.x > C / 2 ? C : 0)) < 17 ? 'sim' : 'não'}`; }, 1);
  };
  let acumulado = 0;
  const esperar = (n: number) => { for (let i = 0; i < n; i++) { acumulado += DT * co.escalaDoTempo(); while (acumulado >= DT) { passo(); acumulado -= DT; } } };
  const quadro = (extra: Partial<QuadroAoVivo>): QuadroAoVivo => {
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === minuto);
    return {
      minuto, fase: 'playing', placarCasa, placarFora, momento: e.plan.momentum_curve[Math.max(0, minuto - 1)] ?? 50,
      lance: null, gol: null, narracao: [],
      posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null,
      jogada: jogadas.get(minuto) ?? null, ...extra,
    };
  };
  const entregar = (q: QuadroAoVivo) => entregarQuadro(co, q, []);
  const fecharLance = () => {
    if (!lanceAberto) return;
    lances++;
    if (gestosNoLance === 0 && /tackle|foul|yellow|red|penalty|free/.test(lanceAberto.kind)) {
      lancesSemGesto++;
      eps.push({ tipo: 'lance sem gesto', minuto: lanceAberto.minuto, t: co.t, detalhe: lanceAberto.kind });
    }
    lanceAberto = null;
  };
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  medindo = true;
  for (minuto = 1; minuto <= 90; minuto++) {
    entregar(quadro({}));
    for (const ev of comprimirEventos(e.plan.events.filter((x) => x.minute === minuto))) {
      const base = ev.kind.replace(/_(home|away)$/, '');
      fecharLance();
      if (ev.cadeia) { lanceAberto = { minuto, kind: ev.kind }; gestosNoLance = 0; }
      if (base === 'goal' && ev.cadeia) {
        entregar(quadro({ gol: { chave: `g-${minuto}-${ev.actor_id}`, nome: 'x', lado: ev.actor_side, actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg } }));
        for (let i = 0; i < 160; i++) passo();
        if (ev.actor_side === 'home') placarCasa++; else placarFora++;
        entregar(quadro({}));
      } else if (base === 'penalty' && ev.cadeia) {
        entregar(quadro({ lance: ev }));
        for (let i = 0; i < 70; i++) passo();
        const cobranca = { inicio: { x: 94, z: 34 }, finalizacao: 'cobranca' as const, acoes: [{ t: 'cobranca' as const, de: ev.actor_id, para: null, x: ev.actor_side === 'home' ? 104.5 : 0.5, z: 34 }] };
        entregar(quadro({ lance: { ...ev, kind: ev.actor_side === 'home' ? 'save_home' : 'save_away', cadeia: cobranca } as MatchPlanEvent }));
        for (let i = 0; i < 60; i++) passo();
      } else if (ev.cadeia || base === 'red') {
        entregar(quadro({ lance: ev }));
        esperar(Math.max(10, Math.round(msParaMostrar(ev.cadeia) / 1000 / DT)));
      }
    }
    fecharLance();
    entregar(quadro({}));
    esperar(Math.round(PASSOS_POR_MINUTO * fatorDoMinuto(jogadas.get(minuto))));
  }
  const tempoDeJogo = co.t;
  return { eps, segundos, tempoDeJogo, lances, lancesSemGesto, n };
}

const t0 = Date.now();
const res = partidas.map((e, n) => tocar(e, n));
const N = res.length;
console.log(`\nBATERIA — ${N} partidas completas (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
console.log('o que estraga a imagem'.padEnd(26), 'episódios/partida'.padStart(18), 'partidas com'.padStart(14), 's/partida'.padStart(11));
for (const tipo of TIPOS) {
  const por = res.map((r) => r.eps.filter((e) => e.tipo === tipo).length);
  const com = por.filter((x) => x > 0).length;
  const seg = res.reduce((s, r) => s + (r.segundos.get(tipo) ?? 0), 0) / N;
  console.log(tipo.padEnd(26), (por.reduce((a, b) => a + b, 0) / N).toFixed(1).padStart(18), `${com}/${N}`.padStart(14), seg.toFixed(1).padStart(11));
}
const lances = res.reduce((s, r) => s + r.lances, 0), sem = res.reduce((s, r) => s + r.lancesSemGesto, 0);
console.log(`\nlances de desarme/falta/cartão/pênalti sem gesto pro 3D: ${sem} de ${lances} lances encenados`);
// Os piores (pra assistir): por tipo, os detalhes mais comuns.
for (const tipo of TIPOS) {
  const det = new Map<string, number>();
  for (const r of res) for (const e of r.eps) if (e.tipo === tipo) { const k = e.detalhe.replace(/\d+(\.\d+)?/g, '#'); det.set(k, (det.get(k) ?? 0) + 1); }
  const top = [...det].sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (top.length) console.log(`\n${tipo}:\n${top.map(([k, v]) => `   ${(v / N).toFixed(1)}/partida  ${k}`).join('\n')}`);
}
// Onde ir olhar: as 3 partidas com mais episódios e os minutos.
const piores = [...res].sort((a, b) => b.eps.length - a.eps.length).slice(0, 3);
console.log(`\npra assistir: ${piores.map((r) => `partida ${r.n} (${r.eps.length} episódios; minutos ${[...new Set(r.eps.map((e) => e.minuto))].slice(0, 8).join(', ')})`).join(' · ')}`);
writeFileSync(arquivo.replace(/\.json$/, '-achados.json'), JSON.stringify(res.map((r) => ({ n: r.n, eps: r.eps })), null, 0));
