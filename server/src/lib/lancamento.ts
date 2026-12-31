/**
 * ABERTURA DE 2027 — o motor só atende o JOGO para contas liberadas até
 * 3 de janeiro, 10:10 de Brasília. Depois da hora, sai do caminho sozinho.
 *
 * Vale só para pedidos vindos do site do jogo: a carteira (dex.) e o REVELA
 * usam este mesmo servidor e continuam no ar. Webhooks chegam sem Origin.
 * Quem está liberado mora no banco (`lancamento.liberados`), nunca aqui.
 */
import type { MiddlewareHandler } from 'hono';
import { getSupabaseAdmin } from './supabaseAdmin.js';
import { donoDaSessao } from './sessao.js';

export const ABRE_EM_MS = Date.parse('2027-01-03T10:10:00-03:00');

/** game.olefoot.ai e os endereços de prévia do Cloudflare. */
export function eDoJogo(origem: string | undefined): boolean {
  if (!origem) return false;
  return origem === 'https://game.olefoot.ai' || /^https:\/\/([a-z0-9-]+-)?olefoot-game\.[a-z0-9-]+\.workers\.dev$/.test(origem);
}

type Pergunta = (dono: string) => Promise<boolean>;
type Dono = (auth: string | undefined) => Promise<string | null>;

const liberadoNoBanco: Pergunta = async (dono) => {
  const sb = getSupabaseAdmin();
  if (!sb) return false;
  const { data, error } = await sb.rpc('lancamento_liberado', { p_user: dono });
  return !error && data === true;
};

export function portaoDoLancamento(
  agora: () => number = Date.now, dono: Dono = donoDaSessao, liberado: Pergunta = liberadoNoBanco,
): MiddlewareHandler {
  return async (c, next) => {
    if (agora() >= ABRE_EM_MS || c.req.method === 'OPTIONS' || !eDoJogo(c.req.header('origin'))) return next();
    const id = await dono(c.req.header('authorization'));
    if (id && (await liberado(id))) return next();
    return c.json({ error: 'fechado', abre_em: '2027-01-03T10:10:00-03:00' }, 423);
  };
}
