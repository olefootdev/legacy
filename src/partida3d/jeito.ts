/**
 * MOVIMENTO 2 · etapa 4 (12/12) — O JEITO DE CADA UM. O clipe de corrida é um só para os 22: aqui cada jogador corre à
 * maneira dele (braço largo ou colado, cotovelo, tronco, cabeça, ritmo da passada), sempre igual do começo ao fim, e o
 * cansaço muda todos. São ângulos somados por cima do clipe — não há arquivo de animação novo.
 */
import * as THREE from 'three';

export interface Jeito {
  /** Ritmo da passada (1 = o do clipe). */ ritmo: number;
  /** Quanto o braço balança (1 = o do clipe). */ braco: number;
  /** Cotovelo pra fora (rad). */ abre: number;
  /** Cotovelo mais dobrado (+) ou mais solto (−) (rad). */ cotovelo: number;
  /** Tronco mais caído pra frente (+) ou mais reto (−) (rad). */ tronco: number;
  /** Cabeça mais alta (−) ou mais baixa (+) (rad). */ cabeca: number;
  /** O ombro que ele leva mais alto (rad). */ ombro: number;
}
/** O jeito dele sai do porte, da posição e de uma semente fixa (o id): a mesma pessoa corre igual em todo jogo. */
export function jeitoDe(semente: number, porte: string, slot: string, fixo?: Partial<Jeito>): Jeito {
  const s = (k: number) => (((Math.imul(semente ^ (k * 2654435761), 1597334677) >>> 0) % 2001) / 1000 - 1);   // −1 a 1
  const pesado = porte === 'robusto' ? 1 : porte === 'forte' ? 0.6 : porte === 'magro' ? -0.8 : 0;
  const zaga = /zag|vol|gol/.test(slot) ? 1 : 0, ponta = /pe|pd|ata|le|ld|ext/.test(slot) ? 1 : 0;
  return {
    ritmo: 1 + s(1) * 0.03 - pesado * 0.025,
    braco: 1 + s(2) * 0.28 + ponta * 0.12 - zaga * 0.06,
    abre: s(3) * 0.13 + pesado * 0.11,
    cotovelo: s(4) * 0.3 + ponta * 0.14 - pesado * 0.1,
    tronco: s(5) * 0.06 + ponta * 0.035 - zaga * 0.05,
    cabeca: s(6) * 0.05 - zaga * 0.03,
    ombro: s(7) * 0.045,
    ...fixo,   // (o que o DNA do atleta fixou — Player Lab, `movimento`)
  };
}

interface Braco { braco: THREE.Object3D; ante: THREE.Object3D; mao: THREE.Object3D; media: THREE.Quaternion; pronto: boolean }
interface Corpo { col: THREE.Object3D[]; cabeca?: THREE.Object3D; pescoco?: THREE.Object3D; l: Braco[] }
const cache = new WeakMap<THREE.Object3D, Corpo>();
const qR = new THREE.Quaternion(), qP = new THREE.Quaternion(), qI = new THREE.Quaternion(), qG = new THREE.Quaternion(), qA = new THREE.Quaternion();
const E = new THREE.Vector3(), F = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
function girar(o: THREE.Object3D, eixo: THREE.Vector3, ang: number): void {
  if (!o.parent || Math.abs(ang) < 1e-4) return;
  o.parent.getWorldQuaternion(qP); qI.copy(qP).invert();
  o.quaternion.premultiply(qI.multiply(qG.setFromAxisAngle(eixo, ang)).multiply(qP));
  o.updateMatrixWorld(true);
}
function partes(raiz: THREE.Object3D): Corpo {
  let c = cache.get(raiz);
  if (c) return c;
  const n: Record<string, THREE.Object3D> = {}, col: THREE.Object3D[] = [];
  raiz.traverse((o) => { const m = /(LeftArm|LeftForeArm|LeftHand|RightArm|RightForeArm|RightHand|Neck|Head)$/.exec(o.name); if (m && !n[m[1]!]) n[m[1]!] = o; if (/Spine[12]?$/.test(o.name)) col.push(o); });
  const l = (['Left', 'Right'] as const).filter((s) => n[`${s}Arm`] && n[`${s}ForeArm`] && n[`${s}Hand`]).map((s) => ({ braco: n[`${s}Arm`]!, ante: n[`${s}ForeArm`]!, mao: n[`${s}Hand`]!, media: new THREE.Quaternion(), pronto: false }));
  cache.set(raiz, (c = { col, cabeca: n.Head, pescoco: n.Neck, l: l.length === 2 ? l : [] }));
  return c;
}
/**
 * Põe o jeito por cima da pose do clipe. `forca` 0–1 (some parado, no golpe, na festa); `cansaco` 0–1: o tronco pesa, o
 * braço cai e balança menos, a cabeça baixa. Custa ~0,04 ms por corpo.
 */
export function aplicarJeito(raiz: THREE.Object3D, j: Jeito, forca: number, cansaco: number, dt: number): void {
  const c = partes(raiz);
  if (!c.l.length || !c.col.length) return;
  // a média do balanço de cada braço (o centro em torno do qual ele cresce ou encolhe) segue o clipe em ~0,5 s
  for (const b of c.l) { if (!b.pronto) { b.media.copy(b.braco.quaternion); b.pronto = true; } else if (dt > 0) b.media.slerp(b.braco.quaternion, Math.min(1, dt * 2.2)); }
  if (forca < 0.02) return;
  const k = forca, f = cansaco;
  raiz.updateMatrixWorld(true);
  raiz.getWorldQuaternion(qR); E.set(1, 0, 0).applyQuaternion(qR); F.set(0, 0, 1).applyQuaternion(qR);
  const tr = (j.tronco + 0.17 * f) * k;
  for (const o of c.col) { girar(o, E, tr / c.col.length); girar(o, F, (j.ombro * k) / c.col.length); }
  const amp = 1 + (j.braco * (1 - 0.36 * f) - 1) * k;
  c.l.forEach((b, i) => {
    const s = i === 0 ? 1 : -1;
    qA.copy(b.media).slerp(b.braco.quaternion, Math.min(1, amp));
    if (amp > 1) { qI.copy(b.media).invert(); qA.copy(b.braco.quaternion).multiply(qI); if (qA.w < 0) qA.set(-qA.x, -qA.y, -qA.z, -qA.w); qG.identity().slerp(qA, amp - 1); qA.copy(qG).multiply(b.braco.quaternion); }
    b.braco.quaternion.copy(qA); b.braco.updateMatrixWorld(true);
    girar(b.braco, F, s * (j.abre - 0.03 * f) * k);
    A.setFromMatrixPosition(b.braco.matrixWorld); B.setFromMatrixPosition(b.ante.matrixWorld); D.setFromMatrixPosition(b.mao.matrixWorld);
    D.sub(B); B.sub(A); A.crossVectors(B, D);
    const ang = B.angleTo(D), dobra = THREE.MathUtils.clamp((j.cotovelo - 0.34 * f) * k, -ang * 0.6, Math.max(0, 2.2 - ang));
    if (A.lengthSq() > 1e-8) girar(b.ante, A.normalize(), dobra);
  });
  const cb = (j.cabeca + 0.13 * f - (j.tronco + 0.17 * f) * 0.75) * k;   // (a cabeça compensa o tronco: o olhar segue no jogo)
  if (c.pescoco) girar(c.pescoco, E, cb * 0.5);
  if (c.cabeca) girar(c.cabeca, E, cb * 0.5);
}
