/**
 * CRIAR PARTIDA (14/12, docs/CRIAR-PARTIDA.md) — as rotas da sala do duelo.
 *
 *   POST /api/sala                    { time, provocacao }  → { codigo, chave }     (o dono cria)
 *   GET  /api/sala/:codigo?chave=     → a sala no ponto de vista de quem pede (sem chave: só o convite)
 *   POST /api/sala/:codigo/entrar     { time }              → { chave }             (o convidado entra)
 *   POST /api/sala/:codigo/pronto     { chave }             → os dois prontos = o motor gera o plano do duelo
 *   POST /api/sala/:codigo/escolha    { chave, tipo, minuto, valor }  (o lance do seu time)
 *   POST /api/sala/:codigo/fim        { chave }             → o placar oficial (plano + escolhas)
 *
 * A regra mora em `lib/sala.ts`; aqui é só a porta. O GET a cada ~1,5 s é
 * também a presença (quem some com a bola rolando toma W.O.).
 */
import { Hono } from 'hono';
import type { Context, Next } from 'hono';
import { donoDaSessao } from '../lib/sessao.js';
import { idiomaDoPedido } from '../lib/idioma.js';
import {
  acharSala, criarSala, entrarNaSala, fecharSala, ladoDaChave, limparTime, marcarPronto, registrarEscolha, verPresenca, vistaDaSala,
  PROVOCACOES, type Sala,
} from '../lib/sala.js';
import { resolveScriptPath, runPython } from './matchPlan.js';

export const salaRoutes = new Hono();

/**
 * Limite próprio da sala, por IP + sala: o `rateLimit` do servidor é um balde só por IP pra todas as rotas, e
 * a sala é consultada a cada ~1,5 s pelos dois aparelhos (no teste local, do mesmo IP) — ele cortaria a partida.
 */
const baldes = new Map<string, { n: number; desde: number }>();
function limite(porMinuto: number) {
  return async (c: Context, next: Next) => {
    const ip = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
      ?? ((c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming?.socket?.remoteAddress ?? 'local');
    const k = `${ip}|${c.req.param('codigo') ?? '-'}|${c.req.method}|${porMinuto}`;
    const agora = Date.now();
    const b = baldes.get(k);
    if (!b || agora - b.desde > 60_000) baldes.set(k, { n: 1, desde: agora });
    else if (++b.n > porMinuto) return c.json({ ok: false, error: 'devagar — tente de novo em um minuto' }, 429);
    if (baldes.size > 5000) for (const [kk, v] of baldes) if (agora - v.desde > 60_000) baldes.delete(kk);
    await next();
  };
}

const recusou = (r: unknown): r is { recusa: string } => !!r && typeof r === 'object' && 'recusa' in r;

salaRoutes.get('/api/sala/provocacoes', (c) => c.json({ ok: true, provocacoes: PROVOCACOES }));

salaRoutes.post('/api/sala', limite(10), async (c) => {
  const body = await c.req.json<{ time?: unknown; provocacao?: unknown }>().catch(() => null);
  const time = limparTime(body?.time, 'home');
  if (!time) return c.json({ ok: false, error: 'time inválido (7 a 11 titulares)' }, 400);
  const dono = await donoDaSessao(c.req.header('Authorization')).catch(() => null);
  const sala = criarSala(time, body?.provocacao, dono);
  return c.json({ ok: true, codigo: sala.codigo, chave: sala.casa.chave });
});

function salaDoPedido(codigo: string | undefined): Sala | null {
  return acharSala(codigo ?? "");
}

salaRoutes.get('/api/sala/:codigo', limite(200), (c) => {
  const sala = salaDoPedido(c.req.param('codigo'));
  if (!sala) return c.json({ ok: false, error: 'sala não encontrada' }, 404);
  const lado = ladoDaChave(sala, c.req.query('chave'));
  verPresenca(sala, lado);
  return c.json({ ok: true, sala: vistaDaSala(sala, lado) });
});

salaRoutes.post('/api/sala/:codigo/entrar', limite(10), async (c) => {
  const sala = salaDoPedido(c.req.param('codigo'));
  if (!sala) return c.json({ ok: false, error: 'sala não encontrada' }, 404);
  const body = await c.req.json<{ time?: unknown }>().catch(() => null);
  const time = limparTime(body?.time, 'away');
  if (!time) return c.json({ ok: false, error: 'time inválido (7 a 11 titulares)' }, 400);
  const dono = await donoDaSessao(c.req.header('Authorization')).catch(() => null);
  const r = entrarNaSala(sala, time, dono, Date.now(), process.env.NODE_ENV === 'development');
  if (recusou(r)) return c.json({ ok: false, error: r.recusa }, 409);
  return c.json({ ok: true, chave: r.chave });
});

salaRoutes.post('/api/sala/:codigo/pronto', limite(30), async (c) => {
  const sala = salaDoPedido(c.req.param('codigo'));
  if (!sala) return c.json({ ok: false, error: 'sala não encontrada' }, 404);
  const body = await c.req.json<{ chave?: unknown }>().catch(() => null);
  const lado = ladoDaChave(sala, body?.chave);
  if (!lado) return c.json({ ok: false, error: 'você não está nesta sala' }, 403);
  const lang = idiomaDoPedido(c);
  const r = await marcarPronto(sala, lado, async (pedido) => {
    const raw = await runPython(resolveScriptPath(), JSON.stringify({ ...pedido, lang }), 20_000);
    return JSON.parse(raw) as Record<string, unknown>;
  });
  if (recusou(r)) return c.json({ ok: false, error: r.recusa }, 409);
  return c.json({ ok: true, sala: vistaDaSala(sala, lado) });
});

salaRoutes.post('/api/sala/:codigo/escolha', limite(60), async (c) => {
  const sala = salaDoPedido(c.req.param('codigo'));
  if (!sala) return c.json({ ok: false, error: 'sala não encontrada' }, 404);
  const body = await c.req.json<{ chave?: unknown; tipo?: unknown; minuto?: unknown; valor?: unknown }>().catch(() => null);
  const lado = ladoDaChave(sala, body?.chave);
  if (!lado) return c.json({ ok: false, error: 'você não está nesta sala' }, 403);
  verPresenca(sala, lado);
  const r = registrarEscolha(sala, lado, body?.tipo, body?.minuto, body?.valor);
  if (recusou(r)) return c.json({ ok: false, error: r.recusa }, 409);
  return c.json({ ok: true, escolhas: r.escolhas });
});

salaRoutes.post('/api/sala/:codigo/fim', limite(30), async (c) => {
  const sala = salaDoPedido(c.req.param('codigo'));
  if (!sala) return c.json({ ok: false, error: 'sala não encontrada' }, 404);
  const body = await c.req.json<{ chave?: unknown }>().catch(() => null);
  const lado = ladoDaChave(sala, body?.chave);
  if (!lado) return c.json({ ok: false, error: 'você não está nesta sala' }, 403);
  const r = fecharSala(sala);
  if (recusou(r)) return c.json({ ok: false, error: r.recusa }, 409);
  return c.json({ ok: true, sala: vistaDaSala(sala, lado) });
});
