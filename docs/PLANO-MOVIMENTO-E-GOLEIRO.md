# Plano de atualização e melhoria: movimento dos jogadores, goleiro e Noite de Final

> Pedido do fundador em 06/12/2026: assistir a entrada 3 vezes, anotar performance, gráfico e animação, simular
> partidas atrás dos erros (o goleiro "burro") e pesquisar no Unreal mais movimentos para os jogadores.
> Foco: **só a noite**. Entardecer e chuva saíram da tela (`?clima=` ainda liga, para quando voltarmos a eles).

## 0. Execução das Ondas 1, 2, 3 e 5 (06/12, sem commit)

Cada onda foi feita assim: implementar, rodar as réguas, assistir em `/dev/noite` com o painel visível e melhorar.

| Onda | O quê | Medida | Antes → depois |
|---|---|---|---|
| 1 | Goleiro sempre com corpo animado quando a bola chega a menos de 28 m do gol dele | `medir-goleiro` (60 partidas, 125 gols) | Goleiro parado no gol: **27% → 0%**. Gol atravessando o corpo: segue **0%** |
| 1 | Três defeitos achados nos dados | idem | (a) A festa do gol começa com a bola ainda no ar e apagava o aviso do mergulho. (b) Pênaltis repetem o mesmo ponto de entrada, e o "já vi esse chute" travava. (c) O lado do mergulho vinha da velocidade da bola no quadro do chute, ainda instável; agora vem da reta exata até o ponto de entrada |
| 1 | Aviso tardio (a bola já está nele) | idem | Ele cai para o lado errado, nunca na direção da bola |
| 1 | Relógio da cerimônia em tempo real (antes limitado a 0,1 s por quadro) | entrada assistida | Abaixo de 10 fps a entrada durava 85 s; agora dura o tempo certo em qualquer aparelho |
| 2 | **Corrida em 8 direções**: as 4 diagonais do pack | `regua:corpo-3d` (C5, pé patinando) | Entre 1 e 3 m/s: **3,4 → 2,2 cm** (−35%). Mediana geral 2,8 → 2,6; P95 11,2 → 10,6 |
| 2 | Goleiro: `scoop` (bola rasteira nele), segunda pegada (`catch`), bloqueio baixo para a esquerda e para a direita | `medir-goleiro`, `regua:corpo-3d` | As defesas variam por altura e lado; câmera ✓ e festa ✓ |
| 3/5 | **Andar da Epic**: o Manny que vem com a Unreal 5.8, convertido para o nosso esqueleto Mixamo | assistido | Os times saem do túnel **andando** (antes, trote com braço de corrida). A entrada passa de 12,5 para 19 s. No jogo, quem anda devagar (< 1,9 m/s) anda de verdade |
| 3 | Chegada: a câmera passa alta e desce pelo vão; a cobertura ficou clara (chapa) | assistido | A laje preta que tapava 30–40% da tela sumiu: a tomada aérea mostra o estádio inteiro |
| 3 | Boca do túnel acesa (brilho quente e luz de contraluz) e fumaça na saída | assistido | O "momento de TV" da saída dos times |

**Como a animação da Epic entra.** O caminho já funciona e serve também para o GASP:
1. `OlefootUnreal/Scripts/anim/a02_retarget.py` abre a Unreal sem janela e importa o X Bot.
2. A Unreal gera sozinha o IK Rig dos dois esqueletos (Manny e Mixamo) e o retargeter. O passo de deslocamento da raiz foi tirado, porque no X Bot o quadril é a raiz.
3. O script faz o retarget em lote das 26 animações do Manny e exporta FBX para `public/partida3d/mixamo/novos/ue/`, fora do git.
4. O `empacotar-mixamo` refaz o retarget no espaço do mundo (`unreal: true` no clipe), para corrigir eixo e hierarquia, e põe o clipe no `jogador.glb`.

Hoje está ligado só o `andar`. As outras 25 já estão convertidas: parado, jog para os 4 lados, corrida, arrancada para os 4 lados, pulo, queda.
Os clipes do pack que o three.js não abria (diagonais, tesoura, caído) passam pelo Blender (`scripts/atleta3d/refazer_fbx.py`) e vão para `novos/pack2/`.

**O que ficou para a próxima rodada da Onda 3:**
- os árbitros e as crianças de mãos dadas (três corpos a mais e a mão presa por IK);
- o cumprimento depois do hino (não há clipe pronto: precisa do GASP ou do Mixamo);
- o mosaico sem serrilhado;
- o `placing ball` (o coreógrafo ainda não tem tiro de meta).

### 0.1 GASP no jogo (06/12, sem commit)

O fundador baixou o GASP. Hoje ele se chama "Game Animation Sample" e fica na Fab, não na aba de exemplos do Launcher. O projeto está em `Documents\Unreal Projects\olefootgas`.

**Conversão:**
- `OlefootUnreal/Scripts/anim/a04_gasp.py` roda dentro do projeto do GASP, sem janela, e repete o caminho do a02: UEFN Mannequin → X Bot. Converteu 58 animações para `public/partida3d/mixamo/novos/gasp/`, fora do git:
  - andar e correr em 8 direções;
  - disparada;
  - parado e pausas do parado;
  - giros no lugar;
  - arrancar, parar e virar correndo;
  - levantar do chão;
  - empurrão e trombada.
- `a05_vel_gasp.py` mede a velocidade da raiz na Unreal: andar 2,0, correr 5,0 e disparada 7,0 m/s.

**O que está ligado** (`clipesMixamo.ts`, no `mixamo/epic.glb`, fora do git): **a passada inteira é da Epic.**
- andar em 8 direções (~2,3 m/s);
- correr em 8 direções (~6 m/s);
- disparada pra frente e nas diagonais da frente (~8 m/s);
- o parado.

A mistura é bilinear, como o blendspace da Unreal: a direção vem do ângulo, com a vizinha, e o ritmo vem da velocidade. Andar vira correr entre 2,9 e 3,6 m/s, e correr vira disparada entre 6,3 e 7,1 m/s. Tudo roda numa fase só. O goleiro de lado continua com o passo de goleiro, e quem conduz a bola continua com o clipe de condução.

Sem o `epic.glb` (site publicado), tudo volta ao Mixamo. Para comparar na régua:
- `SEM_GASP=1` usa só o Mixamo;
- `SEM_GASP_ANDAR=1` usa só a corrida da Epic, acima de 5 m/s.

**O que a régua achou e foi corrigido:**
1. **Quadro a mais:** cada laço exportado tem um quadro a mais no fim. Na disparada, o pé saltava ~30 cm uma vez por volta. O empacotador agora corta esse quadro.
2. **Quadril:** o do GASP vem relativo à raiz. Zerar, como no Mixamo, jogava o balanço dele no pé apoiado. Agora o balanço fica (4–6 cm) e só sai a tendência.
3. **Passada mais longa:** no X Bot a passada sai ~1,17–1,2× mais longa que no Mannequin. A `v` de cada clipe foi achada por busca, até o pé parar no chão.
   - Corrida: de 9 para 1 cm por apoio.
   - Andar: de 12–20 para menos de 1 cm. A busca agora ignora a ponta do pé raspando no balanço; era isso que fazia o andar "patinar".
4. **Pisadas:** o detector contava 9–10 "pisadas" num laço de 4. Para o GASP, ele agora conta uma pisada por apoio, com histerese, e a família GASP tem uma fase própria.
5. **Trava dos pés:** no GASP ela segura a PONTA do pé, não o tornozelo. No andar e na corrida dele, o calcanhar sobe bem antes de a ponta sair do chão. Além disso, o passo de ajuste vale em qualquer velocidade, e a ponta segura até 30 cm esperando esse passo.

**Régua do corpo** (8 partidas):

| Pé patinando | Mixamo | Só a corrida da Epic | **Passada inteira da Epic** |
|---|---|---|---|
| Mediana | 2,6 cm | 2,1 cm | **0,0 cm** |
| P95 | 11,8 cm | 16,5 cm | **12,6 cm** |
| Em linha reta (P95) | 6,8 cm | 12,3 cm | **5,0 cm** |
| Giro rápido correndo (P95) | 14,3 cm | 25,9 cm | **13,7 cm** |
| Giro devagar (P95) | 44,6 cm | 41,5 cm | **39,8 cm** |
| Pé durante a virada (P95) | 33,4 cm | 22,1 cm | **9,2 cm** |

O P95 geral ficou praticamente empatado: o que sobra são os giros fortes andando. As réguas de goleiro (G1 0%), câmera e espetáculo continuam verdes, e a partida roda a 60 fps.

**Testado e deixado de fora:**
- trocar de corrida rápido no tempo, em vez de pela velocidade;
- a mistura das duas famílias (Mixamo devagar, Epic rápido): é ela que fazia o P95 subir para 18–30 cm.

#### 0.1.1 Viradas da Epic (06/12, sem commit)

`TROCA_EPIC` (clipesMixamo.ts) agora troca três viradas do Mixamo pelas do GASP:
- **frenagem** (`freia` ← Run_Stop_F): toca de 0,65 s a 1,25 s. O clipe corre até 0,8 s e planta; inteiro, andava 3,9 m e nunca cabia;
- **virada de 180° correndo** (`virada180`/`E` ← Run_Turn_180): toca de 0,85 s a 1,6 s, do pé plantado até sair de volta.

Duas correções vieram junto:
- **O "cabe?" da virada mede a janela tocada** (de `contato` a `contato + max`), não do começo do clipe. O deslocamento da virada sai no referencial do quadro 0 do clipe.
- **Golpe da Unreal sem laço** (com `contato`): o quadril perde o deslocamento, como no Mixamo. O jogo devolve o que o clipe anda pelo pé plantado (`andarDoClipe`).

Régua do corpo, 40 partidas (viradas do Mixamo × da Epic; `SEM_GIROS_EPIC=1` volta para as do Mixamo):

| | Mixamo | Epic |
|---|---|---|
| Pé durante a virada (P95) | 23,9 cm | **7,5 cm** |
| Frenagem (P95, vezes tocada) | 32,7 cm · 82 | **4,3 cm · 131** |
| Pé patinando, geral (P95) | 13,8 cm | 14,2 cm |
| Giro devagar (P95) | 39,6 cm | 41,1 cm |

As réguas de goleiro (G1 0%, G2 0,8%), câmera e espetáculo continuam verdes, e a partida roda a 60 fps.

**Testado e deixado de fora:** os giros no lugar da Epic (Stand_Turn 90°/180°). Eles começam com os pés numa base diferente da parada do jogo: na entrada (0,2 s) o pé varria até 1 m, e o P95 subiu de 7/0,5 para 36/44 cm.

#### 0.1.2 Giro devagar: o pé dá o passo, não volta arrastado (06/12, sem commit)

**Causa** (rastreada quadro a quadro na régua): no giro forte devagar, a trava segura a ponta do pé direitinho (0 cm). Quando o corpo gira demais, a trava passa do limite (30 cm) e solta. Num quadro só, o pé volta ~30 cm para onde o clipe o quer, arrastado no gramado. O passo de ajuste devia ter vindo antes, mas não sai se o outro pé está no ar.

**Correção** (`travarPes`): passou do limite, o pé não solta mais. Ele sai num **passo** (levanta e pousa no lugar do clipe). Se o outro pé ainda está no ar, espera ele pousar (70% do passo), segurando até 45 cm. `SEM_PASSO_LIMITE=1` na régua volta ao antigo.

Régua do corpo, 40 partidas:

| | Antes | Depois |
|---|---|---|
| Pé patinando, geral (P95) | 14,2 cm | **7,1 cm** |
| Giro devagar, > 270°/s e < 3 m/s (P95) | 41,1 cm | **13,9 cm** |
| Giro rápido (P95) | 15,8 cm | **11,3 cm** |
| Giro 90–270°/s (P95) | 15,6 cm | **8,3 cm** |
| Pé durante a virada (P95) | 7,5 cm | **3,9 cm** |
| Apoios descartados por salto do pé | 2.692 | **652** |
| Perna curta na trava (P99 · máx) | 4,0 · 13,9 cm | 4,5 · 24,2 cm |

O custo é a perna esticando um pouco mais nos casos raros (o quadril desce até 6 cm para compensar). A volta para o Mixamo (`SEM_GASP=1`, 8 partidas) também melhorou: P95 11,8 → 10,9 cm, giro devagar 44,6 → 18,7 cm. As réguas de goleiro (G1 0%, G2 0,8%), câmera e espetáculo continuam verdes, e a partida roda a 60 fps.

**O que ainda dá para fazer** (o giro devagar ficou em ~14 cm): em 40 partidas, 1.266 viradas foram recusadas (não cabiam) contra 137 tocadas, e o corpo gira pela raiz sem clipe. Há dois caminhos:
- fazer mais viradas caberem (por exemplo, prever o ponto pela curva do jogo, e não pela velocidade de agora);
- trazer o giro no lugar da Epic com uma entrada que case os pés (começar do quadro em que a base bate com a parada).

## 1. O que foi feito agora (já está no código, sem commit)

| # | O quê | Como medi | Antes → depois |
|---|---|---|---|
| 1 | **Jogador entrando de costas** (túnel e ida às posições) | 3 sessões assistidas | A regra do corpo dizia "abaixo de 3,4 m/s, olhe para a bola". Na cerimônia a bola fica escondida atrás do túnel, então quem acelerava ou freava virava para trás. Agora, na cerimônia, quem anda olha para onde vai e quem está parado olha para a câmera. Conferido no navegador. |
| 2 | **Gol atravessando o goleiro** | `scripts/medir-goleiro.mts`, 60 partidas (125 gols) | **21% → 0%** dos gols atravessavam o corpo dele; 8,6% → 0% raspavam (< 15 cm) |
| 3 | **Goleiro parado no gol** | mesma régua | **81% → 27%** dos gols com o goleiro sem nenhum gesto (agora ele mergulha atrasado ou cai pro lado errado) |
| 4 | Chuva e entardecer fora da tela | — | Botões somem; a cena fica só na noite |

**As três causas do goleiro "burro"**, achadas nas simulações:

1. **No 2D, o goleiro ia para o ponto exato do gol.** `encenacao.ts` mandava o goleiro para o `z` do alvo da bola. Ele entrava na frente do chute e a bola passava por dentro dele.
   **Correção:** o gol vai para o canto longe dele, e ele só percorre um terço do caminho, como um goleiro batido.
2. **No 3D, a mão era puxada até a bola**, mesmo quando era gol (`maoNaBolaDoGoleiro`). A bola entrava "pela mão".
   **Correção:** no gol, a mão segue o clipe sem ser puxada até a bola.
3. **O goleiro só reagia se o 3D visse o pé de quem chutou** a menos de 3 m da bola. Quando isso falhava, ele nem se mexia.
   **Correção:** o quadro agora avisa `chuteEntra`. Ele reage uma vez por chute: mergulha atrasado para o lado certo ou, se a bola vem perto do corpo, cai para o lado errado (foi enganado).
4. **O goleiro sem corpo animado na hora do chute.** São 10 corpos animados, que seguem a câmera. Quando o chute saía, o goleiro podia ainda não ter corpo e perdia o aviso.
   **Correção:** o aviso espera até 2,5 s ele ganhar um corpo.

Isso foi resolvido na Onda 1 (seção 0): agora são 0% de gols com o goleiro sem gesto.
Câmera do gol (`medir-camera-3d`) e festa (`medir-espetaculo`) continuam passando depois da mudança.

## 2. As 3 sessões da entrada (notas)

**Performance**
- Com o painel do navegador visível, o notebook roda a **55 a 60 fps** em qualidade "alto" na entrada inteira. O mínimo é 48 no hino.
- Os números de 5 a 14 fps que medi antes eram falsos, por dois motivos:
  - o painel do navegador estava escondido, e a página roda em segundo plano;
  - duas buscas em disco minhas tinham ficado rodando no processador. Já foram encerradas.
- **Achado:** a cerimônia usa o relógio do quadro. Com fps baixo ela fica em câmera lenta (levou 85 s em vez de 36). Num celular fraco, a entrada demoraria o dobro.

**Gráfico**
- **Chegada:** a câmera passa rente à cobertura sul, e uma laje escura cobre 30 a 40% da tela por uns 4 s. Precisa de um trajeto mais alto, que desça pelo vão do teto.
- **Chegada vista de cima:** o gramado parece chapado, sem as manchas de luz dos refletores.
- **Mosaico OLEFOOT:** no plano aberto do hino ele aparece serrilhado, em blocos. No close o desfoque resolve, mas no plano aberto ainda aparece.
- **Túnel:** sem fumaça nem luz na boca. A saída dos times não tem o "momento" de TV: falta um contraluz forte atrás dos jogadores.
- **Faltam figurantes:** árbitros, crianças de mãos dadas, capitães com braçadeira, bandeira no centro.

**Animação**
- Os times saem do túnel **trotando com braço de corrida**. Não existe um clipe de andar.
- Na fila do hino, os 22 ficam com a mesma base. A respiração e o jeito de cada um, colocados ontem, ajudam, mas a boca não canta.
- Na ida às posições, todos trotam igual. Falta caminhar, ajeitar a meia, bater palma e abraçar o companheiro.
- No pontapé inicial, ninguém se cumprimenta, ninguém aponta e o goleiro não bate nas traves.

## 3. Animações: o que o Unreal (e o resto) pode dar

O fundador perguntou se com o Unreal dá para ter mais movimentos. Resumo da pesquisa, com as fontes na seção 6:

| Fonte | O que dá | Licença para o nosso jogo (three.js) | Custo |
|---|---|---|---|
| **Clipes que já temos e não usamos** (Soccer Game Pack) | cerca de 20: corrida diagonal, duas pegadas e dois bloqueios a mais, goleiro abaixando para pegar a bola rasteira, goleiro ajeitando a bola, embaixadinha, voleio de tesoura, cabeceio 2, caído no chão | Sim, já é nosso | Zero |
| **Mixamo** (o mesmo esqueleto) | andar, andar em fila, de pé parado, palmas, cumprimento, mais goleiro | Sim (uso comercial livre; não pode redistribuir o arquivo bruto) | Grátis. **O fundador baixa** (precisa de login Adobe) |
| **Pacote de goleiro animo-mocap** (Fab ou Unity Asset Store) | 73 de goleiro: defesas alta, baixa, lateral e diagonal com versões de **sucesso e falha**, deslocamento, segurar, reposição | Provavelmente sim (Standard). **Confirmar logado antes de comprar** | cerca de US$ 40 |
| **Mega Collection animo-mocap** | 308: 73 de goleiro, 135 de jogador, 60 comemorações, 40 de árbitro | idem | cerca de US$ 110 |
| **Game Animation Sample da Epic** (Unreal) | mais de 500 de locomoção (andar, partir, parar, curvar) | **Provavelmente não**: o conteúdo de amostra da Epic é "só para Unreal" | Grátis, mas não usar sem confirmação escrita da Epic |
| Captura própria por vídeo, no nosso computador | lances nossos | Hoje não há opção boa e comercial: os modelos bons (WHAM, 4D-Humans) dependem do SMPL, que proíbe uso comercial | — |

**Conclusão:** o Unreal **não é o atalho** para animação. O que ele daria de graça é exatamente o que a Epic tranca para uso só no Unreal. O caminho é:
1. **Clipes que já temos** (grátis, já).
2. **Mixamo:** o fundador baixa uma lista que eu preparo.
3. **Um pacote de mocap de futebol comprado**, começando pelo goleiro, com o retarget feito no Blender, no notebook.

O Unreal continua no plano como estúdio de vídeo (fases 2 a 4 do PLANO-OLEFOOT-UNREAL).

> **Atualização (06/12):** o fundador decidiu usar também o conteúdo da Epic e cuidar da autorização com ela depois do MVP. O caminho Unreal → Mixamo já funciona (seção 0). O GASP entra quando for baixado. Os arquivos convertidos ficam fora do git.

## 4. O plano (ordem de execução)

### Onda 1: o jogo não pode parecer burro (1 a 2 dias)
1. **Goleiro: a régua sempre rodando.** `npm run regua:goleiro` (já criado). Metas: G1 = 0% de gol atravessando (já bate) e 0% de goleiro parado no gol (hoje 27%). Para isso, o goleiro ganha corpo animado sempre que houver chute ao gol dele.
2. **Goleiro nas DEFESAS** (o mesmo problema ao contrário): a régua de defesa vai medir se a mão chega na bola e se o goleiro está na reta. Mesma abordagem.
3. **Gol rasteiro entre as pernas**, só se o motor pedir "frango": um clipe próprio. Fora isso, nunca.
4. **Relógio da cerimônia por tempo real**, não por quadro, para que a entrada dure 36 s em qualquer aparelho.

### Onda 2: usar os 20 clipes que já temos (2 a 3 dias)
5. Goleiro:
   - `scoop` para a bola rasteira chegando nele;
   - `catch`, `catch (3)`, `body block (2)` e `body block (3)` para variar as defesas;
   - `placing ball` antes do tiro de meta.
6. Jogadores:
   - corrida diagonal para frente e para trás (menos "patinação" nas curvas);
   - `kick up` (embaixadinha) no aquecimento e na comemoração;
   - `scissor kick` como opção de voleio;
   - `header (2)` para variar o cabeceio;
   - `fallen idle` depois de falta forte.
7. Para cada clipe novo: a régua do corpo (`regua:corpo-3d`) tem que continuar verde.

### Onda 3: a entrada vira TV de verdade (3 a 4 dias)
8. **Andar:** pegar no Mixamo um walk, um walk em fila e um "standing idle". Os times saem do túnel **andando**.
9. **Figurantes:**
   - 3 árbitros à frente da fila;
   - crianças de mãos dadas com os 22: um corpo menor, o mesmo esqueleto e a mão presa por IK;
   - a braçadeira do capitão.
10. **Depois do hino:** a fila passa cumprimentando o outro time, uma mão para cada um (IK de mão, que já temos), e os capitães trocam flâmula com o árbitro.
11. **Chegada:** um trajeto novo da câmera que desce pelo vão do teto, sem a laje na frente. Contraluz e fumaça na boca do túnel.
12. **Mosaico:** uma textura maior e cartões com borda, para não serrilhar no plano aberto.

### Onda 4: o goleiro de verdade (pacote comprado, cerca de US$ 40, com o seu OK)
13. Confirmar a licença do "Soccer Goalkeeper" (animo-mocap), logado no Fab ou na Unity. **Você compra.** Eu faço o retarget no Blender, no notebook, para o esqueleto Mixamo.
14. Ligar as defesas por altura e lado (alta, média, baixa, diagonal), com as versões de **falha** usadas nos gols: o goleiro que voa e não chega, de verdade.
15. A régua do goleiro dirá se melhorou: os gols com "voo que não chega" têm que parecer impossíveis de defender, nunca "passou nele".

### Onda 5: a partida inteira com 3 vezes mais movimentos (contínuo)
16. Se a Onda 4 funcionar, comprar a Mega Collection (308 clipes) e ir ligando por régua: comemorações variadas, árbitro, dribles e chutes de primeira.

## 5. Como saber se melhorou (as réguas)

| Régua | Mede | Meta |
|---|---|---|
| `scripts/medir-goleiro.mts` (nova) | gol atravessando o goleiro · goleiro parado no gol | 0% · 0% |
| `regua:corpo-3d` | pé na bola, corpo virado, pé patinando | como hoje ou melhor |
| `test:camera-3d` e `test:espetaculo` | bola no quadro e a festa do gol | passando |
| fps na entrada, com o painel visível | média e mínimo por fase | ≥ 50 no notebook |

## 6. Fontes da pesquisa de animação
- Epic, Game Animation Sample: https://www.unrealengine.com/en-US/blog/game-animation-sample
- Licença de conteúdo da Epic ("UE-Only Content"): https://www.unrealengine.com/eula/content
- Licença do Fab (Standard permite outros motores): https://www.fab.com/eula
- Soccer Goalkeeper (animo-mocap) no Fab: https://www.fab.com/listings/c2623a3c-ff8f-49b8-a5c6-e5e565d6567f
- Unity: assets da loja em outros motores: https://support.unity.com/hc/en-us/articles/34387186019988-Can-I-use-assets-from-the-Asset-Store-with-other-engines
- Mixamo, FAQ de licença: https://helpx.adobe.com/au/creative-cloud/faq/mixamo-faq.html
- SMPL e captura por vídeo (uso não comercial): https://mmhuman3d.readthedocs.io/en/latest/additional_licenses.html
