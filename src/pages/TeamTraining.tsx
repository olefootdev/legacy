import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { BotaoRua, Dobra, SecaoRua, TopoPagina } from '@/components/ui';
import { OvrSelo, VazioRua } from '@/components/clube/escada';
import { BatteryCharging, Brain, Check, Crosshair, Footprints, LayoutGrid, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useGameDispatch, useGameStore } from '@/game/store';
import { durationGainMultiplier, maxSlotsByTrainingCenter, resolveGroupPlayerIds } from '@/systems/trainingPlans';
import { overallFromAttributes } from '@/entities/player';
import {
  medicalDeptTreatmentSlots,
  trainingCenterAttributeGainMultiplier,
  trainingCenterMaxConcurrentCollectivePlans,
} from '@/clubStructures/benefits';
import { TREATMENT_PLAN_DURATION_H } from '@/systems/medicalTreatment';
import type { PlayerEntity } from '@/entities/types';
import type { TrainingPlan } from '@/game/types';
import { trackMissionEvent } from '@/progression/trackEvent';
import { L } from '@/i18n/L';
import { posLabel as rotuloPosicao } from '@/i18n/posicao';

/**
 * Fallback ESTÁVEL: `?? []` dentro de um seletor do `useGameStore`
 * (useSyncExternalStore) cria um array novo a cada leitura e joga o React num
 * laço infinito de re-render. A constante garante a mesma referência.
 */
const LISTA_VAZIA: never[] = [];


/** Os 6 cards de treino. Chaves = trainingType do reducer (válidas p/ individual e coletivo). */
type TrainingCardId = 'fisico' | 'mental' | 'tatico' | 'atributos' | 'especial' | 'descanso';
/** Quem treina: o elenco todo, um setor, ou uma seleção manual. */
type WhoMode = 'elenco' | 'setor' | 'individual';
type SectorId = 'defensivo' | 'criativo' | 'ataque';

const CARD_ORDER: TrainingCardId[] = ['fisico', 'mental', 'tatico', 'atributos', 'especial', 'descanso'];

type Gain = { t: string; down?: boolean; muted?: boolean };
type CardMeta = { label: string; icon: LucideIcon; gains: Gain[] };

/** Ganhos/custos batem 1:1 com applyTrainingToPlayer() em systems/trainingPlans.ts. */
const CARD_META: Record<TrainingCardId, CardMeta> = {
  fisico: {
    label: L('Físico', 'Physical'), icon: Zap,
    gains: [{ t: L('+2 Físico', '+2 Physical') }, { t: L('+1 Velocidade', '+1 Pace') }, { t: L('−4 Cansaço', '−4 Fatigue') }],
  },
  mental: {
    label: 'Mental', icon: Brain,
    gains: [{ t: L('+2 Mental', '+2 Mental') }, { t: L('+2 Confiança', '+2 Confidence') }, { t: L('+6 Cansaço', '+6 Fatigue'), down: true }],
  },
  tatico: {
    label: L('Tático', 'Tactical'), icon: LayoutGrid,
    gains: [{ t: L('+2 Tático', '+2 Tactical') }, { t: L('+1 Marcação', '+1 Marking') }, { t: L('+7 Cansaço', '+7 Fatigue'), down: true }],
  },
  atributos: {
    label: L('Técnico', 'Technical'), icon: Footprints,
    gains: [{ t: L('+1 Passe', '+1 Passing') }, { t: L('+1 Drible', '+1 Dribbling') }, { t: L('+1 Finalização', '+1 Finishing') }, { t: L('+8 Cansaço', '+8 Fatigue'), down: true }],
  },
  especial: {
    label: L('Ataque', 'Attack'), icon: Crosshair,
    gains: [{ t: L('+2 Finalização', '+2 Finishing') }, { t: L('+1 Passe', '+1 Passing') }, { t: L('+1 Drible', '+1 Dribbling') }, { t: L('+8 Cansaço', '+8 Fatigue'), down: true }],
  },
  descanso: {
    label: L('Descanso', 'Rest'), icon: BatteryCharging,
    gains: [{ t: L('−25 Cansaço', '−25 Fatigue') }, { t: L('−8 Lesão', '−8 Injury') }, { t: L('Sem evolução', 'No growth'), muted: true }],
  },
};

const SECTOR_ORDER: SectorId[] = ['defensivo', 'criativo', 'ataque'];
const SECTOR_META: Record<SectorId, string> = {
  defensivo: L('Defesa', 'Defence'),
  criativo: L('Meio', 'Midfield'),
  ataque: L('Ataque', 'Attack'),
};

/** A mesma régua do selo "N cansados" do Clube. */
const CANSADO = 70;

// --- Labels usados apenas p/ renderizar planos já em curso (inclui tipos antigos) ---
const RUNNING_TYPE_LABEL: Record<string, string> = {
  fisico: L('Físico', 'Physical'), mental: 'Mental', tatico: L('Tático', 'Tactical'),
  atributos: L('Técnico', 'Technical'), especial: L('Ataque', 'Attack'),
  formacao: L('Formação', 'Shape'), empatia: L('Empatia', 'Empathy'), descanso: L('Descanso', 'Rest'),
};
const GROUP_LABEL: Record<string, string> = {
  defensivo: L('Defesa', 'Defence'), criativo: L('Meio', 'Midfield'), ataque: L('Ataque', 'Attack'), all: L('Time todo', 'Whole team'),
};

function trainingTypeLabel(p: TrainingPlan): string {
  return RUNNING_TYPE_LABEL[p.trainingType] ?? p.trainingType;
}

function planDisplayName(p: TrainingPlan, rosterById: Record<string, PlayerEntity | undefined>): string {
  if (p.mode === 'coletivo') {
    return GROUP_LABEL[p.group] ?? p.group;
  }
  const names = p.playerIds.map((id) => rosterById[id]?.name).filter(Boolean) as string[];
  if (names.length === 0) return '—';
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]!} + ${names[1]!}`;
  return `${names[0]!}, ${names[1]!} +${names.length - 2}`;
}

/** Relógio regressivo até `endAtIso` (segundos cheios). */
function formatCountdownRemaining(msRemaining: number): string {
  const sec = Math.max(0, Math.floor(msRemaining / 1000));
  const pad = (n: number) => n.toString().padStart(2, '0');
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (d > 0) return `${d}d ${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** Cor da barra de cansaço: baixa (alto), aviso (médio), papel (descansado). */
function fatigueRail(fatigue: number): string {
  if (fatigue >= 35) return 'var(--color-baixa)';
  if (fatigue >= 20) return 'var(--color-warning)';
  return 'var(--color-papel)';
}

export function TeamTraining() {
  const dispatch = useGameDispatch();
  const players = useGameStore((s) => s.players);
  const playerHealth = useGameStore((s) => s.playerHealth);
  const structures = useGameStore((s) => s.structures);
  const plans = useGameStore((s) => s.manager.trainingPlans);
  const treatmentPlans = useGameStore((s) => s.manager.treatmentPlans ?? LISTA_VAZIA);

  const [trainingType, setTrainingType] = useState<TrainingCardId>('fisico');
  const [who, setWho] = useState<WhoMode>('elenco');
  const [sector, setSector] = useState<SectorId>('defensivo');
  const [selectedPlayers, setSelectedPlayers] = useState<string[]>([]);
  const [durationHours, setDurationHours] = useState(24);

  const ctLevel = structures.training_center ?? 1;
  const medLevel = structures.medical_dept ?? 1;
  const slots = maxSlotsByTrainingCenter(ctLevel);
  const maxColl = trainingCenterMaxConcurrentCollectivePlans(ctLevel);
  const boosterPct = Math.round((trainingCenterAttributeGainMultiplier(ctLevel) - 1) * 100);
  const durMult = durationGainMultiplier(durationHours);
  const runningCollective = plans.filter((p) => p.status === 'running' && p.mode === 'coletivo').length;
  const treatSlots = medicalDeptTreatmentSlots(medLevel);
  const runningTreat = treatmentPlans.filter((p) => p.status === 'running');

  // Modo/grupo derivados da escolha "quem treina" — mantém o dispatch idêntico ao anterior.
  const mode: 'individual' | 'coletivo' = who === 'individual' ? 'individual' : 'coletivo';
  const group: 'defensivo' | 'criativo' | 'ataque' | 'all' = who === 'elenco' ? 'all' : who === 'setor' ? sector : 'all';

  // Mostra SEMPRE o elenco inteiro (não esconde ninguém). Antes filtrava por
  // outForMatches, que num save com dado de saúde desalinhado esvaziava a lista.
  // Lesão/suspensão vira só um selo informativo — nunca some da lista.
  const roster = useMemo(
    () => Object.values(players).sort((a, b) => a.num - b.num),
    [players],
  );

  /** Selo informativo de indisponibilidade (não bloqueia treino). */
  const availabilityTag = (p: PlayerEntity): string | null => {
    const h = playerHealth?.[p.id];
    const out = h ? h.outForMatches : (p.outForMatches ?? 0);
    const susp = h ? (h.suspendedMatches ?? 0) : 0;
    if (susp > 0) return L('Suspenso', 'Suspended');
    if (out > 0) return L('Lesionado', 'Injured');
    return null;
  };

  const sectorCounts = useMemo(
    () => ({
      defensivo: resolveGroupPlayerIds(players, 'defensivo').length,
      criativo: resolveGroupPlayerIds(players, 'criativo').length,
      ataque: resolveGroupPlayerIds(players, 'ataque').length,
    }),
    [players],
  );
  const collectiveTargetIds = useMemo(() => {
    if (mode !== 'coletivo') return [];
    return resolveGroupPlayerIds(players, group);
  }, [mode, players, group]);

  const running = plans.filter((p) => p.status === 'running');

  const runningPlansKey = useMemo(
    () =>
      plans
        .filter((p) => p.status === 'running')
        .map((p) => `${p.id}:${p.endAt}`)
        .sort()
        .join('|'),
    [plans],
  );

  const [countdownNowMs, setCountdownNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!runningPlansKey) return;
    setCountdownNowMs(Date.now());
    const id = window.setInterval(() => setCountdownNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [runningPlansKey]);

  const canStartTraining = who === 'individual' ? selectedPlayers.length > 0 : collectiveTargetIds.length > 0;

  const togglePlayer = (id: string) => {
    setSelectedPlayers((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= slots) return prev;
      return [...prev, id];
    });
  };

  const startTraining = () => {
    if (!canStartTraining) return;
    dispatch({
      type: 'START_TEAM_TRAINING_PLAN',
      mode,
      trainingType,
      playerIds: selectedPlayers,
      group,
      durationHours,
    });
    trackMissionEvent('training_session');
    setSelectedPlayers([]);
  };

  const completeDueNow = () => dispatch({ type: 'COMPLETE_DUE_TRAININGS' });
  const startTreatment = (playerId: string) => dispatch({ type: 'START_TREATMENT_PLAN', playerId });

  const ocupados = new Set(running.flatMap((p) => p.playerIds));
  /** O mesmo teste do reducer: sem vaga, o botão avisa em vez de falhar calado. */
  const semVaga = (tipo: TrainingCardId, modo: 'individual' | 'coletivo', ids: string[]) =>
    running.filter((p) => p.trainingType === tipo).length >= slots ||
    (modo === 'coletivo' && runningCollective >= maxColl) ||
    (ids.length > 0 && ids.every((id) => ocupados.has(id)));
  const travado = semVaga(trainingType, mode, who === 'individual' ? selectedPlayers : collectiveTargetIds);

  const cansados = roster.filter((p) => (p.fatigue ?? 0) >= CANSADO && !ocupados.has(p.id));
  const descansoModo: 'individual' | 'coletivo' = cansados.length > slots ? 'coletivo' : 'individual';
  const podeDescansar = cansados.length > 0 && !semVaga('descanso', descansoModo, cansados.map((p) => p.id));
  const descansar = () => {
    dispatch({
      type: 'START_TEAM_TRAINING_PLAN',
      mode: descansoModo,
      trainingType: 'descanso',
      playerIds: cansados.map((p) => p.id),
      group: 'all',
      durationHours: 24,
    });
    trackMissionEvent('training_session');
  };
  const algumPronto = running.some((p) => new Date(p.endAt).getTime() <= countdownNowMs);

  return (
    <div className="w-full max-w-[100vw] min-w-0 mx-auto overflow-x-hidden pb-14">
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 px-3 sm:px-4">
        <TopoPagina titulo={L('Treino', 'Training')} arte="treino" foco="58% 30%" voltar="/clube" className="min-h-[170px] gap-2" />

        {podeDescansar ? (
          <section className="flex min-w-0 items-center justify-between gap-3 border-2 border-baixa bg-concreto p-3">
            <p className="min-w-0 font-impact text-[22px] uppercase leading-none text-papel">
              <span className="text-[34px] text-baixa tabular-nums">{cansados.length}</span> {cansados.length === 1 ? L('cansado', 'tired') : L('cansados', 'tired')}
            </p>
            <BotaoRua onClick={descansar} className="shrink-0">{L('Descansar', 'Rest')}</BotaoRua>
          </section>
        ) : null}

        {running.length > 0 ? (
          <section className="flex flex-col gap-2" aria-label={L('Treinando agora', 'Training now')}>
            <ul className="flex flex-col gap-px bg-linha">
              {running.map((p) => {
                const remainingMs = new Date(p.endAt).getTime() - countdownNowMs;
                const done = remainingMs <= 0;
                return (
                  <li key={p.id} className="flex min-h-[60px] min-w-0 items-center justify-between gap-3 bg-concreto px-3 py-2">
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="font-impact text-[20px] uppercase leading-none text-papel">{trainingTypeLabel(p)}</span>
                      <span className="truncate text-[14px] leading-none text-suave">{planDisplayName(p, players)}</span>
                    </span>
                    <span className={cn('shrink-0 font-impact text-[24px] leading-none tabular-nums', done ? 'text-rua' : 'text-papel')}>
                      {done ? L('Pronto', 'Done') : formatCountdownRemaining(remainingMs)}
                    </span>
                  </li>
                );
              })}
            </ul>
            {algumPronto ? <BotaoRua onClick={completeDueNow}>{L('Concluir', 'Complete')}</BotaoRua> : null}
          </section>
        ) : null}

        {/* 1 · o quê */}
        <section className="flex flex-col gap-3" aria-label={L('O que treinar', 'What to train')}>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {CARD_ORDER.map((id) => {
              const { icon: Icon, label } = CARD_META[id];
              const sel = trainingType === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTrainingType(id)}
                  aria-pressed={sel}
                  className={cn(
                    'flex min-h-[92px] min-w-0 flex-col items-center justify-center gap-2 border-[3px] bg-concreto px-1 focus-visible:outline-2 focus-visible:outline-rua',
                    sel ? 'border-rua text-rua' : 'border-transparent text-papel hover:border-linha',
                  )}
                >
                  <Icon className="h-8 w-8" aria-hidden />
                  <span className="font-impact text-[18px] uppercase leading-none">{label}</span>
                </button>
              );
            })}
          </div>
          <p className="flex min-h-[20px] flex-wrap gap-x-4 gap-y-1 font-impact text-[17px] uppercase leading-none">
            {CARD_META[trainingType].gains.map((g) => (
              <span key={g.t} className={g.muted ? 'text-mudo' : g.down ? 'text-baixa' : 'text-alta'}>{g.t}</span>
            ))}
          </p>
        </section>

        {/* 2 · quem */}
        <section className="flex flex-col gap-2" aria-label={L('Quem treina', 'Who trains')}>
          <div className="grid grid-cols-3 gap-2">
            <Opcao ativa={who === 'elenco'} onClick={() => setWho('elenco')}>{L('Todos', 'All')}</Opcao>
            <Opcao ativa={who === 'setor'} onClick={() => setWho('setor')}>{L('Setor', 'Unit')}</Opcao>
            <Opcao ativa={who === 'individual'} onClick={() => setWho('individual')}>{L('Escolher', 'Pick')}</Opcao>
          </div>

          {who === 'setor' && (
            <div className="grid grid-cols-3 gap-2">
              {SECTOR_ORDER.map((id) => (
                <Opcao key={id} ativa={sector === id} onClick={() => setSector(id)}>
                  {SECTOR_META[id]} <span className="text-suave tabular-nums">{sectorCounts[id]}</span>
                </Opcao>
              ))}
            </div>
          )}

          {who === 'individual' && (roster.length === 0 ? (
            <VazioRua frase={L('Ninguém no elenco.', 'Nobody in the squad.')} acao={{ label: L('Contratar', 'Sign'), to: '/mercado/transfer' }} />
          ) : (
            <>
              <SecaoRua label={L('Quem?', 'Who?')} aside={`${selectedPlayers.length}/${slots}`} />
              <div className="flex max-h-[min(22rem,46dvh)] flex-col gap-px overflow-y-auto overscroll-y-contain bg-linha [scrollbar-gutter:stable]">
                {roster.map((p) => {
                  const active = selectedPlayers.includes(p.id);
                  const disabled = !active && selectedPlayers.length >= slots;
                  const fatigue = playerHealth?.[p.id]?.fatigue ?? p.fatigue;
                  const tag = availabilityTag(p);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePlayer(p.id)}
                      disabled={disabled}
                      aria-pressed={active}
                      className={cn(
                        'flex min-h-[64px] shrink-0 items-center gap-3 px-2 text-left disabled:cursor-not-allowed disabled:opacity-40',
                        active ? 'bg-asfalto-27 outline outline-2 -outline-offset-2 outline-rua' : 'bg-asfalto-27 hover:bg-concreto',
                      )}
                    >
                      <OvrSelo ovr={overallFromAttributes(p.attrs, p.pos)} className="h-11 w-11 text-[22px]" />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="truncate font-voz text-[21px] leading-none text-papel">{p.name}</span>
                        <span className="text-[14px] leading-none text-suave">
                          {rotuloPosicao(p.pos)}{tag ? <span className="text-baixa"> · {tag}</span> : null}
                        </span>
                      </span>
                      <span className="shrink-0 font-impact text-[18px] tabular-nums" style={{ color: fatigueRail(fatigue) }} aria-label={L(`Cansaço ${Math.round(fatigue)}%`, `Fatigue ${Math.round(fatigue)}%`)}>{Math.round(fatigue)}%</span>
                      <span className={cn('grid h-7 w-7 shrink-0 place-items-center', active ? 'bg-rua' : 'border-2 border-fio')}>
                        {active && <Check className="h-4 w-4 text-asfalto-27" strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ))}
        </section>

        {/* 3 · vai */}
        <section className="flex flex-col gap-2">
          <BotaoRua
            variante={podeDescansar || algumPronto ? 'contorno' : 'corre'}
            onClick={startTraining}
            disabled={!canStartTraining || travado}
            className="mr-1 min-h-[60px] text-[25px]"
          >
            {L('Treinar', 'Train')} · {durationHours}h
          </BotaoRua>
          {canStartTraining && travado ? <p className="text-[15px] text-suave">{L('Sem vaga: espere o treino acabar.', 'No slot: wait for training to end.')}</p> : null}
        </section>

        <div className="flex flex-col">
          <Dobra titulo={L('Duração', 'Duration')} valor={`${durationHours}h`}>
            <input id="dur" type="range" aria-label={L('Duração em horas', 'Duration in hours')} min={6} max={72} step={6} value={durationHours} onChange={(e) => setDurationHours(Number(e.target.value))} className="h-11 w-full accent-rua" />
            <p className="font-impact text-[18px] uppercase text-papel tabular-nums">
              {trainingType === 'descanso' ? L('Recuperação', 'Recovery') : L(`Ganho ×${durMult.toFixed(2)}`, `Gain ×${durMult.toFixed(2)}`)}{boosterPct > 0 ? L(` · Bônus +${boosterPct}%`, ` · Bonus +${boosterPct}%`) : ''}
            </p>
          </Dobra>
          <Dobra titulo={L('Médico', 'Medical')} valor={`${runningTreat.length}/${treatSlots}`}>
            <p className="text-[15px] text-suave">{L(`Cada tratamento leva ${TREATMENT_PLAN_DURATION_H}h.`, `Each treatment takes ${TREATMENT_PLAN_DURATION_H}h.`)}</p>
            <ul className="flex max-h-[min(20rem,44svh)] flex-col gap-px overflow-y-auto overscroll-y-contain bg-linha">
              {[...roster].sort((a, b) => (b.fatigue ?? 0) - (a.fatigue ?? 0)).map((p) => {
                const plano = runningTreat.find((t) => t.playerId === p.id);
                const full = runningTreat.length >= treatSlots;
                return (
                  <li key={`treat-${p.id}`}>
                    <button
                      type="button"
                      onClick={() => !plano && !full && startTreatment(p.id)}
                      disabled={!!plano || full}
                      className={cn('flex min-h-[52px] w-full items-center justify-between gap-2 bg-asfalto-27 px-2 text-left', !plano && full ? 'opacity-40' : 'hover:bg-concreto')}
                    >
                      <span className="min-w-0 truncate font-voz text-[20px] leading-none text-papel">{p.name}</span>
                      <span className={cn('shrink-0 font-impact text-[17px] uppercase', plano ? 'text-ouro-27' : 'text-papel')}>
                        {plano ? L('Tratando', 'Treating') : L('Tratar', 'Treat')}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Dobra>
        </div>
      </div>
    </div>
  );
}

function Opcao({ ativa, onClick, children }: { ativa: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativa}
      className={cn(
        'min-h-[52px] min-w-0 border-[3px] bg-concreto px-1 font-impact text-[19px] uppercase leading-none focus-visible:outline-2 focus-visible:outline-rua',
        ativa ? 'border-rua text-rua' : 'border-transparent text-papel hover:border-linha',
      )}
    >
      {children}
    </button>
  );
}
