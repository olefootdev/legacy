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
import type { QuadroDoPalco, TipoDeGesto } from '@/partidaViva/coreografo';
import { corpoNoChute, difAng, rumoQuerido, virarCorpo } from '@/partidaViva/corpo';
import { CHUTE_FORTE_2D } from '@/partidaViva/forca';
import type { CoresDoTime } from './atletas3d';

const C = 105;
const L = 68;
const ESCALA = 0.01 * 1.1; // cm → m, um pouco maior pra ler na TV

import { CLIPES, TROCA_EPIC, type Golpe, type Loco } from './clipesMixamo';
import { espelharClipe } from './espelhar';
import { foraDoPano, novoNoGol, posicaoSolida, type NoGol } from './palcoSolido';
import { bracosFora, claviculaNoLimite, colunaNoLimite, ombroNoLimite, joelhoLongeDaOutra, joelhosPraFrente, pernasSeparadas, pisoDoCorpo, pisoDosPes, recuarDaBola, tornozeloNoLimite } from './semAtravessar';
import { aplicarJeito, jeitoDe, type Jeito } from './jeito';
import { cabecaNaCurva, curvaDaFinta, equilibrar, olharPorCimaDoOmbro, ombrosDaFinta, proteger, virarPe, type FaceDoPe } from './gestosProprios';
import { redirecionarClipeAosPoucos } from './redirecionar';
import { vestirAtleta, apagarAtleta, type Uniforme } from './uniforme3d';
import { CorpoLeve3D } from './corpoLeve3d';
import { RostoVivo, type Emocao } from './vida';
import { deitarCorpo, respirar, animarSemAcumular, bracosDeAtleta, ikPerna, inclinarDeLado, inclinarTronco, maoNoPeito, vivoNaFila, nivelarCabeca, olharPara, pesJuntos, posturaDeAtleta, relaxarMaos, type Olhar } from './postura';
import type { Ficha } from '@/partidaViva/tipos';
// Player Lab: jogador com visual aprovado e vinculado entra em campo com o rosto, o corpo, o cabelo e a pele dele.
import { carregarVinculos, dnaDoJogador } from '@/player-lab/player-dna/vinculos';
import { visualDoDna } from '@/player-lab/player-dna/visual';
import { Escalacao } from '@/player-lab/player-dna/elenco';
import type { PlayerDNA } from '@/player-lab/types/dna';
import { aplicarRosto, podarRosto } from '@/player-lab/face-engine/aplicar';
import { PRESETS_ROSTO } from '@/player-lab/face-engine/presets';
import { ARQUIVO_CORPO, SOLA } from '@/player-lab/character/corpoBase';
import { TONS_JOHN } from '@/player-lab/player-factory/fabrica';
// Rosto digital (piloto): sem provedor ligado, nada muda.
import { provedorDigital } from '@/player-lab/digital/registro';
import { MODELOS_CHUTEIRA, corpoLigado, detalheDoCorpo, poseDoCorpo, torcerAntebraco } from './corpoAtleta';
import { aplicarCorpo } from '@/player-lab/body-engine/corpo';

type TipoCorpo = 'xbot' | 'forte' | 'medio' | 'magro' | 'goleiro';
const TIPOS_ATLETA = ['forte', 'medio', 'magro', 'goleiro'] as const;
/**
 * PADRÃO JOHN (fundador 21/11): a partida usa o corpo comprado convertido (scripts/atleta3d/converter_comprado.py).
 * Os três portes de linha são o mesmo arquivo (o que muda é altura, tom de pele, cabelo e rosto, por jogador);
 * o goleiro é o arquivo com manga longa e luva. (Os corpos gerados por porte foram apagados em 05/12.)
 */
const PADRAO_JOHN = true;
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

const LOCOS: Loco[] = ['parado', 'frente', 'corrida', 'costas', 'esquerda', 'direita', 'goleiroParado', 'comemora', 'lamenta', 'goleiroOrganiza', 'sprint', 'conduz', 'comemora2', 'comemora3', 'comemora4', 'trote',
  'gkLadoE', 'gkLadoD', 'pedeBola', 'aponta', 'reclama', 'aplaude', 'frustra', 'torcida', 'frenteE', 'frenteD', 'costasE', 'costasD', 'andar',
  'andarFE', 'andarFD', 'andarC', 'andarCE', 'andarCD', 'andarE', 'andarD', 'corre', 'correFE', 'correFD', 'correC', 'correCE', 'correCD', 'correE', 'correD', 'dispara', 'disparaFE', 'disparaFD', 'conduzG', 'passo', 'passoC', 'comemora5', 'comemora6', 'ofegante', 'reclama2'];
/** GASP: as 8 direções (F, FE, E, CE, C, CD, D, FD — a ordem do `oito`) andando e correndo; a disparada só pra frente e nas diagonais da frente. */
const GASP_ANDA: Loco[] = ['andar', 'andarFE', 'andarE', 'andarCE', 'andarC', 'andarCD', 'andarD', 'andarFD'];
const GASP_CORRE: Loco[] = ['corre', 'correFE', 'correE', 'correCE', 'correC', 'correCD', 'correD', 'correFD'];
const GASP_DISPARA: (Loco | null)[] = ['dispara', 'disparaFE', null, null, null, null, null, 'disparaFD'];
/** A família GASP (tudo que vem da Epic): uma fase de passada só pra ela. */
const CORRIDA_GASP = new Set<Loco>([...GASP_ANDA, ...GASP_CORRE, 'dispara', 'disparaFE', 'disparaFD', 'conduzG']);
/** O que a mistura antiga do Mixamo usa pra se mover (no modo GASP fica tudo zerado). */
/** Trava do pé a mais disso (m) do pé do clipe é de outro lugar (o corpo foi reposto): esquece. */
const TRAVA_LONGE = 1;
/** A bola presa pelo goleiro: o centro dela à frente do tronco (m) — o peito tem ~12 cm até a frente, a bola 11 de raio. */
const BOLA_NA_FRENTE = 0.24, RAIO_BOLA_M = 0.11;
const MIXAMO_MOVE: Loco[] = ['frente', 'corrida', 'costas', 'esquerda', 'direita', 'trote', 'sprint', 'frenteE', 'frenteD', 'costasE', 'costasD', 'passo', 'passoC'];
/** Golpe opcional que não veio no pacote → o que toca no lugar. */
const SUBSTITUTO: Partial<Record<Golpe, Golpe>> = { cabeceioAlto: 'cabeceio', levanta2: 'levanta', lancamento: 'passe', passe2: 'passe', dominio2: 'dominio', bicicleta: 'cabeceioAlto', gkPegaAlto: 'pega', gkBloqueio: 'pega', gkErra: 'defesaEsq', gkScoop: 'pega', pega2: 'pega', gkBloqueioE: 'gkBloqueio', gkBloqueioD: 'gkBloqueio', coxa2: 'coxa' };
const COMEMORACOES: Loco[] = ['comemora', 'comemora2', 'comemora3', 'comemora4', 'torcida', 'comemora5', 'comemora6'];
/** Rodada 3 (29/11): o COMPORTAMENTO — gestos que dão vida a quem não está com a bola (corpo inteiro parado, tronco correndo). */
type Gesto = 'pedeBola' | 'aponta' | 'reclama' | 'aplaude' | 'frustra';
const GESTOS: Gesto[] = ['pedeBola', 'aponta', 'reclama', 'aplaude', 'frustra'];
/**
 * VIRADAS (§8 do PDF): giro no lugar (90°/180°), virada correndo (180°), corte correndo (~36°) e a frenagem. O clipe gira
 * o quadril; a raiz desenhada desconta esse giro, então o corpo vira COM os passos do clipe (o pé não patina) e acaba
 * de frente pro rumo que o jogo quer. `d` = giro do quadril no clipe (rad, medido no carregamento).
 */
const VIRADAS = new Set<Golpe>(['giro90', 'giro90E', 'giro180', 'giro180E', 'virada180', 'virada180E', 'viradaCorrendo', 'viradaCorrendoE', 'freia']);
/** Depois de uma virada, quanto esperar até a próxima (s). */
/** Rodada 4: o máximo que o quadril desce pra perna alcançar (m). */
const QUEDA_MAX = 0.06;
/** Rodada 4: os gestos do goleiro em que a mão vai na bola. */
const MAOS_DO_GOLEIRO = new Set<Golpe>(['pega', 'gkPegaAlto', 'gkBloqueio', 'defesaEsq', 'defesaDir', 'gkScoop', 'pega2', 'gkBloqueioE', 'gkBloqueioD']);   // (o gkErra não: a defesa que não chega)
const VIRADA_PAUSA = 0.35;
/** MOVIMENTO 2 · etapas 5 e 6: quanto duram a finta de corpo e a olhada por cima do ombro (s). */
const FINTA_S = 0.62, ESPIA_S = 0.75;
/** MOVIMENTO 2 · etapa 2: o máximo que o corpo deita na curva (rad, ~18°). */
const DEITA_MAX = 0.28;
/** … e a aceleração que ainda não deita ninguém (m/s²): a curva larga de todo instante passa reta. */
const folgado = (a: number) => Math.sign(a) * Math.max(0, Math.abs(a) - 1.5);
/** Clipes que também tocam SÓ NO TRONCO por cima da corrida (Fase D: meio corpo). */
type Tronco = 'comemora' | 'lamenta' | 'goleiroOrganiza' | Gesto;
const TRONCOS: Tronco[] = ['comemora', 'lamenta', 'goleiroOrganiza', ...GESTOS];
/**
 * MEIO CORPO. O three não tem máscara de camada: o clipe de tronco é uma cópia só com as trilhas da coluna
 * alta, pescoço, cabeça, ombros e braços. Tocado junto da locomoção, as pernas ficam só com a corrida e o
 * tronco vira a média ponderada dos dois — quem marcou corre pra bandeira com os braços pra cima.
 */
const OSSO_DO_TRONCO = /(Spine1|Spine2|Neck|Head|Shoulder|Arm|Hand)[^.]*\.(quaternion)$/;
const troncoCache = new WeakMap<THREE.AnimationClip, THREE.AnimationClip>();
function soTronco(clip: THREE.AnimationClip): THREE.AnimationClip {
  let t = troncoCache.get(clip);
  if (!t) {
    t = new THREE.AnimationClip(`${clip.name}_tronco`, clip.duration, clip.tracks.filter((k) => OSSO_DO_TRONCO.test(k.name) && !/(Leg|Foot|Toe)/.test(k.name)));
    troncoCache.set(clip, t);
  }
  return t;
}
/** Peso que dá a fração `f` do tronco ao clipe de cima (a locomoção soma 1). */
const pesoDaFracao = (f: number) => (f >= 0.95 ? 19 : f / (1 - f));
/** Gesto do coreógrafo → clipe (o desarme e a falta variam pelo sorteio do jogador). */
const CLIPE_DO_GESTO: Record<Exclude<TipoDeGesto, 'cartao'>, (sorte: number) => Golpe> = {
  // LEGACY 5 · F1: o bote em pé é a ESTOCADA do carrinho (o começo do clipe, até a perna chegar na bola, sem deitar —
  // ver BOTE_EM_PE_MAX); o ombro a ombro não tem clipe (é a camada inclinarDeLado), fica no passo dele.
  boteEmPe: () => 'carrinho', ombro: () => 'carrinho',
  desarme: (s) => (s % 2 ? 'carrinho' : 'carrinho2'), carrinho: (s) => (s % 2 ? 'carrinho2' : 'carrinho'), falta: () => 'carrinho2', tombo: (s) => (s % 2 ? 'tomboRola' : 'tombo'),   // (F5: metade cai rolando por cima do carrinho e levanta sozinha)
  dominio: (s) => (s % 2 ? 'dominio2' : 'dominio'), coxa: (s) => (s % 2 ? 'coxa2' : 'coxa'), peito: () => 'peito',
  tranco: () => 'trancoParado', roleta: () => 'roleta',
};
/**
 * BRAIN-GAME B8 (08/12) — o contato na hora: o 2D manda o carrinho e a entrada da falta ESTE TANTO antes do contato
 * (jogadaReal/encenacao, `CARRINHO_ANTES`); o clipe entra no ponto que põe o pé na bola/no tornozelo nessa hora.
 * Antes, todo golpe começava NO contato: o carrinho aparecia já deitado, depois do apito.
 */
const ANTES_DO_CONTATO: Partial<Record<TipoDeGesto, number>> = { carrinho: 0.45, falta: 0.45, boteEmPe: 0.2 };
/** LEGACY 5 · F1: quanto do carrinho o bote em pé toca depois do contato (s) — a perna estica e volta, o quadril não desce. */
const BOTE_EM_PE_MAX = 0.12;
/** LEGACY 5 · F1: o ombro a ombro — quanto o tronco tomba (rad) e quanto dura (s). */
const OMBRO_ANG = 0.32, OMBRO_S = 0.55;
/**
 * LEGACY 5 · F2: na DEFESA de mergulho o contato é quando a mão chega na bola de verdade (medido no clipe: 0,9–1,0 s,
 * mão a 1,8–2,5 m pro lado) — o 0,35 do pacote é o começo do impulso, com a mão ainda junto ao corpo (a bola passava a
 * 1,5 m dela). Nos gols (o goleiro batido) fica o de sempre.
 */
const CONTATO_NA_DEFESA: Partial<Record<Golpe, number>> = { defesaEsq: 0.95, defesaDir: 0.9 };
/**
 * MATCH DIRECTOR 2.0 (E1): quanto do clipe ANTES do contato pode aparecer (s). O PDF sugere 200–400 ms no passe,
 * 450–800 no chute; o limite real é o `contato` de cada clipe (o passe do pack só tem 0,22 s antes do toque).
 */
const PREPARO_MAX: Partial<Record<Golpe, number>> = {
  lancamento: 0.5, bicicleta: 0.7,
  passe: 0.22, passe2: 0.465, chute: 0.36, chuteCorrendo: 0.41, cabeceio: 0.6, cabeceioAlto: 0.7, cobranca: 0.74,
  lateral: 0.9, maoGoleiro: 0.9, chutao: 0.9, rolaGoleiro: 0.7,
};
/** E2: quanto a raiz desenhada pode escorregar pra o pé encontrar a bola (m). O PDF sugere 15–30 cm. */
const WARP_MAX = 0.7;
/**
 * LEGACY 5 · F3: logo DEPOIS do contato (a bola já saiu) o corpo desenhado não anda o que o ponto anda — o pé de apoio
 * fica plantado na finalização do golpe; o atraso (até `freioTeto`) volta depois, como na virada. Antes do contato
 * frear tirava o pé da bola (o contato caía de 90% pra 70–80%).
 */
const FREIO_DEPOIS_DE = 0.03, FREIO_ATE = 0.35;
/** O passo de ajuste do pivô (S3, 28/11): a que distância do lugar do clipe o pé travado sai do chão, quanto dura, quanto sobe. */
const PASSO_LIMIAR = 0.12, PASSO_DUR = 0.15, PASSO_ALTURA = 0.09;
/** BATERIA DO CORPO · P6: o mais longe que o pé em passo de ajuste fica do lugar que o clipe quer (m). */
const PASSO_ATRAS = 0.3;
/** BATERIA DO CORPO · P7: o corpo não gira mais rápido que isto (rad/s) — 830°/s, um pivô forte; 28° por quadro a 30 Hz. */
const GIRO_MAX = 14.5;
/** Gestos em que o warping vale (pé ou cabeça na bola; a mão do lateral/goleiro já segura a bola no clipe). */
const COM_WARP = new Set<Golpe>(['lancamento', 'passe', 'passe2', 'chute', 'chuteCorrendo', 'cabeceio', 'cabeceioAlto', 'cobranca', 'chutao', 'rolaGoleiro']);
/** Quanto o gesto preparado espera a bola sair, segurando no contato, antes de desistir (s). */
const SEGURA_MAX = 0.25;
/** MOVIMENTO 2 · etapa 1: quanto o golpe armado espera (s) sem sinal da bola antes de voltar pra corrida. */
/** Os clipes que começam quase no contato: a perna sai antes e mais devagar, pra o preparo aparecer na tela (s). */
const PREPARO_LENTO: Partial<Record<Golpe, number>> = { passe: 0.26, chute: 0.26 };
const ESPERA_ARMADO = 0.13;
/** … e quanto do gesto toca depois do contato (s) com o corpo já correndo. */
const SEGUE_CORRENDO = 0.2;
/** LEGACY 5 · F4: a partir desta força a finalização é o chute forte (`cobranca`). ~20 m do gol. */
const CHUTE_FORTE = Number(globalThis.process?.env?.CHUTE_FORTE ?? CHUTE_FORTE_2D);
/** Estudo da cronologia (15/12): `GOLEIRO_PELA_GEOMETRIA=1` = o goleiro voa por qualquer toque rumo ao gol (antes). */
const GOLEIRO_PELA_GEOMETRIA = !!globalThis.process?.env?.GOLEIRO_PELA_GEOMETRIA;
/** O passo do 2D (coreografo DT): o quadro interpolado mostra o relógio um passo atrás do toque. */
const PASSO_2D = 0.1;
/** Gestos do pé que valem um pelo outro na saída (o preparado segue; o golpe não recomeça). */
const DO_PE = new Set<Golpe>(['passe', 'passe2', 'chute', 'chuteCorrendo', 'lancamento']);
/** LEGACY 5 · F4: o gesto que a força desmente (a mesma tabela da régua do chute). */
const forcaDesmente = (g: Golpe, f: number, chute = false) => chute ? (g === 'passe' || g === 'passe2' || g === 'lancamento' || (g === 'cobranca' && f < 0.5))
  : (g === 'passe2' && f > 0.45) || (g === 'lancamento' && f < 0.2) || g === 'cobranca'; // (F7: a cobrança que sai como passe)
/** A cobrança (bola parada) com o gesto do chute forte: sem força no quadro (régua antiga), ou finalização forte. */
const cobrancaDeVerdade = (chute: boolean, f: number | undefined) => f === undefined || (chute && f >= 0.5);
const mesmoGesto = (a: Golpe, b: Golpe) => a === b || (DO_PE.has(a) && DO_PE.has(b));
/** Toques na bola (o fim deles — depois do contato — pode ser cortado pelo preparo do próximo). */
export const DE_BOLA = new Set<Golpe>(['lancamento', 'bicicleta', 'passe', 'passe2', 'chute', 'chuteCorrendo', 'cabeceio', 'cabeceioAlto', 'cobranca', 'lateral', 'maoGoleiro', 'chutao', 'rolaGoleiro']);
/** Gestos que vêm do JEITO do toque (mão, cobrança): preparados, seguem na saída. */
const FORTES = new Set<Golpe>(['chute', 'chuteCorrendo', 'lancamento', 'cobranca', 'chutao']);
const DE_JEITO = new Set<Golpe>(['lateral', 'cobranca', 'maoGoleiro', 'chutao', 'rolaGoleiro']);
/** LEGACY 5 · F3: golpes em que o PÉ bate na bola (o IK leva o pé que bate até ela no contato). */
const DE_PE = new Set<Golpe>(['lancamento', 'bicicleta', 'passe', 'passe2', 'chute', 'chuteCorrendo', 'cobranca', 'chutao']);
/** Golpes que o preparo do próximo toque pode interromper (o domínio de quem já vai passar). */
const INTERROMPIVEL = new Set<Golpe>(['dominio', 'dominio2', 'coxa', 'coxa2', 'peito', 'roleta', 'trancoParado', 'trancoAndando', 'trancoGiro', ...VIRADAS]);
/** Quem caiu fica no chão este tanto (s) antes de levantar — levanta antes se o jogo o chamar (correndo). */
const NO_CHAO_S = 1.3;
/** ANIMAÇÕES · onda 2: no chão (do contato da queda em diante) o corpo fica plantado — até CHAO_TETO m do ponto do 2D. */
const NO_CHAO_PLANTADO = new Set<Golpe>(['tombo', 'tomboRola', 'noChao', 'caiCorrendo', 'dor']);
/** F8 · bateria (10/12): as quedas que terminam no chão (o caído vem depois) e o caído (Fallen Idle ou a dor). */
/** Chuteiras do elenco: metade branca ou preta, o resto em cor viva (como se vê em campo hoje). */
const CORES_CHUTEIRA = ['#f4f4f2', '#16181d', '#e5452c', '#f4f4f2', '#16181d', '#c8df24', '#2f7fe0'];
/** Golpes que põem joelho, quadril e calção no gramado (barro e grama: corpoAtleta.ts). */
const SUJA = new Set<Golpe>(['tombo', 'caiCorrendo', 'tomboRola', 'noChao', 'dor', 'carrinho', 'carrinho2', 'defesaEsq', 'defesaDir']);
const TOMBOS = new Set<Golpe>(['tombo', 'caiCorrendo']);
const CAIDOS = new Set<Golpe>(['noChao', 'dor']);
const CHAO_TETO = 2.5;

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
  /** Locomoção (os opcionais da Fase D só existem se o clipe foi empacotado). */
  loco: Partial<Record<Loco, THREE.AnimationAction>>;
  /** Os mesmos clipes de humor só no tronco (meio corpo). */
  tronco: Partial<Record<Tronco, THREE.AnimationAction>>;
  /** Pra onde a cabeça olha (suavizado). */
  olhar: Olhar;
  /** Inclinação do tronco na arrancada (suavizada) e a velocidade do quadro anterior. */
  incl: number;
  vAntes: number;
  golpe: THREE.AnimationAction | null;
  golpeAte: number;
  /** LEGACY 5 · F1: o ombro a ombro em curso (o lado do rival: +1 = à direita do corpo). */
  ombro?: { desde: number; lado: number };
  /** LEGACY 5 · F2: o contato do golpe em curso, quando não é o do pacote (o mergulho da defesa). */
  contatoAtual?: number;
  /** LEGACY 5 · F2: o mergulho da defesa sai de frente pro campo (ao longo da linha do gol) — o ímã não o vira no voo. */
  angDoMergulho?: number;
  /** Qual golpe está tocando (o tombo encadeia o levantar). */
  golpeNome: Golpe | null;
  /** LEGACY 5 · F6 — a CAMADA de meio corpo: a reação (tranco) só no tronco, por cima da corrida (as pernas seguem). */
  camada?: THREE.AnimationAction | null;
  camadaNome?: Golpe | null;
  camadaDesde?: number;
  camadaAte?: number;
  /** LEGACY 5 · F6: o fôlego (0–1) — sobe no pique, desce parado; a respiração de quem espera fica mais funda. */
  folego?: number;
  /** Quando o golpe começou e quanto dura a entrada dele (a locomoção sai no MESMO ritmo — ver emGolpe). */
  golpeDesde: number;
  golpeFade: number;
  /**
   * MATCH DIRECTOR 2.0 (E1): o golpe começou ANTES da bola sair (a agenda do coreógrafo avisou). Segura no contato
   * até o `toque` chegar; `solto` = a bola já saiu e o clipe seguiu do contato.
   */
  /** MOVIMENTO 2: distância da bola no quadro anterior e há quanto tempo o golpe armado espera sem sinal dela. */
  /** MOVIMENTO 2 · etapa 2: velocidade e aceleração desenhadas e o quanto o corpo está deitado. */
  deita?: { vx: number; vz: number; ax: number; az: number; lado: number; frente: number };
  /** MOVIMENTO 2 · etapas 5 e 6: proteção (peso e lado do rival), finta, olhada por cima do ombro e a face do pé no golpe. */
  protege?: { k: number; lado: number }; finta?: { t0: number; lado: number }; fintaAte?: number; espia?: { t0: number; lado: number }; espiaAte?: number; face?: FaceDoPe | null;
  bolaPerto?: number; esperaGolpe?: number;
  preparo: { g: Golpe; contato: number; em: number; solto: boolean; chave: string; desde: number } | null;
  /**
   * MATCH DIRECTOR 2.0 (E2): deslocamento SÓ DE DESENHO da raiz (m, x/z do palco) pra o pé do gesto preparado encostar
   * na bola no contato — até WARP_MAX, entra com o preparo e sai em ~0,3 s. A posição do jogo não muda.
   */
  warp: { x: number; z: number };
  /**
   * RODADA 4 — O FREIO DA VIRADA: deslocamento SÓ DE DESENHO (m) que segura o corpo enquanto o clipe de virada pisa no
   * lugar (o ponto do jogo segue andando). Depois da virada ele devolve em ~0,3 s — o corpo "arranca" pra alcançar o
   * ponto. Teto de 1,6 m; o 2D, a bola e o placar não mudam.
   */
  freio: { x: number; z: number };
  /** S3: a fase da passada (0–1), comum a todos os clipes de corrida (a mistura não sai de fase). */
  fase: number;
  /** Quantas passadas completas (o GASP tem 2–4 passadas por laço: toca todas, em vez de repetir a 1ª e pular no fim). */
  voltas: number;
  /** A fase e as passadas da corrida do GASP (à parte da do Mixamo). */
  faseG: number;
  voltasG: number;
  /** S3: a trava de cada pé no gramado (posição do tornozelo no mundo) e o peso dela. */
  /** `passo`: o pé está no ar num passo de ajuste (o giro no lugar), de (x0, z0), `s` de 0 a 1. */
  pes: Record<'Left' | 'Right', { on: boolean; x: number; z: number; peso: number; passo?: { x0: number; z0: number; s: number } | null }>;
  /** O rumo do corpo no quadro anterior (o pivô mede a pressa da virada). */
  angDosPes?: number;
  tempo: number;
  mats: THREE.MeshStandardMaterial[];
  dono: string | null;
  /** Virada em curso: o rumo no começo (a0), quanto girar (delta) e o giro do quadril do clipe no começo. `ate`: fim da pausa. */
  virada?: { a0: number; delta: number; y0: number; total: number; fim: number; t0: number; dur: number; x0: number; z0: number; ini: number; px?: number; pz?: number } | null;
  viradaAte?: number;
  /** Há quanto tempo o rumo querido está longe do corpo (a virada só sai se durar). */
  querVirar?: number;
  /** RODADA 4: quanto o quadril desce (m) pra perna alcançar o pé travado, e o quanto ele quer descer. */
  queda?: number;
  quedaAlvo?: number;
  /** ANIMATION LOD (§12): tempo acumulado desde a última atualização do esqueleto (quem está longe anima a 15–30 Hz). */
  lodAcc?: number;
  /** BATERIA DO AMBIENTE: de que lado do pano da rede o corpo está, e quanto a raiz recuou do fundo. */
  noGol?: NoGol;
}

interface Estado { ang: number; lado: 'home' | 'away'; goleiro: boolean; sorte: number; /** como ele corre (jeito.ts) */ jeito?: Jeito; /** bate de esquerda (clipes espelhados) */ canhoto?: boolean }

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
  /** Régua do corpo (scripts/medir-corpo-3d.mts): avisado a cada golpe que começa. Fora da régua, null. */
  /** Régua (SEM_PES=1): desliga a trava dos pés pra comparar. */
  semPes = false;
  aoGolpe: ((i: { id: string; g: Golpe; inicio: number; contato: number; escala: number }) => void) | null = null;
  private corpos: Corpo[] = [];
  private clipes = {} as Record<Loco | Golpe, THREE.AnimationClip>;
  private estados = new Map<string, Estado>();
  /** Padrão JOHN: quem não tem atleta próprio no Player Lab é uma pessoa do ELENCO fixo (a mesma até o fim da partida). */
  private escalacao = new Escalacao();
  private dnaDe(id: string, e: Estado): PlayerDNA | undefined {
    return provedorDigital()?.dna(id) ?? dnaDoJogador(id) ?? (PADRAO_JOHN && !id.startsWith('__') ? this.escalacao.dna(id, e.lado, e.goleiro, e.sorte) : undefined);
  }
  private donoAntes: { id: string; lado: 'home' | 'away'; x: number; z: number; h: number } | null = null;
  private soltura: { id: string; lado: 'home' | 'away'; x: number; z: number; h: number; espera: number; forca?: number; chute?: boolean } | null = null;
  /** Há jogador com visual do Player Lab (os corpos guardaram os morphs de rosto)? */
  private comRosto = false;
  /** Quantos corpos completos podem estar em cena (o celular na cabine usa poucos: de longe o leve não se distingue). */
  limite = Infinity;
  /** Quem está com corpo animado agora (o palco esconde o corpo leve deles). */
  readonly animados = new Set<string>();
  /** Quem não tem corpo animado: o John simplificado, em dois desenhos (null = não carregou: valem os blocos de atletas3d). */
  leve: CorpoLeve3D | null = null;

  /** `atletas`: corpos de jogador de verdade (false = X Bot pintado). */
  constructor(private scene: THREE.Scene, private cores: { home: CoresDoTime; away: CoresDoTime }, private n = 10, private atletas = true) {}

  /** Porte de cada corpo do pool (pra conferência/medida). */
  get portes(): TipoCorpo[] { return this.corpos.map((c) => c.tipo); }

  /** Um arquivo só: boneco + clipes já limpos (scripts/empacotar-mixamo.mts). Depois, os atletas. */
  async carregar(url = '/partida3d/jogador.glb'): Promise<void> {
    const loader = new GLTFLoader();
    const tc = performance.now();
    const marca = (o: string) => { if (import.meta.env?.DEV) console.info(`[mixamo3d] carga: ${o} aos ${Math.round(performance.now() - tc)} ms`); };
    const gltf = await loader.loadAsync(url);
    marca('boneco-base lido');
    // Onda 3/5: os clipes da Epic (o andar do Manny, retargetado) moram FORA do git, em mixamo/epic.glb — só nesta
    // máquina até a conversa com a Epic. Sem o arquivo, segue sem eles (o andar cai no trote).
    try {
      // (LOCOMOÇÃO PRÓPRIA: ?semEpic=1 em DEV = a passada do site, sem o arquivo da Epic)
      if (import.meta.env?.DEV && typeof location !== 'undefined' && location.search.includes('semEpic=1')) throw new Error('semEpic');
      const epic = await loader.loadAsync(url.replace(/jogador\.glb$/, 'mixamo/epic.glb'));
      gltf.animations.push(...epic.animations);
      marca(`clipes da Epic: ${epic.animations.length}`);
    } catch { /* sem o arquivo da Epic */ }
    const modelo = gltf.scene;
    for (const k of Object.keys(CLIPES) as (Loco | Golpe)[]) {
      const clip = gltf.animations.find((a) => a.name === k);
      if (!clip) { if (CLIPES[k].opcional) continue; throw new Error(`clipe ${k} faltando em ${url}`); }
      this.clipes[k] = clip;
    }
    // GASP: o clipe da Epic no lugar do do Mixamo naquele papel (o parado), com os dados dele.
    for (const [k, d] of Object.entries(TROCA_EPIC) as [Loco | Golpe, NonNullable<(typeof TROCA_EPIC)[Loco]>][]) {
      { const s = (globalThis as { SEM_GIROS_EPIC?: string }).SEM_GIROS_EPIC; if (s && k !== 'parado' && (s === '1' || s.split(',').includes(k))) continue; }   // (régua: viradas do Mixamo)
      const clip = gltf.animations.find((a) => a.name === `epic_${k}`);
      if (!clip) continue;
      clip.name = k; this.clipes[k] = clip;
      const { arq: _a, ...resto } = d; Object.assign(CLIPES[k], resto);
    }
    // §8: as viradas perdem o giro do quadril (a curva fica guardada e vai pra raiz desenhada) — antes de redirecionar.
    for (const g of VIRADAS) if (this.clipes[g]) { this.yawDoClipe(g); this.tirarGiro(g); }
    // Atletas: um arquivo por porte; os clipes do X Bot redirecionados uma vez por porte.
    const modelos = new Map<TipoCorpo, { cena: THREE.Object3D; clipes: Record<Loco | Golpe, THREE.AnimationClip> }>();
    if (this.atletas) {
      try {
        const [vinculados, ...arqs] = await Promise.all([carregarVinculos(), loader.loadAsync(ARQUIVO_CORPO.linha), loader.loadAsync(ARQUIVO_CORPO.goleiro)]);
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
            if (!this.clipes[k]) continue;   // opcional que não veio no pacote
            const ti = performance.now();
            clipes[k] = await redirecionarClipeAosPoucos(this.clipes[k], modelo, cena);
            pior = Math.max(pior, performance.now() - ti);
          }
          modelos.set(t, { cena, clipes });
          feitos.set(cena, clipes);
        }
        if (import.meta.env?.DEV) console.info(`[mixamo3d] clipes redirecionados: ${Math.round(performance.now() - t0)} ms no total, clipe mais longo ${Math.round(pior)} ms (fatiado)`);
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
      if (fonte && PADRAO_JOHN) boneco.position.y = SOLA * ESCALA_ATLETA;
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
      const loco: Partial<Record<Loco, THREE.AnimationAction>> = {};
      for (const k of LOCOS) {
        if (!clipes[k]) continue;
        const a = mixer.clipAction(clipes[k]);
        a.setEffectiveWeight(0);
        a.play();
        // Cada corpo começa os laços num ponto diferente (comemoração não sai em coro).
        a.time = ((i * 0.37) % 1) * clipes[k].duration;
        loco[k] = a;
      }
      const tronco: Partial<Record<Tronco, THREE.AnimationAction>> = {};
      for (const k of TRONCOS) {
        if (!clipes[k]) continue;   // gesto opcional que não veio no pacote
        const a = mixer.clipAction(soTronco(clipes[k]));
        a.setEffectiveWeight(0);
        a.play();
        a.time = ((i * 0.53) % 1) * clipes[k].duration;
        tronco[k] = a;
      }
      const rosto = fonte ? new RostoVivo(boneco, (i * 0.37) % 1) : null;
      this.corpos.push({ raiz, boneco, tipo, clipes, malhas, vestidos: new Map(), rosto, luz: 1, mixer, loco, tronco, olhar: { yaw: 0, pitch: 0, vivo: false }, incl: 0, vAntes: 0, golpe: null, golpeAte: 0, golpeNome: null, golpeDesde: 0, golpeFade: 0.06, preparo: null, warp: { x: 0, z: 0 }, freio: { x: 0, z: 0 }, fase: 0, voltas: 0, faseG: 0, voltasG: 0, pes: { Left: { on: false, x: 0, z: 0, peso: 0 }, Right: { on: false, x: 0, z: 0, peso: 0 } }, tempo: 0, mats, dono: null });
    }
    marca('corpos clonados');
    if (PADRAO_JOHN && modelos.size && !(import.meta.env?.DEV && typeof location !== 'undefined' && location.search.includes('blocos=1'))) {
      try {
        const molde = (t: TipoCorpo) => this.corpos.find((c) => c.tipo === t) ?? this.corpos[0]!;
        this.leve = await CorpoLeve3D.carregar(this.scene, {
          linha: { ...modelos.get('medio')!, marcha: (k) => this.marcha(molde('medio'), k) },
          goleiro: { ...modelos.get('goleiro')!, marcha: (k) => this.marcha(molde('goleiro'), k) },
        }, (f) => this.visualLeve(f));
        marca('corpo leve pronto');
      } catch (e) { console.warn('[mixamo3d] corpo leve não carregou — seguem os blocos', e); }
    }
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
      // rosto digital: os shaders e as texturas dele também sobem agora (senão a 1ª entrada travava)
      const dig = provedorDigital();
      const quem = dig?.ids.filter((id) => (dig.dna(id)?.body.base === 'comprado_gol') === (c.tipo === 'goleiro')) ?? [];
      if (dig && quem.length) dig.vestir(c.boneco, quem[i % quem.length]!);
      c.raiz.position.set((i - this.corpos.length / 2) * 1.5, 0, 0);
      c.raiz.visible = true;
    });
    return {
      corpos: aquecer.map((c) => c.raiz),
      esconder: () => { for (const c of this.corpos) if (!c.dono) c.raiz.visible = false; },
    };
  }

  /**
   * PERFORMANCE (14/12): as medidas de cada clipe (a passada da marcha, o andar e o giro das viradas) saíam na 1ª vez que
   * um corpo usava o clipe — NO MEIO da partida (11 marchas num quadro = 184 ms de trava; cada virada nova, ~25 ms).
   * Agora o aquecimento mede tudo antes da cabine abrir, um pedaço por vez. A medida é a mesma (mesma função, mesmo cache).
   */
  medidasPendentes(): (() => void)[] {
    const tarefas: (() => void)[] = [];
    const vistos = new Set<TipoCorpo>();
    for (const c of this.corpos) {
      if (vistos.has(c.tipo)) continue;
      vistos.add(c.tipo);
      for (const k of LOCOS) if (CLIPES[k].v && c.loco[k] && !this.marchas.has(`${c.tipo}|${k}`)) tarefas.push(() => { this.marcha(c, k); });
      for (const g of VIRADAS) if (c.clipes[g] && !this.andares.has(`${c.tipo}|${g}`)) tarefas.push(() => { this.andarDoClipe(c, g); this.yawDoClipe(g); });
    }
    return tarefas;
  }

  /** O uniforme do time + o visual do jogador (sorteado pelo id: sempre o mesmo). */
  /** Um número por camisa em cada time (os dois MC eram 8): quem chega depois pega o próximo livre. */
  private numeros = new Map<string, number>();
  private numeroUnico(f: Ficha, lado: 'home' | 'away', quer: number): number {
    const chave = `${lado}|${f.id}`;
    const ja = this.numeros.get(chave);
    if (ja !== undefined) return ja;
    const usados = new Set([...this.numeros].filter(([k]) => k.startsWith(lado + '|')).map(([, n]) => n));
    let n = quer;
    for (const alt of [quer, 15, 16, 14, 17, 18, 13, 19, 20, 21, 22, 23]) if (!usados.has(alt)) { n = alt; break; }
    this.numeros.set(chave, n);
    return n;
  }
  private uniformeDe(f: Ficha, e: Estado): Uniforme {
    const t = this.cores[e.lado];
    const s = e.sorte;
    const p = PELES_ATLETA[s % PELES_ATLETA.length]!;
    const r = (s >>> 5) % 10;
    const cabelo = p.afro ? (['afro01', 'short02', 'short02', 'careca', 'afro01'] as const)[r % 5]! : (['short01', 'short02', 'short04', 'short01', 'short04', 'careca'] as const)[r % 6]!;
    const corCabelo = p.afro ? '#120d0a' : CORES_CABELO[(s >>> 9) % CORES_CABELO.length]!;
    const barba = (s >>> 12) % 4 === 0 ? 0 : 0.35 + ((s >>> 14) % 5) * 0.12;
    const estiloBarba = (['rala', 'rala', 'cheia', 'cavanhaque'] as const)[(s >>> 17) % 4]!;
    const visual: Partial<Uniforme> = { pele: p.pele, tomPele: p.tom, cabelo, corCabelo, barba, estiloBarba, numero: this.numeroUnico(f, e.lado, numeroDe(f.slot, s)), nome: nomeDeCostas(f.nome) };
    if (PADRAO_JOHN) {
      const tj = TONS_DA_PARTIDA[(s >>> 3) % TONS_DA_PARTIDA.length]!;
      visual.tomPele = tj[0];
      visual.corCabelo = tj[2][(s >>> 9) % tj[2].length]!;
    }
    if (PADRAO_JOHN && corpoLigado()) {
      // o que muda de um jogador pro outro (sempre igual pro mesmo): modelo da chuteira, esparadrapo no punho, manga térmica
      visual.modeloChuteira = MODELOS_CHUTEIRA[(s >>> 6) % 3]!;
      if ((s >>> 10) % 6 === 0) visual.esparadrapo = 1;
      if ((s >>> 13) % 9 === 0) visual.segundaPele = luminancia(t.camisa) > 0.6 ? '#f1f0ec' : '#15161a';
    }
    // Visual do Player Lab (aprovado e vinculado a este jogador): a pessoa é a do DNA; o uniforme segue o do time.
    const dna = this.dnaDe(f.id, e);
    if (dna) Object.assign(visual, visualDoDna(dna));
    if (e.goleiro) {
      const g = e.lado === 'home' ? '#f2c230' : '#3fbf6a';
      return { camisa: g, camisa2: g, calcao: '#1b1b1b', calcao2: g, meiao: g, listrasMeiao: ['#1b1b1b', '#1b1b1b'], detalhe: '#1b1b1b', contorno: '#f4f1ea', luva: '#f2f2f2', chuteira: '#1b1b1b', chuteira2: g, tecido: 'dryfit', ...visual };
    }
    const claro = luminancia(t.camisa) > 0.6;
    const det = claro ? (luminancia(t.calcao) < 0.5 ? t.calcao : '#1a1d24') : '#f4f1ea';
    return {
      camisa: t.camisa, camisa2: t.camisa2 ?? t.camisa, padrao: t.padrao ?? 'liso', calcao: t.calcao, calcao2: t.camisa, meiao: t.camisa, listrasMeiao: [t.calcao, t.calcao],
      detalhe: det, contorno: claro ? '#f4f1ea' : '#1a1d24', chuteira: corpoLigado() ? CORES_CHUTEIRA[(s >>> 20) % CORES_CHUTEIRA.length]! : (s >>> 20) % 2 ? '#f4f4f2' : '#16181d', chuteira2: det, tecido: 'dryfit', ...visual,
    };
  }

  /** O mesmo jogador no corpo leve: uniforme, pele, cabelo e altura iguais aos do corpo animado. */
  private visualLeve(f: Ficha): { u: Uniforme; escala: number } {
    const e = this.estado(f.id, f.lado, f.slot === 'gol');
    const dna = this.dnaDe(f.id, e);
    return { u: this.uniformeDe(f, e), escala: dna ? (ESCALA_ATLETA * dna.body.altura) / 1.8 : ESCALA_ATLETA * (0.955 + ((e.sorte >>> 22) % 11) * 0.009 + (e.goleiro ? 0.04 : 0)) };
  }

  private estado(id: string, lado: 'home' | 'away', goleiro: boolean): Estado {
    let e = this.estados.get(id);
    if (!e) { e = { ang: lado === 'home' ? Math.PI / 2 : -Math.PI / 2, lado, goleiro, sorte: hash(id) }; this.estados.set(id, e); }
    return e;
  }

  private vestir(c: Corpo, f: Ficha, e: Estado, apagado: boolean): void {
    const id = f.id;
    if (c.tipo !== 'xbot') {
      const dig = provedorDigital();
      dig?.vestir(c.boneco, null);   // o corpo volta a ser o John antes de vestir o próximo dono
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
      if (dig?.tem(id)) dig.vestir(c.boneco, id);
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

  /** Minuto de jogo e chuva (0–1), que o palco avisa: suor e barro crescem com eles. */
  minuto = 0; chuva = 0;
  /** Quem olha (palco3d): escolhe a malha cheia ou a de longe de cada corpo. */
  olho: { camera: THREE.PerspectiveCamera; alturaPx: () => number } | null = null;
  /** Barro de cada jogador (0–1): carrinho e queda sujam e ficam até o fim da partida. */
  private barro = new Map<string, number>();
  /** PLAYER FACTORY: todos destros, como antes de 12/12 (SEM_CANHOTO=1). `canhotosVistos`: golpes batidos de esquerda. */
  semCanhoto = !!globalThis.process?.env?.SEM_CANHOTO;
  canhotosVistos = 0;
  /** Canhoto? O cadastro do jogador manda; depois o DNA do Player Lab; sem nenhum, 1 em 5 pela semente dele. */
  private ehCanhoto(c: Corpo): boolean {
    if (this.semCanhoto || !c.dono) return false;
    const e = this.estados.get(c.dono);
    if (!e) return false;
    if (e.canhoto === undefined) {
      const d = this.dnaDe(c.dono, e);
      e.canhoto = d?.peBom ? d.peBom === 'esquerdo' : e.sorte % 5 === 3;
    }
    return e.canhoto;
  }
  private espelhado(c: Corpo, g: Golpe): boolean { return DE_PE.has(g) && this.ehCanhoto(c); }
  /** O clipe do golpe pra ESTE dono: o espelhado se ele é canhoto (espelhar.ts). */
  private clipeDe(c: Corpo, g: Golpe): THREE.AnimationClip | undefined { const k = c.clipes[g]; return k && this.espelhado(c, g) ? espelharClipe(k) : k; }
  private chaveDoGolpe(c: Corpo, g: Golpe): string { return `${c.tipo}|${g}${this.espelhado(c, g) ? '|E' : ''}`; }
  /** Régua: o pé que bate neste golpe, pra este dono. */
  peDoGolpe(c: unknown, g: string): 'Left' | 'Right' | undefined { this.pontoDoContato(c as Corpo, g as Golpe); return this.peQueBate.get(this.chaveDoGolpe(c as Corpo, g as Golpe)); }
  /** MOVIMENTO 2 · etapas 5 e 6, pra comparar: sem os gestos nossos; sem o olhar novo e o equilíbrio. */
  semGestoProprio = !!globalThis.process?.env?.SEM_GESTO_PROPRIO;
  semVida = !!globalThis.process?.env?.SEM_VIDA;
  /** Régua: quantos gestos nossos entraram. */
  nossos = { chapa: 0, trivela: 0, proteger: 0, finta: 0, espiada: 0 };
  /** Passe curto sai de chapa; um em cada seis jogadores gosta da trivela no passe mais longo. */
  private faceDoPe(c: Corpo, g: Golpe): FaceDoPe | null {
    if (this.semGestoProprio || !c.dono) return null;
    const s = this.estados.get(c.dono)?.sorte ?? 0, f: FaceDoPe | null = g === 'passe' ? 'chapa' : (g === 'lancamento' || g === 'chuteCorrendo') && s % 6 === 2 ? 'trivela' : null;
    if (f) this.nossos[f]++;
    return f;
  }
  /** Proteção e finta (só o dono da bola, com rival perto). Devolve a queda do corpo da finta (−1 a 1). */
  private gestosNossos(c: Corpo, j: QuadroDoPalco['jogadores'][number], e: Estado, q: QuadroDoPalco, vel: number, dt: number, festa: unknown): number {
    if (this.semGestoProprio) return 0;
    const p = (c.protege ??= { k: 0, lado: 1 });
    let quer = 0;
    const livre = !c.golpe && !e.goleiro && !festa && !q.cobranca && !c.preparo;
    if (livre && q.dono?.id === j.f.id) {
      let perto: { x: number; z: number } | null = null, d = 3.2;
      for (const o of q.jogadores) if (o.f.lado !== j.f.lado && o.f.slot !== 'gol') { const k = Math.hypot(o.x - j.x, o.z - j.z); if (k < d) { d = k; perto = o; } }
      if (perto) {
        const dx = perto.x - j.x, dz = perto.z - j.z, cs = Math.cos(e.ang), sn = Math.sin(e.ang);
        const esq = (dx * cs - dz * sn) / d, fr = (dx * sn + dz * cs) / d;
        // do lado ou atrás, encostando: protege. De frente, chegando nele: finta (uma a cada 4 s, se for do feitio dele)
        if (d < 1.9 && fr < 0.75) { quer = THREE.MathUtils.smoothstep(1.9 - d, 0, 0.7) * (1 - 0.5 * THREE.MathUtils.smoothstep(vel, 5, 7.5)); if (p.k < 0.1) { p.lado = esq >= 0 ? 1 : -1; } }
        else if (fr > 0.6 && d > 1.2 && vel > 1.5 && vel < 6.8 && !c.finta && c.tempo > (c.fintaAte ?? 0) && e.sorte % 5 < 3) { c.finta = { t0: c.tempo, lado: esq >= 0 ? 1 : -1 }; c.fintaAte = c.tempo + 4; this.nossos.finta++; }
      }
    }
    if (quer > 0.3 && p.k < 0.05) this.nossos.proteger++;
    p.k += (quer - p.k) * Math.min(1, dt * (c.golpe ? 14 : 6));
    proteger(c.boneco, p.lado, p.k);
    if (!c.finta) return 0;
    const u = (c.tempo - c.finta.t0) / FINTA_S;
    if (u >= 1 || c.golpe) { c.finta = undefined; return 0; }
    const v = curvaDaFinta(u) * c.finta.lado;
    ombrosDaFinta(c.boneco, v);
    return v;
  }
  /** ETAPA 6: a olhada por cima do ombro — quem vai receber confere as costas; quem está longe da bola confere de vez em quando. */
  private espiada(c: Corpo, j: QuadroDoPalco['jogadores'][number], e: Estado, q: QuadroDoPalco, vel: number): number {
    if (c.espia) {
      const u = (c.tempo - c.espia.t0) / ESPIA_S;
      if (u < 1 && !c.golpe) return Math.sin(Math.PI * u) ** 0.8 * c.espia.lado;
      c.espia = undefined; return 0;
    }
    if (c.golpe || e.goleiro || q.festa || this.hino || q.dono?.id === j.f.id) return 0;
    const db = Math.hypot(q.bola.x - j.x, q.bola.z - j.z), recebe = q.recebe?.id === j.f.id;
    // (quem vai receber não espera a vez: só não repete a olhada logo em seguida)
    if (c.tempo < (c.espiaAte ??= c.tempo + 1 + (e.sorte % 40) / 10) - (recebe ? 3 : 0)) return 0;
    if (!(recebe && db > 9) && !(db > 13 && vel < 5)) return 0;
    // o lado: o do rival mais perto fora da vista; sem ninguém, o oposto da bola
    const cs = Math.cos(e.ang), sn = Math.sin(e.ang);
    let lado = (q.bola.x - j.x) * cs - (q.bola.z - j.z) * sn > 0 ? -1 : 1, d = 12;
    for (const o of q.jogadores) if (o.f.lado !== j.f.lado) { const dx = o.x - j.x, dz = o.z - j.z, k = Math.hypot(dx, dz); if (k < d && dx * sn + dz * cs < 0.3 * k) { d = k; lado = dx * cs - dz * sn >= 0 ? 1 : -1; } }
    c.espia = { t0: c.tempo, lado }; c.espiaAte = c.tempo + (recebe ? 5.5 : 4 + ((e.sorte >>> 4) % 30) / 10); this.nossos.espiada++;
    return 0;
  }
  /** MOVIMENTO 2 · etapa 4: todos correm igual, como antes de 12/12. */
  semJeito = !!globalThis.process?.env?.SEM_JEITO;
  /** Player Lab: o jeito que a tela de ajuste está experimentando para um jogador (vale na hora, sem guardar). */
  jeitoFixo = new Map<string, Partial<Jeito>>();
  private jeitoDele(f: Ficha, e: Estado): Jeito {
    const lab = this.jeitoFixo.get(f.id);
    if (lab) return jeitoDe(e.sorte, 'atletico', f.slot, lab);
    if (e.jeito) return e.jeito;
    const d = this.dnaDe(f.id, e);
    return (e.jeito = jeitoDe(e.sorte, d?.body.preset ?? 'atletico', f.slot, d?.movimento)); }
  private corpoVivo(c: Corpo, id: string, dt: number, fase: number): void {
    const folego = c.folego ?? 0, deitado = !!c.golpeNome && SUJA.has(c.golpeNome) && !!c.golpe;
    let b = this.barro.get(id) ?? 0;
    if (deitado && dt > 0) { b = Math.min(this.chuva > 0.5 ? 1 : 0.7, b + dt * (this.chuva > 0.5 ? 0.45 : 0.28)); this.barro.set(id, b); }
    const jogo = Math.min(1, this.minuto / 90), suor = Math.min(1, 0.08 + 0.55 * jogo + 0.3 * folego + 0.5 * this.chuva);
    torcerAntebraco(c.boneco);
    poseDoCorpo(c.boneco, dt, { suor, barro: [b, b, Math.min(1, 0.12 + 0.35 * jogo + 0.35 * this.chuva + 0.4 * b)], resp: (0.35 + 0.65 * folego) * Math.sin(c.tempo * (1.55 + 2.6 * folego) + fase * 6.28) });
    if (this.olho) {
      const cam = this.olho.camera, d = Math.max(0.1, c.raiz.position.distanceTo(cam.position));
      detalheDoCorpo(c.boneco, (1.85 * this.olho.alturaPx()) / (2 * d * Math.tan((cam.fov * Math.PI) / 360)));
    }
    const rosto = c.boneco.userData.uPele as { value: THREE.Vector4 } | undefined;
    if (rosto && corpoLigado()) { rosto.value.y = suor * 0.6; }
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

  /** `inicio`: segundo do clipe em que começa (padrão: o contato). `fade`: quanto dura a entrada (padrão 0,06 s). */
  private golpe(c: Corpo, g0: Golpe, inicio?: number, fade?: number, maxDepois?: number, contatoForcado?: number): void {
    const g: Golpe = c.clipes[g0] ? g0 : SUBSTITUTO[g0] ?? g0;
    const clip = this.clipeDe(c, g);
    if (!clip) return;
    if (c.golpe) c.golpe.fadeOut(0.08);
    const a = c.mixer.clipAction(clip);
    a.reset();
    a.setEffectiveTimeScale(1);
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    const def = CLIPES[g];
    const contato = Math.min(contatoForcado ?? def.contato ?? 0, Math.max(0, clip.duration - 0.05));
    c.contatoAtual = contatoForcado;
    // (o mergulho da defesa: de frente pro campo — home ataca +X, o goleiro dele olha +X)
    if (contatoForcado !== undefined && (g === 'defesaEsq' || g === 'defesaDir')) { const e = c.dono ? this.estados.get(c.dono) : undefined; if (e) { const k = e.lado === 'home' ? Math.PI / 2 : -Math.PI / 2; c.angDoMergulho = k; e.ang = k; } }
    a.time = inicio !== undefined ? THREE.MathUtils.clamp(inicio, 0, contato) : contato;
    a.paused = false;
    a.setEffectiveWeight(1);
    c.golpeFade = fade ?? (g === 'levanta' || g === 'levanta2' ? (c.golpeNome && CAIDOS.has(c.golpeNome) ? 0.12 : 0.02) : CAIDOS.has(g) ? 0.45 : 0.06);
    a.fadeIn(c.golpeFade);
    a.play();
    c.golpe = a;
    c.golpeNome = g;
    if (this.espelhado(c, g)) this.canhotosVistos++;
    c.golpeDesde = c.tempo;
    if (!VIRADAS.has(g)) c.virada = null;
    c.face = this.faceDoPe(c, g);
    if (this.aoGolpe && c.dono) this.aoGolpe({ id: c.dono, g, inicio: a.time, contato: def.contato ?? 0, escala: a.getEffectiveTimeScale() });
    // O tombo segura o fim do clipe (no chão) até a hora de levantar.
    // (do início até o contato, e do contato o que o clipe tiver — no máximo `max`)
    c.golpeAte = c.tempo + (contato - a.time) + Math.min(clip.duration - contato, maxDepois ?? def.max ?? Infinity) + (TOMBOS.has(g) ? NO_CHAO_S : 0);
  }

  /** LEGACY 5 · F6: toca a reação `g` só no tronco (do contato menos 0,1 s até `max`). false = o clipe não veio no pacote. */
  private camadaDeReacao(c: Corpo, g: Golpe): boolean {
    const clip = c.clipes[g];
    if (!clip) return false;
    c.camada?.stop();
    const a = c.mixer.clipAction(soTronco(clip));
    a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true;
    const k = CLIPES[g].contato ?? 0;
    a.time = Math.max(0, k - 0.1);
    a.setEffectiveWeight(0); a.play();
    c.camada = a; c.camadaNome = g; c.camadaDesde = c.tempo;
    c.camadaAte = c.tempo + Math.min(clip.duration - a.time, CLIPES[g].max ?? 1.5);
    if (this.aoGolpe && c.dono) this.aoGolpe({ id: c.dono, g, inicio: a.time, contato: k, escala: 1 });
    return true;
  }

  /** Toques da agenda em que o corpo desistiu de esperar (não prepara de novo o mesmo). */
  private desistiu = new Set<string>();

  /** O gesto que a agenda pede, pelo que já se sabe ANTES da bola sair (na saída, `gatilho` confirma ou troca). */
  private golpeDaAgenda(ag: NonNullable<QuadroDoPalco['agenda']>[number], j: QuadroDoPalco['jogadores'][number], e: Estado, q: QuadroDoPalco): Golpe {
    const jeito = q.jeitos?.find((x) => x.id === ag.id)?.g ?? null;
    const longe = Math.hypot(ag.x - j.x, ag.z - j.z);
    if (jeito === 'lateral') return 'lateral';
    // (LEGACY 5 · F7: a falta/escanteio cobrado com um toque curto é passe — o gesto do chute forte só no chute forte)
    if (jeito === 'cobranca') return cobrancaDeVerdade(ag.g === 'chute', ag.forca) ? 'cobranca' : this.golpeDaMatriz(ag.g === 'chute', ag.forca, Math.hypot(j.vx, j.vz), longe, e, j);
    if (jeito === 'mao') return longe > 32 ? 'chutao' : 'maoGoleiro';
    if (ag.g === 'cabeceio') {
      // Com a bola perto, a altura dela decide (rasteira = de pé); longe, no ar, é cabeceio.
      // LEGACY 5 · F3: a bola no ar já diz a altura em que chega (o cruzamento): alta = com salto, baixa = de pé
      if (ag.h !== undefined) return ag.h > 1.75 ? 'cabeceioAlto' : ag.h < 0.9 ? (Math.hypot(j.vx, j.vz) > 4 ? 'chuteCorrendo' : 'chute') : 'cabeceio';
      const perto = Math.hypot(q.bola.x - j.x, q.bola.z - j.z) < 3;
      if (perto && q.bola.h < 1.0) return Math.hypot(j.vx, j.vz) > 4 ? 'chuteCorrendo' : 'chute';
      return perto && q.bola.h > 1.75 ? 'cabeceioAlto' : 'cabeceio';
    }
    if (e.goleiro && ag.g !== 'chute') return longe < 22 ? 'rolaGoleiro' : 'chute';
    return this.golpeDaMatriz(ag.g === 'chute', ag.forca, Math.hypot(j.vx, j.vz), longe, e, j);
  }

  /**
   * LEGACY 5 · F4 — A MATRIZ DO CHUTE: o gesto de pé pela força do toque (0–1, do 2D), a velocidade de quem bate e a
   * distância. Finalização: forte (≥ CHUTE_FORTE, sem estar em disparada) = `cobranca` — preparo longo, braços abertos,
   * o corpo por cima da bola; correndo = `chuteCorrendo`; senão o colocado (`chute`). Passe: longo (> 28 m) correndo ou
   * forte = `lancamento`; fraco e parado = o de chapa (`passe2`); tenso = `passe`. Sem força no quadro (régua antiga,
   * SEM_MATRIZ=1): o de antes — chute/chuteCorrendo, lançamento correndo, o passe do jeito do jogador.
   */
  private golpeDaMatriz(chute: boolean, forca: number | undefined, corre: number, longe: number, e: Estado | undefined, j: QuadroDoPalco['jogadores'][number] | undefined): Golpe {
    if (this.semMatriz || forca === undefined) {
      if (chute) return corre > 4 ? 'chuteCorrendo' : 'chute';
      return longe > 28 && corre > 2.5 ? 'lancamento' : this.qualPasse(e, j);
    }
    if (chute) {
      if (forca >= CHUTE_FORTE && corre < 4.5) return 'cobranca';
      return corre > 4 ? 'chuteCorrendo' : 'chute';
    }
    if (longe > 28 && (corre > 2.5 || forca > 0.6)) return 'lancamento';
    if (forca < 0.25 && corre <= 2.5 && !this.semPasse2) return 'passe2';
    if (forca >= 0.45) return 'passe';
    return this.qualPasse(e, j);
  }
  semMatriz = !!globalThis.process?.env?.SEM_MATRIZ;

  /**
   * MOVIMENTO 2 · etapa 1 (12/12): quanto falta DE VERDADE pro toque dele (s): a hora da agenda (revista a cada quadro)
   * e o tempo da bola chegar nele — o que for maior. `null`: a hora passou e ninguém remarcou (não dá pra prometer um
   * chute). Antes o corpo armava o golpe e, se a bola atrasava, deslizava congelado com a perna no ar (metade dos
   * golpes armados nunca saía).
   */
  private faltaPraTocar(c: Corpo, j: QuadroDoPalco['jogadores'][number], q: QuadroDoPalco, dt: number): number | null {
    if (q.t === undefined || !q.agenda) return null;
    let ag: number | null = null;
    for (const x of q.agenda) if (x.id === j.f.id) { const f = x.em - (this.semPassoNaAgenda ? 0 : PASSO_2D) - q.t; if (f > -0.12 && (ag === null || f < ag)) ag = f; }
    const d = Math.hypot(q.bola.x - j.x, q.bola.z - j.z);
    const antes = c.bolaPerto ?? d; c.bolaPerto = d;
    if (ag === null) return null;
    let chega = 0;
    if (d > 1.1) { const v = dt > 0 ? (antes - d) / dt : 0; chega = v > 1.5 ? (d - 0.8) / v : Infinity; }
    return Math.max(0, ag, chega);
  }

  /**
   * Rodada 5: o passe de chapa com balanço (passe2) é de quem está quase parado (até 2,5 m/s) — o balanço longo correndo
   * patinaria —, e só metade do elenco o tem (pelo sorteio do jogador: cada um tem o seu jeito de passar).
   */
  private qualPasse(e: Estado | undefined, j: QuadroDoPalco['jogadores'][number] | undefined): Golpe {
    if (this.semPasse2 || !e || !j || e.sorte % 2 === 0 || Math.hypot(j.vx, j.vz) > 2.5) return 'passe';
    return 'passe2';
  }
  semPasse2 = false;

  private prepararOuSegurar(c: Corpo, j: QuadroDoPalco['jogadores'][number], e: Estado, q: QuadroDoPalco, dt: number, toqueAgora: string | null): void {
    const p = c.preparo;
    if (p) {
      const a = c.golpe;
      if (!a || c.golpeNome !== p.g) { c.preparo = null; return; }
      if (p.solto) return;
      // A bola saiu: o clipe passa pelo contato NESTE quadro (se ainda faltava muito, salta pro contato — o toque
      // não espera o pé).
      if (toqueAgora === j.f.id) {
        // LEGACY 5 · F4: a força de verdade desmente o gesto armado (a agenda estimou por um destino que mudou): troca
        // pelo da matriz, já no contato — melhor perder o preparo que bater forte com o passe de chapa.
        const tq = q.toque;
        if (!this.semMatriz && tq?.forca !== undefined && DE_PE.has(p.g) && forcaDesmente(p.g, tq.forca, tq.chute)) {
          const longe = tq.x1 !== undefined && tq.z1 !== undefined ? Math.hypot(tq.x1 - j.x, tq.z1 - j.z) : 0;
          let g2 = this.golpeDaMatriz(!!tq.chute, tq.forca, Math.hypot(j.vx, j.vz), longe, e, j);
          if (!c.clipes[g2] && SUBSTITUTO[g2]) g2 = SUBSTITUTO[g2]!;
          if (c.clipes[g2] && g2 !== p.g) {
            const k2 = CLIPES[g2].contato ?? 0;
            this.golpe(c, g2, Math.max(0, k2 - dt * 0.5), 0.05);
            c.preparo = { ...p, g: g2, contato: k2, solto: true };
            return;
          }
        }
        p.solto = true; a.paused = false; a.setEffectiveTimeScale(1); a.time = Math.max(a.time, p.contato - dt * 0.5); return;
      }
      if (!this.semEsperaNova) {
        const tt = this.faltaPraTocar(c, j, q, dt);
        const resta = p.contato - a.time;
        c.esperaGolpe = tt === null || tt > resta + 0.1 ? (c.esperaGolpe ?? 0) + dt : 0;
        // a bola não vem agora: o corpo volta pra corrida e prepara de novo quando ela vier (sem marcar desistência)
        if (c.esperaGolpe > ESPERA_ARMADO && resta < 0.16) {
          a.paused = false; a.fadeOut(0.16); c.golpe = null; c.golpeNome = null; c.preparo = null; c.golpeAte = c.tempo; c.esperaGolpe = 0;
          this.golpesSoltos++;
          return;
        }
        // atrasa um pouco: a perna desce mais devagar em vez de parar no ar
        if (tt !== null && resta > 0.01) a.setEffectiveTimeScale(THREE.MathUtils.clamp(resta / Math.max(0.02, tt), 0.35, 1.6));
      }
      // O próximo passo do mixer passaria do contato e a bola não saiu: segura um pouco antes dele (sem voltar o clipe).
      if (a.paused || a.time + dt * a.getEffectiveTimeScale() >= p.contato - 0.004) { a.time = Math.max(a.time, Math.min(a.time + dt, p.contato - 0.004)); a.paused = true; c.golpeAte += dt; }
      // (LEGACY 5 · F3 ciclo 2: com quem bate a até 1,6 m da bola no 2D e a agenda ainda mostrando o toque dele, segura até 1,2 s —
      // desistir aqui deixava o toque, que vem logo, sem preparo nenhum)
      const aindaVem = !this.semSeguraNaBola && Math.hypot(q.bola.x - j.x, q.bola.z - j.z) <= 1.6 && !!q.agenda?.some((ag) => ag.id === j.f.id) && q.t !== undefined && q.t <= p.em + 1.2;
      if (q.t !== undefined && q.t > p.em + SEGURA_MAX && !aindaVem) {
        // A bola não saiu dele (outro chegou antes, a fila atrasou): volta pra corrida; o toque, se vier, sai normal.
        a.paused = false; a.fadeOut(0.15); c.golpe = null; c.golpeNome = null; c.preparo = null;
        this.desistiu.add(p.chave);
        if (this.desistiu.size > 80) this.desistiu = new Set([...this.desistiu].slice(-40));
      }
      return;
    }
    if (!q.agenda || q.t === undefined) return;
    // Ocupado com outro gesto: só o domínio e o FIM de um toque (já passou do contato) dão lugar ao próximo.
    // (ANIMAÇÕES · onda 2: e o BOTE de quem ficou com a bola — passou da estocada, o passe dele prepara; com os gestos
    //  voltando a tocar o bote segurava o corpo e o preparo do passe seguinte encurtava: F3 77,2 → 75,0%)
    const boteComBola = !this.semSeqNovo && (c.golpeNome === 'carrinho' || c.golpeNome === 'carrinho2') && !!c.golpe && c.golpe.time > (CLIPES[c.golpeNome].contato ?? 0) - 0.05 && q.dono?.id === j.f.id;
    if (c.golpe && c.golpeNome && !boteComBola && !INTERROMPIVEL.has(c.golpeNome) && !(DE_BOLA.has(c.golpeNome) && c.golpe.time > (CLIPES[c.golpeNome].contato ?? 0) + 0.12)) return;
    for (const ag of q.agenda) {
      if (ag.id !== j.f.id) continue;
      const chave = `${ag.id}|${ag.em.toFixed(2)}`;
      const naBola = Math.hypot(q.bola.x - j.x, q.bola.z - j.z) <= 2.5;   // (LEGACY 5 · F3: quem desistiu prepara de novo já chegando — 1,6 m era tarde pra jogada com hora)
      // Desistiu (a bola atrasou)? Só tenta de novo com a bola já no pé dele.
      if (this.desistiu.has(chave) && !naBola) continue;
      let g = this.golpeDaAgenda(ag, j, e, q);
      if (!c.clipes[g] && SUBSTITUTO[g]) g = SUBSTITUTO[g]!;
      if (!c.clipes[g]) return;
      const contato = CLIPES[g].contato ?? 0;
      const lead = Math.max(Math.min(contato, PREPARO_MAX[g] ?? 0.3), this.semEsperaNova ? 0 : PREPARO_LENTO[g] ?? 0);
      // (LEGACY 5 · F3 ciclo 2: `q.t` é o relógio interpolado — um passo do 2D atrás; o toque aparece no quadro um passo
      // antes da hora que a agenda dá nessa conta. Sem descontar, o clipe saltava 0,1 s no contato.)
      const em = ag.em - (this.semPassoNaAgenda ? 0 : PASSO_2D);
      let falta = em - q.t;
      // Atrasado (a hora passou e a bola não saiu): prepara só com quem bate já na bola — e segura até o toque.
      if (falta < 0.04) {
        if (!naBola) continue;
        // (LEGACY 5 · F3 ciclo 2: atrasado, o toque sai quando ele CHEGA na bola — o preparo começa pela chegada no 2D,
        // não ao entrar nos 2,5 m: começava cedo demais pra segurar e tarde demais pro gesto, e o clipe saltava)
        const chega = this.semChegada ? 0 : Math.max(0, Math.hypot(q.bola.x - j.x, q.bola.z - j.z) - 0.6) / Math.max(1.5, Math.hypot(j.vx, j.vz));
        if (chega > lead) continue;
        falta = Math.max(chega, Math.min(lead, 0.2));
      }
      if (!this.semEsperaNova) {
        const tt = this.faltaPraTocar(c, j, q, dt);
        if (tt === null || tt > lead) continue;
        falta = Math.max(falta, tt);
      }
      if (falta > lead || lead < 0.05) return;
      const f = Math.max(0.04, falta);
      this.golpe(c, g, Math.max(0, contato - f), Math.min(0.25, Math.max(0.06, f * 0.6)));
      // (o atrasado conta a espera a partir de agora)
      c.preparo = { g, contato, em: Math.max(em, q.t + f), solto: false, chave, desde: q.t };
      return;
    }
  }

  /**
   * S3: a passada de um clipe de corrida — quando o pé esquerdo pisa (o tornozelo mais baixo) e quanto dura um ciclo
   * (de uma pisada à próxima). Medido no próprio clipe, por porte, uma vez.
   */
  /** GASP: o corpo tem a corrida da Epic (só nesta máquina, com o mixamo/epic.glb). */
  private gasp(c: Corpo): boolean {
    return !this.semGasp && GASP_CORRE.every((k) => c.loco[k]) && !!c.loco.dispara;
  }
  /** GASP com o andar em 8 direções também: a passada inteira é da Epic. */
  private gaspAndar(c: Corpo): boolean { return !this.semGaspAndar && GASP_ANDA.every((k) => c.loco[k]); }
  /** Régua: só a corrida da Epic (SEM_GASP_ANDAR=1). */
  semGaspAndar = false;
  /** Régua: compara com a mistura antiga do Mixamo (SEM_GASP=1). */
  semGasp = false;
  /** Régua: o tranco de quem corre no corpo inteiro, como na F5 (SEM_CAMADA=1). */
  semCamada = false;
  /** Régua: sem a respiração em jogo (SEM_RESPIRA=1). */
  semRespira = false;
  /** Régua: o tombo congelado no chão, sem o Fallen Idle (SEM_NO_CHAO=1). */
  semNoChao = false;
  /** Chaves da bateria do corpo (docs/BATERIA-CORPO.md): cada correção desliga sozinha, pra medir uma por uma. */
  semBracoFora = typeof process !== 'undefined' && !!process.env?.SEM_BRACO_FORA;
  semMaoNaCoxa = typeof process !== 'undefined' && !!process.env?.SEM_MAO_COXA;
  semPernasSeparadas = typeof process !== 'undefined' && !!process.env?.SEM_PERNAS_SEPARADAS;
  /** O braço que vai para trás na corrida não sobe além do limite (SEM_OMBRO=1 = como era). */
  semOmbro = typeof process !== 'undefined' && !!process.env?.SEM_OMBRO;
  semColuna = typeof process !== 'undefined' && !!process.env?.SEM_COLUNA;
  semJoelhoFrente = typeof process !== 'undefined' && !!process.env?.SEM_JOELHO_FRENTE;
  semTornozelo = typeof process !== 'undefined' && !!process.env?.SEM_TORNOZELO;
  semRecuoDaBola = typeof process !== 'undefined' && !!process.env?.SEM_RECUO_BOLA;
  semGiroSuave = typeof process !== 'undefined' && !!process.env?.SEM_GIRO_SUAVE;
  semPassoCurto = typeof process !== 'undefined' && !!process.env?.SEM_PASSO_CURTO;
  semPiso = typeof process !== 'undefined' && !!process.env?.SEM_PISO;
  semPisoDoCorpo = typeof process !== 'undefined' && !!process.env?.SEM_PISO_CORPO;
  /** Chave: a passada do Mixamo contada pelo vale local (como era: o laço tocava só a 1ª fração). */
  /** BATERIA DO AMBIENTE: o corpo não atravessa a rede nem o poste (SEM_PALCO_SOLIDO=1 = como era). */
  semPalcoSolido = typeof process !== 'undefined' && !!process.env?.SEM_PALCO_SOLIDO;
  private palcoSolido(c: Corpo): void {
    if (this.semPalcoSolido) return;
    const s = (c.noGol ??= novoNoGol());
    posicaoSolida(c.raiz.position, s);
    if (s.recuo) c.raiz.position.x -= (c.raiz.position.x < 0 ? -1 : 1) * s.recuo;
    if (s.lado) c.raiz.position.z += s.lado;
  }
  semPassadaInteira = typeof process !== 'undefined' && !!process.env?.SEM_PASSADA_INTEIRA;
  private marchas = new Map<string, { inicio: number; ciclo: number; n: number } | null>();
  private marcha(c: Corpo, k: Loco): { inicio: number; ciclo: number; n: number } | null {
    const chave = `${c.tipo}|${k}`;
    if (this.marchas.has(chave)) return this.marchas.get(chave)!;
    const clip = c.clipes[k];
    let r: { inicio: number; ciclo: number; n: number } | null = null;
    let pe: THREE.Object3D | null = null;
    c.boneco.traverse((o) => { if (!pe && /LeftFoot$/.test(o.name)) pe = o; });
    if (clip && pe) {
      const m = new THREE.AnimationMixer(c.boneco);
      const a = m.clipAction(clip);
      a.play();
      // GASP (laços de 2–4 passadas, 06/12): amostra mais fina e a contagem por apoio; Mixamo (1 passada): como era.
      // BATERIA DO CORPO · P8 (12/12): a passada do Mixamo também se conta por APOIO. O vale local achava 2–5 "pisadas" num
      // laço de UMA passada (corrida, sprint, jog, passo lateral esquerdo…) e o clipe tocava só a 1ª fração e voltava — o
      // joelho dava um tranco a cada volta e a outra perna nunca pousava. Agora o laço toca inteiro (SEM_PASSADA_INTEIRA=1 = antes).
      const inteira = !this.semPassadaInteira;
      const epic = !!CLIPES[k].unreal || inteira;
      const n = epic ? Math.max(96, Math.round(clip.duration * 60)) : 96, alt: number[] = [], v = new THREE.Vector3();
      for (let i = 0; i < n; i++) { m.setTime((clip.duration * i) / n); c.raiz.updateMatrixWorld(true); alt.push(c.raiz.worldToLocal((pe as THREE.Object3D).getWorldPosition(v)).y); }
      a.stop(); m.uncacheRoot(c.boneco);
      const lo = Math.min(...alt), hi = Math.max(...alt), corte = lo + (hi - lo) * (epic ? 0.2 : 0.25);
      const vales: number[] = [];
      if (epic) {
        // Uma pisada por APOIO (com histerese: só conta de novo depois que o pé subiu de verdade, senão o rolar do
        // calcanhar pra ponta conta duas); o ponto é o fundo do apoio. O vale local, do Mixamo, achava 9–10 "pisadas"
        // num laço de 4: as passadas dos clipes misturados não batiam e o pé patinava.
        const alto = lo + (hi - lo) * 0.5, i0 = alt.indexOf(hi);
        let subiu = true;
        for (let j = 0; j < n; j++) {
          const i = (i0 + j) % n;
          if (alt[i]! > alto) subiu = true;
          else if (subiu && alt[i]! <= corte) {
            let f = i;
            for (let d = 1; d < n && alt[(i + d) % n]! <= alto; d++) if (alt[(i + d) % n]! < alt[f]!) f = (i + d) % n;
            vales.push(f); subiu = false;
          }
        }
        vales.sort((x, y) => x - y);
      } else {
        // pisadas: o fundo de cada vale abaixo do corte (o ciclo é fechado: o último vizinho do primeiro)
        for (let i = 0; i < n; i++) {
          const a0 = alt[(i - 1 + n) % n]!, a1 = alt[i]!, a2 = alt[(i + 1) % n]!;
          if (a1 <= corte && a1 <= a0 && a1 < a2) vales.push(i);
        }
      }
      if (vales.length) {
        const ciclo = vales.length > 1 ? clip.duration / vales.length : clip.duration;
        // (Mixamo: n = 1, toca só o 1º trecho, como sempre; GASP: todas as passadas do laço, em sequência)
        r = { inicio: (clip.duration * vales[0]!) / n, ciclo, n: epic ? vales.length : 1 };
      }
    }
    this.marchas.set(chave, r);
    return r;
  }

  /** Os ossos da perna de cada lado (por corpo). */
  private pernas = new WeakMap<Corpo, Record<'Left' | 'Right', { coxa: THREE.Object3D; canela: THREE.Object3D; pe: THREE.Object3D; ponta: THREE.Object3D } | null>>();
  private pernasDe(c: Corpo) {
    let p = this.pernas.get(c);
    if (!p) {
      const o: Record<string, THREE.Object3D> = {};
      c.boneco.traverse((b) => { const m = /(Left|Right)(UpLeg|Leg|Foot|ToeBase)$/.exec(b.name); if (m && !o[m[1]! + m[2]!]) o[m[1]! + m[2]!] = b; });
      const lado = (l: 'Left' | 'Right') => o[`${l}UpLeg`] && o[`${l}Leg`] && o[`${l}Foot`] && o[`${l}ToeBase`] ? { coxa: o[`${l}UpLeg`]!, canela: o[`${l}Leg`]!, pe: o[`${l}Foot`]!, ponta: o[`${l}ToeBase`]! } : null;
      p = { Left: lado('Left'), Right: lado('Right') };
      this.pernas.set(c, p);
    }
    return p;
  }

  /**
   * S3 — PÉ NO CHÃO: o pé chato no gramado (tornozelo e ponta baixos) fica TRAVADO onde pisou; o IK de duas juntas
   * leva o tornozelo de volta à trava (só no plano do chão — a altura é a do clipe). Solta quando o clipe levanta o
   * pé, quando a trava fica a mais de 18 cm (melhor deslizar que esticar a perna) e em qualquer golpe.
   * PIVÔ (28/11): na virada devagar (giro no lugar, troca de direção) o pé travado ficava pra trás e, solto, patinava
   * pelo gramado (P95 de 77 cm por apoio no giro devagar). Agora, a 12 cm do lugar em que o clipe quer o pé, ele dá
   * um PASSO de ajuste — levanta 9 cm e pousa no lugar novo em 0,15 s, um pé de cada vez — como um jogador gira.
   */
  private travarPes(c: Corpo, dt: number, ativo: boolean, vel = 0, ponta = false, soLado?: 'Left' | 'Right', plantio?: { x: number; z: number }): void {
    const pernas = this.pernasDe(c);
    c.raiz.updateMatrixWorld(true);
    // BATERIA DO CORPO · P5: corpo deitado (mergulho, carrinho, tombo) não afunda no gramado — a raiz sobe o que falta
    if (!this.semPisoDoCorpo) pisoDoCorpo(c.boneco, dt);
    // RODADA 4 — O QUADRIL DESCE (§ "pelvis drop" do PDF): a perna que não alcança o pé travado (esticada até o fim) puxa
    // o quadril pra baixo — até 6 cm, suave —, em vez de o tornozelo ficar curto e o pé deslizar. Usa o que faltou no
    // quadro anterior (o IK abaixo mede de novo).
    const quer = this.semQuadril || !ativo ? 0 : Math.min(QUEDA_MAX, c.quedaAlvo ?? 0);
    c.queda = (c.queda ?? 0) + (quer - (c.queda ?? 0)) * Math.min(1, dt * 12);
    c.quedaAlvo = 0;
    const desceu = c.queda > 0.002;
    // (o pé que não está travado não pode afundar no gramado junto com o quadril: guarda onde o clipe o deixou)
    if (desceu) for (const l of ['Left', 'Right'] as const) { const o = pernas[l]; if (o) o.pe.getWorldPosition(this.peAntes[l]); }
    const feito = { Left: false, Right: false };
    if (desceu) {
      const h = this.quadrilDe(c);
      if (h?.parent) {
        h.getWorldPosition(this.vQ); this.vQ.y -= c.queda;
        h.position.copy(h.parent.worldToLocal(this.vQ));
        h.updateMatrixWorld(true);
      }
    }
    // O pivô vale devagar (giro no lugar) e, correndo, só na virada rápida (> 270°/s): na corrida reta o clipe já pisa.
    const ry = c.raiz.rotation.y;
    let dr = ry - (c.angDosPes ?? ry);
    while (dr > Math.PI) dr -= Math.PI * 2;
    while (dr < -Math.PI) dr += Math.PI * 2;
    c.angDosPes = ry;
    // (GASP: o passo de ajuste vale em qualquer velocidade — soltar a ponta travada era o pé escorregando 20–40 cm)
    // (MOVIMENTO 2 · etapa 1: na janela do golpe o pé de apoio não dá passo de ajuste — plantou, segura até 50 cm)
    const plantado = !!plantio && !!soLado;
    const limite = plantado ? 0.5 : ponta ? 0.3 : 0.18;
    const pivo = !plantado && !this.semPivo && (ponta || vel < 3 || Math.abs(dr) / Math.max(1e-3, dt) > 4.7);
    for (const lado of ['Left', 'Right'] as const) {
      const o = pernas[lado];
      const t = c.pes[lado];
      const outro = c.pes[lado === 'Left' ? 'Right' : 'Left'];
      if (!o) continue;
      o.pe.getWorldPosition(this.vPe);
      o.ponta.getWorldPosition(this.vPonta);
      // (o quadril desceu: o pé do clipe desceu junto — a altura dele é a de antes)
      if (desceu) { this.vPe.y += c.queda; this.vPonta.y += c.queda; }
      // GASP (`ponta`): trava a PONTA do pé, não o tornozelo — no andar e na corrida dele o calcanhar sobe bem antes
      // de a ponta sair do chão (o tornozelo travado arrastava a ponta); o apoio vale até o tornozelo a 22 cm.
      const chato = ativo && (!soLado || lado === soLado) && this.vPe.y < (ponta ? 0.22 : 0.14) && this.vPonta.y < 0.06;
      const ref = ponta ? this.vPonta : this.vPe;
      // BATERIA DO CORPO · P11 (13/12): o corpo foi posto em outro lugar (corte de lance, reposição): a trava e o passo
      // ficaram no gramado de antes — a 48 m, o passo de ajuste esticava a perna pra lá e o pé subia a 1 m num quadro.
      // Trava a mais de 1 m do pé não é trava: esquece.
      if (!this.semTravaLonge && (t.on || t.peso > 0 || t.passo) && Math.hypot((t.passo ? t.passo.x0 : t.x) - ref.x, (t.passo ? t.passo.z0 : t.z) - ref.z) > TRAVA_LONGE) { t.passo = null; t.on = false; t.peso = 0; }
      if (t.passo) {
        if (!ativo) { t.passo = null; t.on = false; t.peso = 0; continue; }
        t.passo.s = Math.min(1, t.passo.s + dt / PASSO_DUR);
        // BATERIA DO CORPO · P6: o passo de ajuste sai de um ponto fixo no gramado; correndo (7 m/s) o corpo anda 1 m nos
        // 0,15 s do passo, a perna não alcança o ponto que ficou pra trás e o pé subia 30–50 cm no ar (o pior "correndo
        // no ar" da bateria, 90 cm com os dois pés). O ponto de saída agora acompanha o corpo: nunca a mais de 30 cm.
        if (!this.semPassoCurto) { const lx = t.passo.x0 - this.vPe.x, lz = t.passo.z0 - this.vPe.z, ld = Math.hypot(lx, lz); if (ld > PASSO_ATRAS) { t.passo.x0 = this.vPe.x + (lx * PASSO_ATRAS) / ld; t.passo.z0 = this.vPe.z + (lz * PASSO_ATRAS) / ld; } }
        const s = t.passo.s, sh = this.semPlantio || (c.golpeNome && VIRADAS.has(c.golpeNome)) ? s : Math.min(1, s * 1.3), e = sh * sh * (3 - 2 * sh);   // (chega no lugar antes de encostar: pousar ainda andando arrastava)
        this.vAlvo.set(t.passo.x0 + (this.vPe.x - t.passo.x0) * e, this.vPe.y + Math.sin(Math.PI * s) * PASSO_ALTURA, t.passo.z0 + (this.vPe.z - t.passo.z0) * e);
        { ikPerna(o.coxa, o.canela, o.pe, this.vAlvo); feito[lado] = true; }
        if (s >= 1) {
          t.passo = null;
          // pousa: travado onde o clipe quer o pé (ou solto, se o clipe já o levantou)
          if (chato) { t.on = true; t.x = ref.x; t.z = ref.z; t.peso = 1; } else { t.on = false; t.peso = 0; }
        }
        continue;
      }
      // (o apoio pousa À FRENTE: o corpo ainda passa por cima dele até o contato — como quem planta o pé ao lado da bola)
      if (chato && !t.on) { t.on = true; t.x = ref.x + (plantado ? plantio!.x : 0); t.z = ref.z + (plantado ? plantio!.z : 0); t.peso = Math.max(t.peso, 0.35); }
      if (!chato) t.on = false;
      t.peso += ((t.on ? 1 : 0) - t.peso) * Math.min(1, dt * (t.on ? 30 : 14));
      if (t.peso < 0.01) continue;
      const dx = t.x - ref.x, dz = t.z - ref.z, d = Math.hypot(dx, dz);
      // o passo de ajuste: devagar, travado, longe do lugar do clipe — e o outro pé no chão
      if (t.on && d > PASSO_LIMIAR && pivo && !outro.passo) {
        t.passo = { x0: this.vPe.x + dx * t.peso, z0: this.vPe.z + dz * t.peso, s: 0 };
        t.on = false;
        this.vAlvo.set(t.passo.x0, this.vPe.y, t.passo.z0);
        { ikPerna(o.coxa, o.canela, o.pe, this.vAlvo); feito[lado] = true; }
        continue;
      }
      // (GASP: a ponta segura até 30 cm esperando o passo de ajuste — soltar aos 18 escorregava)
      // GIRO DEVAGAR (06/12): passou do limite com o outro pé no ar — soltar era o pé voltar 30 cm num quadro, arrastado
      // no gramado (o rabo do P95 do giro devagar). Agora o pé espera o outro pousar (segura até 45 cm) e sai num PASSO.
      if (t.on && pivo && !this.semPassoNoLimite && d > limite) {
        if (!outro.passo || outro.passo.s > 0.7 || d > 0.45) {
          t.passo = { x0: this.vPe.x + dx * t.peso, z0: this.vPe.z + dz * t.peso, s: 0 };
          t.on = false;
          this.vAlvo.set(t.passo.x0, this.vPe.y, t.passo.z0);
          { ikPerna(o.coxa, o.canela, o.pe, this.vAlvo); feito[lado] = true; }
          continue;
        }
      } else if (d > limite) { t.on = false; if (d > Math.max(0.3, limite)) { t.peso = 0; continue; } }
      this.vAlvo.set(this.vPe.x + dx * t.peso, this.vPe.y, this.vPe.z + dz * t.peso);
      this.medirAlcance(c, o);
      { ikPerna(o.coxa, o.canela, o.pe, this.vAlvo); feito[lado] = true; }
    }
    if (desceu) for (const l of ['Left', 'Right'] as const) { const o = pernas[l]; if (o && !feito[l]) ikPerna(o.coxa, o.canela, o.pe, this.peAntes[l]); }
  }
  /** Régua: sem o joelho de quem bate contornar a perna de apoio (SEM_JOELHO_CONTORNA=1). */
  semJoelhoContorna = !!globalThis.process?.env?.SEM_JOELHO_CONTORNA;
  /** Régua: sem esquecer a trava que ficou longe depois de o corpo ser posto em outro lugar (SEM_TRAVA_LONGE=1). */
  semTravaLonge = !!globalThis.process?.env?.SEM_TRAVA_LONGE;
  /** Régua: o pé solta no limite em vez de dar o passo (como era antes do giro devagar, 06/12). */
  semPassoNoLimite = false;
  /** Régua: sem o passo de ajuste do pivô (como era antes). */
  semPivo = false;
  /** Régua: sem o quadril descendo. `pernaCurta`: o que faltou de perna em cada trava (m), depois da descida. */
  semQuadril = false;
  pernaCurta: number[] = [];
  private vQ = new THREE.Vector3();
  private peAntes = { Left: new THREE.Vector3(), Right: new THREE.Vector3() };
  private vQ2 = new THREE.Vector3();
  private quadris = new WeakMap<Corpo, THREE.Object3D | null>();
  private quadrilDe(c: Corpo): THREE.Object3D | null {
    if (!this.quadris.has(c)) { let h: THREE.Object3D | null = null; c.boneco.traverse((o) => { if (!h && /Hips$/.test(o.name)) h = o; }); this.quadris.set(c, h); }
    return this.quadris.get(c)!;
  }
  /** O quanto falta de perna pra chegar em `vAlvo` (guarda pro quadril descer no próximo quadro). */
  private medirAlcance(c: Corpo, o: { coxa: THREE.Object3D; canela: THREE.Object3D; pe: THREE.Object3D }): void {
    o.coxa.getWorldPosition(this.vQ); o.canela.getWorldPosition(this.vQ2);
    const la = this.vQ.distanceTo(this.vQ2);
    o.pe.getWorldPosition(this.vPonta);
    const lb = this.vQ2.distanceTo(this.vPonta);
    const sobra = this.vQ.distanceTo(this.vAlvo) - (la + lb) * 0.985;
    // o que o quadril precisa ter descido (desde a pose do clipe) pra esta perna alcançar
    const precisa = Math.max(0, (c.queda ?? 0) + sobra);
    c.quedaAlvo = Math.max(c.quedaAlvo ?? 0, precisa);
    if (this.medindo) this.pernaCurta.push(Math.max(0, sobra));
  }
  /** Régua liga: guarda o que faltou de perna em cada trava. */
  medindo = false;

  /**
   * RODADA 4 — A MÃO DO GOLEIRO NA BOLA (hand IK): perto do contato do mergulho/pegada, o braço (ombro → cotovelo →
   * mão) leva a mão até a bola — as duas na pegada, a mais perto no mergulho —, num sino de ±0,2 s em volta do contato.
   * Só se a bola está ao alcance (braço + 35 cm): a defesa que não chega continua não chegando.
   */
  private bracos = new WeakMap<Corpo, Record<'Left' | 'Right', { ombro: THREE.Object3D; cotovelo: THREE.Object3D; mao: THREE.Object3D } | null>>();
  private bracosDe(c: Corpo) {
    let b = this.bracos.get(c);
    if (!b) {
      const o: Record<string, THREE.Object3D> = {};
      c.boneco.traverse((x) => { const m = /(Left|Right)(Arm|ForeArm|Hand)$/.exec(x.name); if (m && !o[m[1]! + m[2]!]) o[m[1]! + m[2]!] = x; });
      const lado = (l: 'Left' | 'Right') => o[`${l}Arm`] && o[`${l}ForeArm`] && o[`${l}Hand`] ? { ombro: o[`${l}Arm`]!, cotovelo: o[`${l}ForeArm`]!, mao: o[`${l}Hand`]! } : null;
      b = { Left: lado('Left'), Right: lado('Right') };
      this.bracos.set(c, b);
    }
    return b;
  }
  semMaoNaBola = false;
  /** Régua do goleiro: true = como era antes (no gol, a mão ia na bola e o goleiro podia pegar/bloquear). */
  semGoleiroBatido = false;
  /** O chute que está voando agora vai entrar: o goleiro está batido (sem mão na bola). */
  private goleiroBatido = false;
  /** O último chute-que-entra que o goleiro já viu (uma reação por chute). */
  private chuteVisto = "";
  /** O chute que o goleiro ainda não viu (espera ele ganhar corpo animado, até 2,5 s). */
  private voaPendente: { lado: 'home' | 'away'; zAlvo: number; xAlvo: number; dist: number; desde: number } | null = null;
  /** NOITE DE FINAL: a fila do hino — parados ficam de pé, pés juntos, mão no peito, olhando à frente. */
  hino = false;
  private forcaHino = new WeakMap<object, number>();
  /** Régua: no quadro do contato, a mão mais perto da bola (m) — antes e depois do IK. */
  maoNaBola: { antes: number; depois: number; g: string; bx?: number; gx?: number; bvx?: number; defesa?: boolean }[] = [];
  /** Régua: o mergulho em curso é uma DEFESA que o 2D marcou (a bola vem na mão) — o resto é chute pra fora/gol. */
  private mergulhoEhDefesa = false;
  /** O relógio do último mergulho decidido (a defesa do 2D não decide outro por cima, pro mesmo chute). */
  private mergulhoEm = -9;
  private vMao = new THREE.Vector3();
  private vBolaM = new THREE.Vector3();
  /** ANIMAÇÕES · onda 1 (10/12): a janela da defesa — a menor distância mão–bola (antes e depois da IK) por mergulho. */
  private janelaDaMao = new WeakMap<Corpo, { g: string; antes: number; depois: number; defesa: boolean; bx: number; gx: number; bvx: number; golpe: object }>();
  /** Chave: sem a mão que segue a bola na janela da defesa (o de antes: só no instante do contato do clipe). */
  semMaoNaJanela = typeof process !== 'undefined' && !!process.env?.SEM_MAO_JANELA;
  private maoNaBolaDoGoleiro(c: Corpo, bola: { x: number; z: number; h?: number }, dt: number): void {
    const g = c.golpeNome;
    const jan = this.janelaDaMao.get(c);
    // (a janela fechou — outro golpe, ou passou dela: a régua guarda a menor distância do mergulho)
    const fecha = () => { const j1 = this.janelaDaMao.get(c); if (j1 && this.medindo) this.maoNaBola.push({ antes: j1.antes, depois: j1.depois, g: j1.g, bx: j1.bx, gx: j1.gx, bvx: j1.bvx, defesa: j1.defesa }); this.janelaDaMao.delete(c); };
    if (jan && (!c.golpe || c.golpe !== jan.golpe)) fecha();
    if (!c.golpe || !g || !MAOS_DO_GOLEIRO.has(g)) return;
    if (this.goleiroBatido) return;   // no gol a mão não vai na bola: o voo do clipe passa perto e não chega
    const contato = c.contatoAtual ?? CLIPES[g].contato ?? 0, tc = c.golpe.time;
    // (LEGACY 5 · F2: no mergulho da defesa a mão FICA na bola do contato até a queda — 0,1 s antes até 0,5 s depois)
    const segura = c.contatoAtual !== undefined && tc >= contato - 0.1 && tc <= contato + 0.5;
    const u = (tc - contato) / 0.2;
    let peso = segura ? 1 : Math.exp(-u * u * 2);
    const noContato = tc >= contato && tc - dt < contato;
    // ANIMAÇÕES · onda 1: na janela da DEFESA (0,3 s antes do contato até 0,6 s depois) a mão vai na bola sempre que ela
    // entra no alcance do braço — o contato do clipe caía 0,06–0,12 s antes da bola chegar, fora do alcance, e a IK
    // desistia (régua: mão a 2,1 m da bola nas defesas, 4 de 51 a ≤ 25 cm).
    const naJanela = !this.semMaoNaJanela && this.mergulhoEhDefesa && tc >= contato - 0.3 && tc <= contato + 0.6;
    if (!naJanela && jan) fecha();
    if (peso < 0.02 && !noContato && !naJanela) return;
    const b = this.bracosDe(c);
    this.vBolaM.set(bola.x - C / 2, bola.h ?? 0, bola.z - L / 2);
    const lados = (['Left', 'Right'] as const).filter((l) => b[l]);
    const dist = (l: 'Left' | 'Right') => b[l]!.mao.getWorldPosition(this.vMao).distanceTo(this.vBolaM);
    const antes = lados.length ? Math.min(...lados.map(dist)) : 9;
    if (naJanela && lados.length) {
      // o peso cresce com a bola chegando: fora do alcance + 0,6 m = 0; no alcance = 1 (o braço vai ao encontro dela)
      const l0 = lados.reduce((a, l) => (dist(l) < dist(a) ? l : a));
      const br0 = b[l0]!;
      br0.ombro.getWorldPosition(this.vQ); br0.cotovelo.getWorldPosition(this.vQ2);
      const alc = this.vQ.distanceTo(this.vQ2) + this.vQ2.distanceTo(br0.mao.getWorldPosition(this.vMao));
      const folga = this.vQ.distanceTo(this.vBolaM) - alc;
      peso = Math.max(peso, THREE.MathUtils.clamp(1 - folga / 0.6, 0, 1));
    }
    const ambas = g === 'pega' || g === 'gkPegaAlto' || g === 'gkBloqueio' || g === 'pega2' || g === 'gkScoop';
    const usar = ambas ? lados : lados.length ? [lados.reduce((a, l) => (dist(l) < dist(a) ? l : a))] : [];
    if (!this.semMaoNaBola) {
      // as mãos lado a lado na bola (11 cm do centro, no eixo do corpo)
      const ex = Math.cos(c.raiz.rotation.y) * 0.11, ez = -Math.sin(c.raiz.rotation.y) * 0.11;
      for (const l of usar) {
        const br = b[l]!;
        br.ombro.getWorldPosition(this.vQ); br.cotovelo.getWorldPosition(this.vQ2);
        const alcance = this.vQ.distanceTo(this.vQ2) + this.vQ2.distanceTo(br.mao.getWorldPosition(this.vMao));
        const sx = ambas ? (l === 'Left' ? 1 : -1) : 0;
        this.vAlvo.set(this.vBolaM.x + ex * sx, this.vBolaM.y, this.vBolaM.z + ez * sx);
        // (LEGACY 5 · F2: no mergulho da defesa o braço estica até a bola — o voo do clipe chega a 40–50 cm dela)
        if (this.vQ.distanceTo(this.vAlvo) > alcance + (c.contatoAtual !== undefined || naJanela ? 0.55 : 0.35)) continue;
        // a mão vai da pose do clipe até a bola pelo peso do sino
        this.vAlvo.sub(this.vMao).multiplyScalar(peso).add(this.vMao);
        ikPerna(br.ombro, br.cotovelo, br.mao, this.vAlvo);
      }
    }
    const depois = lados.length ? Math.min(...lados.map(dist)) : 9;
    if (this.medindo && (naJanela || noContato)) {
      const j0 = this.janelaDaMao.get(c);
      if (!j0) this.janelaDaMao.set(c, { g, antes, depois, defesa: this.mergulhoEhDefesa, bx: bola.x, gx: c.raiz.position.x + C / 2, bvx: this.vBola.x, golpe: c.golpe });
      else { j0.antes = Math.min(j0.antes, antes); if (depois < j0.depois) { j0.depois = depois; j0.bx = bola.x; j0.gx = c.raiz.position.x + C / 2; j0.bvx = this.vBola.x; } }
      if (!naJanela) fecha();
    }
  }
  /**
   * LEGACY 5 · F2 — A BOLA PRESA. Com a bola nas mãos (o 2D a leva na altura do peito enquanto ele é o dono), as duas
   * mãos ficam NELA até ele soltar: antes a IK só valia no instante do contato e depois a bola flutuava a 40 cm delas.
   * `peso` entra e sai suave (0,15 s), pra não estalar no fim da pega ou na reposição.
   */
  private segura = new Map<Corpo, number>();
  semSegurar = false;
  private segurarBola(c: Corpo, bola: { x: number; z: number; h?: number }, comBola: boolean, dt: number): void {
    const alvo = comBola && !this.semSegurar ? 1 : 0;
    let p = this.segura.get(c) ?? 0;
    p += Math.sign(alvo - p) * Math.min(Math.abs(alvo - p), dt / 0.15);
    this.segura.set(c, p);
    if (p < 0.01) return;
    const b = this.bracosDe(c);
    this.vBolaM.set(bola.x - C / 2, bola.h ?? 0, bola.z - L / 2);
    // BATERIA DO CORPO · P13 (13/12): a bola presa do 2D fica no centro do goleiro — as mãos iam até ela por dentro do
    // peito (a "bola dentro do corpo" da bateria: 80% era o pega2 depois da pegada). A bola presa vai à FRENTE do peito,
    // na altura em que veio (entre o quadril e o peito), e o palco a desenha ali (`bolaPresa`).
    if (!this.semBolaNaFrente && b.Left && b.Right) {
      // a frente do TRONCO (ombros e quadril), não a da raiz: no pega2 o corpo gira e se curva sobre a bola
      const h = this.quadrilDe(c), pe = this.pernasDe(c);
      if (h && pe.Left && pe.Right) {
        b.Left.ombro.getWorldPosition(this.vOmbroE); b.Right.ombro.getWorldPosition(this.vOmbroD);
        pe.Left.coxa.getWorldPosition(this.vQ); pe.Right.coxa.getWorldPosition(this.vQ2);
        this.vLado.subVectors(this.vOmbroE, this.vOmbroD).add(this.vQ).sub(this.vQ2);
        h.getWorldPosition(this.vQ);
        this.vMeioOmbro.addVectors(this.vOmbroE, this.vOmbroD).multiplyScalar(0.5);
        this.vEixo.subVectors(this.vMeioOmbro, this.vQ);
        const alto = this.vEixo.length();
        this.vFrente.crossVectors(this.vLado, this.vEixo);   // (esquerda × cima = frente)
        // (só com o tronco de pé ou curvado: deitado depois do mergulho, a frente aponta pro chão e o braço entrava na grama)
        if (alto > 0.15 && this.vEixo.y / alto > 0.5 && this.vFrente.lengthSq() > 1e-6) {
          this.vFrente.normalize(); this.vEixo.multiplyScalar(1 / alto);
          // na altura (ao longo do tronco) em que a bola veio, entre a barriga e o peito; dali, à frente
          this.vQ2.copy(this.vBolaM).setY(this.vBolaM.y + RAIO_BOLA_M).sub(this.vQ);
          const k = THREE.MathUtils.clamp(this.vQ2.dot(this.vEixo) / alto, 0.25, 0.75);
          this.vQ2.copy(this.vQ).addScaledVector(this.vEixo, k * alto).addScaledVector(this.vFrente, BOLA_NA_FRENTE);
          this.vQ2.y = Math.max(this.vQ2.y, RAIO_BOLA_M);
          // (a bola chega antes das mãos: na metade do caminho delas ela já está na frente do peito)
          const pb = THREE.MathUtils.smoothstep(p, 0, 0.5);
          this.bolaPresa = { x: this.vQ2.x, y: this.vQ2.y, z: this.vQ2.z, peso: pb };
          this.vBolaM.lerp(this.vQ2.setY(this.vQ2.y - RAIO_BOLA_M), pb);
        }
      }
    }
    const ex = Math.cos(c.raiz.rotation.y) * 0.11, ez = -Math.sin(c.raiz.rotation.y) * 0.11;
    for (const l of ['Left', 'Right'] as const) {
      const br = b[l];
      if (!br) continue;
      const sx = l === 'Left' ? 1 : -1;
      br.mao.getWorldPosition(this.vMao);
      this.vAlvo.set(this.vBolaM.x + ex * sx, this.vBolaM.y, this.vBolaM.z + ez * sx).sub(this.vMao).multiplyScalar(p).add(this.vMao);
      ikPerna(br.ombro, br.cotovelo, br.mao, this.vAlvo);
    }
  }
  /** A bola presa nas mãos do goleiro neste quadro (centro, m, no mundo) e o quanto ela já está nelas (0–1); o palco desenha a bola ali. */
  bolaPresa: { x: number; y: number; z: number; peso: number } | null = null;
  private vOmbroE = new THREE.Vector3(); private vOmbroD = new THREE.Vector3(); private vLado = new THREE.Vector3(); private vMeioOmbro = new THREE.Vector3(); private vEixo = new THREE.Vector3(); private vFrente = new THREE.Vector3();
  /** Régua: a bola presa fica onde o 2D a põe, no centro do goleiro (SEM_BOLA_NA_FRENTE=1). */
  semBolaNaFrente = !!globalThis.process?.env?.SEM_BOLA_NA_FRENTE;
  /**
   * LEGACY 5 · F3 — O PÉ NA BOLA. No fim do preparo (0,12 s antes do contato) até logo depois dele, o IK de duas juntas
   * leva o pé que bate (o que está mais perto da bola) até ela: a ponta do pé no centro da bola, vinda do lado do corpo.
   * O peso sobe suave no preparo, fica 1 no contato e devolve em 0,1 s. Bola a mais de 1,3 m da ponta: o clipe manda
   * (esticar a perna até lá seria pior que errar).
   */
  semPeNaBola = !!globalThis.process?.env?.SEM_PE_NA_BOLA;
  peNaBolaVisto: { antes: number; depois: number; g: Golpe }[] = [];
  private peNaBola(c: Corpo, bola: { x: number; z: number; h?: number }, dt: number): void {
    const g = c.golpeNome;
    if (this.semPeNaBola || !c.golpe || !g || !DE_PE.has(g)) return;
    const contato = CLIPES[g].contato ?? 0, tc = c.golpe.time;
    const ANTES = 0.12, DEPOIS = 0.03, SAI = 0.1;
    if (tc < contato - ANTES || tc > contato + DEPOIS + SAI) return;
    const u = tc < contato ? (tc - (contato - ANTES)) / ANTES : tc <= contato + DEPOIS ? 1 : 1 - (tc - contato - DEPOIS) / SAI;
    const peso = THREE.MathUtils.clamp(u, 0, 1) ** 2 * (3 - 2 * THREE.MathUtils.clamp(u, 0, 1));
    if (peso < 0.01) return;
    const pernas = this.pernasDe(c);
    this.vBolaM.set(bola.x - C / 2, (bola.h ?? 0) + 0.11, bola.z - L / 2);
    let melhor: NonNullable<typeof pernas.Left> | null = null, dMelhor = Infinity;
    this.pontoDoContato(c, g);
    const bate = this.semEsperaNova ? null : this.peQueBate.get(this.chaveDoGolpe(c, g));   // (o pé que chuta, não o de apoio que está mais perto)
    for (const l of ['Left', 'Right'] as const) {
      const p = pernas[l];
      if (!p || (bate && l !== bate)) continue;
      const d = p.ponta.getWorldPosition(this.vPonta).distanceTo(this.vBolaM);
      if (d < dMelhor) { dMelhor = d; melhor = p; }
    }
    if (!melhor || dMelhor > 1.3) return;
    const noContato = tc >= contato && tc - dt < contato;
    // a ponta vai ao centro da bola recuado 6 cm pro lado do corpo (o peito do pé encosta nela)
    melhor.pe.getWorldPosition(this.vPe); melhor.ponta.getWorldPosition(this.vPonta);
    c.raiz.getWorldPosition(this.vQ);
    this.vQ2.set(this.vQ.x - this.vBolaM.x, 0, this.vQ.z - this.vBolaM.z);
    if (this.vQ2.lengthSq() > 1e-6) this.vQ2.normalize().multiplyScalar(0.06);
    // alvo do tornozelo = bola − (ponta − tornozelo) + recuo
    this.vAlvo.copy(this.vBolaM).sub(this.vPonta).add(this.vPe).add(this.vQ2);
    this.vAlvo.y = Math.max(this.vAlvo.y, 0.07);
    this.vAlvo.sub(this.vPe).multiplyScalar(peso).add(this.vPe);
    ikPerna(melhor.coxa, melhor.canela, melhor.pe, this.vAlvo);
    if (noContato && this.medindo) this.peNaBolaVisto.push({ antes: dMelhor, depois: melhor.ponta.getWorldPosition(this.vPonta).distanceTo(this.vBolaM), g });
  }
  semFreioNoGolpe = false;
  /** MOVIMENTO 2 · etapa 1: metade do que o corpo ainda anda até o freio do contato (m) — o quanto o pé pousa à frente. */
  private plantioDe(c: Corpo, vx: number, vz: number): { x: number; z: number } {
    const g = c.golpeNome!, resta = Math.max(0, (CLIPES[g].contato ?? 0) + FREIO_DEPOIS_DE - (c.golpe?.time ?? 0));
    let x = vx * resta * 0.5, z = vz * resta * 0.5; const d = Math.hypot(x, z);
    if (d > 0.4) { x *= 0.4 / d; z *= 0.4 / d; }
    return { x, z };
  }
  semPlantio = !!globalThis.process?.env?.SEM_PLANTIO;
  /** Régua: o golpe armado espera congelado, como antes de 12/12. `golpesSoltos`: quantos voltaram pra corrida. */
  semEsperaNova = !!globalThis.process?.env?.SEM_ESPERA_NOVA;
  golpesSoltos = 0;
  semChegada = !!globalThis.process?.env?.SEM_CHEGADA;
  semPassoNaAgenda = !!globalThis.process?.env?.SEM_PASSO_AGENDA;
  semSeguraNaBola = !!globalThis.process?.env?.SEM_SEGURA_NA_BOLA;
  semTravaNoGolpe = !!globalThis.process?.env?.SEM_TRAVA_GOLPE;
  semPivoNoGolpe = !!globalThis.process?.env?.SEM_PIVO_GOLPE;
  freioNoGolpe = !globalThis.process?.env?.SEM_FREIO_GOLPE;
  /** LEGACY 5 · F3: a janela do pé de apoio plantado no golpe de pé (0,15 s antes do contato até 0,12 s depois). */
  private noApoioDoGolpe(c: Corpo): boolean {
    const g = c.golpeNome;
    if (!c.golpe || !g || !DE_PE.has(g)) return false;
    const contato = CLIPES[g].contato ?? 0, tc = c.golpe.time;
    return tc >= contato - 0.15 && tc <= contato + 0.12;
  }
  /** A janela do freio: do contato (a bola já saiu — frear antes tirava o pé dela) até o fim da janela do apoio + 0,1 s. */
  private freiaNoGolpe(c: Corpo): boolean {
    const g = c.golpeNome;
    if (!c.golpe || !g || !DE_PE.has(g)) return false;
    const contato = CLIPES[g].contato ?? 0, tc = c.golpe.time;
    return tc >= contato + FREIO_DEPOIS_DE && tc <= contato + FREIO_ATE;
  }
  /** O pé de apoio (o mais longe da bola) na janela do golpe; fora dela, nenhum. */
  private peDeApoio(c: Corpo, bola: { x: number; z: number; h?: number }): 'Left' | 'Right' | null {
    if (this.semFreioNoGolpe || !this.noApoioDoGolpe(c)) return null;
    const p = this.pernasDe(c);
    if (!p.Left || !p.Right) return null;
    if (!this.semPlantio) { this.pontoDoContato(c, c.golpeNome!); const b = this.peQueBate.get(this.chaveDoGolpe(c, c.golpeNome!)); if (b) return b === 'Left' ? 'Right' : 'Left'; }
    this.vBolaM.set(bola.x - C / 2, 0, bola.z - L / 2);
    const dl = p.Left.ponta.getWorldPosition(this.vPonta).distanceTo(this.vBolaM), dr = p.Right.ponta.getWorldPosition(this.vPonta).distanceTo(this.vBolaM);
    return dl > dr ? 'Left' : 'Right';
  }
  /** LEGACY 5 · F3: no lateral as duas mãos seguram a bola até ela sair (o clipe solta onde quer; a bola é do 2D). */
  private maosNoLateral(c: Corpo, bola: { x: number; z: number; h?: number }, _dt: number): void {
    if (this.semPeNaBola || !c.golpe || c.golpeNome !== 'lateral') return;
    const contato = CLIPES.lateral.contato ?? 0, tc = c.golpe.time;
    const SAI = 0.12;
    if (tc > contato + SAI) return;
    const peso = tc <= contato ? 1 : 1 - (tc - contato) / SAI;
    const b = this.bracosDe(c);
    this.vBolaM.set(bola.x - C / 2, (bola.h ?? 0) + 0.11, bola.z - L / 2);
    const ex = Math.cos(c.raiz.rotation.y) * 0.11, ez = -Math.sin(c.raiz.rotation.y) * 0.11;
    for (const l of ['Left', 'Right'] as const) {
      const br = b[l];
      if (!br) continue;
      const sx = l === 'Left' ? 1 : -1;
      br.mao.getWorldPosition(this.vMao);
      if (this.vMao.distanceTo(this.vBolaM) > 1.2) continue;
      this.vAlvo.set(this.vBolaM.x + ex * sx, this.vBolaM.y, this.vBolaM.z + ez * sx).sub(this.vMao).multiplyScalar(peso).add(this.vMao);
      ikPerna(br.ombro, br.cotovelo, br.mao, this.vAlvo);
    }
  }
  private vPe = new THREE.Vector3();
  private vPonta = new THREE.Vector3();
  private vAlvo = new THREE.Vector3();

  /** Onde fica o osso do contato no segundo do contato, no espaço da raiz (por porte e gesto; medido no clipe). */
  private contatoLocal = new Map<string, THREE.Vector3 | null>();
  /** MOVIMENTO 2 · etapa 1: o pé que bate na bola em cada golpe (do clipe): o outro é o apoio do começo ao fim. */
  private peQueBate = new Map<string, 'Left' | 'Right'>();
  private pontoDoContato(c: Corpo, g: Golpe): THREE.Vector3 | null {
    const k = this.chaveDoGolpe(c, g);
    if (this.contatoLocal.has(k)) return this.contatoLocal.get(k)!;
    const clip = this.clipeDe(c, g);
    let ponto: THREE.Vector3 | null = null;
    if (clip) {
      const ossos: Record<string, THREE.Object3D> = {};
      c.boneco.traverse((o) => { const m = /(LeftToeBase|RightToeBase|Head)$/.exec(o.name); if (m && !ossos[m[1]!]) ossos[m[1]!] = o; });
      const contato = Math.min(CLIPES[g].contato ?? 0, clip.duration);
      // O clipe sozinho num mixer de medida: o pé que CHUTA é o que mais anda logo antes do contato.
      const m = new THREE.AnimationMixer(c.boneco);
      const a = m.clipAction(clip);
      a.play();
      const em = (t: number, n: string) => { m.setTime(t); c.raiz.updateMatrixWorld(true); return c.raiz.worldToLocal(ossos[n]!.getWorldPosition(new THREE.Vector3())); };
      if (g === 'cabeceio' || g === 'cabeceioAlto') ponto = ossos.Head ? em(contato, 'Head') : null;
      else if (ossos.LeftToeBase && ossos.RightToeBase) {
        const antes = Math.max(0, contato - 0.08);
        const l0 = em(antes, 'LeftToeBase'), r0 = em(antes, 'RightToeBase');
        const l1 = em(contato, 'LeftToeBase'), r1 = em(contato, 'RightToeBase');
        ponto = l1.distanceTo(l0) > r1.distanceTo(r0) ? l1 : r1;
        this.peQueBate.set(k, ponto === l1 ? 'Left' : 'Right');
      }
      a.stop();
      m.uncacheRoot(c.boneco);
    }
    this.contatoLocal.set(k, ponto);
    return ponto;
  }

  /** E2: a raiz desenhada escorrega pra o osso do contato encontrar a bola (só no gesto preparado, com a bola perto). */
  private warpDoContato(c: Corpo, j: QuadroDoPalco['jogadores'][number], q: QuadroDoPalco, ang: number, dt: number): void {
    const p = c.preparo;
    let ax = 0, az = 0;
    if (p && COM_WARP.has(p.g) && q.t !== undefined && Math.hypot(q.bola.x - j.x, q.bola.z - j.z) < 2.5) {
      const local = this.pontoDoContato(c, p.g);
      if (local) {
        const cs = Math.cos(ang), sn = Math.sin(ang);
        // osso do contato no mundo (relativo à raiz), girado pelo corpo: x' = x·cos + z·sin; z' = −x·sin + z·cos
        const ox = local.x * cs + local.z * sn, oz = -local.x * sn + local.z * cs;
        let dx = q.bola.x - ox - j.x - c.freio.x, dz = q.bola.z - oz - j.z - c.freio.z;
        const d = Math.hypot(dx, dz);
        if (d > WARP_MAX) { dx *= WARP_MAX / d; dz *= WARP_MAX / d; }
        const u = p.solto ? 1 : THREE.MathUtils.clamp((q.t - p.desde) / Math.max(0.05, p.em - p.desde), 0, 1);
        const k = u * u * u * (u * (u * 6 - 15) + 10);
        ax = dx * k; az = dz * k;
      }
    }
    // Entra rápido (o preparo é curto) e devolve em ~0,3 s depois do toque.
    const r = 1 - Math.exp(-dt * (ax || az ? 18 : 9));
    c.warp.x += (ax - c.warp.x) * r;
    c.warp.z += (az - c.warp.z) * r;
  }

  /**
   * VIRADAS: o giro do quadril do clipe ao longo do tempo (rad, desenrolado, relativo ao início), medido uma vez no clipe
   * original (o redirecionado gira igual).
   */
  private yaws = new Map<Golpe, (t: number) => number>();
  private yawDoClipe(g: Golpe): (t: number) => number {
    let f = this.yaws.get(g);
    if (f) return f;
    const tr = this.clipes[g]?.tracks.find((k) => /Hips\.quaternion$/.test(k.name));
    if (!tr) { f = () => 0; this.yaws.set(g, f); return f; }
    const ip = tr.createInterpolant();
    const dur = this.clipes[g]!.duration, n = Math.max(2, Math.round(dur * 30));
    const q = new THREE.Quaternion(), v = new THREE.Vector3();
    const ys: number[] = [];
    let ant = 0, acc = 0;
    for (let i = 0; i <= n; i++) {
      const r = ip.evaluate((dur * i) / n);
      v.set(0, 0, 1).applyQuaternion(q.set(r[0]!, r[1]!, r[2]!, r[3]!));
      const y = Math.atan2(v.x, v.z);
      // (ABSOLUTO: começa no rumo do quadril no 1º quadro — o clipe pode começar torto, e a raiz desconta isso também)
      if (i) acc += difAng(y, ant); else acc = y;
      ant = y;
      ys.push(acc);
    }
    f = (t: number) => { const u = THREE.MathUtils.clamp(t / dur, 0, 1) * n, i = Math.floor(u); return ys[Math.min(n, i)]! + ((ys[Math.min(n, i + 1)]! - ys[Math.min(n, i)]!) * (u - i)); };
    this.yaws.set(g, f);
    return f;
  }

  /**
   * §8 do PDF: "remover yaw global do esqueleto preservando articulação relativa do quadril e aplicar curva extraída ao
   * visualRoot". Cada chave do quadril perde o giro em torno do eixo vertical; o clipe passa a pisar sempre de frente e
   * quem gira é a raiz (pela curva medida antes). Sem isso, ao sair da mistura o quadril voltava 140–220° pelo caminho
   * curto e o corpo girava ao contrário (a régua: pé patinando P95 42 cm no giro devagar).
   */
  private tirarGiro(g: Golpe): void {
    const tr = this.clipes[g]?.tracks.find((k) => /Hips\.quaternion$/.test(k.name));
    if (!tr) return;
    const q = new THREE.Quaternion(), qy = new THREE.Quaternion(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < tr.values.length; i += 4) {
      q.fromArray(tr.values, i);
      v.set(0, 0, 1).applyQuaternion(q);
      q.premultiply(qy.setFromAxisAngle(Y, -Math.atan2(v.x, v.z)));
      q.toArray(tr.values, i);
    }
  }

  /**
   * §8 do PDF — VIRADAS E MUDANÇAS DE DIREÇÃO. Separa o rumo do corpo do clipe: quando o rumo que o jogo quer fica longe
   * do corpo (a bola passou pra trás de quem está parado, quem corre inverte), toca o clipe de virada e a raiz desenhada
   * desconta o giro do quadril — os pés pisam como no clipe e o corpo termina de frente pro rumo. Frenagem: quem
   * corre e para de repente.
   */
  private talvezVirar(c: Corpo, j: QuadroDoPalco['jogadores'][number], e: Estado, q: QuadroDoPalco, vel: number, dt: number): void {
    if (this.semViradas) return;
    const { alvo } = rumoQuerido(j, q, e.ang);
    const d = difAng(alvo, e.ang), ad = Math.abs(d);
    const acel = dt > 0 ? (vel - c.vAntes) / dt : 0;
    // A diferença tem que DURAR (0,15 s): o rumo querido pisca quando a bola cruza a frente de alguém.
    c.querVirar = ad > 1.2 || (vel > 3.2 && ad > 0.75) ? (c.querVirar ?? 0) + dt : 0;
    if (c.querVirar < 0.15 && !(acel < -9)) return;
    let g: Golpe | null = null;
    if (vel < 0.8) { if (ad > 2.3) g = d < 0 ? 'giro180' : 'giro180E'; else if (ad > 1.2) g = d < 0 ? 'giro90' : 'giro90E'; }
    else if (vel > 2.4 && ad > 2.4) g = d < 0 ? 'virada180' : 'virada180E';
    // (só o corte pra esquerda: o da direita, medido, patina 36 cm — P95 — contra 5 cm do outro; ver docs/MATCH-DIRECTOR-2.md)
    else if (vel > 3.2 && ad > 0.75 && ad < 1.7 && d > 0 && !this.semCorteDireita) g = 'viradaCorrendoE';
    else if (vel > 3.2 && ad > 0.75 && ad < 1.7 && d < 0 && this.comCorteDireita) g = 'viradaCorrendo';
    // (frenagem de verdade: vinha a mais de 5 m/s e perde mais de 9 m/s² — o clipe para no lugar; disparada à toa, patinava)
    if (!g && acel < -9 && c.vAntes > 5 && vel < 4.5 && ad < 0.6) g = 'freia';
    if (!g || !c.clipes[g]) return;
    // RODADA 4: só vira se a virada CABE — o que o ponto anda no tempo do clipe (na velocidade de agora) menos o que o
    // clipe anda não pode passar do atraso máximo. Cortar a virada no meio (o ponto fugiu) fazia o pé saltar.
    if (!this.semFreio) {
      const def0 = CLIPES[g];
      // (a janela tocada é de `contato` a `contato + max` — o GASP corre 1,1 s antes de virar: medir do 0 recusava tudo)
      const i0 = def0.contato ?? 0, dur = Math.min(c.clipes[g].duration, i0 + (def0.max ?? 9)) - i0;
      const anda = this.andarDoClipe(c, g), D1 = anda(i0 + dur), D0 = anda(i0);
      const a0 = e.ang - (this.yawDoClipe(g)(i0) - this.yawDoClipe(g)(0));
      const cs = Math.cos(a0), sn = Math.sin(a0), Dx = D1.x - D0.x, Dz = D1.z - D0.z;
      const wx = Dx * cs + Dz * sn, wz = -Dx * sn + Dz * cs;
      if (Math.hypot(j.vx * dur - wx, j.vz * dur - wz) > this.freioTeto * 0.8) { this.viradasRecusadas++; return; }
    }
    c.querVirar = 0;
    // (entra em 0,2 s: com a entrada de 0,06 s dos toques, o pé saltava de lugar ao trocar a corrida pela virada)
    this.golpe(c, g, undefined, 0.2);
    const def = CLIPES[g];
    const yaw = this.yawDoClipe(g);
    const ini = c.golpe!.time;
    const fim = Math.min(c.clipes[g].duration, (def.contato ?? 0) + (def.max ?? 9));
    const y0 = yaw(ini);
    // O corpo gira EXATAMENTE o que o clipe gira (os pés do clipe ficam plantados); o que faltar até o rumo querido, o ímã
    // (virarCorpo) completa depois. Na frenagem, o corpo segue de frente.
    const total = yaw(fim) - y0;
    c.virada = { a0: e.ang, delta: g === 'freia' ? 0 : total, y0, total, fim, t0: c.tempo, dur: Math.max(0.2, fim - ini), x0: c.freio.x, z0: c.freio.z, ini };
    this.viradas++;
  }
  /** Régua: viradas tocadas e o interruptor (SEM_VIRADAS=1 = como antes). */
  viradas = 0;
  /**
   * 29/11 desligado (o corpo andava com o ponto e o clipe pisava no lugar: 35 cm de pé patinando na virada). RODADA 4
   * (29/11) RELIGADO: o corpo desenhado anda o que o CLIPE anda (root motion do pé plantado, `andarDoClipe`), o atraso
   * pro ponto é devolvido devagar, e a virada só sai se couber no atraso máximo. Pé na virada P95 35 → ~9 cm.
   */
  semViradas = false;
  /** MOVIMENTO 2 · etapa 2: o corpo em pé na curva, como antes de 12/12; e o ouvinte da régua. */
  semDeitar = !!globalThis.process?.env?.SEM_DEITAR;
  deitaVisto?: (lado: number, frente: number) => void;
  /** Régua: sem o freio de desenho da virada (o corpo anda com o ponto, como na Rodada 3). */
  semFreio = false;
  /**
   * Rodada 4: o atraso máximo do corpo desenhado na virada (m) e a pressa de devolvê-lo (1/s). Varredura na régua
   * (40 partidas): 1,6/3,5 → C5 11,8 cm; 0,6/1,5 → 12,2; 1,0/1,2 com "só vira se cabe" → 11,1 (sem viradas: 10,9).
   */
  freioTeto = 1.0;
  /** Chave: a passada do Mixamo trava o tornozelo (o de antes). */
  semPontaMixamo = typeof process !== 'undefined' && !!process.env?.SEM_PONTA_MIXAMO;
  /** F8 onda 4 (10/12): SEM_PASSO = sem o andar do Mixamo (devagar, o trote em câmera lenta, como antes) — pra régua comparar. */
  semPasso = typeof process !== 'undefined' && !!process.env?.SEM_PASSO;

  /** Chave: o caído anda com o ponto do 2D (o de antes). */
  semChaoPlantado = typeof process !== 'undefined' && !!process.env?.SEM_CHAO_PLANTADO;
  freioVolta = 1.2;
  /** Régua: o maior atraso de desenho visto (m) e as viradas cortadas no teto. */
  freioMax = 0;
  viradasCortadas = 0;
  viradasRecusadas = 0;
  /** Régua: o corte correndo pra direita (desligado) e a esquerda. */
  comCorteDireita = false;
  semCorteDireita = false;

  /**
   * RODADA 4 — quanto o clipe ANDA (m, no referencial do corpo no início, x = esquerda, z = frente), ao longo do tempo.
   * Os clipes "no lugar" do Mixamo tiraram o deslocamento; ele volta pelo pé plantado: a cada amostra, o pé mais baixo
   * fica parado no gramado e a raiz anda o contrário do que ele anda no corpo. O giro é o da curva do quadril (a raiz
   * desenhada gira igual). Medido uma vez por porte e clipe.
   */
  private andares = new Map<string, (t: number) => { x: number; z: number }>();
  private andarDoClipe(c: Corpo, g: Golpe): (t: number) => { x: number; z: number } {
    const chave = `${c.tipo}|${g}`;
    let f = this.andares.get(chave);
    if (f) return f;
    const clip = c.clipes[g];
    const ossos: Record<string, THREE.Object3D> = {};
    c.boneco.traverse((o) => { const m = /(LeftToeBase|RightToeBase)$/.exec(o.name); if (m && !ossos[m[1]!]) ossos[m[1]!] = o; });
    if (!clip || !ossos.LeftToeBase || !ossos.RightToeBase) { f = () => ({ x: 0, z: 0 }); this.andares.set(chave, f); return f; }
    const yaw = this.yawDoClipe(g);
    const dur = clip.duration, n = Math.max(2, Math.round(dur * 60));
    const m = new THREE.AnimationMixer(c.boneco);
    const a = m.clipAction(clip);
    a.play();
    const rx = c.raiz.rotation.y, px = c.raiz.position.clone();
    c.raiz.rotation.y = 0; c.raiz.position.set(0, 0, 0);
    const v = new THREE.Vector3();
    const pe = (t: number, nome: string) => {
      c.raiz.updateMatrixWorld(true);
      const l = c.raiz.worldToLocal(ossos[nome]!.getWorldPosition(v));
      const th = yaw(t) - yaw(0), cs = Math.cos(th), sn = Math.sin(th);
      return { x: l.x * cs + l.z * sn, z: -l.x * sn + l.z * cs, y: l.y };
    };
    const xs: number[] = [0], zs: number[] = [0];
    let ant: Record<string, { x: number; z: number; y: number }> | null = null;
    for (let i = 0; i <= n; i++) {
      const t = (dur * i) / n;
      m.setTime(t);
      const agora = { LeftToeBase: pe(t, 'LeftToeBase'), RightToeBase: pe(t, 'RightToeBase') };
      if (ant) {
        const lado = agora.LeftToeBase.y < agora.RightToeBase.y ? 'LeftToeBase' : 'RightToeBase';
        // só conta se o pé está mesmo no chão (ponta baixa) — no ar (salto, troca de pé), a raiz segue o passo anterior
        const noChao = agora[lado].y < 0.08;
        let dx = noChao ? -(agora[lado].x - ant[lado]!.x) : (xs.length > 1 ? xs[xs.length - 1]! - xs[xs.length - 2]! : 0);
        let dz = noChao ? -(agora[lado].z - ant[lado]!.z) : (zs.length > 1 ? zs[zs.length - 1]! - zs[zs.length - 2]! : 0);
        const lim = (9 * dur) / n, d = Math.hypot(dx, dz);
        if (d > lim) { dx *= lim / d; dz *= lim / d; }
        xs.push(xs[xs.length - 1]! + dx); zs.push(zs[zs.length - 1]! + dz);
      }
      ant = agora;
    }
    a.stop(); m.uncacheRoot(c.boneco);
    c.raiz.rotation.y = rx; c.raiz.position.copy(px);
    f = (t: number) => { const u = THREE.MathUtils.clamp(t / dur, 0, 1) * n, i = Math.floor(u), k = Math.min(n, i + 1), w = u - i; return { x: xs[i]! + (xs[k]! - xs[i]!) * w, z: zs[i]! + (zs[k]! - zs[i]!) * w }; };
    this.andares.set(chave, f);
    return f;
  }
  /** Régua: quantos gestos de comportamento entraram, por tipo. */
  gestosVistos: Record<string, number> = {};
  /** Rodada 4: em quantos segundos a bola chega na linha do goleiro (a do gol, se a régua pedir o jeito antigo). */
  semChegaNoGoleiro = false;
  private chegaNoGoleiro(xGoleiro: number, xBola: number, xGol: number, vx: number): number {
    if (Math.abs(vx) <= 2) return 0.35;
    const x = this.semChegaNoGoleiro ? xGol : xGoleiro;
    return THREE.MathUtils.clamp((x - xBola) / vx, 0, 1.6);
  }
  /** Régua: sem o mergulho no tempo da bola (o goleiro voa na hora do chute, como antes). */
  semMergulhoNaHora = false;
  /** Régua: sem animation LOD (todos os corpos a cada quadro). */
  semLod = true;   // desligado: a régua mostrou pé deslizando (correndo) ou ~1% de ganho (parado) — ver docs/MATCH-DIRECTOR-2.md
  /** Quadros em que o esqueleto foi atualizado × pulados (o LOD). */
  lodConta = { feitos: 0, pulados: 0 };

  /** Régua: cada mergulho — o gesto e quanto a bola levou pra chegar (s). */
  mergulhoVisto: { g: Golpe; chega: number; lateral?: number; batido?: boolean; h?: number }[] = [];
  /** Régua (F2): desligar "nunca mergulha no alcance" (antes × depois). */
  semPegaNoAlcance = false;
  /** O mergulho do goleiro esperando a bola chegar (Rodada 3: o contato do clipe cai na chegada da bola, não no chute). */
  private defesaVista = '';
  private mergulhos = new Map<Corpo, { g: Golpe; em: number; xGol: number; atraso?: number; contato?: number }>();
  private bolaAnt: { x: number; z: number; h: number } | null = null;
  private vBola = { x: 0, z: 0, h: 0 };

  /** Rodada 3: COMPORTAMENTO — quem pede a bola, o zagueiro que organiza, quem reclama da falta. Só desenho. */
  private comport = new Map<string, { g: Gesto; desde: number; ate: number }>();
  private relogio = 0;
  /** ANIMAÇÕES · onda 3: o último chute que não entrou ainda (quem, de que lado, quando; `chega` = a bola no goleiro). */
  private chuteDe: { id: string; lado: 'home' | 'away'; t: number; chega?: number } | null = null;
  /** Chave: sem os momentos (cartão, chute defendido, chute pra fora) — o de antes. */
  semMomentos = typeof process !== 'undefined' && !!process.env?.SEM_MOMENTOS;
  /** F8 · bateria do Mixamo (10/12): SEM_BATERIA=1 = sem o tropeço, a queda correndo, a dor, o ofegante e a reclamação nova. */
  semBateria = typeof process !== 'undefined' && !!process.env?.SEM_BATERIA;
  /** O companheiro de linha mais perto de `id` (até `raio` m), ou null. */
  private companheiroPerto(q: QuadroDoPalco, id: string, raio: number): string | null {
    const eu = q.jogadores.find((p) => p.f.id === id);
    if (!eu) return null;
    let melhor: string | null = null, md = raio;
    for (const p of q.jogadores) {
      if (p.f.lado !== eu.f.lado || p.f.id === id || p.f.slot === 'gol') continue;
      const d = Math.hypot(p.x - eu.x, p.z - eu.z);
      if (d < md) { md = d; melhor = p.f.id; }
    }
    return melhor;
  }
  private marcarGesto(id: string, v: { g: Gesto; desde: number; ate: number }): void {
    this.comport.set(id, v);
    this.gestosVistos[v.g] = (this.gestosVistos[v.g] ?? 0) + 1;
  }
  private gestoAgora(id: string): Gesto | null {
    const v = this.comport.get(id);
    return v && v.desde <= this.relogio && v.ate > this.relogio ? v.g : null;
  }
  private atualizarComportamento(q: QuadroDoPalco, novos: NonNullable<QuadroDoPalco['gestos']>): void {
    const t = this.relogio;
    for (const [id, v] of this.comport) if (v.ate < t) this.comport.delete(id);
    // Falta: quem fez protesta (depois do carrinho); o companheiro mais perto de quem caiu reclama da entrada.
    for (const gs of novos) {
      if (gs.g === 'falta') this.marcarGesto(gs.id, { g: 'reclama', desde: t + 1.3, ate: t + 3.4 });
      // ANIMAÇÕES · onda 3: o cartão — quem levou reclama (braços abertos); o companheiro mais perto leva a mão na cabeça.
      if (gs.g === 'cartao' && !this.semMomentos) {
        this.marcarGesto(gs.id, { g: 'reclama', desde: t, ate: t + 2.4 });
        const viu = this.companheiroPerto(q, gs.id, 16);
        if (viu) this.marcarGesto(viu, { g: 'frustra', desde: t + 0.4, ate: t + 2.2 });
      }
      if (gs.g === 'tombo') {
        const vit = q.jogadores.find((p) => p.f.id === gs.id);
        const perto = vit && q.jogadores.filter((p) => p.f.lado === vit.f.lado && p.f.id !== vit.f.id && p.f.slot !== 'gol')
          .map((p) => ({ p, d: Math.hypot(p.x - vit.x, p.z - vit.z) })).filter((x) => x.d < 14).sort((a, b) => a.d - b.d)[0];
        if (perto) this.marcarGesto(perto.p.f.id, { g: 'reclama', desde: t + 0.5, ate: t + 2.6 });
      }
    }
    // ANIMAÇÕES · onda 3: O CHUTE QUE NÃO ENTROU. Defendido: quem chutou se frustra quando a bola chega no goleiro e um
    // companheiro do goleiro aplaude a defesa. Pra fora: quem chutou se frustra e, um em dois, um companheiro aplaude a
    // tentativa. Gol (festa/chute que entra): nada aqui — a festa cuida.
    const ch = this.chuteDe;
    if (ch && !this.semMomentos) {
      if (q.festa || q.chuteEntra) this.chuteDe = null;
      else {
        if (q.defesa && ch.chega === undefined) ch.chega = t + q.defesa.falta;
        const fim = ch.chega !== undefined ? ch.chega + 0.4 : ch.t + 1.6;
        if (t >= fim) {
          this.chuteDe = null;
          const ate = t + 2.2;
          this.marcarGesto(ch.id, { g: 'frustra', desde: t, ate });
          if (ch.chega !== undefined) {
            const gk = q.jogadores.find((p) => p.f.lado !== ch.lado && p.f.slot === 'gol');
            const fa = gk && this.companheiroPerto(q, gk.f.id, 30);
            if (fa) this.marcarGesto(fa, { g: 'aplaude', desde: t + 0.2, ate });
          } else if (hash(`${ch.id}|${Math.floor(ch.t)}`) % 2 === 0) {
            const am = this.companheiroPerto(q, ch.id, 25);
            if (am) this.marcarGesto(am, { g: 'aplaude', desde: t + 0.3, ate });
          }
        }
      }
    }
    if (q.festa) return;
    const ativos = [...this.comport.values()];
    const dono = q.dono ? q.jogadores.find((p) => p.f.id === q.dono!.id) : null;
    if (!dono) return;
    // Pede a bola: o companheiro mais livre à frente (9–30 m de quem tem a bola, devagar), um por vez.
    if (!ativos.some((v) => v.g === 'pedeBola')) {
      let melhor: string | null = null, folgaMax = 5;
      for (const p of q.jogadores) {
        if (p.f.lado !== dono.f.lado || p.f.id === dono.f.id || p.f.slot === 'gol') continue;
        const d = Math.hypot(p.x - dono.x, p.z - dono.z);
        if (d < 9 || d > 30 || Math.hypot(p.vx, p.vz) > 4.5) continue;
        if ((dono.f.lado === 'home' ? p.x - dono.x : dono.x - p.x) < -4) continue;
        let folga = 99;
        for (const o of q.jogadores) if (o.f.lado !== p.f.lado) folga = Math.min(folga, Math.hypot(o.x - p.x, o.z - p.z));
        if (folga > folgaMax) { folgaMax = folga; melhor = p.f.id; }
      }
      // (nem todo livre pede: um em cada três janelas de 2 s, pelo sorteio dele — o mesmo a cada partida)
      if (melhor && hash(`${melhor}|${Math.floor(t / 2)}`) % 3 === 0) this.marcarGesto(melhor, { g: 'pedeBola', desde: t, ate: t + 1.3 });
    }
    // O zagueiro organiza a linha quando o rival chega com a bola a 32 m do gol dele.
    if (!ativos.some((v) => v.g === 'aponta')) {
      const gx = dono.f.lado === 'home' ? C : 0;
      if (Math.abs(gx - dono.x) < 32) {
        const zag = q.jogadores.filter((p) => p.f.lado !== dono.f.lado && /^zag/i.test(p.f.slot) && Math.hypot(p.vx, p.vz) < 3)
          .sort((a, b) => Math.hypot(a.x - dono.x, a.z - dono.z) - Math.hypot(b.x - dono.x, b.z - dono.z))[1];
        if (zag && hash(`${zag.f.id}|${Math.floor(t / 3)}`) % 2 === 0) this.marcarGesto(zag.f.id, { g: 'aponta', desde: t, ate: t + 1.8 });
      }
    }
  }

  private alvoOlhar = new THREE.Vector3();
  /** O último gesto do coreógrafo já tocado (pelo `seq`) e os jeitos já usados (um toque cada). */
  private seqGesto = 0;
  /** Chave: o seq dos gestos que não recomeça (o de antes). */
  semSeqNovo = typeof process !== 'undefined' && !!process.env?.SEM_SEQ_NOVO;
  private toqueVisto = -1;
  private jeitoUsado = new Set<string>();
  private jeitoDe(q: QuadroDoPalco, id: string): 'lateral' | 'cobranca' | 'mao' | null {
    const j = q.jeitos?.find((x) => x.id === id);
    if (!j) return null;
    const k = `${id}|${j.g}|${j.ate}`;
    if (this.jeitoUsado.has(k)) return null;
    this.jeitoUsado.add(k);
    if (this.jeitoUsado.size > 60) this.jeitoUsado = new Set([...this.jeitoUsado].slice(-30));
    return j.g;
  }

  /**
   * `foco`: pra onde a câmera olha (mundo, centro do campo na origem) e quem ela destaca —
   * o corpo animado vai pra quem está NA TELA, não só pra quem está perto da bola.
   */
  atualizar(q: QuadroDoPalco, dt: number, foco?: { id: string | null; x: number; z: number }): void {
    if (!this.pronto) return;
    this.bolaPresa = null;
    const bola = q.bola;
    if (!q.chuteEntra && !q.festa) this.goleiroBatido = false;
    // (o chute visto vale só enquanto a bola voa: pênaltis e chutes repetem o mesmo ponto de entrada)
    if (!q.chuteEntra) this.chuteVisto = "";
    this.relogio += dt;
    // A velocidade da bola no desenho (o mergulho do goleiro mede quando ela chega).
    if (this.bolaAnt && dt > 0) { const r = Math.min(1, dt * 20); this.vBola.x += ((bola.x - this.bolaAnt.x) / dt - this.vBola.x) * r; this.vBola.z += ((bola.z - this.bolaAnt.z) / dt - this.vBola.z) * r; this.vBola.h += (((bola.h ?? 0) - this.bolaAnt.h) / dt - this.vBola.h) * r; }
    this.bolaAnt = { x: bola.x, z: bola.z, h: bola.h ?? 0 };

    // 1) Quem recebe corpo animado: os n mais perto do que a câmera mostra (com folga pra não trocar à toa).
    // O destacado e o dono da bola vêm primeiro.
    const fx = foco ? foco.x + C / 2 : bola.x, fz = foco ? foco.z + L / 2 : bola.z;
    // S5 — QUEM VAI TOCAR GANHA O CORPO ANTES: o próximo da agenda (1,2 s), a mira e quem recebe entram na frente,
    // junto do destacado e do dono (25% dos toques eram de quem ganhava o corpo < 0,5 s antes — a troca aparecia e
    // não dava tempo de preparar o gesto).
    const vem = new Set<string>();
    for (const ag of q.agenda ?? []) if (q.t === undefined || ag.em - q.t < 1.2) vem.add(ag.id);
    if (q.mira) vem.add(q.mira.id);
    if (q.recebe) vem.add(q.recebe.id);
    // Onda 1 — o goleiro nunca fica sem corpo quando a bola chega na área dele (chute, voo pendente ou bola a < 28 m
    // do gol): sem corpo animado ele perdia o aviso do chute e ficava parado no gol (27% dos gols em 06/12).
    for (const gx of [0, C]) {
      const perto = Math.abs(bola.x - gx) < 28 || (q.chuteEntra && Math.abs(q.chuteEntra.x - gx) < 6) || (this.voaPendente && Math.abs(this.voaPendente.xAlvo - gx) < 6);
      if (!perto) continue;
      const gk = q.jogadores.filter((p) => p.f.slot === 'gol').sort((a, b) => Math.abs(a.x - gx) - Math.abs(b.x - gx))[0];
      if (gk) vem.add(gk.f.id);
    }
    const dist = q.jogadores.map((j) => ({
      j,
      d: j.f.id === foco?.id || j.f.id === q.dono?.id ? -2 : vem.has(j.f.id) ? -1 : Math.min(Math.hypot(j.x - fx, j.z - fz), Math.hypot(j.x - bola.x, j.z - bola.z) + 4),
    })).sort((a, b) => a.d - b.d);
    const rank = new Map(dist.map((v, i) => [v.j.f.id, i]));
    for (const c of this.corpos) {
      if (c.dono && (rank.get(c.dono) ?? 99) >= Math.min(this.n, this.limite) + 3) { c.dono = null; c.raiz.visible = false; }
    }
    const comCorpo = new Set(this.corpos.map((c) => c.dono).filter(Boolean) as string[]);
    let novosVestidos = 0;
    for (const { j, d } of dist.slice(0, Math.min(this.n, this.limite) + (this.limite < this.n ? 0 : 2))) {
      if (comCorpo.has(j.f.id)) continue;
      // vestir alguém pela 1ª vez sobe texturas: no máximo um por quadro (o destacado, o dono e quem vai tocar não esperam)
      if (d >= 0 && novosVestidos > 0) break;
      const e = this.estado(j.f.id, j.f.lado, j.f.slot === 'gol'); if (j.f.canhoto !== undefined) e.canhoto = j.f.canhoto;
      let livre = this.corpoLivre(j.f, e);
      if (!livre && d < 0) {
        // O destacado nunca fica com o corpo leve: toma o corpo de quem está mais longe do foco.
        const cabe = (c: Corpo) => c.tipo === 'xbot' || (c.tipo === 'goleiro') === e.goleiro;
        const vitima = this.corpos.filter((c) => c.dono && cabe(c)).sort((a, b) => (rank.get(b.dono!) ?? 99) - (rank.get(a.dono!) ?? 99))[0];
        if (vitima) { comCorpo.delete(vitima.dono!); vitima.dono = null; vitima.raiz.visible = false; livre = this.corpoLivre(j.f, e); }
      }
      if (!livre) continue;
      livre.camada?.stop(); livre.camada = null; livre.camadaNome = null; livre.folego = 0;
      livre.golpe?.stop(); livre.golpe = null; livre.golpeNome = null; livre.preparo = null; livre.warp.x = livre.warp.z = 0; livre.pes.Left.on = livre.pes.Right.on = false; livre.pes.Left.peso = livre.pes.Right.peso = 0;
      livre.olhar.vivo = false; livre.incl = 0; livre.vAntes = 0;
      livre.fase = this.leve?.fase(j.f.id) ?? livre.fase;   // a passada continua de onde o corpo leve estava
      livre.virada = null; livre.freio.x = livre.freio.z = 0; livre.lodAcc = 0; livre.noGol = undefined; this.mergulhos.delete(livre);
      if (livre.tipo !== 'xbot' && !livre.vestidos.has(j.f.id)) novosVestidos++;
      this.vestir(livre, j.f, e, j.apagado);
      comCorpo.add(j.f.id);
    }

    // 2) A bola saiu do pé de alguém? Um quadro depois, a direção dela diz o que foi.
    const donoAgora = q.dono ? q.jogadores.find((j) => j.f.id === q.dono!.id) : null;
    if (this.donoAntes && this.donoAntes.id !== donoAgora?.f.id) this.soltura = { ...this.donoAntes, espera: 0 };
    // O toque novo diz QUEM bateu (o chute da fila sai do pé de quem chegou na bola, que pode não ser o dono de antes).
    // (quem tocou NESTE quadro: solta o golpe que estava preparado e segurando no contato)
    const toqueAgora = q.toque && q.toque.seq !== this.toqueVisto ? q.toque.id : null;
    if (q.toque && q.toque.seq !== this.toqueVisto) {
      this.toqueVisto = q.toque.seq;
      const quem = q.toque.id ? q.jogadores.find((j) => j.f.id === q.toque!.id) : null;
      if (quem && Math.hypot(quem.x - q.toque.x, quem.z - q.toque.z) < 3) this.soltura = { id: quem.f.id, lado: quem.f.lado, x: q.toque.x, z: q.toque.z, h: this.soltura?.h ?? bola.h, espera: 0, forca: q.toque.forca, chute: q.toque.chute };
    }
    this.donoAntes = donoAgora ? { id: donoAgora.f.id, lado: donoAgora.f.lado, x: bola.x, z: bola.z, h: bola.h } : null;
    let gatilho: { id: string; g: Golpe; dir: number | null; forca?: number; chute?: boolean } | null = null;
    let goleiroVoa: { lado: 'home' | 'away'; zAlvo: number; xAlvo: number; dist: number } | null = null;
    if (this.soltura) {
      const s = this.soltura;
      const dx = bola.x - s.x, dz = bola.z - s.z;
      if (Math.hypot(dx, dz) > 0.15 || ++s.espera > 4) {
        const gx = s.lado === 'home' ? C : 0;
        const rumo = (gx - s.x) * dx > 0;
        const zNoGol = Math.abs(dx) > 0.01 ? s.z + (dz * (gx - s.x)) / dx : s.z;
        // (LEGACY 5 · F7: a soltura vista pela troca de dono não trazia a força — o toque do mesmo jogador no quadro traz)
        if (s.forca === undefined && q.toque?.id === s.id) { s.forca = q.toque.forca; s.chute = s.chute || q.toque.chute; }
        // ESTUDO DA CRONOLOGIA (15/12): quem diz se é chute é o 2D (`toque.chute`). Só pela direção, o goleiro voava em
        // passe, cruzamento e ponte rumo ao gol (3 por partida, sem chute nenhum). A geometria vale sozinha só quando o 2D
        // não disse nada. `GOLEIRO_PELA_GEOMETRIA=1` = antes.
        const chute = rumo && Math.abs(gx - s.x) < 34 && Math.abs(zNoGol - L / 2) < 6 && (s.chute !== false || GOLEIRO_PELA_GEOMETRIA);
        // O jeito do toque (Fase A): lateral com a mão, cobrança de pênalti/falta, goleiro com a bola na mão ou no
        // chão, chute em velocidade. Sem jeito marcado: cabeceio (bola alta), chute (rumo ao gol) ou passe.
        const quem = q.jogadores.find((p) => p.f.id === s.id);
        const longe = Math.hypot(dx, dz) > 0.05 ? Math.hypot((q.recebe?.x ?? bola.x) - s.x, (q.recebe?.z ?? bola.z) - s.z) : 0;
        const jeito = this.jeitoDe(q, s.id);
        const corre = quem ? Math.hypot(quem.vx, quem.vz) : 0;
        const g: Golpe = jeito === 'lateral' ? 'lateral'
          : jeito === 'cobranca' ? (cobrancaDeVerdade(chute || !!s.chute, s.forca) ? 'cobranca' : this.golpeDaMatriz(chute || !!s.chute, s.forca, corre, longe, this.estados.get(s.id), quem))
          : jeito === 'mao' ? (longe > 32 ? 'chutao' : 'maoGoleiro')
          // Acima da cabeça (~1,75 m) só alcança saltando: o cabeceio com salto (se veio no pacote).
          // Bola no alto, rumo ao gol, de costas pro gol: a bicicleta (Rodada 3).
          : s.h > 1.45 && chute && Math.abs(difAng(this.estados.get(s.id)?.ang ?? 0, Math.atan2(gx - s.x, L / 2 - s.z))) > 2.0 ? 'bicicleta'
          : s.h > 1.75 ? 'cabeceioAlto'
          : s.h > 1.1 ? 'cabeceio'
          : quem?.f.slot === 'gol' && !chute ? (longe < 22 ? 'rolaGoleiro' : 'chute')
          : this.golpeDaMatriz(chute || !!s.chute, s.forca, corre, longe, this.estados.get(s.id), quem);
        gatilho = { id: s.id, g, dir: Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : null, forca: s.forca, chute: chute || !!s.chute };
        if (chute && quem?.f.slot !== 'gol') this.chuteDe = { id: s.id, lado: s.lado, t: this.relogio };
        if (chute) goleiroVoa = { lado: s.lado === 'home' ? 'away' : 'home', zAlvo: zNoGol, xAlvo: gx, dist: Math.abs(gx - s.x) };
        this.soltura = null;
      }
    }
    // O GOLEIRO SEMPRE VÊ O CHUTE QUE ENTRA (fundador 06/12): a soltura acima depende de ver o pé de quem chutou a
    // menos de 3 m da bola; quando falha, o goleiro nem se mexia (81% dos gols na régua do goleiro). O quadro diz que
    // o chute vai entrar: uma vez por chute, ele reage.
    if (q.chuteEntra && !this.semGoleiroBatido) {
      const k = `${q.chuteEntra.x.toFixed(1)}|${q.chuteEntra.z.toFixed(1)}`;
      if (goleiroVoa) this.chuteVisto = k;
      else if (k !== this.chuteVisto) {
        this.chuteVisto = k;
        const gx = q.chuteEntra.x > C / 2 ? C : 0;
        // quem defende é o goleiro mais perto desse gol (os lados trocam no intervalo)
        const gk = q.jogadores.filter((p) => p.f.slot === 'gol').sort((a, b) => Math.abs(a.x - gx) - Math.abs(b.x - gx))[0];
        if (gk) goleiroVoa = { lado: gk.f.lado, zAlvo: q.chuteEntra.z, xAlvo: gx, dist: Math.abs(gx - bola.x) };
      }
    }

    // LEGACY 5 · F2: O GOLEIRO SEMPRE VÊ A DEFESA — igual ao chute que entra: o quadro diz que o chute é dele (a defesa do
    // 2D), uma vez por chute ele reage (a soltura falhava e ele ficava parado com a bola passando a 2 m: régua D2).
    if (q.defesa && !goleiroVoa && !this.semPegaNoAlcance) {
      const k = `d|${(q.toque?.seq ?? 0)}`;
      if (k !== this.defesaVista && this.chuteVisto !== k) {
        this.defesaVista = k;
        const gk = q.jogadores.filter((p) => p.f.slot === 'gol').sort((a, b) => Math.abs(a.x - q.defesa!.x) - Math.abs(b.x - q.defesa!.x))[0];
        // (ANIMAÇÕES · onda 1: e nem com o goleiro já no mergulho deste chute — o seq do toque mudava e ele decidia de novo)
        const jaMergulhou = !this.semMaoNaJanela && this.relogio - this.mergulhoEm < 1.5;
        if (gk && !this.mergulhos.size && !this.voaPendente && !jaMergulhou) goleiroVoa = { lado: gk.f.lado, zAlvo: q.defesa.z, xAlvo: gk.f.lado === 'home' ? 0 : C, dist: Math.abs(gk.x - bola.x) };
      }
    } else if (goleiroVoa && q.defesa) this.defesaVista = `d|${(q.toque?.seq ?? 0)}`;
    if (goleiroVoa) this.voaPendente = { ...goleiroVoa, desde: this.relogio };
    // (a festa do coreógrafo começa com a bola ainda no ar: só apaga o aviso quando ela já entrou)
    if (this.voaPendente && ((q.festa && !q.chuteEntra) || this.relogio - this.voaPendente.desde > 2.5)) this.voaPendente = null;
    const voa = this.voaPendente;

    // 2b) Os gestos novos do coreógrafo (desarme, falta, tombo, domínio): cada um toca uma vez, em quem tem corpo animado.
    // ANIMAÇÕES · onda 2 (10/12): o seq volta pra trás = outro coreógrafo (partida nova, filme, replay) — recomeça a conta.
    // Antes o 3D guardava o seq da partida anterior e ignorava todo gesto da seguinte até passar dele: tranco, tombo,
    // roleta e coxa tocavam 0 vezes na régua (o 2D pedia 24 mil quadros de tranco).
    const ultimoSeq = q.gestos?.length ? q.gestos[q.gestos.length - 1]!.seq : 0;
    if (!this.semSeqNovo && q.gestos?.length && ultimoSeq < this.seqGesto) this.seqGesto = ultimoSeq;   // (os que já estavam lá são de antes da troca)
    const novos = (q.gestos ?? []).filter((g) => g.seq > this.seqGesto);
    if (novos.length) this.seqGesto = novos[novos.length - 1]!.seq;
    this.atualizarComportamento(q, novos);

    // 3) Cada corpo: orientação, mistura de locomoção, golpes.
    for (const c of this.corpos) {
      if (!c.dono) continue;
      const j = q.jogadores.find((p) => p.f.id === c.dono);
      if (!j) { c.dono = null; c.raiz.visible = false; continue; }
      const e = this.estado(j.f.id, j.f.lado, j.f.slot === 'gol'); if (j.f.canhoto !== undefined) e.canhoto = j.f.canhoto;
      const u = c.mats[0]?.userData.u;
      if (u && (u.uLuz.value < 1) !== j.apagado) for (const m of c.mats) m.userData.u.uLuz.value = j.apagado ? 0.38 : 1;
      if (c.tipo !== 'xbot') this.luzDoAtleta(c, j.apagado);
      c.tempo += dt;
      const vel = Math.hypot(j.vx, j.vz);
      // O ÍMÃ (corpo.ts): quem vai chutar vira pro alvo, o goleiro nunca dá as costas pra bola, quem recebe
      // fica de frente pra ela, perto do lance todo mundo olha pro lance.
      // S2: no fim do toque (0,35 s depois do contato) o corpo fica de frente pra onde a bola foi — o ímã puxava
      // quem passa pra trás correndo de volta pra corrida em 0,1 s (o passe saía de costas).
      const seguindoToque = c.golpe && c.golpeNome && DE_BOLA.has(c.golpeNome) && c.golpe.time >= (CLIPES[c.golpeNome].contato ?? 0) && c.golpe.time < (CLIPES[c.golpeNome].contato ?? 0) + 0.35 && !c.preparo;
      if (c.angDoMergulho !== undefined && !(c.golpe && (c.golpeNome === 'defesaEsq' || c.golpeNome === 'defesaDir'))) c.angDoMergulho = undefined;
      if (c.angDoMergulho !== undefined) e.ang = c.angDoMergulho;
      else if (!seguindoToque && !c.virada) {
        // BATERIA DO CORPO · P7: o ímã puxa o corpo pro alvo com um ganho (até 16/s): alvo novo a 180° = 96° num quadro só
        // (447 giros > 35° por partida, quase todos no passo lateral e na diagonal). O giro agora tem teto de velocidade.
        const a = virarCorpo(e.ang, j, q, dt);
        e.ang = this.semGiroSuave ? a : e.ang + THREE.MathUtils.clamp(difAng(a, e.ang), -GIRO_MAX * dt, GIRO_MAX * dt);
      }

      for (const gs of novos) {
        if (gs.id !== j.f.id) continue;
        // O domínio não atropela um golpe em curso (chute/cabeceio de primeira) nem o jogador no chão.
        if ((gs.g === 'dominio' || gs.g === 'coxa' || gs.g === 'peito') && c.golpe) continue;
        // (ANIMAÇÕES · onda 2: nem o preparo do próximo toque, nem com ele a < 0,9 s — o toque de primeira; com os gestos
        //  voltando a tocar, o domínio ocupava o corpo e o preparo do passe seguinte encurtava: F3 77,2 → 75,0%)
        if ((gs.g === 'dominio' || gs.g === 'coxa' || gs.g === 'peito') && !this.semSeqNovo && (c.preparo || (q.t !== undefined && (q.agenda ?? []).some((ag) => ag.id === j.f.id && ag.em - q.t! < 0.9)))) continue;
        // NINGUÉM VAI AO CHÃO COM A BOLA (bateria 27/11, 22' e 59'): quem fica com ela (o desarme limpo) ou já vai
        // tocá-la (a mira é dele) rouba EM PÉ — o carrinho e o tombo são de quem perde a bola.
        const comBola = q.dono?.id === j.f.id || q.mira?.id === j.f.id;
        if (comBola && (gs.g === 'tombo' || gs.g === 'falta')) continue;
        if (gs.g === 'cartao') continue;   // (só comportamento: atualizarComportamento)
        // LEGACY 5 · F1: o ombro a ombro tomba o tronco pro lado do rival mais perto (a corrida segue por baixo).
        if (gs.g === 'ombro') {
          let lado = 0, md = Infinity;
          for (const o of q.jogadores) {
            if (o.f.lado === j.f.lado) continue;
            const d = Math.hypot(o.x - j.x, o.z - j.z);
            if (d < md) { md = d; lado = Math.sign(Math.sin(Math.atan2(o.x - j.x, o.z - j.z) - e.ang)) || 1; }
          }
          c.ombro = { desde: c.tempo, lado: -lado };
          continue;
        }
        // LEGACY 5 · F6: correndo, o tranco é uma CAMADA de meio corpo — o tronco leva o tranco, as pernas seguem a corrida
        // (no corpo inteiro, o clipe anda no lugar e o pé patinava). Parado, continua o corpo inteiro.
        // (F8 · bateria: correndo, um em três tropeça — o tronco cai pra frente e se recupera)
        if (gs.g === 'tranco' && vel > 1.8 && !this.semCamada && this.camadaDeReacao(c, !this.semBateria && vel > 2.5 && e.sorte % 3 === 1 && c.clipes.tropeco ? 'tropeco' : e.sorte % 3 === 0 ? 'trancoGiro' : 'trancoAndando')) continue;
        // (F5: o tranco pela velocidade de quem leva — parado, andando, e um em três andando gira)
        // (F8 · bateria: derrubado correndo — acima de 4 m/s — cai de frente, embalado, em vez do tropeço do pack)
        const nomeG = comBola && gs.g === 'desarme' ? 'dominio'
          : gs.g === 'tombo' && vel > 4 && !this.semBateria && c.clipes.caiCorrendo ? 'caiCorrendo'
          : gs.g === 'tranco' && vel > 1.8 ? (e.sorte % 3 === 0 ? 'trancoGiro' : 'trancoAndando')
          : CLIPE_DO_GESTO[gs.g](e.sorte);
        const antes = ANTES_DO_CONTATO[gs.g];
        // (o carrinho e a falta: do começo do clipe, menos o que sobra antes do contato — o deslize inteiro aparece)
        this.golpe(c, nomeG, antes !== undefined ? Math.max(0, (CLIPES[nomeG].contato ?? 0) - antes) : undefined, undefined, gs.g === 'boteEmPe' ? BOTE_EM_PE_MAX : undefined);
      }
      // No chão: levanta quando acaba o tempo — ou já, se o jogo o chamou (correndo pra algum lugar).
      // Com pressa (o jogo o chamou), o levantar rápido; no tempo dele, metade do elenco levanta devagar (levanta2).
      // F5: acabou o tombo, fica caído mexendo (Fallen Idle) — o resto do tempo no chão.
      if (c.golpeNome && TOMBOS.has(c.golpeNome) && c.golpe && !this.semNoChao && !!c.clipes.noChao && c.tempo > c.golpeAte - NO_CHAO_S && vel <= 2.5) {
        // (F8 · bateria: metade fica se contorcendo de dor em vez do caído parado)
        const fim = c.golpeAte; this.golpe(c, !this.semBateria && e.sorte % 2 === 0 && c.clipes.dor ? 'dor' : 'noChao', 0); c.golpeAte = fim;
      }
      if (c.golpeNome && (TOMBOS.has(c.golpeNome) || CAIDOS.has(c.golpeNome)) && c.golpe) {
        if (vel > 2.5 && c.tempo > c.golpeAte - NO_CHAO_S + 0.2) this.golpe(c, 'levanta');
        else if (c.tempo > c.golpeAte - 0.15) this.golpe(c, e.sorte % 2 ? 'levanta2' : 'levanta');
      }
      // Quem levanta devagar e é chamado pelo jogo corta pro fim do levantar (não fica 2 s sentado com o lance andando).
      if (c.golpeNome === 'levanta2' && c.golpe && vel > 2.5 && c.tempo - c.golpeDesde < 1.2) this.golpe(c, 'levanta');

      // MATCH DIRECTOR 2.0 (E1): o gesto começa ANTES da bola sair. A agenda do coreógrafo diz quem toca, quando e
      // pra onde; o clipe entra no ponto que faz o contato cair na hora do toque e, se a bola ainda não saiu (o pé
      // chegando, a fila do chute), SEGURA no contato até o `toque` — nunca adianta a bola. Desiste após SEGURA_MAX.
      // S2: a bola saiu do pé dele NESTE quadro — o corpo vira com ela já (antes esperava o 3D ver a bola andar).
      if (toqueAgora === j.f.id && q.toque?.x1 !== undefined && q.toque.z1 !== undefined && Math.hypot(q.toque.x1 - j.x, q.toque.z1 - j.z) > 1) {
        e.ang = corpoNoChute(e.ang, Math.atan2(q.toque.x1 - j.x, q.toque.z1 - j.z));
      }
      this.prepararOuSegurar(c, j, e, q, dt, toqueAgora);

      if (gatilho && gatilho.id === j.f.id) {
        // A bola saiu do pé: o golpe sai de frente pra onde ela foi (ninguém chuta pra trás).
        if (gatilho.dir !== null) e.ang = corpoNoChute(e.ang, gatilho.dir);
        // Já preparado e solto no toque: o clipe segue do contato (recomeçar jogaria fora a preparação). Outro gesto
        // (o cabeceio que virou cabeceio com salto, o passe que virou lateral): troca.
        const p = c.preparo;
        // (o lateral, a cobrança e a bola na mão do goleiro preparados SEGUEM: a marca do jeito pode ter vencido na saída)
        // (LEGACY 5 · F4: o preparado que a força de verdade desmente — o passe de chapa numa bola forte, o lançamento num
        // toque curto, o chute forte num colocado — troca pelo da matriz: a agenda estimou a força por um destino que mudou)
        const desmente = !this.semMatriz && gatilho.forca !== undefined && !!p && forcaDesmente(p.g, gatilho.forca, gatilho.chute);
        const segue = p?.solto && c.golpe && c.golpeNome === p.g && !desmente && (mesmoGesto(p.g, gatilho.g) || DE_JEITO.has(p.g));
        if (!segue) this.golpe(c, gatilho.g);
        c.preparo = null;
      }
      // ANIMAÇÕES · onda 1: o goleiro já está na DEFESA deste chute (decidida há < 1,2 s, com o clipe de mão rodando) — um
      // segundo aviso do mesmo chute (outra soltura, outro seq) não troca a pegada no meio (pega2 → pega, a mão saía da bola).
      const noMeioDaDefesa = !this.semMaoNaJanela && this.mergulhoEhDefesa && this.relogio - this.mergulhoEm < 1.2 && (this.mergulhos.has(c) || (!!c.golpeNome && MAOS_DO_GOLEIRO.has(c.golpeNome)));
      if (voa && e.goleiro && e.lado === voa.lado && noMeioDaDefesa) this.voaPendente = null;
      else if (voa && e.goleiro && e.lado === voa.lado) {
        const goleiroVoa = voa;
        this.voaPendente = null;
        // Voo pro lado da bola, no referencial do goleiro (+X do corpo = esquerda dele).
        const lx = (goleiroVoa.xAlvo - j.x) * Math.cos(e.ang) - (goleiroVoa.zAlvo - j.z) * Math.sin(e.ang);
        const lateral = Math.abs(goleiroVoa.zAlvo - j.z);
        // RODADA 3 — O MERGULHO NA HORA DA BOLA: o contato do clipe (mão na bola) cai quando a bola CHEGA ao gol, não no
        // chute. Antes o goleiro saía voando no quadro do chute e já estava no meio do voo — parecia adivinhar.
        // RODADA 4: a bola chega no GOLEIRO (na linha dele, não na do gol — ele está 2–6 m à frente) e a conta se refaz a
        // cada quadro enquanto o mergulho espera (no quadro do chute a velocidade da bola ainda vem subindo do zero: o
        // contato caía com a bola já na rede).
        const vx = this.vBola.x;
        // (na defesa o 2D sabe a hora exata da chegada — a estimativa pela velocidade da bola errava 0,3–1 s)
        const chega = q.defesa && !this.semPegaNoAlcance ? q.defesa.falta : this.chegaNoGoleiro(j.x, bola.x, goleiroVoa.xAlvo, vx);
        const zChega = Math.abs(vx) > 2 ? bola.z + this.vBola.z * chega : goleiroVoa.zAlvo;
        // Gol: o lado vem da reta exata bola → ponto em que ela cruza a linha (chuteEntra), na profundidade do goleiro —
        // a velocidade medida no quadro do chute ainda está subindo e errava o lado (o mergulho ia NA bola).
        const ce = q.chuteEntra;
        const tGk = ce && Math.abs(ce.x - bola.x) > 0.5 ? (j.x - bola.x) / (ce.x - bola.x) : NaN;
        const zNoGk = ce ? (tGk > 0 && tGk < 1 ? bola.z + tGk * (ce.z - bola.z) : ce.z) : zChega;
        const lateralAgora = this.semChegaNoGoleiro ? lateral : Math.abs((ce ? zNoGk : zChega) - j.z);
        const hChega = Math.max(0, (bola.h ?? 0) + this.vBola.h * chega - 4.9 * chega * chega);
        const batido = !!q.chuteEntra && !this.semGoleiroBatido;
        this.goleiroBatido = batido;
        // Gol: nada de pegar/bloquear (a bola atravessava o corpo). Perto demais: ele cai pro lado ERRADO (foi
        // enganado); longe: voa pro lado certo, mas tarde (o contato passa depois da bola).
        // (aviso tardio — a bola já está nele: nunca mergulha NA bola, cai pro lado errado)
        // LEGACY 5 · F2: a defesa que o 2D marcou como MERGULHO (a narração conta "voou"): voa pro lado da bola, sempre.
        // No resto, a defesa vem do 2D (onde e em que altura a bola chega nele): no alcance, PEGA — nunca mergulha.
        const df = q.defesa && !this.semPegaNoAlcance && !batido ? q.defesa : null;
        const angD = e.lado === 'home' ? Math.PI / 2 : -Math.PI / 2;   // (o mergulho sai de frente pro campo)
        const lxD = df ? (df.x - j.x) * Math.cos(angD) - (df.z - j.z) * Math.sin(angD) : 0;
        const latD = df ? Math.abs(df.z - j.z) : 0;
        const g0: Golpe = df ? (df.voo || latD > 2.2 ? (lxD > 0 ? 'defesaEsq' : 'defesaDir')
            : df.h > 1.7 ? 'gkPegaAlto' : df.h < 0.45 ? (latD < 0.8 ? 'gkScoop' : lxD > 0 ? 'gkBloqueioE' : 'gkBloqueioD')
            : (e.sorte + this.mergulhoVisto.length) % 2 ? 'pega2' : 'pega')
          : batido ? (lateralAgora < 1.8 || chega < 0.32 ? (lx > 0 ? 'defesaDir' : 'defesaEsq') : hChega > 2.1 ? 'gkErra' : lx > 0 ? 'defesaEsq' : 'defesaDir')
          // Onda 2: rasteira no corpo = abaixa e recolhe (scoop); na altura do peito, uma das duas pegadas (pelo sorteio);
          // rasteira a até 2,6 m pro lado = o bloqueio baixo daquele lado (antes, o mergulho alto pra bola no chão).
          : lateralAgora < 1.2 ? (hChega > 1.9 ? 'gkPegaAlto' : goleiroVoa.dist < 9 ? 'gkBloqueio' : hChega < 0.45 ? 'gkScoop' : (e.sorte + this.mergulhoVisto.length) % 2 ? 'pega2' : 'pega')
          // LEGACY 5 · F2: no alcance (um passo e o braço, < 1,8 m) quem DEFENDE pega — nunca mergulha numa bola que é dele
          // (o fundador: "o goleiro defende e ainda pula"). A rasteira ali é o bloqueio baixo do lado.
          : hChega < 0.6 && lateralAgora < 2.6 ? (lx > 0 ? 'gkBloqueioE' : 'gkBloqueioD')
          : lateralAgora < 1.8 && !this.semPegaNoAlcance ? (hChega > 1.9 ? 'gkPegaAlto' : (e.sorte + this.mergulhoVisto.length) % 2 ? 'pega2' : 'pega')
          : hChega > 2.3 && lateralAgora > 2 ? 'gkErra' : lx > 0 ? 'defesaEsq' : 'defesaDir';
        const g: Golpe = c.clipes[g0] ? g0 : SUBSTITUTO[g0] ?? g0;
        // BRAIN-GAME B8: "batido" é ESPAÇO (o lado errado, ou o lado certo sem alcançar), não atraso — com 0,32 s o goleiro
        // mergulhava depois da bola na rede (o fundador viu, 08/12). Fica um resto mínimo, que a mão não chega antes dela.
        const ATRASO_BATIDO = 0.08;
        const cForcado = df ? CONTATO_NA_DEFESA[g] : undefined;
        const contato = (cForcado ?? CLIPES[g].contato ?? 0) - (batido ? ATRASO_BATIDO : 0);
        this.mergulhoEhDefesa = !!df;
        // ANIMAÇÕES · onda 1: a decisão nova vale sozinha — o mergulho que a anterior agendou pro mesmo chute entrava por
        // cima 0,2 s depois (pega2 → pega no meio da defesa: a mão saía da bola e o corpo dava um tranco).
        if (!this.semMaoNaJanela) this.mergulhos.delete(c);
        this.mergulhoEm = this.relogio;
        this.mergulhoVisto.push({ g, chega, lateral: df ? latD : lateralAgora, batido, h: df ? df.h : hChega });
        if (this.semMergulhoNaHora || chega <= 0) this.golpe(c, g, undefined, undefined, undefined, cForcado);
        else if (chega >= contato) { this.mergulhos.set(c, { g, em: c.tempo + chega - contato, xGol: goleiroVoa.xAlvo, atraso: batido ? ATRASO_BATIDO : 0, contato: cForcado }); }
        else this.golpe(c, g, contato - chega, undefined, undefined, cForcado);
      }
      const mg = this.mergulhos.get(c);
      // (refaz a conta com a velocidade de agora da bola)
      if (mg && q.defesa && !this.semPegaNoAlcance) mg.em = c.tempo + q.defesa.falta - (mg.contato ?? CLIPES[mg.g].contato ?? 0);
      else if (mg && !this.semChegaNoGoleiro && Math.abs(this.vBola.x) > 2) mg.em = c.tempo + this.chegaNoGoleiro(j.x, bola.x, mg.xGol, this.vBola.x) - (mg.contato ?? CLIPES[mg.g].contato ?? 0) + (mg.atraso ?? 0);
      if (mg && c.tempo >= mg.em) {
        this.mergulhos.delete(c);
        // (atrasado: entra já no ponto que põe o contato na chegada da bola)
        if (e.goleiro) this.golpe(c, mg.g, Math.max(0, Math.min(mg.contato ?? CLIPES[mg.g].contato ?? 0, c.tempo - mg.em)), undefined, undefined, mg.contato);
      }
      // MOVIMENTO 2 · etapa 1: bateu e o jogo já o leva correndo → sai do gesto pra passada (o resto do clipe é parado)
      if (!this.semPlantio && c.golpe && c.golpeNome && DO_PE.has(c.golpeNome) && vel > 3 && c.golpe.time > (CLIPES[c.golpeNome].contato ?? 0) + SEGUE_CORRENDO) c.golpeAte = Math.min(c.golpeAte, c.tempo + 0.15);
      if (c.golpe && c.tempo > c.golpeAte - 0.15) {
        if (c.virada) { c.viradaAte = c.tempo + VIRADA_PAUSA; c.virada = null; }
        c.golpe.fadeOut(0.15); c.golpe = null; c.golpeNome = null;
      }
      // §8: a virada (quem não está com a bola nem com gesto em curso; o goleiro tem o passo lateral dele).
      if (!c.golpe && !e.goleiro && q.dono?.id !== j.f.id && !q.festa && (c.viradaAte ?? 0) <= c.tempo && !this.mergulhos.has(c) && !vem.has(j.f.id) && Math.hypot(bola.x - j.x, bola.z - j.z) > 5) this.talvezVirar(c, j, e, q, vel, dt);

      // RODADA 4 — O FREIO: durante a virada o corpo desenhado anda o que o clipe anda (não o ponto); fora dela, devolve
      // o atraso devagar. A velocidade de desenho (vxD, vzD) é a que a passada usa.
      let vxD = j.vx, vzD = j.vz;
      if (!this.semFreio && c.virada && c.golpe && c.golpeNome && VIRADAS.has(c.golpeNome)) {
        const v = c.virada;
        // O ponto arrancou no meio do giro no lugar (o jogo o chamou): a virada sai antes de o atraso crescer.
        if (c.golpeNome.startsWith('giro') && vel > 2.2 && c.tempo - v.t0 > 0.1) {
          c.golpe.fadeOut(0.25); c.golpe = null; c.golpeNome = null; c.viradaAte = c.tempo + VIRADA_PAUSA; c.virada = null;
          this.viradasCortadas++;
        }
      }
      if (!this.semFreio && c.virada && c.golpe && c.golpeNome && VIRADAS.has(c.golpeNome)) {
        // ROOT MOTION DO PÉ PLANTADO: o corpo desenhado anda o que o clipe anda (medido no pé que está no chão), não o
        // que o ponto anda. O freio é a diferença entre os dois — começa no atraso que já havia.
        const v = c.virada;
        const anda = this.andarDoClipe(c, c.golpeNome);
        const d = anda(c.golpe.time), d0 = anda(v.ini);
        const y0c = this.yawDoClipe(c.golpeNome), a0c = v.a0 - (y0c(v.ini) - y0c(0));   // (referencial do quadro 0 do clipe)
        const lx = d.x - d0.x, lz = d.z - d0.z, cs = Math.cos(a0c), sn = Math.sin(a0c);
        const wx = lx * cs + lz * sn, wz = -lx * sn + lz * cs;
        // posição desenhada = (ponto no início + atraso no início) + o que o clipe andou; o ponto agora = j
        const fxAnt = c.freio.x, fzAnt = c.freio.z;
        v.px ??= j.x; v.pz ??= j.z;
        c.freio.x = v.px + v.x0 + wx - j.x; c.freio.z = v.pz + v.z0 + wz - j.z;
        if (dt > 0) { vxD = j.vx + (c.freio.x - fxAnt) / dt; vzD = j.vz + (c.freio.z - fzAnt) / dt; }
        const f = Math.hypot(c.freio.x, c.freio.z);
        if (f > this.freioTeto) {
          c.freio.x *= this.freioTeto / f; c.freio.z *= this.freioTeto / f;
          // passou do teto: a virada acaba aqui (o corpo precisa ir atrás do ponto)
          c.golpe?.fadeOut(0.2); c.golpe = null; c.golpeNome = null; c.viradaAte = c.tempo + VIRADA_PAUSA; c.virada = null;
          this.viradasCortadas++;
        }
        this.freioMax = Math.max(this.freioMax, Math.min(f, this.freioTeto));
      } else if (this.freioNoGolpe && this.freiaNoGolpe(c)) {
        // LEGACY 5 · F3: O PÉ DE APOIO PLANTADO — do fim do preparo até logo depois do contato o corpo desenhado não anda
        // (o ponto do 2D segue correndo; o atraso volta depois, como na virada). Era o pé de apoio patinando 61 cm.
        const fx = c.freio.x - j.vx * dt, fz = c.freio.z - j.vz * dt, f = Math.hypot(fx, fz);
        const k = f > this.freioTeto ? this.freioTeto / f : 1;
        if (dt > 0) { vxD = j.vx + (fx * k - c.freio.x) / dt; vzD = j.vz + (fz * k - c.freio.z) / dt; }
        c.freio.x = fx * k; c.freio.z = fz * k;
      } else if (!this.semChaoPlantado && c.golpe && c.golpeNome && NO_CHAO_PLANTADO.has(c.golpeNome) && c.golpe.time >= (CLIPES[c.golpeNome].contato ?? 0)) {
        // ANIMAÇÕES · onda 2 (10/12): CAIU, FICA NO LUGAR — no chão o corpo desenhado não anda com o ponto do 2D (que já
        // corre de volta pro jogo): o tomboRola deslizava 4 m pela grama a 7 m/s. Passou de CHAO_TETO, levanta já e vai.
        const fx = c.freio.x - j.vx * dt, fz = c.freio.z - j.vz * dt, f = Math.hypot(fx, fz);
        const k = f > CHAO_TETO ? CHAO_TETO / f : 1;
        if (dt > 0) { vxD = j.vx + (fx * k - c.freio.x) / dt; vzD = j.vz + (fz * k - c.freio.z) / dt; }
        c.freio.x = fx * k; c.freio.z = fz * k;
        if (f > CHAO_TETO - 0.3) this.golpe(c, 'levanta');
      } else if (c.freio.x || c.freio.z) {
        const r = Math.exp(-dt * this.freioVolta);
        const nx = c.freio.x * r, nz = c.freio.z * r;
        if (dt > 0) { vxD = j.vx + (nx - c.freio.x) / dt; vzD = j.vz + (nz - c.freio.z) / dt; }
        c.freio.x = Math.abs(nx) < 1e-3 ? 0 : nx; c.freio.z = Math.abs(nz) < 1e-3 ? 0 : nz;
      }
      const velD = Math.hypot(vxD, vzD);

      // §12 ANIMATION LOD: longe do lance (fora dos 5 primeiros do foco, sem gesto, sem toque à vista) e QUASE PARADO
      // (≤ 1,2 m/s), o esqueleto anda a 30 Hz (15 Hz parado de vez); a raiz anda todo quadro. A régua mostrou que
      // congelar o esqueleto de quem corre faz o pé deslizar (P95 47 cm a 15 Hz): quem corre anima sempre.
      const ordem = rank.get(j.f.id) ?? 99;
      // (nem logo depois de um gesto: a saída dele ainda está misturando com a corrida)
      const lodHz = this.semLod || c.golpe || c.tempo < c.golpeAte + 0.25 || vem.has(j.f.id) || ordem < 5 || q.festa || vel > 1.2 ? 0 : vel > 0.5 || ordem < 8 ? 30 : 15;
      c.lodAcc = (c.lodAcc ?? 0) + dt;
      if (lodHz && c.lodAcc < 1 / lodHz) {
        c.raiz.position.set(j.x - C / 2 + c.warp.x + c.freio.x, 0, j.z - L / 2 + c.warp.z + c.freio.z);
        this.palcoSolido(c);
        c.raiz.rotation.y = e.ang;
        c.raiz.visible = true;
        this.lodConta.pulados++;
        continue;
      }
      const dtA = c.lodAcc;
      c.lodAcc = 0;
      this.lodConta.feitos++;

      // Mistura de locomoção no referencial do corpo.
      const fx = Math.sin(e.ang), fz = Math.cos(e.ang);
      const frente = vxD * fx + vzD * fz;
      const esquerda = vxD * fz - vzD * fx;
      const mov = Math.min(1, velD / 0.9);
      const soma = Math.abs(frente) + Math.abs(esquerda) || 1;
      // Parado: postura normal, de goleiro, ou — com gol em festa — comemora (time do autor) / lamenta (o outro).
      const quieto = 1 - mov;
      const festa = q.festa ?? null;
      // Goleiro com falta armada contra o gol dele: organiza a barreira (gesticula) em vez de ficar parado.
      const organiza = e.goleiro && q.cobranca?.tipo === 'falta' && q.cobranca.lado !== e.lado;
      // Comemoração: uma por jogador (pelo sorteio dele), entre as que vieram no pacote — varia sem sortear na hora.
      const comemoracoes = COMEMORACOES.filter((k) => c.loco[k]);
      const minhaFesta: Loco = comemoracoes[e.sorte % comemoracoes.length] ?? 'comemora';
      // Rodada 3: no gol, quem marcou comemora; um em três dos companheiros aplaude; do outro lado, metade lamenta e metade
      // mostra a frustração. Fora do gol, o comportamento (pedir bola, apontar, reclamar) quando parado.
      const gesto = this.gestoAgora(j.f.id);
      const humor: Loco = festa
        ? (festa.lado === e.lado ? (j.f.id !== festa.id && e.sorte % 3 === 0 && c.loco.aplaude ? 'aplaude' : minhaFesta) : (e.sorte % 2 && c.loco.frustra ? 'frustra' : 'lamenta'))
        : gesto && c.loco[gesto] ? (gesto === 'reclama' && !this.semBateria && e.sorte % 2 && c.loco.reclama2 ? 'reclama2' : gesto)
        : organiza ? 'goleiroOrganiza' : e.goleiro ? 'goleiroParado'
        // (F8 · bateria: depois do pique — fôlego alto —, parado, respira fundo)
        : !this.semBateria && (c.folego ?? 0) > 0.8 && c.loco.ofegante ? 'ofegante' : 'parado';
      // Para a frente: trote até ~3,6 m/s, corrida a partir de ~5,4 m/s, sprint (se o clipe existir) de ~6,6 m/s.
      const sprint = THREE.MathUtils.smoothstep(velD, 3.6, 5.4);
      // Onda 2 — OITO DIREÇÕES: no trote (até ~4 m/s) a diagonal toca a corrida diagonal do pack, misturada só com a
      // vizinha (frente/lado/costas) pelo ângulo. Antes: frente + lado somados (duas passadas diferentes, pé patinando).
      let pF = Math.max(0, frente) / soma, pB = Math.max(0, -frente) / soma, pL = Math.max(0, esquerda) / soma, pR = Math.max(0, -esquerda) / soma;
      let pFE = 0, pFD = 0, pBE = 0, pBD = 0;
      const dg = !e.goleiro && c.loco.frenteE && c.loco.frenteD && c.loco.costasE && c.loco.costasD && velD > 0.05 ? 1 - THREE.MathUtils.smoothstep(velD, 3.4, 4.4) : 0;
      if (dg > 0) {
        const s8 = Math.atan2(esquerda, frente) / (Math.PI / 4);   // 0 frente, +2 esquerda, ±4 costas, −2 direita
        const i0 = Math.floor(s8), f8 = s8 - i0;
        const oito = [0, 0, 0, 0, 0, 0, 0, 0];   // F, FE, E, CE, C, CD, D, FD
        oito[((i0 % 8) + 8) % 8]! += 1 - f8; oito[(((i0 + 1) % 8) + 8) % 8]! += f8;
        pF = pF * (1 - dg) + oito[0]! * dg; pL = pL * (1 - dg) + oito[2]! * dg; pB = pB * (1 - dg) + oito[4]! * dg; pR = pR * (1 - dg) + oito[6]! * dg;
        pFE = oito[1]! * dg; pBE = oito[3]! * dg; pBD = oito[5]! * dg; pFD = oito[7]! * dg;
      }
      const praFrente = mov * pF;
      const w = Object.fromEntries(LOCOS.map((k) => [k, 0])) as Record<Loco, number>;
      w[humor] = quieto;
      w.corrida = praFrente * sprint;
      w.frente = praFrente * (1 - sprint);
      // Devagar (até ~2,4 m/s): o trote de passada curta, em vez do jog forward em câmera lenta (ele só cai
      // até 0,55× = 1,4 m/s; abaixo disso o pé patinava).
      if (c.loco.trote) { const t2 = 1 - THREE.MathUtils.smoothstep(velD, 1.6, 2.5); w.trote = w.frente * t2; w.frente *= 1 - t2; }
      // Onda 3 — ANDAR (da Epic): devagar pra frente, anda em vez de trotar (a saída do túnel, voltar pro meio depois do
      // gol, o goleiro saindo da área). Até ~1,9 m/s anda; de 2,6 m/s pra cima, o trote/jog de antes.
      if (c.loco.andar) { const a2 = 1 - THREE.MathUtils.smoothstep(velD, 1.9, 2.6); w.andar = (w.trote + w.frente) * a2; w.trote *= 1 - a2; w.frente *= 1 - a2; }
      w.costas = mov * pB;
      w.esquerda = mov * pL;
      w.direita = mov * pR;
      w.frenteE = mov * pFE; w.frenteD = mov * pFD; w.costasE = mov * pBE; w.costasD = mov * pBD;
      // F8 onda 4 (10/12) — O ANDAR DO MIXAMO (locomoção própria, sem a Epic): até ~1,5 m/s anda pra frente e de costas,
      // de 2,1 m/s pra cima o trote/jog de antes. Antes, devagar era o trote em câmera lenta. De lado, o jog strafe de
      // antes (o andar de lado do Mixamo cruza o pé e patinava). A direção é NÍTIDA (peso³): misturar passadas de ciclos
      // diferentes na diagonal era o pé patinando (régua: P95 do andar 9–16 → 5–7 cm). O goleiro fica fora (o passo lateral
      // dele, gkLado, é de outra família: misturado ao andar, 15–28 cm).
      if (!c.loco.andar && !this.semPasso && !e.goleiro && c.loco.passo && c.loco.passoC) {
        const a3 = 1 - THREE.MathUtils.smoothstep(velD, 1.5, 2.1);
        if (a3 > 0) {
          let pf = pF + (pFE + pFD) / 2, pc = pB + (pBE + pBD) / 2, pe = pL + (pFE + pBE) / 2, pd = pR + (pFD + pBD) / 2;
          pf **= 3; pc **= 3; pe **= 3; pd **= 3; { const s4 = pf + pc + pe + pd || 1; pf /= s4; pc /= s4; pe /= s4; pd /= s4; }
          for (const k of ['trote', 'frente', 'corrida', 'costas', 'esquerda', 'direita', 'frenteE', 'frenteD', 'costasE', 'costasD'] as Loco[]) w[k] *= 1 - a3;
          w.passo = mov * pf * a3; w.passoC = mov * pc * a3;
          w.esquerda += mov * pe * a3; w.direita += mov * pd * a3;
        }
      }
      // GASP (06/12) — A PASSADA DA EPIC: 8 direções andando (~2,3 m/s no X Bot) e correndo (~6 m/s), e a disparada
      // (~8 m/s) pra frente e nas diagonais da frente. Mistura bilinear (direção pelo ângulo, só com a vizinha; ritmo pela
      // velocidade), como o blendspace da Unreal, numa fase só. Com a passada inteira da Epic, o Mixamo sai da
      // locomoção: misturar as duas famílias (passadas diferentes, fases diferentes) era o P95 alto da régua.
      if (this.gasp(c)) {
        const s8 = Math.atan2(esquerda, frente) / (Math.PI / 4);
        const i0 = Math.floor(s8), f8 = s8 - i0;
        const oito = [0, 0, 0, 0, 0, 0, 0, 0];
        oito[((i0 % 8) + 8) % 8]! += 1 - f8; oito[(((i0 + 1) % 8) + 8) % 8]! += f8;
        const dispara = THREE.MathUtils.smoothstep(velD, 6.3, 7.1);
        if (this.gaspAndar(c)) {
          for (const k of MIXAMO_MOVE) w[k] = 0;
          const corre = THREE.MathUtils.smoothstep(velD, 2.9, 3.6);
          for (let d = 0; d < 8; d++) {
            const sp = GASP_DISPARA[d], pd = mov * oito[d]!;
            w[GASP_ANDA[d]!] = pd * (1 - corre);
            w[GASP_CORRE[d]!] = pd * corre * (sp ? 1 - dispara : 1);
            if (sp) w[sp] = pd * corre * dispara;
          }
        } else {
          // (só a corrida da Epic: entra de ~5 m/s, pra frente e na diagonal da frente)
          const g = THREE.MathUtils.smoothstep(velD, 4.6, 5.4) * (1 - THREE.MathUtils.smoothstep(Math.abs(s8), 1.2, 1.8));
          if (g > 0) {
            for (const k of MIXAMO_MOVE) w[k] *= 1 - g;
            w.andar *= 1 - g;
            for (let d = 0; d < 8; d++) {
              const sp = GASP_DISPARA[d], pd = mov * oito[d]! * g;
              w[GASP_CORRE[d]!] = pd * (sp ? 1 - dispara : 1);
              if (sp) w[sp] = pd * dispara;
            }
          }
        }
      }
      if (e.goleiro && c.loco.gkLadoE && c.loco.gkLadoD) {
        w.gkLadoE = w.esquerda + w.andarE + w.correE; w.gkLadoD = w.direita + w.andarD + w.correD;
        w.esquerda = w.direita = w.andarE = w.correE = w.andarD = w.correD = 0;
      }
      if (c.loco.sprint) { const s2 = THREE.MathUtils.smoothstep(velD, 6.6, 8.2); w.sprint = w.corrida * s2; w.corrida *= 1 - s2; }
      // Quem conduz a bola corre com o clipe de condução (se existir): passada curta, bola no pé.
      // B9 (08/12): com a corrida da Epic, a condução é a da Epic (`conduzG`, mesma passada): a corrida pra frente vira ela;
      // a disparada fica (conduzir em velocidade). Sem o clipe, o `conduz` do Mixamo como antes.
      if (c.loco.conduzG && this.gasp(c) && q.dono?.id === j.f.id && !e.goleiro) {
        const praFrenteG: Loco[] = ['corre', 'correFE', 'correFD', 'andar', 'andarFE', 'andarFD', 'trote', 'frente', 'corrida'];
        w.conduzG = praFrenteG.reduce((a, k) => a + (w[k] ?? 0), 0); for (const k of praFrenteG) w[k] = 0;
      } else if (c.loco.conduz && q.dono?.id === j.f.id && !e.goleiro) {
        const praFrenteK: Loco[] = ['trote', 'frente', 'corrida', 'sprint', 'andar', 'corre', 'dispara'];
        w.conduz = praFrenteK.reduce((a, k) => a + w[k], 0); for (const k of praFrenteK) w[k] = 0;
      }
      // A locomoção sai no ritmo em que o golpe ENTRA (fade-in) e volta quando ele sai. Antes ela sumia no
      // 1º quadro, com o golpe ainda de peso ~0: o resto da mistura era a pose de repouso — o corpo abria os
      // braços em T por ~60 ms no começo de todo gesto (achado na Fase D, 28/11).
      const entrou = c.golpe ? Math.min(1, (c.tempo - c.golpeDesde) / Math.max(1e-3, c.golpeFade)) : 0;
      const emGolpe = c.golpe ? entrou * (1 - Math.min(1, Math.max(0, (c.tempo - (c.golpeAte - 0.15)) / 0.15))) : 0;
      // S3 — UMA PASSADA SÓ: os clipes de corrida (trote, jog, corrida, sprint, de lado, de costas, condução) andam
      // numa fase comum, alinhados pela pisada do pé esquerdo de cada um. Antes cada um corria no seu ritmo e a
      // mistura somava pés em lugares diferentes — o pé deslizava no gramado.
      // (a corrida do GASP tem a fase DELA: o "ciclo" do Mixamo é uma fração de passada medida de outro jeito — na
      // mesma fase, na faixa de troca um tocava no ritmo do outro e o pé patinava)
      let somaW = 0, somaF = 0, somaWG = 0, somaFG = 0;
      for (const k of LOCOS) {
        const a = c.loco[k];
        const v = CLIPES[k].v;
        if (!a || !v) continue;
        const m = this.marcha(c, k);
        if (w[k] > 1e-3 && m) {
          const f = w[k] * (THREE.MathUtils.clamp(velD / v, 0.55, 2.6) / m.ciclo);
          if (CORRIDA_GASP.has(k)) { somaWG += w[k]; somaFG += f; } else { somaW += w[k]; somaF += f; }
        }
      }
      const ritmoDele = this.semJeito || e.goleiro ? 1 : this.jeitoDele(j.f, e).ritmo;
      if (somaW > 1e-3) { const f = c.fase + (dtA * ritmoDele * somaF) / somaW; c.voltas = (c.voltas + Math.floor(f)) % 5040; c.fase = f % 1; }
      if (somaWG > 1e-3) { const f = c.faseG + (dtA * ritmoDele * somaFG) / somaWG; c.voltasG = (c.voltasG + Math.floor(f)) % 5040; c.faseG = f % 1; }
      for (const k of LOCOS) {
        const a = c.loco[k];
        if (!a) continue;
        a.setEffectiveWeight(w[k] * (1 - emGolpe));
        const v = CLIPES[k].v;
        const m = v ? this.marcha(c, k) : null;
        if (m) { const g = CORRIDA_GASP.has(k); a.paused = true; a.time = (m.inicio + (((g ? c.voltasG : c.voltas) % m.n) + (g ? c.faseG : c.fase)) * m.ciclo) % a.getClip().duration; }
        else if (v) a.setEffectiveTimeScale(THREE.MathUtils.clamp(velD / v, 0.55, 2.6));
      }
      // MEIO CORPO: em movimento, o humor (festa, lamento, goleiro organizando) vai só pro tronco, por cima da corrida.
      const troncoDe: Tronco | null = festa ? (festa.lado === e.lado ? 'comemora' : 'lamenta') : gesto && c.tronco[gesto] ? gesto : organiza ? 'goleiroOrganiza' : null;
      for (const k of TRONCOS) {
        const a = c.tronco[k];
        if (!a) continue;
        const f = k === troncoDe ? mov * (k === 'lamenta' ? 0.6 : 0.85) * (1 - emGolpe) : 0;   // (gestos também: braço pedindo a bola correndo)
        a.setEffectiveWeight(pesoDaFracao(f) * (f > 0 ? 1 : 0));
      }
      // LEGACY 5 · F6: a camada da reação entra em 0,08 s e sai em 0,2 s (e cede ao golpe que vier)
      if (c.camada) {
        const u = c.tempo - (c.camadaDesde ?? 0), r = (c.camadaAte ?? 0) - c.tempo;
        if (r <= 0) { c.camada.stop(); c.camada = null; c.camadaNome = null; }
        else { const f = 0.9 * Math.min(1, u / 0.08, r / 0.2) * (1 - emGolpe); c.camada.setEffectiveWeight(pesoDaFracao(f)); }
      }
      // LEGACY 5 · F6: o fôlego — sobe no pique (> 5 m/s), desce devagar
      c.folego = THREE.MathUtils.clamp((c.folego ?? 0) + (velD > 5 ? dt * 0.35 : -dt * 0.08), 0, 1);
      animarSemAcumular(c.boneco, c.mixer, dtA);   // (nunca mixer.update direto: ver postura.ts)
      this.warpDoContato(c, j, q, e.ang, dt);
      c.raiz.position.set(j.x - C / 2 + c.warp.x + c.freio.x, 0, j.z - L / 2 + c.warp.z + c.freio.z);
      this.palcoSolido(c);
      // §8: na virada, o corpo vai do rumo antigo ao novo no ritmo do giro do quadril do clipe, e a raiz desconta esse giro.
      let yawDesenho = e.ang;
      if (c.virada && c.golpe && c.golpeNome && VIRADAS.has(c.golpeNome)) {
        const v = c.virada;
        const y = this.yawDoClipe(c.golpeNome)(c.golpe.time) - v.y0;
        const p = Math.abs(v.total) > 0.2 ? THREE.MathUtils.clamp(y / v.total, 0, 1) : 1;
        // (o clipe já não gira o quadril — tirarGiro —: o corpo é a raiz, no ritmo do giro medido)
        e.ang = v.a0 + v.delta * p;
        yawDesenho = e.ang;
      }
      c.raiz.rotation.y = yawDesenho;
      c.raiz.visible = true;
      relaxarMaos(c.boneco);
      // ARRANCADA: o tronco vai pra frente na aceleração e no sprint (o clipe de corrida é um só).
      if (dtA > 0) {
        const acel = (vel - c.vAntes) / dtA;
        c.vAntes = vel;
        // Com o clipe de sprint, a inclinação de velocidade sai na medida em que ele entra (ele já vem inclinado);
        // a da aceleração fica (arrancar e frear).
        const semSprint = c.loco.sprint ? 1 - THREE.MathUtils.smoothstep(vel, 6.6, 8.2) : 1;
        const alvoIncl = 0.13 * THREE.MathUtils.smoothstep(vel, 5.2, 9) * semSprint + THREE.MathUtils.clamp(acel * 0.018, -0.06, 0.1) * mov;
        c.incl += (alvoIncl * (1 - emGolpe) - c.incl) * Math.min(1, dtA * 5);
      }
      inclinarTronco(c.boneco, c.incl);
      // MOVIMENTO 2 · etapa 4: o jeito dele por cima do clipe (o cansaço do jogo e o fôlego do pique pesam em todos)
      if (!this.semJeito && !e.goleiro && c.tipo !== 'xbot') {
        const cansado = THREE.MathUtils.clamp(0.75 * THREE.MathUtils.smoothstep(j.f.fadiga ?? 0, 45, 95) + 0.35 * Math.max(0, (c.folego ?? 0) - 0.5), 0, 1);
        aplicarJeito(c.boneco, this.jeitoDele(j.f, e), this.hino || festa ? 0 : mov * (1 - emGolpe), cansado, dtA);
      }
      // MOVIMENTO 2 · etapa 2: o corpo inteiro deita na curva, senta na freada e cai pra frente na arrancada
      if (!this.semDeitar) {
        const d = (c.deita ??= { vx: vxD, vz: vzD, ax: 0, az: 0, lado: 0, frente: 0 });
        if (dtA > 0) {
          const r1 = Math.min(1, dtA * 6), ax = THREE.MathUtils.clamp((vxD - d.vx) / dtA, -25, 25), az = THREE.MathUtils.clamp((vzD - d.vz) / dtA, -25, 25);
          d.ax += (ax - d.ax) * r1; d.az += (az - d.az) * r1; d.vx = vxD; d.vz = vzD;
          const cs = Math.cos(yawDesenho), sn = Math.sin(yawDesenho);
          const aF = d.ax * sn + d.az * cs, aE = d.ax * cs - d.az * sn;
          const vivo = THREE.MathUtils.smoothstep(Math.max(velD, vel), 1.2, 3.5) * (c.golpe ? (DE_PE.has(c.golpeNome!) ? 0.5 : 0) : 1) * (festa ? 0.5 : 1);
          const r2 = Math.min(1, dtA * (c.golpe ? 18 : 9));
          d.lado += (THREE.MathUtils.clamp(Math.atan(folgado(aE) / 9.8) * 0.5, -DEITA_MAX, DEITA_MAX) * vivo - d.lado) * r2;
          d.frente += (THREE.MathUtils.clamp(Math.atan(folgado(aF) / 9.8) * 0.4, -0.2, 0.14) * vivo - d.frente) * r2;
        }
        const finta = this.gestosNossos(c, j, e, q, vel, dtA, festa);
        const lado = d.lado + finta * 0.16;
        deitarCorpo(c.raiz, this.quadrilDe(c), this.pernasDe(c), lado, d.frente, Math.min(0.06, (Math.abs(lado) + Math.abs(d.frente)) * 0.14 + (c.protege?.k ?? 0) * 0.035));
        if (!this.semVida) cabecaNaCurva(c.boneco, lado);
        this.deitaVisto?.(d.lado, d.frente);
      }
      // LEGACY 5 · F6: a respiração de quem espera (some no movimento e no golpe)
      if (!this.semRespira && !c.golpe) respirar(c.boneco, c.tempo, ((e.sorte >>> 3) % 89) / 89, c.folego ?? 0, 1 - mov);
      if (c.rosto) {
        // Rosto: grita no gol do time, abaixa a cabeça no do rival, força na arrancada, foco no resto.
        const em: Emocao = COMEMORACOES.includes(humor) ? 'grito' : humor === 'lamenta' ? 'triste' : vel > 3.6 || c.golpe ? 'esforco' : 'foco';
        c.rosto.emocao = em;
        c.rosto.atualizar(dtA);
        // O "offensive idle" olha pro chão: parado, a cabeça sobe pro lance.
        if (w.parado > 0.5 && !c.golpe && !this.hino) { posturaDeAtleta(c.boneco, w.parado); bracosDeAtleta(c.boneco, 0.9 * w.parado); }
      }
      // O HINO: quem está parado na fila sobe a mão pro peito aos poucos (0,8 s) e desce quando acaba.
      const alvoHino = this.hino && vel < 0.4 && !c.golpe ? 1 : 0;
      const fh = THREE.MathUtils.clamp((this.forcaHino.get(c) ?? 0) + (alvoHino ? dtA : -dtA) / 0.8, 0, 1);
      this.forcaHino.set(c, fh);
      if (fh > 0) {
        const k = THREE.MathUtils.smoothstep(fh, 0, 1);
        posturaDeAtleta(c.boneco, k);
        bracosDeAtleta(c.boneco, 0.9 * k, 0.6);
        pesJuntos(c.boneco, k);
        nivelarCabeca(c.boneco, 0.03, k);
        vivoNaFila(c.boneco, c.tempo, ((e.sorte >>> 4) % 97) / 97, k);
        maoNoPeito(c.boneco, k);
      }
      // OMBRO NO LIMITE: o cotovelo do pique não sobe atrás do ombro (antes da clavícula e do braço fora do tronco)
      if (!this.semOmbro && c.tipo !== 'xbot' && !c.golpe && fh === 0) ombroNoLimite(c.boneco);
      if (c.tipo !== 'xbot') provedorDigital()?.quadro(c.boneco, j.f.id, c.tempo);
      if (!this.semOmbro && c.tipo !== 'xbot') claviculaNoLimite(c.boneco);
      // BATERIA DO CORPO · P1/P2: o braço não entra no tronco nem a mão na coxa (depois do jeito e das posturas, antes da
      // torção do antebraço). Não no hino (a mão vai AO peito) nem no boneco de teste (as medidas são do corpo de atleta).
      if (c.tipo !== 'xbot' && fh === 0 && (!this.semBracoFora || !this.semMaoNaCoxa)) bracosFora(c.boneco, dtA, 1, !this.semBracoFora, !this.semMaoNaCoxa);
      // BATERIA DO CORPO · P9: a coluna não dobra além do limite (antes do braço: mexe com o ombro)
      if (!this.semColuna && c.tipo !== 'xbot') colunaNoLimite(c.boneco);
      // CORPO DE ATLETA (corpoAtleta.ts): músculo, dobra do pano, suor e barro seguem a pose e a partida deste quadro
      if (c.tipo !== 'xbot') this.corpoVivo(c, j.f.id, dtA, ((e.sorte >>> 3) % 89) / 89);
      // CABEÇA OLHA A BOLA (fecha o ímã do corpo.ts). Não na festa/lamento (a cabeça é do clipe), nem no chão,
      // no voo do goleiro ou no levantar; no meio de um chute/passe, só metade (o clipe já olha pra bola).
      const noChao = c.golpeNome === 'tombo' || c.golpeNome === 'noChao' || c.golpeNome === 'caiCorrendo' || c.golpeNome === 'dor' || c.golpeNome === 'tomboRola' || c.golpeNome === 'levanta' || c.golpeNome === 'levanta2' || c.golpeNome === 'defesaEsq' || c.golpeNome === 'defesaDir' || c.golpeNome === 'carrinho' || c.golpeNome === 'carrinho2';
      const forcaOlhar = festa || noChao || this.hino ? 0 : c.golpe ? 0.5 : 1;
      this.alvoOlhar.set(bola.x - C / 2, (bola.h ?? 0) + 0.11, bola.z - L / 2);
      let espia = 0;
      if (!this.semVida) {
        // ETAPA 6: o olho vai à frente da bola que voa (0,18 s); quem vai bater olha o alvo antes e só depois a bola
        const vb = Math.hypot(this.vBola.x, this.vBola.z);
        if (vb > 6 && vb < 45) { this.alvoOlhar.x += this.vBola.x * 0.18; this.alvoOlhar.z += this.vBola.z * 0.18; }
        if (q.mira?.id === j.f.id && !c.golpe && Math.hypot(bola.x - j.x, bola.z - j.z) < 3) this.alvoOlhar.set(q.mira.x - C / 2, 1.2, q.mira.z - L / 2);
        espia = this.espiada(c, j, e, q, vel);
      }
      olharPara(c.boneco, this.alvoOlhar, c.olhar, dtA, forcaOlhar * (1 - Math.abs(espia)));
      if (espia) olharPorCimaDoOmbro(c.boneco, espia);
      if (forcaOlhar === 0 && c.rosto && w.parado > 0.5 && !c.golpe) nivelarCabeca(c.boneco, 0.06, w.parado);
      // S3: por último, os pés no chão (o golpe solta: chute, carrinho, queda têm o pé no ar de propósito)
      // (só a corrida do GASP, sem o andar dele: o tornozelo travado arrasta a ponta acima de ~6 m/s — sem trava ali;
      // com a passada inteira do GASP a trava é na ponta e vale em qualquer velocidade)
      // LOCOMOÇÃO PRÓPRIA (10/12): a passada do Mixamo (a do site, sem o epic.glb) também trava a PONTA — com o tornozelo
      // travado, o pé que rola do calcanhar pra ponta arrastava a ponta 2–3 cm em todo apoio (régua do site: P50 2,6 → 0 cm).
      const pontaG = (this.gasp(c) && this.gaspAndar(c)) || (!this.gasp(c) && !this.semPontaMixamo);
      const apoio = this.peDeApoio(c, bola);
      // (LEGACY 5 · F3: no golpe de pé, o pé plantado fica travado o golpe inteiro — o deslize da raiz até a bola e o giro
      // pro alvo o arrastavam; na janela do contato, só o de apoio)
      const golpeDePe = !this.semTravaNoGolpe && !!c.golpe && !!c.golpeNome && DE_PE.has(c.golpeNome);
      this.travarPes(c, dtA, (!c.golpe || VIRADAS.has(c.golpeNome!) || golpeDePe) && !this.semPes && fh === 0 && !(velD > 5.8 && this.gasp(c) && !pontaG && !golpeDePe), golpeDePe && !this.semPivoNoGolpe ? 0 : velD, pontaG, apoio ?? undefined, apoio && !this.semPlantio ? this.plantioDe(c, vxD, vzD) : undefined);
      // BATERIA DO CORPO · P3: a perna que está no ar não passa por dentro da que apoia. No golpe, antes do pé ir à bola
      // (a bola manda); na locomoção, no fim, junto do piso (subir o pé dobra o joelho e podia cruzar de novo).
      const pernaQueAnda = c.pes.Left.on !== c.pes.Right.on ? (c.pes.Left.on ? 1 : 0) : apoio ? (apoio === 'Left' ? 1 : 0) : -1;
      if (!this.semPernasSeparadas && c.golpe) pernasSeparadas(c.boneco, pernaQueAnda, dtA);
      // BATERIA DO CORPO · P10: a bola que chega no goleiro não entra no peito — o quadril recua e ele encaixa à frente
      if (e.goleiro && !this.semRecuoDaBola && c.tipo !== 'xbot') recuarDaBola(c.boneco, this.vBolaM.set(bola.x - C / 2, (bola.h ?? 0) + 0.11, bola.z - L / 2), this.vAlvo.set(this.vBola.x, this.vBola.h, this.vBola.z), dtA);
      if (e.goleiro) this.maoNaBolaDoGoleiro(c, bola, dtA);
      if (c.face && c.golpe && c.golpeNome && DO_PE.has(c.golpeNome) && !this.semGestoProprio) {
        this.pontoDoContato(c, c.golpeNome);
        const bate = this.peQueBate.get(this.chaveDoGolpe(c, c.golpeNome)), p = bate ? this.pernasDe(c)[bate] : null;
        if (bate && p) virarPe(p, bate, c.face, c.golpe.time - (CLIPES[c.golpeNome].contato ?? 0));
      }
      this.peNaBola(c, bola, dtA);
      this.maosNoLateral(c, bola, dtA);
      // (a bola presa: dono, sem voo, na altura das mãos e no alcance dos braços — a reposição solta sozinha)
      if (e.goleiro) this.segurarBola(c, bola, !!q.dono && q.dono.id === j.f.id && (bola.h ?? 0) > 0.7 && Math.hypot(bola.x - j.x, bola.z - j.z) < 0.9 && !(c.golpeNome && DE_JEITO.has(c.golpeNome) && c.golpe && c.golpe.time >= (CLIPES[c.golpeNome].contato ?? 0) - 0.25), dtA);
      if (!this.semVida && c.golpe && c.golpeNome && DE_PE.has(c.golpeNome) && c.golpeNome !== 'bicicleta') {
        const u = c.golpe.time - (CLIPES[c.golpeNome].contato ?? 0), forte = FORTES.has(c.golpeNome) ? 1 : 0.45;
        equilibrar(c.boneco, 0.55 * forte * THREE.MathUtils.smoothstep(u, 0, 0.15) * (1 - THREE.MathUtils.smoothstep(u, 0.3, 0.6)), 1);
      } else if (!this.semVida && c.ombro) equilibrar(c.boneco, 0.6 * Math.sin(Math.PI * Math.min(1, (c.tempo - c.ombro.desde) / OMBRO_S)), -c.ombro.lado);
      if (c.ombro) {
        const p = (c.tempo - c.ombro.desde) / OMBRO_S;
        if (p >= 1) c.ombro = undefined;
        else inclinarDeLado(c.boneco, c.ombro.lado * OMBRO_ANG * Math.sin(Math.PI * p));
      }
      // BATERIA DO CORPO · P9: depois do pé ir à bola, o joelho não fica virado pra trás; o tornozelo não dobra além do limite
      if (!this.semJoelhoFrente && c.golpe) joelhosPraFrente(c.boneco);
      // P12 (13/12): o pé foi à bola pelo caminho mais curto e a canela passou por dentro da perna de apoio: o joelho contorna
      if (!this.semJoelhoContorna) { const b = c.golpe && c.golpeNome && DE_PE.has(c.golpeNome) ? this.peQueBate.get(this.chaveDoGolpe(c, c.golpeNome)) ?? (apoio ? (apoio === 'Left' ? 'Right' : 'Left') : null) : null; joelhoLongeDaOutra(c.boneco, b, dtA); }
      if (!this.semTornozelo) tornozeloNoLimite(c.boneco);
      // BATERIA DO CORPO · P4: por último, o piso — pé abaixo do gramado sobe até a sola, dobrando o joelho
      if (!this.semPernasSeparadas && !c.golpe) { if (!this.semPiso) pisoDosPes(c.boneco, false); pernasSeparadas(c.boneco, pernaQueAnda, dtA); }
      if (!this.semPiso) pisoDosPes(c.boneco, noChao);
      // BATERIA DO AMBIENTE: o corpo não atravessa o fundo nem o lado da rede (a raiz anda o que falta, no mesmo quadro)
      if (!this.semPalcoSolido && c.noGol) foraDoPano(c.raiz, c.boneco, c.noGol, dtA);
    }

    this.animados.clear();
    for (const c of this.corpos) if (c.dono) this.animados.add(c.dono);
    if (!this.leve) return;
    for (const c of this.corpos) if (c.dono) this.leve.guardarFase(c.dono, c.fase);
    for (const j of q.jogadores) if (!this.animados.has(j.f.id)) { const e = this.estado(j.f.id, j.f.lado, j.f.slot === 'gol'); e.ang = virarCorpo(e.ang, j, q, dt); }
    this.leve.atualizar(q, dt, this.animados, (j) => this.estado(j.f.id, j.f.lado, j.f.slot === 'gol').ang, foco);
  }
}
