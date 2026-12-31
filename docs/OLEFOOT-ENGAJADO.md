# Olefoot engajado — quem entra todo dia ganha

Decisão do fundador (10/12/2026). Objetivo: **um jogo engajado**. Premiar quem entra e joga
todos os dias; quem some perde pontos e o time para. Este documento junta as regras novas
com tudo o que já existe no código (varredura de 10/12) e diz o que fica, o que muda e o
que sai.

Status: **proposta — nada implementado ainda.**

---

## 1. As regras novas (palavras do fundador, organizadas)

### 1.1 Legacy League vira a liga principal (e o centro da home)

Motivo: é a única liga que exige o manager **entrar e jogar** (Legacy TV, contra o clube
de outro manager real, com custódia válida). Ela premia quem mais joga e quem vem todo dia.

| Regra | Hoje | Novo |
|---|---|---|
| Partidas que contam pontos por dia | 3 | **10 no máximo** (a 11ª pode ser jogada, mas não soma) |
| Mínimo pra ficar **ativo** | — | **3 partidas no dia** |
| Pontos | 3 / 1 / 0 | 3 / 1 / 0 (igual) |
| Temporada | semana ISO, zera toda segunda | **escada de 0 a 1.000 pontos** (ver 1.2) |
| Divisões | nenhuma | **por faixa de pontos** (ver 1.2) |
| Desempate | pontos → saldo → gols pró → menos jogos | depois dos pontos, **outros desempates** (ver 1.3) |
| Dia sem entrar | nada | **perde 3 pontos × dias seguidos sem entrar** (ver 1.4) |
| Prêmio | nenhum | **por divisão e por dia ativo** (ver 1.5) |

### 1.2 A escada de 0 a 1.000 (divisões por pontos)

Os pontos **acumulam** (não zeram toda semana). A divisão é a faixa em que o clube está.
Proposta de faixas (ajustável):

| Divisão | Pontos |
|---|---|
| Várzea | 0–99 |
| Terrão | 100–249 |
| Acesso | 250–449 |
| Série B | 450–649 |
| Série A | 650–849 |
| Elite | 850–999 |
| **Lenda** | **1.000** (campeão da temporada) |

Conta de ritmo: 10 partidas/dia × 3 pontos = até 30 pontos/dia. Quem ganha tudo chega a
1.000 em ~34 dias; quem joga o mínimo (3/dia, ~50% de vitória) leva meses. Perder pontos
por ausência faz **descer de divisão** — o rebaixamento sai da própria regra, sem tabela
separada.

Quando alguém chega a 1.000: é campeão da temporada, entra na Sala de Troféus e a escada
recomeça (todo mundo volta pra faixa de baixo da sua divisão, ou zera — **decisão aberta**).

### 1.3 Desempate (depois dos pontos)

Na ordem: **dias ativos na temporada** → saldo de gols → gols pró → vitórias contra clubes
de divisão acima → quem chegou primeiro aos pontos. Dias ativos primeiro: quem vem todo dia
fica na frente de quem fez uma maratona num dia só.

### 1.4 Ausência na Legacy League

Dia sem entrar (0 partidas da liga no dia) = perde **3 pontos × o número de dias seguidos
sem entrar**:

| Dias seguidos fora | Perde nesse dia | Perdido no total |
|---|---|---|
| 1 | 3 | 3 |
| 2 | 6 | 9 |
| 3 | 9 | 18 |
| 5 | 15 | 45 |
| 7 | 21 | 84 |
| 10 | 30 | 165 |

A conta zera no primeiro dia em que ele volta a jogar. Pontos nunca ficam abaixo de 0.

### 1.5 Prêmio (proposta — o fundador ainda não fixou valores)

- **Dia ativo** (3+ partidas): bônus de EXP do dia, maior por divisão.
- **Sequência de dias ativos**: multiplicador 7 dias = 1,5×, 14 = 2×, 30 = 3× (o mesmo
  desenho do multiplicador de sequência de vitórias que já existe).
- **Subiu de divisão**: prêmio único por faixa.
- **Chegou a 1.000**: título + prêmio de campeão.

### 1.6 Liga Global continua, mas para quando o dono some

Mesma lógica de hoje (rodadas automáticas no servidor, 4 divisões, Coroa do Dia), com uma
mudança: **se o manager não entra no dia, o time PAUSA** — não joga as rodadas — e **perde
pontos** com a mesma conta da Legacy League (3 × dias seguidos), até ele entrar e
**reativar o time**.

- O adversário de um time pausado ganha por **W.O.** (3 pontos) — quem está presente é
  premiado pela ausência do outro.
- Time pausado não entra na corrida do dia nem no mata-mata das 19h.
- Reativar = entrar no jogo e confirmar o XI (um toque na home: "Reativar o time").

---

## 2. O que já existe no código (varredura de 10/12) e o destino de cada coisa

Legenda: **VIVO** funciona hoje · **MEIO** ligado pela metade · **MORTO** existe mas ninguém chama.

### 2.1 Recompensas por entrar / sequência

| Regra | Números | Status | Destino |
|---|---|---|---|
| Bônus diário de 7 dias (`onboarding/dailyBonus.ts`) | 50 mil → 1 mi EXP + pacotes; zera após 48 h | MORTO (só o dia 1 no onboarding, sem crédito) | **Vira o prêmio de "dia ativo"** da Legacy League (1.5) |
| Bônus de login a cada 3 h / 1 h fim de semana (`engagement/loginBonus.ts`) | 25–400 mil EXP | MORTO (sem botão) | ✅ **Apagado** (fase 5) |
| Check-in (`checkIn.ts`) | grava `lastLoginAt`, conta sessões | VIVO | **Fica** — é o sinal de "entrou" pra Liga Global reativar |
| Missões diárias/semanais (`progression/missions`) | login 3,5 mil, partida 9 mil… | MEIO (a partida Legacy não conta) | ✅ **Ligado** (fase 5): a partida Legacy conta partida, vitória e gols |
| Desafios do dia (`game/dailyChallenges.ts`) | 3/dia, 1–3,5 mil EXP | VIVO (contador de sequência sempre 0) | **Fica**; a sequência passa a ser a de dias ativos |

### 2.2 Por partida / volume

| Regra | Números | Status | Destino |
|---|---|---|---|
| Sequência de vitórias (`quickMatchStreak.ts`) | 3=1,5× · 5=2× · 7=2,5× · 10=3× | VIVO | **Fica** (vale nas partidas Legacy) |
| Desafios de sequência da semana (`quickStreakChallenges.ts`) | 3 mil / 10 mil / 30 mil | MEIO (não dá pra resgatar no Classic/TV) | ✅ **Botão de resgate ligado** no fim da partida Legacy (fase 5) |
| Bônus de desempenho (`quickPerformanceBonuses.ts`) | 38–120 | VIVO | Fica |
| Limite da Legacy League (`LIMITE_POR_DIA`) | 3/dia | VIVO | **Vira 10/dia contando pontos** |

### 2.3 Castigo por ausência

| Regra | Números | Status | Destino |
|---|---|---|---|
| Faixas de ausência (`engagement/absencePenalty.ts`) | 12/24/36/48/72 h: treino para, fôlego não volta… | MEIO (risco de lesão, evolução, mercado e saída de craque nunca são lidos) | **Fica e se completa**; os efeitos mortos ou se ligam ou saem |
| Torcida cai ao voltar (`absenceEffects.ts`) | −2/−4/−8 | VIVO | Fica |
| Torcida no catch-up (`worldCatchUp.ts`) | ausência **sobe** +0,4 | VIVO, **invertido** | ✅ **Corrigido** (fase 5): ausência longa −0,4; volta curta não mexe |
| Escore de engajamento zera após 48 h (`engagementScore.ts`) | só no aparelho | MEIO | Ver 2.5 |

### 2.4 Ligas

| Liga | Hoje com ausente | Destino |
|---|---|---|
| Liga Global | **joga sozinha pra sempre**; mantém o bônus de engajamento antigo; prêmio só é pago quando o dono abre o app | **Pausa + perde pontos + W.O.** (1.6) |
| Legacy League | ausente joga pelo **plano salvo** quando outro o enfrenta | Fica (o rival sempre tem adversário); mas o ausente **não ganha pontos** com isso |
| Ligas locais | GameSpirit joga e paga EXP cheio ao ausente | ✅ **Fase 5:** a jornada que o GameSpirit joga pelo ausente não paga mais EXP nem prêmio de troféu (a tabela segue andando). Já estavam fora do menu LIGAS; apagar o sistema inteiro fica pra depois (calendário, ranking e troféus leem dele) |
| Liga Olé / Legends Cup | sob demanda, sem regra de presença | Ficam como modos de campanha; contam como "entrou" pra Liga Global |

### 2.5 Ranking e escore

| Regra | Problema | Destino |
|---|---|---|
| Bônus de engajamento na Liga Global: +até 20 OVR | o aparelho escreve, o servidor nunca baixa: **ausente fica com o bônus pra sempre**; máximo real é 55 (+11) porque metade dos termos nunca mexe | **Trocar** por "dias ativos" calculados no servidor |
| Ranking mundial (pontos + overall + engajamento) | infla quem sumiu | Usar dias ativos |
| Club Power (+1 OVR a cada 150 jogos/60 vitórias) | ausente acumula jogando sozinho | Com a pausa, deixa de acumular |

### 2.6 Lembretes

| Regra | Status | Destino |
|---|---|---|
| Ganchos de sequência/partida (`quickHooks.ts`) | MORTO | ✅ **Apagado** (fase 5) — os avisos já vivem no herói da home e no Hub (fase 2) |
| Aviso por e-mail do servidor (`notify_manager_by_email`) | a função não existe nas migrações — pode estar falhando calada | Conferir no banco |
| Push no celular | não existe | Fora deste plano (próximo passo) |

---

## 3. "Entrou no dia" — a definição única

Hoje cada sistema mede presença de um jeito. Proposta: **um relógio só, dia de BRT (00:00–23:59, horário de Brasília)**, e três níveis:

| Nível | O que é | Vale pra |
|---|---|---|
| **Entrou** | abriu o jogo (check-in) | reativa o time na Liga Global; desafios e missões |
| **Jogou** | 1+ partida Legacy (TV ou Classic) | não perde pontos na Legacy League |
| **Ativo** | 3+ partidas da Legacy League | prêmio do dia, sequência de dias ativos, desempate |

Tudo calculado e guardado **no servidor** (a tabela de partidas da Legacy League já tem a
custódia; a Liga Global ganha um `ultimo_dia_presente`), pra ninguém editar no aparelho.

---

## 4. Home

A Legacy League vira o herói da home: posição na escada, divisão, **"hoje: 1 de 3 pra ficar
ativo · 10 contam"**, sequência de dias ativos, e o aviso de quanto se perde amanhã se não
jogar. O ingresso da Liga Global fica abaixo, com o estado (jogando / pausado).

---

## 5. Fases de implementação (proposta)

1. **Servidor da Legacy League**: 10/dia contando pontos, escada 0–1.000, divisões por faixa,
   desempates, perda por ausência (job diário), dias ativos.
2. **Home e LIGAS**: Legacy League como herói; contador do dia; avisos.
3. **Liga Global**: presença no servidor, pausa, perda de pontos, W.O. pro adversário; troca
   do bônus de engajamento por dias ativos.
4. **Prêmios**: dia ativo (o bônus de 7 dias renasce aqui), sequência, subida de divisão,
   campeão.
5. **Limpeza**: apagar o bônus de login de 3 h e as ligas locais; corrigir a torcida
   invertida; ligar missões e desafios de sequência nas partidas Legacy.

## 6. Decisões do fundador (10/12) — valem sobre o que está acima

1. **1 partida no dia já deixa o manager ativo** (não perde pontos e conta como dia ativo).
   O "mínimo de 3" sai.
2. **Da 11ª partida em diante não soma pontos** no dia (pode jogar; trava dura em 30 por
   segurança contra abuso).
3. **Reativar o time na Liga Global = abrir o jogo e ganhar 1 partida.**
4. **Prêmios em EXP** (valores na seção 7).
5. **Virada do dia = Brasília** pra tudo (UTC−3).

6. **Chegou a 1.000 (decidido em 10/12):** o primeiro a chegar fica em primeiro, é o campeão
   e leva o **troféu da Lenda**; a escada **zera pra todo mundo** e uma nova começa (E1, E2, …).
   Feito: tabela `legacy_league_escadas` (migração `20261210140000_legacy_league_escadas.sql`),
   o servidor fecha a escada na partida que cruza 1.000 (e na leitura, se escapou) e abre a
   próxima; o troféu aparece na Sala de troféus. Os prêmios do dia não pagam duas vezes no dia
   da virada; subida de divisão volta a pagar na escada nova.

## 7. Prêmios em EXP (proposta de valores)

| Prêmio | Quando | EXP |
|---|---|---|
| Dia ativo | 1ª partida válida do dia | 5 mil × divisão (Várzea 1 … Elite 6) |
| Dia cheio | 10ª partida válida do dia | 25 mil |
| Sequência de dias ativos | 7 / 14 / 30 dias seguidos | 50 mil / 150 mil / 500 mil |
| Subiu de divisão | primeira vez na faixa | Terrão 50 mil · Acesso 100 mil · Série B 200 mil · Série A 400 mil · Elite 800 mil |
| Campeão da escada | chegou a 1.000 | 5 milhões + troféu |

**Feito (fase 4, 10/12).** As regras estão em `server/src/lib/legacyLeague.ts` (`linhaDaEscada` → `premios`,
`proximosPremios`), com os testes em `npm run test:legacy-league`. Cada prêmio tem uma chave única na escada
(`dia_ativo:2026-12-10`, `sequencia:7:<dia>`, `subiu:terrao`, `campeao`) e o servidor o credita como uma
linha de `wallet_credits` com `reason = 'legacy_league:E1:<chave>'`. O índice único
`wallet_credits_legacy_league_premio_uq` (migração `20261210130000_legacy_league_premios.sql`) impede que a
mesma chave seja paga duas vezes. O celular recebe o EXP pelo `claim_pending_wallet_credits` de sempre, logo
depois da partida. O dia ativo paga conforme a divisão em que o dia começou (a Lenda paga como a Elite). A
subida de divisão paga só na primeira vez em cada faixa, mesmo que o time caia e volte. O troféu da Lenda
ainda não foi feito: hoje só existe o selo "primeiro a chegar a 1.000" na página da liga.

## 8. Virada de temporada (10/12) — tudo recomeça do zero

Decisão do fundador: zerar todas as ligas e recomeçar pontos e conquistas do zero a partir de hoje. Só pontos
e conquistas: o EXP, o elenco, o clube e as contas ficam.

- **Aparelho** (`src/game/temporada.ts`): todo save carrega a marca `temporada`. Um save com outra marca (ou
  sem marca) perde ao carregar os campos de `CAMPOS_DA_TEMPORADA` — tabela e calendário da liga, resultados,
  troféus, títulos da Liga Ole e do Legends Cup, recordes, sequências, desafios, rankings, ligas Classic/Fast,
  marcos da Liga Global, pontuação do manager, renome e os números da temporada dos jogadores — e a
  hidratação os recria como num clube novo. O snapshot do servidor sem a marca (`onboarding_flags.temporada`)
  não devolve pontos no merge, e o ranking das ligas locais ignora linhas sem a marca.
- **Servidor** (`supabase/manual-patches/20261210_virada_de_temporada.sql`): uma transação que copia tudo pro
  schema `arquivo` (tabelas `t0_*`), zera os times da Liga Global, apaga jogos/rodadas/lances e deixa a liga
  em `waiting_teams` (o motor monta a temporada nova às 05:30 de Brasília), recomeça a escada da Legacy League
  em E1, tira os prêmios da Legacy já pagos da trava de "uma vez só" e zera os pontos dos saves.
- Prêmios de campeão e do mata-mata da Liga Global ainda não resgatados **continuam valendo** (é EXP devido).
- Pra uma próxima virada: trocar `TEMPORADA_ATUAL` e rodar um SQL do mesmo molde. `npm run test:temporada`.

### Virada de 2027 e jogo fechado até 03/01/2027, 10:10 (Brasília)

- `TEMPORADA_ATUAL = '2027-01-03'`. Zeram pontos, ligas, títulos e recordes; ficam EXP, BRO, elenco, compras, Respeito e medalhas.
- **Porta em três lugares**, todas abrem pela hora: site (`src/lancamento/`), servidor (`server/src/lib/lancamento.ts`) e banco
  (`lancamento.portao`, roda antes de cada pedido da API). Só pedidos do site do jogo são barrados; carteira e REVELA seguem no ar.
- **SQL**: `supabase/manual-patches/20261231_fechar_ate_3_de_janeiro.sql`. Copia tudo para `arquivo.t1_*`, pausa a Liga Global, zera e agenda
  a abertura (`olefoot-abrir`), que zera as ligas de novo e religa o relógio. Contas liberadas: tabela `lancamento.liberados`, nunca no código.
- `npm run test:lancamento`. Ver a tela em dev: `?portao=1`.

## 9. Revisão antes de abrir (11/12)

- **Placar conferido:** a sombra da custódia guarda o placar (`evolucao_sombra.placar`, migração
  `20261211100000`) e a Legacy League exige que o filme bata com ele — derrota não vira empate, saldo não infla.
- **Os 5 milhões:** só pra quem ficou gravado como campeão ao fechar a escada (`pagarCampeao`). Chegar a 1.000
  depois que ela fechou não paga.
- **Adversário da liga:** o quick-plan de uma partida da liga (seed `…-LL<id>`) confere que a partida é do
  manager, que os 11 de fora são do elenco do adversário sorteado, e os atributos contra as fichas dele.
- **Marcos da Liga Global:** depois da virada não há "retroativo" — todo marco atingido paga.
- Ficou pra depois (menor): a meia-noite antes do tick, a escada errada se o banco falhar por um instante,
  e a sequência de dias que recomeça quando a escada fecha (decisão do fundador).
