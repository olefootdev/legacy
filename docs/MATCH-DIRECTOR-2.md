# Match Director 2.0 — o plano do 3D que sabe o futuro (28/11)

Fonte: o PDF "OLEFOOT Match Director 2.0" (parecer do ChatGPT, 14 páginas) cruzado com o código.
Regra que não muda: **uma verdade só**. O servidor decide, o coreógrafo encena, o 3D só desenha.
Nada aqui mexe em placar, evento, posição oficial ou na hora em que a bola sai do pé.

## O achado que organiza tudo

O 3D hoje só lê o quadro de agora. Ele descobre o chute **um quadro depois** de a bola sair e começa o
clipe no segundo do contato, então ninguém prepara o chute.

Mas o coreógrafo **já sabe o futuro**:

- **Na jogada do lance/gol** (`comHora()`), cada ação é agendada com `co.depois(ini)`, e
  `passesAgendados` / `mirasAgendadas` já carregam `em` = a hora exata do toque. A bola sai nessa hora
  (pé = `Infinity`), salvo se outra bola ainda estiver no ar.
- **Fora dela**, o chute vai pra uma fila (`chutes`) e sai quando alguém chega na bola (`quemBate`). A
  hora não é certa, mas quem vai bater e pra onde já está na `mira`.

Então o centro do plano é **passar a agenda pro 3D** e deixar o corpo se preparar. Quando a hora não for
certa, o corpo prepara e **segura no quadro antes do contato** até o toque chegar (pelo `toque.seq`).
Assim o contato no 3D nunca adianta nem atrasa a bola mais que um quadro.

## O que aceito e o que recuso do parecer

| Proposta do PDF | Decisão | Por quê |
|---|---|---|
| Antecipação com lookahead (P0) | **Faço primeiro** | A agenda já existe no coreógrafo (acima) |
| Contato sincronizado (P0) | **Faço junto** | Os clipes já têm `contato`; falta segurar até o toque |
| Motion warping (P0) | **Faço, pequeno** | Correção visual ≤ 30 cm / ≤ 25° nos 0,3 s finais; a posição oficial fica intacta |
| FSM robusta (P0) | **Rebaixo** | Mistura em uma função só; o T-pose já foi corrigido. Ponho uma trava (peso da base ≥ 1) e meço na régua, sem reescrever |
| Foot IK + locking (P1) | **Faço depois** | O maior ganho contra o pé patinando, mas depende da régua e dos contatos do pé |
| Diretor de TV 2.0 (P1) | **Parcial** | Já temos diretor e teste de 40 gols. Entra: alvo com a bola futura e nenhum corte no contato |
| LOD preditivo (P1) | **Faço, barato** | Quem vai tocar (agenda/mira/recebe) ganha corpo antes; histerese |
| Viradas (P1) | **Depois** | Sem o coreógrafo frear antes, o clipe não tira o moonwalk (o PDF diz o mesmo) |
| Pipeline no Blender | **Recuso** | Não há Blender no fluxo; o FBXLoader já roda **só no empacotador**, nunca no jogo. Os metadados (contato, apoio do pé) saem do próprio clipe, medidos por script |
| Sockets chapa/trivela/sola | **Recuso por ora** | Pé e ponta do pé bastam pra meta de 25 cm |
| Motion matching, GPU instancing, WebGPU | **Recuso** | 33 clipes, 10 corpos: o gargalo é sincronia, não busca de pose (o PDF concorda) |
| Hermite entre os passos de 0,1 s | **Faço, barato** | O quadro interpola em linha reta e o corpo "quebra" a cada décimo; já temos vx/vz |
| Benchmark no celular (P0) | **Instrumento + teste do fundador** | Não tenho celular: meço P50/P95 no jogo e o fundador roda no aparelho dele |
| 6 semanas | **Por etapas com régua** | Cada etapa só fecha com o número antes × depois |

## As etapas

### E0 — Régua do corpo 3D (antes de mexer em qualquer coisa)
`scripts/medir-corpo-3d.mts`: as mesmas partidas do `test:camera-3d`, coreógrafo + `Mixamo3D` sem tela
(X Bot do `jogador.glb`). Em cada toque, mede:

| Métrica | O que é |
|---|---|
| **C1 preparo** | quanto do clipe antes do contato apareceu (hoje ~0 por construção) |
| **C2 pé na bola** | distância do osso do contato (pé/ponta; cabeça no cabeceio) à bola no quadro do toque — P50/P95 |
| **C3 corpo virado** | % dos toques com o corpo a > 90° da bola que sai |
| **C4 hora do contato** | atraso entre o contato do clipe e a saída da bola — P95 |
| **C5 pé patinando** | deslize do pé no chão enquanto ele apoia (altura < 4 cm) — P95 |
| **C6 mistura** | peso mínimo da camada base (T-pose = 0) |

### E1 — Agenda + antecipação
- `QuadroDoPalco.agenda`: os próximos toques `{ id, em, tipo, x, z, certo }` (`certo` = jogada com hora) +
  `QuadroDoPalco.t` (relógio do jogo).
- `mixamo3d`: o golpe começa em `em − contato`. Sem hora certa, prepara quando quem bate chega na bola e
  segura no contato até o `toque`. Na saída, se o golpe certo for outro (cabeceio × chute), troca.
- Metas: C1 ≥ 80% dos toques com o preparo inteiro; C4 P95 ≤ 1 quadro.

### E2 — Warping de contato + Hermite
- Nos 0,3 s finais, a raiz VISUAL desliza até o osso do contato encostar na bola (≤ 30 cm, ≤ 25°) e devolve em 0,3 s.
- O quadro interpola com Hermite (posição + velocidade), não em linha reta.
- Meta: C2 P95 ≤ 25 cm; C3 ≤ 1%.

### E3 — Pés no chão
- Contatos do pé medidos no clipe na carga (velocidade + altura do pé), IK analítico de duas juntas, trava
  do pé de apoio, quadril que desce se a perna não alcança.
- Meta: C5 P95 ≤ 3 cm sem piorar C2.

### E4 — Quem ganha corpo + câmera
- Prioridade do corpo animado: na agenda / mira / recebe primeiro; histerese e tempo mínimo.
- Câmera: alvo com a bola futura; nenhum corte de plano no contato (novo item no `test:camera-3d`).

### E5 — Celular
- O palco registra P50/P95 do tempo de quadro e o nível de qualidade em cada momento 3D (DEV e telemetria).
- O fundador roda num celular médio. Meta: P95 ≤ 33 ms.

## Estado — 28/11 (E0, E1 e E2 feitas)

`npm run regua:corpo-3d` (40 partidas, ~457 toques nos gols; `SEM_PREPARO=1` = como era antes):

| Métrica | Antes | Depois |
|---|---|---|
| C1 gestos com preparo ≥ 0,15 s | 0% | **68%** (mediana 0,20 s) |
| C4 contato do clipe − saída da bola (P50) | +33 ms | **0 ms** (P95 33 ms = 1 quadro) |
| C2b osso do contato na bola (P50) | 1,04 m | **0,46 m** (preparados 0,38 m) |
| Toques sem gesto nenhum no 3D | 19,0% | **7,6%** |
| C3 corpo a > 90° da bola | 6,9% | 6,9% (não atacado) |
| C5 pé patinando por apoio (P50) | 31 cm | 31 cm (E3) |
| C6 mistura (peso mínimo) | 1,0 | 1,0 |

O que entrou:
- **Coreógrafo**: `QuadroDoPalco.agenda` + `t`. A agenda junta passes e miras agendados, o chute da fila
  com o pé na bola e a ponte, que tem palpite de quem bate. Cada toque fica na agenda até sair do pé, até
  1 s atrasado.
- **Coreógrafo**: `preparoDoCorpo`. Com o 3D em cena (`PartidaVivaPalco`), o toque fora da hora espera um
  décimo na fila.
- **`mixamo3d`**:
  - `prepararOuSegurar`: o golpe entra em `contato − falta`, segura antes do contato sem voltar o clipe, e
    solta no `toque`.
  - Desiste após 0,25 s; tenta de novo com a bola no pé.
  - O preparo corta o fim de um toque já passado do contato.
  - Lateral, cobrança e bola na mão preparados seguem na saída.
  - `warpDoContato`: a raiz desenhada desliza até 35 cm. O ponto do contato é medido no próprio clipe, por
    porte.

O que ficou e é o próximo:
- **Chute fantasma do 2D na jogada gravada**: o P95 de 17 m é quem toca longe da bola. Na jogada com hora
  a bola sai na hora, chegue o pé ou não (`pe = Infinity`). Isso é do coreógrafo, não do 3D, e mexer pede a
  régua da partida e a câmera.
- **E3 pés no chão** (C5) e o corpo virado (C3).
- Ainda não foi visto rodando num navegador visível (o painel estava escondido). A régua roda o animador de
  verdade, mas sem olho humano.

## SPRINT DE IMPLEMENTAÇÃO (28/11, pedido do fundador: "plano completo, eu testo quando concluir")

Ordem pensada pelo que se VÊ primeiro no lance. Cada etapa fecha com a régua (antes × depois) e os portões.

| # | Etapa | O que muda | Régua / meta |
|---|---|---|---|
| S1 | **Chute fantasma na jogada gravada** | Na jogada com hora (`pe = Infinity`), quem toca chega na bola a tempo. O tempo da jogada fica igual (a câmera e o replay contam com ele) | C2a P95 (hoje 17 m) ≤ 2 m; `regua:partida` G3 não piora; camera-3d passa |
| S2 | **Corpo virado no toque** | O corpo de quem vai tocar já sai virado pro alvo da agenda (a mira chega antes); na saída, o giro vai junto com o clipe, sem estalo | C3 6,9% → ≤ 2% |
| S3 | **Pés no chão** | Pé de apoio travado no gramado (fases: solto → apoia → travado → solta), IK analítico de 2 juntas (quadril-joelho-tornozelo), quadril desce se a perna não alcança. Contatos do pé medidos no próprio clipe | C5 P50 31 cm → ≤ 5 cm; C2b não piora |
| S4 | **Movimento suave entre décimos** | O quadro interpola em Hermite (posição + velocidade), não em linha reta: some a "quebra" a cada 0,1 s | Nova medida C7: troca brusca de velocidade entre quadros, P95 |
| S5 | **Quem ganha corpo + câmera no contato** | Quem está na agenda / mira / recebe ganha corpo ANTES (prioridade + histerese + tempo mínimo); a câmera não corta de plano no contato | Nova medida C8: troca de corpo de quem toca nos 0,5 s antes do toque = 0; camera-3d com "corte no contato" = 0 |
| S6 | **Medidor de desempenho** | O palco guarda P50/P95 do tempo de quadro e o nível de qualidade por momento 3D; overlay em DEV (`?medir=1`); o resumo vai pro console no fim do momento | Número no celular do fundador |
| S7 | **Fechamento** | Portões, régua final, roteiro de teste pro fundador | Todos verdes |

## SPRINT CONCLUÍDO (28/11) — números

`npm run regua:corpo-3d`, 40 partidas, ~458 toques nos gols. "E0" é a régua do começo do dia, com o critério
de apoio antigo. Pra C5, a comparação justa é o critério de pé chato (tornozelo e ponta baixos), medido antes
e depois.

| Medida | Antes | Depois |
|---|---|---|
| C1 gestos com preparo ≥ 0,15 s | 0% | **70,8%** |
| C4 contato do clipe × saída da bola (P50) | +33 ms | **0 ms** |
| C2b osso do contato na bola (P50) | 1,04 m (E0) | **0,42 m** (preparados 0,38) |
| Toques sem gesto no 3D | 19% (E0) | **7,1%** |
| C3 corpo virado no toque, quem toca a ≤ 2 m da bola | 6,5% | **0,3%** |
| C5 pé patinando por apoio, pé chato (P50) | 13 cm | **2,8 cm** (parado 6, trote 4) |
| C7 quadros com troca brusca de velocidade (> 30 m/s²) | 9,4% | **1,9%** |
| C8 corpo animado chegou < 0,5 s antes do toque | 25,3% | **5,5%** |
| Cortes de câmera a ≤ 0,2 s de um toque | ~50% dos cortes | **~15%** |
| Chute fantasma (quem toca a > 2 m) nos gols | 18,5% | 15,8% (pior caso P95 17 → 12 m) |
| C6 mistura (pose T) | 1,0 | 1,0 |

`regua:partida` (a partida inteira) não piorou: G3 3,8%, H1 5,3%, tempo de tela 238 s, nota 9,4.

Portões passando:
- `lint`
- `test:partida-viva`
- `test:uma-verdade` (14/14)
- `test:camera-3d` (83 gols, nos dois modos)
- `test:estresse-partida-viva`
- `test:momentos-3d`
- `npm run build`

### O que entrou em cada etapa

- **S1, chute fantasma:**
  - A jogada com hora espera também o JOGADOR que precisa chegar no ponto da ação dele (`atrasoCorpo` em
    `encenacao.ts`, mesmo teto de 1,5 s no gol).
  - A bola da jogada gravada espera até 0,8 s quem já está chegando nela (`lancar`).
- **S2, corpo virado:**
  - O `toque` traz o destino da bola (`x1`/`z1`) e o corpo vira com ela no mesmo quadro.
  - O ímã (`corpo.ts`) também lê a agenda.
  - No fim do toque (0,35 s) o corpo fica de frente pra onde a bola foi.
- **S3, pés no chão:**
  - Uma passada só: os clipes de corrida andam numa fase comum, alinhados pela pisada do pé esquerdo, medida
    no clipe (`marcha`).
  - Pé chato travado onde pisou + IK analítico de 2 juntas (`ikPerna` em `postura.ts`). Solta acima de
    18 cm, quando o pé levanta e em qualquer golpe.
- **S4, Hermite:** o corpo entre dois passos de 0,1 s segue uma curva com a velocidade contínua
  (`entreOsPassos`). A bola segue em reta.
- **S5:**
  - Quem está na agenda, na mira ou recebendo ganha o corpo animado antes.
  - O diretor de TV não corta a ≤ 0,22 s de um toque; o corte do chute sai depois do contato.
- **S6, medidor:** `?medir=1` (fica lembrado; `?medir=0` desliga) mostra o painel no 3D. Os últimos 20
  resumos de momento ficam em `localStorage['olefoot:3d:medidas']`.

### O que NÃO ficou resolvido (honesto)

- **Chute fantasma longo:** os casos a mais de 8 m na jogada do gol. O plano dá um tempo que ninguém
  cobre. Pede posicionar os envolvidos ANTES do lance (o plano já é conhecido) — próxima frente.
- **Pé com P95 de 49 cm:** apoios em que a trava solta pra não esticar a perna (viradas bruscas). Os
  clipes de virada esperam o coreógrafo frear antes (o moonwalk).
- **Nada medido em celular:** o painel `?medir=1` existe pra isso.
- **Nada visto rodando com o olho:** o painel do navegador desta sessão não pôde ser mostrado. Tudo foi
  medido pela régua, que roda o animador de verdade quadro a quadro sem tela.
- Os clipes `conduz` e `comemora2–4` seguem faltando.

### Roteiro de teste do fundador

1. `npm run dev:server` e `npm run dev`. No celular, na mesma rede: `npm run dev -- --host 0.0.0.0` e
   abrir pelo IP do Mac.
2. Laboratório: `/dev/3d?medir=1`. Botões **Close** e **Repetir**: olhar o último passe e o chute.
   - O corpo arma o chute antes da bola sair?
   - O pé encontra a bola?
   - O pé de apoio fica parado no gramado?
3. Partida de verdade com o 3D: `?3d=1&medir=1` na Partida LEGACY. Em cada lance 3D, o painel mostra
   FPS / P95 / nível ao vivo e o resumo no fim.
   - Meta: P95 ≤ 33 ms no celular, ≤ 16,7 no Mac.
4. No celular, depois de 2–3 momentos 3D, os números ficam em `localStorage['olefoot:3d:medidas']`.
   Mandar uma foto do painel resolve.
5. Comparar com o de antes: `?medir=1` não muda o jogo, só mostra o número.

## RODADA 2 (28/11) — o chute fantasma longo e o pé na virada

Pedido do fundador: avançar nos dois itens em aberto acima.

### O que a régua mostrou (antes de mexer)

**O minuto do gol era tocado duas vezes.** O minuto do lance chega ao campo antes do gol: 200 ms do minuto,
1,3 s da chamada e depois o decisivo em câmera lenta. Nesse intervalo o 2D tocava a jogada do minuto inteira.
Quando o gol chegava, `encenarCadeia` voltava a bola pro começo do lance e todo mundo corria de volta.

**A geometria do plano e a forma do time não batem.** Quem o plano manda receber no gol estava a 20–70 m do
ponto, e às vezes o companheiro mais perto também estava a 15–40 m. Os passes do gol saem a cada 0,35–0,4 s.

**Metade dos começos de gol pegava a bola no ar.** A `limparCena` cortava o voo e a bola parava no meio do
caminho. A ponte saía dali, com o "mais perto" a 10+ m.

**A régua contava saltos como pé patinando.** Quando o corpo animado troca de dono, ou há corte de câmera, o pé
"anda" 6–58 m num quadro. Os "49 cm" de P95 da rodada 1 incluíam isso. Agora o apoio é descartado quando o pé
salta mais de 35 cm num quadro ou o corpo troca de dono.

**A régua ficou mais fiel ao jogo.** Ela agora toca o minuto anterior ao gol, com o aviso `cedo`, e depois a
chamada de 1,5 s. A métrica nova, `NA JOGADA DO GOL`, conta só os toques depois do quadro do gol.

### O que entrou

**O lance que vem (`aVista`).** O `QuickPlanPlayer` manda no quadro o lance do minuto:
- durante a chamada e o decisivo;
- no minuto de antes, com `cedo`.

O coreógrafo então chama `posicionarParaOLance`. Quem vai receber no lance, e quem o começa, sem jogar a posse de
agora, se aproxima até onde cobre o resto a 70% do pique no tempo do cronograma. Na chamada, quem já está perto
segura ali. A posse do minuto toca inteira.

Testei tocar só o prefácio do lance, a parte antes dele. A régua mediu pior (a bola fica noutro lugar e a ponte
sofre), então saiu. É só desenho: o desfecho continua no `lance`/`gol`.

**A bola no ar termina o voo.** O lance que começa com a bola no ar deixa ela pousar: o voo restante entra no
atraso e a ponte sai de quem chega nela.

**Quem toca no meio do lance (`trocasDoLance`).** A regra da ponte vale para o meio do gol: se o jogador do plano
não chega ao ponto a tempo, toca o companheiro que chega (até 3 m). Ficam sempre com o plano:
- quem finaliza;
- quem dá o último passe;
- quem tem skill no lance;
- o autor do gol.

Placar, MVP e estatísticas são do plano.

**Pivô do pé (`travarPes`).** Quando o pé travado fica a 12 cm do lugar em que o clipe o quer, ele dá um passo de
ajuste: levanta 9 cm e pousa no lugar novo em 0,15 s, um pé de cada vez. Isso vale devagar (< 3 m/s) e, correndo,
só na virada acima de 270°/s, porque na corrida reta o clipe já pisa sozinho.

### Números

Régua nova, as mesmas 40 partidas. "Antes" é `SEM_AVISTA=1 SEM_POUSO=1 SEM_TROCA=1 SEM_PIVO=1`.

| Métrica | Antes | Depois |
|---|---|---|
| Toques do gol com quem toca a > 2 m | 12,7% | **7,6%** |
| Toques do gol a > 4 m | 9,8% | **5,6%** |
| Toques do gol a > 8 m | 24 | **14** |
| Osso na bola no contato, P95 | 5,43 m | **2,90 m** |
| Pé patinando, P95 | 31,2 cm | **10,8 cm** |
| Pé patinando, giro devagar (< 3 m/s, > 270°/s), P95 | 71,9 cm | **33,2 cm** |
| Pé patinando, virada correndo (> 270°/s), P95 | 39,6 cm | **16,1 cm** |
| Pé patinando, corrida reta (< 90°/s), P95 | 6,6 cm | 5,9 cm |

Peso de cada peça no chute fantasma (o resto ligado):

| Desligado | Toques a > 2 m |
|---|---|
| Nada | 7,6% |
| O minuto de antes (`cedo`) | 10,0% |
| As trocas | 8,1% |
| Tudo | 12,7% |

**Régua da partida:** G3 3,8 → 3,6%; H1 5,3 → 5,5%; tempo de tela 238 s e nota 9,4, sem mudança. O D1 (36%) já
era esse antes.

**Portões:** passam todos.
- `lint`
- `test:partida-viva`
- `test:uma-verdade` (14/14)
- `test:momentos-3d`
- `test:camera-3d` (cortes a ≤ 0,2 s de um toque: 21 de 114)
- `test:estresse-partida-viva`
- `test:arena`
- `build`

### O que ainda fica

- **14 toques a mais de 8 m em 409:** quase todos o finalizador ou o último passe, que ficam com o plano por
  regra. Quando ele está a 60 m, nem com o minuto de antes chega.
- **O giro devagar ainda tem P95 de 33 cm:** um passo por vez não acompanha o giro de 180° na hora.
  - Um clipe de giro no lugar (Mixamo "Turn") resolveria melhor.
  - Limitar a pressa da virada no desenho é outra opção.
- **O `aVista` não foi visto rodando:** ele vem do `QuickPlanPlayer` real, e a régua imita o fluxo (minuto antes,
  chamada de 1,5 s). No jogo, o decisivo dá mais tempo, em câmera lenta.

## Portões de cada etapa
`npm run lint`, `test:partida-viva`, `test:camera-3d`, `test:uma-verdade` e a régua do corpo (antes × depois).

## RODADA 3 (29/11) — auditoria do PDF: o que foi feito, o que só foi dito, o que ficou de fora

Pedido do fundador: reler o PDF, separar o que foi feito do que só foi prometido, baixar animações do Mixamo e
implementar.

### A auditoria, seção por seção

| § do PDF | Situação antes desta rodada | O que esta rodada fez |
|---|---|---|
| 3 Antecipação / agenda | **Feito** (E1, S1, Rodada 2) | — |
| 3 Metadados dos clipes | **Parcial**: só `contato`, medido à mão | Script `scripts/medir-clipes-novos.mts` + `scripts/contato-clipe.mts` medem giro do quadril, deslocamento, velocidade, pico do pé/cabeça |
| 4 Warping de posição | **Feito** (≤ 35 cm) | — |
| 4 Warping de rotação / sockets | **Recusado** (sockets); rotação via ímã | — |
| 5 FSM / transições | **Rebaixado**: trava de peso e fase comum | C6 (mistura) segue 1,00 em todas as medições; o LOD quebrou isso e foi corrigido antes de entrar |
| 6 Foot IK + locking | **Feito** (S3 + pivô); quadril que desce **não feito** | — |
| 7 Normalização por osso | **Não feito** (só a soma global) | — |
| 8 Viradas | **Só dito**: "depois"; o clipe "Running To Turn" estava baixado e nunca foi ligado | **Feito e medido — e desligado** (ver abaixo) |
| 9 Diretor de TV: alvo ponderado (bola + futuro) | **Não feito**: a câmera olhava só a bola | **Feito**: transmissão 70% bola + 30% pra onde ela vai; atrás do gol 75/25 |
| 9 Sem corte no contato | **Feito** (S5) | — |
| 9 Não entregar o desfecho | Já estava certo: a câmera lenta vale pra toda finalização | — |
| 9 Mola criticamente amortecida, tempo mínimo de plano | **Não feito** | — |
| 10 LOD preditivo de corpos | **Feito** (S5) | — |
| 11 Expandir de 33 pra 60–75 clipes | **Não feito**: 33 clipes, 6 faltando | **Feito: 59 clipes** (24 baixados + 6 do pack que não eram usados) |
| 11 Pipeline no Blender | **Recusado** (o empacotador faz o papel) | O empacotador ganhou `corte` (só o trecho usado de cada clipe) |
| 12 Celular | **Só instrumento** (`?medir=1`), nada medido | Nada medido em celular ainda |
| 12 Animation LOD (mixer a 30/15 Hz) | **Não feito** | **Feito, medido — e desligado** |
| 13 Condução | Clipe faltando | **Feito**: "Dribble" (2,94 m/s) |
| 13 Interações pareadas | **Parcial** (desarme/tombo pelo coreógrafo) | Quem caiu: o companheiro reclama; quem fez a falta protesta |
| 13 Hand IK do goleiro | **Não feito** | — |
| 13 Som | **Não feito** (o 3D não tem som) | — |
| 14 Réguas | C1–C8 | + R3: pé durante a virada, por clipe; gestos; mergulhos; tempo do `atualizar()` |

**O que o PDF pedia e ninguém tinha olhado:**
- **O goleiro já começava no ar.** O voo começava no quadro do chute, já no contato do clipe, então o goleiro parecia
  adivinhar. A bola leva em mediana 0,71 s pra chegar.
- **Dois FBX do pack não abriam:** o passo lateral do goleiro (2) e a bicicleta.

### O que entrou (ligado)

- **Goleiro:**
  - **Mergulho na hora da bola:** o contato do clipe (mão na bola) cai quando a bola chega, pela velocidade dela no
    desenho.
  - O gesto sai pela altura de chegada:
    - pegada saltando no alto (`gkPegaAlto`);
    - bloqueio no chão de perto (`gkBloqueio`);
    - salto que não alcança no ângulo (`gkErra`);
    - mergulho, quando a bola vai pro lado.
  - **Passo lateral de goleiro** no lugar do trote de lado.
- **Comportamento (§11 "Comportamento" e "Emoção"):**
  - o companheiro mais livre à frente **pede a bola**;
  - o zagueiro **aponta** quando o rival chega a 32 m do gol;
  - na falta, quem fez **protesta** e o companheiro de quem caiu **reclama**.
  - No gol:
    - quem marcou tem 5 comemorações (sorteio fixo por jogador);
    - um em três companheiros **aplaude**;
    - do outro lado, metade **lamenta** e metade mostra **frustração**.
  - Parado, o gesto é de corpo inteiro; correndo, só no tronco.
- **Finalização e passe:**
  - **bicicleta**, com a bola acima de 1,45 m, rumo ao gol e de costas pra ele;
  - **lançamento** (chip correndo) no passe longo de quem corre;
  - **condução** com o clipe de drible.
- **Câmera preditiva** (acima).
- Todo clipe novo é **opcional**: sem o arquivo, o jogo usa o substituto.

### O que foi feito, medido e DESLIGADO (honesto)

**Viradas (§8):**
- Foram ligadas 9 viradas: giro no lugar de 90°/180°, virada correndo de 180°, corte correndo de 36° (com os espelhos) e
  a frenagem.
- Seguem o que o PDF pede: o giro do quadril sai do clipe na carga (`tirarGiro`) e a curva vai pra raiz desenhada.
- A régua mediu pior:

| | Sem viradas | Com viradas (melhor versão) |
|---|---|---|
| Pé patinando P95 | 10,9 cm | 11,4 cm |
| Giro devagar P95 | 34,8 cm | 40,7 cm |
| Pé durante a própria virada P95 | — | 35 cm |

- **Por quê:** os clipes são "no lugar" e o corpo do jogo segue andando na velocidade do coreógrafo. É o que o próprio
  PDF avisa: "se deslocar imediatamente em sentido oposto, o clipe não elimina moonwalk". Falta o coreógrafo frear
  antes da virada.
- **Ficou:** `semViradas = true` (o código está pronto); a régua liga com `COM_VIRADAS=1`.

**Animation LOD (§12):**
- Congelar o esqueleto de quem corre a 15 Hz fez o pé deslizar (P95 47 cm).
- Só com quem está quase parado, o LOD pulou 1% dos quadros: não paga.
- **Ficou:** `semLod = true`.

### Números (régua do corpo, 40 partidas)

- **Sem piora:** C1–C8 iguais aos da Rodada 2 (preparo 74%, osso na bola P50 0,42 m, pé P95 10,9 cm, mistura 1,00).
- **Gestos numa bateria:** 108 pedidos de bola, 16 zagueiros apontando, 4 reclamações de falta.
- **Mergulhos:** 12, com a bola chegando em P50 0,71 s.
  - As pegadas no alto, o bloqueio e o salto que não alcança não apareceram nessas 40 partidas.
- **Câmera** (`test:camera-3d`, 83 gols, nos dois modos):
  - bola fora do quadro no chute: 0;
  - cortes a ≤ 0,2 s de um toque: 14/100 e 21/114.
- **Pacote:** 59 clipes, 3,79 MB (era 2,99).
- **Carga:** redirecionar os clipes pros atletas levou 7,2 s no navegador (fatiado, durante o 2D).

### O que ainda fica

- **Coreógrafo que freia antes de virar:** isso destrava as viradas. É mexer no 2D, com régua de partida.
- **Do PDF, ainda não feito:**
  - mola da câmera e tempo mínimo de plano;
  - hand IK do goleiro;
  - quadril que desce;
  - normalização por osso;
  - som.
- **Nada visto com o olho nem medido em celular:** o painel do navegador estava escondido (1 fps).

## RODADA 4 (29/11) — os quatro que ficaram: virar freando, câmera com mola, mão do goleiro, quadril

### 1. Viradas religadas, com o corpo andando o que o clipe anda (§8)
O problema da Rodada 3 não era o jogo não frear: `moverCorpo` já limita a aceleração a 10 m/s², então quem inverte já
passa pelo zero. O problema era que o clipe de virada pisa num lugar e o corpo desenhado seguia o PONTO do jogo.
- **Root motion do pé plantado** (`andarDoClipe`): os clipes "no lugar" do Mixamo perderam o deslocamento; ele volta
  pelo pé que está no chão (a cada amostra, a raiz anda o contrário do que o pé mais baixo anda no corpo, com o giro
  da curva do quadril). Durante a virada o corpo desenhado anda ISSO, não o ponto.
- **O freio** (`Corpo.freio`): a diferença entre o corpo desenhado e o ponto, só de desenho (2D, bola e placar iguais).
  Depois da virada volta devagar (1,2/s); a passada usa a velocidade DESENHADA.
- **Só vira se cabe**: antes de tocar, calcula o atraso que a virada deixaria (o ponto na velocidade de agora × tempo
  do clipe − o que o clipe anda); acima de 0,8 m, não vira (1.335 recusadas em 40 partidas). O giro no lugar sai se o
  ponto arrancar (> 2,2 m/s). Só a virada que não cabe era a que fazia o pé saltar.
- **O corte correndo pra DIREITA saiu** (o arquivo patina 36 cm P95 contra 5 cm do da esquerda); `comCorteDireita`.

| (40 partidas, régua do corpo) | pé na virada P95 | C5 geral P95 | viradas |
|---|---|---|---|
| Rodada 3 (corpo segue o ponto) | 35,4 cm | 11,4 | 1.807 |
| fração fixa por clipe | 31,4 | 11,5 | 1.528 |
| root motion, teto 1,6 m | 13,5 | 11,5–11,8 | 1.533 |
| root motion + "só se cabe", teto 1,0 / volta 1,2 (**ligado**) | **9,2** | **11,1** | 134 |
| sem viradas | — | 10,9 | 0 |

Honesto: a virada em si ficou limpa (9 cm, abaixo do P95 geral), mas o C5 geral ainda fica 0,2 cm acima de sem viradas
(o que sobra é o corpo devolvendo o atraso: P95 12,6 cm nesses apoios). E só 134 viradas cabem — o resto do giro é o
ímã de antes. `semViradas = true` volta à Rodada 3.

### 2. Câmera com mola e tempo mínimo de plano (§9)
- **Mola criticamente amortecida** (o SmoothDamp dos motores) na posição e no olhar, no lugar do lerp exponencial (que
  saía com velocidade cheia no primeiro quadro quando o alvo mudava). Corte seco zera a velocidade.
- **1,5 s mínimo de plano** entre transmissão e atrás do gol (o chute, a falta direta, a cena nova e a decisão não esperam).

| test:camera-3d (40 partidas) | antes | agora |
|---|---|---|
| planos de < 1,2 s entre cortes | 10 de 22 | **0 de 10** |
| plano entre cortes P50 | 1,7 s | 4,7 s |
| cortes na jogada | 100 | 88 |
| tranco da câmera P95 / P99 | 35,6 / 64,8 m/s² | 31,2 / 54,9 |
| bola fora do quadro no chute | 0 | 0 |

### 3. A mão do goleiro na bola (hand IK) — e o achado no caminho
Medindo a mão no quadro do contato, a bola estava a **5,9 m** (mediana): o mergulho da Rodada 3 contava a chegada da
bola na linha do GOL (o goleiro fica 2–6 m à frente) e com a velocidade da bola do quadro do chute (ainda subindo do
zero). O contato caía com a bola na rede. Agora conta a chegada na linha do goleiro e refaz a conta a cada quadro
enquanto espera. Bola no contato: **5,9 m → 1,1 m** da mão (mediana; P50 da chegada 0,71 → 0,35 s).
O IK do braço (ombro → cotovelo → mão, o mesmo de duas juntas da perna) leva a mão à bola num sino de ±0,2 s em volta
do contato — as duas na pegada, a mais perto no mergulho —, só se a bola está ao alcance (braço + 35 cm): **a ≤ 25 cm
da bola: 0 → 2 de 11; ≤ 27 cm: 0 → 4**. Os outros estão fora de alcance (a defesa que não chega continua não chegando).

### 4. O quadril que desce
A perna que não alcança o pé travado puxa o quadril pra baixo (até 6 cm, suave, 12/s); o pé solto não afunda (volta
ao lugar do clipe). Perna curta > 1 cm na trava: **20,3% → 17,8%** das travas; P99 6,6 → 5,5 cm. Ganho pequeno.

### Interruptores da régua
`SEM_VIRADAS`, `SEM_FREIO`, `FREIO_MAX`, `FREIO_VOLTA`, `SEM_QUADRIL`, `SEM_MAO` (régua do corpo); `semMola`,
`semPlanoMin` (diretor); `semChegaNoGoleiro` (o mergulho contando a linha do gol, como na Rodada 3).

### O que ainda fica
Mistura conferida osso a osso, som, medida no celular, e ver tudo com o olho (o painel do app estava escondido).
