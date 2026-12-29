import { Link } from 'react-router-dom';
import { useGameStore } from '@/game/store';
import { TEMPORADA_ATUAL } from '@/game/temporada';
import { diaDeBrasilia } from '@/game/dailyChallenges';
import { L } from '@/i18n/L';
import { computeCareerTier } from '@/systems/careerTiers';
import { eDomingo, eFimDeSemana, eventosVazio, nivelDoPasse, podeJogarClassico, NIVEIS_DO_PASSE } from './eventos';

/** Home: uma linha com o passe e o que está aberto hoje (clássico, copa). */
export function EventosCard() {
  const salvo = useGameStore((s) => s.eventos);
  const ev = salvo ?? eventosVazio();
  const hoje = diaDeBrasilia();
  const nivel = nivelDoPasse(ev.passe.temporada === TEMPORADA_ATUAL ? ev.passe.xp : 0);
  const campeao = useGameStore((s) => computeCareerTier(s.finance.expLifetimeEarned ?? 0).id >= 5);
  const chamada = podeJogarClassico(ev, hoje)
    ? L('Hoje tem clássico!', 'Derby day!')
    : campeao && eFimDeSemana(hoje) ? L('Fim de semana: copa aberta', 'Weekend: cup is open')
    : eDomingo(hoje) ? L('Clássico de hoje já foi', "Today's derby is done") : L('Clássico no domingo', 'Derby on Sunday');
  return (
    <Link to="/eventos" className="flex min-w-0 items-center justify-between gap-3 border-2 border-ouro-27 px-4 py-3">
      <span className="flex min-w-0 flex-col">
        <span className="font-impact text-[17px] uppercase text-papel">{L(`Passe da temporada · nível ${nivel}/${NIVEIS_DO_PASSE}`, `Season pass · level ${nivel}/${NIVEIS_DO_PASSE}`)}</span>
        <span className="font-prova text-[11.5px] text-mudo">{chamada}</span>
      </span>
      <span className="shrink-0 font-impact text-[14px] uppercase text-ouro-27">{L('Eventos', 'Events')} →</span>
    </Link>
  );
}
