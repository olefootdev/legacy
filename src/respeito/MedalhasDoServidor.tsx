import { useEffect } from 'react';
import { titulosDosPremios, usePremiosDoManager } from '@/carreira/premiosCliente';
import { useGameDispatch, useGameStore } from '@/game/store';
import { useLegacyLeague } from '@/legacyLeague/useLegacyLeague';

/** Home: prêmios que só o servidor conhece viram medalha (as duas leituras têm cache). */
export function MedalhasDoServidor() {
  const dispatch = useGameDispatch();
  const premios = usePremiosDoManager();
  const liga = useLegacyLeague();
  const tem = useGameStore((s) => s.respeito?.medalhas);
  useEffect(() => {
    const ids: string[] = [];
    if (premios && typeof premios === 'object') {
      const meus = titulosDosPremios(premios.meusPremios ?? []);
      if (meus.some((t) => t.tipo === 'mes')) ids.push('manager-do-mes');
      if (meus.some((t) => t.tipo === 'ano')) ids.push('best-manager-of-the-year');
    }
    if (liga && typeof liga === 'object' && ((liga.titulos?.length ?? 0) > 0 || (liga.minha?.pontos ?? 0) >= 1000)) ids.push('topo-da-escada');
    const novas = ids.filter((id) => !tem?.[id]);
    if (novas.length) dispatch({ type: 'REGISTRAR_MEDALHAS_DO_SERVIDOR', ids: novas });
  }, [premios, liga, tem, dispatch]);
  return null;
}
