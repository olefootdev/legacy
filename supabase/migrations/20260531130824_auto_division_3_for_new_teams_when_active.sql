-- Quando a Liga Global está 'active', novo time inserido sem divisão
-- entra direto na Divisão 3. Cobre o fluxo de usuários migrados v1 que
-- terminam a cerimônia de abertura, recebem o time e o frontend chama
-- registerGlobalTeamIdentity. Também cobre qualquer novo cadastro futuro.
-- Idempotente: só age quando division IS NULL no NEW.
create or replace function public.global_league_teams_default_division()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if new.division is not null then
    return new;
  end if;
  select status into v_status from public.global_league_state where id = 'current';
  if v_status = 'active' then
    new.division := 3;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_default_division_on_insert on public.global_league_teams;
create trigger trg_default_division_on_insert
  before insert on public.global_league_teams
  for each row
  execute function public.global_league_teams_default_division();