-- O MURO público (docs/HISTORIA.md): só o nome que a pessoa decidiu publicar.
-- Sem conta, sem IP, sem e-mail. Só o servidor lê e escreve (RLS fechada, sem policy).
create table if not exists public.muro_nomes (
  id          text primary key,
  nome        text not null check (char_length(nome) between 1 and 18),
  -- sha256 da chave que ficou no aparelho de quem escreveu: só ela apaga.
  chave_hash  text not null check (char_length(chave_hash) = 64),
  estado      text not null default 'visivel' check (estado in ('visivel', 'revisao', 'mantido')),
  denuncias   integer not null default 0 check (denuncias >= 0),
  criado_em   timestamptz not null default now()
);
create index if not exists muro_nomes_estado_criado on public.muro_nomes (estado, criado_em desc);
alter table public.muro_nomes enable row level security;
revoke all on public.muro_nomes from anon, authenticated;
grant select, insert, update, delete on public.muro_nomes to service_role;

-- Quantos abriram, escreveram e mandaram, por dia. Só número: nada liga à pessoa.
create table if not exists public.muro_contas (
  dia  date not null default current_date,
  o    text not null check (char_length(o) between 1 and 32),
  n    bigint not null default 0,
  primary key (dia, o)
);
alter table public.muro_contas enable row level security;
revoke all on public.muro_contas from anon, authenticated;
grant select, insert, update on public.muro_contas to service_role;

create or replace function public.muro_contar(p_o text) returns void
language sql security definer set search_path = public as $$
  insert into public.muro_contas as c (o, n) values (p_o, 1)
  on conflict (dia, o) do update set n = c.n + 1;
$$;
revoke all on function public.muro_contar(text) from public, anon, authenticated;
grant execute on function public.muro_contar(text) to service_role;

-- VERIFICAÇÃO — roda junto e derruba tudo se falhar.
do $$
declare v_estado text; v_em timestamptz;
begin
  insert into public.muro_nomes (id, nome, chave_hash) values ('zz-verifica', 'Dona Zefa', repeat('a', 64))
  returning estado, criado_em into v_estado, v_em;
  if v_estado <> 'visivel' or v_em is null then raise exception 'padrões da linha não valeram'; end if;
  begin
    insert into public.muro_nomes (id, nome, chave_hash) values ('zz-verifica-2', repeat('x', 19), repeat('a', 64));
    raise exception 'aceitou nome com 19 letras';
  exception when check_violation then null; end;
  begin
    update public.muro_nomes set estado = 'qualquer' where id = 'zz-verifica';
    raise exception 'aceitou estado inventado';
  exception when check_violation then null; end;
  delete from public.muro_nomes where id like 'zz-verifica%';
  perform public.muro_contar('zz-verifica');
  perform public.muro_contar('zz-verifica');
  if (select n from public.muro_contas where o = 'zz-verifica') <> 2 then raise exception 'o contador não soma'; end if;
  delete from public.muro_contas where o = 'zz-verifica';
  if has_function_privilege('anon', 'public.muro_contar(text)', 'execute') then raise exception 'anon conta direto no banco'; end if;
  if has_table_privilege('authenticated', 'public.muro_contas', 'select') then raise exception 'conta comum lê as contas'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.muro_nomes'::regclass) then raise exception 'RLS desligada'; end if;
  if has_table_privilege('anon', 'public.muro_nomes', 'select') then raise exception 'anon lê o muro direto'; end if;
  if not has_table_privilege('service_role', 'public.muro_nomes', 'insert') then raise exception 'o servidor não escreve'; end if;
  raise notice 'verificação: ok';
end $$;
