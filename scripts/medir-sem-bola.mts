/**
 * ESTUDO — o JOGO SEM A BOLA (fundador 25/11: movimentação 5 de 10).
 * Toca partidas do motor no coreógrafo, no relógio do modo Lances, e mede o que os 21 que NÃO têm a bola fazem:
 * opções de passe, marcação, cobertura, linha de defesa, arrancadas, impedimento.
 *
 *   python3 scripts/gerar-planos-estresse.py /tmp/planos.json 40 && npx tsx scripts/medir-sem-bola.mts /tmp/planos.json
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
const CLASSES = ['regista', 'maestro', 'ponta_driblador', 'velocista', 'box_to_box', 'matador', undefined];

let amostras = 0, somaOpcoes = 0, comDuas = 0, comApoio = 0;
let atacantesNaZona = 0, atacantesMarcados = 0;
let pressoes = 0, pressoesComCobertura = 0;
let somaLinha = 0, nLinha = 0;
/** A linha ORGANIZADA (Etapa 2): o rival com a bola há 4 s ou mais no nosso campo — fora da recomposição depois da perda. */
let somaLinhaOrg = 0, nLinhaOrg = 0;
let somaVel = 0, nVel = 0, parados = 0;
let arrancadas = 0, impedidos = 0, nImp = 0, empilhados = 0;
let passesNoAr = 0, recebedorLivre = 0, somaFolga = 0;
const porEspaco: Record<string, { n: number; soma: number; livre: number }> = { '1': { n: 0, soma: 0, livre: 0 }, '0': { n: 0, soma: 0, livre: 0 }, '-1': { n: 0, soma: 0, livre: 0 } };

/** Distância do ponto P ao segmento AB. */
function aoSegmento(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax, vz = bz - az, n = vx * vx + vz * vz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / n));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

for (const [n, e] of partidas.entries()) {
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20, classe: CLASSES[(i + n) % CLASSES.length] }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20, classe: CLASSES[(i + n + 3) % CLASSES.length] }))),
  ];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  // Etapa 3 (minuto inteiro): o minuto pode ter várias posses; `jogada` é a 1ª, `jogadasDoMinuto` todas, em ordem.
  const doMinuto = new Map<number, NonNullable<typeof e.plan.jogadas>>();
  for (const j of e.plan.jogadas ?? []) doMinuto.set(j.m, [...(doMinuto.get(j.m) ?? []), j]);
  const jogadas = new Map([...doMinuto].map(([m, l]) => [m, l[0]!] as const));
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  const correndo = new Map<unknown, number>();
  let posseDe: string | null = null, posseDesde = 0;
  let vooVisto: { para: (typeof co.corpos)[number]; e: number } | null = null;
  let vooObj: unknown = null;
  /** O passe que CHEGA: quem recebeu está livre (nenhum rival a menos de 3 m) na hora do domínio? Separado pelo que o motor viu. */
  const medirPasse = () => {
    const v = co.voo;
    if (v && v !== vooObj) {
      vooObj = v;
      vooVisto = v.para && !co.festa && !co.posicionados.size ? { para: v.para, e: co.espacoDoPlano.get(v.para)?.e ?? 0 } : null;
      return;
    }
    if (v || !vooVisto) { if (!v) vooObj = null; return; }
    const { para, e } = vooVisto;
    vooVisto = null; vooObj = null;
    if (co.dono !== para) return;
    const rivais = co.corpos.filter((c) => c.f.lado !== para.f.lado && c.f.slot !== 'gol');
    const perto = Math.min(...rivais.map((o) => Math.hypot(o.x - para.x, o.z - para.z)));
    passesNoAr++; somaFolga += Math.min(15, perto); if (perto >= 3) recebedorLivre++;
    const g = porEspaco[String(e)]!;
    g.n++; g.soma += Math.min(15, perto); if (perto >= 3) g.livre++;
  };
  const medir = () => {
    const d = co.dono;
    if (d && d.f.lado !== posseDe) { posseDe = d.f.lado; posseDesde = co.t; }
    if (!d || co.festa || co.posicionados.size || co.voo) return;
    const ataca = d.f.lado, dir = ataca === 'home' ? 1 : -1;
    const meus = co.corpos.filter((c) => c.f.lado === ataca && c !== d && c.f.slot !== 'gol');
    const deles = co.corpos.filter((c) => c.f.lado !== ataca);
    const delesLinha = deles.filter((c) => c.f.slot !== 'gol');
    amostras++;
    // 1. opções de passe: companheiro a 5–22 m, com a linha livre e sem rival colado
    let opcoes = 0, apoio = false;
    for (const c of meus) {
      const dist = Math.hypot(c.x - d.x, c.z - d.z);
      if (dist >= 6 && dist <= 14) apoio = true;
      if (dist < 5 || dist > 22) continue;
      const livre = !deles.some((o) => aoSegmento(o.x, o.z, d.x, d.z, c.x, c.z) < 2.2 && Math.hypot(o.x - d.x, o.z - d.z) > 2.5);
      const solto = !deles.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 3);
      if (livre && solto) opcoes++;
    }
    somaOpcoes += opcoes; if (opcoes >= 2) comDuas++; if (apoio) comApoio++;
    // 2. marcação: atacantes nos últimos 35 m com rival a menos de 3,5 m
    const gol = ataca === 'home' ? C : 0;
    for (const c of meus) {
      if (Math.abs(gol - c.x) > 35) continue;
      atacantesNaZona++;
      if (delesLinha.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 3.5)) atacantesMarcados++;
    }
    // 3. cobertura: alguém pressiona (a menos de 3 m da bola) e há outro 4–11 m atrás, do lado do gol
    const pressiona = delesLinha.find((o) => Math.hypot(o.x - d.x, o.z - d.z) < 3);
    if (pressiona) {
      pressoes++;
      if (delesLinha.some((o) => o !== pressiona && (o.x - d.x) * dir > 2 && Math.hypot(o.x - d.x, o.z - d.z) > 4 && Math.hypot(o.x - d.x, o.z - d.z) < 11 && Math.abs(o.z - d.z) < 7)) pressoesComCobertura++;
    }
    // 4. linha de defesa: os 4 de trás na mesma altura (desvio em metros)
    const tras = deles.filter((c) => ['zag1', 'zag2', 'le', 'ld'].includes(c.f.slot));
    if (tras.length === 4) {
      const m = tras.reduce((s, c) => s + c.x, 0) / 4;
      const dp = Math.sqrt(tras.reduce((s, c) => s + (c.x - m) ** 2, 0) / 4);
      somaLinha += dp; nLinha++;
      const noNosso = (deles[0]!.f.lado === 'home' ? d.x : 105 - d.x) < 52.5;
      if (co.t - posseDesde >= 4 && noNosso) { somaLinhaOrg += dp; nLinhaOrg++; }
    }
    // 5. movimento sem a bola
    for (const c of [...meus, ...delesLinha]) {
      const v = Math.hypot(c.vx, c.vz);
      somaVel += v; nVel++; if (v < 0.6) parados++;
    }
    // 6. arrancada sem a bola: companheiro no campo de ataque correndo pro gol a mais de 5,5 m/s por 0,8 s
    for (const c of meus) {
      const indo = c.vx * dir > 5.5 && (ataca === 'home' ? c.x > C / 2 : c.x < C / 2);
      const k = indo ? (correndo.get(c) ?? 0) + 1 : 0;
      if (k === 8) arrancadas++;
      correndo.set(c, k);
    }
    // 7. impedimento: atacante além do penúltimo defensor e da bola
    const ordem = deles.map((o) => o.x * dir).sort((a, b) => b - a);
    const penultimo = ordem[1] ?? 0;
    for (const c of meus) { nImp++; if (c.x * dir > penultimo + 0.5 && c.x * dir > d.x * dir && (ataca === 'home' ? c.x > C / 2 : c.x < C / 2)) impedidos++; }
    // 8. dois do mesmo time no mesmo metro
    for (const c of meus) if (meus.some((o) => o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 1)) empilhados++;
  };
  let acumulado = 0;
  const esperar = (passos: number) => {
    for (let i = 0; i < passos; i++) {
      acumulado += DT * co.escalaDoTempo();
      while (acumulado >= DT) { co.passo(); medirPasse(); medir(); acumulado -= DT; }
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
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : '—');
console.log(`\n${N} partidas, ${amostras} instantes com a bola no pé de alguém`);
console.log(`opções de passe livres por instante        ${(somaOpcoes / amostras).toFixed(2)}  (2 ou mais: ${pct(comDuas, amostras)})`);
console.log(`alguém oferecendo apoio a 6–14 m           ${pct(comApoio, amostras)}`);
console.log(`atacante marcado nos últimos 35 m          ${pct(atacantesMarcados, atacantesNaZona)}`);
console.log(`pressão na bola com cobertura atrás        ${pct(pressoesComCobertura, pressoes)}  (pressão em ${pct(pressoes, amostras)} dos instantes)`);
console.log(`linha de 4: desnível médio                 ${(somaLinha / Math.max(1, nLinha)).toFixed(1)} m  (organizada, rival com a bola há ≥ 4 s no nosso campo: ${(somaLinhaOrg / Math.max(1, nLinhaOrg)).toFixed(1)} m em ${((100 * nLinhaOrg) / Math.max(1, nLinha)).toFixed(0)}% dos instantes)`);
console.log(`velocidade média de quem está sem a bola   ${(somaVel / Math.max(1, nVel)).toFixed(2)} m/s  (parados: ${pct(parados, nVel)})`);
console.log(`arrancadas sem a bola por partida          ${(arrancadas / N).toFixed(1)}`);
console.log(`domínio com o rival a mais de 3 m           ${pct(recebedorLivre, passesNoAr)}  (rival mais perto: ${(somaFolga / Math.max(1, passesNoAr)).toFixed(1)} m, ${(passesNoAr / N).toFixed(0)} passes por partida)`);
for (const [k, nome] of [['1', 'motor viu SOLTO  '], ['0', 'sem marca do motor'], ['-1', 'motor viu MARCADO']] as const) { const g = porEspaco[k]!; console.log(`   ${nome}: rival mais perto a ${(g.soma / Math.max(1, g.n)).toFixed(1)} m · livre (3 m) ${pct(g.livre, g.n)} · ${(g.n / N).toFixed(1)} passes por partida`); }
console.log(`atacante em impedimento                    ${pct(impedidos, nImp)}`);
console.log(`dois do mesmo time no mesmo metro          ${pct(empilhados, nImp)}`);
