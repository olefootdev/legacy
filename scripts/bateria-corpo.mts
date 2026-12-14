/**
 * BATERIA DO CORPO (12/12) — o que a régua do corpo não via: corpo atravessando corpo, pé debaixo do gramado e trancos.
 * Roda dentro da régua do corpo (BATERIA=1), com o animador de verdade, em todo quadro de todo lance 3D:
 *
 *   npm run bateria:corpo            (20 partidas, todos os lances encenados; BATERIA_SAIDA=arquivo.json guarda a ficha)
 *
 * Mede pelos OSSOS (cápsulas com as medidas do corpo-padrão), não pela malha: é o que dá pra fazer sem tela em toda a
 * partida. O que só a malha mostra (pano amassado) é da régua de deformação. Limites: a régua não vê a correção feita
 * na placa de vídeo, e "dentro" quer dizer o CENTRO do osso a 2 cm ou mais para dentro da superfície (contato não conta).
 *
 *   FANTASMA  mão, antebraço, cotovelo ou joelho dentro do próprio tronco · mão dentro da coxa ou da cabeça ·
 *             canela atravessando canela ou coxa · pé na canela · um jogador dentro do outro · bola dentro do corpo
 *   GRAMADO   pé, joelho, mão, braço, tronco ou cabeça abaixo do chão (> 2 cm) · correndo ou deitado no ar
 *   IRREGULAR junta que gira > 90° num quadro · corpo que gira > 35° ou anda > 0,6 m num quadro · joelho pra trás ·
 *             pescoço > 55° · tornozelo fora de 12–135° · coluna dobrada > 75° · pernas abertas > 130° · conta inválida
 */
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';

type Acao = { time: number; getEffectiveWeight(): number };
export type CorpoB = { dono: string | null; raiz: THREE.Object3D; boneco: THREE.Object3D; golpeNome?: string | null; golpe?: Acao | null; loco: Record<string, Acao | undefined> };
type Familia = 'fantasma' | 'gramado' | 'irregular';
type Exemplo = { partida: number; t: number; id: string; clipe: string; noClipe: number; valor: number };
type Conta = { familia: Familia; unidade: string; quadros: number; episodios: number; pior: number; soma: number; porClipe: Record<string, number>; exemplos: Exemplo[] };

const NOMES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'] as const;
type Nome = (typeof NOMES)[number];
const JUNTAS: Nome[] = ['Spine', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
// medidas do corpo-padrão (m, antes da escala): scripts/atleta3d/regua_deformacao.py lê as mesmas do arquivo
const COXA = 0.435, TRONCO_A = 0.165, TRONCO_B = 0.115, R_COXA = 0.075, R_CABECA = 0.095, MARGEM = 0.02;
const CHAO: [Nome, number, string][] = [
  ['LeftToeBase', 0.035, 'pé'], ['RightToeBase', 0.035, 'pé'], ['LeftFoot', 0.05, 'pé'], ['RightFoot', 0.05, 'pé'], ['LeftLeg', 0.05, 'joelho'], ['RightLeg', 0.05, 'joelho'],
  ['LeftHand', 0.03, 'mão ou braço'], ['RightHand', 0.03, 'mão ou braço'], ['LeftForeArm', 0.035, 'mão ou braço'], ['RightForeArm', 0.035, 'mão ou braço'],
  ['LeftArm', 0.05, 'tronco ou cabeça'], ['RightArm', 0.05, 'tronco ou cabeça'], ['Hips', 0.09, 'tronco ou cabeça'], ['Spine2', 0.10, 'tronco ou cabeça'], ['Head', 0.08, 'tronco ou cabeça'],
];
/** Uma junta que gira mais que isto de um quadro para o outro (30 por segundo) é tranco: 90° = 2.700°/s, o dobro do joelho num pique. */
const LIMITE_TRANCO = 90;
const DEITADO = new Set(['noChao', 'dor']);
const UNIDADE: Record<string, string> = { cm: 'cm', g: '°', m: 'm', n: '' };

const A = new THREE.Vector3(), B = new THREE.Vector3(), D1 = new THREE.Vector3(), D2 = new THREE.Vector3(), R = new THREE.Vector3();
let ondeS = 0, ondeT = 0;
const rCanela = (u: number) => 0.055 - 0.022 * u, rCoxa = (u: number) => 0.085 - 0.028 * u;   // joelho→tornozelo, quadril→joelho
/** Distância entre dois segmentos (p1→q1, p2→q2); `ondeS`/`ondeT` = em que ponto de cada um (0–1). */
function entreSegmentos(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3): number {
  D1.subVectors(q1, p1); D2.subVectors(q2, p2); R.subVectors(p1, p2);
  const a = D1.dot(D1), e = D2.dot(D2), f = D2.dot(R), c = D1.dot(R), b = D1.dot(D2), den = a * e - b * b;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0, t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / Math.max(a, 1e-9))); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / Math.max(a, 1e-9))); }
  ondeS = s; ondeT = t;
  return A.copy(p1).addScaledVector(D1, s).distanceTo(B.copy(p2).addScaledVector(D2, t));
}
const aoSegmento = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => entreSegmentos(p, p, a, b);
const angulo = (a: THREE.Vector3, b: THREE.Vector3) => Math.acos(Math.min(1, Math.max(-1, a.dot(b) / Math.max(1e-9, a.length() * b.length())))) * 57.2958;

interface Visto { c: CorpoB; id: string; P: Record<Nome, THREE.Vector3>; esc: number; U: THREE.Vector3; S: THREE.Vector3; F: THREE.Vector3; alto: number; clipe: string; noClipe: number; sujo: boolean }

export function criarBateria() {
  const contas: Record<string, Conta> = {};
  const ossos = new WeakMap<CorpoB, Record<Nome, THREE.Object3D>>();
  const pontos = new WeakMap<CorpoB, Record<Nome, THREE.Vector3>>();
  const eixos = new WeakMap<CorpoB, [THREE.Vector3, THREE.Vector3, THREE.Vector3]>();
  const antes = new Map<string, { quadro: number; x: number; z: number; rot: number; q: Record<string, THREE.Quaternion> }>();
  const aberto = new Map<string, number>();
  const hist = [0, 0, 0, 0, 0, 0, 0, 0, 0]; const alturaDoPe: number[] = [], joelho = { frente: 0, tras: 0 };
  let cortes = 0, pulosNoCorte2D = 0, quadro = 0, corposQuadro = 0, limpos = 0, partidaAtual = -1, partidas = 0;
  const sujoPor: Record<Familia, number> = { fantasma: 0, gramado: 0, irregular: 0 };

  const marcar = (nome: string, familia: Familia, un: keyof typeof UNIDADE, v: Visto, valor: number, partida: number, t: number, dono = v.id) => {
    const k = (contas[nome] ??= { familia, unidade: UNIDADE[un]!, quadros: 0, episodios: 0, pior: 0, soma: 0, porClipe: {}, exemplos: [] });
    k.quadros++; k.soma += valor; k.porClipe[v.clipe] = (k.porClipe[v.clipe] ?? 0) + 1;
    const ch = nome + '|' + dono; if (aberto.get(ch) !== quadro - 1) k.episodios++; aberto.set(ch, quadro);
    if (valor > k.pior) k.pior = valor;
    if (k.exemplos.length < 6 || valor > k.exemplos[k.exemplos.length - 1]!.valor) {
      const igual = k.exemplos.find((e) => e.partida === partida && e.id === v.id && Math.abs(e.t - t) < 1.5);
      if (igual) { if (valor > igual.valor) Object.assign(igual, { t, valor, noClipe: v.noClipe, clipe: v.clipe }); }
      else k.exemplos.push({ partida, t: +t.toFixed(2), id: v.id, clipe: v.clipe, noClipe: +v.noClipe.toFixed(2), valor });
      k.exemplos.sort((a, b) => b.valor - a.valor); k.exemplos.length = Math.min(6, k.exemplos.length);
    }
    if (!v.sujo) { v.sujo = true; }
    (v as Visto & { fam?: Set<Familia> }).fam ??= new Set(); (v as Visto & { fam?: Set<Familia> }).fam!.add(familia);
  };
  /** Quanto o ponto está para dentro do tronco de `v` (m; 0 = fora). */
  const noTronco = (v: Visto, p: THREE.Vector3, margem = MARGEM): number => {
    A.subVectors(p, v.P.Hips); const t = A.dot(v.U);
    if (t < 0.03 * v.esc || t > v.alto - 0.02 * v.esc) return 0;
    const a = (TRONCO_A - margem) * v.esc, b = (TRONCO_B - margem) * v.esc, n = Math.hypot(A.dot(v.S) / a, A.dot(v.F) / b);
    return n < 1 ? (1 - n) * b + margem * v.esc : 0;
  };

  return {
    /** `corte2D`: o coreógrafo cortou desde o quadro anterior (marcarCorte) — o palco escurece a tela, 3D incluído (13/12).
     *  Quem pula nesse quadro vai pra "pulos no corte do 2D", fora da conta. SEM_CORTE_2D=1: conta como antes. */
    quadro(partida: number, t: number, corpos: CorpoB[], bola?: { x: number; z: number; h: number } | null, corte2D = false) {
      quadro++; if (partida !== partidaAtual) { partidaAtual = partida; partidas++; }
      const vistos: Visto[] = [];
      for (const c of corpos) {
        if (!c.dono || !c.raiz.visible) continue;
        let o = ossos.get(c);
        if (!o) { o = {} as Record<Nome, THREE.Object3D>; c.boneco.traverse((x) => { const n = x.name.replace(/^mixamorig:?/, '') as Nome; if ((x as THREE.Bone).isBone && NOMES.includes(n)) o![n] ??= x; }); ossos.set(c, o); pontos.set(c, Object.fromEntries(NOMES.map((n) => [n, new THREE.Vector3()])) as Record<Nome, THREE.Vector3>); eixos.set(c, [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]); }
        if (NOMES.some((n) => !o![n])) continue;
        const P = pontos.get(c)!, [U, S, F] = eixos.get(c)!;
        for (const n of NOMES) o[n].getWorldPosition(P[n]);
        const esc = P.LeftUpLeg.distanceTo(P.LeftLeg) / COXA;
        U.subVectors(P.Neck, P.Hips); const alto = U.length(); U.normalize();
        S.subVectors(P.LeftArm, P.RightArm).add(A.subVectors(P.LeftUpLeg, P.RightUpLeg)); S.addScaledVector(U, -S.dot(U)).normalize(); F.crossVectors(S, U);
        let clipe = '', noClipe = 0;
        if (c.golpeNome && c.golpe) { clipe = c.golpeNome; noClipe = c.golpe.time; }
        else { let p = 0; for (const [k, a] of Object.entries(c.loco)) { const w = a?.getEffectiveWeight() ?? 0; if (w > p) { p = w; clipe = 'loco:' + k; noClipe = a!.time; } } }
        vistos.push({ c, id: c.dono, P, esc, U, S, F, alto, clipe, noClipe, sujo: false });
      }
      let pulos = 0;
      for (const v of vistos) { const a = antes.get(v.id); if (a?.quadro === quadro - 1 && Math.hypot(v.c.raiz.position.x - a.x, v.c.raiz.position.z - a.z) > 0.6) pulos++; }
      if (corte2D && process.env.SEM_CORTE_2D) corte2D = false;
      if (corte2D) pulosNoCorte2D += pulos;
      const corte = pulos >= 3 || corte2D; if (corte) cortes++;
      for (const v of vistos) {
        const { P, esc } = v, m = (nome: string, fam: Familia, un: keyof typeof UNIDADE, valor: number) => marcar(nome, fam, un, v, valor, partida, t);
        corposQuadro++;
        if (NOMES.some((n) => !Number.isFinite(P[n].x + P[n].y + P[n].z))) { m('conta inválida', 'irregular', 'n', 1); continue; }
        // ── FANTASMA: o próprio corpo ──
        for (const l of ['Left', 'Right'] as const) {
          const mao = P[`${l}Hand`], cot = P[`${l}ForeArm`], jo = P[`${l}Leg`];
          let d = noTronco(v, mao); if (d) m('mão dentro do tronco', 'fantasma', 'cm', d * 100);
          d = noTronco(v, A.addVectors(mao, cot).multiplyScalar(0.5).clone()); if (d) m('antebraço dentro do tronco', 'fantasma', 'cm', d * 100);
          d = noTronco(v, cot); if (d) m('cotovelo dentro do tronco', 'fantasma', 'cm', d * 100);
          d = noTronco(v, jo); if (d) m('joelho dentro do tronco', 'fantasma', 'cm', d * 100);
          for (const k of ['Left', 'Right'] as const) { const f = (R_COXA - MARGEM) * esc - aoSegmento(mao, P[`${k}UpLeg`], P[`${k}Leg`]); if (f > 0) m('mão dentro da coxa', 'fantasma', 'cm', (f + MARGEM * esc) * 100); }
          const cab = A.subVectors(P.Head, P.Neck).normalize().multiplyScalar(0.09 * esc).add(P.Head).clone(), fc = (R_CABECA - 0.025) * esc - mao.distanceTo(cab);
          if (fc > 0) m('mão dentro da cabeça', 'fantasma', 'cm', (fc + 0.025 * esc) * 100);
        }
        const dcc = entreSegmentos(P.LeftLeg, P.LeftFoot, P.RightLeg, P.RightFoot), cc = (rCanela(ondeS) + rCanela(ondeT)) * esc - dcc;
        if (cc > 0.035 * esc) m('canela atravessa canela', 'fantasma', 'cm', cc * 100);
        for (const [a, b] of [['Left', 'Right'], ['Right', 'Left']] as const) {
          const dct = entreSegmentos(P[`${a}Leg`], P[`${a}Foot`], P[`${b}UpLeg`], P[`${b}Leg`]), ct = (rCanela(ondeS) + rCoxa(ondeT)) * esc - dct;
          if (ct > 0.045 * esc) m('canela atravessa a outra coxa', 'fantasma', 'cm', ct * 100);
          const dpc = entreSegmentos(P[`${a}Foot`], P[`${a}ToeBase`], P[`${b}Leg`], P[`${b}Foot`]), pc = (0.04 + rCanela(ondeT)) * esc - dpc;
          if (pc > 0.04 * esc) m('pé atravessa a outra canela', 'fantasma', 'cm', pc * 100);
        }
        // ── GRAMADO ──
        const fundo: Record<string, number> = {}; let maisBaixo = Infinity;
        for (const [n, r, parte] of CHAO) { const baixo = P[n].y - r * esc; if (baixo < maisBaixo) maisBaixo = baixo; if (-baixo > 0.02) fundo[parte] = Math.max(fundo[parte] ?? 0, -baixo); }
        for (const [parte, f] of Object.entries(fundo)) m(`${parte} abaixo do gramado`, 'gramado', 'cm', f * 100);
        const pe = Math.min(P.LeftToeBase.y, P.RightToeBase.y, P.LeftFoot.y - 0.04 * esc, P.RightFoot.y - 0.04 * esc) - 0.035 * esc;
        if (process.env.BAT_DBG) { const g = ((globalThis as any).__pe ??= {}); (g[v.clipe] ??= []).push(pe, esc, v.c.raiz.position.y, v.c.boneco.position.y, P.Hips.y); }
        if (v.clipe.startsWith('loco:')) { const peAlto = Math.max(P.LeftFoot.y, P.RightFoot.y) / esc; if (peAlto > 0.78) m('perna chuta no ar andando', 'irregular', 'cm', peAlto * 100); alturaDoPe.push(pe); if (pe > 0.12) m('correndo no ar', 'gramado', 'cm', pe * 100); }
        else if (DEITADO.has(v.clipe) && maisBaixo > 0.08) m('deitado no ar', 'gramado', 'cm', maisBaixo * 100);
        // ── IRREGULARIDADES ──
        const ant = antes.get(v.id), o = ossos.get(v.c)!, seguido = !corte && ant?.quadro === quadro - 1;
        const rot = v.c.raiz.rotation.y, x = v.c.raiz.position.x, z = v.c.raiz.position.z;
        if (seguido) {
          const dr = Math.abs(Math.atan2(Math.sin(rot - ant!.rot), Math.cos(rot - ant!.rot))) * 57.2958, dp = Math.hypot(x - ant!.x, z - ant!.z);
          if (dr > 35) m('corpo gira num quadro só', 'irregular', 'g', dr);
          if (dp > 0.6) { m('corpo pula de lugar', 'irregular', 'm', dp); if (process.env.VER_PULO) console.log(`PULO p${partida} t=${t.toFixed(2)} ${v.id} ${v.clipe} ${dp.toFixed(2)} m · de ${ant!.x.toFixed(1)},${ant!.z.toFixed(1)} pra ${x.toFixed(1)},${z.toFixed(1)}`); }
          let pior = 0, qual = '';
          for (const j of JUNTAS) { const g = 2 * Math.acos(Math.min(1, Math.abs(o[j].quaternion.dot(ant!.q[j]!)))) * 57.2958; if (g > pior) { pior = g; qual = j; } }
          hist[Math.min(8, Math.floor(pior / 20))]!++;
          if (pior > LIMITE_TRANCO) { m('tranco de junta', 'irregular', 'g', pior); const k = contas['tranco de junta']!; (k as Conta & { porJunta?: Record<string, number> }).porJunta ??= {}; const pj = (k as Conta & { porJunta?: Record<string, number> }).porJunta!; pj[qual.replace(/^(Left|Right)/, '')] = (pj[qual.replace(/^(Left|Right)/, '')] ?? 0) + 1; }
        }
        const q = ant?.q ?? {}; for (const j of JUNTAS) (q[j] ??= new THREE.Quaternion()).copy(o[j].quaternion);
        antes.set(v.id, { quadro, x, z, rot, q });
        for (const l of ['Left', 'Right'] as const) {
          const coxa = D1.subVectors(P[`${l}Leg`], P[`${l}UpLeg`]).clone(), canela = D2.subVectors(P[`${l}Foot`], P[`${l}Leg`]).clone(), dobra = angulo(coxa, canela);
          if (dobra > 12) { const s = coxa.clone().cross(canela).dot(v.S); if (s > 0) joelho.frente++; else { joelho.tras++; m('joelho dobra para trás', 'irregular', 'g', dobra); } }
          const tz = angulo(canela, A.subVectors(P[`${l}ToeBase`], P[`${l}Foot`]).clone());
          if (tz < 12 || tz > 135) m('tornozelo torcido', 'irregular', 'g', tz < 12 ? 12 - tz : tz - 135);
        }
        const pesc = angulo(A.subVectors(P.Head, P.Neck).clone(), B.subVectors(P.Neck, P.Spine2).clone()); if (pesc > 55) m('pescoço dobrado demais', 'irregular', 'g', pesc);
        const col = angulo(A.subVectors(P.Spine, P.Hips).clone(), B.subVectors(P.Neck, P.Spine2).clone()); if (col > 75) m('coluna dobrada demais', 'irregular', 'g', col);
        const abre = angulo(A.subVectors(P.LeftLeg, P.LeftUpLeg).clone(), B.subVectors(P.RightLeg, P.RightUpLeg).clone()); if (abre > 130) m('pernas abertas demais', 'irregular', 'g', abre);
        if (v.clipe.startsWith('loco:') && v.U.y < 0.64) m('correndo caído', 'irregular', 'g', Math.acos(v.U.y) * 57.2958);
      }
      // ── FANTASMA: um jogador dentro do outro, e a bola dentro do corpo ──
      for (let i = 0; i < vistos.length; i++) for (let j = i + 1; j < vistos.length; j++) {
        const a = vistos[i]!, b = vistos[j]!; if (a.P.Hips.distanceTo(b.P.Hips) > 1.6) continue;
        const tt = 2 * TRONCO_B * a.esc - entreSegmentos(a.P.Hips, a.P.Neck, b.P.Hips, b.P.Neck);
        if (tt > 0.06) marcar('tronco dentro do tronco de outro', 'fantasma', 'cm', a, tt * 100, partida, t, a.id + b.id);
        for (const [x, y] of [[a, b], [b, a]] as const) {
          let pior = 0; for (const n of ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'Head'] as Nome[]) pior = Math.max(pior, noTronco(y, x.P[n]));
          if (pior) marcar('braço ou perna dentro de outro jogador', 'fantasma', 'cm', x, pior * 100, partida, t, x.id + y.id);
        }
      }
      if (bola) { const pb = new THREE.Vector3(bola.x - 52.5, bola.h + 0.11, bola.z - 34); for (const v of vistos) { if (v.P.Hips.distanceTo(pb) > 1.2) continue; const d = noTronco(v, pb, 0); if (d > 0.04) { marcar('bola dentro do corpo', 'fantasma', 'cm', v, d * 100, partida, t); } } }
      for (const v of vistos) { const fam = (v as Visto & { fam?: Set<Familia> }).fam; if (!fam) limpos++; else for (const f of fam) sujoPor[f]++; }
    },
    fim(saida?: string) {
      const seg = corposQuadro / 30, ord = [...alturaDoPe].sort((a, b) => a - b), pq = (p: number) => (ord[Math.min(ord.length - 1, Math.floor(p * ord.length))] ?? 0) * 100;
      const pc = (n: number) => ((n / Math.max(1, corposQuadro)) * 100).toFixed(2);
      console.log(`\nBATERIA DO CORPO — ${partidas} partidas · ${quadro} quadros · ${corposQuadro} corpos-quadro (${(seg / 60).toFixed(1)} min de corpo em cena)`);
      console.log(`B0 corpos-quadro limpos ${pc(limpos)}% · com fantasma ${pc(sujoPor.fantasma)}% · com gramado ${pc(sujoPor.gramado)}% · com irregularidade ${pc(sujoPor.irregular)}%`);
      console.log(`   pé mais baixo na corrida (cm acima do chão): P5 ${pq(0.05).toFixed(1)} · P50 ${pq(0.5).toFixed(1)} · P95 ${pq(0.95).toFixed(1)} · joelho dobrando pro lado certo ${joelho.frente} × errado ${joelho.tras}`);
      console.log(`   cortes de cena (fora da conta) ${cortes} (pulos no corte do 2D, tela escura: ${pulosNoCorte2D}) · maior giro de junta por quadro: ${hist.map((n, i) => `${i * 20}${i === 8 ? '+' : '–' + (i * 20 + 20)}° ${((n / Math.max(1, hist.reduce((a, b) => a + b, 0))) * 100).toFixed(2)}%`).join(' · ')}`);
      for (const fam of ['fantasma', 'gramado', 'irregular'] as Familia[]) {
        console.log(`── ${fam.toUpperCase()}`);
        for (const [nome, k] of Object.entries(contas).filter(([, k]) => k.familia === fam).sort((a, b) => b[1].quadros - a[1].quadros)) {
          const clipes = Object.entries(k.porClipe).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c, n]) => `${c.replace('loco:', '~')} ${Math.round((n / k.quadros) * 100)}%`).join(' · ');
          const pj = (k as Conta & { porJunta?: Record<string, number> }).porJunta;
          console.log(`  ${nome.padEnd(40)} ${pc(k.quadros).padStart(6)}% · ${(k.quadros / 30).toFixed(1).padStart(6)} s · ${String(k.episodios).padStart(5)} vezes (${(k.episodios / partidas).toFixed(1)}/partida) · média ${(k.soma / k.quadros).toFixed(1)}${k.unidade} · pior ${k.pior.toFixed(1)}${k.unidade} | ${clipes}${pj ? ' | juntas: ' + Object.entries(pj).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([j, n]) => `${j} ${n}`).join(' · ') : ''}`);
        }
      }
      if (process.env.BAT_DBG) for (const [k, l] of Object.entries((globalThis as any).__pe as Record<string, number[]>)) { const n = l.length / 5; if (n < 150) continue; const col = (i: number) => l.filter((_, j) => j % 5 === i).sort((a, b) => a - b); const q = (v: number[], p: number) => v[Math.floor(p * (v.length - 1))]!; console.log('DBG', k.padEnd(22), n, 'pe P5/50/95', (q(col(0), .05) * 100).toFixed(1), (q(col(0), .5) * 100).toFixed(1), (q(col(0), .95) * 100).toFixed(1), 'esc', q(col(1), .05).toFixed(3), q(col(1), .95).toFixed(3), 'raiz.y', q(col(2), .05).toFixed(3), q(col(2), .95).toFixed(3), 'boneco.y', q(col(3), .5).toFixed(3), 'hips', q(col(4), .5).toFixed(3)); }
      const resumo = { cortes, giroPorQuadro: hist, partidas, quadros: quadro, corposQuadro, limpos: limpos / Math.max(1, corposQuadro), sujoPor, peNaCorrida: { p5: pq(0.05), p50: pq(0.5), p95: pq(0.95) }, joelho, contas };
      if (saida) writeFileSync(saida, JSON.stringify(resumo, null, 1));
      return resumo;
    },
  };
}
