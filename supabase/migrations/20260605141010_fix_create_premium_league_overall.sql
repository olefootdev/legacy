
DROP FUNCTION IF EXISTS public.create_premium_league(text, integer, numeric, text, text, text);

CREATE OR REPLACE FUNCTION public.create_premium_league(
  p_name text,
  p_max_teams integer,
  p_entry_fee numeric,
  p_currency text DEFAULT 'EXP'::text,
  p_club_name text DEFAULT 'Clube'::text,
  p_club_short text DEFAULT NULL::text,
  p_overall integer DEFAULT 50
) RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_league premium_leagues;
  v_slug text;
  v_entry premium_league_entries;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'must be authenticated'; END IF;
  IF p_max_teams NOT IN (16, 32, 64) THEN RAISE EXCEPTION 'max_teams must be 16, 32 or 64'; END IF;
  IF p_entry_fee <= 0 THEN RAISE EXCEPTION 'entry_fee must be > 0'; END IF;
  IF p_currency NOT IN ('EXP', 'OLE', 'BRO') THEN RAISE EXCEPTION 'invalid currency'; END IF;

  v_slug := lower(regexp_replace(trim(p_name), '[^a-zA-Z0-9]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug);
  IF exists (SELECT 1 FROM premium_leagues WHERE slug = v_slug) THEN
    v_slug := v_slug || '-' || substr(gen_random_uuid()::text, 1, 6);
  END IF;

  INSERT INTO premium_leagues (name, slug, creator_id, creator_club_name, creator_type, max_teams, entry_fee, currency, total_rounds, current_teams, total_pool)
  VALUES (
    p_name, v_slug, v_uid, p_club_name,
    CASE WHEN p_currency = 'EXP' THEN 'manager' ELSE 'admin' END,
    p_max_teams, p_entry_fee, p_currency,
    CASE p_max_teams WHEN 16 THEN 4 WHEN 32 THEN 5 WHEN 64 THEN 6 END,
    1, p_entry_fee
  )
  RETURNING * INTO v_league;

  INSERT INTO premium_league_entries (league_id, user_id, club_name, club_short, overall, fee_paid, currency)
  VALUES (v_league.id, v_uid, p_club_name, p_club_short, p_overall, p_entry_fee, p_currency)
  RETURNING * INTO v_entry;

  RETURN json_build_object(
    'id', v_league.id, 'slug', v_league.slug, 'invite_code', v_league.invite_code,
    'name', v_league.name, 'max_teams', v_league.max_teams,
    'entry_fee', v_league.entry_fee, 'currency', v_league.currency,
    'current_teams', 1, 'creator_entry_id', v_entry.id
  );
END;
$function$;
