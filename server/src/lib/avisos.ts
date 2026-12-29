/**
 * AVISOS NO CELULAR (Fase 1 do plano "Olefoot engajado") — quais avisos sair agora.
 *
 *   18h30 (Brasília)  mata_mata   — "O mata-mata da Liga Global começa às 19h"
 *   20h00 (Brasília)  ausente     — só pra quem ainda não jogou a Legacy League hoje:
 *                                   "Você ainda não jogou hoje: amanhã a escada cobra 3 pontos"
 *
 * Uma janela de 45 min aceita o atraso do agendador. Cada aviso tem chave por dia
 * ('mata_mata:2026-12-29'): o mesmo aparelho nunca recebe o mesmo aviso duas vezes no dia.
 * PURO: sem banco nem relógio próprio.
 */
import { diaBRT } from './legacyLeague.js';

export type TipoDeAviso = 'mata_mata' | 'ausente';
export interface Aviso { tipo: TipoDeAviso; titulo: string; corpo: string; url: string }

const JANELAS: { tipo: TipoDeAviso; minuto: number }[] = [
  { tipo: 'mata_mata', minuto: 18 * 60 + 30 },
  { tipo: 'ausente', minuto: 20 * 60 },
];
const TOLERANCIA_MIN = 45;

/** Minuto do dia em Brasília (UTC−3). */
export function minutoBRT(ms: number): number {
  const d = new Date(ms - 3 * 3600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function avisosDaHora(ms: number): TipoDeAviso[] {
  const m = minutoBRT(ms);
  return JANELAS.filter((j) => m >= j.minuto && m < j.minuto + TOLERANCIA_MIN).map((j) => j.tipo);
}

export const chaveDoAviso = (tipo: TipoDeAviso, ms: number) => `${tipo}:${diaBRT(ms)}`;

export function textoDoAviso(tipo: TipoDeAviso): Aviso {
  if (tipo === 'mata_mata') {
    return { tipo, titulo: 'Mata-mata às 19h', corpo: 'A Liga Global decide a Coroa do Dia daqui a pouco. Escale o time.', url: '/liga-global/hoje' };
  }
  return { tipo, titulo: 'Você ainda não jogou hoje', corpo: 'Uma partida na Legacy League segura os seus pontos. Amanhã a escada cobra quem faltou.', url: '/legacy-league' };
}

/** Quem recebe: mata_mata vai pra todos; ausente só pra quem não tem partida válida hoje. */
export function destinatarios(
  tipo: TipoDeAviso,
  inscritos: readonly { endpoint: string; user_id: string; enviados: string[] }[],
  jogaramHoje: ReadonlySet<string>,
  chave: string,
): string[] {
  return inscritos
    .filter((i) => !i.enviados.includes(chave))
    .filter((i) => tipo === 'mata_mata' || !jogaramHoje.has(i.user_id))
    .map((i) => i.endpoint);
}
