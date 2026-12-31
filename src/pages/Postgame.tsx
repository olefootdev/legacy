import { useMemo, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Share2, Check } from 'lucide-react';
import { getGameState, useGameDispatch, useGameStore } from '@/game/store';
import { trackMissionEvent } from '@/progression/trackEvent';
import { syncMyExpLifetime } from '@/supabase/referrals';
import { recordPvpMatchResult } from '@/supabase/pvpMatches';
import { BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { ResultadoRua, type ResultadoTipo } from '@/components/match/ResultadoRua';
import { L, emIngles } from '@/i18n/L';

type TeamStats = {
  passesOk: number;
  passesAttempt: number;
  tackles: number;
  shotsOn: number;
  shotsOff: number;
  saves: number;
  dribblesOk: number;
};

const ZERO_TEAM_STATS: TeamStats = {
  passesOk: 0,
  passesAttempt: 0,
  tackles: 0,
  shotsOn: 0,
  shotsOff: 0,
  saves: 0,
  dribblesOk: 0,
};

function formatPct(ok: number, attempts: number): string {
  if (attempts <= 0) return '—';
  return `${Math.round((ok / attempts) * 100)}%`;
}

export default function Postgame() {
  const navigate = useNavigate();
  const dispatch = useGameDispatch();
  const live = useGameStore((s) => s.liveMatch);
  const playersById = useGameStore((s) => s.players);
  const clubName = useGameStore((s) => s.club.name);
  const expLifetimeEarned = useGameStore(
    (s) => (s.finance as { expLifetimeEarned?: number }).expLifetimeEarned ?? 0,
  );

  useEffect(() => {
    if (!live) {
      navigate('/', { replace: true });
      return;
    }
    const mode = live.mode;
    const evt: import('@/progression/types').MissionEvent =
      mode === 'quick' ? 'fast_match_completed' : 'match_completed';
    trackMissionEvent(evt);
    const homeScore = live.homeScore ?? 0;
    const awayScore = live.awayScore ?? 0;
    if (homeScore > awayScore) trackMissionEvent('match_won');
    if (homeScore > 0) trackMissionEvent('goal_scored', homeScore);

    // Sync lifetime EXP com o servidor. Trigger credita 5% de comissão pro
    // referrer se houver. Fire-and-forget: não bloqueia UI.
    if (expLifetimeEarned > 0) {
      void syncMyExpLifetime(expLifetimeEarned);
    }

    // Registra resultado PvP no servidor (Quick vs manager real).
    // Cliente A grava → server insere ledger + B coleta no próximo login.
    // MatchClassic usa engine separado e não passa por esse Postgame —
    // integração de Classic fica como follow-up.
    if (mode === 'quick') {
      const opponent = getGameState().nextFixture?.opponent;
      const opponentLabel = opponent?.name ?? opponent?.shortName ?? 'Manager';
      if (opponent?.id) {
        void recordPvpMatchResult({
          mode: 'quick',
          awayUserId: opponent.id,
          homeScore,
          awayScore,
          awayOverall: opponent.strength ?? null,
        }).then((res) => {
          if (!res) return;
          const outcome: 'win' | 'draw' | 'loss' =
            res.outcome === 'home_win' ? 'win' : res.outcome === 'draw' ? 'draw' : 'loss';
          if (res.homeExpReward > 0) {
            dispatch({
              type: 'WALLET_RECEIVE_PVP_REWARD',
              amount: res.homeExpReward,
              mode: 'quick',
              outcome,
              opponentLabel,
            });
          }
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!live) navigate('/', { replace: true });
  }, [live, navigate]);

  const teamStats: TeamStats = useMemo(() => {
    if (!live?.homeStats) return ZERO_TEAM_STATS;
    const out = { ...ZERO_TEAM_STATS };
    for (const s of Object.values(live.homeStats)) {
      out.passesOk += s.passesOk ?? 0;
      out.passesAttempt += s.passesAttempt ?? 0;
      out.tackles += s.tackles ?? 0;
      out.shotsOn += (s as { shotsOn?: number }).shotsOn ?? 0;
      out.shotsOff += (s as { shotsOff?: number }).shotsOff ?? 0;
      out.saves += (s as { saves?: number }).saves ?? 0;
      out.dribblesOk += (s as { dribblesOk?: number }).dribblesOk ?? 0;
    }
    return out;
  }, [live?.homeStats]);

  const mvp = useMemo(() => {
    if (!live?.homeStats) return null as null | { id: string; name: string; pos: string; rating: number; stats: TeamStats };
    let bestId: string | null = null;
    let bestScore = -Infinity;
    for (const [pid, s] of Object.entries(live.homeStats)) {
      const sh = (s as { shotsOn?: number; shotsOff?: number; saves?: number; dribblesOk?: number });
      const score =
        (s.rating ?? 6) * 1.0
        + (s.tackles ?? 0) * 0.25
        + (sh.shotsOn ?? 0) * 0.6
        + (sh.saves ?? 0) * 0.55
        + (sh.dribblesOk ?? 0) * 0.4
        + ((s.passesAttempt ?? 0) > 0 ? (s.passesOk / s.passesAttempt) * 1.2 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestId = pid;
      }
    }
    if (!bestId) return null;
    const sStat = live.homeStats[bestId];
    const pp = live.homePlayers?.find((p) => p.playerId === bestId);
    const pEnt = playersById[bestId];
    const name = pp?.name ?? pEnt?.name ?? L('Jogador', 'Player');
    const pos = pp?.slotId?.toUpperCase() ?? pEnt?.pos ?? '';
    return {
      id: bestId,
      name,
      pos,
      rating: Number((sStat?.rating ?? 6).toFixed(1)),
      stats: {
        passesOk: sStat?.passesOk ?? 0,
        passesAttempt: sStat?.passesAttempt ?? 0,
        tackles: sStat?.tackles ?? 0,
        shotsOn: (sStat as { shotsOn?: number })?.shotsOn ?? 0,
        shotsOff: (sStat as { shotsOff?: number })?.shotsOff ?? 0,
        saves: (sStat as { saves?: number })?.saves ?? 0,
        dribblesOk: (sStat as { dribblesOk?: number })?.dribblesOk ?? 0,
      },
    };
  }, [live?.homeStats, live?.homePlayers, playersById]);

  const [shareState, setShareState] = useState<'idle' | 'done'>('idle');

  if (!live) return null;

  const homeScore = live.homeScore ?? 0;
  const awayScore = live.awayScore ?? 0;
  const homeWin = homeScore > awayScore;
  const draw = homeScore === awayScore;
  const resultLabel = homeWin ? L('Vitória.', 'Win.') : draw ? L('Empate.', 'Draw.') : L('Derrota.', 'Loss.');
  const resultado: ResultadoTipo = homeWin ? 'win' : draw ? 'draw' : 'loss';

  const voiceStats = (() => {
    let total = 0, accepted = 0, refused = 0;
    for (const ev of live.events ?? []) {
      if (!ev.text?.includes('Comando:')) continue;
      total++;
      if (ev.text.includes('"DEIXA COMIGO!"') || ev.text.includes('"Vou fazer"') || ev.text.includes('"Vou tentar"')) accepted++;
      else if (ev.text.includes('"Tá difícil..."') || ev.text.includes('"NÃO POSSO"')) refused++;
    }
    return { total, accepted, refused };
  })();

  const shotsTotal = teamStats.shotsOn + teamStats.shotsOff;
  const passAcc = formatPct(teamStats.passesOk, teamStats.passesAttempt);

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3.5 px-3.5 pb-8"
    >
      <TopoPagina
        titulo={homeWin ? L('Vitória', 'Win') : draw ? L('Empate', 'Draw') : L('Derrota', 'Defeat')}
        arte={homeWin ? 'copa' : 'estadio'}
        className="min-h-[140px] sm:min-h-[180px]"
      />
      {/* O placar é a estrela da tela; o craque vem no post-it. */}
      <ResultadoRua
        homeName={clubName}
        awayName={live.awayShort ?? L('Visitante', 'Away')}
        homeScore={homeScore}
        awayScore={awayScore}
        resultado={resultado}
        mvp={mvp ? { name: mvp.name, rating: mvp.rating } : null}
        fita={false}
      />
      <BotaoRua onClick={() => navigate('/')} className="min-h-[58px] w-full text-[24px]">{L('Continuar', 'Continue')} <span aria-hidden>→</span></BotaoRua>
        <button
          type="button"
          onClick={async () => {
            const origin = typeof window !== 'undefined' ? window.location.origin : 'https://game.olefoot.ai';
            const text = emIngles()
              ? `${resultLabel} ${clubName} ${homeScore}×${awayScore} ${live.awayShort ?? ''} — on Olefoot. Build your team and join: ${origin}`
              : `${resultLabel} ${clubName} ${homeScore}×${awayScore} ${live.awayShort ?? ''} — no Olefoot. Monte seu time e venha: ${origin}`;
            try {
              if (navigator.share) await navigator.share({ text });
              else await navigator.clipboard?.writeText(text);
              setShareState('done');
              setTimeout(() => setShareState('idle'), 2200);
            } catch { /* usuário cancelou o share — sem ação */ }
          }}
          className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 border-2 border-papel px-6 font-impact text-[18px] uppercase leading-none text-papel transition-colors hover:bg-papel hover:text-asfalto-27"
        >
          {shareState === 'done' ? <><Check className="h-4 w-4" aria-hidden /> {L('Copiado', 'Copied')}</> : <><Share2 className="h-4 w-4" aria-hidden /> {L('Enviar', 'Share')}</>}
        </button>

      <div className="flex min-w-0 flex-col">
        <Dobra titulo={L('Números do time', 'Team stats')}>
          <div className="grid grid-cols-2 gap-px bg-linha sm:grid-cols-3">
            <StatTile label={L('Passes certos', 'Passes completed')} value={`${teamStats.passesOk}/${teamStats.passesAttempt}`} sub={passAcc} />
            <StatTile label={L('Chutes no gol', 'Shots on target')} value={`${teamStats.shotsOn}/${shotsTotal}`} />
            <StatTile label={L('Desarmes', 'Tackles')} value={teamStats.tackles.toString()} />
            <StatTile label={L('Defesas', 'Saves')} value={teamStats.saves.toString()} />
            <StatTile label={L('Dribles', 'Dribbles')} value={teamStats.dribblesOk.toString()} />
          </div>
        </Dobra>
        {mvp ? (
          <Dobra titulo={L('Números do craque', 'Star stats')} valor={mvp.rating.toFixed(1)}>
            <div className="grid grid-cols-3 gap-px bg-linha">
              <StatTile label={L('Chutes no gol', 'On target')} value={String(mvp.stats.shotsOn)} />
              <StatTile label={L('Desarmes', 'Tackles')} value={String(mvp.stats.tackles)} />
              <StatTile label={L('Passes', 'Passes')} value={`${mvp.stats.passesOk}/${mvp.stats.passesAttempt}`} />
            </div>
          </Dobra>
        ) : null}
        {voiceStats.total > 0 ? (
          <Dobra titulo={L('Comandos de voz', 'Voice commands')} valor={voiceStats.total}>
            <div className="grid grid-cols-2 gap-px bg-linha">
              <StatTile label={L('Aceitos', 'Accepted')} value={voiceStats.accepted.toString()} />
              <StatTile label={L('Recusados', 'Refused')} value={voiceStats.refused.toString()} />
            </div>
          </Dobra>
        ) : null}
      </div>
    </motion.div>
  );
}

function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-concreto px-2 py-3 text-center">
      <p className="font-impact text-[30px] leading-none text-papel tabular-nums">{value}</p>
      <p className="mt-1.5 text-[14px] leading-tight text-suave">{label}{sub ? ` · ${sub}` : ''}</p>
    </div>
  );
}
