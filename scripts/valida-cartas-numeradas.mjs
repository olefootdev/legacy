/**
 * CARTAS NUMERADAS (docs/CARTAS-NA-SOLANA.md). `npm run test:cartas-numeradas`
 * Nunca existe a 96ª: vaga segurada no Pix, número no pagamento, devolução, e o pedido de levar
 * para a carteira. Roda as migrations reais + o SQL que o fundador cola.
 */
import { readFileSync } from 'node:fs';
import { MIGRATIONS_DA_FASE0, montarBanco } from './lib/bancoDescartavel.mjs';

const P = 'supabase/manual-patches/';
const CARTA = 'legacy-lugano-apice';
const u = {};
const db = await montarBanco({
  extras: [
    '20260918210000_solana_wallet_link.sql', '20260919110000_solana_link_assinado.sql',
    ...MIGRATIONS_DA_FASE0, '20260930200000_card_pix_em_bro_do_servidor.sql',
  ],
  antesDosExtras: async (d) => {
    for (const n of ['ana', 'bia', 'caio', 'davi', 'eva']) {
      u[n] = (await d.query(`insert into auth.users (email) values ($1) returning id`, [`${n}@t`])).rows[0].id;
      await d.query(`insert into public.profiles (id, username) values ($1,$2)`, [u[n], n]);
    }
    await d.exec(`alter table public.legacy_players add column if not exists collection_id text;
      create table public.card_sales (id bigserial primary key, legacy_player_id text, collection_id text,
        beneficiary_user_id uuid, buyer_user_id uuid, currency text, gross_cents bigint, owner_cents bigint,
        payment_method text, role text, source_ref text unique);
      create or replace function public.trg_record_card_sale_from_split() returns trigger language plpgsql as $$ begin return new; end $$;
      create trigger wallet_credits_card_sale after insert on public.wallet_credits
        for each row execute function public.trg_record_card_sale_from_split();`);
  },
});
// Os lotes de verdade (o stub do banco descartável é uma tabela fina) e o SQL da edição fechada.
await db.exec(`drop table public.legacy_player_lots;
  alter table public.legacy_players add column rarity_label text, add column price_bro_cents bigint default 0,
    add column listed_on_market boolean default true, add column portrait_public_url text, add column updated_at timestamptz, add column phase text, add column beneficiary_user_id uuid;`);
await db.exec(readFileSync('supabase/migrations/20260527133112_legend_creator_lots_and_panini_model.sql', 'utf8').split('-- ─── 5.')[0]);
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
for (const id of ['legacy-lugano-revelacao', 'legacy-lugano-consolidacao', 'legacy-lugano-expansao', CARTA, 'aberta']) {
  await q(`insert into legacy_players (id,name,currency,price_unit_cents) values ($1,$1,'USDT',9500)`, [id]);
  await q(`insert into legacy_player_lots (legacy_player_id,lot_number,supply,price_unit_cents,currency) values ($1,1,2,9500,'USDT')`, [id]);
}
const numeradas = readFileSync(process.env.NUMERADAS ?? P + '20270103_cartas_numeradas.sql', 'utf8');
await db.exec(numeradas);
const comum = await (async () => {
  const i = (await q(`insert into payment_intents (user_id,external_id,product_kind,product_ref,amount_cents,server_data)
    values ($1,'fora','card','aberta',52592,'{"card":{"usd_cents":"9500","player":{"id":"aberta","name":"x","mintOverall":"90"}}}') returning id`, [u.davi]))[0].id;
  try { await q(`select * from carta_reservar($1)`, [i]); await q(`select * from confirm_payment_intent($1,'mp-fora')`, [i]); return 'ok'; } catch (e) { return e.message; }
})();
await db.exec(numeradas); // pode rodar de novo
await db.exec(`update legacy_players set listed_on_market = false where id like 'legacy-lugano-%';
  update legacy_players set edicao_fechada = true where id like 'legacy-lugano-%'`);
const porAVenda = async () => { try { await q(`update legacy_players set listed_on_market = true where id = $1`, [CARTA]); return 'ok'; } catch (e) { return e.message; } };
const incompleta = await porAVenda();
await q(`update legacy_players set portrait_public_url = 'https://x/r.webp', beneficiary_user_id = $2::uuid, carta_aprovada_em = now(),
  payment_split = jsonb_build_array(jsonb_build_object('kind','player','user_id',$2::uuid,'percent',50), jsonb_build_object('kind','olefoot','user_id',null,'percent',50)) where id = $1`, [CARTA, u.eva]);
const completa = await porAVenda();

let falhas = 0, n = 0;
const ok = (nome, cond, extra = '') => { console.log(`${cond ? '✅' : '❌'} ${nome}${cond ? '' : ` ${extra}`}`); if (!cond) falhas++; };
const pix = async (quem, carta = CARTA) => (await q(
  `insert into payment_intents (user_id,external_id,product_kind,product_ref,amount_cents,server_data)
   values ($1,$2,'card',$3,52592,$4) returning id`,
  [u[quem], `e${++n}`, carta, JSON.stringify({ card: { usd_cents: '9500', player: { id: carta, name: 'x', mintOverall: '90' } } })]))[0].id;
const reservar = async (i) => (await q(`select * from carta_reservar($1)`, [i]))[0];
const pagar = async (i) => { try { await q(`select * from confirm_payment_intent($1,$2)`, [i, `mp-${i}`]); return 'ok'; } catch (e) { return e.message; } };
const minha = async (quem) => (await q(`select * from cartas_numeradas where user_id=$1`, [u[quem]]))[0];

ok('com o SQL e nenhuma numerada: carta comum continua vendendo', comum === 'ok', comum);

ok('carta incompleta não vai à venda, e o banco diz o que falta', incompleta === 'CARTA_INCOMPLETA: retrato,divisao,conta,aprovacao', incompleta);
ok('completa, vai', completa === 'ok', completa);

// edição de 2
const a = await pix('ana'), b = await pix('bia'), c = await pix('caio');
ok('1ª vaga reservada', (await reservar(a)).ok);
ok('2ª vaga reservada', (await reservar(b)).ok);
ok('3º Pix é recusado: esgotada', (await reservar(c)).motivo === 'esgotada');
const a2 = await pix('ana'); const r2 = await reservar(a2);
ok('a mesma pessoa não segura duas vagas', r2.motivo === 'ja_reservada' && r2.outro_intent === a);
await q(`update payment_intents set status='cancelled' where id=$1`, [a2]);

ok('quem pagou primeiro é a nº 1', (await pagar(b)) === 'ok' && (await minha('bia'))?.numero === 1);
ok('a carta chegou ao elenco', (await q(`select players from manager_squad where user_id=$1`, [u.bia]))[0]?.players?.[0]?.id === CARTA);
ok('confirmar de novo não gera outra', (await pagar(b)) === 'ok' && (await q(`select count(*)::int c from cartas_numeradas`))[0].c === 1);
ok('quem já tem não compra outra', (await reservar(await pix('bia'))).motivo === 'ja_tem');

await q(`update cartas_reservas set ate = now() - interval '1 minute' where intent_id=$1`, [a]);
ok('Pix vencido solta a vaga', (await reservar(c)).ok);
ok('pagamento atrasado, vaga já de outro: recusado e pedindo devolução', /EDICAO_ESGOTADA/.test(await pagar(a)));
ok('  e o Pix atrasado não virou pago nem carta', (await q(`select status from payment_intents where id=$1`, [a]))[0].status === 'pending' && !(await minha('ana')));
ok('a última é a nº 2', (await pagar(c)) === 'ok' && (await minha('caio'))?.numero === 2);
ok('esgotou: saiu do mercado e não abriu outro lote', (await q(
  `select p.listed_on_market v, (select count(*)::int from legacy_player_lots l where l.legacy_player_id=p.id) l from legacy_players p where id=$1`, [CARTA]))
  .every((r) => r.v === false && r.l === 1));
ok('ninguém mais reserva', (await reservar(await pix('davi'))).motivo === 'esgotada');

// carteira
const levar = async (quem, rede = 'devnet') => (await q(`select * from carta_emitir_iniciar($1,$2,$3)`, [u[quem], CARTA, rede]))[0];
ok('quem não comprou não leva', (await levar('davi')).motivo === 'nao_tem');
ok('sem carteira vinculada não leva', (await levar('bia')).motivo === 'sem_carteira');
const W = 'So11111111111111111111111111111111111111112', W2 = 'SysvarRent111111111111111111111111111111111';
await q(`insert into solana_wallet_links (user_id,wallet_address,verified,verified_at,proof_message,proof_signature) values ($1,$2,true,now(),'m','s')`, [u.bia, W]);
const l1 = await levar('bia');
ok('leva a nº 1 de 2 para a carteira vinculada', l1.ok && l1.numero === 1 && l1.total === 2 && l1.carteira === W, JSON.stringify(l1));
await q(`update solana_wallet_links set wallet_address=$2 where user_id=$1`, [u.bia, W2]);
ok('repetir depois de trocar de carteira não muda o dono', (await levar('bia')).carteira === W);
ok('uma carta não muda de rede no meio', (await levar('bia', 'mainnet-beta')).motivo === 'outra_rede');
await q(`select carta_emitir_concluir($1,1,'END','TX')`, [CARTA]);
ok('emitida: na carteira', (await minha('bia')).situacao === 'na_carteira');

// devolução
await q(`select * from reverse_payment_intent($1,'x','refunded')`, [c]);
ok('devolveu sem ter levado: o número volta', !(await minha('caio')) && (await q(`select sold from legacy_player_lots where legacy_player_id=$1`, [CARTA]))[0].sold === 1);
const e = await pix('eva');
ok('  e é vendido de novo com o mesmo número', (await reservar(e)).ok && (await pagar(e)) === 'ok' && (await minha('eva')).numero === 2);
await q(`select * from reverse_payment_intent($1,'x','refunded')`, [b]);
ok('devolveu depois de levar: o número morre', (await minha('bia')).situacao === 'devolvida' && (await reservar(await pix('davi'))).motivo === 'esgotada');

// quem não é numerada segue igual
const x = await pix('ana', 'aberta');
ok('carta comum: reserva passa direto e vende como antes', (await reservar(x)).motivo === 'edicao_aberta' && (await pagar(x)) === 'ok'
  && (await q(`select count(*)::int c from cartas_numeradas where legacy_player_id='aberta'`))[0].c === 0);

// portas
const portas = await q(`select p.proname, r.rolname from pg_proc p cross join pg_roles r
  where p.proname like 'carta\\_%' and r.rolname in ('anon','authenticated') and has_function_privilege(r.oid, p.oid, 'execute')`);
ok('jogador não chama nenhuma função da carta', portas.length === 0, JSON.stringify(portas));
const tab = (await q(`select has_table_privilege('authenticated','cartas_numeradas','insert') or has_table_privilege('authenticated','cartas_numeradas','select') v`))[0].v;
ok('jogador não escreve nem lê a tabela', tab === false);

console.log(falhas ? `\n❌ ${falhas} falharam` : '\n✅ tudo certo'); process.exit(falhas ? 1 : 0);
