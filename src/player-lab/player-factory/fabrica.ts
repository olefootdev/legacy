/**
 * PLAYER FACTORY — gera identidades em lote, com diversidade CONTROLADA e reproduzível.
 *
 * Cada atleta nasce de uma semente própria (semente do lote + índice): gerar de novo com a mesma
 * semente dá o mesmo elenco. Coerência (não é sorteio solto):
 *  - o cabelo combina com a pele (afro/crespo com pele negra; liso/comprido com as outras);
 *  - o rosto parte de um preset e varia em volta dele (a variação tem teto de plausibilidade);
 *  - o corpo parte de um tipo físico coerente com o porte; altura por porte;
 *  - dois atletas do lote nunca ficam com o mesmo rosto (distância mínima) nem a mesma
 *    combinação pele + cabelo + barba + preset.
 * A fila não trava a tela: devolve o controle a cada atleta, aceita cancelamento e, se um
 * atleta falhar, registra a falha e segue (o lote não se perde).
 */
import { PRESETS_ROSTO } from '../face-engine/presets';
import { IDS_ROSTO, rostoPlausivel } from '../face-engine/controles';
import { PRESETS_CORPO, PORTES_JOHN } from '../body-engine/corpo';
import { ALTURA_DO_PORTE, dnaPadrao, distanciaDeRosto, validarDna, ehPadraoJohn, type Corte, type CorOlhos, type EstiloBarba, type MedidaCorpo, type Pele, type PlayerDNA, type Porte, type UniformeDna } from '../types/dna';
import { sorteDe, type Sorte } from '../player-dna/semente';

export interface OpcoesDoLote {
  quantidade: number;
  semente: number;
  /** 0 = todo mundo perto do preset; 1 = variação ampla (ainda plausível). */
  variacao: number;
  /** Peso de cada pele no lote. */
  peles: Partial<Record<Pele, number>>;
  /** Peso de cada porte no lote (goleiro costuma ser ~8%). */
  portes: Partial<Record<Porte, number>>;
  /** Presets de rosto permitidos (vazio = todos). */
  presetsRosto?: string[];
  uniforme: UniformeDna;
  prefixoId: string;
  /** Primeiro número do id (ole_0001…). */
  primeiroNumero: number;
}

export const LOTE_PADRAO: OpcoesDoLote = {
  quantidade: 50, semente: 2027, variacao: 0.6,
  peles: { young_caucasian_male: 3, young_caucasian_male2: 2, young_african_male: 3, young_asian_male: 1, toigo_light_skin_male_bronze: 3, mindfront_skin_male_african_middleage: 2 },
  portes: { forte: 3, medio: 4, magro: 4, goleiro: 1 },
  uniforme: dnaPadrao('x').uniform, prefixoId: 'ole_', primeiroNumero: 1,
};

/**
 * LOTE NO PADRÃO JOHN (fundador 21/11: "ele é o nosso padrão de qualidade"): todo atleta sai no corpo
 * comprado convertido (porte `comprado`), com o uniforme amarelo e preto. O que muda de um pro outro:
 * estrutura do rosto (presets + variação), tom de pele, cor de cabelo/barba, altura e medidas.
 */
export const LOTE_JOHN: OpcoesDoLote = {
  ...LOTE_PADRAO, portes: { comprado: 10, comprado_gol: 1 },
  uniforme: { ...dnaPadrao('x').uniform, camisa: '#f2e61e', camisa2: '#0d0d0c', padrao: 'listras', calcao: '#0d0d0c', calcao2: '#f2e61e', meiao: '#f2e61e', detalhe: '#0d0d0c', chuteira: '#121316', sigla: 'OLE', patrocinador: 'OLEFOOT', tecido: 'dryfit' },
};
/** Padrão JOHN: [tom que multiplica a pele da textura (vazio = a pele dele), peso, cores de cabelo/barba que combinam]. */
export const TONS_JOHN: [string | undefined, number, string[]][] = [
  [undefined, 3, ['#1a120c', '#2a1c12', '#3a2416']],
  ['#f4dccb', 1.5, ['#3a2416', '#5a3e26', '#8a6238', '#b8925a']],
  ['#d9ad8c', 3, ['#1a120c', '#2a1c12', '#3a2416']],
  ['#c58f6c', 3, ['#120d0a', '#1a120c', '#2a1c12']],
  // os escuros são castanhos pouco saturados: laranja em cima da pele dele (que já é quente) avermelhava
  ['#a8826a', 2.5, ['#0e0a08', '#1a120c']],
  ['#86634f', 2.5, ['#0b0807', '#0e0a08']],
  ['#6a4d3e', 2, ['#0b0807']],
  ['#553d32', 1.5, ['#0b0807']],
];

/** Padrão JOHN: cor dos olhos por tom (mesma ordem de TONS_JOHN): castanho domina; claro só em pele clara. */
const _OLHO_MEDIO: Partial<Record<CorOlhos, number>> = { castanho: 5, castanho_claro: 3, mel: 1.5, verde: 1, azul: 0.7 };
const _OLHO_ESCURO: Partial<Record<CorOlhos, number>> = { castanho: 9, castanho_claro: 1 };
const OLHOS_JOHN: Partial<Record<CorOlhos, number>>[] = [
  _OLHO_MEDIO, { castanho: 3, castanho_claro: 3, mel: 2, verde: 1.5, azul: 2, cinza: 0.6 }, _OLHO_MEDIO, { castanho: 6, castanho_claro: 3, mel: 1.2, verde: 0.5 },
  _OLHO_ESCURO, _OLHO_ESCURO, _OLHO_ESCURO, _OLHO_ESCURO,
];

/** Padrão JOHN: peso de cada corte por tom (mesma ordem de TONS_JOHN). 'careca' = o raspado pintado da cabeça dele. */
// Só os cortes que o arquivo do JOHN traz (scripts/atleta3d/converter_comprado.py, CORTES_BONS).
const _MEDIO: Partial<Record<Corte, number>> = { careca: 2.5, short01: 3, short04: 3, culturalibre_hair_02: 2.5, afro01: 0.5 };
const _CLARO: Partial<Record<Corte, number>> = { short01: 3, short04: 3, culturalibre_hair_02: 2.5, careca: 1.5 };
const _ESCURO: Partial<Record<Corte, number>> = { careca: 3, afro01: 3, short04: 2, short01: 1 };
const _RETINTO: Partial<Record<Corte, number>> = { careca: 3, afro01: 4, short04: 1 };
const CORTES_JOHN: Partial<Record<Corte, number>>[] = [_MEDIO, _CLARO, _MEDIO, _MEDIO, _ESCURO, _ESCURO, _RETINTO, _RETINTO];
export const CORTES_DO_JOHN: readonly Corte[] = ['careca', 'short01', 'short04', 'afro01', 'culturalibre_hair_02'];

/** Tons por pele: a textura pura + meios-termos (pardo, moreno, retinto). */
const TONS: Record<Pele, (string | undefined)[]> = {
  young_caucasian_male: [undefined, undefined, '#e0bba1', '#c99a7c', '#b98a6c'],
  young_caucasian_male2: [undefined, '#d2a98c', '#c39878'],
  young_african_male: [undefined, undefined, '#e9dcd2', '#cdbdb0', '#fff4ea'],
  young_asian_male: [undefined, '#e8d2b8'],
  toigo_light_skin_male_bronze: [undefined, undefined, '#e6c8b0', '#cfa888'],
  mindfront_skin_male_african_middleage: [undefined, undefined, '#f0e2d6'],
};
const CABELOS: Record<Pele, Partial<Record<Corte, number>>> = {
  // (21/11: comprido também saiu do sorteio — a franja cai no rosto; fica na escolha manual)
  // Cabelo preso (ponytail01) fica só na escolha manual: no sorteio, com rosto fino, lia como
  // silhueta feminina. Comprido entra pouco e sempre com barba (ver umAtleta).
  young_caucasian_male: { short01: 3, short02: 3, short03: 2, short04: 3, culturalibre_hair_02: 3, long01: 0, careca: 1 },
  young_caucasian_male2: { short01: 3, short02: 2, short03: 3, short04: 3, culturalibre_hair_02: 3, long01: 0, careca: 1 },
  young_african_male: { afro01: 4, short02: 4, short04: 2, careca: 2, short03: 1 },
  young_asian_male: { short01: 3, short03: 3, short04: 2, short02: 1, long01: 0 },
  toigo_light_skin_male_bronze: { short01: 3, short02: 3, short03: 2, short04: 3, culturalibre_hair_02: 3, careca: 1 },
  mindfront_skin_male_african_middleage: { afro01: 3, short02: 4, short04: 2, careca: 3 },
};
const CORES_CABELO: Record<Pele, string[]> = {
  young_caucasian_male: ['#1a130e', '#2a1c12', '#3a2818', '#5a3e26', '#7a5a38', '#b8925a'],
  young_caucasian_male2: ['#1a130e', '#22180f', '#3a2818', '#5a3e26'],
  young_african_male: ['#120d0a', '#120d0a', '#1a130e'],
  young_asian_male: ['#0f0c0a', '#1a130e'],
  toigo_light_skin_male_bronze: ['#120d0a', '#1a130e', '#2a1c12', '#3a2818'],
  mindfront_skin_male_african_middleage: ['#120d0a', '#1a130e'],
};
/** Cor dos olhos por pele (proporção de elenco brasileiro: castanho domina; claro só em pele clara). */
const OLHOS: Record<Pele, Partial<Record<CorOlhos, number>>> = {
  young_caucasian_male: { castanho: 5, castanho_claro: 3, mel: 2, verde: 1.2, azul: 1.2, cinza: 0.4 },
  young_caucasian_male2: { castanho: 5, castanho_claro: 3, mel: 2, verde: 1, azul: 1 },
  young_african_male: { castanho: 9, castanho_claro: 1 },
  young_asian_male: { castanho: 9, castanho_claro: 1 },
  toigo_light_skin_male_bronze: { castanho: 6, castanho_claro: 3, mel: 1.5, verde: 0.7 },
  mindfront_skin_male_african_middleage: { castanho: 9, castanho_claro: 1 },
};
const NOMES = ['Caio', 'Rafa', 'Dudu', 'Léo', 'Thiago', 'Bruno', 'Vini', 'Igor', 'Kauã', 'Davi', 'Enzo', 'Gabi', 'Matheus', 'Pedro', 'Yuri', 'Wesley', 'Jonas', 'Hugo', 'Luan', 'Nando', 'Samuel', 'Tito', 'Alan', 'Ruan', 'Marlon'];
const SOBRENOMES = ['Silva', 'Souza', 'Lima', 'Rocha', 'Costa', 'Alves', 'Nunes', 'Braga', 'Pires', 'Moura', 'Teles', 'Farias', 'Leal', 'Brito', 'Paiva', 'Duarte', 'Sales', 'Vidal', 'Cunha', 'Reis', 'Prado', 'Viana', 'Bento', 'Maia', 'Serra'];

function umAtleta(o: OpcoesDoLote, indice: number, tentativa: number): PlayerDNA {
  const semente = (Math.imul(o.semente >>> 0, 2654435761) + indice * 7919 + tentativa * 104729) >>> 0;
  const s: Sorte = sorteDe(semente);
  const id = `${o.prefixoId}${String(o.primeiroNumero + indice).padStart(4, '0')}`;
  const d = dnaPadrao(id, semente);
  d.origem = 'fabrica';
  d.status = 'needs_review';
  // pele → cabelo coerente
  const pele = s.pesado<Pele>(o.peles);
  const cabelo = s.pesado<Corte>(CABELOS[pele]);
  const estiloBarba = s.pesado<EstiloBarba>(cabelo === 'long01' ? { rala: 3, cheia: 3, cavanhaque: 1 } : { sem: 3, rala: 4, cheia: 2, cavanhaque: 1.5, bigode: 0.7 });
  d.appearance = {
    pele, tomPele: s.um(TONS[pele]), cabelo, corCabelo: s.um(CORES_CABELO[pele]),
    estiloBarba, barba: estiloBarba === 'sem' ? 0 : Math.round(s.entre(0.35, 0.9) * 100) / 100,
    // sorteio à parte: a cor dos olhos entrou depois e não pode mexer na sequência que já definia o elenco
    olhos: sorteDe((semente ^ 0x0e1e5) >>> 0).pesado<CorOlhos>(OLHOS[pele]),
  };
  // rosto: preset + variação em volta
  const permitidos = PRESETS_ROSTO.filter((p) => !o.presetsRosto?.length || o.presetsRosto.includes(p.id));
  const preset = s.um(permitidos.length ? permitidos : PRESETS_ROSTO);
  const morphs: Record<string, number> = { ...preset.morphs };
  const v = Math.max(0, Math.min(1, o.variacao));
  for (const k of IDS_ROSTO) {
    // nem todo controle mexe: uns 55% deles, com desvio pequeno — é o que separa dois atletas do mesmo preset
    if (s.n() < 0.55) morphs[k] = (morphs[k] ?? 0) + s.normal(0.18 + 0.4 * v);
  }
  d.face = { preset: preset.id, morphs: rostoPlausivel(morphs) };
  // corpo: tipo físico coerente com o porte
  const porte = s.pesado<Porte>(o.portes);
  const tipos = PRESETS_CORPO.filter((t) => t.base === porte);
  const tipo = s.um(tipos.length ? tipos : PRESETS_CORPO);
  d.body = { ...d.body, ...tipo.medidas, base: porte, preset: tipo.id };
  d.body.altura = Math.round(((tipo.medidas.altura ?? ALTURA_DO_PORTE[porte]) + s.normal(0.05 + 0.03 * v)) * 100) / 100;
  for (const m of ['ombros', 'torax', 'cintura', 'quadril', 'bracosComprimento', 'bracosEspessura', 'pernasComprimento', 'coxas', 'panturrilhas', 'musculo'] as const) {
    d.body[m] = Math.round(Math.max(-1, Math.min(1, d.body[m] + s.normal(0.15 + 0.3 * v))) * 100) / 100;
  }
  if (ehPadraoJohn(porte)) {
    // Padrão JOHN: pele, barba e cabelo são a pintura da cabeça dele — o que varia é o TOM e a COR.
    // Sorteio à parte (não mexe na sequência dos outros portes). Medidas pela metade: a roupa dele é
    // malha própria, não acompanha exageros de ombro e cintura.
    const sj = sorteDe((semente ^ 0x70a11) >>> 0);
    const i = Number(sj.pesado<string>(Object.fromEntries(TONS_JOHN.map((t, k) => [String(k), t[1]]))));
    const [tom, , cores] = TONS_JOHN[i]!;
    // corte: sorteio à parte (entrou depois; não mexe em quem cada um já era). 'careca' aqui = o raspado pintado dele.
    const cabelo = sorteDe((semente ^ 0xcab31) >>> 0).pesado<Corte>(CORTES_JOHN[i]!);
    // olhos e sobrancelha: pintura da cabeça dele, recolorida/afinada no shader. Sorteios à parte (entraram depois).
    const olhosJ = sorteDe((semente ^ 0x0e1e5) >>> 0).pesado<CorOlhos>(OLHOS_JOHN[i]!);
    const sobrJ = sorteDe((semente ^ 0x50b7a) >>> 0).pesado<'media' | 'fina' | 'grossa'>({ media: 5, fina: 2.5, grossa: 2.5 });
    // barba: sorteio à parte (entrou depois). A pintura dele é a barba cheia; os outros níveis misturam com o rosto liso.
    const sb = sorteDe((semente ^ 0xba7ba) >>> 0);
    const barbaJ = sb.pesado<EstiloBarba>({ sem: 3, rala: 3.5, cheia: 2.5, cavanhaque: 1.5, bigode: 0.5 });
    d.appearance = { ...d.appearance, pele: 'young_caucasian_male', tomPele: tom, cabelo, corCabelo: sj.um(cores), estiloBarba: barbaJ, barba: barbaJ === 'sem' ? 0 : Math.round(sb.entre(0.45, 1) * 100) / 100, olhos: olhosJ, ...(sobrJ === 'media' ? {} : { sobrancelha: sobrJ }) };
    for (const m of ['ombros', 'torax', 'cintura', 'quadril', 'bracosComprimento', 'bracosEspessura', 'pernasComprimento', 'coxas', 'panturrilhas', 'musculo'] as const) d.body[m] = Math.round(d.body[m] * 50) / 100;
    d.body.altura = Math.round(((porte === 'comprado_gol' ? 1.88 : 1.79) + sj.normal(0.055)) * 100) / 100;
    // porte: sorteio à parte (entrou depois); as medidas do porte somam com a variação pequena de cada um
    const pj = PORTES_JOHN.find((x) => x.id === sorteDe((semente ^ 0x907e5) >>> 0).pesado<string>(porte === 'comprado_gol' ? { john_atletico: 5, john_forte: 4, john_magro: 1 } : { john_magro: 3, john_atletico: 4, john_forte: 3 }))!;
    d.body.preset = pj.id;
    for (const [m, val] of Object.entries(pj.medidas) as [MedidaCorpo, number][]) d.body[m] = Math.round(Math.max(-1, Math.min(1, d.body[m] + val)) * 100) / 100;
  }
  const sobrenome = s.um(SOBRENOMES);
  d.name = `${s.um(NOMES)} ${sobrenome}`;
  const gol = porte === 'goleiro' || porte === 'comprado_gol';
  d.uniform = { ...o.uniforme, numero: gol ? s.um([1, 12, 23]) : s.int(2, 30), nome: sobrenome.toUpperCase() };
  // goleiro do padrão JOHN: uniforme próprio (verde liso, luva clara) — não pode vestir a camisa da linha
  if (porte === 'comprado_gol') d.uniform = { ...d.uniform, camisa: '#1f8a4c', camisa2: '#14643a', padrao: 'liso', calcao: '#0d0d0c', calcao2: '#1f8a4c', meiao: '#1f8a4c', detalhe: '#f2e61e', luva: '#f2f2f2' };
  return validarDna(d).dna;
}

// (padrão JOHN: o corte e a barba entraram depois do elenco aprovado e ficam FORA da assinatura — com ele dentro, o filtro de
// repetidos aceitava/recusava outros candidatos e duas pessoas do elenco fixo mudavam de rosto)
const assinatura = (d: PlayerDNA) => `${d.appearance.pele}|${d.appearance.tomPele ?? ''}|${ehPadraoJohn(d.body.base) ? 'short02' : d.appearance.cabelo}|${ehPadraoJohn(d.body.base) ? 'sem' : d.appearance.estiloBarba}|${d.face.preset}`;
/** Abaixo disso dois rostos se confundem na câmera do lance. */
export const DISTANCIA_MINIMA = 0.11;

export interface ProgressoDoLote { feitos: number; total: number; falhas: { indice: number; erro: string }[] }

/** Gera sem travar a tela. `sinal.aborted` cancela (devolve o que já ficou pronto). */
export async function gerarLote(
  opcoes: OpcoesDoLote, aoAvancar?: (p: ProgressoDoLote, dna: PlayerDNA | null) => void, sinal?: AbortSignal,
  existentes: PlayerDNA[] = [],
): Promise<{ jogadores: PlayerDNA[]; falhas: ProgressoDoLote['falhas']; cancelado: boolean }> {
  const o = { ...opcoes, quantidade: Math.max(1, Math.min(500, Math.round(opcoes.quantidade))) };
  const jogadores: PlayerDNA[] = [];
  const falhas: ProgressoDoLote['falhas'] = [];
  const vistos = new Set(existentes.map(assinatura));
  const numeros = new Set<number>();
  for (let i = 0; i < o.quantidade; i++) {
    if (sinal?.aborted) return { jogadores, falhas, cancelado: true };
    try {
      let d: PlayerDNA | null = null;
      for (let t = 0; t < 40 && !d; t++) {
        const c = umAtleta(o, i, t);
        const repetido = vistos.has(assinatura(c)) && t < 30;
        const parecido = [...existentes, ...jogadores].some((x) => distanciaDeRosto(x, c) < DISTANCIA_MINIMA);
        if (!repetido && !parecido) d = c;
      }
      if (!d) throw new Error('não achou identidade distinta em 40 tentativas (reduza a quantidade ou aumente a variação)');
      // número de camisa sem repetir dentro do lote (até acabar a faixa)
      while (numeros.has(d.uniform.numero) && numeros.size < 98) d.uniform.numero = (d.uniform.numero % 99) + 1;
      numeros.add(d.uniform.numero);
      vistos.add(assinatura(d));
      jogadores.push(d);
      aoAvancar?.({ feitos: i + 1, total: o.quantidade, falhas }, d);
    } catch (e) {
      falhas.push({ indice: i, erro: e instanceof Error ? e.message : String(e) });
      aoAvancar?.({ feitos: i + 1, total: o.quantidade, falhas }, null);
    }
    // devolve o quadro: a interface continua respondendo
    if (i % 4 === 3) await new Promise<void>((r) => setTimeout(r, 0));
  }
  return { jogadores, falhas, cancelado: false };
}

/** Um atleta novo, coerente, a partir de uma semente (botão Randomizar). */
export function randomizar(base: PlayerDNA, semente: number, variacao = 0.6): PlayerDNA {
  const d = umAtleta({ ...(ehPadraoJohn(base.body.base) ? { ...LOTE_JOHN, portes: { [base.body.base]: 1 } } : LOTE_PADRAO), semente, variacao, uniforme: base.uniform, prefixoId: '', primeiroNumero: 0 }, 0, 0);   // quem é do padrão JOHN continua nele
  return validarDna({ ...d, playerId: base.playerId, name: base.name, origem: base.origem, vinculo: base.vinculo, status: 'draft', uniform: base.uniform, criadoEm: base.criadoEm, versao: base.versao }).dna;
}
