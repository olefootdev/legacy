/**
 * ESTUDO — a CÂMERA do gol no 3D (fundador 24/11: "quando saiu o gol a câmera não acompanhou").
 * Toca os gols de partidas reais do motor no coreógrafo e passa cada quadro pelo diretor de TV (diretor3d.ts),
 * do jeito que a partida faz (o tempo é do palco 2D: `externo`). Sem tela: só a conta de onde a câmera está e
 * se a BOLA e o AUTOR cabem no quadro.
 *
 *   python3 scripts/gerar-planos-estresse.py /tmp/planos.json 40 && npx tsx scripts/medir-camera-3d.mts /tmp/planos.json
 *   ENTRADA=dentro → o 3D já estava em cena quando o gol chega (veio de um momento decisivo); padrão: entra com o gol
 *   VER=1 → lista todos os gols com problema · ASPECTO=0.8 → tela em pé (celular)
 *   Falha (código 1) se algum gol tiver problema: é o portão `npm run test:camera-3d`.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { montarFichas } from '../src/partidaViva/escalacao';
import { Diretor3D, type Plano } from '../src/partida3d/diretor3d';
import { quadroDoReplay, REPLAY_MS } from '../src/partidaViva/filme';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan } from '../src/match/quickPlanTypes';

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const partidas = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Entrada[];
const jaDentro = process.env.ENTRADA === 'dentro';
const ASPECTO = Number(process.env.ASPECTO ?? 1.6);
const FPS = 30;

const cam = new THREE.PerspectiveCamera(40, ASPECTO, 0.1, 500);
const v = new THREE.Vector3();
/** Onde o ponto cai na tela (−1..1 nos dois eixos = dentro) e a que distância da câmera. */
function naTela(pose: { pos: THREE.Vector3; olhar: THREE.Vector3; fov: number }, x: number, y: number, z: number) {
  cam.fov = pose.fov; cam.position.copy(pose.pos); cam.lookAt(pose.olhar); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  const dist = pose.pos.distanceTo(v.set(x - 52.5, y, z - 34));
  v.project(cam);
  return { dentro: Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1, sx: v.x, sy: v.y, dist };
}

let cortesTotal = 0, cortesNoContato = 0;
/** Rodada 4: quanto dura cada plano entre dois cortes (s) e o tranco da câmera (aceleração da posição, m/s²) por quadro. */
const duracaoPlano: number[] = [];
const tranco: number[] = [];
let gols = 0, golsSemBolaNoChute = 0, golsDeCima = 0, golsDeLonge = 0, golsAutorFora = 0, golsLadoErrado = 0;
let quadrosChute = 0, quadrosChuteFora = 0, quadrosFesta = 0, quadrosFestaFora = 0;
let golsVoando = 0, golsGolErrado = 0, quadrosJogada = 0, quadrosJogadaFora = 0;
let quadrosReplay = 0, quadrosReplayFora = 0, golsReplayVoa = 0, golsReplaySemBola = 0;
const saltosReplay: number[] = [];
let quadrosAoVivo = 0, quadrosAtrasLonge = 0;
const planoNoGol = new Map<Plano, number>();
const distNoGol: number[] = [];
const saltos: number[] = [];
const ruins: string[] = [];

for (const [n, e] of partidas.entries()) {
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20 }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20 }))),
  ];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  const d = new Diretor3D();
  d.externo = true;
  const jogadas = new Map((e.plan.jogadas ?? []).map((j) => [j.m, j] as const));
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  const quadro = (minuto: number, extra: Partial<QuadroAoVivo>): QuadroAoVivo => {
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === minuto);
    return {
      minuto, fase: 'playing', placarCasa: 0, placarFora: 0, momento: e.plan.momentum_curve[Math.max(0, minuto - 1)] ?? 50,
      lance: null, gol: null, narracao: [],
      posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null,
      jogada: jogadas.get(minuto) ?? null, ...extra,
    };
  };
  for (const ev of e.plan.events) {
    if (!ev.kind.startsWith('goal_') || !ev.cadeia?.acoes.length) continue;
    const minuto = ev.minute;
    // Um minuto de jogo corrido antes (o campo chega no gol vindo de algum lugar).
    entregarQuadro(co, quadro(minuto, { fase: 'leadin', aVista: process.env.SEM_AVISTA ? null : { chave: `av-${n}-${ev.minute}`, lado: ev.actor_side, cadeia: ev.cadeia, gol: true, autorId: ev.actor_id } }), []);
    let acumulado = 0;
    const rodar = (segReais: number, aoQuadro?: (golEntrou: boolean) => void) => {
      for (let i = 0; i < Math.round(segReais * FPS); i++) {
        acumulado += (1 / FPS) * co.escalaDoTempo();
        let entrou = false;
        while (acumulado >= DT) { co.passo(); acumulado -= DT; if (co.consumirCongelamento()) { entrou = true; acumulado = 0; break; } }
        aoQuadro?.(entrou);
      }
    };
    const desenhar = () => { const q = co.quadro(acumulado / DT); d.quadro(q, co.t, 1 / FPS); return { q, pose: d.pose(q, 1 / FPS) }; };
    if (jaDentro) { d.reiniciar(); rodar(3, () => { desenhar(); }); } else rodar(1.2);
    if (!jaDentro) d.reiniciar(true);
    entregarQuadro(co, quadro(minuto, { gol: { chave: `g-${n}-${minuto}-${ev.actor_id}`, nome: 'x', lado: ev.actor_side, actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg } }), []);
    gols++;
    // Até a bola entrar: guarda os quadros pra olhar o último 1,2 s (o chute).
    const antes: { fora: boolean; plano: Plano; dist: number }[] = [];
    let seqToque = co.quadro(0).toque?.seq ?? 0;
    const toquesEm: number[] = [], cortesEm: number[] = [];
    let velCam: THREE.Vector3 | null = null;
    let entrouEm = -1, tela = { dentro: true, sx: 0, sy: 0, dist: 0 }, planoAqui: Plano = d.plano, posAntes: THREE.Vector3 | null = null, planoAntes: Plano | null = null, maiorSalto = 0, ondeSaltou = '', bolaAntesQ: { x: number; z: number } | null = null, nAtras = 0, nAtrasLonge = 0;
    rodar(Number(process.env.JANELA) || 20, (entrou) => { // ciclo 2: 12 → 20 s — a construção que termina em gol (8 ações saindo do goleiro) leva ~14 s
      if (entrouEm >= 0) return;
      const q = co.quadro(acumulado / DT);
      if (entrou) d.golEntrou(q, ev.actor_id);
      d.quadro(q, co.t, 1 / FPS);
      const planoAntesDoGol = d.plano;
      const pose = d.pose(q, 1 / FPS);
      const t = naTela(pose, q.bola.x, q.bola.h, q.bola.z);
      // Câmera VOANDO: andou muito num quadro sem ter trocado de plano (corte seco é troca de plano; o mergulho desce de propósito).
      const bolaSaltou = bolaAntesQ ? Math.hypot(q.bola.x - bolaAntesQ.x, q.bola.z - bolaAntesQ.z) > 12 : false;
      bolaAntesQ = { x: q.bola.x, z: q.bola.z };
      if (posAntes && velCam && !entrou && !bolaSaltou && planoAntes === d.plano && d.plano !== 'mergulho') { const vn = pose.pos.clone().sub(posAntes).multiplyScalar(30); tranco.push(vn.distanceTo(velCam) * 30); }
      velCam = posAntes && planoAntes === d.plano ? pose.pos.clone().sub(posAntes).multiplyScalar(30) : null;
      if (posAntes && !entrou && !bolaSaltou && planoAntes === d.plano && d.plano !== 'mergulho') { const sl = pose.pos.distanceTo(posAntes); if (sl > maiorSalto) { maiorSalto = sl; ondeSaltou = `${d.plano}, bola em ${q.bola.x.toFixed(0)},${q.bola.z.toFixed(0)}, dono ${q.dono?.id ?? '-'}`; } }
      // S5 (Match Director): corte de plano a menos de 0,2 s de um toque na bola (o olho perde o contato).
      if (q.toque && q.toque.seq !== seqToque) { seqToque = q.toque.seq; toquesEm.push(co.t); }
      if (planoAntes && planoAntes !== d.plano && d.plano !== 'mergulho' && planoAntes !== 'mergulho' && !entrou) cortesEm.push(co.t); // (mergulho → transmissão não é corte: a câmera desce)
      posAntes = pose.pos.clone(); planoAntes = d.plano;
      // Atrás do gol ERRADO: a câmera de trás do gol com a jogada do outro lado do campo.
      // (30/11: a câmera recuou pra baixo da cobertura; os 62 m continuam contados do fosso, onde ela ficava — o que se mede é a
      //  bola longe do GOL filmado, não a distância da câmera)
      if (d.plano === 'atrasDoGol' && !entrou) { nAtras++; const sg = d.ladoDoGol === 'home' ? 1 : -1; if (Math.hypot(sg * 61.5 - (q.bola.x - 52.5), 7, 0.7 * (q.bola.z - 34)) > 62) nAtrasLonge++; }
      // P1 27/11: atrás do gol com a bola a mais de 35 m dele, fora do chute (a bola não está voando pro gol).
      if (!entrou) { quadrosAoVivo++; if (d.plano === 'atrasDoGol' && !co.voo?.chute && (d.ladoDoGol === 'home' ? 105 - q.bola.x : q.bola.x) > 35) quadrosAtrasLonge++; }
      if (entrou) { entrouEm = antes.length; tela = t; planoAqui = planoAntesDoGol; return; }
      antes.push({ fora: !t.dentro, plano: d.plano, dist: t.dist });
      (globalThis as any).__DBG = process.env.CHUTE && gols === Number(process.env.CHUTE); if ((globalThis as any).__DBG) console.log(`t=${co.t.toFixed(2)} ${d.plano} bola=(${q.bola.x.toFixed(1)},${q.bola.z.toFixed(1)}) dono=${q.dono?.id ?? '-'} cinema=${q.cinema} voo=${!!co.voo}`);
    });
    for (let i = 1; i < cortesEm.length; i++) duracaoPlano.push(cortesEm[i]! - cortesEm[i - 1]!);
    for (const tc of cortesEm) { cortesTotal++; if (toquesEm.some((tt) => Math.abs(tt - tc) <= 0.2)) cortesNoContato++; }
    if (entrouEm < 0) { ruins.push(`partida ${n} ${minuto}': a bola nunca entrou`); continue; }
    const chute = antes.slice(-Math.round(1.2 * FPS));
    const planoDoChute = chute[chute.length - 1]?.plano ?? planoAqui;
    planoNoGol.set(planoDoChute, (planoNoGol.get(planoDoChute) ?? 0) + 1);
    const fora = chute.filter((c) => c.fora).length;
    quadrosChute += chute.length; quadrosChuteFora += fora;
    const distChute = chute[chute.length - 1]?.dist ?? tela.dist;
    distNoGol.push(distChute);
    saltos.push(maiorSalto);
    const problemas: string[] = [];
    if (maiorSalto > 2.5) { golsVoando++; problemas.push(`a câmera andou ${maiorSalto.toFixed(1)} m num quadro durante a jogada (${ondeSaltou})`); }
    if (nAtrasLonge > 6) { golsGolErrado++; problemas.push(`câmera atrás do gol com a bola a mais de 62 m em ${nAtrasLonge} quadros`); }
    const foraNaJogada = antes.filter((c) => c.fora).length;
    quadrosJogada += antes.length; quadrosJogadaFora += foraNaJogada;
    if (fora > chute.length * 0.25) { golsSemBolaNoChute++; problemas.push(`bola fora do quadro em ${fora}/${chute.length} quadros do chute`); }
    if (planoDoChute === 'mergulho') { golsDeCima++; problemas.push('chute visto de cima (mergulho)'); }
    if (distChute > 45) { golsDeLonge++; problemas.push(`câmera a ${distChute.toFixed(0)} m da bola no chute (${planoDoChute})`); }
    // A câmera de trás do gol tem que estar atrás do gol ONDE a bola entrou.
    {
      const q = co.quadro(1); d.quadro(q, co.t, 0); const pose = d.pose(q, 0);
      const ladoDaBola = q.bola.x > 52.5 ? 1 : -1;
      if (Math.sign(pose.pos.x) !== ladoDaBola) { golsLadoErrado++; problemas.push(`imagem do gol do outro lado do campo (câmera em x=${pose.pos.x.toFixed(0)}, bola em ${(q.bola.x - 52.5).toFixed(0)})`); }
    }
    // Depois do gol (congelado → close → órbita): o autor no quadro.
    let festaFora = 0, festaTotal = 0, nFesta = 0;
    rodar(3.4, () => {
      const { q, pose } = desenhar();
      if (nFesta++ < 0.7 * FPS) return; // imagem congelada no gol: a câmera ainda está na bola
      const a = q.jogadores.find((j) => j.f.id === ev.actor_id);
      if (!a) return;
      festaTotal++;
      if (!naTela(pose, a.x, 1.2, a.z).dentro) festaFora++;
    });
    quadrosFesta += festaTotal; quadrosFestaFora += festaFora;
    if (festaFora > festaTotal * 0.25) { golsAutorFora++; problemas.push(`autor fora do quadro em ${festaFora}/${festaTotal} quadros da comemoração`); }
    // REPLAY (o do palco 2D: os últimos 2,2 s da jogada em 4 s): bola no quadro e a câmera sem atravessar o campo.
    {
      const fs = co.corpos.map((c) => c.f);
      let fora = 0, total = 0, salto = 0, antesPos: THREE.Vector3 | null = null, planoAntes: Plano | null = null;
      const nq = Math.round((REPLAY_MS / 1000) * FPS);
      for (let i = 0; i < nq; i++) {
        const prog = i / nq;
        const q = quadroDoReplay(co.filme, fs, ev.actor_id, prog);
        if (!q) break;
        d.replayExterno = { progresso: prog, lado: ev.actor_side, zDaBeira: quadroDoReplay(co.filme, fs, ev.actor_id, 0.5)?.bola.z };
        d.quadro(q, co.t, 1 / FPS);
        const pose = d.pose(q, 1 / FPS);
        total++;
        const tr = naTela(pose, q.bola.x, q.bola.h, q.bola.z);
        if (!tr.dentro) fora++;
        if (process.env.DEPURA && gols === Number(process.env.DEPURA) && i % 6 === 0) console.log(`${prog.toFixed(2)} ${d.plano} bola=(${q.bola.x.toFixed(1)},${q.bola.h.toFixed(1)},${q.bola.z.toFixed(1)}) cam=(${(pose.pos.x + 52.5).toFixed(1)},${pose.pos.y.toFixed(1)},${(pose.pos.z + 34).toFixed(1)}) tela=(${tr.sx.toFixed(2)},${tr.sy.toFixed(2)}) ${tr.dentro ? '' : 'FORA'}`);
        if (antesPos && planoAntes === d.plano) salto = Math.max(salto, pose.pos.distanceTo(antesPos));
        antesPos = pose.pos.clone(); planoAntes = d.plano;
      }
      d.replayExterno = null;
      quadrosReplay += total; quadrosReplayFora += fora;
      saltosReplay.push(salto);
      if (salto > 2.5) { golsReplayVoa++; problemas.push(`replay: a câmera andou ${salto.toFixed(1)} m num quadro`); }
      if (fora > total * 0.2) { golsReplaySemBola++; problemas.push(`replay: bola fora do quadro em ${fora}/${total} quadros`); }
    }
    if (problemas.length) ruins.push(`partida ${n} ${minuto}' (${ev.actor_side}, ${ev.cadeia.acoes.length} ações, gol #${gols}): ${problemas.join('; ')}`);
    d.fimDoGol();
    entregarQuadro(co, quadro(minuto, {}), []);
    rodar(1);
  }
}

const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : '—');
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };
console.log(`\n${gols} gols em ${partidas.length} partidas — 3D ${jaDentro ? 'já em cena' : 'entrando com o gol'} (tela ${ASPECTO}:1)`);
console.log(`plano de câmera no chute: ${[...planoNoGol].map(([p, k]) => `${p} ${pct(k, gols)}`).join(' · ')}`);
console.log(`chute visto de cima (mergulho)         ${golsDeCima} gols (${pct(golsDeCima, gols)})`);
console.log(`câmera a mais de 45 m da bola no chute ${golsDeLonge} gols (${pct(golsDeLonge, gols)}) — mediana ${med(distNoGol).toFixed(0)} m`);
console.log(`bola fora do quadro no chute           ${golsSemBolaNoChute} gols (${pct(golsSemBolaNoChute, gols)}) — ${pct(quadrosChuteFora, quadrosChute)} dos quadros`);
console.log(`imagem do gol do lado errado           ${golsLadoErrado} gols (${pct(golsLadoErrado, gols)})`);
console.log(`autor fora do quadro na comemoração    ${golsAutorFora} gols (${pct(golsAutorFora, gols)}) — ${pct(quadrosFestaFora, quadrosFesta)} dos quadros`);
console.log(`jogada inteira: bola fora do quadro    ${pct(quadrosJogadaFora, quadrosJogada)} dos quadros`);
{ const ds = [...duracaoPlano].sort((a, b) => a - b), tr = [...tranco].sort((a, b) => a - b); const q = (a: number[], p: number) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))]! : 0;
  console.log(`R4 plano entre cortes: P10 ${q(ds, 0.1).toFixed(2)} s · P50 ${q(ds, 0.5).toFixed(2)} s · < 1,2 s: ${ds.filter((x) => x < 1.2).length} de ${ds.length} · tranco da câmera P50 ${q(tr, 0.5).toFixed(1)} · P95 ${q(tr, 0.95).toFixed(1)} · P99 ${q(tr, 0.99).toFixed(1)} m/s²`); }
console.log(`corte de plano a ≤ 0,2 s de um toque ${cortesNoContato} de ${cortesTotal} cortes na jogada (Match Director S5)`);
console.log(`câmera voando pelo campo na jogada     ${golsVoando} gols (${pct(golsVoando, gols)}) — pior ${Math.max(0, ...saltos).toFixed(1)} m num quadro`);
console.log(`câmera atrás do gol errado             ${golsGolErrado} gols (${pct(golsGolErrado, gols)})`);
console.log(`atrás do gol com a bola a 35+ m dele   ${pct(quadrosAtrasLonge, quadrosAoVivo)} dos quadros da jogada (fora o chute)`);
console.log(`replay: bola fora do quadro            ${golsReplaySemBola} gols (${pct(golsReplaySemBola, gols)}) — ${pct(quadrosReplayFora, quadrosReplay)} dos quadros`);
console.log(`replay: câmera voando pelo campo       ${golsReplayVoa} gols (${pct(golsReplayVoa, gols)}) — pior ${Math.max(0, ...saltosReplay).toFixed(1)} m num quadro`);
if (ruins.length) console.log('\n' + ruins.slice(0, process.env.VER ? 200 : 8).join('\n'));
console.log(ruins.length ? `\n✗ ${ruins.length} gol(s) com problema de câmera` : '\n✓ a câmera acompanha todos os gols');
if (ruins.length) process.exit(1);
