/**
 * RESPEITO — o crescimento permanente do manager (docs/RESPEITO.md). PURO.
 *
 *  - EXP é combustível: ganha, gasta, contrata, constrói.
 *  - RESPEITO é história: só sobe, só com feito em campo, e nunca com compra.
 *
 * Duas fontes: a rotina (partidas e treinos, com teto por dia) e as medalhas (uma vez cada).
 * Pontos da rotina vêm da pontuação do manager (systems/managerScore), que já registra cada
 * ação; aqui só entram as que são feito. Contratar, vender e construir ficam de fora.
 * Sobrevive à virada de temporada: não está em `CAMPOS_DA_TEMPORADA`.
 */
import type { ManagerScoreEvent, ManagerScoreKind, ManagerScoreState } from '@/systems/managerScore/managerScore';
import { L } from '@/i18n/L';
import { MEDALHAS, PONTOS_DO_DEGRAU, medalhaPorId } from './medalhas';

export interface MedalhaGanha { dia: string; temporada: string }

export interface RespeitoState {
  /** Pontos da rotina (sem as medalhas, que são somadas na leitura). */
  rotina: number;
  /** Dia de Brasília do acumulador `hoje`. */
  dia?: string;
  hoje: number;
  medalhas: Record<string, MedalhaGanha>;
  /** Medalhas cuja cerimônia já passou. */
  vistas: string[];
  /** Maior nível já comemorado. */
  nivelVisto: number;
}

export const respeitoVazio = (): RespeitoState => ({ rotina: 0, hoje: 0, medalhas: {}, vistas: [], nivelVisto: 1 });

/** O que da pontuação do manager é feito em campo. O resto é compra, venda ou obra. */
const FEITOS: ReadonlySet<ManagerScoreKind> = new Set<ManagerScoreKind>(['vitoria_amistosa', 'vitoria_oficial', 'derrota', 'treino_concluido']);

/** Teto da rotina por dia: jogar muito num dia vale, virar a noite não. */
export const TETO_POR_DIA = 120;

/** Pontos mínimos de cada um dos 9 níveis (índice 0 = nível 1). */
export const NIVEIS: readonly number[] = [0, 100, 350, 900, 2_000, 4_000, 7_500, 13_000, 21_000];

export function nomeDoNivel(nivel: number): string {
  return [
    L('Chegou agora', 'Just arrived'),
    L('Conhecido na rua', 'Known on the street'),
    L('Nome no bairro', 'A name in the hood'),
    L('Falado no morro', 'Talk of the hill'),
    L('Dono do pedaço', 'Runs the block'),
    L('Capa da resenha', 'Front page'),
    L('Respeitado na cidade', 'Respected in town'),
    L('Referência', 'The reference'),
    L('9 de Respeito', '9 of Respect'),
  ][Math.max(1, Math.min(9, nivel)) - 1]!;
}

export function pontosDasMedalhas(r: RespeitoState | undefined): number {
  return Object.keys(r?.medalhas ?? {}).reduce((t, id) => {
    const m = medalhaPorId(id);
    return t + (m ? PONTOS_DO_DEGRAU[m.degrau] : 0);
  }, 0);
}

export function pontosDeRespeito(r: RespeitoState | undefined): number {
  return (r?.rotina ?? 0) + pontosDasMedalhas(r);
}

export interface NivelDeRespeito { nivel: number; pontos: number; proximo: number | null; faltam: number; fracao: number }

export function nivelDeRespeito(r: RespeitoState | undefined): NivelDeRespeito {
  const pontos = pontosDeRespeito(r);
  let nivel = 1;
  for (let i = 0; i < NIVEIS.length; i++) if (pontos >= NIVEIS[i]!) nivel = i + 1;
  const proximo = NIVEIS[nivel] ?? null;
  const piso = NIVEIS[nivel - 1]!;
  return { nivel, pontos, proximo, faltam: proximo == null ? 0 : proximo - pontos, fracao: proximo == null ? 1 : (pontos - piso) / (proximo - piso) };
}

/**
 * Eventos novos da pontuação entre dois estados (o log é novo → antigo). Save importado troca o
 * log inteiro: aí o evento mais novo de antes não está lá e nada conta.
 */
export function eventosNovos(antes: ManagerScoreState | undefined, depois: ManagerScoreState | undefined): ManagerScoreEvent[] {
  if (!depois || antes === depois) return [];
  const ultimo = antes?.log[0];
  if (!ultimo) return depois.log.length <= 3 ? depois.log : [];
  const ate = depois.log.indexOf(ultimo);
  return ate > 0 ? depois.log.slice(0, ate) : [];
}

/** Soma a rotina do dia, respeitando o teto. */
export function comRotina(r: RespeitoState, eventos: readonly ManagerScoreEvent[], dia: string): RespeitoState {
  const pontos = eventos.reduce((t, e) => t + (FEITOS.has(e.kind) ? Math.max(0, e.points) : 0), 0);
  if (pontos <= 0) return r;
  const hoje = r.dia === dia ? r.hoje : 0;
  const entra = Math.min(pontos, Math.max(0, TETO_POR_DIA - hoje));
  if (entra <= 0) return r;
  return { ...r, dia, hoje: hoje + entra, rotina: r.rotina + entra };
}

export function comMedalhas(r: RespeitoState, ids: readonly string[], dia: string, temporada: string): RespeitoState {
  const novas = ids.filter((id) => medalhaPorId(id) && !r.medalhas[id]);
  if (!novas.length) return r;
  const medalhas = { ...r.medalhas };
  for (const id of novas) medalhas[id] = { dia, temporada };
  return { ...r, medalhas };
}

export function medalhasPorMostrar(r: RespeitoState | undefined): string[] {
  const vistas = new Set(r?.vistas ?? []);
  return MEDALHAS.filter((m) => r?.medalhas[m.id] && !vistas.has(m.id)).map((m) => m.id);
}

/** Lê o estado salvo sem confiar no formato. */
export function hidratarRespeito(raw: unknown): RespeitoState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<RespeitoState>;
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);
  const medalhas: Record<string, MedalhaGanha> = {};
  for (const [id, g] of Object.entries(r.medalhas && typeof r.medalhas === 'object' ? r.medalhas : {})) {
    if (medalhaPorId(id) && g && typeof g.dia === 'string') medalhas[id] = { dia: g.dia, temporada: typeof g.temporada === 'string' ? g.temporada : '' };
  }
  return {
    rotina: n(r.rotina), dia: typeof r.dia === 'string' ? r.dia : undefined, hoje: n(r.hoje), medalhas,
    vistas: Array.isArray(r.vistas) ? [...new Set(r.vistas.filter((x) => typeof x === 'string'))] : [],
    nivelVisto: Math.max(1, Math.min(9, n(r.nivelVisto) || 1)),
  };
}

/** Junta dois aparelhos: medalha nunca some, a data mais antiga vale, a rotina fica com o maior. */
export function juntarRespeito(a: RespeitoState | undefined, b: RespeitoState | undefined): RespeitoState {
  if (!a || !b) return a ?? b ?? respeitoVazio();
  const medalhas = { ...a.medalhas };
  for (const [id, g] of Object.entries(b.medalhas)) if (!medalhas[id] || g.dia < medalhas[id]!.dia) medalhas[id] = g;
  const maior = a.rotina >= b.rotina ? a : b;
  return { rotina: maior.rotina, dia: maior.dia, hoje: maior.hoje, medalhas, vistas: [...new Set([...a.vistas, ...b.vistas])], nivelVisto: Math.max(a.nivelVisto, b.nivelVisto) };
}
