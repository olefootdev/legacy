/**
 * CrownsGallery — as últimas Coroas do Dia, dentro de uma Dobra.
 *
 * Mostra os N campeões mais recentes da Liga Global, um por linha.
 * Reutiliza `loadRecentCrowns` (sem precisar de novo hook).
 */

import { L, emIngles } from '@/i18n/L';
import { Dobra } from '@/components/ui';
import { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import { loadRecentCrowns } from '@/supabase/globalLeague';
import type { DailyCrown } from '@/match/globalLeagueMVP';

function formatDate(iso: string): string {
  // iso = 'YYYY-MM-DD'
  const [, m, d] = iso.split('-');
  return emIngles() ? `${m}/${d}` : `${d}/${m}`;
}

interface Props {
  limit?: number;
}

export function CrownsGallery({ limit = 10 }: Props) {
  const [crowns, setCrowns] = useState<DailyCrown[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    loadRecentCrowns(limit).then((rows) => {
      if (cancelled) return;
      setCrowns(rows);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [limit]);

  if (loading) return null;
  if (crowns.length === 0) return null;

  return (
    <Dobra titulo={L('Quem levou a coroa', 'Who wore the crown')} valor={crowns.length}>
      {crowns.map((c, i) => (
        <div key={c.id} className={i === 0 ? 'flex min-w-0 items-center gap-3 bg-ouro-27 px-4 py-3 text-asfalto-27' : 'flex min-w-0 items-center gap-3 bg-concreto px-4 py-3 text-papel'}>
          <Crown aria-hidden className={i === 0 ? 'h-5 w-5 shrink-0' : 'h-5 w-5 shrink-0 text-ouro-27'} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate font-impact text-[20px] uppercase leading-tight">{c.clubName}</span>
            {c.runnerUpClubName && c.finalScoreHome != null && c.finalScoreAway != null && (
              <span className="truncate text-[14px]">
                {c.finalScoreHome}×{c.finalScoreAway} {c.runnerUpClubName}
                {c.finalWentToPens ? L(' (pên.)', ' (pens)') : ''}
              </span>
            )}
          </span>
          <span className="shrink-0 text-[15px] tabular-nums">{formatDate(c.dailyDate)}</span>
        </div>
      ))}
    </Dobra>
  );
}
