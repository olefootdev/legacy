/**
 * Catálogo dos Genesis com 3D (sem three.js): a partida lê daqui quem tem rosto digital antes de baixar o 3D.
 * O provedor que veste está em elencoDigital.ts.
 */
export type PorteGenesis = 'magro' | 'atletico' | 'forte' | 'robusto' | 'goleiro';
export interface GenesisDigital { id: string; nome: string; n: number; gol?: boolean; altura: number; porte: PorteGenesis; /** Cabeça Premium (docs/ATLETA-PREMIUM.md), fora do git. */ premium?: string }
export const GENESIS: GenesisDigital[] = [
  { id: '007', nome: 'Bruno Guina', n: 8, altura: 1.77, porte: 'magro' },
  { id: '012', nome: 'Gui Nunez', n: 9, altura: 1.81, porte: 'robusto' },
  { id: '006', nome: 'Augusto Bobby', n: 10, altura: 1.79, porte: 'atletico' },
  { id: '045', nome: 'Sun Tsung', n: 2, altura: 1.75, porte: 'forte' },
  { id: '032', nome: 'Murilo Garcia', n: 1, gol: true, altura: 1.9, porte: 'goleiro' },
  // 2ª leva (30/11)
  { id: '004', nome: 'Ahmad Al-Kuwari', n: 11, altura: 1.78, porte: 'atletico' },
  { id: '010', nome: 'Flavio Medina', n: 5, altura: 1.82, porte: 'forte' },
  { id: '011', nome: 'Eurico Freddy', n: 15, altura: 1.86, porte: 'forte' },
  { id: '016', nome: 'Henrine Tito', n: 7, altura: 1.79, porte: 'atletico' },
  { id: '019', nome: 'Joel Andinho', n: 3, altura: 1.84, porte: 'magro' },
  { id: '025', nome: 'Luca Preto', n: 6, altura: 1.76, porte: 'atletico' },
  { id: '034', nome: 'Mathias Jimenez', n: 18, altura: 1.77, porte: 'atletico' },
  { id: '042', nome: 'Satto Nakamoto', n: 4, altura: 1.83, porte: 'forte' },
  { id: '044', nome: 'Luiz Spiner', n: 12, gol: true, altura: 1.88, porte: 'goleiro' },
  { id: '046', nome: 'Patrick Taliano', n: 19, altura: 1.8, porte: 'robusto' },
  // 3ª leva (30/11)
  { id: '001', nome: 'Adrien Ayo', n: 14, altura: 1.78, porte: 'atletico' },
  { id: '014', nome: 'Helinho', n: 13, altura: 1.74, porte: 'magro' },
  { id: '020', nome: 'John Malby', n: 22, altura: 1.83, porte: 'forte' },
  { id: '022', nome: 'Julio Camargo', n: 16, altura: 1.79, porte: 'atletico' },
  { id: '026', nome: 'Lyov Miroslav', n: 23, gol: true, altura: 1.9, porte: 'goleiro' },
  { id: '029', nome: 'Marinho Souza', n: 20, altura: 1.75, porte: 'magro' },
  { id: '030', nome: 'Martine Pache', n: 21, altura: 1.8, porte: 'atletico' },
  { id: '037', nome: 'Aljariri Rahman', n: 25, altura: 1.81, porte: 'atletico' },
  { id: '039', nome: 'Sanjay Ravi', n: 24, gol: true, altura: 1.87, porte: 'goleiro' },
  { id: '043', nome: 'Savinho Davila', n: 17, altura: 1.72, porte: 'magro' },
  { id: '049', nome: 'Victor Suarez', n: 26, altura: 1.77, porte: 'atletico' },
  // 4ª leva (30/11): cabelo longo, gorro, moicano, sorriso fechado, tatuagem
  { id: '008', nome: 'Adriano Carioca', n: 27, altura: 1.83, porte: 'robusto' },
  { id: '009', nome: 'Felipe Ybere', n: 28, altura: 1.73, porte: 'magro' },
  { id: '017', nome: 'James Oliver', n: 29, altura: 1.86, porte: 'forte' },
  { id: '021', nome: 'Juan Figueroa', n: 30, altura: 1.78, porte: 'atletico' },
  { id: '031', nome: 'Moacir Ruda', n: 31, altura: 1.74, porte: 'magro' },
  { id: '033', nome: 'Omar Khalid', n: 32, gol: true, altura: 1.87, porte: 'goleiro' },
  { id: '036', nome: 'Polk Idea', n: 33, altura: 1.88, porte: 'forte' },
  { id: '047', nome: 'Dario Tcheco', n: 34, altura: 1.79, porte: 'atletico' },
  { id: '048', nome: 'Caue Ubirajara', n: 35, altura: 1.8, porte: 'robusto' },
  { id: '050', nome: 'Zimbabwe Konolulo', n: 36, gol: true, altura: 1.92, porte: 'goleiro' },
  // 5ª leva (11/12): os 3 que só tinham card dourado/sépia (cor refeita por scripts/digitalizar/colorir_card.py)
  { id: '013', nome: 'Bernard Gustave', n: 37, altura: 1.78, porte: 'atletico' },
  { id: '028', nome: 'Marcelinho Souza', n: 38, altura: 1.8, porte: 'atletico' },
  { id: '040', nome: 'Ruiz Pacheco', n: 39, altura: 1.84, porte: 'forte' },
  // Jogador real sob contrato (refeito do zero em 11/12: forma do rosto do UIKA, pele do close neutro): *_900.* fora do git.
  { id: '900', nome: 'Diego Lugano', n: 2, altura: 1.88, porte: 'forte' },
];
/**
 * Edições especiais (raridade) do catálogo GEN-001…050 que são a MESMA pessoa de outro card: usam o 3D dele.
 * (O 015 é o Helinho num retrato antigo, sépia — o rosto do card não bate com o 014; fica no 014 até haver decisão.)
 */
export const MESMO_3D: Record<string, string> = {
  '002': '001', '003': '001', '005': '004', '015': '014', '018': '019', '023': '022', '024': '022', '027': '026', '035': '034', '038': '037', '041': '040',
};
/** Id do catálogo (GEN-xxx ou xxx) → id do Genesis com 3D, ou null se ele ainda não tem. */
export function genesisDoCatalogo(id: string): string | null {
  const n = id.replace(/^GEN-/, ''), alvo = MESMO_3D[n] ?? n;
  return GENESIS.some((g) => g.id === alvo) ? alvo : null;
}
