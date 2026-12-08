# Etapa 5 — O diretor de apresentação · nota 9,1 (07/12)

Roteiro: `docs/match-engine/ROADMAP.md`. Decisões do fundador: ⚑1 momentos 3D ligados, ⚑2 o minuto novo é o padrão,
⚑3 os três modos de assistir.

## O que mudou

### O diretor (`src/partidaViva/diretor.ts`, novo, só apresentação)

Não toca no motor nem na custódia: lê o plano que já existe e decide **o que entra em cena** e **quanto tempo de tela**
cada minuto tem.

- **Seleção dos lances** (`roteiroDaPartida`):
  - obrigatórios: gol, pênalti, vermelho, lesão nossa, e o lance que eles encenam;
  - candidatos: chances com xG ≥ 0,075 (`XG_DE_CHANCE`), defesas e os extras dos momentos 3D (prioridade ×3);
  - nota = peso do tipo × xG × drama (placar apertado depois dos 75', virada, goleada desce);
  - quota de 5 por time, espaçamento mínimo de 2 minutos, pelo menos 1 lance de cada time.
- **Orçamento por modo** (`ORCAMENTO_MS`):
  - Relâmpago 3 min: 4–6 chances, pré-roll de 5 s;
  - Estendido 5 min: 8–12 chances, pré-roll de 8 s, os beats do analista e o 1', 46' e 90' à vista;
  - quando o orçamento aperta, o diretor corta em degraus: tira o pós-roll, encurta o pré-roll (×0,6), faz ponte nos
    buracos de 2 minutos e, só no fim, tira chances até ficar com 2. Quando sobra, devolve minutos à vista pelo
    interesse.
  - Completa: a partida inteira, todos os eventos em cena, e o **time-lapse** (4×) nos minutos sem perigo
    (`perigoNoMinuto`); volta a 1× quando o perigo sobe.
- **Pré-roll e pós-roll:** as posses do pré-roll saem do plano (`possesDoPreRoll`), cada uma com o seu orçamento de
  tela; o coreógrafo toca uma depois da outra (`orcamentos`), e o relógio **espera** a última ação e o voo dela
  (`co.posseNoAr`, `RelogioDaPartida.segurar`, teto de 6 s).
- **A ponte** (`PonteNoCampo.tsx`): trechos de 3+ minutos sem lance viram o cartão "Enquanto isso", com o minuto
  correndo (60 ms por minuto), o placar, a estatística que mudou e a última fala. A imagem volta pela **vinheta de
  0,55 s** (`VINHETA_MS`), e o campo corta para onde a posse anterior deixou a bola (`entrarNaPosse`), sob a vinheta.
- **Os comandos do manager valem em todos os modos:** o diretor só escolhe o que mostrar. O replan continua sendo do
  servidor, e o roteiro é refeito quando chegam jogadas novas.
- **O custo de tela** (`custoDeTela`) usa as mesmas constantes do aparelho (`temposDoLance.ts`, `filme.ts`, o cartão
  do gol por modo, a espera do pré-roll). O estudo e o diretor usam a mesma conta.

### Onde mais mexeu

- `QuickPlanPlayer.tsx`: prop `modoDeAssistir`. O minuto anda pelo trecho do diretor, só os lances escolhidos ganham
  lead-in e encenação, e o que não entra em cena vai direto para o feed.
- `PartidaVivaPalco.tsx`: o botão de modo cicla Relâmpago → Estendido → Completa, o rótulo "acelerado 4×" e o cartão
  do gol com a duração do modo.
- `MatchQuickEngaged` (padrão Estendido), `PartidaInteira` (`?modo=`), Arena e Filme (Estendido).
- `regua-partida.ts`: o item **T (tempo de tela)** agora mede o diretor (Relâmpago contra os 4 min do fundador, o
  Estendido sai junto). Era o estudo do modo Lances, que a Etapa 4 deixou para esta etapa "medida com a régua
  corrigida, por modo".
- `regua-continuidade.ts`: `MODO=relampago|estendido` toca como o aparelho com o diretor.

## As réguas (revisão de desenvolvedor sênior)

### Régua do diretor (`npm run estudo:diretor`, 50 partidas por modo)

| Modo | Mediana | p10 · p90 · máx | Dentro de ±15% | Chances | Pontes |
|---|---|---|---|---|---|
| Relâmpago (3 min) | **3min04s** | 2min55s · 3min16s · 3min25s | **100%** | 4,2 | 6,0 |
| Estendido (5 min) | **4min55s** | 4min46s · 5min19s · 5min23s | **100%** | 7,8 | 6,3 |
| Completa | 13min30s | 7min19s · 14min23s · 15min34s | (sem orçamento) | 38,5 | 0 |

Nos três modos:

- todo gol e todo pênalti foram vistos;
- houve 1+ lance de cada time em 50/50 partidas;
- cortes secos: **0**.

Com a escalação de verdade da página (`/dev/partida-inteira`, 20 sementes), também ficou 20/20 dentro:

- Relâmpago: mediana 3min02s, máximo 3min19s;
- Estendido: mediana 4min55s, máximo 5min20s.

### No navegador (painel do app, `/dev/partida-inteira?seed=etapa5`)

| Modo | Duração | Previsto pelo `custoDeTela` | Quadro P50 · P95 · P99 | Erros |
|---|---|---|---|---|
| Relâmpago, sem toque | **4min05s** | 4min03s | 16,6 · 19,0 · 23,0 ms | 0 |
| Estendido, com o fundador clicando | 6min24s (3×3; sem toque seria 2×1) | 5min13s sem toque | 16,7 · 20,2 · 28,0 ms | 0 |
| Completa (1 min) | time-lapse "acelerado 4×" nos minutos calmos, 1× nas chances | — | — | 0 |

- **O modelo bate com o aparelho:** 243 s previstos contra 245 s medidos.
- **A semente etapa5 é a cauda:** são 6 gols decisivos e 1 pênalti, 7 momentos obrigatórios que o manager decide. Por
  isso o Relâmpago passa dos 3 min. O diretor mostra todo gol antes de respeitar o orçamento. A cauda é rara: 0 de 50
  nos planos de estresse e 0 de 20 com a escalação real.
- **A ponte aparece na tela** por cima do campo, também na cabine 3D: "Enquanto isso", 54', OLE 2 × 0 RIV, "No gol
  3 × 2", e a fala. Cada uma dura cerca de 2 s (5'→9', 14'→30', 34'→42').
- O Estendido com os cliques do fundador não serve para medir duração: as escolhas mudaram o plano (os replans
  trouxeram 4 gols a mais).

### Continuidade (`regua:continuidade`, 30 planos do motor padrão)

| Medida | Etapa 3 | Relâmpago | Estendido | Meta |
|---|---|---|---|---|
| **fio até o lance mostrado, mediana** | 23,5 m | **1,7 m** ✓ | **1,5 m** ✓ | < 8 m |
| fio até o lance mostrado, > 25 m | — | 12,0% ✗ | 13,2% ✗ | < 10% |
| fio com a bola rolando, mediana · > 25 m | — | 2,8 m · 10,0% | 2,0 m · 7,3% ✓ | < 8 · < 10% |
| espera do pré-roll (por partida) | — | 9,6 s | 17,4 s | (no custo) |
| pisca de papel | 1,1% | 1,0% ✓ | 0,9% ✓ | < 1% |
| cortes com a bola em jogo | 0 | 0 ✓ | 0 ✓ | 0 |
| reinício com corte (tiro de meta, saída) | 61% | 50% ✗ | 57% ✗ | < 20% |

### Nada quebrou (bateria)

- **Verdes:**
  - partida-viva;
  - relógio (87);
  - quick-engaged;
  - quick-clutch;
  - uma-verdade (14/14);
  - custódia (31/31);
  - momentos-3d;
  - câmera nas duas entradas (0 gols errados);
  - espetáculo;
  - leitura;
  - arena-filme e arena-ts.
- **Goleiro:** 1 de 133 gols com a bola atravessando a perna (3 cm, goleiro a 9,6 m da linha). É o **mesmo caso** que
  a Etapa 3 já registrou como anterior a ela, nos mesmos 60 planos. Não veio daqui. Fica com a Etapa 6 (o 3D crível).
- **Régua da partida: 8,9 → 9,3.** O tempo de tela foi de 0 para 10 (Relâmpago 2min59s, Estendido 4min55s). O D1 ("um
  comando virou atalho") já falhava antes, no motor, e fica com a recalibração da Etapa 7.

## O que fica aberto (medido, com dono)

1. **Reinício com corte em 50–57%** (o 3.4 que a Etapa 3 passou para cá).
   - O tiro de meta e a saída ainda entram pelo corte de transmissão, com a bola fora de jogo, como na TV.
   - Mostrar a bola saindo, o goleiro buscando e a bola posta na marca custa cerca de 5 s por reinício. Nem o
     Relâmpago nem o Estendido têm esse tempo.
   - O roteiro já previa: "o corte só fica quando o trecho não cabe no modo escolhido".
   - Cabe na Completa, que hoje tem um minuto de 2,6 s. Fazer ali pede segurar o relógio no reinício, como o pré-roll.
     Fica como item da Completa.
2. **12–13% dos lances mostrados começam a mais de 25 m da bola.** São os reinícios acima, o lance logo no 46' depois
   de uma ponte (a saída de bola) e algumas posses que acabam num passe errado. A mediana caiu de 23,5 m para 1,5 m.
3. **Completa:** o p10 de 7min19s mostra partidas com poucos eventos, que passam quase todas no time-lapse. Está
   certo, mas o modo não tem orçamento nem régua de duração.

## Nota da Etapa 5: **9,1 / 10**

| Critério | Nota |
|---|---|
| duração dentro do orçamento (±15%), estresse e escalação real, 100% | 10 |
| todo gol visto, 1+ lance de cada time, 0 cortes secos | 10 |
| o modelo de tela = o aparelho (243 × 245 s) | 10 |
| ponte e vinheta no aparelho (visível no 2D e na cabine, P95 19–20 ms, 0 erros) | 9,5 |
| Completa com time-lapse pelo perigo | 9 |
| nada quebrou (bateria verde, régua da partida 8,9 → 9,3) | 10 |
| fio do lance na tela (herdado): mediana 1,5–1,7 m, mas 12–13% acima de 25 m | 8,5 |
| reinício com cronologia (herdado da 3.4): 50–57% com corte | 6 |

A régua da própria etapa passa inteira. A nota fica em 9,1 por causa dos dois itens herdados, que continuam abertos
e anotados acima.
