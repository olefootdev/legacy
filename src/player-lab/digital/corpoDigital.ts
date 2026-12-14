/**
 * CORPO DIGITAL — porte pela MALHA, em repouso: um campo contínuo move cada ponto em volta do eixo do membro (braço,
 * tronco, coxa, canela). Todas as peças passam pelo MESMO campo, então roupa e pele não se separam e não há degrau
 * de osso (a escala por osso de body-engine abria degrau no ombro e no joelho). Mãos, cabeça e chuteira não mudam.
 */
import * as THREE from 'three';
import { corpoLigado, variacaoDoCorpo } from '@/partida3d/corpoAtleta';
import { mesmaMalha } from './rostoDigital';

/** −1…1 em cada medida; 0 = o John. */
export interface PorteDigital { braco: number; tronco: number; barriga: number; coxa: number; panturrilha: number; ombro: number }
export const PORTES: Record<'magro' | 'atletico' | 'forte' | 'robusto' | 'goleiro', PorteDigital> = {
  magro: { braco: -1, tronco: -0.7, barriga: -0.5, coxa: -0.8, panturrilha: -0.6, ombro: -0.6 },
  atletico: { braco: -0.25, tronco: -0.15, barriga: 0, coxa: -0.1, panturrilha: 0, ombro: -0.3 },
  forte: { braco: 0.6, tronco: 0.45, barriga: -0.1, coxa: 0.6, panturrilha: 0.4, ombro: 0.2 },
  robusto: { braco: 0.35, tronco: 0.5, barriga: 0.9, coxa: 0.7, panturrilha: 0.4, ombro: 0 },
  goleiro: { braco: -0.3, tronco: 0.05, barriga: 0, coxa: 0.1, panturrilha: 0, ombro: 0 },
};
/**
 * Calibrado pelas medidas de profissionais (plano do corpo, §2): braço 32 ± 2 cm, coxa 54–57, panturrilha 38 (aqui com
 * meião e caneleira). Antes o magro saía com braço de 26 cm e o forte com panturrilha de 46.
 */
const MEDIDO: Record<keyof typeof PORTES, Partial<PorteDigital>> = {
  magro: { braco: -0.5, coxa: -0.4, panturrilha: -0.5, tronco: -0.55 },
  atletico: { braco: 0, coxa: 0.05, panturrilha: -0.15 },
  forte: { braco: 0.42, coxa: 0.4, panturrilha: 0.05 },
  robusto: { braco: 0.3, coxa: 0.45, panturrilha: 0.05, barriga: 0.6 },
  goleiro: { braco: -0.05, panturrilha: -0.15 },
};
/**
 * O porte de UM jogador: o do tipo dele mais uma diferença pequena e fixa (±0,14 em cada medida, ~±1 cm de contorno),
 * para dois atletas do mesmo tipo não terem o mesmo corpo. Jogador real (id 900+) fica no porte medido.
 */
export function porteDoJogador(id: string, porte: keyof typeof PORTES): PorteDigital {
  if (!corpoLigado()) return PORTES[porte];
  const p = { ...PORTES[porte], ...MEDIDO[porte] };
  if (Number(id) >= 900) return p;
  const v = variacaoDoCorpo(id), q = (k: number, f = 0.14) => v[k]! * f;
  return { braco: p.braco + q(0), tronco: p.tronco + q(1), barriga: p.barriga + q(2, 0.08), coxa: p.coxa + q(3), panturrilha: p.panturrilha + q(4), ombro: p.ombro + q(5) };
}
const sino = (x: number, c: number, s: number) => Math.exp(-0.5 * ((x - c) / s) ** 2);
/**
 * SILHUETA DE ATLETA (12/12): o molde do arquivo tem tronco de manequim. Costas em V (dorsal largo, cintura fina), peitoral,
 * trapézio e glúteo — milímetros, na mesma conta para pele, camisa, calção e corpo de longe. `f` = quanto deste porte.
 */
function atletico(v: THREE.Vector3, f: number, z0: number, ombroX: number): void {
  const ax = Math.abs(v.x), frente = v.z > z0, noTronco = 1 - sm(ombroX - 0.04, ombroX + 0.03, ax);
  if (noTronco <= 0 || v.y < 0.75 || v.y > 1.6) return;
  const k = f * noTronco, cint = sino(v.y, 1.095, 0.085);
  v.x *= 1 + k * (0.030 * sino(v.y, 1.355, 0.075) - 0.032 * cint);
  v.z += (z0 - v.z) * k * 0.030 * cint;
  if (frente) v.z += k * 0.0075 * sino(ax, 0.080, 0.045) * sino(v.y, 1.385, 0.048);
  else v.z -= k * (0.0065 * sino(ax, 0.110, 0.040) * sino(v.y, 1.33, 0.070) + 0.0105 * sino(ax, 0.085, 0.045) * sino(v.y, 0.915, 0.055));
  v.y += k * 0.0075 * sino(ax, 0.085, 0.032) * sino(v.y, 1.505, 0.035);
}
const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Posição de repouso de cada osso (inversa da inversa). */
export function repouso(sk: THREE.Skeleton): (fim: string) => THREE.Vector3 {
  const m = new THREE.Matrix4();
  return (fim) => { const i = sk.bones.findIndex((b) => b.name.endsWith(fim)); return i < 0 ? new THREE.Vector3() : new THREE.Vector3().setFromMatrixPosition(m.copy(sk.boneInverses[i]!).invert()); };
}

/** O campo do porte: move UM ponto de repouso (o mesmo pra roupa, pele e corpo leve). `os` = repouso de cada osso. */
export function campoDoPorte(os: (fim: string) => THREE.Vector3, p: PorteDigital): (v: THREE.Vector3) => void {
  const br = os('LeftArm'), mao = os('LeftHand'), cx = os('LeftUpLeg'), jo = os('LeftLeg'), pe = os('LeftFoot'), pesc = os('Neck'), quad = os('Hips'), ante = os('LeftForeArm');
  const f = corpoLigado() ? Math.max(0.35, 1 + 0.5 * p.tronco - 0.8 * Math.max(0, p.barriga)) : 0;
  return (v) => {
    if (f) atletico(v, f, quad.z, br.x);
    const l = v.x < 0 ? -1 : 1, ax = Math.abs(v.x);
    // braço: em volta do eixo ombro→mão
    const kb = sm(br.x - 0.01, br.x + 0.1, ax) * (1 - sm(mao.x - 0.07, mao.x - 0.005, ax));
    if (kb > 0) {
      const t = Math.min(1, Math.max(0, (ax - br.x) / (mao.x - br.x))), cy = ax < ante.x ? br.y + (ante.y - br.y) * sm(br.x, ante.x, ax) : ante.y + (mao.y - ante.y) * sm(ante.x, mao.x, ax), cz = ax < ante.x ? br.z + (ante.z - br.z) * sm(br.x, ante.x, ax) : ante.z + (mao.z - ante.z) * sm(ante.x, mao.x, ax);
      const e = 1 + p.braco * (p.braco < 0 ? 0.15 : 0.13) * (1 - 0.35 * t) * kb;
      v.y = cy + (v.y - cy) * e; v.z = cz + (v.z - cz) * e;
    }
    // tronco: peito e barriga, sumindo no pescoço e no ombro
    const kt = sm(cx.y - 0.04, cx.y + 0.1, v.y) * (1 - sm(pesc.y - 0.09, pesc.y - 0.01, v.y)) * (1 - sm(br.x - 0.03, br.x + 0.05, ax));
    if (kt > 0) {
      const b = sm(quad.y - 0.02, quad.y + 0.1, v.y) * (1 - sm(quad.y + 0.18, quad.y + 0.34, v.y)), z0 = quad.z;
      v.x *= 1 + kt * (p.tronco * 0.065 + p.barriga * 0.05 * b);
      v.z = z0 + (v.z - z0) * (1 + kt * (p.tronco * 0.06 + p.barriga * (v.z > z0 ? 0.13 : 0.03) * b));
    }
    // ombro: a ponta do deltoide baixa e entra (a bola da manga)
    const ko = sm(br.x - 0.07, br.x + 0.01, ax) * (1 - sm(br.x + 0.04, br.x + 0.15, ax)) * sm(br.y - 0.02, br.y + 0.05, v.y);
    v.y += ko * (p.ombro * 0.016 - 0.005);
    // perna: em volta do eixo quadril→joelho→tornozelo
    const kp = (1 - sm(cx.y - 0.12, cx.y + 0.06, v.y)) * sm(pe.y + 0.02, pe.y + 0.1, v.y) * sm(0.0, 0.05, ax);
    if (kp > 0 && ax < br.x + 0.02) {
      const naCoxa = sm(jo.y - 0.06, jo.y + 0.06, v.y), t = v.y > jo.y ? (cx.y - v.y) / (cx.y - jo.y) : (jo.y - v.y) / (jo.y - pe.y), A = v.y > jo.y ? cx : jo, B = v.y > jo.y ? jo : pe, c = Math.max(0, Math.min(1, t));
      const ex = A.x + (B.x - A.x) * c, ez = A.z + (B.z - A.z) * c, e = 1 + kp * (p.coxa * 0.095 * naCoxa + p.panturrilha * 0.11 * (1 - naCoxa));
      v.x = l * (ex + (ax - ex) * e); v.z = ez + (v.z - ez) * e;
    }
  };
}

/** `cache` (por malha): o mesmo jogador num segundo corpo reusa a geometria já pronta. */
export function aplicarPorte(boneco: THREE.Object3D, p: PorteDigital, cache?: Map<string, THREE.BufferGeometry>): void {
  const malhas: THREE.SkinnedMesh[] = [];
  boneco.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && /^((comprado|livre)_(braco|perna)|camisa|calcao|meiao|luva)/.test(String(m.userData.matOriginal ?? ''))) malhas.push(m); });
  if (!malhas.length) return;
  const mover = campoDoPorte(repouso(malhas[0]!.skeleton), p);
  const v = new THREE.Vector3();
  for (const m of malhas) {
    const chave = `${m.name}|${m.geometry.uuid}`, pronta = cache?.get(chave);
    if (pronta) { m.geometry = pronta; continue; }
    const a = m.geometry.attributes.position!, out = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i);
      mover(v);
      out.set([v.x, v.y, v.z], i * 3);
    }
    const g = mesmaMalha(m.geometry); g.setAttribute('position', new THREE.BufferAttribute(out, 3));
    cache?.set(chave, g);
    m.geometry = g;
  }
}

const qA = new THREE.Quaternion(), qW = new THREE.Quaternion(), qI = new THREE.Quaternion(), qG = new THREE.Quaternion(), frente = new THREE.Vector3(), cima = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
const gira = (o: THREE.Object3D, e: THREE.Vector3, g: number) => { o.parent!.getWorldQuaternion(qW); qI.copy(qW).invert(); qG.setFromAxisAngle(e, g); o.quaternion.premultiply(qI.multiply(qG).multiply(qW)); o.updateMatrixWorld(true); };
interface Juntas { tronco?: THREE.Object3D; lados: { l: number; cl: THREE.Object3D; br: THREE.Object3D; an: THREE.Object3D }[]; pernas: { l: number; cx: THREE.Object3D; pe: THREE.Object3D }[] }
const cache = new WeakMap<THREE.Object3D, Juntas>();
function juntas(raiz: THREE.Object3D): Juntas {
  let j = cache.get(raiz);
  if (j) return j;
  const acha = (f: string) => { let r: THREE.Object3D | undefined; raiz.traverse((o) => { if (!r && (o as THREE.Bone).isBone && o.name.endsWith(f)) r = o; }); return r; };
  j = { tronco: acha('Spine2'), lados: [], pernas: [] };
  for (const [n, l] of [['Left', 1], ['Right', -1]] as const) {
    const cl = acha(`${n}Shoulder`), br = acha(`${n}Arm`), an = acha(`${n}ForeArm`), cx = acha(`${n}UpLeg`), pe = acha(`${n}Foot`);
    if (cl && br && an) j.lados.push({ l, cl, br, an });
    if (cx && pe) j.pernas.push({ l, cx, pe });
  }
  cache.set(raiz, j);
  return j;
}

/**
 * OMBRO em qualquer clipe: a clavícula acompanha o braço (desce com ele abaixado, sobe com ele erguido), medida no
 * plano do tronco. O braço guarda a direção no mundo: a mão anda junto só o que a clavícula anda (~2 cm).
 */
export function ombroNatural(raiz: THREE.Object3D, forca = 0.2): void {
  const j = juntas(raiz);
  if (!j.tronco) return;
  raiz.updateMatrixWorld(true);
  j.tronco.getWorldQuaternion(qA);
  // eixos do tronco a partir dos ombros e da coluna (o eixo local do osso varia por esqueleto)
  const [e, d] = j.lados;
  if (!e || !d) return;
  a.setFromMatrixPosition(e.br.matrixWorld).sub(b.setFromMatrixPosition(d.br.matrixWorld)).normalize();
  cima.set(0, 1, 0).applyQuaternion(qA); cima.addScaledVector(a, -cima.dot(a)).normalize();
  frente.crossVectors(a, cima).normalize();
  for (const s of j.lados) {
    const dir = a.setFromMatrixPosition(s.an.matrixWorld).sub(b.setFromMatrixPosition(s.br.matrixWorld)).normalize();
    const baixo = -dir.dot(cima);
    s.br.getWorldQuaternion(qA.identity());
    const guarda = qA.clone();
    gira(s.cl, frente, -s.l * forca * (baixo > 0 ? sm(0.05, 0.85, baixo) : -0.5 * sm(0.05, 0.8, -baixo)));
    s.br.parent!.getWorldQuaternion(qW);
    s.br.quaternion.copy(qW.invert().multiply(guarda)); s.br.updateMatrixWorld(true);
  }
}

/** Parado: fecha a perna que o clipe abre demais, com o pé no chão. */
export function pernasParado(raiz: THREE.Object3D, quanto = 0.11): void {
  raiz.updateMatrixWorld(true);
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(raiz.getWorldQuaternion(new THREE.Quaternion()));
  for (const p of juntas(raiz).pernas) { gira(p.cx, f, -p.l * quanto); gira(p.pe, f, p.l * quanto); }
}
