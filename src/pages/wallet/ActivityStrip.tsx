import type { WalletLedgerEntry, WalletLedgerType } from '@/wallet/types';
import { BotaoRua } from '@/components/ui';
import { L, LOCALE } from '@/i18n/L';

type ActivityStripProps = {
  ledger: WalletLedgerEntry[];
  limit?: number;
};

const DE_ONDE: Record<string, string> = {
  quick_match: L('Partida Rápida', 'Quick Match'), match: L('Partida', 'Match'), loja: L('Loja', 'Store'),
  mercado_legacy: L('Mercado', 'Market'), mercado_genesis: L('Mercado', 'Market'), mercado_academia: L('Mercado', 'Market'), market_maker: L('Mercado', 'Market'),
};

/** O lançamento em palavras de gente: de onde veio, ou o tipo. */
export const nomeDoLancamento = (e: WalletLedgerEntry): string => DE_ONDE[e.source] ?? TYPE_META[e.type]?.label ?? e.type;

const TYPE_META: Record<WalletLedgerType, { label: string; icon: string }> = {
  SPOT_EXP: { label: L('Movimento EXP', 'EXP movement'), icon: '◆' },
  SPOT_BRO: { label: L('Movimento BRO', 'BRO movement'), icon: '◆' },
  REFERRAL_OLE_GAME: { label: L('Indicação OLE', 'OLE referral'), icon: '◈' },
  REFERRAL_NFT: { label: L('Indicação NFT', 'NFT referral'), icon: '◈' },
  TRANSFER: { label: L('Transferência', 'Transfer'), icon: '↗' },
  PURCHASE: { label: L('Compra', 'Purchase'), icon: '◉' },
  MATCH_REWARD: { label: L('Prêmio de partida', 'Match reward'), icon: '★' },
  STRUCTURE_UPGRADE: { label: L('Obra do clube', 'Facility upgrade'), icon: '⬡' },
  REFUND: { label: L('Reembolso', 'Refund'), icon: '↺' },
};

function formatAmount(amount: number, currency: string): string {
  const positive = amount >= 0;
  const sign = positive ? '+' : '−';
  const abs = Math.abs(amount);
  // BRO é crédito do jogo, não Tether — o rótulo "USDT" era resto do nome antigo.
  const displayCurrency = currency;
  if (currency === 'BRO') {
    const usdt = (abs / 100).toFixed(2);
    return `${sign}${usdt} ${displayCurrency}`;
  }
  return `${sign}${abs.toLocaleString(LOCALE)} ${displayCurrency}`;
}

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  const now = Date.now();
  const diff = Math.max(0, now - then);
  const min = Math.floor(diff / 60000);
  if (min < 1) return L('agora', 'now');
  if (min < 60) return L(`há ${min}min`, `${min}min ago`);
  const h = Math.floor(min / 60);
  if (h < 24) return L(`há ${h}h`, `${h}h ago`);
  const d = Math.floor(h / 24);
  if (d < 7) return L(`há ${d}d`, `${d}d ago`);
  return new Date(iso).toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit' });
}

export function ActivityStrip({ ledger, limit = 3 }: ActivityStripProps) {
  const recent = [...ledger]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit);

  return (
    <section>
      <div className="divide-y-2 divide-linha">
        {recent.length === 0 ? (
          <BotaoRua to="/" variante="contorno" className="w-full">{L('Jogar e ganhar', 'Play and win')}</BotaoRua>
        ) : (
          recent.map((entry) => {
            const meta = TYPE_META[entry.type] ?? { label: entry.type, icon: '•' };
            const positive = entry.amount >= 0;
            return (
              <div key={entry.id} className="flex min-h-[60px] items-center gap-3 py-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-linha text-[14px] text-suave">
                  {meta.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-prova text-[14px] text-papel">{nomeDoLancamento(entry)}</p>
                  <p className="font-prova text-[14px] text-mudo">
                    {timeAgo(entry.createdAt)}
                    {entry.status !== 'confirmed' ? ` · ${entry.status === 'pending' ? L('pendente', 'pending') : entry.status}` : ''}
                  </p>
                </div>
                <p
                  className={`shrink-0 font-impact text-[19px] leading-none tabular-nums ${
                    positive ? 'text-rua' : 'text-papel'
                  }`}
                >
                  {formatAmount(entry.amount, entry.currency)}
                </p>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
