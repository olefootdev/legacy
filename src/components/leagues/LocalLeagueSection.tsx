/**
 * A Fast Liga (e o histórico da Classic) em /competicao/ligas: os seus pontos
 * somados partida a partida e o ranking dos 50 melhores.
 */
import { useEffect, useMemo, useState } from 'react';
import { useGameStore } from '@/game/store';
import { BotaoRua, Dobra } from '@/components/ui';
import { L } from '@/i18n/L';
import { FormaRua, LinhaRua, NumeroRua, RegrasRua } from './RuaTabela';
import {
  emptyLocalLeagueStanding,
  type LocalLeagueId,
  type LocalLeagueStanding,
} from '@/match/localLeagues';
import {
  fetchLocalLeagueLeaderboard,
  type LocalLeaderboardEntry,
} from '@/supabase/localLeaguesRanking';

/** Linhas do ranking que aparecem sem tocar. */
const TOPO = 5;

interface Props {
  league: LocalLeagueId;
}

export function LocalLeagueSection({ league }: Props) {
  const localLeagues = useGameStore((s) => s.localLeagues);
  const myClubName = useGameStore((s) => s.club?.name);
  const myStanding: LocalLeagueStanding = useMemo(
    () => localLeagues?.[league] ?? emptyLocalLeagueStanding(),
    [localLeagues, league],
  );

  const [leaderboard, setLeaderboard] = useState<LocalLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchLocalLeagueLeaderboard(league, 50)
      .then((rows) => { if (!cancelled) setLeaderboard(rows); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [league]);

  const myIdx = leaderboard.findIndex((r) => !!r.clubName && r.clubName === myClubName);
  const saldo = myStanding.goalsFor - myStanding.goalsAgainst;
  const linha = (row: LocalLeaderboardEntry, idx: number) => (
    <LinhaRua
      key={row.userId}
      pos={idx + 1}
      tom={idx === myIdx ? 'eu' : idx === 0 ? 'lider' : 'normal'}
      nome={row.clubName ?? row.managerName ?? row.userId.slice(0, 8)}
      sub={L(`${row.played} ${row.played === 1 ? 'jogo' : 'jogos'}`, `${row.played} played`)}
      valor={row.points}
    />
  );

  return (
    <>
      <div className="grid grid-cols-3 gap-1.5">
        <NumeroRua rotulo={L('pontos', 'points')} valor={myStanding.points} ouro />
        <NumeroRua rotulo={L('vitórias', 'wins')} valor={myStanding.wins} />
        <NumeroRua rotulo={L('jogos', 'played')} valor={myStanding.played} />
      </div>
      {/* A Classic está fechada: só o histórico de quem jogou. */}
      {league === 'fast' && <BotaoRua to="/match/quick" className="min-h-[60px] w-full text-[24px]">{L('Jogar', 'Play')}</BotaoRua>}
      {!loading && leaderboard.length > 0 && (
        <section aria-label="Ranking" className="flex min-w-0 flex-col gap-1.5">
          {leaderboard.slice(0, TOPO).map(linha)}
          {myIdx >= TOPO && linha(leaderboard[myIdx], myIdx)}
        </section>
      )}
      <div className="flex min-w-0 flex-col">
        {leaderboard.length > TOPO && <Dobra titulo={L('Ranking completo', 'Full ranking')} valor={leaderboard.length}>{leaderboard.map(linha)}</Dobra>}
        {myStanding.played > 0 && (
          <Dobra titulo={L('Sua campanha', 'Your run')}>
            <div className="grid grid-cols-3 gap-1.5">
              <NumeroRua rotulo={L('empates', 'draws')} valor={myStanding.draws} />
              <NumeroRua rotulo={L('derrotas', 'losses')} valor={myStanding.losses} />
              <NumeroRua rotulo={L('saldo', 'goal diff')} valor={saldo > 0 ? `+${saldo}` : saldo} />
            </div>
            {myStanding.recentForm.length > 0 && <FormaRua form={myStanding.recentForm} />}
            {myStanding.bestStreak > 0 && <p className="text-[16px] text-papel">{L(`Maior sequência: ${myStanding.bestStreak} vitórias`, `Best streak: ${myStanding.bestStreak} wins`)}</p>}
          </Dobra>
        )}
        <Dobra titulo={L('Como funciona', 'How it works')}>
          <RegrasRua itens={[league === 'fast' ? L('Toda Partida Rápida soma pontos aqui.', 'Every Quick Match adds points here.') : L('Pontos das partidas Classic que você jogou.', 'Points from the Classic matches you played.')]} />
        </Dobra>
      </div>
    </>
  );
}
