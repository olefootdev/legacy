import { cn } from '@/lib/utils';
import { useGameDispatch, useGameStore } from '@/game/store';
import { formatExp } from '@/systems/economy';
import { useEffect, useMemo, useState } from 'react';
import { MISSION_CATALOG } from '@/progression/missions/catalog';
import { useProgressionStore } from '@/progression/progressionStore';
import type { MissionDef, MissionEvent, MissionKind } from '@/progression/types';
import { CAREER_TIERS, computeCareerTier } from '@/systems/careerTiers';
import { chaveDoResgate } from '@/progression/missions/chaveDoResgate';
import { MISSION_BY_ID } from '@/progression/missions/catalog';
import { Dobra, LinhaPorta, SecaoRua, TopoPagina } from '@/components/ui';
import { MissoesRua } from '@/components/home/rua/MissoesRua';
import { PrimeiraSemanaCard } from '@/carreira/PrimeiraSemanaCard';
import { L } from '@/i18n/L';

interface MissionStub {
  id: string;
  title: string;
  desc: string;
  reward: number;
  status: 'available' | 'in_progress' | 'completed' | 'locked';
  target: number;
  distinctDone?: string[];
  trackEvents: readonly MissionEvent[];
  progress?: { current: number; total: number };
  kind: MissionKind;
  minTier?: number;
}

const EVENT_LABELS: Record<MissionEvent, string> = {
  session_login: L('fazer login', 'log in'),
  screen_home: L('abrir Home', 'open Home'),
  screen_team: L('abrir Meu Time', 'open My Team'),
  screen_team_valores: L('abrir Valores do elenco', 'open Squad Values'),
  screen_mercado_vivo: L('abrir o Mercado ao Vivo', 'open the Live Market'),
  screen_wallet: L('abrir Wallet', 'open Wallet'),
  screen_city: L('abrir Cidade', 'open City'),
  screen_transfer: L('abrir Transfer', 'open Transfer'),
  screen_store: L('abrir Loja', 'open Store'),
  screen_club_hub: L('abrir Clube', 'open Club'),
  screen_competition_hub: L('abrir Competição', 'open Competition'),
  screen_market_hub: L('abrir Mercado', 'open Market'),
  screen_help_hub: L('abrir Ajuda', 'open Help'),
  match_started: L('iniciar partida', 'start a match'),
  match_completed: L('completar partida', 'complete a match'),
  match_won: L('vencer partida', 'win a match'),
  goal_scored: L('marcar gol', 'score a goal'),
  lineup_saved: L('salvar escalação', 'save lineup'),
  structure_upgraded: L('evoluir estrutura', 'upgrade a structure'),
  store_purchase: L('comprar na loja', 'buy in the store'),
  transfer_listed: L('listar no transfer', 'list on transfer'),
  training_session: L('fazer sessão de treino', 'do a training session'),
  fast_match_completed: L('completar partida rápida', 'complete a quick match'),
  mission_claimed: L('resgatar missão', 'claim a mission'),
};

export function Missions() {
  const dispatch = useGameDispatch();
  const finance = useGameStore((s) => s.finance);
  const ensureResets = useProgressionStore((s) => s.ensureResets);
  const claimMission = useProgressionStore((s) => s.claimMission);
  const runtime = useProgressionStore((s) => s.missions);
  // O cargo vem do EXP da carreira no save do jogo (o store de progressão ficava sempre em 0).
  const expLifetimeEarned = finance.expLifetimeEarned ?? 0;
  const resgatadas = useGameStore((s) => s.missoesResgatadas);
  const currentTier = useMemo(() => computeCareerTier(expLifetimeEarned), [expLifetimeEarned]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const diarias = useGameStore((s) => s.dailyChallenges?.challenges);

  useEffect(() => {
    ensureResets();
    if (!diarias?.length) dispatch({ type: 'RESET_DAILY_CHALLENGES' });
  }, [ensureResets, diarias, dispatch]);

  const missions = useMemo<MissionStub[]>(() => {
    return MISSION_CATALOG.map((def: MissionDef) => {
      const isLocked = (def.minTier ?? 1) > currentTier.id;
      const st0 = runtime[def.id] ?? { progress: 0, claimed: false, distinctDone: [] };
      const jaPaga = (resgatadas ?? []).includes(chaveDoResgate(def));
      const st = jaPaga ? { ...st0, claimed: true, progress: Math.max(st0.progress, def.targetCount) } : st0;
      const status: MissionStub['status'] = isLocked
        ? 'locked'
        : st.claimed
        ? 'completed'
        : st.progress > 0
        ? 'in_progress'
        : 'available';
      return {
        id: def.id,
        title: def.title,
        desc: def.description,
        reward: def.rewardExp,
        status,
        target: def.targetCount,
        distinctDone: st.distinctDone ?? [],
        trackEvents: def.trackEvents,
        progress: { current: st.progress, total: def.targetCount },
        kind: def.kind,
        minTier: def.minTier,
      };
    });
  }, [runtime, currentTier.id, resgatadas]);

  const completeMission = (m: MissionStub) => {
    if ((m.progress?.current ?? 0) >= m.target) {
      const def = MISSION_BY_ID.get(m.id);
      const chave = def ? chaveDoResgate(def) : m.id;
      if ((resgatadas ?? []).includes(chave)) return;
      const ok = claimMission(m.id);
      if (ok) {
        dispatch({
          type: 'CLAIM_MISSION_REWARD',
          chave,
          amount: m.reward,
          historySource: L(`Missão: ${m.title}`, `Mission: ${m.title}`),
        });
        setFeedback(L(`Missão concluída: +${formatExp(m.reward)} EXP`, `Mission complete: +${formatExp(m.reward)} EXP`));
        setTimeout(() => setFeedback(null), 4000);
      }
      return;
    }
    const missingCount = m.target - (m.progress?.current ?? 0);
    const missingDistinct = m.trackEvents
      .filter((evt) => !new Set(m.distinctDone ?? []).has(evt))
      .map((evt) => EVENT_LABELS[evt])
      .slice(0, 3);
    const missingText =
      missingDistinct.length > 0
        ? L(`Falta: ${missingDistinct.join(', ')}.`, `Missing: ${missingDistinct.join(', ')}.`)
        : L(`Faltam ${missingCount}.`, `${missingCount} to go.`);
    setFeedback(L(`Você está chegando lá. ${missingText}`, `You're getting there. ${missingText}`));
    setTimeout(() => setFeedback(null), 5000);
  };

  const pronta = (m: MissionStub) => m.status !== 'completed' && m.status !== 'locked' && (m.progress?.current ?? 0) >= m.target;
  const pct = (m: MissionStub) => Math.min(1, (m.progress?.current ?? 0) / Math.max(1, m.target));
  const prontas = missions.filter(pronta);
  const abertas = missions.filter((m) => !pronta(m) && (m.status === 'in_progress' || m.status === 'available')).sort((a, b) => pct(b) - pct(a));
  const feitas = missions.filter((m) => m.status === 'completed');
  const trancadas = missions.filter((m) => m.status === 'locked');

  const linha = (m: MissionStub) => (
    <li key={m.id} className={cn('flex min-h-[68px] min-w-0 items-center gap-3 border-b-2 border-linha py-2.5', (m.status === 'completed' || m.status === 'locked') && 'opacity-60')}>
      <div className="flex min-w-0 grow flex-col gap-1">
        <span className="font-impact text-[20px] uppercase leading-[1.1] text-papel">{m.title}</span>
        <span className="text-[14px] leading-snug text-suave">
          {m.status === 'locked' ? L(`Abre no cargo ${CAREER_TIERS.find((t) => t.id === m.minTier)?.name ?? m.minTier}`, `Opens at rank ${CAREER_TIERS.find((t) => t.id === m.minTier)?.name ?? m.minTier}`) : m.desc}
        </span>
        {m.status === 'in_progress' && !pronta(m) ? <span aria-hidden className="mt-1 h-2 max-w-[220px] bg-fio"><span className="block h-full bg-rua" style={{ width: `${pct(m) * 100}%` }} /></span> : null}
      </div>
      {pronta(m) ? (
        <button type="button" onClick={() => completeMission(m)} className="min-h-[52px] shrink-0 bg-ouro-27 px-4 font-impact text-[19px] uppercase leading-none text-asfalto-27">{L('Pegar', 'Claim')} +{formatExp(m.reward)}</button>
      ) : (
        <span className="shrink-0 font-impact text-[19px] text-ouro-27 tabular-nums">{m.status === 'completed' ? '✓' : `+${formatExp(m.reward)}`}</span>
      )}
    </li>
  );

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6 px-3.5 pb-8">
      <TopoPagina titulo={L('Missões', 'Missions')} arte="missoes" voltar="/manager" aside={prontas.length ? <span className="bg-ouro-27 px-3 py-2 font-impact text-[18px] uppercase leading-none text-asfalto-27">{L(prontas.length === 1 ? '1 pronta' : `${prontas.length} prontas`, `${prontas.length} ready`)}</span> : undefined} />
      {feedback ? <p role="status" className="bg-cal px-4 py-3 font-impact text-[19px] leading-tight text-asfalto-27">{feedback}</p> : null}

      {prontas.length ? (
        <section className="flex flex-col" aria-label={L('Prontas', 'Ready')}>
          <SecaoRua label={L('Prontas', 'Ready')} aside={prontas.length} />
          <ul>{prontas.slice(0, 3).map(linha)}</ul>
          {prontas.length > 3 ? <Dobra titulo={L('Ver mais', 'See more')} valor={prontas.length - 3}><ul>{prontas.slice(3).map(linha)}</ul></Dobra> : null}
        </section>
      ) : null}

      <MissoesRua challenges={diarias ?? []} onClaim={(challengeId) => dispatch({ type: 'CLAIM_CHALLENGE_REWARD', challengeId })} />
      <PrimeiraSemanaCard />

      <div className="flex flex-col">
        <Dobra titulo={L('Todas', 'All')} valor={abertas.length}><ul>{abertas.map(linha)}</ul></Dobra>
        {trancadas.length ? <Dobra titulo={L('Trancadas', 'Locked')} valor={trancadas.length}><ul>{trancadas.map(linha)}</ul></Dobra> : null}
        {feitas.length ? <Dobra titulo={L('Feitas', 'Done')} valor={feitas.length}><ul>{feitas.map(linha)}</ul></Dobra> : null}
        <LinhaPorta titulo={L('Passe e eventos', 'Pass and events')} to="/eventos" />
        <LinhaPorta titulo={L('Convidar amigos', 'Invite friends')} to="/wallet/network" />
      </div>
    </div>
  );
}
