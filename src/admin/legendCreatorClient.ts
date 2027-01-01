/**
 * Cliente HTTP do Olefoot Legend Creator.
 *
 * Endpoints:
 *   POST /api/admin/legend-import  → cria 3 cards + 3 lotes iniciais a partir do legend.json
 *   GET  /api/admin/find-user      → busca user por email pra facilitadores/beneficiary
 */

import { olefootApiBase } from '@/gamespirit/admin/runtimeTruth';
import { getSupabase } from '@/supabase/client';
import type { CartaDoArquivo } from '@/album/cartaNumerada';

export type LegendPhase = 'revelacao' | 'consolidacao' | 'expansao' | 'apice';
export type LegendCurrency = 'USDT' | 'OLEFOOT';
export type LegendTier = 1 | 2 | 3;

export interface LegendSplitEntry {
  kind: 'player' | 'olefoot' | 'community' | 'facilitator';
  user_id: string | null;
  label?: string;
  percent: number;
}

export interface LegendPhasePayload {
  phase: LegendPhase;
  yearStart?: number;
  yearEnd?: number;
  mainClub?: string;
  narrativeTitle?: string;
  narrative?: string;
  tier?: LegendTier;
  collectionCode?: string;
  collectionTitle?: string;
  /** Só na carta numerada. */
  carta?: CartaDoArquivo;
  currency?: LegendCurrency;
  priceUnitCents?: number;
  initialSupply?: number;
  paymentSplit?: LegendSplitEntry[];
  beneficiaryUserId?: string;
  entity: {
    name: string;
    num?: number;
    pos: string;
    archetype?: string;
    zone?: string;
    behavior?: string;
    country?: string;
    strongFoot?: string;
    creatorType?: string;
    age?: number;
    bio?: string;
    /** Mini-texto de apoio (até ~150 chars). Subtítulo emocional do card. */
    tagline?: string;
    attrs: {
      passe: number; marcacao: number; velocidade: number; drible: number;
      finalizacao: number; fisico: number; tatico: number; mentalidade: number;
      confianca: number; fairPlay: number;
      cabeceio?: number; bolaParada?: number; penalti?: number;
    };
    mintOverall?: number;
    evolutionRate?: number;
    rarity?: string;
    cardSupply?: number;
    isLegacy?: boolean;
    legacyTaughtAttributes?: string[];
    legacyTeamBooster?: Record<string, number>;
    agentProfileEnabled?: boolean;
    agentProfile?: unknown;
  };
}

export interface LegendImportPayload {
  /** O nome da lenda no endereço (`legacy-<slug>-<fase>`), quando o arquivo traz. */
  slug?: string;
  /** Cartas numeradas: criadas em Jogadores > Criar cartas. */
  edicaoFechada?: boolean;
  playerName?: string;
  shortName?: string;
  collectionId: string;
  collectionKind?: 'memorable' | 'standard';
  sources?: string[];
  inconsistencies?: string[];
  phases: LegendPhasePayload[];
}

export interface LegendImportResponse {
  ok: true;
  slug: string;
  collectionId: string;
  inserted: Array<{
    id: string;
    name: string;
    phase: LegendPhase;
    collection_id: string;
    collection_code: string | null;
    tier: number | null;
    mint_overall: number | null;
    currency: LegendCurrency;
    price_unit_cents: number;
    card_supply: number;
  }>;
  lots: Array<{ legacy_player_id: string; lot_number: number; lot_id: string | null }>;
}

export interface FindUserResponse {
  found: boolean;
  id?: string;
  email?: string;
  created_at?: string;
}

function adminToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    // Chave canônica = a que o AdminGlobalPanel realmente seta via input.
    // Fallback p/ a chave antiga (nunca populada, mantida por segurança).
    return (
      localStorage.getItem('olefoot_global_league_admin_token') ??
      localStorage.getItem('olefoot.admin.token') ??
      ''
    ).trim();
  } catch {
    return '';
  }
}

/**
 * Headers de admin: manda o token legado (se existir) E o Bearer da sessão
 * Supabase. O servidor aceita qualquer um dos dois — logado no OLEFOOT como
 * admin, não precisa de token manual.
 */
async function authHeaders(json = false): Promise<Record<string, string>> {
  const h: Record<string, string> = {};
  if (json) h['Content-Type'] = 'application/json';
  const tok = adminToken();
  if (tok) h['X-Admin-Token'] = tok;
  try {
    const sb = getSupabase();
    const access = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
    if (access) h['Authorization'] = `Bearer ${access}`;
  } catch {
    /* sessão indisponível — segue com token se houver */
  }
  return h;
}

export async function adminImportLegend(slug: string, payload: LegendImportPayload): Promise<LegendImportResponse> {
  const url = `${olefootApiBase()}/api/admin/legend-import`;
  const res = await fetch(url, {
    method: 'POST',
    headers: await authHeaders(true),
    body: JSON.stringify({ slug, payload }),
  });
  const body = (await res.json()) as LegendImportResponse | { error: string };
  if (!res.ok || 'error' in body) {
    throw new Error('error' in body ? body.error : `HTTP ${res.status}`);
  }
  return body;
}

export interface PortraitFocus {
  x: number;
  y: number;
  zoom: number;
}

export interface LegendExportResponse {
  ok: true;
  slug: string;
  payload: LegendImportPayload;
  portraits: Partial<Record<LegendPhase, string | null>>;
  portraitFocus?: Partial<Record<LegendPhase, PortraitFocus>>;
}

/**
 * Carrega uma lenda já tokenizada do banco pra edição no wizard.
 * Retorna o payload no mesmo formato do legend.json + URLs de portrait por fase.
 */
export async function adminExportLegend(slug: string): Promise<LegendExportResponse> {
  const url = `${olefootApiBase()}/api/admin/legend-export?slug=${encodeURIComponent(slug)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: await authHeaders(),
  });
  const body = (await res.json()) as LegendExportResponse | { error: string };
  if (!res.ok || 'error' in body) {
    throw new Error('error' in body ? body.error : `HTTP ${res.status}`);
  }
  return body;
}

export interface SetPortraitResponse {
  ok: true;
  legacyPlayerId: string;
  publicUrl: string;
}

/**
 * Persiste a URL do portrait (já hospedada em Pinata/IPFS via /api/media/pinata/upload)
 * no row de legacy_players. Substitui o upload Supabase Storage anterior — alinha
 * com fluxo validado em AdminGenesisPortraitsPanel.
 */
/**
 * Salva SÓ o vínculo (split + beneficiário) nos cards já existentes da lenda,
 * sem re-tokenizar. Usado pelo botão "Salvar vínculo".
 */
export async function adminSaveLegendLinks(
  slug: string,
  split: LegendSplitEntry[],
  beneficiary?: string | null,
): Promise<{ ok: boolean; updated: number; beneficiary: string | null }> {
  const url = `${olefootApiBase()}/api/admin/legend-save-links`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, split, beneficiary: beneficiary ?? null }),
  });
  const body = (await res.json()) as { ok?: boolean; updated?: number; beneficiary?: string | null } | { error: string };
  if (!res.ok || 'error' in body) {
    throw new Error('error' in body ? body.error : `HTTP ${res.status}`);
  }
  return { ok: true, updated: body.updated ?? 0, beneficiary: body.beneficiary ?? null };
}

export async function adminSetLegacyPortrait(
  legacyPlayerId: string,
  publicUrl: string,
  storagePath?: string,
  focus?: PortraitFocus,
): Promise<SetPortraitResponse> {
  const url = `${olefootApiBase()}/api/admin/legacy-player-set-portrait`;
  const res = await fetch(url, {
    method: 'POST',
    headers: await authHeaders(true),
    body: JSON.stringify({
      legacyPlayerId,
      publicUrl,
      storagePath,
      ...(focus ? { focusX: focus.x, focusY: focus.y, zoom: focus.zoom } : {}),
    }),
  });
  const body = (await res.json()) as SetPortraitResponse | { error: string };
  if (!res.ok || 'error' in body) {
    throw new Error('error' in body ? body.error : `HTTP ${res.status}`);
  }
  return body;
}

export async function adminFindUserByEmail(email: string): Promise<FindUserResponse> {
  const url = `${olefootApiBase()}/api/admin/find-user?email=${encodeURIComponent(email)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: await authHeaders(),
  });
  const body = (await res.json()) as FindUserResponse | { error: string };
  if (!res.ok || 'error' in body) {
    throw new Error('error' in body ? body.error : `HTTP ${res.status}`);
  }
  return body;
}

/**
 * Gera um magic link pra mandar pra lenda (WhatsApp). Ela clica → cai logada
 * no /playervip. Cria a conta passwordless se não existir. Não envia e-mail.
 */
export async function adminGenerateAccessLink(
  email: string,
  redirectTo?: string,
): Promise<{ email: string; link: string; userId: string | null }> {
  const url = `${olefootApiBase()}/api/admin/legend-access-link`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, redirectTo }),
  });
  const body = (await res.json()) as { ok?: boolean; email: string; link: string; userId?: string | null } | { error: string };
  if (!res.ok || 'error' in body) {
    throw new Error('error' in body ? body.error : `HTTP ${res.status}`);
  }
  return { email: body.email, link: body.link, userId: body.userId ?? null };
}

/** Tier defaults (espelha tabela TIER_DEFAULTS do server). */
export const TIER_DEFAULTS: Record<LegendTier, { supply: number; usdtCents: number; oleUnits: number }> = {
  1: { supply: 10_000, usdtCents: 100, oleUnits: 100_000 },
  2: { supply: 5_000, usdtCents: 200, oleUnits: 250_000 },
  3: { supply: 2_500, usdtCents: 500, oleUnits: 1_000_000 },
};

export const DEFAULT_SPLIT: LegendSplitEntry[] = [
  { kind: 'player', user_id: null, label: 'Jogador', percent: 50 },
  { kind: 'olefoot', user_id: null, label: 'Olefoot', percent: 25 },
  { kind: 'community', user_id: null, label: 'Comunidade', percent: 15 },
  { kind: 'facilitator', user_id: null, label: 'Facilitador', percent: 10 },
];

export function isSplitValid(split: LegendSplitEntry[]): boolean {
  if (!Array.isArray(split) || split.length === 0) return false;
  const facilitators = split.filter((e) => e.kind === 'facilitator').length;
  if (facilitators > 5) return false;
  const sum = split.reduce((acc, e) => acc + (Number.isFinite(e.percent) ? e.percent : 0), 0);
  return Math.abs(sum - 100) < 0.01;
}

export function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** Cartas numeradas (server/src/routes/adminCartas.ts): o que falta em cada uma e os três botões. */
export interface SituacaoDaCarta {
  id: string; nome: string; fase: LegendPhase; unidades: number | null; vendidas: number | null; centavos: number; a_venda: boolean;
  falta: string[]; aprovada_em: string | null; ficha: string | null;
}
async function cartas<T>(caminho: string, corpo?: unknown): Promise<T> {
  const res = await fetch(`${olefootApiBase()}/api/admin/cartas${caminho}`, {
    method: corpo ? 'POST' : 'GET', headers: await authHeaders(!!corpo), ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  if (res.status === 404) throw new Error('O servidor ainda não tem essa tela: falta o deploy no Render.');
  const b = (await res.json()) as T & { error?: string };
  if (!res.ok || b.error) throw new Error(b.error ?? `HTTP ${res.status}`);
  return b;
}
export const adminJogadoresComCartas = () => cartas<{ jogadores: { slug: string; nome: string; cartas: number; a_venda: number }[] }>('').then((r) => r.jogadores);
export const adminSituacaoDasCartas = (slug: string) => cartas<{ cartas: SituacaoDaCarta[] }>(`/${slug}`).then((r) => r.cartas);
export const adminMudarCartas = (slug: string, acao: 'aprovacao' | 'venda' | 'fichas', corpo: { aprovada: boolean } | { a_venda: boolean } | { fichas: Record<string, string> }) =>
  cartas<{ cartas: SituacaoDaCarta[] }>(`/${slug}/${acao}`, corpo).then((r) => r.cartas);
