# Etapa 6 — O 3D crível · nota 8,9 (07/12) · **fechada pelo fundador abaixo de 9** ("Seguir etapa 7")

Roteiro: `docs/match-engine/ROADMAP.md`. Decisões do fundador: ⚑1 momentos 3D ligados, ⚑2 o minuto novo é o padrão,
⚑3 os três modos de assistir.

A régua da etapa passa em quase tudo: a câmera do gol, a trava da cabeça, os toques sem golpe. O **chute fantasma** é
a exceção: caiu de 21,5% para 10,3% em três rodadas, mas a meta é < 3%. A nota ficou em 8,9 e o fundador mandou seguir
para a Etapa 7 (07/12). O item "O que fica aberto" diz o que falta e por onde.

## O que mudou

### A jogada do gol encadeada (`src/partidaViva/encenacao.ts`)

- **`aposOAnterior`:** cada ação da jogada com hora espera a anterior sair e a bola dela pousar (teto de 2,5 s,
  `ESPERA_DA_CADEIA_S`). Antes, cada ação tinha a sua hora fixa: se o passe atrasava, o chute saía com a bola ainda no
  ar ou no pé de outro.
  - A espera empurra junto o fim da cena (`encenandoAte`) e a janela de cinema (`cinemaAte`), se a jogada estava nela.
    Sem isso, a câmera saía de trás do gol antes do chute atrasado: na 1ª bateria, 10–12 gols eram filmados da
    transmissão, a 64–73 m.
  - A limpeza do fim (`aoFim`) espera a última ação sair.
- **O próximo que recebe já sai correndo:** quando uma ação sai, quem recebe o **próximo** passe vai para o ponto dele,
  no prazo até aquela bola pousar. Antes, só corria quando o passe saía. Quem já tinha tocado (a tabela, quem começou a
  jogada) recebia a 15–20 m do ponto, atrás de quem passava.
- **Goleiro:**
  - o goleiro colado na bola (a menos de 2,5 m) faz o atacante contornar antes do chute, até 1,2 s;
  - o goleiro desarmado leva o gesto `tombo` e fica no lugar;
  - no gol, se o goleiro está a menos de 2 m da reta da bola, ele sai dela para 2,3 m.
  - Antes, a bola atravessava a perna dele num gol: era o caso que a Etapa 3 deixou registrado.
- **O ponto do passe que quem recebe alcança** (`pontosQueAlcancam`, 2ª rodada):
  - o motor sorteia o ponto do passe dentro de uma célula da grade 3×3, sem saber onde os corpos estão;
  - na encenação, se quem recebe não chega ao ponto até a bola pousar, o ponto vai até onde ele chega. Ele sai de
    onde está, ou de onde soltou a bola antes, na tabela;
  - o cruzamento não muda. Antes do cabeceio, do drible ou da condução, o ponto anda no máximo 6 m
    (`AJUSTE_ANTES_DO_CABECEIO_M`): a cabeçada fica na área e o drible sai perto do ponto dele;
  - o placar não depende do ponto, que é do `decisivo`. A encenação trabalha numa cópia das ações, e o replay
    encena de novo a partir do plano.
- **O chute da jogada do gol espera o pé** (`noPe`, até 2,5 s, `ESPERA_DO_CHUTE_NO_GOL_S`):
  - antes saía na hora, de onde o autor estivesse;
  - se o autor não chega a tempo e um companheiro está com a bola, ele rola para o autor, que bate de primeira;
  - a câmera de trás do gol espera junto;
  - na jogada do gol que não é gravada (o lance à vista), o S1 e o ponto que alcança também valem (`comHora`).

### O coreógrafo (`src/partidaViva/coreografo.ts`)

- **S1 na jogada do gol:** a bola espera o pé de quem toca se ele chega em até 1,6 s (`ESPERA_DO_PE_NO_GOL_S`; era
  0,8 s). Com a jogada encadeada, a espera empurra o resto junto.
- **O passe na jogada do gol ganha até 1,2 s** (`FOLGA_DO_PASSE_NO_GOL_S`) para quem recebe chegar. Ele nunca fica mais
  lento que 10 m/s (`PASSE_MAIS_LENTO_NO_GOL`); sem esse piso, saía um passe a 4 m/s.
- **`peNaBola` só conta quem é do time de quem toca.** O comentário já dizia isso, mas o filtro faltava. Com um rival
  na bola, o passe saía na hora do pé de quem estava a 10 m dela.
  - Com um rival na bola, o passe só espera o nosso pé se ele chega em até 1,3 s (`ESPERA_COM_RIVAL_NA_BOLA_S`).
  - Esperar mais segurava o contra-ataque, e a **régua da leitura** acusou: depois de uma linha rompida, o perigo caiu
    de 34% para 21%, igual ao da linha fechada.
  - Com 1,3 s, a leitura volta a passar (rompida 37% × fechada 21%), e o fantasma fica em 13,4%; sem o filtro, era
    16,7%.

### A câmera (`src/partida3d/diretor3d.ts`, `acabamento3d.ts`)

- **O gol:** 1,6 s na rede (`NA_REDE_S`). Depois a câmera gira 1,2 s (`GIRO_DA_FESTA_S`, com smoothstep) até o
  **centro da comemoração**: a média do autor e dos companheiros a menos de 5 m (`RODA_DA_FESTA_M`). Antes, cortava.
- **O foco:** a rampa é linear, de 0,55 s (`RAMPA_DO_FOCO_S`), e o bokeh segue um foco suavizado (`focoSuave`).
- **A trava da cabeça (≤ 12 px):**
  - fora da festa, quando o ângulo já está no teto (64°) e alguém passa rente à câmera, ele abre até 80° só naquele
    quadro (`FOV_DA_TRAVA`);
  - recuar a câmera a cada quadro dava um salto de 5 m (`test:camera-3d`), e recuar devagar não pegava quem corria
    (16,8 px).
- **A falta direta:** com a bola rearmada perto (menos de 8 m), a câmera desliza até o lugar novo. Só corta quando é
  outra falta, longe.

### 3ª rodada — a retomada na troca de posse (`src/partidaViva/jogadaReal.ts`, pedido do fundador "Yes, fix handover")

O plano termina uma posse com a bola no rival (o passe cortado fica com quem cortou) e começa a seguinte com o outro
time tocando. A recuperação entre as duas o motor não conta, e o 2D não a encenava: o 1º passe saía de 10–15 m da bola,
com o rival em cima dela. Agora, no começo da posse (`tocarJogada` → `planoDaRetomada` / `retomar`):

- **quando vale:** a bola está com o rival (no pé, ou voando pra ele: o passe cortado ainda no ar) ou solta fora de um
  reinício. Num reinício (lateral, tiro de meta, falta, impedimento) nada muda.
- **quem recupera:** quem chega primeiro na bola; o jogador que o plano diz tem 2 s de preferência
  (`PREFERENCIA_DO_PLANO_S`), porque cada ponte atrasa o contra-ataque.
- **como:** chega em até 1,2 s (`RETOMA_NO_PIQUE_S`) → **desarme** (o rival protege a bola parado, o gesto e o som da
  roubada); mais longe → a **bola perdida**: o rival dá um toque que vai pro alcance do nosso em 0,8 s
  (`BOLA_PERDIDA_S`); bola solta → quem recupera corre nela.
- **a ponte:** se quem recuperou não é quem começa a posse, toca pra ele, e a posse segue do pé dele.
- **o tempo:** a retomada entra na conta do corte da posse (`tocaEm`), que tira ações do começo pra caber. Só não é
  encenada quando a posse não tem tempo nenhum (a bola de antes ainda no ar e menos de 0,6 s de orçamento): aí vale o
  caminho de antes. O `test-partida-viva` ("minuto curto: a roubada e o lançamento ainda contam") pegou esse caso.
- **a régua da leitura** foi o freio: com a retomada mais lenta (preferência de 0,4 s, desarme até 2,2 s, bola perdida
  1,3 s), o perigo da linha rompida caía uns 10 pp nos dois conjuntos de planos (o contra-ataque saía depois da janela
  de 4 s). Os valores acima são os que passam nos dois (cam40: 34% × 19%; gol60: 33% × 23%).

O placar não muda: a posse e as ações são as do plano; só a bola chega ao pé certo.

### A régua do corpo (`scripts/medir-corpo-3d.mts`)

- **Os golpes de bola agora são os do animador** (`DE_BOLA`, exportado de `mixamo3d.ts`). A cópia da régua não tinha
  passe2, lançamento e bicicleta, e o toque com eles contava como "sem golpe". Dos 28% de "sem golpe" do começo da
  etapa, a maior parte era isso.
- **Novos diagnósticos:**
  - `VER4=1` mostra, para cada fantasma a mais de 4 m: o contexto (gravando, gol, encenando), o companheiro mais perto
    da bola e para quem a bola pousou;
  - o resumo quebra os "sem golpe" por motivo (longe, ocupado com outro clipe, livre).

## As réguas (revisão de desenvolvedor sênior)

### Corpo 3D (`regua:corpo-3d`, 40 planos)

| Medida | Começo da etapa | 2ª rodada | 3ª rodada (retomada) | Meta |
|---|---|---|---|---|
| **chute fantasma** (quem toca a > 2 m da bola) | 21,5% | 12,1% | **10,3%** | < 3% ✗ |
| … na jogada do gol | 18,8% (P95 27,6 m) | 8,2% | **6,9%** | — |
| … chutes a > 4 m da bola | — | 10 → 6 | 7 | — |
| toques sem golpe no 3D | 28,3% (régua errada) | 4,6% | **4,5%** | < 10% ✓ |
| C2a pé na bola na saída, P95 | 10,87 m | 4,8 m | **3,9 m** | — |
| C1 preparo ≥ 0,15 s | 72,5% | 71,4% | 72,6% | — |
| C5 pé patinando, P95 | 6,9 cm | 7,2 cm | — |

### Goleiro (`medir-goleiro`, 60 planos, 133 gols)

- **G1 (a bola atravessa o goleiro): 0 (meta 0)** na 2ª rodada. Era 1, o caso herdado da Etapa 3.
- **3ª rodada: G1 voltou a 1 (0,8%).** A régua sai com 0, mas a meta é 0. A retomada muda o tempo das posses antes
  do gol, e um gol passou a sair com o goleiro na linha da bola. Não foi investigado (o fundador mandou seguir).
- G2 (a bola raspa a menos de 15 cm): 1.

### Câmera e adrenalina

- `test:camera-3d`, nas duas entradas: 0 gols com problema.
- Atrás do gol com a bola a 35+ m: 0,7% e 1,7% dos quadros.
- `regua:adrenalina`:
  - cabeça máx 12,0 px, 0 quadros acima;
  - bola fora do quadro 0,46%;
  - zoom do perigo 1,53×.

### No navegador (painel do app, `/dev/partida-inteira?seed=etapa6&modo=relampago`)

- A partida inteira rodou, do apito inicial ao "Fim de jogo", 0 × 2.
- Dois gols do rival, aos 5' e aos 65'.
- No gol dos 65', a câmera mostrou a bola na rede e o goleiro batido, depois o cartão.
- Nenhum erro novo no console. Ficou só um 401 de autenticação, que já existia.
- **2ª rodada** (`seed=etapa6b`, com o ponto que alcança e o chute que espera o pé):
  - a partida inteira rodou até o "Fim de jogo", 0 × 1;
  - no console, só o aviso do navegador bloqueando a vibração, porque ninguém tocou na tela (o apito foi por script).

### Nada quebrou (bateria)

Rodada com o código final.

- **Verdes:**
  - partida-viva;
  - relógio (87);
  - quick-engaged;
  - quick-clutch;
  - uma-verdade (14/14);
  - custódia (31/31);
  - momentos-3d;
  - câmera nas duas entradas;
  - espetáculo;
  - leitura;
  - goleiro;
  - arena-filme e arena-ts;
  - continuidade (0 cortes em jogo);
  - adrenalina;
  - diretor (Relâmpago e Estendido 100% dentro);
  - lint.
- **Régua da partida: 9,2** (era 9,3 na Etapa 5; consequência 9,9 e tempo de tela 10). O D1 ("um comando virou
  atalho") continua com a Etapa 7.
- **A leitura e o adrenalina falharam no meio da etapa, e a bateria pegou:**
  - a leitura, com o filtro do time no `peNaBola`;
  - o adrenalina, com a cabeça a 13,8 px na falta direta.
  - Os dois voltaram a passar (ver acima).
- **Na 2ª rodada, o `partida-viva` pegou o ponto que alcança**: o drible seguinte saía a 20,5 m do ponto dele (o teste
  aceita 18). Daí o teto de 6 m antes do drible e da condução. Depois disso, a bateria inteira voltou a passar.

## O que fica aberto

1. **O chute fantasma em 10,3% (meta < 3%).** (3ª rodada: a retomada, acima, tirou o grupo da troca de posse — o
   texto abaixo é o da 2ª rodada, que levou a ela.) O que sobra: as pontes da jogada do gol (11 toques), passes de
   jogo corrido que saem com quem passa a 8–14 m e a bola parada há 1,2 s (o caso do minuto curto, sem tempo pra
   retomada), e alguns chutes do lance à vista com o autor longe.
   - Na jogada do gol caiu para 8,2% (3ª rodada: 6,9%). O que sobra está quase todo fora dela: cerca de 35 dos 169 toques fora da
     jogada do gol (≈ 21%).
   - **Por que o motor não é a alavanca** (2ª rodada, pedido do fundador):
     - `motor_posses.py` só conhece a célula da grade 3×3 de cada ação e sorteia o ponto dentro dela;
     - onde os corpos estão só existe no aparelho;
     - por isso o "ponto que quem recebe alcança" foi feito na encenação (acima), sem mexer no motor nem nas réguas
       dele.
   - **O maior grupo que sobra (10 passes de jogo corrido, todos medidos com `DBG`) é a troca de posse:**
     - um passe cortado deixa a bola com quem cortou, como deve;
     - só que a posse seguinte do plano começa com o outro time passando, como se tivesse retomado;
     - essa retomada não aparece no 2D. Quem passa está a 10–15 m, com um rival na bola, e o passe sai dali
       (`ESPERA_COM_RIVAL_NA_BOLA_S`).
     - Esperar mais derruba a régua da leitura; isso já foi medido.
     - O conserto é na passagem de uma posse para a outra (`compressao.ts` e as posses do minuto): encenar a
       retomada (o desarme ou a bola solta) antes do passe.
   - **Os outros:** 9 toques da ponte na jogada do gol, e uns poucos chutes do lance à vista com o autor longe e
     ninguém do time na bola.
   - **Já tentado, sem efeito:**
     - esperar mais o pé (2,5 e 3,5 s: igual);
     - deixar quem corre chegar na jogada do gol (10,9%, e o P95 piorou para 39 m);
     - segurar o passe até quem recebe chegar (1,5 s: 12,5%; 2,5 s: 13,2%);
     - esperar até 4 s no jogo corrido (igual: quem espera é sempre o caso do rival na bola).
2. **O pré-roll nos cortes** não virou uma peça própria. O pré-roll do diretor (Etapa 5, 5–8 s de posses antes de cada
   lance) já entrega os corpos em movimento. O corte que sobra é o do reinício, que a Etapa 5 deixou com a Completa.

## Nota da Etapa 6: **8,9 / 10** (era 8,8 antes da retomada)

| Critério | Nota |
|---|---|
| chute fantasma: 21,5% → 10,3%, na jogada do gol 18,8% → 6,9% (meta < 3%) | 6 |
| toques sem golpe 4,5% (meta < 10%) | 10 |
| pé na bola na saída, P95 10,9 → 3,9 m | 8,5 |
| goleiro G1 = 1 (0,8%; meta 0) | 9 |
| câmera do gol (rede, giro, festa, foco), câmera e adrenalina verdes | 10 |
| pré-roll nos cortes (coberto pelo diretor da Etapa 5) | 7 |
| partida inteira no navegador, 0 erros novos (etapa6, etapa6b, etapa6c 1 × 1) | 9,5 |
| nada quebrou (bateria) | 10 |

A nota fica abaixo de 9 pelo chute fantasma, que é o item-título da etapa.
