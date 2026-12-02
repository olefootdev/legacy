-- Olefoot Legend Creator — campos pro pipeline de tokenização
-- Adiciona agent_profile rico, collection_id (agrupa 3 fases), phase e mint_overall.

alter table public.legacy_players
  add column if not exists agent_profile jsonb,
  add column if not exists agent_profile_enabled boolean not null default true,
  add column if not exists collection_id text,
  add column if not exists phase text,
  add column if not exists mint_overall integer,
  add column if not exists narrative_title text,
  add column if not exists year_start integer,
  add column if not exists year_end integer,
  add column if not exists main_club text;

create index if not exists idx_legacy_players_collection
  on public.legacy_players (collection_id);

create index if not exists idx_legacy_players_phase
  on public.legacy_players (collection_id, phase);

comment on column public.legacy_players.agent_profile is
  'AgentProfile rico (5 sub-perfis: spatial/team/individual/risk/critical). Consumido por applyAgentBiasToScore.';
comment on column public.legacy_players.collection_id is
  'Coleção que agrupa fases da mesma lenda (ex.: mem-marcelo-goncalves-2026).';
comment on column public.legacy_players.phase is
  'Fase da lenda: revelacao | consolidacao | expansao.';
comment on column public.legacy_players.mint_overall is
  'OVR no mint — cap natural de evolução in-game (cap = mint + 15).';