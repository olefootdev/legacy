/**
 * OLEFOOT PYTHON MODE — Página SCOUTS.
 *
 * Hub central de inteligência do manager. 100% LOCAL: tudo sai do store
 * (`consequenceStore`) via `useClubConsequences` e os builders de
 * `@/systems/consequenceViews`:
 *   - Resumo do clube (ativas, indisponíveis, alertas, celebrações)
 *   - Plantel com efeitos por jogador
 *   - Mapa de consequências por dimensão (físico, psicológico, reputacional, financeiro)
 *
 * O serviço Python /insights que alimentava esta página foi aposentado em
 * 2026-10-05 — ele só relia as mesmas consequências do Supabase.
 */
import { useMemo, useState } from 'react';
import {
  Activity,
  Brain,
  TrendingUp,
  DollarSign,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ScoutsPlantelTab } from '@/components/olefoot-python-mode/ScoutsPlantelTab';
import { useClubConsequences } from '@/hooks/useConsequences';
import { cn } from '@/lib/utils';
import { L } from '@/i18n/L';
import { BotaoRua, TopoPagina } from '@/components/ui';
import {
  buildClubSummary,
  explainConsequence,
  groupByDimension,
  type ConsequencesByDimension,
  type EvaluatedConsequenceView,
} from '@/systems/consequenceViews';

// ─── Dimension section ─────────────────────────────────────────────
//
// DS 2027: sem cor por dimensão (nada de vermelho/verde/âmbar como bloco).
// A dimensão se lê pelo ícone + rótulo; o sinal (bom/ruim) vai no ponto.

const DIMENSION_META = {
  physical: { label: L('Físico', 'Physical'), Icon: Activity },
  psychological: { label: L('Cabeça', 'Mind'), Icon: Brain },
  reputational: { label: L('Fama', 'Fame'), Icon: TrendingUp },
  financial: { label: L('Dinheiro', 'Money'), Icon: DollarSign },
} as const;

function formatTimeLeft(ms: number): string {
  if (ms < 60_000) return '<1m';
  const totalMin = Math.floor(ms / 60_000);
  if (totalMin < 60) return `${totalMin}m`;
  const h = Math.floor(totalMin / 60);
  if (h < 24) return `${h}h${totalMin % 60 ? ` ${totalMin % 60}m` : ''}`;
  return `${Math.floor(h / 24)}d`;
}

function ConsequenceRow({ entry }: { entry: EvaluatedConsequenceView }) {
  const c = entry.consequence;
  const ex = explainConsequence(c.kind, c.magnitude);
  const isNegative = ex.severity === 'alert';
  return (
    <div className="flex min-w-0 items-center gap-2.5 py-2">
      <span aria-hidden className={cn('font-impact text-[14px] leading-none', isNegative ? 'text-baixa' : 'text-alta')}>
        {isNegative ? '−' : '+'}
      </span>
      <span className="min-w-0 flex-1 truncate text-[15px] text-papel">{ex.title}</span>
      <span className="shrink-0 text-[14px] tabular-nums text-mudo">
        {formatTimeLeft(entry.ms_until_expiry)}
      </span>
    </div>
  );
}

function DimensionCard({
  dimension,
  entries,
}: {
  dimension: keyof ConsequencesByDimension;
  entries: EvaluatedConsequenceView[];
}) {
  const meta = DIMENSION_META[dimension];
  return (
    <div className="min-w-0 bg-concreto p-4">
      <div className="mb-2 flex items-center justify-between border-b-2 border-linha pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <meta.Icon size={14} className="shrink-0 text-mudo" aria-hidden />
          <span className="truncate font-impact text-[19px] uppercase leading-none text-papel">{meta.label}</span>
        </div>
        <span className="font-spray text-[22px] font-black leading-none tabular-nums text-papel">{entries.length}</span>
      </div>
      {entries.length === 0 ? (
        <div className="py-2 text-[15px] text-mudo">{L('Nada ativo.', 'Nothing active.')}</div>
      ) : (
        <div className="divide-y divide-linha">
          {entries.slice(0, 8).map((e) => (
            <ConsequenceRow key={e.consequence.id} entry={e} />
          ))}
          {entries.length > 8 && (
            <div className="pt-2 text-[14px] text-mudo">
              + {entries.length - 8} {L('mais', 'more')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Dados locais (única fonte) ────────────────────────────────────

function useLocalScoutsData() {
  const local = useClubConsequences();
  const stats = useMemo(() => buildClubSummary(local), [local]);
  const byDimension = useMemo(() => groupByDimension(local), [local]);
  return { stats, byDimension };
}

// ─── Main page ─────────────────────────────────────────────────────

type ScoutsTab = 'elenco' | 'impacto';

export function ManagerScouts() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<ScoutsTab>('elenco');

  const { stats, byDimension } = useLocalScoutsData();

  const totalDimensionEntries =
    byDimension.physical.length +
    byDimension.psychological.length +
    byDimension.reputational.length +
    byDimension.financial.length;

  return (
      <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-5 px-3.5 pb-8">
        <TopoPagina titulo={L('Olheiros', 'Scouts')} linha={L('Como está cada jogador.', 'How each player is doing.')} arte="base" foco="25% 40%" voltar="/manager" />

        {stats.unavailable_players + stats.alerts + stats.celebrations > 0 ? (
          <div className="grid grid-cols-3 gap-2" aria-label={L('Resumo do clube', 'Club summary')}>
            {([
              [stats.unavailable_players, L('Fora', 'Out'), 'text-baixa'],
              [stats.alerts, L('Alertas', 'Alerts'), 'text-rua'],
              [stats.celebrations, L('Em alta', 'Rising'), 'text-alta'],
            ] as const).map(([v, l, cor]) => (
              <div key={l} className="flex flex-col items-center gap-1 bg-concreto py-3">
                <span className={cn('font-impact text-[34px] leading-none tabular-nums', v ? cor : 'text-mudo')}>{v}</span>
                <span className="font-impact text-[16px] uppercase leading-none text-suave">{l}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div role="tablist" aria-label={L('Modo de visualização', 'View mode')} className="grid grid-cols-2 gap-2">
          {(['elenco', 'impacto'] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              type="button"
              onClick={() => setTab(t)}
              className={cn('min-h-[48px] border-2 font-impact text-[18px] uppercase', tab === t ? 'border-papel text-papel' : 'border-linha text-mudo hover:text-papel')}
            >
              {t === 'elenco' ? L('Elenco', 'Squad') : L('Efeitos', 'Effects')}
            </button>
          ))}
        </div>

        {/* ── Conteúdo da tab ──────────────────────────────────── */}
        {tab === 'elenco' ? (
          <ScoutsPlantelTab />
        ) : (
          <section aria-label={L('Mapa de consequências', 'Consequence map')} className="flex flex-col gap-3">
            {totalDimensionEntries === 0 ? (
              <div className="flex flex-col items-start gap-4 py-2">
                <p className="font-voz text-[26px] leading-none text-papel">{L('Nada mexendo com o time.', 'Nothing affecting the team.')}</p>
                <BotaoRua onClick={() => navigate('/')}>{L('Jogar', 'Play')}</BotaoRua>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <DimensionCard dimension="physical" entries={byDimension.physical} />
                <DimensionCard dimension="psychological" entries={byDimension.psychological} />
                <DimensionCard dimension="reputational" entries={byDimension.reputational} />
                <DimensionCard dimension="financial" entries={byDimension.financial} />
              </div>
            )}
          </section>
        )}
      </div>
  );
}

export default ManagerScouts;
