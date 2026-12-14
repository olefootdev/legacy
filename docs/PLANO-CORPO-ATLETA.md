# PLANO DO CORPO — atleta mais realista (corpo, uniforme, chuteira)

12/12/2026. Base: corpo JOHN (o padrão). Piloto: Diego Lugano (900). Depois, todos os Genesis.
Método: implementar → testar → comparar com foto → nota → só então avançar.

## 0. Situação (12/12/2026): construído e APROVADO pelo fundador, só nesta máquina

Ver: `/dev/corpo` (antes × depois ao vivo) e `/dev/partida-inteira?escalar=900:home-2&seguir=home-2&visao=cabine&seed=lugano1&foco=corpo`
(teclas 1–5: rosto, corpo, joelho, chuteira, braço; C solta a câmera). `?corpo=0` em qualquer endereço volta ao corpo antigo.
Tudo é feito na hora, por cima do JOHN (`src/partida3d/corpoAtleta.ts`): nenhuma arte nova a publicar.

| Etapa | Nota | Pronto | Ficou de fora |
|---|---|---|---|
| 0 Régua e defeitos | 9 | câmeras de corpo, meião do avesso, furo da camisa, símbolo de terceiro | — |
| 1 Pernas e braços | 8,5 | joelho e coxa em volume, pele sem músculo pintado, veia, pelo, poro | relevo é calculado, não esculpido; mão só ganhou pele |
| 2 Silhueta | 8 | costas em V, cintura, 5 portes medidos (braço 29–35 cm, coxa 50–57), variação por jogador | pescoço por rosto; envergadura |
| 3 Movimento | 8 | joelho e cotovelo dobrados, músculo que enche, balanço no impacto, respiração | correção própria de ombro e quadril |
| 4 Uniforme | 8 | bainha com espessura, dobra pela pose, balanço da barra, caneleira, manga térmica, esparadrapo | meião baixo, camisa para dentro, manga longa |
| 5 Chuteira | 8,5 | marca Olefoot, 3 modelos, cores por atleta, grama e barro | cano alto; dobra do pé |
| 6 Pele viva | 8,5 | suor pelo fôlego e minuto, pano molhado, barro de queda, rubor | tatuagem e cicatriz (só com desenho autorizado) |
| 7 Luz e contato | 7,5 | sombra da roupa na pele, conferido na luz da partida | sombra de contato do pé é a que já existia |
| 8 Elenco | 8,5 | 40 jogadores conferidos um a um, malha de longe, partida até os 87 min sem erro, tela de celular | aparelho de verdade; publicação |

Custo (Intel Iris Xe): 59,5 fps antes e depois na câmera da partida, mesmo número de triângulos. De perto o atleta leva
~9 mil triângulos a mais (a trava era 4 mil): a malha cheia só aparece acima de ~200 px de altura, com 57 fps.

## 1. Ponto de partida (medido na partida)

| Peça | Triângulos | Relevo em textura | O que se vê |
|---|---|---|---|
| Cabeça | 4.125 | não (detalhe por shader) | já refeita |
| Braço (cada) | ~3.130 | não | músculo e veia só pintados |
| Perna (cada, do meio da coxa ao joelho) | **493** | não | joelho quadrado, músculo pintado |
| Meião (cada) | 503 | calculado | trama embaralha no tornozelo |
| Calção | 787 | calculado | boca larga ("sino"), forro cinza aparece |
| Camisa | 2.471 | calculado | reta no tronco, dobras fixas, furinho na barra da frente |
| Chuteira (cada) | 2.547 | não | boa forma; símbolo que não é nosso |

**Custo hoje** (notebook com Intel Iris Xe, câmera no Lugano, qualidade alta): ~448 mil triângulos por quadro, 216 chamadas
de desenho, **54 fps**. Abaixo de 50 o jogo baixa a qualidade sozinho. A folga é pequena: preferir relevo em textura a malha,
e detalhe só em quem está perto.

## 2. A régua: medidas de profissionais

Série A italiana, 184 jogadores (Petri e col., 2024, PMC10975034). Valores: percentil 50 por posição.

| | Goleiro | Defensor | Meia | Atacante | JOHN hoje (malha de 1,79 m) |
|---|---|---|---|---|---|
| Altura (cm) | 193 | 186 | 179 | 185,5 | 179 |
| Braço contraído (cm) | 33,2 | 31,7 | 32,6 | 33,0 | escondido pela manga |
| Cintura (cm) | 79 | 77 | 77 | 79 | 87 por cima da camisa |
| Quadril (cm) | 93 | 94 | 93 | 95,6 | 100 por cima do calção |
| Coxa (cm) | 55 | 54 | 56 | 56,5 | 47 logo acima do joelho (o resto não existe na malha) |
| Panturrilha (cm) | 37 | 38 | 38 | 38 | 37 por cima do meião |

Gordura média: 13,5%. **Conclusão:** a panturrilha do JOHN já tem tamanho de profissional. O que falta é **definição**,
não inchar o corpo. Jogador de futebol é seco, com coxa forte e cintura fina; não é fisiculturista.

## 3. Etapas

Ordem = ganho visível ÷ custo. Cada etapa fecha com nota e com a medida de fps.

### Etapa 0 — Régua e defeitos (pequena)
- 0.1 Câmeras fixas de corpo no laboratório (frente, costas, lado, perna, braço, chuteira) e folha foto × jogo.
- 0.2 Régua de medidas por peça e de fps, antes × depois.
- 0.3 Consertar: furinho da camisa, forro cinza do calção, trama do tornozelo.
- 0.4 Trocar o símbolo da chuteira pelo do Olefoot.

### Etapa 1 — Pernas e braços de verdade (grande, maior ganho)
- 1.1 Malha nova da perna: ~2.000 triângulos no corpo de perto, com joelho (patela), vasto e posterior da coxa.
- 1.2 Relevo em textura (normal): músculo, tendão, veia do antebraço e poro. Esculpido no Blender, por cima do JOHN.
- 1.3 Tirar da pintura a sombra de músculo que hoje faz o papel do relevo (senão dobra).
- 1.4 Oclusão gravada: atrás do joelho, axila, dentro da manga e da boca do calção.
- 1.5 Pelo fino em braço e perna, variação de cor (joelho e cotovelo mais avermelhados, marca de sol da manga e do calção).
- 1.6 Mão: nó dos dedos, unha, tendão.

### Etapa 2 — Silhueta atlética (média)
- 2.1 Novo campo de porte: V das costas, trapézio, peito, cintura, glúteo, coxa e panturrilha, cada um com seu controle.
- 2.2 Cinco portes calibrados pela tabela acima, por posição (zagueiro, lateral, meia, atacante, goleiro).
- 2.3 Variação pequena por jogador, para não haver dois corpos iguais; altura e envergadura coerentes.
- 2.4 Pescoço proporcional ao rosto de cada um.
- 2.5 Mesma silhueta no boneco simples: de longe é ela que se vê.

### Etapa 3 — O corpo em movimento (média)
- 3.1 Músculo que contrai: coxa, panturrilha, bíceps e ombro mudam de volume e relevo pelo ângulo da junta.
- 3.2 Correção de joelho, cotovelo, ombro e quadril dobrados (hoje a malha murcha na dobra).
- 3.3 Balanço leve de coxa e panturrilha no impacto do pé (poucos milímetros).
- 3.4 A respiração que já existe passa a mexer também o pano do peito.

### Etapa 4 — Uniforme que veste o corpo (grande)
- 4.1 Caimento: justo no ombro e no peito, solto na cintura; manga no bíceps; calção sem "sino".
- 4.2 Dobras que mudam com o movimento: puxa no ombro quando o braço sobe, amassa na cintura quando gira, estica na coxa na
  passada. Dois mapas de dobra (esticado e comprimido) misturados pelo ângulo das juntas.
- 4.3 Barra da camisa e boca do calção balançam com a corrida (mola simples, sem simulação completa de tecido).
- 4.4 Espessura na gola, no punho e nas barras; costura e número com relevo de estampa.
- 4.5 Variação por atleta: camisa para dentro ou fora, meião alto ou baixo, manga longa, segunda pele, faixa de capitão.
- 4.6 Caneleira marcando o meião.

### Etapa 5 — Chuteira (pequena)
- 5.1 Relevo de couro ou malha, costura, cadarço e trava.
- 5.2 Três modelos Olefoot (clássica, velocidade, cano alto) e cores por atleta.
- 5.3 Dobra no peito do pé ao correr e marca de grama na sola.

### Etapa 6 — Pele viva e desgaste (média)
- 6.1 Luz que atravessa a pele (borda da sombra levemente avermelhada), igual em rosto, braço e perna.
- 6.2 Suor pelo fôlego que o jogo já calcula: brilho na pele, pano escurecido no peito, nas costas e na axila.
- 6.3 Sujeira: grama e terra no joelho, no calção e no meião depois de carrinho ou queda; mais forte na chuva.
- 6.4 Rubor de esforço no fim do jogo.
- 6.5 Tatuagem, bandagem, munhequeira, cicatriz (só desenho nosso ou autorizado).

### Etapa 7 — Luz e contato (pequena)
- 7.1 Sombra de contato do pé na grama.
- 7.2 Sombra da camisa no calção e do calção na coxa.
- 7.3 Conferir a pele na luz da partida, não só no laboratório (lição do Lugano).

### Etapa 8 — Elenco inteiro e entrega
- 8.1 Todos os Genesis, um a um, em folha de contato; nenhum fora do padrão JOHN.
- 8.2 Três níveis de detalhe: close, partida de perto, longe.
- 8.3 Teste em celular e numa partida inteira.
- 8.4 Publicação pelo repositório privado de arte (o JOHN não vai para o repositório público).

## 4. Limites de custo (travas)

- No mesmo notebook e na mesma câmera: **nunca abaixo de 50 fps**.
- Malha extra: até +4 mil triângulos por atleta de perto; nada a mais no de longe.
- Textura nova compartilhada pelo elenco (uma perna, um braço), não uma por jogador.
- No celular: relevo sim; pelo, balanço e dobra dinâmica só se o teste deixar.

## 5. O que fica fora

- Simulação completa de tecido e músculo: pesada demais para 22 atletas no navegador.
- Corpo novo comprado ou gerado do zero: o JOHN fica.
- Colocar escaneamento de terceiros no jogo. Os encontrados são pagos, com licença por projeto, e não são necessários agora.

## 6. Ordem recomendada

0 → 1 → 2 → **revisão com nota** → 4 → 3 → 5 → 6 → 7 → 8.
Se for para escolher só três: **1, 2 e 4**.

## 7. O que preciso do fundador

1. Fotos do Lugano de corpo inteiro (frente, lado, costas) e uma de perna e braço de perto. Sem elas, uso a tabela.
2. O símbolo que entra na chuteira.
3. Aprovar a nota ao fim das etapas 1 e 2, antes de passar para o elenco.

## Fontes

- Medidas: https://pmc.ncbi.nlm.nih.gov/articles/PMC10975034/
- Dobras por dois mapas (esticado/comprimido): https://graphics.unizar.es/papers/JimenezWrinkles_low.pdf (feito para rosto; aqui é adaptação para pano)
- Corpo e tecido em jogo grande: https://ea.com/games/ea-sports-fc/fc-24/gameplay
- Queixa de jogador sobre perna sem músculo: https://forums.ea.com/discussions/fc-27-general-discussion-en/fc27/13589180
- Luz na pele em three.js: https://threejs.org/docs/pages/module-SubsurfaceScatteringShader.html
