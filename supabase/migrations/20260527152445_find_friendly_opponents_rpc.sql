-- Olefoot Matchmaking — RPC pra buscar oponentes amistosos (Quick + Classic).
-- Bypassa RLS restritivo de profiles (que só permite ler self), exposando
-- APENAS campos seguros: nome do clube, sigla, e dados públicos de identidade.
-- Authoritative: chamada por findRealManagerOpponent no client.

create or replace function public.find_friendly_opponents(
  p_exclude_user_id uuid default null,
  p_min_players int default 11,
  p_limit int default 50
)
returns table (
  user_id uuid,
  display_name text,
  club_name text,
  club_short text,
  onboarding_data jsonb,
  players jsonb,
  lineup jsonb,
  formation_scheme text,
  player_count int
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'auth required';
  end if;

  return query
    select
      ms.user_id,
      p.display_name,
      p.club_name,
      p.club_short,
      p.onboarding_data,
      ms.players,
      ms.lineup,
      ms.formation_scheme,
      jsonb_array_length(ms.players)::int as player_count
    from public.manager_squad ms
    join public.profiles p on p.id = ms.user_id
    where
      jsonb_typeof(ms.players) = 'array'
      and jsonb_array_length(ms.players) >= p_min_players
      and (p_exclude_user_id is null or ms.user_id <> p_exclude_user_id)
    order by random()
    limit p_limit;
end;
$$;

revoke all on function public.find_friendly_opponents(uuid, int, int) from public;
grant execute on function public.find_friendly_opponents(uuid, int, int) to authenticated;

comment on function public.find_friendly_opponents(uuid, int, int) is
  'Lista managers com squad ≥11 jogadores, com profile JOIN (display_name + club_name + club_short + onboarding_data). SECURITY DEFINER bypassa RLS de profiles. Usado por friendlyMatchmaking.';