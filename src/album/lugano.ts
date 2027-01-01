/**
 * O VERSO das quatro cartas do Lugano: o que cada fase É dentro do jogo. Cópia curta de
 * legends/lugano/legend.json (o arquivo inteiro levaria preço e divisão de pagamento para o navegador).
 * `npm run test:verso-lugano` confere número por número, e as habilidades contra server/smartfield/skills.py.
 */
import { L } from '@/i18n/L';
import type { Edicao } from './album';

export type Atributo = 'passe' | 'marcacao' | 'velocidade' | 'drible' | 'finalizacao' | 'fisico' | 'tatico' | 'mentalidade' | 'confianca' | 'fairPlay' | 'cabeceio' | 'bolaParada' | 'penalti';
export type Habilidade = 'desarme' | 'cabeceio' | 'passe' | 'lancamento' | 'drible' | 'conducao' | 'cruzamento';
export interface VersoDoLugano {
  fase: string; camisa: number; forca: number; onde: string; tipo: string; feito: string; frase: string;
  attrs: Record<Atributo, number>;
  /** Os três que definem a fase: saem grandes. */
  marca: [Atributo, Atributo, Atributo];
  habilidades: Habilidade[];
  time: [string, number];
}
export const nomeDoAtributo = (a: Atributo) => ({
  passe: L('Passe', 'Passing'), marcacao: L('Marcação', 'Marking'), velocidade: L('Velocidade', 'Pace'), drible: L('Drible', 'Dribbling'), finalizacao: L('Finalização', 'Finishing'),
  fisico: L('Físico', 'Physical'), tatico: L('Tático', 'Tactics'), mentalidade: L('Mentalidade', 'Mentality'), confianca: L('Confiança', 'Confidence'), fairPlay: 'Fair play',
  cabeceio: L('Cabeceio', 'Heading'), bolaParada: L('Bola parada', 'Set pieces'), penalti: L('Pênalti', 'Penalties'),
})[a];
export const nomeDaHabilidade = (h: Habilidade) => ({ desarme: L('Desarme', 'Tackle'), cabeceio: L('Cabeceio', 'Header'), passe: L('Passe', 'Pass'), lancamento: L('Lançamento', 'Long ball'), drible: L('Drible', 'Dribble'), conducao: L('Condução', 'Ball carrying'), cruzamento: L('Cruzamento', 'Cross') })[h];

export const versoDoLugano = (e: Edicao): VersoDoLugano => ({
  1: {
    fase: 'revelacao', camisa: 5, forca: 81, onde: 'São Paulo · 2003–2006', tipo: L('Cão de guarda', 'Guard dog'),
    feito: L('Libertadores e Mundial de 2005', '2005 Libertadores and Club World Cup'), frase: L('Bola dividida com ele já tem dono.', 'A 50-50 with him already has an owner.'),
    attrs: { passe: 66, marcacao: 88, velocidade: 74, drible: 52, finalizacao: 62, fisico: 90, tatico: 80, mentalidade: 90, confianca: 86, fairPlay: 48, cabeceio: 84, bolaParada: 60, penalti: 76 },
    marca: ['fisico', 'marcacao', 'mentalidade'], habilidades: ['desarme', 'cabeceio'], time: [L('Defesa', 'Defence'), 3],
  },
  4: {
    fase: 'consolidacao', camisa: 2, forca: 84, onde: 'Fenerbahçe · 2006–2011', tipo: L('Zagueiro-artilheiro', 'Goalscoring centre-back'),
    feito: L('125 jogos e 21 gols na liga turca', '125 games, 21 goals in the Turkish league'), frase: L('Escanteio a favor: procura o zagueiro.', 'Corner for us: look for the centre-back.'),
    attrs: { passe: 72, marcacao: 88, velocidade: 72, drible: 56, finalizacao: 82, fisico: 91, tatico: 87, mentalidade: 92, confianca: 92, fairPlay: 60, cabeceio: 92, bolaParada: 74, penalti: 87 },
    marca: ['cabeceio', 'finalizacao', 'fisico'], habilidades: ['cabeceio', 'desarme'], time: [L('Ataque', 'Attack'), 4],
  },
  2: {
    fase: 'expansao', camisa: 5, forca: 86, onde: L('Olefoot · desde 2020', 'Olefoot · since 2020'), tipo: L('Líbero que arma', 'Ball-playing sweeper'),
    feito: L('Embaixador da casa', 'House ambassador'), frase: L('Ele fala, a defesa anda.', 'He talks, the defence moves.'),
    attrs: { passe: 82, marcacao: 90, velocidade: 74, drible: 60, finalizacao: 80, fisico: 89, tatico: 91, mentalidade: 93, confianca: 93, fairPlay: 64, cabeceio: 86, bolaParada: 82, penalti: 87 },
    marca: ['tatico', 'passe', 'bolaParada'], habilidades: ['passe', 'lancamento', 'desarme', 'cabeceio'], time: [L('Posse', 'Possession'), 3],
  },
  3: {
    fase: 'apice', camisa: 2, forca: 90, onde: L('Uruguai · 2010–2011', 'Uruguay · 2010–2011'), tipo: L('Comandante', 'Commander'),
    feito: L('Capitão campeão da Copa América', 'Copa América-winning captain'), frase: L('Noventa e cinco jogos. Noventa e cinco cartas.', 'Ninety-five caps. Ninety-five cards.'),
    attrs: { passe: 82, marcacao: 94, velocidade: 73, drible: 58, finalizacao: 76, fisico: 92, tatico: 95, mentalidade: 98, confianca: 97, fairPlay: 76, cabeceio: 91, bolaParada: 74, penalti: 87 },
    marca: ['mentalidade', 'tatico', 'marcacao'], habilidades: ['desarme', 'cabeceio', 'passe', 'lancamento'], time: [L('Defesa', 'Defence'), 6],
  },
} satisfies Record<Edicao, VersoDoLugano>)[e];
