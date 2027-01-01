/**
 * CRIAR CARTAS, para qualquer jogador (docs/CARTAS-NA-SOLANA.md). Montado em /api/admin/cartas; a criação em si é
 * POST /api/admin/legend-import com `edicaoFechada`. Quem decide se pode vender é o banco (gatilho CARTA_INCOMPLETA).
 *   GET  /            os jogadores com carta numerada
 *   GET  /:slug       cada carta e o que falta
 *   POST /:slug/aprovacao { aprovada }   o jogador aprovou por escrito
 *   POST /:slug/venda     { a_venda }    todas ou nenhuma
 *   POST /:slug/fichas    { fichas: { id: https://arweave.net/… } }
 */
import { Hono } from 'hono';
import { requireAdminToken } from '../lib/adminAuth.js';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { fichaPermanente } from '../lib/cartas/midias.js';
import { FASES_DA_LENDA, idsDaLenda } from './legendImport.js';

export const adminCartasRoutes = new Hono();
adminCartasRoutes.use('*', async (c, next) => { const nao = await requireAdminToken(c); if (nao) return nao; await next(); });

export interface SituacaoDaCarta {
  id: string; nome: string; fase: string; unidades: number | null; vendidas: number | null; centavos: number; a_venda: boolean;
  numerada: boolean; falta: string[]; aprovada_em: string | null; ficha: string | null;
}
const banco = () => { const sb = getSupabaseAdmin(); if (!sb) throw new Error('banco não configurado'); return sb; };
const slugDe = (s: string) => (/^[a-z0-9-]+$/.test(s) ? s : null);
async function situacao(slug: string): Promise<SituacaoDaCarta[]> {
  const { data, error } = await banco().rpc('carta_situacao', { p_ids: idsDaLenda(slug) });
  if (error) throw new Error(/carta_situacao/.test(error.message) ? 'Falta rodar o SQL 20270103_cartas_numeradas.sql (uma vez só).' : error.message);
  return ((data ?? []) as SituacaoDaCarta[]).filter((l) => l.numerada);
}
adminCartasRoutes.onError((e, c) => c.json({ error: e.message }, 500));

adminCartasRoutes.get('/', async (c) => {
  const { data, error } = await banco().from('legacy_players').select('id, carta, listed_on_market').eq('edicao_fechada', true);
  if (error) return c.json({ error: /edicao_fechada|carta/.test(error.message) ? 'Falta rodar o SQL 20270103_cartas_numeradas.sql (uma vez só).' : error.message }, 500);
  const por = new Map<string, { slug: string; nome: string; cartas: number; a_venda: number }>();
  for (const l of data as { id: string; carta: { nome?: string } | null; listed_on_market: boolean }[]) {
    const slug = l.id.replace(/^legacy-/, '').replace(new RegExp(`-(${FASES_DA_LENDA.join('|')})$`), '');
    const j = por.get(slug) ?? { slug, nome: l.carta?.nome ?? slug, cartas: 0, a_venda: 0 };
    j.cartas++; if (l.listed_on_market) j.a_venda++;
    por.set(slug, j);
  }
  return c.json({ ok: true, jogadores: [...por.values()].sort((a, b) => a.nome.localeCompare(b.nome)) });
});

adminCartasRoutes.get('/:slug', async (c) => {
  const slug = slugDe(c.req.param('slug'));
  return slug ? c.json({ ok: true, cartas: await situacao(slug) }) : c.json({ error: 'nome inválido' }, 400);
});

/** Muda uma coluna das cartas do jogador e devolve como ficou. */
async function mudar(slug: string, campos: Record<string, unknown>): Promise<SituacaoDaCarta[]> {
  const ids = (await situacao(slug)).map((l) => l.id);
  if (!ids.length) throw new Error('Esse jogador ainda não tem cartas numeradas.');
  // Um comando só: se uma carta for recusada pelo banco, nenhuma muda.
  const { error } = await banco().from('legacy_players').update({ ...campos, updated_at: new Date().toISOString() }).in('id', ids);
  if (error) throw new Error(/CARTA_INCOMPLETA/.test(error.message) ? 'Ainda falta alguma coisa: nenhuma carta foi posta à venda.' : error.message);
  return situacao(slug);
}

adminCartasRoutes.post('/:slug/aprovacao', async (c) => {
  const slug = slugDe(c.req.param('slug')), b = await c.req.json().catch(() => null) as { aprovada?: unknown } | null;
  if (!slug || typeof b?.aprovada !== 'boolean') return c.json({ error: 'pedido inválido' }, 400);
  // Retirar a aprovação também tira da venda: a trava só olha na hora de pôr.
  return c.json({ ok: true, cartas: await mudar(slug, b.aprovada ? { carta_aprovada_em: new Date().toISOString() } : { carta_aprovada_em: null, listed_on_market: false }) });
});

adminCartasRoutes.post('/:slug/venda', async (c) => {
  const slug = slugDe(c.req.param('slug')), b = await c.req.json().catch(() => null) as { a_venda?: unknown } | null;
  if (!slug || typeof b?.a_venda !== 'boolean') return c.json({ error: 'pedido inválido' }, 400);
  return c.json({ ok: true, cartas: await mudar(slug, { listed_on_market: b.a_venda }) });
});

adminCartasRoutes.post('/:slug/fichas', async (c) => {
  const slug = slugDe(c.req.param('slug')), b = await c.req.json().catch(() => null) as { fichas?: Record<string, unknown> } | null;
  if (!slug || !b?.fichas || typeof b.fichas !== 'object') return c.json({ error: 'pedido inválido' }, 400);
  const ids = (await situacao(slug)).map((l) => l.id), pares = Object.entries(b.fichas);
  const ruim = pares.find(([id, uri]) => !ids.includes(id) || !fichaPermanente(uri));
  if (!pares.length || ruim) return c.json({ error: ruim ? `Não serve: ${ruim[0]}. Precisa ser uma carta deste jogador com um endereço https://arweave.net/…` : 'nenhuma ficha' }, 400);
  for (const [id, uri] of pares) {
    const { error } = await banco().from('legacy_players').update({ ficha_uri: uri }).eq('id', id);
    if (error) return c.json({ error: error.message }, 500);
  }
  return c.json({ ok: true, cartas: await situacao(slug) });
});
