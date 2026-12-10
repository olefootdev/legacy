/**
 * RÉGUA DO CAMPO (10/12, anotações do fundador): toca partidas do motor no coreógrafo (relógio do modo Lances, como
 * o estudo sem a bola) e mede o que o fundador viu no jogo:
 *   A. jogador SAINDO DO CAMPO com a bola (quem conduz, fora a cobrança de lateral)
 *   B. LATERAL cobrado longe da linha (onde está quem cobra quando a bola sai das mãos)
 *   C. BOLA PARADA NO AR (fora de voo, fora das mãos, fora da cabeça esperando o cabeceio)
 *   D. IMPEDIMENTO: atacante além do penúltimo defensor (o goleiro conta), à frente da bola, no campo de ataque;
 *      e o passe que SAI pra quem está nessa posição (devia ser impedimento)
 *   E. FALTAS E CARTÕES do plano (por partida)
 *
 *   python scripts/gerar-planos-estresse.py node_modules/olefoot-campo.json 40 && npx tsx scripts/regua-campo.mts node_modules/olefoot-campo.json
 */
import { readFileSync } from 'node:fs';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { montarFichas } from '../src/partidaViva/escalacao';
import { fatorDoMinuto } from '../src/partidaViva/ritmo';
import { msParaMostrar } from '../src/partidaViva/cronograma';
import { comprimirEventos } from '../src/partidaViva/compressao';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan } from '../src/match/quickPlanTypes';

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const partidas = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Entrada[];
const C = 105, L = 68;
const fora = (x: number, z: number) => Math.max(0, -x, x - C, -z, z - L);

let qDono = 0, qDonoFora = 0, qBolaFora = 0, maxFora = 0, saidas = 0;
const lateralDentro: number[] = [];
let qSemVoo = 0, qFlutua = 0, maiorFlutua = 0;
let esperando = 0;
let qAtac = 0, qImp = 0, passes = 0, passesImp = 0, isolados = 0;
const topoAlto: number[] = [], topoRasteiro: number[] = [], vooAltoDur: number[] = []; let quiques = 0, vooAtual: any = null, topo = 0, hAnt = 0, desceAnt = false;
let hC = 0;
let amarelos = 0, vermelhos = 0, faltas = 0, vPerigo = 0, vBrusco = 0, somaForca = 0;
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : '—');
const q = (v: number[], p: number) => { const o = [...v].sort((a, b) => a - b); return o.length ? o[Math.min(o.length - 1, Math.floor(p * o.length))]! : NaN; };

for (const [n, e] of partidas.entries()) {
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20 }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20 }))),
  ];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  for (const ev of e.plan.events) {
    if (ev.kind.startsWith('yellow_')) amarelos++;
    if (ev.kind.startsWith('red_')) { vermelhos++; if (ev.falta?.perigo) vPerigo++; else if ((ev.falta?.forca ?? 0) >= 0.92) vBrusco++; }
    if (ev.falta) { faltas++; somaForca += ev.falta.forca; }
  }
  const doMinuto = new Map<number, NonNullable<typeof e.plan.jogadas>>();
  for (const j of e.plan.jogadas ?? []) doMinuto.set(j.m, [...(doMinuto.get(j.m) ?? []), j]);
  const jogadas = new Map([...doMinuto].map(([m, l]) => [m, l[0]!] as const));
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  let foraAntes = false, flutua = 0, vooObj: unknown = null;
  let lateralDe: unknown = null, lateralZ = 0;
  const medir = () => {
    const d = co.dono, b = co.bola;
    // B. lateral: guarda onde quem cobra está enquanto a bola está nas mãos; mede quando ela sai (o voo começa)
    if (d) { const j = co.jeitos.get(d); if (j && j.g === 'lateral' && j.ate > co.t) { lateralDe = d; lateralZ = d.z; } }
    if (co.voo && co.voo !== vooObj) {
      vooObj = co.voo;
      if (lateralDe) { lateralDentro.push(lateralZ < L / 2 ? lateralZ : L - lateralZ); lateralDe = null; }
      // D. o passe que sai pra quem está em impedimento (posição na hora do passe)
      const v = co.voo, para = v.para;
      if (para && co.dono !== para && !co.festa) {
        passes++;
        const ataca = para.f.lado, dir = ataca === 'home' ? 1 : -1;
        const ordem = co.corpos.filter((o) => o.f.lado !== ataca).map((o) => o.x * dir).sort((a, b) => b - a);
        const pen = ordem[1] ?? 0, origem = v.x0 * dir;
        if (para.x * dir > pen + 0.5 && para.x * dir > origem && (dir === 1 ? para.x > C / 2 : para.x < C / 2)) passesImp++;
      }
    }
    if (!co.voo) vooObj = null;
    // F. a altura da bola: o topo de cada voo (alto × rasteiro) e os quiques da bola solta
    if (co.voo !== vooAtual) {
      if (vooAtual && !vooAtual.chute) { const alto = vooAtual.altura > 0.6 || (vooAtual.h1 ?? 0) > 0.5 || (vooAtual.h0 ?? 0) > 0.5; (alto ? topoAlto : topoRasteiro).push(topo); if (alto) vooAltoDur.push(vooAtual.dur); }
      vooAtual = co.voo; topo = 0;
    }
    if (co.voo) topo = Math.max(topo, b.h);
    else { const desce = b.h < hAnt; if (hAnt <= 0.001 && b.h > 0.001 && desceAnt === true) quiques++; desceAnt = desce || b.h <= 0.001 ? true : false; }
    hAnt = b.h;
    if (co.festa || co.posicionados.size) { foraAntes = false; flutua = 0; return; }
    // A. dono fora do campo (fora a cobrança de lateral, que é de fora mesmo)
    if (d) {
      const j = co.jeitos.get(d), cobrando = !!j && j.ate > co.t && j.g === 'lateral';
      if (!cobrando && !co.voo) {
        qDono++;
        const fd = fora(d.x, d.z), fb = fora(b.x, b.z);
        if (fd > 0.3) qDonoFora++;
        if (fb > 0.2) qBolaFora++;
        maxFora = Math.max(maxFora, fd);
        if (fd > 0.3 && !foraAntes) saidas++;
        if (fd > 0.3 && !foraAntes && process.env.VER_FORA) { const jj = co.jeitos.get(d); console.log('VER_FORA', fd.toFixed(2), d.f.slot, 'x', d.x.toFixed(1), 'z', d.z.toFixed(1), 'jeito', jj ? `${jj.g} ${(jj.ate - co.t).toFixed(2)}` : '-', 'v', Math.hypot(d.vx, d.vz).toFixed(1)); }
        foraAntes = fd > 0.3;
      }
    }
    // C. bola parada no ar
    if (!co.voo) {
      qSemVoo++;
      const j = d ? co.jeitos.get(d) : undefined, naMao = !!j && j.ate > co.t && (j.g === 'lateral' || j.g === 'mao');
      // (parada no ar = acima de 0,3 m sem subir nem descer; a bola quicando não conta)
      const parada = Math.abs(b.h - hC) < 0.005; hC = b.h;
      if (b.h > 0.3 && parada && !naMao && co.t >= co.naCabecaAte) { qFlutua++; flutua += DT; maiorFlutua = Math.max(maiorFlutua, flutua); } else flutua = 0;
    }
    // D. atacante em posição de impedimento (com o time dele com a bola no pé)
    if (d && !co.voo) {
      const ataca = d.f.lado, dir = ataca === 'home' ? 1 : -1;
      const ordem = co.corpos.filter((o) => o.f.lado !== ataca).map((o) => o.x * dir).sort((a, b) => b - a);
      const pen = ordem[1] ?? 0;
      for (const c of co.corpos) {
        if (c.f.lado !== ataca || c === d || c.f.slot === 'gol') continue;
        if (c.x * dir < C / 2) continue;
        qAtac++;
        if (c.x * dir > pen + 0.5 && c.x * dir > d.x * dir) {
          qImp++;
          // isolado esperando: além da linha por 3 m ou mais
          // (esperando = isolado ≥ 3 m além e NÃO voltando: quem recompõe correndo depois da perda é transição, não espera)
          if (c.x * dir > pen + 3 && c.vx * dir > -1.5) esperando++;
          if (c.x * dir > pen + 3) { isolados++; if (process.env.VER_IMP && Math.random() < 0.02) console.log('VER_IMP', c.f.slot, 'além', (c.x * dir - pen).toFixed(1), 'cobranca', co.cobranca?.tipo ?? '-', 'alvo', c.alvo ? (c.alvo.x * dir - pen).toFixed(1) : '-', 'v', (c.vx * dir).toFixed(1), 'envolvido', !!co.envolvidos?.has(c), 'bolaX', (d.x * dir).toFixed(0), 'pen', pen.toFixed(0)); }
        }
      }
    }
  };
  let acumulado = 0;
  const esperar = (passos: number) => {
    for (let i = 0; i < passos; i++) {
      acumulado += DT * co.escalaDoTempo();
      while (acumulado >= DT) { co.passo(); medir(); acumulado -= DT; }
    }
  };
  const quadro = (minuto: number, extra: Partial<QuadroAoVivo>): QuadroAoVivo => {
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === minuto);
    return {
      minuto, fase: 'playing', placarCasa: 0, placarFora: 0, momento: e.plan.momentum_curve[Math.max(0, minuto - 1)] ?? 50,
      lance: null, gol: null, narracao: [],
      posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null,
      jogada: jogadas.get(minuto) ?? null, jogadasDoMinuto: doMinuto.get(minuto) ?? null, ...extra,
    };
  };
  for (let minuto = 1; minuto <= 90; minuto++) {
    entregarQuadro(co, quadro(minuto, {}), []);
    for (const ev of comprimirEventos(e.plan.events.filter((x) => x.minute === minuto))) {
      if (ev.kind.startsWith('goal_') && ev.cadeia) {
        entregarQuadro(co, quadro(minuto, { gol: { chave: `g-${minuto}-${ev.actor_id}`, nome: 'x', lado: ev.actor_side, actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg } }), []);
        esperar(160);
        entregarQuadro(co, quadro(minuto, {}), []);
      } else if (ev.cadeia && !ev.kind.startsWith('penalty_')) {
        entregarQuadro(co, quadro(minuto, { lance: ev }), []);
        esperar(Math.round(msParaMostrar(ev.cadeia) / 1000 / DT));
      }
    }
    entregarQuadro(co, quadro(minuto, {}), []);
    esperar(Math.round((1.1 * fatorDoMinuto(jogadas.get(minuto))) / DT));
  }
}
const N = partidas.length;
console.log(`\nRÉGUA DO CAMPO — ${N} partidas`);
console.log(`A  dono fora do campo (> 0,3 m)        ${pct(qDonoFora, qDono)} dos quadros com a bola no pé · ${(saidas / N).toFixed(1)} saídas por partida · mais longe ${maxFora.toFixed(1)} m · bola fora com dono ${pct(qBolaFora, qDono)}   (meta 0)`);
console.log(`B  lateral: quem cobra, dentro do campo  P50 ${q(lateralDentro, 0.5).toFixed(2)} m · P95 ${q(lateralDentro, 0.95).toFixed(2)} m · ${lateralDentro.length} laterais   (meta ≤ 0: atrás da linha)`);
console.log(`C  bola parada no ar (> 0,3 m, sem voo)  ${pct(qFlutua, qSemVoo)} dos quadros sem voo · maior ${maiorFlutua.toFixed(1)} s   (meta ~0, maior < 0,5 s)`);
console.log(`D  atacante em impedimento               ${pct(qImp, qAtac)} (isolado ≥ 3 m além: ${pct(isolados, qAtac)}; ESPERANDO lá, sem voltar: ${pct(esperando, qAtac)}) · passe saindo pra quem está impedido ${pct(passesImp, passes)} de ${passes}   (meta: isolado ~0, passe impedido ~0)`);
console.log(`F  topo do voo alto  P10 ${q(topoAlto, 0.1).toFixed(1)} · P50 ${q(topoAlto, 0.5).toFixed(1)} · P90 ${q(topoAlto, 0.9).toFixed(1)} · máx ${Math.max(...topoAlto).toFixed(1)} m (${topoAlto.length}; voo P50 ${q(vooAltoDur, 0.5).toFixed(2)} s) · rasteiro P90 ${q(topoRasteiro, 0.9).toFixed(2)} m · quiques da bola solta ${(quiques / N).toFixed(1)}/partida`);
console.log(`E  cartões por partida                   amarelo ${(amarelos / N).toFixed(2)} · vermelho ${(vermelhos / N).toFixed(2)} · vermelho por perigo de gol ${(vPerigo / N).toFixed(2)} · por entrada violenta ${(vBrusco / N).toFixed(2)} · força média ${faltas ? (somaForca / faltas).toFixed(2) : '—'}`);
