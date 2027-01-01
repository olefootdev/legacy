import { Hono } from 'hono';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { requireAdminToken } from '../lib/adminAuth.js';

/**
 * Olefoot Legend Creator — endpoint de importação (Panini-tier)
 *
 * Pipeline real: skill → CLI → POST → legacy_players + legacy_player_lots
 *
 * Por fase, o admin define:
 *   - tier 1/2/3 (default supply + preço Panini)
 *   - collection_code (sigla, ex: BR-95), collection_title (ex: Campeão Brasileiro 1995)
 *   - currency (USDT | OLEFOOT), price_unit_cents, initial_supply (override de tier)
 *   - payment_split (kinds: player|olefoot|community|facilitator, soma 100)
 *   - beneficiary_user_id (atleta real, vinculado a auth.users)
 *
 * Cria 1 row em legacy_players + 1 lote inicial em legacy_player_lots por fase.
 *
 * Auth: header X-Admin-Token. Idempotente via id determinístico legacy-<slug>-<phase>.
 *
 * POST /api/admin/legend-import
 */

/** `apice` é a quarta fase, opcional: a lenda que tem um momento acima das três (Lugano, a Celeste). */
type Phase = 'revelacao' | 'consolidacao' | 'expansao' | 'apice';
type Currency = 'USDT' | 'OLEFOOT';
type Tier = 1 | 2 | 3;

const VALID_PHASES: readonly Phase[] = ['revelacao', 'consolidacao', 'expansao', 'apice'];
export const FASES_DA_LENDA = VALID_PHASES;
/** Os ids de uma lenda, um por um: com `like 'legacy-ana-%'`, mexer na Ana mexeria também na `ana-maria`. */
export const idsDaLenda = (slug: string): string[] => VALID_PHASES.map((f) => `legacy-${slug}-${f}`);

/** Defaults Panini-tier por tier (admin pode override). */
const TIER_DEFAULTS: Record<Tier, { supply: number; priceUsdtCents: number; priceOleUnits: number; phase: Phase }> = {
  1: { supply: 10_000, priceUsdtCents: 100, priceOleUnits: 100_000, phase: 'revelacao' },     // $1 / 100k OLE
  2: { supply: 5_000, priceUsdtCents: 200, priceOleUnits: 250_000, phase: 'consolidacao' },   // $2 / 250k OLE
  3: { supply: 2_500, priceUsdtCents: 500, priceOleUnits: 1_000_000, phase: 'expansao' },     // $5 / 1M OLE
};

interface SplitEntry {
  kind: 'player' | 'olefoot' | 'community' | 'facilitator';
  user_id: string | null;
  label?: string;
  percent: number;
}

interface LegendPhasePayload {
  phase: Phase;
  yearStart?: number;
  yearEnd?: number;
  mainClub?: string;
  narrativeTitle?: string;
  narrative?: string;
  /** Tier 1/2/3 — determina supply/price default. */
  tier?: Tier;
  /** Sigla curta (ex: BR-95). Cross-lenda. */
  collectionCode?: string;
  /** Título legível (ex: Campeão Brasileiro 1995). */
  collectionTitle?: string;
  /** O desenho e os textos da carta numerada (src/album/cartaNumerada.ts). Só com `edicaoFechada`. */
  carta?: Record<string, unknown>;
  /** Override do tier default. */
  currency?: Currency;
  priceUnitCents?: number;
  initialSupply?: number;
  /** Split de pagamento desta fase (kinds: player|olefoot|community|facilitator). */
  paymentSplit?: SplitEntry[];
  /** Atleta real (uuid de auth.users). */
  beneficiaryUserId?: string;
  /**
   * Card DA CASA: sem atleta nem facilitador reais (ex.: Juca, Nando). O banco
   * preenche player+facilitator+beneficiary com a conta da plataforma
   * (olefoot_platform_user_id) e ela coleta 100%. Lenda real NÃO usa isto — fica
   * com split nulo até o admin_link_legend_full. Ver 20260718120000.
   */
  houseOwned?: boolean;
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
    /** Mini-texto de apoio (até 200 chars). Subtítulo emocional do card. */
    tagline?: string;
    attrs: Record<string, number>;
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

interface LegendImportPayload {
  playerName?: string;
  shortName?: string;
  collectionId: string;
  collectionKind?: string;
  sources?: string[];
  inconsistencies?: string[];
  /** Cartas numeradas: o total nunca cresce. Exige preço e quantidade no arquivo e o SQL 20270103_cartas_numeradas. */
  edicaoFechada?: boolean;
  /** Card da casa pra TODAS as fases (atalho — o mesmo que houseOwned em cada). */
  houseOwned?: boolean;
  phases: LegendPhasePayload[];
}

const ATTR_KEYS = [
  'passe', 'marcacao', 'velocidade', 'drible', 'finalizacao',
  'fisico', 'tatico', 'mentalidade', 'confianca', 'fairPlay',
] as const;

const ESPECIALISTAS = ['cabeceio', 'bolaParada', 'penalti'] as const;

function validateAttrs(a: unknown): Record<string, number> | null {
  if (!a || typeof a !== 'object') return null;
  const out: Record<string, number> = {};
  for (const k of ATTR_KEYS) {
    const v = (a as Record<string, unknown>)[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 99) return null;
    out[k] = Math.round(v);
  }
  // Especialistas são opcionais: sem eles o jogo calcula pelo porte e pela técnica (src/entities/specialistAttrs.ts).
  for (const k of ESPECIALISTAS) {
    const v = (a as Record<string, unknown>)[k];
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 99) return null;
    out[k] = Math.round(v);
  }
  return out;
}

function normalizeStrongFoot(v: string | undefined): string | null {
  if (!v) return null;
  const s = v.trim().toLowerCase();
  if (s === 'direito' || s === 'right') return 'right';
  if (s === 'esquerdo' || s === 'left') return 'left';
  if (s === 'ambidestro' || s === 'both' || s === 'ambos') return 'both';
  return null;
}

function inferTierFromPhase(phase: Phase): Tier {
  if (phase === 'revelacao') return 1;
  if (phase === 'consolidacao') return 2;
  return 3;
}

function validateSplit(split: unknown): { ok: true; entries: SplitEntry[] } | { ok: false; reason: string } {
  if (split === undefined || split === null) return { ok: true, entries: [] };
  if (!Array.isArray(split)) return { ok: false, reason: 'paymentSplit must be array' };
  let sum = 0;
  let facilitatorCount = 0;
  const entries: SplitEntry[] = [];
  for (const [i, raw] of split.entries()) {
    if (!raw || typeof raw !== 'object') return { ok: false, reason: `paymentSplit[${i}] must be object` };
    const e = raw as Record<string, unknown>;
    const kind = typeof e.kind === 'string' ? e.kind : '';
    if (!['player', 'olefoot', 'community', 'facilitator'].includes(kind)) {
      return { ok: false, reason: `paymentSplit[${i}].kind invalid: ${kind}` };
    }
    const pct = typeof e.percent === 'number' ? e.percent : Number(e.percent);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      return { ok: false, reason: `paymentSplit[${i}].percent invalid` };
    }
    if (kind === 'facilitator') facilitatorCount++;
    sum += pct;
    entries.push({
      kind: kind as SplitEntry['kind'],
      user_id: typeof e.user_id === 'string' ? e.user_id : null,
      label: typeof e.label === 'string' ? e.label : undefined,
      percent: pct,
    });
  }
  if (facilitatorCount > 5) return { ok: false, reason: `max 5 facilitators (got ${facilitatorCount})` };
  if (Math.abs(sum - 100) > 0.01) return { ok: false, reason: `percent sum must be 100 (got ${sum})` };
  return { ok: true, entries };
}

const TEXTOS_DA_CARTA = ['nome', 'linha', 'letra', 'edicao', 'onde', 'tipo', 'feito', 'estampa'] as const;
const IMAGENS_DA_CARTA = ['retrato', 'pessoa', 'cena'] as const;
const SITE = 'https://game.olefoot.ai';
function validarCarta(v: unknown): string | null {
  if (v === undefined) return null;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return 'carta must be object';
  const c = v as Record<string, unknown>;
  for (const k of TEXTOS_DA_CARTA) if (c[k] !== undefined && (typeof c[k] !== 'string' || (c[k] as string).length > 80)) return `carta.${k} invalid (texto de até 80 letras)`;
  for (const k of IMAGENS_DA_CARTA) if (c[k] !== undefined && (typeof c[k] !== 'string' || !/^(https:\/\/|\/(?!\/))\S+$/.test(c[k] as string))) return `carta.${k} invalid (endereço da imagem)`;
  if (c.edicao !== undefined && !['prata', 'rara', 'ouro', 'celeste'].includes(c.edicao as string)) return 'carta.edicao must be prata|rara|ouro|celeste';
  if (c.marca !== undefined && (!Array.isArray(c.marca) || c.marca.length !== 3 || c.marca.some((k) => ![...ATTR_KEYS, ...ESPECIALISTAS].includes(k)))) return 'carta.marca must be 3 attributes';
  if (c.habilidades !== undefined && (!Array.isArray(c.habilidades) || c.habilidades.length > 7 || c.habilidades.some((h) => typeof h !== 'string' || h.length > 20))) return 'carta.habilidades invalid';
  return null;
}
/** Só os campos conhecidos vão para o banco, que é lido pelo site. */
const limparCarta = (c: Record<string, unknown> = {}) =>
  Object.fromEntries([...TEXTOS_DA_CARTA, ...IMAGENS_DA_CARTA, 'marca', 'habilidades'].filter((k) => c[k] !== undefined).map((k) => [k, c[k]]));

/** A conta já vinculada não se perde quando o arquivo volta sem ela. */
function manterContas(novo: SplitEntry[], antes: unknown): SplitEntry[] {
  const velhas = Array.isArray(antes) ? [...(antes as SplitEntry[])] : [];
  return novo.map((e) => {
    if (e.user_id) return e;
    const i = velhas.findIndex((v) => v.kind === e.kind && v.user_id);
    return i < 0 ? e : { ...e, user_id: velhas.splice(i, 1)[0]!.user_id };
  });
}

function validatePayload(raw: unknown): { ok: true; payload: LegendImportPayload } | { ok: false; reason: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'payload must be object' };
  const p = raw as LegendImportPayload;
  if (typeof p.collectionId !== 'string' || !p.collectionId.trim()) {
    return { ok: false, reason: 'collectionId required' };
  }
  if (!Array.isArray(p.phases) || p.phases.length === 0) {
    return { ok: false, reason: 'phases[] required' };
  }
  if (p.phases.length > 5) return { ok: false, reason: 'too many phases (max 5)' };

  const seen = new Set<string>();
  for (const [i, ph] of p.phases.entries()) {
    if (!ph || typeof ph !== 'object') return { ok: false, reason: `phases[${i}] must be object` };
    if (!VALID_PHASES.includes(ph.phase)) return { ok: false, reason: `phases[${i}].phase invalid` };
    if (seen.has(ph.phase)) return { ok: false, reason: `duplicate phase ${ph.phase}` };
    seen.add(ph.phase);
    if (!ph.entity || typeof ph.entity !== 'object') return { ok: false, reason: `phases[${i}].entity required` };
    if (typeof ph.entity.name !== 'string' || !ph.entity.name.trim()) {
      return { ok: false, reason: `phases[${i}].entity.name required` };
    }
    if (typeof ph.entity.pos !== 'string' || !ph.entity.pos.trim()) {
      return { ok: false, reason: `phases[${i}].entity.pos required` };
    }
    if (!validateAttrs(ph.entity.attrs)) {
      return { ok: false, reason: `phases[${i}].entity.attrs invalid (need 10 keys, 0-99)` };
    }
    if (ph.currency && !['USDT', 'OLEFOOT'].includes(ph.currency)) {
      return { ok: false, reason: `phases[${i}].currency must be USDT|OLEFOOT` };
    }
    if (ph.tier !== undefined && ![1, 2, 3].includes(ph.tier)) {
      return { ok: false, reason: `phases[${i}].tier must be 1|2|3` };
    }
    const sv = validateSplit(ph.paymentSplit);
    if (!sv.ok) return { ok: false, reason: `phases[${i}].${sv.reason}` };
    if (p.edicaoFechada === true) {
      // Promessa a quem compra: nada de valor padrão escondido.
      if (ph.currency !== 'USDT') return { ok: false, reason: `phases[${i}]: carta numerada é em dólar (currency USDT)` };
      if (!Number.isInteger(ph.priceUnitCents) || ph.priceUnitCents! < 1) return { ok: false, reason: `phases[${i}].priceUnitCents required` };
      if (!Number.isInteger(ph.initialSupply) || ph.initialSupply! < 1) return { ok: false, reason: `phases[${i}].initialSupply required` };
      if (sv.entries.length === 0) return { ok: false, reason: `phases[${i}].paymentSplit required` };
      const cv = validarCarta(ph.carta);
      if (cv) return { ok: false, reason: `phases[${i}].${cv}` };
    }
  }
  return { ok: true, payload: p };
}

interface ResolvedPricing {
  tier: Tier;
  currency: Currency;
  priceUnitCents: number;
  initialSupply: number;
}

function resolvePricing(ph: LegendPhasePayload): ResolvedPricing {
  const tier: Tier = ph.tier ?? inferTierFromPhase(ph.phase);
  const currency: Currency = ph.currency ?? 'OLEFOOT';
  const defaults = TIER_DEFAULTS[tier];
  const priceUnitCents = Number.isFinite(ph.priceUnitCents)
    ? Math.max(1, Math.round(ph.priceUnitCents!))
    : currency === 'USDT' ? defaults.priceUsdtCents : defaults.priceOleUnits;
  const initialSupply = Number.isFinite(ph.initialSupply)
    ? Math.max(1, Math.round(ph.initialSupply!))
    : defaults.supply;
  return { tier, currency, priceUnitCents, initialSupply };
}

export function buildLegacyRow(slug: string, payload: LegendImportPayload, ph: LegendPhasePayload, pricing: ResolvedPricing, split: SplitEntry[]) {
  const e = ph.entity;
  // Nome puro como digitado (sem sufixo "— Fase"); os nomes já se diferenciam
  // (ex: Goncalves93/95/98). O export ainda usa stripPhaseLabel p/ saves antigos.
  const displayName = e.name.trim();
  const attrs = validateAttrs(e.attrs)!;

  return {
    id: `legacy-${slug}-${ph.phase}`,
    name: displayName,
    pos: e.pos.trim().toUpperCase(),
    pos_original: e.pos.trim().toUpperCase(),
    attributes: attrs,
    taught_attributes: Array.isArray(e.legacyTaughtAttributes) ? e.legacyTaughtAttributes : [],
    team_booster: e.legacyTeamBooster ?? {},
    // price_bro_cents mantido por backwards-compat (frontend antigo lê dele); espelha price_unit_cents quando OLEFOOT.
    price_bro_cents: pricing.currency === 'OLEFOOT' ? pricing.priceUnitCents : 0,
    price_unit_cents: pricing.priceUnitCents,
    currency: pricing.currency,
    collection_code: ph.collectionCode?.trim() || null,
    collection_title: ph.collectionTitle?.trim() || null,
    tier: pricing.tier,
    listed_on_market: false,
    country: e.country?.trim() || null,
    age: Number.isFinite(e.age) ? Math.round(e.age!) : null,
    strong_foot: normalizeStrongFoot(e.strongFoot),
    creator_label: e.creatorType?.trim() || 'lenda',
    // Base da escada (AI+ < Premium < Raro < Ultra-raro < Épico). Épico é
    // reservado a feito monumental — nunca é default.
    rarity_label: e.rarity?.trim() || 'premium',
    bio: e.bio?.trim() || null,
    tagline: e.tagline?.trim()?.slice(0, 200) || null,
    card_supply: pricing.initialSupply,
    evolution_rate: Number.isFinite(e.evolutionRate) ? e.evolutionRate : 1,
    agent_profile: e.agentProfile ?? null,
    agent_profile_enabled: e.agentProfileEnabled !== false,
    collection_id: payload.collectionId.trim(),
    phase: ph.phase,
    mint_overall: Number.isFinite(e.mintOverall) ? Math.round(e.mintOverall!) : null,
    narrative_title: ph.narrativeTitle?.trim() || null,
    year_start: Number.isFinite(ph.yearStart) ? Math.round(ph.yearStart!) : null,
    year_end: Number.isFinite(ph.yearEnd) ? Math.round(ph.yearEnd!) : null,
    main_club: ph.mainClub?.trim() || null,
    payment_split: split.length > 0 ? split : null,
    beneficiary_user_id: ph.beneficiaryUserId ?? null,
    house_owned: ph.houseOwned === true || payload.houseOwned === true,
    updated_at: new Date().toISOString(),
    // Só nas numeradas: a lenda comum continua importando mesmo num banco sem as colunas novas.
    ...(payload.edicaoFechada === true ? {
      edicao_fechada: true,
      carta: { ...limparCarta(ph.carta), ...(Number.isFinite(e.num) ? { camisa: e.num } : {}) },
      // Mudou o arquivo, o jogador aprova de novo.
      carta_aprovada_em: null,
      ...(typeof ph.carta?.retrato === 'string' ? { portrait_public_url: new URL(ph.carta.retrato, SITE).href } : {}),
    } : {}),
  };
}

function buildInitialLot(playerId: string, pricing: ResolvedPricing) {
  return {
    legacy_player_id: playerId,
    lot_number: 1,
    supply: pricing.initialSupply,
    sold: 0,
    price_unit_cents: pricing.priceUnitCents,
    currency: pricing.currency,
    status: 'open' as const,
  };
}

export const legendImportRoutes = new Hono();

// 🔒 Gate no ROUTER (P0 do raio-x 30/09): montado em /api/admin com caminhos
// relativos, o '*' fica escopado — rota nova neste arquivo nasce protegida.
legendImportRoutes.use('*', async (c, next) => {
  const authErr = await requireAdminToken(c);
  if (authErr) return authErr;
  await next();
});

legendImportRoutes.post('/legend-import', async (c) => {
  const authErr = await requireAdminToken(c);
  if (authErr) return authErr;

  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ error: 'Supabase admin not configured' }, 503);

  let body: { slug?: string; payload?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'invalid JSON body' }, 400);
  }

  const slug = body.slug?.trim();
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return c.json({ error: 'slug required (kebab-case)' }, 400);
  }

  const validation = validatePayload(body.payload);
  if (!validation.ok) {
    return c.json({ error: `payload invalid: ${validation.reason}` }, 400);
  }

  // O que já existe: carta numerada vendida não muda, e a conta vinculada não se perde.
  const numerada = validation.payload.edicaoFechada === true;
  const antes = new Map<string, Record<string, unknown>>();
  {
    const ids = validation.payload.phases.map((ph) => `legacy-${slug}-${ph.phase}`);
    const { data, error } = await sb.from('legacy_players').select('*, legacy_player_lots(sold)').in('id', ids);
    if (error) return c.json({ error: error.message }, 500);
    for (const l of data ?? []) antes.set(String(l.id), l as Record<string, unknown>);
    for (const l of antes.values()) {
      const vendidas = ((l.legacy_player_lots ?? []) as { sold: number }[]).reduce((s, x) => s + (x.sold ?? 0), 0);
      if (l.edicao_fechada === true && !numerada) return c.json({ error: `${l.name} é carta numerada: o arquivo precisa dizer "edicaoFechada": true.` }, 409);
      if (numerada && vendidas > 0) return c.json({ error: `${l.name} já vendeu ${vendidas}: quem comprou, comprou esta carta. Nada foi mudado.` }, 409);
    }
  }

  const cards: Record<string, unknown>[] = [];
  const lots: Record<string, unknown>[] = [];
  for (const ph of validation.payload.phases) {
    const pricing = resolvePricing(ph);
    const sv = validateSplit(ph.paymentSplit);
    const velha = antes.get(`legacy-${slug}-${ph.phase}`);
    const splitEntries = manterContas(sv.ok ? sv.entries : [], velha?.payment_split);
    const row = buildLegacyRow(slug, validation.payload, ph, pricing, splitEntries);
    row.beneficiary_user_id ??= splitEntries.find((e) => e.kind === 'player')?.user_id ?? null;
    cards.push(row);
    lots.push(buildInitialLot(row.id, pricing));
  }

  // 1. Upsert cards
  const { data: insertedCards, error: cardErr } = await sb
    .from('legacy_players')
    .upsert(cards, { onConflict: 'id' })
    .select('id, name, phase, collection_id, collection_code, tier, mint_overall, currency, price_unit_cents, card_supply');

  if (cardErr) {
    console.error('[legend-import] cards upsert error:', cardErr.message);
    return c.json({ error: numerada && /edicao_fechada|carta/.test(cardErr.message) ? 'Falta rodar o SQL 20270103_cartas_numeradas.sql (uma vez só). Nada foi criado.' : cardErr.message }, 500);
  }

  // 2. Inserir lotes iniciais (só se ainda não existir lote 1 — preserva histórico)
  const lotIds: Array<{ legacy_player_id: string; lot_number: number; lot_id: string | null }> = [];
  for (const lot of lots) {
    const { data: existing } = await sb
      .from('legacy_player_lots')
      .select('lot_id')
      .eq('legacy_player_id', lot.legacy_player_id as string)
      .eq('lot_number', 1)
      .maybeSingle();

    if (existing) {
      // Lote 1 já existe — atualiza supply/preço se card foi reconfigurado
      const { error: updErr } = await sb
        .from('legacy_player_lots')
        .update({
          supply: lot.supply,
          price_unit_cents: lot.price_unit_cents,
          currency: lot.currency,
        })
        .eq('lot_id', existing.lot_id);
      if (updErr) {
        console.warn('[legend-import] lot update warning:', updErr.message);
      }
      lotIds.push({ legacy_player_id: lot.legacy_player_id as string, lot_number: 1, lot_id: existing.lot_id });
    } else {
      const { data: created, error: lotErr } = await sb
        .from('legacy_player_lots')
        .insert(lot)
        .select('lot_id, legacy_player_id, lot_number')
        .single();
      if (lotErr) {
        console.error('[legend-import] lot insert error:', lotErr.message);
        return c.json({ error: `lot insert failed: ${lotErr.message}` }, 500);
      }
      lotIds.push({ legacy_player_id: created.legacy_player_id, lot_number: 1, lot_id: created.lot_id });
    }
  }

  return c.json({
    ok: true,
    slug,
    collectionId: validation.payload.collectionId,
    inserted: insertedCards ?? [],
    lots: lotIds,
  });
});

/**
 * POST /api/admin/legend-portrait
 * Upload da imagem do card de uma fase. Salva no bucket `legacy-player-portraits`
 * e atualiza `legacy_players.portrait_storage_path` + `portrait_public_url`.
 *
 * Body (multipart/form-data):
 *   - legacyPlayerId: string (id da row, ex: legacy-marcelo-goncalves-revelacao)
 *   - file: image file (jpeg/png/webp/gif, max 5MB)
 *
 * Response: { ok: true, url: string, path: string }
 */
legendImportRoutes.post('/legend-portrait', async (c) => {
  const authErr = await requireAdminToken(c);
  if (authErr) return authErr;

  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ error: 'Supabase admin not configured' }, 503);

  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: 'multipart/form-data required' }, 400);
  }

  const legacyPlayerId = form.get('legacyPlayerId');
  const file = form.get('file');
  if (typeof legacyPlayerId !== 'string' || !legacyPlayerId.trim()) {
    return c.json({ error: 'legacyPlayerId required' }, 400);
  }
  if (!(file instanceof File)) {
    return c.json({ error: 'file required' }, 400);
  }
  if (file.size > 5 * 1024 * 1024) {
    return c.json({ error: 'file too large (max 5MB)' }, 400);
  }
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(file.type)) {
    return c.json({ error: `unsupported mime type: ${file.type}` }, 400);
  }

  const ext = file.type === 'image/png' ? 'png'
    : file.type === 'image/webp' ? 'webp'
    : file.type === 'image/gif' ? 'gif'
    : 'jpg';
  // Filename determinístico por jogador — re-upload sobrescreve. Cache-bust via updated_at.
  const path = `${legacyPlayerId}.${ext}`;
  const arrayBuffer = await file.arrayBuffer();

  const { error: uploadErr } = await sb.storage
    .from('legacy-player-portraits')
    .upload(path, arrayBuffer, {
      contentType: file.type,
      upsert: true,
      cacheControl: 'public, max-age=3600',
    });

  if (uploadErr) {
    console.error('[legend-portrait] upload error:', uploadErr.message);
    return c.json({ error: uploadErr.message }, 500);
  }

  const { data: pubData } = sb.storage
    .from('legacy-player-portraits')
    .getPublicUrl(path);
  const publicUrl = pubData?.publicUrl ?? null;

  // Atualiza a row (cleanup outras extensões se existirem)
  const { error: updateErr } = await sb
    .from('legacy_players')
    .update({
      portrait_storage_path: path,
      portrait_public_url: publicUrl,
      updated_at: new Date().toISOString(),
    })
    .eq('id', legacyPlayerId);

  if (updateErr) {
    console.error('[legend-portrait] update row error:', updateErr.message);
    return c.json({ error: updateErr.message }, 500);
  }

  // Limpa extensões "concorrentes" (admin trocou de png pra jpg etc)
  const otherExts = ['png', 'jpg', 'webp', 'gif'].filter((e) => e !== ext);
  for (const e of otherExts) {
    await sb.storage.from('legacy-player-portraits').remove([`${legacyPlayerId}.${e}`]).catch(() => undefined);
  }

  return c.json({ ok: true, url: publicUrl, path });
});

/**
 * GET /api/admin/legend-export?slug=<slug>
 * Reconstrói o LegendImportPayload (formato do legend.json) a partir das rows
 * de legacy_players que pertencem à mesma lenda (id LIKE legacy-<slug>-%).
 *
 * Usado pelo wizard admin pra editar lendas já tokenizadas: admin carrega →
 * ajusta no form → re-importa (upsert idempotente). Portraits, lotes ativos
 * e payment_split são incluídos.
 */
legendImportRoutes.get('/legend-export', async (c) => {
  const authErr = await requireAdminToken(c);
  if (authErr) return authErr;

  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ error: 'Supabase admin not configured' }, 503);

  const slug = c.req.query('slug')?.trim();
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return c.json({ error: 'slug required (kebab-case)' }, 400);
  }

  // Busca todas as fases dessa lenda
  const { data: rows, error } = await sb
    .from('legacy_players')
    .select('*')
    .in('id', idsDaLenda(slug));

  if (error) {
    console.error('[legend-export] query error:', error.message);
    return c.json({ error: error.message }, 500);
  }
  if (!rows || rows.length === 0) {
    return c.json({ error: `nenhuma lenda encontrada para slug=${slug}` }, 404);
  }

  // Ordena por tier (fallback: alfabético do phase)
  const sorted = [...rows].sort((a: Record<string, unknown>, b: Record<string, unknown>) => {
    const ta = typeof a.tier === 'number' ? a.tier : 99;
    const tb = typeof b.tier === 'number' ? b.tier : 99;
    return ta - tb;
  });

  // Strip do " — Fase" do display name pra reconstruir nome canônico
  function stripPhaseLabel(displayName: string | null | undefined): string {
    if (!displayName) return '';
    const idx = displayName.lastIndexOf(' — ');
    return idx > 0 ? displayName.slice(0, idx) : displayName;
  }

  const phases: LegendPhasePayload[] = sorted.map((r) => {
    const row = r as Record<string, unknown>;
    const phase = (typeof row.phase === 'string' ? row.phase : 'revelacao') as Phase;
    const attrs = (row.attributes ?? {}) as Record<string, number>;
    return {
      phase,
      yearStart: typeof row.year_start === 'number' ? row.year_start : undefined,
      yearEnd: typeof row.year_end === 'number' ? row.year_end : undefined,
      mainClub: typeof row.main_club === 'string' ? row.main_club : undefined,
      narrativeTitle: typeof row.narrative_title === 'string' ? row.narrative_title : undefined,
      tier: typeof row.tier === 'number' ? (row.tier as 1 | 2 | 3) : undefined,
      collectionCode: typeof row.collection_code === 'string' ? row.collection_code : undefined,
      collectionTitle: typeof row.collection_title === 'string' ? row.collection_title : undefined,
      carta: row.carta ? limparCarta(row.carta as Record<string, unknown>) : undefined,
      currency: (typeof row.currency === 'string' ? row.currency : 'USDT') as 'USDT' | 'OLEFOOT',
      priceUnitCents:
        typeof row.price_unit_cents === 'number' ? row.price_unit_cents : undefined,
      initialSupply: typeof row.card_supply === 'number' ? row.card_supply : undefined,
      paymentSplit: Array.isArray(row.payment_split)
        ? (row.payment_split as LegendPhasePayload['paymentSplit'])
        : undefined,
      beneficiaryUserId:
        typeof row.beneficiary_user_id === 'string' ? row.beneficiary_user_id : undefined,
      entity: {
        name: stripPhaseLabel(typeof row.name === 'string' ? row.name : ''),
        num: typeof (row.carta as { camisa?: unknown } | null)?.camisa === 'number' ? (row.carta as { camisa: number }).camisa : 4,
        pos: typeof row.pos === 'string' ? row.pos : 'ZAG',
        archetype: 'lenda',
        zone: 'def',
        behavior: 'defensivo',
        country: typeof row.country === 'string' ? row.country : undefined,
        strongFoot: typeof row.strong_foot === 'string' ? row.strong_foot : undefined,
        creatorType: typeof row.creator_label === 'string' ? row.creator_label : 'lenda',
        age: typeof row.age === 'number' ? row.age : undefined,
        bio: typeof row.bio === 'string' ? row.bio : undefined,
        tagline: typeof row.tagline === 'string' ? row.tagline : undefined,
        attrs: {
          passe: typeof attrs.passe === 'number' ? attrs.passe : 70,
          marcacao: typeof attrs.marcacao === 'number' ? attrs.marcacao : 70,
          velocidade: typeof attrs.velocidade === 'number' ? attrs.velocidade : 70,
          drible: typeof attrs.drible === 'number' ? attrs.drible : 70,
          finalizacao: typeof attrs.finalizacao === 'number' ? attrs.finalizacao : 70,
          fisico: typeof attrs.fisico === 'number' ? attrs.fisico : 70,
          tatico: typeof attrs.tatico === 'number' ? attrs.tatico : 70,
          mentalidade: typeof attrs.mentalidade === 'number' ? attrs.mentalidade : 70,
          confianca: typeof attrs.confianca === 'number' ? attrs.confianca : 70,
          fairPlay: typeof attrs.fairPlay === 'number' ? attrs.fairPlay : 70,
          ...Object.fromEntries(ESPECIALISTAS.filter((k) => typeof attrs[k] === 'number').map((k) => [k, attrs[k]!])),
        },
        mintOverall: typeof row.mint_overall === 'number' ? row.mint_overall : undefined,
        evolutionRate: typeof row.evolution_rate === 'number' ? row.evolution_rate : 1,
        rarity: typeof row.rarity_label === 'string' ? row.rarity_label : 'premium',
        isLegacy: true,
        legacyTaughtAttributes: Array.isArray(row.taught_attributes)
          ? (row.taught_attributes as string[])
          : [],
        legacyTeamBooster:
          row.team_booster && typeof row.team_booster === 'object'
            ? (row.team_booster as Record<string, number>)
            : {},
        agentProfileEnabled: row.agent_profile_enabled !== false,
        agentProfile: row.agent_profile ?? undefined,
      },
    };
  });

  // collectionId vem do primeiro row (todas fases compartilham)
  const collectionId =
    typeof (sorted[0] as Record<string, unknown>).collection_id === 'string'
      ? ((sorted[0] as Record<string, unknown>).collection_id as string)
      : `mem-${slug}-2026`;

  const payload: LegendImportPayload = {
    collectionId,
    collectionKind: 'memorable',
    ...(sorted.some((r) => (r as Record<string, unknown>).edicao_fechada === true) ? { edicaoFechada: true } : {}),
    phases,
  };

  // Portraits + enquadramento (se houver) pra UI mostrar preview/foco
  const portraits: Record<string, string | null> = {};
  const portraitFocus: Record<string, { x: number; y: number; zoom: number }> = {};
  for (const r of sorted) {
    const row = r as Record<string, unknown>;
    const ph = typeof row.phase === 'string' ? row.phase : null;
    const url = typeof row.portrait_public_url === 'string' ? row.portrait_public_url : null;
    if (ph) {
      portraits[ph] = url;
      portraitFocus[ph] = {
        x: typeof row.portrait_focus_x === 'number' ? row.portrait_focus_x : 0.5,
        y: typeof row.portrait_focus_y === 'number' ? row.portrait_focus_y : 0,
        zoom: typeof row.portrait_zoom === 'number' ? row.portrait_zoom : 1,
      };
    }
  }

  return c.json({ ok: true, slug, payload, portraits, portraitFocus });
});

/**
 * POST /api/admin/legend-save-links { slug, split, beneficiary? }
 *
 * Salva SÓ o vínculo (payment_split + beneficiary_user_id) nos cards que já
 * existem daquela lenda — sem re-tokenizar o resto. É o "SALVAR" do vínculo:
 * depois de vincular jogador/facilitador no split, persiste na hora.
 *
 * beneficiary sai do slot player do split quando não vier explícito (o playervip
 * filtra por beneficiary_user_id — tem que casar com o jogador).
 */
legendImportRoutes.post('/legend-save-links', async (c) => {
  const authErr = await requireAdminToken(c);
  if (authErr) return authErr;

  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ error: 'Supabase admin not configured' }, 503);

  let body: { slug?: string; split?: SplitEntry[]; beneficiary?: string | null };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'invalid JSON body' }, 400);
  }

  const slug = body.slug?.trim();
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return c.json({ error: 'slug required (kebab-case)' }, 400);
  }
  const sv = validateSplit(body.split);
  if (!sv.ok) return c.json({ error: sv.reason }, 400);
  const split = sv.entries;

  const playerUid = split.find((e) => e.kind === 'player' && e.user_id)?.user_id ?? null;
  const beneficiary = (body.beneficiary?.trim() || playerUid) ?? null;

  const { data: rows, error: qErr } = await sb
    .from('legacy_players')
    .select('id')
    .in('id', idsDaLenda(slug));
  if (qErr) return c.json({ error: qErr.message }, 500);
  if (!rows || rows.length === 0) {
    return c.json({ error: `nenhum card pra slug=${slug} (importe primeiro)` }, 404);
  }

  const { error: uErr } = await sb
    .from('legacy_players')
    .update({ payment_split: split, beneficiary_user_id: beneficiary, updated_at: new Date().toISOString() })
    .in('id', idsDaLenda(slug));
  if (uErr) return c.json({ error: uErr.message }, 500);

  return c.json({ ok: true, slug, updated: rows.length, beneficiary });
});

/**
 * POST /api/admin/legacy-player-set-portrait
 * Persiste a URL pública do portrait (já hospedado em Pinata/IPFS via /api/media/pinata/upload)
 * no row de legacy_players. Substitui o upload via Supabase Storage do endpoint
 * /api/admin/legend-portrait, alinhando com o fluxo já validado em AdminGenesisPortraitsPanel.
 *
 * Body JSON: { legacyPlayerId: string, publicUrl: string, storagePath?: string }
 */
legendImportRoutes.post('/legacy-player-set-portrait', async (c) => {
  const authErr = await requireAdminToken(c);
  if (authErr) return authErr;

  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ error: 'Supabase admin not configured' }, 503);

  let body: {
    legacyPlayerId?: unknown;
    publicUrl?: unknown;
    storagePath?: unknown;
    focusX?: unknown;
    focusY?: unknown;
    zoom?: unknown;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'invalid JSON body' }, 400);
  }

  const legacyPlayerId =
    typeof body.legacyPlayerId === 'string' ? body.legacyPlayerId.trim() : '';
  const publicUrl = typeof body.publicUrl === 'string' ? body.publicUrl.trim() : '';
  const storagePath =
    typeof body.storagePath === 'string' ? body.storagePath.trim() : null;

  if (!legacyPlayerId) return c.json({ error: 'legacyPlayerId required' }, 400);
  if (!publicUrl || !/^https?:\/\//i.test(publicUrl)) {
    return c.json({ error: 'publicUrl required (http/https)' }, 400);
  }

  // Enquadramento (ponto focal) — opcional. Clamp foco 0..1, zoom 0.5..3.
  const clampNum = (v: unknown, lo: number, hi: number, dflt: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt;
  const update: Record<string, unknown> = {
    portrait_public_url: publicUrl,
    portrait_storage_path: storagePath,
    updated_at: new Date().toISOString(),
  };
  if (body.focusX !== undefined) update.portrait_focus_x = clampNum(body.focusX, 0, 1, 0.5);
  if (body.focusY !== undefined) update.portrait_focus_y = clampNum(body.focusY, 0, 1, 0);
  if (body.zoom !== undefined) update.portrait_zoom = clampNum(body.zoom, 0.5, 3, 1);

  const { error } = await sb
    .from('legacy_players')
    .update(update)
    .eq('id', legacyPlayerId);

  if (error) {
    console.error('[legacy-player-set-portrait] update error:', error.message);
    return c.json({ error: error.message }, 500);
  }

  return c.json({ ok: true, legacyPlayerId, publicUrl });
});

/**
 * GET /api/admin/find-user?email=...
 * Busca usuário por e-mail (auth.users) — pra UI do wizard escolher facilitadores/beneficiary.
 * Auth admin obrigatório.
 */
legendImportRoutes.get('/find-user', async (c) => {
  const authErr = await requireAdminToken(c);
  if (authErr) return authErr;

  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ error: 'Supabase admin not configured' }, 503);

  const email = c.req.query('email')?.trim();
  if (!email || !email.includes('@')) {
    return c.json({ error: 'email query param required' }, 400);
  }

  // listUsers é paginado e SEM filtro por e-mail na Admin API. O bug antigo
  // (perPage: 50) só via os 50 primeiros usuários — com 190+ contas, qualquer
  // user mais recente aparecia como "não cadastrado". Agora percorremos páginas
  // (1000 por vez) até achar ou esgotar.
  const target = email.toLowerCase();
  const perPage = 1000;
  let match: Awaited<ReturnType<typeof sb.auth.admin.listUsers>>['data']['users'][number] | undefined;
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage });
    if (error) {
      console.error('[find-user] error:', error.message);
      return c.json({ error: error.message }, 500);
    }
    match = data.users.find((u) => u.email?.toLowerCase() === target);
    if (match) break;
    if (data.users.length < perPage) break; // última página
  }
  if (!match) {
    return c.json({ found: false });
  }
  return c.json({
    found: true,
    id: match.id,
    email: match.email,
    created_at: match.created_at,
  });
});

/**
 * POST /api/admin/legend-access-link { email, redirectTo? }
 * Gera UM magic link pra mandar pra lenda (WhatsApp) — ela clica e cai logada
 * direto no /playervip, sem precisar digitar nada. Cria a conta (passwordless)
 * se ainda não existir. NÃO envia e-mail: retorna o link pra o admin copiar.
 * Auth admin obrigatório.
 */
legendImportRoutes.post('/legend-access-link', async (c) => {
  const authErr = await requireAdminToken(c);
  if (authErr) return authErr;

  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ error: 'Supabase admin not configured' }, 503);

  const body = await c.req
    .json<{ email?: string; redirectTo?: string }>()
    .catch(() => ({} as { email?: string; redirectTo?: string }));
  const email = body.email?.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return c.json({ error: 'email obrigatório' }, 400);
  }
  const redirectTo = body.redirectTo?.trim() || 'https://game.olefoot.ai/playervip';

  // Garante a conta (passwordless). Ignora "já existe" — idempotente.
  const created = await sb.auth.admin.createUser({ email, email_confirm: true });
  if (created.error && !/already|registered|exists/i.test(created.error.message)) {
    console.warn('[legend-access-link] createUser:', created.error.message);
  }

  // Gera o magic link SEM enviar e-mail.
  const { data, error } = await sb.auth.admin.generateLink({
    type: 'magiclink',
    email,
    options: { redirectTo },
  });
  if (error) {
    console.error('[legend-access-link] generateLink:', error.message);
    return c.json({ error: error.message }, 500);
  }

  const link = data?.properties?.action_link ?? null;
  if (!link) return c.json({ error: 'link não gerado' }, 500);

  // uid da conta — o admin usa pra gravar no split (kind=player/facilitator).
  // createUser devolve o novo; se já existia, generateLink traz o user.
  const userId = created.data?.user?.id ?? data?.user?.id ?? null;

  return c.json({ ok: true, email, link, redirectTo, userId });
});
