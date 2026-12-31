/** Abertura de 2027: hora certa, contagem e porta do servidor (server/src/lib/lancamento.ts). */
import { Hono } from '../server/node_modules/hono/dist/index.js';
import { ABRE_EM_MS, abertaSempre, jaAbriu, quantoFalta } from '../src/lancamento/abertura';
import { ABRE_EM_MS as NO_SERVIDOR, eDoJogo, portaoDoLancamento } from '../server/src/lib/lancamento';

let mal = 0;
const confere = (nome: string, ok: boolean) => { console.log(`  ${ok ? '✅' : '❌'} ${nome}`); if (!ok) mal++; };

confere('abre 03/01/2027 às 13:10 UTC (10:10 em Brasília)', new Date(ABRE_EM_MS).toISOString() === '2027-01-03T13:10:00.000Z');
confere('site e servidor abrem na mesma hora', ABRE_EM_MS === NO_SERVIDOR);
confere('um segundo antes está fechado; na hora, aberto', !jaAbriu(ABRE_EM_MS - 1000) && jaAbriu(ABRE_EM_MS));
const f = quantoFalta(ABRE_EM_MS - ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000);
confere('contagem: 2 dias, 3 h, 4 min, 5 s', f.dias === 2 && f.horas === 3 && f.minutos === 4 && f.segundos === 5);
confere('contagem nunca fica negativa', Object.values(quantoFalta(ABRE_EM_MS + 9e6)).every((n) => n === 0));
confere('só a troca de senha funciona fechada', abertaSempre('/reset-password') && !abertaSempre('/') && !abertaSempre('/register'));
confere('reconhece o site do jogo, e só ele', eDoJogo('https://game.olefoot.ai') && !eDoJogo('https://dex.olefoot.ai') && !eDoJogo('https://game.olefoot.ai.evil.com') && !eDoJogo(undefined));

const pede = async (agora: number, headers: Record<string, string>) => {
  const app = new Hono();
  app.use('/api/*', portaoDoLancamento(() => agora, async (a) => a?.slice(7) ?? null, async (id) => id === 'dono'));
  app.get('/api/x', (c) => c.text('ok'));
  return (await app.request('/api/x', { headers })).status;
};
const jogo = { origin: 'https://game.olefoot.ai' };
const antes = ABRE_EM_MS - 1;
confere('servidor: conta liberada entra', (await pede(antes, { ...jogo, authorization: 'Bearer dono' })) === 200);
confere('servidor: outra conta fica fora', (await pede(antes, { ...jogo, authorization: 'Bearer outro' })) === 423);
confere('servidor: sem sessão fica fora', (await pede(antes, jogo)) === 423);
confere('servidor: carteira e webhooks seguem', (await pede(antes, { origin: 'https://dex.olefoot.ai' })) === 200 && (await pede(antes, {})) === 200);
confere('servidor: na hora, todo mundo entra', (await pede(ABRE_EM_MS, jogo)) === 200);
console.log(mal ? `\n❌ ${mal} falha(s)` : '\n✅ abertura: tudo certo');
process.exit(mal ? 1 : 0);
