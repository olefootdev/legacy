/**
 * ATLETA PREMIUM (docs/ATLETA-PREMIUM.md): cabeça própria de lenda real, no lugar da cabeça-base do corpo livre.
 * O arquivo é um `cabeca.glb` com peças por nome de material (premium_pele, premium_olho, premium_cornea,
 * premium_cabelo…), skinned nos ossos do kit com os mesmos nomes. Aqui: baixar, prender no esqueleto do boneco,
 * vestir com materiais próprios (pele, fio, córnea) e piscar pelos morphs. Só visual.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ehPeca } from '../character/corpoBase';
import { texturaDoCabelo } from '../digital/rostoDigital';

export type PecaPremium = 'pele' | 'olho' | 'cornea' | 'cabelo' | 'couro' | 'sobrancelha' | 'barba' | 'dentes';
interface Peca { tipo: PecaPremium; malha: THREE.SkinnedMesh }
export interface CabecaPremium { url: string; pecas: Peca[] }

const cache = new Map<string, Promise<CabecaPremium>>();

/** Baixa e separa as peças (uma vez por URL). */
export function carregarCabecaPremium(url: string): Promise<CabecaPremium> {
  let p = cache.get(url);
  if (!p) {
    p = new GLTFLoader().loadAsync(url).then((g) => {
      g.scene.updateMatrixWorld(true);
      const pecas: Peca[] = [];
      g.scene.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isSkinnedMesh) return;
        const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
        const tipo = /^premium_([a-z]+)/.exec(mat.name)?.[1] as PecaPremium | undefined;
        if (!tipo) return;
        m.material = vestir(tipo, mat);
        pecas.push({ tipo, malha: m });
      });
      if (!pecas.some((x) => x.tipo === 'pele')) throw new Error(`${url}: sem premium_pele`);
      return { url, pecas };
    });
    cache.set(url, p);
  }
  return p;
}

/** Material de cada peça, a partir das texturas que vieram no GLB. */
function vestir(tipo: PecaPremium, o: THREE.MeshStandardMaterial): THREE.Material {
  const base = { map: o.map, normalMap: o.normalMap, roughnessMap: o.roughnessMap, normalScale: o.normalScale };
  for (const t of [o.map]) if (t) { t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; }
  switch (tipo) {
    case 'pele': {
      // Pele: fosca com brilho de oleosidade (roughness do mapa), penugem (sheen) e luz que atravessa (orelha/nariz).
      const m = new THREE.MeshPhysicalMaterial({ ...base, roughness: o.roughnessMap ? 1 : 0.62, metalness: 0, sheen: 0.35, sheenRoughness: 0.8, sheenColor: new THREE.Color('#d98c74'), specularIntensity: 0.45, envMapIntensity: 0.7 });
      m.name = 'premium_pele';
      m.customProgramCacheKey = () => 'premium-pele';
      m.onBeforeCompile = (sh) => {
        // dispersão barata: o lado na sombra não fica cinza, fica pele (vermelho que atravessa)
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.30, 0.10, 0.06) * 0.35;`);
      };
      return m;
    }
    case 'olho':
      return Object.assign(new THREE.MeshStandardMaterial({ ...base, roughness: 0.35, envMapIntensity: 0.6 }), { name: 'premium_olho' });
    case 'cornea':
      return Object.assign(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.12, depthWrite: false, envMapIntensity: 1.6 }), { name: 'premium_cornea' });
    case 'couro':
      // casca rente ao couro cabeludo, cor da raiz: fosca (o brilho de fio numa casca lisa vira faixa clara);
      // o alfa do mapa desfia a linha do cabelo
      return Object.assign(new THREE.MeshStandardMaterial({ map: o.map ?? null, vertexColors: o.vertexColors, color: o.vertexColors ? '#ffffff' : o.color, roughness: 1, metalness: 0, envMapIntensity: 0.15, alphaTest: 0.5, side: THREE.FrontSide }), { name: 'premium_couro' });
    case 'dentes':
      return Object.assign(new THREE.MeshStandardMaterial({ ...base, color: o.map ? '#ffffff' : '#e8e1d2', roughness: 0.4 }), { name: 'premium_dentes' });
    default: {
      // cabelo, sobrancelha, barba: cards com alfa, dois lados, brilho que corre ao longo do fio (anisotropia)
      // sem mapa no arquivo (cabeça feita em casa): o atlas de fios do rosto digital; a cor vem por vértice
      const m = new THREE.MeshPhysicalMaterial({ ...base, map: o.map ?? texturaDoCabelo('lamina'), vertexColors: o.vertexColors, color: o.vertexColors ? '#ffffff' : o.color, roughness: 0.48, metalness: 0, anisotropy: 0.75, specularIntensity: 0.55, side: THREE.DoubleSide, alphaTest: 0.35, alphaToCoverage: true, envMapIntensity: 0.4 });
      m.name = `premium_${tipo}`;
      return m;
    }
  }
}

/** Cabeça-base e cabelo genérico do boneco ficam escondidos enquanto a Premium está posta. */
const postas = new WeakMap<THREE.Object3D, THREE.SkinnedMesh[]>();

/**
 * Prende a cabeça Premium no boneco (montado pelo corpo livre): mesmo esqueleto pelos nomes dos ossos.
 * `tirar` devolve o boneco como estava.
 */
export function aplicarCabecaPremium(boneco: THREE.Object3D, c: CabecaPremium): void {
  tirarCabecaPremium(boneco);
  const ossos = new Map<string, THREE.Bone>();
  boneco.traverse((o) => { if ((o as THREE.Bone).isBone) ossos.set(o.name, o as THREE.Bone); });
  const novas: THREE.SkinnedMesh[] = [];
  for (const { tipo, malha } of c.pecas) {
    const sk = malha.skeleton;
    const bones = sk.bones.map((b) => {
      const o = ossos.get(b.name);
      if (!o) throw new Error(`boneco sem o osso ${b.name}`);
      return o;
    });
    const s = new THREE.SkinnedMesh(malha.geometry, malha.material);
    s.name = `premium_${tipo}`;
    s.morphTargetDictionary = malha.morphTargetDictionary; s.morphTargetInfluences = malha.morphTargetInfluences ? [...malha.morphTargetInfluences] : undefined;
    // `attached`: o resultado não depende de onde a malha está pendurada, só dos ossos do boneco
    s.bind(new THREE.Skeleton(bones, sk.boneInverses), malha.bindMatrix);
    s.frustumCulled = false; s.castShadow = tipo === 'pele' || tipo === 'cabelo'; s.receiveShadow = true;
    s.renderOrder = tipo === 'cornea' ? 2 : tipo === 'cabelo' ? 1 : 0;
    boneco.add(s); novas.push(s);
  }
  boneco.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || novas.includes(m)) return;
    const nome = String(m.userData.matOriginal ?? (m.material as THREE.Material).name ?? '');
    if (ehPeca(nome, 'cabeca') || nome.startsWith('cabelo_') || m.userData.cabeloDigital) { m.userData.antesPremium = m.visible; m.visible = false; }
  });
  // o cabelo do rosto digital (aplicarRostoDigital) também sai: é SkinnedMesh solto, sem matOriginal
  boneco.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && !novas.includes(m) && /cabelo-digital/.test((m.material as THREE.Material).customProgramCacheKey?.() ?? '')) { m.userData.antesPremium = m.visible; m.visible = false; } });
  postas.set(boneco, novas);
  const pele = novas.find((m) => m.name === 'premium_pele')!;
  const dic = pele.morphTargetDictionary ?? {}, inf = pele.morphTargetInfluences;
  const ie = dic.eyeBlinkLeft, id = dic.eyeBlinkRight;
  let v = 0;
  // piscarSozinho (rostoDigital) escreve em userData.uPisca.value: aqui o valor vira morph
  boneco.userData.uPisca = { get value() { return v; }, set value(x: number) { v = x; if (inf) { if (ie !== undefined) inf[ie] = x; if (id !== undefined) inf[id] = x; } } };
}

export function tirarCabecaPremium(boneco: THREE.Object3D): void {
  const l = postas.get(boneco);
  if (!l) return;
  for (const m of l) boneco.remove(m);
  postas.delete(boneco);
  boneco.traverse((o) => { if (o.userData.antesPremium !== undefined) { o.visible = o.userData.antesPremium as boolean; delete o.userData.antesPremium; } });
  boneco.userData.uPisca = undefined;
}
