# Brain-game — o cérebro dos jogadores · plano para aprovação (08/12/2026)

Pedido do fundador (08/12), depois do teste da partida: saída de bola do goleiro entregando a bola ao adversário,
pouca pressão e pouco carrinho, condução fraca no 3D, padrões de jogo sem efeito, gols demais de muito longe, goleiro
que pula depois do gol e carrinho que vem depois da falta. Pediu uma revisão de todo o núcleo de inteligência, nota de
0 a 10, pesquisa de mercado e GitHub, e um plano completo — implementação inteira depois do sim, com 10 partidas
assistidas por mim antes do "PODE TESTAR".

Este documento tem: o diagnóstico com números (§1), as notas (§2), o que o mercado faz (§3), o plano em etapas (§4),
o que vai para o lixo (§5), as decisões que são suas (§6) e como eu fecho antes de te entregar (§7).

---

## 1. O diagnóstico — por que a partida parece "erro de IA"

### A causa-raiz em uma frase

O cérebro inteiro é **uma função de 1.340 linhas** (`_simular`, `server/smartfield/motor_posses.py:573–1914`) que pensa
num **tabuleiro de 3×3** (terços × corredores). Ninguém tem posição dentro do terço: o jogador "está no terço final" e
pronto. As posições em metros que o 2D e o 3D mostram são **desenhadas depois** (`_pontuar`, :401–448) e não entram em
nenhuma decisão. Toda escolha é um sorteio (softmax) sobre pesos escalares, e todo resultado é um único duelo de
atributo. Com isso, os sete problemas que você viu têm a mesma origem.

### Os sete problemas, medidos (200 partidas no motor + 30 planos no 2D/3D)

| # | O que você viu | O que acontece no código | Número medido | No futebol real |
|---|---|---|---|---|
| 1 | Goleiro passa direto pro adversário | O goleiro **não pode** passar pros zagueiros (o alvo exclui a própria célula, :884). O "passe curto" dele cai no terço do meio (≥ 38 m), e o lançamento mira **o terço de ataque** (`min(2, t+2)`, :1418, ~84 m). No 2D, a bola perdida voa até o pé do rival mais perto (`jogadaReal.ts:412`, :417 e `coreografo.ts:1580`) e o começo da posse é cortado (`cortarParaCaber`, `jogadaReal.ts:50`) | 25% das bolas do goleiro perdidas; 37% dos lançamentos; alvo mediano a 38 m, p90 a 83 m | goleiro: 47–52% de bolas longas (PL 2023–26); a curta raramente se perde |
| 2 | Quase não há roubada, carrinho, pressão | O defensor **não decide nada**: só "aparece" quando o atacante perde um duelo (`marcador_em`, :851, sorteado pela ocupação²). "Pressão" só muda onde o time fica. No 2D: no máximo 1 pressionador, só a 18 m, empurrado para 1,6 m da bola; no 3D, todo `desarme` vira **domínio de bola** (`mixamo3d.ts:1493`) — o carrinho só aparece em falta | DNA de pressão rouba **8,0** bolas altas por jogo, o neutro **8,8**, a retranca **13,8**; o portador está pressionado em **20%** do tempo; **82%** das recepções sem rival a 3 m | PPDA 8 (pressão alta), 11 (média), 15+ (bloco baixo); 15–18 desarmes, 8–11 interceptações por time |
| 3 | Os jogadores não "pensam" | Cada ação lê **um** atributo; 20 pontos de diferença valem **±6 pp** num duelo e nada na escolha. `cognitiveArchetype` **não chega** na partida; o arquétipo que chega (`classe`) é um bônus fixo de +0,15 a +0,5. Mentalidade só mexe em nervos e urgência. Bug: o sorteio usa `exp(max(0, w))` (:1331) — uma opção "proibida" (peso negativo) ainda é escolhida | — | FM: 0,25 s por decisão, atributos mudam quantas opções o jogador vê e quão bem escolhe |
| 4 | Condução fraca no 3D | Quem tem a bola troca a passada da Epic (corre/dispara) pelo clipe Mixamo "Dribble" de **2,94 m/s** tocado até 2,6× (`mixamo3d.ts:1727`); a bola fica **colada** a 0,8 m do corpo (`coreografo.ts:1625`), sem toque nenhum | condução a 8 m/s no 2D | toque a cada 1–2 passadas (curta), 2–4 (normal), 4–6 (arrancada) |
| 5 | Padrões de jogo sem efeito | Estilo/DNA são empurrões escalares: a mistura de ações muda poucos pontos (passes 66–80%, lançamentos 2–5%). Não existe "sair jogando", "direto no 9", "inverter e cruzar" | posse 58% × direto 45% × pressão 50% (pressão não pressiona) | eFootball/FM: o estilo decide **sequências** diferentes |
| 6 | Gols de muito longe | xG é uma tabela por célula, **sem distância nem ângulo** (:1026–1031); a condução é proibida no terço final (`t < 2`, :1264), então ninguém entra na área; `_pontuar` prende quem chega ao terço final a ~35 m do gol; chute do meio-campo liberado para finalização ≥ 78 (:1278). No cliente, `pontosQueAlcancam` (`encenacao.ts:600`) ainda pode afastar o chute | **71% dos chutes com o pé de > 25 m; 57% dos gols de > 25 m**; no 2D, 29 de 35 gols de fora da área | ~14% dos gols de fora da área (PL, 20 anos); < 5% de > 25 m |
| 7 | Goleiro pula depois do gol; carrinho depois da falta | Todo gesto começa **no quadro de contato** (`golpe()` sem `inicio`, `mixamo3d.ts:647`): o corpo chega depois do evento. O goleiro só reage quando a bola já andou (:1416), e há um atraso **proposital** de 0,32 s (`ATRASO_BATIDO`, :1557). A falta: apito, gesto e queda disparam em `passo*0,6`, esteja o faltoso onde estiver (`encenacao.ts:531`, `jogadaReal.ts:455`) | a régua do goleiro mede se a bola atravessa o corpo (0%), **não mede a hora** | o contato acontece **na hora** do evento; o goleiro começa a se mexer ≥ 0,3 s antes |

---

## 2. As notas (0–10) — o quanto cada parte pesa hoje

| Parte | Nota hoje | Meta | Por quê |
|---|---|---|---|
| Saída de bola do goleiro (motor) | **2** | 9 | sem zagueiro, sem lateral, lançamento ao ataque |
| Saída de bola (tela) | 3 | 9 | bola perdida voa ao rival; começo da posse cortado |
| Pressão, desarme, carrinho (motor) | **2** | 9 | defensor não decide; pressão não aumenta roubada |
| Pressão, desarme, carrinho (tela) | 3 | 9 | 1 pressionador; desarme vira domínio no 3D |
| Uso dos atributos | 5 | 9 | um atributo por ação; ±6 pp e só no resultado |
| Arquétipos e mentalidade | 3 | 9 | dois sistemas, um não chega na partida |
| Estilos e padrões de jogo | 3 | 9 | empurrões escalares, sem sequência |
| Seleção de chute / xG | **2** | 9 | sem distância; 71% dos chutes de longe |
| Noção de espaço | 3 | 9 | 9 células; metros desenhados depois |
| Tempo de reação (2D/3D) | 3 | 9 | contato depois do evento, por construção |
| Condução e drible (3D) | 3 | 9 | clipe errado acelerado, bola colada |
| **"Parece inteligente" (geral)** | **4** | **9** | — |

O que está **bom** e fica: a custódia (uma verdade só, o placar do servidor), o diretor e o relógio, o corpo do
goleiro (a bola não atravessa: 0%), a régua da partida (9,3 em continuidade), a bancada de metas, as Etapas 0–8.

---

## 3. O que o mercado e o GitHub fazem (o que vamos copiar como ideia, não como código)

- **Football Manager:** cada jogador decide a cada 0,25 s, pontuando as opções em volta com os atributos e a tática.
  Visão e Decisão mudam **quantas** opções ele vê e **quão bem** escolhe; defensores fecham **linha de passe** em vez
  de correr atrás da bola, passam a marcação ao companheiro, a linha sobe e desce junta.
  ([FM21 match AI](https://www.footballmanager.com/news/match-engine-ai-fm21))
- **EA FC (FC IQ):** papel + foco por jogador (31 papéis); defensor batido recua para o centro; na área marca a zona do
  passe para trás; "conter" fecha o ângulo sem dar o bote. ([FC 25 deep dive](https://www.ea.com/games/ea-sports-fc/fc-25/news/pitch-notes-fc-25-gameplay-deep-dive))
- **eFootball:** o estilo de time (posse, contra-ataque rápido, bola longa, pelos lados) muda o que os 10 companheiros
  fazem **no instante** da recuperação — é isso que faz o estilo aparecer.
- **HELIOS / RoboCup 2D** ([helios-base](https://github.com/helios-base/helios-base), `src/player/planner/`): o
  portador busca uma **cadeia de até 4 ações** (passe, drible, cruzamento, chute) e escolhe a que termina no lugar mais
  perigoso — avaliador `x + max(0, 40 − distância ao gol) + bônus de chute`. É a peça que falta para o jogador
  "construir" a chance em vez de chutar de longe.
- **open-football** ([Rust](https://github.com/ZOXEXIVO/open-football)): estados por função (zagueiro: segurar linha,
  cobrir, marcar, interceptar; meia: criar espaço, inverter; atacante: atacar as costas, finalizar) — dá ao 2D estados
  legíveis para quem está sem a bola.
- **Modelos de análise usados como IA:** *pitch control* (Spearman: reação 0,7 s, 5 m/s) para saber que passe "está
  aberto"; **xT** (Karun Singh, grade 12×8) para dar valor a cada passe/condução; **xG por distância e ângulo**
  (pênalti 0,76; área pequena 0,30–0,45; marca do pênalti 0,15–0,20; meia-lua 0,04–0,06; > 25 m 0,02–0,03).
- **Números reais para calibrar:** PPDA 8/11/15; contrapressão nos 5–6 s depois de perder; passe curto 88–92%,
  médio 80–85%, longo 50–60%; ~14% dos gols de fora da área; goleiro com 47–52% de bolas longas.
- **Sincronia de animação:** decide-se o resultado primeiro e encaixa-se o clipe: começa em `t_evento − contato`,
  dobra a trajetória da raiz até a mão/pé chegar no ponto (0,8–1,25×) e termina com IK. Se não cabe, troca de clipe.
- **Condução:** a bola é simulada, não colada: um **toque** no quadro em que o pé pisa, empurrando-a 0,5–1,5 m (curta),
  2–4 m (normal) ou 5–10 m (arrancada), conforme a pressão.
- **GASP** (o Game Animation Sample que já temos): não tem bola, mas tem exatamente o corpo do drible — corrida com
  curva (`Run_Loop_F_L_20/F_R_20`), cortes de 45°/90° com o pé de apoio certo, pivôs de 135°/180° (corpo do "puxa e
  volta"), arranque, freada, transição corrida→sprint. Inventário: 2.345 clipes; 58 já exportados, 23 no `epic.glb`.

---

## 4. O plano — 11 etapas, na ordem

Regra de todas: **cada etapa tem régua com meta numérica**; só avanço com a régua verde e a bancada dentro das metas.
Onde a régua não existe, ela nasce primeiro.

### Etapa B0 — Réguas que medem o que você viu · base de tudo

Novas medidas na bancada (`server/smartfield/bancada.py`) e uma régua nova, `npm run regua:cerebro`:

| Medida | Hoje | Meta |
|---|---|---|
| gols de dentro da área | 29% (motor) / 6 de 35 (tela) | 82–90% |
| gols de > 25 m | 46% (com cabeçadas) / 57% (só pé) | < 5% |
| chutes de dentro da área | 26% | 55–65% |
| bola do goleiro perdida nos 2 primeiros toques | 25% | ≤ 12% |
| bolas longas do goleiro | 24% | 35–55% (sobe no estilo direto) |
| lançamento do goleiro retido (com 2ª bola) | 63% | 40–55% |
| PPDA por estilo (pressão / médio / retranca) | sem diferença | ~8 / ~11 / ~15 |
| roubadas no terço de ataque: pressão > neutro > retranca | ao contrário | nessa ordem, pressão ≥ 1,5× neutro |
| desarmes / interceptações por time | não medido | 15–18 / 8–11 |
| passe certo: curto / médio / longo | 88% / — / 65% | 88–92 / 80–85 / 50–60 |
| portador pressionado (tela) | 20% | ≥ 40% |
| recepções sem rival a 3 m (tela) | 82% | ≤ 60% |
| **atraso do contato** (goleiro, carrinho, falta, desarme): hora do contato − hora do evento | não medido | \|Δt\| ≤ 0,08 s em 95% |
| condução 3D: passada sem patinar, toque no pé que pisa | não medido | ≥ 95% dos toques no quadro de apoio |

Também conserto as réguas que hoje quebram no Windows (`python3` → variável de interpretador; `PYTHONIOENCODING`).

### Etapa B1 — O campo com profundidade (o fim do 3×3 cego)

- O motor passa a carregar a **posição contínua** da bola e do portador (profundidade e largura em metros) dentro do
  laço de decisão, e não mais depois. Os 3 terços × 3 corredores ficam como camada tática (ocupação, formação), mas o
  terço final se divide em **entrada (35–25 m), zona 14 / meia-lua (25–16,5 m), área e pequena área**.
- Cada jogador do time tem uma posição de referência pela formação, pela fase (Etapa 2 do roteiro antigo) e pelo
  estilo — o motor sabe **quem está perto de quem**.
- `_pontuar` deixa de inventar a posição: só registra a que o motor decidiu. Acaba o "prende a 35 m do gol".
- Condução e passe **dentro do terço final** passam a existir (hoje proibidos).

### Etapa B2 — O valor da bola: xT e xG de verdade

- **xT** numa grade 12×8 (valor de ter a bola em cada lugar), calibrado pelo próprio motor e conferido com a forma
  pública do xT. Toda opção de passe/condução vale `P(dar certo) × ganho de xT − P(perder) × perigo do contra`.
- **xG** pela distância e pelo ângulo do ponto do chute, cabeça × pé, pé fraco, pressão em volta, posição do goleiro.
  Substitui a tabela por célula (`chutar`, :1026).
- **Chutar é uma decisão**: o jogador compara o xG do chute com o valor da melhor continuação. Chute de fora só quando
  a melhor continuação é pior **ou** o jogador tem o perfil (finalização alta + skill de chute de longe), e mesmo assim
  com o xG real (0,02–0,05). Acaba o chute do meio-campo por atributo ≥ 78.

### Etapa B3 — O cérebro do jogador (decisão por utilidade, com atributos que pensam)

Para quem tem a bola, um **gerador de opções** com valor de cada uma:

- passe curto de apoio, passe para o lado, passe para o lateral, **inversão**, **enfiada nas costas**, cruzamento
  (alto/rasteiro/para trás), lançamento, condução para o espaço, drible, proteger/esperar, chute.
- Busca curta à la HELIOS: avalia **até 2 ações à frente** (passe → passe, passe → chute, condução → cruzamento) e
  escolhe a cadeia que termina no lugar mais perigoso. Profundidade 2, poucas dezenas de avaliações por ação (o tempo
  da partida completa continua na casa dos ~50 ms; meta < 80 ms p95).

Os atributos passam a mudar a **escolha**, não só o resultado:

| Atributo | O que decide |
|---|---|
| tático (visão) | quantas opções o jogador enxerga (as longas e as inversões só para quem vê) |
| mentalidade (decisão) | quão bem escolhe: temperatura do sorteio por jogador (frio escolhe a melhor; ruim erra mais) |
| confiança (compostura) | quanto a pressão em volta piora a execução e a escolha |
| passe | alcance e precisão do passe (perda cresce com a distância e a pressão — curva real) |
| drible / velocidade | quando o 1×1 vale a pena; quanto espaço a condução ganha |
| finalização | qualidade do chute (não mais licença para chutar de longe) |
| marcação / físico / velocidade | o defensor: quem chega, quem ganha o bote, quem fecha a linha |

- **Bug do sorteio** consertado: peso negativo vira chance quase nula (`exp(w/T)`).
- **Arquétipos — um sistema só.** O `classe` (que chega na partida) vira **regras com contexto**: regista inverte e
  lança só de trás e com espaço; pivô é o alvo do lançamento; velocista recebe nas costas; ponta driblador encara o
  1×1 aberto no terço final; volante protege e fecha linha; zagueiro construtor sai jogando. O `cognitiveArchetype`
  (hoje morto para a partida) é **mapeado** para o `classe` e para de ser um segundo sistema.
- **Mentalidade** passa a ser apetite de risco (enfiada × apoio), além dos nervos que já existem.

### Etapa B4 — Saída de bola e padrões de jogo que se veem

- **Saída do goleiro** como função própria, escolhida pelo estilo, pela pressão do adversário na saída e pelo passe
  do goleiro:
  - **curta 3+1**: zagueiros abrem nas pontas da área, volante desce entre eles, laterais sobem;
  - **terceiro homem**: goleiro → zagueiro → volante → lateral/meia de frente;
  - **atrai e inverte**: chama a pressão de um lado e vira pelo zagueiro/goleiro;
  - **longa no pivô**: lançamento ao terço do meio, duelo aéreo (cabeceio/físico) e **segunda bola** disputada num
    raio de 10–15 m — perder deixa de ser um roubo limpo a 84 m.
- **Estilos como sequências** (o mesmo gerador de opções, com pesos e gatilhos diferentes):

| Estilo | O que passa a acontecer na tela |
|---|---|
| Posse | sai curto, circula, inverte, entra com tabela; paciência (espera a linha abrir) |
| Direto | goleiro/zagueiro lançam no 9, meias atacam a segunda bola |
| Contra-ataque | depois de roubar: até 3 ações verticais em ≤ 10 s, velocistas nas costas |
| Pelos lados | lateral passa por fora, cruzamento e passe para trás da linha de fundo |
| Pressão | linha alta, gatilhos de pressão, contrapressão de 5 s |
| Retranca | bloco baixo, linhas juntas, saída em contra-ataque |

- Os comandos ao vivo (estilo, gritos, ordens) passam a mexer nesses gatilhos — a "prova de causa" continua valendo.

### Etapa B5 — A defesa que pensa: pressão, desarme, carrinho

- **Defensor escolhido por posição e atributo** (quem está mais perto e chega primeiro), não por sorteio de ocupação.
- **Modelo de pressão**: antes de cada ação, o time sem a bola decide se pressiona, pela intensidade do estilo
  (calibrada no PPDA), pelos **gatilhos** (passe para trás, domínio ruim, receptor de costas, bola na lateral, bola
  quicando) e pelo fôlego/velocidade/marcação de quem pressiona. A pressão pode: roubar (desarme em pé), forçar o erro
  (passe pior) ou cometer falta.
- **Contrapressão**: nos 5 s depois de perder, o time de estilo pressão ataca a bola.
- **Desarme × carrinho × interceptação**: o bote vira uma escolha do defensor — em pé (perto, de frente), carrinho
  (atrasado, de lado, último recurso), interceptação (linha de passe fechada). A falta depende do **tempo do bote**
  (atrasado = falta) e da marcação, não só do fair play.
- A condução passa a enfrentar marcação (hoje é velocidade × velocidade).

### Etapa B6 — O servidor entrega o que a tela precisa

Cada ação do plano passa a levar: quem interceptou/roubou e como (desarme em pé, carrinho, interceptação), o ponto real
do chute, o pressionador, e a hora do contato. O cliente para de inventar (fim do `maisPerto` na bola perdida). O
formato continua compatível com o `placar.ts` e com a custódia.

### Etapa B7 — 2D: a pressão e a saída de bola que se veem

- Pressionadores pelo motor (1–3 conforme o estilo e o gatilho), fechando o receptor **quando o passe chega**; linha de
  defesa que sobe e desce junta; marcação de linha de passe (FM).
- Desarme e falta com **aproximação até o contato**: o defensor corre a tempo, o apito e a troca de posse só quando os
  corpos se encontram (≤ 1,5 m).
- O começo da posse **nunca é cortado**: tiro de meta, lateral e falta sempre mostram a primeira ação; ponte de no
  máximo ~30 m (acima disso o tempo é comprimido, não pulado).
- Chute: o ponto do servidor é sagrado; correção máxima de 3–4 m (hoje sem teto).
- Goleiro do 2D com estirada (hoje só anda 15%).

### Etapa B8 — 3D: contato na hora (a regra universal)

- **Todo gesto de contato** (defesa do goleiro, carrinho, desarme, chute, cabeceio, falta) começa em
  `hora_do_evento − contato_do_clipe`, com a raiz dobrada até a mão/pé chegar no ponto (0,8–1,25×); fora disso, troca
  de clipe. Os eventos passam a ser **agendados antes** (como as miras), não detectados depois.
- **Goleiro**: o mergulho nasce do chute agendado, não da bola já andando; sai o `ATRASO_BATIDO`. "Batido" passa a
  ser **espaço** (salta para o lado certo e não alcança, ou para o lado errado), não atraso.
- **Desarme de verdade**: acaba a troca `desarme → domínio`; desarme em pé, carrinho (dois clipes + o `soccer tackle
  (3)` que está no disco e não é usado) e a reação de quem perde (`ragdoll_tackle_run` do GASP, já exportado).
- A régua mede o Δt de cada contato (meta da B0).

### Etapa B9 — Condução e drible no 3D (GASP)

- Exportar do GASP (pela Unreal sem janela, como já fazemos; vai para o `epic.glb`, fora do git):
  `Run_Loop_F_L_20/F_R_20`, `Run_Turn_L/R_045` e `_090` com os dois pés, `Run_Pivot_F_B` (dois pés), `Run_Pivot_LL_RL/RR_LR`,
  `Run_Start_F/FL/FR`, `Run_Reface_Start_090/180`, `Transition_Run_to_Sprint`, `Sprint_Turn_090`, `Sprint_Stop_F`.
- **Condução com a passada da Epic** (5–7 m/s), não mais o "Dribble" da Mixamo acelerado; o clipe Mixamo só abaixo de
  ~3,5 m/s, de cabeça baixa.
- **A bola com toques**: um toque no quadro em que o pé pisa — curta (1–2 passadas, 0,5–1,5 m), normal (2–4, 2–4 m),
  arrancada (4–6, 5–10 m) — escolhida pela pressão em volta. Entre os toques a bola rola sozinha. O 2D emite o toque
  como evento, e o 3D toca o pé nele.
- **Drible**: o corte é o clipe de virada com o pé de apoio oposto ao lado do corte, toque no quadro de apoio; o "puxa
  e volta" é o pivô de 180° com toque de sola (`stall soccerball`, que está no disco); a finta é o pivô lateral.
- Velocidade de condução do 2D cai de 8 para ~6 m/s (a do futebol), com arrancada só na condução longa.

### Etapa B10 — Limpeza (ver §5)

### Etapa B11 — Calibração final, bancada e as 10 partidas assistidas (ver §7)

---

## 5. O que vai para o lixo

| O quê | Onde | Por quê |
|---|---|---|
| Motor antigo por minuto (`simulate_minutos`) e tudo que só ele usa: `montar_cadeia`, `anexar_cadeias`, `xg_model.xg_from_context`, `pick_zone/actor/channel` | `match_simulator.py` (~750 linhas), `cadeia_lances.py` (menos `nomear_skills`) | só existe como fallback; mantém uma segunda calibração viva |
| O caminho de **uma posse por minuto** (`minuto: "posse"`), `CAL` × `CAL_MINUTO`, `_duelo` × `_duelo_com` | `motor_posses.py` | duas calibrações para um motor só |
| Linhas que não fazem nada | `motor_posses.py` 1236–1237, 1533–1534, 1809–1810, 1823–1824 | — |
| Jogo de enchimento para planos sem jogadas | `jogoAmbiente.ts` (`aplicarPosse`, `decidirToque`, `roubada`, `impedimento`, ramos antigos de `lateral`/`tiroDeMeta`), `coreografo.toqueAmbiente` | só servia o motor antigo |
| Duplicatas | `jogadaReal.tocarPara` × `coreografo.passar`; `jogoAmbiente.impedimento` × `jogadaReal.impedimentoMarcado` | uma de cada |
| Chaves de régua já decididas | `semMergulhoNaHora`, `semChegaNoGoleiro`, `SEM_POUSO`, `SEM_TROCA`, `SEM_PONTO_ALCANCE`, `SEM_COMPROMISSO`, `SEM_ZONA`, `SEM_GIROS_EPIC`, `SEM_GASP*` | as que nenhuma régua compara mais |
| `cognitiveArchetype` como sistema separado | `src/engine`, `GameSpirit.ts`, `playerNarrativeProfile.ts` | mapeado para o `classe` (§4 B3) |
| ⚑ O cérebro TS antigo do modo auto | `runMatchMinute` + `GameSpirit` + `behaviorAI` + `smartfield/decision.ts` + `playerDecision/*` + afins | **decisão sua** (§6): hoje só sobra para fadiga, cartões e lesões do ausente |
| `src/agents/*` | usado só no painel admin | fica (não é partida) |

---

## 6. Decisões que são suas

1. **⚑A — Trocar o 3×3 cego pela posição contínua (B1).** É a mudança que destrava tudo, mas mexe no equilíbrio do
   motor: placar, curva do só placar, custódia e as réguas das Etapas 0–8 são **recalibrados** (as metas da bancada não
   mudam). **Recomendo sim.**
2. **⚑B — O cérebro TS antigo do modo auto.** Ele já não decide placar (o só placar decide desde ontem). Opções:
   (a) manter só para fadiga/cartões/lesões do ausente; (b) apagar e tirar fadiga/cartões/lesões da partida
   instantânea do servidor — mais limpo, mas o aparelho passa a precisar do servidor para o ausente.
   **Recomendo (a) neste ciclo** e (b) quando a Liga Global usar a instantânea.
3. **⚑C — Exportar mais clipes do GASP (B9).** Roda a Unreal sem janela neste PC e regrava o `epic.glb` (fora do git,
   como hoje). Nada novo vai para o repositório público. **Recomendo sim.**

---

## 7. Como eu fecho antes do "PODE TESTAR"

1. Cada etapa: régua verde + bateria inteira (motor, cadeia, plano salvo, prova de causa, custódia, uma verdade,
   quick-engaged, só placar, régua da partida, régua do goleiro, corpo 3D, sem bola, régua do cérebro).
2. **10 partidas assistidas completas no painel**, da abertura ao apito final, variando: 5 sementes × 2 modos
   (Relâmpago e Estendido), estilos diferentes (posse × direto, pressão × retranca, contra-ataque × pelos lados), uma
   com comando ao vivo, uma com força desigual. Em cada uma eu anoto numa ficha:
   saída do goleiro (quantas perdidas e por quê), pressões e roubadas vistas, carrinhos e se chegaram na hora, defesas
   do goleiro na hora, origem de cada gol, condução e dribles no 3D, qualquer coisa que pareça "erro de IA".
3. Cada defeito da ficha vira correção **antes** da próxima partida; a partida que teve defeito é repetida.
4. Nota final de cada parte da tabela do §2 e da partida; só entrego com **todas ≥ 9**, com a ficha das 10 partidas
   num relatório (`docs/match-engine/BRAIN-GAME.md`).
5. Nada é commitado sem você pedir; tudo fica nesta branch para o PR.

**Tamanho:** é o maior bloco desde a Etapa 3 do roteiro — B1–B5 no motor são o miolo; B7–B9 na tela; B0 e B11 são a
régua e a prova. Implemento tudo, sem deixar sugestão pendente, e só volto com o "PODE TESTAR".
