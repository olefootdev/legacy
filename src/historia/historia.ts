/**
 * MODO HISTÓRIA — o estado e a regra (docs/HISTORIA.md). PURO: o dia vem de fora.
 * O placar é sempre do motor da partida; aqui só se lê o resultado contra `historia-cN`.
 */
import { capituloDoAdversario } from './chefes';

export const TOTAL = 7;
export const LETRAS_DO_NOME = 18;
/** EXP pago UMA vez, na primeira vitória de cada capítulo. */
export const PREMIO: readonly number[] = [20_000, 30_000, 40_000, 50_000, 60_000, 80_000, 100_000];
export const ENVELOPE_DO_ICARO = 30_000;
/** As respostas possíveis de cada capítulo (o texto está em capitulos.ts). */
export const ESCOLHAS: Readonly<Record<string, readonly string[]>> = {
  1: ['joga', 'espera'], 2: ['aceitar', 'recusar'], 3: ['poupar', 'arriscar'], 4: ['vem', 'fica'],
  5: ['ler', 'devolver'], 6: ['contar', 'esconder'], 7: ['apertar', 'passar'], final: ['craque', 'menino', 'parede'],
};
export interface VitoriaDoCapitulo { dia: string; gf: number; gc: number; formacao?: string; /** Decidido nos pênaltis. */ pen?: boolean; }
export interface UltimoJogo { cap: number; venceu: boolean; gf: number; gc: number; primeira: boolean; missao: boolean; pen?: boolean; }
export interface HistoriaState {
  /** Quem ensinou a pessoa a amar o jogo. Fica no save dela; só sai se ela compartilhar. */
  nome9?: string;
  vencidos: Record<string, VitoriaDoCapitulo>;
  missoes: string[];
  escolhas: Record<string, string>;
  tentativas: Record<string, number>;
  /** Segura a bronca (/segura): o recorde em minutos, de 0 a 20. */
  segura?: number;
  /** Álbum: o nível (1 Prata, 2 Ouro; no Lugano: 1 Prata, 2 Rara, 3 Ouro, 4 Celeste) em que a pessoa já virou cada card. */
  cards?: Record<string, 1 | 2 | 3 | 4>;
  /** Resultado que a tela da história ainda não contou. */
  ultimo?: UltimoJogo;
}
export const historiaVazia = (): HistoriaState => ({ vencidos: {}, missoes: [], escolhas: {}, tentativas: {} });

export const venceuCapitulo = (h: HistoriaState | undefined, n: number) => !!h?.vencidos[n];
/** O card do embaixador Diego Lugano no Álbum: Prata com o primeiro chefe, Rara com o quarto, Ouro com os sete, Celeste com os sete e as sete missões. */
export const CARD_DO_LUGANO = 8;
export const nivelDoLugano = (h: HistoriaState | undefined): 0 | 1 | 2 | 3 | 4 => (venceuCapitulo(h, TOTAL) ? (h!.missoes.length >= TOTAL ? 4 : 3) : venceuCapitulo(h, 4) ? 2 : venceuCapitulo(h, 1) ? 1 : 0);
export const capituloAberto = (h: HistoriaState | undefined, n: number) => n === 1 || venceuCapitulo(h, n - 1);
export const quantosVencidos = (h: HistoriaState | undefined) => Object.keys(h?.vencidos ?? {}).length;
export const capituloAtual = (h: HistoriaState | undefined) => Math.min(TOTAL, quantosVencidos(h) + 1);

/** Nome a giz: sem quebra de linha, símbolo ou link; no máximo 18 letras. */
export function limparNome(v: unknown): string {
  return typeof v === 'string' ? v.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').replace(/\s+/g, ' ').trimStart().slice(0, LETRAS_DO_NOME) : '';
}

export const limparMinutos = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(20, Math.floor(v))) : -1);

/** Quantos pontos de força as escolhas tiram ou põem no chefe. */
export function ajusteDoChefe(h: HistoriaState | undefined, cap: number): number {
  const e = h?.escolhas ?? {};
  const se = (c: boolean, v: number) => (c ? v : 0);
  if (cap === 3) return se(e[3] === 'arriscar', -2);
  if (cap === 4) return se(e[3] === 'arriscar', 2);
  if (cap === 5) return se(e[4] === 'vem', 1) + se(e[5] === 'ler', -2);
  if (cap === 6) return se(e[6] === 'contar', 1);
  if (cap === 7) return se(e[2] === 'aceitar', 2) + se(e[5] === 'ler', 2) + se(e[4] === 'vem', -1) + se(e[6] === 'contar', -2);
  return 0;
}

export interface JogoDaHistoria { gf: number; gc: number; venceu: boolean; posse: number; perdia: boolean; formacao?: string; pen?: boolean; }

function cumpriuMissao(cap: number, j: JogoDaHistoria, h: HistoriaState): boolean {
  if (!j.venceu) return false;
  switch (cap) {
    case 1: return j.gc === 0;
    case 2: return j.gf - j.gc === 1;
    case 3: return j.perdia;
    case 4: return j.gf >= 3;
    case 5: return !!j.formacao && j.formacao !== h.vencidos[4]?.formacao;
    case 6: return j.posse > 50;
    case 7: return j.gf - j.gc >= 2;
    default: return false;
  }
}

/** O que a partida mexe na história. `null` = não era partida da história (ou capítulo fechado). */
export function depoisDaPartida(h: HistoriaState | undefined, adversario: string | undefined, j: JogoDaHistoria, dia: string): HistoriaState | null {
  const cap = capituloDoAdversario(adversario);
  const base = h ?? historiaVazia();
  if (!cap || !capituloAberto(base, cap)) return null;
  const primeira = j.venceu && !base.vencidos[cap];
  const missao = !base.missoes.includes(String(cap)) && cumpriuMissao(cap, j, base);
  return {
    ...base,
    tentativas: { ...base.tentativas, [cap]: (base.tentativas[cap] ?? 0) + 1 },
    vencidos: primeira ? { ...base.vencidos, [cap]: { dia, gf: j.gf, gc: j.gc, formacao: j.formacao, ...(j.pen ? { pen: true } : {}) } } : base.vencidos,
    missoes: missao ? [...base.missoes, String(cap)] : base.missoes,
    ultimo: { cap, venceu: j.venceu, gf: j.gf, gc: j.gc, primeira, missao, ...(j.pen ? { pen: true } : {}) },
  };
}

/** Escolha é uma vez só. Devolve o mesmo objeto se não valer. */
export function escolher(h: HistoriaState | undefined, onde: string, opcao: string): HistoriaState | null {
  const base = h ?? historiaVazia();
  const liberada = onde === 'final' ? venceuCapitulo(base, TOTAL) : capituloAberto(base, Number(onde));
  if (!liberada || base.escolhas[onde] || !ESCOLHAS[onde]?.includes(opcao)) return null;
  return { ...base, escolhas: { ...base.escolhas, [onde]: opcao } };
}

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const CAPS = ['1', '2', '3', '4', '5', '6', '7'];

/** Lê o save sem confiar nele. Capítulo só vale se todos os anteriores valem. */
export function hidratarHistoria(raw: unknown): HistoriaState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<HistoriaState>;
  const out = historiaVazia();
  const nome = limparNome(r.nome9).trim();
  if (nome) out.nome9 = nome;
  const venc = rec(r.vencidos);
  for (const c of CAPS) {
    const v = rec(venc[c]);
    if (typeof v.dia !== 'string') break;
    out.vencidos[c] = { dia: v.dia, gf: num(v.gf), gc: num(v.gc), formacao: typeof v.formacao === 'string' ? v.formacao : undefined, ...(v.pen === true ? { pen: true } : {}) };
  }
  out.missoes = Array.isArray(r.missoes) ? [...new Set(r.missoes.filter((m): m is string => typeof m === 'string' && !!out.vencidos[m]))] : [];
  for (const [k, v] of Object.entries(rec(r.escolhas))) if (typeof v === 'string' && ESCOLHAS[k]?.includes(v)) out.escolhas[k] = v;
  for (const c of CAPS) if (num(rec(r.tentativas)[c])) out.tentativas[c] = num(rec(r.tentativas)[c]);
  if (limparMinutos(r.segura) >= 0) out.segura = limparMinutos(r.segura);
  const cards: Record<string, 1 | 2 | 3 | 4> = Object.fromEntries(CAPS.flatMap((c) => { const v = rec(r.cards)[c]; return out.vencidos[c] && (v === 1 || (v === 2 && out.missoes.includes(c))) ? [[c, v as 1 | 2]] : []; }));
  const lugano = rec(r.cards)[CARD_DO_LUGANO];
  if ((lugano === 1 || lugano === 2 || lugano === 3 || lugano === 4) && lugano <= nivelDoLugano(out)) cards[CARD_DO_LUGANO] = lugano;
  if (Object.keys(cards).length) out.cards = cards;
  const u = rec(r.ultimo);
  if (CAPS.includes(String(u.cap))) out.ultimo = { cap: Number(u.cap), venceu: u.venceu === true, gf: num(u.gf), gc: num(u.gc), primeira: u.primeira === true, missao: u.missao === true, ...(u.pen === true ? { pen: true } : {}) };
  return out;
}

/** Dois aparelhos: nada se perde. Vale a vitória mais antiga; escolha já feita neste aparelho fica. */
export function juntarHistoria(local: HistoriaState | undefined, nuvem: HistoriaState | undefined): HistoriaState | undefined {
  if (!local || !nuvem) return local ?? nuvem;
  const vencidos = { ...nuvem.vencidos };
  for (const [c, v] of Object.entries(local.vencidos)) if (!vencidos[c] || v.dia <= vencidos[c]!.dia) vencidos[c] = v;
  const tentativas = { ...nuvem.tentativas };
  for (const [c, n] of Object.entries(local.tentativas)) tentativas[c] = Math.max(n, tentativas[c] ?? 0);
  const cards: Record<string, 1 | 2 | 3 | 4> = { ...nuvem.cards };
  for (const [c, n] of Object.entries(local.cards ?? {})) if (n > (cards[c] ?? 0)) cards[c] = n;
  return {
    nome9: local.nome9 ?? nuvem.nome9, vencidos, tentativas,
    missoes: [...new Set([...nuvem.missoes, ...local.missoes])],
    escolhas: { ...nuvem.escolhas, ...local.escolhas },
    ...(local.segura != null || nuvem.segura != null ? { segura: Math.max(local.segura ?? 0, nuvem.segura ?? 0) } : {}),
    ...(Object.keys(cards).length ? { cards } : {}),
    ultimo: local.ultimo,
  };
}
