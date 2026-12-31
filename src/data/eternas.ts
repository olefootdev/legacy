/**
 * LENDAS ETERNAS — quem já partiu fica em Lendas para sempre e sai do mercado.
 *
 * A carta não se vende, não se revende e não se empresta; quem já tem, joga com
 * ela. No banco é `legacy_players.eternizado`; no servidor, `naoSaiDoClube`
 * (server/src/routes/squadMarket.ts). Os ids das cartas são `legacy-<slug>-<fase>`.
 *
 * Palhinha (Jorge Ferreira da Silva, 14/12/1967 – 02/12/2026): decisão do fundador, 31/12/2026.
 */
export const LENDAS_ETERNAS = ['palhinha'] as const;

export const ehLendaEterna = (id: string): boolean =>
  LENDAS_ETERNAS.some((slug) => id === slug || id.replace(/^(legacy-)+/, '').startsWith(`${slug}-`));
