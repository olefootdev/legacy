/**
 * O ÁLBUM (docs/HISTORIA.md) — os cards holográficos que se ganham jogando. PURO.
 * Vencer o chefe dá o card de Prata; cumprir a missão dele passa o card para Ouro.
 * O Lugano (embaixador, autorização assinada) vem em Prata com o primeiro chefe vencido em Ouro com os sete e em
 * Celeste, o mais raro, com os sete e as sete missões.
 * É lembrança: não tem preço, não vai ao mercado e não muda a força do time.
 */
import { CARD_DO_LUGANO, nivelDoLugano, TOTAL, venceuCapitulo, type HistoriaState } from '@/historia/historia';

/** 0 = ainda não ganhou, 1 = Prata, 2 = Ouro, 3 = Celeste (só o Lugano). */
export type NivelDoCard = 0 | 1 | 2 | 3;
export const CHEFES: readonly number[] = Array.from({ length: TOTAL }, (_, i) => i + 1);
export const LUGANO = CARD_DO_LUGANO;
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
  return h && cardFechado(h, n) ? { ...h, cards: { ...h.cards, [n]: nivelDoCard(h, n) as 1 | 2 | 3 } } : h;
}
