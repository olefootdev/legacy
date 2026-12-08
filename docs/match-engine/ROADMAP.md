# Roadmap do match engine — plano final e plano de implementação (06/12/2026)

Junta três coisas:
- o prompt do fundador (`OLEFOOT_MATCH_ENGINE_PROMPT.md`);
- a minha análise (`docs/ANALISE-CONTINUIDADE-E-3D.md`);
- o diagnóstico com os dados (`DIAGNOSTICO.md`).

**Regra: não refatorar.** Cada etapa evolui o que existe, atrás de uma chave que, desligada, reproduz o motor de hoje
**byte a byte** (a lição do OFM: botão neutro = motor antigo). A chave só vira padrão quando a régua mostrar o ganho.

---

## 1. O plano final em uma página

**A decisão de filosofia (seção 3 do prompt):** o OLEFOOT já é "FM": simula tudo no servidor e mostra no celular.
Falta a outra metade: **simular o minuto inteiro e mostrar pouco**. Hoje o motor simula **uma posse de ~10 s por
minuto** e a tela tenta mostrar essa posse inteira num minuto comprimido. Daí vêm os quatro sintomas:
- a bola a 40–75 m/s;
- os lances que começam a 25 m da bola;
- os reinícios que atravessam o campo;
- a construção cortada.

Os números ruins da bancada têm a mesma raiz:
- posse achatada (50,6%);
- 259 passes por jogo;
- 90% de passes certos;
- 34% de empates;
- 6,5 escanteios.

O plano:
1. **Medir primeiro:** a bancada, com metas de fonte conhecida, mais as réguas que faltam. Sem isso, "ficou melhor"
   não tem número.
2. **Abrir a porta do 3D**, que está pronto e desligado.
3. **Dar tempo ao motor:** o minuto passa a ter cronologia (posses, bola parada, segundos de jogo) e o lance nasce de
   onde a bola está. **Não é trocar o motor por um de ticks de 10 ms**: o motor de posses continua sendo a verdade. Ele
   passa a contar o minuto inteiro numa linha do tempo, e o coreógrafo 2D continua sendo a "física" que dá posição.
4. **Uma fase de jogo por time**, que todo mundo lê: motor, papéis do 2D e esforço. É a cola entre camadas que hoje
   não se falam.
5. **O diretor de apresentação:** os modos Relâmpago (3'), Estendido (5') e Completo sobre o mesmo plano, com pontes
   entre os lances (2D, números e narração) e sem corte seco.
6. **O 3D crível:** pé na bola no instante do toque, pré-roll nos cortes, câmera do gol na comemoração.
7. **O banco que pensa:** um técnico adversário com postura contínua e histerese, psicologia e as skills ligadas ao
   duelo.
8. **Três níveis de simulação** para a Liga Global.

**O que o fundador decide** (marcado ⚑ nas etapas):
- ⚑1 a porta do 3D;
- ⚑2 se a cronologia do minuto vira padrão, porque mexe nos intervalos travados do motor;
- ⚑3 quais modos de assistir existem no lançamento;
- ⚑4 copiar código Apache do open-football (com NOTICE) ou só as ideias. Recomendo **só ideias e constantes**: são
  linguagens diferentes (Rust → Python/TS).

---

## 2. Revisão (o que mudou depois de cruzar prompt × código × referências)

| Item do prompt | Revisão |
|---|---|
| P0 #1 "tick fixo + seed + headless separado do Unreal" | **Já existe**: motor headless (19 ms/partida), semente, servidor como verdade, coreógrafo determinístico, 3D só desenha. Sai do P0. O P0 real é o **tempo dentro do minuto** (Etapa 3). |
| P0 #4 "MatchRecording binário + Unreal reproduz" | O 3D é three.js e o plano já vai para o celular (o coreógrafo gera as posições). Gravar trilhas de 30 ms só faz sentido para o **estúdio Unreal** (vídeo do gol, PLANO-OLEFOOT-UNREAL). Vai para a Etapa 9, **depois** do diretor. |
| P1 #6 "snapshot congelado por tick" | O motor já congela o mundo por minuto. Falta a **trava de compromisso** nos papéis do 2D (Etapa 4). |
| P1 #7 "tick completo/leve" | Não se aplica: não há tick de IA. O custo hoje é 19 ms/partida no servidor e o 2D a 10 Hz. Sai. |
| "Coach em escada contínua" | No open-football virou **postura de −1 a +1** com modelo de Poisson do resto do jogo. Usar essa versão (Etapa 7). |
| "Lapsos que se agrupam" | O open-football não implementa. Se quisermos, a ideia é nossa: confiança que cai com o erro (já temos `confianca` no motor). Etapa 7, prioridade baixa. |
| HighlightSelector com drama | O open-football escolhe só por xG (≥ 0,075, 5 por time, espaçamento de 1/45 da partida, 5 s antes e 5 s depois). O drama é do FM26 (Dynamic Highlights). Juntar os dois (Etapa 5). |
| Minhas propostas da análise | Viram as Etapas 1 (3D), 3 (lance ancorado, reinício com cronologia, minuto inteiro), 5 (bola na velocidade do futebol) e 0 (duas réguas novas). |

---

## 3. Plano de implementação — etapas em ordem

Como nas ondas anteriores: **cada etapa tem a sua régua antes de começar, uma chave para desligar, N ≥ 200 partidas
(1.000 para comandos), antes × depois na mesma semente, e uma branch/PR por etapa.** Toda constante nova leva comentário
com unidade, valor e fonte (ou "calibrado em <data> pela bancada").

### Etapa 0 — Bancada e réguas (sem isso não se mede nada) · ~2 dias

**0.1 Bancada** (`server/smartfield/bancada.py` + `npm run bancada`), evoluindo o `stats200.py` deste diagnóstico:
- N partidas com sementes fixas e a tabela da seção D do diagnóstico.
- Cada meta com **proveniência**: medida, citada ou orientação. Só a medida reprova; a orientação só avisa.
- Saída no terminal, `--html` com relatório e `--base` para comparar com uma linha de base salva em
  `server/smartfield/bancada/base-200.json`.
- `--varredura`: cada comando isolado, contra o neutro. Já existe como `estudo_comandos.py`; a bancada chama ele.
- Metas novas a medir:
  - chutes no alvo;
  - posse do melhor time por diferença de força (0 / 5 / 10 / 20);
  - passes por jogo;
  - gols por quarto de hora (open-football: 11 / 14 / 16 / 15 / 18 / 26%);
  - bola rolando (depois da Etapa 3).

**0.2 Régua da continuidade** (estende `regua-partida`). Mede no campo simulado, não no plano:
- **fio entre coisas:** a distância do fim da posse ou do lance até o começo da próxima, com o corte contado à parte;
- **velocidade da bola:** P95 do passe e do chute em m/s;
- **reinício visível:** % de tiros de meta e saídas com a bola chegando ao lugar à vista, sem corte.

**0.3 Régua do 3D na partida:** % do tempo com o 3D em cena, quadros acima de 33 ms e a cabeça em px. Roda no navegador
(Playwright).

**0.4 Grafo de decisões:** um `.dot` com ação→ação do motor e papel→papel do 2D, contados em 200 partidas. Mostra
transições que nunca acontecem e papéis que piscam (> 3 trocas por segundo).

**Aceite:** as quatro réguas rodando e a linha de base salva. Nenhum comportamento muda nesta etapa.

### Etapa 1 — Abrir a porta do 3D ⚑1 · ~2 dias

- Ligar `VITE_MOMENTOS_3D=1` no `.env` (dev e produção). A cabine continua opcional até a régua da cabeça ficar verde.
- `/dev/partida-inteira` e a Partida Rápida preparam o palco 3D **antes do apito** (`prepararPalco3d`), como já fazem
  quando a chave está ligada.
- Consertar a régua vermelha da cabine (cabeça > 12 px na câmera aranha), se ⚑1 = abrir na cabine.
- Vigia de desempenho que já existe: abaixo de 22 fps por 5 s, volta para o 2D.

**Régua:** 3D em cena > 0 em 100% das partidas com gol, 0 erros no console, P95 ≤ 33 ms no PC.
**Pendente:** medir num celular de verdade (nunca foi medido).

### Etapa 2 — A fase do time: uma verdade que todos leem · ~4 dias

- **No motor:** cada posse ganha `fase_ataque` e `fase_defesa`, com as 8 fases do open-football:
  - com a bola, as fases saem de terço + tempo desde o roubo (Saída, Progressão, Ataque, Transição ofensiva);
  - sem a bola, saem de terço + DNA + estilo (Transição defensiva, Bloco médio, Bloco baixo, Pressão alta, com o mesmo
    limiar `pressao + 0,5·postura ≥ 0,8`).
- A fase **substitui** os pedaços espalhados, que passam a lê-la:
  - `BLOCO_DO_ESTILO`;
  - `roubou and passo <= 3`;
  - `ajuste_of` e `ajuste_def`.
- Nada muda de número no neutro: a régua confere byte a byte com o estilo neutro.
- A fase vai para a jogada no plano (`jogadas[].fase`).
- **No 2D:** `semBola.ts` e `tetoDoEsforco` leem a fase do plano, em vez de inferir:
  - a altura da linha vem do bloco;
  - a pressão alta sobe os atacantes;
  - na transição defensiva todo mundo corre.
- O mesmo para `semBola.ts` na recomposição da linha: a linha de 4 tem hoje 7,2 m de desnível, e a meta é 2–4 m.
- **Trava de compromisso** nos papéis: o papel só troca depois de 150 ms, salvo um evento (perda, roubo, chute).
- Os passes leem a fase, como no open-football: na Saída, menos passe para frente (×0,65); na Transição ofensiva, mais
  (×1,40).

**Régua:**
- neutro byte a byte;
- papéis piscando < 1%;
- desnível da linha ≤ 4 m;
- intervalos travados dentro;
- comandos 11/11.

### Etapa 3 — O minuto com tempo (cronologia) ⚑2 · ~2 semanas · a etapa grande

Atrás da chave `OLEFOOT_MINUTO=inteiro`. Desligada, o motor de hoje. **Ligada por padrão desde 06/12** (fundador: "Sim, 2,5× e padrão"); o motor de antes volta com `OLEFOOT_MINUTO=posse`.

- **3.1 Linha do tempo no plano.**
  - Cada jogada ganha `t0` e `t1` em segundos de jogo e os trechos de bola parada entre elas: tiro de meta 20 s,
    lateral 10 s, falta 25 s, escanteio 30 s, gol 60 s.
  - O minuto tem **1 a 3 posses**: o motor continua jogando enquanto sobra tempo no minuto, em vez de parar na
    primeira perda.
  - O total por jogo mira **55–58 min de bola rolando** (fonte: Opta, Premier League).
  - O dado do minuto continua `seed|minuto`, e as posses extras usam `seed|minuto|k`. Os replans `from_minute` ficam
    exatos.
- **3.2 O lance nasce da bola.** A cadeia do lance (`cadeia_lances.py`/`decisivo.py`) começa pela célula e pelo
  portador onde a posse anterior terminou. Meta: mediana < 8 m e menos de 10% acima de 25 m (hoje: 14 m e 40%).
- **3.3 Recalibração** com a bancada. O mais alto que a nova cronologia deve trazer:
  - posse do melhor time ≥ 55% com diferença de força de 20;
  - passes por jogo ≥ 600;
  - passes certos ≤ 88%;
  - chutes no alvo ≥ 40%;
  - empates ≤ 28%;
  - escanteios ≥ 8;
  - gols 2,56–3,12.
- **3.4 Reinício com cronologia no 2D:** com `t0`/`t1`, o coreógrafo tem tempo para mostrar a bola saindo, o goleiro
  buscando e a barreira se formando. O corte de transmissão só fica quando o trecho não cabe no modo escolhido.

**Régua:**
- bancada (metas medidas dentro);
- continuidade (fio entre coisas: mediana < 8 m);
- uma-verdade e custódia;
- prova de causa;
- plano salvo;
- intervalos travados **refeitos e aprovados ⚑2**.

**Risco:** é a única etapa que muda o resultado de partidas já jogadas com a mesma semente. Por isso há a chave e a
aprovação.

### Etapa 4 — A bola na velocidade do futebol · ~3 dias

- `duracaoDaAcao` passa a usar a velocidade real: passe de 12–24 m/s pela distância, lançamento até 28 m/s, chute até
  35 m/s.
- Sem o mínimo de 0,35 s, que fazia o passe longo acelerar.
- Se a posse não couber no orçamento, **o relógio da tela espera** (`RelogioDaPartida`), em vez de a bola correr ou de
  se cortar o começo.
- O modo Lances pula **minutos inteiros sem perigo**, nunca o começo de uma posse que vira lance. Vai junto com o
  diretor (Etapa 5).

**Régua:** P95 do passe ≤ 28 m/s e do chute ≤ 35 m/s. Tempo de tela por partida no modo Lances ≤ 4 min (meta que já
existe em `estudo:tempo-de-tela`).

### Etapa 5 — O diretor de apresentação ⚑3 · ~1,5 semana

> **Feita em 07/12, nota 9,1** (`ETAPA-5.md`). A régua passa inteira. Ficam abertos, com dono: o reinício com cronologia
> (3.4), que só cabe na Completa, e 12–13% dos lances mostrados começando a mais de 25 m da bola.

Um módulo novo **só de apresentação** (`src/partidaViva/diretor.ts`) sobre o plano que já existe. Não toca no motor.

- **Seleção dos lances:**
  - os candidatos são gols, chances com xG ≥ 0,075, pênaltis, vermelhos, defesas difíceis e os momentos do manager
    (decisivo, comando);
  - nota = peso do tipo × xG × drama;
  - o drama (ideia do FM26) sobe com placar apertado depois dos 75', virada, clássico e jogo valendo título, e desce
    com goleada;
  - **quota de 5 por time**;
  - espaçamento de 1/45 da partida.
- **Orçamento por modo:**
  - **Relâmpago, ~3 min:** abertura de 8 s, gols com replay curto, 4–6 chances e apito final.
  - **Estendido, ~5 min:** mais 8–12 chances, construções que viraram chance (pré-roll maior) e momentos do manager.
  - **Completo:** o modo de hoje com a partida inteira, mais o time-lapse inteligente: trechos sem perigo a 4–8× com
    o 2D e os números; volta a 1× quando o perigo sobe. A `velocidadeDaHora`, que já existe, ganha o critério de perigo.
- **Pré-roll e pós-roll:** 5 s antes e 5 s depois do lance (open-football).
- **Ponte entre lances:**
  - o relógio correndo, o placar, a estatística que mudou e a fala do GameSpirit ou do analista;
  - vinheta de 0,55 s entrando na imagem;
  - **nunca um corte seco**.
- **Os comandos do manager continuam valendo em todos os modos:** são eles que pedem replan no servidor.

**Régua:**
- duração dentro do orçamento (±15%);
- todo gol visto;
- pelo menos 1 lance de cada time;
- 0 cortes secos;
- tempo de tela medido em 50 partidas por modo.

### Etapa 6 — O 3D crível · ~1,5 semana

> **Fechada pelo fundador com 8,9 em 07/12** (`ETAPA-6.md`, "Seguir etapa 7"). A régua passa nos toques sem golpe
> (4,5%), na câmera do gol e na trava da cabeça. O chute fantasma caiu de 21,5% para 10,3% (na jogada do gol, 6,9%) com
> a jogada encadeada, o ponto que quem recebe alcança e a retomada na troca de posse; a meta (< 3%) fica em aberto.

- **Pé na bola no instante:** o toque vem do quadro em que a bola muda de velocidade (ideia do `struck_at` do
  open-football).
  - O golpe começa 0,15 s antes, e a bola sai do pé.
  - No domínio, a bola é desenhada indo até a chuteira.
  - Ataca o chute fantasma: hoje 14% dos toques com o chutador a mais de 2 m; meta < 3%.
  - Ataca os toques sem golpe: hoje 30%; meta < 10%.
- **Pré-roll nos cortes:** ao cortar para um lance, os corpos re-simulam 1,5 s antes, para aparecerem já em movimento e
  virados.
- **Câmera do gol:** 1,6 s na rede, depois 1,2 s girando para o **centro da comemoração**, ponderado pelos companheiros
  a menos de 5 m. A rampa de foco é de 0,55 s em toda transição.

**Régua:** `regua:corpo-3d` (chute fantasma, sem golpe), `medir-goleiro` (G1 = 0%), `test:camera-3d` e `regua:adrenalina`.

### Etapa 7 — O banco que pensa · ~1 semana

> **Nota 9,1 em 07/12** (`ETAPA-7.md`). Técnico do adversário, psicologia (nervos, confiança, choque no duelo e no
> replan, moral do incentivo), skill no duelo e fora de posição entraram, cada um com régua e chave. Comandos 11/11,
> nenhum atalho (o contra-ataque passou a pagar com a bola: +7,1 → +4,5 pp). Bancada 6/6, régua da partida 9,3.
> Fica aberto: o replan vazio mexe −3,8 pp (meta ±3), causa não achada.

- **Técnico adversário:** o `plano_salvo.py` ganha a **postura contínua** (−1 a +1) da ideia do open-football:
  - o resto do jogo é modelado como Poisson e lido a cada 5' e nos momentos de reação (intervalo, 60', 70', 80', gol,
    expulsão, a ideia do OFM);
  - com **histerese**: nunca desfaz um comando anterior;
  - as correntes de botões vêm do OFM: atrás, linha alta, depois contra-ataque, depois pressão; na frente, linha
    baixa, depois compacto.
- **Psicologia:**
  - nervosismo no começo, que passa (τ 10–30 min pela compostura);
  - o momento pós-gol já existe como `momentum_shock`: ligar ao duelo;
  - confiança que cai com o erro que deu gol (−0,20) e sobe com o gol (+0,10).
- **Skills no duelo:**
  - `skillEngine`/`triggerChance` passa a dar um bônus pequeno (±3) no duelo da ação certa, só quando a skill dispara;
  - hoje as skills só dão nome à ação. **É o item "módulo solto" do prompt.**
- **Jogador fora de posição:** ×0,967 numa posição alternativa e ×0,90 em outra linha (valores do OFM, em ideia).

**Régua:**
- bancada;
- comandos 11/11;
- nenhum comando ou postura vira atalho (≤ +6 pp);
- o adversário reage (% de partidas com reação, quantos comandos por partida);
- as skills mexem no duelo sem passar de ±2 pp de vitória.

### Etapa 8 — Três níveis de simulação (Liga Global) · ~4 dias

> **Nota 9,3 em 07/12** (`ETAPA-8.md`). Só placar com a curva do motor e fio por partida, ligado no IA × IA da liga do
> aparelho e na partida do usuário ausente (gols com autor na ficha); instantânea com o mesmo placar da completa e 1/90
> do tamanho (44 ms, não 5). A Liga Global (Edge) foi medida e fica para o fundador publicar.

- **Completa:** o motor de posses, para a partida que o jogador vê ou comanda.
- **Instantânea:** o mesmo motor sem replan nem cadeia de lance, para as outras partidas da rodada. Meta < 5 ms.
- **Só placar:** um modelo de Poisson pela força, para ligas fora do foco. Cada partida tem o seu próprio fio de
  sorteio (competição|casa|fora|data), para não depender da ordem.
- Substitui o `runMatchMinute` + GameSpirit nas partidas de fundo **só depois** da bancada mostrar o mesmo placar
  médio. O GameSpirit continua narrando.

### Etapa 9 — Estúdio Unreal (depois) · fora deste ciclo

- A **gravação** em formato compacto: trilhas de 30 ms em binário, eventos e troca de estado, como no open-football. Sai
  do coreógrafo já pronto.
- O Sequencer da Unreal filma o gol da rodada em vídeo, com a mesma câmera do gol da Etapa 6.
- Segue o `PLANO-OLEFOOT-UNREAL.md`. Motion Matching com a trajetória futura real (a gravação conhece o futuro).

---

## 4. Ordem e por quê

| # | Etapa | Por que nesta ordem |
|---|---|---|
| 0 | Bancada e réguas | Sem número não há "melhor" (regra 3 do prompt). |
| 1 | Porta do 3D | É uma chave: o maior ganho visível pelo menor esforço, e o investimento passa a aparecer. |
| 2 | Fase do time | É a cola: une motor, 2D e esforço sem mudar o resultado no neutro. Prepara a Etapa 3. |
| 3 | Minuto com tempo | É a raiz de continuidade, construção, posse e estatística. A maior e a única que muda resultados ⚑2. |
| 4 | Bola na velocidade real | Só funciona depois da 3: com tempo no minuto, a bola não precisa correr. |
| 5 | Diretor (3' / 5' / completo) | Escolhe sobre um jogo contínuo; antes da 3 ele só esconderia o problema. |
| 6 | 3D crível | O 3D aparece mais com a 1 e a 5; aí o pé na bola e a câmera do gol pesam. |
| 7 | Banco que pensa | Inteligência do adversário e skills: diferencial, com a base já medida. |
| 8 | Três níveis | Liga Global; usa a bancada para provar que o placar médio não muda. |
| 9 | Estúdio Unreal | Depende da gravação; fora do ciclo. |

## 5. Armadilhas (do prompt) e como cada etapa evita

- **Física da tela decidindo resultado:** não acontece hoje, e as Etapas 4 e 6 continuam só desenhando.
- **Acelerar o relógio e cortar eventos:** a Etapa 3 simula tudo; as Etapas 4 e 5 mostram pouco sem cortar o começo.
- **Corte seco:** a vinheta de 0,55 s e o pré-roll de 1,5 s (Etapas 5 e 6).
- **Jogador deslizando:** as réguas de pé patinando continuam (P95 7 cm hoje).
- **Calibrar contra número inventado:** a bancada separa medida, citada e orientação.
- **Código GPL:** zero linhas do OFM. Do open-football (Apache), só ideias e constantes, cada uma com fonte no
  comentário (⚑4).
- **Mais um módulo solto:** a Etapa 2 liga fase→motor→2D, e a Etapa 7 liga skills e coach ao duelo. Nenhuma etapa cria
  IA nova sem ligá-la ao resultado.
