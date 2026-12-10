// LEGACY 5 · F4 — a força do toque: o 2D calcula, o 3D escolhe o gesto, o som e a câmera reagem (sem puxar o coreógrafo).

/** A partir desta força a finalização é o chute forte (o gesto `cobranca` no 3D, o estalo no som, o tranco da câmera). */
export const CHUTE_FORTE_2D = 0.65;

/**
 * A FORÇA DO TOQUE (0–1), pela distância até o alvo e o tipo. Finalização: 8 m (na cara do gol) = 0,35, colocada;
 * 30 m = 1, de longe (cheia). Passe: 6 m = 0, 46 m = 1; a bola alta pede um pouco mais. O 3D escolhe o gesto por ela
 * (mixamo3d, `golpeDaMatriz`).
 */
export function forcaDoToque(x0: number, z0: number, x1: number, z1: number, chute: boolean, altura = 0): number {
  const d = Math.hypot(x1 - x0, z1 - z0);
  const f = chute ? 0.35 + ((d - 8) / 22) * 0.65 : (d - 6) / 40 + (altura > 1.2 ? 0.1 : 0);
  return Math.max(0, Math.min(1, f));
}
