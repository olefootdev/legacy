-- ═══════════════════════════════════════════════════════════════════════════
-- LIGA GLOBAL — PRESENÇA, PAUSA E AUSÊNCIA (fase 3 do Olefoot engajado,
-- docs/OLEFOOT-ENGAJADO.md). Regras em server/src/lib/ligaGlobalPresenca.ts
-- (cópia em supabase/functions/global-league-tick/_presenca.ts).
--
--   presenca_dia           último dia (Brasília) em que o manager entrou
--   ausencia_aplicada_ate  até que dia a perda já foi cobrada (idempotência)
--   pausado_desde          time pausado (W.O. pro adversário) até ganhar 1 partida
--   perdidos_por_ausencia  total de pontos perdidos por ausência
--
-- Todo time existente começa PRESENTE hoje: ninguém é pausado pela chegada da
-- regra. Só o servidor escreve (service role; a tabela já está trancada).
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.global_league_teams
  add column if not exists presenca_dia date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  add column if not exists ausencia_aplicada_ate date,
  add column if not exists pausado_desde date,
  add column if not exists perdidos_por_ausencia integer not null default 0 check (perdidos_por_ausencia >= 0);

create index if not exists global_league_teams_pausados on public.global_league_teams (pausado_desde) where pausado_desde is not null;

do $$
begin
  if exists (select 1 from public.global_league_teams where pausado_desde is not null) then
    raise exception 'a migração pausou alguém — todo time existente tem de começar jogando';
  end if;
  raise notice 'verificação: ok';
end $$;
