import { useState, useEffect } from 'react';
import { useGameStore } from '@/game/store';
import { createInitialWalletState } from '@/wallet/initial';
import { WalletShell } from './wallet/WalletShell';
import { WalletAtalhos } from './wallet/WalletAtalhos';
import { CartasNumeradas } from './wallet/CartasNumeradas';
import { ActivityStrip } from './wallet/ActivityStrip';
import { SquadValuationCard } from './wallet/SquadValuationCard';
import { TrophyShowcase } from './wallet/TrophyShowcase';
import { PlayerWatchlist } from './wallet/PlayerWatchlist';
import {
  useSquadValuation,
  useTopSquadPlayers,
  useUnlockedTrophies,
} from './wallet/useWalletPlayerData';
import { useOlefootUsdBrlQuote } from '@/wallet/useOlefootUsdBrlQuote';
import { fetchLegacyBalance } from '@/wallet/applyLegacyOlefootCredit';
import { fetchMyLinkedSolanaWallet } from '@/supabase/solanaWallet';
import { fetchSaldoOnChain, olefootMintAddress } from '@/token/olefootMint';
import { lerMinhaPosicao, type PosicaoOlefoot } from '@/supabase/presalePosicao';
import { aoMudarAPosicao } from '@/wallet/eventosDaCarteira';
import { moedaDoJogo } from '@/wallet/constants';
import { useTrackScreen } from '@/progression/trackEvent';
import { Dobra } from '@/components/ui';
import { L, LOCALE } from '@/i18n/L';

function formatBroCompacto(cents: number): string {
  const value = cents / 100;
  return `${value.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** 11.965.198 → "11.9M"; 1.234 → "1.2K"; 950 → "950" — trunca, não arredonda. */
function formatCompact(n: number): string {
  if (n >= 1e9) {
    const v = Math.floor(n / 1e8) / 10;
    return `${v.toFixed(1).replace(/\.0$/, '')}B`;
  }
  if (n >= 1e6) {
    const v = Math.floor(n / 1e5) / 10;
    return `${v.toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (n >= 1e3) {
    const v = Math.floor(n / 1e2) / 10;
    return `${v.toFixed(1).replace(/\.0$/, '')}K`;
  }
  return n.toLocaleString(LOCALE);
}

export function Wallet() {
  useTrackScreen('screen_wallet');
  const finance = useGameStore((s) => s.finance);
  const wallet = finance.wallet ?? createInitialWalletState();
  const usdBrlQuote = useOlefootUsdBrlQuote(true);

  const [legacyBalance, setLegacyBalance] = useState<string | null>(null);
  /** Saldo on-chain de $OLEFOOT da carteira vinculada. null = pré-TGE / sem leitura. */
  const [onchainOlefoot, setOnchainOlefoot] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    void fetchLegacyBalance().then((lb) => {
      if (!cancelled && lb.balanceHuman) setLegacyBalance(lb.balanceHuman);
    });
    // $OLEFOOT ON-CHAIN: só existe depois do TGE (VITE_OLEFOOT_MINT setado).
    // A carteira recebe token desde o dia zero — o que mostramos aqui é o que
    // o explorer mostra pra carteira VINCULADA, não um saldo interno.
    if (olefootMintAddress()) {
      void fetchMyLinkedSolanaWallet().then(async (link) => {
        if (cancelled || !link?.walletAddress) return;
        const saldo = await fetchSaldoOnChain(link.walletAddress);
        if (!cancelled && saldo != null) setOnchainOlefoot(saldo.olefoot);
      });
    }
    return () => { cancelled = true; };
  }, []);

  // OLEFOOT comprado na pré-venda. Fica na posição (travado) até liberar e ir
  // pra carteira vinculada — mas é da pessoa desde o Pix, e a primeira tela da
  // carteira TEM que mostrar. É aqui que quem pagou procura (1ª venda real, 02/10).
  const [posicao, setPosicao] = useState<PosicaoOlefoot | null>(null);
  useEffect(() => {
    let vivo = true;
    const ler = () => { void lerMinhaPosicao().then((p) => { if (vivo) setPosicao(p); }); };
    ler();
    const parar = aoMudarAPosicao(ler);
    return () => { vivo = false; parar(); };
  }, []);
  const temPosicao = posicao != null && posicao.tokens > 0n;
  const brInt = (v: bigint) => v.toLocaleString(LOCALE);
  const dolarCents = (c: number) => `$${(c / 100).toLocaleString(LOCALE, { maximumFractionDigits: 2 })}`;

  const expBalance = finance.ole ?? 0;
  const olefootBalance = legacyBalance != null ? Number(legacyBalance) : 0;

  // ── DADOS REAIS DO ELENCO ────────────────────────────────────
  const squadValuation = useSquadValuation();
  const topSquadPlayers = useTopSquadPlayers(3);
  const trophies = useUnlockedTrophies();

  // Saldos: número grande e nome. OLEXP não leva preço em dólar de propósito —
  // é saldo de jogo e não converte em nada.
  const saldos: Array<{ nome: string; valor: string }> = [
    { nome: 'EXP', valor: expBalance.toLocaleString(LOCALE) },
    { nome: 'BRO', valor: formatBroCompacto(finance.broCents) },
    ...(olefootBalance > 0 ? [{ nome: moedaDoJogo(), valor: formatCompact(olefootBalance) }] : []),
    // $OLEFOOT on-chain — só existe quando o mint existir (pós-TGE).
    ...(olefootMintAddress() && onchainOlefoot != null ? [{ nome: '$OLEFOOT', valor: formatCompact(onchainOlefoot) }] : []),
  ];

  return (
    <WalletShell title={L('Carteira', 'Wallet')} voltar="/manager">
      <div className="grid grid-cols-2 gap-2.5">
        {saldos.map((s) => (
          <div key={s.nome} className="@container flex min-w-0 flex-col gap-1.5 bg-concreto p-4">
            <span className={`font-impact text-[clamp(26px,24cqw,48px)] leading-none tabular-nums [overflow-wrap:anywhere] ${/[1-9]/.test(s.valor) ? 'text-ouro-27' : 'text-papel'}`}>{s.valor}</span>
            <span className="font-impact text-[18px] leading-none text-suave">{s.nome}</span>
          </div>
        ))}
      </div>

      {/* OLEFOOT DA PRÉ-VENDA — o que a pessoa comprou no Pix. */}
      {temPosicao && posicao ? (
        <div className="flex min-w-0 flex-col gap-1.5 border-[3px] border-ouro-27 bg-asfalto-27 p-4">
          <span className="font-impact text-[clamp(34px,10vw,52px)] leading-none text-ouro-27 tabular-nums [overflow-wrap:anywhere]">{brInt(posicao.tokens)}</span>
          <span className="font-impact text-[18px] uppercase leading-tight text-papel">{L('OLEFOOT da pré-venda', 'Presale OLEFOOT')}</span>
          <span className="text-[14px] leading-snug text-suave">
            {dolarCents(posicao.compradoUsdCents)} {L('pagos', 'paid')} · {posicao.travado > 0n ? L(`${brInt(posicao.travado)} travados`, `${brInt(posicao.travado)} locked`) : L('liberado', 'unlocked')}
          </span>
        </div>
      ) : null}

      <CartasNumeradas />

      <WalletAtalhos />

      <div className="flex flex-col">
        <Dobra titulo={L('Últimos ganhos', 'Latest moves')}>
          <ActivityStrip ledger={wallet.ledger ?? []} limit={3} />
        </Dobra>
        <Dobra titulo={L('Valor do elenco', 'Squad value')} valor={squadValuation.totalOle > 0 ? formatCompact(squadValuation.totalOle) : undefined}>
          <SquadValuationCard
            totalOle={squadValuation.totalOle}
            change24h={squadValuation.change24h}
            spark={squadValuation.spark}
            highlight={squadValuation.highest ?? undefined}
          />
          {topSquadPlayers.length > 0 ? <PlayerWatchlist players={topSquadPlayers} /> : null}
        </Dobra>
        {trophies.length > 0 ? (
          <Dobra titulo={L('Troféus', 'Trophies')} valor={trophies.length}>
            <TrophyShowcase trophies={trophies} />
          </Dobra>
        ) : null}
        <Dobra titulo={L('O que é BRO?', 'What is BRO?')}>
          <p className="text-[16px] leading-snug text-papel">
            {L('Crédito do jogo. 1 BRO = US$ 1', 'Game credit. 1 BRO = US$ 1')}
            {usdBrlQuote.status === 'ok' ? ` = R$ ${usdBrlQuote.olefootVenda.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''}.
          </p>
        </Dobra>
      </div>
    </WalletShell>
  );
}
