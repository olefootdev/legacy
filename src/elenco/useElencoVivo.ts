import { useEffect } from 'react';
import { useGameDispatch, useGameStore } from '@/game/store';
import { TEMPORADA_ATUAL } from '@/game/temporada';
import { diaDeBrasilia } from '@/game/dailyChallenges';
import { semanaISO } from './elencoVivo';

/**
 * Roda a virada do elenco (uma vez por temporada), as propostas da semana,
 * as metas do conselho e o fechamento do caixa (Fases 2 e 3).
 * Só com elenco carregado (11+), pra não revelar jovens num save que a nuvem ainda vai trocar.
 */
export function useElencoVivo(): void {
  const dispatch = useGameDispatch();
  const n = useGameStore((s) => Object.keys(s.players).length);
  const temporada = useGameStore((s) => s.elencoVivo?.temporada);
  const semana = useGameStore((s) => s.elencoVivo?.semanaDasPropostas);
  const tempConselho = useGameStore((s) => s.conselho?.temporada);
  const semanaCaixa = useGameStore((s) => s.conselho?.semana);
  useEffect(() => {
    if (n < 11) return;
    if (temporada !== TEMPORADA_ATUAL) dispatch({ type: 'VIRAR_TEMPORADA_DO_ELENCO', temporada: TEMPORADA_ATUAL });
    const agora = semanaISO(diaDeBrasilia());
    if (semana !== agora) dispatch({ type: 'GERAR_PROPOSTAS_DA_SEMANA', semana: agora });
    // Fase 3: metas do conselho (depois da virada do elenco, pra saber se há jovens da base) e o caixa da semana.
    if (temporada === TEMPORADA_ATUAL && tempConselho !== TEMPORADA_ATUAL) dispatch({ type: 'ABRIR_TEMPORADA_DO_CONSELHO', temporada: TEMPORADA_ATUAL });
    if (semanaCaixa !== agora) dispatch({ type: 'FECHAR_SEMANA_DO_CAIXA', semana: agora });
  }, [n, temporada, semana, tempConselho, semanaCaixa, dispatch]);
}
