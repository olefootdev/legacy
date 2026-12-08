# Etapa 3 — O minuto inteiro no motor · nota 9,0 (06/12, 3ª rodada)

Roteiro: `docs/match-engine/ROADMAP.md`.

## 3ª rodada (06/12): a chave virou padrão

O fundador decidiu: "Sim, 2,5× e padrão".

- **A chave está ligada por padrão** (`minuto_inteiro_ligado`). O motor de antes volta com `OLEFOOT_MINUTO=posse` (servidor) ou `minuto: "posse"` (pedido); `bancada.py --minuto posse`. Com ela, a saída é idêntica à do motor de antes da Etapa 3 (60/60).
- **Tetos de CPU com a chave, 2,5× os de antes:** `test:motor-posses` 100 ms, `test:prova-de-causa` 150 ms, `test:plano-salvo` 100 ms. Sem a chave, os de antes.

### Bateria com o padrão novo (sem nenhuma variável de ambiente)

| Teste | Resultado |
|---|---|
| `test:motor-posses` (1.000) | ✓ todos os intervalos travados dentro |
| `test:cadeia-lances` (300) | ✓ nenhum placar mudou, cadeias consistentes (gol com jogada 88,8%) |
| `test:prova-de-causa` (300) | ✓ (p95 93,8 ms, teto 150) |
| `test:plano-salvo` (1.000) | ✓ (equilíbrio 44,5% → 42,0%; p95 62,5 ms, teto 100) |
| `test:uma-verdade` · `test:custodia` | ✓ 14/14 · 31/31 |
| `test:arena` · `test:relogio` · `test:quick-engaged` | ✓ · ✓ 87 · ✓ |
| câmera 3D (40 planos, as duas entradas) · espetáculo · goleiro (60, G1) | ✓ · ✓ · 0% |
| `test:partida-viva` | ✓ (consertei a régua: veja abaixo) |
| régua da continuidade (30) | fio do lance 23,5 m ✗ · pisca 1,1% ✗ · velocidades ✓ |
| régua da partida (30) | 8,9 (D1 e tempo de tela já falhavam antes) |

- **`test:partida-viva` falhava desde a Etapa 4:** media a bola do gol aos 2,5 s cravados. Com o chute a 31 m/s e a festa esperando a bola, ela ainda não tinha chegado. A régua agora vale o ponto mais fundo que a bola alcança no minuto do gol (a bola entra: −1,5 m).

### O fio do lance no 2D: o que medi nesta rodada

Fiz cinco tentativas e **desfiz todas**: nenhuma passou de 3 m de ganho. O código está guardado fora do repositório para a Etapa 5.

1. só a última posse do minuto leva a bola ao lance (antes, todas as posses do minuto levavam);
2. o aparelho manda o minuto-base em vez de o campo adivinhar;
3. um "fecho do minuto": quem tem a bola faz o último toque até o lance, perto do fim do minuto;
4. antes de um lance, tocar só a última posse, com o minuto inteiro;
5. quem fica com a bola perto do lance segura ela lá.

O que as medidas mostraram (20 partidas):

- **A régua não imita o aparelho.** No aparelho, o minuto com lance dura 0,2 s mais o lance, e o minuto seguinte começa logo. A régua dá um minuto inteiro depois de cada lance. Com o tempo do aparelho, a mediana sobe de 21,6 para ~25 m.
- **43% dos lances vêm logo depois de outro lance**, sem nenhum tempo de tela entre eles. Nesses, a bola está onde o lance anterior acabou.
- **Os lances com `k > 0`** (27% + 14%) começam depois de posses do mesmo minuto que o aparelho pula (0,2 s). Exemplo, semente 1, 19': a 1ª posse do minuto, com 11 toques, não aparece, e o lance começa onde ela terminou.
- **Com um minuto livre antes do lance, a mediana ainda é ~25 m.** Mesmo dando 4 s ao minuto antes do lance, fica em 19 m. A compressão da posse no 2D perde o fim da posse: ela é cortada a 1–3 toques e às vezes nem começa antes do lance chegar.

As duas primeiras causas são **tempo de tela**: são do diretor da Etapa 5 (seleção de lances, pré-roll de 5 s, ponte entre lances). A terceira é do 2D desta etapa e continua aberta.

### Partida inteira no navegador (semente etapa3c, padrão novo, 2×)

- O plano veio com a chave (os eventos trazem `k`).
- 1×2 apito a apito, com a tela de fim de jogo, em 323 s reais.
- 0 erros no console. Só os avisos do navegador de `vibrate` sem toque, porque os cliques são automáticos.
- Quadro P50 16,7 ms, P95 16,9 ms; acima de 33 ms: 0,6%.
- Bola P95: 27,8 m/s.
- **0 teleportes** (eram 2 na 2ª rodada, com a chave desligada).

### Achados no plano (para o diretor da Etapa 5)

- **7,0% dos lances repetem 2+ ações do lance anterior.** O escanteio traz o chute que o causou, e a falta traz a falta que a gerou. Com o motor de antes eram 10,6%. Mostrados em sequência, a mesma jogada aparece duas vezes.
- **2,3% dos lances têm o 1º toque a mais de 40 m do `inicio`.** É o reinício (lateral, roubada) que não é uma ação da cadeia. Eram 3,7%.

---

## 2ª rodada (06/12)

## O que mudou

### Motor (`server/smartfield/motor_posses.py`), atrás da chave `OLEFOOT_MINUTO=inteiro` / `entrada.minuto = "inteiro"`

- **3.1 O minuto tem tempo.** São de 1 a 3 posses por minuto.
  - A 1ª posse usa o dado `seed|minuto`, o mesmo de hoje. As seguintes usam `seed|minuto|k`.
  - A bola parada come o relógio: tiro de meta 20 s, lateral 10, falta 25, escanteio 30, impedimento 15. O gol fecha o minuto.
  - Cada jogada leva `k`, `t0` e `t1`. São ~195 posses por partida.
- **3.2 O lance nasce da bola, no plano.** `cadeia.inicio` fica onde a posse anterior deixou a bola: **0 m** de distância (mediana e P90).
- **3.3 Recalibração** (`CAL_MINUTO`, só com a chave). Na 2ª rodada, as faltas foram de 0,22 para **0,25** por posse. Na bateria travada davam 16,8 por jogo, abaixo da faixa 18–28.
  - Testei mando 1,8 e duelo 0,17. O duelo 0,17 fazia o plano salvo do adversário tirar 5,4 pp da vitória da casa (o teto é 4), então voltei ao mando 2,0 e ao duelo 0,18.
- `bancada.py --minuto inteiro`.

### Faixas travadas com a chave (fundador, 06/12: "Sim, acompanhar a bancada")

- `test_motor_posses.py`: com a chave, gols **2,555–3,123** e faltas **18–28**, as faixas da bancada com fonte.
- `test_cadeia_lances.py`: com a chave, o "gol com jogada" vale **3+ ações** (`HIST_MAX`). A cadeia do gol agora é a posse inteira.
- Sem a chave, as faixas de antes, sem mudança.

### 2D (`src/partidaViva`): o lance começa de onde a bola está

Medi o defeito antes de mexer:

- **No começo de um minuto com lance, a bola do 2D estava a 18–28 m de onde o plano a deixou.**
- Em boa parte dos casos, a última ação da posse anterior **nem tinha acontecido**: a posse foi cortada pela seguinte.

O que entrou:

1. **O lance que vem** (`lanceQueVem`, coreógrafo). O aparelho já avisa, no minuto anterior, o lance do minuto seguinte (`aVista` com `cedo`).
   - A **última ação** da posse de agora leva a bola até onde o lance começa (`origemDoLance`), e quem recebe ataca o ponto.
   - A posse antes de um lance termina com folga: 70% do minuto em vez de 92%.
2. **O corte cabe no minuto de verdade** (`jogadaReal.tocarJogada`). O corte não contava o toque de abertura (a bola até quem faz a 1ª ação), e a posse passava do minuto. Agora conta tudo como vai tocar.
3. **A bola rolando para a falta termina de rolar** (`faltaMarcada`). Antes, a falta seguinte parava a bola no meio do caminho, a 10–20 m do lugar.
4. **`origem` na cadeia comprimida** (`compressao.ts`): onde a jogada do lance começa de verdade, antes da compressão.

Testei e **tirei** uma mudança: não medir o minuto da tela depois de um lance. Depois de cada lance, essa medida inflava o orçamento de 4 s para até 11 s. Corrigir isso ganhava 3 m no fio, mas fazia a bola ser chutada sem ninguém no pé dela (G3 3,9% → 5,5%), que é um defeito visível. Fica anotado para a Etapa 5, que refaz o relógio por modo.

### Câmera no gol de jogada longa (`caudaDoGol`, `encenarGol`)

- Com a chave, a cadeia do gol pode ter 11–17 ações. No teto de tempo do gol (4,2 s) ela não cabia.
- A festa começava pelo relógio com a bola ainda no meio da jogada, e a câmera 3D filmava o gol do outro lado do campo, ou a 72 m da bola.
- Agora o gol mostra as **últimas 6 ações**, e o resto vira ponte, como na compressão dos lances de baixa tensão. Nunca corta numa falta nem entre o desvio e o escanteio.

### Régua da continuidade

- A régua passa o `aVista` (o lance do minuto seguinte) ao 2D, como o aparelho faz.
- Medida nova `fio_lance_mostra`: a distância até a **origem** do lance, de onde a ponte sai. O `fio_lance` antigo mede até o `inicio` comprimido, que fica depois da ponte.

## Números (verificado por mim)

| Régua | Antes desta rodada | Agora | Meta |
|---|---|---|---|
| chave desligada: saída do motor | — | idêntica à de antes da Etapa 3 (60/60) ✓ | igual |
| chave desligada: `test:motor-posses`, `test:uma-verdade` | ✓ | ✓ | ✓ |
| **bancada com a chave (200)** | 6/6 · 8/9 | **6/6 · 8/9** (gols 3,00 · casa 47,5% · no alvo 48,2% · bola rolando 55,2 · faltas 20,8) | 6/6 |
| **bateria travada com a chave (1.333 + 500 + 500)** | 4 fora | **tudo dentro, menos o CPU** (gols 3,08 · faltas 18,5 · pior vence 16,4% · casa no igual 46,2% · gol com jogada 90,7%) | dentro |
| prova de causa, com a chave | ✓ conteúdo | ✓ (causa nula 300/300, marcar o 10 −44%) | ✓ |
| plano salvo, com a chave | ✓ conteúdo | ✓ (vazio 300/300, equilíbrio −2,5 pp) | ✓ |
| verdade única, custódia, com a chave | ✓ | 600/600 · 31/31 ✓ | ✓ |
| **câmera 3D, planos com a chave (40)** | ✗ 2 de 77 gols | **✓ todos** | ✓ |
| câmera 3D, chave desligada (40, as duas entradas) | ✓ | ✓ | ✓ |
| goleiro, planos com a chave (40) | — | G1 0% ✓ | 0 |
| espetáculo (com e sem a chave), relógio 87, momentos 3D | ✓ | ✓ | ✓ |
| leitura da cabine (120) | ✓ | ✓ (rompida 33% × fechada 23%) | ✓ |
| **fio até onde o lance começa, mediana** (30, sem a chave) | 24,9 m | **21,6 m** | < 8 |
| fio até onde o lance começa, mediana (40, com a chave) | 27,9 m | **23,7 m** | < 8 |
| papel que pisca | 0,9% | 1,1% ✗ | < 1% |
| bola chutada sem ninguém no pé (G3) | 3,7% | 3,9% | — |
| régua da partida (30) | 9,0 | 8,9 | — |

- **O goleiro com a chave desligada** dá 1 de 133 gols com a bola atravessando a perna. Já acontece com o código de antes desta rodada, nos mesmos 60 planos, então não veio daqui. Na Etapa 4 eram outros planos e 0%.
- **Os tetos de CPU com a chave** (sem nada rodando junto): o motor leva mediana 44 ms e P95 49 ms, contra 19/21 ms sem a chave. São 2,3× mais trabalho, porque são 2,2× mais posses.
  - `test:motor-posses`: P95 48 ms (teto 40);
  - `test:prova-de-causa`: 94 ms (teto 60);
  - `test:plano-salvo`: 62,5 ms (teto 40).
  - Testei um cache da tabela de ocupação: a saída ficou idêntica, mas sem ganho de tempo, e desfiz.

### Partida inteira no navegador (semente etapa3b, chave desligada, 2×)

- Resultado: 1×2, apito a apito, com a tela de fim de jogo.
- 0 erros no console.
- Quadro: P50 16,7 ms, P95 16,9 ms. Acima de 33 ms: 0,2%.
- Bola P95: 27,8 m/s.
- 2 teleportes (1 na Etapa 4); são os reinícios depois dos gols.
- Duração: 488 s reais.

## O que segurava a nota na 2ª rodada

1. **O fio no 2D** caiu 3–4 m, mas a mediana continua em 21–24 m (a meta é < 8). O que sobra, medido por tipo:
   - O lance que nasce de um **tiro de meta** começa no lugar onde o chutão do goleiro cai, a 40–60 m. É o reinício que o 2D ainda não mostra (item 3.4).
   - A **posse anterior ainda não acabou** quando o lance chega, em ~25% dos casos.
   - Em **minutos com dois lances**, o segundo começa de onde o primeiro terminou.
2. **3.4 Reinício com cronologia no 2D** (o reinício ainda tem corte em 61% das vezes; a meta é < 20%). O roteiro amarra o corte ao modo ("só quando o trecho não cabe no modo escolhido"), e os modos são da Etapa 5. Fica com ela.
3. **O pisca de papel subiu para 1,1%** (meta < 1%): +0,1 com a última ação indo ao lance e +0,1 com o corte novo. Um pisca real, sem passar por "sem papel", fica em 0,7%.
4. **Tetos de CPU com a chave:** a decisão é do fundador. Se forem 2,5× os de hoje (motor 100 ms, prova 150, plano salvo 100), a chave pode virar padrão.

## Nota da 2ª rodada: 8,8 / 10

| Critério | Nota |
|---|---|
| chave desligada intacta | 10 |
| bancada verde com a chave (6/6, 8/9) | 9,5 |
| faixas travadas com a chave (aprovadas), tudo dentro menos CPU | 9 |
| o lance nasce da bola, no plano | 10 |
| o lance nasce da bola, na tela (2D) | 6 (−3 a −4 m, longe dos 8) |
| nada quebrou (câmera consertada; pisca 1,1; régua da partida 8,9) | 8,5 |

## Nota da 3ª rodada: 9,0 / 10 — ainda não passa de 9

| Critério | Nota |
|---|---|
| motor de antes intacto (agora com `OLEFOOT_MINUTO=posse`, 60/60) | 10 |
| bancada verde com o padrão novo (6/6, 8/9) | 9,5 |
| faixas travadas, com os tetos de CPU aprovados: tudo dentro | 10 |
| o lance nasce da bola, no plano (0 m; repetição 10,6 → 7,0%; salto 3,7 → 2,3%) | 10 |
| o lance nasce da bola, na tela (2D): 23,5 m | 6 |
| nada quebrou (câmera, goleiro 0%, espetáculo, partida-viva consertada; pisca 1,1; régua da partida 8,9) | 8,5 |

**O que falta para passar de 9 é o fio do lance no 2D.** Pela medida desta rodada, ele tem duas metades:

- **Tempo de tela**, que é do diretor da Etapa 5: 43% dos lances vêm logo depois de outro, e as posses antes de um lance com `k > 0` ganham 0,2 s.
- **A compressão da posse no 2D**, que é desta etapa: mesmo com 4 s antes do lance, a bola fica a 19 m.
