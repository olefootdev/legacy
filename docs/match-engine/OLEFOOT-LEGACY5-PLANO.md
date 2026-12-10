# OLEFOOT LEGACY 5 — plano de melhorias (10/12)

Origem: o teste do fundador no Chrome depois do ciclo 2 (selo do comando no 2D e no 3D, diretor que põe na tela o lance
que o comando causou). Ele viu evolução nítida e listou o que ainda incomoda. Este plano junta isso com três
levantamentos feitos em 09/12: o diagnóstico do corpo 3D (código), a pesquisa de animações e bibliotecas (web e GitHub)
e a auditoria da lógica do jogo (código e réguas).

## 0. O que o fundador viu

| # | Feedback | Fase deste plano |
|---|---|---|
| 1 | A evolução da última bateria foi nítida | (ponto de partida: régua do legacy 8,5) |
| 2 | O pé no passe está muito ruim; buscar animação/pose melhor | F3 |
| 3 | O goleiro defende o chute e mesmo assim pula; se já pegou, tem que segurar | F2 |
| 4 | Jogador cai sozinho, como se tivesse se trombado | F1 |
| 5 | Na roubada de bola o jogo meio que trava: sem carrinho, sem empurrão, sem tentativa | F1 |
| 6 | O chute forte é o mesmo movimento do passe; precisa de intensidade | F4 |
| 7 | Pesquisar bibliotecas para enriquecer a experiência visual | F5 e F6 |
| 8 | Levantamento da lógica e inteligência: o que melhorou, o que inovar, o que evoluir | F7 (e §2) |
| 9 | Plano de melhorias olefoot-legacy5 | este documento |

## 1. Método (vale para toda fase)

Cada fase só avança quando a régua dela passa duas vezes seguidas:

1. **Implementar.** A menor mudança que ataca a causa medida (não o sintoma).
2. **Testar.** Régua automática da fase (30–40 partidas) e as réguas de guarda: `regua:legacy`, `regua:partida`,
   `estudo:diretor`, `test:relogio`, `test:camera-3d`, `test:espetaculo`. Nenhuma pode cair.
3. **Melhorar.** O que a régua mostrou de pior.
4. **Testar de novo.** Mesma régua, mesmas partidas (comparação justa).
5. **Melhorar.** Ajuste final.
6. **Avançar.** Só com a meta batida, as guardas intactas e a **conferência no Chrome** do notebook Windows (o que a
   régua não vê, o olho vê). Commit no `legacy-beta`, nota da régua atualizada aqui.

Toda régua nova nasce **antes** da correção, medindo o defeito atual: o número de partida fica registrado.

## 2. O jogo hoje (levantamento da lógica e inteligência)

### O que já funciona (e melhorou)
- **Uma verdade só.** O placar sai do servidor (`motor_posses.py`, 1–3 posses por minuto, duelos por atributo,
  espaço por célula, cartões com fair play e DNA); o aparelho só escolhe e encena. Custódia 31/31, uma-verdade 200/200.
- **Camadas de inteligência no motor:** decisivo (82% acerto / 30% erro), prova de causa (10 posses com × sem o
  comando), técnico rival por pontos esperados com histerese, psicologia (nervos, confiança, choque), skills, fora de
  posição.
- **No campo:** antecipação, papéis sem bola (apoio, profundidade, ultrapassagem, marcação, cobertura, linha), linha de
  4 que recompõe junto, linha de passe aberta pelo tempo de chegada do rival, pressão, goleiro que lê o ataque.
- **Ciclos 1 e 2 (09/12):** reação 3,0 s → 9,4; perdidos 9,1% → 0,1%; duelos 18 → 24,8; construção 7,8 → 8,2;
  sem bola 7,8 → 8,4; cruzamentos 10,5 por time; tensão pelo placar (item 9: 6 → 8); selo do comando no 2D e 3D e o
  diretor que põe na tela o lance causado (item 8: 4 → 9). **Régua do legacy 7,7 → 8,5.**

### O que ainda é roteiro e não decisão
- O sem bola ainda é regra de posição (apoio a +8 m na diagonal fixa, cobertura sempre 7 m atrás —
  `semBola.ts:180/239`); a grade de controle de campo e a fatia de utilidade de 250 ms prometidas na Fase 5 não existem.
- O motor enxerga o campo em 3×3: não distingue meia-lua de corredor.
- Os **duelos não carregam a verdade no corpo**: a roubada troca o dono da bola por tempo, sem distância nem gesto
  (`jogadaReal.ts:583-588`); a queda dispara por tempo, não por contato (`jogadaReal.ts:577/629`, `encenacao.ts:539-559`).
  É exatamente o que o fundador viu em 4 e 5.
- `cognitiveArchetype` existe no jogador e não é lido por ninguém. O técnico rival não aprende com o manager.
- Abaixo da meta: construção em 87% das partidas (meta 100%), linha junta 75% (90%), 2+ opções 72% (80%),
  item 10 produção 4 (plano em 18,5 s no Render grátis, lock do Supabase, narração IA sem crédito).

## 3. Diagnóstico dos problemas que o fundador viu

**(3) Goleiro pula na bola que ele pega.** A escolha do gesto (`mixamo3d.ts:1559-1564`) só pega a bola se o desvio
lateral for < 1,2 m; com distância < 9 m vira `gkBloqueio`; senão mergulho. O 3D não sabe que o desfecho é `defesa`
com a mão (o 2D já marca `co.jeito(goleiro,'mao')`, `encenacao.ts:813`), e o 2D ainda manda o goleiro andar para um
`zAlvo` aleatório (±2,5 m, `encenacao.ts:788`) — longe da bola, o desvio cresce e ele mergulha. Depois do `pega` não
há laço de bola presa: ele volta a `goleiroParado`.

**(4) Cai sozinho.** Todo `tombo` vem de gesto do coreógrafo disparado por relógio (`encenacao.ts:539/545/559`,
`jogadaReal.ts:577/629`); `seguir()` só põe alvo, não garante chegada. O 3D toca sem conferir (`mixamo3d.ts:1491-1503`)
e segura no chão 1,3 s.

**(5) Roubada trava.** Na retomada (`jogadaReal.ts:293-318`) o rival "protege parado", o ladrão anda até a bola e, no fim
do tempo, a posse troca. O gesto `desarme` é mandado **depois** de `co.dono = rec`, então no 3D o ladrão já é o dono e
o carrinho vira `dominio` (`mixamo3d.ts:1497-1499`). No drible perdido sem carrinho não vai gesto nenhum. Não existe
clipe de bote em pé, ombro ou proteção (`soccer tackle (3)` está no disco e fora do pacote).

**(2) Pé no passe.** O `passe` tem 0,22 s de preparo e, sem agenda, o golpe começa no quadro do contato — só se vê o
fim do movimento. O pé de apoio fica **solto** durante todo chute (a trava dos pés desliga em golpe, `mixamo3d.ts:1847`)
e não há IK no pé que bate: só a raiz é puxada até 35 cm. O passe bom (`passe2`, "Soccer Pass") só vai para metade do
elenco e só parado (`mixamo3d.ts:697`).

**(6) Chute = passe.** A escolha é só `chute`/`chuteCorrendo` (`mixamo3d.ts:686/1442`); a força (xG, distância) chega ao
`chutar` mas só liga câmera lenta (`encenacao.ts:809`) — o quadro do palco não leva força. `passe` e `chute` são duas
tomadas quase iguais do mesmo "kick soccerball".

## 4. Fases

### F1 — Duelo com corpo (itens 4 e 5) · primeiro, porque é o que mais quebra a ilusão
**Implementar**
- Queda só com contato: `tombo` só dispara quando o autor está a ≤ 1,2 m da vítima; se não chegou, espera até chegar
  (máx. 0,6 s) ou vira tropeço leve (camada aditiva, sem ir ao chão). Mesma regra no 3D (confere a distância antes de
  tocar `tombo`).
- Roubada com gesto: o gesto sai **antes** da troca de dono; a troca acontece no quadro do contato do gesto (não por
  relógio). Três botes, escolhidos por distância e velocidade relativa:
  - frente a frente, < 1,2 m → **bote em pé** (cutucada; `soccer tackle (3)`);
  - lado a lado em corrida → **ombro a ombro** (inclinação aditiva nos dois, tropeço no que perde);
  - 2–4 m atrás/de lado em sprint → **carrinho** (`carrinho`/`carrinho2`), com a raiz puxada para o pé encontrar a bola.
- O dono que protege não fica parado: gira de costas e conduz (proteção), até o bote.
- O desfecho (ganhou, falta, errou) continua vindo do servidor; o corpo só encena.

**Régua nova `regua:duelo-3d`** (30 partidas, roda no coreógrafo e no 3D sem navegador)
- quedas sem contato (autor a > 1,2 m no quadro da queda): meta **0%**;
- roubadas com gesto visível de bote: meta **100%**;
- "trava" (ladrão a < 2 m da bola, sem gesto, por > 0,8 s): meta **0 por partida**;
- variedade: os 3 botes aparecem em ≥ 80% das partidas.

**Entregue (10/12)** — a régua virou a linha "CORPO NO DUELO" do `regua:legacy` (30 partidas, antes → depois, conjunto
legacy; o v1.2 dá o mesmo):

| | antes | depois | meta |
|---|---|---|---|
| quedas sem contato | 93% (199/215) | **0%** (0/53) | 0% |
| roubadas no chão com bote visível | 1% (4/274) | **97%** | 100% |
| bote que o 3D virava "domínio" | 120/355 | **0**/541 | 0 |
| travas (dono parado, rival a < 2,5 m, > 1 s) | 0,8/partida | **0,2** | 0 |
| os 3 botes na partida | 40% | **97%** | ≥ 80% |

Como: `co.contato()` (a queda e a troca só no encosto), `co.perseguir()` (corre pra onde a vítima VAI estar; o
faltoso sai antes, se dá pra chegar; o alvo antigo volta no fim), `co.qualBote()` (em pé / ombro / carrinho pela
geometria), o bote sai antes da troca, o goleiro com a bola na mão não é pressionado (rivais a 7 m) e o dono que
espera protege (meio passo pra longe do rival). No 3D: o bote em pé é a estocada do carrinho cortada antes de deitar,
o ombro é uma camada (`inclinarDeLado`). Nota 8,5 → 8,5 (legacy) e 8,3 → 8,2 (v1.2): guardas iguais dentro do ruído.
Visto no Chrome (Windows): botes saindo a 1,3–1,8 m do rival.

**Ficou pra F7:** só ~1 em 4 faltas termina em queda. O motor escolhe o faltoso como o marcador da célula (3×3), e no
2D ele está a 15–60 m de quem conduz, com 1–3 s até a falta: ninguém chega. Antes a vítima caía sozinha; agora só cai
com contato. A correção é no motor (o faltoso mais perto de quem conduz), sem trocar o nome no 2D (o cartão é dele).

### F2 — Goleiro que pega e segura (item 3)
**Implementar**
- O desfecho entra no 3D: quando o 2D marca defesa com a mão, o 3D escolhe **pegar** (nunca mergulhar).
- O 2D para de mandar o goleiro a um ponto aleatório na defesa: ele vai **à linha da bola** (o ponto onde o chute cruza
  o plano dele).
- Seletor por zona de alcance (como nos jogos grandes): ponto do chute no corpo do goleiro → baixo central: `gkScoop`;
  peito: `pega`/`pega2`; alto central: `gkPegaAlto`; a um passo: passo lateral + pega (`gkLadoE/D`); fora do passo:
  mergulho — e o mergulho pega se a bola é fraca, espalma se é forte. **Regra: nunca mergulhar em bola dentro do alcance.**
- Laço "bola presa" depois da pega (pose final do `pega` segurada + `goalkeeper catch (3)` / `goalkeeper placing ball`,
  já no disco), até a reposição (`maoGoleiro`/`chutao`/`rolaGoleiro`).
- IK das mãos na bola (já existe `maoNaBolaDoGoleiro`) até o fim da posse dele.

**Régua `regua:goleiro` ampliada às defesas** (hoje só mede gols)
- mergulho em bola dentro do alcance: meta **0%**;
- defesa com a mão que termina com a bola nas mãos (distância mão–bola < 15 cm por 0,5 s): meta **≥ 95%**;
- os gols seguem como estão (G1 = 0%).

**Entregue (10/12)** — régua nova `npx tsx scripts/medir-defesas.mts <planos>` (`ANTES=1` = como era, `VER=1` lista as falhas):

| Medida | Antes | Agora (40 partidas · 2º conjunto, 30) | Meta |
|---|---|---|---|
| D1 mergulho numa bola no alcance | 15% | **0%** (0/159 · 0/108) | 0% |
| D2 bola na mão no fim do voo (≤ 35 cm) | 77% | **100%** (244/244 · 166/166) | ≥ 95% |
| D3 "voou"/"milagre" com mergulho | 41% | **100%** (89/89 · 61/61) | ≥ 80% |
| G1 gols com a bola atravessando o goleiro | 0% | 0% | 0% |

O que mudou:
- O 2D manda o desfecho ao 3D (`QuadroDoPalco.defesa`: ponto, altura, se é de voo e **quanto falta** pra bola chegar).
  O goleiro sempre reage à defesa (antes a reação dependia de um palpite que falhava, e ele ficava parado).
- Seletor por alcance: no alcance ele **pega** (`pega`/`pega2`, `gkPegaAlto` no alto, `gkScoop`/bloqueio na rasteira);
  mergulho só quando a narração diz que ele voou ("voou", "milagre", "espalmou").
- O mergulho foi medido no clipe: a mão chega na bola em 0,9–1,0 s (o pacote dizia 0,35 s), a 1,95 m pro lado e 1,1 m
  à frente num lado, 2,4 m e 0,75 m no outro. A bola vai exatamente aí; ele mergulha de frente pro campo; o contato do
  clipe cai na hora da chegada; a mão segura a bola do contato até a queda (IK).
- Bola presa: na pega as duas mãos seguram a bola (IK com rampa) enquanto ela é dele.
- Guardas: relógio 87 ✓ · câmera nos gols ✓ · espetáculo ✓ · corpo 3D não piorou · RÉGUA DO LEGACY 8,4 (8,5 antes: ruído).
- Chrome (notebook): o goleiro pega no peito e fica com a bola, sem pular.
- Fica pra depois: no Chrome a tela 3D toca o lance alguns segundos atrás do 2D (o diretor), então o "congelar no
  2D" não mostra o mesmo quadro — a régua mede pelo 3D, que é o que vale.

### F3 — O pé no passe (item 2)
**Implementar** (a técnica que todos os jogos de futebol usam: alinhar o quadro de contato)
- Cada clipe de chute/passe com o quadro do contato e o osso que bate (pé direito/esquerdo) marcados.
- O golpe começa **antes**: velocidade do clipe ajustada (±15%) para o quadro do contato cair na chegada da bola, com o
  preparo inteiro visível (hoje começa no contato).
- **Pé de apoio travado** durante o golpe (ligar o `travarPes` só no pé de apoio).
- **IK de duas juntas no pé que bate** nos últimos ~100 ms, para o peito do pé encontrar a bola; a bola sai no quadro do
  contato, nunca antes.
- `passe2` (Soccer Pass, parte interna) para todos nos passes curtos; `passe` para o passe tenso.
- Pé bom: o jogador bate com o pé do lado da bola (espelhar o clipe quando preciso).

**Régua `regua:corpo-3d` (já existe, C1–C6), metas novas**
- C2 distância pé–bola no contato: meta **≤ 10 cm** em ≥ 90% dos toques;
- C5 pé de apoio patinando durante o golpe: meta **≤ 3 cm**;
- C1 preparo visível: **≥ 0,2 s** antes do contato em ≥ 90%.

**Ciclo 1 (10/12) — parcial.** `npx tsx scripts/medir-corpo-3d.mts <planos>` (linhas `C5g` e `LEGACY 5 · F3`):

| Medida | Antes | Agora | Meta | |
|---|---|---|---|---|
| folga pé–bola ≤ 10 cm no contato (osso a ≤ 21 cm do centro), com o 2D na bola (≤ 1 m) | 22% | **90,6%** | ≥ 90% | ✓ |
| idem, todos os toques (inclui o chute fantasma do 2D, quem toca a > 2 m) | 18% | 82% | — | |
| preparo ≥ 0,2 s, com o 2D na bola | 72% | 78% | ≥ 90% | ✗ |
| pé de apoio no golpe de pé (P50) | 63 cm | 29 cm | ≤ 3 cm | ✗ |

O que entrou:
- **IK de duas juntas no pé que bate** (`peNaBola`): de 0,12 s antes do contato a 0,1 s depois, a ponta do pé vai à bola.
- **Mãos na bola no lateral** (o mesmo IK do goleiro).
- **Cabeceio pela altura de chegada**: a agenda leva a altura em que o cruzamento chega (`h1`); alta = com salto.
- Deslize da raiz até a bola 0,35 → 0,7 m (no preparo).
- O toque da fila, com o 3D em cena, segura 0,4 s com o pé na bola e a agenda mostra a hora certa; quem desistiu de
  esperar prepara de novo a 2,5 m da bola (era 1,6).
- **Pé de apoio travado** na janela do golpe (o pé mais longe da bola).

O que falta (ciclo 2):
- **Preparo**: a maior parte dos toques sem preparo é o corpo que preparou na hora do plano, a bola atrasou (o pé
  ainda chegando) e ele desistiu; quando o toque sai, a agenda já não o mostra. A agenda tem que acompanhar a hora
  real do toque (trabalho no 2D).
- **Pé de apoio**: frear o corpo desenhado no golpe derrubou o contato (61%) e o 2D desacelerar quem vai tocar não
  mudou nada — o deslize vem do próprio clipe (os golpes do pacote são "no lugar": o corpo anda dentro do clipe e o pé
  plantado escorrega). A saída é a da virada: o corpo desenhado anda o que o clipe anda no pé plantado (root motion
  extraído do clipe).
- Chrome: sem erros; a câmera de jogo é aberta demais para ver centímetro de pé — o contato fica pela régua.

**Ciclo 2 (10/12).** Duas rodadas de planos (`olefoot-camera3d.json` · `olefoot-legacy.json`):

| Medida | Ciclo 1 | Ciclo 2 | Meta | |
|---|---|---|---|---|
| folga pé–bola ≤ 10 cm, com o 2D na bola | 90,6% | **91,1% · 91,1%** | ≥ 90% | ✓ |
| preparo ≥ 0,2 s **em tempo de tela**, com o 2D na bola | 39% | **89,4% · 90,8%** | ≥ 90% | ≈ (1 de 2) |
| pé de apoio no golpe de pé (P50, sem o pé que bate) | 12 cm | **3,3 cm · 3,4 cm** | ≤ 3 cm | ≈ |

A régua mudou em duas coisas — as duas deixavam o número melhor do que a tela:
- **Preparo em tempo de tela.** A linha antiga contava o tempo do CLIPE (contato − início); quando a bola saía antes, o
  clipe saltava pro contato e o salto contava como preparo. Medido de verdade, o ciclo 1 tinha 39% (não 78%). A linha
  antiga segue impressa.
- **O pé de apoio sem o pé que bate.** Na janela do contato a régua media o pé que bate (o IK o leva à bola) como apoio.

O que entrou:
- **Pé de apoio:** os dois pés travados o golpe de pé inteiro (não só o de apoio na janela) e, logo DEPOIS do contato,
  o corpo desenhado não anda o que o ponto anda (o freio da virada, de +0,03 a +0,35 s do contato). Frear antes do
  contato tirava o pé da bola (70–80%); o 2D desacelerar quem vai tocar não mudou nada (desfeito).
- **Preparo — a agenda com a hora de verdade:**
  - o 3D desconta um passo do 2D (0,1 s): o quadro é interpolado, o toque aparece um passo antes da hora da agenda;
  - quem bate parado a até 1,6 m da bola, com o toque dele ainda na agenda, segura o gesto até 1,2 s (desistia em 0,25 s);
  - o toque da fila substitui a mira com a hora do plano (o 3D pegava a primeira da lista, a velha);
  - o toque da ponte / jogada com hora de quem já está na bola segura 0,4 s (saía no mesmo passo);
  - o chute do lance (`noPe`) com a bola no pé segura 0,4 s com a agenda mostrando (`chuteNoPe`); a bola alta não espera;
  - a bola no ar chegando em quem vai bater: a hora é a chegada; o cabeceio de finalização vai como cabeceio
    (era chute, com a bola a 1,95 m).
- Tentado e desfeito: segurar mais (SEGURA_MAX 0,5/0,8 piorou), o 2D frear quem vai tocar.

O que sobra: o cabeceio de finalização com a cabeça a 0,3–0,5 m da bola (19 casos — é a mira da cabeça, F4) e o
pé de apoio correndo a > 5 m/s (P50 ~20 cm: o clipe "no lugar"; root motion do golpe fica pra F5, com os clipes novos).
Chrome (notebook): o chute segurado dispara (`chuteNoPe`), sem erros no console; a câmera do diretor toca o lance atrás
do 2D — o centímetro fica pela régua. Guardas: diretor ✓, câmera ✓, espetáculo ✓, G1 0%, F2 0% · 99% · 99%,
legacy NOTA 8,4 (igual), relógio 87 ✓.

### F4 — Chute com intensidade (item 6)
**Implementar**
- A força viaja no quadro do palco: `toque.forca` (0–1) a partir de distância, xG e altura do alvo.
- **Matriz de chute** (altura da bola no contato × força × ângulo corpo/alvo × velocidade × pé), no lugar do
  "chute ou passe":
  - passe curto (`passe2`), passe tenso (`passe`), lançamento (`lancamento`), cavadinha (`cavadinha`, já no disco);
  - chute colocado (`chute`), **chute forte** (preparo longo: `cobranca` / "soccer penalty kick", braços abertos,
    corpo por cima da bola), chute correndo (`chuteCorrendo`);
  - **voleio** e meia-bicicleta (`Scissor Kick`, já no disco), bicicleta (`bicicleta`), cabeceio (`cabeceio`/`cabeceioAlto`).
- Câmera e som acompanham a força (o chute forte tem estalo e tremor leve).

**Régua `regua:chute`** (nova)
- chute com xG ≥ 0,15 de fora da área usando o gesto de passe: meta **0%**;
- ≥ 4 gestos de pé diferentes por partida em ≥ 90% das partidas;
- coerência: gesto × força (tabela) sem contradição.

**Entregue (10/12).** `npm run regua:chute` (as linhas `LEGACY 5 · F4` da régua do corpo). Duas rodadas (`olefoot-camera3d.json` · `olefoot-legacy.json`):

| Medida | Antes | Agora | Meta | |
|---|---|---|---|---|
| finalização de fora da área com gesto de passe | 0% (0/32) | **0% (0/33 · 0/25)** | 0% | ✓ |
| gesto × força em contradição | 40 | **0 · 0** | 0 | ✓ |
| ≥ 4 gestos de pé por partida — partidas com ≥ 10 toques de pé vistos | — | **89% · 87%** | ≥ 90% | ≈ |
| idem, todas as partidas (a régua só vê as jogadas dos gols: 3–9 toques em várias) | 58% | 58% · 54% | — | |
| chute forte (`cobranca`) nas finalizações | 4 | 17 | — | |

O que entrou:
- **A força do toque** (`src/partidaViva/forca.ts`, `forcaDoToque`): finalização 8 m = 0,35 → 30 m = 1; passe 6 m = 0 →
  46 m = 1 (bola alta +0,1). Vai no quadro (`toque.forca`, `toque.chute`) e na agenda (`agenda[].forca`).
- **A matriz** (`golpeDaMatriz`, mixamo3d): finalização forte (≥ 0,65, sem disparada) = `cobranca` (preparo longo,
  braços abertos, corpo por cima da bola); correndo = `chuteCorrendo`; senão `chute` (colocado). Passe: longo e forte
  ou correndo = `lancamento`; fraco e parado = `passe2` (chapa); tenso = `passe`. Altura continua mandando
  (cabeceio, cabeceio com salto, bicicleta).
- **A força de verdade desmente o armado**: a agenda estima a força por um destino que pode mudar; se no contato a
  força desmente o gesto armado (chapa numa bola forte, lançamento curto), troca pelo da matriz no próprio contato.
  A régua dá à troca o preparo que o corpo já mostrou.
- **Som e câmera**: o chute forte tem o estalo (`chuteForte`, som.ts) e o tranco da câmera pela força (diretor3d).
- Tentado e desfeito: armar só o passe "neutro" quando a força é da agenda (a variedade caiu pra 44% e o apoio subiu).
- **Voleio fica pra F5**: o "Scissor Kick" do disco (`novos3`) é a mesma animação da `bicicleta` — não há clipe de voleio.

De quebra a F3 fechou o pé de apoio: **2,1 cm · 2,2 cm** (meta ≤ 3 cm ✓), com o contato em 92% e o preparo em tela
89,7% · 90,8%. Chrome (notebook): chute forte de longe (força 1,0, gol, xG 0,12) sem erro no console; a câmera do
diretor já está na bola quando o 3D chega no lance — o gesto fica pela régua. Guardas: diretor ✓, câmera ✓,
espetáculo ✓, G1 0%, F2 0% · 99% · 99%, legacy NOTA 8,4 (igual), relógio 87 ✓.

### F5 — Fontes de animação (itens 2, 6, 7)
O que temos: Mixamo (no `jogador.glb`), GASP só de locomoção (no `epic.glb`, fora do git) e clipes no disco ainda não
empacotados (`soccer tackle (3)`, `goalkeeper catch (3)`, `goalkeeper placing ball`, `Scissor Kick`, `Receive`,
`stall soccerball`, `kneeing soccerball`, `header soccerball (2)`, `fallen_idle`). **O GASP não tem chute, bote,
empurrão nem reação de contato** — só locomoção, saltos, quedas de pulo e escalada. Não adianta buscar lá os gestos de
bola.

Caminhos, do mais barato ao mais caro:
1. **Empacotar o que já está no disco** (F1–F4 usam boa parte). Custo zero.
2. **Mixamo**: buscar "soccer", "goalkeeper", "header", "tackle" no site e baixar o que falta (pega de goleiro, bote,
   chute de peito de pé). Grátis.
3. **Gravar um jogador de verdade** com captura por vídeo (Rokoko Vision tem plano grátis; DeepMotion e Move.ai pagos):
   ~40 tomadas curtas (passe interno, peito do pé, chute forte, voleio, bote em pé, ombro, proteção, pega e reposição do
   goleiro), limpar no Blender e passar para o X Bot. **O resultado é nosso** — licença limpa.
4. **Pacote pago**: "Ultimate Soccer-Football Motion Set" (Maxdesign-3D, Fab, 150+ clipes), Sport Motion Pack
   (Reallusion/ActorCore, 70 clipes, goleiro forte), packs da Unity Asset Store. Fica fora do git como o `epic.glb`.
5. **Estudo**: os dados de animação do Google Research Football (repositório Apache-2.0, `data/media/animations`
   separados por passe, chute, carrinho, domínio, desvio, tropeço) — e principalmente o **seletor** deles
   (`CrudeSelectionQuery`), que escolhe o clipe por tipo, pé, velocidade de entrada e direção da bola e ajusta o corpo
   para o quadro do contato cair na bola. É o modelo para a matriz da F4.

**Atenção de licença (decisão do fundador):** a pesquisa encontrou respostas da Epic dizendo que o conteúdo de amostra
(GASP) só pode ser usado **dentro da Unreal** — no site, o navegador de cada visitante baixa o `epic.glb`. A Mixamo
permite uso comercial no jogo mas não a redistribuição dos arquivos crus, e o `jogador.glb` com os clipes Mixamo está
no repositório público. Sugestão: confirmar com a Epic antes do lançamento e, até lá, ter a locomoção gravada por nós
(caminho 3) como reserva.

**Entregue (10/12) — caminhos 1 e 2 (disco + Mixamo), decisão do fundador.** Sete clipes novos no `jogador.glb`
(96 → 100 clipes, 4,3 → 4,4 MB); os FBX ficam fora do git (`novos/pack3`, `novos/pack4`).

| Clipe | De onde | Quando toca |
|---|---|---|
| `noChao` ("Fallen Idle") | disco | depois do tombo, o caído mexe no chão (antes: congelado 1,3 s); está na pose do levantar, então a virada de 90° do tombo pro levantar agora é lenta, deitado (antes: um estalo de 0,02 s) |
| `tomboRola` ("Soccer Tackle" 3 = *Running Fall Over A Slide Tackle*) | disco | metade das vítimas do carrinho: salta, cai e levanta sozinha em 2,3 s |
| `coxa2` ("Kneeing Soccerball", esquerda) | disco | metade dos domínios de coxa |
| `trancoParado` · `trancoAndando` · `trancoGiro` ("Shove Reaction" ×2, "Shoved Reaction With Spin") | Mixamo | quem perde a bola num bote em pé / ombro **com contato** sente o tranco (sem cair): parado, andando, e um em três andando gira |
| `roleta` ("Soccer Spin") | Mixamo | o drible que passa com o marcador a < 3 m, um em três (só o corpo; o 2D é o mesmo) |

Réguas (30 partidas; deu o mesmo nos dois conjuntos): **REAÇÃO NO CONTATO** (linha nova do `regua:legacy`) — tranco
1,2/partida, **0 sem rival a ≤ 1,5 m**; roleta 0,1/partida. A régua do corpo ganhou a linha `F5: clipes novos tocados`
(ela só vê as jogadas dos gols: o `tomboRola` aparece). F1 igual (0% de queda sem contato, 96% de bote visível,
3 botes em 100%); F3/F4 iguais (92% · 89,7–90,8% · 2,1 cm · 0 · 0); guardas: diretor ✓, câmera ✓, espetáculo ✓, G1 0%,
F2 0% · 99% · 99%, NOTA 8,4, relógio 87 ✓. Chrome (notebook): o tranco disparou num lance em 3D, sem erro no console.

O que aprendemos:
- Quatro FBX do pacote não abriam no three ("Unknown property type"): `scripts/reexportar-fbx.py` passa pelo Blender
  (só o trecho da animação — sem isso o clipe vinha com 8,3 s). Conferido o pose no nosso boneco: os ossos batem.
- O "Soccer Tackle" (3) parecia o salto por cima do carrinho que não encosta, mas ele **cai** — usado ali, quebrava a
  regra da F1. Virou a outra queda da vítima (com contato).
- O personagem logado no Mixamo exporta `mixamorig5`, `esqueleto de outro tamanho` (×1,18) — o empacotador já traduz.
- **Não existe voleio** nem no disco nem no Mixamo (busca "volley": 0; "Scissor Kick" = a `bicicleta`). Fica pros
  caminhos 3/4 (gravar ou pacote pago), junto com o bote em pé de verdade (hoje é a estocada do carrinho cortada).
- "Dribble" do Mixamo é o `conduz` que já temos; os "Goalkeeper Placing Ball" (3,5 s e 8 s) não cabem no preparo de
  0,4 s da reposição — ficaram de fora.

### F6 — Bibliotecas para a experiência visual (item 7)
Por ordem de impacto ÷ esforço:
1. **IK próprio de duas juntas** (~60 linhas, sem dependência): pé na bola (F3), pé de apoio, mão do goleiro (F2).
   O `CCDIKSolver` do three.js é a alternativa pronta.
2. **Camadas aditivas do three.js** (`AnimationUtils.makeClipAdditive`): tropeço, ombro, inclinação na curva,
   respiração — sem clipe novo (F1).
3. **pmndrs/postprocessing** (SMAA, bloom, vinheta, profundidade de campo no replay, oclusão ambiente N8AO): o 3D ganha
   cara de transmissão. Medir no celular.
4. **Rapier (rapier.js)**, ragdoll ativo só nas quedas grandes (carrinho forte, choque): o corpo segue a animação, no
   impacto vira física por ~0,5 s e volta pelo clipe de levantar. Depois da F1, só se a régua pedir.
5. **Torcida instanciada** (`@three.ez/instanced-mesh`, animação gravada em textura) — estádio mais cheio sem custo.
6. **Motion matching** (porte do `orangeduck/Motion-Matching`, MIT): curvas e arrancadas sem patinar. É o último passo:
   só vale com uma base de locomoção própria (F5 caminho 3).

**Entregue 10/12.** Levantamento antes de codar: os itens 1, 3 e 5 **já estavam no jogo** — IK de duas juntas
(`ikPerna`, `ikBracoComPolo`, usado na F2/F3), pós-processamento com níveis automáticos (`acabamento3d.ts`:
alto/médio/baixo, pisos de 50/28 qps, `?qualidade=`) e torcida instanciada (`torcida3d`). O que faltava era o item 2:

| Camada | O que faz | Onde |
|---|---|---|
| **Tranco em meio corpo** | quem leva um tranco correndo (> 1,8 m/s) toca `trancoAndando`/`trancoGiro` **só no tronco** (`soTronco`, ombros, braços, cabeça) por cima da corrida; as pernas seguem a locomoção | `mixamo3d.ts` `camadaDeReacao` |
| **Respiração** | o peito sobe e desce (Spine2 + ombros), mais fundo e mais rápido com o fôlego (sobe correndo > 5 m/s, desce parado); só com o corpo parado/devagar e sem golpe | `postura.ts` `respirar` |

Réguas (`npm run regua:camadas` = 12 partidas, todos os lances, um tranco de teste a cada 3 s num jogador correndo —
nos lances gravados quase não há roubada, então sem o teste a régua não vê reação nenhuma):

| | antes (corpo inteiro, `SEM_CAMADA=1`) | depois (camada) |
|---|---|---|
| pé patinando nas reações, P50 · P95 | 83,8 · **847 cm** (o corpo inteiro anda no clipe enquanto o 2D corre) | 0,0 · **9,4 cm** (trancoGiro 6,8 · trancoAndando 9,4) |
| pé patinando geral (C5) P95 | 6,9 cm | 7,1 cm |
| `atualizar()` por quadro P50 · P95 | 2,34 · 2,90 ms | 2,42 · 3,01 ms (+0,1 ms) |

O P95 de 9,4 cm é o da própria corrida por baixo (a camada não mexe nas pernas); a meta de 7 cm fica para o motion
matching. Ciclo 2 no outro conjunto: igual (9,4 cm). Réguas F1–F5 e guardas sem queda: F3 89,7–90,8%, F4 0/33 e
0 contradições, C5g 2,1–2,2 cm, diretor ✓, câmera ✓, espetáculo ✓, D1 0% / D2 99% / D3 99%, G1 0, relógio 87 ✓,
CORPO NO DUELO igual, tranco 1,2/partida, NOTA 8,4.

**Chrome (notebook):** 3D no nível médio a 59,9 qps de mediana e 59,2 no pior 5% (desktop, 1458×738); o nível
automático desce alto → médio sozinho em ~48 qps. Sobra um **tranco na entrada do 1º lance 3D** (pior quadro 250–380 ms,
uma vez por partida, já existia): testei subir as 30 texturas da cena no aquecimento — não mudou (283 × 250 ms), revertido;
a causa segue aberta. Celular de verdade não foi medido (não redimensionei a janela do fundador).

Fica para depois: **Rapier** (nenhuma régua pediu: 0% quedas sem contato e o `noChao` da F5 já cobre a queda grande) e
**motion matching** (precisa da base de locomoção própria).

### F7 — Inteligência (item 8: evoluir e inovar)
**Evoluir (o que já existe e está abaixo da meta)**
- Grade de controle de campo (21×14) no coreógrafo e fatia de decisão de 250 ms para o sem bola (prometidas na Fase 5):
  apoio e cobertura escolhidos pelo espaço, não por distância fixa. Metas: 2+ opções **≥ 80%**, linha junta **≥ 90%**.
- Construção em 100% das partidas (o motor garante pelo menos uma posse de 5+ passes por partida).
- Motor em grade mais fina (meia-lua × corredor) para o passe procurar o espaço de verdade.

**Inovar (ganchos que o código já tem)**
1. **Mundo paralelo na tela**: a prova de causa já calcula o jogo sem o comando — mostrar o replay "sem você" lado a
   lado. Nenhum jogo de manager pode fazer isso de forma honesta; o nosso é determinístico.
2. **Narração que explica o porquê**: o `quickNarrate` já existe; alimentar com prova de causa, psicologia e a postura do
   técnico rival ("o técnico deles foi para o tudo ou nada aos 80'"). Precisa de crédito de IA.
3. **Personalidade dos jogadores**: ligar o `cognitiveArchetype` na psicologia (nervos, confiança, cartões) e na margem
   do papel sem bola — o esquentado leva mais cartão, o líder segura o time depois do gol sofrido.
4. **Técnico rival que aprende**: guardar o histórico de comandos do manager e o rival se ajustar (pressiona mais alto
   em quem sempre pede posse).
5. **Assistente antes da decisão**: um sussurro curto com os futuros da decisão (`leitura.futurosDaDecisao`), em câmera
   lenta, com vibração no celular.
6. **Arco do jogador no diretor**: o lance de redenção de quem errou no gol sofrido entra na tela.

**Ciclo 1 — 10/12.** Antes de mexer, a régua do legacy ganhou diagnósticos (`DIAG_LINHA=1`, `DIAG_OPC=1`,
`DIAG_CONSTR=1`, `DUMP=partida:minuto`), e cada número abaixo saiu deles.

| Item | Antes | Agora | O que mudou |
|---|---|---|---|
| Linha junta (defesa organizada) | 73% | **79%** (Chrome 76%, desvio mediano 0,8 m) | **A linha espera o atrasado** (`coreografo.recomporJunto`): 3 em 4 amostras de linha aberta eram um zagueiro/lateral 12–20 m à frente voltando a 7 m/s, com os outros três já recuados. Com a bola a 35 m+ do gol, a linha sobe até ele e desce junto — nunca a menos de 10 m atrás da bola. Subir aos poucos (4–12 m/s) juntou menos (75–77%). `SEM_ESPERA=1` = antes. |
| `test:leitura` | ✗ (linha rompida não avisa perigo) | **✓** | efeito da mesma linha: rompida agora é rompida de verdade (13% do tempo, perigo nos 4 s seguintes 19% × 12% fechada) |
| 2+ opções de passe | 72% | 71–73% (ruído) | **não andou.** Com poucas opções, quase sempre há 4+ companheiros a 8–30 m e só 1 com o passe livre; o rival que **chega antes da bola** fecha 2× mais que o que está **no caminho**. Testei: segurar o espaço aberto (4/7/10 m), raios maiores na busca (até 15 m) — nada. A defesa (sombra de cobertura, reação ao passe) fecha de propósito o que o apoio abre: as duas no mesmo coreógrafo se anulam. Precisa da grade de controle de campo dos dois lados juntos, não de mais um ajuste num lado. |
| Construção (5+ passes, 35 m+) | 83–87% das partidas | 87% | **não andou.** O plano tem a construção em **30/30** partidas; quem perde é o 2D: o minuto comum (~3 s de tela) corta as ações do **começo** da posse pra caber, e a saída de bola lá de trás some. Tentei pôr uma construção obrigatória no roteiro do diretor: com o critério do chute não achou candidata; com o critério solto caiu pra 80% (a recuperação do 2D começa a posse onde a bola estava, x 48, e a saída do plano vai pra trás até o goleiro — o avanço medido some). Revertido. Precisa mexer na compressão (`jogadaReal.cortarParaCaber`) pra construção — ciclo 2. |
| Faltoso perto de quem conduz | — | — | **não mexi:** o motor já escolhe o faltoso como quem pressiona ou marca a célula; o "perto" que falta é no 2D (posição), não no motor. |
| F4 contradições | 0 | 0 (a linha nova expôs 2, corrigidas) | a cobrança (falta/escanteio) batida como passe curto agora é passe, e a soltura que não trazia a força pega a do toque no quadro (`mixamo3d.ts`) |

Guardas: diretor ✓, câmera ✓, espetáculo ✓, relógio 87 ✓, D1 0% / D2 100% / D3 99%, G1 0, CORPO NO DUELO igual,
tranco 1,0/partida, C5 7,2 cm, F3 87,9–89,1% (antes 89,1–89,7%: cenas novas, dentro do ruído de ~8 toques), NOTA 8,4 → **8,5**.

**A meta "régua do legacy ≥ 9" não fecha só com código:** o item 10 (produção, nota 4) é o plano levar 18,5 s no Render
grátis, o lock do Supabase na 1ª tentativa e a narração IA sem crédito. Mesmo com os outros 9 itens no 10, a nota fica em 9,4 — e hoje, pra chegar a 9 com o item 10 em 4, os outros 9 teriam de somar 86 (estão em 81).

**Ciclo 2 — 10/12 · construção (escolha do fundador: "Construção no 2D").** O diagnóstico do ciclo 1 estava olhando
a conta errada: a nota do item 3 é "**chute** depois de 5+ passes do mesmo time, todos vistos" — o `SEM CONSTRUÇÃO` do
`DIAG_CONSTR` olhava o avanço de 35 m. Com a conta certa (`DIAG_CHUTE=1` lista cada chute com os passes antes; `DE=n`
roda a partir da partida n), o problema não era o 2D cortar a posse — era a **compressão dos lances**:

- com o minuto inteiro (Etapa 3.2) a cadeia do lance JÁ É a posse inteira, mas `compressao.ts` mostra do lance de baixa
  tensão (chute/defesa com xG < 0,20) só **as duas últimas ações** — o chute saía com 0–3 passes, a construção virava
  ponte. 27 de 30 planos têm um lance que nasce de 5+ passes; só 21 o tinham encenado, e quase todos comprimidos.

| Item | Antes | Agora | O que mudou |
|---|---|---|---|
| Construção (5+ passes até o chute) — Estendido | 87% | **97%** (2,5/partida) | **A construção não é comprimida** (`compressao.inicioDaConstrucao`): o lance que acaba num chute depois de 5+ passes certos seguidos (conduções no meio valem) começa no 1º desses passes; o que vinha antes segue virando ponte. O gol idem, quando o teto de 6 ações cortava o 1º passe (até 8 ações). |
| idem — Relâmpago | 97%* | **100%** | **A construção aparece** (`diretor.ts`): sem nenhum lance construído entre os escolhidos e com um no plano, o melhor deles entra — trocando de lugar com a chance comum de nota mais baixa quando não cabe. *(medido no ciclo 2 com só a 1ª parte) |
| Partida sem construção | 4/30 | 1/30 | a que sobra (#28) não tem nenhum lance de 5+ passes até o chute no plano: 97% é o teto honesto desse conjunto sem inventar passe |
| Chrome (Estendido, ~5 min) | — | 3 chutes depois de 6, 11 e 13 passes | sem erro no console |

Testado e descartado: proteger a única construção no aperto do diretor — o aperto tirava o lance de um comando no lugar
(Estendido 101 → 100 de 101, Relâmpago no tempo 94% → 92%) e a régua não ganhava nada. Sem a proteção as guardas
voltam exatamente ao que eram.

Custo: no modo Lances antigo (sem diretor, `estudo:tempo-de-tela`) +10 s por partida (já estava fora dos 4 min a 1×);
no diretor, nada (Relâmpago 94% no tempo, Estendido 100%, comandos 92%/100% — iguais à base).

Guardas: diretor ✓, câmera ✓ (as duas entradas), espetáculo ✓, relógio 87 ✓, `test:leitura` ✓, D1 0% / D2 100% / D3 99%,
G1 0, C5 7,3 cm, F3 88,0% / 89,2%, F4 0 contradições e 0/37 de fora da área com gesto de passe, NOTA 8,5 → **8,7**
(Estendido; Relâmpago 8,1).

**Ciclo 3 — 10/12 · opções de passe + linha de defesa (pedido do fundador: "ataque os 3 pontos").**

| Item | Antes | Agora | O que mudou |
|---|---|---|---|
| Linha junta (a de 4 com o desvio ≤ 3 m) | 82% | **91–93%** | **A linha anda como uma** (`coreografo.coeso`): com a bola a 30 m+ do gol, o de trás nunca vai a mais de 2,5 m da média dos outros da linha — vale pro alvo FINAL (marcação, cobertura, brecha e pendurado o tiravam 7–9 m dela). E com a bola a 35 m+ do gol quem pressiona é o meio-campo: o de trás só sai no portador a ≤ 6 m. |
| 2+ opções de passe livres | 73% | **80%** (Relâmpago 79%) | **O time anda com a bola** (`forma.alvoNaForma`): o bloco de quem ataca acompanha a bola (0,15 → 0,6 do avanço no campo de ataque, 0,8 na saída) e o bloco sem a bola fica 7% do campo mais atrás. No terço final o portador tinha 2+ passes em 40% do tempo — o 9 na área e os meias 35–55 m atrás. Mais um apoio que recua 12 m no terço final (`semBola`, `recua`). |
| Bola parada no chão, sem ninguém | 1,0% | 0,9% | o desarme do plano com quem está a 30–80 m da bola agora é ganho pelo companheiro dele mais perto (`jogadaReal`), idem o portador da posse sem ações; a bola que saiu já tem alguém indo nela |
| Produção (código) | — | lock do Supabase | as chamadas dentro do `onAuthStateChange` (App, Layout) vão pra fora do callback — era o que travava a 1ª entrada em "Preparando o time". **Só vale depois do deploy.** |

Testado e descartado (régua sem efeito, código removido): o apoio que "vem buscar", o espaço procurado em volta de quem vai
ocupá-lo, a transição que abre correndo, largura com × sem a bola, quem defende indo na bola parada já cobrada.
Puxão de 1,0 no ataque dava 81% de opções, mas a **leitura da cabine mentia** (`test:leitura`: linha rompida com 11% de
perigo × 17% da fechada) — fica 0,6, com a leitura em 32% × 14%.

Guardas: lint ✓, diretor ✓ (Relâmpago 94% no tempo, comandos 92%; Estendido 100%, 101/101), câmera ✓ (as duas entradas),
espetáculo ✓, relógio 87 ✓, leitura ✓, D1 0% / D2 99% / D3 99%, G1 0, C5 7,0 cm, F3 88,6%, F4 0 contradições.
Chrome (notebook, Legacy Live): partida rodando, 0 erro no console.

**NOTA 8,7** (Estendido; Relâmpago 8,0 — duelos 12/partida no Relâmpago já eram 14,7 antes do ciclo). Os 7 itens medidos
somam 66,6 de 70; com os manuais (9 + 8 + 4) dá 87,6. **A nota 9 não sai do campo**: falta o item 10 (produção, 4) — o
plano em 18,5 s no Render grátis (medido 10/12: /health frio 12,8 s, quente 0,3 s; o despertador já existe), o lock do
Supabase (corrigido no código, falta o deploy) e a narração IA sem crédito (conta da OpenAI). Com o item 10 em 7, a nota
vai a 9,0.

**Produção medida — 10/12, game.olefoot.ai logado (Chrome do notebook).** O site publicado ainda é o `main` (sem o ciclo 3:
o pacote não tem o lock adiado). Duas entradas: a bola rolou em **10,5 s** (Partida rápida) e **8,3 s** (Legacy ao vivo), sem
travar em "Preparando o time" — antes 18,5 s e a 1ª travou. O tempo é do plano no Render grátis (7,0–7,4 s com o servidor
acordado; aqui o motor leva 58 ms — o resto é servidor/banco). `/health` frio: 14 s. Narração IA: 502 (sem crédito). Console:
4 erros do `walletBackup` (checksum). **Item 10: 4 → 6, NOTA 8,9.** O que falta pro 9: o plano em ≤ 3 s no Render (medir
onde vão os 7 s — conferência das fichas no Supabase × Python) ou o crédito da narração.

**Inovar — as quatro (pedido do fundador 10/12: "todas as opções": arco do jogador, assistente na decisão, personalidade,
técnico que aprende), uma por vez, cada uma com régua.**

**Inovar 6 · O arco do jogador — 10/12.** `arco.ts`: quem errou no gol sofrido (desarmado na jogada do gol, perdeu a bola
na posse anterior, fez a falta do gol) e o melhor lance de volta dele no plano (autor > assistência > na jogada; o gol
antes). O diretor põe essa redenção na tela (uma por partida, trocando com a chance comum de nota mais baixa se não cabe) e
o campo cola "REDENÇÃO · nome" no lance — no 2D e no 3D, no lugar do selo do comando. Régua `npm run estudo:arco`:

| | 50 planos | 30 planos |
|---|---|---|
| A1 gol sofrido com culpado | 24 de 38 (63%) | 18 (62%) |
| A2 com lance de volta no plano | 8 (33%) | 6 (33%) |
| A3 redenção na tela (Relâmpago / Estendido) | 5/8 → **8/8** | **6/6** |
| A4 redenção antes do erro ou do outro time | 0 | 0 |

Guardas: estudo do diretor idêntico (Relâmpago 94% no tempo, comandos 92%; Estendido 100%, 101/101), régua do legacy
8,9 (Relâmpago 8,0 → 8,2), lint ✓, Chrome sem erro.

**Inovar 5 · O assistente antes da decisão — 10/12.** `leitura.sussurroDaDecisao`: um fato por opção, montado só das
posições do campo no instante em que a decisão chega (como os futuros): o chute (distância, e o goleiro fora do gol se
estiver), o drible (campo livre por fora do rival), o toque (quem está solto ou marcado, e a que distância). Aparece
embaixo de cada botão do painel e na faixa de baixo ("SUA DECISÃO · chute de 18 m · Maicon solto a 22 m"). A câmera
lenta (o campo a 0,18× no 2D, congelado no 3D) e a vibração (`tocar('alerta')`) já vinham da decisão. Régua na guarda
da leitura (`medir-leitura`): 41 decisões, sussurro vazio 0, **muda com o desfecho trocado 0** (não entrega o
resultado). Chrome: "chute de 52 m · goleiro 8.9 m fora do gol | 3 m livres por fora | Maicon solto a 22 m".

**Inovar 3 · A personalidade — 10/12.** `psicologia.py` §5, pelos atributos que o jogador já tem (o `cognitiveArchetype`
vem só do `behavior` e não diz quem é líder ou esquentado): o **líder** (a maior mentalidade do time em campo, ≥ 88)
segura o time depois do gol sofrido — o choque do gol contra eles cai 40%; o **esquentado** (fair play ≤ 40) derruba e
leva amarelo +60% nos 10' depois do gol sofrido. Chave `personalidade: false` / `OLEFOOT_PERSONALIDADE=0`. Régua
`estudo_psicologia.py` (600), itens novos:

| | com personalidade | sem |
|---|---|---|
| 6 erro do time com líder, 5' depois do gol sofrido | 15,77% | 16,27% (Δ −0,50 pp ✓) |
| 7 faltas dos esquentados nos 10' depois do gol sofrido | 397 | 291 ✓ (fora da janela 1.700 × 1.694) |
| 8 casa/empate/fora | 46,0/26,7/27,3% | 44,7/26,8/28,5% (maior Δ 1,3 pp ✓) |

Guardas das três (10/12): leitura ✓, relógio 87 ✓, diretor ✓ (Relâmpago e Estendido), test:motor-posses ✓ (o p95 de tempo, 78 ms, igual com e sem as chaves — 140 ms só com a máquina ocupada), plano salvo ✓, prova de causa ✓, estudo_tecnico ✓, custódia 31 ✓, uma verdade 14 ✓, lint ✓, Chrome sem erro no console.

Os itens 1 (nervos) e 4 (±2 pp contra a psicologia desligada) já reprovavam na base com 600 (Δ +0,03 pp; casa −3,8 pp
— o CLAUDE.md pede 2.000 pra isso); com a personalidade o 4 fica em −2,5 pp.

**Inovar 4 · O técnico rival que aprende — 10/12.** `tecnico.habito`: o técnico deles lê o histórico de comandos do
manager (a lista inteira — o replan não apaga) e, com a postura neutra (o placar manda mais que o hábito), responde ao
estilo que o manager segura há 15': **posse → pressão alta**, **ataque → contra-ataque**. A narração conta: "O técnico
deles leu a sua posse e manda pressionar." A retranca ficou sem resposta: respondida com posse, dava +8 pp de vitória ao
manager (atalho). Chave `aprende: false` / `OLEFOOT_APRENDE=0`. Régua `npm run estudo:aprende` (200 por estilo):

| estilo do manager | leu | o que promete | vitória da casa |
|---|---|---|---|
| posse | 96% | erro de passe 0,099 × 0,095 ✓ | 41,5 × 40,0% (+1,5 pp) |
| ataque | 95% | gols sofridos 1,475 × 1,420 ✓ | 50,0 × 48,5% (+1,5 pp) |
| retranca | 0% (sem resposta) | — | 33,0 × 33,0% |

Trocando de estilo a cada 10': leu 0 de 50. No aparelho a leitura entra no feed da narração (antes nenhum evento do técnico deles aparecia). No replan o técnico nasce de novo e reaplica o estilo lido sem narrar de novo, se o momento de reação depois do hábito firme já passou. Sem comando: a partida é idêntica com e sem aprender. Determinístico. Chrome (notebook): "Ataque" pedido aos 24', o replan trouxe e a narração mostrou aos 40' "O técnico deles leu o seu ataque e joga no contra-ataque."

### F8 — Evolução pesada das animações do 3D (10/12)

O fundador testou e disse que faltam animações. A régua confirmou: a mão do goleiro chegava a 3 m da bola, os clipes de
contato (tranco, tombo, roleta, chão) tocavam 0 vezes e só três gestos de comportamento apareciam. Cinco ondas, cada uma
com chave que volta ao de antes. Régua: `scripts/medir-corpo-3d.mts`; `N=12 LANCES=1` toca também os lances sem gol
(chute, defesa, construção), onde estão as defesas e os duelos.

**Onda 1 · goleiro: a mão na bola.** Na janela da defesa (0,3 s antes do contato do clipe até 0,6 s depois), o braço vai
ao encontro da bola assim que ela entra no alcance. Antes a IK só valia no instante do contato do clipe, que caía antes
da bola chegar, e desistia. Também: o segundo aviso do mesmo chute (outra soltura, outro `seq`) não decide outro
mergulho por cima (pega2 → pega no meio da defesa). Chave `SEM_MAO_JANELA=1`. A régua passou a medir a menor distância
mão–bola na janela e separa as defesas que o 2D marcou dos chutes pra fora.

| | antes | depois |
|---|---|---|
| defesas com a mão a ≤ 25 cm da bola | 4 de 51 (8%) | **48 de 50 (96%)** (meta ≥ 80%) |
| distância mão–bola (P50) | 211 cm | **11 cm** |
| mergulhos decididos (12 partidas, todos os lances) | 236 | 205 (os repetidos do mesmo chute saíram) |
| variedade (alto/baixo/meia altura) | pega, pega2, gkPegaAlto, gkScoop, gkBloqueio E/D, defesa E/D, gkErra | igual |
| goleiro nos gols: bola atravessa (G1) | 0% | 0% |

A régua da câmera mostrou um gol com a câmera atrás do gol vazio por 0,4 s. Não vinha desta onda: os planos da F7
(personalidade) trouxeram um escanteio do outro lado logo depois de um chute, e o "corte espera o contato" segurava o
plano com a bola a 104 m. A mesma exceção do tempo mínimo de plano (bola a 50 m+ do gol filmado) vale agora para o
contato (`diretor3d.ts`): câmera de volta a ✓ nos dois conjuntos.

**Onda 2 · contato e queda ligados às ações.** A causa dos 0: o `seq` dos gestos recomeça a cada coreógrafo (partida
nova, arena, mundo paralelo, filme) e o 3D guardava o maior já visto. Depois do primeiro coreógrafo, todo gesto era
ignorado até passar do `seq` antigo (o 2D pedia tranco e tombo, o 3D não tocava). Agora, se o `seq` volta, a conta
recomeça (chave `SEM_SEQ_NOVO=1`). No chão (tombo, tomboRola, noChao) o corpo fica plantado, até 2,5 m do ponto do 2D;
passou disso, levanta já e vai (o tomboRola deslizava 4 m pela grama a 7 m/s; chave `SEM_CHAO_PLANTADO=1`). A roleta
mede o rival colado na hora do giro (30% do drible), não no começo.

| 12 partidas, todos os lances | antes | depois |
|---|---|---|
| tranco (parado/andando/giro) | 0 | 7 (o 2D pediu 8; um com a bola no pé fica em pé) |
| tombo + tomboRola | 0 | 6 (o 2D pediu 7) |
| coxa + coxa2 · noChao | 1 · 0 | 4 · 1 |
| reclama (depois da falta) | 6 | 48 |
| pé patinando na queda rolando | — | 412 cm → 0 (plantado) |
| roleta | 0 | 0 nos lances; 1 nas jogadas dos gols (pé 14,6 cm, 1 apoio) |

O que fica: nos dribles sem skill quase nunca há um rival a menos de 3,5 m na hora do giro (o `para` do drible chega a
estar a 16–37 m no 2D). Isso é coisa do 2D, não do corpo. E os dribles com skill (corte seco, elástico, caneta, chapéu)
não têm clipe próprio (ver a lista de compras). O pé na reação (P95) sobe por um salto de 45 cm do ponto do 2D num quadro,
na separação dos dois corpos depois do contato: o clipe não patina, o ponto pula. Fica para a régua de continuidade.

**Onda 3 · comportamento nos momentos.** Chute defendido: quem chutou se frustra quando a bola chega no goleiro e um
companheiro do goleiro aplaude. Chute pra fora: quem chutou se frustra e, um em dois, um companheiro aplaude a
tentativa. Cartão (gesto novo `cartao` do 2D, amarelo e vermelho): quem levou reclama e o companheiro mais perto se
frustra. Chave `SEM_MOMENTOS=1`.

| 12 partidas, todos os lances | antes | depois |
|---|---|---|
| frustra | 0 | 121 |
| aplaude | 0 | 75 |
| pedeBola · aponta · reclama | 550 · 69 · 48 | iguais |

A torcida (comemoração) continua só na festa do gol, sorteada entre as comemorações.

**Onda 4 · locomoção na produção — decisão do fundador.** A produção roda sem o `epic.glb` (Manny/GASP retargetado, fora
do git): a passada do notebook é a do GASP, a do site é a do pacote de futebol (`jogador.glb`). Não publiquei nada da
Epic. O EULA da Unreal diz que os assets do Fab seguem a licença de cada anúncio. Há anúncios que só valem na Unreal
(legado, "Reference Only"), e ninguém da Epic respondeu se dá para distribuir em repositório aberto. Os caminhos:
1. perguntar à Epic (ou ler a licença do anúncio do GASP no Fab) e, se valer, servir o `epic.glb` fora do repositório
   público (bucket/CDN), nunca no git;
2. locomoção própria: Mixamo (já usamos, o pacote vai compilado no `.glb`), captura nossa (Rokoko/Move.ai com um jogador)
   ou IA de movimento, com a licença escrita;
3. comprar um pacote de locomoção de futebol com licença para qualquer motor.
Régua da onda (a mesma passada no notebook e no site): só fecha depois da decisão.

**Onda 4 · locomoção própria — decisão do fundador (10/12): "Locomoção própria".** Primeiro a medida: a régua ganhou
`SEM_EPIC=1` (carrega como o site, sem o `epic.glb`) e o 3D em DEV ganhou `?semEpic=1` (o Chrome do notebook mostra a
passada do site). A diferença era a trava do pé: com a Epic a trava segura a PONTA; na passada do Mixamo segurava o
tornozelo, e o pé que rola do calcanhar pra ponta arrastava a ponta em todo apoio. Agora a passada do Mixamo também trava
a ponta (chave `SEM_PONTA_MIXAMO=1`). Jogadas dos gols, 36 partidas:

| | notebook (Epic) | site antes | site agora |
|---|---|---|---|
| pé patinando por apoio, P50 · P95 | 0,0 · 6,9 cm | 2,6 · 10,2 cm | **0,0 · 8,2 cm** |
| parado (< 1 m/s), P50 | 0,7 cm | 3,3 cm | **0,0 cm** |
| pé de apoio no golpe, P50 | 1,8 cm | 4,6 cm | **1,0 cm** |
| perna curta na trava (> 1 cm) | 10,8% | 16,1% | **5,9%** |
| giro 90–270°/s, P95 | 7,9 cm | 12,9 cm | 11,1 cm |

Com todos os lances (12 partidas, sem a Epic): P95 7,9 cm, defesas 48 de 50, gestos iguais aos do notebook, pé na reação
2,1 cm. O que ainda separa o site do notebook: o P95 nas viradas (11 × 8 cm) e o ANDAR (a Epic tem 8 direções andando;
o Mixamo próprio cai no trote abaixo de ~2 m/s). Fecha com clipes do Mixamo (andar em 4–8 direções, virada correndo,
parar), baixados pela conta do fundador — empacotados no `jogador.glb` como os outros.

**Onda 4b · o ANDAR do Mixamo (10/12, "Sim, baixa").** Baixados pela conta do fundador no Mixamo (FBX, sem pele, fora do
git em `mixamo/novos/pack5/`): Standard Walk (frente), Walking Backwards (costas), Left/Right Strafe Walking (lado). Entram
no `jogador.glb` (4,62 → 4,68 MB) como `passo` e `passoC`: devagar (até ~1,5 m/s, troca até 2,1) o jogador ANDA em vez
de trotar em câmera lenta. Três achados pela régua (`POR_LOCO=1` agora mostra o pé patinando por clipe; `V_<clipe>=`
troca a `v` pra busca):
- **o andar de lado do Mixamo não serve**: P95 11–16 cm com QUALQUER `v` (0,85× a 1,25×) — a passada dele cruza o pé e
  o apoio não é constante. Saiu do pacote; de lado segue o jog strafe.
- **diagonal nítida**: misturar passadas de ciclo diferente (frente 1,17 s × lado 1,03 s) na diagonal patinava; a direção
  agora pesa ao cubo (a vizinha só entra perto do meio do caminho): andar P95 9–16 → 5–7 cm.
- **goleiro fora**: o passo lateral dele (`gkLado`) é outra família — misturado ao andar, 15–28 cm. Ele segue como era.

Jogadas dos gols, 36 partidas, como o site (`SEM_EPIC=1`; `SEM_PASSO=1` = antes):

| | site antes | site com o andar | notebook (Epic) |
|---|---|---|---|
| pé patinando por apoio, P95 | 8,2 cm | **8,0 cm** | 6,9 cm (igual) |
| andar pra frente · de costas, P95 | — (trote lento) | **5,2 · 5,6 cm** | — |
| giro 90–270°/s, P95 | 11,1 cm | 11,4 cm | 7,9 cm |
| giro rápido devagar (< 3 m/s), P95 | 5,2 cm | 6,1 cm | — |
| perna curta na trava (> 1 cm) | 5,9% | 6,0% | — |

Guardas: câmera ✓ (os dois conjuntos), espetáculo ✓, leitura ✓, goleiro G1/G2 0% ✓, relógio 87 ✓, diretor ✓ (90% · 98%),
tsc ✓. Chrome do notebook (`/dev/3d-partida?semEpic=1`): o site carrega o `jogador.glb` novo, lance jogado, console limpo.
Ainda falta: a virada correndo e o parar do Mixamo (o P95 nas viradas, 11 × 8 cm) — os de lado ficaram com o jog.

**Onda 4c · varredura do Mixamo e a bateria (10/12, "faz essa bateria de downloads").** Varredura pela busca do próprio site
(~20 buscas temáticas: soccer, dribble, juke, dodge, shoulder, push, celebration, cheering, fist pump, angry, pain,
stumble, side step, run stop, running turn, start running, breathing…). O que o Mixamo TEM de futebol já está no jogo (o
Soccer Game Pack inteiro + pack2–5). O que ele NÃO tem (continua na lista de compra): fintas (corte seco, elástico, caneta,
chapéu, pedalada), proteção de bola, disputa de ombro, voleio, árbitro, comemoração em grupo. Baixados 10 (FBX sem pele,
fora do git em `mixamo/novos/pack6/`); entraram 7, cada um num gatilho que o jogo já tinha:

| clipe (Mixamo) | nome | quando toca |
|---|---|---|
| Fist Pump (High Enthusiasm) · Cheering (Two Fists Pump) | `comemora5` · `comemora6` | na festa do gol, no sorteio das comemorações (7 agora) |
| Idle (Male Fitness Idle With Breathing) | `ofegante` | parado depois do pique (fôlego > 0,8): 17% do tempo parado |
| Angry Gesture (Angry Forward Gesture) | `reclama2` | metade das reclamações (cartão, falta no companheiro) |
| Jogging Stumble | `tropeco` (camada) | tranco correndo (> 2,5 m/s), um em três — raro: 0 nas amostras |
| Hit To The Legs (corte 0,3–2,3 s) | `caiCorrendo` | derrubado a mais de 4 m/s, no lugar do tropeção do pack: 3 em 12 partidas |
| Writhing In Pain (corte 0–3 s) | `dor` | metade dos caídos depois da queda, no lugar do Fallen Idle |

Ficaram FORA (no disco): Running Right Turn (+ espelhado) e Sprint Turn — giram só 38° em 0,77 s e 59° em 1 s, são curvas
abertas, não cortes; o sistema de viradas (90–180°) não as usa e enfiar curva sem medida é arriscar o pé.
Peso: `jogador.glb` 4,68 → 5,01 MB (+7%, 109 clipes; os longos cortados). Tempo por quadro igual (P50 1,4 ms nos
lances, com e sem). Chave `SEM_BATERIA=1` = antes; a régua ganhou a linha "F8 · bateria do Mixamo".

| (36 partidas, jogadas dos gols; lances = 12 partidas `LANCES=1`) | sem a bateria | com |
|---|---|---|
| pé patinando por apoio, P95 — site | 8,0 cm | 8,1 cm |
| pé patinando, lances — site | 8,2 cm | 8,2 cm |
| pé patinando — notebook (Epic) | 6,9 cm | 6,8 cm |
| defesas com a mão na bola (≤ 25 cm) | 48 de 50 | 48 de 50 |

Guardas: câmera ✓ (os dois conjuntos e `ENTRADA=dentro`), espetáculo ✓, leitura ✓, goleiro G1/G2 0% ✓, relógio 87 ✓, diretor
✓ (90% · 98%), tsc ✓. Chrome do notebook (`?semEpic=1`): o site carrega o `jogador.glb` novo (5,01 MB), lance até o GOL,
console sem erro.

**Onda 5 · o que de verdade precisa comprar ou baixar** (sem clipe hoje, nada se resolve no código):
| falta | onde aparece | hoje |
|---|---|---|
| fintas/dribles variados (corte seco, elástico, caneta, chapéu, pedalada) | 21 de 39 dribles têm skill | corpo corre reto, só a fita diz a skill |
| proteção de bola com o corpo (de costas, braço segurando) | condução com marcador colado | corrida comum + ombro em camada |
| disputa de ombro (corpo inteiro, os dois) | `ombro` (5 por 12 partidas nas jogadas dos gols) | só a inclinação do tronco |
| árbitro (corre, apita, mostra cartão) | falta, cartão, pênalti | não existe no 3D |
| comemorações em grupo (abraço, montinho, coreografia) | todo gol | 4 comemorações individuais + torcida |
| (já sabido) voleio | F5 | sem fonte |

**Guardas desta fase:** C5 pé patinando P95 6,7–6,8 cm (antes 7,0) · goleiro G1 0% · câmera ✓ (dois conjuntos) ·
espetáculo ✓ · relógio 87 ✓ · diretor ✓ (Relâmpago e Estendido) · leitura ✓ · lint ✓.
Jogadas dos gols (régua padrão, 36 partidas), antes → depois: preparo ≥ 0,2 s 77,2 → 76,2% (com o 2D na bola 80,4 → 80,0%: os gestos que voltaram a tocar, o bote de quem rouba e já passa, seguravam o corpo; o bote de quem ficou com a bola agora cede ao preparo do passe e o resto é ~2 toques em 455) · folga pé–bola 91,0 → 91,4% · ≥ 4 gestos de pé 89% = 89% · C4 contato P95 33 ms = 33 ms.

**Chrome do notebook** (`/dev/3d-partida`, aba nova): a decisão com o sussurro, o chute, o gol e a festa no 3D, sem erro no console (carga e jogada).


## 5. Ordem, esforço e meta de cada fase

| Fase | O quê | Esforço | Régua (meta para avançar) |
|---|---|---|---|
| F1 ✓ | Duelo com corpo (quedas, roubada) | médio | quedas sem contato 0% · botes com gesto 100% · travas 0 — **entregue 10/12: 0% · 97% · 0,2** |
| F2 ✓ | Goleiro pega e segura | baixo | mergulho em bola no alcance 0% · bola na mão ≥ 95% — **entregue 10/12: 0% · 100%** |
| F3 ✓ | Pé no passe | médio | pé–bola ≤ 10 cm (90%) · apoio ≤ 3 cm · preparo ≥ 0,2 s — **10/12: 92% ✓ · 2,1–2,2 cm ✓ · 89,7–90,8% (tela) ≈** |
| F4 ✓ | Chute com intensidade | médio | chute forte com gesto de passe 0% · ≥ 4 gestos/partida — **entregue 10/12: 0% ✓ · 0 contradições ✓ · 87–89% ≈** |
| F5 ✓ | Fontes de animação | depende da decisão | clipes novos empacotados e medidos pelas réguas F1–F4 — **entregue 10/12 (disco + Mixamo): 7 clipes, tranco 1,2/partida e 0 sem contato, réguas F1–F4 iguais; voleio sem fonte** |
| F6 ✓ | Bibliotecas visuais | baixo → alto | quadros por segundo no celular sem cair; conferência no Chrome — **entregue 10/12: tranco em meio corpo (pé na reação 847 → 9,4 cm P95) e respiração, +0,1 ms por quadro; 60 qps no Chrome do notebook; IK, pós e torcida já existiam; Rapier e motion matching adiados** |
| F7 (ciclos 1–3) | Inteligência | alto | 2+ opções ≥ 80% · linha ≥ 90% · construção 100% · régua do legacy ≥ 9 — **ciclo 1 10/12: linha 73 → 79%, `test:leitura` volta a passar, NOTA 8,5; opções e construção não andaram (diagnóstico no §4); nota ≥ 9 depende do item 10 (produção) · ciclo 2 10/12: construção 87 → 97% (Relâmpago 100%), NOTA 8,7 · ciclo 3 10/12: opções 73 → 80%, linha 82 → 91%, lock do Supabase corrigido no código; produção medida: bola rolando em 8–10 s, item 10 4 → 6, NOTA 8,9** |
| F8 ✓ (ondas 1–3, 5) | Evolução pesada das animações | médio | mão na bola na defesa ≥ 80% · clipes de contato tocando quando a ação acontece · gestos nos momentos — **10/12: 8 → 96% · tranco 0 → 7, tombo 0 → 6 · frustra 0 → 121, aplaude 0 → 75; onda 4: locomoção própria — pé no site P50 2,6 → 0 cm, P95 10,2 → 8,2 → 8,0 com o andar do Mixamo (frente/costas, P95 5,2/5,6; notebook 6,9); bateria do Mixamo (7 clipes: comemorações, ofegante, reclamação, tropeço, queda correndo, dor) +7% de peso, pé igual; falta a virada correndo** |

F1 e F2 primeiro (o que mais quebra a ilusão, e só usam clipes que já temos). F3 e F4 em seguida (dependem do
alinhamento do contato). F5 corre em paralelo assim que o fundador decidir a fonte. F6 e F7 depois.

**Meta do LEGACY 5:** régua do legacy de **8,5 → 9,0+**, com as quatro réguas novas do corpo dentro e a conferência no
Chrome de cada fase.

## 6. Decisões do fundador

1. **Fonte das animações novas** (F5): só Mixamo e o que temos no disco; gravar um jogador (nosso, licença limpa);
   comprar um pacote (Fab/Reallusion); ou uma combinação.
2. **GASP e Mixamo no site**: confirmar com a Epic o uso do GASP fora da Unreal e decidir se o `jogador.glb` sai do
   repositório público.
3. **Crédito da narração por IA** (F7 inovação 2 e item 10 da régua).

## Anotações do fundador (10/12) — campo, cabine e regra

Régua nova: `npm run regua:campo` (scripts/regua-campo.mts, 40 partidas do motor tocadas no coreógrafo). Chaves de
comparação: `SEM_GRAVIDADE=1`, `SEM_IMPEDIMENTO=1` (TS) e `OLEFOOT_CAL=sem_forca=1` (motor).

| anotação | o que mudou | antes → depois | nota |
|---|---|---|---|
| 1. jogador saindo do campo com a bola | quem conduz mira 1,2 m dentro das linhas; a bola no pé não cruza a linha; com a bola atrás da linha lateral só quem está cobrando (segura nas mãos) | saídas por partida 0,1–0,3 → 0,0 (mais longe 0,1 m) | 10 |
| 2. lateral cobrado dentro do campo | quem cobra fica 0,45 m ATRÁS da linha, plantado, com a bola sobre a cabeça; o ponto da cobrança manda nele até soltar | quem cobra dentro do campo P50 1,81 m · P95 6,65 m → P50 −0,45 · P95 0,14 m | 9,5 |
| 3. LEGACY LIVE abre na cabine 3D | toda partida ao vivo abre na cabine (a escolha lembrada do 2D não vale na entrada; a troca segue livre e o aparelho fraco volta sozinho pro campo) | — | 9 (a página ao vivo pede login: conferido na lógica e no lab) |
| 4. sair da tela cheia | na tela cheia aparece o botão "Janela" (sai da tela cheia e destrava a orientação) | — | 8,5 (o Chrome automatizado não entra em tela cheia: não deu pra clicar ao vivo) |
| 5. áudio bloqueado | `SOM_LIBERADO` (som.ts): nada liga o som em lugar nenhum; o botão fica travado com "em breve"; a vibração segue. `VITE_SOM=1` libera | — | 10 (Chrome ✓) |
| 6. gravidade na bola | voo alto = parábola da gravidade (topo g·T²/8, no máximo 1,6× a altura pedida); rasteiro rola no chão; fora de voo a bola cai e quica (0,5; dominada 0,2) | bola parada no ar 6,2% do tempo sem voo (até 5,9 s) → 0,0% (0,1 s) · topo do voo alto P50 1,6 → 2,3 m, P90 3,2 m · quiques 4,5 → 16/partida | 9,5 |
| 7. impedimento | quem ataca sem a bola não passa da linha (penúltimo defensor, bola ou meio-campo) até o passe sair; bola parada não tem | atacante ESPERANDO além da linha 1,5% → 0,2% · passe pra quem está impedido 5,0% → 2,2% (o resto é jogada de gol do plano) | 8,5 |
| 8. força da falta, perigo de gol, cartões no 3D | motor: FORÇA da falta (carrinho, driblado, fair play, dado próprio) e PERIGO DE GOL (último homem: terço dele, pelo meio, fora da área, driblado) → vermelho com motivo (brusco ≥ 0,92 = 15%; perigo = 20%); o evento leva `falta: {forca, perigo, como}`; a fita diz o motivo ("ÚLTIMO HOMEM", "ENTRADA VIOLENTA", "FALTA DURA"); o 3D mostra o cartão SOBRE quem levou (cartao3d.ts) | vermelhos 0,23 → 0,33 por jogo (300 partidas; 0,09 por perigo de gol), amarelos 4,3 iguais | 8 (cartão 3D não apareceu na amostra do Chrome) |

A força NÃO mexe na quantidade de amarelos: qualquer peso (testado 1,1·força; 0,5; 0,25) tirava a bateria travada do
motor do intervalo (posse 52,0, vitória da casa 48, pênaltis 0,15 — todos na borda já antes). O vermelho direto continua
SEM cadeia (o checador proíbe o expulso agindo na própria cadeia).

Guardas: motor de posses 1.000 ✓ (todos os intervalos), prova de causa ✓, plano salvo ✓, uma verdade 14/14 ✓,
custódia 31/31 ✓, só placar ✓, câmera ✓ (e `ENTRADA=dentro`), goleiro G1 0% ✓, espetáculo ✓, leitura ✓, relógio 87 ✓,
diretor ✓ (90% · 98%), régua da partida 9,4 = 9,4 antes, pé patinando 8,1 cm (igual), tsc ✓. Chrome do notebook: som
travado "em breve", lance até o GOL sem erro no console.
