import type { ReactNode } from 'react';
import { TopoPagina, type ArteDaPagina } from '@/components/ui';

/** O topo de toda tela da carteira: arte, título e o voltar. */
export function WalletShell({ title, linha, arte = 'carteira', foco, voltar = '/wallet', aside, children }: {
  title: string;
  linha?: string;
  arte?: ArteDaPagina;
  foco?: string;
  voltar?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3.5 px-3.5 pb-8">
      <TopoPagina titulo={title} linha={linha} arte={arte} foco={foco} voltar={voltar} aside={aside} className="min-h-[170px] sm:min-h-[230px]" />
      {children}
    </div>
  );
}
