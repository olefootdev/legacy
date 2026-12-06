/** Catálogo de tecidos e estampas do uniforme (sem three: o DNA e a interface importam daqui). Ver tecido3d.ts. */
export type TecidoId = 'dryfit' | 'piquet' | 'microfibra';
export const TECIDOS: { id: TecidoId; nome: string; sub: string }[] = [
  { id: 'dryfit', nome: 'Dry-fit', sub: 'malha com furinhos' },
  { id: 'piquet', nome: 'Piquet', sub: 'favo, mais fosco' },
  { id: 'microfibra', nome: 'Microfibra', sub: 'sarja fina, brilho' },
];

export type EstampaId = 'listras-finas' | 'pinstripe' | 'degrade' | 'degrade-diagonal' | 'geometrico' | 'xadrez' | 'torcida' | 'ondas';
export const ESTAMPAS: { id: EstampaId; nome: string }[] = [
  { id: 'listras-finas', nome: 'Listras finas' },
  { id: 'pinstripe', nome: 'Pinstripe' },
  { id: 'degrade', nome: 'Degradê' },
  { id: 'degrade-diagonal', nome: 'Degradê diagonal' },
  { id: 'geometrico', nome: 'Grafismo' },
  { id: 'xadrez', nome: 'Xadrez sutil' },
  { id: 'torcida', nome: 'Torcida' },
  { id: 'ondas', nome: 'Ondas' },
];
export const ehTecido = (v: unknown): v is TecidoId => TECIDOS.some((t) => t.id === v);
export const ehEstampa = (v: unknown): v is EstampaId => ESTAMPAS.some((e) => e.id === v);
