/**
 * Ponte ROSTO DIGITAL → partida 3D. Vazia por padrão: sem provedor, a partida não muda em nada (nem baixa o código
 * do rosto). Hoje só os laboratórios (/dev/3d e /dev/3d-partida) ligam um. Só visual: nada aqui decide jogo.
 */
import type * as THREE from 'three';
import type { PlayerDNA } from '../types/dna';

/** O que o corpo leve precisa pra ter a cabeça deste jogador (a forma usa os pontos da cabeça do John). */
export interface LeveDigital {
  gol: boolean;
  forma: Float32Array; normal: Float32Array; rosto: THREE.Texture;
  cabelo: { tipo: 'lamina' | 'dread'; p: number[]; n: number[]; u: number[]; c: number[]; i: number[]; faixa: { p: number[]; n: number[]; i: number[] } };
  corCabelo: [number, number, number]; /** Mecha tingida (tom 2,5 no vértice). */ mecha?: [number, number, number]; fio: THREE.Texture;
  mover(os: (fim: string) => THREE.Vector3): (v: THREE.Vector3) => void;
}

export interface ProvedorDigital {
  /** Jogadores com rosto digital. */
  ids: readonly string[];
  tem(id: string): boolean;
  /** Pele, altura e uniforme de base (corpo John, sem cabelo em peça e sem barba pintada). */
  dna(id: string): PlayerDNA | undefined;
  /** Depois de vestir: veste `id` neste boneco (troca forma, textura e cabelo) ou, com null, devolve o corpo como veio. */
  vestir(boneco: THREE.Object3D, id: string | null): void;
  /** A cada quadro, depois da animação e antes dos pés: ombro e piscada. */
  quadro(boneco: THREE.Object3D, id: string, t: number): void;
  /** Cabeça própria no corpo leve (undefined = o rosto genérico). */
  leve(id: string): Promise<LeveDigital | undefined>;
  /** Cores do boneco de blocos (longe da bola). */
  cores(id: string): { pele: string; cabelo: string } | undefined;
}
let atual: ProvedorDigital | null = null;
export const provedorDigital = (): ProvedorDigital | null => atual;
export const definirProvedorDigital = (p: ProvedorDigital | null): void => { atual = p; };
