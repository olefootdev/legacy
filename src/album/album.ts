/**
 * O ÁLBUM (docs/HISTORIA.md) — os cards holográficos que se ganham jogando. PURO.
 * Vencer o chefe dá o card de Prata; cumprir a missão dele passa o card para Ouro.
 * O Lugano (embaixador, autorização assinada) vem em Prata com o primeiro chefe vencido, Rara com o quarto em Ouro com os sete e em
 * Celeste, o mais raro, com os sete e as sete missões.
 * É lembrança: não tem preço, não vai ao mercado e não muda a força do time.
 */
import { CARD_DO_LUGANO, nivelDoLugano, TOTAL, venceuCapitulo, type HistoriaState } from '@/historia/historia';

/** Em que degrau está: 0 = ainda não ganhou. Chefe: Prata, Ouro. Lugano: Prata, Rara, Ouro, Celeste. */
export type NivelDoCard = 0 | 1 | 2 | 3 | 4;
export const CHEFES: readonly number[] = Array.from({ length: TOTAL }, (_, i) => i + 1);
export const LUGANO = CARD_DO_LUGANO;
/** A cara do card (moldura, brilho e arquivos): 1 Prata, 2 Ouro, 3 Celeste, 4 Rara. */
export type Edicao = 1 | 2 | 3 | 4;
export const edicaoDe = (n: number, nivel: 1 | 2 | 3 | 4): Edicao => (n === LUGANO ? ([1, 4, 2, 3] as const)[nivel - 1]! : nivel);
export const BORDA: Record<Edicao, string> = { 1: 'border-papel', 2: 'border-ouro-27', 3: 'border-[#8fcbf7]', 4: 'border-rua' };
export const ultimoNivel = (n: number): 2 | 4 => (n === LUGANO ? 4 : 2);
export const CARDS: readonly number[] = [...CHEFES, LUGANO];

export function nivelDoCard(h: HistoriaState | undefined, n: number): NivelDoCard {
  if (n === LUGANO) return nivelDoLugano(h);
  if (!venceuCapitulo(h, n)) return 0;
  return h!.missoes.includes(String(n)) ? 2 : 1;
}
/** Ganhou (ou subiu de nível) e a pessoa ainda não virou. */
export const cardFechado = (h: HistoriaState | undefined, n: number): boolean => nivelDoCard(h, n) > (h?.cards?.[n] ?? 0);
export const cardsFechados = (h: HistoriaState | undefined): number[] => CARDS.filter((n) => cardFechado(h, n));
export const quantosCards = (h: HistoriaState | undefined): number => CARDS.filter((n) => nivelDoCard(h, n) > 0).length;

/** Marca o card como virado, no nível em que está. Devolve o mesmo objeto se não mudou nada. */
export function virarCard(h: HistoriaState | undefined, n: number): HistoriaState | undefined {
  return h && cardFechado(h, n) ? { ...h, cards: { ...h.cards, [n]: nivelDoCard(h, n) as 1 | 2 | 3 | 4 } } : h;
}
