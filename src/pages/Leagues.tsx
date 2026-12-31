/**
 * /competicao/ligas — a Liga Global, a Fast Liga e as ligas regionais.
 *
 * 31/12 (simplificação): arte, UM botão, e as tabelas atrás de um toque. A aba da
 * Classic só existe pra quem já pontuou nela; sem liga regional, a seção some.
 */
import { Shield } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGameStore } from '@/game/store';
import { useMemo, useState } from 'react';
import { matchdayHomeCrestUrl } from '@/settings/matchdayCrest';
import type { AdminLeagueConfig, KnockoutRound, LeagueScope } from '@/match/adminLeagues';
import { LocalLeagueSection } from '@/components/leagues/LocalLeagueSection';
import { BotaoRua, Dobra, LinhaPorta, SecaoRua, TopoPagina } from '@/components/ui';
import { AbasRua, COLUNA_DA_LIGA, FormaRua, LinhaRua, NumeroRua } from '@/components/leagues/RuaTabela';
import { L, emIngles } from '@/i18n/L';
import {
  goalDiff,
  isLeagueVisibleInPlayerApp,
  LEAGUE_FORMAT_LABELS,
  positionOfClub,
  rowMatchingClub,
  sortStandings,
  standingsRowsForDisplay,
} from '@/match/adminLeagues';
import type { LeagueSeasonState } from '@/match/leagueSeason';

function formatDatePt(iso: string): string {
  if (!iso) return '—';
  const p = iso.split('-');
  if (p.length !== 3) return iso;
  const [, m, d] = p;
  return emIngles() ? `${m}/${d}` : `${d}/${m}`;
}

function displayStandingsForLeague(
  league: AdminLeagueConfig,
  clubName: string,
  clubShort: string,
  leagueSeason: LeagueSeasonState,
  globalForm: import('@/entities/types').FormLetter[],
): {
  sorted: ReturnType<typeof sortStandings>;
  userPosition: number;
  userForm: import('@/entities/types').FormLetter[];
} {
  const sorted = standingsRowsForDisplay(league, clubName, clubShort, leagueSeason);
  const userPosition = positionOfClub(sorted, clubName, clubShort);
  const userForm = league.syncStatsFromSeason ? globalForm.slice(0, 5) : league.form;
  return { sorted, userPosition, userForm };
}

function KnockoutBracketSection({ rounds }: { rounds: KnockoutRound[] | undefined }) {
  if (!rounds?.length) {
    return (
      <p className="text-[16px] text-suave">
        {L('A chave ainda não saiu.', 'The bracket is not out yet.')}
      </p>
    );
  }
  return (
    <div className="ole-scroll-x flex w-full max-w-full min-w-0 gap-4 pb-2 md:gap-6">
      {rounds.map((round) => (
        <div key={round.name} className="min-w-[200px] shrink-0 space-y-2 md:min-w-[220px] md:space-y-2.5">
          <h4 className="text-[16px] text-suave">{round.name}</h4>
          {round.pairs.map((p, i) => (
            <div key={i} className="flex flex-col bg-concreto px-3 py-2.5 md:px-4">
              <span className="truncate font-impact text-[17px] uppercase leading-tight text-papel">{p.homeName}</span>
              <span aria-hidden className="py-0.5 font-voz text-[18px] leading-none text-mudo">x</span>
              <span className="truncate font-impact text-[17px] uppercase leading-tight text-papel">{p.awayName}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function StandingsBlock({
  sorted,
  clubName,
  clubShort,
}: {
  sorted: ReturnType<typeof sortStandings>;
  clubName: string;
  clubShort: string;
}) {
  const supporterCrestUrl = useGameStore((s) => matchdayHomeCrestUrl(s.userSettings));

  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5" role="table" aria-label={L('Classificação', 'Standings')}>
      {sorted.map((row, idx) => {
        const isOle =
          row.name === clubShort ||
          row.name === clubName ||
          row.name.toUpperCase().includes(clubShort.toUpperCase());
        const sg = goalDiff(row);
        const sgLabel = sg >= 0 ? `+${sg}` : String(sg);
        const rank = idx + 1;
        return (
          <LinhaRua
            key={row.teamId}
            pos={rank}
            tom={isOle ? 'eu' : rank === 1 ? 'lider' : 'normal'}
            nome={row.name}
            sub={L(`${row.played} ${row.played === 1 ? 'jogo' : 'jogos'} · saldo ${sgLabel}`, `${row.played} played · GD ${sgLabel}`)}
            valor={row.points}
            avatar={
              isOle && supporterCrestUrl ? (
                <img src={supporterCrestUrl} alt="" className="h-7 w-7 shrink-0 object-contain" />
              ) : (
                <Shield aria-hidden className={cn('h-4 w-4 shrink-0', isOle ? 'text-asfalto-27' : rank === 1 ? 'text-ouro-27' : 'text-fio')} />
              )
            }
          />
        );
      })}
    </div>
  );
}

const PLAYER_SCOPE_TABS: { id: Exclude<LeagueScope, 'world'>; label: string }[] = [
  { id: 'national', label: L('Nacionais', 'National') },
  { id: 'state', label: L('Estaduais', 'State') },
];

type PrimaryLeagueTab = 'global' | 'classic' | 'fast';

const TITULO: Record<PrimaryLeagueTab, { titulo: string; linha: string }> = {
  global: { titulo: L('Liga Global', 'Global League'), linha: L('Seu time contra managers reais.', 'Your team against real managers.') },
  classic: { titulo: L('Liga Classic', 'Classic League'), linha: L('Os pontos que você já fez.', 'The points you already earned.') },
  fast: { titulo: L('Fast Liga', 'Fast League'), linha: L('Quem joga mais, sobe mais.', 'Play more, climb more.') },
};

export function Leagues() {
  const club = useGameStore((s) => s.club);
  const leagueSeason = useGameStore((s) => s.leagueSeason);
  const form = useGameStore((s) => s.form);
  const adminLeagues = useGameStore((s) => s.adminLeagues);
  const adminPrimaryLeagueId = useGameStore((s) => s.adminPrimaryLeagueId);
  const jogouClassic = useGameStore((s) => (s.localLeagues?.classic?.played ?? 0) > 0);
  /** Sprint B-4: Liga Global MVP (OLEFOOT LIGA) — sempre visível, com ou sem inscritos. */
  const globalLeagueMVP = useGameStore((s) => s.globalLeagueMVP);

  /** Sprint B-4: filtra a liga-exemplo Brasileirão (já persistida em saves antigos). */
  const playerLeagues = useMemo(
    () =>
      adminLeagues
        .filter(isLeagueVisibleInPlayerApp)
        .filter((l) => !l.id.startsWith('seed-brasileirao-')),
    [adminLeagues],
  );

  const [scopeTab, setScopeTab] = useState<Exclude<LeagueScope, 'world'>>('national');
  const [primaryTab, setPrimaryTab] = useState<PrimaryLeagueTab>('global');

  const escopos = PLAYER_SCOPE_TABS.filter((t) => playerLeagues.some((l) => l.scope === t.id));
  const escopo = escopos.some((t) => t.id === scopeTab) ? scopeTab : escopos[0]?.id;
  const orderedLeagues = useMemo(() => {
    const inTab = playerLeagues.filter((l) => l.scope === escopo);
    const primary = inTab.find((l) => l.id === adminPrimaryLeagueId);
    const rest = inTab.filter((l) => l.id !== adminPrimaryLeagueId);
    return primary ? [primary, ...rest] : inTab;
  }, [playerLeagues, adminPrimaryLeagueId, escopo]);

  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina titulo={TITULO[primaryTab].titulo} linha={TITULO[primaryTab].linha} arte={primaryTab === 'fast' ? 'partida' : 'ligas'} foco={primaryTab === 'fast' ? '40% 40%' : '82% 50%'} voltar="/ligas" />
      <AbasRua
        ariaLabel={L('Ligas', 'Leagues')}
        ativa={primaryTab}
        onChange={setPrimaryTab}
        abas={([...(['global', 'fast'] as const), ...(jogouClassic ? (['classic'] as const) : [])]).map((id) => ({ id, label: TITULO[id].titulo }))}
      />

      {primaryTab === 'global'
        ? <OlefootLigaSection teams={globalLeagueMVP?.teams ?? []} status={globalLeagueMVP?.status ?? 'waiting_teams'} />
        : <LocalLeagueSection key={primaryTab} league={primaryTab} />}

      {/* Ligas regionais (nacionais / estaduais): só quando existem no save. */}
      {orderedLeagues.length > 0 && escopo && (
        <section className="flex min-w-0 flex-col gap-3 pt-4">
          <SecaoRua label={L('Ligas regionais', 'Regional leagues')} />
          {escopos.length > 1 && <AbasRua ariaLabel={L('Escopo', 'Scope')} ativa={escopo} onChange={setScopeTab} abas={escopos} />}
          <div className="flex min-w-0 flex-col">
            {orderedLeagues.map((lg, i) => {
              const { sorted, userPosition, userForm } = displayStandingsForLeague(lg, club.name, club.shortName, leagueSeason, form);
              const showTable = lg.format === 'round_robin' || lg.format === 'hybrid';
              const showBracket = lg.format === 'knockout' || lg.format === 'hybrid';
              const myRow = rowMatchingClub(sorted, club.name, club.shortName);
              const datas = [
                lg.startDate || lg.endDate ? L(`De ${formatDatePt(lg.startDate)} a ${formatDatePt(lg.endDate)}`, `${formatDatePt(lg.startDate)} to ${formatDatePt(lg.endDate)}`) : null,
                lg.format === 'hybrid' && lg.hybridQualificationEndDate ? L(`Classificação até ${formatDatePt(lg.hybridQualificationEndDate)}`, `Qualifying until ${formatDatePt(lg.hybridQualificationEndDate)}`) : null,
                showBracket && lg.knockoutStartDate ? L(`Mata-mata em ${formatDatePt(lg.knockoutStartDate)}`, `Knockout on ${formatDatePt(lg.knockoutStartDate)}`) : null,
                showBracket && lg.knockoutBracketSize ? L(`Chave de ${lg.knockoutBracketSize}`, `Bracket of ${lg.knockoutBracketSize}`) : null,
              ].filter(Boolean);
              return (
                <Dobra key={lg.id} titulo={lg.name} valor={L(`${userPosition}º`, `#${userPosition}`)} aberta={i === 0 && lg.id === adminPrimaryLeagueId}>
                  <p className="text-[16px] text-suave">{[LEAGUE_FORMAT_LABELS[lg.format], lg.division].filter(Boolean).join(' · ')}</p>
                  {lg.prizeSummary ? <p className="border-l-[5px] border-ouro-27 bg-concreto px-4 py-3 text-[16px] leading-snug text-papel [overflow-wrap:anywhere]">{lg.prizeSummary}</p> : null}
                  <div className="grid grid-cols-2 gap-1.5">
                    <NumeroRua rotulo={L('pontos', 'points')} valor={myRow?.points ?? '—'} />
                    <NumeroRua rotulo={L('jogos', 'played')} valor={myRow?.played ?? '—'} />
                  </div>
                  {userForm.length > 0 && <FormaRua form={userForm} />}
                  {showTable && <StandingsBlock sorted={sorted} clubName={club.name} clubShort={club.shortName} />}
                  {showBracket && <KnockoutBracketSection rounds={lg.knockoutRounds} />}
                  {datas.length > 0 && <p className="text-[15px] leading-relaxed text-suave">{datas.join(' · ')}</p>}
                </Dobra>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * A Liga Global nesta tela: o botão certo pra fase e os inscritos por força.
 * O mínimo de times pra começar é do servidor e não chega ao app: não aparece.
 */
function OlefootLigaSection({ teams, status }: {
  teams: import('@/match/globalLeagueMVP').GlobalTeam[];
  status: import('@/match/globalLeagueMVP').GlobalLeagueStatus;
}) {
  const sortedTeams = useMemo(() => [...teams].sort((a, b) => b.overall - a.overall), [teams]);
  const acao =
    status === 'waiting_teams'
      ? { to: '/liga-global/registro', label: L('Entrar', 'Join') }
      : status === 'playoffs'
        ? { to: '/liga-global/playoffs', label: L('Ver playoffs', 'See playoffs') }
        : { to: '/match/global', label: status === 'active' ? L('Ver tabela', 'See table') : L('Ver campeão', 'See champion') };

  return (
    <>
      <BotaoRua to={acao.to} className="min-h-[60px] w-full text-[24px]">{acao.label}</BotaoRua>
      <div className="flex min-w-0 flex-col">
        <LinhaPorta titulo={L('Coroa do Dia', 'Crown of the Day')} to="/liga-global/hoje" />
        <LinhaPorta titulo={L('Rodadas passadas', 'Past rounds')} to="/match/global/history" />
        {teams.length > 0 && (
          <Dobra titulo={L('Inscritos', 'Signed up')} valor={teams.length}>
            {sortedTeams.map((team, index) => (
              <LinhaRua key={team.id} pos={index + 1} tom={index === 0 ? 'lider' : 'normal'} nome={team.clubName} valor={team.overall} />
            ))}
          </Dobra>
        )}
      </div>
    </>
  );
}
