/**
 * DROP DE LENDA na Ole Smart Hub (F4 dos 3 menus): a lenda mais nova listada no
 * mercado, em uma carta só, na aba AGORA. A mesma busca da home (cache de 5 min
 * em useLegendDrops) — o drop agora mora em três lugares: home, hub e o selo
 * NOVO do LEGENDS no menu.
 */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useLegendDrops } from '@/components/home/rua/useLegendDrops';
import { track } from '@/analytics/track';
import { L } from '@/i18n/L';

let vistoNaSessao = false;

export function DropHub() {
  const [lenda] = useLegendDrops(1);
  useEffect(() => {
    if (!lenda || vistoNaSessao) return;
    vistoNaSessao = true;
    track('drop_visto', { onde: 'hub', novo: lenda.isNew });
  }, [lenda]);
  if (!lenda) return null;

  return (
    <Link
      to="/mercado/transfer"
      onClick={() => track('cabine_acao', { pagina: 'home_hub', acao: 'drop_lenda' })}
      className="group flex min-w-0 items-stretch gap-3 border-2 border-ouro-27 bg-asfalto-27 p-2.5 transition-colors hover:bg-concreto"
      aria-label={L(`Drop de lenda: ${lenda.name}, ver no mercado`, `Legend drop: ${lenda.name}, see in market`)}
    >
      <div className="h-[72px] w-[58px] shrink-0 overflow-hidden bg-concreto">
        {lenda.portraitUrl ? (
          <img src={lenda.portraitUrl} alt="" className="h-full w-full object-cover object-top" loading="lazy" />
        ) : (
          <span className="flex h-full items-center justify-center font-impact text-[22px] text-ouro-27">{lenda.name.charAt(0)}</span>
        )}
      </div>
      <div className="flex min-w-0 grow flex-col justify-between gap-1">
        <span className="flex items-center justify-between gap-2 font-prova text-[9px] font-bold uppercase tracking-[0.22em] text-ouro-27">
          <span>{L('Drop de lenda', 'Legend drop')}</span>
          {lenda.isNew && <span className="bg-rua px-1.5 py-px tracking-[0.12em] text-asfalto-27">{L('NOVO', 'NEW')}</span>}
        </span>
        <span className="block min-w-0 truncate font-impact text-[20px] uppercase leading-none text-papel">{lenda.name}</span>
        <span className="flex items-center justify-between gap-2 font-prova text-[11px] text-mudo">
          <span>{lenda.pos} · OVR <b className="text-papel">{lenda.ovr}</b></span>
          <span className="text-rua group-hover:text-papel">{L('Mercado →', 'Market →')}</span>
        </span>
      </div>
    </Link>
  );
}
