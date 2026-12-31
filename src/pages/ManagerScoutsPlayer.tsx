/**
 * OLEFOOT PYTHON MODE — Painel de transparência do jogador.
 *
 * Rota: /manager/scouts/player/:playerId
 *
 * Mostra:
 *   - Header com player card (foto + nome + OVR + valor de mercado)
 *   - Stats da temporada
 *   - Status físico/moral/forma (dados locais)
 *   - Consequências ativas com explicação humana (local, consequenceViews)
 *   - Timeline cronológica: aplicação das consequências ativas nos últimos 7d
 *     (o store local não guarda as expiradas — não inventamos histórico)
 *   - Evolução de atributos (delta dos últimos 7d via playerEvolutionTimeline)
 *   - Histórico de valor de mercado (snapshots em playerEvolutionTimeline)
 *
 * Regra principal: tudo que mudou tem explicação visível. Se algum dado
 * está em fallback, o painel anuncia isso textualmente em vez de mentir.
 */
import { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  Activity,
  TrendingUp,
  TrendingDown,
  Heart,
  Clock,
  AlertOctagon,
  Sparkles,
  ShieldOff,
  Calendar,
  Target,
  Award,
  AlertTriangle,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useGameStore } from '@/game/store';
import { overallFromAttributes } from '@/entities/player';
import { formatBroFromCents } from '@/systems/economy';
import { usePlayerConsequences } from '@/hooks/useConsequences';
import type { PlayerAttributes } from '@/entities/types';
import type { PlayerEvolutionPoint } from '@/team/playerEvolutionTimeline';
import {
  buildPlayerTransparency,
  type ExplainedConsequence,
  type PlayerTimelineEvent,
  type Severity,
} from '@/systems/consequenceViews';
import { cn } from '@/lib/utils';
import { L } from '@/i18n/L';
import { BotaoRua, DEGRAU_CLASSES, Dobra, SeloRua, type Degrau } from '@/components/ui';
import { rotuloPosicao } from '@/transfer/marketFilters';

// ─── Helpers ───────────────────────────────────────────────────────

function formatTimeAgo(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diff = now - then;
  if (diff < 60_000) return L('agora', 'now');
  const m = Math.floor(diff / 60_000);
  if (m < 60) return L(`há ${m}min`, `${m}min ago`);
  const h = Math.floor(m / 60);
  if (h < 24) return L(`há ${h}h`, `${h}h ago`);
  const d = Math.floor(h / 24);
  return L(`há ${d}d`, `${d}d ago`);
}

function formatTimeLeft(ms: number): string {
  if (ms < 60_000) return '<1m';
  const tm = Math.floor(ms / 60_000);
  if (tm < 60) return `${tm}m`;
  const h = Math.floor(tm / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

/** Rótulos de tela — as chaves continuam as do schema. */
const ROTULO_ATRIBUTO: Record<keyof PlayerAttributes, string> = {
  passe: L('passe', 'passing'),
  marcacao: L('marcação', 'marking'),
  velocidade: L('velocidade', 'pace'),
  drible: L('drible', 'dribbling'),
  finalizacao: L('finalização', 'finishing'),
  fisico: L('físico', 'Physical'),
  tatico: L('tático', 'tactical'),
  mentalidade: L('mentalidade', 'mentality'),
  confianca: L('confiança', 'confidence'),
  fairPlay: L('fair play', 'fair play'),
  cabeceio: L('cabeceio', 'heading'),
  bolaParada: L('bola parada', 'set pieces'),
  penalti: L('pênalti', 'penalties'),
};

const ROTULO_DIMENSAO: Record<string, string> = {
  physical: L('Físico', 'Physical'),
  psychological: L('Cabeça', 'Mind'),
  reputational: L('Fama', 'Fame'),
  financial: L('Dinheiro', 'Money'),
};

// ─── Severity styling ──────────────────────────────────────────────
// DS 2027: verde/vermelho só como sinal de jogo (ícone/delta), nunca bloco.

const SEVERITY_STYLE: Record<Severity, { color: string; rail: string; Icon: typeof Activity }> = {
  alert: { color: 'text-baixa', rail: 'border-l-baixa', Icon: AlertOctagon },
  celebration: { color: 'text-alta', rail: 'border-l-alta', Icon: Sparkles },
  neutral: { color: 'text-suave', rail: 'border-l-linha', Icon: Activity },
  info: { color: 'text-rua', rail: 'border-l-rua', Icon: Clock },
};

const ROTULO_CLS = 'text-[14px] text-suave';

function degrauDoOvr(ovr: number): Degrau {
  if (ovr >= 90) return 'lenda';
  if (ovr >= 80) return 'respeito';
  if (ovr >= 70) return 'corre';
  return 'chao';
}

// ─── Sub-components ────────────────────────────────────────────────

function HeroCard({
  name,
  pos,
  ovr,
  marketCents,
  isUnavailable,
  outForMatches,
}: {
  name: string;
  pos: string;
  ovr: number;
  marketCents: number;
  isUnavailable: boolean;
  outForMatches: number;
}) {
  // DS 2027: a carta na escada (OVR decide o degrau) + nome na voz.
  return (
    <motion.section
      initial={{ scale: 0.97, opacity: 0, y: 8 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 280, damping: 26 }}
      className="rua-grao relative flex min-w-0 items-stretch gap-4 bg-concreto p-4 sm:gap-5 sm:p-6"
    >
      {/* OVR + POS — a carta no degrau dela */}
      <div
        className={cn(
          'flex w-[88px] shrink-0 -rotate-2 flex-col items-center justify-center gap-1 py-3 shadow-[4px_4px_0_var(--color-papel)] sm:w-[104px]',
          DEGRAU_CLASSES[degrauDoOvr(ovr)],
        )}
      >
        <div className="font-impact leading-none tabular-nums" style={{ fontSize: 'clamp(44px, 12vw, 64px)' }}>
          {ovr}
        </div>
        <div className="font-impact text-[17px] uppercase">{rotuloPosicao(pos)}</div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
        <h1 className="min-w-0 break-words font-voz leading-[0.95] text-papel" style={{ fontSize: 'clamp(32px, 9vw, 52px)' }}>
          {name}
        </h1>

        {isUnavailable && (
          <SeloRua tom="cal" className="self-start">
            <ShieldOff size={12} aria-hidden />
            {L('Indisponível', 'Unavailable')}{outForMatches > 0 ? ` · ${outForMatches}${L('P', 'M')}` : ''}
          </SeloRua>
        )}

        {marketCents > 0 && (
          <div className="flex min-w-0 items-baseline gap-2 pt-1">
            <span className="min-w-0 truncate font-spray font-black leading-none tabular-nums text-ouro-27" style={{ fontSize: 'clamp(24px, 7vw, 32px)' }}>
              {formatBroFromCents(marketCents)}
            </span>
            <span className={ROTULO_CLS}>{L('de valor', 'value')}</span>
          </div>
        )}
      </div>
    </motion.section>
  );
}

function StatusGrid({
  fatigue,
  moral,
  injuryRisk,
  formStreak,
}: {
  fatigue: number;
  moral: number;
  injuryRisk: number;
  formStreak: number;
}) {
  const cells = [
    {
      key: 'physical',
      label: L('Físico', 'Physical'),
      value: `${100 - fatigue}%`,
      hint: fatigue > 70 ? L('Exausto', 'Exhausted') : fatigue > 40 ? L('Cansado', 'Tired') : L('Pronto', 'Ready'),
      Icon: Activity,
      tone: fatigue > 70 ? 'urgent' : fatigue > 40 ? 'negative' : 'positive',
    },
    {
      key: 'morale',
      label: L('Moral', 'Morale'),
      value: `${moral}%`,
      hint: moral >= 70 ? L('Confiante', 'Confident') : moral < 40 ? L('Abalado', 'Shaken') : L('Estável', 'Stable'),
      Icon: Heart,
      tone: moral >= 70 ? 'positive' : moral < 40 ? 'negative' : 'neutral',
    },
    {
      key: 'form',
      label: L('Forma', 'Form'),
      value: formStreak > 0 ? `+${formStreak}` : `${formStreak}`,
      hint:
        formStreak >= 3
          ? L('Em alta', 'On the rise')
          : formStreak <= -3
          ? L('Em baixa', 'Slumping')
          : L('Equilibrada', 'Steady'),
      Icon: formStreak >= 0 ? TrendingUp : TrendingDown,
      tone: formStreak >= 2 ? 'positive' : formStreak <= -2 ? 'negative' : 'neutral',
    },
    {
      key: 'injury',
      label: L('Risco lesão', 'Injury risk'),
      value: `${injuryRisk}%`,
      hint: injuryRisk >= 70 ? L('Crítico', 'Critical') : injuryRisk >= 40 ? L('Atenção', 'Caution') : L('Baixo', 'Low'),
      Icon: AlertTriangle,
      tone: injuryRisk >= 70 ? 'urgent' : injuryRisk >= 40 ? 'negative' : 'positive',
    },
  ] as const;

  const num: Record<'urgent' | 'negative' | 'neutral' | 'positive', string> = {
    urgent: 'text-baixa',
    negative: 'text-rua',
    neutral: 'text-papel',
    positive: 'text-alta',
  };

  return (
    <section aria-label={L('Status atual', 'Current status')} className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {cells.map((c) => (
        <div
          key={c.key}
          className={cn(
            'flex min-w-0 flex-col gap-2 border-l-[5px] bg-concreto p-3.5',
            c.tone === 'urgent' || c.tone === 'negative' ? 'border-rua' : 'border-linha',
          )}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <c.Icon size={12} className="shrink-0 text-mudo" aria-hidden />
            <span className={cn(ROTULO_CLS, 'truncate')}>{c.label}</span>
          </div>
          <div className={cn('font-spray font-black leading-none tabular-nums', num[c.tone])} style={{ fontSize: 'clamp(28px, 8vw, 36px)' }}>
            {c.value}
          </div>
          <div className="text-[14px] text-suave">{c.hint}</div>
        </div>
      ))}
    </section>
  );
}

function SeasonStats({
  matches,
  goals,
  assists,
  yellows,
  reds,
}: {
  matches: number;
  goals: number;
  assists: number;
  yellows: number;
  reds: number;
}) {
  if (matches === 0) {
    return (
      <div className="text-[16px] text-suave">
        {L('Ainda não jogou.', 'Has not played yet.')}
      </div>
    );
  }
  const items = [
    { key: 'matches', label: L('Jogos', 'Games'), value: matches, Icon: Calendar },
    { key: 'goals', label: L('Gols', 'Goals'), value: goals, Icon: Target },
    { key: 'assists', label: L('Assists', 'Assists'), value: assists, Icon: Award },
    { key: 'yellows', label: L('Amar.', 'Yel.'), value: yellows, Icon: AlertTriangle },
    { key: 'reds', label: L('Verm.', 'Red'), value: reds, Icon: AlertOctagon },
  ];
  return (
    <section className="grid grid-cols-5 divide-x-2 divide-linha border-y-2 border-linha">
      {items.map((i) => (
        <div key={i.key} className="flex min-w-0 flex-col items-center gap-1.5 px-1 py-3">
          <i.Icon size={12} className="text-mudo" aria-hidden />
          <div className="font-spray text-[clamp(22px,6vw,28px)] font-black leading-none tabular-nums text-papel">{i.value}</div>
          <div className="w-full truncate text-center text-[14px] text-suave">{i.label}</div>
        </div>
      ))}
    </section>
  );
}

function ActiveConsequences({
  list,
}: {
  list: ExplainedConsequence[];
}) {
  if (list.length === 0) {
    return (
      <p className="text-[16px] text-suave">{L('Nada mexendo com ele.', 'Nothing affecting them.')}</p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {list.map((e) => {
        const sty = SEVERITY_STYLE[e.severity];
        return (
          <div key={e.consequence.id} className={cn('flex min-w-0 items-start gap-3 border-l-[5px] bg-concreto p-3.5', sty.rail)}>
            <sty.Icon size={15} className={cn('mt-0.5 shrink-0', sty.color)} aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0 truncate font-impact text-[17px] uppercase leading-[1.1] text-papel">{e.title}</div>
                <div className="shrink-0 text-[14px] font-bold tabular-nums text-mudo">
                  {formatTimeLeft(e.ms_until_expiry)}
                </div>
              </div>
              <div className="mt-0.5 text-[15px] text-suave">{e.subtitle}</div>
              <div className="mt-1 text-[14px] text-mudo">{ROTULO_DIMENSAO[e.consequence.dimension] ?? e.consequence.dimension} · {L('força', 'strength')} {Math.round(Math.abs(e.current_value * 100))}%</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Timeline({ events }: { events: PlayerTimelineEvent[] }) {
  if (events.length === 0) {
    return (
      <div className="py-2 font-voz text-[20px] leading-[1.1] text-suave">
        {L('Sem eventos recentes nos últimos 7 dias.', 'No events in the last 7 days.')}
      </div>
    );
  }
  return (
    <ol className="relative pl-4">
      <div className="absolute bottom-0 left-1 top-0 w-0.5 bg-linha" />
      {events.map((e, i) => {
        const sty = SEVERITY_STYLE[e.severity];
        return (
          <li key={`${e.consequence_id}-${e.kind}-${i}`} className="relative pb-3.5 pl-3 last:pb-0">
            <div
              className={cn(
                'absolute -left-[6px] top-1.5 h-2.5 w-2.5',
                e.severity === 'alert'
                  ? 'bg-baixa'
                  : e.severity === 'celebration'
                  ? 'bg-alta'
                  : e.severity === 'info'
                  ? 'bg-rua'
                  : 'bg-fio',
              )}
            />
            <div className="flex items-baseline justify-between gap-2">
              <div className={cn('min-w-0 text-[15px] font-bold', sty.color === 'text-suave' ? 'text-papel' : sty.color)}>
                {e.title}
              </div>
              <div className="shrink-0 text-[14px] tabular-nums text-mudo">
                {formatTimeAgo(e.at)}
              </div>
            </div>
            <div className="mt-0.5 text-[14px] text-suave">{e.subtitle}</div>
          </li>
        );
      })}
    </ol>
  );
}

function AttrDeltaList({
  currentAttrs,
  weekAgoAttrs,
}: {
  currentAttrs: PlayerAttributes;
  weekAgoAttrs: PlayerAttributes | null;
}) {
  const keys: (keyof PlayerAttributes)[] = [
    'passe',
    'marcacao',
    'velocidade',
    'drible',
    'finalizacao',
    'fisico',
    'tatico',
    'mentalidade',
    'confianca',
    'fairPlay',
  ];
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {keys.map((k) => {
        const now = currentAttrs[k] ?? 0;
        const prev = weekAgoAttrs?.[k] ?? null;
        const delta = prev !== null ? now - prev : null;
        const deltaSign = delta === null ? null : delta > 0 ? '+' : '';
        const hasDelta = delta !== null && delta !== 0;
        return (
          <div key={k} className="flex min-w-0 flex-col gap-1 bg-concreto p-3">
            <div className={cn(ROTULO_CLS, 'truncate')}>{ROTULO_ATRIBUTO[k] ?? k}</div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-impact text-[24px] leading-none tabular-nums text-papel">{now}</span>
              {hasDelta && (
                <span className={cn('text-[15px] font-bold tabular-nums', delta > 0 ? 'text-alta' : 'text-baixa')}>
                  {deltaSign}
                  {delta}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MarketChart({
  points,
}: {
  points: { atIso: string; value: number }[];
}) {
  if (points.length < 2) {
    return (
      <div className="font-prova text-[11.5px] leading-relaxed text-mudo">
        {L(
          'Histórico de mercado ainda construindo — precisa de mais snapshots após partidas pra exibir tendência.',
          'Market history still building — needs more post-match snapshots to show a trend.',
        )}
      </div>
    );
  }
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 320;
  const h = 60;
  const path = points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * w;
      const y = h - ((p.value - min) / range) * h;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const first = points[0].value;
  const last = points[points.length - 1].value;
  const change = last - first;
  const changePct = first > 0 ? (change / first) * 100 : 0;
  const positive = change >= 0;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <div className={ROTULO_CLS}>{L(`${points.length} jogos`, `${points.length} games`)}</div>
        <div className={cn('text-[15px] font-bold tabular-nums', positive ? 'text-alta' : 'text-baixa')}>
          {positive ? '+' : ''}
          {formatBroFromCents(change)} ({changePct >= 0 ? '+' : ''}
          {changePct.toFixed(1)}%)
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" preserveAspectRatio="none" aria-hidden>
        <path d={path} fill="none" stroke="var(--color-rua)" strokeWidth={2.5} />
      </svg>
      <div className="flex items-baseline justify-between text-[14px] tabular-nums text-mudo">
        <span>{formatBroFromCents(first)}</span>
        <span>{formatBroFromCents(last)}</span>
      </div>
    </div>
  );
}

// ─── Page ──────────────────────────────────────────────────────────

export function ManagerScoutsPlayer() {
  const navigate = useNavigate();
  const { playerId } = useParams<{ playerId: string }>();

  const player = useGameStore((s) => (playerId ? s.players?.[playerId] : undefined));
  const health = useGameStore((s) => (playerId ? s.playerHealth?.[playerId] : undefined));
  const moral = useGameStore((s) =>
    playerId
      ? ((s as { playerMoral?: Record<string, unknown> }).playerMoral?.[playerId] as
          | { moral?: number; formStreak?: number }
          | undefined)
      : undefined,
  );
  const ledger = useGameStore((s) =>
    playerId
      ? ((s as { playerSeasonLedger?: Record<string, unknown> }).playerSeasonLedger?.[playerId] as
          | {
              matchesPlayed?: number;
              goals?: number;
              assists?: number;
              yellowCards?: number;
              redCards?: number;
            }
          | undefined)
      : undefined,
  );
  const timeline = useGameStore((s) =>
    playerId
      ? ((s as { playerEvolutionTimeline?: Record<string, PlayerEvolutionPoint[]> }).playerEvolutionTimeline?.[
          playerId
        ] as PlayerEvolutionPoint[] | undefined)
      : undefined,
  );

  // Transparência 100% local: consequências ativas do jogador + explicação.
  const playerConsequences = usePlayerConsequences(playerId);
  const transparency = useMemo(
    () => buildPlayerTransparency(playerId ?? '', playerConsequences),
    [playerId, playerConsequences],
  );

  const weekAgoAttrs = useMemo(() => {
    if (!timeline || timeline.length === 0) return null;
    const weekAgoMs = Date.now() - 7 * 24 * 60 * 60_000;
    const pt = [...timeline]
      .reverse()
      .find((p) => new Date(p.atIso).getTime() <= weekAgoMs);
    return pt?.attrs ?? null;
  }, [timeline]);

  const marketHistory = useMemo(() => {
    if (!timeline) return [];
    return timeline
      .filter((p) => typeof p.marketValueBroCents === 'number')
      .map((p) => ({ atIso: p.atIso, value: p.marketValueBroCents as number }));
  }, [timeline]);

  if (!playerId) {
    return null;
  }

  if (!player) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col items-start gap-4 px-4 py-6">
        <p className="font-voz text-[28px] leading-none text-papel">{L('Esse saiu do elenco.', 'This one left the squad.')}</p>
        <BotaoRua onClick={() => navigate('/manager/scouts')}>{L('Ver elenco', 'See squad')}</BotaoRua>
      </div>
    );
  }

  const ovr = overallFromAttributes(player.attrs, player.pos);
  const fatigue = Math.round(health?.fatigue ?? 0);
  const injuryRisk = Math.round(health?.injuryRisk ?? 0);
  const outForMatches = Math.round(health?.outForMatches ?? 0);
  const moralValue = Math.round(moral?.moral ?? 50);
  const formStreak = moral?.formStreak ?? 0;
  const matches = ledger?.matchesPlayed ?? 0;
  const goals = ledger?.goals ?? 0;
  const assists = ledger?.assists ?? 0;
  const yellows = ledger?.yellowCards ?? 0;
  const reds = ledger?.redCards ?? 0;
  const marketCents =
    (player as { marketValueBroCents?: number }).marketValueBroCents ?? 0;

  const isUnavailable = transparency.is_unavailable || outForMatches > 0;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 px-3.5 pb-8 pt-2">
      <button type="button" onClick={() => navigate('/manager/scouts')} aria-label={L('Voltar', 'Back')} className="flex h-12 w-12 items-center justify-center bg-concreto text-papel hover:text-rua">
        <ChevronLeft className="h-6 w-6" aria-hidden />
      </button>

      <HeroCard name={player.name} pos={player.pos} ovr={ovr} marketCents={marketCents} isUnavailable={isUnavailable} outForMatches={outForMatches} />
      <StatusGrid fatigue={fatigue} moral={moralValue} injuryRisk={injuryRisk} formStreak={formStreak} />

      <div className="flex flex-col">
        {/* O que está mexendo com ele agora vem aberto; o resto espera o toque. */}
        <Dobra titulo={L('Efeitos agora', 'Effects now')} valor={transparency.total_active} aberta={transparency.total_active > 0}>
          <ActiveConsequences list={transparency.active} />
        </Dobra>
        <Dobra titulo={L('Atributos', 'Attributes')}>
          <AttrDeltaList currentAttrs={player.attrs} weekAgoAttrs={weekAgoAttrs} />
        </Dobra>
        <Dobra titulo={L('Temporada', 'Season')} valor={matches ? L(`${matches} jogos`, `${matches} games`) : undefined}>
          <SeasonStats matches={matches} goals={goals} assists={assists} yellows={yellows} reds={reds} />
        </Dobra>
        {transparency.timeline.length ? (
          <Dobra titulo={L('Últimos 7 dias', 'Last 7 days')} valor={transparency.timeline.length}>
            <Timeline events={transparency.timeline} />
          </Dobra>
        ) : null}
        {marketHistory.length >= 2 ? (
          <Dobra titulo={L('Valor de mercado', 'Market value')}>
            <MarketChart points={marketHistory} />
          </Dobra>
        ) : null}
      </div>
    </div>
  );
}

export default ManagerScoutsPlayer;
