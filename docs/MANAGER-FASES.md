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
