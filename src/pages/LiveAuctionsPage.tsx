/**
 * LiveAuctionsPage — Página de leilões ao vivo
 * Rota: /mercado/leiloes
 * Usa jogadores reais do sistema. DS 2027: cartas na escada por OVR, tortas
 * como lambe, contagem em spray; saldo no degrau RESPEITO.
 */
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/lib/utils';
import { useGameStore } from '@/game/store';
import { LiveAuctionCard } from '@/market/LiveAuctionCard';
import { BotaoRua, Dobra, LinhaPorta, SecaoRua, SeloRua, TopoPagina } from '@/components/ui';
import {
  useActiveAuctions,
  useAuctionMessages,
  seedAuctionsFromPlayers,
} from '@/market/liveAuctionEngine';
import { fetchGenesisMarketAuctionCards } from '@/supabase/genesisMarket';
import { isSupabaseConfigured } from '@/supabase/client';
import type { MockAuctionPlayer } from '@/transfer/mockAuctionPlayer';
import { formatExp } from '@/systems/economy';
import { L } from '@/i18n/L';

export function LiveAuctionsPage() {
  const auctions = useActiveAuctions();
  const messages = useAuctionMessages();
  const club = useGameStore((s) => s.club);
  const ole = useGameStore((s) => s.finance.ole);
  const userId = 'player_user'; // TODO: pegar do auth real
  const userName = club.name;

  const [showMessages, setShowMessages] = useState(false);
  const [availablePlayers, setAvailablePlayers] = useState<MockAuctionPlayer[]>([]);

  const activeAuctions = auctions.filter((a) => a.status === 'active');
  const endedAuctions = auctions.filter((a) => a.status === 'ended');
  const unreadMessages = messages.filter((m) => !m.read).length;

  // Carregar jogadores reais do sistema
  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setAvailablePlayers([]);
      return;
    }
    let cancelled = false;
    void fetchGenesisMarketAuctionCards().then((cards) => {
      if (cancelled) return;
      setAvailablePlayers(cards);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Seed inicial (apenas em dev, usando jogadores reais)
  useEffect(() => {
    if (auctions.length === 0 && availablePlayers.length > 0 && import.meta.env.DEV) {
      seedAuctionsFromPlayers(availablePlayers, 3);
    }
  }, [availablePlayers, auctions.length]);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-3.5 px-3.5 pb-8">
      <TopoPagina
        titulo={L('Leilões', 'Auctions')}
        arte="leilao"
        voltar="/mercado"
        className="min-h-[180px] sm:min-h-[230px]"
        aside={<span className="bg-ouro-27 px-3 py-2 font-impact text-[20px] leading-none text-asfalto-27 tabular-nums">{formatExp(ole)} EXP</span>}
      />

      {messages.length > 0 ? (
        <button
          type="button"
          onClick={() => setShowMessages(!showMessages)}
          aria-expanded={showMessages}
          className="flex min-h-[54px] items-center justify-between gap-3 border-b-2 border-linha px-1 font-impact text-[21px] uppercase text-papel hover:text-rua"
        >
          {L('Avisos', 'Notices')}
          <span className={cn('tabular-nums', unreadMessages > 0 && 'bg-rua px-2 text-asfalto-27')}>{unreadMessages || messages.length}</span>
        </button>
      ) : null}

      {/* Avisos (expansível) */}
      <AnimatePresence>
        {showMessages && messages.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex flex-col gap-1.5 overflow-hidden"
          >
            {messages.slice(0, 5).map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  'flex min-w-0 flex-col gap-1 bg-concreto px-4 py-3',
                  msg.urgency === 'high' && 'border-l-4 border-rua',
                )}
              >
                <p className="flex min-w-0 items-center gap-2 font-impact text-[17px] uppercase leading-tight text-papel">
                  {msg.urgency === 'high' && <SeloRua tom="corre">{L('Agora', 'Now')}</SeloRua>}
                  <span className="min-w-0 truncate">{msg.title}</span>
                </p>
                <p className="font-sans text-[15px] leading-snug text-suave">{msg.message}</p>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Leilões ativos */}
      {activeAuctions.length > 0 && (
        <section className="flex min-w-0 flex-col gap-5">
          <SecaoRua label={L('Agora', 'Now')} aside={String(activeAuctions.length)} />
          <div className="grid min-w-0 gap-x-5 gap-y-8 px-1 sm:grid-cols-2 lg:grid-cols-3">
            {activeAuctions.map((auction) => (
              <LiveAuctionCard
                key={auction.id}
                auction={auction}
                userId={userId}
                userName={userName}
                userBalance={ole}
              />
            ))}
          </div>
        </section>
      )}

      {/* Leilões encerrados */}
      {endedAuctions.length > 0 && (
        <Dobra titulo={L('Encerrados', 'Ended')} valor={endedAuctions.length}>
          <div className="grid min-w-0 gap-x-5 gap-y-8 px-1 opacity-80 sm:grid-cols-2 lg:grid-cols-3">
            {endedAuctions.map((auction) => (
              <LiveAuctionCard
                key={auction.id}
                auction={auction}
                userId={userId}
                userName={userName}
                userBalance={ole}
              />
            ))}
          </div>
        </Dobra>
      )}

      {activeAuctions.length === 0 && (
        <div className="flex flex-col gap-3 pt-2">
          <p className="font-voz text-[32px] leading-none text-papel">{L('Nenhum leilão agora.', 'No auctions right now.')}</p>
          <BotaoRua to="/mercado/transfer" className="min-h-[58px] w-full text-[24px]">{L('Comprar craques', 'Buy stars')} <span aria-hidden>→</span></BotaoRua>
        </div>
      )}
      <LinhaPorta titulo={L('Leilão das 20h', '8 PM auction')} to="/mercado/vivo" />
    </div>
  );
}
