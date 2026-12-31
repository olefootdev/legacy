import { useState } from 'react';
import { useGameStore } from '@/game/store';

import { queryLedger } from '@/wallet/ledger';
import { createInitialWalletState } from '@/wallet/initial';
import type { WalletLedgerType, WalletCurrencyExt, WalletLedgerEntry } from '@/wallet/types';
import { moedaDoJogo } from '@/wallet/constants';
import { BotaoRua, Dobra } from '@/components/ui';
import { nomeDoLancamento } from './ActivityStrip';
import { WalletShell } from './WalletShell';
import { cn } from '@/lib/utils';
import { L, LOCALE } from '@/i18n/L';

const LEDGER_TYPE_OPTIONS: { value: WalletLedgerType | ''; label: string }[] = [
  { value: '', label: L('Todos', 'All') },
  { value: 'SPOT_EXP', label: 'EXP' },
  { value: 'SPOT_BRO', label: 'BRO' },
  { value: 'REFERRAL_OLE_GAME', label: L('Convite', 'Referral') },
  { value: 'REFERRAL_NFT', label: L('Convite (carta)', 'Referral (card)') },
  { value: 'MATCH_REWARD', label: L('Partida', 'Match') },
  { value: 'PURCHASE', label: L('Compra', 'Purchase') },
  { value: 'TRANSFER', label: L('Transferência', 'Transfer') },
  { value: 'STRUCTURE_UPGRADE', label: L('Estrutura', 'Facility') },
  { value: 'REFUND', label: L('Reembolso', 'Refund') },
];

// Função, não const de módulo: `moedaDoJogo()` depende do idioma, e uma lista
// avaliada no import congelaria o rótulo de quem troca de idioma na sessão.
const currencyOptions = (): { value: WalletCurrencyExt | ''; label: string }[] => [
  { value: '', label: L('Todas', 'All') },
  { value: 'BRO', label: 'BRO' },
  { value: 'EXP', label: 'EXP' },
  { value: 'OLEFOOT', label: moedaDoJogo() },
];

/**
 * Status em palavra, não em bolinha colorida (DS 2027: verde/vermelho é só
 * delta). Confirmado não diz nada — é o normal; o resto aparece na linha.
 */
function statusTexto(status: string): string | null {
  if (status === 'confirmed') return null;
  if (status === 'pending') return L('pendente', 'pending');
  return status;
}

function formatLedgerDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit', year: '2-digit' });
  } catch {
    return iso.slice(0, 10);
  }
}

// DS 2027: select em concreto, rótulo em A PROVA; o foco é ação (rua).
const SELECT =
  'min-h-[46px] w-full min-w-0 appearance-none border-2 border-linha bg-concreto px-3 font-prova text-[14px] font-bold uppercase tracking-[0.1em] text-papel transition-colors focus:border-rua focus:outline-none';

/**
 * Extrato: uma linha por lançamento, entrada (+) em rua, saída (−) em papel.
 */
export function ExtractTab() {
  const finance = useGameStore((s) => s.finance);
  const wallet = finance.wallet ?? createInitialWalletState();

  const [filterType, setFilterType] = useState<WalletLedgerType | ''>('');
  const [filterCurrency, setFilterCurrency] = useState<WalletCurrencyExt | ''>('');

  const entries: WalletLedgerEntry[] = queryLedger(wallet, {
    ...(filterType ? { type: filterType } : {}),
    ...(filterCurrency ? { currency: filterCurrency } : {}),
  });

  const sorted = [...entries].sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  const [quantos, setQuantos] = useState(12);
  const filtrando = filterType !== '' || filterCurrency !== '';

  return (
    <WalletShell title={L('Extrato', 'Statement')}>
      <Dobra titulo={L('Filtrar', 'Filter')} valor={sorted.length} aberta={filtrando}>
        <div className="grid grid-cols-2 gap-2.5">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as WalletLedgerType | '')}
            aria-label={L('Tipo', 'Type')}
            className={SELECT}
          >
            {LEDGER_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value} className="bg-asfalto-27">
                {o.label}
              </option>
            ))}
          </select>
          <select
            value={filterCurrency}
            onChange={(e) => setFilterCurrency(e.target.value as WalletCurrencyExt | '')}
            aria-label={L('Moeda', 'Currency')}
            className={SELECT}
          >
            {currencyOptions().map((o) => (
              <option key={o.value} value={o.value} className="bg-asfalto-27">
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </Dobra>

      <section>
        {sorted.length === 0 ? (
          <div className="flex flex-col gap-3">
            <p className="font-voz text-[32px] leading-none text-papel">{L('Nada por aqui.', 'Nothing here.')}</p>
            {filtrando ? (
              <BotaoRua
                variante="contorno"
                onClick={() => { setFilterType(''); setFilterCurrency(''); }}
              >
                {L('Limpar', 'Clear')}
              </BotaoRua>
            ) : (
              <BotaoRua to="/">
                {L('Jogar', 'Play')} <span aria-hidden>→</span>
              </BotaoRua>
            )}
          </div>
        ) : (
          <div className="divide-y-2 divide-linha">
            {sorted.slice(0, quantos).map((entry) => {
              const entrou = entry.amount >= 0;
              const st = statusTexto(entry.status);
              return (
                <div key={entry.id} className="flex min-h-[64px] min-w-0 items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-[16px] font-semibold text-papel">{nomeDoLancamento(entry)}</div>
                    <div className="mt-0.5 truncate font-prova text-[14px] text-mudo">
                      {formatLedgerDate(entry.createdAt)}
                      {st ? <span className="text-suave"> · {st}</span> : null}
                    </div>
                  </div>
                  <div
                    className={cn(
                      'shrink-0 whitespace-nowrap font-impact text-[19px] leading-none tabular-nums',
                      entrou ? 'text-rua' : 'text-papel',
                    )}
                  >
                    {entry.currency === 'EXP'
                      ? `${entry.amount < 0 ? '-' : '+'}${Math.abs(entry.amount).toLocaleString(LOCALE)}`
                      : `${entry.amount >= 0 ? '+' : ''}${(entry.amount / 100).toFixed(2)}`}
                    <span className="ml-1 font-prova text-[14px] font-bold text-mudo">
                      {entry.currency}
                    </span>
                  </div>
                </div>
              );
            })}
            {sorted.length > quantos ? (
              <BotaoRua variante="contorno" onClick={() => setQuantos((q) => q + 24)} className="mt-4 w-full">{L('Ver mais', 'See more')}</BotaoRua>
            ) : null}
          </div>
        )}
      </section>
    </WalletShell>
  );
}
