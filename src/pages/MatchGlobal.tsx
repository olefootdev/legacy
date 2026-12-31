/**
 * Match Global — a Liga Global: o servidor joga as rodadas com a escalação salva.
 *
 * 31/12 (simplificação): arte, onde você está, UM botão (escalar) e a tabela da
 * sua divisão. Rodada inteira, horários, coroas e regra abrem no toque.
 *
 * As divisões saem de `GLOBAL_LEAGUE_MVP_CONSTANTS.DIVISIONS` (hoje 4): a tela tinha
 * 3 cravado e a Várzea, onde todo clube novo entra, não aparecia.
 */

import { L, LOCALE } from '@/i18n/L';
import { useState, useMemo, useEffect, Fragment } from 'react';
import { useGameStore } from '@/game/store';
import { ArrowUp, ArrowDown } from 'lucide-react';
import type { GlobalFixture } from '@/match/globalMatch';
import { GLOBAL_LEAGUE_MVP_CONSTANTS, globalDivisionName } from '@/match/globalLeagueMVP';
import type { GlobalTeam, PlayoffRound } from '@/match/globalLeagueMVP';
import { SCHEDULER_CONFIG } from '@/match/globalRoundScheduler';
import { DailyCycleHero } from '@/components/matchglobal/DailyCycleHero';
import { CrownsGallery } from '@/components/matchglobal/CrownsGallery';
import { CoronationModal } from '@/components/matchglobal/CoronationModal';
import { useCoronationListener } from '@/hooks/useCoronationListener';
import { BarraSegmentos, BotaoRua, Dobra, LinhaPorta, MarcaRua, TopoPagina } from '@/components/ui';
import { AbasRua, COLUNA_DA_LIGA, LinhaRua, NumeroRua, RegrasRua, ZonaRua } from '@/components/leagues/RuaTabela';
import { cn } from '@/lib/utils';

const DIVISOES = Array.from({ length: GLOBAL_LEAGUE_MVP_CONSTANTS.DIVISIONS }, (_, i) => i + 1);
/** Quantas linhas da tabela aparecem sem tocar (mais a sua). */
const CAP = 10;

// ─── Slot helpers (cliente — espelho da Edge Function) ──────────────────────
function nextSlotKickoffMs(nowMs: number, slots: string[], slotDurationMin: number): number | null {
  if (!slots || slots.length === 0) return null;
  const durationMs = slotDurationMin * 60_000;
  for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
    const day = new Date(nowMs);
    day.setUTCDate(day.getUTCDate() + dayOffset);
    day.setUTCHours(0, 0, 0, 0);
    const sortedSlots = [...slots].sort();
    for (const slot of sortedSlots) {
      const [h, m] = slot.split(':').map(Number);
      const slotStart = new Date(day);
      slotStart.setUTCHours(h, m, 0, 0);
      const start = slotStart.getTime();
      const end = start + durationMs;
      if (nowMs >= end) continue;
      return Math.max(nowMs, start);
    }
  }
  return null;
}

function isInSlot(nowMs: number, slots: string[], slotDurationMin: number): { active: boolean; slotName: string | null; endMs: number | null } {
  const durationMs = slotDurationMin * 60_000;
  for (const slot of slots ?? []) {
    const [h, m] = slot.split(':').map(Number);
    const day = new Date(nowMs);
    day.setUTCHours(h, m, 0, 0);
    const start = day.getTime();
    const end = start + durationMs;
    if (nowMs >= start && nowMs < end) {
      return { active: true, slotName: slot, endMs: end };
    }
  }
  return { active: false, slotName: null, endMs: null };
}

function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}min`;
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Uma linha com nome e número grande: contagem, minuto, prazo. */
function Contagem({ rotulo, valor, aoVivo }: { rotulo: string; valor: string; aoVivo?: boolean }) {
  return (
    <div className={cn('flex min-h-[64px] min-w-0 items-center justify-between gap-3 bg-concreto px-4 py-2.5', aoVivo && 'border-l-[5px] border-rua')}>
      <span className="font-impact text-[20px] uppercase leading-tight text-papel">{rotulo}</span>
      <span className="shrink-0 font-impact text-[clamp(30px,9vw,44px)] leading-none text-papel tabular-nums">{valor}</span>
    </div>
  );
}

const SLOTS_PADRAO = ['05:30', '11:00', '15:00', '19:00', '21:30'];

/** A próxima janela de jogos. Os horários do servidor são UTC; aqui saem na hora do aparelho. */
function useJanela(slots?: string[], slotDurationMin?: number) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const lista = slots ?? SLOTS_PADRAO;
  const duracao = slotDurationMin ?? 30;
  return { agora, lista, atual: isInSlot(agora, lista, duracao), proximaMs: nextSlotKickoffMs(agora, lista, duracao) };
}

function ProximaJanela({ slots, slotDurationMin }: { slots?: string[]; slotDurationMin?: number }) {
  const { agora, atual, proximaMs } = useJanela(slots, slotDurationMin);
  if (atual.active) return <Contagem aoVivo rotulo={L('Jogando agora', 'Playing now')} valor={formatCountdown((atual.endMs ?? agora) - agora)} />;
  if (proximaMs == null) return null;
  return <Contagem rotulo={L('Próximos jogos', 'Next matches')} valor={formatCountdown(proximaMs - agora)} />;
}

function Horarios({ slots, slotDurationMin, terminaMs }: { slots?: string[]; slotDurationMin?: number; terminaMs?: number }) {
  const { agora, lista, atual } = useJanela(slots, slotDurationMin);
  return (
    <Dobra titulo={L('Horários', 'Match times')}>
      <div className="flex flex-wrap gap-2">
        {lista.map((s) => {
          const [h, m] = s.split(':').map(Number);
          const d = new Date(agora);
          d.setUTCHours(h, m, 0, 0);
          return (
            <span key={s} className={cn('px-3 py-2.5 font-impact text-[20px] leading-none tabular-nums', atual.slotName === s ? 'bg-papel text-asfalto-27' : 'bg-concreto text-papel')}>
              {d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}
            </span>
          );
        })}
      </div>
      {terminaMs != null && terminaMs > agora && (
        <p className="px-1 text-[16px] text-papel">{L(`A competição termina em ${Math.ceil((terminaMs - agora) / 86_400_000)} dias.`, `The competition ends in ${Math.ceil((terminaMs - agora) / 86_400_000)} days.`)}</p>
      )}
    </Dobra>
  );
}

// O servidor gera playoffs/rodadas. A tela é uma vitrine do estado real,
// hidratado via Realtime.

function FixtureCard({ fixture, meu }: { fixture: GlobalFixture; meu?: boolean }) {
  const lastEvent = fixture.events[fixture.events.length - 1];
  const isLive = fixture.currentMinute > 0 && fixture.currentMinute < 90;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5 bg-concreto px-3 py-3', (meu || isLive) && 'border-l-[5px] border-rua')}>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <span className="truncate text-right font-impact text-[18px] uppercase leading-tight text-papel" title={fixture.homeTeamName}>{fixture.homeTeamName}</span>
        <span className="flex flex-col items-center gap-0.5">
          <span className="font-spray text-[28px] font-black leading-none tabular-nums text-papel">{fixture.scoreHome}×{fixture.scoreAway}</span>
          {isLive && <span className="text-[14px] leading-none text-rua">{fixture.currentMinute}'</span>}
        </span>
        <span className="truncate font-impact text-[18px] uppercase leading-tight text-papel" title={fixture.awayTeamName}>{fixture.awayTeamName}</span>
      </div>
      {isLive && lastEvent && <p className="text-center text-[14px] leading-snug text-suave">{lastEvent.minute}' {lastEvent.text}</p>}
    </div>
  );
}

function DivisionStandings({ division, teams, myTeamId, defaultOpen = true }: { division: number; teams: GlobalTeam[]; myTeamId?: string | null; defaultOpen?: boolean }) {
  // ORDENA pela classificação real antes de renderizar — sem isso, o index do
  // map é a ordem de inserção e os destaques (líder/promo/rele) ficam errados.
  const sortedTeams = useMemo(() => [...teams].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.clubName.localeCompare(b.clubName);
  }), [teams]);
  const promotionCount = Math.ceil(sortedTeams.length * 0.1);
  const relegationCount = Math.ceil(sortedTeams.length * 0.1);
  const ultima = GLOBAL_LEAGUE_MVP_CONSTANTS.DIVISIONS;
  const [showFull, setShowFull] = useState(false);
  const myIdx = myTeamId ? sortedTeams.findIndex((t) => t.id === myTeamId) : -1;
  const windowed = !showFull && sortedTeams.length > CAP;

  return (
    <Dobra titulo={L(`${division}ª ${globalDivisionName(division)}`, `D${division} ${globalDivisionName(division)}`)} valor={teams.length} aberta={defaultOpen}>
      <div className="flex min-w-0 flex-col gap-1.5">
        {sortedTeams.map((team, index) => {
          // Janela: esconde o miolo quando a tabela é gigante, mantendo topo + meu time.
          if (windowed && index >= CAP && index !== myIdx) return null;
          const isMe = index === myIdx;
          const positionChange = team.previousPosition ? team.previousPosition - (team.position || 0) : 0;
          // Linha de corte: DEPOIS da zona de acesso e ANTES da de rebaixamento.
          const showPromoCut = division > 1 && index === promotionCount - 1 && sortedTeams.length > promotionCount;
          const showReleCut = division < ultima && index === sortedTeams.length - relegationCount - 1 && sortedTeams.length > relegationCount;
          return (
            <Fragment key={team.id}>
              <LinhaRua
                id={isMe ? 'my-global-team' : undefined}
                pos={team.position ?? index + 1}
                tom={isMe ? 'eu' : index === 0 ? 'lider' : 'normal'}
                nome={team.clubName}
                sub={L(`${team.matchesPlayed} ${team.matchesPlayed === 1 ? 'jogo' : 'jogos'} · ${team.wins} vitórias`, `${team.matchesPlayed} played · ${team.wins} wins`)}
                chip={
                  positionChange > 0 ? (
                    <ArrowUp aria-label={L('Subiu', 'Up')} className={cn('h-5 w-5 shrink-0', isMe ? 'text-asfalto-27' : 'text-alta')} strokeWidth={3} />
                  ) : positionChange < 0 ? (
                    <ArrowDown aria-label={L('Caiu', 'Down')} className={cn('h-5 w-5 shrink-0', isMe ? 'text-asfalto-27' : 'text-baixa')} strokeWidth={3} />
                  ) : null
                }
                valor={team.points}
              />
              {showPromoCut && <ZonaRua label={L('Sobem', 'Go up')} />}
              {showReleCut && <ZonaRua label={L('Caem', 'Go down')} tom="fio" />}
            </Fragment>
          );
        })}
      </div>
      {sortedTeams.length > CAP && (
        <BotaoRua variante="contorno" onClick={() => setShowFull((v) => !v)} className="w-full">
          {showFull ? L('Recolher', 'Collapse') : L('Ver todos', 'See all')}
        </BotaoRua>
      )}
    </Dobra>
  );
}

function PlayoffRoundStatusBar({ round }: { round: PlayoffRound | undefined }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  if (!round) return null;
  if (round.status === 'live') return <Contagem aoVivo rotulo={L('Ao vivo', 'Live')} valor={`${round.fixtures[0]?.currentMinute ?? 0}'`} />;
  const alvo = round.status === 'finished'
    ? (round.finishedAtMs ?? nowMs) + SCHEDULER_CONFIG.ROUND_INTERVAL_MS
    : round.scheduledKickoffMs;
  return <Contagem rotulo={L('Próxima rodada', 'Next round')} valor={formatCountdown(alvo - nowMs)} />;
}

/**
 * Onde cada um terminaria se os playoffs acabassem agora: uma Dobra por divisão,
 * a sua aberta. Mesma fatia de `distributeIntoDivisions`.
 */
function ProjectedDivisions({ teams, myTeamId }: { teams: GlobalTeam[]; myTeamId: string | null }) {
  const sorted = [...teams].sort((a, b) => {
    if (b.playoffPoints !== a.playoffPoints) return b.playoffPoints - a.playoffPoints;
    const sgA = a.playoffGoalsFor - a.playoffGoalsAgainst;
    const sgB = b.playoffGoalsFor - b.playoffGoalsAgainst;
    if (sgB !== sgA) return sgB - sgA;
    return b.playoffGoalsFor - a.playoffGoalsFor;
  });
  const porDivisao = Math.max(1, Math.ceil(teams.length / DIVISOES.length));
  const meu = sorted.findIndex((t) => t.id === myTeamId);
  const minha = meu >= 0 ? Math.floor(meu / porDivisao) + 1 : 1;
  return (
    <>
      {DIVISOES.map((division) => {
        const lista = sorted.slice((division - 1) * porDivisao, division * porDivisao);
        if (lista.length === 0) return null;
        return (
          <Dobra key={division} titulo={L(`${division}ª ${globalDivisionName(division)}`, `D${division} ${globalDivisionName(division)}`)} valor={lista.length} aberta={division === minha}>
            <div className="flex min-w-0 flex-col gap-1.5">
              {lista.map((team, index) => (index >= 5 && team.id !== myTeamId ? null : (
                <LinhaRua
                  key={team.id}
                  pos={index + 1}
                  tom={team.id === myTeamId ? 'eu' : index === 0 ? 'lider' : 'normal'}
                  nome={team.clubName}
                  sub={L(`${team.playoffMatchesPlayed} jogos · ${team.playoffWins} vitórias`, `${team.playoffMatchesPlayed} played · ${team.playoffWins} wins`)}
                  valor={team.playoffPoints}
                />
              )))}
            </div>
          </Dobra>
        );
      })}
    </>
  );
}

function ComoFunciona() {
  return (
    <Dobra titulo={L('Como funciona', 'How it works')}>
      <RegrasRua
        itens={[
          L('O servidor joga por você, com a escalação salva.', 'The server plays for you, with your saved lineup.'),
          L(`São ${DIVISOES.length} divisões. Clube novo começa na divisão ${globalDivisionName(DIVISOES.length)}.`, `There are ${DIVISOES.length} divisions. New clubs start in the ${globalDivisionName(DIVISOES.length)} division.`),
          L('No fim da temporada, 10% sobem e 10% caem.', 'At the end of the season, 10% go up and 10% go down.'),
        ]}
      />
    </Dobra>
  );
}

/** As portas do rodapé, iguais em todas as fases. */
function Portas() {
  return (
    <>
      <LinhaPorta titulo={L('Rodadas passadas', 'Past rounds')} to="/match/global/history" />
      <LinhaPorta titulo={L('Hall da Fama', 'Hall of Fame')} to="/match/global/all-time" />
    </>
  );
}

const BOTAO_GRANDE = 'min-h-[60px] w-full text-[24px]';

export default function MatchGlobal() {
  const globalLeagueMVP = useGameStore((s) => s.globalLeagueMVP);
  const managerProfile = useGameStore((s) => s.userSettings?.managerProfile);
  const club = useGameStore((s) => s.club);
  // null = sem escolha explícita → cai no default (minha divisão). Assim o manager
  // abre direto na SUA liga (condensa 1000 times) e vê as outras só se quiser.
  const [divisaoEscolhida, setDivisaoEscolhida] = useState<string | null>(null);

  const managerId = managerProfile?.email ?? club?.id;
  const myTeam = globalLeagueMVP?.teams.find((t) => t.managerId === managerId);
  const myTeamId = myTeam?.id ?? null;
  const divisao = divisaoEscolhida ?? String(myTeam?.division ?? 1);

  // Listener Realtime: dispara o CoronationModal quando o manager é coroado.
  const coronation = useCoronationListener();

  // Última rodada finalizada (para mostrar resultados reais em vez de 0x0); sem ela, a atual.
  const rodada = useMemo(() => {
    if (!globalLeagueMVP) return undefined;
    const finished = globalLeagueMVP.leagueRounds
      .filter((r) => r.status === 'finished')
      .sort((a, b) => b.roundNumber - a.roundNumber);
    return finished[0] ?? (globalLeagueMVP.status === 'active'
      ? globalLeagueMVP.leagueRounds.find((r) => r.roundNumber === globalLeagueMVP.currentLeagueRound)
      : undefined);
  }, [globalLeagueMVP]);

  const ehMeu = (f: GlobalFixture) => !!myTeamId && (f.homeTeamId === myTeamId || f.awayTeamId === myTeamId);
  const coroacao = <CoronationModal crown={coronation.crown} onClose={coronation.dismiss} />;
  const posicao = (n: number) => <span className="bg-asfalto-27 px-3 py-2.5 font-impact text-[24px] leading-none text-rua">{L(`${n}º`, `#${n}`)}</span>;

  // ─── Esperando a liga começar. O mínimo de times é do servidor e não chega
  // ao app: a tela não chuta número (uma dizia 2, a outra 32). ───────────────
  if (!globalLeagueMVP || globalLeagueMVP.status === 'waiting_teams') {
    const inscritos = globalLeagueMVP?.teams.length ?? 0;
    return (
      <div className={COLUNA_DA_LIGA}>
        {coroacao}
        <TopoPagina
          titulo={L('Liga Global', 'Global League')}
          linha={myTeam ? L('Seu time está dentro.', 'Your team is in.') : L('Seu time contra managers reais.', 'Your team against real managers.')}
          arte="ligas"
          foco="82% 50%"
          voltar="/ligas"
        />
        {myTeam
          ? <BotaoRua to="/clube/elenco" className={BOTAO_GRANDE}>{L('Escalar time', 'Set lineup')}</BotaoRua>
          : <BotaoRua to="/liga-global/registro" className={BOTAO_GRANDE}>{L('Entrar', 'Join')}</BotaoRua>}
        <DailyCycleHero />
        <div className="flex min-w-0 flex-col">
          {inscritos > 0 && <LinhaPorta titulo={L('Inscritos', 'Signed up')} valor={inscritos} to="/liga-global/registro" />}
          <Portas />
          <CrownsGallery />
          <ComoFunciona />
        </div>
      </div>
    );
  }

  if (globalLeagueMVP.status === 'playoffs') {
    const roundNumber = globalLeagueMVP.currentPlayoffRound ?? 1;
    const round = globalLeagueMVP.playoffRounds.find((r) => r.roundNumber === roundNumber);
    const totalRounds = globalLeagueMVP.playoffRounds.length;
    const mostraJogos = !!round && round.status !== 'scheduled';
    const meuJogo = mostraJogos ? round.fixtures.find(ehMeu) : undefined;

    return (
      <div className={COLUNA_DA_LIGA}>
        {coroacao}
        <TopoPagina
          titulo="Playoffs"
          linha={L('Cada ponto decide a divisão.', 'Every point decides the division.')}
          arte="partida"
          foco="40% 40%"
          voltar="/ligas"
          aside={<span className="bg-asfalto-27 px-3 py-2.5 font-impact text-[24px] leading-none text-papel">{roundNumber}/{totalRounds}</span>}
        />
        <BarraSegmentos valor={round?.status === 'scheduled' ? roundNumber - 1 : roundNumber} max={totalRounds} segmentos={Math.max(1, totalRounds)} tom="ouro" />
        <PlayoffRoundStatusBar round={round} />
        {meuJogo && <FixtureCard fixture={meuJogo} meu />}
        <BotaoRua to="/clube/elenco" className={BOTAO_GRANDE}>{L('Escalar time', 'Set lineup')}</BotaoRua>
        <div className="flex min-w-0 flex-col">
          {globalLeagueMVP.teams.length > 0 && <ProjectedDivisions teams={globalLeagueMVP.teams} myTeamId={myTeamId} />}
          <LinhaPorta titulo={L('Tabela completa', 'Full table')} to="/liga-global/playoffs" />
          {mostraJogos && (
            <Dobra titulo={L(`Rodada ${roundNumber}`, `Round ${roundNumber}`)} valor={L(`${round.fixtures.length} jogos`, `${round.fixtures.length} matches`)}>
              {round.fixtures.map((f) => <FixtureCard key={f.id} fixture={f} meu={ehMeu(f)} />)}
            </Dobra>
          )}
          <Horarios
            slots={globalLeagueMVP.matchSlots}
            slotDurationMin={globalLeagueMVP.slotDurationMin}
            terminaMs={globalLeagueMVP.competitionStartedAt && globalLeagueMVP.competitionDurationDays
              ? globalLeagueMVP.competitionStartedAt + globalLeagueMVP.competitionDurationDays * 86_400_000
              : undefined}
          />
          <Portas />
          <CrownsGallery />
          <ComoFunciona />
        </div>
        <DailyCycleHero />
      </div>
    );
  }

  if (globalLeagueMVP.status === 'season_ended') {
    const allTeams = globalLeagueMVP.teams;
    const div1Teams = allTeams
      .filter((t) => t.division === 1)
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.wins !== a.wins) return b.wins - a.wins;
        if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
        return b.goalsFor - a.goalsFor;
      });
    // Campeão: líder da divisão 1, ou time com mais allTimePoints se não houver div1
    const champion = div1Teams[0] ?? [...allTeams].sort((a, b) => (b.allTimePoints ?? 0) - (a.allTimePoints ?? 0))[0];
    const totalMatches = allTeams.reduce((s, t) => s + (t.matchesPlayed ?? 0), 0) / 2;
    const totalGoals = allTeams.reduce((s, t) => s + (t.goalsFor ?? 0), 0);
    const topScorer = [...allTeams].sort((a, b) => (b.goalsFor ?? 0) - (a.goalsFor ?? 0))[0];

    return (
      <div className={COLUNA_DA_LIGA}>
        {coroacao}
        <TopoPagina
          titulo={L('Fim de temporada', 'Season over')}
          linha={L('A Liga Global tem campeão.', 'The Global League has a champion.')}
          arte="copa"
          foco="50% 30%"
          voltar="/ligas"
        />
        {/* Campeão — LENDA: ouro chapado, o topo da escada. */}
        {champion && (
          <section aria-label={L('Campeão', 'Champion')} className="flex min-w-0 items-end justify-between gap-4 bg-ouro-27 p-4 text-asfalto-27">
            <span className="flex min-w-0 flex-col gap-1.5">
              <span className="text-[16px] font-bold leading-none">{L('Campeão', 'Champion')}</span>
              <span className="font-impact text-[clamp(36px,11vw,68px)] uppercase leading-[0.95] [overflow-wrap:anywhere]">{champion.clubName}</span>
              <span className="text-[16px]">{L(`${champion.points} pontos`, `${champion.points} points`)}</span>
            </span>
            <MarcaRua tipo="nove" className="h-24 bg-asfalto-27" />
          </section>
        )}
        <BotaoRua to="/match/global/all-time" className={BOTAO_GRANDE}>{L('Hall da Fama', 'Hall of Fame')}</BotaoRua>
        {div1Teams.length > 1 && (
          <section aria-label={L('Pódio', 'Podium')} className="flex min-w-0 flex-col gap-1.5">
            {div1Teams.slice(0, 3).map((team, idx) => (
              <LinhaRua key={team.id} pos={idx + 1} tom={team.id === myTeamId ? 'eu' : idx === 0 ? 'lider' : 'normal'} nome={team.clubName} sub={L(`${team.wins} vitórias`, `${team.wins} wins`)} valor={team.points} />
            ))}
          </section>
        )}
        <div className="flex min-w-0 flex-col">
          <Dobra titulo={L('Números', 'Numbers')}>
            <div className="grid grid-cols-3 gap-1.5">
              <NumeroRua rotulo={L('partidas', 'matches')} valor={Math.round(totalMatches)} />
              <NumeroRua rotulo={L('gols', 'goals')} valor={totalGoals} />
              <NumeroRua rotulo={L(`gols, ${topScorer?.clubShort ?? '—'}`, `goals, ${topScorer?.clubShort ?? '—'}`)} valor={topScorer?.goalsFor ?? 0} />
            </div>
          </Dobra>
          <LinhaPorta titulo={L('Rodadas passadas', 'Past rounds')} to="/match/global/history" />
          <CrownsGallery />
        </div>
        <DailyCycleHero />
      </div>
    );
  }

  // ─── Liga ativa ───────────────────────────────────────────────────────────
  const meuJogo = rodada?.fixtures.find(ehMeu);
  const daDivisao = rodada?.fixtures.filter((f) => f.division === divisao) ?? [];
  return (
    <div className={COLUNA_DA_LIGA}>
      {coroacao}
      <TopoPagina
        titulo={L('Liga Global', 'Global League')}
        linha={myTeam?.division
          ? L(`Divisão ${globalDivisionName(myTeam.division)}, ${myTeam.points} pontos.`, `${globalDivisionName(myTeam.division)} division, ${myTeam.points} points.`)
          : L(`${globalLeagueMVP.teams.length} clubes de managers reais.`, `${globalLeagueMVP.teams.length} clubs from real managers.`)}
        arte="ligas"
        foco="82% 50%"
        voltar="/ligas"
        aside={myTeam?.position ? posicao(myTeam.position) : undefined}
      />
      {meuJogo && <FixtureCard fixture={meuJogo} meu />}
      <ProximaJanela slots={globalLeagueMVP.matchSlots} slotDurationMin={globalLeagueMVP.slotDurationMin} />
      <BotaoRua to="/clube/elenco" className={BOTAO_GRANDE}>{L('Escalar time', 'Set lineup')}</BotaoRua>

      <AbasRua
        ariaLabel={L('Divisão', 'Division')}
        ativa={divisao}
        onChange={setDivisaoEscolhida}
        abas={DIVISOES.map((d) => ({ id: String(d), label: L(`${d}ª`, `D${d}`) }))}
      />
      <div className="flex min-w-0 flex-col">
        <DivisionStandings key={divisao} division={Number(divisao)} teams={globalLeagueMVP.teams.filter((t) => t.division === Number(divisao))} myTeamId={myTeamId} />
        {daDivisao.length > 0 && rodada && (
          <Dobra titulo={L(`Rodada ${rodada.roundNumber}`, `Round ${rodada.roundNumber}`)} valor={L(`${daDivisao.length} jogos`, `${daDivisao.length} matches`)}>
            {daDivisao.map((f) => <FixtureCard key={f.id} fixture={f} meu={ehMeu(f)} />)}
          </Dobra>
        )}
        <Horarios slots={globalLeagueMVP.matchSlots} slotDurationMin={globalLeagueMVP.slotDurationMin} />
        <Portas />
        <CrownsGallery />
        <ComoFunciona />
      </div>
      <DailyCycleHero />
    </div>
  );
}
