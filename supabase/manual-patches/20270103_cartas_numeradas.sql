-- =============================================================================
-- CARTAS NUMERADAS, DE QUALQUER JOGADOR (docs/CARTAS-NA-SOLANA.md)
-- Roda UMA vez e vale para todos: as cartas nascem no painel (Jogadores > Criar cartas).
--   · edição fechada esgota uma vez, sai do mercado e nunca abre outro lote
--   · gerar o Pix SEGURA uma vaga, pagar dá o NÚMERO (17 de 95) e nunca existe a 96ª
--   · carta incompleta não vai à venda, nem por engano: quem recusa é o banco
-- Carta sem `edicao_fechada` continua exatamente como está.
--
-- COMO RODAR: SQL Editor (projeto xtuveikgwlgbcleloxia), arquivo INTEIRO. Pode rodar de novo.
-- NÃO põe nada à venda e NÃO mexe na Solana.
-- =============================================================================
begin;

alter table public.legacy_players
  add column if not exists edicao_fechada boolean not null default false,
  add column if not exists carta jsonb,
  add column if not exists carta_aprovada_em timestamptz,
  add column if not exists ficha_uri text;
comment on column public.legacy_players.edicao_fechada is 'Edição numerada: ao esgotar o lote, sai do mercado e nunca abre outro.';
comment on column public.legacy_players.carta is 'O desenho e os textos da carta numerada (src/album/cartaNumerada.ts).';
comment on column public.legacy_players.carta_aprovada_em is 'Quando o jogador aprovou, por escrito, arte, textos, números e preço.';
comment on column public.legacy_players.ficha_uri is 'A ficha permanente no Arweave. Sem ela a carta vende, mas não vai para a Solana.';

-- ─── esgotou, acabou ────────────────────────────────────────────────────────
create or replace function public.emit_next_lot(p_legacy_player_id text)
returns public.legacy_player_lots
language plpgsql
security definer
set search_path = public
as $$
declare
  v_last public.legacy_player_lots;
  v_new public.legacy_player_lots;
  v_next_number int;
  v_next_supply int;
  v_next_price bigint;
begin
  select * into v_last
    from public.legacy_player_lots
    where legacy_player_id = p_legacy_player_id
    order by lot_number desc
    limit 1;

  if not found then
    raise exception 'no lots found for legacy player %', p_legacy_player_id;
  end if;

  if v_last.status <> 'sold_out' then
    raise exception 'last lot is not sold_out (status=%)', v_last.status;
  end if;

  -- Edição fechada: acabou, acabou.
  update public.legacy_players
     set listed_on_market = false, updated_at = now()
   where id = p_legacy_player_id and edicao_fechada;
  if found then
    return null;
  end if;

  v_next_number := v_last.lot_number + 1;
  v_next_supply := greatest(1, floor(v_last.supply::numeric / 2)::int);
  v_next_price := round(v_last.price_unit_cents::numeric * 1.25)::bigint;

  insert into public.legacy_player_lots (
    legacy_player_id, lot_number, supply, sold, price_unit_cents, currency, status
  )
  values (
    p_legacy_player_id, v_next_number, v_next_supply, 0, v_next_price, v_last.currency, 'open'
  )
  returning * into v_new;

  update public.legacy_players
     set price_unit_cents = v_new.price_unit_cents,
         price_bro_cents = case
           when currency = 'OLEFOOT' then v_new.price_unit_cents
           else price_bro_cents
         end,
         updated_at = now()
   where id = p_legacy_player_id;

  return v_new;
end;
$$;

-- ─── pôr à venda: só completa ───────────────────────────────────────────────
create or replace function public.carta_o_que_falta_interno(p public.legacy_players)
returns text[] language sql stable security definer set search_path = public as $$
  select array_remove(array[
    case when coalesce(p.portrait_public_url, '') = '' then 'retrato' end,
    case when coalesce(p.price_unit_cents, 0) <= 0 then 'preco' end,
    case when not exists (select 1 from legacy_player_lots l
                           where l.legacy_player_id = p.id and l.status = 'open' and l.sold < l.supply) then 'unidades' end,
    case when coalesce((select sum((e->>'percent')::numeric)
                          from jsonb_array_elements(case when jsonb_typeof(p.payment_split) = 'array' then p.payment_split else '[]' end) e), 0) <> 100
         then 'divisao' end,
    -- Quem recebe: sem conta vinculada a parte dele não teria para onde ir.
    case when p.beneficiary_user_id is null or exists (
           select 1 from jsonb_array_elements(case when jsonb_typeof(p.payment_split) = 'array' then p.payment_split else '[]' end) e
            where e->>'kind' in ('player', 'facilitator') and (e->>'percent')::numeric > 0 and nullif(e->>'user_id', '') is null)
         then 'conta' end,
    case when p.carta_aprovada_em is null then 'aprovacao' end
  ], null)
$$;

create or replace function public.carta_ao_por_a_venda()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_falta text[];
begin
  if new.edicao_fechada and new.listed_on_market then
    if tg_op = 'UPDATE' and old.listed_on_market and old.edicao_fechada then return new; end if;
    v_falta := carta_o_que_falta_interno(new);
    if cardinality(v_falta) > 0 then
      raise exception 'CARTA_INCOMPLETA: %', array_to_string(v_falta, ',');
    end if;
  end if;
  return new;
end;
$$;
-- `zz`: depois dos gatilhos que preenchem a divisão do pagamento.
drop trigger if exists trg_zz_carta_ao_por_a_venda on public.legacy_players;
create trigger trg_zz_carta_ao_por_a_venda before insert or update on public.legacy_players
  for each row execute function public.carta_ao_por_a_venda();

-- O que o painel mostra de um jogador.
create or replace function public.carta_situacao(p_ids text[])
returns table (id text, nome text, fase text, unidades integer, vendidas integer, centavos bigint, a_venda boolean,
               numerada boolean, falta text[], aprovada_em timestamptz, ficha text)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.phase, l.supply, l.sold, p.price_unit_cents::bigint, p.listed_on_market,
         p.edicao_fechada, carta_o_que_falta_interno(p), p.carta_aprovada_em, p.ficha_uri
    from legacy_players p
    left join legacy_player_lots l on l.legacy_player_id = p.id and l.lot_number = 1
   where p.id = any(p_ids)
   order by l.supply desc nulls last
$$;

-- A vaga segurada enquanto o Pix não é pago. Passou de `ate`, não vale mais (ninguém precisa limpar).
create table if not exists public.cartas_reservas (
  intent_id         uuid primary key references public.payment_intents(id) on delete cascade,
  legacy_player_id  text not null references public.legacy_players(id) on delete cascade,
  user_id           uuid not null,
  ate               timestamptz not null
);
create index if not exists cartas_reservas_carta on public.cartas_reservas (legacy_player_id, ate);

-- A carta vendida. Uma por conta em cada edição.
create table if not exists public.cartas_numeradas (
  legacy_player_id  text not null references public.legacy_players(id) on delete restrict,
  numero            integer not null check (numero > 0),
  user_id           uuid not null,
  intent_id         uuid not null unique references public.payment_intents(id) on delete restrict,
  vendida_em        timestamptz not null default now(),
  situacao          text not null default 'no_jogo'
                      check (situacao in ('no_jogo', 'emitindo', 'na_carteira', 'devolvida')),
  rede              text,
  carteira          text,
  endereco          text,
  assinatura        text,
  emitida_em        timestamptz,
  primary key (legacy_player_id, numero)
);
create unique index if not exists cartas_numeradas_uma_por_conta
  on public.cartas_numeradas (legacy_player_id, user_id) where situacao <> 'devolvida';

-- Ninguém lê nem escreve direto: só o servidor.
alter table public.cartas_reservas  enable row level security;
alter table public.cartas_numeradas enable row level security;
revoke all on public.cartas_reservas, public.cartas_numeradas from public, anon, authenticated;
grant select on public.cartas_reservas, public.cartas_numeradas to service_role;

create or replace function public.carta_tamanho_interno(p_carta text)
returns integer language sql stable security definer set search_path = public as $$
  select l.supply from legacy_player_lots l where l.legacy_player_id = p_carta order by l.lot_number limit 1
$$;

-- Vagas ocupadas: vendidas + Pix vivos dos OUTROS.
create or replace function public.carta_ocupadas_interno(p_carta text, p_menos uuid)
returns integer language sql stable security definer set search_path = public as $$
  select (select count(*) from cartas_numeradas n where n.legacy_player_id = p_carta)::int
       + (select count(*) from cartas_reservas r
            join payment_intents pi on pi.id = r.intent_id and pi.status = 'pending'
           where r.legacy_player_id = p_carta and r.ate > now() and r.intent_id <> p_menos)::int
$$;

-- ─── gerar o Pix: segura a vaga ─────────────────────────────────────────────
create or replace function public.carta_reservar(p_intent uuid, p_minutos integer default 45)
returns table (ok boolean, motivo text, outro_intent uuid)
language plpgsql security definer set search_path = public as $$
declare
  v_pi record; v_fechada boolean; v_outro uuid; v_total int;
begin
  select pi.id, pi.user_id, pi.product_ref, pi.product_kind into v_pi
    from payment_intents pi where pi.id = p_intent and pi.status = 'pending';
  if not found or v_pi.product_kind <> 'card' then
    return query select false, 'intent_invalida'::text, null::uuid; return;
  end if;

  -- A trava: dois pedidos pela última vaga entram em fila aqui.
  select p.edicao_fechada into v_fechada from legacy_players p where p.id = v_pi.product_ref for update;
  if not coalesce(v_fechada, false) then
    return query select true, 'edicao_aberta'::text, null::uuid; return;
  end if;

  if exists (select 1 from cartas_numeradas n
              where n.legacy_player_id = v_pi.product_ref and n.user_id = v_pi.user_id and n.situacao <> 'devolvida') then
    return query select false, 'ja_tem'::text, null::uuid; return;
  end if;

  select r.intent_id into v_outro from cartas_reservas r
    join payment_intents pi on pi.id = r.intent_id and pi.status = 'pending'
   where r.legacy_player_id = v_pi.product_ref and r.user_id = v_pi.user_id
     and r.ate > now() and r.intent_id <> p_intent
   limit 1;
  if v_outro is not null then
    return query select false, 'ja_reservada'::text, v_outro; return;
  end if;

  v_total := carta_tamanho_interno(v_pi.product_ref);
  if v_total is null or carta_ocupadas_interno(v_pi.product_ref, p_intent) >= v_total then
    return query select false, 'esgotada'::text, null::uuid; return;
  end if;

  insert into cartas_reservas (intent_id, legacy_player_id, user_id, ate)
  values (p_intent, v_pi.product_ref, v_pi.user_id, now() + make_interval(mins => p_minutos))
  on conflict (intent_id) do update set ate = excluded.ate;
  return query select true, 'reservada'::text, null::uuid;
end;
$$;

-- ─── pagar: dá o número. Devolver: solta o número ───────────────────────────
-- Gatilho, e não mais um remendo em confirm_payment_intent: webhook e cron passam por aqui igual,
-- e uma versão nova daquela função não consegue esquecer a edição.
create or replace function public.carta_ao_mudar_pagamento()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_fechada boolean; v_total int; v_numero int; v_situacao text;
begin
  if new.product_kind <> 'card' or new.status is not distinct from old.status then return new; end if;

  if new.status = 'paid' then
    select p.edicao_fechada into v_fechada from legacy_players p where p.id = new.product_ref for update;
    if not coalesce(v_fechada, false) then return new; end if;

    -- Estourar desfaz a confirmação: o Pix fica anotado em payment_webhooks_log com este texto
    -- e o dinheiro tem que ser devolvido à mão. Só acontece com Pix pago depois do prazo.
    if exists (select 1 from cartas_numeradas n
                where n.legacy_player_id = new.product_ref and n.user_id = new.user_id and n.situacao <> 'devolvida') then
      raise exception 'CARTA_REPETIDA: devolver o Pix da intent %', new.id;
    end if;
    v_total := carta_tamanho_interno(new.product_ref);
    if v_total is null or carta_ocupadas_interno(new.product_ref, new.id) >= v_total then
      raise exception 'EDICAO_ESGOTADA: devolver o Pix da intent %', new.id;
    end if;

    select min(g) into v_numero from generate_series(1, v_total) g
     where not exists (select 1 from cartas_numeradas n where n.legacy_player_id = new.product_ref and n.numero = g);
    insert into cartas_numeradas (legacy_player_id, numero, user_id, intent_id)
    values (new.product_ref, v_numero, new.user_id, new.id);
    delete from cartas_reservas where intent_id = new.id;

  elsif new.status = 'refunded' then
    select n.situacao into v_situacao from cartas_numeradas n where n.intent_id = new.id for update;
    if v_situacao = 'no_jogo' then
      -- Nunca saiu do jogo: o número volta para a venda.
      delete from cartas_numeradas where intent_id = new.id;
      update legacy_player_lots set sold = greatest(sold - 1, 0), status = 'open', closed_at = null
       where legacy_player_id = new.product_ref;
    elsif v_situacao is not null then
      -- Já foi (ou pode ter ido) para a Solana: o número morre, e a carta é cancelada na rede à mão.
      update cartas_numeradas set situacao = 'devolvida' where intent_id = new.id;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_carta_ao_mudar_pagamento on public.payment_intents;
create trigger trg_carta_ao_mudar_pagamento
  before update of status on public.payment_intents
  for each row execute function public.carta_ao_mudar_pagamento();

-- ─── levar para a carteira ──────────────────────────────────────────────────
-- A carteira é a vinculada E verificada, e fica congelada no primeiro pedido: repetir nunca muda o dono.
create or replace function public.carta_emitir_iniciar(p_user uuid, p_carta text, p_rede text)
returns table (ok boolean, motivo text, numero integer, total integer, carteira text, situacao text)
language plpgsql security definer set search_path = public as $$
declare v_c cartas_numeradas; v_carteira text;
begin
  select * into v_c from cartas_numeradas n
   where n.user_id = p_user and n.legacy_player_id = p_carta and n.situacao <> 'devolvida' for update;
  if not found then
    return query select false, 'nao_tem'::text, null::int, null::int, null::text, null::text; return;
  end if;
  if v_c.situacao = 'no_jogo' then
    select w.wallet_address into v_carteira from solana_wallet_links w where w.user_id = p_user and w.verified;
    if v_carteira is null then
      return query select false, 'sem_carteira'::text, null::int, null::int, null::text, null::text; return;
    end if;
    update cartas_numeradas n set situacao = 'emitindo', carteira = v_carteira, rede = p_rede
     where n.legacy_player_id = p_carta and n.numero = v_c.numero returning * into v_c;
  elsif v_c.rede is distinct from p_rede then
    return query select false, 'outra_rede'::text, null::int, null::int, null::text, null::text; return;
  end if;
  return query select true, null::text, v_c.numero, carta_tamanho_interno(p_carta), v_c.carteira, v_c.situacao;
end;
$$;

create or replace function public.carta_emitir_concluir(p_carta text, p_numero integer, p_endereco text, p_assinatura text)
returns void language sql security definer set search_path = public as $$
  update cartas_numeradas
     set situacao = 'na_carteira', endereco = p_endereco,
         assinatura = coalesce(p_assinatura, assinatura), emitida_em = coalesce(emitida_em, now())
   where legacy_player_id = p_carta and numero = p_numero and situacao = 'emitindo'
$$;

-- Portas: tudo do servidor.
revoke all on function public.carta_tamanho_interno(text)                            from public, anon, authenticated;
revoke all on function public.carta_ocupadas_interno(text, uuid)                     from public, anon, authenticated;
revoke all on function public.carta_o_que_falta_interno(public.legacy_players)       from public, anon, authenticated;
revoke all on function public.carta_ao_por_a_venda()                                 from public, anon, authenticated;
revoke all on function public.carta_situacao(text[])                                 from public, anon, authenticated;
revoke all on function public.carta_reservar(uuid, integer)                          from public, anon, authenticated;
revoke all on function public.carta_ao_mudar_pagamento()                             from public, anon, authenticated;
revoke all on function public.carta_emitir_iniciar(uuid, text, text)                 from public, anon, authenticated;
revoke all on function public.carta_emitir_concluir(text, integer, text, text)       from public, anon, authenticated;
grant execute on function public.carta_situacao(text[])                              to service_role;
grant execute on function public.carta_reservar(uuid, integer)                       to service_role;
grant execute on function public.carta_emitir_iniciar(uuid, text, text)              to service_role;
grant execute on function public.carta_emitir_concluir(text, integer, text, text)    to service_role;

commit;

select case when count(*) = 7 then 'PRONTO: agora é tudo pelo painel' else 'ALGO FALTOU: me mande esta tela' end as resultado
  from pg_proc where pronamespace = 'public'::regnamespace
   and proname in ('carta_reservar', 'carta_ao_mudar_pagamento', 'carta_ao_por_a_venda', 'carta_situacao',
                   'carta_o_que_falta_interno', 'carta_emitir_iniciar', 'carta_emitir_concluir');
