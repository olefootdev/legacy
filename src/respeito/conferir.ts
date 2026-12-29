/** Liga o Respeito ao save: confere medalhas e soma a rotina. PURO (o dia vem de fora). */
import type { OlefootGameState } from '@/game/types';
import { CAMPOS_DAS_MEDALHAS, medalhasMerecidas } from './medalhas';
import { comMedalhas, comRotina, eventosNovos, hidratarRespeito, respeitoVazio, type RespeitoState } from './respeito';

/** Entrega o que este save já merece (abrir o jogo, juntar aparelhos, virar a temporada). */
export function respeitoConferido(s: Partial<OlefootGameState>, dia: string, temporada: string): RespeitoState {
  return comMedalhas(hidratarRespeito(s.respeito), medalhasMerecidas(s), dia, temporada);
}

/** Depois de cada ação: só confere se algo que as regras leem mudou. Devolve o mesmo objeto se nada entrou. */
export function comRespeito(antes: OlefootGameState, depois: OlefootGameState, dia: () => string, temporada: string): OlefootGameState {
  if (antes === depois) return depois;
  const pontuou = antes.managerScore !== depois.managerScore;
  const mudou = CAMPOS_DAS_MEDALHAS.some((c) => antes[c] !== depois[c]);
  if (!pontuou && !mudou) return depois;
  const base = depois.respeito ?? respeitoVazio();
  let r = base;
  if (pontuou) r = comRotina(r, eventosNovos(antes.managerScore, depois.managerScore), dia());
  if (mudou) {
    const faltam = medalhasMerecidas(depois).filter((id) => !r.medalhas[id]);
    if (faltam.length) r = comMedalhas(r, faltam, dia(), temporada);
  }
  return r === base ? depois : { ...depois, respeito: r };
}
