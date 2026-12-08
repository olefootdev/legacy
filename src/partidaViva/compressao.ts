/**
 * PARTIDA VIVA — a COMPRESSÃO dos lances de baixa tensão ("comprime!", fundador 14/10).
 *
 * Critério do plano (docs/raio-x-partida-viva.html): partida no modo Lances em até
 * 4 min de tela. Medido em 13/10: 6min13s, e 3min19s disso eram ~39 lances
 * encenados por inteiro — a maioria construção, escanteio que não deu em nada e
 * chute fraco. O raio-x já dizia: "o campo toca todas as posses, comprimindo as de
 * baixa tensão".
 *
 * ALTA TENSÃO (encenada inteira, como sempre): gol, pênalti, trave, contra-ataque,
 * lance de peso alto, e chute/chance/defesa de chute perigoso (xG ≥ 0,20).
 * BAIXA TENSÃO (comprimida): o resto — o campo mostra o FINAL da jogada (as duas
 * últimas ações, como um corte de transmissão) e a bola parada é rápida.
 *
 * Só visual: o lance, o autor, o desfecho e o placar são os mesmos (o placar nem
 * passa por aqui). Determinístico — o filme grava o lance já comprimido.
 */
import type { AcaoDeLance, CadeiaDeLance, MatchPlanEvent } from '@/match/quickPlanTypes';

const SEMPRE_ALTA = new Set(['goal', 'penalty', 'woodwork', 'counter']);
/** xG a partir do qual um chute é perigoso (encena inteiro). */
export const XG_DE_ALTA_TENSAO = 0.2;

export function altaTensao(ev: Pick<MatchPlanEvent, 'kind' | 'weight_tier' | 'xg'>): boolean {
  const base = ev.kind.replace(/_(home|away)$/, '');
  if (SEMPRE_ALTA.has(base)) return true;
  if (ev.weight_tier === 'big' || ev.weight_tier === 'epic') return true;
  // Chute, chance e DEFESA só são alta tensão quando o chute era perigoso.
  return (base === 'shot' || base === 'chance' || base === 'save') && (ev.xg ?? 0) >= XG_DE_ALTA_TENSAO;
}

/**
 * De onde o corte começa: as duas últimas ações — mas nunca numa falta nem logo
 * depois dela (o faltoso viraria o dono da bola; a cobrança precisa da falta pra
 * saber que é bola parada). Jogada de falta fica inteira.
 */
export function inicioDoCorte(acoes: readonly AcaoDeLance[]): number {
  if (acoes.length <= 2) return 0;
  let s = acoes.length - 2;
  while (s > 0 && (acoes[s]!.t === 'falta' || acoes[s - 1]!.t === 'falta')) s--;
  // Escanteio: o desvio que mandou a bola pra fora entra (fundador 26/11: "já sair a bola lá no escanteio").
  if (s > 0 && acoes[s]!.t === 'escanteio' && acoes[s - 1]!.t === 'desvio') s--;
  return s;
}

/** Quantos toques de antes do lance a ponte mostra (os mais perto do começo da jogada). */
export const PONTE_PONTOS = 2;

/** Quem fica com a bola depois da ação (a ponte passa por ele). */
function quemFica(ac: AcaoDeLance): string | null {
  const ok = (ac as AcaoDeLance & { ok?: number }).ok !== 0;
  if (ac.t === 'passe' || ac.t === 'lancamento' || ac.t === 'cruzamento' || ac.t === 'escanteio') return ok ? ac.para : null;
  if (ac.t === 'conducao' || ac.t === 'drible') return ok ? ac.de : ac.para;
  if (ac.t === 'desarme') return ac.de;
  return null;
}

/** Onde a jogada do lance começa de verdade: o 1º toque da ponte do plano, senão o `inicio` (antes de comprimir). */
export function origemDoLance(cad: CadeiaDeLance): { x: number; z: number } {
  const p = cad.origem ?? cad.ponte?.[0] ?? cad.inicio;
  return { x: p.x, z: p.z };
}

/** O lance como o campo mostra: inteiro (alta tensão) ou comprimido (baixa). */
export function comprimirLance<E extends MatchPlanEvent>(ev: E): E {
  const cad = ev.cadeia;
  if (!cad?.acoes.length || cad.compacta || altaTensao(ev)) return ev;
  return { ...ev, cadeia: cortarCadeia(cad, inicioDoCorte(cad.acoes)) };
}

/**
 * A cadeia a partir da ação `s`: o que fica antes vira PONTE (a bola passa por esses pontos, depressa, até o começo do
 * corte). `origem` guarda onde a jogada começava de verdade.
 */
function cortarCadeia(cad: CadeiaDeLance, s: number): CadeiaDeLance {
  const antes = s > 0 ? cad.acoes[s - 1]! : null;
  // O que a compressão pula vira PONTE: a bola passa por esses pontos, depressa, até o começo do corte.
  const pulados = cad.acoes.slice(0, Math.max(0, s - 1)).map((a) => ({ x: a.x, z: a.z, de: quemFica(a) }));
  // Só os ÚLTIMOS toques antes do corte (a ponte é o fio da jogada, não um replay dela): no máximo 2.
  const ponte = [...(cad.ponte ?? []), ...(s > 1 ? [{ x: cad.inicio.x, z: cad.inicio.z, de: null }] : []), ...pulados].slice(-PONTE_PONTOS);
  return { ...cad, compacta: true, acoes: cad.acoes.slice(s), inicio: antes ? { x: antes.x, z: antes.z } : cad.inicio, ...(ponte.length ? { ponte } : {}), origem: origemDoLance(cad) };
}

/** Quantas ações o gol mostra no máximo (as últimas): o resto vira ponte. */
export const GOL_ACOES_MAX = 6;

/**
 * O GOL DE JOGADA LONGA (Etapa 3, 06/12): com o minuto inteiro a cadeia do gol é a posse inteira (até 17 ações). No teto
 * de tempo do gol ela não cabia: a bola ficava no meio da jogada quando a festa começava, e a câmera filmava o gol do
 * outro lado (2 de 77 gols). O gol mostra as últimas `GOL_ACOES_MAX` ações; nunca corta numa falta (nem logo depois
 * dela) nem entre o desvio e o escanteio.
 */
export function caudaDoGol(cad: CadeiaDeLance, max = GOL_ACOES_MAX): CadeiaDeLance {
  const a = cad.acoes;
  if (a.length <= max) return cad;
  let s = a.length - max;
  while (s > 0 && (a[s]!.t === 'falta' || a[s - 1]!.t === 'falta' || (a[s]!.t === 'escanteio' && a[s - 1]!.t === 'desvio'))) s--;
  return s > 0 ? cortarCadeia(cad, s) : cad;
}

export function comprimirEventos<E extends MatchPlanEvent>(evs: readonly E[]): E[] {
  return evs.map(comprimirLance);
}
