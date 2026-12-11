/**
 * Observa o time do manager na Liga Global e dispara CLAIM_GLOBAL_LEAGUE_MILESTONES
 * para cada marco atingido (10/50/100/300/1000 em partidas, gols, pontos, vitórias).
 *
 * (Até a virada de temporada de 10/12 — ver o comentário no efeito.)
 * REGRA ANTIGA (fix 2026-05-18d):
 *   Marcos NÃO pagam retroativo. Se o `globalLeagueMilestonesClaimed` está
 *   vazio E o time já tem stats acumuladas (ex.: simuladas pela Edge Function
 *   global-league-tick ANTES do user logar), todos os marcos já atingidos
 *   são marcados como "claimed" SEM grant. Só os marcos que o user atingir
 *   DAQUI EM DIANTE pagam EXP.
 *
 *   Sem essa proteção, todo manager novo que entra na liga global recebe
 *   instantaneamente os marcos retroativos (~117k EXP) porque a Edge Function
 *   simula partidas pra deixar a liga viva.
 *
 * Roda no boot e a cada atualização do `globalLeagueMVP` (hidratação + realtime).
 * Idempotente: cada marco só é "marcado" 1× — controle via `globalLeagueMilestonesClaimed`.
 */

import { useEffect } from 'react';
import { useGameDispatch, useGameStore } from '@/game/store';
import { milestonesReachedByTeam } from '@/match/globalLeagueMilestones';

export function useGlobalLeagueMilestoneRewards() {
  const dispatch = useGameDispatch();
  const club = useGameStore((s) => s.club);
  const managerProfile = useGameStore((s) => s.userSettings?.managerProfile);
  const globalLeagueMVP = useGameStore((s) => s.globalLeagueMVP);
  const claimed = useGameStore((s) => s.globalLeagueMilestonesClaimed);

  useEffect(() => {
    if (!globalLeagueMVP) return;
    const managerId = managerProfile?.email ?? club?.id;
    if (!managerId) return;
    const myTeam = globalLeagueMVP.teams.find((t) => t.managerId === managerId);
    if (!myTeam) return;

    const reached = milestonesReachedByTeam(myTeam);
    if (reached.length === 0) return;

    const alreadyClaimed = new Set(claimed ?? []);
    const fresh = reached.filter((id) => !alreadyClaimed.has(id));
    if (fresh.length === 0) return;

    // Até 10/12 a 1ª vez que o hook via o time (lista vazia) marcava tudo como
    // visto SEM pagar: os times tinham stats de antes do controle de marcos.
    // A virada de temporada (10/12, src/game/temporada.ts) zerou as stats
    // all-time de TODOS os times junto com a lista de marcos — tudo o que um
    // time atinge daqui em diante foi jogado e paga.
    dispatch({ type: 'CLAIM_GLOBAL_LEAGUE_MILESTONES', milestoneIds: fresh });
  }, [globalLeagueMVP, claimed, club?.id, managerProfile?.email, dispatch]);
}
