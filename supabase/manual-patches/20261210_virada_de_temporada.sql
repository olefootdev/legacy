-- =============================================================================
-- VIRADA DE TEMPORADA — pontos e conquistas recomeçam do zero (10/12/2026)
-- Decisão do fundador: "zerar todas as ligas, todos os pontos e recomeçar
-- todos os pontos e conquistas do zero a partir de hoje" — "só pontos e
-- conquistas": o EXP, o elenco, o clube e as contas FICAM.
--
-- O aparelho de cada manager zera sozinho ao abrir o jogo (src/game/temporada.ts,
-- TEMPORADA_ATUAL = '2026-12-10'). Este arquivo zera o servidor.
--
-- COMO RODAR: SQL Editor do Supabase (projeto xtuveikgwlgbcleloxia), o arquivo
-- INTEIRO. É uma transação só: ou tudo aplica, ou nada.
-- Rodar DEPOIS da meia-noite de Brasília (o mata-mata do dia já fechou): a
-- verificação no começo aborta se o mata-mata ainda estiver vivo.
--
-- CÓPIA DE TUDO o que muda fica no schema `arquivo` (fora da API pública):
-- dá pra desfazer copiando de volta.
-- =============================================================================

begin;

do $$
begin
  if (select daily_phase from public.global_league_state where id = 'current') is distinct from 'qualifying' then
    raise exception 'mata-mata do dia ainda vivo — rode depois da meia-noite de Brasília';
  end if;
end $$;

-- ── 0. Cópia de segurança ───────────────────────────────────────────────────
create schema if not exists arquivo;
revoke all on schema arquivo from anon, authenticated;

create table arquivo.t0_global_league_teams    as select * from public.global_league_teams;
create table arquivo.t0_global_league_state    as select * from public.global_league_state;
create table arquivo.t0_global_league_rounds   as select * from public.global_league_rounds;
create table arquivo.t0_global_league_fixtures as select * from public.global_league_fixtures;
create table arquivo.t0_global_league_events   as select * from public.global_league_events;
create table arquivo.t0_legacy_league_partidas as select * from public.legacy_league_partidas;
create table arquivo.t0_legacy_league_escadas  as select * from public.legacy_league_escadas;
create table arquivo.t0_manager_game_state     as select * from public.manager_game_state;
create table arquivo.t0_wallet_credits_legacy  as select * from public.wallet_credits where reason like 'legacy_league:%';
-- Trancadas: ninguém de fora lê a cópia (o schema já não é exposto; isto é cinto e suspensório).
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'arquivo' and tablename like 't0\_%' loop
    execute format('alter table arquivo.%I enable row level security', t);
  end loop;
end $$;

-- ── 1. Liga Global: todo time volta a 0 ─────────────────────────────────────
-- Mesmos campos do reset absoluto do motor (runFullWipe em
-- supabase/functions/global-league-tick/index.ts) + a presença da fase 3.
update public.global_league_teams set
  points = 0, matches_played = 0, wins = 0, draws = 0, losses = 0,
  goals_for = 0, goals_against = 0, goal_difference = 0, recent_form = '[]'::jsonb,
  position = null, previous_position = null,
  playoff_points = 0, playoff_matches_played = 0, playoff_wins = 0, playoff_draws = 0,
  playoff_losses = 0, playoff_goals_for = 0, playoff_goals_against = 0,
  all_time_points = 0, all_time_matches_played = 0, all_time_wins = 0, all_time_draws = 0,
  all_time_losses = 0, all_time_goals_for = 0, all_time_goals_against = 0, all_time_seasons_played = 0,
  season_crowns = 0, all_time_crowns = 0,
  daily_points = 0, daily_matches_played = 0, daily_wins = 0, daily_draws = 0, daily_losses = 0,
  daily_goals_for = 0, daily_goals_against = 0, daily_goal_difference = 0,
  injury_modifier = 0, injury_rounds_remaining = 0, yellow_card_count = 0, suspension_rounds_remaining = 0,
  rivalry_encounters = '{}'::jsonb,
  presenca_dia = (now() at time zone 'America/Sao_Paulo')::date,
  ausencia_aplicada_ate = null, pausado_desde = null, perdidos_por_ausencia = 0;

-- Jogos, rodadas e lances da temporada velha saem (a cópia está no arquivo).
delete from public.global_league_events;
delete from public.global_league_fixtures;
delete from public.global_league_rounds;

-- O motor monta a temporada nova sozinho no próximo tick fora da janela de
-- descanso (05:30 de Brasília): distribui as divisões e gera as rodadas.
update public.global_league_state set
  status = 'waiting_teams',
  season_id = 'season_' || (extract(epoch from now()) * 1000)::bigint,
  current_league_round = null, current_playoff_round = null
where id = 'current';

-- Os prêmios de campeão e do mata-mata (global_league_season_champions,
-- global_league_ko_prizes) NÃO mudam: são EXP já devido — quem não resgatou
-- ainda resgata. A temporada nova usa outro season_id, sem colisão.

-- ── 2. Legacy League: a escada recomeça do zero ─────────────────────────────
delete from public.legacy_league_partidas;
delete from public.legacy_league_escadas;
insert into public.legacy_league_escadas (numero, id) values (1, 'E1');

-- Os prêmios já creditados ficam (o EXP é do manager), mas saem da trava de
-- "mesmo prêmio uma vez só" — senão ninguém ganha de novo o prêmio de subir
-- de faixa na escada nova.
update public.wallet_credits
  set reason = 'temporada_2026-12-10:' || reason
  where reason like 'legacy_league:%';

-- ── 3. Save de cada manager: pontos e conquistas zeram ──────────────────────
-- A marca da temporada (onboarding_flags.temporada) diz pro aparelho que este
-- save já é da temporada nova.
update public.manager_game_state set
  league_season = null,
  results = null,
  trophy_ids = null,
  competitive_ranking = null,
  olefoot_ranked = null,
  player_season_ledger = null,
  olefoot_league = null,
  global_league_milestones_claimed = null,
  local_leagues = null,
  onboarding_flags = coalesce(onboarding_flags, '{}'::jsonb) || '{"temporada": "2026-12-10"}'::jsonb;

-- ── Conferência ─────────────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from public.global_league_teams where points <> 0 or all_time_points <> 0 or season_crowns <> 0) then
    raise exception 'sobrou ponto na Liga Global';
  end if;
  if exists (select 1 from public.legacy_league_partidas) then
    raise exception 'sobrou partida na Legacy League';
  end if;
  if exists (select 1 from public.manager_game_state where trophy_ids is not null or local_leagues is not null) then
    raise exception 'sobrou conquista no save';
  end if;
  if (select count(*) from public.global_league_teams) <> (select count(*) from arquivo.t0_global_league_teams) then
    raise exception 'time sumiu';
  end if;
  raise notice 'virada de temporada: ok';
end $$;

commit;

select
  (select count(*) from public.global_league_teams)                     as times_global,
  (select max(points) from public.global_league_teams)                  as maior_ponto,
  (select status from public.global_league_state where id = 'current')  as status_liga,
  (select count(*) from public.legacy_league_partidas)                  as partidas_legacy,
  (select string_agg(id, ',') from public.legacy_league_escadas)        as escadas,
  (select count(*) from public.manager_game_state
     where onboarding_flags->>'temporada' = '2026-12-10')               as saves_na_temporada_nova,
  (select count(*) from arquivo.t0_manager_game_state)                  as saves_no_arquivo;
