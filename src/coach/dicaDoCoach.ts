/**
 * A DICA DO COACH — a frase que o assistente diz no rodapé da cabine.
 *
 * Sem IA (custo zero): lê o que o jogo já sabe e escolhe o assunto mais
 * urgente, puxando pro tema da página em que o manager está. Cada dica traz
 * até 2 ações (botões) — a frase sempre vira um passo.
 */
import { L } from '@/i18n/L';

export type AcaoDaDica =
  | { tipo: 'link'; rotulo: string; para: string }
  | { tipo: 'jogar_liga'; rotulo: string }
  | { tipo: 'perguntar'; rotulo: string; pergunta: string };

export interface DicaDoCoach { chave: string; texto: string; acoes: AcaoDaDica[] }

export interface EntradaDaDica {
  /** pathname atual (a seção puxa o assunto). */
  rota: string;
  ligaGlobalPausada: boolean;
  /** Legacy League: null quando fora do ar / sem sessão. */
  liga: {
    ativoHoje: boolean;
    perdeSeNaoJogar: number;
    proximo: { rotulo: string; exp: number; falta: string } | null;
    restantesHoje: number;
  } | null;
  /** Nomes no XI que não jogam (lesão/suspensão). */
  foraDoXI: string[];
  /** Nomes no XI com fadiga >= 80. */
  cansadosNoXI: string[];
  /** Contratos vencidos no elenco. */
  contratosVencidos: number;
  /** Propostas recebidas no mercado. */
  propostas: number;
}

const exp = (n: number) => (n >= 1_000_000 ? `${n / 1_000_000} mi` : `${Math.round(n / 1000)} mil`);
const lista = (nomes: string[]) => (nomes.length <= 2 ? nomes.join(L(' e ', ' and ')) : `${nomes.slice(0, 2).join(', ')} +${nomes.length - 2}`);

export function dicaDoCoach(e: EntradaDaDica): DicaDoCoach {
  const candidatas: (DicaDoCoach & { peso: number; secao?: string })[] = [];
  const secao = e.rota.split('/')[1] ?? '';

  if (e.ligaGlobalPausada) {
    candidatas.push({
      chave: 'global_pausada', peso: 100,
      texto: L('Nosso time da Liga Global está pausado. Uma vitória hoje reativa.', 'Our Global League team is paused. One win today brings it back.'),
      acoes: [{ tipo: 'link', rotulo: L('Jogar agora', 'Play now'), para: '/match/classic' }],
    });
  }
  if (e.liga && e.liga.perdeSeNaoJogar > 0 && e.liga.restantesHoje > 0) {
    candidatas.push({
      chave: 'liga_perde', peso: 90,
      texto: L(`Sem partida da Legacy League hoje a gente perde ${e.liga.perdeSeNaoJogar} pontos à meia-noite. Uma basta.`,
        `No Legacy League match today and we lose ${e.liga.perdeSeNaoJogar} points at midnight. One is enough.`),
      acoes: [{ tipo: 'jogar_liga', rotulo: L('Jogar a liga', 'Play the league') }],
    });
  }
  if (e.foraDoXI.length) {
    candidatas.push({
      chave: 'xi_fora', peso: 80, secao: 'clube',
      texto: L(`${lista(e.foraDoXI)} não ${e.foraDoXI.length > 1 ? 'podem' : 'pode'} jogar e ${e.foraDoXI.length > 1 ? 'estão' : 'está'} no XI. Bora trocar?`,
        `${lista(e.foraDoXI)} can't play and ${e.foraDoXI.length > 1 ? 'are' : 'is'} in the XI. Swap?`),
      acoes: [{ tipo: 'link', rotulo: L('Escalar', 'Pick XI'), para: '/clube/elenco' }],
    });
  }
  if (e.cansadosNoXI.length) {
    candidatas.push({
      chave: 'xi_cansado', peso: 60, secao: 'clube',
      texto: L(`${lista(e.cansadosNoXI)} ${e.cansadosNoXI.length > 1 ? 'estão' : 'está'} no limite do fôlego. Poupar no próximo jogo?`,
        `${lista(e.cansadosNoXI)} ${e.cansadosNoXI.length > 1 ? 'are' : 'is'} running on empty. Rest next match?`),
      acoes: [
        { tipo: 'link', rotulo: L('Escalar', 'Pick XI'), para: '/clube/elenco' },
        { tipo: 'perguntar', rotulo: L('Quem entra?', 'Who comes in?'), pergunta: L('Quem deve entrar no lugar dos cansados no próximo jogo?', 'Who should replace the tired players next match?') },
      ],
    });
  }
  if (e.contratosVencidos > 0) {
    candidatas.push({
      chave: 'contratos', peso: 55, secao: 'clube',
      texto: L(`${e.contratosVencidos} contrato${e.contratosVencidos > 1 ? 's venceram' : ' venceu'}. Sem renovar, não joga.`,
        `${e.contratosVencidos} contract${e.contratosVencidos > 1 ? 's have' : ' has'} expired. No renewal, no playing.`),
      acoes: [{ tipo: 'link', rotulo: L('Renovar', 'Renew'), para: '/clube/elenco' }],
    });
  }
  if (e.propostas > 0) {
    candidatas.push({
      chave: 'propostas', peso: 50, secao: 'mercado',
      texto: L(`Chegaram ${e.propostas} proposta${e.propostas > 1 ? 's' : ''} pelos nossos jogadores. Dá uma olhada antes de expirar.`,
        `${e.propostas} offer${e.propostas > 1 ? 's' : ''} came in for our players. Check before they expire.`),
      acoes: [{ tipo: 'link', rotulo: L('Ver propostas', 'See offers'), para: '/mercado/transfer' }],
    });
  }
  if (e.liga?.proximo && e.liga.restantesHoje > 0) {
    const p = e.liga.proximo;
    candidatas.push({
      chave: `premio_${p.rotulo}`, peso: e.liga.ativoHoje ? 40 : 70, secao: 'ligas',
      texto: L(`${p.rotulo} vale +${exp(p.exp)} EXP — falta ${p.falta}.`, `${p.rotulo} is worth +${exp(p.exp)} EXP — ${p.falta} to go.`),
      acoes: [{ tipo: 'jogar_liga', rotulo: L('Jogar a liga', 'Play the league') }],
    });
  }

  // A página puxa o assunto: o tema da seção sobe na fila (sem passar o que é urgente).
  const escolhida = candidatas
    .map((c) => ({ ...c, peso: c.peso + (c.secao && c.secao === secao ? 25 : 0) }))
    .sort((a, b) => b.peso - a.peso)[0];
  if (escolhida) return { chave: escolhida.chave, texto: escolhida.texto, acoes: escolhida.acoes };

  return {
    chave: 'tudo_certo',
    texto: L('Tudo em ordem por aqui. Quer que eu dê uma olhada no time?', 'All good here. Want me to look over the squad?'),
    acoes: [{ tipo: 'perguntar', rotulo: L('Analisar o time', 'Review the squad'), pergunta: L('Analisa a situação atual do plantel', 'Analyze the current squad situation') }],
  };
}
