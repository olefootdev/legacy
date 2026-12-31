/**
 * LigaOle — hub da Liga Ole (mata-mata de 32 times reais).
 *
 * 31/12 (simplificação): fora da campanha é arte, prêmio e botão; dentro dela a
 * tela É o próximo jogo. Aposta, chave, ranking da semana e regra abrem no toque.
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flame, Crown } from 'lucide-react';
import { useGameStore, useGameDispatch } from '@/game/store';
import { overallFromAttributes } from '@/entities/player';
import { getEffectiveFatigue } from '@/systems/fatigue';
import { fetchOpponentRoster } from '@/match/opponentRosterClient';
import { fetchLigaOleRivals } from '@/match/ligaOle/fetchLigaOleTeams';
import { personaLine } from '@/match/ligaOle/coachPersona';
import {
  createLigaOle,
  managerOpponent,
  roundMatches,
  availableRoundCount,
  ligaOleRoundReward,
  dinastiaMultiplier,
  dinastiaLabel,
  LIGA_OLE_ROUNDS,
  type LigaOleTeam,
  type LigaOleState,
  type LigaOleRoundMatch,
} from '@/match/ligaOle/ligaOleModel';
import { formatCompactNumber } from '@/systems/economy';
import { fetchMyReferralCode } from '@/supabase/referrals';
import { MomentShareCard } from '@/components/moments/MomentShareCard';
import { detectMoment, stageFromRoundName } from '@/systems/moments';
import { LigaOlePreviewModal } from '@/components/ligaole/LigaOlePreviewModal';
import { Convocacao } from '@/components/ligaole/Convocacao';
import { BarraSegmentos, BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { AbasRua, COLUNA_DA_LIGA, PremioRua, RegrasRua } from '@/components/leagues/RuaTabela';
import { cn } from '@/lib/utils';
import {
  currentWeekKey,
  recordLigaOleWeeklyRun,
  fetchLigaOleWeeklyLeaderboard,
  notifyLigaOleNemesis,
  currentManagerId,
  type LigaOleWeeklyRow,
} from '@/supabase/ligaOleWeekly';
import type { OpponentStub } from '@/entities/types';
import { L, LOCALE, emIngles } from '@/i18n/L';


/** Rótulo de TELA das fases — o valor PT (LIGA_OLE_ROUNDS) segue sendo a chave. */
const ROUND_LABEL_EN: Record<string, string> = { 'Fase de 32': 'Round of 32', Oitavas: 'Round of 16', Quartas: 'Quarter-finals', Semifinal: 'Semi-final', Final: 'Final' };
const ROUND_ABBR_EN: Record<string, string> = { 'Fase de 32': 'R32', Oitavas: 'R16', Quartas: 'QF', Semifinal: 'Semi', Final: 'Final' };
const roundLabel = (r: string) => (emIngles() ? ROUND_LABEL_EN[r] ?? r : r);
const roundAbbr = (r: string) => (emIngles() ? ROUND_ABBR_EN[r] ?? r : r.replace('Fase de 32', '32-avos').replace('Semifinal', 'Semi'));

/** Uma linha de confronto do chaveamento: nomes no grito, placar em spray. */
function BracketRow({ m }: { m: LigaOleRoundMatch }) {
  const resolved = !!m.result;
  const winner = m.result?.winner;
  const nameCls = (id: string) => {
    const isManager = id === 'manager' || m.a.isManager && id === m.a.id || m.b.isManager && id === m.b.id;
    const lost = resolved && winner !== id;
    return cn(
      'min-w-0 flex-1 truncate font-impact text-[clamp(14px,4vw,17px)] uppercase leading-tight',
      isManager ? 'text-rua' : lost ? 'text-fio line-through decoration-1' : 'text-papel',
    );
  };
  return (
    <div className={cn('flex h-12 min-w-0 items-center gap-2 bg-concreto px-3', m.isManager && 'border-l-[3px] border-rua')}>
      <span className={cn(nameCls(m.a.id), 'text-right')}>{m.a.name}</span>
      <span className="w-14 shrink-0 text-center">
        {resolved ? (
          <span className="font-spray text-[22px] font-black leading-none text-papel">
            {m.result!.scoreA}×{m.result!.scoreB}
          </span>
        ) : (
          <span aria-label={L('contra', 'vs')} className="font-voz text-[22px] leading-none text-fio">x</span>
        )}
      </span>
      <span className={cn(nameCls(m.b.id), 'text-left')}>{m.b.name}</span>
      {m.result?.shootout && (
        <span title={L('Decidido nos pênaltis', 'Decided on penalties')} className="inline-flex shrink-0">
          <Flame className="h-3.5 w-3.5 text-rua" strokeWidth={2.5} aria-label={L('Pênaltis', 'Penalties')} />
        </span>
      )}
    </div>
  );
}

/** Chaveamento COMPACTO (mobile): abas por fase + confrontos da fase escolhida. */
function BracketCompact({ liga }: { liga: LigaOleState }) {
  const total = availableRoundCount(liga);
  const [round, setRound] = useState(liga.roundIndex);
  const matches = roundMatches(liga, round);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Abas das fases já existentes (passadas + atual) */}
      <AbasRua
        ariaLabel={L('Fase', 'Round')}
        ativa={String(round)}
        onChange={(r) => setRound(Number(r))}
        abas={LIGA_OLE_ROUNDS.slice(0, total).map((r, i) => ({ id: String(i), label: roundAbbr(r) }))}
      />
      <div className="flex min-w-0 flex-col gap-1.5">
        {matches.map((m) => <BracketRow key={m.pairIndex} m={m} />)}
      </div>
    </div>
  );
}

/** Liga da Semana: quem chegou mais longe (Supabase real). Mora numa Dobra. */
function WeeklyLeaderboard({ rows, myId }: { rows: LigaOleWeeklyRow[]; myId: string | null }) {
  if (!rows.length) return null;
  const reachedName = (i: number, champ: boolean) => (champ ? L('Campeão', 'Champion') : roundLabel(LIGA_OLE_ROUNDS[Math.max(0, Math.min(4, i))] ?? '—'));
  return (
    <Dobra titulo={L('Ranking da semana', 'Weekly ranking')} valor={rows.length}>
      {rows.map((r) => {
        const mine = !!myId && r.managerId === myId;
        return (
          <div
            key={r.managerId}
            className={cn(
              'flex min-h-[54px] min-w-0 items-center gap-3 px-4 py-2',
              mine ? 'bg-rua text-asfalto-27' : r.isChampion ? 'border-2 border-ouro-27 text-ouro-27' : 'bg-concreto text-papel',
            )}
          >
            <span className="w-9 shrink-0 font-impact text-[20px] leading-none tabular-nums">{r.rank}</span>
            <span className="block min-w-0 grow truncate font-impact text-[19px] uppercase leading-tight">{r.clubName}</span>
            {r.isChampion && <Crown className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden />}
            <span className="shrink-0 text-[14px]">{reachedName(r.reachedRound, r.isChampion)}</span>
          </div>
        );
      })}
    </Dobra>
  );
}


export function LigaOle() {
  const navigate = useNavigate();
  const dispatch = useGameDispatch();
  const players = useGameStore((s) => s.players);
  const playerHealth = useGameStore((s) => s.playerHealth);
  const lineup = useGameStore((s) => s.lineup);
  const club = useGameStore((s) => s.club);
  const liga = useGameStore((s) => s.ligaOle);
  const flash = useGameStore((s) => s.ligaOleResultFlash);
  const balance = useGameStore((s) => s.finance.ole);
  const nemesis = useGameStore((s) => s.ligaOleNemesis);
  const titles = useGameStore((s) => s.ligaOleTitles) ?? 0;
  const lastDefeated = useGameStore((s) => s.ligaOleLastDefeated);
  // Só a liga ATIVA dirige a jornada; estados encerrados não assombram o landing.
  const active = liga && liga.status === 'active' ? liga : null;

  // Card de campeão viral: código de indicação (server) + craque do elenco.
  const [referralCode, setReferralCode] = useState<string | null>(null);
  useEffect(() => {
    // Busca o código sempre que há card pra compartilhar (título OU campanha épica).
    if (!flash) return;
    let alive = true;
    fetchMyReferralCode().then((c) => { if (alive) setReferralCode(c); }).catch(() => {});
    return () => { alive = false; };
  }, [flash]);

  /**
   * MOMENTO da campanha (Fase 2). Antes o card viral só existia no TÍTULO —
   * uma campanha que morria na semifinal não rendia print nenhum. Agora o
   * detector classifica a corrida inteira: chegar longe já é raro, e a fase
   * alcançada entra no peso.
   *
   * Só vira card a partir de ÉPICO (tier >= 2) quando não houve taça. O
   * campeão sempre ganha o card — levantar caneco é o momento por definição.
   */
  const ligaOleMoment = useMemo(() => {
    if (!flash) return null;
    const isTitle = flash.outcome === 'champion';
    const stage = isTitle ? 'final' : stageFromRoundName(flash.reachedRound);
    const m = detectMoment({
      competition: 'liga-ole',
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

  const bestPlayer = useMemo(() => {
    const all = Object.values(players ?? {});
    if (!all.length) return null;
    let best = all[0];
    let bestOvr = overallFromAttributes(all[0].attrs, all[0].pos);
    for (const p of all) {
      const o = overallFromAttributes(p.attrs, p.pos);
      if (o > bestOvr) { best = p; bestOvr = o; }
    }
    return { name: best.name, ovr: bestOvr };
  }, [players]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  // Aposta da próxima partida (EXP). Dobra na vitória; zera na derrota.
  const [wager, setWager] = useState(0);

  // Liga da Semana — seed global compartilhado por todos + leaderboard real.
  const weekKey = useMemo(() => currentWeekKey(), []);
  const [board, setBoard] = useState<LigaOleWeeklyRow[]>([]);
  const [myId, setMyId] = useState<string | null>(null);

  const managerOverall = useMemo(() => {
    const ids = Object.values(lineup).filter((v): v is string => typeof v === 'string' && !!players[v]);
    const xi = ids.map((id) => players[id]!).slice(0, 11);
    if (!xi.length) return 70;
    const sum = xi.reduce((s, p) => s + (overallFromAttributes(p.attrs, p.pos) - getEffectiveFatigue(p.id, p, playerHealth) * 0.2), 0);
    return Math.round(sum / xi.length);
  }, [players, lineup, playerHealth]);

  // NÊMESIS (cross-user): venceu um rival real → notifica o derrotado UMA vez.
  useEffect(() => {
    if (!lastDefeated?.managerId) return;
    notifyLigaOleNemesis({ targetManagerId: lastDefeated.managerId, winnerClub: lastDefeated.clubName, round: lastDefeated.round })
      .finally(() => dispatch({ type: 'LIGA_OLE_NEMESIS_NOTIFIED' }));
  }, [lastDefeated?.managerId, lastDefeated?.round, dispatch]);

  // Liga da Semana: registra o avanço da campanha ativa (a RPC guarda a fase mais longe).
  useEffect(() => {
    if (active?.mode === 'weekly' && active.weekKey) {
      recordLigaOleWeeklyRun({ weekKey: active.weekKey, reachedRound: active.roundIndex, isChampion: false, clubName: club.name, clubShort: club.shortName });
    }
  }, [active?.mode, active?.weekKey, active?.roundIndex, club.name, club.shortName]);

  // Liga da Semana: registra o RESULTADO FINAL (campeão/eliminado) da campanha semanal.
  useEffect(() => {
    if (!flash?.weekKey) return;
    const reached = flash.outcome === 'champion' ? 4 : Math.max(0, LIGA_OLE_ROUNDS.indexOf(flash.reachedRound as (typeof LIGA_OLE_ROUNDS)[number]));
    recordLigaOleWeeklyRun({ weekKey: flash.weekKey, reachedRound: reached, isChampion: flash.outcome === 'champion', clubName: flash.clubName, clubShort: club.shortName });
  }, [flash?.weekKey, flash?.outcome, flash?.reachedRound, flash?.clubName, club.shortName]);

  // Leaderboard da semana + meu id (pra destacar minha linha). Recarrega ao mudar de fase.
  useEffect(() => {
    let alive = true;
    fetchLigaOleWeeklyLeaderboard(weekKey, 20).then((r) => { if (alive) setBoard(r); });
    currentManagerId().then((id) => { if (alive) setMyId(id); });
    return () => { alive = false; };
  }, [weekKey, flash?.weekKey, active?.roundIndex]);

  const createLeague = async (mode: 'classic' | 'weekly') => {
    setError(null);
    setBusy(true);
    try {
      const myManagerId = await currentManagerId();
      const norm = (s: string | null | undefined) => String(s ?? '').trim().toLowerCase();
      const managerTeam: LigaOleTeam = { id: 'manager', name: club.name, short: club.shortName, overall: managerOverall, isManager: true };
      const seed = mode === 'weekly' ? `ligaole-week-${weekKey}` : `ligaole-${club.shortName}-${Date.now()}`;
      let teams: LigaOleTeam[];

      if (mode === 'weekly') {
        // CAMPO CANÔNICO de 32 (idêntico pra TODOS): sem auto-exclusão. O manager
        // assume o próprio slot no campo (ou troca o último, se não estiver nele).
        const field = await fetchLigaOleRivals({ count: 32, seed });
        if (field.length < 32) {
          setError(L('Faltam managers para a Liga da Semana.', 'Not enough managers for the League of the Week.'));
          setBusy(false);
          return;
        }
        let slot = myManagerId ? field.findIndex((t) => t.managerId && t.managerId === myManagerId) : -1;
        if (slot < 0) slot = field.findIndex((t) => norm(t.short) === norm(club.shortName) || norm(t.name) === norm(club.name));
        if (slot < 0) slot = field.length - 1;
        field[slot] = managerTeam;
        teams = field;
      } else {
        // CLÁSSICA: 31 rivais sorteados em volta do manager (bracket próprio).
        const rivals = await fetchLigaOleRivals({ excludeShort: club.shortName, excludeName: club.name, excludeManagerId: myManagerId, count: 31, seed });
        if (rivals.length < 31) {
          setError(L('Os 31 rivais não chegaram. Tente de novo.', "The 31 rivals didn't show up. Try again."));
          setBusy(false);
          return;
        }
        // REVANCHE: força o nêmesis no chaveamento se não tiver caído no sorteio.
        if (nemesis && !rivals.some((r) => r.id === nemesis.id)) {
          rivals[rivals.length - 1] = { id: nemesis.id, name: nemesis.name, short: nemesis.short, overall: nemesis.overall, managerId: nemesis.managerId };
        }
        teams = [managerTeam, ...rivals];
      }

      const built = createLigaOle({ teams, managerTeamId: 'manager', seed });
      dispatch({ type: 'CREATE_LIGA_OLE', liga: built, mode, weekKey: mode === 'weekly' ? weekKey : undefined });
      setWager(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : L('Falha ao criar a liga.', 'Failed to create the league.'));
    } finally {
      setBusy(false);
    }
  };

  const playNext = async () => {
    if (!active) return;
    const opp = managerOpponent(active);
    if (!opp) return;
    setBusy(true);
    try {
      const roster = await fetchOpponentRoster({ clubName: opp.name, clubShort: opp.short });
      const stub: OpponentStub = {
        id: `ligaole-${opp.id}`,
        name: opp.name,
        shortName: opp.short,
        strength: opp.overall,
        genesisAwayPlayers: roster?.players,
        formationScheme: roster?.formationScheme ?? '4-3-3',
        supporterCrestUrl: null,
      };
      dispatch({ type: 'ADMIN_PATCH_NEXT_FIXTURE', partial: { opponent: stub, awayName: stub.name } });
      dispatch({ type: 'START_LIGA_OLE_MATCH', opponentId: opp.id, wager: Math.min(wager, balance) });
      navigate('/match/quick');
    } catch (e) {
      setError(e instanceof Error ? e.message : L('Falha ao montar a partida.', 'Failed to set up the match.'));
      setBusy(false);
    }
  };

  const reset = () => dispatch({ type: 'RESET_LIGA_OLE' });
  const dismissFlash = () => dispatch({ type: 'DISMISS_LIGA_OLE_RESULT' });
  const opp = active ? managerOpponent(active) : null;
  const mult = dinastiaMultiplier(titles);
  const premioDe = (i: number) => Math.round(ligaOleRoundReward(i).amount * mult);
  const exp = (n: number) => `${n.toLocaleString(LOCALE)} EXP`;
  const erro = error && <p role="alert" className="border-l-[5px] border-baixa bg-concreto px-4 py-3 text-[15px] text-papel">{error}</p>;
  const comoFunciona = (
    <Dobra titulo={L('Como funciona', 'How it works')}>
      <RegrasRua
        itens={[
          L('Você e 31 clubes de managers reais.', 'You and 31 clubs from real managers.'),
          L('Cinco fases. Empate vai para os pênaltis.', 'Five rounds. Draws go to penalties.'),
          L('Na Liga da Semana, a chave é igual para todos.', 'In the League of the Week, the bracket is the same for everyone.'),
          L('Cada título aumenta o prêmio em 12%, até dobrar.', 'Each title raises the prize by 12%, up to double.'),
        ]}
      />
      <div className="flex flex-col gap-1.5">
        {LIGA_OLE_ROUNDS.map((r, i) => (
          <div key={r} className="flex min-h-[44px] items-center justify-between gap-3 border-b border-linha px-1">
            <span className="text-[16px] text-papel">{roundLabel(r)}</span>
            <span className="font-impact text-[19px] text-ouro-27 tabular-nums">{exp(premioDe(i))}</span>
          </div>
        ))}
      </div>
    </Dobra>
  );

  // ─── SEM CAMPANHA: arte, prêmio e botão ───────────────────────────────────
  if (!active) {
    return (
      <div className={COLUNA_DA_LIGA}>
        <TopoPagina
          titulo="Liga Olé"
          linha={flash?.outcome === 'eliminated' ? L(`Você caiu: ${roundLabel(flash.reachedRound)}.`, `You went out: ${roundLabel(flash.reachedRound)}.`) : L('32 clubes. Perdeu, acabou.', "32 clubs. Lose and you're out.")}
          arte="copa"
          foco="50% 30%"
          voltar="/ligas"
          aside={titles > 0 ? <span className="flex min-h-12 items-center gap-2 bg-ouro-27 px-3 font-impact text-[18px] uppercase leading-none text-asfalto-27"><Crown className="h-5 w-5" aria-hidden />{dinastiaLabel(titles)}</span> : undefined}
        />
        {ligaOleMoment && (
          <MomentShareCard
            moment={ligaOleMoment}
            clubName={flash!.clubName}
            highlight={bestPlayer ? { label: L('Craque', 'Star'), name: bestPlayer.name, detail: `OVR ${bestPlayer.ovr}` } : null}
            referralCode={referralCode}
            ctaLabel={flash!.outcome === 'champion' ? L('CRIE SEU TIME AGORA', 'CREATE YOUR TEAM NOW') : L('VEM TENTAR TAMBÉM', 'COME GIVE IT A TRY')}
          />
        )}
        <PremioRua rotulo={L('Título', 'Title')} valor={exp(premioDe(LIGA_OLE_ROUNDS.length - 1))} />
        {erro}
        <BotaoRua disabled={busy} onClick={() => createLeague('classic')} className="min-h-[64px] w-full text-[26px]">
          {busy ? L('Sorteando…', 'Drawing…') : flash ? L('Jogar de novo', 'Play again') : L('Jogar', 'Play')}
        </BotaoRua>
        <BotaoRua variante="contorno" disabled={busy} onClick={() => createLeague('weekly')} className="w-full">
          {L('Liga da Semana', 'League of the Week')}
        </BotaoRua>
        {nemesis && (
          <p className="border-l-[5px] border-papel bg-concreto px-4 py-3 text-[16px] leading-snug text-papel">
            {L('Revanche: ', 'Rematch: ')}<strong>{nemesis.name}</strong> {L('volta na próxima.', 'is back next time.')}
          </p>
        )}
        <div className="flex min-w-0 flex-col">
          <WeeklyLeaderboard rows={board} myId={myId} />
          {comoFunciona}
        </div>
        {flash && (
          <button type="button" onClick={dismissFlash} className="min-h-[48px] self-center px-4 text-[16px] text-suave underline underline-offset-4 hover:text-papel">
            {L('Fechar resultado', 'Dismiss result')}
          </button>
        )}
      </div>
    );
  }

  // ─── CAMPANHA ATIVA: a tela é o próximo jogo ──────────────────────────────
  const fase = LIGA_OLE_ROUNDS[active.roundIndex];
  const staked = Math.min(wager, balance);
  const chips = [0, ...[10_000, 50_000, 250_000, 1_000_000].filter((v) => v <= balance)];
  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo={roundLabel(fase)}
        linha={active.mode === 'weekly' ? L('Liga da Semana', 'League of the Week') : 'Liga Olé'}
        arte="amigo"
        foco="50% 30%"
        voltar="/ligas"
        className="min-h-[190px]"
      />
      <BarraSegmentos valor={active.roundIndex + 1} max={LIGA_OLE_ROUNDS.length} segmentos={LIGA_OLE_ROUNDS.length} tom="ouro" />
      <Convocacao
        ariaLabel={L(`${roundLabel(fase)}: ${club.name} contra ${opp?.name ?? '—'}`, `${roundLabel(fase)}: ${club.name} vs ${opp?.name ?? '—'}`)}
        home={club.name}
        homeForca={managerOverall}
        away={opp?.name ?? '—'}
        awayForca={opp?.overall}
        tag={opp && nemesis && opp.id === nemesis.id ? <span className="self-end bg-papel px-2.5 py-1.5 font-impact text-[17px] uppercase leading-none text-asfalto-27">{L('Revanche', 'Rematch')}</span> : undefined}
      >
        {/* A provocação do técnico rival — determinística por time (mesma cara sempre). */}
        {opp && <p className="border-t-2 border-linha pt-3 font-voz text-[24px] leading-[1.05] text-papel">“{personaLine(opp.id, 'pre', fase)}”</p>}
      </Convocacao>
      {erro}
      <BotaoRua disabled={busy || !opp} onClick={() => setPreviewOpen(true)} className="min-h-[64px] w-full text-[26px]">
        {busy ? L('Preparando…', 'Preparing…') : L('Jogar', 'Play')}
      </BotaoRua>
      <PremioRua rotulo={ligaOleRoundReward(active.roundIndex).isChampion ? L('Título', 'Title') : L('Se vencer', 'If you win')} valor={exp(premioDe(active.roundIndex))} />

      <div className="flex min-w-0 flex-col">
        <Dobra titulo={L('Apostar', 'Bet')} valor={staked > 0 ? exp(staked) : undefined}>
          <p className="px-1 text-[16px] text-papel">
            {staked > 0
              ? L(`Vitória paga ${exp(staked * 2)}. Derrota perde tudo.`, `A win pays ${exp(staked * 2)}. A loss takes it all.`)
              : L(`Vitória paga o dobro. Você tem ${formatCompactNumber(balance)}.`, `A win pays double. You have ${formatCompactNumber(balance)}.`)}
          </p>
          <div className="flex flex-wrap gap-2">
            {chips.map((v) => (
              <button
                key={v}
                type="button"
                disabled={busy}
                onClick={() => setWager(v)}
                aria-pressed={staked === v}
                className={cn('min-h-[48px] px-4 font-impact text-[18px] uppercase leading-none', staked === v ? 'bg-papel text-asfalto-27' : 'border-2 border-linha text-papel hover:border-papel')}
              >
                {v === 0 ? L('Sem aposta', 'No bet') : formatCompactNumber(v)}
              </button>
            ))}
          </div>
        </Dobra>
        <Dobra titulo={L('A chave', 'The bracket')}>
          <BracketCompact key={active.roundIndex} liga={active} />
        </Dobra>
        <WeeklyLeaderboard rows={board} myId={myId} />
        {comoFunciona}
      </div>
      <button type="button" onClick={reset} className="min-h-[48px] self-center px-4 text-[16px] text-suave underline underline-offset-4 hover:text-papel">
        {L('Desistir', 'Quit')}
      </button>

      {previewOpen && opp && (
        <LigaOlePreviewModal
          opponentName={opp.name}
          opponentShort={opp.short}
          opponentOverall={opp.overall}
          busy={busy}
          onCancel={() => setPreviewOpen(false)}
          onConfirm={() => {
            setPreviewOpen(false);
            void playNext();
          }}
          onGoToMarket={() => {
            setPreviewOpen(false);
            navigate('/mercado/transfer');
          }}
        />
      )}
    </div>
  );
}
