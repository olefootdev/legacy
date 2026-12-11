-- ═══════════════════════════════════════════════════════════════════════════
-- O PLACAR CONFERIDO PELA CUSTÓDIA (revisão de 11/12)
--
-- A custódia já confere o placar do relato contra os planos que o servidor
-- emitiu (validarRelato), mas só gravava o resultado (win/draw/loss). A Legacy
-- League pontuava pelo placar do FILME, que o aparelho manda: dava pra trocar
-- uma derrota por empate ou inflar o saldo. Agora a sombra guarda o placar
-- conferido e a liga exige que o filme bata com ele (server/src/lib/legacyLeague.ts).
-- Nulo nas linhas antigas.
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.evolucao_sombra
  add column if not exists placar smallint[] check (placar is null or (array_length(placar, 1) = 2 and placar[1] >= 0 and placar[2] >= 0));
