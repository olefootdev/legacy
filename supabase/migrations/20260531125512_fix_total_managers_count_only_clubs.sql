-- Antes: count(*) de auth.users (inflado por imports e contas sem onboarding).
-- Agora: profiles com club_name preenchido (= onboarding concluído + clube criado).
create or replace function public.get_total_managers()
returns integer
language sql
security definer
set search_path = public
as $$
  select count(*)::int
    from public.profiles
   where club_name is not null
     and trim(club_name) <> '';
$$;