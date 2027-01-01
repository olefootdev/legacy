/**
 * Onde mora a FICHA de cada carta (nome, história, imagem, vídeo) — docs/CARTAS-NA-SOLANA.md.
 * A Solana guarda dono, número e total; a ficha fica no Arweave, que não depende do nosso site.
 *
 * O endereço mora em `legacy_players.ficha_uri` e entra pelo painel, com o que `npm run cartas:midias -- … --de-verdade`
 * imprime. Arweave não apaga e não corrige: só depois de o Olefoot e o dono do rosto aprovarem arte e textos.
 */
import type { RedeSolana } from './naRede.js';

const ARWEAVE = /^https:\/\/arweave\.net\/[A-Za-z0-9_-]{43}$/;
export const fichaPermanente = (uri: unknown): uri is string => typeof uri === 'string' && ARWEAVE.test(uri);

/** null = ainda não subiu. Na rede de verdade, sem ficha permanente não se emite. */
export function uriDaFicha(rede: RedeSolana, carta: string, guardada?: string | null): string | null {
  return fichaPermanente(guardada) ? guardada : rede === 'devnet' ? `https://game.olefoot.ai/cartas/${carta}.json` : null;
}
