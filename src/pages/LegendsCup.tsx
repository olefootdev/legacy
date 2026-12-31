/**
 * LEGENDS CUP — regulamento, fase de grupos e a trilha do mata-mata.
 *
 * A tela responde três perguntas em ordem: COMO funciona (regulamento), ONDE
 * estou (tabela do grupo ou fase do mata-mata) e CONTRA QUEM jogo agora (os
 * cards reais das lendas, com foto e OVR).
 *
 * A campanha mora no estado do jogo (não em localStorage): o resultado da
 * Partida Rápida volta pelo FINALIZE_QUICK_PLAN, igual à Liga Ole.
 *
 * 31/12 (simplificação): sem campanha é arte, prêmio e botão; com campanha a
 * tela é o próximo jogo. Regra, jogos do grupo e caminho abrem no toque.
 */
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGameStore, useGameDispatch } from '@/game/store';
import { Loader2, Check, Crown } from 'lucide-react';
import type { OpponentStub, PlayerEntity } from '@/entities/types';
import { overallFromAttributes } from '@/entities/player';
import {
  LEGENDS_CUP_ROUNDS, LEGENDS_CUP_OPPONENT_NAME, LEGENDS_CUP_SQUADS,
  GROUP_MATCHES, GROUP_QUALIFIERS, GROUP_SIZE, MANAGER_TEAM_ID,
  createLegendsCupState, currentGroupOpponent, goalDiff, isGroupStage,
  legendsCupPhaseExp, roundOf, sortStandings,
  type LegendsCupGroupTeam, type LegendsCupState,
} from '@/match/legendsCup/legendsCupModel';
import { buildLegendsCupOpponent, type LegendsCupOpponent } from '@/match/legendsCup/legendsCupSquad';
import { personaLine } from '@/match/ligaOle/coachPersona';
import { MomentShareCard } from '@/components/moments/MomentShareCard';
import { detectMoment, stageFromRoundName } from '@/systems/moments';
import { fetchMyReferralCode } from '@/supabase/referrals';
import { BarraSegmentos, BotaoRua, DEGRAU_CLASSES, degrauDe, Dobra, MarcaRua, TopoPagina } from '@/components/ui';
import { COLUNA_DA_LIGA, LinhaRua, PremioRua, RegrasRua, ZonaRua } from '@/components/leagues/RuaTabela';
import { Convocacao } from '@/components/ligaole/Convocacao';
import { posLabel } from '@/components/matchquick/posLabel';
import { cn } from '@/lib/utils';
import { L, LOCALE, emIngles } from '@/i18n/L';

/** Rótulos de TELA — o valor PT (LEGENDS_CUP_ROUNDS / OPPONENT_NAME) segue sendo a chave. */
const ROUND_EN: Record<string, string> = { 'Fase de Grupos': 'Group Stage', Playoff: 'Playoff', Oitavas: 'Round of 16', Quartas: 'Quarter-finals', Semifinal: 'Semi-final', Final: 'Final' };
const OPP_NAME_EN: Record<string, string> = { 'Grupo A': 'Group A', 'Os Convocados': 'The Call-Ups', 'Os Artilheiros': 'The Goalscorers', 'A Muralha': 'The Wall', 'Os Campeões': 'The Champions', 'Os Imortais': 'The Immortals' };
const roundLabel = (r: string) => (emIngles() ? ROUND_EN[r] ?? r : r);
const oppNameLabel = (n: string | undefined) => (n && emIngles() ? OPP_NAME_EN[n] ?? n : n);

export function LegendsCup() {
  const navigate = useNavigate();
  const dispatch = useGameDispatch();
  // Selectors finos: a página não deve re-renderizar a cada tick de partida.
  const cup = useGameStore((s) => s.legendsCup);
  const titles = useGameStore((s) => s.legendsCupTitles ?? 0);
  const flash = useGameStore((s) => s.legendsCupResultFlash);
  const club = useGameStore((s) => s.club);
  const players = useGameStore((s) => s.players);

  /**
   * MOMENTO da campanha (Fase 2). A Legends Cup fechava campanhas — inclusive
   * títulos contra TODAS as lendas na final — sem oferecer nada pra
   * compartilhar. Agora o mesmo detector da Partida Rápida classifica a
   * corrida: o campeão sempre rende card; sem taça, só a partir de ÉPICO.
   */
  const cupMoment = useMemo(() => {
    if (!flash) return null;
    const isTitle = flash.outcome === 'champion';
    const stage = isTitle ? 'final' : stageFromRoundName(flash.reachedRound);
    const m = detectMoment({
      competition: 'legends-cup',
      homeScore: 0, awayScore: 0,
      won: isTitle, draw: false, wasLosing: false,
      possessionHome: 0, shotsHome: 0, bonusCount: 0,
      cleanSheet: false, hattrick: false,
      streak: 0,
      stage,
      isTitle,
    });
    if (isTitle) return m;
    return m.tier >= 2 ? m : null;
  }, [flash]);

  /** Craque do elenco — vira o chip de destaque do card. */
  const bestPlayer = useMemo(() => {
    const all = Object.values(players ?? {});
    if (all.length === 0) return null;
    let best = all[0]!;
    let bestOvr = overallFromAttributes(best.attrs, best.pos);
    for (const p of all) {
      const o = overallFromAttributes(p.attrs, p.pos);
      if (o > bestOvr) { best = p; bestOvr = o; }
    }
    return { name: best.name, ovr: bestOvr };
  }, [players]);

  // Código de indicação — só busca quando há card pra compartilhar.
  const [referralCode, setReferralCode] = useState<string | null>(null);
  useEffect(() => {
    if (!cupMoment) return;
    let alive = true;
    void fetchMyReferralCode().then((c) => { if (alive) setReferralCode(c); }).catch(() => {});
    return () => { alive = false; };
  }, [cupMoment]);

  const [opp, setOpp] = useState<LegendsCupOpponent | null>(null);
  const [loading, setLoading] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const round = cup ? roundOf(cup.roundIndex) : null;
  const inGroup = !!cup && isGroupStage(cup.roundIndex);

  /** Força do elenco do manager — usada no sorteio e na simulação do grupo. */
  const myOverall = useMemo(() => {
    const ps = Object.values(players);
    if (!ps.length) return 70;
    return Math.round(ps.reduce((acc, p) => acc + overallFromAttributes(p.attrs, p.pos), 0) / ps.length);
  }, [players]);

  // Adversário do mata-mata: os cards de lenda da fase.
  useEffect(() => {
    if (!cup || cup.status !== 'active' || isGroupStage(cup.roundIndex)) { setOpp(null); return; }
    let alive = true;
    setLoading(true);
    buildLegendsCupOpponent(cup.roundIndex, cup.seed)
      .then((o) => { if (alive) setOpp(o); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [cup]);

  /** Sorteia o grupo (3 clubes de managers reais) e abre a campanha. */
  const drawGroup = useCallback(async () => {
    if (drawing) return;
    setDrawing(true);
    setError(null);
    try {
      const { fetchLigaOleRivals } = await import('@/match/ligaOle/fetchLigaOleTeams');
      // O multiplicador premia TÍTULO, não tentativa: recomeçar após ser
      // eliminado não pode inflar prêmio, senão vira farm de EXP.
      const runNumber = titles + 1;
      const seed = `legendscup-${club.shortName ?? club.name}-${Date.now()}`;
      const rows = await fetchLigaOleRivals({
        excludeShort: club.shortName,
        excludeName: club.name,
        count: GROUP_SIZE - 1,
        seed,
      });
      if (rows.length < GROUP_SIZE - 1) {
        setError(L('Faltam managers para o grupo. Tente de novo.', 'Not enough managers for a group. Try again.'));
        return;
      }
      const rivals: LegendsCupGroupTeam[] = rows.map((r) => ({
        id: r.id, name: r.name, short: r.short, overall: r.overall, managerId: r.managerId,
      }));
      const managerTeam: LegendsCupGroupTeam = {
        id: MANAGER_TEAM_ID,
        name: club.name,
        short: club.shortName ?? club.name.slice(0, 3).toUpperCase(),
        overall: myOverall,
        isManager: true,
      };
      dispatch({ type: 'CREATE_LEGENDS_CUP', cup: createLegendsCupState(seed, managerTeam, rivals, runNumber) });
    } catch {
      setError(L('O sorteio falhou. Tente de novo.', 'The draw failed. Try again.'));
    } finally {
      setDrawing(false);
    }
  }, [drawing, titles, club, myOverall, dispatch]);

  /** Entra na partida da rodada do grupo (adversário = clube de manager real). */
  const playGroupMatch = useCallback(async () => {
    if (!cup) return;
    const rival = currentGroupOpponent(cup);
    if (!rival) return;
    setLoading(true);
    try {
      const { fetchOpponentRoster } = await import('@/match/opponentRosterClient');
      const roster = await fetchOpponentRoster({ clubName: rival.name, clubShort: rival.short });
      const stub: OpponentStub = {
        id: `legendscup-grupo-${rival.id}`,
        name: rival.name,
        shortName: rival.short,
        strength: rival.overall,
        genesisAwayPlayers: roster?.players,
        formationScheme: (roster?.formationScheme as OpponentStub['formationScheme']) ?? '4-3-3',
      };
      dispatch({ type: 'ADMIN_PATCH_NEXT_FIXTURE', partial: { opponent: stub, awayName: stub.name } });
      dispatch({ type: 'START_LEGENDS_CUP_MATCH', opponentId: stub.id });
      navigate('/match/quick');
    } finally {
      setLoading(false);
    }
  }, [cup, dispatch, navigate]);

  /** Entra na partida do mata-mata (adversário = time de lendas). */
  const playKnockout = useCallback(() => {
    if (!opp) return;
    dispatch({ type: 'ADMIN_PATCH_NEXT_FIXTURE', partial: { opponent: opp.stub, awayName: opp.stub.name } });
    dispatch({ type: 'START_LEGENDS_CUP_MATCH', opponentId: opp.stub.id });
    navigate('/match/quick');
  }, [opp, dispatch, navigate]);

  const phaseExp = cup ? legendsCupPhaseExp(cup.roundIndex, cup.runNumber) : 0;
  const titulo = LEGENDS_CUP_ROUNDS.length - 1;
  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo={round ? roundLabel(round) : 'Legends Cup'}
        linha={round ? 'Legends Cup' : L('Enfrente as lendas do futebol.', 'Face the legends of football.')}
        arte={round ? 'amigo' : 'craque'}
        foco={round ? '50% 30%' : '50% 16%'}
        voltar="/ligas"
        className={round ? 'min-h-[190px]' : 'min-h-[250px]'}
        aside={titles > 0 ? <span className="flex min-h-12 items-center gap-2 bg-ouro-27 px-3 font-impact text-[18px] uppercase leading-none text-asfalto-27"><Crown className="h-5 w-5" aria-hidden />{titles} {titles === 1 ? L('título', 'title') : L('títulos', 'titles')}</span> : undefined}
      />

      {flash && <ResultFlash flash={flash} onClose={() => dispatch({ type: 'DISMISS_LEGENDS_CUP_RESULT' })} />}

      {cupMoment && (
        <div className="flex justify-center">
          <MomentShareCard
            moment={cupMoment}
            clubName={club.name}
            highlight={bestPlayer ? { label: L('Craque', 'Star'), name: bestPlayer.name, detail: `OVR ${bestPlayer.ovr}` } : null}
            referralCode={referralCode}
            ctaLabel={cupMoment.tier === 3 ? L('CRIE SEU TIME AGORA', 'CREATE YOUR TEAM NOW') : L('VEM TENTAR TAMBÉM', 'COME GIVE IT A TRY')}
          />
        </div>
      )}

      {error && <p role="alert" className="border-l-[5px] border-baixa bg-concreto px-4 py-3 text-[15px] leading-snug text-papel">{error}</p>}

      {!cup ? (
        <>
          <PremioRua rotulo={L('Título', 'Title')} valor={`${legendsCupPhaseExp(titulo, titles + 1).toLocaleString(LOCALE)} EXP`} />
          <BotaoRua onClick={drawGroup} disabled={drawing} className="min-h-[64px] w-full text-[26px]">
            {drawing ? <><Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {L('Sorteando…', 'Drawing…')}</> : L('Sortear grupo', 'Draw group')}
          </BotaoRua>
          <LendasDaFinal />
          <ComoFunciona />
        </>
      ) : (
        <>
          <BarraSegmentos valor={cup.roundIndex + 1} max={LEGENDS_CUP_ROUNDS.length} segmentos={LEGENDS_CUP_ROUNDS.length} tom="ouro" />
          {inGroup ? (
            <GroupStage cup={cup} clubName={club.name} onPlay={playGroupMatch} loading={loading} phaseExp={phaseExp} />
          ) : (
            <KnockoutStage round={round!} clubName={club.name} myOverall={myOverall} opp={opp} loading={loading} phaseExp={phaseExp} onPlay={playKnockout} />
          )}
          <div className="flex min-w-0 flex-col">
            {inGroup && <JogosDoGrupo cup={cup} />}
            <Bracket roundIndex={cup.roundIndex} runNumber={cup.runNumber} />
            <ComoFunciona />
          </div>
          <button
            type="button"
            onClick={() => dispatch({ type: 'RESET_LEGENDS_CUP' })}
            className="min-h-[48px] self-center px-4 text-[16px] text-suave underline underline-offset-4 hover:text-papel"
          >
            {L('Desistir', 'Quit')}
          </button>
        </>
      )}
    </div>
  );
}

/** Resultado da campanha. Campeão é ouro chapado; eliminado fica no concreto. */
function ResultFlash({ flash, onClose }: { flash: { outcome: string; reachedRound: string }; onClose: () => void }) {
  const champ = flash.outcome === 'champion';
  return (
    <section
      aria-label={champ ? L('Campeão da Legends Cup', 'Legends Cup champion') : L('Eliminado da Legends Cup', 'Out of the Legends Cup')}
      className={cn('flex min-w-0 items-end justify-between gap-3 p-4', champ ? 'bg-ouro-27 text-asfalto-27' : 'bg-concreto text-papel')}
    >
      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-impact text-[clamp(38px,12vw,72px)] uppercase leading-[0.95]">{champ ? L('Campeão', 'Champion') : L('Eliminado', 'Out')}</span>
        <span className="text-[16px]">{L('Chegou até: ', 'Reached: ')}{roundLabel(flash.reachedRound)}</span>
      </span>
      <button type="button" onClick={onClose} className="min-h-[48px] shrink-0 px-2 text-[16px] underline underline-offset-4">{L('Fechar', 'Close')}</button>
    </section>
  );
}

/** Inclinações de lambe colado — alternam pra não parecer grade. */
const TORTO = [-2.5, 2, -1.5, 2.5, -2, 1.5];

/**
 * Carta de lenda na ESCADA do DS (mesma régua do DropLenda da Home): o OVR
 * escolhe o degrau. Colada torta, endireita no hover.
 */
function CartaLenda({ legend, i }: { legend: PlayerEntity; i: number }) {
  const ovr = overallFromAttributes(legend.attrs, legend.pos);
  const d = degrauDe(ovr);
  const destaque = d === 'respeito' ? 'text-ouro-27' : '';
  return (
    <div
      className={cn(
        'flex w-[138px] flex-col gap-2 p-2.5 shadow-[5px_7px_0_rgba(0,0,0,0.55)] transition-transform duration-200 hover:!rotate-0',
        DEGRAU_CLASSES[d],
      )}
      style={{ transform: `rotate(${TORTO[i % TORTO.length]}deg)` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col">
          <span
            className={cn(
              'font-impact text-[38px] leading-[0.85]',
              destaque,
              d === 'chao' && 'text-transparent [-webkit-text-stroke:1.5px_var(--color-asfalto-27)]',
            )}
          >
            {ovr}
          </span>
          <span className={cn('mt-1 font-impact text-[16px] uppercase leading-none', destaque)}>{posLabel(legend.pos)}</span>
        </div>
        <MarcaRua tipo="escudo" className={cn('h-6', d === 'respeito' ? 'bg-ouro-27' : 'bg-asfalto-27')} />
      </div>
      <div className={cn('relative aspect-[4/5] w-full overflow-hidden', d === 'respeito' ? 'bg-concreto' : 'bg-asfalto-27/10')}>
        {legend.portraitUrl ? (
          <img
            src={legend.portraitUrl}
            alt={legend.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="absolute inset-0 object-cover"
            style={{ width: '100%', height: '100%', maxWidth: 'none', objectPosition: '50% 20%' }}
          />
        ) : (
          <MarcaRua tipo="escudo" className="absolute left-1/2 top-1/2 h-10 -translate-x-1/2 -translate-y-1/2 bg-current opacity-30" />
        )}
      </div>
      <span className="block min-w-0 truncate font-voz text-[21px] leading-tight">{legend.name}</span>
    </div>
  );
}

/** Trilho horizontal de cartas — folga vertical pra inclinação não cortar. */
function TrilhoLendas({ legends, label }: { legends: PlayerEntity[]; label: string }) {
  return (
    <ul
      aria-label={label}
      className="flex min-w-0 snap-x snap-mandatory gap-4 overflow-x-auto px-2 py-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {legends.map((l, i) => (
        <li key={l.id} className="shrink-0 snap-start">
          <CartaLenda legend={l} i={i} />
        </li>
      ))}
    </ul>
  );
}

/** Quem espera na final: as cartas reais. Seed fixa, a vitrine não muda a cada render. */
function LendasDaFinal() {
  const [finalLegends, setFinalLegends] = useState<PlayerEntity[]>([]);
  useEffect(() => {
    let alive = true;
    const finalIdx = LEGENDS_CUP_ROUNDS.length - 1;
    buildLegendsCupOpponent(finalIdx, 'legendscup-preview')
      .then((o) => { if (alive) setFinalLegends(o.legends.slice(0, 5)); })
      .catch(() => { /* sem lendas carregadas → some a vitrine, sem inventar nada */ });
    return () => { alive = false; };
  }, []);
  if (finalLegends.length === 0) return null;
  return <TrilhoLendas legends={finalLegends} label={L('Lendas da final', 'Final legends')} />;
}

function ComoFunciona() {
  return (
    <Dobra titulo={L('Como funciona', 'How it works')}>
      <RegrasRua
        itens={[
          L(`Grupo com ${GROUP_SIZE - 1} managers reais. São ${GROUP_MATCHES} jogos e passam ${GROUP_QUALIFIERS}.`, `Group with ${GROUP_SIZE - 1} real managers. ${GROUP_MATCHES} matches, ${GROUP_QUALIFIERS} go through.`),
          L('Depois são cinco fases contra times de lendas. Perdeu, acabou.', "Then five rounds against legend teams. Lose and you're out."),
          L('A cada fase, mais lendas em campo. Na final, todas.', 'More legends every round. In the final, all of them.'),
          L('Cada fase paga EXP. O título aumenta o prêmio das próximas, até dobrar.', 'Every round pays EXP. A title raises your next prizes, up to double.'),
        ]}
      />
    </Dobra>
  );
}

function PlayBar({ onPlay, loading, phaseExp }: { onPlay: () => void; loading: boolean; phaseExp: number }) {
  return (
    <>
      <BotaoRua onClick={onPlay} disabled={loading} className="min-h-[64px] w-full text-[26px]">
        {loading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
        {L('Jogar', 'Play')}
      </BotaoRua>
      <PremioRua rotulo={L('Se passar', 'If you go through')} valor={`${phaseExp.toLocaleString(LOCALE)} EXP`} />
    </>
  );
}

/** Fase de grupos: o próximo confronto e a tabela. */
function GroupStage({ cup, clubName, onPlay, loading, phaseExp }: { cup: LegendsCupState; clubName: string; onPlay: () => void; loading: boolean; phaseExp: number }) {
  const sorted = sortStandings(Object.values(cup.standings));
  const nameOf = (id: string) => cup.groupTeams.find((t) => t.id === id)?.name ?? id;
  const rival = currentGroupOpponent(cup);
  const myTeam = cup.groupTeams.find((t) => t.id === MANAGER_TEAM_ID);
  return (
    <>
      {rival && (
        <>
          <Convocacao
            ariaLabel={L(`Sua partida: ${clubName} contra ${rival.name}`, `Your match: ${clubName} vs ${rival.name}`)}
            home={clubName}
            homeForca={myTeam?.overall}
            away={rival.name}
            awayForca={rival.overall}
          />
          <PlayBar onPlay={onPlay} loading={loading} phaseExp={phaseExp} />
        </>
      )}
      <section aria-label={L('Tabela do grupo', 'Group table')} className="flex min-w-0 flex-col gap-1.5">
        {sorted.map((r, i) => {
          const isMe = r.teamId === MANAGER_TEAM_ID;
          const gd = goalDiff(r);
          return (
            <Fragment key={r.teamId}>
              <LinhaRua
                pos={i + 1}
                tom={isMe ? 'eu' : i === 0 ? 'lider' : 'normal'}
                nome={nameOf(r.teamId)}
                sub={L(`${r.played} ${r.played === 1 ? 'jogo' : 'jogos'} · saldo ${gd > 0 ? `+${gd}` : gd}`, `${r.played} played · GD ${gd > 0 ? `+${gd}` : gd}`)}
                valor={r.points}
              />
              {i === GROUP_QUALIFIERS - 1 && i < sorted.length - 1 && <ZonaRua label={L('Passam', 'Go through')} />}
            </Fragment>
          );
        })}
      </section>
    </>
  );
}

/** Jogos do grupo, rodada a rodada. */
function JogosDoGrupo({ cup }: { cup: LegendsCupState }) {
  const shortOf = (id: string) => cup.groupTeams.find((t) => t.id === id)?.short ?? id;
  return (
    <Dobra titulo={L('Jogos', 'Matches')} valor={`${Math.min(cup.groupRoundsPlayed + 1, GROUP_MATCHES)}/${GROUP_MATCHES}`}>
      {Array.from({ length: GROUP_MATCHES }, (_, r) => (
        <div key={r} className="flex min-w-0 flex-col gap-1.5">
          <span className="text-[15px] text-suave">{L('Rodada', 'Matchday')} {r + 1}</span>
          {cup.groupFixtures.filter((f) => f.round === r).map((f) => (
            <div key={`${f.round}-${f.homeId}-${f.awayId}`} className={cn('flex h-12 min-w-0 items-center gap-2 bg-concreto px-3', f.isManager && 'border-l-[5px] border-rua')}>
              <span className={cn('min-w-0 flex-1 truncate text-right font-impact text-[18px] uppercase leading-tight', f.homeId === MANAGER_TEAM_ID ? 'text-rua' : 'text-papel')}>{shortOf(f.homeId)}</span>
              <span className="w-16 shrink-0 text-center font-impact text-[22px] leading-none text-papel tabular-nums">
                {f.scoreHome !== undefined ? `${f.scoreHome}×${f.scoreAway}` : <span aria-label={L('a jogar', 'to play')} className="font-voz text-suave">x</span>}
              </span>
              <span className={cn('min-w-0 flex-1 truncate font-impact text-[18px] uppercase leading-tight', f.awayId === MANAGER_TEAM_ID ? 'text-rua' : 'text-papel')}>{shortOf(f.awayId)}</span>
            </div>
          ))}
        </div>
      ))}
    </Dobra>
  );
}

/** Mata-mata: o time de lendas e as cartas que entram em campo. */
function KnockoutStage({ round, clubName, myOverall, opp, loading, phaseExp, onPlay }: {
  round: string; clubName: string; myOverall: number; opp: LegendsCupOpponent | null;
  loading: boolean; phaseExp: number; onPlay: () => void;
}) {
  const line = personaLine(opp?.stub.id ?? 'legendscup', 'pre', round);
  const oppName = oppNameLabel(LEGENDS_CUP_OPPONENT_NAME[round as never]) ?? '—';
  return (
    <>
      <Convocacao
        ariaLabel={L(`${roundLabel(round)}: ${clubName} contra ${oppName}`, `${roundLabel(round)}: ${clubName} vs ${oppName}`)}
        home={clubName}
        homeForca={opp ? myOverall : null}
        away={oppName}
        awayForca={opp?.stub.strength}
      >
        <p className="border-t-2 border-linha pt-3 font-voz text-[24px] leading-[1.05] text-papel">“{line}”</p>
      </Convocacao>
      <PlayBar onPlay={onPlay} loading={loading || !opp} phaseExp={phaseExp} />
      {opp && opp.legends.length > 0 && <TrilhoLendas legends={opp.legends} label={L('Lendas em campo', 'Legends on the pitch')} />}
    </>
  );
}

/** O caminho até o título: cada fase, o adversário e quanto paga. */
function Bracket({ roundIndex, runNumber }: { roundIndex: number; runNumber: number }) {
  return (
    <Dobra titulo={L('Caminho até o título', 'Road to the title')} valor={`${roundIndex + 1}/${LEGENDS_CUP_ROUNDS.length}`}>
      <ol className="flex min-w-0 flex-col gap-1.5">
        {LEGENDS_CUP_ROUNDS.map((r, i) => {
          const legends = LEGENDS_CUP_SQUADS[r]?.length ?? 0;
          const done = i < roundIndex;
          const active = i === roundIndex;
          return (
            <li key={r} aria-current={active ? 'step' : undefined} className={cn('flex min-w-0 items-center justify-between gap-3 bg-concreto px-4 py-3', active && 'border-l-[5px] border-rua', done && 'opacity-60')}>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-impact text-[20px] uppercase leading-tight text-papel">{roundLabel(r)}</span>
                <span className="text-[14px] text-suave">{legends > 0 ? L(`${legends} lendas`, `${legends} legends`) : L(`${GROUP_SIZE - 1} managers reais`, `${GROUP_SIZE - 1} real managers`)}</span>
              </span>
              {done
                ? <Check className="h-6 w-6 shrink-0 text-papel" aria-label={L('Passou', 'Cleared')} strokeWidth={3} />
                : <span className="shrink-0 font-impact text-[20px] leading-none text-ouro-27 tabular-nums">{legendsCupPhaseExp(i, runNumber).toLocaleString(LOCALE)}</span>}
            </li>
          );
        })}
      </ol>
    </Dobra>
  );
}

export default LegendsCup;
