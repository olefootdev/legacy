/**
 * PARTIDA VIVA — o RITMO do minuto (fundador 24/11: "tem que ter um jogo no 2D").
 *
 * Antes todo minuto durava o mesmo na tela (1,1 s no modo Lances): só cabia o último toque da posse.
 * Agora o relógio segue a jogada: posse rica (troca de passes, drible, bola na frente) ganha tempo pra ser
 * vista; posse pobre (falta, lateral, perda no primeiro toque) passa rápido. Só o TEMPO DE TELA muda —
 * quem fez o quê e o placar vêm do plano, intactos.
 *
 * Usado pelos dois lados: o relógio da Rápida (quanto o minuto dura) e o campo (quanto da posse cabe).
 */
import type { AcaoDaJogada, JogadaDoPlano } from '@/match/quickPlanTypes';
import { tempoDeVoo } from './cronograma';

/** Ações que só existem em lance (o lance do plano encena; a jogada pula). */
export const SO_EM_LANCE = new Set(['chute', 'cabeceio', 'cobranca', 'cobranca_falta', 'escanteio', 'desvio']);

/** Quanto cada ação ocupa na tela (s): o voo da bola + o domínio de quem recebe. */
const ESPACO: Record<string, number> = { passe: 0.75, lancamento: 1.1, cruzamento: 1.0, conducao: 1.2, drible: 1.25, desarme: 0.6, falta: 0.8 };
/** Domínio de quem recebe, depois do voo (s). */
const DOMINIO = 0.25;
const VOA = new Set(['passe', 'lancamento', 'cruzamento']);
/**
 * Etapa 4 (06/12): com de onde a bola sai, a bola no ar conta o voo DE VERDADE (`tempoDeVoo`, a velocidade do futebol) +
 * o domínio — a tabela fixa (lançamento 1,1 s) não cabia o lançamento de 40 m a 26 m/s, e a posse estourava o minuto. Sem a
 * origem, a tabela.
 */
export const espacoDaAcao = (ac: Pick<AcaoDaJogada, 't'> & Partial<Pick<AcaoDaJogada, 'x' | 'z' | 'ar'>>, de?: { x: number; z: number } | null): number =>
  (de && VOA.has(ac.t) && ac.x !== undefined && ac.z !== undefined ? tempoDeVoo(ac.t, Math.hypot(ac.x - de.x, ac.z - de.z)) + DOMINIO : ESPACO[ac.t] ?? 0.6)
  // LEGACY BETA · FASE 3 (09/12): o cruzamento disputado tem o cabeceio depois (a bola sai da cabeça de quem ganhou).
  + (ac.t === 'cruzamento' && ac.ar ? CABECEIO_DEPOIS_S : 0);
/** O cabeceio de quem ganhou pelo alto, depois que o cruzamento chega (s). */
export const CABECEIO_DEPOIS_S = 0.9;

/** Reinício de uma posse do plano na tela (s): corte rápido — a bola sai, quem cobra aparece com ela. */
export const PREPARO_DO_REINICIO: Partial<Record<JogadaDoPlano['inicio'], number>> = { lateral: 1.1, tiro_meta: 1.2, impedimento: 1.2, falta: 1.4 };

/** Tempo natural da posse (s), sem reinício. */
export function tempoNatural(j: JogadaDoPlano): number {
  let s = 0;
  let de: { x: number; z: number } | null = j.portador ?? null;
  for (const a of j.acoes) { if (!SO_EM_LANCE.has(a.t)) s += espacoDaAcao(a, de); de = a; }
  return s;
}

/** Posse que vale a pena ver (0 a 1): tem troca de bola e não morre no primeiro toque. */
function interesse(j: JogadaDoPlano): number {
  const jog = j.acoes.filter((a) => !SO_EM_LANCE.has(a.t));
  const certas = jog.filter((a) => a.ok !== 0 && a.t !== 'desarme').length;
  let n = certas >= 3 ? 1 : certas === 2 ? 0.8 : certas === 1 ? 0.45 : 0.15;
  if (jog.some((a) => (a.t === 'drible' || a.t === 'lancamento' || a.t === 'cruzamento') && a.ok !== 0)) n += 0.2;
  if (j.fim === 'defesa' || j.fim === 'fora' || j.fim === 'escanteio' || j.fim === 'gol') n += 0.2;
  return Math.max(0, Math.min(1, n));
}

/** Por quanto multiplicar o minuto-base: 0,5 (passa rápido) a 4 (jogada pra ver inteira). Sem jogada: 1. */
export function fatorDoMinuto(j: JogadaDoPlano | null | undefined): number {
  if (!j) return 1;
  const quer = ((PREPARO_DO_REINICIO[j.inicio] ?? 0) + tempoNatural(j) + 0.45) / 1.1;   // em minutos-base do modo Lances
  return Math.max(0.5, Math.min(4, 0.5 + (quer - 0.5) * interesse(j)));
}

/** Duração do minuto na tela (ms). Pulando a partida (relógio ≤ 60 ms) nada muda. */
export function msDoMinuto(j: JogadaDoPlano | null | undefined, baseMs: number): number {
  return baseMs <= 60 ? baseMs : Math.round(baseMs * fatorDoMinuto(j));
}
