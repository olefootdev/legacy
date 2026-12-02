-- Reverte: conta o total de contas (auth.users) — inclui v11 ativas + migrados v1.
-- Decisão do produto: "clubes criados" reflete o universo total de pessoas
-- com conta na plataforma. Ativação interna é métrica separada (admin panel).
create or replace function public.get_total_managers()
returns integer
language sql
security definer
set search_path = public
as $$
  select count(*)::int from auth.users;
$$;