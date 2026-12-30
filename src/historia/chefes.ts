/**
 * OS 7 CHEFES do 9 de Respeito — força FIXA (não acompanha o seu time) e jeito próprio. PURO.
 * O jeito sai dos atributos do time: o motor joga com eles, sem regra especial para a história.
 * Calibragem: `npm run estudo:historia`. Todos os nomes são inventados.
 */
import { createPlayer } from '@/entities/player';
import type { OpponentStub, PlayerAttributes, PlayerEntity } from '@/entities/types';

type Eixo = 'finalizacao' | 'passe' | 'marcacao' | 'velocidade' | 'fisico' | 'drible' | 'tatico' | 'mentalidade';
export interface TimeDoChefe {
  nome: string; sigla: string; base: number; formacao: string;
  /** Quanto o time foge da média em cada atributo: é o jeito dele jogar. */
  jeito: Partial<Record<Eixo, number>>;
  /** Do goleiro ao atacante; o último é o destaque (+6). */
  elenco: string[];
}

const POSICOES: Record<string, string[]> = {
  '5-3-2': ['GOL', 'ZAG', 'ZAG', 'ZAG', 'LE', 'LD', 'VOL', 'MC', 'MC', 'ATA', 'ATA'],
  '4-3-3': ['GOL', 'ZAG', 'ZAG', 'LE', 'LD', 'VOL', 'MC', 'MC', 'PE', 'PD', 'ATA'],
};

export const TIMES: readonly TimeDoChefe[] = [
  { nome: 'Terrão da Cida', sigla: 'TER', base: 32, formacao: '5-3-2', jeito: { marcacao: -4, tatico: 3, finalizacao: -13, velocidade: -6 }, elenco: ['Tranca', 'Tijolo', 'Betinho Muro', 'Cimento', 'Vassoura', 'Poeira', 'Chinelo', 'Enxada', 'Marmita', 'Pipa', 'Terrinha'] },
  { nome: 'Corre do Morro', sigla: 'COR', base: 42, formacao: '4-3-3', jeito: { velocidade: 10, finalizacao: 2, passe: -5, marcacao: -3 }, elenco: ['Laje', 'Beco', 'Degrau', 'Viela', 'Rampa', 'Capacete', 'Baú', 'Entrega', 'Buzina', 'Acelera', 'Faixa Dois'] },
  { nome: 'Estiva do Porto', sigla: 'EST', base: 43, formacao: '5-3-2', jeito: { fisico: 11, marcacao: -5, mentalidade: 4, drible: -9, passe: -5, velocidade: -6 }, elenco: ['Farol', 'Âncora', 'Guindaste', 'Cais', 'Doca', 'Contêiner', 'Amarra', 'Rebocador', 'Neblina', 'Maresia', 'Quilha'] },
  { nome: 'Faísca do Viaduto', sigla: 'FAI', base: 50, formacao: '4-3-3', jeito: { velocidade: 6, fisico: 5, drible: 4, tatico: -6, mentalidade: -3 }, elenco: ['Neon', 'Pilastra', 'Concreto', 'Lateral Leste', 'Lateral Oeste', 'Gasolina', 'Subwoofer', 'Meia-Noite', 'Curto', 'Circuito', 'Fagulha'] },
  { nome: 'Centro Analítico', sigla: 'CEN', base: 54, formacao: '4-3-3', jeito: { tatico: 10, passe: 6, marcacao: 0, mentalidade: 4, fisico: -4, velocidade: -2 }, elenco: ['Arquivo', 'Tese', 'Rodapé', 'Coluna', 'Margem', 'Índice', 'Vírgula', 'Hipótese', 'Rascunho', 'Prova', 'Conclusão'] },
  { nome: 'Estádio Velho', sigla: 'VEL', base: 58, formacao: '4-3-3', jeito: { passe: 7, mentalidade: 7, finalizacao: 4, velocidade: -6 }, elenco: ['Catraca', 'Arquibancada', 'Alambrado', 'Geral', 'Marquise', 'Rádio de Pilha', 'Bandeirão', 'Refletor', 'Serração', 'Domingueiro', 'Afilhado'] },
  { nome: 'Arena Ícaro', sigla: 'ICA', base: 64, formacao: '4-3-3', jeito: { finalizacao: 5, drible: 4, passe: 3, mentalidade: -6 }, elenco: ['Vidro', 'Contrato', 'Cláusula', 'Camarote', 'Holofote', 'Ações', 'Lucro', 'Espelho', 'Champanhe', 'Vitrine', 'Milhão'] },
];

export const PREFIXO = 'historia-c';
export const idDoChefe = (cap: number) => `${PREFIXO}${cap}`;
export function capituloDoAdversario(id: string | undefined): number | null {
  const m = /^historia-c([1-7])$/.exec(id ?? '');
  return m ? Number(m[1]) : null;
}

const EIXOS: Eixo[] = ['finalizacao', 'passe', 'marcacao', 'velocidade', 'fisico', 'drible', 'tatico', 'mentalidade'];

/** O time do chefe. `ajuste` vem das escolhas da história (poucos pontos, para os dois lados). */
export function elencoDoChefe(cap: number, ajuste = 0): PlayerEntity[] {
  const t = TIMES[cap - 1]!;
  return t.elenco.map((name, i) => {
    const pos = POSICOES[t.formacao]![i]!;
    const linha = pos === 'GOL' || pos === 'ZAG' || pos === 'LE' || pos === 'LD' ? 'def' : pos === 'VOL' || pos === 'MC' || pos === 'MEI' ? 'meio' : 'ata';
    const b = t.base + ajuste + (i === t.elenco.length - 1 ? 6 : 0) + (((i * 7 + cap * 3) % 5) - 2);
    const daPos: Partial<Record<Eixo, number>> = linha === 'def' ? { marcacao: 6, finalizacao: -12, drible: -5 } : linha === 'meio' ? { passe: 5, tatico: 2, finalizacao: -4 } : { finalizacao: 7, drible: 3, marcacao: -12 };
    const attrs = { confianca: b, fairPlay: 60 } as Partial<PlayerAttributes>;
    for (const e of EIXOS) attrs[e] = Math.max(15, Math.min(95, b + (t.jeito[e] ?? 0) + (daPos[e] ?? 0)));
    return createPlayer({ id: `${idDoChefe(cap)}-${i}`, num: i + 1, name, pos, attrs });
  });
}

export function adversarioDoCapitulo(cap: number, ajuste = 0): OpponentStub {
  const t = TIMES[cap - 1]!;
  return { id: idDoChefe(cap), name: t.nome, shortName: t.sigla, strength: t.base + ajuste, formationScheme: t.formacao, genesisAwayPlayers: elencoDoChefe(cap, ajuste) };
}
