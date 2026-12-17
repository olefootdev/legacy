# olefoot-epic-layer — revisão honesta (16/12)

## O que foi feito e por que é pouco

Os 8 jogos renderam 628 lances anotados. Cada lance tem estes campos: origem, zona, ações, quem se moveu sem a bola, desfecho e padrão.

A primeira versão da camada usou só **um** desses campos: a sequência de ações no terço final. Virou 7 jogadas roteirizadas que só empurram o peso da próxima ação. Isso deixa o filme mais parecido com o real, mas não deixa o time mais inteligente. Como os números se ajustam por calibração, eles ficaram bonitos sem que o jogo mudasse de verdade.

O que ficou de fora das anotações:

| Dado anotado | Lances | Uso no motor |
|---|---|---|
| Movimento sem bola (`sem_bola`) | 468 de 628 | nenhum |
| Segunda bola, rebote, bate-rebate | 118 | nenhum |
| Goleiro saindo, encaixando ou socando | 83 | nenhum |
| Pressão em trio, roubada alta | 65 | só o estilo |
| Queda na área, pênalti pedido, simulação | 45 | nenhum |
| Bloco baixo, cerco, posse em U | 26 (e domina as notas de 4 jogos) | nenhum |
| Segurar o resultado, cera, falta tática | 49 | só a postura do técnico |
| O mesmo duelo vencido várias vezes (Ronaldinho × Ramos 4×4; Sterling × Mathieu 5× até o 2º amarelo) | — | nenhum: o motor não tem memória |

## Por que a inteligência está em nota 5

Lendo o `motor_posses.py` ao lado das notas, aparecem cinco causas de fundo:

1. **A jogada morre cedo.**
   - Todo chute encerra a posse: defesa, bloqueio e trave nunca deixam rebote.
   - Todo cruzamento que a zaga corta vira "perda" ou "escanteio" (`cabecear`, linhas 1180–1199).
   - No real, 19% dos lances têm segunda bola, e **2 dos 3 gols da Copa 2026** saíram dela.
   - Sem isso, não existe pressão, cerco nem "abafa".
2. **Ninguém se move por um motivo.**
   - O recebedor é só "quem está na célula".
   - No real, o gol nasce do segundo homem: Ronaldo puxa a zaga e o Kléberson entra; Alaba sobe por fora; Klose ataca o 1º pau.
   - O motor não tem corrida, isca, sobreposição nem ataque ao espaço.
3. **O jogo não lembra.**
   - Cada toque é um dado novo.
   - O time não descobre que ganha pela esquerda, o técnico não dobra a marcação e o zagueiro amarelado não alivia o bote.
   - É isso que a pessoa enxerga como inteligência.
4. **O placar e o relógio mudam pouco.**
   - Existem a postura do técnico e a `urg` dos 65 minutos em diante.
   - No real, o Racing 1×0 recuou e fez cera, a Argentina cercou a área por 30 minutos, e a Inglaterra trocou o cruzamento pelo lateral longo nos acréscimos.
   - Esses comportamentos concretos não existem no motor.
5. **O goleiro é um número.**
   - Ele só entra como um fator no xG.
   - No real, foram 83 lances de goleiro decidindo: sair nos pés, ficar, socar, jogar de líbero, errar (o vermelho do Bravo).

## Propostas, da que mais muda o jogo para a que menos muda

Cada proposta tem uma meta tirada dos 8 jogos e uma régua para medir. Todas mantêm **uma verdade só**: o servidor decide e a custódia recalcula.

### 1. A bola não morre: segunda bola e rebote
- **O que muda:** depois de uma defesa, bloqueio, trave ou corte da zaga, a bola cai numa zona:
  - na pequena área, se foi defesa;
  - na meia-lua, se foi corte ou bloqueio;
  - na ponta, se foi um corte de cabeça.
- **Quem fica com ela:** uma disputa de chegada entre os meias que atacam e os volantes que defendem, pesando velocidade, leitura e quantos de cada lado estão perto.
- **Se o ataque ganha:** a mesma posse continua (bate de primeira, recicla ou cruza de novo). Assim nascem o cerco e o "abafa".
- **Meta real:** cerca de 19% dos lances com segunda bola, e 10–20% dos gols vindos dela.
- **Por que primeiro:** é o maior buraco e só mexe no motor. O campo ganha de graça a bola espirrando e o time atacando de novo.

### 2. O jogo lembra: memória de duelos e a reação do técnico
- **Placar de duelos:** a partida guarda quem ganhou de quem (ponta × lateral, 9 × zagueiro).
- **O ataque descobre o lado:** o time passa a buscar mais o lado onde ganha. Foram 19 vezes do Alaba pela esquerda e 17 do Robben pela direita.
- **A defesa reage:** depois de N derrotas no mesmo duelo, o técnico deles dobra a marcação, cobre com o volante ou troca o lateral.
- **O cartão pesa:** o zagueiro amarelado dá menos bote, e o ponta passa a encará-lo mais.
- **Meta real:** o mesmo duelo aparece 4–8 vezes por partida.
- **Por que mexe com a pessoa:** a narração e a cabine conseguem dizer "o Barça achou o lado do Ramos". É a inteligência que se vê, e o comando do manager ganha sentido: "explora a esquerda" e "dobra no Robben".

### 3. O placar muda o jogo: estado da partida
- **Ganhando no fim:**
  - o bloco desce;
  - a falta tática no contra-ataque é cobrada com amarelo;
  - o goleiro repõe longe;
  - há bola na bandeirinha e atendimento demorado (cera).
- **Perdendo no fim:**
  - cerco com posse em U;
  - mais cruzamentos;
  - o zagueiro sobe na bola parada;
  - lateral longo na área;
  - e o contra-ataque contra a defesa aberta fica mais perigoso.
- **Meta real:** o time que perde tem cerca de 60% dos lances no último quarto (Fla 26 lances no 2º tempo; Argentina com 30 minutos de cerco).

### 4. Movimento sem bola: corridas que puxam e corridas que atacam
- **O que muda:** em cada posse no terço final, 1–2 jogadores fazem uma corrida com motivo:
  - atacar o 1º ou o 2º pau;
  - sobrepor por fora;
  - infiltrar nas costas;
  - puxar o zagueiro (a isca).
- **Efeito no motor:** a corrida muda quem pode receber e tira um marcador da célula vizinha. A isca bem feita abre o espaço do chute de quem chega de trás.
- **Base real:** os 468 lances com `sem_bola` anotado.
- **Efeito no campo:** é a melhoria que o 3D mais mostra, porque os jogadores passam a correr com intenção e não só a se posicionar.

### 5. O goleiro joga
- **Bola enfiada:** ele decide sair ou ficar. Se sai bem, fica com a bola. Se sai mal, vem o drible no goleiro ou o gol por cobertura.
- **Cruzamento:** ele encaixa, soca (e a bola volta como segunda bola) ou fica na linha.
- **Goleiro-líbero:** sai jogando quando o time está adiantado.
- **Erro raro:** depende do atributo e do nervosismo.
- **Meta real:** cerca de 10 ações de goleiro por partida.

### 6. Bloco baixo: paciência e rachadura
- Contra um time com 9 ou 10 atrás da bola, a posse roda em U.
- Cada inversão desloca o bloco, e o espaço aparece depois de algumas viradas. O chute de fora entra como válvula de escape.
- **Meta real:** "perda" é o desfecho mais comum (41%), e o cerco vira chute bloqueado ou cruzamento afastado. Isso alimenta a proposta 1.

### 7. A área decide: contato, pênalti e simulação
- O drible dentro da área ou na quina pode gerar contato. O resultado é pênalti, nada ou amarelo por simulação, e depende do árbitro e da classe do jogador.
- **Base real:** 45 lances. No Barça 6×1, 14 quedas deram 2 pênaltis e 2 amarelos por simulação.

### 8. Pressão com gatilho e contra-ataque contado
- **A pressão tem gatilho:** a pressão em trio dispara com um gatilho (passe para trás, lateral de costas, domínio ruim). A roubada alta vira contra-ataque curto.
- **O contra-ataque conta quem ficou atrás:** depois de um escanteio a favor, com os zagueiros na área, o contra-ataque adversário fica mais perigoso (o Kaká aos 37').
- **Base real:** 65 lances de pressão e 57 contra-ataques.

### 9. Ações que faltam no vocabulário do motor
- cruzamento rasteiro (91 menções);
- lateral longo;
- corta-luz ou deixada;
- chute de primeira na sobra;
- drible no goleiro.

## Como medir se a inteligência subiu

Hoje a régua (`estudo_epic.py`) só conta famílias de jogada. Proponho a **régua da inteligência**, comparando cada item com os 8 jogos:

- % das posses com segunda bola e % dos gols vindos dela;
- quantas vezes o mesmo duelo é buscado, e se a defesa reage depois de N derrotas;
- diferença de comportamento entre quem ganha e quem perde no último quarto (posse, bloco, faltas, cruzamentos);
- corridas sem bola por posse no terço final, e % dos gols com o segundo homem;
- ações de goleiro por partida.

A bateria de 1.000 partidas continua travando o equilíbrio: gols, mando, goleadas, faltas e cartões.

## Ordem proposta

- **Fase 1, só no motor (cabe numa rodada de trabalho):**
  - 1, segunda bola;
  - 3, estado da partida;
  - 2, memória de duelos.
  - Juntas, mudam o jeito como o jogo *se comporta* sem depender do campo.
- **Fase 2, motor e campo:**
  - 4, corridas sem bola;
  - 5, goleiro.
  - O coreógrafo 2D/3D passa a ler a corrida e a decisão do goleiro.
- **Fase 3:** 6, 7, 8 e 9.

As 7 jogadas da primeira versão continuam. Elas passam a ser só a "receita de ataque" dentro de um time que agora reage, lembra e insiste.

---

## Sprint 16/12 — as 9 fases implementadas

Código: `server/smartfield/inteligencia.py`, ligado no motor de posses em `server/smartfield/motor_posses.py`. A régua é `server/smartfield/estudo_inteligencia.py`.

Como ligar e desligar:
- Por padrão, todas as fases ficam ligadas.
- `OLEFOOT_INTEL=0`, ou `intel: false` no pedido, desliga todas.
- `OLEFOOT_INTEL_FASES="1,2,3"` liga só as fases listadas, para medir cada uma.
- `OLEFOOT_INTEL_CAL="k=v,…"` testa um ajuste sem mudar o padrão.

O sorteio da inteligência é próprio (`seed|intel|minuto|posse`). Ele não gasta o dado do motor. O gol continua saindo do chute do motor, então o `decisivo` e a custódia não mudam.

| Fase | O que o motor faz agora | Onde no código |
|---|---|---|
| 1 · segunda bola | A defesa do goleiro espirra mais quanto pior o goleiro. Trave, bloqueio e corte da zaga caem na meia-lua ou na pequena área. Quem chega primeiro é decidido por leitura de jogo + perna (+ quem já vinha correndo). Se o ataque ganha, a posse segue dali (reinício `sobra`) e herda o lance anterior. Assim, o gol de rebote tem história. | `disputa_sobra`, `chutar`, `cabecear` |
| 2 · o jogo lembra | Placar de duelos por par (atacante × marcador) e por corredor. Quem já ganhou entra confiante. Com saldo de 3, a defesa **dobra** (o volante cobre). O marcador amarelado alivia o bote. O time encara mais no corredor onde ganha e vira o jogo para o outro lado quando perde. A partida devolve `inteligencia.leitura`, com o "achou o lado" e a "dobra", para a narração e a cabine. | `Memoria`, `mem_duelo`, `memo` |
| 3 · o placar muda o jogo | Dos 70' em diante, **quem ganha** faz cera em cada reinício (+7 s), para o contra-ataque com falta tática e manda o goleiro dar chutão. **Quem perde** sobe o zagueiro na bola parada e cobra lateral longo na área. | `est_jogo`, `p_falta_de`, `saida_do_goleiro`, reinício `lateral` |
| 4 · corridas sem bola | Ao chegar no terço final, até 3 jogadores correm com motivo, conforme a classe: 1º pau, 2º pau, infiltração, sobreposição do lateral ou isca. O do pau chega no cruzamento, o que infiltra recebe a enfiada, o lateral que sobrepõe recebe na frente e cruza melhor, e a isca abre o chute de quem chega de trás. Cada jogada traz `corridas` com quem correu e para quê. | `armar_corridas`, `inteligencia.corridas` |
| 5 · o goleiro joga | Na bola enfiada, ele sai nos pés: fica com a bola ou é driblado, e aí o gol fica quase vazio. No cruzamento, ele encaixa ou soca, e o soco vira segunda bola. | enfiada, `cabecear` |
| 6 · bloco baixo | Contra um time fechado (estilo "fechar", rival ganhando no fim ou DNA sólido), cada toque de lado ou virada racha o bloco, e o próximo passe para frente sai mais fácil. Com o cerco formado, o chute de fora é a válvula. | `racha`, `bloco_d` |
| 7 · a área decide | Quem perde o drible ou a condução na área pode cair e pedir pênalti. O árbitro manda seguir ou dá amarelo por simulação. | `simulacao` |
| 8 · contra-ataque contado | Se o time perde a bola depois da sua bola parada (zagueiros lá na frente), o rival sai contra uma defesa exposta. O abafa ficou de fora: punia quem estava perdendo e as goleadas subiam. | `exposto` |
| 9 · ações novas | Cruzamento rasteiro da linha de fundo com finalização de quem chega, chute de primeira na sobra e corta-luz. O lateral longo está na fase 3 e o drible no goleiro na fase 5. | `cruzamento`, `chutar`, `passe` |

### O que mediu (150 partidas na régua, 1.000 na bateria)

Antes de cada número sem inteligência, o motor era 0 em tudo isto.

| Medida | Motor | Real (8 jogos) | Leitura |
|---|---|---|---|
| Segunda bola, % dos lances | 12,7 | 19 | perto |
| Gols vindos da sobra, % | 11,7 | 13 | ok |
| Posses de quem perde nos 20 finais, % | 51 | 60 | o abafa aparece, mas fraco |
| Falta tática por partida | 1,4 | 3 | perto |
| Cera de quem ganha no fim | 39 s | ~60 s | perto |
| Corridas sem bola no terço final | 81 | 58 | a mais (a anotação não pegava toda corrida) |
| O time "achou o lado" | 3,1 | — | novo: vira leitura para a narração |
| Dobras de marcação | 5,4 | ~1 anotada | a mais (a TV quase não mostra a dobra) |
| Goleiro decide (sai, encaixa, soca) | 3,8 | ~10 | abaixo: o real conta também defesa de rotina |
| Contra-ataque contra defesa exposta | 3,3 | 3 | ok |
| Cruzamento rasteiro | 2,1 | 11 | **abaixo**: só sai da linha de fundo (≥ 80% do campo), e o motor chega pouco lá |
| Queda na área e simulação | 0,3 | 5,6 | **abaixo**: só quando o drible ou a condução na área falha |

Pelo ponto de vista das jogadas (`estudo_epic.py`):
- linha de fundo com bola rasteira para trás: 0,5 → 2,2 (real 8,7);
- conduz e dribla: 6,7 → 9,1 (real 13,9);
- chute de fora: 1,6 → 2,7 (real 1,0; passou do real);
- escanteio na área: 6,5 → 4,9 (real 9,5; **caiu**, porque o goleiro agora encaixa e soca parte dos cruzamentos que antes iam para escanteio).

**Bateria de 1.000 partidas, com tudo ligado:**
- Dentro dos limites: gols 3,02, cartões 4,93, faltas 26,9, casa 45,2%, zebra (o pior por 10 pontos vence) 18,4%, 0×0 5,6%, pênaltis 0,22, gol com história 89%, determinismo 100%, p95 78 ms.
- **Fora: goleadas em 7,3%** (limite 6%; sem a inteligência, 5,3%).

Testes do servidor:
- passaram: `test:custodia` 31/31, `test:uma-verdade` 14/14, `test:cadeia_lances` e `test:so-placar`;
- passaram numa versão anterior aos últimos acertos de calibração: `test:prova-de-causa` e `test:criar-partida`;
- `test:plano-salvo`: passou na última rodada (antes ficou em 3,21 gols, no limite de 3,2).

TypeScript sem erro: os campos novos `sb` e `corridas` e o reinício `sobra` estão em `quickPlanTypes.ts`.

**Medição por fase:** cada fase foi ligada por cima das anteriores (régua de 150 e bateria de 300 por fase). O log fica fora do git.

### Correção das goleadas (16/12)

Com todas as fases ligadas, as goleadas tinham ido a 7,3% (limite 6%). Para achar a causa, medi as mesmas 1.333 partidas da bateria tirando uma fase de cada vez.
- O que pesava era a fase 1 (mais finalizações por lance) e o **cruzamento rasteiro** da fase 9.
- O rasteiro chegava quase na pequena área, e o chute de 6 m dava goleada.

O que mudou:
- **O rasteiro chega na marca do pênalti**, com a zaga em volta, e o duelo do cruzamento é contra a linha de passe inteira.
- **A sobra troca gols, não soma.** O xG foi calibrado com um chute por posse. Com rebote e chute de primeira, cada chute vale um pouco menos (`xg_k` 0,98), e o total de gols continua o real.
- **Quem vence por 2 ou mais tira o pé** (fase 3, do minuto 45 em diante): roda a bola e arrisca menos chute, enfiada e drible. É o Barça no 4×0, e era o comportamento que faltava ao motor.

Bateria de 1.000 partidas: **todas as faixas dentro**.

| Medida | Resultado |
|---|---|
| Goleadas | 4,95% (sem a inteligência: 5,4%) |
| Gols por partida | 2,85 (2,84) |
| Cartões | 4,88 |
| Faltas | 26,8 |
| Vitória da casa | 46,2% |
| Zebra (o pior por 10 pontos vence) | 16,8% |
| 0×0 | 5,9% |
| Gol com história | 89,6% |
| Determinismo | 100% |
| p95 | 78 ms |

Testes do servidor:
- `test:custodia` 31/31;
- `test:uma-verdade` 14/14;
- `test:prova-de-causa` ✓;
- `test:criar-partida` ✓.

Régua: segunda bola em 11,9% dos lances e 9,7% dos gols. As outras medidas ficaram como na tabela acima.

### No campo: 2D e 3D (16/12)

O 2D e o 3D tocam os mesmos corpos: as posições vêm do mesmo coreógrafo, e o 3D só desenha o quadro dele. O que mudou vale nos dois.

**Corridas sem bola** (`src/partidaViva/corridas.ts`):
- Arrancam 1 s antes de a bola chegar no terço final: 1º pau, 2º pau, nas costas da defesa, passando por fora e a isca (que arrasta o zagueiro).
- Aparecem com um giz amarelo: tracejado no campo 2D e faixa no gramado da cabine 3D.
- No cruzamento, quem o motor mandou atacar o pau vai primeiro.

**Segunda bola:** a bola espirra rumo a quem a pega, com o rótulo do tipo (rebote, trave, bloqueio, soco).

**Goleiro:**
- encaixa o cruzamento ou soca a bola;
- sai nos pés;
- pode ser driblado ("DRIBLOU O GOLEIRO!").

**Outros:** o cruzamento rasteiro vem pelo chão e a zaga corta de pé; o corta-luz; o chute de primeira; o chute sem goleiro.

**Câmeras do 3D:** botão Cabine/TV.
- A TV fica no fundo do anel de cima, sob a cobertura, com o ângulo aberto: 44° no jogo calmo e 37° na tensão. Na cabine, de 39° a 21°.
- A TV não usa a câmera-aranha.
- Lembrada no aparelho; `?camera=tv` força a TV.

`SEM_INTEL_CAMPO=1` volta o campo para como era antes.

Réguas, comparando com `SEM_INTEL_CAMPO=1`:

| Régua | Antes | Agora |
|---|---|---|
| `regua:partida` | 9,4 | 9,3 |
| `regua:continuidade` | 5/14 metas | 5/14 metas |

- Na `regua:partida`, só um item mudou além do ruído: C1 ("quem sofreu o gol sobe a linha") foi de 3,8 m para 3,5 m.
- Na `regua:continuidade`, as metas que falham são as mesmas de antes.

Encenado no campo, por partida:

| O quê | Vezes |
|---|---|
| Corridas | 47 |
| Goleiro encaixa | 0,7 |
| Goleiro soca | 0,2 |
| Goleiro sai nos pés | 0,1 |
| Segunda bola | 0,4 |

**Segunda bola no próprio lance (16/12, depois):**
- O evento do chute que espirra traz `sobra`: o tipo, quem chega na bola e se foi o ataque ou a zaga.
- No lance do chute, a bola espirra ali mesmo: o goleiro rebate, a bola volta da trave ou o zagueiro se joga na frente e bloqueia. Quem o motor diz vai nela, com o rótulo (REBOTE! / BLOQUEADO! A SOBRA / NA TRAVE… E A SOBRA!).
- A posse seguinte não espirra de novo.

| Segunda bola na tela | Vezes por partida |
|---|---|
| Antes | 0,4 |
| Agora | 1,9 (1,6 no lance + 0,3 na posse) |

As outras ~2 do plano são o corte da zaga e o soco do goleiro no cruzamento, que já aparecem como "CORTOU"/"SOCOU".

No Relâmpago só aparecem as sobras dos chutes que o diretor põe na tela.

Réguas:

| Régua | Resultado |
|---|---|
| `regua:partida` | 9,3 (G3, "chute sem ninguém no pé": 2,0% → 2,2%) |
| `regua:continuidade` | 5/14 metas, as mesmas de antes |
| `test:custodia` | 31/31 |
| `test:uma-verdade` | 14/14 |
