/**
 * CARTAS NUMERADAS do jogador (docs/CARTAS-NA-SOLANA.md).
 *   GET  /api/cartas/minhas  as que ele comprou, com o número
 *   POST /api/cartas/levar   { carta } → emite na Solana, na carteira vinculada. Quem paga a taxa é a Olefoot.
 */
import { Hono } from 'hono';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { rateLimit } from '../lib/rateLimit.js';
import { uriDaFicha } from '../lib/cartas/midias.js';
import { conferirRede, emissorDoAmbiente, emitirCarta } from '../lib/cartas/naRede.js';

export const cartasRoutes = new Hono();

async function quem(authHeader: string | undefined): Promise<string | null> {
  const sb = getSupabaseAdmin();
  if (!sb || !authHeader?.startsWith('Bearer ')) return null;
  const { data, error } = await sb.auth.getUser(authHeader.slice(7));
  return error || !data.user ? null : data.user.id;
}

/** Chave posta E as fichas dessas cartas já no lugar definitivo. */
const ligado = (cartas: { id: string; ficha: string | null }[]) => {
  const rede = process.env.SOLANA_CARTAS_REDE?.trim();
  return !!process.env.SOLANA_CARTAS_CHAVE?.trim() && (rede === 'devnet' || rede === 'mainnet-beta') && cartas.every((c) => uriDaFicha(rede, c.id, c.ficha));
};

cartasRoutes.get('/api/cartas/minhas', rateLimit(60), async (c) => {
  const uid = await quem(c.req.header('authorization'));
  const sb = getSupabaseAdmin();
  if (!uid || !sb) return c.json({ ok: false, error: 'Entre na sua conta.' }, 401);
  const { data, error } = await sb.from('cartas_numeradas')
    .select('legacy_player_id, numero, situacao, rede, endereco, legacy_players(name, portrait_public_url, ficha_uri, legacy_player_lots(lot_number, supply))')
    .eq('user_id', uid).neq('situacao', 'devolvida').order('vendida_em');
  if (error) return c.json({ ok: true, ligado: false, cartas: [] }); // SQL ainda não colado
  type Linha = {
    legacy_player_id: string; numero: number; situacao: string; rede: string | null; endereco: string | null;
    legacy_players: { name: string; portrait_public_url: string | null; ficha_uri: string | null; legacy_player_lots: { lot_number: number; supply: number }[] } | null;
  };
  return c.json({
    ok: true, ligado: ligado((data as unknown as Linha[]).map((l) => ({ id: l.legacy_player_id, ficha: l.legacy_players?.ficha_uri ?? null }))),
    cartas: (data as unknown as Linha[]).map((l) => ({
      carta: l.legacy_player_id, numero: l.numero, situacao: l.situacao, rede: l.rede, endereco: l.endereco,
      nome: l.legacy_players?.name ?? '', retrato: l.legacy_players?.portrait_public_url ?? null,
      total: l.legacy_players?.legacy_player_lots.find((x) => x.lot_number === 1)?.supply ?? null,
    })),
  });
});

cartasRoutes.post('/api/cartas/levar', rateLimit(5), async (c) => {
  const uid = await quem(c.req.header('authorization'));
  const sb = getSupabaseAdmin();
  if (!uid || !sb) return c.json({ ok: false, error: 'Entre na sua conta.' }, 401);
  const body = await c.req.json().catch(() => null) as { carta?: unknown } | null;
  if (typeof body?.carta !== 'string') return c.json({ ok: false, error: 'carta obrigatória' }, 400);

  const emissor = emissorDoAmbiente();
  const { data: ficha } = await sb.from('legacy_players').select('name, ficha_uri').eq('id', body.carta).maybeSingle();
  // Antes de reservar a emissão: sem ficha permanente ela falharia no meio.
  if (!emissor || !uriDaFicha(emissor.rede, body.carta, ficha?.ficha_uri)) return c.json({ ok: false, error: 'Ainda não abriu. Sua carta e seu número estão guardados.' }, 503);

  const ini = await sb.rpc('carta_emitir_iniciar', { p_user: uid, p_carta: body.carta, p_rede: emissor.rede });
  const r = (Array.isArray(ini.data) ? ini.data[0] : ini.data) as
    { ok: boolean; motivo: string | null; numero: number; total: number; carteira: string; situacao: string } | null;
  if (ini.error || !r) {
    console.error('[cartas] iniciar falhou:', ini.error?.message);
    return c.json({ ok: false, error: 'Não consegui agora. Tente de novo.' }, 500);
  }
  if (!r.ok) {
    return c.json({
      ok: false, motivo: r.motivo,
      error: r.motivo === 'sem_carteira' ? 'Vincule sua carteira Solana primeiro.'
        : r.motivo === 'nao_tem' ? 'Essa carta não é sua.' : 'Não consegui agora. Fale com o suporte.',
    }, 409);
  }

  try {
    await conferirRede(emissor);
    const na = await emitirCarta(emissor, { carta: body.carta, nome: String(ficha?.name ?? '').trim(), total: r.total, ficha: ficha?.ficha_uri }, r.numero, r.carteira);
    const fim = await sb.rpc('carta_emitir_concluir', {
      p_carta: body.carta, p_numero: r.numero, p_endereco: na.endereco, p_assinatura: na.assinatura,
    });
    if (fim.error) throw new Error(fim.error.message);
    return c.json({ ok: true, numero: r.numero, total: r.total, endereco: na.endereco, rede: emissor.rede });
  } catch (e) {
    // Fica "emitindo": tocar de novo acha a carta já criada ou cria, nunca cria duas.
    console.error('[cartas] emissão falhou:', body.carta, r.numero, e instanceof Error ? e.message : e);
    return c.json({ ok: false, error: 'A Solana não respondeu. Sua carta está guardada: toque de novo em um minuto.' }, 502);
  }
});
