import type { FinanceState } from '@/entities/types';
import { BRO_USD_PARITY_COPY } from '@/economy/model';
import { L, LOCALE } from '@/i18n/L';

/** Taxa da plataforma em desafios amistosos liquidados em BRO (feeChallenger). */
export const FRIENDLY_CHALLENGE_BRO_FEE_RATE = 0.05;

export function friendlyChallengeBroFeeCents(prizeBroCents: number): number {
  return Math.round(prizeBroCents * FRIENDLY_CHALLENGE_BRO_FEE_RATE);
}

/** Altera só o saldo EXP (ranking); não incrementa lifetime. */
export function addOle(f: FinanceState, amount: number): FinanceState {
  return { ...f, ole: Math.max(0, Math.round(f.ole + amount)) };
}

/**
 * Ganho de EXP “de jogo” (partida, missão, relatório, etc.): sobe saldo e lifetime.
 * Não usar para compra BRO → EXP ou ajustes administrativos.
 */
export function grantEarnedExp(f: FinanceState, amount: number): FinanceState {
  const rounded = Math.round(amount);
  if (rounded <= 0) return addOle(f, rounded);
  const life = f.expLifetimeEarned ?? 0;
  const next = addOle(f, rounded);
  return { ...next, expLifetimeEarned: life + rounded };
}

/**
 * EXP dado de presente (boas-vindas): só saldo. Não conta como carreira — cargo é
 * conquista, e "indicado ativo" no servidor é quem tem EXP de carreira > 0, isto é, já jogou.
 */
export function grantGiftExp(f: FinanceState, amount: number): FinanceState {
  return addOle(f, Math.max(0, Math.round(amount)));
}

/** EXP-base da partida do manager: vitória com 2 gols = 3.000 (docs/RESPEITO.md, 29/12). */
export function expBaseDaPartida(gols: number, venceu: boolean): number {
  return 900 + gols * 400 + (venceu ? 1_300 : 0);
}

export function addBroCents(f: FinanceState, cents: number): FinanceState {
  return { ...f, broCents: Math.max(0, f.broCents + cents) };
}

export function formatOle(n: number): string {
  return n.toLocaleString(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

/**
 * Formata números grandes com sufixos K (mil) e M (milhões).
 * Exemplos: 1500 → "1.5K", 10000 → "10K", 10000000 → "10M"
 */
export function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) {
    const millions = n / 1_000_000;
    return `${millions.toLocaleString(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: 1 })}M`;
  }
  if (n >= 1_000) {
    const thousands = n / 1_000;
    return `${thousands.toLocaleString(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: 1 })}K`;
  }
  return n.toLocaleString(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

/** Preferir na UI nova copy de EXP em vez de OLE. */
export const formatExp = formatOle;

export function formatBroFromCents(cents: number): string {
  return formatBroDisplay(cents).primary;
}

/** Saldo BRO + referência USD (produto); não substitui assessoria fiscal. */
export function formatBroDisplay(cents: number): { primary: string; footnote: string } {
  const bro = cents / 100;
  const primary = `${bro.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} BRO`;
  const usdRef = bro.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const footnote = L(`${BRO_USD_PARITY_COPY} Referência: ~${usdRef}.`, `${BRO_USD_PARITY_COPY} Reference: ~${usdRef}.`);
  return { primary, footnote };
}
