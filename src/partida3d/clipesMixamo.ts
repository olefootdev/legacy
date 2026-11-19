/** Clipes do "Soccer Game Pack" (Mixamo) usados no palco 3D — fonte única do empacotador e do animador. */
/** Clipes em laço, misturados por peso a cada quadro. */
export type Loco = 'parado' | 'frente' | 'corrida' | 'costas' | 'esquerda' | 'direita' | 'goleiroParado' | 'comemora' | 'lamenta';
export type Golpe = 'passe' | 'chute' | 'cabeceio' | 'defesaEsq' | 'defesaDir' | 'pega';

/**
 * Arquivo (no pack, ou na raiz de public/partida3d/mixamo/ com `foraDoPack`) +
 * velocidade natural (m/s) dos clipes de locomoção.
 */
export const CLIPES: Record<Loco | Golpe, { arq: string; v?: number; manterRaiz?: boolean; contato?: number; foraDoPack?: boolean }> = {
  parado: { arq: 'offensive idle' },
  goleiroParado: { arq: 'goalkeeper idle (2)' },
  frente: { arq: 'jog forward', v: 2.59 },
  corrida: { arq: 'corrida', v: 5.7, foraDoPack: true },
  costas: { arq: 'jog backward', v: 2.38 },
  esquerda: { arq: 'jog strafe left', v: 3.0 },
  direita: { arq: 'jog strafe right', v: 2.4 },
  comemora: { arq: 'Victory' },
  lamenta: { arq: 'Disappointed' },
  // `contato`: segundo do clipe em que o pé/cabeça toca a bola — começa dali (a bola já saiu).
  passe: { arq: 'kick soccerball', contato: 0.22 },
  chute: { arq: 'kick soccerball (2)', contato: 0.2 },
  cabeceio: { arq: 'header soccerball', contato: 0.55 },
  defesaEsq: { arq: 'goalkeeper diving save', manterRaiz: true, contato: 0.35 },
  defesaDir: { arq: 'goalkeeper diving save (2)', manterRaiz: true, contato: 0.35 },
  pega: { arq: 'goalkeeper catch (2)', contato: 0.2 },
};
