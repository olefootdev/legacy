/**
 * /liga-global/registro — inscrever o clube na Liga Global.
 *
 * 31/12 (simplificação): arte, a força do seu time e UM botão. Os inscritos e a regra
 * abrem no toque. O mínimo de times pra começar NÃO aparece: quem manda nele é o
 * servidor (`global_league_state.min_teams_required`) e o app não o recebe — uma tela
 * dizia 32 (constante do modo local) e outra dizia 2.
 */

import { useMemo } from 'react';
import { useGameStore, useGameDispatch } from '@/game/store';
import { overallFromAttributes } from '@/entities/player';
import { BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { COLUNA_DA_LIGA, LinhaRua, RegrasRua } from '@/components/leagues/RuaTabela';
import { GLOBAL_LEAGUE_MVP_CONSTANTS } from '@/match/globalLeagueMVP';
import { L } from '@/i18n/L';

export default function GlobalLeagueRegistration() {
  const dispatch = useGameDispatch();

  const globalLeagueMVP = useGameStore((s) => s.globalLeagueMVP);
  const club = useGameStore((s) => s.club);
  const players = useGameStore((s) => s.players);
  const userSettings = useGameStore((s) => s.userSettings);

  /** Overall do XI (média dos 11 melhores). Usa `attrs` (campo correto do PlayerEntity). */
  const teamOverall = useMemo(() => {
    const ovrs = Object.values(players)
      .map((p) => overallFromAttributes(p.attrs, p.pos))
      .sort((a, b) => b - a)
      .slice(0, 11);
    if (!ovrs.length) return 0;
    return Math.round(ovrs.reduce((sum, o) => sum + o, 0) / ovrs.length);
  }, [players]);

  const squadSize = Object.keys(players).length;
  const managerId = userSettings.managerProfile?.email || 'guest';
  const isRegistered = Boolean(globalLeagueMVP?.teams.some((t) => t.managerId === managerId));
  const teamsCount = globalLeagueMVP?.teams.length ?? 0;
  const status = globalLeagueMVP?.status ?? 'waiting_teams';

  const sortedTeams = useMemo(
    () => [...(globalLeagueMVP?.teams ?? [])].sort((a, b) => b.overall - a.overall),
    [globalLeagueMVP?.teams],
  );

  const handleRegister = () => {
    if (!globalLeagueMVP) {
      dispatch({ type: 'INIT_GLOBAL_LEAGUE_MVP' });
    }
    dispatch({
      type: 'REGISTER_GLOBAL_TEAM',
      managerId,
      clubName: club.name,
      clubShort: club.shortName,
      overall: teamOverall,
    });
  };

  const canRegister = !isRegistered && squadSize > 0 && status === 'waiting_teams';

  const divisoes = GLOBAL_LEAGUE_MVP_CONSTANTS.DIVISIONS;

  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo={L('Liga Global', 'Global League')}
        linha={isRegistered ? L('Seu time está dentro.', 'Your team is in.') : status === 'waiting_teams' ? L('Seu time contra managers reais.', 'Your team against real managers.') : L('As inscrições fecharam.', 'Sign-ups are closed.')}
        arte="ligas"
        foco="82% 50%"
        voltar="/ligas"
      />

      <section aria-label={L('Seu time', 'Your team')} className="flex min-w-0 items-center justify-between gap-4 bg-concreto p-4">
        <span className="min-w-0 font-impact text-[clamp(28px,8.5vw,44px)] uppercase leading-none text-papel [overflow-wrap:anywhere]">{club.name}</span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-impact text-[clamp(44px,14vw,64px)] leading-none text-papel tabular-nums">{teamOverall || '—'}</span>
          <span className="text-[14px] leading-none text-suave">{L('força', 'strength')}</span>
        </span>
      </section>

      {canRegister ? (
        <BotaoRua onClick={handleRegister} className="min-h-[64px] w-full text-[26px]">{L('Entrar', 'Join')}</BotaoRua>
      ) : squadSize === 0 && !isRegistered ? (
        <BotaoRua to="/clube/elenco" className="min-h-[64px] w-full text-[26px]">{L('Montar elenco', 'Build squad')}</BotaoRua>
      ) : (
        <BotaoRua to="/match/global" className="min-h-[64px] w-full text-[26px]">{L('Ver a liga', 'See league')}</BotaoRua>
      )}

      <div className="flex min-w-0 flex-col">
        {teamsCount > 0 && (
          <Dobra titulo={L('Inscritos', 'Signed up')} valor={teamsCount}>
            {sortedTeams.map((team, index) => (
              <LinhaRua
                key={team.id}
                pos={index + 1}
                tom={team.managerId === managerId ? 'eu' : index === 0 ? 'lider' : 'normal'}
                nome={team.clubName}
                valor={team.overall}
              />
            ))}
          </Dobra>
        )}
        <Dobra titulo={L('Como funciona', 'How it works')}>
          <RegrasRua
            itens={[
              L('O servidor joga por você, com a escalação salva.', 'The server plays for you, with your saved lineup.'),
              L(`Os playoffs separam os times em ${divisoes} divisões.`, `The playoffs split teams into ${divisoes} divisions.`),
              L('No fim da temporada, 10% sobem e 10% caem.', 'At the end of the season, 10% go up and 10% go down.'),
            ]}
          />
        </Dobra>
      </div>
    </div>
  );
}
