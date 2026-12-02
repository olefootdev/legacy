-- Olefoot Legend Creator — campo tagline (mini-texto de apoio, até 200 chars)
alter table public.legacy_players
  add column if not exists tagline text,
  add constraint legacy_players_tagline_len_chk
    check (tagline is null or char_length(tagline) <= 200);

comment on column public.legacy_players.tagline is
  'Mini texto de apoio do card (até ~150-200 chars). Usado na UI do card como subtítulo emocional.';