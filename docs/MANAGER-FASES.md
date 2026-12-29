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

## Fase 2 — elenco vivo · nota 10 (30/30)

| Item | Onde | Como foi medido |
|---|---|---|
| Idade e declínio | `src/elenco/elencoVivo.ts` (`virarTemporadaDoElenco`), ação `VIRAR_TEMPORADA_DO_ELENCO` | +1 por virada da temporada oficial; quem não tinha idade ganha (20–30, semente); −1 por atributo a partir de 33. |
| Aposentadoria | idem | Aos 38 sai do elenco e da escalação, e o clube recebe o valor de mercado em EXP. Nunca: jogador da foto, Legacy, lendas da Fundação. |
| Academia revela jovens | `revelarJovens` | 1 (nível 1), 2 (2–3), 3 (4+); 16–18 anos; mesmos jovens em todo aparelho; entram como "promessa" com aviso na caixa. Cargo Amador: um nasce joia. A primeira revelação acontece já na primeira abertura. |
| Olheiro semanal (Juvenil+) | `relatorioDoOlheiro` na página do elenco vivo | Até 3 do catálogo Genesis, da linha mais fraca, melhores que o elenco, que você ainda não tem. |
| Propostas da IA | `propostasDaSemana`, `RESPONDER_PROPOSTA_DA_IA`, `PropostasDaIA` (Home e elenco vivo) | 2 por semana; aceitar, recusar, contrapropor (até o teto fecha, acima encerra); expiram na semana seguinte; nunca pelo jogador da foto; nunca vende jogador anunciado/emprestado no mercado entre managers. |
| Papel no elenco | `DEFINIR_PAPEL`, `comMoralDosPapeis` no fim de `FINALIZE_MATCH`/`FINALIZE_QUICK_PLAN` | Titular fora −4 de moral, rodízio fora −1, quem joga ganha (promessa +3). |
| Página | `/clube/elenco-vivo` (atalho no topo do elenco) | Conferida no navegador: jovem revelado, idades, venda pela tela creditou 198 mil EXP. |

Meta do plano ("todo manager ativo recebe pelo menos 1 jovem e 2 propostas por temporada"): garantida por construção — 1+ jovem em toda virada e 2 propostas por semana.

## Fase 3 — metas do conselho e caixa do clube · nota 10 (22/22)

| Item | Onde | Como foi medido |
|---|---|---|
| 3 metas por temporada | `src/clube/conselho.ts` (`metasDaTemporada`), ação `ABRIR_TEMPORADA_DO_CONSELHO` | Vitórias (8 + 2 × cargo), apoio da torcida +10 pontos, projeto (5 jogos de jovens da base, ou 1 estrutura). Uma vez por temporada, com aviso; a anterior vai pro histórico. |
| Confiança 0–100 | `confiancaDoConselho` = 50 + 40 × progresso + forma (±10) | 40 no pior caso, 100 com tudo batido e 5 vitórias. Mexe no patrocínio e no crescimento da torcida. **O dono nunca é demitido** (nenhuma ação de demissão existe). |
| Metas na reputação | `reputacao().metas` (até 15) | 3/3 batidas = 15 pontos. |
| Torcedores | `torcedoresDepois` no fim de cada partida | Vitória +1,5%, empate +0,3%, derrota −1%, ajuste pela confiança; mínimo 100. |
| Caixa semanal | `fecharSemana`, ação `FECHAR_SEMANA_DO_CAIXA` | Bilheteria (jogos × torcedores × 1,5) + loja + patrocínio (cargo × confiança) − folha (OVR² × 0,1). Só rende em semana com jogo; fecha uma vez; o lucro entra no saldo. Iniciante com 5 jogos lucra. |
| Salário real | — | Decisão em aberto do fundador. Padrão adotado: a folha reduz o lucro, **nunca** deixa o clube devendo. |
| Página | `/clube/conselho` (no hub do clube, junto com o Elenco vivo) | Conferida no navegador. |

## Fase 4 — passe e eventos · nota 10 (24/24)

| Item | Onde | Como foi medido |
|---|---|---|
| Passe da temporada | `src/eventos/eventos.ts` (`trilhaGratis`, `nivelDoPasse`), `comXpDoPasse` | 30 níveis de 100 XP; jogar +10, vencer +20, desafio diário +15, clássico +30; recomeça a cada temporada; cada nível resgata uma vez (chave `passe:<temporada>:<nível>`). |
| Trilha premium | `trilhaPremium` | Aparece como "em breve", só visual. Como se paga é decisão em aberto do fundador; não há compra no código. |
| Clássico de domingo | `rivalDoClube`, `comPartidaNosEventos` | Rival fixo por clube; abre no domingo, conta uma vez; vitória paga 15 mil × cargo (até 100 mil), +3% de torcida; retrospecto V/E/D. A partida é de verdade: adversário escolhido + partida rápida (o mesmo caminho da Liga Olé/Legends Cup). |
| Copa de fim de semana (Campeão+) | `copaDepois`, `adversarioDaCopa` | Sábado e domingo, 4 jogos de mata-mata, adversário mais forte a cada fase; empate/derrota elimina; campeão leva 100 mil EXP e troféu na sala; repetir a final não paga de novo. |
| Evento da temporada | `EVENTOS['2026-12-10']` = Festival de Verão (20/12–31/01) | Vitórias na janela contam; marcos 5/15/30 vitórias = 20/50/100 mil EXP. |
| Páginas | `/eventos` e o cartão na Home | Conferidas no navegador. |

## Fase 5 — social e viral · nota 10 (14/14)

| Item | Onde | Como foi medido |
|---|---|---|
| Liga dos amigos | `server/src/lib/ligaDosAmigos.ts`, `GET /api/liga-dos-amigos`, `/manager/liga-dos-amigos` | Você + amigos aceitos (sem repetir) na escada aberta da Legacy League; quem não jogou aparece com 0; a resposta só mostra o clube, nunca o id do manager. |
| Ranking por temporada | mesma rota (`campeoes`) | Campeões das escadas fechadas (cada escada = uma temporada da liga), mais o link pro Best Manager of the Year. |
| Cartões pra compartilhar | `src/social/cartao.ts` (canvas no aparelho), `MarcoCard` na Home | Só texto e cores do jogo: nenhuma foto do manager, nenhum retrato de jogador. Compartilhar do aparelho com imagem; no computador, baixar a imagem. |
| Convite no marco | `src/social/marcos.ts` | Primeira semana, cada cargo, clássico, copa, todas as metas do conselho. O texto leva o link de indicação já existente (`/register/<código>`); sem código, sai sem link. Cada marco aparece uma vez (fica salvo e vai pra nuvem). |
