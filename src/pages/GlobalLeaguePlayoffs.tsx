/**
 * UI de Acompanhamento dos Playoffs
 * Mostra tabela de classificação e próximas rodadas
 */

import { useGameStore } from '@/game/store';
import { Fragment, useMemo } from 'react';
import { BarraSegmentos, BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { COLUNA_DA_LIGA, FaltaRua, LinhaRua, ZonaRua } from '@/components/leagues/RuaTabela';
import { cn } from '@/lib/utils';
import { GLOBAL_LEAGUE_MVP_CONSTANTS, globalDivisionName } from '@/match/globalLeagueMVP';
import { L } from '@/i18n/L';

export default function GlobalLeaguePlayoffs() {
  const globalLeagueMVP = useGameStore((s) => s.globalLeagueMVP);
  const managerProfile = useGameStore((s) => s.userSettings?.managerProfile);
  const club = useGameStore((s) => s.club);
  const managerId = managerProfile?.email ?? club?.id;
  const myTeamId = globalLeagueMVP?.teams.find((t) => t.managerId === managerId)?.id ?? null;

  // Ordenar times por pontos dos playoffs
  const standings = useMemo(() => {
    if (!globalLeagueMVP) return [];

    return [...globalLeagueMVP.teams].sort((a, b) => {
      if (b.playoffPoints !== a.playoffPoints) return b.playoffPoints - a.playoffPoints;
      if (b.playoffWins !== a.playoffWins) return b.playoffWins - a.playoffWins;
      const aDiff = a.playoffGoalsFor - a.playoffGoalsAgainst;
      const bDiff = b.playoffGoalsFor - b.playoffGoalsAgainst;
      if (bDiff !== aDiff) return bDiff - aDiff;
      if (b.playoffGoalsFor !== a.playoffGoalsFor) return b.playoffGoalsFor - a.playoffGoalsFor;
      return a.clubName.localeCompare(b.clubName);
    });
  }, [globalLeagueMVP]);

  const currentRound = globalLeagueMVP?.currentPlayoffRound || 1;
  const totalRounds = GLOBAL_LEAGUE_MVP_CONSTANTS.PLAYOFF_ROUNDS;

  if (!globalLeagueMVP || globalLeagueMVP.status !== 'playoffs') {
    return (
      <div className={COLUNA_DA_LIGA}>
        <TopoPagina titulo="Playoffs" linha={L('Os playoffs ainda não começaram.', "The playoffs haven't started yet.")} arte="partida" foco="40% 40%" voltar="/match/global" />
        <BotaoRua to="/match/global" className="min-h-[60px] w-full text-[24px]">{L('Ver a liga', 'See league')}</BotaoRua>
      </div>
    );
  }

  // Corte das divisões: fatias iguais, a mesma conta de `distributeIntoDivisions`
  // (o 11/22 fixo era do tempo das 3 divisões com 32 times).
  const divisoes = GLOBAL_LEAGUE_MVP_CONSTANTS.DIVISIONS;
  const porDivisao = Math.max(1, Math.ceil(standings.length / divisoes));
  const divisaoDe = (idx: number) => Math.min(Math.floor(idx / porDivisao) + 1, divisoes);
  const myIdx = myTeamId ? standings.findIndex((t) => t.id === myTeamId) : -1;
  const minhaDiv = myIdx >= 0 ? divisaoDe(myIdx) : 1;
  const alvo = minhaDiv > 1 ? standings[(minhaDiv - 1) * porDivisao - 1] : undefined;
  const gapUp = myIdx >= 0 && alvo ? Math.max(0, alvo.playoffPoints - standings[myIdx].playoffPoints) : null;

  const linha = (team: (typeof standings)[number], index: number) => {
    const divisao = divisaoDe(index);
    const fimDaDivisao = (index + 1) % porDivisao === 0 && index < standings.length - 1;
    return (
      <Fragment key={team.id}>
        <LinhaRua
          pos={index + 1}
          tom={team.id === myTeamId ? 'eu' : index === 0 ? 'lider' : 'normal'}
          nome={team.clubName}
          sub={globalDivisionName(divisao)}
          valor={team.playoffPoints}
        />
        {fimDaDivisao && <ZonaRua label={globalDivisionName(divisao + 1)} tom="fio" />}
      </Fragment>
    );
  };

  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo="Playoffs"
        linha={L('Cada ponto decide a divisão.', 'Every point decides the division.')}
        arte="partida"
        foco="40% 40%"
        voltar="/match/global"
        aside={<span className="bg-asfalto-27 px-3 py-2.5 font-impact text-[24px] leading-none text-papel">{currentRound}/{totalRounds}</span>}
      />
      <BarraSegmentos valor={currentRound} max={totalRounds} segmentos={totalRounds} tom="ouro" />
      {gapUp != null && (
        <FaltaRua valor={gapUp} unidade="pts" frase={L(`para a divisão ${globalDivisionName(minhaDiv - 1)}`, `to the ${globalDivisionName(minhaDiv - 1)} division`)} />
      )}
      <BotaoRua to="/clube/elenco" className="min-h-[60px] w-full text-[24px]">{L('Escalar time', 'Set lineup')}</BotaoRua>
      <section aria-label={L('Classificação', 'Standings')} className="flex min-w-0 flex-col gap-1.5">
        {standings.slice(0, 10).map(linha)}
        {myIdx >= 10 && linha(standings[myIdx], myIdx)}
      </section>
      <div className="flex min-w-0 flex-col">
        {standings.length > 10 && <Dobra titulo={L('Tabela completa', 'Full table')} valor={standings.length}>{standings.map(linha)}</Dobra>}
        <Dobra titulo={L('Rodadas', 'Rounds')} valor={`${currentRound}/${totalRounds}`}>
          {globalLeagueMVP.playoffRounds.map((round) => (
            <div key={round.roundNumber} className={cn('flex min-h-[52px] items-center justify-between gap-3 bg-concreto px-4 py-2', round.roundNumber === currentRound && 'border-l-[5px] border-rua')}>
              <span className="font-impact text-[20px] uppercase leading-none text-papel">{L('Rodada', 'Round')} {round.roundNumber}</span>
              <span className={cn('text-[15px]', round.status === 'live' ? 'text-rua' : 'text-suave')}>
                {round.status === 'finished' ? L('Encerrada', 'Finished') : round.status === 'live' ? L('Ao vivo', 'Live') : L('Agendada', 'Scheduled')}
              </span>
            </div>
          ))}
        </Dobra>
      </div>
    </div>
  );
}
