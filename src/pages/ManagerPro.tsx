import { useEffect, useMemo, useState } from 'react';
import { useGameStore } from '@/game/store';
import { getMyVerification, type VerificationStatus } from '@/supabase/verification';
import { getMyLinkedCards, type LinkedCardRow } from '@/admin/playerLinking';
import {
  getMyProSummary,
  getMyProPayouts,
  subscribeMyProPayouts,
  type ProPayoutRow,
  type ProSummary,
} from '@/supabase/proPayouts';
import { getSupabase } from '@/supabase/client';
import { formatExp } from '@/systems/economy';
import { overallFromAttributes } from '@/entities/player';
import { cn } from '@/lib/utils';
import { rarityLabelPt } from '@/entities/rarityLabels';
import { L, LOCALE } from '@/i18n/L';
import { BotaoRua, Dobra, SecaoRua, SeloRua, TopoPagina } from '@/components/ui';

export function ManagerPro() {
  const players = useGameStore((s) => s.players);

  const academyCards = useMemo(
    () => Object.values(players).filter((p) => p.managerCreated === true),
    [players],
  );

  const [linkedCards, setLinkedCards] = useState<LinkedCardRow[]>([]);
  const [proSummary, setProSummary] = useState<ProSummary>({ balance_exp: 0, total_sales: 0, last_sale_at: null });
  const [proPayouts, setProPayouts] = useState<ProPayoutRow[]>([]);
  const [flashPayoutId, setFlashPayoutId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [list, sum, payouts] = await Promise.all([
        getMyLinkedCards(),
        getMyProSummary(),
        getMyProPayouts(50),
      ]);
      if (cancelled) return;
      setLinkedCards(list);
      if (sum) setProSummary(sum);
      setProPayouts(payouts);
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    (async () => {
      const sb = getSupabase();
      if (!sb) return;
      const { data } = await sb.auth.getUser();
      const uid = data?.user?.id;
      if (!uid || cancelled) return;
      cleanup = subscribeMyProPayouts(uid, (row) => {
        setProPayouts((prev) => [row, ...prev].slice(0, 50));
        setProSummary((prev) => ({
          balance_exp: prev.balance_exp + Number(row.amount_exp || 0),
          total_sales: prev.total_sales + 1,
          last_sale_at: row.created_at,
        }));
        setFlashPayoutId(row.id);
        setTimeout(() => setFlashPayoutId((cur) => (cur === row.id ? null : cur)), 5000);
      });
    })();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  const [verified, setVerified] = useState(false);
  const [vStatus, setVStatus] = useState<VerificationStatus>('not_submitted');
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await getMyVerification();
      if (cancelled) return;
      setVerified(Boolean(r?.verified));
      setVStatus((r?.verification_status as VerificationStatus) ?? 'not_submitted');
    })();
    return () => { cancelled = true; };
  }, []);

  const totalCards = academyCards.length + linkedCards.length;
  const listedCount =
    academyCards.filter((p) => p.listedOnMarket).length + linkedCards.filter((c) => c.listed_on_market).length;
  const balanceDisplay = `${formatExp(proSummary.balance_exp)} EXP`;
  const salesCount = proSummary.total_sales;

  const revisao = vStatus === 'pending';
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 px-3.5 pb-8">
      <TopoPagina titulo={L('Seus cards', 'Your cards')} arte="craque" foco="50% 20%" voltar="/manager" />

      <div className="flex items-end justify-between gap-4 bg-concreto p-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="font-impact text-[17px] uppercase leading-none text-suave">{L('Saldo', 'Balance')}</span>
          <span className="font-impact text-[clamp(32px,10vw,46px)] leading-none text-ouro-27">{balanceDisplay}</span>
        </div>
        <span className="shrink-0 font-impact text-[18px] text-suave">{L(`${salesCount} vendas`, `${salesCount} sales`)}</span>
      </div>

      {verified ? (
        <BotaoRua to="/wallet">{L('Sacar', 'Withdraw')}</BotaoRua>
      ) : revisao ? (
        <p className="font-impact text-[19px] text-suave">{L('Verificação em análise.', 'Verification under review.')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <BotaoRua to="/manager/config?verificar=1">{vStatus === 'rejected' ? L('Reenviar dados', 'Resubmit') : L('Verificar conta', 'Verify account')}</BotaoRua>
          <p className="text-[15px] text-suave">{vStatus === 'rejected' ? L('Verificação recusada. Ajuste e reenvie.', 'Verification rejected. Fix and resubmit.') : L('Libera o saque das vendas.', 'Unlocks withdrawals.')}</p>
        </div>
      )}
      <BotaoRua variante="contorno" to="/city/youth-prospects">{L('Criar card', 'Create card')}</BotaoRua>

      {/* ── Meus cards ─────────────────────────────────────────── */}
      {totalCards > 0 ? <section className="flex flex-col gap-2">
        <SecaoRua label={L('Meus cards', 'My cards')} aside={listedCount ? L(`${listedCount} à venda`, `${listedCount} for sale`) : totalCards} />

          <ul className="flex flex-col">
            {linkedCards.map((c) => {
              const playerPct = Array.isArray(c.payment_split)
                ? c.payment_split.find((e) => e.kind === 'player')?.percent ?? 50
                : 50;
              return (
                <li
                  key={`${c.source}:${c.id}`}
                  className="flex min-w-0 items-center justify-between gap-3 border-b border-linha py-3 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-voz text-[22px] leading-none text-papel">{c.name}</p>
                    <p className="mt-1 truncate text-[14px] text-mudo">
                      {c.pos || '—'}
                      {c.rarity_label ? ` · ${rarityLabelPt(c.rarity_label)}` : ''}
                      {` · split ${playerPct}%`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {c.listed_on_market && <SeloRua tom="corre-contorno">{L('À venda', 'For sale')}</SeloRua>}
                    <SeloRua tom="ouro-contorno">{c.source}</SeloRua>
                  </div>
                </li>
              );
            })}
            {academyCards.map((p) => (
              <li
                key={`academy:${p.id}`}
                className="flex min-w-0 items-center justify-between gap-3 border-b border-linha py-3 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-voz text-[22px] leading-none text-papel">{p.name}</p>
                  <p className="mt-1 truncate text-[14px] text-mudo">
                    {p.pos} · OVR {Math.round(overallFromAttributes(p.attrs, p.pos))}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {p.listedOnMarket && <SeloRua tom="corre-contorno">{L('À venda', 'For sale')}</SeloRua>}
                  <SeloRua tom="mudo">{L('academia', 'academy')}</SeloRua>
                </div>
              </li>
            ))}
          </ul>
      </section> : null}

      <div className="flex flex-col">
      <Dobra titulo={L('Vendas', 'Sales')} valor={proPayouts.length}>
        {proSummary.last_sale_at ? (
          <span className="text-[14px] text-mudo">{L('Última', 'Last')}: {new Date(proSummary.last_sale_at).toLocaleString(LOCALE)}</span>
        ) : null}
        {proPayouts.length === 0 ? (
          <p className="text-[16px] text-suave">{L('Nenhuma venda ainda.', 'No sales yet.')}</p>
        ) : (
          <ul className="flex flex-col">
            {proPayouts.map((p) => {
              const isFlash = flashPayoutId === p.id;
              return (
                <li
                  key={p.id}
                  className={cn(
                    'flex min-w-0 items-center justify-between gap-3 border-b border-linha py-3 transition-colors last:border-b-0',
                    isFlash && 'border-l-[5px] border-l-rua bg-concreto pl-3',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-voz text-[21px] leading-none text-papel">
                      {p.player_name ?? p.player_id}
                    </p>
                    <p className="mt-1 truncate text-[14px] text-mudo">
                      {new Date(p.created_at).toLocaleString(LOCALE)} · {p.split_kind} · {p.percent}%
                    </p>
                  </div>
                  <span className="shrink-0 font-impact text-[20px] leading-none text-alta">
                    +{formatExp(p.amount_exp)} <span className="text-[14px] text-mudo">EXP</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Dobra>
      <Dobra titulo={L('Como funciona', 'How it works')}>
        <ol className="flex flex-col gap-3 text-[16px] leading-snug text-papel">
          {[
            L('Crie um card na Academia.', 'Create a card in the Academy.'),
            L('Anuncie no mercado, em EXP.', 'List it on the market, in EXP.'),
            L('Vendeu, caiu no saldo.', 'Sold? It lands in your balance.'),
            L('Com a conta verificada, saque na carteira.', 'Once verified, withdraw to your wallet.'),
          ].map((t, i) => (
            <li key={i} className="flex items-baseline gap-3"><span className="w-6 shrink-0 font-impact text-[24px] leading-none text-rua">{i + 1}</span>{t}</li>
          ))}
        </ol>
      </Dobra>
      </div>
    </div>
  );
}
