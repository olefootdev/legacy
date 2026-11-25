/**
 * MOMENTOS 3D — Fase 1B: jogadores com movimento captado (Mixamo, "Soccer Game Pack").
 *
 * O X Bot (um corpo só, 49k triângulos) é pesado demais pra 22 no celular, então
 * há um POOL de `n` corpos animados que vão pros jogadores mais perto da bola;
 * o resto continua com o corpo leve instanciado (atletas3d.ts). A câmera de TV
 * mal distingue os de longe; os de perto — os que fazem o lance — são os animados.
 *
 * Movimento:
 *  - Locomoção em 4 direções (frente, costas, lado esq/dir) misturada pelo vetor
 *    de velocidade NO REFERENCIAL DO CORPO; quem está devagar olha pra bola
 *    (zagueiro recuando de frente pro lance, lateral andando de lado).
 *    Velocidade do clipe = velocidade real ÷ velocidade natural do clipe (o pé não patina).
 *  - Raiz "in place": o deslocamento do quadril (x/z) do clipe é zerado — quem
 *    anda é o coreógrafo. Exceção: o voo do goleiro.
 *  - Quando a bola sai do pé: um quadro depois lê a direção dela → chute (rumo ao
 *    gol), cabeceio (bola alta) ou passe. Chute rumo ao gol → o goleiro voa pro lado da bola.
 *
 * Arquivo: public/partida3d/jogador.glb (1,9 MB) — gerado por scripts/empacotar-mixamo.mts
 * a partir do pack (fora do git). Raiz "in place" e dedos já tirados lá.
 *
 * Uniforme: um shader pinta o corpo por região do corpo em pose de T (camisa,
 * manga, calção, pele, meião, chuteira, cabelo) — sem textura, cores do time.
 *
 * ATLETAS (padrão): no lugar do X Bot, os corpos de jogador de verdade
 * (public/partida3d/atletas/{forte,medio,magro,goleiro}.gltf, scripts/atleta3d/gerar_atleta.py),
 * com os mesmos clipes redirecionados pro esqueleto deles (redirecionar.ts), uniforme
 * completo (uniforme3d.ts: número e nome nas costas), pele/cabelo/barba sorteados pelo id
 * do jogador (sempre o mesmo visual pro mesmo jogador) e ROSTO VIVO (vida.ts). Se os
 * arquivos não carregarem, volta pro X Bot.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as clonarEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import type { CoresDoTime } from './atletas3d';

const C = 105;
const L = 68;
const ESCALA = 0.01 * 1.1; // cm → m, um pouco maior pra ler na TV

import { CLIPES, type Golpe, type Loco } from './clipesMixamo';
import { redirecionarClipeAosPoucos } from './redirecionar';
import { vestirAtleta, apagarAtleta, type Uniforme } from './uniforme3d';
import { RostoVivo, type Emocao } from './vida';
import { animarSemAcumular, bracosDeAtleta, nivelarCabeca, posturaDeAtleta, relaxarMaos } from './postura';
import type { Ficha } from '@/partidaViva/tipos';
// Player Lab: jogador com visual aprovado e vinculado entra em campo com o rosto, o corpo, o cabelo e a pele dele.
import { carregarVinculos, dnaDoJogador } from '@/player-lab/player-dna/vinculos';
import { visualDoDna } from '@/player-lab/player-dna/visual';
import { Escalacao } from '@/player-lab/player-dna/elenco';
import type { PlayerDNA } from '@/player-lab/types/dna';
import { aplicarRosto, podarRosto } from '@/player-lab/face-engine/aplicar';
import { PRESETS_ROSTO } from '@/player-lab/face-engine/presets';
import { TONS_JOHN } from '@/player-lab/player-factory/fabrica';
import { aplicarCorpo } from '@/player-lab/body-engine/corpo';

type TipoCorpo = 'xbot' | 'forte' | 'medio' | 'magro' | 'goleiro';
const TIPOS_ATLETA = ['forte', 'medio', 'magro', 'goleiro'] as const;
/**
 * PADRÃO JOHN (fundador 21/11): a partida usa o corpo comprado convertido (scripts/atleta3d/converter_comprado.py).
 * Os três portes de linha são o mesmo arquivo (o que muda é altura, tom de pele, cabelo e rosto, por jogador);
 * o goleiro é o arquivo com manga longa e luva. `VITE_ATLETA_ANTIGO=1` volta aos corpos gerados.
 */
const PADRAO_JOHN = import.meta.env.VITE_ATLETA_ANTIGO !== '1';
const ARQUIVO_JOHN = { linha: '/partida3d/comprado/jogador01.glb', goleiro: '/partida3d/comprado/jogador01_goleiro.glb' };
/** Tom de pele + cor de cabelo do padrão JOHN, pelo sorteio do jogador (os mesmos tons da fábrica, com os pesos dela). */
const TONS_DA_PARTIDA = TONS_JOHN.flatMap((t) => Array.from({ length: Math.round(t[1] * 2) }, () => t));
/** Atleta em metros; 1,1 = um pouco maior pra ler na TV (como o X Bot). */
const ESCALA_ATLETA = 1.1;
/** O pool: 2 goleiros e o resto revezando os três portes. */
const tipoDoPool = (i: number): TipoCorpo => (i < 2 ? 'goleiro' : (['forte', 'medio', 'magro'] as const)[(i - 2) % 3]!);
/** Porte que combina com a posição (zagueiro forte, volante/meia médio, ponta magro). */
function porteDe(f: Ficha, sorte: number): TipoCorpo {
  const s = f.slot.toLowerCase();
  if (s === 'gol') return 'goleiro';
  if (s.startsWith('zag')) return 'forte';
  if (s.startsWith('vol') || s.startsWith('mc')) return sorte % 3 === 0 ? 'forte' : 'medio';
  if (s.startsWith('pon') || s.startsWith('ala') || s.startsWith('la')) return 'magro';
  return (['forte', 'medio', 'magro'] as const)[sorte % 3]!;
}
const NUMERO_DO_SLOT: [RegExp, number][] = [[/^gol/, 1], [/^lat?d|^ld/, 2], [/^zag1/, 4], [/^zag/, 3], [/^lat?e|^le/, 6], [/^vol/, 5], [/^mc/, 8], [/^mei/, 10], [/^pon?d|^pd/, 7], [/^pon/, 11], [/^ata|^cen/, 9]];
const numeroDe = (slot: string, sorte: number) => NUMERO_DO_SLOT.find(([r]) => r.test(slot.toLowerCase()))?.[1] ?? 12 + (sorte % 10);
const nomeDeCostas = (nome: string) => (nome.trim().split(/\s+/).pop() ?? '').toUpperCase().slice(0, 11);
/** Brasil: brancos, pardos, negros, poucos de origem asiática (a pele vem das texturas + tom). */
const PELES_ATLETA: { pele: string; tom?: string; afro?: boolean }[] = [
  { pele: 'young_caucasian_male' }, { pele: 'young_caucasian_male2' }, { pele: 'young_caucasian_male', tom: '#e0bba1' },
  { pele: 'young_caucasian_male2', tom: '#d2a98c' }, { pele: 'young_caucasian_male', tom: '#c99a7c' },
  { pele: 'young_african_male', afro: true }, { pele: 'young_african_male', afro: true }, { pele: 'young_african_male', tom: '#e9dcd2', afro: true },
  { pele: 'young_asian_male' },
];
const CORES_CABELO = ['#1a130e', '#22180f', '#2a1c12', '#3a2818', '#5a3e26', '#1a130e', '#7a5a38', '#b8925a'];
/**
 * O exportador do Blender dá um esqueleto (skin) por malha: 12 peças = 12 cópias dos mesmos
 * ossos, 12 texturas de osso subindo pra placa a cada quadro, por corpo. No Metal (ANGLE)
 * isso travava 60–240 ms a cada poucos quadros. As peças têm o mesmo repouso (o gerador
 * aplica a transformação), então todas passam a usar o esqueleto da primeira.
 */
export function unificarEsqueleto(raiz: THREE.Object3D): number {
  const malhas: THREE.SkinnedMesh[] = [];
  raiz.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) malhas.push(o as THREE.SkinnedMesh); });
  const base = malhas[0]?.skeleton;
  if (!base) return 0;
  let unidas = 0;
  for (const m of malhas.slice(1)) {
    const sk = m.skeleton;
    if (sk === base) continue;
    const igual = sk.bones.length === base.bones.length
      && sk.bones.every((b, i) => b === base.bones[i])
      && sk.boneInverses.every((inv, i) => inv.equals(base.boneInverses[i]!) || inv.elements.every((v, k) => Math.abs(v - base.boneInverses[i]!.elements[k]!) < 1e-5));
    if (!igual) continue;
    m.bind(base, m.bindMatrix);
    sk.dispose();
    unidas++;
  }
  return unidas;
}

function luminancia(hex: string): number {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

const LOCOS: Loco[] = ['parado', 'frente', 'corrida', 'costas', 'esquerda', 'direita', 'goleiroParado', 'comemora', 'lamenta'];

interface Corpo {
  raiz: THREE.Group;
  /** O boneco clonado (filho da raiz). */
  boneco: THREE.Object3D;
  tipo: TipoCorpo;
  /** O dono atual tem medidas de corpo do Player Lab aplicadas (o próximo dono precisa desfazer)? */
  comCorpo?: boolean;
  /** Clipes deste porte (os do X Bot, ou redirecionados pro atleta). */
  clipes: Record<Loco | Golpe, THREE.AnimationClip>;
  malhas: THREE.Mesh[];
  /** Roupa já costurada por jogador (materiais + o corte visível), pra trocar sem recompilar. */
  vestidos: Map<string, { mats: THREE.Material | THREE.Material[]; vis: boolean }[]>;
  rosto: RostoVivo | null;
  luz: number;
  mixer: THREE.AnimationMixer;
  loco: Record<Loco, THREE.AnimationAction>;
  golpe: THREE.AnimationAction | null;
  golpeAte: number;
  tempo: number;
  mats: THREE.MeshStandardMaterial[];
  dono: string | null;
}

interface Estado { ang: number; lado: 'home' | 'away'; goleiro: boolean; sorte: number }

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const PELES = ['#f1c9a8', '#e2b08a', '#c98d66', '#a06c48', '#7a4f33', '#4f3322'];
const CABELOS = ['#16110d', '#22170f', '#3d2717', '#6b4a2c', '#b8925a', '#0b0b0b'];

/** Pinta por região do corpo em pose de T (cm do X Bot: quadril 104, joelho 53, tornozelo 9, ombro x 15, cotovelo x 43). */
function materialDeUniforme(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68, metalness: 0 });
  const u = {
    uCamisa: { value: new THREE.Color() },
    uCalcao: { value: new THREE.Color() },
    uMeiao: { value: new THREE.Color() },
    uPele: { value: new THREE.Color() },
    uCabelo: { value: new THREE.Color() },
    uChuteira: { value: new THREE.Color(0x141414) },
    uLuz: { value: 1 },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vBind;
uniform vec3 uCamisa, uCalcao, uMeiao, uPele, uCabelo, uChuteira;
uniform float uLuz;
vec3 regiao(vec3 p) {
  float ax = abs(p.x);
  if (p.y > 149.0) return (p.y > 171.0 || (p.y > 163.0 && p.z < -5.0)) ? uCabelo : uPele;
  if (ax > 13.0 && p.y > 126.0) return ax < 31.0 ? uCamisa : uPele;
  if (p.y > 99.0) return uCamisa;
  if (p.y > 71.0) return uCalcao;
  if (p.y > 52.0) return uPele;
  if (p.y > 11.0) return uMeiao;
  return uChuteira;
}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= regiao(vBind) * uLuz;');
  };
  return m;
}

export class Mixamo3D {
  pronto = false;
  private corpos: Corpo[] = [];
  private clipes = {} as Record<Loco | Golpe, THREE.AnimationClip>;
  private estados = new Map<string, Estado>();
  /** Padrão JOHN: quem não tem atleta próprio no Player Lab é uma pessoa do ELENCO fixo (a mesma até o fim da partida). */
  private escalacao = new Escalacao();
  private dnaDe(id: string, e: Estado): PlayerDNA | undefined {
    return dnaDoJogador(id) ?? (PADRAO_JOHN && !id.startsWith('__') ? this.escalacao.dna(id, e.lado, e.goleiro, e.sorte) : undefined);
  }
  private donoAntes: { id: string; lado: 'home' | 'away'; x: number; z: number; h: number } | null = null;
  private soltura: { id: string; lado: 'home' | 'away'; x: number; z: number; h: number; espera: number } | null = null;
  /** Há jogador com visual do Player Lab (os corpos guardaram os morphs de rosto)? */
  private comRosto = false;
  /** Quem está com corpo animado agora (o palco esconde o corpo leve deles). */
  readonly animados = new Set<string>();

  /** `atletas`: corpos de jogador de verdade (false = X Bot pintado). */
  constructor(private scene: THREE.Scene, private cores: { home: CoresDoTime; away: CoresDoTime }, private n = 10, private atletas = true) {}

  /** Porte de cada corpo do pool (pra conferência/medida). */
  get portes(): TipoCorpo[] { return this.corpos.map((c) => c.tipo); }

  /** Um arquivo só: boneco + clipes já limpos (scripts/empacotar-mixamo.mts). Depois, os atletas. */
  async carregar(url = '/partida3d/jogador.glb', pastaAtletas = '/partida3d/atletas/'): Promise<void> {
    const loader = new GLTFLoader();
    const tc = performance.now();
    const marca = (o: string) => { if (import.meta.env.DEV) console.info(`[mixamo3d] carga: ${o} aos ${Math.round(performance.now() - tc)} ms`); };
    const gltf = await loader.loadAsync(url);
    marca('boneco-base lido');
    const modelo = gltf.scene;
    for (const k of Object.keys(CLIPES) as (Loco | Golpe)[]) {
      const clip = gltf.animations.find((a) => a.name === k);
      if (!clip) throw new Error(`clipe ${k} faltando em ${url}`);
      this.clipes[k] = clip;
    }
    // Atletas: um arquivo por porte; os clipes do X Bot redirecionados uma vez por porte.
    const modelos = new Map<TipoCorpo, { cena: THREE.Object3D; clipes: Record<Loco | Golpe, THREE.AnimationClip> }>();
    if (this.atletas) {
      try {
        const [vinculados, ...arqs] = await Promise.all([carregarVinculos(), ...(PADRAO_JOHN
          ? [loader.loadAsync(ARQUIVO_JOHN.linha), loader.loadAsync(ARQUIVO_JOHN.goleiro)]
          : TIPOS_ATLETA.map((t) => loader.loadAsync(`${pastaAtletas}${t}.gltf`)))]);
        // Ninguém com visual do Player Lab nesta máquina: os morphs de rosto saem da geometria (não ocupam a placa).
        // No padrão JOHN ficam: é a estrutura do rosto que separa um jogador do outro (uma cabeça só, 2 mil pontos).
        marca('atletas lidos');
        if (!vinculados && !PADRAO_JOHN) for (const a of arqs) podarRosto(a.scene);
        this.comRosto = PADRAO_JOHN || vinculados > 0;
        const t0 = performance.now();
        let pior = 0;
        const feitos = new Map<THREE.Object3D, Record<Loco | Golpe, THREE.AnimationClip>>();
        for (const [i, t] of TIPOS_ATLETA.entries()) {
          const cena = PADRAO_JOHN ? arqs[t === 'goleiro' ? 1 : 0]!.scene : arqs[i]!.scene;
          const ja = feitos.get(cena);
          if (ja) { modelos.set(t, { cena, clipes: ja }); continue; }   // os três portes de linha dividem o arquivo e os clipes
          const clipes = {} as Record<Loco | Golpe, THREE.AnimationClip>;
          // Um clipe por vez, devolvendo o quadro: redirecionar tudo de uma vez travava a partida 2D ~1 s.
          for (const k of Object.keys(CLIPES) as (Loco | Golpe)[]) {
            const ti = performance.now();
            clipes[k] = await redirecionarClipeAosPoucos(this.clipes[k], modelo, cena);
            pior = Math.max(pior, performance.now() - ti);
          }
          modelos.set(t, { cena, clipes });
          feitos.set(cena, clipes);
        }
        if (import.meta.env.DEV) console.info(`[mixamo3d] clipes redirecionados: ${Math.round(performance.now() - t0)} ms no total, clipe mais longo ${Math.round(pior)} ms (fatiado)`);
      } catch (e) {
        console.warn('[mixamo3d] atletas não carregaram — segue com o X Bot', e);
        modelos.clear();
      }
    }
    marca('clipes redirecionados');
    for (let i = 0; i < this.n; i++) {
      const tipo: TipoCorpo = modelos.size ? tipoDoPool(i) : 'xbot';
      const fonte = modelos.get(tipo);
      const raiz = new THREE.Group();
      const boneco = clonarEsqueleto(fonte ? fonte.cena : modelo) as THREE.Group;
      unificarEsqueleto(boneco);
      boneco.scale.setScalar(fonte ? ESCALA_ATLETA : ESCALA);
      const mats: THREE.MeshStandardMaterial[] = [];
      const malhas: THREE.Mesh[] = [];
      boneco.traverse((o) => {
        const sm = o as THREE.SkinnedMesh;
        if (!(sm as THREE.Mesh).isMesh) return;
        sm.frustumCulled = false;
        malhas.push(sm);
        if (fonte || !sm.isSkinnedMesh) return;
        const m = materialDeUniforme();
        sm.material = m;
        mats.push(m);
      });
      raiz.add(boneco);
      raiz.visible = false;
      this.scene.add(raiz);
      const clipes = fonte ? fonte.clipes : this.clipes;
      const mixer = new THREE.AnimationMixer(boneco);
      const loco = {} as Record<Loco, THREE.AnimationAction>;
      for (const k of LOCOS) {
        const a = mixer.clipAction(clipes[k]);
        a.setEffectiveWeight(0);
        a.play();
        // Cada corpo começa os laços num ponto diferente (comemoração não sai em coro).
        a.time = ((i * 0.37) % 1) * clipes[k].duration;
        loco[k] = a;
      }
      const rosto = fonte ? new RostoVivo(boneco, (i * 0.37) % 1) : null;
      this.corpos.push({ raiz, boneco, tipo, clipes, malhas, vestidos: new Map(), rosto, luz: 1, mixer, loco, golpe: null, golpeAte: 0, tempo: 0, mats, dono: null });
    }
    marca('corpos clonados');
    this.pronto = true;
  }

  /**
   * Veste cada corpo uma vez (casa e fora) e deixa visível no meio do campo: o palco compila
   * os shaders e DESENHA uma vez com a camada ainda escondida. Compilar só não basta — a placa
   * (Metal/ANGLE) monta o estado de cada material no primeiro desenho; sem isso a entrada do 3D
   * engasgava ~3 s (quadros de 60–220 ms).
   * Devolve a função que esconde tudo de novo.
   */
  preaquecer(): { corpos: THREE.Object3D[]; esconder: () => void } {
    // TODOS os corpos: cada clone paga o próprio primeiro desenho (aquecer só um por porte deixou
    // ~1 s de trava na entrada do lance). Peles variadas, pra todas as texturas subirem.
    const SORTE_DA_PELE = [0, 5, 8, 1, 2, 6, 3, 7, 4, 0];
    const aquecer = this.corpos.filter((c) => c.tipo !== 'xbot');
    aquecer.forEach((c, i) => {
      const lado = i % 2 ? 'away' : 'home';
      const f: Ficha = { id: `__aquece${i}`, nome: 'Aquece', iniciais: 'AQ', lado, slot: c.tipo === 'goleiro' ? 'gol' : 'mc1', rosto: null, fadiga: 0, velocidade: 60 };
      // sorte = i: cada corpo com uma pele diferente (as texturas sobem pra placa agora).
      vestirAtleta(c.boneco, this.uniformeDe(f, { ang: 0, lado, goleiro: c.tipo === 'goleiro', sorte: SORTE_DA_PELE[i] ?? i }));
      // Todos os cortes à mostra: a textura de cada um sobe junto.
      for (const m of c.malhas) m.visible = true;
      c.raiz.position.set((i - this.corpos.length / 2) * 1.5, 0, 0);
      c.raiz.visible = true;
    });
    return {
      corpos: aquecer.map((c) => c.raiz),
      esconder: () => { for (const c of this.corpos) if (!c.dono) c.raiz.visible = false; },
    };
  }

  /** O uniforme do time + o visual do jogador (sorteado pelo id: sempre o mesmo). */
  private uniformeDe(f: Ficha, e: Estado): Uniforme {
    const t = this.cores[e.lado];
    const s = e.sorte;
    const p = PELES_ATLETA[s % PELES_ATLETA.length]!;
    const r = (s >>> 5) % 10;
    const cabelo = p.afro ? (['afro01', 'short02', 'short02', 'careca', 'afro01'] as const)[r % 5]! : (['short01', 'short02', 'short04', 'short01', 'short04', 'careca'] as const)[r % 6]!;
    const corCabelo = p.afro ? '#120d0a' : CORES_CABELO[(s >>> 9) % CORES_CABELO.length]!;
    const barba = (s >>> 12) % 4 === 0 ? 0 : 0.35 + ((s >>> 14) % 5) * 0.12;
    const estiloBarba = (['rala', 'rala', 'cheia', 'cavanhaque'] as const)[(s >>> 17) % 4]!;
    const visual: Partial<Uniforme> = { pele: p.pele, tomPele: p.tom, cabelo, corCabelo, barba, estiloBarba, numero: numeroDe(f.slot, s), nome: nomeDeCostas(f.nome) };
    if (PADRAO_JOHN) {
      const tj = TONS_DA_PARTIDA[(s >>> 3) % TONS_DA_PARTIDA.length]!;
      visual.tomPele = tj[0];
      visual.corCabelo = tj[2][(s >>> 9) % tj[2].length]!;
    }
    // Visual do Player Lab (aprovado e vinculado a este jogador): a pessoa é a do DNA; o uniforme segue o do time.
    const dna = this.dnaDe(f.id, e);
    if (dna) Object.assign(visual, visualDoDna(dna));
    if (e.goleiro) {
      const g = e.lado === 'home' ? '#f2c230' : '#3fbf6a';
      return { camisa: g, camisa2: g, calcao: '#1b1b1b', calcao2: g, meiao: g, listrasMeiao: ['#1b1b1b', '#1b1b1b'], detalhe: '#1b1b1b', contorno: '#f4f1ea', luva: '#f2f2f2', chuteira: '#1b1b1b', chuteira2: g, ...visual };
    }
    const claro = luminancia(t.camisa) > 0.6;
    const det = claro ? (luminancia(t.calcao) < 0.5 ? t.calcao : '#1a1d24') : '#f4f1ea';
    return {
      camisa: t.camisa, camisa2: t.camisa, padrao: 'liso', calcao: t.calcao, calcao2: t.camisa, meiao: t.camisa, listrasMeiao: [t.calcao, t.calcao],
      detalhe: det, contorno: claro ? '#f4f1ea' : '#1a1d24', chuteira: (s >>> 20) % 2 ? '#f4f4f2' : '#16181d', chuteira2: det, ...visual,
    };
  }

  private estado(id: string, lado: 'home' | 'away', goleiro: boolean): Estado {
    let e = this.estados.get(id);
    if (!e) { e = { ang: lado === 'home' ? Math.PI / 2 : -Math.PI / 2, lado, goleiro, sorte: hash(id) }; this.estados.set(id, e); }
    return e;
  }

  private vestir(c: Corpo, f: Ficha, e: Estado, apagado: boolean): void {
    const id = f.id;
    if (c.tipo !== 'xbot') {
      const ja = c.vestidos.get(id);
      if (ja) c.malhas.forEach((m, i) => { m.material = ja[i]!.mats; m.visible = ja[i]!.vis; });
      else {
        vestirAtleta(c.boneco, this.uniformeDe(f, e));
        c.vestidos.set(id, c.malhas.map((m) => ({ mats: m.material, vis: m.visible })));
      }
      // Rosto e corpo do DNA (ou de volta ao porte como veio, pro próximo dono do corpo).
      const dna = this.dnaDe(id, e);
      // sem DNA no padrão JOHN: um preset de rosto pelo sorteio do jogador (sempre o mesmo) e a altura dele
      if (this.comRosto) aplicarRosto(c.boneco, dna?.face.morphs ?? (PADRAO_JOHN ? PRESETS_ROSTO[(e.sorte >>> 7) % PRESETS_ROSTO.length]!.morphs : {}));
      if (dna || c.comCorpo) { aplicarCorpo(c.boneco, dna?.body ?? null, ESCALA_ATLETA); c.comCorpo = !!dna; }
      if (PADRAO_JOHN && !dna) c.boneco.scale.setScalar(ESCALA_ATLETA * (0.955 + ((e.sorte >>> 22) % 11) * 0.009 + (e.goleiro ? 0.04 : 0)));
      c.luz = -1;
      this.luzDoAtleta(c, apagado);
      c.dono = id;
      return;
    }
    const t = this.cores[e.lado];
    const camisa = e.goleiro ? (e.lado === 'home' ? '#f2c230' : '#3fbf6a') : t.camisa;
    const pele = PELES[e.sorte % PELES.length]!;
    const careca = e.sorte % 9 === 0;
    for (const m of c.mats) {
      const u = m.userData.u;
      u.uCamisa.value.set(camisa);
      u.uCalcao.value.set(e.goleiro ? '#1b1b1b' : t.calcao);
      u.uMeiao.value.set(camisa);
      u.uPele.value.set(pele);
      u.uCabelo.value.set(careca ? pele : CABELOS[(e.sorte >>> 4) % CABELOS.length]!);
      u.uLuz.value = apagado ? 0.38 : 1;
    }
    c.dono = id;
  }

  private luzDoAtleta(c: Corpo, apagado: boolean): void {
    const f = apagado ? 0.38 : 1;
    if (c.luz === f) return;
    apagarAtleta(c.boneco, f);
    c.luz = f;
  }

  /** Corpo livre pro jogador: o do porte dele; senão qualquer livre (goleiro só com goleiro, se der). */
  private corpoLivre(f: Ficha, e: Estado): Corpo | undefined {
    const livres = this.corpos.filter((c) => !c.dono);
    if (!livres.length) return undefined;
    if (livres[0]!.tipo === 'xbot') return livres[0];
    const doDna = this.dnaDe(f.id, e)?.body.base;
    // os portes do padrão JOHN no DNA caem no corpo de linha ou no de goleiro
    const quer: TipoCorpo = doDna === 'comprado' ? porteDe(f, e.sorte) : doDna === 'comprado_gol' ? 'goleiro' : doDna ?? porteDe(f, e.sorte);
    // Goleiro só veste corpo de goleiro (manga longa, luva) e linha nunca veste o de goleiro.
    return livres.find((c) => c.tipo === quer) ?? (quer === 'goleiro' ? undefined : livres.find((c) => c.tipo !== 'goleiro'));
  }

  private golpe(c: Corpo, g: Golpe): void {
    const clip = c.clipes[g];
    if (c.golpe) c.golpe.fadeOut(0.08);
    const a = c.mixer.clipAction(clip);
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.time = CLIPES[g].contato ?? 0;
    a.setEffectiveWeight(1);
    a.fadeIn(0.06);
    a.play();
    c.golpe = a;
    c.golpeAte = c.tempo + (clip.duration - a.time);
  }

  /**
   * `foco`: pra onde a câmera olha (mundo, centro do campo na origem) e quem ela destaca —
   * o corpo animado vai pra quem está NA TELA, não só pra quem está perto da bola.
   */
  atualizar(q: QuadroDoPalco, dt: number, foco?: { id: string | null; x: number; z: number }): void {
    if (!this.pronto) return;
    const bola = q.bola;

    // 1) Quem recebe corpo animado: os n mais perto do que a câmera mostra (com folga pra não trocar à toa).
    // O destacado e o dono da bola vêm primeiro.
    const fx = foco ? foco.x + C / 2 : bola.x, fz = foco ? foco.z + L / 2 : bola.z;
    const dist = q.jogadores.map((j) => ({
      j,
      d: j.f.id === foco?.id || j.f.id === q.dono?.id ? -1 : Math.min(Math.hypot(j.x - fx, j.z - fz), Math.hypot(j.x - bola.x, j.z - bola.z) + 4),
    })).sort((a, b) => a.d - b.d);
    const rank = new Map(dist.map((v, i) => [v.j.f.id, i]));
    for (const c of this.corpos) {
      if (c.dono && (rank.get(c.dono) ?? 99) >= this.n + 3) { c.dono = null; c.raiz.visible = false; }
    }
    const comCorpo = new Set(this.corpos.map((c) => c.dono).filter(Boolean) as string[]);
    for (const { j, d } of dist.slice(0, this.n + 2)) {
      if (comCorpo.has(j.f.id)) continue;
      const e = this.estado(j.f.id, j.f.lado, j.f.slot === 'gol');
      let livre = this.corpoLivre(j.f, e);
      if (!livre && d < 0) {
        // O destacado nunca fica com o corpo leve: toma o corpo de quem está mais longe do foco.
        const cabe = (c: Corpo) => c.tipo === 'xbot' || (c.tipo === 'goleiro') === e.goleiro;
        const vitima = this.corpos.filter((c) => c.dono && cabe(c)).sort((a, b) => (rank.get(b.dono!) ?? 99) - (rank.get(a.dono!) ?? 99))[0];
        if (vitima) { comCorpo.delete(vitima.dono!); vitima.dono = null; vitima.raiz.visible = false; livre = this.corpoLivre(j.f, e); }
      }
      if (!livre) continue;
      livre.golpe?.stop(); livre.golpe = null;
      this.vestir(livre, j.f, e, j.apagado);
      comCorpo.add(j.f.id);
    }

    // 2) A bola saiu do pé de alguém? Um quadro depois, a direção dela diz o que foi.
    const donoAgora = q.dono ? q.jogadores.find((j) => j.f.id === q.dono!.id) : null;
    if (this.donoAntes && this.donoAntes.id !== donoAgora?.f.id) this.soltura = { ...this.donoAntes, espera: 0 };
    this.donoAntes = donoAgora ? { id: donoAgora.f.id, lado: donoAgora.f.lado, x: bola.x, z: bola.z, h: bola.h } : null;
    let gatilho: { id: string; g: Golpe } | null = null;
    let goleiroVoa: { lado: 'home' | 'away'; zAlvo: number; xAlvo: number } | null = null;
    if (this.soltura) {
      const s = this.soltura;
      const dx = bola.x - s.x, dz = bola.z - s.z;
      if (Math.hypot(dx, dz) > 0.15 || ++s.espera > 4) {
        const gx = s.lado === 'home' ? C : 0;
        const rumo = (gx - s.x) * dx > 0;
        const zNoGol = Math.abs(dx) > 0.01 ? s.z + (dz * (gx - s.x)) / dx : s.z;
        const chute = rumo && Math.abs(gx - s.x) < 34 && Math.abs(zNoGol - L / 2) < 6;
        const g: Golpe = s.h > 1.1 ? 'cabeceio' : chute ? 'chute' : 'passe';
        gatilho = { id: s.id, g };
        if (chute) goleiroVoa = { lado: s.lado === 'home' ? 'away' : 'home', zAlvo: zNoGol, xAlvo: gx };
        this.soltura = null;
      }
    }

    // 3) Cada corpo: orientação, mistura de locomoção, golpes.
    for (const c of this.corpos) {
      if (!c.dono) continue;
      const j = q.jogadores.find((p) => p.f.id === c.dono);
      if (!j) { c.dono = null; c.raiz.visible = false; continue; }
      const e = this.estado(j.f.id, j.f.lado, j.f.slot === 'gol');
      const u = c.mats[0]?.userData.u;
      if (u && (u.uLuz.value < 1) !== j.apagado) for (const m of c.mats) m.userData.u.uLuz.value = j.apagado ? 0.38 : 1;
      if (c.tipo !== 'xbot') this.luzDoAtleta(c, j.apagado);
      c.tempo += dt;
      const vel = Math.hypot(j.vx, j.vz);
      const comBola = q.dono?.id === j.f.id;
      // Rápido ou com a bola: olha pra onde corre. Devagar: olha pra bola.
      let alvo = e.ang;
      if (comBola || vel > 3.4) { if (vel > 0.3) alvo = Math.atan2(j.vx, j.vz); }
      else if (Math.hypot(bola.x - j.x, bola.z - j.z) > 0.8) alvo = Math.atan2(bola.x - j.x, bola.z - j.z);
      let d = alvo - e.ang;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      e.ang += d * Math.min(1, dt * 7);

      if (gatilho && gatilho.id === j.f.id) this.golpe(c, gatilho.g);
      if (goleiroVoa && e.goleiro && e.lado === goleiroVoa.lado) {
        // Voo pro lado da bola, no referencial do goleiro (+X do corpo = esquerda dele).
        const lx = (goleiroVoa.xAlvo - j.x) * Math.cos(e.ang) - (goleiroVoa.zAlvo - j.z) * Math.sin(e.ang);
        this.golpe(c, Math.abs(goleiroVoa.zAlvo - j.z) < 1.2 ? 'pega' : lx > 0 ? 'defesaEsq' : 'defesaDir');
      }
      if (c.golpe && c.tempo > c.golpeAte - 0.15) { c.golpe.fadeOut(0.15); c.golpe = null; }

      // Mistura de locomoção no referencial do corpo.
      const fx = Math.sin(e.ang), fz = Math.cos(e.ang);
      const frente = j.vx * fx + j.vz * fz;
      const esquerda = j.vx * fz - j.vz * fx;
      const mov = Math.min(1, vel / 0.9);
      const soma = Math.abs(frente) + Math.abs(esquerda) || 1;
      // Parado: postura normal, de goleiro, ou — com gol em festa — comemora (time do autor) / lamenta (o outro).
      const quieto = 1 - mov;
      const festa = q.festa ?? null;
      const humor: Loco = festa ? (festa.lado === e.lado ? 'comemora' : 'lamenta') : e.goleiro ? 'goleiroParado' : 'parado';
      // Para a frente: trote até ~3,6 m/s, arrancada a partir de ~5,4 m/s.
      const sprint = THREE.MathUtils.smoothstep(vel, 3.6, 5.4);
      const praFrente = (mov * Math.max(0, frente)) / soma;
      const w: Record<Loco, number> = {
        parado: humor === 'parado' ? quieto : 0,
        goleiroParado: humor === 'goleiroParado' ? quieto : 0,
        comemora: humor === 'comemora' ? quieto : 0,
        lamenta: humor === 'lamenta' ? quieto : 0,
        corrida: praFrente * sprint,
        frente: praFrente * (1 - sprint),
        costas: (mov * Math.max(0, -frente)) / soma,
        esquerda: (mov * Math.max(0, esquerda)) / soma,
        direita: (mov * Math.max(0, -esquerda)) / soma,
      };
      const emGolpe = c.golpe ? 1 - Math.min(1, Math.max(0, (c.tempo - (c.golpeAte - 0.15)) / 0.15)) : 0;
      for (const k of LOCOS) {
        const a = c.loco[k];
        a.setEffectiveWeight(w[k] * (1 - emGolpe));
        const v = CLIPES[k].v;
        if (v) a.setEffectiveTimeScale(THREE.MathUtils.clamp(vel / v, 0.55, 2.6));
      }
      animarSemAcumular(c.boneco, c.mixer, dt);   // (nunca mixer.update direto: ver postura.ts)
      c.raiz.position.set(j.x - C / 2, 0, j.z - L / 2);
      c.raiz.rotation.y = e.ang;
      c.raiz.visible = true;
      relaxarMaos(c.boneco);
      if (c.rosto) {
        // Rosto: grita no gol do time, abaixa a cabeça no do rival, força na arrancada, foco no resto.
        const em: Emocao = humor === 'comemora' ? 'grito' : humor === 'lamenta' ? 'triste' : vel > 3.6 || c.golpe ? 'esforco' : 'foco';
        c.rosto.emocao = em;
        c.rosto.atualizar(dt);
        // O "offensive idle" olha pro chão: parado, a cabeça sobe pro lance.
        if (w.parado > 0.5 && !c.golpe) { posturaDeAtleta(c.boneco, w.parado); bracosDeAtleta(c.boneco, 0.9 * w.parado); nivelarCabeca(c.boneco, 0.06, w.parado); }
      }
    }

    this.animados.clear();
    for (const c of this.corpos) if (c.dono) this.animados.add(c.dono);
  }
}
