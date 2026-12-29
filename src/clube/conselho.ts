/**
 * CONSELHO E CAIXA DO CLUBE (Fase 3 do plano "Olefoot engajado"). PURO.
 *
 *  - METAS DO CONSELHO: 3 por temporada (esportiva, torcida, projeto). O dono NUNCA é
 *    demitido: a confiança do conselho mexe no patrocínio e no humor da torcida.
 *  - CONFIANÇA 0–100: 50 + 40 × progresso médio das metas + forma das últimas 5 (±10).
 *  - TORCEDORES: crescem com vitória e confiança, diminuem com derrota.
 *  - CAIXA SEMANAL: bilheteria (partidas × torcedores) + loja (torcedores) + patrocínio
 *    (cargo × confiança) − folha salarial (pelo OVR do elenco). O lucro entra no saldo;
 *    a folha nunca deixa o clube devendo (salário de verdade é decisão em aberto do fundador).
 */
import type { PlayerEntity, FormLetter } from '@/entities/types';
import { ovrDe } from '@/elenco/elencoVivo';
import { L } from '@/i18n/L';

export type TipoDeMeta = 'vitorias' | 'torcida' | 'base' | 'estrutura';
export interface MetaDoConselho { tipo: TipoDeMeta; alvo: number; inicio: number }

export interface ContadoresDaTemporada { vitorias: number; partidas: number; jogosDaBase: number; estruturas: number }
export interface ContadoresDaSemana { partidas: number; vitorias: number }

export interface FechamentoDaSemana {
  semana: string; bilheteria: number; loja: number; patrocinio: number; folha: number; lucro: number;
}
export interface TemporadaDoConselho { temporada: string; metasBatidas: number; metasTotal: number; confianca: number }

export interface ConselhoState {
  temporada?: string;
  metas: MetaDoConselho[];
  contadores: ContadoresDaTemporada;
  torcedores: number;
  semana?: string;
  daSemana: ContadoresDaSemana;
  fechamentos: FechamentoDaSemana[];
  historico: TemporadaDoConselho[];
  /** Espelho pra reputação (carreira.ts): metas batidas / total da temporada. */
  metasBatidas: number;
  metasTotal: number;
}

export const TORCEDORES_INICIAIS = 1_000;

export const conselhoVazio = (): ConselhoState => ({
  metas: [], contadores: { vitorias: 0, partidas: 0, jogosDaBase: 0, estruturas: 0 },
  torcedores: TORCEDORES_INICIAIS, daSemana: { partidas: 0, vitorias: 0 }, fechamentos: [], historico: [], metasBatidas: 0, metasTotal: 0,
});

export function hidratarConselho(raw: unknown): ConselhoState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<ConselhoState>;
  const n = (x: unknown, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
  const base = conselhoVazio();
  return {
    temporada: typeof r.temporada === 'string' ? r.temporada : undefined,
    metas: Array.isArray(r.metas) ? r.metas.filter((m) => m && typeof m.tipo === 'string' && typeof m.alvo === 'number').slice(0, 3) : [],
    contadores: { vitorias: n(r.contadores?.vitorias), partidas: n(r.contadores?.partidas), jogosDaBase: n(r.contadores?.jogosDaBase), estruturas: n(r.contadores?.estruturas) },
    torcedores: Math.max(100, n(r.torcedores, base.torcedores)),
    semana: typeof r.semana === 'string' ? r.semana : undefined,
    daSemana: { partidas: n(r.daSemana?.partidas), vitorias: n(r.daSemana?.vitorias) },
    fechamentos: Array.isArray(r.fechamentos) ? r.fechamentos.filter((f) => f && typeof f.semana === 'string').slice(-12) : [],
    historico: Array.isArray(r.historico) ? r.historico.filter((h) => h && typeof h.temporada === 'string').slice(-30) : [],
    metasBatidas: n(r.metasBatidas), metasTotal: n(r.metasTotal),
  };
}

// ───────────────────────────── metas ─────────────────────────────

/** As 3 metas da temporada, pelo tamanho do clube (cargo) e por onde ele está agora. */
export function metasDaTemporada(cargo: number, torcidaAgora: number, temBase: boolean): MetaDoConselho[] {
  return [
    { tipo: 'vitorias', alvo: 8 + 2 * cargo, inicio: 0 },
    { tipo: 'torcida', alvo: Math.min(95, Math.round(torcidaAgora) + 10), inicio: Math.round(torcidaAgora) },
    temBase ? { tipo: 'base', alvo: 5, inicio: 0 } : { tipo: 'estrutura', alvo: 1, inicio: 0 },
  ];
}

export function valorDaMeta(m: MetaDoConselho, c: ContadoresDaTemporada, torcida: number): number {
  if (m.tipo === 'vitorias') return c.vitorias;
  if (m.tipo === 'torcida') return Math.round(torcida);
  if (m.tipo === 'base') return c.jogosDaBase;
  return c.estruturas;
}

export function progressoDaMeta(m: MetaDoConselho, c: ContadoresDaTemporada, torcida: number): number {
  const v = valorDaMeta(m, c, torcida);
  if (m.tipo === 'torcida') return m.alvo <= m.inicio ? 1 : Math.max(0, Math.min(1, (v - m.inicio) / (m.alvo - m.inicio)));
  return m.alvo <= 0 ? 1 : Math.max(0, Math.min(1, v / m.alvo));
}

export function metasBatidas(metas: readonly MetaDoConselho[], c: ContadoresDaTemporada, torcida: number): number {
  return metas.filter((m) => progressoDaMeta(m, c, torcida) >= 1).length;
}

export function tituloDaMeta(m: MetaDoConselho): string {
  if (m.tipo === 'vitorias') return L(`Vencer ${m.alvo} partidas na temporada`, `Win ${m.alvo} matches this season`);
  if (m.tipo === 'torcida') return L(`Levar o apoio da torcida a ${m.alvo}%`, `Raise fan support to ${m.alvo}%`);
  if (m.tipo === 'base') return L(`Dar ${m.alvo} jogos a jovens da base`, `Give academy youngsters ${m.alvo} games`);
  return L(`Melhorar ${m.alvo} estrutura do clube`, `Upgrade ${m.alvo} club facility`);
}

// ───────────────────────────── confiança ─────────────────────────────

export function confiancaDoConselho(metas: readonly MetaDoConselho[], c: ContadoresDaTemporada, torcida: number, form: readonly FormLetter[]): number {
  const prog = metas.length ? metas.reduce((a, m) => a + progressoDaMeta(m, c, torcida), 0) / metas.length : 0.5;
  const ult = form.slice(-5);
  const f = ult.length ? ult.reduce((a, x) => a + (x === 'W' ? 2 : x === 'D' ? 0 : -2), 0) : 0; // −10..+10
  return Math.max(0, Math.min(100, Math.round(50 + 40 * prog + f)));
}

export function humorDoConselho(conf: number): string {
  if (conf >= 80) return L('O conselho está encantado', 'The board is delighted');
  if (conf >= 60) return L('O conselho está satisfeito', 'The board is satisfied');
  if (conf >= 40) return L('O conselho está atento', 'The board is watching');
  return L('O conselho está preocupado', 'The board is worried');
}

// ───────────────────────────── torcida ─────────────────────────────

/** Torcedores depois de uma partida: vitória +1,5%, empate +0,3%, derrota −1% (mínimo 100). */
export function torcedoresDepois(torcedores: number, resultado: 'W' | 'D' | 'L', confianca: number): number {
  const base = resultado === 'W' ? 0.015 : resultado === 'D' ? 0.003 : -0.01;
  const ajuste = (confianca - 50) / 5000; // ±1%
  return Math.max(100, Math.round(torcedores * (1 + base + ajuste)));
}

// ───────────────────────────── caixa ─────────────────────────────

export function salarioSemanal(p: PlayerEntity): number {
  const o = ovrDe(p);
  return Math.round(o * o * 0.1);
}

export function folhaSalarial(players: readonly PlayerEntity[]): number {
  return players.reduce((a, p) => a + salarioSemanal(p), 0);
}

export function fecharSemana(
  semana: string, d: ContadoresDaSemana, torcedores: number, cargo: number, confianca: number, players: readonly PlayerEntity[],
): FechamentoDaSemana {
  const bilheteria = Math.round(d.partidas * torcedores * 1.5);
  const loja = d.partidas > 0 ? Math.round(torcedores * 2) : 0; // a loja só vende em semana de jogo
  const patrocinio = d.partidas > 0 ? Math.round(5_000 * cargo * (0.5 + confianca / 100)) : 0;
  const folha = folhaSalarial(players);
  const lucro = Math.max(0, bilheteria + loja + patrocinio - folha);
  return { semana, bilheteria, loja, patrocinio, folha, lucro };
}
