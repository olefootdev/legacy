/**
 * Pacotes da loja (Fase 0 do plano "Olefoot engajado").
 *
 * Antes: os pacotes cobravam BRO/EXP e mandavam uma mensagem dizendo que a entrega
 * estava "em desenvolvimento". Agora o pacote entrega jogadores do catálogo Genesis
 * (o padrão oficial do jogo) que o manager ainda não tem, e quem pagou antes recebe
 * o dinheiro de volta uma vez só.
 */
import type { PlayerEntity } from '@/entities/types';
import { overallFromAttributes } from '@/entities/player';
import type { FinanceState } from '@/entities/types';
import { financeWithLedger } from '@/wallet/gameLedger';
import { addBroCents, addOle } from '@/systems/economy';

function syncWalletSpotBro(f: FinanceState): FinanceState {
  return f.wallet ? { ...f, wallet: { ...f.wallet, spotBroCents: f.broCents } } : f;
}
import { L } from '@/i18n/L';

export type RegraDoPacote = { quantidade: number; ovrMinimo: number };

export const REGRAS_DOS_PACOTES: Record<string, RegraDoPacote> = {
  'pack-starter': { quantidade: 5, ovrMinimo: 65 },
  'pack-elite': { quantidade: 3, ovrMinimo: 72 },
  'pack-legend': { quantidade: 1, ovrMinimo: 84 },
};

export function regraDoPacote(itemId: string): RegraDoPacote | null {
  return REGRAS_DOS_PACOTES[itemId] ?? null;
}

function ovrDe(p: PlayerEntity): number {
  return p.mintOverall ?? overallFromAttributes(p.attrs, p.pos);
}

/** Candidatos do catálogo que o manager ainda não tem e batem o OVR mínimo. */
export function candidatosDoPacote(
  catalogo: PlayerEntity[],
  elenco: Record<string, PlayerEntity>,
  regra: RegraDoPacote,
): PlayerEntity[] {
  return catalogo.filter((p) => p.id.startsWith('genesis-') && !elenco[p.id] && ovrDe(p) >= regra.ovrMinimo);
}

/** Sorteia os jogadores do pacote; null se o catálogo não tem o bastante. */
export function sortearPacote(
  catalogo: PlayerEntity[],
  elenco: Record<string, PlayerEntity>,
  regra: RegraDoPacote,
  rand: () => number = Math.random,
): PlayerEntity[] | null {
  const pool = candidatosDoPacote(catalogo, elenco, regra).slice();
  if (pool.length < regra.quantidade) return null;
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, regra.quantidade).map((p) => ({ ...p, listedOnMarket: false }));
}

/** O reducer só aceita um pacote que bate a regra (quantidade, OVR, sem repetir). */
export function pacoteValido(
  jogadores: PlayerEntity[] | undefined,
  elenco: Record<string, PlayerEntity>,
  regra: RegraDoPacote,
): jogadores is PlayerEntity[] {
  if (!Array.isArray(jogadores) || jogadores.length !== regra.quantidade) return false;
  const ids = new Set<string>();
  for (const p of jogadores) {
    if (!p?.id?.startsWith('genesis-') || elenco[p.id] || ids.has(p.id)) return false;
    if (ovrDe(p) < regra.ovrMinimo - 1) return false;
    ids.add(p.id);
  }
  return true;
}

/**
 * Devolve o pagamento dos pacotes comprados antes da entrega existir.
 * Idempotente: cada compra devolvida grava um lançamento `reembolso-pack-<id>`.
 */
export function reembolsarPacotesNaoEntregues(finance: FinanceState): { finance: FinanceState; devolvidos: number } {
  const ledger = finance.wallet?.ledger ?? [];
  const jaDevolvidos = new Set(ledger.filter((e) => e.refId?.startsWith('reembolso-pack-')).map((e) => e.refId));
  let f = finance;
  let devolvidos = 0;
  for (const e of ledger) {
    if (e.type !== 'PURCHASE' || e.source !== 'loja') continue;
    const itemId = String((e.metadata as Record<string, unknown> | undefined)?.itemId ?? '');
    if (!REGRAS_DOS_PACOTES[itemId]) continue;
    if ((e.metadata as Record<string, unknown> | undefined)?.entregue === true) continue;
    const refId = `reembolso-pack-${e.id}`;
    if (jaDevolvidos.has(refId)) continue;
    const valor = Math.abs(Number(e.amount) || 0);
    if (!valor) continue;
    const titulo = String((e.metadata as Record<string, unknown> | undefined)?.itemTitle ?? itemId);
    if (e.currency === 'BRO') {
      f = syncWalletSpotBro(addBroCents(f, valor));
    } else if (e.currency === 'EXP') {
      f = addOle(f, valor);
    } else continue;
    f = financeWithLedger(f, {
      type: 'REFUND',
      currency: e.currency,
      amount: valor,
      source: 'loja',
      refId,
      metadata: { itemId, itemTitle: titulo, motivo: L('Pacote não entregue', 'Pack not delivered') },
    });
    devolvidos++;
  }
  return { finance: f, devolvidos };
}
