-- ═══════════════════════════════════════════════════════════════════════════
-- LEGACY LEAGUE — prêmios em EXP (docs/OLEFOOT-ENGAJADO.md §7)
--
-- O servidor credita cada prêmio da escada como uma linha de wallet_credits
-- com reason = 'legacy_league:<escada>:<chave>' (ex.: 'legacy_league:E1:dia_ativo:2026-12-10').
-- O celular recebe pelo caminho de sempre (claim_pending_wallet_credits).
--
-- Este índice é a trava: a mesma chave nunca entra duas vezes pro mesmo
-- manager, nem com dois pedidos ao mesmo tempo.
-- ═══════════════════════════════════════════════════════════════════════════

create unique index if not exists wallet_credits_legacy_league_premio_uq
  on public.wallet_credits (user_id, reason)
  where reason like 'legacy_league:%';
