import { useState } from 'react';
import { cn } from '@/lib/utils';
import { arteDaMedalha, type DegrauDaMedalha, type Medalha } from './medalhas';

/** A arte mora no repositório privado (docs/RESPEITO.md); sem ela, a medalha mostra o número no metal. */
const METAL: Record<DegrauDaMedalha, string> = {
  chao: 'bg-cal text-asfalto-27 border-fio',
  corre: 'bg-rua text-asfalto-27 border-asfalto-27',
  respeito: 'bg-asfalto-27 text-ouro-27 border-ouro-27',
  lenda: 'bg-ouro-27 text-asfalto-27 border-asfalto-27',
};

export function ArteDaMedalha({ medalha, apagada, className }: { medalha: Medalha; apagada?: boolean; className?: string }) {
  const [semArte, setSemArte] = useState(false);
  const cls = cn('block aspect-square w-full', apagada && 'opacity-35 grayscale', className);
  if (semArte) {
    return (
      <span aria-hidden className={cn(cls, 'flex items-center justify-center rounded-full border-[6px] font-impact text-[28px] leading-none', METAL[medalha.degrau])}>
        {medalha.num}
      </span>
    );
  }
  return <img src={arteDaMedalha(medalha.id)} alt="" width={420} height={420} loading="lazy" draggable={false} onError={() => setSemArte(true)} className={cn(cls, 'object-contain')} />;
}
