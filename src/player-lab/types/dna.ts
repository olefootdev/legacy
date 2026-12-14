/**
 * PLAYER DNA — a identidade visual persistente de um atleta do Olefoot.
 *
 * Um DNA não guarda malha: guarda as ESCOLHAS (porte, controles de rosto, medidas do corpo,
 * cabelo, pele, uniforme). O mesmo DNA monta o mesmo atleta no Player Lab e na partida 3D
 * (src/player-lab/character/atleta.ts aplica nos corpos de public/partida3d/atletas).
 *
 * Regras: versionado (`schemaVersion`), validado na entrada (`validarDna` nunca devolve valor
 * fora da faixa) e migrável (`migrarDna` aceita versões antigas e o exemplo conceitual v0).
 */
import { CONTROLES_ROSTO } from '../face-engine/controles';
import type { CorOlhos } from '@/partida3d/uniforme3d';
import { ehEstampa, ehTecido, type EstampaId, type TecidoId } from '@/partida3d/tecidoCatalogo';

export type { CorOlhos };
/** As seis íris (a mesma lista do shader; aqui sem three, pros testes de terminal). */
export const CORES_OLHOS = ['castanho', 'castanho_claro', 'mel', 'verde', 'azul', 'cinza'] as const satisfies readonly CorOlhos[];

export const SCHEMA_VERSION = 1 as const;

/** 'comprado' = corpo de terceiro convertido (scripts/atleta3d/converter_comprado.py): veste o uniforme; rosto editável e 4 cortes de cabelo transferidos dos nossos (mais o raspado pintado dele = 'careca'). */
export type Porte = 'forte' | 'medio' | 'magro' | 'goleiro' | 'comprado' | 'comprado_gol';
export const PORTES: readonly Porte[] = ['forte', 'medio', 'magro', 'goleiro', 'comprado', 'comprado_gol'];
/** Os portes do PADRÃO JOHN (corpo comprado): linha e goleiro. */
export const ehPadraoJohn = (p: Porte): boolean => p === 'comprado' || p === 'comprado_gol';

export type StatusJogador = 'draft' | 'processing' | 'needs_review' | 'approved' | 'rejected' | 'exported';
export const STATUS: readonly StatusJogador[] = ['draft', 'processing', 'needs_review', 'approved', 'rejected', 'exported'];

export type EstiloBarba = 'sem' | 'rala' | 'cheia' | 'cavanhaque' | 'bigode';
export const ESTILOS_BARBA: readonly EstiloBarba[] = ['sem', 'rala', 'cheia', 'cavanhaque', 'bigode'];

export const CORTES = ['short01', 'short02', 'short03', 'short04', 'afro01', 'long01', 'ponytail01',
  'culturalibre_hair_02', // pacote Hair 01 do MakeHuman (CC0), 21/11
  'careca'] as const;
export type Corte = (typeof CORTES)[number];

export const PELES = ['young_caucasian_male', 'young_caucasian_male2', 'young_african_male', 'young_asian_male',
  // pacote Skins 02 do MakeHuman (CC0), instalado em 21/11
  'toigo_light_skin_male_bronze', 'mindfront_skin_male_african_middleage'] as const;
export type Pele = (typeof PELES)[number];

export type PadraoCamisa = 'liso' | 'listras' | 'faixa' | 'paineis';

/** Medidas do corpo: `altura` em metros; o resto de −1 (menos) a +1 (mais), 0 = o porte como veio. */
export interface CorpoDna {
  base: Porte;
  preset: string;
  altura: number;
  ombros: number;
  torax: number;
  cintura: number;
  quadril: number;
  bracosComprimento: number;
  bracosEspessura: number;
  pernasComprimento: number;
  coxas: number;
  panturrilhas: number;
  musculo: number;
}
export const MEDIDAS_CORPO = ['ombros', 'torax', 'cintura', 'quadril', 'bracosComprimento', 'bracosEspessura', 'pernasComprimento', 'coxas', 'panturrilhas', 'musculo'] as const;
export type MedidaCorpo = (typeof MEDIDAS_CORPO)[number];
export const ALTURA_MIN = 1.62, ALTURA_MAX = 2.02;

export interface AparenciaDna {
  pele: Pele;
  /** Tom multiplicado na textura (hex) — meio-termo entre as peles; vazio = a textura pura. */
  tomPele?: string;
  cabelo: Corte;
  corCabelo: string;
  /** Cor da íris; vazio = castanho. */
  olhos?: CorOlhos;
  /** Sobrancelha do padrão JOHN (pintura): vazio = a dele. Os outros portes têm malha própria e ignoram. */
  sobrancelha?: 'fina' | 'grossa';
  estiloBarba: EstiloBarba;
  /** 0–1 (densidade). */
  barba: number;
}

export interface UniformeDna {
  camisa: string;
  camisa2?: string;
  camisa3?: string;
  padrao: PadraoCamisa;
  calcao: string;
  calcao2?: string;
  meiao?: string;
  detalhe?: string;
  contorno?: string;
  chuteira?: string;
  chuteira2?: string;
  /** Corpo de atleta (partida3d/corpoAtleta.ts): modelo da chuteira, manga térmica nesta cor, esparadrapo no punho. */
  modeloChuteira?: 'classica' | 'veloz' | 'controle'; segundaPele?: string; esparadrapo?: 0 | 1 | 2;
  luva?: string;
  numero: number;
  nome: string;
  sigla?: string;
  patrocinador?: string;
  /** Gola da camisa (sem valor = V). */
  gola?: 'v' | 'redonda';
  /** Braçadeira de capitão. */
  capitao?: boolean;
  /** Tecido da camisa (o calção vai de microfibra); sem valor = a trama calculada de antes. */
  tecido?: TecidoId;
  /** Estampa sublimada; sem valor = sem estampa. */
  estampa?: EstampaId;
  /** Cor da estampa; sem valor = tom da própria camisa. */
  corEstampa?: string;
  /** 0–1 (sem valor = 1). */
  estampaForca?: number;
  /** false = estampa só na camisa. */
  estampaCalcao?: boolean;
}

/**
 * MOVIMENTO (12/12): o jeito de correr deste atleta (partida3d/jeito.ts). Tudo opcional: o que faltar sai do porte, da
 * posição e da semente dele. Só muda o desenho do corpo; nada aqui entra na conta da partida.
 */
export interface MovimentoDna {
  /** Ritmo da passada (0,92–1,08; 1 = o do clipe). */ ritmo?: number;
  /** Balanço do braço (0,6–1,5). */ braco?: number;
  /** Cotovelo pra fora (−0,25–0,3 rad). */ abre?: number;
  /** Cotovelo mais dobrado (+) ou solto (−) (−0,5–0,5 rad). */ cotovelo?: number;
  /** Tronco pra frente (+) ou reto (−) (−0,12–0,15 rad). */ tronco?: number;
  /** Cabeça baixa (+) ou alta (−) (−0,1–0,1 rad). */ cabeca?: number;
  /** Ombro que ele leva mais alto (−0,08–0,08 rad). */ ombro?: number;
}
export const FAIXAS_MOVIMENTO: Record<keyof MovimentoDna, [number, number]> = { ritmo: [0.92, 1.08], braco: [0.6, 1.5], abre: [-0.25, 0.3], cotovelo: [-0.5, 0.5], tronco: [-0.12, 0.15], cabeca: [-0.1, 0.1], ombro: [-0.08, 0.08] };

export interface QcDna {
  /** Clipes que o usuário rodou no Animation Lab antes de aprovar. */
  animTestadas: string[];
  /** Última exportação validada (reimportada com sucesso). */
  exportacao?: { em: string; bytes: number; triangulos: number; ossos: number; ok: boolean; avisos: string[] };
  decisao?: { status: 'approved' | 'rejected'; em: string; nota?: string };
}

export interface PlayerDNA {
  schemaVersion: typeof SCHEMA_VERSION;
  playerId: string;
  visualSeed: number;
  name: string;
  origem: 'criado' | 'fabrica' | 'importado';
  /** Liga este visual a um jogador do jogo (id da ficha na partida). Sem vínculo o jogo não usa. */
  vinculo?: { jogadorId?: string };
  face: { preset: string; morphs: Record<string, number> };
  body: CorpoDna;
  appearance: AparenciaDna;
  uniform: UniformeDna;
  /** O jeito de correr (sem o campo = o que o porte, a posição e a semente dão). */
  movimento?: MovimentoDna;
  /** Pé bom (o canhoto bate com os clipes espelhados). Sem o campo: o do cadastro do jogador, ou 1 em 5 pela semente. */
  peBom?: 'direito' | 'esquerdo';
  status: StatusJogador;
  notas?: string;
  qc: QcDna;
  /** Miniatura (data URL pequena) pra biblioteca. */
  miniatura?: string;
  /** Só pra `origem: 'importado'`: id do arquivo GLB guardado na biblioteca. */
  arquivoImportado?: string;
  versao: number;
  criadoEm: string;
  atualizadoEm: string;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const lim = (v: unknown, a: number, b: number, padrao: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : padrao);
const cor = (v: unknown, padrao: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : padrao);
const corOpc = (v: unknown) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : undefined);
const um = <T extends string>(v: unknown, lista: readonly T[], padrao: T): T => (lista.includes(v as T) ? (v as T) : padrao);
const texto = (v: unknown, max: number, padrao = '') => (typeof v === 'string' ? v.slice(0, max) : padrao);

export const ALTURA_DO_PORTE: Record<Porte, number> = { forte: 1.86, medio: 1.8, magro: 1.76, goleiro: 1.9, comprado: 1.79, comprado_gol: 1.79 };

export function dnaPadrao(playerId: string, seed = 1): PlayerDNA {
  const agora = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION, playerId, visualSeed: seed >>> 0, name: 'Novo atleta', origem: 'criado',
    face: { preset: 'base', morphs: {} },
    body: { base: 'medio', preset: 'atletico', altura: ALTURA_DO_PORTE.medio, ombros: 0, torax: 0, cintura: 0, quadril: 0, bracosComprimento: 0, bracosEspessura: 0, pernasComprimento: 0, coxas: 0, panturrilhas: 0, musculo: 0 },
    appearance: { pele: 'young_caucasian_male', cabelo: 'short02', corCabelo: '#22180f', estiloBarba: 'rala', barba: 0.4 },
    uniform: { camisa: '#f2e61e', padrao: 'liso', calcao: '#0d0d0c', calcao2: '#f2e61e', meiao: '#f2e61e', detalhe: '#0d0d0c', contorno: '#eee9df', chuteira: '#16181d', chuteira2: '#f2e61e', luva: '#f2f2f2', numero: 10, nome: 'ATLETA', sigla: 'OLE', tecido: 'dryfit' },
    status: 'draft', qc: { animTestadas: [] }, versao: 1, criadoEm: agora, atualizadoEm: agora,
  };
}

export interface ResultadoValidacao { dna: PlayerDNA; avisos: string[] }

/** Devolve um DNA SEMPRE dentro das faixas (o que veio errado vira aviso, não exceção). */
export function validarDna(bruto: unknown): ResultadoValidacao {
  const avisos: string[] = [];
  const e = (bruto ?? {}) as Record<string, any>;
  const id = typeof e.playerId === 'string' && e.playerId.trim() ? e.playerId.trim().slice(0, 64) : '';
  if (!id) avisos.push('playerId ausente');
  const d = dnaPadrao(id || 'sem_id', typeof e.visualSeed === 'number' ? e.visualSeed : 1);
  d.name = texto(e.name, 60, d.name) || d.name;
  d.origem = um(e.origem, ['criado', 'fabrica', 'importado'] as const, 'criado');
  if (e.vinculo && typeof e.vinculo.jogadorId === 'string' && e.vinculo.jogadorId) d.vinculo = { jogadorId: e.vinculo.jogadorId.slice(0, 120) };
  // rosto: só controles que existem, cada um em −1..1
  const morphs: Record<string, number> = {};
  const brutoMorphs = (e.face?.morphs ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(brutoMorphs)) {
    if (!(k in CONTROLES_ROSTO)) { avisos.push(`controle de rosto desconhecido: ${k}`); continue; }
    const n = lim(v, -1, 1, 0);
    if (n !== v) avisos.push(`rosto.${k} fora da faixa`);
    if (Math.abs(n) > 1e-4) morphs[k] = Math.round(n * 1000) / 1000;
  }
  d.face = { preset: texto(e.face?.preset, 40, 'base') || 'base', morphs };
  const b = (e.body ?? {}) as Record<string, unknown>;
  d.body.base = um(b.base, PORTES, 'medio');
  d.body.preset = texto(b.preset, 40, 'atletico') || 'atletico';
  d.body.altura = Math.round(lim(b.altura, ALTURA_MIN, ALTURA_MAX, ALTURA_DO_PORTE[d.body.base]) * 100) / 100;
  if (typeof b.altura === 'number' && b.altura !== d.body.altura && Math.abs(b.altura - d.body.altura) > 0.006) avisos.push('altura fora da faixa');
  for (const m of MEDIDAS_CORPO) d.body[m] = Math.round(lim(b[m], -1, 1, 0) * 1000) / 1000;
  const a = (e.appearance ?? {}) as Record<string, unknown>;
  d.appearance = {
    pele: um(a.pele, PELES, d.appearance.pele), tomPele: corOpc(a.tomPele), cabelo: um(a.cabelo, CORTES, d.appearance.cabelo),
    corCabelo: cor(a.corCabelo, d.appearance.corCabelo), olhos: a.olhos === undefined ? undefined : um(a.olhos, CORES_OLHOS, 'castanho'), ...(a.sobrancelha === 'fina' || a.sobrancelha === 'grossa' ? { sobrancelha: a.sobrancelha } : {}), estiloBarba: um(a.estiloBarba, ESTILOS_BARBA, 'rala'), barba: lim(a.barba, 0, 1, 0.4),
  };
  const u = (e.uniform ?? {}) as Record<string, unknown>;
  d.uniform = {
    camisa: cor(u.camisa, d.uniform.camisa), camisa2: corOpc(u.camisa2), camisa3: corOpc(u.camisa3), padrao: um(u.padrao, ['liso', 'listras', 'faixa', 'paineis'] as const, 'liso'),
    calcao: cor(u.calcao, d.uniform.calcao), calcao2: corOpc(u.calcao2), meiao: corOpc(u.meiao), detalhe: corOpc(u.detalhe), contorno: corOpc(u.contorno),
    chuteira: corOpc(u.chuteira), chuteira2: corOpc(u.chuteira2), luva: corOpc(u.luva),
    numero: Math.round(lim(u.numero, 1, 99, 10)), nome: texto(u.nome, 11, 'ATLETA').toUpperCase(), sigla: texto(u.sigla, 4) || undefined, patrocinador: texto(u.patrocinador, 10) || undefined,
    gola: u.gola === 'redonda' ? 'redonda' : undefined, capitao: u.capitao === true ? true : undefined,
  };
  if (u.modeloChuteira === 'classica' || u.modeloChuteira === 'veloz' || u.modeloChuteira === 'controle') d.uniform.modeloChuteira = u.modeloChuteira;
  const manga = corOpc(u.segundaPele); if (manga) d.uniform.segundaPele = manga;
  if (u.esparadrapo === 1 || u.esparadrapo === 2) d.uniform.esparadrapo = u.esparadrapo;
  // tecido e estampa (06/12): sem os campos, o uniforme fica exatamente como era (nenhuma chave nova aparece)
  if (u.tecido !== undefined) { if (ehTecido(u.tecido)) d.uniform.tecido = u.tecido; else avisos.push(`tecido desconhecido: ${String(u.tecido)}`); }
  if (u.estampa !== undefined) { if (ehEstampa(u.estampa)) d.uniform.estampa = u.estampa; else avisos.push(`estampa desconhecida: ${String(u.estampa)}`); }
  if (d.uniform.estampa) {
    const ce = corOpc(u.corEstampa); if (ce) d.uniform.corEstampa = ce;
    if (u.estampaForca !== undefined) d.uniform.estampaForca = Math.round(lim(u.estampaForca, 0, 1, 1) * 100) / 100;
    if (u.estampaCalcao === false) d.uniform.estampaCalcao = false;
  }
  if (e.movimento && typeof e.movimento === 'object') {
    const mv: MovimentoDna = {};
    for (const k of Object.keys(FAIXAS_MOVIMENTO) as (keyof MovimentoDna)[]) {
      const v = (e.movimento as Record<string, unknown>)[k];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      const [a0, b0] = FAIXAS_MOVIMENTO[k], n = Math.min(b0, Math.max(a0, v));
      if (n !== v) avisos.push(`movimento.${k} fora da faixa`);
      mv[k] = Math.round(n * 1000) / 1000;
    }
    if (Object.keys(mv).length) d.movimento = mv;
  }
  if (e.peBom === 'direito' || e.peBom === 'esquerdo') d.peBom = e.peBom;
  d.status = um(e.status, STATUS, 'draft');
  d.notas = texto(e.notas, 2000) || undefined;
  const q = (e.qc ?? {}) as Record<string, any>;
  d.qc = { animTestadas: Array.isArray(q.animTestadas) ? q.animTestadas.filter((x: unknown) => typeof x === 'string').slice(0, 40) : [], exportacao: q.exportacao, decisao: q.decisao };
  if (typeof e.miniatura === 'string' && e.miniatura.startsWith('data:image/')) d.miniatura = e.miniatura;
  if (typeof e.arquivoImportado === 'string') d.arquivoImportado = e.arquivoImportado;
  d.versao = Math.max(1, Math.round(lim(e.versao, 1, 1e6, 1)));
  d.criadoEm = typeof e.criadoEm === 'string' ? e.criadoEm : d.criadoEm;
  d.atualizadoEm = typeof e.atualizadoEm === 'string' ? e.atualizadoEm : d.atualizadoEm;
  return { dna: d, avisos };
}

/**
 * Leva qualquer versão conhecida pro schema atual.
 * v0 = o exemplo conceitual do briefing (jawWidth/noseWidth… em 0–1, body.height, appearance.hair/beard/skin).
 */
export function migrarDna(bruto: unknown): ResultadoValidacao {
  const e = { ...((bruto ?? {}) as Record<string, any>) };
  const v = typeof e.schemaVersion === 'number' ? e.schemaVersion : 0;
  const notas: string[] = [];
  if (v > SCHEMA_VERSION) notas.push(`schema ${v} é mais novo que este app (${SCHEMA_VERSION}): campos desconhecidos foram ignorados`);
  if (v < 1 || e.face?.morphs?.jawWidth !== undefined || e.body?.height !== undefined) {
    const V0: Record<string, string> = { jawWidth: 'mandibula', noseWidth: 'nariz_largura', eyeSpacing: 'olhos_distancia', cheekVolume: 'bochechas', faceLength: 'rosto_comprimento' };
    const m: Record<string, number> = {};
    for (const [k, val] of Object.entries((e.face?.morphs ?? {}) as Record<string, unknown>)) {
      const novo = V0[k];
      if (novo && typeof val === 'number') m[novo] = Math.max(-1, Math.min(1, (val - 0.5) * 2));   // 0–1 com meio neutro → −1..1
      else if (k in CONTROLES_ROSTO && typeof val === 'number') m[k] = val;
    }
    e.face = { preset: e.face?.preset ?? 'base', morphs: m };
    if (e.body && e.body.height !== undefined) e.body = { ...e.body, altura: e.body.height };
    const ap = e.appearance ?? {};
    if (ap.hair !== undefined || ap.beard !== undefined || ap.skin !== undefined) {
      e.appearance = { ...ap, cabelo: ap.cabelo ?? ap.hair, estiloBarba: ap.estiloBarba ?? ap.beard, pele: ap.pele ?? ap.skin };
    }
    notas.push(`migrado do schema ${v} para ${SCHEMA_VERSION}`);
  }
  e.schemaVersion = SCHEMA_VERSION;
  const r = validarDna(e);
  // ids de catálogo que não existem mais não são erro de migração: caem no padrão
  return { dna: r.dna, avisos: [...notas, ...r.avisos.filter((a) => !(v < 1 && a.startsWith('controle de rosto desconhecido')))] };
}

/** Distância entre dois rostos (0 = iguais): média do quadrado das diferenças nos controles. */
export function distanciaDeRosto(a: PlayerDNA, b: PlayerDNA): number {
  let s = 0, n = 0;
  for (const k of Object.keys(CONTROLES_ROSTO)) { const d = (a.face.morphs[k] ?? 0) - (b.face.morphs[k] ?? 0); s += d * d; n++; }
  return Math.sqrt(s / Math.max(1, n));
}
