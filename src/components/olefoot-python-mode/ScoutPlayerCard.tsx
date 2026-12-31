/** Uma linha por jogador nos olheiros: OVR, nome e o que pede atenção. O resto mora na ficha. */
import { posLabel } from '@/components/match/posLabel';
import { L } from '@/i18n/L';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useGameStore } from '@/game/store';
import { overallFromAttributes } from '@/entities/player';
import { cn } from '@/lib/utils';
import { DEGRAU_CLASSES, degrauDe } from '@/components/ui';
import type { SquadPlayerEntry } from '@/systems/consequenceViews';

interface Props {
  key?: import('react').Key;
  playerId: string;
  squadEntry?: SquadPlayerEntry;
}

export function ScoutPlayerCard({ playerId, squadEntry }: Props) {
  const player = useGameStore((s) => s.players?.[playerId]);
  const health = useGameStore((s) => s.playerHealth?.[playerId]);
  const moral = useGameStore((s) => s.playerMoral?.[playerId]);
  const ovr = useMemo(() => (player ? overallFromAttributes(player.attrs, player.pos) : 0), [player]);
  if (!player) return null;

  const folego = 100 - Math.round(health?.fatigue ?? 0);
  const moralValue = Math.round(moral?.moral ?? 50);
  const formStreak = moral?.formStreak ?? 0;
  const risco = Math.round(health?.injuryRisk ?? 0);
  const fora = Math.round(health?.outForMatches ?? 0);
  const alertas = squadEntry?.alerts ?? 0;
  const festas = squadEntry?.celebrations ?? 0;

  // Só o que muda a decisão, no máximo uma coisa.
  const [aviso, cor] = squadEntry?.is_unavailable || fora > 0 ? [L('Fora', 'Out'), 'text-baixa']
    : risco >= 60 ? [L('Risco de lesão', 'Injury risk'), 'text-baixa']
      : folego < 60 ? [L('Cansado', 'Tired'), 'text-rua']
        : alertas > 0 ? [L(`${alertas} alerta${alertas > 1 ? 's' : ''}`, `${alertas} alert${alertas > 1 ? 's' : ''}`), 'text-rua']
          : moralValue < 40 ? [L('Moral baixa', 'Low morale'), 'text-rua']
            : festas > 0 || formStreak >= 2 || moralValue >= 70 ? [L('Em alta', 'Rising'), 'text-alta']
              : ['', ''];

  return (
    <Link
      to={`/manager/scouts/player/${encodeURIComponent(playerId)}`}
      className="group flex min-h-[64px] min-w-0 items-center gap-3 bg-concreto pr-3 outline-none hover:bg-linha focus-visible:outline-2 focus-visible:outline-rua"
    >
      <span className={cn('flex w-[58px] shrink-0 items-center justify-center self-stretch border-0 font-impact text-[26px] leading-none', DEGRAU_CLASSES[degrauDe(ovr)], 'border-0')}>{ovr}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="min-w-0 truncate font-impact text-[19px] uppercase leading-none text-papel">{player.name}</span>
        <span className="text-[14px] leading-none text-suave">{posLabel(player.pos)} · {L(`${folego}% de fôlego`, `${folego}% fitness`)}</span>
      </span>
      {aviso ? <span className={cn('shrink-0 font-impact text-[16px] uppercase', cor)}>{aviso}</span> : null}
      <span aria-hidden className="shrink-0 font-impact text-[20px] text-rua">→</span>
    </Link>
  );
}
