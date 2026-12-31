/**
 * DECRETO na Ole Smart Hub (F2 dos 3 menus) — o voto da semana, à mão na home.
 * O mesmo VOTE_WEEKLY_DECREE / submitDecreeVote da Liga Diária: o voto mexe nos
 * pisos do MatchContextModifiers (espetáculo = todo jogo meio clássico; ferro =
 * desgaste pesa menos). Nada de regra nova aqui.
 */
import { useCallback, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { useGameDispatch, useGameStore } from '@/game/store';
import { decreeForWeek, isoWeekKey, type DecreeOption } from '@/systems/weeklyDecree';
import { fetchDecreeTally, submitDecreeVote, type DecreeTally } from '@/supabase/weeklyDecree';
import { track } from '@/analytics/track';
import { L } from '@/i18n/L';

export function DecretoHub() {
  const dispatch = useGameDispatch();
  const weeklyDecree = useGameStore((s) => s.weeklyDecree);
  const [weekKey] = useState(() => isoWeekKey(Date.now()));
  const decree = decreeForWeek(weekKey);
  const [tally, setTally] = useState<DecreeTally | null>(null);
  const vote = weeklyDecree?.weekKey === weekKey ? weeklyDecree.vote ?? null : null;
  const winner = weeklyDecree?.weekKey === weekKey ? weeklyDecree.globalOption ?? null : null;

  const refresh = useCallback(async () => {
    const t = await fetchDecreeTally(weekKey).catch(() => null);
    if (!t) return;
    setTally(t);
    if (t.winner) dispatch({ type: 'SET_WEEKLY_DECREE_GLOBAL', weekKey, option: t.winner });
  }, [weekKey, dispatch]);
  useEffect(() => { void refresh(); }, [refresh]);

  const votar = (option: DecreeOption) => {
    if (vote) return;
    track('cabine_acao', { pagina: 'home_hub', acao: `decreto_${option}` });
    dispatch({ type: 'VOTE_WEEKLY_DECREE', option });
    void submitDecreeVote(weekKey, option).then((ok) => { if (ok) void refresh(); });
  };

  const total = tally ? tally.espetaculo + tally.ferro : 0;

  return (
    <div className="flex flex-col gap-3">
      <p className="font-voz text-[26px] leading-[1] text-papel">{decree.question}</p>
      {(Object.entries(decree.options) as [DecreeOption, { label: string; effectText: string }][]).map(([key, opt]) => {
        const escolhido = vote === key;
        const reina = winner === key;
        const votos = tally ? tally[key] : null;
        const pct = votos != null && total > 0 ? Math.round((votos / total) * 100) : null;
        return (
          <button
            key={key}
            type="button"
            onClick={() => votar(key)}
            disabled={!!vote}
            className={cn(
              'flex flex-col gap-1.5 p-3 text-left transition-colors',
              reina ? 'border-[3px] border-ouro-27' : escolhido ? 'border-2 border-rua bg-concreto' : vote ? 'bg-concreto opacity-40' : 'bg-concreto hover:bg-linha',
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span className={cn('min-w-0 truncate font-impact text-[18px] uppercase leading-none', reina ? 'text-ouro-27' : escolhido ? 'text-rua' : 'text-papel')}>
                {opt.label}
              </span>
              {pct != null && <span className="shrink-0 font-prova text-[11px] font-bold text-mudo">{pct}%</span>}
            </span>
            <span className="text-[15px] leading-snug text-suave">{opt.effectText}</span>
            {pct != null && (
              <span aria-hidden className="block h-1 bg-linha">
                <span className={cn('block h-full', reina ? 'bg-ouro-27' : 'bg-rua')} style={{ width: `${pct}%` }} />
              </span>
            )}
            {(reina || escolhido) && (
              <span className={cn('font-impact text-[15px] uppercase', reina ? 'text-ouro-27' : 'text-rua')}>
                {reina ? L('Vale até domingo', 'Valid until Sunday') : L('Seu voto', 'Your vote')}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
