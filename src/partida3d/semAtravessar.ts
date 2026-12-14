/**
 * BATERIA DO CORPO (12/12) — O CORPO NÃO ATRAVESSA O CORPO NEM O GRAMADO. docs/BATERIA-CORPO.md, passos P1–P5.
 * Os clipes foram feitos para um boneco mais fino: no corpo de atleta a mão passa por dentro da camisa na corrida, a
 * canela cruza a outra no passo lateral e o pé afunda na grama. Aqui a pose do quadro é corrigida nos OSSOS, depois do
 * clipe e das camadas do animador, só o que falta:
 *   bracosFora        — mão, meio do antebraço e cotovelo fora do tronco e a mão fora da coxa (o ombro abre)
 *   pernasSeparadas   — canela fora da outra canela e da outra coxa, pé fora da outra canela (a perna abre no quadril)
 *   colunaNoLimite    — a coluna não dobra mais que um corpo dobra (o passe de chapa e o chute correndo passavam de 75°)
 *   joelhosPraFrente  — depois do pé ir à bola (IK), o joelho não fica virado pra trás
 *   joelhoLongeDaOutra — no golpe, o joelho de quem bate contorna a perna de apoio (o pé fica na bola)
 *   tornozeloNoLimite — o pé não dobra além do tornozelo (agachado, o calcanhar sobe)
 *   recuarDaBola      — a bola que chega no goleiro não entra no peito: o quadril recua e ele a recebe à frente
 *   pisoDoCorpo       — corpo deitado: joelho, cotovelo, ombro, quadril, peito e cabeça não passam do chão (a raiz sobe)
 *   pisoDosPes        — pé (e mão de quem está no chão) abaixo do gramado sobe até a sola, dobrando o joelho
 * As medidas são as do corpo-padrão (as mesmas de scripts/atleta3d/regua_deformacao.py), na escala do corpo de cada um.
 * Sem alocar no quadro: os vetores são do módulo. Custo medido: ver docs/bateria/relatorio-dev.md.
 */
import * as THREE from 'three';
import { ikPerna } from './postura';

// medidas do corpo-padrão (m, antes da escala)
const COXA = 0.435, TRONCO_A = 0.165, TRONCO_B = 0.115, R_COXA = 0.075;
/** Quanto o centro do osso pode ficar para dentro da superfície (m): pulso e mão têm ~3 cm de raio, o pano encosta. */
const FOLGA = 0.007;
/** Sola abaixo do osso da ponta do pé e do tornozelo, e o raio das outras juntas no chão (m, antes da escala). */
const SOLA_PONTA = 0.036, SOLA_TORNOZELO = 0.05;
const rCanela = (u: number) => 0.055 - 0.022 * u, rCoxa = (u: number) => 0.085 - 0.028 * u;   // joelho→tornozelo, quadril→joelho

type Lado = 'Left' | 'Right';
interface Braco { ombro: THREE.Object3D; cotovelo: THREE.Object3D; mao: THREE.Object3D; mem: THREE.Quaternion }
interface Perna { coxa: THREE.Object3D; canela: THREE.Object3D; pe: THREE.Object3D; ponta: THREE.Object3D; mem: THREE.Quaternion }
interface Partes {
  quadril: THREE.Object3D; pescoco: THREE.Object3D; peito: THREE.Object3D; cabeca: THREE.Object3D; col: THREE.Object3D[];
  b: [Braco, Braco]; p: [Perna, Perna];
  /** Quanto a raiz subiu no quadro anterior (m), pra descer devagar. */
  sobe: number;
  /** Quanto o quadril recuou da bola no quadro anterior (m). */
  recuo: number;
  /** O giro de cada coxa em torno da linha quadril–tornozelo no quadro anterior (rad), de `joelhoLongeDaOutra`. */
  giro: [number, number];
}
const cache = new WeakMap<THREE.Object3D, Partes | null>();
function partes(raiz: THREE.Object3D): Partes | null {
  let c = cache.get(raiz);
  if (c !== undefined) return c;
  const n: Record<string, THREE.Object3D> = {};
  raiz.traverse((o) => { if (!(o as THREE.Bone).isBone) return; const k = o.name.replace(/^mixamorig:?/, ''); n[k] ??= o; });
  const braco = (l: Lado): Braco | null => n[`${l}Arm`] && n[`${l}ForeArm`] && n[`${l}Hand`] ? { ombro: n[`${l}Arm`]!, cotovelo: n[`${l}ForeArm`]!, mao: n[`${l}Hand`]!, mem: new THREE.Quaternion() } : null;
  const perna = (l: Lado): Perna | null => n[`${l}UpLeg`] && n[`${l}Leg`] && n[`${l}Foot`] && n[`${l}ToeBase`] ? { coxa: n[`${l}UpLeg`]!, canela: n[`${l}Leg`]!, pe: n[`${l}Foot`]!, ponta: n[`${l}ToeBase`]!, mem: new THREE.Quaternion() } : null;
  const bl = braco('Left'), br = braco('Right'), pl = perna('Left'), pr = perna('Right');
  c = n.Hips && n.Neck && n.Spine2 && n.Head && bl && br && pl && pr ? { quadril: n.Hips, pescoco: n.Neck, peito: n.Spine2, cabeca: n.Head, col: [n.Spine, n.Spine1, n.Spine2].filter(Boolean) as THREE.Object3D[], b: [bl, br], p: [pl, pr], sobe: 0, recuo: 0, giro: [0, 0] } : null;
  cache.set(raiz, c);
  return c;
}

const H = new THREE.Vector3(), U = new THREE.Vector3(), S = new THREE.Vector3(), F = new THREE.Vector3(), T = new THREE.Vector3();
const OM = new THREE.Vector3(), PT = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], DL = new THREE.Vector3(), EX = new THREE.Vector3(), V = new THREE.Vector3();
const CX = [new THREE.Vector3(), new THREE.Vector3()], JO = [new THREE.Vector3(), new THREE.Vector3()], TZ = [new THREE.Vector3(), new THREE.Vector3()], PN = [new THREE.Vector3(), new THREE.Vector3()];
const qP = new THREE.Quaternion(), qI = new THREE.Quaternion(), qW = new THREE.Quaternion(), qG = new THREE.Quaternion();
const D1 = new THREE.Vector3(), D2 = new THREE.Vector3(), RR = new THREE.Vector3(), CA = new THREE.Vector3(), CB = new THREE.Vector3(), ALVO = new THREE.Vector3();
let ondeS = 0, ondeT = 0;
/** Distância entre dois segmentos; `CA`/`CB` = o ponto mais perto em cada um, `ondeS`/`ondeT` = onde (0–1). */
function entreSegmentos(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3): number {
  D1.subVectors(q1, p1); D2.subVectors(q2, p2); RR.subVectors(p1, p2);
  const a = D1.dot(D1), e = D2.dot(D2), f = D2.dot(RR), c = D1.dot(RR), b = D1.dot(D2), den = a * e - b * b;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0, t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / Math.max(a, 1e-9))); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / Math.max(a, 1e-9))); }
  ondeS = s; ondeT = t;
  return CA.copy(p1).addScaledVector(D1, s).distanceTo(CB.copy(p2).addScaledVector(D2, t));
}

let alto = 0, esc = 1;
/** O tronco do quadro: quadril (H), eixo pra cima (U), pro lado esquerdo (S) e pra frente (F), altura e escala do corpo. */
function tronco(c: Partes): void {
  c.quadril.getWorldPosition(H); c.pescoco.getWorldPosition(U).sub(H); alto = U.length(); U.normalize();
  c.b[0].ombro.getWorldPosition(S); c.b[1].ombro.getWorldPosition(T); S.sub(T);
  for (let i = 0; i < 2; i++) { c.p[i]!.coxa.getWorldPosition(CX[i]!); c.p[i]!.canela.getWorldPosition(JO[i]!); }
  S.add(CX[0]!).sub(CX[1]!); S.addScaledVector(U, -S.dot(U)).normalize(); F.crossVectors(S, U);
  esc = CX[0]!.distanceTo(JO[0]!) / COXA;
}
/**
 * Quanto falta para o ponto `p` sair do tronco (m) e, em `DL`, o deslocamento que o tira (pelo caminho mais curto, no
 * plano do corte do tronco). Perto do quadril e do pescoço a exigência some aos poucos (a mão que balança abaixo do
 * quadril não leva um tranco ao subir).
 */
function foraDoTronco(p: THREE.Vector3, lado: number): number {
  T.subVectors(p, H); const t = T.dot(U);
  const k = Math.min(THREE.MathUtils.smoothstep(t, -0.03 * esc, 0.03 * esc), 1 - THREE.MathUtils.smoothstep(t, alto - 0.02 * esc, alto + 0.03 * esc));
  if (k <= 0) return 0;
  const a = (TRONCO_A - FOLGA) * esc, b = (TRONCO_B - FOLGA) * esc, x = T.dot(S), y = T.dot(F), n = Math.hypot(x / a, y / b);
  if (n >= 1) return 0;
  let gx = x / (a * a), gy = y / (b * b); const g = Math.hypot(gx, gy);
  if (g < 1e-6 || n < 0.05) { gx = lado; gy = 0; DL.copy(S).multiplyScalar(lado * (a - Math.abs(x)) * k); return DL.length(); }
  const passo = ((1 - n) * n) / g * k;   // (um passo de Newton: a função cresce para fora, nunca fica curto)
  DL.copy(S).multiplyScalar((gx / g) * passo).addScaledVector(F, (gy / g) * passo);
  return passo;
}
/** O mesmo contra uma coxa (cápsula quadril→joelho). */
function foraDaCoxa(p: THREE.Vector3, i: number, lado: number): number {
  const r = (R_COXA - FOLGA) * esc, d = entreSegmentos(p, p, CX[i]!, JO[i]!);
  if (d >= r) return 0;
  if (d > 0.004) DL.subVectors(p, CB).multiplyScalar((r - d) / d); else DL.copy(S).multiplyScalar(lado * r);
  return r - d;
}

/**
 * P1 + P2 — BRAÇO FORA DO TRONCO E DA COXA: se a mão, o meio do antebraço ou o cotovelo estão dentro do tronco (ou a mão
 * dentro da coxa), o ombro abre só o que falta. A abertura entra na hora (a pose já vem contínua) e volta devagar
 * (~0,1 s), então o braço não treme na borda. `forca` 0–1; `tronco_`/`coxa` desligam cada metade (pra medir).
 */
export function bracosFora(raiz: THREE.Object3D, dt: number, forca = 1, tronco_ = true, coxa = true): void {
  const c = partes(raiz);
  if (!c) return;
  tronco(c);
  const volta = dt > 0 ? Math.exp(-dt * 10) : 1;
  for (let i = 0; i < 2; i++) {
    const b = c.b[i]!, lado = i === 0 ? 1 : -1, pai = b.ombro.parent;
    if (!pai) continue;
    // a abertura de antes, já voltando
    if (b.mem.w < 0.999999) { qG.identity(); b.mem.slerp(qG, 1 - volta * forca); }
    b.ombro.getWorldPosition(OM); b.cotovelo.getWorldPosition(PT[0]!); b.mao.getWorldPosition(PT[2]!);
    pai.getWorldQuaternion(qP); qI.copy(qP).invert();
    qW.copy(qP).multiply(b.mem).multiply(qI);   // (a abertura guardada, no mundo)
    PT[0]!.sub(OM).applyQuaternion(qW); PT[2]!.sub(OM).applyQuaternion(qW); PT[1]!.addVectors(PT[0]!, PT[2]!).multiplyScalar(0.5);
    let mexeu = b.mem.w < 0.999999;
    if (forca > 0.02) for (let volta2 = 0; volta2 < 3; volta2++) {
      let pior = 0, qual = -1;
      for (let k = 0; k < 3; k++) {
        V.addVectors(OM, PT[k]!);
        let f = tronco_ ? foraDoTronco(V, lado) : 0;
        if (f > pior) { pior = f; qual = k; EX.copy(DL); }
        if (k === 2 && coxa) for (let j = 0; j < 2; j++) { f = foraDaCoxa(V, j, lado); if (f > pior) { pior = f; qual = k; EX.copy(DL); } }
      }
      if (qual < 0 || pior < 0.0015) break;
      // gira o braço em torno do ombro: o ponto anda `EX` (só a parte que a rotação consegue dar)
      const r = PT[qual]!, r2 = r.lengthSq();
      if (r2 < 1e-4) break;
      EX.multiplyScalar(forca).addScaledVector(r, -EX.dot(r) / r2);
      const ang = Math.min(0.5, EX.length() / Math.sqrt(r2));
      if (ang < 1e-4) break;
      V.crossVectors(r, EX).normalize();
      qG.setFromAxisAngle(V, ang);
      for (let k = 0; k < 3; k++) PT[k]!.applyQuaternion(qG);
      qW.premultiply(qG); mexeu = true;
    }
    if (!mexeu) continue;
    // a abertura total (guardada + a de agora) volta pro referencial do pai e entra por cima da pose do quadro
    b.mem.copy(qI).multiply(qW).multiply(qP).normalize();
    if (b.mem.w < 0) b.mem.set(-b.mem.x, -b.mem.y, -b.mem.z, -b.mem.w);
    // (teto: 35° — mais que isso é pose de clipe quebrada, não é o braço roçando)
    if (b.mem.w < 0.9537) { qG.identity(); b.mem.copy(qG.slerp(b.mem, 0.61 / (2 * Math.acos(Math.max(-1, Math.min(1, b.mem.w)))))); }
    b.ombro.quaternion.premultiply(b.mem);
    b.ombro.updateMatrixWorld(true);
  }
}

/**
 * P3 — PERNAS SEPARADAS: canela dentro da outra canela ou da outra coxa, ou pé dentro da outra canela → a perna `move`
 * (a que está no ar; 0 = esquerda, 1 = direita, −1 = a do pé mais alto) abre no quadril só o que falta, inteira (o joelho
 * fica como o clipe deixou). No passo lateral com o pé travado no chão, a perna que cruza passava por dentro da que
 * apoia. Entra na hora, volta em ~0,1 s.
 */
const qL = [new THREE.Quaternion(), new THREE.Quaternion()], PM = new THREE.Vector3(), PO = new THREE.Vector3();
export function pernasSeparadas(raiz: THREE.Object3D, move: 0 | 1 | -1, dt: number): void {
  const c = partes(raiz), pai = c?.p[0]!.coxa.parent;
  if (!c || !pai) return;
  for (let i = 0; i < 2; i++) { const p = c.p[i]!; p.coxa.getWorldPosition(CX[i]!); p.canela.getWorldPosition(JO[i]!); p.pe.getWorldPosition(TZ[i]!); p.ponta.getWorldPosition(PN[i]!); }
  esc = CX[0]!.distanceTo(JO[0]!) / COXA;
  pai.getWorldQuaternion(qP); qI.copy(qP).invert();
  const volta = dt > 0 ? Math.exp(-dt * 10) : 1;
  let havia = false;
  // a abertura de antes (das duas), já voltando, entra nas contas
  for (let i = 0; i < 2; i++) {
    const mem = c.p[i]!.mem;
    if (mem.w < 0.999999) {
      qG.identity(); mem.slerp(qG, 1 - volta); havia = true;
      qL[i]!.copy(qP).multiply(mem).multiply(qI);
      JO[i]!.sub(CX[i]!).applyQuaternion(qL[i]!).add(CX[i]!); TZ[i]!.sub(CX[i]!).applyQuaternion(qL[i]!).add(CX[i]!); PN[i]!.sub(CX[i]!).applyQuaternion(qL[i]!).add(CX[i]!);
    } else qL[i]!.identity();
  }
  // quem anda: o pedido, ou o pé mais alto
  const m: number = move >= 0 ? move : TZ[0]!.y > TZ[1]!.y ? 0 : 1, o = 1 - m;
  let mexeu = false;
  for (let vez = 0; vez < 2; vez++) {
    let falta = 0;
    // canela × canela (a bateria conta a partir de 3,5 cm para dentro; aqui a folga é de 2 cm)
    let d = entreSegmentos(JO[m]!, TZ[m]!, JO[o]!, TZ[o]!), f = (rCanela(ondeS) + rCanela(ondeT) - 0.02) * esc - d;
    if (f > falta) { falta = f; PM.copy(CA); PO.copy(CB); }
    // canela de quem anda × coxa da outra, e a outra canela × coxa de quem anda (4,5 cm na bateria; aqui 3 cm)
    d = entreSegmentos(JO[m]!, TZ[m]!, CX[o]!, JO[o]!); f = (rCanela(ondeS) + rCoxa(ondeT) - 0.03) * esc - d;
    if (f > falta) { falta = f; PM.copy(CA); PO.copy(CB); }
    d = entreSegmentos(JO[o]!, TZ[o]!, CX[m]!, JO[m]!); f = (rCanela(ondeS) + rCoxa(ondeT) - 0.03) * esc - d;
    if (f > falta && ondeT > 0.35) { falta = f; PM.copy(CB); PO.copy(CA); }
    // pé × canela, dos dois jeitos (4 cm na bateria; aqui 2,5 cm)
    d = entreSegmentos(TZ[m]!, PN[m]!, JO[o]!, TZ[o]!); f = (0.04 + rCanela(ondeT) - 0.025) * esc - d;
    if (f > falta) { falta = f; PM.copy(CA); PO.copy(CB); }
    d = entreSegmentos(TZ[o]!, PN[o]!, JO[m]!, TZ[m]!); f = (0.04 + rCanela(ondeT) - 0.025) * esc - d;
    if (f > falta) { falta = f; PM.copy(CB); PO.copy(CA); }
    if (falta < 0.0015) break;
    // a perna gira em torno do quadril: o ponto que encosta anda `falta` pra longe da outra
    V.subVectors(PM, CX[m]!); const r2 = V.lengthSq();
    if (r2 < 0.01) break;
    DL.subVectors(PM, PO);
    if (DL.lengthSq() < 1e-6) DL.set(m === 0 ? 1 : -1, 0, 0).applyQuaternion(qP);   // (uma por dentro da outra: abre pro lado dela)
    DL.normalize(); EX.copy(DL).addScaledVector(V, -DL.dot(V) / r2);
    const rende = EX.length();
    if (rende < 0.2) break;   // (a outra está na linha da perna: girar não afasta)
    const ang = Math.min(0.3, falta / (Math.sqrt(r2) * rende));
    qG.setFromAxisAngle(T.crossVectors(V, EX).normalize(), ang);
    JO[m]!.sub(CX[m]!).applyQuaternion(qG).add(CX[m]!); TZ[m]!.sub(CX[m]!).applyQuaternion(qG).add(CX[m]!); PN[m]!.sub(CX[m]!).applyQuaternion(qG).add(CX[m]!);
    qL[m]!.premultiply(qG); mexeu = true;
  }
  if (!mexeu && !havia) return;
  for (let i = 0; i < 2; i++) {
    const p = c.p[i]!, mem = p.mem;
    if (i !== m || !mexeu) { if (mem.w >= 0.999999) continue; }
    mem.copy(qI).multiply(qL[i]!).multiply(qP).normalize();
    if (mem.w < 0) mem.set(-mem.x, -mem.y, -mem.z, -mem.w);
    // (teto: 23° — mais que isso é o clipe cruzando de propósito)
    if (mem.w < 0.98) { qG.identity(); mem.copy(qG.slerp(mem, 0.4 / (2 * Math.acos(Math.max(-1, Math.min(1, mem.w)))))); }
    p.coxa.quaternion.premultiply(mem);
    p.coxa.updateMatrixWorld(true);
  }
}

/**
 * P5 — CORPO DEITADO NÃO AFUNDA: joelho, cotovelo, ombro, quadril, peito e cabeça ficam do chão pra cima — o quadril (a
 * raiz do esqueleto) sobe o que falta. Chamar com as matrizes do corpo em dia. Devolve quanto subiu (m).
 */
export function pisoDoCorpo(raiz: THREE.Object3D, dt: number): number {
  const c = partes(raiz);
  if (!c) return 0;
  const y = (o: THREE.Object3D) => o.matrixWorld.elements[13]!;
  esc = CX[0]!.setFromMatrixPosition(c.p[0]!.coxa.matrixWorld).distanceTo(JO[0]!.setFromMatrixPosition(c.p[0]!.canela.matrixWorld)) / COXA;
  const baixo = Math.min(
    y(c.p[0]!.canela) - 0.05 * esc, y(c.p[1]!.canela) - 0.05 * esc, y(c.b[0].cotovelo) - 0.035 * esc, y(c.b[1].cotovelo) - 0.035 * esc,
    y(c.b[0].ombro) - 0.05 * esc, y(c.b[1].ombro) - 0.05 * esc, y(c.quadril) - 0.09 * esc, y(c.peito) - 0.1 * esc, y(c.cabeca) - 0.08 * esc);
  // sobe na hora (o que falta é contínuo), desce em ~0,15 s
  const sobe = Math.max(baixo < 0 ? -baixo : 0, c.sobe * (dt > 0 ? Math.exp(-dt * 7) : 1));
  c.sobe = sobe < 0.001 ? 0 : sobe;
  if (!c.sobe || !c.quadril.parent) return 0;
  c.quadril.getWorldPosition(H); H.y += c.sobe;
  c.quadril.position.copy(c.quadril.parent.worldToLocal(H));
  c.quadril.updateMatrixWorld(true);
  return c.sobe;
}

/**
 * P4 — O PISO: depois de tudo (trava dos pés, pé na bola), o pé que ficou abaixo do gramado sobe até a sola, dobrando o
 * joelho (IK de duas juntas; a sola fica na orientação que tinha). `maos`: também a mão de quem está no chão (o braço dobra).
 */
export function pisoDosPes(raiz: THREE.Object3D, maos: boolean): void {
  const c = partes(raiz);
  if (!c) return;
  c.p[0]!.coxa.getWorldPosition(CX[0]!); c.p[0]!.canela.getWorldPosition(JO[0]!);
  esc = CX[0]!.distanceTo(JO[0]!) / COXA;
  for (let i = 0; i < 2; i++) {
    const p = c.p[i]!;
    p.pe.getWorldPosition(TZ[i]!); p.ponta.getWorldPosition(PN[i]!);
    const falta = Math.max(SOLA_PONTA * esc - PN[i]!.y, SOLA_TORNOZELO * esc - TZ[i]!.y);
    if (falta <= 0.001) continue;
    ALVO.copy(TZ[i]!); ALVO.y += falta;
    ikPerna(p.coxa, p.canela, p.pe, ALVO);
  }
  if (maos) for (let i = 0; i < 2; i++) {
    const b = c.b[i]!;
    b.mao.getWorldPosition(ALVO);
    const falta = 0.03 * esc - ALVO.y;
    if (falta <= 0.001) continue;
    ALVO.y += falta;
    ikPerna(b.ombro, b.cotovelo, b.mao, ALVO);
  }
}

/**
 * OMBRO NO LIMITE (13/12): o pique do pack joga o cotovelo quase na horizontal para trás (braço a ~70° da vertical; o
 * boneco do clipe tem o ombro mais baixo). No corpo de atleta a manga acompanha o braço e, vista de frente, vira um
 * balão em cima do ombro. O braço que vai para trás é segurado: o que passa de `solto` graus conta só 40%, até `teto`,
 * e ele não abre para o lado além do que a corrida pede. Para a frente e nos golpes nada muda. Chamar antes de
 * `ombroNatural` (a clavícula acompanha o braço novo) e de `bracosFora` (que tem a última palavra contra o tronco).
 */
const OU = new THREE.Vector3(), OS = new THREE.Vector3(), OF = new THREE.Vector3(), OD = new THREE.Vector3(), ON = new THREE.Vector3();
export function ombroNoLimite(raiz: THREE.Object3D, solto = 28, teto = 44): void {
  const c = partes(raiz);
  if (!c || !c.col[0]) return;
  c.b[0].ombro.getWorldPosition(OS); c.b[1].ombro.getWorldPosition(OD); OS.sub(OD).normalize();
  c.pescoco.getWorldPosition(OU); c.col[0].getWorldPosition(OD); OU.sub(OD); OU.addScaledVector(OS, -OU.dot(OS)).normalize();
  OF.crossVectors(OS, OU);
  for (let i = 0; i < 2; i++) {
    const b = c.b[i]!, lado = i === 0 ? 1 : -1;
    b.cotovelo.getWorldPosition(OD); b.ombro.getWorldPosition(ON); OD.sub(ON).normalize();
    const atras = -OD.dot(OF);
    if (atras < 0.2) continue;
    const fora = lado * OD.dot(OS), baixo = -OD.dot(OU), k = Math.min(1, (atras - 0.2) / 0.25), peso = k * k * (3 - 2 * k);
    const ang = Math.atan2(atras, baixo) * 57.29578;
    const angN = ang > solto ? Math.min(teto, solto + (ang - solto) * 0.4) : ang;
    const foraN = fora > 0.28 ? fora + ((0.28 + (fora - 0.28) * 0.4) - fora) * peso : fora;
    if (ang - angN < 0.5 && fora - foraN < 0.01) continue;
    const m = Math.sqrt(Math.max(0, 1 - foraN * foraN)), r = angN * 0.0174533;
    ON.set(0, 0, 0).addScaledVector(OS, lado * foraN).addScaledVector(OU, -m * Math.cos(r)).addScaledVector(OF, -m * Math.sin(r)).normalize();
    qG.setFromUnitVectors(OD, ON);
    girarNoMundo(b.ombro, qG); b.ombro.updateMatrixWorld(true);
  }
}

/**
 * CLAVÍCULA NO LIMITE (13/12): a segunda metade do "ombro de balão". No pique a clavícula chegava a 25° do repouso (o
 * clipe + as camadas) e leva junto a manga e o alto do peito da camisa (60–70% do peso ali é dela): com o braço baixo
 * isso vira um calombo. Com o braço abaixo da horizontal ela não passa de `limite` graus (o que passa conta 25%);
 * com o braço erguido fica livre (ela sobe mesmo). O braço guarda a direção no mundo. Chamar por último no ombro.
 */
const clav = new WeakMap<THREE.Object3D, { o: THREE.Object3D; rep: THREE.Quaternion; braco: Braco }[]>();
const qR = new THREE.Quaternion(), qB = new THREE.Quaternion();
export function claviculaNoLimite(raiz: THREE.Object3D, limite = 6): void {
  const c = partes(raiz);
  if (!c) return;
  let l = clav.get(raiz);
  if (!l) {
    l = [];
    let sk: THREE.Skeleton | undefined;
    raiz.traverse((o) => { if (!sk && (o as THREE.SkinnedMesh).isSkinnedMesh) sk = (o as THREE.SkinnedMesh).skeleton; });
    for (const b of c.b) {
      const o = b.ombro.parent, i = sk && o ? sk.bones.indexOf(o as THREE.Bone) : -1, ip = sk && o?.parent ? sk.bones.indexOf(o.parent as THREE.Bone) : -1;
      if (!sk || !o || i < 0 || ip < 0 || !/Shoulder$/.test(o.name)) continue;
      const rep = new THREE.Quaternion();
      new THREE.Matrix4().copy(sk.boneInverses[ip]!).multiply(new THREE.Matrix4().copy(sk.boneInverses[i]!).invert()).decompose(new THREE.Vector3(), rep, new THREE.Vector3());
      l.push({ o, rep, braco: b });
    }
    clav.set(raiz, l);
  }
  if (!l.length) return;
  c.pescoco.getWorldPosition(OU); c.quadril.getWorldPosition(OD); OU.sub(OD).normalize();
  for (const k of l) {
    qR.copy(k.rep).invert().multiply(k.o.quaternion);   // o giro sobre o repouso
    if (qR.w < 0) qR.set(-qR.x, -qR.y, -qR.z, -qR.w);
    const ang = 2 * Math.acos(Math.min(1, qR.w)) * 57.29578;
    k.braco.cotovelo.getWorldPosition(OD); k.braco.ombro.getWorldPosition(ON); OD.sub(ON).normalize();
    const sobe = Math.min(1, Math.max(0, (OD.dot(OU) + 0.15) / 0.6)), lim = limite + 30 * sobe * sobe * (3 - 2 * sobe);
    if (ang <= lim + 0.5) continue;
    const novo = lim + (ang - lim) * 0.25;
    k.braco.ombro.getWorldQuaternion(qB);
    qG.identity().slerp(qR, novo / ang);
    k.o.quaternion.copy(k.rep).multiply(qG); k.o.updateMatrixWorld(true);
    k.o.getWorldQuaternion(qW); k.braco.ombro.quaternion.copy(qW.invert().multiply(qB)); k.braco.ombro.updateMatrixWorld(true);
  }
}

/** Gira o osso `o` no mundo por `q` (sem alocar). */
function girarNoMundo(o: THREE.Object3D, q: THREE.Quaternion): void {
  if (!o.parent) return;
  o.parent.getWorldQuaternion(qP); qI.copy(qP).invert();
  o.quaternion.premultiply(qI.multiply(q).multiply(qP));
}

/**
 * P9 — COLUNA NO LIMITE: o ângulo entre a base (quadril→coluna) e o alto do tronco (peito→pescoço) não passa de `limite`
 * (graus): o que passa é devolvido, dividido pelos ossos da coluna. O "Soccer Pass" e o chute correndo dobravam 77–86°
 * no corpo de atleta (o clipe é de um boneco mais curto de tronco) e as camadas somavam por cima.
 */
export function colunaNoLimite(raiz: THREE.Object3D, limite = 70): void {
  const c = partes(raiz);
  if (!c || c.col.length < 2) return;
  c.quadril.getWorldPosition(H); c.col[0]!.getWorldPosition(U).sub(H);
  c.peito.getWorldPosition(T); c.pescoco.getWorldPosition(V).sub(T);
  const sobra = U.angleTo(V) - limite * 0.0174533;
  if (sobra <= 0) return;
  EX.crossVectors(V, U);
  if (EX.lengthSq() < 1e-10) return;
  EX.normalize();
  const cada = Math.min(0.5, sobra) / c.col.length;
  for (const o of c.col) { qG.setFromAxisAngle(EX, cada); girarNoMundo(o, qG); o.updateMatrixWorld(true); }
}

/**
 * P9 — JOELHO PRA FRENTE: o IK que leva o pé à bola gira a perna inteira pelo caminho mais curto e, com a bola longe de
 * onde o clipe punha o pé, o joelho ficava virado pra trás (o "joelho dobra para trás" do lançamento). O joelho só pode
 * estar do lado da frente da linha quadril–tornozelo (até `limite` graus pro lado): o que passa volta, girando a coxa
 * em torno dessa linha — o tornozelo e a sola não saem do lugar.
 */
export function joelhosPraFrente(raiz: THREE.Object3D, limite = 72): void {
  const c = partes(raiz);
  if (!c) return;
  tronco(c);
  for (let i = 0; i < 2; i++) {
    const p = c.p[i]!;
    p.pe.getWorldPosition(TZ[i]!);
    D1.subVectors(TZ[i]!, CX[i]!); const comp = D1.length();
    if (comp < 0.05) continue;
    D1.multiplyScalar(1 / comp);
    // pra onde o joelho aponta (fora da linha quadril–tornozelo) e pra onde devia (a frente desta perna)
    D2.subVectors(JO[i]!, CX[i]!); D2.addScaledVector(D1, -D2.dot(D1));
    if (D2.length() < 0.035 * esc) continue;   // (perna quase reta: não há lado)
    RR.crossVectors(D1, S); if (RR.lengthSq() < 0.04) RR.copy(F).addScaledVector(D1, -F.dot(D1));
    if (RR.lengthSq() < 1e-6) continue;
    RR.normalize(); D2.normalize();
    const fora = Math.acos(THREE.MathUtils.clamp(D2.dot(RR), -1, 1)) - limite * 0.0174533;
    if (fora <= 0) continue;
    // gira em torno da linha, pelo lado mais curto, só o que passou
    const lado = CA.crossVectors(D2, RR).dot(D1) >= 0 ? 1 : -1;
    p.pe.getWorldQuaternion(qW);
    qG.setFromAxisAngle(D1, lado * fora); girarNoMundo(p.coxa, qG); p.coxa.updateMatrixWorld(true);
    p.pe.parent!.getWorldQuaternion(qP); p.pe.quaternion.copy(qP.invert().multiply(qW)); p.pe.updateMatrixWorld(true);
  }
}

/**
 * P12 (13/12) — O JOELHO DE QUEM BATE CONTORNA A OUTRA PERNA: o IK que leva o pé à bola (lançamento, passe) passa a
 * canela de quem bate por dentro da coxa e da canela de apoio — 95% dos cruzamentos de perna da bateria vinham daí
 * (sem o pé na bola, 57 → 2 por partida). O tornozelo tem de ficar na bola, então quem muda é o JOELHO: a coxa gira em
 * torno da linha quadril–tornozelo (o pé não sai do lugar) até a canela sair da outra perna, até `maxGraus` e sem o
 * joelho passar de `limite` graus da frente (o mesmo teto de `joelhosPraFrente`). Escolhe o menor giro que resolve.
 */
const JO2 = new THREE.Vector3(), EIXO = new THREE.Vector3(), qJ = new THREE.Quaternion();
function cruzaPernas(m: number, o: number, joelho: THREE.Vector3): number {
  let falta = 0, d = entreSegmentos(joelho, TZ[m]!, CX[o]!, JO[o]!), f = (rCanela(ondeS) + rCoxa(ondeT) - 0.03) * esc - d;
  if (f > falta) falta = f;
  d = entreSegmentos(joelho, TZ[m]!, JO[o]!, TZ[o]!); f = (rCanela(ondeS) + rCanela(ondeT) - 0.02) * esc - d;
  if (f > falta) falta = f;
  d = entreSegmentos(JO[o]!, TZ[o]!, CX[m]!, joelho); f = (rCanela(ondeS) + rCoxa(ondeT) - 0.03) * esc - d;
  if (f > falta && ondeT > 0.35) falta = f;
  return falta;
}
export function joelhoLongeDaOutra(raiz: THREE.Object3D, bate: Lado | null, dt: number, maxGraus = 40, limite = 80): void {
  const c = partes(raiz);
  if (!c) return;
  // (o giro entra e sai em ~0,03 s — a 60 quadros por segundo, dois quadros; a 30, na hora)
  const r = dt > 0 ? Math.min(1, dt * 35) : 1;
  for (let i = 0; i < 2; i++) if (!bate || i !== (bate === 'Left' ? 0 : 1)) c.giro[i] += (0 - c.giro[i]) * r;
  if (!bate) { for (let i = 0; i < 2; i++) if (Math.abs(c.giro[i]) > 0.002) aplicarGiro(c, i, c.giro[i]); return; }
  const m = bate === 'Left' ? 0 : 1, o = 1 - m;
  if (Math.abs(c.giro[o]) > 0.002) aplicarGiro(c, o, c.giro[o]);
  tronco(c);
  for (let i = 0; i < 2; i++) c.p[i]!.pe.getWorldPosition(TZ[i]!);
  const agora = cruzaPernas(m, o, JO[m]!);
  EIXO.subVectors(TZ[m]!, CX[m]!); const comp = EIXO.length();
  if (comp < 0.05) return;
  EIXO.multiplyScalar(1 / comp);
  // a frente desta perna (pra medir o teto do joelho)
  RR.crossVectors(EIXO, S); if (RR.lengthSq() < 0.04) RR.copy(F).addScaledVector(EIXO, -F.dot(EIXO));
  const temFrente = RR.lengthSq() > 1e-6; if (temFrente) RR.normalize();
  let melhor = 0, melhorFalta = agora;
  for (let g = 4; g <= maxGraus && agora >= 0.002; g += 4) {
    for (const sinal of [1, -1]) {
      const ang = sinal * g * 0.0174533;
      qJ.setFromAxisAngle(EIXO, ang);
      JO2.subVectors(JO[m]!, CX[m]!).applyQuaternion(qJ).add(CX[m]!);
      if (temFrente) { V.subVectors(JO2, CX[m]!); V.addScaledVector(EIXO, -V.dot(EIXO)); if (V.length() > 0.035 * esc && Math.acos(THREE.MathUtils.clamp(V.normalize().dot(RR), -1, 1)) > limite * 0.0174533) continue; }
      const f = cruzaPernas(m, o, JO2);
      if (f < melhorFalta - 0.001) { melhorFalta = f; melhor = ang; }
    }
    if (melhorFalta < 0.002) break;
  }
  c.giro[m] += (melhor - c.giro[m]) * r;
  if (Math.abs(c.giro[m]) > 0.002) aplicarGiro(c, m, c.giro[m]);
}
/** Gira a coxa da perna `i` em torno da linha quadril–tornozelo (o pé fica onde está, na mesma orientação). */
function aplicarGiro(c: Partes, i: number, ang: number): void {
  const p = c.p[i]!;
  p.coxa.getWorldPosition(H); p.pe.getWorldPosition(T);
  EIXO.subVectors(T, H); if (EIXO.lengthSq() < 0.0025) return; EIXO.normalize();
  p.pe.getWorldQuaternion(qW);
  qG.setFromAxisAngle(EIXO, ang); girarNoMundo(p.coxa, qG); p.coxa.updateMatrixWorld(true);
  p.pe.parent!.getWorldQuaternion(qP); p.pe.quaternion.copy(qP.invert().multiply(qW)); p.pe.updateMatrixWorld(true);
}

/**
 * P9 — TORNOZELO NO LIMITE: o ângulo entre a canela e o pé fica entre `min` e `max` graus (em pé ~75°). Agachado com a
 * sola inteira no chão (o goleiro rolando a bola) o tornozelo dobrava 140–170°: o pé gira o que passou e, com o piso
 * logo depois, é o calcanhar que sobe. Chamar ANTES de `pisoDosPes`.
 */
export function tornozeloNoLimite(raiz: THREE.Object3D, min = 16, max = 130): void {
  const c = partes(raiz);
  if (!c) return;
  for (let i = 0; i < 2; i++) {
    const p = c.p[i]!;
    p.canela.getWorldPosition(JO[i]!); p.pe.getWorldPosition(TZ[i]!); p.ponta.getWorldPosition(PN[i]!);
    D1.subVectors(TZ[i]!, JO[i]!); D2.subVectors(PN[i]!, TZ[i]!);
    const a = D1.angleTo(D2) * 57.2958, passa = a > max ? max - a : a < min ? min - a : 0;
    if (!passa) continue;
    EX.crossVectors(D1, D2);
    if (EX.lengthSq() < 1e-10) continue;
    qG.setFromAxisAngle(EX.normalize(), passa * 0.0174533); girarNoMundo(p.pe, qG); p.pe.updateMatrixWorld(true);
  }
}

/**
 * P10 — A BOLA NÃO ENTRA NO PEITO DO GOLEIRO: a bola do jogo chega no PONTO do goleiro, que é o eixo do corpo dele — na
 * pegada ela ficava 8–13 cm dentro do tronco. Quando a bola (agora, ou nos próximos 0,12 s pela velocidade dela) está
 * dentro do tronco, o quadril recua até ela ficar na superfície do peito e os pés ficam onde estavam (IK): ele amortece
 * a bola com o corpo, como quem encaixa. `bola` e `vel` no mundo (m, m/s). Chamar antes de levar as mãos à bola.
 */
const BL = new THREE.Vector3(), RECUO_MAX = 0.24;
export function recuarDaBola(raiz: THREE.Object3D, bola: THREE.Vector3, vel: THREE.Vector3, dt: number): void {
  const c = partes(raiz);
  if (!c || !c.quadril.parent) return;
  if (c.recuo < 0.002 && bola.distanceToSquared(c.quadril.getWorldPosition(H)) > 4) { c.recuo = 0; return; }
  tronco(c);
  V.copy(F); V.y = 0; if (V.lengthSq() < 1e-6) return; V.normalize();
  // recuar `d` no chão leva a bola `d·vf` pra frente do peito e `d·vu` pra cima no tronco (corpo curvado sobre ela)
  const a = TRONCO_A * esc, b = TRONCO_B * esc, vf = Math.max(0.2, V.dot(F)), vu = V.dot(U), topo = alto - 0.01 * esc;
  let quer = 0, ja = 0;
  for (let k = 0; k < 4; k++) {
    BL.copy(bola).addScaledVector(vel, k * 0.04).sub(H);
    const t = BL.dot(U);
    if (t < 0.03 * esc || t > alto - 0.02 * esc) continue;
    const x = BL.dot(S) / a, y = BL.dot(F);
    if (Math.abs(x) >= 1) continue;
    // sai pela frente do peito ou, curvado, por cima do ombro: o caminho mais curto
    let falta = (b * Math.sqrt(1 - x * x) + 0.01 - y) / vf;
    if (vu > 0.25) falta = Math.min(falta, (topo - t) / vu);
    if (falta > quer) quer = falta;
    if (k === 0) ja = falta;
  }
  quer = Math.min(RECUO_MAX, quer); ja = Math.min(RECUO_MAX, Math.max(0, ja));
  // chega antes da bola (meio caminho por quadro), nunca fica devendo com a bola já no corpo, e volta devagar
  const r = quer > c.recuo ? Math.min(1, dt * 18) : Math.min(1, dt * 3);
  c.recuo = Math.max(ja, c.recuo + (quer - c.recuo) * r);
  if (c.recuo < 0.002) { c.recuo = 0; return; }
  for (let i = 0; i < 2; i++) c.p[i]!.pe.getWorldPosition(TZ[i]!);
  H.addScaledVector(V, -c.recuo);
  c.quadril.position.copy(c.quadril.parent.worldToLocal(H));
  c.quadril.updateMatrixWorld(true);
  for (let i = 0; i < 2; i++) { const p = c.p[i]!; ALVO.copy(TZ[i]!); ikPerna(p.coxa, p.canela, p.pe, ALVO); }
}
