
CREATE OR REPLACE FUNCTION public.tick_all_pending_premium_leagues()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_league RECORD;
  v_now_ms bigint;
  v_count integer := 0;
  v_results json[] := '{}';
  v_started integer := 0;
BEGIN
  v_now_ms := extract(epoch from now())::bigint * 1000;

  -- 1. Tick ligas live com rodada pendente
  FOR v_league IN
    SELECT id FROM premium_leagues
    WHERE status = 'live' AND next_round_at_ms IS NOT NULL AND next_round_at_ms <= v_now_ms
    ORDER BY next_round_at_ms
    LIMIT 10
  LOOP
    v_results := array_append(v_results, tick_premium_league(v_league.id));
    v_count := v_count + 1;
  END LOOP;

  -- 2. Auto-start ligas lotadas que não foram iniciadas (failsafe)
  FOR v_league IN
    SELECT id FROM premium_leagues
    WHERE status = 'open' AND current_teams >= max_teams
    LIMIT 5
  LOOP
    PERFORM start_premium_league(v_league.id);
    v_started := v_started + 1;
  END LOOP;

  RETURN json_build_object('processed', v_count, 'auto_started', v_started);
END;
$function$;
