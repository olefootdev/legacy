/**
 * olefoot-server no Cloudflare (substitui o Railway, 02/12/2026).
 *
 * O Worker é só a porta: cada pedido vai pro contêiner que roda o MESMO
 * server/Dockerfile de antes (Node 20 + python3 pro motor de posses).
 * Uma instância só ("producao"); ela dorme depois de SONO sem pedido e acorda
 * no próximo (alguns segundos na 1ª chamada).
 *
 * Variáveis: tudo que for texto no `env` do Worker (vars do wrangler.jsonc +
 * secrets do `wrangler secret put`) vira variável de ambiente do contêiner.
 *
 * Agenda do Telegram: o setInterval de dentro do servidor para quando o
 * contêiner dorme, então os crons do wrangler.jsonc acordam o servidor na
 * hora de cada post e chamam /api/interno/agenda.
 */
import { Container, getContainer } from '@cloudflare/containers';

interface Env {
  SERVIDOR: DurableObjectNamespace<ServidorOlefoot>;
  [chave: string]: unknown;
}

const INSTANCIA = 'producao';
const SONO = '30m';

export class ServidorOlefoot extends Container<Env> {
  defaultPort = 4000;
  sleepAfter = SONO;

  constructor(ctx: DurableObjectState<Env>, env: Env) {
    super(ctx, env);
    const vars: Record<string, string> = {};
    for (const [k, v] of Object.entries(env)) if (typeof v === 'string') vars[k] = v;
    this.envVars = { ...vars, PORT: '4000', NODE_ENV: 'production' };
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // A rota interna só é chamada pelo cron abaixo, nunca de fora.
    if (new URL(request.url).pathname.startsWith('/api/interno/')) {
      return new Response('Not found', { status: 404 });
    }
    return getContainer(env.SERVIDOR, INSTANCIA).fetch(request);
  },

  async scheduled(_evento: ScheduledController, env: Env): Promise<void> {
    const r = await getContainer(env.SERVIDOR, INSTANCIA).fetch(
      new Request('http://servidor/api/interno/agenda', { method: 'POST', headers: { 'x-olefoot-cron': '1' } }),
    );
    console.log('[cron] agenda', r.status, await r.text());
  },
};
