/** Abre a janela JOGAR (mora no Layout) de qualquer tela. */
const EVENTO = 'olefoot:jogar';
export const abrirJogar = () => window.dispatchEvent(new Event(EVENTO));
export function ouvirJogar(fn: () => void): () => void {
  window.addEventListener(EVENTO, fn);
  return () => window.removeEventListener(EVENTO, fn);
}
