import { ChangePill } from './ChangePill';
import { Sparkline } from './Sparkline';
import { BotaoRua } from '@/components/ui';
import { L, LOCALE } from '@/i18n/L';

type SquadValuationCardProps = {
  /** Valor total do elenco em OLE, somado do elenco real. */
  totalOle: number;
  change24h: number;
  spark: number[];
  /** Capitão ou jogador mais valioso pra ilustrar visualmente. */
  highlight?: { name: string; position: string; valueOle: number };
};

/** Rótulo de posição só pra tela (o valor `pos` não muda). */
const POS_EN: Record<string, string> = {
  GOL: 'GK', ZAG: 'CB', LAT: 'FB', LD: 'RB', LE: 'LB', VOL: 'DM', MEI: 'AM', MC: 'CM', PE: 'LW', PD: 'RW', ATA: 'ST', CA: 'ST',
};
const posLabel = (pos: string): string => L(pos, POS_EN[pos] ?? pos);

function formatOle(n: number): string {
  if (n >= 1e6) return `${(Math.floor(n / 1e5) / 10).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1e3) return `${(Math.floor(n / 1e2) / 10).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString(LOCALE);
}

export function SquadValuationCard({
  totalOle,
  change24h,
  spark,
  highlight,
}: SquadValuationCardProps) {
  const positive = change24h >= 0;

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-impact text-[clamp(40px,11vw,60px)] leading-none text-papel tabular-nums">{formatOle(totalOle)} EXP</p>
        {change24h !== 0 ? <ChangePill change={change24h} compact /> : null}
      </div>
      {spark.length > 1 ? <Sparkline data={spark} positive={positive} width={320} height={60} className="h-16 w-full" /> : null}
      {highlight ? (
        <div className="flex min-w-0 items-center justify-between gap-3 bg-ouro-27 px-3 py-2.5 text-asfalto-27">
          <p className="min-w-0 truncate font-voz text-[26px] leading-none">{highlight.name} · {posLabel(highlight.position)}</p>
          <p className="shrink-0 font-impact text-[20px] leading-none tabular-nums">{formatOle(highlight.valueOle)} EXP</p>
        </div>
      ) : null}
      <BotaoRua to="/clube/valores" variante="contorno" className="w-full">{L('Ver valores', 'See values')}</BotaoRua>
    </section>
  );
}
