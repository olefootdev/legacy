/** Quem escreveu no Muro ou jogou o desafio antes de ter conta leva tudo para o clube assim que ele nasce. */
import { useEffect } from 'react';
import { useGameDispatch, useGameStore } from '@/game/store';
import { lerGuardado } from './muroClient';

export function LevaDoMuro() {
  const dispatch = useGameDispatch();
  const temClube = useGameStore((s) => !!s.userSettings?.managerProfile);
  const nome9 = useGameStore((s) => s.historia?.nome9);
  const segura = useGameStore((s) => s.historia?.segura ?? -1);
  useEffect(() => {
    if (!temClube) return;
    const g = lerGuardado();
    if (g.nome && !nome9) dispatch({ type: 'HISTORIA_NOME', nome: g.nome });
    if (g.segura != null && g.segura > segura) dispatch({ type: 'HISTORIA_SEGUROU', minutos: g.segura });
  }, [temClube, nome9, segura, dispatch]);
  return null;
}
