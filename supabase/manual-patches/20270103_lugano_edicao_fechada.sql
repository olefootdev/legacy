-- =============================================================================
-- LUGANO: EDIÇÃO FECHADA
-- Hoje, quando um lote esgota, o banco abre outro sozinho (metade das unidades, preço +25%).
-- Para o Lugano isso quebraria a promessa: 95 cartas são 95 cartas.
-- Aqui a carta com `edicao_fechada` esgota UMA vez, sai do mercado e não abre lote novo.
-- As outras lendas continuam como estão.
--
-- QUANDO RODAR: depois de importar o legend.json no painel e ANTES de pôr à venda.
-- COMO RODAR: SQL Editor (projeto xtuveikgwlgbcleloxia), arquivo INTEIRO. Pode rodar de novo.
-- NÃO põe nada à venda.
-- =============================================================================
begin;

alter table public.legacy_players add column if not exists edicao_fechada boolean not null default false;
comment on column public.legacy_players.edicao_fechada is
  'Edição numerada: ao esgotar o lote, sai do mercado e nunca abre outro.';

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

-- As quatro cartas: edição fechada e o desenho de cada uma.
update public.legacy_players p
   set edicao_fechada = true,
       portrait_public_url = 'https://game.olefoot.ai/historia-arte/busto-lugano-' || d.arte || '.webp',
       updated_at = now()
  from (values
    ('legacy-lugano-revelacao', 1),     -- Prata
    ('legacy-lugano-consolidacao', 4),  -- Rara
    ('legacy-lugano-expansao', 2),      -- Ouro
    ('legacy-lugano-apice', 3)          -- Celeste
  ) as d(id, arte)
 where p.id = d.id;

do $$
begin
  if (select count(*) from public.legacy_players where id like 'legacy-lugano-%' and edicao_fechada) <> 4 then
    raise exception 'não achei as 4 cartas do Lugano: importe o legend.json primeiro. Nada foi mudado.';
  end if;
end $$;

commit;

select p.name as carta, p.rarity_label as raridade, l.supply as unidades, l.sold as vendidas,
       p.price_unit_cents / 100.0 as dolares, p.listed_on_market as a_venda
  from public.legacy_players p
  join public.legacy_player_lots l on l.legacy_player_id = p.id
 where p.id like 'legacy-lugano-%'
 order by p.price_unit_cents;
