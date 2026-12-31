/**
 * GlobalLeagueHistory — Rodadas Passadas
 *
 * Lista todas as rodadas finalizadas da Global League com resultados reais.
 * Destaca as partidas do time do manager.
 */

import { useMemo, useState } from 'react';
import { useGameStore } from '@/game/store';
import { BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { COLUNA_DA_LIGA, NumeroRua } from '@/components/leagues/RuaTabela';
import { PlacarRua } from '@/components/leagues/Convocacao';
import { cn } from '@/lib/utils';
import type { GlobalFixture } from '@/match/globalMatch';
import type { LeagueRound } from '@/match/globalLeagueMVP';
import { L, LOCALE } from '@/i18n/L';

function formatKickoff(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit' }) +
    ' ' + d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
}

function HistoryFixtureRow({ fixture, myTeamId }: { fixture: GlobalFixture; myTeamId: string | null }) {
  const isMyMatch = myTeamId && (fixture.homeTeamId === myTeamId || fixture.awayTeamId === myTeamId);
  const isMyHome = myTeamId && fixture.homeTeamId === myTeamId;
  const isMyAway = myTeamId && fixture.awayTeamId === myTeamId;

  let resultLabel = '';
  if (isMyMatch) {
    const myGoals = isMyHome ? fixture.scoreHome : fixture.scoreAway;
    const theirGoals = isMyHome ? fixture.scoreAway : fixture.scoreHome;
    if (myGoals > theirGoals) resultLabel = L('V', 'W');
    else if (myGoals === theirGoals) resultLabel = L('E', 'D');
    else resultLabel = L('D', 'L');
  }

  return (
    <div className={cn('flex min-h-[50px] min-w-0 items-center gap-2 px-3', isMyMatch ? 'bg-rua text-asfalto-27' : 'bg-concreto')}>
      {/* Resultado do manager */}
      <div className="w-7 shrink-0 text-center">
        {isMyMatch && <span className="inline-block bg-asfalto-27 px-1.5 font-impact text-[14px] text-rua">{resultLabel}</span>}
      </div>

      {/* Time casa */}
      <span className={cn('min-w-0 flex-1 truncate text-right font-impact text-[17px] uppercase leading-tight', isMyMatch ? (isMyHome ? '' : 'text-asfalto-27') : 'text-suave')}>
        {fixture.homeTeamName}
      </span>

      {/* Placar */}
      <span className={cn('shrink-0 px-1 font-spray text-[22px] font-black leading-none tabular-nums', isMyMatch ? '' : 'text-papel')}>
        {fixture.scoreHome}×{fixture.scoreAway}
      </span>

      {/* Time fora */}
      <span className={cn('min-w-0 flex-1 truncate font-impact text-[17px] uppercase leading-tight', isMyMatch ? (isMyAway ? '' : 'text-asfalto-27') : 'text-suave')}>
        {fixture.awayTeamName}
      </span>

    </div>
  );
}

function RoundSection({ round, myTeamId, aberta }: { round: LeagueRound; myTeamId: string | null; aberta?: boolean }) {
  // Fixtures do manager primeiro, depois o resto
  const sorted = useMemo(() => {
    const mine = round.fixtures.filter(f => myTeamId && (f.homeTeamId === myTeamId || f.awayTeamId === myTeamId));
    const others = round.fixtures.filter(f => !myTeamId || (f.homeTeamId !== myTeamId && f.awayTeamId !== myTeamId));
    return [...mine, ...others];
  }, [round.fixtures, myTeamId]);

  return (
    <Dobra titulo={`${L('Rodada', 'Round')} ${round.roundNumber}`} valor={<span className="text-suave">{formatKickoff(round.scheduledKickoffMs)}</span>} aberta={aberta}>
      <div className="flex min-w-0 flex-col gap-1.5">
        {sorted.map((fx) => <HistoryFixtureRow key={fx.id} fixture={fx} myTeamId={myTeamId} />)}
      </div>
    </Dobra>
  );
}

export default function GlobalLeagueHistory() {
  const globalLeagueMVP = useGameStore((s) => s.globalLeagueMVP);
  const managerProfile = useGameStore((s) => s.userSettings?.managerProfile);
  const club = useGameStore((s) => s.club);

  const managerId = managerProfile?.email ?? club?.id;
  const myTeam = globalLeagueMVP?.teams.find((t) => t.managerId === managerId);
  const myTeamId = myTeam?.id ?? null;

  // Rodadas finalizadas em ordem decrescente (mais recente primeiro)
  const finishedRounds = useMemo(() => {
    if (!globalLeagueMVP) return [];
    const allRounds = [
      ...globalLeagueMVP.playoffRounds.filter(r => r.status === 'finished'),
      ...globalLeagueMVP.leagueRounds.filter(r => r.status === 'finished'),
    ];
    return allRounds.sort((a, b) => b.scheduledKickoffMs - a.scheduledKickoffMs);
  }, [globalLeagueMVP]);

  // Stats do manager nas rodadas passadas
  const myStats = useMemo(() => {
    if (!myTeamId) return null;
    let wins = 0, draws = 0, losses = 0, goalsFor = 0, goalsAgainst = 0;
    for (const round of finishedRounds) {
      for (const fx of round.fixtures) {
        const isHome = fx.homeTeamId === myTeamId;
        const isAway = fx.awayTeamId === myTeamId;
        if (!isHome && !isAway) continue;
        const gf = isHome ? fx.scoreHome : fx.scoreAway;
        const ga = isHome ? fx.scoreAway : fx.scoreHome;
        goalsFor += gf;
        goalsAgainst += ga;
        if (gf > ga) wins++;
        else if (gf === ga) draws++;
        else losses++;
      }
    }
    return { wins, draws, losses, goalsFor, goalsAgainst, matches: wins + draws + losses };
  }, [finishedRounds, myTeamId]);

  // DS 2027: o último resultado do manager vira o placar pichado do topo.
  const lastMine = useMemo(() => {
    if (!myTeamId) return null;
    for (const round of finishedRounds) {
      const fx = round.fixtures.find((f) => f.homeTeamId === myTeamId || f.awayTeamId === myTeamId);
      if (fx) return { fx, round: round.roundNumber };
    }
    return null;
  }, [finishedRounds, myTeamId]);
  const lastResult: 'W' | 'D' | 'L' | null = lastMine
    ? (() => {
        const home = lastMine.fx.homeTeamId === myTeamId;
        const gf = home ? lastMine.fx.scoreHome : lastMine.fx.scoreAway;
        const ga = home ? lastMine.fx.scoreAway : lastMine.fx.scoreHome;
        return gf > ga ? 'W' : gf === ga ? 'D' : 'L';
      })()
    : null;

  const [quantas, setQuantas] = useState(8);

  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo={L('Rodadas', 'Rounds')}
        linha={finishedRounds.length === 0 ? L('Nenhuma rodada terminou ainda.', 'No round has finished yet.') : L(`${finishedRounds.length} já jogadas.`, `${finishedRounds.length} played.`)}
        arte="partida"
        foco="40% 40%"
        voltar="/match/global"
      />

      {/* O seu último resultado */}
      {lastMine && (
        <section aria-label={L('Seu último jogo', 'Your last match')} className="flex min-w-0 flex-col gap-2 bg-concreto p-4">
          <PlacarRua golsCasa={lastMine.fx.scoreHome} golsFora={lastMine.fx.scoreAway} resultado={lastResult} tamanho="medio" className="self-center" />
          <div className="grid min-w-0 grid-cols-2 gap-3 font-impact text-[20px] uppercase leading-tight">
            <span className={cn('min-w-0 [overflow-wrap:anywhere]', lastMine.fx.homeTeamId === myTeamId ? 'text-rua' : 'text-papel')}>{lastMine.fx.homeTeamName}</span>
            <span className={cn('min-w-0 text-right [overflow-wrap:anywhere]', lastMine.fx.awayTeamId === myTeamId ? 'text-rua' : 'text-papel')}>{lastMine.fx.awayTeamName}</span>
          </div>
        </section>
      )}
      {myStats && myStats.matches > 0 && (
        <div className="grid grid-cols-3 gap-1.5">
          <NumeroRua rotulo={L('vitórias', 'wins')} valor={myStats.wins} />
          <NumeroRua rotulo={L('empates', 'draws')} valor={myStats.draws} />
          <NumeroRua rotulo={L('derrotas', 'losses')} valor={myStats.losses} />
        </div>
      )}
      <BotaoRua to="/match/global" className="min-h-[60px] w-full text-[24px]">{L('Ver a liga', 'See league')}</BotaoRua>

      <div className="flex min-w-0 flex-col">
        {finishedRounds.slice(0, quantas).map((round, i) => (
          <RoundSection key={round.roundNumber + '-' + round.scheduledKickoffMs} round={round} myTeamId={myTeamId} aberta={i === 0 && !lastMine} />
        ))}
      </div>
      {finishedRounds.length > quantas && (
        <BotaoRua variante="contorno" onClick={() => setQuantas((n) => n + 20)} className="w-full">{L('Ver mais', 'See more')}</BotaoRua>
      )}
    </div>
  );
}
