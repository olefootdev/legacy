-- ═══════════════════════════════════════════════════════════════════════════
-- Olefoot Legend Creator — Modelo Panini (lotes progressivos + USDT/OLEFOOT)
--
-- Mudanças:
--  1. legacy_players: + currency, collection_code, collection_title, tier,
--     price_unit_cents
--  2. legacy_player_lots: tabela nova com emissões progressivas
--  3. emit_next_lot(): função SQL pra disparar próximo lote ao sold-out
--     (50% supply, +25% preço)
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── 1. Novos campos em legacy_players ───────────────────────────────────────
alter table public.legacy_players
  add column if not exists currency text not null default 'OLEFOOT',
  add column if not exists collection_code text,
  add column if not exists collection_title text,
  add column if not exists tier int,
  add column if not exists price_unit_cents bigint,
  add constraint legacy_players_currency_chk
    check (currency in ('USDT', 'OLEFOOT')),
  add constraint legacy_players_tier_chk
    check (tier is null or tier between 1 and 3);

create index if not exists idx_legacy_players_collection_code
  on public.legacy_players (collection_code);
create index if not exists idx_legacy_players_tier
  on public.legacy_players (tier);

comment on column public.legacy_players.currency is
  'Moeda da listagem: USDT (cents = 1/100 USDT) ou OLEFOOT (unidades inteiras).';
comment on column public.legacy_players.collection_code is
  'Sigla curta da coleção (ex: BR-95, MEX-93, COPA-BRA-98). Agrupador cross-lenda.';
comment on column public.legacy_players.collection_title is
  'Título legível da coleção (ex: Campeão Brasileiro 1995).';
comment on column public.legacy_players.tier is
  'Tier 1/2/3 — determina supply inicial e preço base.';

-- ─── 2. Tabela legacy_player_lots ────────────────────────────────────────────
create table if not exists public.legacy_player_lots (
  lot_id uuid primary key default gen_random_uuid(),
  legacy_player_id text not null references public.legacy_players(id) on delete cascade,
  lot_number int not null,
  supply int not null,
  sold int not null default 0,
  price_unit_cents bigint not null,
  currency text not null,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint legacy_player_lots_status_chk
    check (status in ('open', 'sold_out', 'paused')),
  constraint legacy_player_lots_currency_chk
    check (currency in ('USDT', 'OLEFOOT')),
  constraint legacy_player_lots_supply_pos
    check (supply > 0),
  constraint legacy_player_lots_sold_bounds
    check (sold >= 0 and sold <= supply),
  unique (legacy_player_id, lot_number)
);

create index if not exists idx_legacy_player_lots_player
  on public.legacy_player_lots (legacy_player_id);
create index if not exists idx_legacy_player_lots_open
  on public.legacy_player_lots (legacy_player_id, status)
  where status = 'open';

comment on table public.legacy_player_lots is
  'Lotes progressivos de venda. Ao sold_out (sold=supply), emit_next_lot() cria lote +1 com 50% supply e +25% preço.';

alter table public.legacy_player_lots enable row level security;

drop policy if exists "legacy_player_lots_select_public" on public.legacy_player_lots;
create policy "legacy_player_lots_select_public"
  on public.legacy_player_lots for select
  to anon, authenticated
  using (true);

grant select on table public.legacy_player_lots to anon, authenticated;

-- ─── 3. emit_next_lot(): dispara próximo lote ────────────────────────────────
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

  -- Atualiza preço de "vitrine" do card para refletir o lote ativo atual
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

revoke all on function public.emit_next_lot(text) from public;
grant execute on function public.emit_next_lot(text) to authenticated;

comment on function public.emit_next_lot(text) is
  'Cria próximo lote (50% supply, +25% preço) quando o anterior está sold_out.';

-- ─── 4. Trigger: marca sold_out + auto-emite próximo lote ────────────────────
create or replace function public.legacy_player_lots_after_update_fn()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.sold >= new.supply and new.status = 'open' then
    update public.legacy_player_lots
       set status = 'sold_out', closed_at = now()
     where lot_id = new.lot_id;

    -- Auto-emite o próximo lote (não falha o trigger se já existir)
    begin
      perform public.emit_next_lot(new.legacy_player_id);
    exception when others then
      raise notice 'emit_next_lot failed: %', sqlerrm;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_legacy_player_lots_sold_out on public.legacy_player_lots;
create trigger trg_legacy_player_lots_sold_out
  after update of sold on public.legacy_player_lots
  for each row
  when (new.sold >= new.supply and new.status = 'open')
  execute function public.legacy_player_lots_after_update_fn();

-- ─── 5. validate_payment_split: aceitar 'community' ──────────────────────────
-- A função atual valida só soma=100; já aceita kinds arbitrários. Adicionamos
-- check explícito para os 4 kinds esperados + cap de 5 facilitadores.
create or replace function public.validate_payment_split(p_split jsonb)
returns void language plpgsql as $$
declare
  v_sum numeric := 0;
  v_item jsonb;
  v_kind text;
  v_facilitator_count int := 0;
begin
  if p_split is null or jsonb_typeof(p_split) <> 'array' then
    raise exception 'split must be a non-null array';
  end if;
  if jsonb_array_length(p_split) < 1 then
    raise exception 'split must have at least one entry';
  end if;
  for v_item in select * from jsonb_array_elements(p_split) loop
    v_kind := v_item->>'kind';
    if v_kind is null or (v_item->>'percent') is null then
      raise exception 'each split entry needs kind and percent';
    end if;
    if v_kind not in ('player', 'facilitator', 'olefoot', 'community') then
      raise exception 'invalid split kind: % (allowed: player|facilitator|olefoot|community)', v_kind;
    end if;
    if v_kind = 'facilitator' then
      v_facilitator_count := v_facilitator_count + 1;
    end if;
    v_sum := v_sum + (v_item->>'percent')::numeric;
  end loop;
  if v_facilitator_count > 5 then
    raise exception 'max 5 facilitators allowed (got %)', v_facilitator_count;
  end if;
  if abs(v_sum - 100) > 0.01 then
    raise exception 'split percents must sum to 100 (got %)', v_sum;
  end if;
end;
$$;
revoke all on function public.validate_payment_split(jsonb) from public;