/** Missões do dia: três linhas grandes. Pronta = botão de ouro; andando = barra. */
import { cn } from '@/lib/utils';
import { SecaoRua } from '@/components/ui/Rua';
import type { DailyChallenge } from '@/game/dailyChallenges';
import { L, LOCALE } from '@/i18n/L';

export function MissoesRua({ challenges, onClaim }: { challenges: DailyChallenge[]; onClaim: (challengeId: string) => void }) {
  if (challenges.length === 0) return null;
  return (
    <section aria-label={L('Hoje', 'Today')} className="flex flex-col gap-3">
      <SecaoRua label={L('Hoje', 'Today')} aside={`${challenges.filter((c) => c.completed).length}/${challenges.length}`} />
      <ul className="flex flex-col gap-2.5">
        {challenges.map((c) => (
          <li key={c.id} className={cn('flex min-h-[84px] min-w-0 items-center gap-3 border-l-[5px] bg-concreto p-3.5', c.completed ? 'border-ouro-27' : c.progress ? 'border-rua' : 'border-linha', c.claimed && 'opacity-55')}>
            <div className="flex min-w-0 grow flex-col gap-2">
              <span className="font-impact text-[22px] uppercase leading-[1.1] text-papel">{c.description}</span>
              {c.completed ? null : (
                <span className="flex items-center gap-2.5">
                  <span aria-hidden className="h-2.5 min-w-0 flex-1 bg-fio"><span className="block h-full bg-rua" style={{ width: `${Math.min(100, (100 * c.progress) / c.target)}%` }} /></span>
                  <span className="font-impact text-[17px] leading-none text-papel tabular-nums">{c.progress}/{c.target}</span>
                </span>
              )}
            </div>
            {c.completed && !c.claimed ? (
              <button type="button" onClick={() => onClaim(c.id)} className="min-h-[52px] shrink-0 bg-ouro-27 px-4 font-impact text-[20px] uppercase leading-none text-asfalto-27 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-papel">
                {L('Pegar', 'Claim')} +{c.reward.toLocaleString(LOCALE)}
              </button>
            ) : <span className="shrink-0 font-impact text-[20px] text-ouro-27 tabular-nums">{c.claimed ? '✓' : `+${c.reward.toLocaleString(LOCALE)}`}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
