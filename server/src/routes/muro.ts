/**
 * O MURO PÚBLICO (docs/HISTORIA.md). Privado por padrão: só chega aqui o nome que a pessoa decidiu publicar.
 * Guarda o nome e mais nada (nem conta, nem IP). Quem publicou recebe uma chave, e só ela apaga.
 */
import { createHash, randomBytes } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { adminQuemAge, requireAdminToken } from '../lib/adminAuth.js';
import { filtrarNome } from '../lib/muro.js';
import { rateLimit } from '../lib/rateLimit.js';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';

export type EstadoNoMuro = 'visivel' | 'revisao' | 'mantido';
export interface LinhaDoMuro { id: string; nome: string; chave_hash: string; estado: EstadoNoMuro; denuncias: number; criado_em?: string }
/** O que o muro pede do banco. `null` = banco fora (ou a tabela ainda não existe). */
export interface BancoDoMuro {
  inserir(l: LinhaDoMuro): Promise<void>;
  ler(id: string): Promise<LinhaDoMuro | null>;
  listar(estados: EstadoNoMuro[], limite: number): Promise<LinhaDoMuro[]>;
  mudar(id: string, patch: Partial<LinhaDoMuro>): Promise<void>;
  apagar(id: string): Promise<void>;
  /** Soma 1 no contador do dia (abriu, escreveu, …): é número, não pessoa. */
  contar(o: string): Promise<void>;
  contas(): Promise<{ dia: string; o: string; n: number }[]>;
}

/** Com três denúncias de gente diferente o nome sai do ar até o admin olhar. */
export const DENUNCIAS_QUE_ESCONDEM = 3;
export const NOMES_POR_DIA = 20;
const NA_PAREDE = 60;
const CONTAGENS = new Set(['muro_abriu', 'muro_escreveu', 'muro_mandou', 'muro_publicou', 'segura_abriu', 'segura_jogou', 'segura_fim', 'segura_mandou']);
const hash = (t: string) => createHash('sha256').update(t).digest('hex');

export function bancoSupabase(): BancoDoMuro | null {
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  const t = () => sb.from('muro_nomes');
  const certo = <T>(r: { data: T; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data; };
  return {
    async inserir(l) { certo(await t().insert(l)); },
    async ler(id) { return certo(await t().select('*').eq('id', id).maybeSingle()) as LinhaDoMuro | null; },
    async listar(estados, limite) { return certo(await t().select('*').in('estado', estados).order('criado_em', { ascending: false }).limit(limite)) as LinhaDoMuro[]; },
    async mudar(id, patch) { certo(await t().update(patch).eq('id', id)); },
    async apagar(id) { certo(await t().delete().eq('id', id)); },
    async contar(o) { certo(await sb.rpc('muro_contar', { p_o: o })); },
    async contas() { return certo(await sb.from('muro_contas').select('dia, o, n').order('dia', { ascending: false }).limit(400)) as { dia: string; o: string; n: number }[]; },
  };
}

const quem = (c: Context): string => c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';

export function criarMuroRoutes(banco: () => BancoDoMuro | null = bancoSupabase, admin: (c: Context) => Promise<Response | null> = async (c) => (await requireAdminToken(c)) ?? null): Hono {
  const r = new Hono();
  // Só na memória e por um dia: quantos nomes cada um publicou e quem já denunciou o quê.
  let dia = '';
  const publicou = new Map<string, number>();
  const denunciou = new Set<string>();
  const virarODia = () => { const h = new Date().toISOString().slice(0, 10); if (h !== dia) { dia = h; publicou.clear(); denunciou.clear(); } };

  const com = (fazer: (c: Context, b: BancoDoMuro) => Promise<Response>) => async (c: Context) => {
    const b = banco();
    if (!b) return c.json({ ok: false, error: 'muro fechado' }, 503);
    try { return await fazer(c, b); } catch (e) {
      console.error('[muro]', e instanceof Error ? e.message : e);
      return c.json({ ok: false, error: 'muro fechado' }, 503);
    }
  };
  const nomeId = (c: Context) => (c.req.param('id') ?? '').slice(0, 24);
  const noAr = (l: LinhaDoMuro | null): l is LinhaDoMuro => !!l && l.estado !== 'revisao';

  r.get('/api/muro', rateLimit(60), com(async (c, b) => c.json({ ok: true, nomes: (await b.listar(['visivel', 'mantido'], NA_PAREDE)).map(({ id, nome }) => ({ id, nome })) })));

  r.get('/api/muro/:id', rateLimit(60), com(async (c, b) => {
    const l = await b.ler(nomeId(c));
    return noAr(l) ? c.json({ ok: true, id: l.id, nome: l.nome }) : c.json({ ok: false, error: 'não está no muro' }, 404);
  }));

  r.post('/api/muro/conta', rateLimit(60), com(async (c, b) => {
    const corpo = await c.req.json<{ o?: unknown }>().catch(() => ({ o: undefined }));
    if (typeof corpo?.o !== 'string' || !CONTAGENS.has(corpo.o)) return c.json({ ok: false }, 400);
    await b.contar(corpo.o);
    return c.json({ ok: true });
  }));

  r.post('/api/muro', rateLimit(20), com(async (c, b) => {
    const corpo = await c.req.json<{ nome?: unknown }>().catch(() => ({ nome: undefined }));
    const f = filtrarNome(corpo?.nome);
    if (!f.ok) return c.json({ ok: false, error: 'nome recusado', motivo: f.motivo }, 422);
    virarODia();
    const ip = quem(c), n = publicou.get(ip) ?? 0;
    if (n >= NOMES_POR_DIA) return c.json({ ok: false, error: 'muitos nomes hoje' }, 429);
    const id = randomBytes(9).toString('base64url'), chave = randomBytes(18).toString('base64url');
    await b.inserir({ id, nome: f.nome, chave_hash: hash(chave), estado: 'visivel', denuncias: 0 });
    publicou.set(ip, n + 1);
    return c.json({ ok: true, id, nome: f.nome, chave }, 201);
  }));

  r.post('/api/muro/:id/denunciar', rateLimit(20), com(async (c, b) => {
    virarODia();
    const id = nomeId(c), marca = `${quem(c)}|${id}`;
    const l = await b.ler(id);
    if (l && l.estado === 'visivel' && !denunciou.has(marca)) {
      denunciou.add(marca);
      const denuncias = l.denuncias + 1;
      await b.mudar(id, { denuncias, ...(denuncias >= DENUNCIAS_QUE_ESCONDEM ? { estado: 'revisao' as const } : {}) });
    }
    return c.json({ ok: true });
  }));

  r.delete('/api/muro/:id', rateLimit(20), com(async (c, b) => {
    const corpo = await c.req.json<{ chave?: unknown }>().catch(() => ({ chave: undefined }));
    const l = await b.ler(nomeId(c));
    if (!l) return c.json({ ok: true });
    if (typeof corpo?.chave !== 'string' || hash(corpo.chave) !== l.chave_hash) return c.json({ ok: false, error: 'só quem escreveu apaga' }, 403);
    await b.apagar(l.id);
    return c.json({ ok: true });
  }));

  // ── admin: o que foi denunciado ──
  r.get('/api/admin/muro', com(async (c, b) => {
    const erro = await admin(c);
    if (erro) return erro;
    const [revisao, visiveis, contas] = await Promise.all([b.listar(['revisao'], 200), b.listar(['visivel'], 500), b.contas()]);
    return c.json({ contas, nomes: [...revisao, ...visiveis.filter((l) => l.denuncias > 0)].map(({ chave_hash: _, ...l }) => l) });
  }));
  r.post('/api/admin/muro/:id/:acao', com(async (c, b) => {
    const erro = await admin(c);
    if (erro) return erro;
    const id = nomeId(c), acao = c.req.param('acao');
    if (acao === 'manter') await b.mudar(id, { estado: 'mantido' });
    else if (acao === 'apagar') await b.apagar(id);
    else return c.json({ error: 'ação inválida' }, 400);
    console.log(`[muro] ${acao} ${id} por ${await adminQuemAge(c)}`);
    return c.json({ ok: true });
  }));
  return r;
}

export const muroRoutes = criarMuroRoutes();
