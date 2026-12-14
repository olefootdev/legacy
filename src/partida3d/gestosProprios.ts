/**
 * MOVIMENTO 2 · etapa 5 (12/12) — GESTOS NOSSOS, desenhados por pose no nosso esqueleto (sem arquivo de terceiro):
 *  · chapa: o passe curto abre o quadril e vira a parte de dentro do pé pra bola;
 *  · trivela: o pé fecha e a bola sai pelo lado de fora;
 *  · proteger: o dono da bola abre o braço e o corpo entre ela e quem chega;
 *  · finta: joga o ombro pra um lado e sai pro outro.
 * E da etapa 6: olhar por cima do ombro antes de receber. Tudo por cima do clipe; nada aqui muda o jogo.
 */
import * as THREE from 'three';
import type { Perna } from './postura';

const qP = new THREE.Quaternion(), qI = new THREE.Quaternion(), qG = new THREE.Quaternion(), qR = new THREE.Quaternion();
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), CIMA = new THREE.Vector3(0, 1, 0), F = new THREE.Vector3(), E = new THREE.Vector3();
function girar(o: THREE.Object3D, eixo: THREE.Vector3, ang: number): void {
  if (!o.parent || Math.abs(ang) < 1e-4) return;
  o.parent.getWorldQuaternion(qP); qI.copy(qP).invert();
  o.quaternion.premultiply(qI.multiply(qG.setFromAxisAngle(eixo, ang)).multiply(qP));
  o.updateMatrixWorld(true);
}
const sm = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

export type FaceDoPe = 'chapa' | 'trivela';
/** Vira o pé que bate (a coxa gira em torno da linha quadril–tornozelo: o tornozelo não sai do lugar). `u` = s até o contato (− = antes). */
export function virarPe(p: Perna, lado: 'Left' | 'Right', face: FaceDoPe, u: number): void {
  const k = sm(-0.2, -0.04, u) * (1 - sm(0.08, 0.3, u));
  if (k < 0.01) return;
  const s = (lado === 'Left' ? 1 : -1) * (face === 'chapa' ? 1 : -0.95);
  A.setFromMatrixPosition(p.coxa.matrixWorld); B.setFromMatrixPosition(p.pe.matrixWorld);
  D.subVectors(A, B).normalize();   // (do tornozelo pro quadril: pra cima)
  girar(p.coxa, D, s * 0.6 * k);
  girar(p.pe, CIMA, s * 0.45 * k);
}

interface Tronco { col: THREE.Object3D[]; l: { ombro?: THREE.Object3D; braco: THREE.Object3D; ante: THREE.Object3D; mao: THREE.Object3D }[]; pescoco?: THREE.Object3D; cabeca?: THREE.Object3D }
const cache = new WeakMap<THREE.Object3D, Tronco | null>();
function tronco(raiz: THREE.Object3D): Tronco | null {
  if (cache.has(raiz)) return cache.get(raiz)!;
  const n: Record<string, THREE.Object3D> = {}, col: THREE.Object3D[] = [];
  raiz.traverse((o) => { const m = /(LeftShoulder|LeftArm|LeftForeArm|LeftHand|RightShoulder|RightArm|RightForeArm|RightHand|Neck|Head)$/.exec(o.name); if (m && !n[m[1]!]) n[m[1]!] = o; if (/Spine[12]?$/.test(o.name)) col.push(o); });
  const ok = ['LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'].every((x) => n[x]) && col.length > 0;
  const r = ok ? { col, pescoco: n.Neck, cabeca: n.Head, l: (['Left', 'Right'] as const).map((s) => ({ ombro: n[`${s}Shoulder`], braco: n[`${s}Arm`]!, ante: n[`${s}ForeArm`]!, mao: n[`${s}Hand`]! })) } : null;
  cache.set(raiz, r);
  return r;
}
const eixos = (raiz: THREE.Object3D) => { raiz.getWorldQuaternion(qR); E.set(1, 0, 0).applyQuaternion(qR); F.set(0, 0, 1).applyQuaternion(qR); };
/** Leva o braço até a direção `quer` (no mundo) e dobra o cotovelo até `dobra` (rad), com peso `k`. */
function apontarBraco(b: { braco: THREE.Object3D; ante: THREE.Object3D; mao: THREE.Object3D }, quer: THREE.Vector3, dobra: number, k: number): void {
  A.setFromMatrixPosition(b.braco.matrixWorld); B.setFromMatrixPosition(b.ante.matrixWorld);
  D.subVectors(B, A).normalize();
  const ang = D.angleTo(quer); A.crossVectors(D, quer);
  if (A.lengthSq() > 1e-8) girar(b.braco, A.normalize(), ang * k);
  A.setFromMatrixPosition(b.braco.matrixWorld); B.setFromMatrixPosition(b.ante.matrixWorld); D.setFromMatrixPosition(b.mao.matrixWorld);
  D.sub(B); B.sub(A); const agora = B.angleTo(D); A.crossVectors(B, D);
  if (A.lengthSq() > 1e-8) girar(b.ante, A.normalize(), (dobra - agora) * k);
}
const quer = new THREE.Vector3();
/** Protege a bola: o braço do lado do rival abre e sente onde ele está, o outro equilibra, o ombro desce pra ele. */
export function proteger(raiz: THREE.Object3D, ladoRival: number, k: number): void {
  const t = tronco(raiz);
  if (!t || k < 0.02) return;
  raiz.updateMatrixWorld(true); eixos(raiz);
  const s = ladoRival >= 0 ? 1 : -1;   // + = esquerda do corpo
  for (const o of t.col) { girar(o, F, (-s * 0.07 * k) / t.col.length); girar(o, E, (0.1 * k) / t.col.length); }
  const perto = t.l[s > 0 ? 0 : 1]!, longe = t.l[s > 0 ? 1 : 0]!;
  quer.copy(E).multiplyScalar(s * 0.86).addScaledVector(F, -0.12).addScaledVector(CIMA, -0.5).normalize();
  apontarBraco(perto, quer, 0.85, 0.9 * k);
  quer.copy(E).multiplyScalar(-s * 0.5).addScaledVector(F, 0.2).addScaledVector(CIMA, -0.84).normalize();
  apontarBraco(longe, quer, 1.15, 0.5 * k);
}
/** O quanto o corpo cai pra um lado ao longo da finta (0–1 do tempo): engana pra um lado, sai pro outro. */
export const curvaDaFinta = (p: number): number => (p <= 0 || p >= 1 ? 0 : p < 0.5 ? Math.sin(Math.PI * (p / 0.5)) : -0.6 * Math.sin(Math.PI * ((p - 0.5) / 0.5)));
/** Ombros da finta: o ombro do lado enganado desce e o tronco gira pra ele. `v` = −1 a 1 (curvaDaFinta × lado). */
export function ombrosDaFinta(raiz: THREE.Object3D, v: number): void {
  const t = tronco(raiz);
  if (!t || Math.abs(v) < 0.02) return;
  raiz.updateMatrixWorld(true); eixos(raiz);
  for (const o of t.col) { girar(o, F, (-v * 0.2) / t.col.length); girar(o, CIMA, (v * 0.24) / t.col.length); }
}
/** ETAPA 6 — olha por cima do ombro (`v` = −1 direita … 1 esquerda): pescoço e cabeça viram, o peito acompanha um pouco. */
export function olharPorCimaDoOmbro(raiz: THREE.Object3D, v: number): void {
  const t = tronco(raiz);
  if (!t || Math.abs(v) < 0.02) return;
  raiz.updateMatrixWorld(true);
  for (const o of t.col) girar(o, CIMA, (v * 0.22) / t.col.length);
  if (t.pescoco) girar(t.pescoco, CIMA, v * 0.45);
  if (t.cabeca) girar(t.cabeca, CIMA, v * 0.55);
}
/** ETAPA 6 — o braço abre pra equilibrar (`v` 0–1) e o tronco corrige: depois do golpe e na trombada. */
export function equilibrar(raiz: THREE.Object3D, v: number, lado: number): void {
  const t = tronco(raiz);
  if (!t || v < 0.02) return;
  raiz.updateMatrixWorld(true); eixos(raiz);
  t.l.forEach((b, i) => { const s = i === 0 ? 1 : -1; quer.copy(E).multiplyScalar(s * 0.78).addScaledVector(F, 0.1).addScaledVector(CIMA, -0.6).normalize(); apontarBraco(b, quer, 0.7, v * (s === Math.sign(lado || 1) ? 0.35 : 0.6)); });
}
/** ETAPA 6 — na curva o corpo deita, a cabeça não: os olhos seguem na horizontal. `lado` = o mesmo de `deitarCorpo`. */
export function cabecaNaCurva(raiz: THREE.Object3D, lado: number): void {
  const t = tronco(raiz);
  if (!t || Math.abs(lado) < 0.02) return;
  eixos(raiz);
  if (t.pescoco) girar(t.pescoco, F, lado * 0.35);
  if (t.cabeca) girar(t.cabeca, F, lado * 0.35);
}
