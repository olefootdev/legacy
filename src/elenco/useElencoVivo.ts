import { useEffect } from 'react';
import { useGameDispatch, useGameStore } from '@/game/store';
import { TEMPORADA_ATUAL } from '@/game/temporada';
import { diaDeBrasilia } from '@/game/dailyChallenges';
import { semanaISO } from './elencoVivo';

/**
 * Roda a virada do elenco (uma vez por temporada) e as propostas da semana.
 * Só com elenco carregado (11+), pra não revelar jovens num save que a nuvem ainda vai trocar.
 */
export function useElencoVivo(): void {
  const dispatch = useGameDispatch();
  const n = useGameStore((s) => Object.keys(s.players).length);
  const temporada = useGameStore((s) => s.elencoVivo?.temporada);
  const semana = useGameStore((s) => s.elencoVivo?.semanaDasPropostas);
  useEffect(() => {
    if (n < 11) return;
    if (temporada !== TEMPORADA_ATUAL) dispatch({ type: 'VIRAR_TEMPORADA_DO_ELENCO', temporada: TEMPORADA_ATUAL });
    const agora = semanaISO(diaDeBrasilia());
    if (semana !== agora) dispatch({ type: 'GERAR_PROPOSTAS_DA_SEMANA', semana: agora });
  }, [n, temporada, semana, dispatch]);
}
