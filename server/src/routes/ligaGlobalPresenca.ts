/**
 * LIGA GLOBAL — PRESENÇA (fase 3 do Olefoot engajado; regras em lib/ligaGlobalPresenca.ts).
 *
 *   POST /api/liga-global/presenca — o app abriu: marca presença do dia (Brasília)
 *        e devolve o estado do time (jogando / pausado, quanto perde à meia-noite).
 *
 * A vitória que reativa vem do relato da partida com custódia válida
 * (routes/playerProfiles.ts chama `marcarPresenca(..., venceu)`), nunca do aparelho.
 * A cobrança da ausência e a pausa acontecem na virada do dia, no global-league-tick.
 */
import { Hono } from 'hono';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { donoDaSessao } from '../lib/sessao.js';
import { rateLimit } from '../lib/rateLimit.js';
import { diaBrasilia, perdeNaVirada, registrarPresenca } from '../lib/ligaGlobalPresenca.js';

export const ligaGlobalPresencaRoutes = new Hono();

export interface EstadoDaPresenca {
  noTime: boolean;
  pausado: boolean;
  pausadoDesde: string | null;
  perdeSeNaoEntrar: number;
  perdidosPorAusencia: number;
  reativou: boolean;
}

/**
 * Marca a presença de hoje no time do manager (manager_id = e-mail, ou o id em
 * saves antigos). `venceu`: vitória com custódia válida — reativa o time pausado.
 * Nunca lança: presença é best-effort e não pode derrubar o relato da partida.
 */
export async function marcarPresenca(sb: SupabaseClient, userId: string, venceu: boolean): Promise<EstadoDaPresenca> {
  const vazio: EstadoDaPresenca = { noTime: false, pausado: false, pausadoDesde: null, perdeSeNaoEntrar: 0, perdidosPorAusencia: 0, reativou: false };
  try {
    const { data: u } = await sb.auth.admin.getUserById(userId);
    const chaves = [u?.user?.email, userId].filter((x): x is string => !!x);
    const { data: time, error } = await sb.from('global_league_teams')
      .select('id, presenca_dia, pausado_desde, perdidos_por_ausencia').in('manager_id', chaves).limit(1).maybeSingle();
    if (error || !time || !time.presenca_dia) return vazio;
    const hoje = diaBrasilia(Date.now());
    const novo = registrarPresenca({ presenca_dia: String(time.presenca_dia), pausado_desde: (time.pausado_desde as string | null) ?? null }, hoje, venceu);
    if (novo.presenca_dia !== time.presenca_dia || novo.pausado_desde !== time.pausado_desde) {
      await sb.from('global_league_teams').update(novo).eq('id', time.id);
    }
    return {
      noTime: true,
      pausado: !!novo.pausado_desde,
      pausadoDesde: novo.pausado_desde,
      perdeSeNaoEntrar: perdeNaVirada(novo, hoje),
      perdidosPorAusencia: Number(time.perdidos_por_ausencia ?? 0),
      reativou: !!time.pausado_desde && !novo.pausado_desde,
    };
  } catch {
    return vazio;
  }
}

ligaGlobalPresencaRoutes.post('/api/liga-global/presenca', rateLimit(20), async (c) => {
  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ ok: false }, 503);
  const eu = await donoDaSessao(c.req.header('Authorization'));
  if (!eu) return c.json({ ok: false, erro: 'sessão inválida' }, 401);
  return c.json({ ok: true, ...(await marcarPresenca(sb, eu, false)) });
});
