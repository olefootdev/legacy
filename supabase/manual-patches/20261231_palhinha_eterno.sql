-- =============================================================================
-- PALHINHA ETERNO — 31/12/2026
-- Decisão do fundador: "O Palhinha vai ser eternizado em nossa área de Legends.
-- Ele fica em Legends, mas sai do mercado."
--
-- As cartas dele deixam de ser vendidas (pela Olefoot e entre managers) e
-- continuam visíveis em Lendas e na Copa das Lendas. Quem já tem a carta fica
-- com ela. Nenhuma venda, ganho ou carta entregue é apagada.
-- COMO RODAR: SQL Editor (projeto xtuveikgwlgbcleloxia), arquivo INTEIRO.
-- =============================================================================
begin;

alter table public.legacy_players add column if not exists eternizado boolean not null default false;

update public.legacy_players set eternizado = true, listed_on_market = false, updated_at = now()
 where collection_id = 'mem-palhinha-2026' or id like 'legacy-palhinha-%';

-- Trava: carta eterna nunca volta à venda sem querer.
alter table public.legacy_players drop constraint if exists legacy_players_eterna_nao_vende;
alter table public.legacy_players add constraint legacy_players_eterna_nao_vende
  check (not (eternizado and coalesce(listed_on_market, false)));

-- Continua visível para todos, à venda ou eterna.
drop policy if exists legacy_players_select_eternas on public.legacy_players;
create policy legacy_players_select_eternas on public.legacy_players
  for select to anon, authenticated using (eternizado);

-- Anúncios de managers que ainda estavam abertos com ele (a carta volta a ser só do dono).
update public.squad_listings set status = 'cancelled'
 where status = 'active' and kind = 'player' and game_player_id like 'legacy-palhinha-%';

do $$
begin
  if not exists (select 1 from public.legacy_players where eternizado) then
    raise exception 'não achei as cartas do Palhinha: nada foi mudado';
  end if;
end $$;

commit;

select name as carta, eternizado as eterna, listed_on_market as a_venda from public.legacy_players where eternizado order by name;
