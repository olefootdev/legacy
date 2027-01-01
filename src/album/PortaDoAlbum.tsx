import { Link } from 'react-router-dom';
import { useGameStore } from '@/game/store';
import { arte } from '@/historia/Palco';
import { L } from '@/i18n/L';
import { CARDS, cardFechado, cardsFechados, nivelDoCard, quantosCards } from './album';
import { fichaDoCard } from './ficha';

/** A porta do Álbum (Perfil e Carreira): todos os lugares, cheios ou em sombra. Leve: não carrega o 3D. */
export function PortaDoAlbum() {
  const h = useGameStore((s) => s.historia);
  const novos = cardsFechados(h).length;
  return (
    <Link to="/album" className="flex min-w-0 flex-col gap-3 border-2 border-linha bg-concreto p-4 hover:border-papel focus-visible:outline-2 focus-visible:outline-rua">
      <span className="flex items-baseline justify-between gap-3 font-impact uppercase leading-tight">
        <span className="text-[24px] text-papel">{L('Álbum', 'Album')}</span>
        {novos ? <span className="bg-rua px-2.5 py-1 text-[16px] text-asfalto-27">{novos === 1 ? L('1 card novo', '1 new card') : L(`${novos} cards novos`, `${novos} new cards`)}</span>
          : <span className="text-[18px] text-ouro-27">{quantosCards(h)}/{CARDS.length}</span>}
      </span>
      <span aria-hidden className="grid grid-cols-8 gap-1.5">
        {CARDS.map((n) => {
          const nivel = cardFechado(h, n) ? 0 : nivelDoCard(h, n);
          return (
            <span key={n} className={`relative aspect-[5/7] overflow-hidden bg-linha ${nivel === 3 ? 'border-2 border-[#8fcbf7]' : nivel === 2 ? 'border-2 border-ouro-27' : nivel === 1 ? 'border-2 border-papel' : cardFechado(h, n) ? 'border-2 border-rua' : 'border border-dashed border-linha'}`}>
              <img src={arte(fichaDoCard(n, nivel || 1).pessoa)} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} style={{ height: '100%' }} className={`absolute inset-0 w-full max-w-none object-cover object-top ${nivel ? '' : 'brightness-0'}`} />
            </span>
          );
        })}
      </span>
    </Link>
  );
}
