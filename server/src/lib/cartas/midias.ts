/**
 * Onde mora a FICHA de cada carta (nome, história, imagem, vídeo) — docs/CARTAS-NA-SOLANA.md.
 * A Solana guarda dono, número e total; a ficha fica no Arweave, que não depende do nosso site.
 *
 * Quem preenche é `npm run cartas:midias -- … --de-verdade`. Arweave não apaga e não corrige:
 * só depois de o Olefoot e o dono do rosto aprovarem arte e textos.
 */
import type { RedeSolana } from './naRede.js';

const PERMANENTE: Record<string, string> = {};

/** null = ainda não subiu. Na rede de verdade, sem ficha permanente não se emite. */
export function uriDaFicha(rede: RedeSolana, carta: string): string | null {
  return PERMANENTE[carta] ?? (rede === 'devnet' ? `https://game.olefoot.ai/cartas/${carta}.json` : null);
}
