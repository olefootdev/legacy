/**
 * CHARACTER CORE — monta um atleta a partir do DNA em cima dos corpos do jogo
 * (o corpo do padrão: o JOHN — corpoBase.ts; o corpo livre foi apagado em 11/12; os bonecos MakeHuman por porte foram apagados em 05/12).
 * É o mesmo caminho da partida: uniforme (uniforme3d), rosto (face-engine), corpo (body-engine).
 */
import { ARQUIVO_CORPO } from './corpoBase';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as clonarEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { vestirAtleta, soltarAtleta, type Uniforme } from '@/partida3d/uniforme3d';
import { unificarEsqueleto } from '@/partida3d/mixamo3d';
import { aplicarRosto } from '../face-engine/aplicar';
import { aplicarCorpo, type CorpoAplicado } from '../body-engine/corpo';
import { visualDoDna } from '../player-dna/visual';
import type { PlayerDNA, Porte } from '../types/dna';

const bases = new Map<Porte, Promise<GLTF>>();
export const temposDeCarga: Partial<Record<Porte, number>> = {};

/** O arquivo do porte (baixado e interpretado uma vez; cada atleta é um clone). */
export function carregarBase(porte: Porte): Promise<GLTF> {
  let p = bases.get(porte);
  if (!p) {
    const t0 = performance.now();
    p = new GLTFLoader().loadAsync(porte === 'goleiro' || porte === 'comprado_gol' ? ARQUIVO_CORPO.goleiro : ARQUIVO_CORPO.linha).then((g) => { temposDeCarga[porte] = Math.round(performance.now() - t0); return g; });
    p.catch(() => bases.delete(porte));
    bases.set(porte, p);
  }
  return p;
}

/** DNA → o que o shader do uniforme e a pele precisam. */
export function uniformeDoDna(d: PlayerDNA): Uniforme {
  const u = d.uniform, a = d.appearance;
  return {
    camisa: u.camisa, camisa2: u.camisa2 ?? u.camisa, camisa3: u.camisa3, padrao: u.padrao, calcao: u.calcao, calcao2: u.calcao2, meiao: u.meiao,
    detalhe: u.detalhe, contorno: u.contorno, chuteira: u.chuteira, chuteira2: u.chuteira2, luva: u.luva, numero: u.numero, nome: u.nome, sigla: u.sigla, patrocinador: u.patrocinador, gola: u.gola, capitao: u.capitao, peleAlta: true,
    tecido: u.tecido, estampa: u.estampa, corEstampa: u.corEstampa, estampaForca: u.estampaForca, estampaCalcao: u.estampaCalcao,
    modeloChuteira: u.modeloChuteira, segundaPele: u.segundaPele, esparadrapo: u.esparadrapo,
    ...visualDoDna(d),
    listrasMeiao: [u.calcao, u.calcao],
    pele: a.pele,
  };
}

export { visualDoDna };

export interface AtletaMontado { boneco: THREE.Group; porte: Porte; corpo: CorpoAplicado }

export async function montarAtleta(d: PlayerDNA): Promise<AtletaMontado> {
  const g = await carregarBase(d.body.base);
  const boneco = clonarEsqueleto(g.scene) as THREE.Group;
  unificarEsqueleto(boneco);
  boneco.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.frustumCulled = false; });
  const corpo = aplicarDna(boneco, d);
  return { boneco, porte: d.body.base, corpo };
}

/** Reaplica o DNA num boneco já montado (o porte-base não muda aqui: trocar de porte = montar de novo). */
export function aplicarDna(boneco: THREE.Object3D, d: PlayerDNA, escalaBase = 1): CorpoAplicado {
  vestir(boneco, d);
  aplicarRosto(boneco, d.face.morphs);
  return aplicarCorpo(boneco, d.body, escalaBase);
}

/** Só uniforme + pele + cabelo + barba (troca de cor, de corte…): libera o que estava vestido antes. */
export function vestir(boneco: THREE.Object3D, d: PlayerDNA): void {
  soltarAtleta(boneco);
  vestirAtleta(boneco, uniformeDoDna(d));
}
