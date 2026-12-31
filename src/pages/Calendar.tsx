import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useGameStore } from '@/game/store';
import { cn } from '@/lib/utils';
import { BotaoRua, Dobra, LinhaPorta, TopoPagina } from '@/components/ui';
import { COLUNA_DA_LIGA } from '@/components/leagues/RuaTabela';
import { PlacarRua } from '@/components/leagues/Convocacao';
import { Convocacao } from '@/components/ligaole/Convocacao';
import {
  fixtureKickoffMs,
  fixtureInvolvesUser,
  userTeamIdForLeague,
  type ScheduledLeagueFixture,
} from '@/match/leagueSchedule';
import { evaluateOfficialSquad } from '@/match/squadEligibility';
import { L, LOCALE } from '@/i18n/L';

function formatDayLabel(dateIso: string): string {
  try {
    const d = new Date(`${dateIso}T12:00:00`);
    return d.toLocaleDateString(LOCALE, {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return dateIso;
  }
}

function formatDayShort(dateIso: string): { weekday: string; day: string } {
  try {
    const d = new Date(`${dateIso}T12:00:00`);
    const weekday = d
      .toLocaleDateString(LOCALE, { weekday: 'short' })
      .replace('.', '')
      .slice(0, 3)
      .toUpperCase();
    const day = String(d.getDate()).padStart(2, '0');
    return { weekday, day };
  } catch {
    return { weekday: '—', day: '–' };
  }
}

function localDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysIso(iso: string, delta: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return localDateIso(d);
}

function formatCountdown(
  targetMs: number,
  nowMs: number,
): { label: string; urgent: boolean; live: boolean } {
  const diff = targetMs - nowMs;
  if (Math.abs(diff) < 60_000) return { label: L('agora', 'now'), urgent: true, live: true };
  if (diff < 0) {
    const mins = Math.round(-diff / 60_000);
    if (mins < 60) return { label: L(`começou há ${mins}min`, `started ${mins}min ago`), urgent: true, live: true };
    const h = Math.round(mins / 60);
    return { label: L(`há ${h}h`, `${h}h ago`), urgent: false, live: false };
  }
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return { label: L(`em ${mins}min`, `in ${mins}min`), urgent: true, live: false };
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    const m = mins - hours * 60;
    return { label: m > 0 ? L(`em ${hours}h ${m}min`, `in ${hours}h ${m}min`) : L(`em ${hours}h`, `in ${hours}h`), urgent: hours <= 2, live: false };
  }
  const days = Math.floor(hours / 24);
  const h2 = hours - days * 24;
  return { label: h2 > 0 ? L(`em ${days}d ${h2}h`, `in ${days}d ${h2}h`) : L(`em ${days}d`, `in ${days}d`), urgent: false, live: false };
}

function FixtureCard({ fx, mine }: { fx: ScheduledLeagueFixture; mine: boolean }) {
  const hasScore =
    fx.status !== 'scheduled' && fx.scoreHome !== undefined && fx.scoreAway !== undefined;
  return (
    <div className={cn('flex min-w-0 items-center gap-3 bg-concreto px-4 py-3', mine && 'border-l-[5px] border-rua')}>
      <span className="min-w-0 grow font-impact text-[19px] uppercase leading-[1.15] text-papel [overflow-wrap:anywhere]">
        {fx.homeName} <span className="font-voz normal-case text-suave">x</span> {fx.awayName}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {hasScore
          ? <PlacarRua golsCasa={fx.scoreHome!} golsFora={fx.scoreAway!} tamanho="pequeno" />
          : <span className="font-impact text-[24px] leading-none tabular-nums text-papel">{fx.kickoffHHmm}</span>}
        {fx.status === 'walkover' && <span className="text-[14px] leading-none text-suave">WO</span>}
      </span>
      {mine && fx.status === 'scheduled' && (
        <BotaoRua to="/match/quick" variante="contorno" className="min-h-[48px] shrink-0 px-4 text-[18px]">{L('Jogar', 'Play')}</BotaoRua>
      )}
    </div>
  );
}

export function Calendar() {
  const adminLeagues = useGameStore((s) => s.adminLeagues);
  const adminPrimaryLeagueId = useGameStore((s) => s.adminPrimaryLeagueId);
  const leagueSchedule = useGameStore((s) => s.leagueSchedule);
  const club = useGameStore((s) => s.club);
  const lineup = useGameStore((s) => s.lineup);
  const players = useGameStore((s) => s.players);

  const league = adminLeagues.find((l) => l.id === adminPrimaryLeagueId);
  const bucket = league ? leagueSchedule.byLeagueId[league.id] : undefined;
  const userTeamId = league ? userTeamIdForLeague(league, club) : undefined;
  const squad = evaluateOfficialSquad(lineup, players);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const todayIso = useMemo(() => localDateIso(new Date()), []);
  const [dayIso, setDayIso] = useState(() => todayIso);

  const fixturesOnDay = useMemo(() => {
    if (!bucket?.fixtures.length) return [];
    return [...bucket.fixtures]
      .filter((f) => f.dateIso === dayIso)
      .sort((a, b) => fixtureKickoffMs(a) - fixtureKickoffMs(b));
  }, [bucket?.fixtures, dayIso]);

  const myFixturesOnDay = useMemo(
    () => fixturesOnDay.filter((f) => fixtureInvolvesUser(f, userTeamId)),
    [fixturesOnDay, userTeamId],
  );
  const otherFixturesOnDay = useMemo(
    () => fixturesOnDay.filter((f) => !fixtureInvolvesUser(f, userTeamId)),
    [fixturesOnDay, userTeamId],
  );

  const nextUser = useMemo(() => {
    if (!bucket?.fixtures?.length) return undefined;
    return [...bucket.fixtures]
      .filter((f) => f.status === 'scheduled' && fixtureInvolvesUser(f, userTeamId))
      .sort((a, b) => fixtureKickoffMs(a) - fixtureKickoffMs(b))
      .find((f) => fixtureKickoffMs(f) > nowMs - 15 * 60_000);
  }, [bucket?.fixtures, userTeamId, nowMs]);

  const weekDays = useMemo(() => {
    const out: Array<{ iso: string; userMatchCount: number; anyMatchCount: number }> = [];
    for (let i = 0; i < 7; i++) {
      const iso = addDaysIso(todayIso, i);
      const dayFx = bucket?.fixtures.filter((f) => f.dateIso === iso) ?? [];
      out.push({
        iso,
        userMatchCount: dayFx.filter((f) => fixtureInvolvesUser(f, userTeamId)).length,
        anyMatchCount: dayFx.length,
      });
    }
    return out;
  }, [todayIso, bucket?.fixtures, userTeamId]);

  const nextUserKickoffMs = nextUser ? fixtureKickoffMs(nextUser) : null;
  const countdown = nextUserKickoffMs ? formatCountdown(nextUserKickoffMs, nowMs) : null;
  const canPlayNow =
    nextUser &&
    countdown &&
    (countdown.live || (nextUserKickoffMs! - nowMs) <= 2 * 60 * 60_000);

  const myOpponent = useMemo(() => {
    if (!nextUser || !userTeamId) return null;
    const isHome = nextUser.homeTeamId === userTeamId;
    return isHome
      ? { isHome: true, opponent: nextUser.awayName }
      : { isHome: false, opponent: nextUser.homeName };
  }, [nextUser, userTeamId]);

  const myName = nextUser && myOpponent ? (myOpponent.isHome ? nextUser.homeName : nextUser.awayName) : club.name;

  const quando = nextUser && countdown ? `${formatDayLabel(nextUser.dateIso)}, ${nextUser.kickoffHHmm} · ${countdown.label}` : null;
  const setaDoDia = 'grid h-12 w-12 shrink-0 place-items-center border-2 border-linha text-papel hover:border-papel';

  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo={L('Calendário', 'Calendar')}
        linha={!squad.ok ? L('Faltam titulares ou reservas.', 'You need more starters or subs.') : quando ?? L('Nenhum jogo de liga marcado.', 'No league match scheduled.')}
        arte={squad.ok ? 'estadio' : 'elenco'}
        foco={squad.ok ? '50% 50%' : '38% 50%'}
        voltar="/ligas"
      />

      {nextUser && myOpponent && (
        <Convocacao
          ariaLabel={L(`Próximo jogo: ${myName} contra ${myOpponent.opponent}`, `Next match: ${myName} vs ${myOpponent.opponent}`)}
          home={myOpponent.isHome ? myName : myOpponent.opponent}
          away={myOpponent.isHome ? myOpponent.opponent : myName}
          foraDeCasa={!myOpponent.isHome}
        />
      )}
      {!squad.ok ? (
        <>
          <BotaoRua to="/clube/elenco" className="min-h-[60px] w-full text-[24px]">{L('Ajustar time', 'Fix team')}</BotaoRua>
          <BotaoRua to="/mercado/transfer" variante="contorno" className="w-full">{L('Mercado', 'Market')}</BotaoRua>
          {/* O WO só pesa em jogo de liga marcado. */}
          <p className="border-l-[5px] border-baixa bg-concreto px-4 py-3 text-[16px] leading-snug text-papel">
            {L('Sem 11 titulares e 5 reservas, você perde por WO.', 'Without 11 starters and 5 subs, you lose by walkover.')}
          </p>
        </>
      ) : nextUser && !canPlayNow ? (
        <>
          <BotaoRua to="/clube/elenco" className="min-h-[60px] w-full text-[24px]">{L('Escalar time', 'Set lineup')}</BotaoRua>
          <BotaoRua to="/clube/treino" variante="contorno" className="w-full">{L('Treinar', 'Train')}</BotaoRua>
        </>
      ) : (
        <BotaoRua to="/match/quick" className="min-h-[60px] w-full text-[24px]">{L('Jogar', 'Play')}</BotaoRua>
      )}

      {/* ── A semana ─────────────────────────────────────────────── */}
      {bucket?.fixtures.length ? (
        <>
          <div aria-label={L('Semana', 'Week')} className="grid min-w-0 grid-cols-7 gap-1">
            {weekDays.map((d) => {
              const short = formatDayShort(d.iso);
              const isSelected = d.iso === dayIso;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setDayIso(d.iso)}
                  aria-pressed={isSelected}
                  className={cn('flex min-w-0 flex-col items-center gap-1 py-2.5', isSelected ? 'bg-papel text-asfalto-27' : 'bg-concreto text-papel hover:bg-linha')}
                >
                  <span className="text-[14px] leading-none">{d.iso === todayIso ? L('Hoje', 'Now') : short.weekday.toLowerCase()}</span>
                  <span className="font-impact text-[26px] leading-none tabular-nums">{short.day}</span>
                  <span className={cn('h-2 w-2', d.userMatchCount > 0 ? 'bg-ouro-27' : d.anyMatchCount > 0 ? 'bg-fio' : 'bg-transparent')} />
                </button>
              );
            })}
          </div>

          <section className="flex min-w-0 flex-col gap-1.5">
            <div className="flex min-w-0 items-center justify-between gap-2 pb-1">
              <button type="button" onClick={() => setDayIso((d) => addDaysIso(d, -1))} className={setaDoDia} aria-label={L('Dia anterior', 'Previous day')}>
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button type="button" onClick={() => setDayIso(todayIso)} aria-label={L('Voltar para hoje', 'Back to today')} className="min-h-[48px] min-w-0 font-impact text-[21px] uppercase leading-tight text-papel">
                {formatDayLabel(dayIso)}
              </button>
              <button type="button" onClick={() => setDayIso((d) => addDaysIso(d, 1))} className={setaDoDia} aria-label={L('Dia seguinte', 'Next day')}>
                <ChevronRight className="h-6 w-6" />
              </button>
            </div>
            {fixturesOnDay.length === 0 && <p className="py-4 text-center text-[16px] text-suave">{L('Sem jogos neste dia.', 'No matches this day.')}</p>}
            {myFixturesOnDay.map((fx) => <FixtureCard key={fx.id} fx={fx} mine />)}
            {otherFixturesOnDay.length > 0 && (
              <Dobra key={dayIso} titulo={L('Outros jogos', 'Other matches')} valor={otherFixturesOnDay.length} aberta={myFixturesOnDay.length === 0}>
                {otherFixturesOnDay.map((fx) => <FixtureCard key={fx.id} fx={fx} mine={false} />)}
              </Dobra>
            )}
          </section>
        </>
      ) : null}

      <LinhaPorta titulo={league ? league.name : L('Ver as ligas', 'See leagues')} to={league ? '/competicao/ligas' : '/ligas'} />
    </div>
  );
}
