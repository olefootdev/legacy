import { Link } from 'react-router-dom';
import { BarraSegmentos, UmaLinha } from '@/components/ui';
import { useGameStore } from '@/game/store';
import { L, LOCALE } from '@/i18n/L';
import { MEDALHAS } from './medalhas';
import { NoveDeRespeito } from './NoveDeRespeito';
import { nivelDeRespeito, nomeDoNivel } from './respeito';

/** Manager: o nível de Respeito, o quanto falta e a porta do álbum. */
export function CartaoDoRespeito() {
  const r = useGameStore((s) => s.respeito);
  const n = nivelDeRespeito(r);
  const ganhas = Object.keys(r?.medalhas ?? {}).length;
  return (
    <Link to="/manager/medalhas" className="flex min-w-0 items-center gap-4 border-2 border-ouro-27 bg-asfalto-27 px-4 py-4 transition-colors hover:bg-concreto">
      <NoveDeRespeito nivel={n.nivel} className="h-20 w-auto shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex min-w-0 items-baseline justify-between gap-3">
          <UmaLinha className="font-impact text-[22px] uppercase leading-[1.2] text-papel">{nomeDoNivel(n.nivel)}</UmaLinha>
          <span className="shrink-0 font-impact text-[16px] text-ouro-27">{L(`Nível ${n.nivel}`, `Level ${n.nivel}`)}</span>
        </span>
        <BarraSegmentos valor={n.fracao} max={1} tom="ouro" />
        <span className="font-prova text-[12px] text-mudo">
          {n.proximo == null ? L('O 9 está completo.', 'The 9 is complete.') : L(`Faltam ${n.faltam.toLocaleString(LOCALE)} de respeito`, `${n.faltam.toLocaleString(LOCALE)} respect to go`)}
          {' · '}{L(`${ganhas} de ${MEDALHAS.length} medalhas`, `${ganhas} of ${MEDALHAS.length} medals`)}
        </span>
      </span>
    </Link>
  );
}
