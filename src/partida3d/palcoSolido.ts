/**
 * BATERIA DO AMBIENTE (12/12) — O PALCO É SÓLIDO. docs/BATERIA-CORPO.md.
 * O ponto 2D do jogador não sabe da rede nem da trave: quem corre por trás do gol passava por dentro do pano lateral
 * (3,2 vezes por partida), o goleiro mergulhando atravessava o fundo da rede (2,9) e o corpo entrava no poste (0,9).
 * Aqui só o DESENHO do corpo é segurado — a partida (o 2D) não muda:
 *   posicaoSolida — a raiz não cruza o pano lateral nem o fundo, e contorna o poste (quem entrou pela boca fica dentro;
 *                   quem veio por fora fica fora)
 *   foraDoPano    — depois da pose, mão, pé, joelho, quadril, peito e cabeça não passam do fundo nem do pano lateral
 * Medidas do palco3d/bola3d: poste a x = ±52,5 e z = ±3,66; rede com 2 m de fundo no chão e 1 m no alto (2,44 m).
 */
import * as THREE from 'three';

const MX = 52.5, MZ = 3.66, ALT = 2.44, FUNDO_BAIXO = 2.0, FUNDO_ALTO = 1.0;
/** Folga do corpo ao pano (m) e ao poste (m): meio tronco. */
const AO_PANO = 0.42, AO_POSTE = 0.36;
const fundoEm = (y: number) => FUNDO_BAIXO + (FUNDO_ALTO - FUNDO_BAIXO) * Math.min(1, Math.max(0, y / ALT));
/** Onde o corpo está em relação ao gol: 0 = no campo, 1 = dentro do gol (entrou pela boca), 2 = atrás da linha, por fora. */
/** `recuo` e `lado`: quanto a raiz já andou por causa do pano (m; para o campo, e de lado com sinal). */
export interface NoGol { onde: 0 | 1 | 2; recuo: number; lado: number }
export const novoNoGol = (): NoGol => ({ onde: 0, recuo: 0, lado: 0 });

/** Segura a raiz (x, z em metros do centro do campo) fora do pano e do poste. Mexe em `p` e devolve se mexeu. */
export function posicaoSolida(p: THREE.Vector3, s: NoGol): boolean {
  const ax = Math.abs(p.x), az = Math.abs(p.z), sx = p.x < 0 ? -1 : 1, sz = p.z < 0 ? -1 : 1, d = ax - MX;
  if (d < -1 || az > MZ + 2 || d > FUNDO_BAIXO + 2) { s.onde = 0; return false; }
  let mexeu = false;
  // o poste: contorna (vale dos dois lados da linha)
  const pd = Math.hypot(d, az - MZ);
  if (pd < AO_POSTE) { const k = pd > 1e-4 ? AO_POSTE / pd : 1, nd = pd > 1e-4 ? d * k : -AO_POSTE, nz = pd > 1e-4 ? (az - MZ) * k : 0; p.x = sx * (MX + nd); p.z = sz * (MZ + nz); mexeu = true; }
  const dd = Math.abs(p.x) - MX, zz = Math.abs(p.z);
  if (dd <= 0.05) { s.onde = 0; return mexeu; }
  if (s.onde === 0) { s.onde = zz < MZ ? 1 : 2; s.lado = 0; }
  if (s.onde === 1) {   // dentro: nem pelo lado, nem pelo fundo
    if (zz > MZ - AO_PANO) { p.z = sz * (MZ - AO_PANO); mexeu = true; }
    if (dd > FUNDO_BAIXO - AO_PANO - 0.35) { p.x = sx * (MX + FUNDO_BAIXO - AO_PANO - 0.35); mexeu = true; }
  } else if (dd < FUNDO_BAIXO + AO_PANO && zz < MZ + AO_PANO) {   // por fora: sai pelo lado mais perto (o pano lateral ou o fundo)
    if (MZ + AO_PANO - zz < FUNDO_BAIXO + AO_PANO - dd || dd < 0.4) p.z = sz * (MZ + AO_PANO); else p.x = sx * (MX + FUNDO_BAIXO + AO_PANO);
    mexeu = true;
  }
  return mexeu;
}

/** O mais que a raiz anda por causa do pano (m): além disso o defeito é do 2D, não se arrasta o corpo. */
const LADO_MAX = 1.1, RECUO_MAX = 2.6;
const NOMES = ['Hips', 'Spine2', 'Head', 'LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];
const RAIO = [0.12, 0.13, 0.11, 0.05, 0.05, 0.05, 0.05, 0.07, 0.07, 0.07, 0.07];
const ossos = new WeakMap<THREE.Object3D, THREE.Object3D[] | null>();
const V = new THREE.Vector3();
/**
 * Depois da pose: o CORPO (não só a raiz) não cruza o pano. O mergulho do goleiro leva o corpo 2–3 m no clipe, para
 * trás e para o lado; quem corre rente ao pano balança braço e perna por dentro dele. A raiz anda o que faltar, no mesmo
 * quadro (é uma translação: os ossos vão juntos), e solta devagar. Devolve se mexeu.
 */
export function foraDoPano(raiz: THREE.Object3D, boneco: THREE.Object3D, s: NoGol, dt: number): boolean {
  const ax = Math.abs(raiz.position.x);
  if (ax < MX - 3.6 || Math.abs(raiz.position.z) > MZ + 2.5 || ax > MX + FUNDO_BAIXO + 1.5) { s.recuo = s.lado = 0; return false; }
  let o = ossos.get(boneco);
  if (o === undefined) { const n: Record<string, THREE.Object3D> = {}; boneco.traverse((x) => { if ((x as THREE.Bone).isBone) n[x.name.replace(/^mixamorig:?/, '')] ??= x; }); o = NOMES.every((k) => n[k]) ? NOMES.map((k) => n[k]!) : null; ossos.set(boneco, o); }
  if (!o) return false;
  boneco.updateMatrixWorld(true);
  const sx = raiz.position.x < 0 ? -1 : 1, fora = s.onde === 2 || (s.onde === 0 && Math.abs(raiz.position.z - s.lado) > MZ);   // (no campo, ao lado do gol: o pano é visto por fora)
  let fundo = 0, pen = -9, sz = 0;
  for (let i = 0; i < o.length; i++) {
    V.setFromMatrixPosition(o[i]!.matrixWorld);
    if (V.y > ALT) continue;
    const d = sx * V.x - MX, az = Math.abs(V.z), r = RAIO[i]!;
    if (fora) { if (d > 0.12 && d < fundoEm(V.y) && MZ + r - az > pen) { pen = MZ + r - az; sz = V.z < 0 ? -1 : 1; } continue; }
    if (az < MZ) fundo = Math.max(fundo, d + r - fundoEm(V.y) + s.recuo);
    if (d > 0.12 && az + r - MZ > pen) { pen = az + r - MZ; sz = V.z < 0 ? -1 : 1; }
  }
  const querX = Math.min(RECUO_MAX, Math.max(0, fundo)), k = Math.min(1, dt * 4);
  const nx = querX > s.recuo ? querX : s.recuo + (querX - s.recuo) * k;
  // de lado: dentro do gol o corpo volta para o meio; por fora, afasta do pano (só se o corpo estiver encostado nele)
  // (`pen` = quanto o pior ponto passou do pano; negativo = folga. O deslocamento cresce na hora e devolve só a folga.)
  let querZ = pen < -0.9 || (fora && pen > 0.9) ? 0 : s.lado + (fora ? sz : -sz) * pen;
  if (querZ * (fora ? sz : -sz) < 0) querZ = 0;
  querZ = Math.max(-LADO_MAX, Math.min(LADO_MAX, querZ));
  const nz = Math.abs(querZ) > Math.abs(s.lado) ? querZ : s.lado + (querZ - s.lado) * k;
  const mx = nx - s.recuo, mz = nz - s.lado;
  s.recuo = nx; s.lado = nz;
  if (Math.abs(mx) < 1e-5 && Math.abs(mz) < 1e-5) return false;
  raiz.position.x -= sx * mx; raiz.position.z += mz;
  raiz.updateMatrixWorld(true);
  return true;
}
