/**
 * Os tempos de tela de um lance na Partida Rápida (uma conta só): o relógio do aparelho (`QuickPlanPlayer`), o diretor
 * de apresentação (`src/partidaViva/diretor.ts`) e as réguas de tempo de tela usam estes números.
 */
import type { MatchEventTier, MatchPlanEvent } from './quickPlanTypes';

/** LEGACY: minuto que abre com lance encenado — o relógio só pisca e o lance entra. */
export const MINUTO_COM_LANCE_MS = 200;
/** Duração da CHAMADA de transição antes de um lance de alto sinal (contexto). */
export const LEADIN_MS = 1300;
/** Janela maior quando a chamada tem 3 opções de reação (ler + escolher). */
export const LEADIN_REACT_MS = 2800;
/** Quanto o relógio "segura" num lance pra dar tempo de ler. */
export const HOLD_MS: Record<MatchEventTier, number> = { epic: 2400, big: 1700, normal: 950, minor: 600 };
/** LEGACY: o momento decisivo tem prazo — sem resposta, o jogador decide sozinho (o jogo nunca fica parado). */
export const PRAZO_DECISIVO_MS = 10000;

/**
 * ACRÉSCIMOS (LEGACY, Fase 12): minutos que o juiz dá no fim de cada tempo, pelas
 * paradas que já aconteceram (gol, lesão, cartão, pênalti; trocas no 2º tempo).
 * Pura: o relógio e o estudo de tempo de tela (scripts/estudo-tempo-de-tela.ts) usam a mesma.
 */
export function acrescimoDaEtapa(vistos: readonly MatchPlanEvent[], tempo: 1 | 2, trocas = 0): number {
  const [de, ate] = tempo === 1 ? [1, 45] : [46, 90];
  let paradas = 0;
  for (const e of vistos) {
    if (e.minute < de || e.minute > ate) continue;
    const k = e.kind.replace(/_(home|away)$/, '');
    paradas += k === 'goal' ? 0.6 : k === 'injury' ? 1.2 : k === 'yellow' || k === 'red' ? 0.35 : k === 'penalty' ? 0.8 : 0;
  }
  if (tempo === 2) paradas += trocas * 0.3;
  return Math.max(tempo === 1 ? 1 : 2, Math.min(tempo === 1 ? 4 : 6, Math.round(1 + paradas)));
}
