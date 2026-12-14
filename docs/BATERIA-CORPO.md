# Bateria do corpo — 20 partidas (12/12)

O que a régua do corpo não via: **corpo atravessando corpo, pé debaixo do gramado e trancos**. Este documento é a
linha de base, o plano passado ao desenvolvedor 3D e (no fim) a revisão do que ele entregou.

## 1. Como roda

```
npm run bateria:corpo -- planos.json          # 20 partidas, todos os lances 3D, corpo JOHN, animações do site
BATERIA_SAIDA=ficha.json  N=3                 # guarda a ficha · menos partidas
npx tsx scripts/bateria-comparar.mts antes.json depois.json [--md]
```

- `scripts/bateria-corpo.mts` é o medidor; `scripts/bateria.mts` liga ele dentro da régua do corpo (`medir-corpo-3d.mts`),
  com o animador de verdade e, pela primeira vez sem tela, com o **corpo JOHN** (antes a régua usava o boneco de teste).
- Mede pelos **ossos** (cápsulas com as medidas do corpo-padrão). "Dentro" = o centro do osso 2 cm ou mais para dentro
  da superfície; encostar não conta. O que só a malha mostra (pano) fica com `npm run regua:deformacao` e com foto.
- Cortes de cena (3 ou mais corpos pulando no mesmo quadro) ficam fora da conta de trancos.
- Conferido contra a malha de verdade no navegador: chão em y = 0, sola a 3,9 cm abaixo do osso da ponta do pé.
  A mão dentro da camisa na corrida foi confirmada em foto (`docs/bateria/fotos-antes-1.jpg`, quadros 1, 3 e 6).

## 2. Linha de base (20 partidas · 157.969 quadros · 755 min de corpo em cena)

Ficha completa: `docs/bateria/antes.txt` e `antes.json`. **Corpos-quadro limpos: 63,3%.**

| Família | Corpos-quadro com defeito |
|---|---|
| Fantasma (corpo atravessa corpo) | 28,7% |
| Gramado | 9,5% |
| Irregularidade | 1,5% |

| # | Achado | Quanto | Onde aparece |
|---|---|---|---|
| A1 | Mão dentro do tronco | 27,2% · média 4,9 cm · pior 12,6 cm | sprint 25%, corrida 14%, direita 14%, frenteD 11% |
| A2 | Antebraço dentro do tronco | 12,7% · pior 12,7 cm | sprint 25%, corrida 23%, costas 13% |
| A3 | Mão dentro da coxa | 1,21% · 421 vezes/partida | passo 34%, ofegante 31%, passoC 13% |
| A4 | Cotovelo dentro do tronco | 0,81% | sprint 32%, passo 27% |
| A5 | Canela atravessa canela | 0,63% · 330/partida · média 6,6 cm | **esquerda 69%**, lançamento 8% |
| A6 | Pé atravessa a outra canela | 0,26% · 159/partida | esquerda 73% |
| A7 | Canela atravessa a outra coxa | 0,19% · 106/partida | lançamento 35%, esquerda 34% |
| A8 | Bola dentro do corpo | 4,6/partida · média 8,3 cm | pega 50%, pega2 39% (goleiro) |
| A9 | Um jogador dentro do outro | 9,4 + 3,5/partida · pior 25 cm | corrida, defesaEsq |
| G1 | Pé abaixo do gramado (> 2 cm) | 7,66% · média 4,1 cm · **pior 38,9 cm** | corrida 30%, esquerda 29% |
| G2 | Correndo no ar (sola > 12 cm) | 1,77% · **pior 90 cm** | corrida 63%, sprint 24% |
| G3 | Joelho, tronco, cabeça ou mão abaixo do gramado | 0,24% · 21/partida · pior 11,7 cm | defesaEsq 80%, carrinho2 |
| I1 | Corpo gira > 35° num quadro | 447/partida · média 50° | esquerda, direita, frenteD, frenteE |
| I2 | Tranco de junta (> 90° num quadro) | 277/partida | joelho 75% dos casos; sprint 43%, corrida 27% |
| I3 | Coluna dobrada > 75° | 34/partida | passe2 66%, chuteCorrendo 21% |
| I4 | Tornozelo fora do limite | 51/partida | rolaGoleiro 36%, dominio2 19% |
| I5 | Joelho dobra para trás | 12,5/partida · média 89° | **lançamento 89%** |
| I6 | Corpo pula de lugar fora de corte | 18/partida · média 9,8 m | goleiroParado, conduz |
| M1 | Calção escuro aparece por cima da camisa (mancha na lateral e nas costas) | só em foto | passe2, levanta, lançamento (`docs/bateria/fotos-camisa.jpg`) |

Já existia antes desta rodada (não é regressão da correção da virilha: a foto com `?virilha=0` mostra a mesma mancha).

## 3. Plano passado ao desenvolvedor 3D

Ordem por peso na tela. Cada correção com **chave para desligar** (`SEM_…`, como as outras do animador), para medir uma por uma.

| Passo | O que fazer | Meta (20 partidas) |
|---|---|---|
| P1 | Braço não entra no tronco: depois do jeito e antes da torção, se mão, antebraço ou cotovelo estão dentro do tronco, o ombro abre o que falta. Rever `abre` do jeito (sozinho soma 5 pontos). | A1 ≤ 4% · A2 ≤ 2% · A4 ≤ 0,2% |
| P2 | Mão não entra na coxa (mesma conta, contra a coxa). | A3 ≤ 0,3% |
| P3 | Passo lateral esquerdo cruza as pernas; o direito não. Tentar o direito espelhado (`espelhar.ts`) ou abrir o quadril quando as canelas se tocam. | A5 ≤ 0,2% · A6 ≤ 0,1% |
| P4 | Piso: depois de tudo (trava dos pés incluída), pé que ficou abaixo do chão sobe até a sola, dobrando o joelho. | G1 ≤ 1,5% · pior ≤ 6 cm |
| P5 | Corpo deitado (defesa do goleiro, carrinho, tombo): o ponto mais baixo não passa do chão — a raiz sobe o que falta. | G3 ≤ 0,05% |
| P6 | Achar o que põe um corpo 90 cm no ar correndo e corrigir a causa. | G2 pior ≤ 25 cm · ≤ 1% |
| P7 | Corpo que gira > 35° num quadro: achar a causa (troca de lado do passo lateral?) e suavizar. | I1 ≤ 80/partida |
| P8 | Tranco do joelho no sprint e na corrida: achar a causa (emenda do laço? velocidade do clipe?). | I2 ≤ 80/partida |
| P9 | Clipes com pose quebrada: joelho para trás no lançamento, coluna no passe2, tornozelo no rolaGoleiro. Limitar a junta no clipe. | I5 ≤ 1/partida · I3 ≤ 10 · I4 ≤ 15 |
| P10 | Bola dentro do goleiro na pegada: a bola fica na mão, à frente do peito. | A8 ≤ 1/partida |
| P11 | Calção não aparece por cima da camisa quando o tronco dobra. | fotos limpas |
| P12 | Corpo que pula de lugar fora de corte: achar a causa. | I6 ≤ 3/partida |

**Não pode piorar:** pé que bate na bola ≥ 92% · pé de apoio ≤ 3 cm em ≥ 80% · pé patinando P95 ≤ 5,6 cm ·
custo da atualização P95 ≤ 2,6 ms · `test:contatos`, `test:player-lab`, `test:uniforme`, `test:espetaculo`, `tsc`.
**O medidor não é do desenvolvedor:** se uma medida parecer errada, ele avisa; não muda o limite.

## 4. Revisão — o que foi feito e quanto melhorou (12/12, 20 partidas × 20 partidas, mesmos planos)

Conferência da régua: com as 13 chaves `SEM_*` ligadas a bateria devolve a linha de base **número por número**
(63,33% limpos, todos os itens iguais). O que mudou vem só das correções.

**Resultado geral: corpos-quadro com algum defeito 36,67% → 1,72% (−95%). Limpos 63,33% → 98,28%.**

| item | antes | depois | mudou | vezes por partida | pior caso |
|---|---|---|---|---|---|
| **FANTASMA** (corpos-quadro com algum item) | 28.72% | 0.53% | −98% |  |  |
| mão dentro do tronco | 27.22% | 0.21% | −99% | 7830.8 → 71.2 | 12.6cm → 12.2cm |
| antebraço dentro do tronco | 12.68% | 0.22% | −98% | 4242.4 → 43.5 | 12.7cm → 12.8cm |
| mão dentro da coxa | 1.21% | 0.01% | −99% | 421.3 → 4.0 | 8.1cm → 7.6cm |
| cotovelo dentro do tronco | 0.81% | 0.14% | −83% | 305.6 → 12.0 | 12.8cm → 12.4cm |
| canela atravessa canela | 0.63% | 0.12% | −81% | 330.5 → 52.3 | 11.8cm → 11.7cm |
| pé atravessa a outra canela | 0.26% | 0.04% | −84% | 159.3 → 23.7 | 9.4cm → 9.6cm |
| canela atravessa a outra coxa | 0.19% | 0.10% | −49% | 105.9 → 48.4 | 12.7cm → 13.0cm |
| bola dentro do corpo | 0.03% | 0.02% | −41% | 4.6 → 2.6 | 13.4cm → 13.0cm |
| braço ou perna dentro de outro jogador | 0.02% | 0.02% | +5% | 9.4 → 9.6 | 12.4cm → 12.1cm |
| tronco dentro do tronco de outro | 0.01% | 0.01% | −6% | 3.5 → 3.6 | 25.4cm → 25.0cm |
| joelho dentro do tronco | 0.00% | 0.00% | −0% | 0.1 → 0.1 | 3.1cm → 2.9cm |
| mão dentro da cabeça | 0.00% | 0.00% | +100% | 0.1 → 0.1 | 3.0cm → 3.2cm |
| **GRAMADO** (corpos-quadro com algum item) | 9.48% | 1.02% | −89% |  |  |
| pé abaixo do gramado | 7.66% | 0.00% | −100% | 3479.7 → 0.0 | 38.9cm → 0.0cm |
| correndo no ar | 1.77% | 1.02% | −42% | 1156.3 → 677.4 | 90.2cm → 77.4cm |
| joelho abaixo do gramado | 0.14% | 0.00% | −100% | 10.3 → 0.0 | 7.1cm → 0.0cm |
| tronco ou cabeça abaixo do gramado | 0.05% | 0.00% | −100% | 4.0 → 0.0 | 9.6cm → 0.0cm |
| mão ou braço abaixo do gramado | 0.05% | 0.00% | −100% | 7.2 → 0.0 | 11.7cm → 0.0cm |
| **IRREGULAR** (corpos-quadro com algum item) | 1.54% | 0.18% | −88% |  |  |
| corpo gira num quadro só | 0.75% | 0.05% | −93% | 447.3 → 36.5 | 178.5° → 179.0° |
| tranco de junta | 0.42% | 0.10% | −77% | 276.9 → 57.1 | 179.8° → 179.8° |
| coluna dobrada demais | 0.16% | 0.00% | −100% | 34.0 → 0.0 | 86.2° → 0.0° |
| tornozelo torcido | 0.16% | 0.00% | −100% | 51.4 → 0.0 | 42.8° → 0.0° |
| joelho dobra para trás | 0.06% | 0.00% | −99% | 12.5 → 0.2 | 166.0° → 133.2° |
| corpo pula de lugar | 0.03% | 0.04% | +12% | 18.1 → 18.4 | 61.9m → 61.9m |
| pernas abertas demais | 0.00% | 0.00% | −80% | 1.6 → 0.3 | 170.5° → 171.5° |
| **CORPOS-QUADRO LIMPOS** (nenhum item) | 63.33% | 98.28% | +34.9 pp |  |  |

20 × 20 partidas · 755 × 755 min de corpo em cena

### Ambiente (rede e trave) — `src/partida3d/palcoSolido.ts`, chave `SEM_PALCO_SOLIDO=1`

| item | antes | depois | mudou |
|---|---|---|---|
| jogador atravessa a rede pelo lado | 3,2/partida · 9,2 s | 0,4/partida · 0,8 s | −88% |
| jogador atravessa a rede pelo fundo | 2,9/partida · 12,4 s | 1,1/partida · 1,9 s | −62% (−85% em tempo) |
| jogador dentro da trave | 0,9/partida · 1,2 s | 0,6/partida · 0,7 s | −39% |
| bola atravessa a rede / dentro do poste | 0,3 + 0,2/partida | igual | não mexido (é a trajetória da bola) |

Só o desenho do corpo é segurado; a partida (o 2D) não muda. O que sobra é o mergulho `defesaDir` que pede mais de
2,6 m de recuo — além disso não se arrasta o corpo.

### Guarda-corpos (régua antiga, X Bot, 40 partidas, tudo ligado × tudo desligado)

| medida | desligado | ligado |
|---|---|---|
| pé na bola com o 2D na bola (meta ≥ 90%) | 92,3% | 92,3% |
| pé patinando por apoio, P95 | 5,6 cm | 1,9 cm (melhorou) |
| pé de apoio no golpe ≤ 3 cm | 80,2% | 77,4% (**piorou 2,8 pontos**; vem das pernas separadas e do piso) |
| `atualizar()` por quadro, P95 | 2,35 ms | 2,50 ms (+0,15) |
| bola atravessa o goleiro (`regua:goleiro`) | 0 | 0 |

`tsc` limpo; `test:contatos`, `test:player-lab` (19), `test:uniforme` (6), `test:espetaculo` e `test:camera-3d` passam
(os dois últimos rodados pelo script direto: o `npm run` deles não roda no Windows).

### O que NÃO foi resolvido

- **Correndo no ar**: 1,77% → 1,02%, pior caso ainda 77 cm.
- **Bola dentro do goleiro**: 4,6 → 2,6 por partida (meta ≤ 1 não batida; `pega`, `pega2`).
- **Corpo pula de lugar**: 18 por partida, igual. É o corte do coreógrafo 2D nas bolas paradas (um jogador só).
- **Jogador dentro de outro jogador**: 13 por partida, igual. Depende do 2D, não da pose.
- **Mancha escura na barra da camisa** (P11): já existia; a experiência `?cos=1` não resolveu e está desligada.
- **Canela × coxa** no `lancamento` e `passe`: −49% só.
- As correções de pose usam o mesmo modelo de ossos da régua. Foto conferida só no pique e na corrida
  (`fotos-corrida-antes-depois.jpg`); rede e trave conferidas só pelos ossos. Nada testado em celular de verdade.

## 5. Ombro inflado no pique — resolvido (13/12)

**Causa** (duas, somadas), achada no quadro congelado da cena `atravessa` com `semEpic=1` (a locomoção que o site usa):
1. o pique do pack joga o cotovelo quase na horizontal para trás (braço a ~70° da vertical); a manga acompanha o braço
   e, vista de frente, vira um balão. A locomoção da Epic (só nesta máquina) vai a ~45° — por isso não aparecia ao vivo;
2. a clavícula chegava a 25° do repouso e leva junto a manga e o alto do peito da camisa.

Descartados no mesmo quadro: o shader do corpo (uniforms zerados = igual), a torção do braço e os pesos da malha.

**Correção** (`semAtravessar.ts`, chave `SEM_OMBRO=1`, só no corpo de atleta): `ombroNoLimite` — o braço que vai para
trás conta só 40% do que passa de 28°, até 44°, e não abre para o lado (fora dos golpes); `claviculaNoLimite` — com o
braço abaixo da horizontal a clavícula não passa de 6° (o que passa conta 25%); com o braço erguido fica livre.

**Conferido**: `fotos-ombro-antes-depois.jpg` (em cima antes, embaixo depois); passe de chapa igual. Bateria de 20
partidas contra a anterior: limpos 98,28% → 98,31%, mão na coxa 4,0 → 0,5 por partida, nada piorou; pé na bola 92,3%
e pé de apoio 77,4% iguais; `tsc` e os 4 testes passam. Não visto em goleiro nem em comemoração por foto.

## 6. Olho branco na piscada — resolvido (13/12)

**Causa**: nos rostos Genesis o `tom` do arquivo é o multiplicador da pele do JOHN, não uma cor. A pálpebra era
misturada com ele e saía clara e esverdeada — 100 ms a cada 2–6 s, em todo jogador Genesis.

**Correção** (`rostoDigital.ts`, só nos Genesis; o rosto real, que traz `pele`, não muda), em três partes:
1. a cor vem medida da foto de cada rosto (`corDaPalpebra`): a pele logo acima e logo abaixo de cada olho, sem os 30%
   mais escuros (sobrancelha, cílio, vinco) nem os 15% mais claros (branco do olho, reflexo). A primeira tentativa, um
   ponto só acima do olho, caía na borda da sobrancelha no 032 e no 044 e num reflexo em outros;
2. a pálpebra fechada é fosca: fica em cima do globo do olho, de frente pra luz, e o brilho a deixava clara e cinza;
3. ela vale 0,68 da pele medida (a pele em volta do olho já traz a sombra da foto; a pálpebra recebe luz de frente).
   Testado em 0,82 / 0,68 / 0,56 / 0,46 em 6 rostos do mais escuro ao mais claro; 0,56 já vira olheira nos claros.
   `?palpk=` no laboratório muda esse valor.

Sem a imagem (no Node da bateria), volta ao ponto acima do olho.

**Conferido**: os **39 rostos**, aberto / meio / fechado — `fotos-olhos-todos-1.jpg` e `-2.jpg`. Nenhum olho branco;
a pálpebra sai do tom de cada pele (050, o mais escuro, ao 026, o mais claro). O quadro da partida antes × depois:
`fotos-olho-antes-depois.jpg`. `tsc`, `test:player-lab` e `test:uniforme` passam.

**Limites**: a régua automática (pálpebra ÷ pele em volta) não serviu — entre a foto de olho aberto e a de fechado o corpo
respira e a diferença pega mais que a pálpebra; a conferência foi por foto. Com a luz de lado, a pálpebra do lado da luz
fica mais clara que a do outro lado (como a pele em volta). De perto ela ainda é lisa (o olho é pintura, sem relevo).

## 7. Segunda rodada de melhorias (13/12) — 20 partidas × 20 partidas, mesmos planos

Comparado com a rodada anterior (já com o ombro): **corpos limpos 98,31% → 98,50%**; da linha de base, 63,33% → 98,50%
(fantasma −99%, gramado −89%, irregular −89%). Cada correção tem chave pra desligar e comparar.

| o que | antes | depois | o que foi feito |
|---|---|---|---|
| perna chuta o ar no reposicionamento (pé a 80–94 cm, 1 quadro) | 3 por partida | **0** | `SEM_TRAVA_LONGE` — a trava do pé ficava no gramado de antes quando o 2D punha o jogador em outro lugar; o passo de ajuste esticava a perna até lá. Trava a mais de 1 m do pé é esquecida |
| canela atravessa a outra coxa | 50,9 | **17,1** (−66%) | `SEM_JOELHO_CONTORNA` — o IK que leva o pé à bola cruzava a perna de apoio (sem ele, 57 → 2 por partida). O joelho de quem bate gira em volta da linha quadril–tornozelo (até 40°, joelho até 80° da frente): o pé fica na bola |
| canela atravessa canela | 52,9 | **32,8** (−38%) | idem |
| bola dentro do goleiro | 2,8 | **1,6** (−43%) | `SEM_BOLA_NA_FRENTE` — a bola presa do 2D fica no centro do goleiro; agora o palco a desenha à frente do peito (pela frente do tronco, não da raiz) e as mãos vão lá. Só com o tronco de pé — deitado, o braço entrava na grama |
| cotovelo / antebraço dentro do tronco | 11,4 / 35,1 | 7,8 / 30,9 | efeito da bola na frente: as mãos não entram mais no peito pra pegar a bola |
| pior "correndo no ar" | 77 cm | 25 cm | efeito da trava longe |

Fotos: `fotos-bola-presa-antes-depois.jpg` (em cima, a bola some dentro dele) e `fotos-joelho-contorna-antes-depois.jpg`
(passe longo, 3 instantes antes do contato: o joelho abre como num passe de chapa).

**Guarda-corpos**: pé na bola com o 2D na bola 92,3% (igual); pé patinando P95 0,3 cm (bateria) e 1,8 cm (régua antiga);
pé de apoio no golpe 96,3% ≤ 3 cm; `atualizar()` P95 2,15 ms (JOHN) e 2,04 ms (X Bot) — medidos sozinhos;
`regua:goleiro` G1 = 0; `test:player-lab` (19), `test:uniforme` (6), `test:contatos`, `test:espetaculo`, `test:camera-3d`
passam; `tsc` limpo. Régua nova na bateria: "perna chuta no ar andando" (pé acima de 78 cm na locomoção).

**O que a investigação mostrou e NÃO virou código:**
- **"Correndo no ar" (~670 por partida)** é a fase de voo da própria passada: a animação de corrida pura, sem camada
  nenhuma, fica com o pé acima de 12 cm em 3% dos quadros, e 97% dos episódios duram 1 quadro. Não é defeito.
- **"Pé de apoio piorou 2,8 pontos" (régua antiga)** era conta: com o piso ligado a régua deixa de contar ~200 apoios
  curtos e limpos. Em número absoluto, os apoios ruins caem (197 → 174 em 40 partidas) e o pé desliza 20% menos no total.
- **Corpo pula de lugar (18 por partida)** é o 2D: o coreógrafo teleporta um jogador só (goleiros 6–9 m, outros até
  59 m) com o tempo normal, sem corte. O conserto é na coreografia (o jogador andar até o lugar) e muda a partida 2D.
- **Um tronco dentro do outro (3,6 por partida)**: afastar os corpos só no desenho foi testado e não mudou nada (cada
  aperto dura ~2 quadros e a correção chega um quadro depois); desfeito.
- **Sobra**: "joelho dobra para trás" 0,2 → 0,5 por partida (10 quadros em 20 partidas: `chutao` do goleiro e
  `lancamento`); "pé atravessa a outra canela" igual (24 por partida — o pé que bate passa rente ao de apoio no passe).

## 8. Corpo pula de lugar: o 2D anda em vez de teleportar (13–14/12)

`npx tsx scripts/sonda-pulos-2d.mts planos.json` toca as partidas como a bateria, só no 2D, e diz **qual linha** moveu
cada jogador que pulou (vigia as atribuições de `x/z`). O que ela achou nos 18 por partida:
- **a saída depois do gol** (`recomecar`): quem dá a saída aparecia no centro (5–15 m num quadro) **sem corte** — o único
  teleporte de verdade;
- **todo o resto caía no quadro de um corte do coreógrafo** (`cortar` / `cobradorNaBola` / `marcarCorte`): o palco escurece
  a tela, e o véu (`corteRef`, z 4) cobre também o 3D (camada z 1). A bateria não sabia do corte (só via "3 ou mais pulando")
  e contava esses como pulo. Os goleiros de 6–9 m eram o tiro de meta: o corte punha o goleiro na bola.

O que mudou (`TELEPORTE_ANTIGO=1` volta tudo, pra comparar):
- **saída**: durante a festa, quem vai dar a saída vai trotando pro centro (`comemorar`); se não chegou, corre até a bola
  e a 1ª posse espera (`saidaAte`, como no 2º tempo; com o diretor a ponte cobre e o quadro não espera);
- **cobrador que chega no prazo não entra pelo corte** (`cobradorNaBola`, pela `alcance`) — exceto quem está atrás da linha
  de fundo: andando de lá ele contorna a rede e o 3D (`palcoSolido`) o empurrava 2,5 m de lado num quadro;
- **tiro de meta**: a bola vai pra linha da pequena área a 2,5 m do goleiro e ele já sai andando enquanto ela sai; o prazo
  dele é o que falta de verdade até a cobrança; depois do chute pra fora no lance ele tem 1,6 s (era 0,4);
- **tiro de meta com a bola já na marca** (o lance já a pôs lá): o goleiro vai nela e cobra. Antes a bola saía DE NOVO
  pela linha de fundo, do pé dele.
- **bateria**: quem pula no quadro de um corte do 2D vai pra "pulos no corte do 2D, tela escura", fora da conta
  (`SEM_CORTE_2D=1` = como contava antes). `VER_PULO=1` lista cada pulo.

| bateria, 20 partidas, mesmos planos | antes | depois |
|---|---|---|
| corpo pula de lugar, contando como antes (`SEM_CORTE_2D=1`) | 18,4 | **12,0** |
| corpo pula de lugar SEM corte (teleporte à vista) | 2,5 (até 14,5 m) | **0,6** (até 2,6 m) |
| pulos escondidos pelo corte do 2D (por partida) | 34,7 | 30,4 |
| corpos limpos | 98,53% | 98,57% |
| sonda 2D: pulos de 1–2 jogadores (todos os 22, por partida) | 25,1 (6 sem corte) | 14,2 (0 sem corte) |

Régua da continuidade (90 partidas): `reinicio_com_corte` **49,1 → 39,7%**, `cortes_parada` 45,3 → 43,9, o resto igual
(fio da posse 19,1 → 18,9 m; `papel_pisca` 3,0 → 3,1, ruído). Com `MODO=relampago`: igual (47,2%). `test:espetaculo`,
`test:camera-3d` (as duas entradas) e `test:relogio` passam; `tsc` limpo.

**Sobra:** os cortes longos (cobrador de falta a 20–80 m, lateral a ~20 m, impedimento a ~30 m) continuam cortes — o
jogador aparece no lugar debaixo do véu. Fazê-los andar pediria mais tempo de reinício (o orçamento do diretor,
`PREPARO_DO_REINICIO`). Os 0,6 que restam à vista são o corpo atrás da linha de fundo empurrado pelo pano da rede no 3D.
