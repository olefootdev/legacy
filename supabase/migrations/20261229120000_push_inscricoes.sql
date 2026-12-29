-- Fase 1 do plano "Olefoot engajado": avisos no celular (Web Push).
-- Uma linha por aparelho inscrito. Só o servidor lê e escreve (RLS fechada).
create table if not exists public.push_inscricoes (
  endpoint     text primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  p256dh       text not null,
  auth         text not null,
  criado_em    timestamptz not null default now(),
  -- Avisos já mandados (chave 'mata_mata:2026-12-29'), pra nunca repetir no mesmo dia.
  enviados     text[] not null default '{}'
);
create index if not exists push_inscricoes_user on public.push_inscricoes (user_id);
alter table public.push_inscricoes enable row level security;
