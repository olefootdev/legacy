-- ═══════════════════════════════════════════════════════════════════════════
-- LEGACY LEAGUE — as escadas (decisão do fundador, 10/12)
--
-- Quem chega primeiro a 1.000 pontos é o CAMPEÃO da escada: ela fecha, ele
-- leva o troféu da Lenda, e uma escada nova começa do zero pra todo mundo.
-- `legacy_league_partidas.temporada` guarda o id da escada ('E1', 'E2', …).
--
-- Só o servidor lê e escreve (server/src/routes/legacyLeague.ts).
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.legacy_league_escadas (
  numero      int primary key check (numero >= 1),
  id          text not null unique,
  aberta_em   timestamptz not null default now(),
  fechada_em  timestamptz,
  campeao     uuid references auth.users(id) on delete set null,
  campeao_em  timestamptz,
  check (id = 'E' || numero::text)
);
-- Uma escada aberta por vez.
create unique index if not exists legacy_league_escadas_uma_aberta
  on public.legacy_league_escadas ((true)) where fechada_em is null;
create index if not exists legacy_league_escadas_campeao
  on public.legacy_league_escadas (campeao) where campeao is not null;

alter table public.legacy_league_escadas enable row level security;
revoke all on public.legacy_league_escadas from anon, authenticated;

-- A escada 1 já está em jogo (as partidas de hoje usam 'E1').
insert into public.legacy_league_escadas (numero, id) values (1, 'E1') on conflict (numero) do nothing;
