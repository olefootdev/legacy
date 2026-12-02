/**
 * BODY ENGINE — medidas do corpo por cima do esqueleto Mixamo, sem tocar nos clipes.
 *
 * Duas operações, as duas no espaço LOCAL do osso (Y = ao longo do osso):
 *  - ESPESSURA / LARGURA: escala em X e Z na matriz inversa de repouso do osso
 *    (`boneInverse' = S · boneInverse`). Só os vértices daquele osso engrossam; os filhos não
 *    herdam (escala de osso do three.js herdaria e cisalharia o joelho dobrado).
 *  - COMPRIMENTO: a posição do osso-filho anda (×k) e o osso-pai ganha escala Y = k na inversa,
 *    então a malha estica por igual e a junta continua contínua. Os clipes só têm rotação
 *    (+ posição do quadril), então não desfazem.
 * Altura = escala uniforme do boneco. Perna mais longa levanta o boneco o mesmo tanto (o pé
 * continua no chão). Tudo reversível: `aplicarCorpo(boneco, null)` devolve o porte como veio.
 */
import { SOLA } from '../character/corpoBase';
import * as THREE from 'three';
import type { CorpoDna } from '../types/dna';

interface Base { pos: Map<THREE.Bone, THREE.Vector3>; inv: Map<THREE.Skeleton, THREE.Matrix4[]>; ossos: Map<string, THREE.Bone>; altura: number }
const bases = new WeakMap<THREE.Object3D, Base>();

/** Curso de cada medida no fim do slider (fração). Faixas conservadoras: não quebram junta nem roupa. */
export const CURSO = { ombros: 0.1, torax: 0.1, cintura: 0.1, quadril: 0.08, bracosComprimento: 0.07, bracosEspessura: 0.14, pernasComprimento: 0.07, coxas: 0.12, panturrilhas: 0.14, musculo: 0.08 } as const;

function baseDe(boneco: THREE.Object3D): Base {
  let b = bases.get(boneco);
  if (b) return b;
  b = { pos: new Map(), inv: new Map(), ossos: new Map(), altura: 1.8 };
  const caixa = new THREE.Box3();
  boneco.traverse((o) => {
    const osso = o as THREE.Bone;
    if (osso.isBone) {
      b!.pos.set(osso, osso.position.clone());
      b!.ossos.set(osso.name.replace(/^mixamorig:?/, ''), osso);
    }
    const sm = o as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh) {
      if (!b!.inv.has(sm.skeleton)) {
        // SkeletonUtils.clone divide o MESMO array de inversas entre os clones: cada boneco ganha o seu.
        const originais = sm.skeleton.boneInverses.map((m) => m.clone());
        sm.skeleton.boneInverses = originais.map((m) => m.clone());
        b!.inv.set(sm.skeleton, originais);
      }
      if (!sm.geometry.boundingBox) sm.geometry.computeBoundingBox();
      if (((sm.material as THREE.Material | undefined)?.name ?? sm.userData.matOriginal ?? '').toString().toLowerCase().startsWith('pele')) caixa.union(sm.geometry.boundingBox!);
    }
  });
  if (!caixa.isEmpty()) b.altura = caixa.max.y - Math.min(0, caixa.min.y);
  bases.set(boneco, b);
  return b;
}

/** Altura do porte como veio do arquivo (metros, em repouso). */
export const alturaBase = (boneco: THREE.Object3D): number => baseDe(boneco).altura;

const S = new THREE.Matrix4();

export interface CorpoAplicado { escala: number; sobe: number }

/**
 * `escalaBase`: a escala que o palco já usa no boneco (1 no Lab, 1,1 na partida).
 * Devolve a escala final e quanto o boneco subiu (já aplicados em `boneco.scale` / `boneco.position.y`).
 */
export function aplicarCorpo(boneco: THREE.Object3D, corpo: CorpoDna | null, escalaBase = 1): CorpoAplicado {
  const b = baseDe(boneco);
  // volta ao repouso do arquivo
  for (const [osso, p] of b.pos) osso.position.copy(p);
  for (const [sk, originais] of b.inv) originais.forEach((m, i) => sk.boneInverses[i]!.copy(m));
  if (!corpo) { boneco.scale.setScalar(escalaBase); boneco.position.y = SOLA * escalaBase; return { escala: escalaBase, sobe: 0 }; }

  const v = (k: keyof typeof CURSO) => 1 + CURSO[k] * Math.max(-1, Math.min(1, corpo[k]));
  const musc = CURSO.musculo * Math.max(-1, Math.min(1, corpo.musculo));
  const escalas = new Map<THREE.Bone, THREE.Vector3>();
  const esc = (nome: string, x: number, y: number, z: number) => {
    const o = b.ossos.get(nome);
    if (!o) return;
    const e = escalas.get(o) ?? new THREE.Vector3(1, 1, 1);
    e.x *= x; e.y *= y; e.z *= z;
    escalas.set(o, e);
  };
  const filhoAnda = (nome: string, k: number, eixos: 'tudo' | 'x' = 'tudo') => {
    const o = b.ossos.get(nome);
    if (!o) return;
    if (eixos === 'x') o.position.x *= k; else o.position.multiplyScalar(k);
  };

  // tronco: largura (X) e profundidade (Z); os ossos que nascem dele andam junto na largura
  const torax = v('torax') + musc, cintura = v('cintura'), quadril = v('quadril');
  esc('Spine1', torax, 1, 1 + (torax - 1) * 0.7); esc('Spine2', torax, 1, 1 + (torax - 1) * 0.7);
  esc('Spine', cintura, 1, 1 + (cintura - 1) * 0.8);
  esc('Hips', quadril, 1, 1 + (quadril - 1) * 0.6);
  for (const l of ['Left', 'Right']) {
    filhoAnda(`${l}Shoulder`, torax, 'x');
    filhoAnda(`${l}UpLeg`, quadril, 'x');
    // ombros: a clavícula alonga
    const om = v('ombros');
    filhoAnda(`${l}Arm`, om); esc(`${l}Shoulder`, 1, om, 1);
    // braços
    const bc = v('bracosComprimento'), be = v('bracosEspessura') + musc;
    filhoAnda(`${l}ForeArm`, bc); filhoAnda(`${l}Hand`, bc);
    esc(`${l}Arm`, be, bc, be); esc(`${l}ForeArm`, 1 + (be - 1) * 0.8, bc, 1 + (be - 1) * 0.8);
    // pernas
    const pc = v('pernasComprimento'), cx = v('coxas') + musc, pt = v('panturrilhas') + musc * 0.8;
    filhoAnda(`${l}Leg`, pc); filhoAnda(`${l}Foot`, pc);
    esc(`${l}UpLeg`, cx, pc, cx); esc(`${l}Leg`, pt, pc, pt);
  }
  for (const [sk] of b.inv) {
    sk.bones.forEach((osso, i) => {
      const e = escalas.get(osso);
      if (e) sk.boneInverses[i]!.premultiply(S.makeScale(e.x, e.y, e.z));
    });
  }
  // altura: o que a perna cresceu já conta; o resto é escala uniforme
  const perna = (['LeftLeg', 'LeftFoot'] as const).reduce((s, n) => s + (b.pos.get(b.ossos.get(n)!)?.length() ?? 0), 0);
  const ganho = perna * (v('pernasComprimento') - 1);
  const alturaAgora = b.altura + ganho;
  const escala = escalaBase * (corpo.altura / alturaAgora);
  boneco.scale.setScalar(escala);
  boneco.position.y = (ganho + SOLA) * escala;
  return { escala, sobe: ganho * escala };
}

/** Tipos físicos: ponto de partida das medidas (o porte-base diz a musculatura da malha). */
export const PRESETS_CORPO: { id: string; nome: string; base: CorpoDna['base']; medidas: Partial<CorpoDna> }[] = [
  { id: 'atletico', nome: 'Atlético', base: 'medio', medidas: { altura: 1.8 } },
  { id: 'magro', nome: 'Magro', base: 'magro', medidas: { altura: 1.76, bracosEspessura: -0.3, coxas: -0.2 } },
  { id: 'forte', nome: 'Forte', base: 'forte', medidas: { altura: 1.84, musculo: 0.3 } },
  { id: 'robusto', nome: 'Robusto', base: 'forte', medidas: { altura: 1.82, torax: 0.6, cintura: 0.5, quadril: 0.3, coxas: 0.5, musculo: 0.6 } },
  { id: 'alto_esguio', nome: 'Alto e esguio', base: 'magro', medidas: { altura: 1.92, pernasComprimento: 0.5, bracosComprimento: 0.4, torax: -0.3, cintura: -0.3 } },
  { id: 'baixo_compacto', nome: 'Baixo e compacto', base: 'medio', medidas: { altura: 1.68, pernasComprimento: -0.4, coxas: 0.5, panturrilhas: 0.4, ombros: 0.2 } },
  { id: 'goleiro', nome: 'Goleiro', base: 'goleiro', medidas: { altura: 1.92, bracosComprimento: 0.5, ombros: 0.3 } },
  { id: 'jovem', nome: 'Jovem em desenvolvimento', base: 'magro', medidas: { altura: 1.72, musculo: -0.6, ombros: -0.4, torax: -0.4, coxas: -0.3 } },
];

/**
 * PORTES DO PADRÃO JOHN (fundador 21/11): três corpos a partir do dele. Lista À PARTE de `PRESETS_CORPO` — a
 * fábrica sorteia o tipo físico naquela lista, e entrar nela mudaria quem cada atleta já gerado é.
 * Forte = mais ombro, braço e perna, cintura igual (atleta, não fisiculturista). Magro = fino por inteiro.
 */
export const PORTES_JOHN: { id: string; nome: string; medidas: Partial<CorpoDna> }[] = [
  { id: 'john_magro', nome: 'Magro', medidas: { ombros: -0.5, torax: -0.8, cintura: -0.8, quadril: -0.5, bracosEspessura: -1, coxas: -0.9, panturrilhas: -0.8, musculo: -0.7 } },
  { id: 'john_atletico', nome: 'Atlético', medidas: {} },
  // tórax pouco (o músculo já soma nele): o forte cresce em ombro, braço e perna, não em largura de tronco
  { id: 'john_forte', nome: 'Forte', medidas: { ombros: 0.6, torax: 0.25, bracosEspessura: 1, coxas: 0.8, panturrilhas: 0.6, musculo: 0.5 } },
];
