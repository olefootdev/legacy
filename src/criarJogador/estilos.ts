/**
 * CREATE YOUR PLAYER — a biblioteca de cortes. Cada estilo é a RECEITA de um Genesis no ar (scripts/digitalizar/e5.js,
 * CFG), sem a barba (a pessoa escolhe) e sem o que era só daquele jogador (tatuagem, mecha, sorriso).
 * Cor e barba entram por cima: `receitaDoEstilo`.
 */
type Pts = [number, number][];
const std = (hl: number, r = 0): Pts => [[0, hl], [0.40, hl - 0.01 + r], [0.62, hl - 0.06 + r], [0.82, hl - 0.24 + r * 0.7], [0.98, 0.12], [1.20, -0.08], [1.42, -0.20], [1.57, -0.18], [1.68, 0.10], [1.90, 0.12], [2.03, -0.14], [2.22, -0.44], [2.75, -0.58], [3.2, -0.60]];

// Receita do e5 (as chaves são as dele; ver gerarRosto.ts).
export type Receita = Record<string, unknown> & { linha: Pts; tipo: 'lamina' | 'dread'; barba: number };

export interface Estilo { id: string; nome: [string, string]; /** O Genesis de onde veio a receita. */ de: string; receita: Omit<Receita, 'barba'> }

export const ESTILOS: Estilo[] = [
  { id: 'careca', nome: ['Careca', 'Bald'], de: '044', receita: { linha: std(0.66), irreg: 0.05, mole: 0.08, dens: 0.10, sobe: [0.4, 0.8], lado: 0, alt: 0.0002, tipo: 'lamina', careca: 1, corK: 0.97 } },
  { id: 'raspado', nome: ['Raspado', 'Buzz cut'], de: '016', receita: { linha: std(0.70), irreg: 0.05, mole: 0.07, dens: 0.34, sobe: [0.4, 0.8], lado: 0, alt: 0.0004, tipo: 'lamina', careca: 1, corK: 0.97 } },
  { id: 'baixo', nome: ['Crespo baixo', 'Short afro'], de: '019', receita: { linha: std(0.64, -0.06), irreg: 0.02, mole: 0.028, fade: [0.55, -0.45, 0.55], sobe: [0.4, 0.8], lado: 0.0006, alt: 0.0055, chato: 0.3, tex: 'crespo', tipo: 'lamina', passo: 0.0052, minU: 0.5, cLado: 0.0015, cTopo: 0.004, lgK: 0.8, fios: 'cacho', corK: 0.97, macio: 1 } },
  { id: 'curto', nome: ['Curto', 'Short'], de: '045', receita: { linha: std(0.64), irreg: 0.06, mole: 0.035, fade: [0.84, -0.3, 0.30], sobe: [0.25, 0.72], lado: 0.0025, alt: 0.009, chato: 0.2, passo: 0.0058, minU: 0.12, fios: 'curto', dir: 'frente', cLado: 0.007, cTopo: 0.021, lg: 0.0085, tipo: 'lamina' } },
  { id: 'tras', nome: ['Penteado pra trás', 'Slicked back'], de: '026', receita: { linha: std(0.62, -0.05), irreg: 0.04, mole: 0.04, fade: [0.7, -0.4, 0.4], sobe: [0.35, 0.8], lado: 0.001, alt: 0.010, passo: 0.0056, minU: 0.3, cLado: 0.006, cTopo: 0.026, lg: 0.009, dir: 'tras', fios: 'curto', tipo: 'lamina', corK: 0.97, macio: 1 } },
  { id: 'degrade', nome: ['Degradê', 'Fade'], de: '010', receita: { linha: std(0.62, -0.07), irreg: 0.025, mole: 0.04, fade: [0.5, -0.45, 0.5], sobe: [0.45, 0.85], lado: 0.0004, alt: 0.0035, passo: 0.0062, minU: 0.5, cLado: 0.004, cTopo: 0.009, lg: 0.0075, fios: 'curto', dir: 'frente', tipo: 'lamina', corK: 0.97, macio: 1 } },
  { id: 'crespo', nome: ['Crespo', 'Afro'], de: '029', receita: { linha: std(0.64, -0.06), irreg: 0.03, mole: 0.03, fade: [0.45, -0.25, 0.45], sobe: [0.35, 0.70], lado: 0.001, alt: 0.021, tex: 'crespo', passo: 0.0050, minU: 0.25, cLado: 0.005, cTopo: 0.034, lgK: 1.1, solto: 0.65, fios: 'cacho', tipo: 'lamina', corK: 0.97, macio: 1 } },
  { id: 'black', nome: ['Black power', 'Big afro'], de: '043', receita: { linha: std(0.62, -0.06), irreg: 0.03, mole: 0.03, fade: [0.95, -0.45, 0.2], sobe: [0.15, 0.65], lado: 0.013, alt: 0.026, tex: 'crespo', passo: 0.0052, minU: -0.15, cLado: 0.018, cTopo: 0.027, lgK: 1.2, solto: 0.6, lum: 1.12, fios: 'cacho', tipo: 'lamina', corK: 0.97, macio: 1 } },
  { id: 'cacheado', nome: ['Cacheado', 'Curly'], de: '049', receita: { linha: std(0.62, -0.06), irreg: 0.05, mole: 0.04, fade: [0.92, -0.4, 0.3], sobe: [0.25, 0.7], lado: 0.006, alt: 0.017, passo: 0.0052, minU: -0.1, cLado: 0.014, cTopo: 0.037, lgK: 1.35, solto: 0.95, fios: 'cacho', tipo: 'lamina', corK: 0.97, macio: 1 } },
  { id: 'dread', nome: ['Dread', 'Dreadlocks'], de: '006', receita: { linha: std(0.64), irreg: 0.03, mole: 0.03, sobe: [0.3, 0.7], lado: 0.0005, alt: 0.002, tex: 'crespo', fios: 'dread', tipo: 'dread' } },
  { id: 'moicano', nome: ['Moicano', 'Mohawk'], de: '021', receita: { linha: std(0.66, -0.03), irreg: 0.02, mole: 0.03, sobe: [0.4, 0.8], lado: 0, alt: 0.0004, moicano: 0.026, mPonta: 0.85, mz: 0.045, mAlt: 0.072, mConv: 7, corK: 0.97, macio: 1, tipo: 'lamina', careca: 1, lado0: 0.66 } },
  { id: 'longo', nome: ['Longo', 'Long'], de: '031', receita: { linha: std(0.60, -0.04), irreg: 0.03, mole: 0.03, sobe: [0.3, 0.7], lado: 0.001, alt: 0.004, corK: 0.97, macio: 1, tipo: 'lamina', cai: { n: 820, e0: [0.15, 1.42], abre: 1.16, vol: [0.001, 0.010], fim: (_a: number, r: number) => -1.50 - 0.36 * r, cacho: 0.005, voltas: 4, onda: 0.025, larg: 0.016, seg: 10, abreBaixo: 1.5 } } },
];

export interface Barba { id: string; nome: [string, string]; barba: number; barbaK?: number }
export const BARBAS: Barba[] = [
  { id: 'sem', nome: ['Sem barba', 'Clean shaven'], barba: 0 },
  { id: 'rala', nome: ['Rala', 'Stubble'], barba: 0.35 },
  { id: 'media', nome: ['Média', 'Short beard'], barba: 0.6 },
  { id: 'cheia', nome: ['Cheia', 'Full beard'], barba: 1, barbaK: 0.5 },
];

/** Cor do cabelo e da barba em linear (a escala do e5: o fio é escuro e o shader clareia). */
export interface CorDeCabelo { id: string; nome: [string, string]; cor: [number, number, number]; /** amostra pra tela */ hex: string }
export const CORES_DE_CABELO: CorDeCabelo[] = [
  { id: 'preto', nome: ['Preto', 'Black'], cor: [0.010, 0.008, 0.007], hex: '#141110' },
  { id: 'castanho-escuro', nome: ['Castanho escuro', 'Dark brown'], cor: [0.026, 0.016, 0.010], hex: '#2e2117' },
  { id: 'castanho', nome: ['Castanho', 'Brown'], cor: [0.048, 0.022, 0.011], hex: '#4a2c19' },
  { id: 'ruivo', nome: ['Ruivo', 'Red'], cor: [0.20, 0.075, 0.025], hex: '#8a3a1a' },
  { id: 'loiro', nome: ['Loiro', 'Blond'], cor: [0.250, 0.122, 0.036], hex: '#b08040' },
  { id: 'grisalho', nome: ['Grisalho', 'Grey'], cor: [0.13, 0.12, 0.11], hex: '#8a8580' },
];

/** O tom do cabelo medido na foto (sRGB 0–1) → a cor da lista mais parecida. */
export function corMaisPerto(srgb: [number, number, number]): CorDeCabelo {
  const [r, g, b] = srgb, l = 0.299 * r + 0.587 * g + 0.114 * b, sat = Math.max(r, g, b) - Math.min(r, g, b);
  if (l < 0.13) return CORES_DE_CABELO[0]!;
  if (sat < 0.06 && l > 0.38) return CORES_DE_CABELO[5]!;
  if (r > g * 1.75 && r > 0.3 && b < g * 0.8) return CORES_DE_CABELO[3]!; // ruivo de verdade é raro: castanho na luz quente chega a 1,6
  if (l > 0.42) return CORES_DE_CABELO[4]!;
  return l < 0.22 ? CORES_DE_CABELO[1]! : CORES_DE_CABELO[2]!;
}

export const estiloPorId = (id: string): Estilo => ESTILOS.find((e) => e.id === id) ?? ESTILOS[3]!;
export const barbaPorId = (id: string): Barba => BARBAS.find((b) => b.id === id) ?? BARBAS[0]!;
export const corPorId = (id: string): CorDeCabelo => CORES_DE_CABELO.find((c) => c.id === id) ?? CORES_DE_CABELO[0]!;

/** A receita final: o corte + a barba escolhida (ajuste de tom de pele `lum`: 1 = o medido). */
export function receitaDoEstilo(estilo: string, barba: string, lum = 1): Receita {
  const e = estiloPorId(estilo), b = barbaPorId(barba);
  return { ...e.receita, barba: b.barba, ...(b.barbaK ? { barbaK: b.barbaK } : {}), lum: ((e.receita.lum as number | undefined) ?? 1) * lum } as unknown as Receita;
}
