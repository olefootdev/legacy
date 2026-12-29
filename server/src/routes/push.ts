/**
 * AVISOS NO CELULAR (Web Push) — Fase 1 do plano "Olefoot engajado".
 *
 *   GET  /api/push/chave      — a chave pública VAPID (503 se o servidor não tem as chaves)
 *   POST /api/push/inscrever  — guarda a inscrição deste aparelho (sessão do manager)
 *   POST /api/push/sair       — apaga a inscrição deste aparelho
 *   POST /api/interno/avisos  — manda os avisos da hora (lib/avisos.ts); só com o segredo
 *                               OLEFOOT_CRON_SEGREDO (o workflow agendado do GitHub chama)
 *
 * Variáveis do servidor: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, OLEFOOT_CRON_SEGREDO.
 * Sem elas a rota responde 503 e o celular esconde o botão.
 */
import { Hono } from 'hono';
import webpush from 'web-push';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { donoDaSessao } from '../lib/sessao.js';
import { rateLimit } from '../lib/rateLimit.js';
import { diaBRT, inicioDoDiaBRT } from '../lib/legacyLeague.js';
import { avisosDaHora, chaveDoAviso, destinatarios, textoDoAviso } from '../lib/avisos.js';

export const pushRoutes = new Hono();
export const pushInternoRoutes = new Hono();

function vapid(): { publica: string; privada: string } | null {
  const publica = process.env.VAPID_PUBLIC_KEY?.trim();
  const privada = process.env.VAPID_PRIVATE_KEY?.trim();
  return publica && privada ? { publica, privada } : null;
}

pushRoutes.get('/api/push/chave', (c) => {
  const v = vapid();
  return v ? c.json({ ok: true, chave: v.publica }) : c.json({ ok: false }, 503);
});

pushRoutes.post('/api/push/inscrever', rateLimit(10), async (c) => {
  const sb = getSupabaseAdmin();
  if (!sb || !vapid()) return c.json({ ok: false }, 503);
  const eu = await donoDaSessao(c.req.header('Authorization'));
  if (!eu) return c.json({ ok: false, erro: 'sessão inválida' }, 401);
  const corpo = (await c.req.json().catch(() => null)) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | null;
  const endpoint = corpo?.endpoint;
  if (!endpoint || !/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !corpo?.keys?.p256dh || !corpo.keys.auth) {
    return c.json({ ok: false, erro: 'inscrição inválida' }, 400);
  }
  const { error } = await sb.from('push_inscricoes').upsert({ endpoint, user_id: eu, p256dh: corpo.keys.p256dh, auth: corpo.keys.auth }, { onConflict: 'endpoint' });
  return error ? c.json({ ok: false, erro: 'não deu pra guardar' }, 503) : c.json({ ok: true });
});

pushRoutes.post('/api/push/sair', rateLimit(10), async (c) => {
  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ ok: false }, 503);
  const eu = await donoDaSessao(c.req.header('Authorization'));
  if (!eu) return c.json({ ok: false }, 401);
  const corpo = (await c.req.json().catch(() => null)) as { endpoint?: string } | null;
  if (corpo?.endpoint) await sb.from('push_inscricoes').delete().eq('endpoint', corpo.endpoint).eq('user_id', eu);
  return c.json({ ok: true });
});

pushInternoRoutes.post('/api/interno/avisos', async (c) => {
  const segredo = process.env.OLEFOOT_CRON_SEGREDO?.trim();
  if (!segredo || c.req.header('x-olefoot-segredo') !== segredo) return c.json({ error: 'Forbidden' }, 403);
  const sb = getSupabaseAdmin();
  const v = vapid();
  if (!sb || !v) return c.json({ ok: false, erro: 'sem chaves' }, 503);
  webpush.setVapidDetails('https://game.olefoot.ai', v.publica, v.privada);

  const agora = Date.now();
  const tipos = avisosDaHora(agora);
  if (!tipos.length) return c.json({ ok: true, enviados: 0, motivo: 'fora da janela' });
  const { data: inscritos } = await sb.from('push_inscricoes').select('endpoint, user_id, p256dh, auth, enviados').limit(20000);
  const lista = (inscritos ?? []) as { endpoint: string; user_id: string; p256dh: string; auth: string; enviados: string[] }[];
  const { data: hoje } = await sb.from('legacy_league_partidas').select('dono').eq('status', 'valida')
    .gte('criado_em', new Date(inicioDoDiaBRT(diaBRT(agora))).toISOString()).limit(50000);
  const jogaram = new Set((hoje ?? []).map((p) => p.dono as string));

  let enviados = 0;
  for (const tipo of tipos) {
    const chave = chaveDoAviso(tipo, agora);
    const aviso = textoDoAviso(tipo);
    const alvo = new Set(destinatarios(tipo, lista, jogaram, chave));
    for (const i of lista) {
      if (!alvo.has(i.endpoint)) continue;
      try {
        await webpush.sendNotification({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } }, JSON.stringify(aviso), { TTL: 3600 });
        enviados++;
        await sb.from('push_inscricoes').update({ enviados: [...i.enviados.slice(-20), chave] }).eq('endpoint', i.endpoint);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // 404/410 = o aparelho cancelou a inscrição: sai da lista.
        if (status === 404 || status === 410) await sb.from('push_inscricoes').delete().eq('endpoint', i.endpoint);
        else console.warn('[avisos] falhou:', status ?? (e instanceof Error ? e.message : e));
      }
    }
  }
  return c.json({ ok: true, enviados, tipos });
});
