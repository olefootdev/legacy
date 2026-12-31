-- =============================================================================
-- FECHAR O JOGO ATÉ 3 DE JANEIRO DE 2027, 10:10 (BRASÍLIA) — 31/12/2026
-- Decisão do fundador: "Pausar todas as ligas · Resetar todos os pontos ·
-- voltar com tudo dia 3 de janeiro 10:10 · acesso apenas para minhas contas".
--
-- O QUE FAZ, numa transação só (ou tudo aplica, ou nada):
--   1. guarda uma cópia de tudo o que muda no schema `arquivo` (tabelas t1_*);
--   2. fecha a porta: o site do jogo só conversa com o banco para as contas da
--      lista; a carteira (dex.) e o REVELA seguem no ar;
--   3. pausa a Liga Global (Legacy, Olé e as outras param com a porta fechada);
--   4. zera pontos, tabelas, coroas e títulos;
--   5. agenda a abertura: às 10:10 as ligas zeram de novo (some o que foi teste)
--      e voltam a rodar. A porta abre pela hora, sozinha.
--
-- FICA: contas, EXP, BRO, OLEFOOT, elenco, clube, compras, Respeito e medalhas.
--
-- COMO RODAR: SQL Editor do Supabase (projeto xtuveikgwlgbcleloxia), o arquivo
-- INTEIRO. Troque os e-mails abaixo antes; a lista não fica no repositório.
-- DESFAZER A PORTA: update lancamento.config set abre_em = now();
-- =============================================================================

begin;

-- ── 0. Cópia de segurança (não sobrescreve se rodar duas vezes) ─────────────
create schema if not exists arquivo;
revoke all on schema arquivo from anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array[
    'global_league_teams', 'global_league_state', 'global_league_rounds', 'global_league_fixtures',
    'global_league_events', 'daily_crowns', 'legacy_league_partidas', 'legacy_league_escadas',
    'manager_game_state', 'liga_ole_weekly_runs', 'pvp_match_results', 'wallet_credits'
  ] loop
    if to_regclass('public.' || t) is null then raise notice 'sem a tabela %', t; continue; end if;
    execute format('create table if not exists arquivo.%I as select * from public.%I', 't1_' || t, t);
    execute format('alter table arquivo.%I enable row level security', 't1_' || t);
  end loop;
end $$;

-- ── 1. A porta ──────────────────────────────────────────────────────────────
create schema if not exists lancamento;
revoke all on schema lancamento from public;
create table if not exists lancamento.config (id boolean primary key default true check (id), abre_em timestamptz not null);
create table if not exists lancamento.liberados (email text primary key check (email = lower(email)));
create table if not exists lancamento.crons_pausados (jobname text primary key);
alter table lancamento.config enable row level security;
alter table lancamento.liberados enable row level security;
alter table lancamento.crons_pausados enable row level security;

insert into lancamento.config (id, abre_em) values (true, '2027-01-03 10:10:00-03')
  on conflict (id) do update set abre_em = excluded.abre_em;
insert into lancamento.liberados (email) values
  ('EMAIL_1'),
  ('EMAIL_2')
  on conflict do nothing;

create or replace function lancamento.aberto() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select now() >= abre_em from lancamento.config), true)
$$;

-- Só vale e-mail confirmado: ninguém entra criando conta com o e-mail alheio.
create or replace function public.lancamento_liberado(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select lancamento.aberto() or exists (
    select 1 from auth.users u join lancamento.liberados l on l.email = lower(u.email)
    where u.id = p_user and u.email_confirmed_at is not null)
$$;
revoke all on function public.lancamento_liberado(uuid) from public, anon, authenticated;
grant execute on function public.lancamento_liberado(uuid) to service_role;

-- O que a tela pergunta: esta conta (a minha) já pode entrar?
create or replace function public.acesso_do_lancamento() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'liberado', public.lancamento_liberado(auth.uid()),
    'abre_em', (select abre_em from lancamento.config))
$$;
revoke all on function public.acesso_do_lancamento() from public;
grant execute on function public.acesso_do_lancamento() to anon, authenticated, service_role;

-- Roda antes de cada pedido da API. Só segura o que vem do site do jogo.
create or replace function lancamento.portao() returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
  origem text := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'origin';
begin
  if lancamento.aberto() then return; end if;
  if claims ->> 'role' = 'service_role' then return; end if;
  if origem is null
     or not (origem = 'https://game.olefoot.ai' or origem ~ '^https://([a-z0-9-]+-)?olefoot-game\.[a-z0-9-]+\.workers\.dev$')
  then return; end if;
  if coalesce(current_setting('request.path', true), '') like '%/rpc/acesso_do_lancamento' then return; end if;
  if public.lancamento_liberado(nullif(claims ->> 'sub', '')::uuid) then return; end if;
  raise sqlstate 'PT423' using message = 'O jogo abre em 3 de janeiro, 10:10 de Brasília.';
end $$;
revoke all on function lancamento.portao() from public;
grant usage on schema lancamento to anon, authenticated, service_role;
grant execute on function lancamento.portao() to anon, authenticated, service_role;

-- ── 2. Zerar as ligas (roda agora e de novo na abertura) ────────────────────
create or replace function lancamento.zerar_ligas() returns void
language plpgsql security definer set search_path = '' as $$
begin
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
    -- Ninguém perde ponto por ausência dos dias em que o jogo esteve fechado.
    presenca_dia = (now() at time zone 'America/Sao_Paulo')::date,
    ausencia_aplicada_ate = null, pausado_desde = null, perdidos_por_ausencia = 0
  where true;
  delete from public.global_league_events where true;
  delete from public.global_league_fixtures where true;
  delete from public.global_league_rounds where true;
  delete from public.daily_crowns where true;
  update public.global_league_state set
    status = 'waiting_teams',
    season_id = 'season_' || (extract(epoch from clock_timestamp()) * 1000)::bigint,
    current_league_round = null, current_playoff_round = null,
    daily_phase = 'qualifying', daily_ko_season_id = null, daily_ko_size = null,
    daily_date = to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')
  where id = 'current';

  delete from public.legacy_league_partidas where true;
  delete from public.legacy_league_escadas where true;
  insert into public.legacy_league_escadas (numero, id) values (1, 'E1');
  -- O prêmio já pago fica com o manager, mas sai da trava de "uma vez só".
  update public.wallet_credits set reason = 'temporada_2027-01-03:' || reason where reason like 'legacy_league:%';

  delete from public.liga_ole_weekly_runs where true;
  -- Resultado com EXP ainda não coletado fica: é prêmio devido.
  delete from public.pvp_match_results where away_claimed_at is not null;
end $$;
revoke all on function lancamento.zerar_ligas() from public;

-- ── 3. A abertura (agendada) ────────────────────────────────────────────────
create or replace function lancamento.abrir() returns void
language plpgsql security definer set search_path = '' as $$
declare j record;
begin
  if not lancamento.aberto() then return; end if;
  perform lancamento.zerar_ligas();
  for j in select c.jobid from cron.job c join lancamento.crons_pausados p on p.jobname = c.jobname loop
    perform cron.alter_job(job_id := j.jobid, active := true);
  end loop;
  delete from lancamento.crons_pausados where true;
  if exists (select 1 from cron.job where jobname = 'olefoot-abrir') then
    perform cron.unschedule('olefoot-abrir');
  end if;
end $$;
revoke all on function lancamento.abrir() from public;

-- ── 4. Pausar, zerar e agendar ──────────────────────────────────────────────
do $$
declare j record;
begin
  for j in select jobid, jobname from cron.job where jobname = 'global-league-tick' loop
    insert into lancamento.crons_pausados (jobname) values (j.jobname) on conflict do nothing;
    perform cron.alter_job(job_id := j.jobid, active := false);
  end loop;
  if not exists (select 1 from lancamento.crons_pausados) then
    raise exception 'não achei o relógio da Liga Global (global-league-tick): nada foi mudado';
  end if;
  -- 13:10 UTC = 10:10 em Brasília, dia 3 de janeiro.
  perform cron.schedule('olefoot-abrir', '10 13 3 1 *', 'select lancamento.abrir()');
end $$;

select lancamento.zerar_ligas();

-- Pontos e conquistas dentro do save de cada manager. A marca da temporada diz
-- ao aparelho que este save já é da temporada nova (src/game/temporada.ts).
update public.manager_game_state set
  league_season = null, results = null, trophy_ids = null, competitive_ranking = null,
  olefoot_ranked = null, player_season_ledger = null, olefoot_league = null,
  global_league_milestones_claimed = null, local_leagues = null,
  onboarding_flags = coalesce(onboarding_flags, '{}'::jsonb) || '{"temporada": "2027-01-03"}'::jsonb
where true;

-- ── 5. Conferência: qualquer problema desfaz tudo ───────────────────────────
do $$
begin
  if (select count(*) from lancamento.liberados l join auth.users u on lower(u.email) = l.email
      where u.email_confirmed_at is not null) = 0 then
    raise exception 'nenhum e-mail da lista tem conta confirmada: você ficaria de fora';
  end if;
  if exists (select 1 from public.global_league_teams where points <> 0 or all_time_points <> 0 or season_crowns <> 0) then
    raise exception 'sobrou ponto na Liga Global';
  end if;
  if exists (select 1 from public.legacy_league_partidas) then raise exception 'sobrou partida na Legacy League'; end if;
  if exists (select 1 from cron.job where jobname = 'global-league-tick' and active) then raise exception 'a Liga Global não pausou'; end if;
  if not exists (select 1 from cron.job where jobname = 'olefoot-abrir' and active) then raise exception 'a abertura não ficou agendada'; end if;
  if (select count(*) from public.manager_game_state) <> (select count(*) from arquivo.t1_manager_game_state) then
    raise notice 'atenção: entrou save novo depois da cópia';
  end if;
end $$;

-- Liga a porta na API (por último, com tudo conferido).
alter role authenticator set pgrst.db_pre_request = 'lancamento.portao';

commit;
notify pgrst, 'reload config';
notify pgrst, 'reload schema';

select
  (select string_agg(l.email || case when u.id is null then ' SEM CONTA' when u.email_confirmed_at is null then ' NÃO CONFIRMADO' else ' ok' end, ' | ')
     from lancamento.liberados l left join auth.users u on lower(u.email) = l.email)  as quem_entra,
  (select to_char(abre_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') from lancamento.config) as abre,
  (select string_agg(jobname || case when active then ' ligado' else ' pausado' end, ' | ') from cron.job
     where jobname in ('global-league-tick', 'olefoot-abrir'))                        as relogios,
  (select count(*) from public.global_league_teams)                                   as times_zerados,
  (select count(*) from arquivo.t1_manager_game_state)                                as saves_na_copia;
