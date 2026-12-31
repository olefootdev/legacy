/**
 * Mercado (31/12, simplificado): comprar, vender e loja, com as lendas na vitrine.
 */
import { useGameStore } from '@/game/store';
import { useTrackScreen } from '@/progression/trackEvent';
import { LinhaPorta, PortaArte, SecaoRua, TopoPagina } from '@/components/ui';
import { CartaLenda } from '@/components/home/rua/DropLenda';
import { useLegendDrops } from '@/components/home/rua/useLegendDrops';
import { usePendencias } from '@/hooks/usePendencias';
import { formatExp } from '@/systems/economy';
import { L } from '@/i18n/L';
import { useState } from 'react';

export function MarketHub() {
  useTrackScreen('screen_market_hub');
  const exp = useGameStore((s) => s.finance.ole ?? 0);
  const legends = useLegendDrops(8);
  const [agora] = useState(() => Date.now());
  const pend = usePendencias(agora);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-3.5 px-3.5 pb-8">
      <TopoPagina
        titulo={L('Mercado', 'Market')}
        arte="leilao"
        className="min-h-[170px] sm:min-h-[220px]"
        aside={<span className="bg-ouro-27 px-3 py-2 font-impact text-[20px] leading-none text-asfalto-27 tabular-nums">{formatExp(exp)} EXP</span>}
      />
      <nav aria-label={L('Seções do mercado', 'Market sections')} className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-[1.6fr_1fr_1fr]">
        <PortaArte destaque alta className="col-span-2 lg:col-span-1" titulo={L('Comprar', 'Buy')} arte="contrato" foco="50% 50%" to="/mercado/transfer" selo={pend.propostas ? L(`${pend.propostas} propostas`, `${pend.propostas} offers`) : undefined} />
        <PortaArte alta titulo={L('Vender', 'Sell')} arte="elenco" foco="38% 50%" to="/clube/valores" />
        <PortaArte alta titulo={L('Loja', 'Store')} arte="loja" foco="50% 50%" to="/mercado/loja" />
      </nav>

      {legends.length > 0 && (
        <section aria-label={L('Lendas', 'Legends')} className="flex min-w-0 flex-col pt-3">
          <SecaoRua label={L('Lendas', 'Legends')} aside={legends.length} />
          <ul className="-mx-3.5 flex max-w-none snap-x snap-mandatory gap-3.5 overflow-x-auto px-3.5 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {legends.map((lg) => <li key={lg.id} className="shrink-0 snap-start"><CartaLenda legend={lg} /></li>)}
          </ul>
        </section>
      )}

      <div className="grid min-w-0 grid-cols-1 lg:grid-cols-3 lg:gap-x-8">
        <LinhaPorta titulo={L('Página das lendas', 'Legend pages')} to="/legend" />
        <LinhaPorta titulo={L('Bolsa ao vivo', 'Live exchange')} to="/mercado/vivo" />
      </div>
    </div>
  );
}
