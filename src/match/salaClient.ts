/**
 * CRIAR PARTIDA (14/12, docs/CRIAR-PARTIDA.md) — o aparelho conversando com a sala do duelo.
 *
 * O servidor guarda a sala (server/src/routes/sala.ts); aqui só se chama, se lembra da CHAVE (por código, na
 * sessão do navegador: recarregar a página não tira ninguém da partida) e se monta a ponte das escolhas que o
 * `QuickPlanPlayer` usa (`DueloNoAparelho`).
 */
import { L } from '@/i18n/L';
import { CABECALHO_IDIOMA } from '@/i18n/cabecalho';
import { getSupabase } from '@/supabase/client';
import { getGameState } from '@/game/store';
import { buildQuickPlanInputs, playerToHomeView } from '@/match/quickEngaged/buildQuickPlanInputs';
import { getEffectiveFatigue } from '@/systems/fatigue';
import { dnaDoClubeParaMotor } from '@/club/identidade';
import type { QuickPlanPlayerPayload } from '@/match/quickPlanClient';
import type { MatchPlan } from '@/match/quickPlanTypes';
import type { Escolhas } from '@/match/placarAoVivo';
import type { DueloNoAparelho } from '@/match/QuickPlanPlayer';

const ENV = (import.meta as { env?: Record<string, string | undefined> }).env;
const API = ENV?.VITE_OLEFOOT_API_URL || ENV?.VITE_API_URL || 'http://localhost:4000';

export type Postura = 'defensive' | 'balanced' | 'offensive';

export interface TimeNaSala {
  nome: string; short: string; strength: number; escudo: string | null;
  cores: { primaria?: string; secundaria?: string } | null; pronto: boolean; online: boolean;
}

export interface VistaDaSala {
  codigo: string;
  fase: 'esperando' | 'pronta' | 'jogando' | 'fim';
  lado: 'home' | 'away' | null;
  provocacao: string | null;
  eu: TimeNaSala | null;
  rival: TimeNaSala | null;
  convite: { dono: TimeNaSala; temVaga: boolean };
  inicioEm: number | null;
  /** Relógio do servidor no momento da resposta (pra contar o apito no relógio dele). */
  agora: number;
  elencoRival: { lineup: QuickPlanPlayerPayload[]; banco: QuickPlanPlayerPayload[] } | null;
  meuElenco: { lineup: QuickPlanPlayerPayload[]; banco: QuickPlanPlayerPayload[] } | null;
  plano: MatchPlan | null;
  escolhas: Escolhas;
  resultado: { placar: [number, number]; wo: 'eu' | 'rival' | null } | null;
}

type Resposta<T> = (T & { ok: true; error?: string }) | { ok: false; error: string };

async function cabecalhos(): Promise<Record<string, string>> {
  const sb = getSupabase();
  const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
  return { 'Content-Type': 'application/json', ...CABECALHO_IDIOMA, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

async function chamar<T>(caminho: string, corpo?: unknown): Promise<Resposta<T>> {
  try {
    const res = await fetch(`${API}${caminho}`, corpo === undefined
      ? { method: 'GET', cache: 'no-store', headers: CABECALHO_IDIOMA }
      : { method: 'POST', headers: await cabecalhos(), body: JSON.stringify(corpo) });
    const json = await res.json().catch(() => null);
    if (!json) return { ok: false, error: L('O servidor não respondeu.', 'The server did not answer.') };
    if (!res.ok || json.ok === false) return { ok: false, error: String(json.error ?? res.status) };
    return json as Resposta<T>;
  } catch {
    return { ok: false, error: L('Sem conexão com o servidor.', 'No connection to the server.') };
  }
}

/** A chave de cada sala fica na sessão do navegador (recarregar não tira da partida; outra aba = outro manager). */
const CHAVE = (codigo: string) => `olefoot:sala:${codigo.toUpperCase()}`;
export const lerChave = (codigo: string) => { try { return sessionStorage.getItem(CHAVE(codigo)); } catch { return null; } };
const gravarChave = (codigo: string, chave: string) => { try { sessionStorage.setItem(CHAVE(codigo), chave); } catch { /* sem storage */ } };

/** O meu time, do jeito que a Partida Rápida manda pro motor (os MESMOS ids que a partida vai usar). */
export function meuTimeParaASala(postura: Postura) {
  const s = getGameState();
  const { input, homePlayers } = buildQuickPlanInputs({
    players: s.players, playerHealth: s.playerHealth, moralById: s.playerMoral,
    lineup: s.lineup as Record<string, string>,
    homeShort: s.club.shortName, awayShort: 'RIV', awayStrength: 70, intensity: postura, seed: 'sala', awayPlayers: undefined,
  });
  const titulares = new Set(homePlayers.map((h) => h.id));
  const banco = Object.values(s.players)
    .filter((p) => !titulares.has(p.id) && (s.playerHealth?.[p.id]?.outForMatches ?? p.outForMatches ?? 0) <= 0 && (s.playerHealth?.[p.id]?.suspendedMatches ?? 0) <= 0)
    .map((p) => playerToHomeView(p, getEffectiveFatigue(p.id, p, s.playerHealth)))
    .sort((a, b) => b.effective - a.effective)
    .slice(0, 8)
    .map((v) => v.payload);
  const dna = dnaDoClubeParaMotor(s.club.identidade);
  return {
    nome: s.club.name, short: s.club.shortName, strength: input.homeStrength, intensity: postura,
    lineup: input.homeLineup, banco, ...(dna ? { dna } : {}),
  };
}

export async function lerProvocacoes(): Promise<string[]> {
  const r = await chamar<{ provocacoes: string[] }>('/api/sala/provocacoes');
  return r.ok ? r.provocacoes : [];
}

export async function criarSala(postura: Postura, provocacao: string | null): Promise<{ codigo: string } | { erro: string }> {
  const r = await chamar<{ codigo: string; chave: string }>('/api/sala', { time: meuTimeParaASala(postura), provocacao });
  if (!r.ok) return { erro: r.error ?? '' };
  gravarChave(r.codigo, r.chave);
  return { codigo: r.codigo };
}

export async function entrarNaSala(codigo: string, postura: Postura): Promise<{ ok: true } | { erro: string }> {
  const r = await chamar<{ chave: string }>(`/api/sala/${encodeURIComponent(codigo)}/entrar`, { time: meuTimeParaASala(postura) });
  if (!r.ok) return { erro: r.error ?? '' };
  gravarChave(codigo, r.chave);
  return { ok: true };
}

export async function verSala(codigo: string): Promise<{ sala: VistaDaSala } | { erro: string }> {
  const chave = lerChave(codigo);
  const r = await chamar<{ sala: VistaDaSala }>(`/api/sala/${encodeURIComponent(codigo)}${chave ? `?chave=${encodeURIComponent(chave)}` : ''}`);
  return r.ok ? { sala: r.sala } : { erro: r.error ?? '' };
}

export async function ficarPronto(codigo: string): Promise<{ sala: VistaDaSala } | { erro: string }> {
  const r = await chamar<{ sala: VistaDaSala }>(`/api/sala/${encodeURIComponent(codigo)}/pronto`, { chave: lerChave(codigo) });
  return r.ok ? { sala: r.sala } : { erro: r.error ?? '' };
}

export async function fecharSala(codigo: string): Promise<{ sala: VistaDaSala } | { erro: string }> {
  const r = await chamar<{ sala: VistaDaSala }>(`/api/sala/${encodeURIComponent(codigo)}/fim`, { chave: lerChave(codigo) });
  return r.ok ? { sala: r.sala } : { erro: r.error ?? '' };
}

/** Quanto o aparelho espera a escolha do rival antes de usar a automática (o prazo dele é bem menor). */
export const ESPERA_DO_RIVAL_MS = 40_000;

/**
 * A ponte das escolhas pro `QuickPlanPlayer`: manda as minhas (com nova tentativa se a rede falhar) e espera as
 * do rival consultando a sala. `aoVerSala` recebe cada consulta (a página usa pra presença e W.O.).
 */
export function pontedoDuelo(codigo: string, nomeDoRival: string, aoVerSala: (s: VistaDaSala) => void): DueloNoAparelho & { parar: () => void } {
  let parado = false;
  const enviar: DueloNoAparelho['enviar'] = (tipo, minuto, valor) => {
    const tentar = async (n: number) => {
      const r = await chamar<{ escolhas: Escolhas }>(`/api/sala/${encodeURIComponent(codigo)}/escolha`, { chave: lerChave(codigo), tipo, minuto, valor });
      if (!r.ok && n < 3 && !parado && /conex|respond/i.test(r.error ?? '')) window.setTimeout(() => void tentar(n + 1), 800 * (n + 1));
    };
    void tentar(0);
  };
  const esperar: DueloNoAparelho['esperar'] = (tipo, minuto) => new Promise((resolve) => {
    const desde = Date.now();
    const olhar = async () => {
      if (parado) { resolve(null); return; }
      const r = await verSala(codigo);
      if ('sala' in r) {
        aoVerSala(r.sala);
        const v = (tipo === 'decisivo' ? r.sala.escolhas.decisivos : r.sala.escolhas.penaltis)[String(minuto)];
        if (v) { resolve(v); return; }
        if (r.sala.fase === 'fim') { resolve(null); return; }
      }
      if (Date.now() - desde > ESPERA_DO_RIVAL_MS) { resolve(null); return; }
      window.setTimeout(() => void olhar(), 700);
    };
    void olhar();
  });
  return { enviar, esperar, nomeDoRival, parar: () => { parado = true; } };
}
