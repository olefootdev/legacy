/**
 * FACE ENGINE — aplica os controles no atleta: liga as influências dos morph targets `f_*`
 * (pele, sobrancelha, olhos, dentes) e faz o cabelo acompanhar o formato do crânio por escala
 * na bindMatrix do corte (tabela `cabelo_escalas` gravada pelo gerador nos extras do arquivo).
 * Serve pro Player Lab e pra partida (mixamo3d chama ao vestir o corpo do pool).
 */
import * as THREE from 'three';
import { CONTROLES_ROSTO } from './controles';

interface DadosDoArquivo { escalas: Record<string, [number, number, number]>; centro: THREE.Vector3; temMorphs: boolean }
const cache = new WeakMap<THREE.Object3D, DadosDoArquivo>();

function dadosDe(cena: THREE.Object3D): DadosDoArquivo {
  let d = cache.get(cena);
  if (d) return d;
  d = { escalas: {}, centro: new THREE.Vector3(0, 1.7, 0.1), temMorphs: false };
  cena.traverse((o) => {
    const u = o.userData as { cabelo_escalas?: string; cranio_centro?: string };
    try {
      if (u.cabelo_escalas) d!.escalas = JSON.parse(u.cabelo_escalas);
      if (u.cranio_centro) d!.centro.fromArray(JSON.parse(u.cranio_centro) as number[]);
    } catch { /* extras ilegíveis: o cabelo fica sem escala */ }
    const m = o as THREE.Mesh;
    if (m.isMesh && m.morphTargetDictionary && 'f_nariz_largura_p' in m.morphTargetDictionary) d!.temMorphs = true;
  });
  cache.set(cena, d);
  return d;
}

/** O arquivo tem os morphs de rosto? (arquivo antigo ou GLB importado de fora não tem.) */
export const temRostoEditavel = (cena: THREE.Object3D): boolean => dadosDe(cena).temMorphs;

const mT = new THREE.Matrix4(), mS = new THREE.Matrix4(), mT2 = new THREE.Matrix4();

/** `morphs`: controle → −1..1. Controle ausente = 0 (aplicar `{}` devolve o rosto-base). */
export function aplicarRosto(cena: THREE.Object3D, morphs: Record<string, number>): number {
  const dados = dadosDe(cena);
  const pesos: Record<string, number> = {};
  for (const [id, c] of Object.entries(CONTROLES_ROSTO)) {
    const v = Math.max(-1, Math.min(1, morphs[id] ?? 0));
    pesos[`f_${id}_p`] = Math.max(0, v) * c.max;
    pesos[`f_${id}_n`] = Math.max(0, -v) * c.max;
  }
  let ligados = 0;
  const esc = new THREE.Vector3(1, 1, 1);
  for (const [nome, e] of Object.entries(dados.escalas)) {
    const w = pesos[nome] ?? 0;
    if (w) { esc.x += e[0] * w; esc.y += e[1] * w; esc.z += e[2] * w; }
  }
  cena.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    const dic = m.morphTargetDictionary, inf = m.morphTargetInfluences;
    if (dic && inf) {
      for (const [nome, w] of Object.entries(pesos)) {
        const i = dic[nome];
        if (i !== undefined) { inf[i] = w; if (w) ligados++; }
      }
    }
    const nomeMat = ((m.userData.matOriginal as string | undefined) ?? (m.material as THREE.Material | undefined)?.name ?? '').toLowerCase();
    if (m.isSkinnedMesh && nomeMat.startsWith('cabelo_')) {
      // escala em volta do centro do crânio, no espaço de repouso
      const c = dados.centro;
      m.bindMatrix.copy(mT.makeTranslation(c.x, c.y, c.z)).multiply(mS.makeScale(esc.x, esc.y, esc.z)).multiply(mT2.makeTranslation(-c.x, -c.y, -c.z));
    }
  });
  return ligados;
}

/**
 * Tira os morphs de rosto (`f_*`) das geometrias — a partida chama quando NENHUM jogador tem
 * visual vinculado: sem isso cada porte carregaria ~11 MB de textura de morph na placa à toa.
 * As expressões e o olhar ficam. Vale pra geometria (todos os clones daquele arquivo).
 */
export function podarRosto(cena: THREE.Object3D): number {
  let tirados = 0;
  cena.traverse((o) => {
    const m = o as THREE.Mesh;
    const dic = m.morphTargetDictionary, alvos = m.geometry?.morphAttributes?.position;
    if (!m.isMesh || !dic || !alvos || !Object.keys(dic).some((k) => k.startsWith('f_'))) return;
    const ficam = Object.entries(dic).filter(([k]) => !k.startsWith('f_')).sort((a, b) => a[1] - b[1]);
    tirados += alvos.length - ficam.length;
    m.geometry.morphAttributes.position = ficam.map(([, i]) => alvos[i]!);
    m.morphTargetDictionary = Object.fromEntries(ficam.map(([k], i) => [k, i]));
    m.morphTargetInfluences = ficam.map(() => 0);
  });
  cache.delete(cena);
  return tirados;
}
