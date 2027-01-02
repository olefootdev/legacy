/**
 * CRIAR CARTAS de qualquer jogador (docs/CARTAS-NA-SOLANA.md): o caminho do painel, com as rotas reais do servidor e o
 * SQL real num banco descartável. `npm run test:criar-cartas`
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

Object.defineProperty(globalThis, 'navigator', { value: { language: 'pt-BR', languages: ['pt-BR'] }, configurable: true });
let falhas = 0;
const ok = (t: string, v: unknown, x?: unknown) => { if (!v) falhas++; console.log(v ? '✅' : '❌', t, v ? '' : JSON.stringify(x)); };

// ─── 1. o arquivo vira carta ───
const { cartaNumerada, habilidadesDe, problemasDoArquivo } = await import('../src/album/cartaNumerada');
const { versoDoLugano } = await import('../src/album/lugano');
const ler = (s: string) => JSON.parse(readFileSync(`legends/${s}/legend.json`, 'utf8'));
const lugano = ler('lugano');
for (const f of lugano.phases) {
  const c = cartaNumerada(lugano, f);
  ok(`Lugano ${f.phase}: o processo geral dá o verso aprovado`, JSON.stringify(Object.entries(c.verso).sort()) === JSON.stringify(Object.entries(versoDoLugano(c.ed)).sort()), [c.verso, versoDoLugano(c.ed)]);
}
ok('Lugano: nada a corrigir no arquivo', problemasDoArquivo(lugano).length === 0, problemasDoArquivo(lugano));
const limiar = [...readFileSync('server/smartfield/skills.py', 'utf8').matchAll(/"(\w+)": \("(\w+)", (\d+)\)/g)].map((m) => [m[1]!, m[2]!, +m[3]!] as const);
let errosHab = 0;
for (let n = 50; n < 99; n++) for (const [t, a, minimo] of limiar) {
  const k = (a === 'bola_parada' ? 'bolaParada' : a) as 'passe', tem = habilidadesDe({ [k]: n }).includes(t as 'passe');
  if (tem !== ((t === 'cruzamento' ? n - 4 : n) >= minimo)) errosHab++;
}
ok('habilidades: os mesmos limiares da partida (skills.py)', limiar.length === 7 && errosHab === 0, errosHab);
for (const s of ['adauto', 'juca', 'cocito', 'nando']) {
  const j = ler(s), c = j.phases.map((f: never) => cartaNumerada(j, f));
  ok(`${s}: sem bloco "carta", a carta sai completa dos próprios dados`, c.every((x: ReturnType<typeof cartaNumerada>) => x.nome && x.linha && x.verso.onde && x.verso.tipo && x.verso.frase && x.verso.marca.length === 3 && x.verso.time[1] > 0), c);
}
const torto = structuredClone(lugano); torto.phases[0].entity.mintOverall = 95; torto.phases[1].carta.edicao = 'prata';
ok('arquivo errado: avisa a força que o jogo não daria e a edição repetida', problemasDoArquivo(torto).length === 2, problemasDoArquivo(torto));

// ─── 2. as rotas, num banco de verdade ───
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role;
  create table payment_intents (id uuid primary key default gen_random_uuid(), user_id uuid, product_kind text, product_ref text, status text);
  create table solana_wallet_links (user_id uuid, wallet_address text, verified boolean);
  create table legacy_players (id text primary key, name text, pos text, pos_original text, attributes jsonb, taught_attributes jsonb, team_booster jsonb, price_bro_cents bigint, price_unit_cents bigint,
    currency text, collection_code text, collection_title text, tier int, listed_on_market boolean default false, country text, age int, strong_foot text, creator_label text, rarity_label text, bio text, tagline text,
    card_supply int, evolution_rate numeric, agent_profile jsonb, agent_profile_enabled boolean, collection_id text, phase text, mint_overall int, narrative_title text, year_start int, year_end int, main_club text,
    payment_split jsonb, beneficiary_user_id uuid, house_owned boolean default false, portrait_public_url text, portrait_focus_x numeric, portrait_focus_y numeric, portrait_zoom numeric, updated_at timestamptz);
  create table legacy_player_lots (lot_id uuid primary key default gen_random_uuid(), legacy_player_id text references legacy_players(id), lot_number int, supply int, sold int default 0, price_unit_cents bigint,
    currency text, status text default 'open', closed_at timestamptz);`);
const colunas = new Map((await db.query<{ t: string; c: string; d: string }>(`select table_name t, column_name c, data_type d from information_schema.columns where table_schema='public'`)).rows.map((r) => [`${r.t}.${r.c}`, r.d]));
/** O pedaço do PostgREST que estas rotas usam. Coluna que não existe dá erro, como no Supabase. */
const api = createServer((req, res) => {
  let corpo = ''; req.on('data', (p) => (corpo += p)); req.on('end', async () => {
    const u = new URL(req.url!, 'http://x'), t = u.pathname.split('/').pop()!, um = String(req.headers.accept).includes('object');
    const manda = (s: number, v: unknown) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
    try {
      if (u.pathname.includes('/rpc/')) return manda(200, (await db.query(`select * from ${t}($1)`, [Object.values(JSON.parse(corpo))[0]])).rows);
      const args: unknown[] = [], onde: string[] = [], jsonb = (k: string) => colunas.get(`${t}.${k}`) === 'jsonb';
      for (const [k, v] of u.searchParams) {
        if (['select', 'columns', 'on_conflict', 'order', 'limit'].includes(k)) continue;
        const [, op, val] = /^(eq|in)\.(.*)$/.exec(v)!;
        args.push(op === 'in' ? val!.slice(1, -1).split(',').map((x) => x.replace(/"/g, '')) : val);
        onde.push(op === 'in' ? `${k} = any($${args.length})` : `${k} = $${args.length}`);
      }
      const w = onde.length ? ` where ${onde.join(' and ')}` : '', poe = (k: string, v: unknown) => { args.push(jsonb(k) && v != null ? JSON.stringify(v) : v); return `$${args.length}`; };
      let linhas: Record<string, unknown>[] = [];
      if (req.method === 'GET') {
        linhas = (await db.query<Record<string, unknown>>(`select * from ${t}${w}`, args)).rows;
        if (u.searchParams.get('select')?.includes('legacy_player_lots')) for (const l of linhas) l.legacy_player_lots = (await db.query(`select sold from legacy_player_lots where legacy_player_id=$1`, [l.id])).rows;
      } else if (req.method === 'PATCH') {
        const sets = Object.entries(JSON.parse(corpo)).map(([k, v]) => `${k} = ${poe(k, v)}`);
        linhas = (await db.query<Record<string, unknown>>(`update ${t} set ${sets.join(', ')}${w} returning *`, args)).rows;
      } else for (const l of [JSON.parse(corpo)].flat() as Record<string, unknown>[]) {
        args.length = 0;
        const ks = Object.keys(l), vs = ks.map((k) => poe(k, l[k])), conflito = u.searchParams.get('on_conflict');
        linhas.push(...(await db.query<Record<string, unknown>>(`insert into ${t} (${ks}) values (${vs})${conflito ? ` on conflict (${conflito}) do update set ${ks.map((k) => `${k}=excluded.${k}`)}` : ''} returning *`, args)).rows);
      }
      manda(200, um ? linhas[0] ?? null : linhas);
    } catch (e) { manda(400, { message: (e as Error).message, code: 'XX' }); }
  });
});
await new Promise<void>((r) => api.listen(0, r));
Object.assign(process.env, { SUPABASE_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`, SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_teste', ADMIN_API_TOKEN: 'porta', NO_PROXY: '127.0.0.1' });
delete process.env.GLOBAL_LEAGUE_ADMIN_TOKEN;
const { legendImportRoutes } = await import('../server/src/routes/legendImport');
const { adminCartasRoutes } = await import('../server/src/routes/adminCartas');
type Resposta = { s: number; error?: string; cartas: { id: string; falta: string[]; a_venda: boolean; unidades: number; ficha: string | null }[]; [k: string]: unknown };
const chama = async (r: { request: typeof adminCartasRoutes.request }, caminho: string, corpo?: unknown, chave = 'porta'): Promise<Resposta> => {
  const x = await r.request(caminho, { method: corpo ? 'POST' : 'GET', headers: { 'X-Admin-Token': chave, 'Content-Type': 'application/json' }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
  return { ...(await x.json() as object), s: x.status } as Resposta;
};
const cria = (arq: unknown, slug = 'lugano') => chama(legendImportRoutes, '/legend-import', { slug, payload: arq });
const cartas = (c: string, corpo?: unknown) => chama(adminCartasRoutes, c, corpo);

const erroLog = console.error; console.error = () => {};
ok('sem a chave de admin, nada', (await chama(adminCartasRoutes, '/lugano', undefined, 'errada')).s >= 400);
const cedo = await cria(lugano);
ok('antes do SQL: diz o que falta e não cria nada', /Falta rodar o SQL/.test(cedo.error ?? '') && (await db.query(`select 1 from legacy_players`)).rows.length === 0, cedo);
console.error = erroLog;
ok('antes do SQL: lenda comum continua importando', (await cria(ler('adauto'), 'adauto')).s === 200);
await db.exec(readFileSync('supabase/manual-patches/20270103_cartas_numeradas.sql', 'utf8'));
ok('o SQL termina dizendo PRONTO', /PRONTO/.test(JSON.stringify((await db.exec(readFileSync('supabase/manual-patches/20270103_cartas_numeradas.sql', 'utf8'))).at(-1)!.rows)));
for (const [k, v] of (await db.query<{ k: string; d: string }>(`select table_name||'.'||column_name k, data_type d from information_schema.columns where table_schema='public'`)).rows.map((r) => [r.k, r.d])) colunas.set(k!, v!);

ok('cria as quatro', (await cria(lugano)).s === 200);
let c = (await cartas('/lugano')).cartas;
ok('  com a quantidade do arquivo, fora da venda', c.map((x) => x.unidades).join() === '2005,1000,500,95' && c.every((x) => !x.a_venda), c);
ok('  retrato, preço e divisão já vieram; faltam a conta e a aprovação', c.every((x) => x.falta.join() === 'conta,aprovacao'), c);
ok('  a divisão é a do arquivo (50/25/15 e 10 do facilitador)', JSON.stringify((await db.query<{ p: { percent: number }[] }>(`select payment_split p from legacy_players where id='legacy-lugano-apice'`)).rows[0]!.p.map((e) => e.percent)) === '[50,25,15,10]');
ok('pôr à venda incompleta: recusado, nenhuma vai', (await cartas('/lugano/venda', { a_venda: true })).s === 500 && (await cartas('/lugano')).cartas.every((x) => !x.a_venda));
const U = '11111111-1111-1111-1111-111111111111', FAC = '22222222-2222-2222-2222-222222222222';
const contas = (fac: string | null) => ({ slug: 'lugano', split: lugano.phases[0].paymentSplit.map((e: { kind: string }) => ({ ...e, user_id: e.kind === 'player' ? U : e.kind === 'facilitator' ? fac : null })), beneficiary: U });
// Quem tem nome parecido não pode ser afetado.
await cria({ ...ler('adauto'), phases: ler('adauto').phases.slice(0, 1) }, 'lugano-sp');
ok('vincula só o jogador: ainda falta conta, a do facilitador', (await chama(legendImportRoutes, '/legend-save-links', contas(null))).updated === 4 && (await cartas('/lugano')).cartas.every((x) => x.falta.join() === 'conta,aprovacao'));
ok('vincula a do facilitador: falta só a aprovação', (await chama(legendImportRoutes, '/legend-save-links', contas(FAC))).updated === 4 && (await cartas('/lugano')).cartas.every((x) => x.falta.join() === 'aprovacao'));
ok('  sem mexer na lenda de nome parecido', (await db.query(`select 1 from legacy_players where id like 'legacy-lugano-sp-%' and beneficiary_user_id is null`)).rows.length === 1);
ok('registra a aprovação: nada mais falta', (await cartas('/lugano/aprovacao', { aprovada: true })).cartas.every((x) => x.falta.length === 0));
ok('salvar o arquivo de novo mantém a conta e pede nova aprovação', (await cria(lugano)).s === 200 && (await cartas('/lugano')).cartas.every((x) => x.falta.join() === 'aprovacao'));
await cartas('/lugano/aprovacao', { aprovada: true });
ok('agora vai à venda, as quatro', (await cartas('/lugano/venda', { a_venda: true })).cartas.every((x) => x.a_venda));
ok('retirar a aprovação tira da venda', (await cartas('/lugano/aprovacao', { aprovada: false })).cartas.every((x) => !x.a_venda));
ok('ficha: só aceita endereço do Arweave, de carta deste jogador', (await cartas('/lugano/fichas', { fichas: { 'legacy-lugano-apice': 'https://site.com/x' } })).s === 400
  && (await cartas('/lugano/fichas', { fichas: { 'legacy-adauto-expansao': `https://arweave.net/${'a'.repeat(43)}` } })).s === 400);
ok('  e guarda a certa', (await cartas('/lugano/fichas', { fichas: { 'legacy-lugano-apice': `https://arweave.net/${'a'.repeat(43)}` } })).cartas.find((x) => x.id === 'legacy-lugano-apice')?.ficha);
const volta = (await chama(legendImportRoutes, '/legend-export?slug=lugano')).payload as typeof lugano;
ok('reabrir do banco devolve a mesma carta', volta.edicaoFechada === true && volta.phases.every((f: { phase: string }) => JSON.stringify(cartaNumerada(volta, f as never)) === JSON.stringify(cartaNumerada(volta, { ...lugano.phases.find((x: { phase: string }) => x.phase === f.phase), entity: { ...lugano.phases.find((x: { phase: string }) => x.phase === f.phase).entity, attrs: (f as { entity?: { attrs: object } }).entity!.attrs } } as never))));
const fura = async (f: (x: typeof lugano) => void) => { const x = structuredClone(lugano); f(x); return (await cria(x)).s; };
ok('recusa: sem preço, sem quantidade, divisão de 90%, imagem de endereço estranho', (await Promise.all([
  fura((x) => { delete x.phases[0].priceUnitCents; }), fura((x) => { delete x.phases[3].initialSupply; }), fura((x) => { x.phases[0].paymentSplit[0].percent = 40; }), fura((x) => { x.phases[0].carta.pessoa = 'javascript:1'; }),
])).every((s) => s === 400));
ok('numerada não vira comum por engano', await fura((x) => { delete x.edicaoFechada; }) === 409);
await db.exec(`update legacy_player_lots set sold = 1 where legacy_player_id = 'legacy-lugano-apice'`);
const mais = structuredClone(lugano); mais.phases[3].initialSupply = 200;
ok('vendeu uma: ninguém transforma 95 em 200', (await cria(mais)).s === 409 && (await cartas('/lugano')).cartas.find((x) => x.id === 'legacy-lugano-apice')!.unidades === 95);

// ─── 3. um segundo jogador, só com o arquivo que já existe ───
const outro = { ...ler('cocito'), edicaoFechada: true };
ok('outro jogador passa pelo mesmo caminho, sem código novo', (await cria(outro, 'cocito')).s === 200 && (await cartas('/cocito')).cartas.length === 3);
ok('  e a lista do painel mostra os dois', ((await cartas('/')).jogadores as { slug: string }[]).map((j) => j.slug).sort().join() === 'cocito,lugano');
const { ehNumerada, lerNumeradas } = await import('../server/src/lib/cartas/numeradas');
await lerNumeradas();
ok('  a carta dele não se revende nem sai no sorteio; a lenda comum segue igual', ehNumerada('legacy-cocito-expansao') && ehNumerada('legacy-lugano-apice') && !ehNumerada('legacy-adauto-expansao'));

console.log(falhas ? `\n❌ ${falhas} falharam` : '\n✅ tudo certo');
process.exit(falhas ? 1 : 0);
