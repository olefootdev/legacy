/**
 * O MOMENTO NO ROSTO (11/12/2026) — o que a partida já calcula vira camada do rosto (motorRosto.ts):
 *
 *   expressão ← evento + psicologia (confiança do plano, nervos no começo, placar, minuto)
 *   suor      ← minuto + cansaço (e chuva molha)
 *   barro     ← chuva + carrinhos/quedas
 *   corte     ← pancada na cabeça / lesão
 *
 * Função pura (sem three.js): o close do gol, a comemoração e a apresentação chamam e aplicam com aplicarCamadas.
 * Teste: npx tsx scripts/test-momento-rosto.mts (20 lances com a expressão esperada).
 */
import { EXPRESSOES, type Camadas, type Expressao } from './motorRosto';

export type EventoDoRosto =
  | 'gol_meu' | 'gol_do_time' | 'gol_sofrido' | 'cartao_amarelo' | 'cartao_vermelho' | 'falta_sofrida'
  | 'chance_perdida' | 'defesa_dele' | 'penalti_cobrar' | 'penalti_defender' | 'apito_final' | 'nenhum';

export interface MomentoDoJogador {
  minuto: number;
  evento?: EventoDoRosto;
  /** 0–100 (atributo `confianca` do plano da partida; 50 = neutro). */
  confianca?: number;
  /** 0–100 (PitchPlayerState.fatigue). */
  fadiga?: number;
  /** Gols do time dele e do rival (no momento). */
  placar?: [number, number];
  clima?: 'noite' | 'entardecer' | 'chuva';
  /** Carrinhos dados ou quedas no gramado até agora. */
  quedas?: number;
  /** Pancada na cabeça (choque, cotovelada) — abre o supercílio. */
  pancada?: boolean;
  goleiro?: boolean;
}

const lim = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export function expressaoDoMomento(m: MomentoDoJogador): { expressao: Expressao; intensidade: number } {
  const conf = m.confianca ?? 50, [nos, eles] = m.placar ?? [0, 0], dif = nos - eles, fim = m.minuto >= 80;
  switch (m.evento) {
    case 'gol_meu': return { expressao: 'alegria', intensidade: 1 };
    case 'gol_do_time': return { expressao: 'alegria', intensidade: 0.75 };
    case 'gol_sofrido': return fim || dif < 0 ? { expressao: 'raiva', intensidade: 0.6 } : { expressao: 'tristeza', intensidade: 0.7 };
    case 'cartao_amarelo': return { expressao: 'raiva', intensidade: 0.7 };
    case 'cartao_vermelho': return { expressao: 'raiva', intensidade: 1 };
    case 'falta_sofrida': return { expressao: 'raiva', intensidade: 0.5 };
    case 'chance_perdida': return { expressao: 'tristeza', intensidade: 0.6 };
    case 'defesa_dele': return { expressao: 'alegria', intensidade: m.goleiro ? 0.8 : 0.4 };
    case 'penalti_cobrar': case 'penalti_defender': return conf < 45 ? { expressao: 'nervoso', intensidade: 0.8 } : { expressao: 'concentrado', intensidade: 0.9 };
    case 'apito_final': return dif > 0 ? { expressao: 'alegria', intensidade: 1 } : dif < 0 ? { expressao: 'tristeza', intensidade: 0.9 } : { expressao: 'neutra', intensidade: 0 };
    default: break;
  }
  // sem evento: o estado de espírito (o mesmo que o motor usa: nervos no começo, confiança de quem está bem)
  if (m.minuto < 12 && conf < 50) return { expressao: 'nervoso', intensidade: lim((50 - conf) / 25 + 0.3) };
  if (dif >= 2 || (dif > 0 && fim) || conf >= 72) return { expressao: 'confiante', intensidade: lim(0.5 + 0.15 * dif) };
  if (dif < 0 && fim) return { expressao: 'nervoso', intensidade: 0.7 };
  return { expressao: 'concentrado', intensidade: 0.5 };
}

/** Camadas do rosto para este momento (soma com a idade do jogador). */
export function camadasDoMomento(m: MomentoDoJogador, idade?: number): Camadas {
  const { expressao, intensidade } = expressaoDoMomento(m), chuva = m.clima === 'chuva';
  return {
    idade,
    expressao: intensidade >= 0.999 ? expressao : expressao === 'neutra' ? 'neutra' : escalar(expressao, intensidade),
    suor: lim(0.15 + 0.6 * lim(m.minuto / 90) + 0.4 * lim((m.fadiga ?? 0) / 100) + (chuva ? 0.25 : 0)),
    barro: lim((chuva ? 0.25 + 0.3 * lim(m.minuto / 90) : 0) + 0.18 * (m.quedas ?? 0), 0, chuva ? 1 : 0.6),
    corte: m.pancada ? 1 : 0,
  };
}

// expressão com intensidade: os mesmos pesos da tabela, escalados (motorRosto aceita pesos soltos)
function escalar(e: Expressao, k: number): Record<string, number> {
  return Object.fromEntries(Object.entries(EXPRESSOES[e]).map(([n, w]) => [n, w * k]));
}
