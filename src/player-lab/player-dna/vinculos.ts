/**
 * Ponte Player Lab → partida: os atletas APROVADOS (ou já exportados) que têm vínculo com um
 * jogador do jogo. A partida 3D consulta por id da ficha; sem vínculo, segue o sorteio de sempre.
 * Nada aqui decide jogo: só o visual do corpo 3D.
 */
import type { PlayerDNA } from '../types/dna';

const porJogador = new Map<string, PlayerDNA>();
let carregado: Promise<number> | null = null;

/** Lê a biblioteca uma vez (IndexedDB). Falhou? A partida segue sem visual personalizado. */
export function carregarVinculos(forcar = false): Promise<number> {
  if (carregado && !forcar) return carregado;
  carregado = (async () => {
    try {
      const { repositorio } = await import('../player-library/banco');
      const todos = await repositorio.listar();
      porJogador.clear();
      for (const d of todos) {
        const id = d.vinculo?.jogadorId;
        if (id && (d.status === 'approved' || d.status === 'exported') && d.origem !== 'importado') porJogador.set(id, d);
      }
      return porJogador.size;
    } catch (e) {
      console.warn('[player-lab] biblioteca indisponível — a partida usa o visual sorteado', e);
      return 0;
    }
  })();
  return carregado;
}

export const dnaDoJogador = (jogadorId: string): PlayerDNA | undefined => porJogador.get(jogadorId);
/** Pra teste e pré-visualização (o Lab mostra o atleta na partida sem precisar aprovar). */
export function vincularEmMemoria(jogadorId: string, dna: PlayerDNA | null): void {
  if (dna) porJogador.set(jogadorId, dna); else porJogador.delete(jogadorId);
}
