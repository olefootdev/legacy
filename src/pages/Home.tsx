import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGameDispatch, useGameStore } from '@/game/store';
import { makeInboxItem } from '@/game/inboxItem';
import { shouldResetDailyChallenges } from '@/game/dailyChallenges';
import { shouldRefreshChallenges } from '@/match/quickStreakChallenges';
import { fetchMyPendingPvpResults, claimPvpMatchResult } from '@/supabase/pvpMatches';
import { fetchMyOffers } from '@/supabase/marketOffers';
import { MedalhasDoServidor } from '@/respeito/MedalhasDoServidor';
import { CerimoniaDePremios } from '@/carreira/CerimoniaDePremios';
import { HistoriaCard } from '@/historia/HistoriaCard';
import { useElencoVivo } from '@/elenco/useElencoVivo';
import { useNextGlobalFixture } from '@/hooks/useNextGlobalFixture';
import { useClubPulse } from '@/hooks/useClubPulse';
import { usePendencias } from '@/hooks/usePendencias';
import { useProximoPasso } from '@/components/home/useProximoPasso';
import { Arte, arteDaPagina } from '@/components/ui/Porta';
import { abrirJogar } from '@/components/abrirJogar';
import { useTrackScreen } from '@/progression/trackEvent';
import { track } from '@/analytics/track';
import { resolveHomeMode } from './homeMode';
import { L } from '@/i18n/L';

/** Telemetria de abertura: 1× por carga da página, não por render. */
let openingTracked = false;

/**
 * Home (31/12, simplificação aprovada pelo fundador): cabe numa tela, sem rolar.
 *   1. o banner da Carreira  2. JOGAR  3. UM próximo passo.
 * O resto do jogo mora na página dele. O que os blocos antigos faziam por trás
 * (sincronizar medalha, pagar PvP, abrir a semana do elenco) continua aqui.
 */
export function Home() {
  useTrackScreen('screen_home');
  useElencoVivo();
  const dispatch = useGameDispatch();
  const inbox = useGameStore((s) => s.inbox);
  const dailyChallenges = useGameStore((s) => s.dailyChallenges);
  const streakChallenges = useGameStore((s) => s.streakChallenges);
  const temPedido = useGameStore((s) => (s.playerRequests?.length ?? 0) > 0);
  const hasResultFlash = useGameStore((s) => !!(s.ligaOleResultFlash || s.legendsCupResultFlash));

  // Inicializa/renova engagement state quando user abre a Home.
  // Daily reseta por UTC day; streak por semana. Garante que o progress tracker
  // do reducer encontre o state já populado (ele só atua quando state existe).
  useEffect(() => {
    if (!dailyChallenges || shouldResetDailyChallenges(dailyChallenges.lastResetDate)) {
      dispatch({ type: 'RESET_DAILY_CHALLENGES' });
    }
    if (!streakChallenges || shouldRefreshChallenges(streakChallenges)) {
      dispatch({ type: 'REFRESH_STREAK_CHALLENGES' });
    }
  }, [dispatch, dailyChallenges, streakChallenges]);

  // Auto-claim de resultados PvP pendentes (partidas que outros managers
  // jogaram contra mim enquanto eu estava offline). Aplica EXP local + marca
  // como claimed no servidor. Roda 1× no mount.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const pending = await fetchMyPendingPvpResults();
      if (cancelled || pending.length === 0) return;
      for (const p of pending) {
        const claimed = await claimPvpMatchResult(p.id);
        if (cancelled || claimed <= 0) continue;
        const outcome: 'win' | 'draw' | 'loss' =
          p.outcome === 'away_win' ? 'win' : p.outcome === 'draw' ? 'draw' : 'loss';
        const opponentLabel = p.opponentClubName ?? p.opponentDisplayName ?? 'Manager';
        dispatch({
          type: 'WALLET_RECEIVE_PVP_REWARD',
          amount: claimed,
          mode: p.mode,
          outcome,
          opponentLabel,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  // Adiciona notificação de boas-vindas na primeira visita
  useEffect(() => {
    const hasWelcomeNotification = inbox.some(
      (item) => item.id === 'olefoot-welcome-v1'
    );
    if (!hasWelcomeNotification) {
      dispatch({
        type: 'INBOX_PREPEND',
        item: makeInboxItem(
          'olefoot-welcome-v1',
          'COMPANY_ANNOUNCEMENT',
          'CLUBE',
          L('Bem-vindo ao Olefoot', 'Welcome to Olefoot'),
          {
            body: L('Sete campos, sete donos. A camisa 9 espera por você.', 'Seven pitches, seven owners. The number 9 shirt is waiting for you.'),
            tag: 'Olefoot',
            timeLabel: L('Agora', 'Now'),
          }
        ),
      });
    }
  }, [dispatch, inbox]);

  // Propostas P2P — refetch real 1× no mount (sincroniza a Mesa do Manager
  // com o servidor). Silencioso: mercado offline não quebra a Home.
  useEffect(() => {
    void fetchMyOffers()
      .then(({ incoming, outgoing }) => {
        dispatch({ type: 'SET_MARKET_OFFERS', incoming, outgoing });
      })
      .catch(() => {});
  }, [dispatch]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const iv = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(iv);
  }, []);
  const pendencias = usePendencias(nowMs);
  const passo = useProximoPasso(pendencias);

  // Modo da Home e pulso do clube: só medidos.
  const nextGlobal = useNextGlobalFixture();
  const pulse = useClubPulse();
  const homeMode = useMemo(
    () =>
      resolveHomeMode({
        nextKickoffMs: nextGlobal?.scheduledKickoffMs ?? null,
        incomingOffersCount: pendencias.propostas,
        suspendedCount: pendencias.suspensos,
        expiredCount: pendencias.contratosEsgotados,
        injuredCount: pendencias.lesionados,
        hasResultFlash,
        nowMs,
      }),
    [nextGlobal, pendencias, hasResultFlash, nowMs],
  );
  useEffect(() => {
    if (openingTracked) return;
    openingTracked = true;
    track('pulse_seen', { value: pulse.value, band: pulse.band, trend: pulse.trend, drivers: pulse.drivers.length });
    track('home_mode', { mode: homeMode, hasRequest: temPedido });
  }, [pulse, homeMode, temPedido]);

  const botao = 'flex min-h-[48px] shrink-0 items-center bg-ouro-27 px-4 font-impact text-[19px] uppercase leading-none text-asfalto-27 tabular-nums';
  const linhaPasso = (
    <>
      <span className="relative h-[72px] w-[72px] shrink-0 overflow-hidden bg-ouro-27 lg:h-24 lg:w-24"><Arte src={passo.imagem} foco="60% 40%" /></span>
      <span className="min-w-0 flex-1 font-impact text-[20px] uppercase leading-[1.1] text-papel [overflow-wrap:anywhere] lg:text-[23px]">{passo.titulo}</span>
      <span className={botao}>{passo.botao}</span>
    </>
  );
  const classePasso = 'flex min-h-[72px] w-full min-w-0 items-center gap-3 border-l-[5px] border-ouro-27 bg-concreto pr-3 text-left outline-none focus-visible:ring-4 focus-visible:ring-papel lg:min-h-24';

  return (
    <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-3.5 px-3.5 pb-3.5 max-lg:min-h-[calc(100dvh-9.6rem-env(safe-area-inset-bottom,0px))] max-lg:grid-rows-[1fr_auto_auto] lg:h-[calc(100dvh-9rem)] lg:min-h-[560px] lg:grid-cols-[1.75fr_1fr] lg:grid-rows-[1fr_auto] lg:gap-5 deitado:min-h-0">
      <h1 className="sr-only">{L('Início', 'Home')}</h1>
      <MedalhasDoServidor />
      <CerimoniaDePremios />
      <HistoriaCard className="lg:row-span-2" />

      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => abrirJogar()}
        className="group relative h-[124px] min-w-0 overflow-hidden bg-rua text-left outline-none focus-visible:ring-4 focus-visible:ring-papel lg:h-auto lg:min-h-[260px]"
      >
        <span className="absolute inset-y-0 right-0 w-[58%] lg:inset-x-0 lg:bottom-auto lg:h-[78%] lg:w-full"><Arte src={arteDaPagina('craque')} foco="50% 14%" prioridade /></span>
        <span aria-hidden className="absolute inset-0 bg-rua [clip-path:polygon(0_0,66%_0,52%_100%,0_100%)] lg:[clip-path:polygon(0_70%,100%_54%,100%_100%,0_100%)]" />
        <span className="absolute left-[18px] top-1/2 -translate-y-1/2 font-impact text-[clamp(54px,17vw,66px)] uppercase leading-none text-asfalto-27 lg:bottom-6 lg:top-auto lg:translate-y-0 lg:text-[clamp(60px,6.6vw,88px)]">{L('Jogar', 'Play')}</span>
      </button>

      {passo.to
        ? <Link to={passo.to} onClick={() => track('proximo_passo', { id: passo.id })} className={classePasso}>{linhaPasso}</Link>
        : <button type="button" onClick={() => { track('proximo_passo', { id: passo.id }); passo.pegar?.(); }} className={classePasso}>{linhaPasso}</button>}
    </div>
  );
}
