# Estudo da cronologia da partida — 15/12

Pedido do fundador: "gravar uma partida inteira e assistir repetidamente como uma analista de mecânica de jogo — a
lógica dos eventos, não o 3D. Bola atravessando o campo, goleiro pulando sem bola chegando, eventos desconexos.
O jogador gosta de ver a construção da jogada."

## Como foi feito

- **Uma partida inteira gravada quadro a quadro**, do apito ao fim, no ritmo normal (1×, modo Estendido, cabine 3D
  ligada, sem pular nada), na página `/dev/partida-inteira?seed=estudo30`, com o servidor local.
  - Resultado: 0 × 2, com 285 s de tela e 7.790 quadros.
  - Cada quadro guarda o que o 3D recebe: os 22 jogadores, a bola (altura inclusive), quem está com ela, o voo da bola
    (de quem, para quem, chute/passe/ponte/rolando sozinha), a defesa do goleiro, os toques agendados e os cortes.
  - Também ficaram gravados todos os quadros do servidor: minuto, lance, gol, posse planejada e trecho do diretor.
- **31 passadas automáticas sobre a mesma gravação**, cada uma olhando um defeito. Entre elas:
  - bola que salta, velocidade de passe, bola que atravessa o campo, voo sem chutador, bola que chega no vazio;
  - dono longe da bola, troca de dono sem contato, como a posse vira;
  - goleiro (defesa sem chute, mergulho cedo, bola que não vem);
  - lance × campo, gol × rede, construção antes do chute;
  - tempo morto, jogador que teleporta, toques agendados que não saem, relógio.
- **Revisão manual, segundo a segundo, de 8 trechos** (todos os gols, defesas e chutes, intervalo, 2º tempo).
- **A regra do mergulho do goleiro do 3D foi reaplicada** em cada toque gravado, para ver quando ele voa.

Os scripts estão no scratchpad da sessão (`assistir.mjs`, `trecho.mjs`, `goleiro3d.mjs`, `numeros.mjs`). Viram régua
permanente se aprovado (ver o fim deste documento).

## O que a partida mostrou, em números

| O que | Nesta partida |
|---|---|
| Minutos que o diretor pula ("ponte") | **58 de 90**. Sequências: 2'–9', 11'–18', 25'–29', 35'–41', 47'–52', 55'–59', **61'–69'**, 72'–76' |
| Passes de propósito para o **adversário** (o alvo do passe é do outro time) | **8** |
| Bola "dada" a um jogador a **mais de 8 m** dela, sem a bola andar | **15** (até 47 m) |
| Bola rolando **sozinha**, sem ninguém chutar | **7**. A maior: **92 m**, da pequena área do OLE até a área rival, em 3,5 s |
| Goleiro **mergulhando sem chute** | **3**: uma ponte, um passe para o lado, um cruzamento |
| Placar muda **antes** da bola entrar | **0 na tela** (o placar do plano chega 4–7 s antes, mas o campo só mostra quando a bola entra — conferido depois) |
| Lance de chute em que **nenhum chute sai** no campo | 2 de 7 |
| Lance que começa a **31–38 m** de onde a bola está | 2 de 7 |
| Passes de zagueiro/goleiro no plano do servidor | **37%** das ações (132 de 355) |
| Passes zagueiro↔zagueiro/goleiro no campo | 28 de 74 |
| Tela com a bola **parada** e o jogo "rolando" | **77 s de 285 (27%)** |

## A cronologia: o que a torcida vê e por que fica desconexo

### 1º gol (19'–20') — o lance inteiro em ordem

1. **19'**: a posse planejada do rival tem 10 ações. São **9 passes entre os dois zagueiros** (zag1↔zag2) e um
   lançamento.
2. O zagueiro rival dá um **lançamento de 69 m direto para o zagueiro do OLE**, um passe para o adversário que
   atravessa o campo em 2,7 s.
3. Com a bola ainda no ar, **corta** para o 20' (outra posse, que começa num impedimento).
4. **20'**: o OLE troca um passe entre zagueiros. De repente, **a bola passa a ser do atacante rival, que está a 47 m
   dela**. A bola fica parada no chão por 3 s, durante a chamada e a decisão, enquanto ele atravessa o campo correndo.
   Os zagueiros do OLE ficam olhando.
5. O gol chega do plano e só então a jogada do gol é encenada: ponte, roubada, chute. O placar da tela espera a bola
   entrar (4 s depois) — isso está certo.

O torcedor vê um lançamento para ninguém, um corte, a bola parada com um atacante vindo de longe e só então o gol. Cada peça faz sentido sozinha, mas a ordem é desconexa.

### 23'–30' — a bola que atravessa o campo e a falta que não aparece

- **23'**: o plano do rival termina num chute do volante. No campo não sai chute: a bola **rola sozinha 45 m**, do
  meio-campo até a linha de fundo do OLE, e corta para o tiro de meta.
- **24'**: lance de chute do OLE. Enquanto o 3D mostra esse chute, o relógio **corre do 24' ao 29'**.
- **30'**: o plano termina numa falta. No campo **não há falta**: a bola **rola sozinha** 20 m até o lugar da falta, e
  então corta.

### 34'–41' — pingue-pongue de zagueiros, roubada mágica e 7 minutos num chute

- **34'**: posse planejada com **9 passes entre zag1, zag2 e o goleiro**. No campo são passes de 12 m em 0,3 s,
  a **40 m/s**, mais rápido que um chute.
- A bola aparece **no pé do atacante rival, dentro da área do OLE, sem disputa**. Ele toca e o ponta chuta (defesa).
- Durante esse chute o relógio vai do **35' ao 41'**.

### 43'–45' — 16 segundos de nada e a posse invertida

- **43'**: o OLE cruza 48 m para o atacante. O atacante **devolve a bola para o zagueiro rival** (outro passe para o
  adversário).
- O zagueiro rival **fica 16 s parado com a bola na própria área**, sem ninguém pressionar, enquanto o diretor espera
  a hora do próximo lance.
- **44'**: o lance planejado tem desvio → escanteio → cabeceio.
  - O "desvio" é o zagueiro chutando a bola **33 m em linha reta até a bandeirinha**.
  - O escanteio é cobrado **pelo zagueiro do OLE**.
- **45'**: o plano diz que a posse é **do rival**, mas no campo o atacante do OLE "ganha" a bola sem disputa e toca 37 m
  para trás.

### 53'–54' — a bola de 92 m

- **53'**: tiro de meta do OLE. A bola passa a ser do ponta, **a 20 m dela**. Logo depois a bola **rola sozinha 92 m**,
  da pequena área do OLE até a área rival, em 3,5 s. Ninguém chuta.
  - É o motor levando a bola ao lugar da falta seguinte: `levarBola`, que "nunca teleporta a bola" e por isso a faz
    rolar sozinha.
- **54'**: lance de chute do OLE em que **o chute não aparece**. A cadeia tem 5 ações; o campo mostra cruzamento, passe
  para o rival e uma ponte. O relógio corre do **55' ao 59'**.

### 60'–69' — nove minutos sem jogo

Uma decisão do analista fica aberta e o diretor pula os minutos como "ponte". O relógio corre **dez minutos** com a bola
praticamente parada no mesmo lugar.

### 71'–77' — o lance de gol que não vira e mais entregas

- **71'**: lance planejado de gol do OLE (decisivo). Antes dele, **o zagueiro rival passa 23 m para o zagueiro do OLE**,
  entregando a bola para o lance poder começar.
- **77'**: de novo um passe para o adversário. Depois, **4 s de passes de 3 a 8 m entre os dois zagueiros do OLE**,
  dentro da própria área.

### O melhor momento da partida (78')

O OLE fez **12 passes em 22 s de posse** e terminou com cruzamento e cabeceio: passe → passe → lançamento → passe →
cruzamento → cabeceio. **É isso que o jogador quer ver**, e aconteceu uma vez em 90 minutos.

## Goleiro pulando sem a bola chegar — a causa

O mergulho não vem da lógica do jogo: o 2D só marca defesa quando há chute de verdade, e acertou todas. **Quem manda o
goleiro voar é o 3D** (`src/partida3d/mixamo3d.ts`, por volta da linha 2084). Ele decide que "é chute" só pela direção
da bola: saiu do pé indo para o gol, a menos de 34 m da linha, com a reta passando a até 6 m do centro do gol.

Qualquer toque nessa direção faz o goleiro voar: passe dentro da área, cruzamento, ponte. Nesta partida foram três:

- **24'**: ponte do ponta do OLE (a bola sendo posta no lugar do chute) → goleiro rival voa.
- **34'**: passe do atacante rival para o ponta, dentro da área → goleiro do OLE voa.
- **79'**: cruzamento de 25 m para o meia → goleiro rival voa.

O 2D já sabe se o toque é chute (`toque.chute`), mas o 3D usa essa informação só para somar, com o "ou", nunca para
vetar.

## As 9 causas, em ordem de dano

1. **A bola troca de time sem disputa.** São 8 passes para o adversário e 15 bolas "dadas" a quem está longe. O motor
   precisa que a próxima posse ou lance comece com o outro time, e resolve isso entregando a bola: um passe para o rival
   (`encenacao.ts`, a ponte) ou o dono trocado na hora (`jogadaReal.ts` no começo da posse). O plano já diz como a posse
   virou (`desarme:X`, `roubada`, `interceptação`), mas o campo não mostra.
2. **Bola rolando sozinha pelo campo** (`coreografo.levarBola`, `bolaParaFora`). Para nunca "teleportar", a bola
   atravessa o campo sem ninguém: são os 92 m e 45 m vistos aqui. Um corte honesto é melhor que uma bola fantasma.
3. **O diretor pula 58 de 90 minutos, e o relógio corre durante a cena.** Num único chute passam 5 a 7 minutos, e numa
   decisão aberta passam 10. O jogador vê pedaços soltos, não uma partida.
4. ~~O placar muda antes do gol.~~ **Conferido no código: não acontece na tela.** O placar do campo (`mostrado`) só sobe
   quando a bola entra; o que muda antes é o placar interno do plano, que fica escondido atrás do campo.
5. **Construção pobre no servidor** (`motor_posses.py`). Os passes de zagueiro/goleiro são 37% das ações, com
   sequências de 9 passes zag1↔zag2. A posse que leva ao lance quase nunca é a que aparece.
6. **Passe curto rápido demais.** Passes de 12 m em 0,3 s, a 35–40 m/s, mais que um chute (a régua pede até 28).
7. **O lance não bate com o campo.** Há lance de chute sem chute (2/7), lance começando a 31–38 m da bola, e o plano
   dizendo "posse do rival" com o campo mostrando o OLE.
8. **Tempo morto.** 27% da tela tem a bola parada com o jogo "rolando". No pior caso, um zagueiro ficou 16 s com a bola
   na área, sem ninguém pressionar, esperando o relógio do diretor.
9. **Mergulho do goleiro pela geometria** (a seção anterior).

## Plano de melhorias

Cada item diz o que muda, onde e como medir.

### Fase A — o que o jogador nota na hora (rápido)

| # | Melhoria | Onde | Meta (por partida) |
|---|---|---|---|
| A1 | **Goleiro só voa em chute de verdade**: o 3D obedece `toque.chute` do 2D; a geometria só vale quando o 2D não disse nada, e ponte nunca é chute | `mixamo3d.ts` ~2084 | mergulho sem chute: 3 → **0** |
| A2 | ~~Placar só quando a bola cruza a linha~~ — **já era assim na tela** (conferido: `PartidaVivaPalco`, `golVisto`) | — | — |
| A3 | **Fim da bola fantasma**: acima de ~20 m sem ninguém chutando, a bola não rola sozinha. Ou alguém chuta (chutão, lateral, a falta acontecendo), ou é corte com vinheta | `coreografo.levarBola`, `bolaParaFora` | bola sozinha > 20 m: 3 → **0** |
| A4 | **Passe com velocidade de passe**: piso de tempo por distância (12 m ≈ 0,7 s) | `jogadaReal` / `fisica` | passe > 28 m/s: 4 → **0** |

### Fase B — a lógica dos eventos (o coração do pedido)

| # | Melhoria | Onde | Meta |
|---|---|---|---|
| B1 | **Toda virada de posse tem causa visível**, a que o plano já traz: desarme (o marcador chega e toma), interceptação (o passe é cortado no meio), bola fora ou falta (mostrada). Nunca um passe para o rival nem o dono trocado de longe | `jogadaReal.ts` (início da posse), `encenacao.ts` (ponte) | passe para o rival: 8 → **0**; bola dada a > 8 m: 15 → **0** |
| B2 | **O lance começa onde a bola está**: a ponte para o lance é a própria posse que leva até ele (a construção), não uma bola voando para o ponto de início | `encenacao.ts`, `diretor.ts` (pré-roll) | lance a > 15 m da bola: 2 → **0** |
| B3 | **Lance de chute sempre mostra o chute** (e o goleiro reage) | `encenacao.ts` | lance sem chute: 2 → **0** |
| B4 | **O campo nunca contradiz o plano**: se o plano diz posse do rival, o OLE não ganha a bola no campo | `jogadaReal.ts` | posse invertida: **0** |
| B5 | **Sem tempo morto**: enquanto o diretor espera, a posse segue (toques, pressão); se não houver o que mostrar, corta | `diretor.ts`, `coreografo` | bola parada em jogo: 27% → **< 8%** |

### Fase C — a construção que o jogador gosta de ver

| # | Melhoria | Onde | Meta |
|---|---|---|---|
| C1 | **Posses com progressão**: no máximo 2 passes seguidos entre o mesmo par; a bola sobe por linhas (zaga → volante → meias → pontas). Recuar pode, pingue-pongue não | `server/smartfield/motor_posses.py` | passes de zagueiro/goleiro: 37% → **≤ 20%**; pingue-pongue: **0** |
| C2 | **O diretor mostra a posse inteira que leva a cada lance** (como a do 78', com 12 passes). No Estendido, o pré-roll é a construção | `diretor.ts` | lances com a construção visível: hoje 1 de 7 → **≥ 5 de 7** |
| C3 | **O relógio não corre no meio da cena**: o salto de minutos acontece entre cenas, com aviso ("10 minutos depois"), nunca durante um chute ou uma decisão | `diretor.ts`, `QuickPlanPlayer` | minutos passando durante uma cena: 5–10 → **0** |

### Régua permanente

Transformar o gravador e as 31 passadas numa régua do projeto: **`npm run regua:cronologia`**. Ela roda uma partida
pelo mesmo caminho do aparelho e dá nota a cada item acima. Assim cada conserto é medido antes e depois, como as réguas
que já existem (`regua:continuidade`, `regua:goleiro`), e o problema não volta.

## Ordem sugerida

1. **A1 + A2**, as duas que mais saltam aos olhos. São pequenas.
2. **B1**, a mais importante para "eventos desconexos". Antes dela, a régua `regua:cronologia`, para medir.
3. **A3, B2, B3**.
4. **C1** no servidor (pede Manual Deploy no Render), depois **C2 e C3** no diretor.

## Fase A — feita em 15/12 (não publicada)

Medida em 30 partidas tocadas como o aparelho (diretor Estendido), antes × depois:

| Item | Antes | Depois | Onde |
|---|---|---|---|
| A1 toque rumo ao gol que **não é chute** e fazia o goleiro 3D voar | 2,0 por partida | **0** (o 3D obedece `toque.chute`) | `mixamo3d.ts` (`GOLEIRO_PELA_GEOMETRIA=1` = antes) |
| A2 placar antes do gol | — | já estava certo na tela | — |
| A3 bola rolando sozinha > 20 m | 2,4 por partida (até 100 m) | **0,3** (a maior: 61 m) | `jogadaReal.ts` falta: o companheiro toca pra quem sofre, ou corte; `coreografo.bolaParaFora` com quem bateu (`BOLA_SOZINHA=1` = antes) |
| A4 passe acima de 26 m/s | 17,7% | **11,9%** | `jogadaReal.ts` tabela e lançamento com piso de `tempoDeVoo` (`PASSE_COMPRIMIDO=1` = antes) |
| Régua do goleiro (bola atravessa) | 0% | 0% | |
| Régua da partida | 9,5 | 9,5 | |
| Continuidade: fio do lance (mediana / > 25 m) | 7,7 m / 18% | **8,7 m / 23%** (piorou) | a bola chega um pouco mais tarde ao começo do lance |

Um piso de velocidade para **todo** passe fora dos lances baixava a 8,7% mas fazia "quem sofreu o gol sobe a linha"
cair de 4,9 para 3,4 m — ficou de fora. Os passes rápidos que sobram são dos lances encenados (têm hora marcada pro
gol) e de passes perseguindo quem corre.

## Fase B — B1 feito em 15/12 (não publicado)

**A bola só troca de time com disputa.** Medido em 30 partidas tocadas como o aparelho (diretor Estendido), antes
(`POSSE_SEM_DISPUTA=1`) × depois:

| Item (por partida) | Antes | Depois |
|---|---|---|
| Passe que vai ao pé de um rival que não chega nele a tempo | 12,5 | **3,8** |
| Bola que escapa de quem a tinha rumo a quem rouba (toque curto, até 8 m) | 0,3 | 1,5 |
| Passe errado cortado por quem chega no caminho (interceptação de verdade) | 6,8 | **14,4** |
| Dono trocado de um time pro outro com quem ganha a mais de 8 m da bola | 3,6 | **0,8** |
| Bola "dada" a quem está a mais de 8 m (qualquer time) | 11,6 | **6,6** |

O que mudou (`src/partidaViva/jogadaReal.ts`, `encenacao.ts`):

- **Passe errado** e **bola longa errada**: o rival que corta é quem chega no caminho da bola (`corteNoCaminho`); o
  do plano tem preferência se chega. Se ninguém chega, o passe sai fraco (até 2 s, nunca abaixo de 7 m/s).
- **Cruzamento**: o zagueiro do motor que não chega na bola não a ganha de longe; o cabeceio que tira a bola sai da
  cabeça de quem ganhou pelo alto (antes saía da cabeça do atacante — um passe de cabeça para o zagueiro).
- **Condução perdida** e **desarme**: o marcador a 20–40 m não rouba de longe. Vai quem chega; se não encostar, a
  bola **escapa** (no máximo 8 m) e ele corre nela.
- **Condução de quem está longe da bola**: o companheiro com a bola toca para ele (antes o dono trocava de longe).
- **Ponte do lance**: nunca começa com o rival passando a bola para o time do lance; com a bola no pé do rival, corte
  de câmera.

B3 conferido: só 9 de 182 lances de chute acabam sem chute (3 deles no minuto 90, quando a partida acaba).

Réguas (30 partidas, antes × depois): régua da partida **9,5 = 9,5** (G3 "chute sem ninguém no pé" 1,9% → 2,0%; C1
4,4 → 4,6 m); continuidade **8/16 = 8/16**; goleiro: a bola nunca atravessa (0%). `POSSE_SEM_DISPUTA=1` = antes.

## Fase B — B2 em parte (15/12, não publicado)

**Onde o lance começa longe da bola.** Dos lances que abriam a mais de 15 m da bola, a maioria vinha logo depois de
uma **perda** (passe errado, condução perdida, falta): a última posse antes do lance termina com o time do lance
ganhando a bola. O corte do B1 punha a roubada no meio do caminho, longe de onde o lance começa. Agora, com o lance
logo depois, o corte fica no fim do caminho, perto do começo do lance (`LANCE_LONGE=1` = antes).

| Régua (30 partidas, antes da Fase B × agora) | Antes | Agora |
|---|---|---|
| Fio do lance, mediana | 8,7 m ✗ | **7,8 m ✓** (volta abaixo da meta de 8 m) |
| Fio do lance acima de 25 m | 22,7% | **17,2%** |
| Fio do lance que a tela mostra, acima de 25 m | 16,4% | **14,1%** |
| Fio com a bola rolando, mediana | 6,9 m | **4,3 m** |
| Continuidade | 8/16 metas | **9/16** |
| Régua da partida | 9,5 | 9,5 |
| Goleiro (bola atravessa) | 0% | 0% |

Testado e descartado: só a última posse do minuto levar a bola ao lance (a mediana melhorava, mas os lances a mais
de 15 m subiam de 1,6 para 2,0 por partida).

O que sobra do B2: quando o nosso time está com a bola a mais de 15 m do começo do lance (~1 por partida), a ponte
do lance leva a bola com passes de pé em pé; não é mais um voo sozinho, mas ainda é encurtada.

## Fase B — B4 e B5 conferidos e a partida regravada (15/12, não publicado)

**B4 — posse invertida** (o plano diz uma posse e o campo mostra o outro time com a bola por mais de 1,5 s, antes do
fim da jogada): **0,17 → 0,10 por partida** em 30 partidas. Já vinha resolvido pelo B1 (ninguém ganha a bola de longe).

**B5 — tempo morto.** Os 27% do estudo contavam todo quadro com a bola parada: câmera lenta, a decisão do analista
aberta (o jogo espera o manager de propósito) e as paradas curtas de quem domina e passa. Separando, na partida
regravada:

| Bola parada com o jogo "rolando" (estudo30) | Gravação do estudo | Agora |
|---|---|---|
| Jogador parado com a bola por mais de 1,5 s | 8,8 s (o pior: 3,3 s) | **6,7 s em 316 s (2%)** |
| Decisão do analista aberta | 8,5% | 6,2% |
| Câmera lenta | 5,3% | 7,3% |
| Bola solta parada | 3,8% | 3,6% |

O zagueiro parado 16 s com a bola não acontece mais. Na medida sem cabine (30 partidas), a bola parada em jogo fica
em 3,3% (meta < 8%).

**A mesma partida regravada no navegador** (estudo30, 1×, Estendido, cabine 3D, mesmo 0 × 2), com as passadas do
estudo:

| Passada | Gravação do estudo | Agora |
|---|---|---|
| Bola que salta | 12 | **6** |
| Bola rolando sozinha | 7 | **3** |
| Bola "dada" a quem está a mais de 8 m | 15 | **6** |
| Dono trocado sem contato | 17 | **9** |
| Lance de chute sem chute | 2 | **1** |
| Lançamento de 40 m ou mais | 6 | 9 (3 são bolas longas erradas que o zagueiro rival corta) |
| Bola que chega com o mais perto a mais de 3 m | 5 | 11 |
| Lance que começa a mais de 15 m da bola | 2 | 3 |

Os dois últimos pioraram nessa partida. Nas 30 partidas, o passe errado que não chega em ninguém foi corrigido (sai
torto, pro rival que alcança). Fica a exceção do passe errado logo antes de um lance, que vai até onde o lance começa:
corrigi-lo fazia os lances começarem mais longe (fio acima de 25 m: 17,6% → 20,3%).

Números finais (30 partidas): régua da partida **9,5**; continuidade **9/16** (fio do lance 7,4 m); goleiro 0%;
passe pro rival que não chega 12,5 → **4,2** por partida (2,5 deles antes de um lance, para o lance começar perto da bola); dono trocado de time de longe
3,6 → **0,9**.

## Fase C — feita em 16/12 (não publicada)

### C1 — a construção sobe por linhas (servidor, `motor_posses.py`)

- Quem acabou de passar não recebe de volta (passe, toque de lado e recuo): outro da mesma faixa recebe; se só tem ele, o toque de lado não acontece e a jogada sai pra frente.
- O zagueiro no terço de trás toca menos de lado (`BG_CONSTRUCAO.apoio_t0`).
- Com menos pingue-pongue, menos posses chegam à falta na área e o mando pesa em mais duelos: o pênalti (`penalti_k` 1,35) e o mando por duelo (`mando_k` 0,80) foram compensados para a bateria continuar nos intervalos travados.
- `OLEFOOT_CONSTRUCAO=0` = antes (o plano sai idêntico ao antigo).
- **Testado e descartado:** rodar o toque de lado para a faixa vizinha. Os números da construção melhoravam, mas o lance começava longe da bola no campo (16% → 23% acima de 25 m).

| Medida (30 partidas) | Antes | Depois | Meta |
|---|---|---|---|
| Passes entre zagueiros/goleiro (% dos passes) | 32,2% | **12,4%** | ≤ 20% |
| Pingue-pongue (3+ passes seguidos no mesmo par) | 32,3 por partida | **3,3** | 0 |
| Sequências de 4+ passes só entre zagueiros | 22,5 | **0,5** | — |
| Posses que sobem de linha | 50,6% | 54,0% | — |
| Chutes que nascem de 5+ passes | 17,3% | 17,7% | — |

Bateria do motor (1.000 partidas): **todos os intervalos dentro** (gols 2,88; vitória da casa entre iguais 47,2%, e 46,6% em 2.500 partidas contra 47,2% antes; pênaltis 0,16). Prova de causa, plano salvo, uma verdade (200/200), custódia (31/31) e criar partida: todos passam.

**O custo:** com os planos novos, o lance começa mais longe da bola no 2D. Em 60 partidas, lances acima de 25 m: 18,1% → **23,3%**; régua da partida 9,5 → 9,4; goleiro 1 caso em 60 (G1 0,6%). O campo ainda não sabe tocar bem a construção nova. **Precisa de Manual Deploy no Render**, e por esse custo fica para o fundador decidir.

### C2 — o diretor prefere a chance construída (`diretor.ts`)

A chance que nasce de 5+ passes até o chute vale 2,5× na escolha do Estendido e do Relâmpago (`DIRETOR_SEM_CONSTRUCAO=1` = antes). Lances de chute com a construção na tela: 1,33 → **1,53 por partida** (de ~8). Tempo de tela continua dentro: Relâmpago 3min05s, Estendido 5min06s.

**A meta "5 de 7" não é alcançável sem inventar passes:** por partida o plano tem só ~1,3 candidatos a chance (xG ≥ 0,075) que nascem de construção. Os outros chutes nascem de roubada, contra-ataque e bola parada, como no futebol. Os lances de 2–4 passes também são construção (38% dos chutes têm 3+ passes).

### C3 — o relógio não corre no meio da cena (`relogio.ts`, `PartidaVivaPalco.tsx`, `coreografo.ts`)

O minuto (e a ponte) espera o lance que ainda está em cena (`co.lanceEmCena`), até 15 s por espera. `?relogio=antigo` na página = antes.

| Medida | Antes | Depois |
|---|---|---|
| Cenas com o relógio andando 2+ minutos dentro (gravação no navegador) | 5 (27 minutos somados) | **0** |
| Espera a mais por partida (Estendido, sem cabine) | — | ~10 s |
| Lance começando a mais de 25 m da bola (planos antigos, 30 partidas) | 17,6% | 16,0% |

A partida regravada (estudo30, Estendido, já com o motor da C1) deu 441 s de tela contra 316 s. A maior parte disso é outra partida (3 gols e 8 lances em vez de 2 e 7) e quadros lentos do painel; sem cabine a espera custa ~10 s por partida e o Estendido fica em 5min06s.

**Achado de passagem (vem de antes):** depois de um gol, a bola salta da rede para o meio-campo sem corte (aparece nas três gravações).

**Decisão do fundador (16/12):** a C1 fica no pacote, junto com a C2 e a C3. Ao publicar: site sai no merge; o motor no Render precisa de Manual Deploy para a construção nova valer. Próxima rodada: ensinar o campo 2D a tocar a construção nova (lance começando a mais de 25 m da bola: 18% → 23% com os planos novos).
