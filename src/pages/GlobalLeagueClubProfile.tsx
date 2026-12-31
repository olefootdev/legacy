/**
 * GlobalLeagueClubProfile - Perfil publico de um clube na Liga Global
 * Rota: /match/global/club/:teamId
 */

import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useGameStore } from '@/game/store';
import { BotaoRua, DEGRAU_CLASSES, degrauDe, Dobra, LinhaPorta, TopoPagina } from '@/components/ui';
import { COLUNA_DA_LIGA, FormaRua, NumeroRua } from '@/components/leagues/RuaTabela';
import { cn } from '@/lib/utils';
import type { GlobalFixture } from '@/match/globalMatch';
import { globalDivisionName } from '@/match/globalLeagueMVP';
import { L } from '@/i18n/L';

function FixtureRow({ fixture, teamId }: { fixture: GlobalFixture; teamId: string }) {
  const isHome = fixture.homeTeamId === teamId;
  const myGoals = isHome ? fixture.scoreHome : fixture.scoreAway;
  const theirGoals = isHome ? fixture.scoreAway : fixture.scoreHome;
  const opponentName = isHome ? fixture.awayTeamName : fixture.homeTeamName;

  // #4: WO por elenco incompleto — o lado true perdeu por ausência (0×3).
  const myWo = isHome ? fixture.woHome : fixture.woAway;
  const theirWo = isHome ? fixture.woAway : fixture.woHome;

  const res: 'W' | 'D' | 'L' = myGoals > theirGoals ? 'W' : myGoals === theirGoals ? 'D' : 'L';

  return (
    <div className="flex min-h-[52px] min-w-0 items-center gap-3 bg-concreto px-3 py-2">
      <FormaRua form={[res]} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-impact text-[18px] uppercase leading-tight text-papel">{opponentName}</span>
        {(myWo || theirWo) && (
          <span className="text-[14px] text-suave">{myWo ? L('Perdeu por WO', 'Lost by walkover') : L('Venceu por WO', 'Won by walkover')}</span>
        )}
      </span>
      <span className={cn('shrink-0 font-spray text-[24px] font-black leading-none tabular-nums', res === 'W' ? 'text-rua' : res === 'L' ? 'text-mudo' : 'text-papel')}>
        {myGoals}×{theirGoals}
      </span>
    </div>
  );
}

export default function GlobalLeagueClubProfile() {
  const { teamId } = useParams<{ teamId: string }>();
  const globalLeagueMVP = useGameStore((s) => s.globalLeagueMVP);

  const team = useMemo(
    () => globalLeagueMVP?.teams.find((t) => t.id === teamId) ?? null,
    [globalLeagueMVP, teamId],
  );

  const clubFixtures = useMemo(() => {
    if (!globalLeagueMVP || !teamId) return [];
    const allRounds = [
      ...globalLeagueMVP.leagueRounds.filter((r) => r.status === 'finished'),
      ...globalLeagueMVP.playoffRounds.filter((r) => r.status === 'finished'),
    ].sort((a, b) => b.scheduledKickoffMs - a.scheduledKickoffMs);

    const result: GlobalFixture[] = [];
    for (const round of allRounds) {
      for (const fx of round.fixtures) {
        if (fx.homeTeamId === teamId || fx.awayTeamId === teamId) {
          result.push(fx);
        }
      }
    }
    return result;
  }, [globalLeagueMVP, teamId]);

  if (!team) {
    return (
      <div className={COLUNA_DA_LIGA}>
        <TopoPagina titulo={L('Sem clube', 'No club')} linha={L('Não achamos esse clube.', "We couldn't find that club.")} arte="estadio" foco="50% 50%" voltar="/match/global" />
        <BotaoRua to="/match/global" className="min-h-[60px] w-full text-[24px]">{L('Ver a liga', 'See league')}</BotaoRua>
      </div>
    );
  }

  const sgSeason = team.goalsFor - team.goalsAgainst;
  // #12 Rivalidade histórica: adversários com 3+ confrontos viram "clássicos".
  const rivals = Object.entries(team.rivalryEncounters ?? {})
    .filter(([, n]) => (n as number) >= 3)
    .map(([oppId, n]) => ({
      id: oppId,
      count: n as number,
      name: globalLeagueMVP?.teams.find((t) => t.id === oppId)?.clubName ?? L('Adversário', 'Opponent'),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const forma = team.recentForm?.slice(-5) ?? [];
  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo={team.clubName}
        linha={globalDivisionName(team.division)}
        arte="elenco"
        foco="70% 40%"
        voltar="/match/global"
        aside={<span className={cn('px-3 py-2 font-impact text-[30px] leading-none', DEGRAU_CLASSES[degrauDe(team.overall)])} aria-label={L(`Força ${team.overall}`, `Strength ${team.overall}`)}>{team.overall}</span>}
      />
      <div className="grid grid-cols-3 gap-1.5">
        <NumeroRua rotulo={L('pontos', 'points')} valor={team.points} ouro />
        <NumeroRua rotulo={L('vitórias', 'wins')} valor={team.wins} />
        <NumeroRua rotulo={L('saldo', 'goal diff')} valor={sgSeason > 0 ? `+${sgSeason}` : sgSeason} />
      </div>
      {forma.length > 0 && <FormaRua form={forma} />}
      <BotaoRua to="/match/global" className="min-h-[60px] w-full text-[24px]">{L('Ver a liga', 'See league')}</BotaoRua>

      {clubFixtures.length > 0 && (
        <section aria-label={L('Últimos jogos', 'Latest matches')} className="flex min-w-0 flex-col gap-1.5">
          {clubFixtures.slice(0, 5).map((fx) => <FixtureRow key={fx.id} fixture={fx} teamId={teamId!} />)}
        </section>
      )}
      <div className="flex min-w-0 flex-col">
        {clubFixtures.length > 5 && (
          <Dobra titulo={L('Todos os jogos', 'All matches')} valor={clubFixtures.length}>
            {clubFixtures.map((fx) => <FixtureRow key={fx.id} fixture={fx} teamId={teamId!} />)}
          </Dobra>
        )}
        <Dobra titulo={L('Temporada', 'Season')}>
          <div className="grid grid-cols-3 gap-1.5">
            <NumeroRua rotulo={L('jogos', 'played')} valor={team.matchesPlayed} />
            <NumeroRua rotulo={L('empates', 'draws')} valor={team.draws} />
            <NumeroRua rotulo={L('derrotas', 'losses')} valor={team.losses} />
            <NumeroRua rotulo={L('gols pró', 'goals for')} valor={team.goalsFor} />
            <NumeroRua rotulo={L('gols contra', 'against')} valor={team.goalsAgainst} />
          </div>
        </Dobra>
        <Dobra titulo={L('Toda a história', 'All time')} valor={L(`${team.allTimePoints} pts`, `${team.allTimePoints} pts`)}>
          <div className="grid grid-cols-3 gap-1.5">
            <NumeroRua rotulo={L('temporadas', 'seasons')} valor={team.allTimeSeasonsPlayed ?? 0} />
            <NumeroRua rotulo={L('jogos', 'played')} valor={team.allTimeMatchesPlayed} />
            <NumeroRua rotulo={L('vitórias', 'wins')} valor={team.allTimeWins} />
            <NumeroRua rotulo={L('empates', 'draws')} valor={team.allTimeDraws} />
            <NumeroRua rotulo={L('derrotas', 'losses')} valor={team.allTimeLosses} />
            <NumeroRua rotulo={L('gols pró', 'goals for')} valor={team.allTimeGoalsFor} />
            <NumeroRua rotulo={L('gols contra', 'against')} valor={team.allTimeGoalsAgainst} />
          </div>
        </Dobra>
        {rivals.length > 0 && (
          <Dobra titulo={L('Rivais', 'Rivals')} valor={rivals.length}>
            {rivals.map((r) => <LinhaPorta key={r.id} titulo={r.name} valor={L(`${r.count} jogos`, `${r.count} matches`)} to={`/match/global/club/${r.id}`} />)}
          </Dobra>
        )}
      </div>
    </div>
  );
}
