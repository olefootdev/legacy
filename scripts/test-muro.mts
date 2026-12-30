/** O Muro + desafio por link — npm run test:muro (precisa de `npm install` em server/, por causa do hono) */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { Hono } from '../server/node_modules/hono/dist/index.js';
import { filtrarNome } from '../server/src/lib/muro';
import { criarMuroRoutes, NOMES_POR_DIA, type BancoDoMuro, type LinhaDoMuro } from '../server/src/routes/muro';
import { escolhaAutomatica } from '../server/src/lib/partida/placar';
import { classesDaPartida } from '../server/src/lib/smartProfile/classesDaPartida';
import { hidratarHistoria, juntarHistoria } from '../src/historia/historia';
import { FIM, INICIO, PARADAS, escolhasVazias, eventosAte, lerTrecho, pedido, segurou, sementeDe, situacao, type Jeito, type Trecho } from '../src/historia/segura';
import { SEMENTES } from '../src/historia/seguraSementes';
import { corpoDoMotor } from '../src/match/quickPlanClient';
import { isReservedInviteSegment } from '../src/wallet/referralCode';
import { comPreview, paginasDeLink } from './preview-dos-links';

let ok = 0, ruim = 0;
const check = (n: string, c: boolean, x?: unknown) => { if (c) { ok++; console.log(`  ✓ ${n}`); } else { ruim++; console.log(`  ✗ ${n}`, x ?? ''); } };

console.log('\n══ filtro do nome público');
const entra = ['Nelson', 'Seu Nelson', 'Vó Lurdes', 'Tia Rê', 'Zé do Gol', 'Dona Conceição', 'Tio Beto', 'Mãe', 'Cuca', 'Paula', 'Paulo', 'Rolando', 'Picasso', 'Curió', 'Tonhão', 'Anna', 'João', 'Grandpa Joe', "D'Ávila", 'Viviane', 'Putin', 'Ana-Lia', 'Analu', 'Custódio', 'Assis', 'Mustafá', 'Cícero', 'Dedé da Vila', 'Seu Costa'];
const barrados = entra.filter((n) => !filtrarNome(n).ok);
check(`${entra.length} nomes e apelidos de verdade entram`, !barrados.length, barrados);
const recusa: [string, string][] = [['', 'vazio'], ['   ', 'vazio'], ['João Silva', 'sobrenome'], ['Zé da Silva', 'sobrenome'], ['Ana-Souza', 'sobrenome'], ['Seu Nelson Costa', 'sobrenome'], ['Maria Clara Lopes', 'sobrenome'], ['11 98888-7777', 'simbolo'], ['joao.com', 'simbolo'], ['@fulano', 'simbolo'], ['Аnа', 'simbolo'], ['Nelson<b>', 'simbolo'], ['😀', 'simbolo'], ['caralho', 'palavra'], ['c4r4lh0', 'palavra'], ['CARAAALHO', 'palavra'], ['c a r a l h o', 'palavra'], ['c.u', 'palavra'], ['Tio Cu', 'palavra'], ['p u t a', 'palavra'], ['Macaco', 'palavra'], ['macac0', 'palavra'], ['Hitler', 'palavra'], ['h1tl3r', 'palavra'], ['v14do', 'palavra'], ['viaaado', 'palavra'], ['Seu Bosta', 'palavra'], ['fuuuck', 'palavra'], ['n4z1', 'palavra']];
const passou = recusa.filter(([n]) => filtrarNome(n).ok);
check(`${recusa.length} que não podem são recusados`, !passou.length, passou);
const outroMotivo = recusa.filter(([n, m]) => { const f = filtrarNome(n); return !f.ok && f.motivo !== m; }).map(([n]) => [n, filtrarNome(n)]);
check('cada um pelo motivo certo', !outroMotivo.length, JSON.stringify(outroMotivo));
check('19 letras não entra; não texto não derruba', !filtrarNome('a'.repeat(19)).ok && !filtrarNome(null).ok && !filtrarNome({}).ok);

console.log('\n══ servidor');
const tab = new Map<string, LinhaDoMuro>(); const contas: Record<string, number> = {};
const banco: BancoDoMuro = {
  async inserir(l) { tab.set(l.id, { ...l }); }, async ler(id) { return tab.get(id) ?? null; },
  async listar(e, n) { return [...tab.values()].filter((l) => e.includes(l.estado)).reverse().slice(0, n); },
  async mudar(id, p) { tab.set(id, { ...tab.get(id)!, ...p }); }, async apagar(id) { tab.delete(id); },
  async contar(o) { contas[o] = (contas[o] ?? 0) + 1; }, async contas() { return Object.entries(contas).map(([o, n]) => ({ dia: 'x', o, n })); },
};
let souAdmin = false;
const app = new Hono(); app.route('/', criarMuroRoutes(() => banco, async (c) => (souAdmin ? null : c.json({ error: 'não' }, 401))) as never);
const ir = async (m: string, c: string, corpo?: unknown, ip = '1.1.1.1') => { const r = await app.request(c, { method: m, headers: { 'x-forwarded-for': ip, 'Content-Type': 'application/json' }, ...(corpo !== undefined ? { body: JSON.stringify(corpo) } : {}) }); return { s: r.status, j: await r.json() as any }; };
const p1 = await ir('POST', '/api/muro', { nome: ' Seu  Nelson ' });
check('publicar devolve id e chave', p1.s === 201 && !!p1.j.id && !!p1.j.chave && p1.j.nome === 'Seu Nelson');
check('o banco guarda só o nome e o hash da chave', Object.keys(tab.get(p1.j.id)!).sort().join() === 'chave_hash,denuncias,estado,id,nome' && !JSON.stringify([...tab.values()]).includes(p1.j.chave));
check('a lista não entrega chave nem hash', JSON.stringify((await ir('GET', '/api/muro')).j) === JSON.stringify({ ok: true, nomes: [{ id: p1.j.id, nome: 'Seu Nelson' }] }));
check('o servidor recusa mesmo que o aparelho deixe passar', (await ir('POST', '/api/muro', { nome: 'João Silva' })).s === 422 && (await ir('POST', '/api/muro', 'x')).s === 422 && tab.size === 1);
for (let i = 0; i < 5; i++) await ir('POST', `/api/muro/${p1.j.id}/denunciar`, {}, '2.2.2.2');
check('a mesma pessoa denunciando 5 vezes conta uma', tab.get(p1.j.id)!.denuncias === 1);
await ir('POST', `/api/muro/${p1.j.id}/denunciar`, {}, '3.3.3.3'); await ir('POST', `/api/muro/${p1.j.id}/denunciar`, {}, '4.4.4.4');
check('três pessoas: sai do ar até alguém olhar', tab.get(p1.j.id)!.estado === 'revisao' && (await ir('GET', '/api/muro')).j.nomes.length === 0 && (await ir('GET', `/api/muro/${p1.j.id}`)).s === 404);
check('sem ser admin não vê nem decide', (await ir('GET', '/api/admin/muro')).s === 401 && (await ir('POST', `/api/admin/muro/${p1.j.id}/manter`, {})).s === 401);
souAdmin = true;
const fila = (await ir('GET', '/api/admin/muro')).j;
check('o admin vê a fila, sem o hash', fila.nomes.length === 1 && !('chave_hash' in fila.nomes[0]));
await ir('POST', `/api/admin/muro/${p1.j.id}/manter`, {});
for (const ip of ['5.5.5.5', '6.6.6.6', '7.7.7.7', '8.8.8.8']) await ir('POST', `/api/muro/${p1.j.id}/denunciar`, {}, ip);
check('mantido pelo admin não cai de novo por denúncia', (await ir('GET', '/api/muro')).j.nomes.length === 1);
check('chave errada não apaga', (await ir('DELETE', `/api/muro/${p1.j.id}`, { chave: 'x' })).s === 403 && tab.size === 1);
check('a chave certa apaga de verdade', (await ir('DELETE', `/api/muro/${p1.j.id}`, { chave: p1.j.chave })).s === 200 && tab.size === 0);
await ir('POST', '/api/muro/conta', { o: 'muro_abriu' });
check('contador só aceita o que conhece', contas.muro_abriu === 1 && (await ir('POST', '/api/muro/conta', { o: 'x' })).s === 400);
let ultimo = 0; for (let i = 0; i <= NOMES_POR_DIA; i++) ultimo = (await ir('POST', '/api/muro', { nome: 'Beto' }, '9.9.9.9')).s;
check('ninguém enche o muro sozinho', ultimo === 429 && tab.size <= NOMES_POR_DIA);
const fechado = new Hono(); fechado.route('/', criarMuroRoutes(() => null) as never);
check('sem banco: 503, sem quebrar', (await fechado.request('/api/muro', { headers: { 'x-forwarded-for': '1.2.3.4' } })).status === 503);

console.log('\n══ link no WhatsApp');
const html = readFileSync('index.html', 'utf8'); const pg = paginasDeLink();
const p14 = comPreview(html, pg.find((p) => p.arquivo === 'segura/14')!);
check('título e imagem do link de 14 minutos', p14.includes('property="og:title" content="Eu segurei 14 minutos. E você?"') && p14.includes('property="og:image" content="https://game.olefoot.ai/og/segura-14.jpg"') && p14.includes('<title>Eu segurei 14 minutos. E você?</title>'));
check('1 minuto no singular', comPreview(html, pg.find((p) => p.arquivo === 'segura/1')!).includes('1 minuto. E'));
check('toda página tem imagem com menos de 300 KB', pg.length === 23 && pg.every((p) => existsSync(`public/og/${p.imagem}.jpg`) && readFileSync(`public/og/${p.imagem}.jpg`).length < 300_000));
check('/muro e /segura não viram código de convite', isReservedInviteSegment('muro') && isReservedInviteSegment('segura'));

console.log('\n══ Segura a bronca');
const rodar = (ps: ReturnType<typeof pedido>[]) => JSON.parse(execFileSync('python3', ['server/smartfield/lote.py'], { input: JSON.stringify(ps.map((p) => ({ ...JSON.parse(JSON.stringify(corpoDoMotor(p))), classes: classesDaPartida([p.homeLineup, p.awayLineup, []]) }))), maxBuffer: 1e9 }).toString());
const n = SEMENTES.length;
// Cada partida 4 vezes: fechando tudo (duas vezes, para conferir que é igual), segurando a bola e no contra-ataque.
const VOLTAS: Jeito[] = ['defend', 'defend', 'possession', 'counter'];
let c = VOLTAS.flatMap((jeito) => SEMENTES.map((semente) => ({ semente, jeito, jeitos: [] as Jeito[], trechos: [] as Trecho[] })));
for (const de of PARADAS) {
  c = c.map((x) => ({ ...x, jeitos: [...x.jeitos, x.jeito] }));
  const r = rodar(c.map((x) => pedido(x.semente, x.trechos, x.jeitos, escolhasVazias())));
  c = c.map((x, i) => ({ ...x, trechos: [...x.trechos, lerTrecho(de, r[i])] }));
}
const min = (x: typeof c[number], e = escolhasVazias()) => segurou(situacao(x.trechos, e, 90).caiu);
check('mesma partida e mesmas decisões = mesmo resultado', c.slice(0, n).every((x, i) => JSON.stringify(x.trechos) === JSON.stringify(c[n + i]!.trechos)));
check('o jogo começa aos 70 e não passa dos 90', c.every((x) => eventosAte(x.trechos).every((e) => e.minute >= INICIO && e.minute <= FIM)));
const difere = SEMENTES.filter((s) => new Set(c.filter((x) => x.semente === s).map((x) => min(x))).size > 1).length;
check(`o jeito de jogar muda o fim (${difere} de ${n} partidas só trocando o estilo)`, difere >= n * 0.4);
const taxa = c.filter((x) => min(x) === 20).length / c.length;
check(`difícil, mas dá: ${Math.round(taxa * 100)}% seguram até o fim`, taxa > 0.25 && taxa < 0.7);
const muda = c.flatMap((x) => eventosAte(x.trechos)).filter((e) => e.kind === 'goal_away' && e.decisivo && new Set(Object.values(e.decisivo.opcoes)).size > 1).length;
check(`o lance na área também decide (${muda} lances em que a opção muda o gol)`, muda > 5);
check('número de partida estranho no link não quebra', !!sementeDe(-3) && !!sementeDe(9999) && !!sementeDe(NaN));
check('segurou: 20 no fim, 0 se cair na hora', segurou(null) === 20 && segurou(70) === 0 && segurou(84) === 14);
check('recorde vai para o save e o maior vence', hidratarHistoria({ segura: 14 })!.segura === 14 && hidratarHistoria({ segura: 99 })!.segura === 20 && hidratarHistoria({ segura: 'x' })!.segura === undefined && juntarHistoria(hidratarHistoria({ segura: 3 }), hidratarHistoria({ segura: 9 }))!.segura === 9);

console.log(`\n${ok} ok, ${ruim} com problema\n`);
process.exit(ruim ? 1 : 0);
