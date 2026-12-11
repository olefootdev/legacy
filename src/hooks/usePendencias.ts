/**
 * usePendencias — o que está esperando o manager, contado por porta do menu.
 *
 * F0 da home horizontal (3 menus): alimenta os SELOS do menu esquerdo e a
 * cabine padrão da direita. Mesma régua que a Home usa pro `homeMode`
 * (suspensos, contratos esgotados, lesionados, pedido do vestiário,
 * propostas P2P) — sem fonte nova.
 *
 * Seletores com referência ESTÁVEL (nada de `?? []` dentro do seletor: quebra
 * o cache do useSyncExternalStore e derruba a tela em loop).
 */
import { useMemo } from 'react';
import { useGameStore } from '@/game/store';
import { useNextGlobalFixture } from '@/hooks/useNextGlobalFixture';
import { MATCHDAY_WINDOW_MS } from '@/pages/homeMode';

export interface Pendencias {
  suspensos: number;
  contratosEsgotados: number;
  lesionados: number;
  /** Pedido de jogador esperando resposta (Vestiário). */
  pedidos: number;
  /** Propostas de compra recebidas (P2P). */
  propostas: number;
  /** Soma do que pede decisão no CLUBE. */
  clube: number;
  /** Soma do que pede decisão no MERCADO. */
  mercado: number;
  /** Partida da Liga Global ao vivo ou começando dentro da janela de dia de jogo. */
  diaDeJogo: boolean;
}

export function usePendencias(nowMs: number): Pendencias {
  const players = useGameStore((s) => s.players);
  const playerHealth = useGameStore((s) => s.playerHealth);
  const playerRequests = useGameStore((s) => s.playerRequests);
  const incomingOffers = useGameStore((s) => s.managerProspectMarket?.incomingOffers);
  const next = useNextGlobalFixture();

  return useMemo(() => {
    let suspensos = 0;
    let contratosEsgotados = 0;
    let lesionados = 0;
    for (const p of Object.values(players ?? {})) {
      const h = playerHealth?.[p.id];
      if ((h?.suspendedMatches ?? 0) > 0) suspensos++;
      if ((h?.outForMatches ?? 0) > 0) lesionados++;
      if (p.contractExpired === true) contratosEsgotados++;
    }
    const pedidos = playerRequests?.length ?? 0;
    const propostas = incomingOffers?.length ?? 0;
    const falta = next ? next.scheduledKickoffMs - nowMs : null;
    const diaDeJogo = falta != null && falta <= MATCHDAY_WINDOW_MS && falta > -2 * 60 * 60 * 1000;
    return {
      suspensos,
      contratosEsgotados,
      lesionados,
      pedidos,
      propostas,
      clube: suspensos + contratosEsgotados + lesionados + pedidos,
      mercado: propostas,
      diaDeJogo,
    };
  }, [players, playerHealth, playerRequests, incomingOffers, next, nowMs]);
}
