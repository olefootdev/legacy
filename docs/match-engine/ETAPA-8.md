# Etapa 8 — Três níveis de simulação (Liga Global) · nota 9,3 (07/12)

Roteiro: `docs/match-engine/ROADMAP.md`. A Etapa 9 (Estúdio Unreal) está "fora deste ciclo": esta é a última etapa
antes do teste final do fundador.

## Como era (o que a etapa achou)

Três caminhos de fundo, nenhum determinístico, cada um com a sua regra:

| Onde | O que faz | O problema |
|---|---|---|
| IA × IA na liga do aparelho (`simAiVersusAi`, `src/match/leagueStandingsPatch.ts`) | "força" = pontos e gols na tabela, mais `Math.random`; todo empate sai de um galho (0–0, 1–1, 2–2) | o líder ganha por ser líder; o mesmo jogo muda de placar a cada abertura do app |
| a partida do usuário ausente (`advanceMatchToPostgame`, `runMatchMinute` + GameSpirit, modo auto) | o motor de fundo antigo | **0,5 gol por partida, o adversário faz 0,05, e o usuário ganha 49–54% com qualquer diferença de força** (medido, abaixo) |
| Liga Global (`supabase/functions/global-league-tick`, Edge, e o espelho `server/src/services/globalLeague/simulate.ts`) | com escalação sincronizada, motor por setor; sem, Poisson λ = 1,4 ± (d + 3)/16 com `Math.random` | perto do motor em forças iguais; exagera o favorito nas pontas (o mais fraco cai no piso de 0,2 gol) |

## O que mudou

### Os três níveis (`server/smartfield/niveis.py`)

- **Completa:** o motor de posses inteiro, para a partida que o jogador vê ou comanda. Não mudou.
- **Instantânea:** `nivel: "instantanea"` na entrada. O mesmo motor, sem cadeia de lance e sem prova de causa,
  devolvendo só o que a rodada guarda (`niveis.enxuto`: placar, gols/pênaltis/cartões/lesões, números do jogo, o
  melhor em campo).
  - O placar e os eventos que contam são **os mesmos da completa** na mesma semente.
  - O plano cai de **174 KB para 1,9 KB**.
  - O tempo **não** cai para a meta do roteiro (< 5 ms). Medido com cProfile: cadeia, momento decisivo, beats do
    analista, nomes de skill e narração somam < 2% do motor. O custo (~45 ms) é o miolo das posses, e uma posse por
    minuto (o modo antigo, 22 ms) muda o placar médio (300 partidas por diferença: 2,50 gols em vez de 2,83 em forças
    iguais; o favorito de +20 ganha 75% em vez de 92%), o que o roteiro não deixa. Chegar a 5 ms é portar o miolo para código compilado: não é desta etapa.
- **Só placar:** `server/src/lib/partida/soPlacar.ts`, puro e sem importações (como o `placar.ts`): o aparelho e o
  servidor usam o mesmo arquivo.
  - **A curva é a do motor.** Os gols médios de cada lado por diferença de força foram medidos no motor de posses
    (times gerados em volta da força, `niveis.time_da_forca`; 800 partidas por diferença, −20 a +20;
    `server/smartfield/niveis_curva.json`, regravável com `estudo_niveis.py --curva`). O log da média é uma
    parábola na diferença; os coeficientes são o ajuste por mínimos quadrados.
  - **Cada partida tem o seu fio de sorteio:** a chave competição|casa|fora|data vira a semente (FNV-1a + mulberry32).
    O placar não depende da ordem das partidas, de quantas rodaram antes, nem da tabela.

### Ligado

- **IA × IA na liga do aparelho:** `simAiVersusAi` agora é o só placar, com a força de cada time
  (`syntheticOpponentStrength`, a mesma que o jogo já usava para os adversários) e o fio liga|casa|fora|kickoff.
- **A partida do usuário ausente** (o fundador mandou trocar em 07/12): `src/match/ausenteSoPlacar.ts`, chamado em
  `processLeagueSchedule.ts`.
  - O **placar** é o do só placar, com a força do elenco do usuário (`selectEffectiveTeamStrength`: overall médio dos
    titulares menos fadiga, contrato e moral) contra a do adversário, e o fio liga|casa|fora|kickoff.
  - O `runMatchMinute` continua rodando para o resto: fadiga, lesões, cartões, notas e passes do elenco.
  - Os gols dele são apagados e os do só placar entram no lugar, um evento por gol. O autor é sorteado no mesmo fio,
    entre os titulares em campo (atacante pesa 5, meia 3, defensor 1, goleiro nunca), para a ficha da temporada contar
    os gols certos.
  - Antes: 0,5 gol por partida, o adversário fazia 0,05, e o ausente ganhava 50% com qualquer força, sem quase nunca
    levar gol. Agora o EXP do ausente segue o placar do motor (perde mais quando é mais fraco, faz mais gols).

### Não ligado (decisão do fundador)

- **A Liga Global (Edge)** é a autoridade em produção, tem o modelo por setor com escalação real, e publicar a Edge é do
  fundador. A fórmula de fallback dela foi só medida (abaixo).

## As réguas (revisão de desenvolvedor sênior)

### Só placar (`npm run test:so-placar`)

1. **Igual ao motor** (20.000 partidas por diferença):

| Diferença | Vitória da casa (só placar / motor) | Empate | Gols casa | Gols fora |
|---|---|---|---|---|
| −20 | 7,3 / 6,4 | 15,2 / 15,6 | 0,61 / 0,63 | 2,44 / 2,43 |
| −10 | 20,8 / 19,9 | 23,5 / 24,0 | 1,00 / 0,94 | 1,77 / 1,76 |
| −5 | 31,5 / 27,6 | 25,5 / 27,5 | 1,24 / 1,23 | 1,49 / 1,56 |
| 0 | 43,4 / 42,9 | 25,3 / 26,1 | 1,53 / 1,57 | 1,27 / 1,28 |
| +5 | 56,2 / 56,0 | 22,9 / 26,0 | 1,87 / 1,93 | 1,05 / 1,03 |
| +10 | 68,5 / 70,0 | 18,3 / 18,2 | 2,28 / 2,32 | 0,89 / 0,88 |
| +20 | 86,5 / 85,4 | 9,5 / 11,1 | 3,17 / 3,10 | 0,62 / 0,63 |

   Pior: vitória 3,9 pp, empate 3,1 pp, gols 0,07 (metas ±5 pp e ±0,15; o desvio da curva do motor é ~1,6 pp). ✓
2. **O fio é da partida:** mesma partida = mesmo placar (380 partidas, duas vezes); a rodada de trás pra frente dá o
   mesmo; a tabela (líder com 27 pontos × lanterna com 0) não muda nenhum placar; outra data dá outro sorteio
   (359/380 mudaram: o returno não repete o turno). ✓
3. **Uma liga inteira** (20 times, forças 68–83, turno e returno, 50 temporadas): 2,88 gols por partida, 44,3% de
   vitória da casa, 22,8% de empates — dentro das metas da bancada (2,555–3,123 e 41,8–48,4%, medidas [OF];
   empates 22–30%, orientação). ✓
4. **A partida do ausente.** Antes, o `runMatchMinute` sozinho (modo auto, 300 partidas por diferença, sem nota):

| Diferença | Vitória da casa | Empate | Gols |
|---|---|---|---|
| −10 | 49,3% (motor 19,9) | 45,3% (motor 24,0) | 0,49 × 0,05 (motor 0,94 × 1,76) |
| 0 | 53,7% (motor 42,9) | 39,3% (motor 26,1) | 0,54 × 0,07 (motor 1,57 × 1,28) |
| +10 | 54,3% (motor 70,0) | 41,0% (motor 18,2) | 0,54 × 0,05 (motor 2,32 × 0,88) |

   Agora, com o só placar por cima (300 por diferença, metade em casa e metade fora, pelo lado do usuário): −10 → 18,3%
   de vitória, 0,92 × 2,07 gols; 0 → 35,0%, 1,41 × 1,47; +10 → 59,0%, 2,03 × 1,00. Em 900 partidas: placar = só
   placar, um evento por gol, 1.311 gols do usuário com autor em campo e nenhum do goleiro, cartões e lesões do
   `runMatchMinute` intactos, mesmo resultado na segunda vez. ✓

   **No caminho de verdade** (`processLeagueScheduleDue` no app, liga de 10 times, elenco de 18 elegível, temporada
   inteira duas vezes): 45/45 partidas resolvidas, as duas vezes iguais; o usuário fez 9 jogos (5V 3E 1D, 24 × 11) e
   os 24 gols estão na ficha da temporada, em 7 jogadores (atacantes 13, meias 8, defensores 3). ✓

5. **A fórmula da Liga Global** (Edge, sem escalação sincronizada; conta exata, sem nota): forças iguais 46,1% /
   24,8% (motor 42,9 / 26,1); +20: 90,7% e 0,20 gol do visitante (motor 85,4% e 0,63); −20: 3,5% (motor 6,4).

### Instantânea (`npm run estudo:niveis`, 200 partidas)

| Item | Medido | Meta |
|---|---|---|
| mesmo placar e eventos que contam da completa | 200/200 | 100% ✓ |
| tamanho do plano | 174 KB → 1,9 KB | < 1/10 ✓ |
| tempo (p95) | completa 51,6 ms · instantânea 44,1 ms | < 5 ms ✗ |
| determinismo | ok | ✓ |

### Bateria (tudo verde, 07/12)

`tsc` do app e do servidor; `test:so-placar`; `estudo:niveis`; `test:motor-posses`; `test_cadeia_lances`;
`test:plano-salvo`; `test:prova-de-causa` (p95 93,8 ms, rodada sozinha); `test:custodia` 31/31; `test:uma-verdade`
14/14; `test:quick-engaged`.

### Partida no painel (`/dev/partida-inteira?seed=etapa8&modo=relampago`)

Da abertura ao apito final sem travar: **1×0** (gol de Adrien Ayo, MVP 7,3), posse 52/48, 17 × 18 finalizações,
6 × 7 defesas, 2º tempo refeito no servidor. Console: só os erros de sempre do ambiente de dev (Supabase 401 e
websocket sem login, `navigator.vibrate` antes do toque); nada novo. Achado e corrigido: a tela final escrevia
"decisãões" (`QuickPlanPlayer.tsx`, o plural era colado na raiz).

### A nota

| Critério | Nota |
|---|---|
| Só placar igual ao motor (vitória, empate, gols, nas 7 diferenças) | 10 |
| Fio por partida e determinismo (ordem, tabela, data) | 10 |
| Liga inteira dentro da bancada | 10 |
| Instantânea: mesmo placar, 1/90 do tamanho — mas **não** 5 ms | 7 |
| Ausente trocado para o só placar (gols com autor, testado no caminho real); Liga Global medida (Edge é do fundador) | 9 |
| Bateria verde + partida inteira no painel | 10 |

Média: **9,3**.

## O que fica aberto

- **O EXP do ausente** agora segue o placar do motor: quem tem elenco mais fraco perde mais e ganha menos EXP do que
  antes (antes ganhava metade das partidas com qualquer elenco). A fórmula do EXP não mudou.
- **A Liga Global (Edge):** o fallback sem escalação poderia usar a mesma curva do motor (o `soPlacar.ts` cabe na Edge
  como cópia, com um teste de igualdade, como o `_dnaModel.ts`). Publicar é do fundador.
- **A instantânea em 5 ms:** portar o miolo das posses (numba, Rust ou um TS enxuto). Hoje 44 ms; uma rodada de 10
  partidas leva meio segundo.
- **Ninguém chama a instantânea ainda.** Ela fica pronta para a rodada da Liga Global com escalação real; o lugar é a
  Edge, e isso é a mesma decisão acima.

## Nota da Etapa 8: **9,3 / 10**
