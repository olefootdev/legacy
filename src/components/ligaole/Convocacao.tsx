/**
 * CONVOCAÇÃO — o confronto numa peça só: dois nomes, duas forças e o "x" na voz.
 * Liga Olé, Legends Cup e Calendário. Presentational puro: recebe tudo resolvido.
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { L } from '@/i18n/L';

function Lado({ nome, forca, meu, direita }: { nome: string; forca?: number | null; meu?: boolean; direita?: boolean }) {
  return (
    <span className={cn('flex min-w-0 flex-col gap-1.5', direita && 'items-end text-right')}>
      {forca != null && <span className="font-impact text-[clamp(44px,13vw,64px)] leading-none text-papel tabular-nums">{forca}</span>}
      <span className={cn('max-w-full font-impact text-[clamp(20px,6vw,34px)] uppercase leading-[1.02] [overflow-wrap:anywhere]', meu ? 'text-rua' : 'text-papel')}>{nome}</span>
    </span>
  );
}

export function Convocacao({ home, homeForca, away, awayForca, foraDeCasa, tag, ariaLabel, children }: {
  home: string;
  homeForca?: number | null;
  away: string;
  awayForca?: number | null;
  /** O manager é o visitante: o nome dele é o da direita. */
  foraDeCasa?: boolean;
  /** Adesivo (ex.: "Revanche"). */
  tag?: ReactNode;
  ariaLabel: string;
  /** A provocação do técnico rival, uma linha. */
  children?: ReactNode;
}) {
  return (
    <section aria-label={ariaLabel} className="flex min-w-0 flex-col gap-3 bg-concreto p-4">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3">
        <Lado nome={home} forca={homeForca} meu={!foraDeCasa} />
        <span className="flex flex-col items-center gap-1 pt-1">
          <span aria-hidden className="font-voz text-[40px] leading-none text-papel">x</span>
          {homeForca != null && awayForca != null && <span className="text-[14px] leading-none text-suave">{L('força', 'strength')}</span>}
        </span>
        <Lado nome={away} forca={awayForca} meu={foraDeCasa} direita />
      </div>
      {tag}
      {children}
    </section>
  );
}
