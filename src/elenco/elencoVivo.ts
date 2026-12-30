/**
 * ELENCO VIVO (Fase 2 do plano "Olefoot engajado"). PURO: sem React nem relógio próprio.
 *
 *  - IDADE: sobe 1 a cada virada da temporada oficial (game/temporada.ts). Quem não tinha
 *    idade ganha uma (semente do clube + jogador). A partir de 33 o corpo pesa: −1 em cada
 *    atributo por temporada.
 *  - APOSENTADORIA: aos 38+, o jogador pendura as chuteiras. O que o manager PAGOU não some
 *    de graça: entra a indenização pelo valor de mercado. Nunca se aposentam: o jogador
 *    criado pela foto, os Legacy e as lendas da Fundação.
 *  - ACADEMIA: a cada temporada a base revela 1–3 jovens (16–18 anos), conforme o nível.
 *  - OLHEIRO (cargo Juvenil+): toda semana indica 3 do catálogo que reforçam a posição
 *    mais fraca do elenco.
 *  - PROPOSTAS DA IA: toda semana 2 clubes de IA fazem proposta por jogadores seus
 *    (aceitar, recusar, contraproposta). Valem 7 dias.
 *  - PAPEL NO ELENCO: titular, rodízio, promessa. Titular fora do time fica chateado;
 *    promessa que joga se empolga — mexe na moral (systems/playerMoral).
 */
import type { PlayerAttributes, PlayerEntity } from '@/entities/types';
import { createPlayer, overallFromAttributes } from '@/entities/player';
import { L } from '@/i18n/L';

export type Papel = 'titular' | 'rodizio' | 'promessa';

export interface PropostaDaIA {
  id: string;
  playerId: string;
  playerName: string;
  clube: string;
  valor: number;
  /** O máximo que o clube aceita pagar numa contraproposta (o manager não vê). */
  teto: number;
  semana: string;
  status: 'aberta' | 'aceita' | 'recusada' | 'expirada';
  contra?: number;
}

export interface Aposentado { id: string; nome: string; idade: number; temporada: string; indenizacao: number }

export interface ElencoVivoState {
  /** Temporada em que a última virada do elenco rodou. */
  temporada?: string;
  papeis: Record<string, Papel>;
  propostas: PropostaDaIA[];
  semanaDasPropostas?: string;
  aposentados: Aposentado[];
  /** Ids dos jovens revelados pela base (pra mostrar o selo "da base"). */
  daBase: string[];
}

export const elencoVivoVazio = (): ElencoVivoState => ({ papeis: {}, propostas: [], aposentados: [], daBase: [] });

/** Lê o estado salvo (aparelho ou nuvem) sem confiar no formato. */
export function hidratarElencoVivo(raw: unknown): ElencoVivoState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ElencoVivoState>;
  const papeis: Record<string, Papel> = {};
  for (const [k, v] of Object.entries(r.papeis ?? {})) if (v === 'titular' || v === 'rodizio' || v === 'promessa') papeis[k] = v;
  return {
    temporada: typeof r.temporada === 'string' ? r.temporada : undefined,
    semanaDasPropostas: typeof r.semanaDasPropostas === 'string' ? r.semanaDasPropostas : undefined,
    papeis,
    propostas: Array.isArray(r.propostas) ? r.propostas.filter((p) => p && typeof p.id === 'string' && typeof p.valor === 'number').slice(-30) : [],
    aposentados: Array.isArray(r.aposentados) ? r.aposentados.filter((a) => a && typeof a.id === 'string').slice(-60) : [],
    daBase: Array.isArray(r.daBase) ? r.daBase.filter((x) => typeof x === 'string').slice(-60) : [],
  };
}

// ───────────────────────────── semente ─────────────────────────────

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function sorteador(semente: string): () => number {
  let a = hash(semente) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Semana ISO (Brasília) — 'YYYY-Www'. */
export function semanaISO(diaBrt: string): string {
  const d = new Date(`${diaBrt}T12:00:00Z`);
  const dia = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dia + 3);
  const ano = d.getUTCFullYear();
  const primeira = new Date(Date.UTC(ano, 0, 4));
  const n = 1 + Math.round(((d.getTime() - primeira.getTime()) / 86400_000 - 3 + ((primeira.getUTCDay() + 6) % 7)) / 7);
  return `${ano}-W${String(n).padStart(2, '0')}`;
}

// ───────────────────────────── regras ─────────────────────────────

export const IDADE_DO_DECLINIO = 33;
export const IDADE_DA_APOSENTADORIA = 38;

/** Quem nunca se aposenta nem recebe proposta da IA. */
export function protegido(p: PlayerEntity): boolean {
  return !!p.criadoPorFoto || !!p.cardDaHistoria || !!p.isLegacy || !!p.edicaoFundacao;
}

export function ovrDe(p: PlayerEntity): number {
  return p.mintOverall && !p.attrs ? p.mintOverall : overallFromAttributes(p.attrs as PlayerAttributes, p.pos);
}

/** Valor do jogador em EXP: o de mercado, se houver; senão pelo OVR. */
export function valorEmExp(p: PlayerEntity): number {
  if (p.marketValueExp && p.marketValueExp > 0) return Math.round(p.marketValueExp);
  const o = ovrDe(p);
  return Math.max(5_000, Math.round(o * o * 50));
}

export function jovensPorNivel(nivelDaAcademia: number): number {
  return nivelDaAcademia >= 4 ? 3 : nivelDaAcademia >= 2 ? 2 : 1;
}

const NOMES = ['Caio', 'Davi', 'Enzo', 'Gael', 'Heitor', 'Ian', 'Joaquim', 'Kauã', 'Levi', 'Murilo', 'Nicolas', 'Otávio', 'Pietro', 'Ravi', 'Samuel', 'Theo', 'Vicente', 'Yuri', 'Bento', 'Lorenzo', 'Matheus', 'Bryan', 'Arthur', 'Benício'];
const SOBRENOMES = ['Aragão', 'Bezerra', 'Cordeiro', 'Damasceno', 'Esteves', 'Falcão', 'Guedes', 'Holanda', 'Iório', 'Jardim', 'Leão', 'Macedo', 'Nogueira', 'Pacheco', 'Queiroz', 'Rangel', 'Siqueira', 'Teles', 'Vieira', 'Xavier', 'Brandão', 'Monteiro', 'Prates', 'Sampaio'];
const POSICOES = ['GOL', 'ZAG', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MC', 'MEI', 'PE', 'PD', 'ATA', 'ATA'];

function attrsEm(v: number, r: () => number): PlayerAttributes {
  const a = () => Math.max(25, Math.min(80, Math.round(v + (r() - 0.5) * 10)));
  return { passe: a(), marcacao: a(), velocidade: a(), drible: a(), finalizacao: a(), fisico: a(), tatico: a(), mentalidade: a(), confianca: a(), fairPlay: a() } as PlayerAttributes;
}

/** Os jovens que a base revela nesta temporada (determinístico por clube + temporada). */
export function revelarJovens(clubeId: string, temporada: string, nivelDaAcademia: number, numeros: () => number): PlayerEntity[] {
  const r = sorteador(`base|${clubeId}|${temporada}`);
  const n = jovensPorNivel(nivelDaAcademia);
  return Array.from({ length: n }, (_, i) => {
    const alvo = Math.min(62, 42 + 3 * Math.max(1, nivelDaAcademia) + Math.round((r() - 0.5) * 10));
    const nome = `${NOMES[Math.floor(r() * NOMES.length)]} ${SOBRENOMES[Math.floor(r() * SOBRENOMES.length)]}`;
    const pos = POSICOES[Math.floor(r() * POSICOES.length)]!;
    const p = createPlayer({ id: `base-${temporada}-${hash(clubeId).toString(36)}-${i}`, num: numeros(), name: nome, pos, attrs: attrsEm(alvo, r) });
    return { ...p, age: 16 + Math.floor(r() * 3), mintOverall: overallFromAttributes(p.attrs as PlayerAttributes, pos) };
  });
}

export interface ViradaDoElenco {
  players: Record<string, PlayerEntity>;
  aposentados: Aposentado[];
  indenizacao: number;
  jovens: PlayerEntity[];
  envelheceram: number;
}

/**
 * A virada da temporada do elenco. Na primeira vez (`primeira`) ninguém envelhece:
 * só ganha idade quem não tinha e a base faz a primeira revelação.
 */
export function virarTemporadaDoElenco(
  players: Record<string, PlayerEntity>,
  opts: { clubeId: string; temporada: string; nivelDaAcademia: number; primeira: boolean; joia?: boolean },
): ViradaDoElenco {
  const out: Record<string, PlayerEntity> = {};
  const aposentados: Aposentado[] = [];
  let indenizacao = 0;
  let envelheceram = 0;
  for (const [id, p] of Object.entries(players)) {
    let idade = p.age;
    if (idade == null || !Number.isFinite(idade)) {
      idade = 20 + Math.floor(sorteador(`idade|${opts.clubeId}|${id}`)() * 11); // 20–30
    } else if (!opts.primeira) {
      idade += 1;
      envelheceram++;
    }
    if (!opts.primeira && idade >= IDADE_DA_APOSENTADORIA && !protegido(p)) {
      const v = valorEmExp(p);
      indenizacao += v;
      aposentados.push({ id, nome: p.name, idade, temporada: opts.temporada, indenizacao: v });
      continue;
    }
    let attrs = p.attrs;
    if (!opts.primeira && idade >= IDADE_DO_DECLINIO && !protegido(p) && attrs) {
      attrs = Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, typeof v === 'number' ? Math.max(30, v - 1) : v])) as typeof attrs;
    }
    out[id] = { ...p, age: idade, attrs };
  }
  let num = Math.max(0, ...Object.values(out).map((p) => p.num ?? 0));
  const jovens = revelarJovens(opts.clubeId, opts.temporada, opts.nivelDaAcademia, () => (num = (num % 98) + 1));
  // Vantagem do cargo Amador: o primeiro jovem nasce joia (+6 em cada atributo).
  if (opts.joia && jovens[0]) {
    const j = jovens[0];
    const attrs = Object.fromEntries(Object.entries(j.attrs).map(([k, v]) => [k, typeof v === 'number' ? Math.min(85, v + 6) : v])) as PlayerAttributes;
    jovens[0] = { ...j, attrs, mintOverall: overallFromAttributes(attrs, j.pos), bio: L('Joia da base.', 'Academy gem.') };
  }
  for (const j of jovens) out[j.id] = j;
  return { players: out, aposentados, indenizacao, jovens, envelheceram };
}

// ───────────────────────────── propostas da IA ─────────────────────────────

const CLUBES_IA = ['Atlético Serrano', 'Real Capixaba', 'União Ribeirinha', 'Esporte Clube Ventania', 'Sport Planalto', 'Ferroviário do Norte', 'Náutico das Dunas', 'Grêmio Cerrado', 'Operário Litoral', 'Juventus da Mooca Alta'];

/** As 2 propostas da semana (determinísticas por clube + semana). */
export function propostasDaSemana(players: Record<string, PlayerEntity>, clubeId: string, semana: string): PropostaDaIA[] {
  const r = sorteador(`propostas|${clubeId}|${semana}`);
  const alvos = Object.values(players).filter((p) => !protegido(p) && !p.contractExpired && !p.listedOnMarket).sort((a, b) => a.id.localeCompare(b.id));
  const out: PropostaDaIA[] = [];
  const usados = new Set<string>();
  for (let i = 0; i < 2 && usados.size < alvos.length; i++) {
    let p = alvos[Math.floor(r() * alvos.length)]!;
    for (let k = 0; usados.has(p.id) && k < alvos.length; k++) p = alvos[(alvos.indexOf(p) + 1) % alvos.length]!;
    usados.add(p.id);
    const v = valorEmExp(p);
    const valor = Math.round((v * (0.85 + r() * 0.35)) / 1000) * 1000;
    const teto = Math.round((v * (1.15 + r() * 0.3)) / 1000) * 1000;
    out.push({ id: `ia-${semana}-${i}-${p.id}`, playerId: p.id, playerName: p.name, clube: CLUBES_IA[Math.floor(r() * CLUBES_IA.length)]!, valor, teto: Math.max(teto, valor), semana, status: 'aberta' });
  }
  return out;
}

export type RespostaDaProposta = { tipo: 'aceitar' } | { tipo: 'recusar' } | { tipo: 'contra'; valor: number };

/** Contraproposta: até o teto o clube aceita; acima, recusa e encerra. */
export function avaliarContra(p: PropostaDaIA, valor: number): 'aceita' | 'recusada' {
  return valor > 0 && valor <= p.teto ? 'aceita' : 'recusada';
}

// ───────────────────────────── papel no elenco ─────────────────────────────

/** Quanto a moral muda depois de uma partida, pelo papel e por ter jogado. */
export function moralDoPapel(papel: Papel | undefined, jogou: boolean): number {
  if (papel === 'titular') return jogou ? 1 : -4;
  if (papel === 'promessa') return jogou ? 3 : 0;
  if (papel === 'rodizio') return jogou ? 2 : -1;
  return 0;
}

export function rotuloDoPapel(p: Papel): string {
  return p === 'titular' ? L('Titular', 'Starter') : p === 'rodizio' ? L('Rodízio', 'Rotation') : L('Promessa', 'Prospect');
}

// ───────────────────────────── olheiro ─────────────────────────────

const LINHAS: Record<string, string> = { GOL: 'gol', ZAG: 'defesa', LD: 'defesa', LE: 'defesa', VOL: 'meio', MC: 'meio', MEI: 'meio', PE: 'ataque', PD: 'ataque', ATA: 'ataque' };
export const linhaDe = (pos: string) => LINHAS[pos?.toUpperCase()] ?? 'meio';

/** A linha mais fraca do elenco (média dos 2 melhores OVR de cada linha; linha vazia = 0). */
export function linhaMaisFraca(players: readonly PlayerEntity[]): string {
  const por: Record<string, number[]> = { gol: [], defesa: [], meio: [], ataque: [] };
  for (const p of players) por[linhaDe(p.pos)]!.push(ovrDe(p));
  let pior = 'meio';
  let piorV = Infinity;
  for (const [l, vs] of Object.entries(por)) {
    const top = vs.sort((a, b) => b - a).slice(0, l === 'gol' ? 1 : 2);
    const m = top.length ? top.reduce((a, b) => a + b, 0) / top.length : 0;
    if (m < piorV) { piorV = m; pior = l; }
  }
  return pior;
}

/** O relatório da semana: até 3 do catálogo, da linha mais fraca, melhores que o pior titular dela, que você ainda não tem. */
export function relatorioDoOlheiro(elenco: readonly PlayerEntity[], catalogo: readonly PlayerEntity[], semana: string): { linha: string; indicados: PlayerEntity[] } {
  const linha = linhaMaisFraca(elenco);
  const meus = new Set(elenco.map((p) => p.genesisCatalogId ?? p.id));
  const daLinha = elenco.filter((p) => linhaDe(p.pos) === linha).map(ovrDe).sort((a, b) => b - a);
  const piso = daLinha.length ? daLinha[Math.min(daLinha.length - 1, linha === 'gol' ? 0 : 1)]! : 0;
  const r = sorteador(`olheiro|${semana}`);
  const cands = catalogo
    .filter((p) => linhaDe(p.pos) === linha && !meus.has(p.genesisCatalogId ?? p.id) && !meus.has(p.id) && ovrDe(p) > piso)
    .map((p) => ({ p, k: ovrDe(p) + r() * 4 }))
    .sort((a, b) => b.k - a.k)
    .slice(0, 3)
    .map((x) => x.p);
  return { linha, indicados: cands };
}
