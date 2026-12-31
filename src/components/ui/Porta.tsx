/**
 * AS PEÇAS DA SIMPLIFICAÇÃO (31/12): toda página abre com uma ilustração, um
 * título e uma ação. O que é detalhe vai atrás de um toque (`Dobra`).
 *   · TopoPagina — o banner do topo: arte, título e, no máximo, uma frase curta.
 *   · PortaArte  — o cartão ilustrado que leva pra outra tela.
 *   · LinhaPorta — a porta secundária, numa linha só.
 *   · Dobra      — regra, explicação ou lista longa: fechada até a pessoa pedir.
 * A arte mora no repositório privado (`historia/pg-*.webp`); sem ela a peça
 * continua legível, só fica sem desenho.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { L } from '@/i18n/L';

export type ArteDaPagina =
  | 'ajuda' | 'amigo' | 'base' | 'cabine' | 'carteira' | 'contrato' | 'copa' | 'craque' | 'elenco' | 'estadio'
  | 'leilao' | 'ligas' | 'loja' | 'manager' | 'missoes' | 'painel' | 'partida' | 'staff' | 'treino' | 'uniforme';

export const arteDaPagina = (a: ArteDaPagina) => `/historia-arte/pg-${a}.webp`;

export function Arte({ src, foco = '70% 40%', className, prioridade }: { src: string; foco?: string; className?: string; prioridade?: boolean }) {
  return (
    <img
      src={src}
      alt=""
      decoding="async"
      fetchPriority={prioridade ? 'high' : undefined}
      loading={prioridade ? undefined : 'lazy'}
      onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
      style={{ height: '100%', objectPosition: foco }}
      className={cn('absolute inset-0 w-full max-w-none object-cover', className)}
    />
  );
}

const SOMBRA = 'absolute inset-0 bg-linear-to-t from-asfalto-27 from-8% via-asfalto-27/55 via-45% to-transparent to-90%';

/** O topo de toda página: voltar, arte, título e uma frase. `children` é a ação principal. */
export function TopoPagina({ titulo, linha, arte, foco, voltar, aside, children, className }: {
  titulo: string;
  linha?: string;
  arte: ArteDaPagina;
  foco?: string;
  /** Rota do botão voltar (some quando a página já está no menu). */
  voltar?: string;
  /** Um número ou selo no canto de cima. */
  aside?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('relative flex min-h-[210px] min-w-0 flex-col justify-between gap-6 overflow-hidden bg-concreto sm:min-h-[260px]', className)}>
      <Arte src={arteDaPagina(arte)} foco={foco} prioridade />
      <span aria-hidden className={SOMBRA} />
      <div className="relative flex min-h-[44px] items-start justify-between gap-3">
        {voltar ? (
          <Link to={voltar} aria-label={L('Voltar', 'Back')} className="flex h-12 w-12 items-center justify-center bg-asfalto-27 text-papel hover:text-rua focus-visible:outline-2 focus-visible:outline-rua">
            <ChevronLeft className="h-6 w-6" aria-hidden />
          </Link>
        ) : <span />}
        {aside}
      </div>
      <div className="relative flex min-w-0 flex-col gap-2 p-4 pt-0 sm:p-6 sm:pt-0">
        <h1 className="font-impact text-[clamp(46px,14vw,84px)] uppercase leading-[0.9] text-papel [overflow-wrap:anywhere]">{titulo}</h1>
        {linha ? <p className="text-[16px] leading-snug text-papel">{linha}</p> : null}
        {children}
      </div>
    </header>
  );
}

/** Cartão ilustrado que leva pra outra tela (ou faz uma ação). */
export function PortaArte({ titulo, linha, arte, foco, to, onClick, selo, destaque, alta, className }: {
  titulo: string;
  linha?: string;
  arte: ArteDaPagina;
  foco?: string;
  to?: string;
  onClick?: () => void;
  /** Aviso no canto: "3 lesionados", "Ao vivo". */
  selo?: ReactNode;
  /** A principal da tela: moldura amarela. Uma por página. */
  destaque?: boolean;
  alta?: boolean;
  className?: string;
}) {
  const cls = cn(
    '@container group relative flex min-w-0 flex-col justify-end overflow-hidden bg-concreto text-left outline-none transition-transform active:scale-[0.99] focus-visible:ring-4 focus-visible:ring-papel',
    destaque ? 'border-[3px] border-rua' : 'border-2 border-linha hover:border-papel',
    alta ? 'min-h-[220px] sm:min-h-[260px]' : 'min-h-[150px] sm:min-h-[180px]',
    className,
  );
  const dentro = (
    <>
      <Arte src={arteDaPagina(arte)} foco={foco} />
      <span aria-hidden className={SOMBRA} />
      {selo != null ? <span className="absolute right-0 top-0 bg-rua px-2.5 py-1.5 font-impact text-[15px] uppercase leading-none text-asfalto-27">{selo}</span> : null}
      <span className="relative flex w-full min-w-0 items-end justify-between gap-2 p-3 sm:p-4">
        <span className="flex min-w-0 flex-col gap-1">
          <span className={cn('font-impact uppercase leading-[1.02] text-papel', alta ? 'text-[clamp(24px,22cqw,50px)]' : 'text-[clamp(20px,15cqw,34px)]')}>{titulo}</span>
          {linha ? <span className="text-[14px] leading-tight text-papel">{linha}</span> : null}
        </span>
        <span aria-hidden className="absolute bottom-3 right-3 hidden font-impact text-[24px] leading-none text-rua transition @min-[230px]:block-transform group-hover:translate-x-1">→</span>
      </span>
    </>
  );
  return to ? <Link to={to} className={cls}>{dentro}</Link> : <button type="button" onClick={onClick} className={cls}>{dentro}</button>;
}

/** Porta secundária: uma linha, 56 px de toque. */
export function LinhaPorta({ titulo, valor, to, onClick, href }: { titulo: string; valor?: ReactNode; to?: string; onClick?: () => void; href?: string }) {
  const cls = 'group flex min-h-[58px] w-full min-w-0 items-center justify-between gap-3 border-b-2 border-linha px-1 text-left text-papel hover:text-rua focus-visible:outline-2 focus-visible:outline-rua';
  const dentro = (
    <>
      <span className="min-w-0 font-impact text-[21px] uppercase leading-tight">{titulo}</span>
      <span className="flex shrink-0 items-center gap-3">
        {valor != null ? <span className="font-impact text-[18px] text-ouro-27 tabular-nums">{valor}</span> : null}
        <span aria-hidden className="font-impact text-[20px] text-rua">→</span>
      </span>
    </>
  );
  if (to) return <Link to={to} className={cls}>{dentro}</Link>;
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{dentro}</a>;
  return <button type="button" onClick={onClick} className={cls}>{dentro}</button>;
}

/** Fechado até a pessoa pedir: regra, explicação, lista longa. */
export function Dobra({ titulo, valor, children, aberta, className }: { titulo: string; valor?: ReactNode; children: ReactNode; aberta?: boolean; className?: string }) {
  return (
    <details open={aberta} className={cn('group/dobra min-w-0 border-b-2 border-linha', className)}>
      <summary className="flex min-h-[58px] cursor-pointer list-none items-center justify-between gap-3 px-1 text-papel hover:text-rua focus-visible:outline-2 focus-visible:outline-rua [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 font-impact text-[21px] uppercase leading-tight">{titulo}</span>
        <span className="flex shrink-0 items-center gap-3">
          {valor != null ? <span className="font-impact text-[18px] text-ouro-27 tabular-nums">{valor}</span> : null}
          <ChevronDown aria-hidden className="h-6 w-6 text-rua transition-transform group-open/dobra:rotate-180" />
        </span>
      </summary>
      <div className="flex min-w-0 flex-col gap-3 pb-5 pt-1">{children}</div>
    </details>
  );
}
