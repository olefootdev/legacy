# Análise — continuidade, cronologia e o 3D na partida inteira (06/12/2026)

O fundador assistiu a uma partida inteira (`/dev/partida-inteira`) e viu três problemas:

1. a bola está num lugar e, de repente, está em outro, e não dá para entender a construção dos lances;
2. o 3D não funcionou no começo;
3. o 3D não entrou nenhuma vez na partida.

Esta análise mede cada um e aponta a causa. Não muda nada no código: é o lado de cá do feedback, para juntar ao plano
do fundador.

## Como foi medido

- **No navegador:** a partida real em `/dev/partida-inteira?seed=fundador-1`, com um instrumento lendo a cada quadro:
  - onde a bola está e o tempo do campo (`co.t`);
  - os cortes de transmissão;
  - o minuto e a fase;
  - se o 3D está em cena.
- **Nos planos:** os 50 planos inteiros da avaliação (`AVALIACAO-50-PARTIDAS.md`), com 4.500 posses e 1.929 lances
  com cadeia. Para cada virada de minuto e cada lance foi medido onde a bola termina e onde a próxima coisa começa.

## 1. O 3D não entrou — causa achada, e é uma chave

| O que | Onde | Estado |
|---|---|---|
| Momentos 3D (gol, pênalti e 3 a 5 lances grandes em 3D) | `momentos3dLigados()` em `src/partida3d/momentos3d.ts` | **desligado**: precisa de `VITE_MOMENTOS_3D=1` ou `?3d=1` na URL |
| Cabine 3D (o jogo inteiro em 3D, de longe) | `visaoLembrada()` no mesmo arquivo | **desligada**: precisa de `VITE_CABINE=1` ou `?visao=cabine` |
| O palco 3D carregado antes do apito | `prepararPalco3d` (`naPartida.ts`) | só roda se os momentos 3D estiverem ligados |

- **Nenhum arquivo de ambiente liga essas chaves**: `.env`, `.env.development`, `.env.local` e `.env.production` não
  têm nenhuma das duas.
- **Na partida medida:** os quadros com o 3D em cena foram **0**, e o botão "Cabine" nem aparece na barra (ele só
  existe com o 3D ligado).
- **No jogo de verdade** (`/match/quick`) a regra é a mesma, então hoje **nenhum jogador vê o 3D**, nem na produção.
- **"No começo não funcionou":** pela mesma chave, o palco 3D nunca é preparado. Sem ele não existe a entrada em 3D nem
  a cabine.

**O que isso quer dizer:** o investimento em 3D (Genesis, JOHN, Epic e GASP, goleiro, uniforme, estádio) está pronto e
medido nas réguas, mas desligado na porta. A correção é ligar a chave. O que pede cuidado é a decisão por trás: ligar
só os momentos ou abrir na cabine. Hoje a cabine tem uma régua vermelha (cabeça maior que 12 px na câmera de longe) e
uma vigia que volta pro 2D se o aparelho passar de 45 ms por quadro.

## 2. A bola some de um lugar e aparece em outro

### Não é teletransporte de quadro

Nos quadros medidos, nenhum deslocamento rápido da bola aconteceu sem um voo (passe, chute) por trás. A bola não pula
sozinha. O que se vê vem de três coisas.

### 2.1 Os lances começam longe de onde a bola estava (a maior causa)

O lance (chute, defesa, escanteio, gol, cartão) é o momento que prende o olho. Ele traz a sua própria cadeia de ações,
com a geometria dela, que não sai de onde a bola estava na posse anterior.

| Lance | Distância mediana do fim da posse anterior ao começo do lance |
|---|---|
| Todos (1.929) | **14 m**, com **40% acima de 25 m** |
| Escanteio | 30 m |
| Cartão | 31 m |
| Pênalti | 68 m |
| Chute | 11 m |
| Gol | 8 m |
| Contra-ataque | 6 m |

Quando o lance chega, o campo tem de levar a bola e os jogadores até a geometria do lance. Faz isso com um voo rápido
ou com um corte de transmissão (a tela escurece e a bola volta em outro lugar). O próprio código reconhece o problema
(`coreografo.ts`, Match Director 2.0): "a geometria do plano e a forma do time no 2D não batem".

### 2.2 Os reinícios fazem a bola atravessar o campo

| Virada de minuto | Quantas | Distância mediana | Acima de 25 m |
|---|---|---|---|
| Saiu pela linha de fundo → tiro de meta | 11% das viradas | 54 m | 99% |
| Falta → cobrança | 23% | 22 m | 39% |
| Perdeu → roubada | 42% | **7 m** (contínuo) | 15% |
| Defesa → tiro de meta | 4% | 54 m | 96% |
| Gol → saída | 2% | 55 m | 92% |

O tiro de meta e a saída de bola são de verdade: a bola vai mesmo para lá. Na TV, porém, isso tem cronologia: a bola
sai, alguém busca, o goleiro arruma, o time se afasta. No campo vira um corte ou um voo de 54 m em menos de 1 segundo.
**Um quarto das viradas de minuto é um reinício que atravessa o campo** sem mostrar o caminho.

### 2.3 O minuto da tela é curto para o minuto do motor

- O motor joga **uma posse por minuto**: em média 4,1 ações (P90: 8), o que dá 2,1 s de jogo na régua natural do campo
  (P90: 4,5 s).
- O relógio da tela dá a cada minuto 2,6 s no modo Completa e 1,1 s no modo Lances.
- No modo Lances a posse não cabe, e `cortarParaCaber()` (`jogadaReal.ts`) **toca só o fim da posse**: o começo, a
  construção, é o que o relógio pulou. Isso é de propósito ("o começo é o que o relógio pulou").
- No navegador, 1 minuto de jogo levou cerca de 4,7 s de campo. Parte dos voos andou a **40–75 m/s** (um passe real
  anda a 15–25 m/s e um chute forte a ~30 m/s): a bola corre para caber no minuto.

### 2.4 A raiz: o resto do minuto não existe

Um minuto de futebol real tem ~2 posses, com ~40% de bola parada entre elas. O motor modela **uma** posse de ~10 s e o
resto do minuto não existe. Entre duas posses não há nada para mostrar: a próxima começa num reinício, num roubo ou num
lance com geometria própria. A construção que o fundador quer ver (sair jogando, circular, atrair, acelerar) só
aparece quando ela cabe nas 4 ações daquela posse.

## 3. O que isso significa para inteligência e cronologia

- A **inteligência** que medimos nas 50 partidas existe dentro de cada posse (decisão pelo espaço, leitura do placar,
  zona, esforço). Ela não aparece como **história**, porque a posse seguinte não continua a anterior de forma visível:
  - 40% dos lances começam longe;
  - um quarto das viradas de minuto atravessa o campo;
  - no modo Lances, a construção é cortada.
- A régua da partida dá nota 10 ao "fio da bola" porque mede saltos dentro do campo **simulado no Node**, quadro a
  quadro. Ela **não mede** a distância entre o fim de uma coisa e o começo da próxima, nem a velocidade da bola contra
  a do futebol. Faltam esses dois critérios na régua.

## 4. Caminhos (para cruzar com o plano do fundador)

Por ordem de efeito sobre o que o fundador viu:

1. **Ligar o 3D e decidir a porta.**
   - O mínimo é ligar `VITE_MOMENTOS_3D=1` no `.env` (dev e produção). Na partida, a página de dev passaria a abrir com
     o 3D.
   - A decisão é entre dois caminhos: abrir na cabine 3D (o jogo inteiro de longe) e cair no 2D só se o aparelho não
     aguentar, ou abrir no 2D com o 3D nos momentos.
   - Antes de abrir na cabine: resolver a régua vermelha da cabeça a 12 px.
2. **O lance nasce de onde a bola está.**
   - Hoje o lance chega com a geometria do plano e o campo corre atrás.
   - O caminho é o motor ancorar a cadeia do lance no fim da posse anterior: a primeira ação do lance sai da célula e
     do jogador onde a bola ficou.
   - Meta: **mediana < 8 m e menos de 10% acima de 25 m** (hoje: 14 m e 40%).
3. **Reinício com cronologia.**
   - Tiro de meta, saída e falta longe ganham um trecho curto e visível: a bola rola para fora, o goleiro busca e
     arruma, a barreira se forma.
   - Isso substitui o corte e o voo de 54 m.
   - O tempo sai do resto do minuto, que hoje não existe.
4. **A bola na velocidade do futebol.**
   - Teto de ~28 m/s no passe e ~35 m/s no chute.
   - Se a posse não couber, o relógio da tela espera, em vez de a bola correr. O modo Lances pode pular minutos
     inteiros sem lance, mas nunca o começo de uma construção que vai virar lance.
5. **Duas posses por minuto, ou a posse longa.**
   - É a mudança estrutural. O motor passa a jogar o minuto inteiro (posse, perda, reação, nova posse), e a
     construção existe porque o tempo existe.
   - Mexe nos intervalos travados do motor (gols, posse, cartões). A posse estreita (47–56%) que apareceu na
     avaliação vem da mesma raiz.
6. **Duas réguas novas**, para não declarar verde o que o olho vê vermelho:
   - continuidade entre coisas: fim da posse ou lance → começo do próximo, em metros, com o corte contado à parte;
   - velocidade da bola contra a do futebol (P95 do passe ≤ 28 m/s).

## Números de partida (para comparar depois)

| Medida | Hoje |
|---|---|
| Quadros com o 3D em cena | 0 |
| Lances que começam a mais de 25 m da bola | 40% |
| Viradas de minuto que são um reinício atravessando o campo (> 25 m) | ~25% |
| Roubada: distância até o começo da posse seguinte | 7 m (bom) |
| Ações por posse (média / P90) | 4,1 / 8 |
| Tempo de tela por minuto: Completa / Lances | 2,6 s / 1,1 s |
| Voos acima de 40 m/s | presentes (passe real: 15–25 m/s) |
