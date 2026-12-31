/**
 * GlobalLeagueAllTime - Hall da Fama · Ranking historico entre temporadas
 * Rota: /match/global/all-time
 */

import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGameStore } from '@/game/store';
import { BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { COLUNA_DA_LIGA, LinhaRua } from '@/components/leagues/RuaTabela';
import { L } from '@/i18n/L';

/** Quantos clubes aparecem sem tocar. */
const TOPO = 15;

export default function GlobalLeagueAllTime() {
  const navigate = useNavigate();
  const globalLeagueMVP = useGameStore((s) => s.globalLeagueMVP);
  const managerProfile = useGameStore((s) => s.userSettings?.managerProfile);
  const club = useGameStore((s) => s.club);

  const managerId = managerProfile?.email ?? club?.id;
  const myTeam = globalLeagueMVP?.teams.find((t) => t.managerId === managerId);

  const ranked = useMemo(() => {
    if (!globalLeagueMVP) return [];
    return [...globalLeagueMVP.teams].sort((a, b) => {
      if (b.allTimePoints !== a.allTimePoints) return b.allTimePoints - a.allTimePoints;
      if (b.allTimeWins !== a.allTimeWins) return b.allTimeWins - a.allTimeWins;
      const sgA = a.allTimeGoalsFor - a.allTimeGoalsAgainst;
      const sgB = b.allTimeGoalsFor - b.allTimeGoalsAgainst;
      if (sgB !== sgA) return sgB - sgA;
      return a.clubName.localeCompare(b.clubName);
    });
  }, [globalLeagueMVP]);

  const myIdx = myTeam ? ranked.findIndex((t) => t.id === myTeam.id) : -1;
  const gapAbove = myIdx > 0 ? Math.max(0, ranked[myIdx - 1].allTimePoints - ranked[myIdx].allTimePoints) : null;

  const linha = (index: number) => {
    const team = ranked[index];
    const temporadas = team.allTimeSeasonsPlayed ?? 0;
    return (
      <LinhaRua
        key={team.id}
        pos={index + 1}
        tom={index === myIdx ? 'eu' : index === 0 ? 'lider' : 'normal'}
        nome={team.clubName}
        sub={L(`${team.allTimeWins} vitórias · ${temporadas} ${temporadas === 1 ? 'temporada' : 'temporadas'}`, `${team.allTimeWins} wins · ${temporadas} ${temporadas === 1 ? 'season' : 'seasons'}`)}
        valor={team.allTimePoints}
        onClick={() => navigate(`/match/global/club/${team.id}`)}
        ariaLabel={L(`Ver perfil de ${team.clubName}`, `View ${team.clubName} profile`)}
      />
    );
  };

  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo={L('Hall da Fama', 'Hall of Fame')}
        linha={
          ranked.length === 0 ? L('Ninguém na parede ainda.', 'Nobody on the wall yet.')
            : gapAbove != null ? L(`Faltam ${gapAbove} pontos para o ${myIdx}º.`, `${gapAbove} points to #${myIdx}.`)
              : L('Pontos de todas as temporadas.', 'Points from every season.')
        }
        arte="copa"
        foco="50% 30%"
        voltar="/match/global"
        aside={myIdx >= 0 ? <span className="bg-asfalto-27 px-3 py-2.5 font-impact text-[24px] leading-none text-rua">{L(`${myIdx + 1}º`, `#${myIdx + 1}`)}</span> : undefined}
      />
      {myTeam
        ? <BotaoRua to={`/match/global/club/${myTeam.id}`} className="min-h-[60px] w-full text-[24px]">{L('Ver meu clube', 'See my club')}</BotaoRua>
        : <BotaoRua to="/match/global" className="min-h-[60px] w-full text-[24px]">{L('Ver a liga', 'See league')}</BotaoRua>}
      {ranked.length > 0 && (
        <section aria-label={L('Classificação histórica', 'All-time standings')} className="flex min-w-0 flex-col gap-1.5">
          {ranked.slice(0, TOPO).map((_, i) => linha(i))}
          {myIdx >= TOPO && linha(myIdx)}
        </section>
      )}
      {ranked.length > TOPO && (
        <Dobra titulo={L('Lista completa', 'Full list')} valor={ranked.length}>{ranked.map((_, i) => linha(i))}</Dobra>
      )}
    </div>
  );
}
