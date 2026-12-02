/**
 * PARTIDA VIVA — cronograma de uma jogada contada (Fase 2).
 *
 * Quanto tempo cada ação leva depende da distância: passe voa rápido, condução
 * e drible vão no passo de quem corre com a bola. É função pura — o coreógrafo
 * usa pra agendar, e a Partida Rápida usa pra saber quanto segurar o lance na
 * tela (`segurarLance`), sem mexer no desfecho.
 */
import type { AcaoDeLance, CadeiaDeLance } from '@/match/quickPlanTypes';

const VOA = new Set<AcaoDeLance['t']>(['passe', 'lancamento', 'cruzamento', 'escanteio', 'desvio']);
const CORRE = new Set<AcaoDeLance['t']>(['conducao', 'drible']);
/** Um respiro depois do corte, pra ver quem começa com a bola. */
export const RESPIRO_INICIAL = 0.35;
/** Velocidade de quem conduz no lance (m/s) — o coreógrafo garante esse passo. */
export const VEL_CONDUCAO = 8;

export interface TempoDaAcao { ini: number; dur: number; /** Preparação de bola parada antes da ação (s). */ prep: number }

/**
 * BOLA PARADA (feedback do fundador 10/10): antes do escanteio, da falta e do
 * pênalti, o jogo PARA e os times se posicionam — cobrador vai até a bola,
 * barreira, gente na área, goleiro na linha. Segundos de preparação por tipo.
 */
export const PREP_ESCANTEIO = 2.8;
export const PREP_FALTA = 3.0;
export const PREP_PENALTI = 2.6;

/** Tipo de bola parada que a ação `i` cobra (ou null). */
export function bolaParadaDe(acoes: readonly AcaoDeLance[], i: number): 'escanteio' | 'falta' | 'penalti' | null {
  const ac = acoes[i]!;
  if (ac.t === 'escanteio') return 'escanteio';
  if (ac.t === 'cobranca') return 'penalti';
  if (ac.t === 'cobranca_falta') return 'falta';
  if (ac.t === 'cruzamento' && acoes[i - 1]?.t === 'falta') return 'falta';
  return null;
}
const PREP = { escanteio: PREP_ESCANTEIO, falta: PREP_FALTA, penalti: PREP_PENALTI } as const;

/**
 * Lance COMPACTO (baixa tensão, "comprime!" do fundador 14/10): a bola parada ainda
 * para o jogo e posiciona os times, mas em menos da metade do tempo; sem o respiro
 * do começo nem a folga do fim. As ações em si (passe, condução) não aceleram.
 */
// 26/11: com o corte de transmissão na bola parada, ninguém precisa de tempo pra atravessar o campo.
export const PREP_COMPACTA = 0.24;
/** A falta no lance compacto: 0,8 s contados + a espera do campo até todos estarem no lugar (encenacao.quandoPronta, até 0,8 s). Mais que isso estoura os 4 min de tela. */
export const PREP_FALTA_COMPACTA = 0.8;
const RESPIRO_COMPACTO = 0.12;
const FOLGA = 0.6;
const FOLGA_COMPACTA = 0.1;

/** A PONTE corre a bola depressa (m/s) pelos toques que vieram antes do lance — e leva no máximo isto (s). */
export const VEL_PONTE = 46;
export const PONTE_MAX = 1.2;

/** Tempo da ponte: o caminho da bola pelos toques de antes até o começo da jogada (s). Sem ponte, o respiro. */
export function tempoDaPonte(cad: CadeiaDeLance): number {
  const respiro = cad.compacta ? RESPIRO_COMPACTO : RESPIRO_INICIAL;
  const pts = [...(cad.ponte ?? []).slice(-2), cad.inicio];
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z);
  return Math.max(respiro, Math.min(PONTE_MAX, len / VEL_PONTE));
}

export function cronogramaDaCadeia(cad: CadeiaDeLance): { tempos: TempoDaAcao[]; total: number; ponte: number } {
  const ponte = tempoDaPonte(cad);
  let t = ponte;
  let ant = cad.inicio;
  const tempos = cad.acoes.map((ac, i) => {
    const bp = bolaParadaDe(cad.acoes, i);
    // A falta para o jogo mesmo no lance compacto (fundador 27/11): barreira, área e cobrador à vista.
    const prep = bp ? (cad.compacta ? (bp === 'falta' ? PREP_FALTA_COMPACTA : PREP[bp] * PREP_COMPACTA) : PREP[bp]) : 0;
    t += prep;
    const dist = Math.hypot(ac.x - ant.x, ac.z - ant.z);
    let dur: number;
    // O desvio é uma bola espirrada (mais rápida que um passe): sai pela linha num instante.
    if (ac.t === 'desvio') dur = Math.min(0.8, Math.max(0.3, dist / 32));
    else if (VOA.has(ac.t)) dur = Math.min(1.1, Math.max(0.35, dist / 24));
    else if (CORRE.has(ac.t)) dur = Math.min(2.8, Math.max(0.45, dist / VEL_CONDUCAO));
    else if (ac.t === 'desarme') dur = 0.6;
    else if (ac.t === 'falta') dur = 0.55;
    else if (ac.t === 'cobranca_falta') dur = 0.8; // a bola por cima da barreira
    else dur = 0.5; // chute / cabeceio / cobrança
    const tempo = { ini: t, dur, prep };
    t += dur;
    ant = ac;
    return tempo;
  });
  return { tempos, total: t, ponte };
}

/** Milissegundos que a Partida Rápida deve segurar um lance com cadeia. */
export function msParaMostrar(cad: CadeiaDeLance | undefined): number {
  return cad?.acoes.length ? Math.round((cronogramaDaCadeia(cad).total + (cad.compacta ? FOLGA_COMPACTA : FOLGA)) * 1000) : 0;
}
