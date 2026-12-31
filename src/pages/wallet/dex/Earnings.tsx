import { useState } from 'react';
import { cn } from '@/lib/utils';
import { useEarnings } from './useEarnings';
import { BlocoVault } from './BlocoVault';
import { BlocoProducao } from './BlocoProducao';
import { BlocoStake } from './BlocoStake';
import { L } from '@/i18n/L';

/**
 * EARNINGS — Vault, Produção e Stake dentro da conta DEX.
 *
 * Eram três telas na OLEWALLET, com os números escritos na própria tela. Vieram
 * pra cá porque a posição de cada um depende da SESSÃO da conta, e a OLEWALLET
 * não tem sessão — ela guarda a frase, e é por isso que é outra origem.
 *
 * Um bloco por vez: os três empilhados dobravam a rolagem da aba.
 *
 * 🔑 Nenhum número de regra mora aqui. Tudo vem de GET /api/earnings, e se a
 * regra não carregar os blocos não desenham número nenhum.
 */
type Qual = 'vault' | 'producao' | 'stake';

const ABAS: ReadonlyArray<{ readonly id: Qual; readonly rotulo: string }> = [
  { id: 'vault', rotulo: L('Fundo', 'Fund') },
  { id: 'producao', rotulo: L('Divisão', 'Split') },
  { id: 'stake', rotulo: 'Stake' },
];

export function Earnings() {
  const [qual, setQual] = useState<Qual>('vault');
  const e = useEarnings();

  return (
    <section className="min-w-0 space-y-3">
      {/* DS 2027: o mesmo segmento do SPOT | DEX — Anton, a aba aberta em rua. */}
      <div className="grid grid-cols-3 border-2 border-linha p-0.5" role="tablist" aria-label={L('Fundo e regras', 'Fund and rules')}>
        {ABAS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={qual === a.id}
            onClick={() => setQual(a.id)}
            className={cn(
              'min-h-[44px] min-w-0 truncate px-1 text-center font-impact text-[18px] uppercase leading-none transition-colors',
              qual === a.id ? 'bg-rua text-asfalto-27' : 'text-mudo hover:text-papel',
            )}
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      {e.status === 'carregando' && (
        <p className="py-4 font-prova text-[14px] uppercase tracking-normal text-mudo">{L('Carregando…', 'Loading…')}</p>
      )}
      {e.status === 'erro' && (
        <p className="text-[16px] text-papel">{L('Não carregou. Tente daqui a pouco.', 'Didn’t load. Try again shortly.')}</p>
      )}
      {e.status === 'ok' && qual === 'vault' && (
        <BlocoVault regra={e.regras.vault} fundo={e.fundo} meu={e.meu} verSplit={() => setQual('producao')} />
      )}
      {e.status === 'ok' && qual === 'producao' && (
        <BlocoProducao regra={e.regras.producao} fundo={e.fundo} meu={e.meu} />
      )}
      {e.status === 'ok' && qual === 'stake' && <BlocoStake regra={e.regras.stake} />}
    </section>
  );
}
