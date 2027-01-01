/** O que cada card diz e mostra: os sete chefes e os embaixadores (jogador real, só com contrato assinado). */
import { L } from '@/i18n/L';
import { CAPITULOS } from '@/historia/capitulos';
import { TOTAL } from '@/historia/historia';
import { edicaoDe, LUGANO } from './album';

export interface FichaDoCard {
  nome: string; linha: string; letra: string; selo: string; quem: string;
  /** Embaixador: a carreira, no lugar da frase e do placar. */
  fatos?: string[];
  capa: string;
  /** O que falta para o próximo nível. */
  paraSubir: string;
  /** Arquivos em /historia-arte: recorte, cenário e a imagem parada de quem não tem WebGL. */
  pessoa: string; cena: string; parada: string;
  /** Que pedaço do cenário aparece atrás (0 = esquerda, 1 = direita). */
  foco: number;
  /** Corpo inteiro: braços e pernas passam por cima da moldura. */
  solto?: boolean;
}
const FOCO = [0.92, 1, 1, 0.4, 0.8, 0.5, 0.5];
const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function fichaDoCard(n: number, nivel: 1 | 2 | 3 | 4): FichaDoCard {
  if (n === LUGANO) {
    const e = edicaoDe(n, nivel);
    return {
      nome: 'Diego Lugano', linha: { 1: L('O Capitão', 'The Captain'), 2: L('O Xerife', 'The Sheriff'), 3: 'La Celeste', 4: L('O Campeão', 'The Champion') }[e], letra: 'C', selo: L('EMBAIXADOR', 'AMBASSADOR'), quem: L('Embaixador da Olefoot', 'Olefoot ambassador'),
      fatos: [L('Capitão da seleção uruguaia', 'Uruguay captain'), L('Jogou duas Copas do Mundo', 'Played in two World Cups'), e === 4 ? L('Campeão turco pelo Fenerbahçe', 'Turkish champion with Fenerbahçe') : L('Campeão pelo São Paulo', 'Champion with São Paulo'), L('Embaixador desde 2020', 'Ambassador since 2020')],
      capa: '', paraSubir: nivel === 1 ? L('vença o quarto chefe', 'beat the fourth boss') : nivel === 2 ? L('vença os sete chefes', 'beat all seven bosses') : L('cumpra as sete missões', 'complete all seven missions'),
      pessoa: `card-lugano-${e}`, cena: `cena-lugano-${e}`, parada: `card-lugano-${e}`, foco: 0.5, solto: true,
    };
  }
  const c = CAPITULOS[n - 1]!;
  return {
    nome: c.chefe, linha: c.lugar, letra: String(n), selo: nivel === 2 ? L('MISSÃO FEITA', 'MISSION DONE') : L(`${n} DE ${TOTAL}`, `${n} OF ${TOTAL}`), quem: c.quem,
    capa: c.capa, paraSubir: minuscula(c.missao), pessoa: `card-${n}`, cena: `cena-${n}`, parada: `chefe-${n}`, foco: FOCO[n - 1]!,
  };
}
