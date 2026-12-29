/**
 * PRÊMIOS DO MANAGER (Fase 1 do plano "Olefoot engajado").
 *
 * Conta pública, só com o que aconteceu em campo na Legacy League:
 *   pontos = soma dos pontos das partidas válidas no período (no máximo 30 por dia, a regra da escada)
 *   total  = pontos + 300 por troféu da Lenda (escada vencida) no período
 *
 *   Manager do Mês      — o maior total do mês em cada divisão (divisão = a da escada aberta hoje).
 *   Best Manager of the Year — o maior total do ano.
 *
 * Desempate: mais pontos, depois quem chegou antes ao total (última partida que contou mais cedo).
 * Um período só premia depois que acaba (o mês, o ano, sempre no fuso de Brasília).
 * PURO: sem banco nem relógio (o `agora` vem de fora).
 */
import { DIVISOES, diaBRT, divisaoDe } from './legacyLeague.js';

export const PONTOS_POR_DIA_NO_MAXIMO = 30;
export const BONUS_POR_LENDA = 300;
export const PREMIO_BEST_MANAGER = 10_000_000;
/** Manager do Mês: cresce com a divisão (Várzea 100 mil … Lenda 700 mil). */
export function premioDoMes(nivelDaDivisao: number): number {
  return 100_000 * Math.max(1, Math.min(7, nivelDaDivisao));
}

export interface PartidaPontuada { dono: string; pontos: number; criado_em: string }
export interface TituloDaLenda { dono: string; quando: string | null }

export interface LinhaDoPremio { dono: string; pontos: number; lendas: number; total: number; ultimaEm: string }

/** 'AAAA-MM' do instante em Brasília. */
export function mesBRT(ms: number): string { return diaBRT(ms).slice(0, 7); }
export function anoBRT(ms: number): string { return diaBRT(ms).slice(0, 4); }
export function mesAnterior(mes: string): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
}
/** Instante em que o período (AAAA ou AAAA-MM) começa em Brasília. */
export function inicioDoPeriodoBRT(periodo: string): number {
  const iso = periodo.length === 4 ? `${periodo}-01-01` : `${periodo}-01`;
  return Date.parse(`${iso}T03:00:00.000Z`);
}

/** O placar de um período: `noPeriodo(dia)` diz se o dia (Brasília) entra. */
export function placarDoPeriodo(
  partidas: readonly PartidaPontuada[],
  titulos: readonly TituloDaLenda[],
  noPeriodo: (diaBrt: string) => boolean,
): LinhaDoPremio[] {
  const porDonoDia = new Map<string, number>();
  const linhas = new Map<string, LinhaDoPremio>();
  const ordenadas = [...partidas].sort((a, b) => a.criado_em.localeCompare(b.criado_em));
  for (const p of ordenadas) {
    const dia = diaBRT(Date.parse(p.criado_em));
    if (!noPeriodo(dia) || !(p.pontos > 0)) continue;
    const chave = `${p.dono}|${dia}`;
    const ja = porDonoDia.get(chave) ?? 0;
    const conta = Math.min(p.pontos, PONTOS_POR_DIA_NO_MAXIMO - ja);
    if (conta <= 0) continue;
    porDonoDia.set(chave, ja + conta);
    const l = linhas.get(p.dono) ?? { dono: p.dono, pontos: 0, lendas: 0, total: 0, ultimaEm: p.criado_em };
    l.pontos += conta;
    l.ultimaEm = p.criado_em;
    linhas.set(p.dono, l);
  }
  for (const t of titulos) {
    if (!t.quando || !noPeriodo(diaBRT(Date.parse(t.quando)))) continue;
    const l = linhas.get(t.dono) ?? { dono: t.dono, pontos: 0, lendas: 0, total: 0, ultimaEm: t.quando };
    l.lendas += 1;
    if (t.quando > l.ultimaEm) l.ultimaEm = t.quando;
    linhas.set(t.dono, l);
  }
  const out = [...linhas.values()].map((l) => ({ ...l, total: l.pontos + l.lendas * BONUS_POR_LENDA }));
  out.sort((a, b) => b.total - a.total || b.pontos - a.pontos || a.ultimaEm.localeCompare(b.ultimaEm) || a.dono.localeCompare(b.dono));
  return out;
}

export const doMes = (mes: string) => (dia: string) => dia.startsWith(mes);
export const doAno = (ano: string) => (dia: string) => dia.startsWith(ano);

/** O vencedor do mês em cada divisão (`divisaoDoDono` = nível 1–7 da escada aberta). */
export function managersDoMes(
  placar: readonly LinhaDoPremio[],
  pontosNaEscada: (dono: string) => number,
): { divisao: string; nome: string; nivel: number; vencedor: LinhaDoPremio; premio: number }[] {
  const out: { divisao: string; nome: string; nivel: number; vencedor: LinhaDoPremio; premio: number }[] = [];
  for (const d of DIVISOES) {
    const daqui = placar.filter((l) => divisaoDe(pontosNaEscada(l.dono)).atual.id === d.id);
    const v = daqui[0];
    if (!v || v.total <= 0) continue;
    const nivel = DIVISOES.indexOf(d) + 1;
    out.push({ divisao: d.id, nome: d.nome, nivel, vencedor: v, premio: premioDoMes(nivel) });
  }
  return out;
}

/** Motivos únicos (usam o índice único `legacy_league:%` de wallet_credits: paga uma vez). */
export const motivoDoMes = (mes: string) => `legacy_league:manager_do_mes:${mes}`;
export const motivoDoAno = (ano: string) => `legacy_league:best_manager:${ano}`;
