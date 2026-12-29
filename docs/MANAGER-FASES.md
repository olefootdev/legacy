# Olefoot engajado — as fases do manager

Plano: "Olefoot engajado — de Fraldinha a Best Manager" (doc no Claude, 29/12/2026).
Régua: `npm run test:manager-fases` (`FASE=n` roda uma só). A nota da fase = itens que passam / total × 10;
uma fase só fecha com 10.

## Fase 0 — consertar o que existe (29/12) · nota 10 (25/25)

- **Loja.** Os pacotes cobravam e diziam "entrega em desenvolvimento". Agora o pacote sorteia jogadores do catálogo
  Genesis que o clube ainda não tem (`src/game/pacotesDaLoja.ts`); o reducer só cobra se vierem os jogadores certos
  (quantidade, OVR mínimo, sem repetir). O catálogo Genesis de hoje vai até OVR 50, então os três pacotes (65+, 72+, 84+)
  ficam escondidos até o catálogo ter jogadores desse nível — nada de vender promessa que não chega.
- **Reembolso.** Quem pagou um pacote antes recebe o valor de volta ao abrir o jogo, uma vez (lançamento
  `reembolso-pack-<id>`, tipo `REFUND`).
- **Missões.** A página lia o cargo de um store que ficava sempre em 0 (tudo acima de Fraldinha travado). Agora lê o EXP
  da carreira do save. O pagamento vai por `CLAIM_MISSION_REWARD` com uma chave por resgate (`chaveDoResgate`: diária por
  dia, semanal por semana, o resto para sempre) guardada em `missoesResgatadas` — no save e no servidor
  (`onboarding_flags.missoesResgatadas`, união entre aparelhos). Recarregar não paga de novo. O progresso das missões fica
  salvo no aparelho (`olefoot-missoes-v1`).
- **Sequência dos desafios diários.** Contava sempre 0. Agora soma um por dia (Brasília) em que o manager resgata pelo
  menos um desafio e zera se pular um dia.
- **Renome do clube** aparece na página do manager (título, próximo título, último feito).
- **Rota morta** `/ligas-locais` vira redirecionamento para `/ligas`.
- O bônus de 7 dias continua fora: pela decisão de 10/12 ele virou o prêmio de dia ativo da Legacy League.
- O troféu da Lenda já existia (Sala de troféus).

## Fase 1 — carreira que conta · nota 10 (31/31)

| Item | Onde | Como foi medido |
|---|---|---|
| Uma vantagem por cargo (8) | `src/carreira/carreira.ts` (`vantagens`, `temVantagem`, `vantagemNoAr`) | 8 em ordem; Fraldinha tem a semana guiada, Juvenil ganha o olheiro. As que dependem das fases 2–4 aparecem como "em breve". |
| Reputação 0–100 | `reputacao()` — forma 35 + renome 25 + conquistas 25 + metas do conselho 15 | 0 no começo, 100 com tudo no máximo; cai com derrotas; troféu da Lenda conta. |
| Histórico da carreira | `semPontosDeTemporadaVelha` guarda `resumoDaTemporada` em `carreiraHistorico` antes de zerar | Sobrevive à virada, a recarregar o save e vai pra nuvem (`onboarding_flags`); não duplica. |
| Primeira semana guiada | `PrimeiraSemanaCard` (Home e Carreira), `INICIAR_PRIMEIRA_SEMANA`, chaves `semana1:dN` | 7 tarefas, uma abre por dia; só conta o que acontece depois de abrir (marca do contador); paga uma vez; troféu na sala. |
| Manager do Mês e Best Manager of the Year | `server/src/lib/premiosDoManager.ts`, `GET /api/premios-do-manager` | Teto de 30/dia, dia de Brasília, +300 por Lenda, empate pra quem chegou antes, um por divisão, 100 mil → 700 mil EXP no mês, 10 milhões no ano; pagamento único pelo índice de `wallet_credits`. |
| Cerimônia | `CerimoniaDePremios` na Home | Abre uma vez por período fechado; mostra o que você ganhou. |
| Página da carreira | `/manager/carreira` (o botão "Plano" do Manager leva pra lá) | Cargo, reputação, avisos, semana, vantagens, premiação, histórico. |
| Avisos no celular | `public/sw-avisos.js`, `src/carreira/avisos.ts`, `server/src/routes/push.ts`, `server/src/lib/avisos.ts`, `.github/workflows/avisos.yml` | 18h30 mata-mata; 20h só pra quem não jogou; nunca duas vezes no dia. |

**Para ligar os avisos (passos do fundador):**
1. Aplicar a migração `supabase/migrations/20261229120000_push_inscricoes.sql`.
2. No Render (olefoot-server → Environment): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (gerar com `npx web-push generate-vapid-keys`) e `OLEFOOT_CRON_SEGREDO` (qualquer texto longo).
3. No GitHub (Settings → Secrets → Actions): `OLEFOOT_MOTOR_URL` = `https://olefoot-server.onrender.com` e o mesmo `OLEFOOT_CRON_SEGREDO`.
Sem esses passos o botão de avisos simplesmente não aparece; nada quebra.
