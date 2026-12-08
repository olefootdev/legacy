# MOMENTOS 3D — os lances que viram jogo de console

> v1 · 19/11/2026 · feedback + pesquisa + plano BETA. Continuação de `docs/PARTIDA-VIVA-PLANO.md`.
> Pedido do fundador: 3 a 5 momentos por partida em 3D completo (estádio, jogadores, câmeras),
> jogadores gerados por IA, partida de no máximo 60 s, manager assiste e decide, gasto mínimo.

---

## 0. Resumo em 7 linhas

1. **Dá pra fazer, e o OLEFOOT está mais perto do que parece:** a `CadeiaDeLance` já diz, em metros, quem tocou, pra onde e como terminou. O 3D é **um terceiro palco** pra mesma verdade — não um motor novo.
2. **Não gerar vídeo por partida (Runway/Veo/Kling).** Caro por lance, lento (dezenas de segundos), não respeita o placar do servidor, troca rosto e camisa entre cenas e não deixa o manager decidir. Vídeo IA serve pra **marketing e cinemáticas fixas**, não pro lance.
3. **3D em tempo real no navegador:** Three.js com renderizador WebGPU (cai sozinho pra WebGL 2). Safari do iPhone tem WebGPU desde o iOS 26. Custo por partida: **zero** — quem renderiza é o celular.
4. **"IA que gera o jogador" = gerar peças, não corpos inteiros:** um corpo-base com esqueleto único + camisa do criador 2D + cor de pele + cabelo de uma biblioteca + **cabeça gerada por IA só pra lenda/protagonista** (imagem→3D, centavos por cabeça, gerada uma vez e guardada).
5. **Movimento:** ~40 animações (Mixamo grátis + IA texto→movimento HY-Motion pra comemorações e lances que faltam), costuradas pelo coreógrafo em cima da cadeia.
6. **O momento 3D é o decisivo que já existe:** congela, o manager escolhe, o 3D encena o que o servidor já calculou. Uma verdade só continua valendo.
7. **BETA em ~7–8 semanas**, com portão de desempenho no celular do fundador na semana 1. Gasto de arte: centenas de dólares, não milhares.

---

## 1. Feedback — o que concordo, o que mudaria

### 1.1 Os 3 pilares estão certos, mas o peso não é igual
| Pilar | Situação hoje | Feedback |
|---|---|---|
| 1. Ganhar algo todo dia + notificação | Liga Global, Liga Ole, mercado, tap no Telegram, token | **É o que segura.** O 3D traz a pessoa na primeira vez e gera compartilhamento; quem traz de volta amanhã é o pilar 1. Sem lembrete diário (push/Telegram) o 3D vira "legal, vi uma vez". |
| 2. Visual impressionante | Partida Viva 2D (PixiJS) no ar | **É o diferencial de aquisição.** Nenhum jogo de manager mobile mostra o *seu* gol em 3D com o *seu* jogador. |
| 3. Manager decide | Decisivos, comandos, voz, replan | Já é forte. O 3D tem que **servir à decisão** (mostrar a consequência), nunca tirar o manager do comando. |

### 1.2 Onde eu discordo
- **Runway pros lances: não.** Cada momento custaria centavos a dólar, levaria de 30 s a minutos pra sair e mostraria um jogador diferente a cada clipe. Com 5 momentos × milhares de partidas grátis por dia, a conta não fecha e a "uma verdade só" quebra (o vídeo não sabe que o chute foi colocado no ângulo esquerdo). **Uso certo:** trailer, abertura da lenda ("chegada ao clube"), abertura de pack — feitos **uma vez** e reaproveitados.
- **"IA gera o jogador 3D pronto" por jogador: não.** Cada modelo gerado vem com malha, escala e esqueleto diferentes; 22 deles em campo derrubam o celular e não aceitam as mesmas animações. O caminho que funciona é **um esqueleto, várias peças** (§3.2).
- **60 segundos vs. 4 minutos.** O LEGACY hoje foi encaixado em ≤ 4 min (meta já aprovada). 60 s é **outro formato** — proposta: **"Clipe 60"**, uma partida curta (ideal pro Telegram e pra quem tem 1 minuto) com 3 momentos 3D. O LEGACY de 4 min ganha os momentos 3D também, até 5. Ver §5.
- **"Nível PlayStation".** No navegador do celular dá pra chegar em **nível "transmissão estilizada"** (pense em jogo mobile premium): estádio iluminado, grama com textura, torcida, bloom dos refletores, câmera lenta, câmera atrás do gol. Rosto realista de perto em 22 jogadores não — e não precisa: na câmera de transmissão ninguém vê rosto; de perto, só o protagonista, e esse ganha a cabeça gerada por IA.

### 1.3 O que já joga a favor (não começa do zero)
| Peça | Onde | Uso no 3D |
|---|---|---|
| Cadeia de lances em metros | `CadeiaDeLance` em `src/match/quickPlanTypes.ts:141` | O roteiro de cada momento (quem, onde, como termina) |
| Coreógrafo determinístico | `src/partidaViva/coreografo.ts`, `forma.ts`, `fisica.ts` | Posições dos 22 a 10 Hz — o 3D só troca o desenho |
| Diretor que sabe o futuro | `PARTIDA-VIVA-PLANO.md §5.1`, `encenacao.ts` | Escolhe *qual* lance vira 3D e onde pôr a câmera |
| Decisivo com resultado por opção | `DecisivoDoMotor` (`decisivo.py`) | O momento 3D: escolher → assistir a consequência |
| Filme pela seed | `filme.ts`, `filmeServidor.ts` | Rever o gol em 3D depois, de graça, de outro ângulo |
| Camisa 2D em peças | criador de uniforme (14/10) | Vira textura da camisa 3D — o time veste a camisa do manager |
| Retrato da lenda | `src/lib/playerPortrait.ts` | Entrada da IA imagem→cabeça 3D |
| Som que reage | `src/partidaViva/som.ts` | Torcida e estádio no 3D |

**O erro de abril (Babylon) não se repete** porque lá o 3D tentava *ser* a partida, sem verdade única e sem 2D funcionando. Aqui o 3D é **um corte de 6–10 s** em cima de uma partida que já funciona.

---

## 2. A pesquisa — as tecnologias, e a escolhida

### 2.1 Renderização
| Opção | Prós | Contras | Veredito |
|---|---|---|---|
| **Three.js + WebGPURenderer** (+ react-three-fiber) | Leve, maior comunidade, WebGPU com recuo automático pra WebGL 2, carrega só quando o momento chega | Tudo de "jogo" (animação, LOD) a gente monta | ✅ **Escolhida** |
| Babylon.js | Mais "motor pronto" | Pacote maior; já foi tentado e removido | ❌ |
| PlayCanvas | Editor bom, leve | Editor na nuvem deles, menos encaixe com React | Plano B |
| Unity WebGL / Unreal Pixel Streaming | Visual de console | Download de dezenas de MB / servidor de GPU por usuário = caro | ❌ |
| Gaussian Splatting do estádio | Fotorrealista | Pesado no celular, sem iluminação dinâmica | Só pra vitrine/LP |

Peças auxiliares: **pmndrs/postprocessing** (bloom, cor, profundidade de campo), **KTX2 + Meshopt/Draco** (texturas e malhas comprimidas), **three-mesh-bvh** não precisa (sem colisão real), **InstancedMesh** pra torcida, **Theatre.js** opcional pra desenhar câmeras na mão.

### 2.2 IA geradora de jogador
| Etapa | Ferramenta | Custo aproximado | Uso |
|---|---|---|---|
| Cabeça a partir do retrato | Tripo / Meshy / Hunyuan3D (API imagem→3D) | ~US$ 0,30–2 por geração | Só lenda, PLAYERVIP e protagonista; gera 1×, admin aprova, guarda no storage |
| Corpo-base com esqueleto | Comprar 1 corpo de jogador rigado (loja de assets) ou gerar com Tripo + auto-rig e limpar no Blender | US$ 50–200, uma vez | O mesmo esqueleto pros 22 |
| Cabelos, chuteiras, luvas | Gerados por IA em lote (texto→3D) e limpos | US$ 20–50 em créditos | Biblioteca de ~12 cabelos |
| Camisa | Criador de uniforme 2D → canvas → textura | 0 | Já existe |
| Torcida | Imagens geradas por IA → sprites em cartão | 0–20 | Instanciada, 2 mil "pessoas" leves |

Preços conferidos em comparativos de nov/2026 — conferir na página do fornecedor antes de comprar.

### 2.3 Movimento
| Fonte | O que dá | Custo |
|---|---|---|
| **Mixamo** | Corrida, chute, cabeceio, carrinho, defesa do goleiro, comemorações básicas | Grátis |
| **HY-Motion 1.0** (Tencent, código aberto, texto→movimento) | Comemoração assinatura da lenda, gestos do técnico, lances que faltam | GPU alugada por hora (RunPod/Vast) — dezenas de dólares no total. Conferir a licença no repositório |
| Vídeo→movimento (Rokoko Vision, Move.ai) | Filmar alguém chutando e virar animação | Planos grátis/baratos; opcional |

O coreógrafo diz *onde* cada jogador está; uma **máquina de estados de animação** escolhe *como* ele se mexe (parado → trote → corrida pela velocidade; chute sincronizado com o contato na bola da cadeia).

### 2.4 Vídeo IA (Runway, Veo, Kling) — onde entra
- Trailer do jogo e da LP.
- "Chegada da lenda": 1 vídeo por lenda lançada (vai junto do pipeline do Legend Creator).
- Abertura de pack / troféu da Liga.
**Nunca** no lance da partida.

### 2.5 Voz e narração
Templates PT/EN que já existem + TTS pré-gerado (OpenAI/ElevenLabs) por frase-tipo, guardado em arquivo. Custo uma vez; zero por partida.

---

## 3. A arquitetura

```
 SERVIDOR (já existe)          plano Python → eventos + cadeias + decisivos (o placar)
          │
          ▼
 CLIENTE  coreógrafo TS (já existe) → posições dos 22 a 10 Hz, determinístico
          │
          ├─► Palco 2D PixiJS (já existe) — a partida inteira
          │
          └─► Palco 3D Three.js (NOVO) — só nos 3–5 momentos
                ├─ Diretor 3D: escolhe câmera pelo tipo do lance
                ├─ Animador: posição + velocidade + ação → clipe de animação
                ├─ Elenco 3D: corpo-base + camisa + pele + cabelo (+ cabeça IA do protagonista)
                ├─ Estádio: malha única com luz "assada", torcida instanciada, refletores
                └─ Pós: bloom, cor, câmera lenta, desfoque no replay
```

### 3.1 O momento 3D, passo a passo (6–10 s)
1. O diretor sabe que o minuto 63 tem um decisivo (ou gol, defesa difícil, pênalti, expulsão).
2. O 2D dá um **mergulho**: a câmera desce no campo e corta pro 3D no mesmo enquadramento.
3. Câmera de transmissão acompanha a jogada até a hora da decisão → **congela** (câmera lenta, desfoque no fundo).
4. O manager escolhe (as opções do `DecisivoDoMotor`). Sem resposta, vale o `auto` (lenda como agente).
5. O 3D encena o desfecho já calculado pelo servidor: gol, defesa, trave.
6. Gol → **replay** de outro ângulo (atrás do gol / câmera lenta no protagonista com a cabeça IA) + comemoração.
7. Volta pro 2D.

### 3.2 O jogador 3D (orçamento de celular)
- 22 jogadores × ~4–6 mil triângulos, esqueleto com ~30 ossos, animação na GPU.
- 1 textura em atlas por time (camisa + calção + meia) a partir do criador 2D, com número e nome.
- Variação por jogador: tom de pele, cabelo (12 opções), altura/porte (morph), chuteira.
- Protagonista em close: troca a cabeça genérica pela cabeça IA (~10 mil triângulos, só nesse plano).
- Distância: abaixo de certo tamanho na tela, vira versão de baixa resolução (LOD).

### 3.3 Orçamento técnico (portão do BETA)
| Item | Meta |
|---|---|
| Download do pacote 3D | ≤ 8 MB (estádio + corpo + animações + texturas KTX2), baixado durante o 2D |
| Quadros por segundo | ≥ 30 fps num iPhone 12 / Android intermediário; ≥ 50 fps no iPhone recente |
| Memória | ≤ 250 MB de GPU |
| Corte 2D→3D | < 300 ms (tudo pré-carregado) |
| Aparelho fraco | Detecta e mantém o momento no 2D com câmera lenta — nunca trava a partida |
| Determinismo | Mesma seed → mesmo momento 3D em qualquer aparelho (o filme continua valendo) |

---

## 4. Custo — o mínimo possível

| Item | Tipo | Estimativa |
|---|---|---|
| Código (Three.js, diretor, animador, integração) | Claude Code | já pago |
| Corpo-base rigado + estádio (loja de assets ou IA + limpeza no Blender) | uma vez | US$ 150–600 |
| Créditos de IA 3D (Tripo/Meshy/Hunyuan3D) durante a produção | 1–2 meses | US$ 20–60/mês |
| Cabeças de lenda | por lenda | ~US$ 1–2 |
| HY-Motion em GPU alugada | uma vez | US$ 20–60 |
| TTS das frases | uma vez | US$ 5–30 |
| Runway (só trailer e chegada de lenda) | opcional | plano mensal básico |
| Hospedagem dos arquivos 3D | Cloudflare R2 (saída grátis) | ~US$ 0 |
| **Por partida jogada** | — | **US$ 0** (renderiza no celular) |

Recomendação honesta: **um freelancer de 3D por 1–2 semanas** (Blender, limpeza do corpo-base e do estádio) economiza muito retrabalho — US$ 500–1.500. A IA gera rápido, mas malha de jogo precisa de mão humana pra ficar leve e bonita.

---

## 5. Formato da partida

| Modo | Duração | 3D |
|---|---|---|
| **Clipe 60** (NOVO, ideal Telegram/rede) | ~60 s | 3 momentos de ~10 s + 2D acelerado entre eles + 1 decisão por momento |
| LEGACY (atual) | ≤ 4 min | até 5 momentos |
| Filme / "jogou enquanto você dormia" | sob demanda | os momentos da partida em 3D, como resumo |

O "Clipe 60" usa o mesmo plano Python; muda só o que o diretor mostra (comprime tudo que não é momento).

---

## 6. Plano de implementação — BETA em ~7–8 semanas

### Fase 0 — Prova no celular (3–4 dias) · PORTÃO
- Cena Three.js (WebGPU → WebGL 2) com estádio em blocos, 22 bonecos-cápsula seguindo **uma cadeia real** de um `plano_id` existente, bola, 3 câmeras.
- Medir fps e memória no celular do fundador e num Android intermediário.
- **Passa:** ≥ 30 fps estáveis → segue. **Não passa:** ajusta orçamento antes de comprar arte.
- Arquivos: `src/partida3d/` (palco3d, diretor3d, carregador), rota de teste `/lab/3d` só em DEV.

### Fase 1 — O jogador 3D (1,5 semana)
- Corpo-base rigado; 30–40 animações Mixamo redirecionadas pro esqueleto.
- Animador: posição + velocidade do coreógrafo → clipe; chute/passe/cabeceio no instante exato da ação da cadeia.
- Camisa do criador 2D → textura; número, pele, cabelo, porte. LOD.
- Teste: `test:palco3d` — mesma seed, mesmos quadros-chave (determinismo).

#### Fase 1A — feita (19/11): o jogador articulado sem comprar arte
- **Portão da Fase 0 passou** (≥ 30 fps, conferido pelo fundador).
- `src/partida3d/atletas3d.ts`: o corpo tem quadril, tronco, coxa com barra do calção, canela e meião, chuteira, braço com manga, antebraço, cabeça e cabelo.
- Cada parte é um `InstancedMesh`, então os 22 corpos custam cerca de 12 draw calls. A cena inteira caiu de ~138 para 44–81 draw calls, a 59–60 fps no iMac.
- A passada é calculada pela distância percorrida, então fica certa também em câmera lenta. O chute acontece no instante em que a bola sai do pé (quando o dono muda). O braço oposto abre pro equilíbrio. Parado, o jogador respira.
- Pele e cabelo vêm de um hash do id: 6 tons de pele, 6 de cabelo, cerca de 1 em 9 careca. Os jogadores fora do lance aparecem escurecidos (sem transparência).
- **Falta (1B):** malha rigada de verdade + clipes Mixamo (exige baixar com conta Adobe), número e nome nas costas, textura da camisa do criador 2D, pele e cabelo vindos do retrato, cabeceio e defesa do goleiro.

#### Fase 1B — em teste (19/11): movimento captado (Mixamo "Soccer Game Pack")
- Boneco: `public/partida3d/mixamo/jogador.fbx` (X Bot, 49k triângulos, 1 malha). Pack: `public/partida3d/mixamo/Soccer Game Pack/` (55 arquivos, 28 MB).
- 8 arquivos do pack não abrem no FBXLoader do Three.js. São quase todos duplicatas. Dá pra recuperar a **bicicleta** (scissor kick) convertendo pra GLB.
- `src/partida3d/mixamo3d.ts` mantém um pool de N corpos animados que vão pros jogadores mais perto da bola, com folga de 3 antes de trocar. O resto usa o corpo leve (atletas3d). Em /dev/3d dá pra escolher 0, 10 ou 22.
- Locomoção em 4 direções: frente, costas e os dois lados, misturadas pela velocidade no referencial do corpo. Quem está devagar olha pra bola. A velocidade do clipe acompanha a velocidade real, então o pé não patina. O deslocamento da raiz é zerado, porque quem anda é o coreógrafo.
- Golpes, decididos 1 quadro depois de a bola sair do pé:
  - chute, se a bola vai rumo ao gol a menos de 34 m;
  - cabeceio, se a bola está acima de 1,1 m;
  - passe, nos outros casos.
  - Quando é chute, o goleiro voa pro lado da bola ou segura, se ela vem no meio.
- O uniforme é pintado por região do corpo na pose em T, via shader: camisa, manga, calção, pele, meião, chuteira e cabelo.
- **fps OK com 10 e com 22 animados** no Chrome do fundador (19/11).
- **Empacotado:** `npm run empacotar:mixamo` gera `public/partida3d/jogador.glb` com **1,92 MB** (antes eram 30 MB de FBX). A malha é indexada (84k → 14k vértices), sem UV e sem dedos. Só os 12 clipes usados entram, com a raiz "in place" já aplicada. A pasta `public/partida3d/mixamo/` fica fora do git.
- **Gol completo (19/11):** com `corrida.fbx` (arrancada a 5,7 m/s) e Victory/Disappointed, o GLB tem 15 clipes e 2,07 MB.
  - Acima de ~3,6 m/s o trote vira arrancada.
  - Com gol em festa (`QuadroDoPalco.festa`, campo novo e opcional), quem para no time do autor comemora e o rival lamenta.
  - Conferido lendo o peso de cada animação no navegador.
- **Falta:**
  - acertar o instante de contato de cada golpe vendo quadro a quadro.

#### Fase 1C — piloto (19/11): o ATLETA (caminho grátis, decisão do fundador)
- **Ferramentas, fora do git:** Blender 4.5.9 LTS (a última versão pra Mac Intel), extensão MPFB 2.0.18 e `makehuman_system_assets_cc0` (CC0: 23 peles, 10 cabelos, sobrancelhas, chuteiras, malhas leves).
- **Gerador `scripts/atleta3d/gerar_atleta.py`**, que roda o Blender sem tela:
  1. Humano de porte atlético com o esqueleto `mixamo` do MPFB (mesmos nomes de osso do pack).
  2. Pose T vira o repouso.
  3. Uniforme com volume: as faces da pele na região de cada peça são duplicadas, infladas e alisadas (o tecido não marca músculo). A pele por baixo é apagada.
  4. Saem materiais com nome.
  - Saída: `public/partida3d/atleta-piloto.glb`, com ~15 mil polígonos e 5,6 MB.
- **Correção 19/11 (o fundador viu cara feminina no 1º piloto):** a causa era o corpo-base, não o Y Bot.
  - Cílio postiço longo, idade de 21 anos, proporção "idealizada" no máximo e nenhum traço masculino.
  - Agora: masculino 100%, ~27 anos, proporção neutra e **sem cílio**.
  - Rosto: mandíbula quadrada, queixo marcado, testa e sobrancelha baixas, maçã seca, lábio fino.
  - Pescoço grosso, ombro largo, tronco em "V", quadril estreito, coxa e panturrilha fortes, e **barba por fazer** no shader.
  - **3 portes** (`--tipo forte|medio|magro`).
  - Gola, punho e número seguem os marcos de cada corpo (extras do glTF).
- **Ajustes 19/11, 2ª rodada** (o fundador pediu rosto, cabelo e barba, corpo, postura e uniforme, e disse do peito: "parece que têm seios"):
  - **Rosto:** ~30 anos e mandíbula e queixo bem mais fortes, com o arco da sobrancelha saltado.
  - **Corpo:** músculo 1,0, coxa e panturrilha fortes.
  - **Peito masculino:** peitoral baixo, peito largo e chato, sem ponta nem mamilo.
  - **Camisa como PANO ESTICADO:** fechamento morfológico na frente do tronco, que preenche qualquer reentrância menor que ~8 cm, e o tecido cai reto até a barra.
  - **Covinhas no peito:** a malha do MakeHuman tem vértices de 5 arestas em volta do mamilo, e a luz marcava esse ponto mesmo com o tecido reto. A camisa agora tem 1 subdivisão, normal pela área da face e nenhum UV (as costuras duplicavam o vértice).
  - **Uniforme solto:** camisa por fora com barra solta, manga larga, calção mais largo e tecido com os dois lados (não aparece buraco na gola). A pele só fica no decote.
  - **Barba no shader:** rala, cheia (com costeleta) ou cavanhaque, em pontilhado. Cor do cabelo por jogador.
  - **`src/partida3d/postura.ts` (`nivelarCabeca`):** mede a inclinação da cabeça no quadro e nivela, pra quem está parado olhar o jogo e não o chão.
  - **Custo:** com a subdivisão, a camisa tem ~7,8 mil polígonos e o atleta ~20 mil. A versão leve pra câmera de TV vem na variação dos 22.
- **ATLETA v2 (19/11, 3ª rodada)** — o fundador mandou referências do PES e pediu realismo no close, e corrigiu: **jogador de futebol, não de futebol americano**. O gerador foi reescrito.
  - **Corpo:** esguio e seco, ombro e pescoço normais, cintura fina, força na perna. Sem truque no peito.
  - **Tecido com caimento:** em cada fatia horizontal do tronco a camisa é o casco convexo do corpo, e o pano pende do ponto mais largo acima. Manga em tubo, gola careca redonda, calção com cós e dois tubos abaixo do gancho.
  - **Rosto vivo:** 10 expressões do MakeHuman viram morph targets (piscar, apertar, 3 de sobrancelha, boca aberta, sorriso, triste, comprime, nariz), mais dentes e 4 morphs de olhar. `src/partida3d/vida.ts` pisca, move o olhar e aplica a emoção do momento (foco, esforço, grito, alegre, triste).
  - **Uniforme no shader** (`uniforme3d.ts`): listras ou faixa, gola, punho, escudo com sigla, patrocinador, número na frente, nome e número nas costas, número e faixa no calção, faixas no meião, trama do tecido.
  - **Dois erros achados no caminho:** o cabelo saía "careca" porque (1) a textura virava JPEG e perdia o alfa e (2) o material vinha sem escrita de profundidade.
  - **Custo hoje:** ~25 mil polígonos e 5–7 MB por atleta. É o modelo de close; a versão leve pra câmera de TV ainda falta.
- **ATLETA v3 (19/11, 4ª rodada)** — o fundador mandou referências de jogadores 3D com painéis e frisos dourados e apontou "semblante e estrutura de mulher".
  - **Corpo:** malha de **homem musculoso** do MakeHuman (`male_muscle_13290`, CC0), com peitoral e abdômen de homem. As expressões do rosto são medidas no corpo-base e transferidas pra ela.
  - **Masculino medido:** o gerador imprime as medidas.
    - Ombro: ~26% da altura.
    - Quadril: ~64% do ombro.
    - Cintura quase reta. A cintura afinada da v2 era o sinal mais feminino.
    - Rosto adulto e anguloso, sobrancelha grossa e reta, cabelo curto. A franja `short03` foi tirada.
  - **Uniforme no estilo das referências:**
    - camisa com painel do meio e laterais e mangas em cores diferentes, frisos dourados nas costuras e no raglan, e gola V com acabamento (recortada na malha);
    - número com contorno na frente e nas costas, escudo e nome;
    - calção largo até o meio da coxa, com painel lateral, friso e número;
    - meião com listras e chevron;
    - chuteira com sola e detalhe;
    - **goleiro** (`--goleiro`) com manga longa e **luvas**.
  - **Bugs achados:**
    - o three.js reaproveitava o shader entre peças, porque todas tinham a mesma fonte de `onBeforeCompile`; agora cada uma tem `customProgramCacheKey` próprio;
    - o pano do calção agora cai reto do quadril até 6 cm abaixo do gancho, em vez de marcar a virilha.
  - **`/dev/atleta`:** fundo de estúdio cinza (`?estadio=1` volta pra noite), `?torso=1` pra julgar peito e camisa, e `--nu` no gerador pra avaliar o corpo.
- **`src/partida3d/redirecionar.ts`:** as animações do X Bot vão pro esqueleto novo pela rotação no mundo, com o quadril na escala da altura. São 15 clipes em ~200 ms no navegador.
- **`src/partida3d/uniforme3d.ts`:** cores do clube, gola e punho na cor de detalhe, **número e nome nas costas**. Tudo no shader, pela posição de repouso, sem textura por jogador.
- **`/dev/atleta`:** X Bot × atleta lado a lado, com as mesmas animações, botões de clipe e câmera de perto.
- **Falta:**
  - 22 variações: porte, pele e cabelo, puxados do retrato do card;
  - versão leve pra câmera de TV, com o proxy `male1591`;
  - 1 chamada de desenho por jogador;
  - braços na arrancada (cruzam um pouco na frente do peito);
  - entrar no palco no lugar do X Bot;
  - medir no celular.

### Fase 2 — O estádio (1 semana)
- Estádio único com luz assada, grama com shader (listras de corte), refletores, bloom, correção de cor.
- Torcida instanciada nas cores do clube da casa; faixas com nome do clube.
- Som de estádio ligado ao `som.ts`.

#### Fase 2 — feita (19/11): o estádio (`src/partida3d/estadio3d.ts`)
- As 4 arquibancadas saem de **um perfil 2D extrudado**: anel inferior com 18 fileiras, faixa de camarotes acesa e anel superior com 16 fileiras. As peças estáticas são fundidas por material.
- Cobertura sobre as 4 com pilares atrás e faixa de refletores na borda. Os brilhos são todos um único objeto de pontos (1 chamada de desenho).
- **Torcida:** 11.211 torcedores em um único objeto instanciado, com 12 triângulos cada.
  - A cabeça usa tom de pele e o corpo as cores do clube. Os visitantes ficam num gomo atrás do gol oeste.
  - O pulo no gol e o balanço saem do shader, sem custo de CPU por quadro.
  - Pula só a torcida do lado que marcou.
- **Placas de LED** em volta do campo, com a textura rolando (OLEFOOT, $OLEFOOT, RESPEITO É OURO, LEGACY LEAGUE, GAME.OLEFOOT.AI). No gol, "GOOOL" pisca e corre.
- Faixas com o nome do clube no parapeito, bandeirinhas de escanteio e bancos de reservas.
- **Câmeras:** a de TV ficou num pórtico sob a cobertura sul (y 21, recuo 20, fov 40). A de trás do gol desceu pro fosso entre as placas e a arquibancada.
- **Resultado:** 56–60 fps no iMac, 51–56 chamadas de desenho (antes 84), 655 mil triângulos com 10 jogadores animados.
- **Ficou pra depois:** bloom e pós-processamento (caros no celular, pros aparelhos mais fortes da Fase 6) e som de estádio (`som.ts`, liga na integração com a partida).

### Fase 3 — O diretor 3D (1 semana)
- Biblioteca de câmeras por tipo de lance: transmissão, atrás do gol, acompanha a bola, close no protagonista, órbita no gol.
- Câmera lenta, congelamento da decisão, replay de outro ângulo.
- Transição "mergulho" 2D↔3D.

#### Fase 3 — feita (19/11): o diretor (`src/partida3d/diretor3d.ts`)
- **Planos de câmera:**
  - mergulho (abre de cima, no enquadramento do 2D, e desce até a transmissão em 2,2 s);
  - transmissão (pórtico);
  - atrás do gol;
  - acompanha;
  - close (de frente pro protagonista, na altura do peito);
  - órbita;
  - decisão (congelado, girando em volta do craque com o gol ao fundo);
  - replay lateral (beira do campo);
  - replay atrás do gol.
- Troca de plano é **corte seco**, como na TV. Só a transmissão e o mergulho deslizam.
- **Tempo:** `diretor.escala()` multiplica o tempo do jogo. Fica 0 na decisão, no replay e na imagem congelada do gol, e 0,4 na câmera lenta. `escalaDaImagem()` segura também a animação dos corpos, então o congelado é congelado de verdade.
- **Roteiro do gol:**
  1. Bola voando na área → câmera lenta.
  2. Bola entra (`consumirCongelamento` do coreógrafo) → imagem parada 0,6 s.
  3. Close no autor (o último a tocar) por 1,8 s.
  4. Órbita na comemoração por 3,6 s.
  5. **Replay** dos 6 s antes do gol a 0,42×: beira do campo e, nos 2,2 s finais, atrás do gol.
  6. Volta pra transmissão.
- **Gravação:** os últimos 14 s de jogo são guardados como cópia rasa do quadro, a 30 por segundo. No `/dev/3d` tem o botão **Repetir**, que reprisa os últimos 7 s.
- **Prévia da Fase 4:** quando a bola chega em quem vai chutar, o jogo congela e aparecem 3 opções. Ao escolher, a jogada segue em câmera lenta. No lab o desfecho é sempre o gol do plano, porque quem decide é o servidor.
- Conferido no navegador: os planos seguem a ordem do roteiro e o close e a órbita seguem o autor do gol.

### Fase 4 — Os momentos na partida (1 semana)
- Diretor escolhe 3–5 momentos do plano (decisivo, gol, grande defesa, pênalti, expulsão), com prioridade pro decisivo.
- Decisão no 3D usa o `DecisivoDoMotor`; resultado vem da custódia — nenhuma regra nova de placar.
- Modo **Clipe 60**.
- Teste: `test:momentos-3d` — 1.000 partidas: 3–5 momentos, nunca um gol fora deles, placar == custódia.

#### Fase 4 — feita (19/11), menos o Clipe 60: o 3D dentro da Partida Viva
- **Quais lances** (`src/partida3d/momentos3d.ts`, uma função pura):
  - **sempre** todo lance que pode virar gol, ou seja, o decisivo e o pênalti (`lanceDoEvento` com k = goal/penalty);
  - **extras** até a partida ter 3 a 5: defesaça, trave, expulsão, chance clara, os mais pesados primeiro, com 6' entre eles. Em partida magra, completa com chute e escanteio.
- **Portão `npm run test:momentos-3d`**, 1.000 partidas do motor com escolhas aleatórias:
  - momentos por partida: 3 em 546, 4 em 267, 5 em 142. Em 45 (4,5%) havia mais de 5 lances de gol, e aí entram todos;
  - **0 de 1.369 gols fora do 3D**;
  - o plano não muda e o placar da custódia é igual antes e depois.
- **Como entra** (`src/partida3d/naPartida.ts` + `PartidaVivaPalco`):
  - O 2D continua dono do tempo, do congelamento do gol, do replay, do giz e do canal.
  - No momento, uma camada 3D cobre o campo e desenha **o mesmo quadro**, e o 2D para de desenhar.
  - O diretor fica em modo `externo`: só escolhe a câmera, não grava nem segura o tempo. A animação anda no passo do jogo do 2D, inclusive na câmera lenta de 0,18× do decisivo.
- **Roteiro conferido** em `/dev/3d-partida`, que é o palco real com um canal roteirizado:
  1. Decisivo: câmera girando no craque, opções no trilho.
  2. Escolha, chute visto de trás do gol, imagem parada.
  3. Close e órbita no autor.
  4. Replay lateral e replay de trás do gol, com o REPLAY do próprio 2D.
  5. **Volta pro 2D no giz.**
- **Ligar:** `VITE_MOMENTOS_3D=1` liga pra todos. `?3d=1` ou `?3d=0` na URL liga ou desliga só naquele aparelho, e fica lembrado. Sem WebGL 2, o 3D nunca liga. Desde 06/12 está **ligado por padrão** (Etapa 1 do `docs/match-engine/ROADMAP.md`); `VITE_MOMENTOS_3D=0` desliga pra todos.
- **Custo:** o three.js vem num pedaço à parte (`naPartida`, 173 KB gzip), baixado só com o 3D ligado, mais o `jogador.glb` de 2 MB.
- **Falta:**
  - modo **Clipe 60**;
  - ver numa partida de verdade, logada, no celular;
  - medir fps no aparelho fraco (Fase 6).

### Fase 4B — Os atletas no campo (19/11) ✅ feito, sem commit
O X Bot saiu: os corpos animados da partida agora são os atletas do gerador (`public/partida3d/atletas/`).
- **4 corpos** (forte, médio, magro, goleiro) em `.gltf` + `.bin`, ~1,65 MB cada, ~24 mil polígonos (eram 50 mil e 5–7,5 MB). Dentes com 15% dos triângulos, camisa/calção com metade depois da subdivisão.
- **Texturas numa pasta compartilhada** (`texturas/`): cabelo, olhos, dentes e sobrancelha são o mesmo arquivo pra todo corpo — baixa uma vez. Pele 1024, resto 512. Total da pasta: 8,4 MB (eram 22,5 MB nos 4 GLBs).
- **Variação sem arquivo novo:** cada corpo traz 4 cortes (short01, short02, short04, afro01) + careca; 4 peles (`pele_<pele>.jpg`, troca por jogador) + tom multiplicado (pardo, moreno); barba e cor de cabelo. Tudo sorteado pelo id do jogador (o mesmo visual sempre). Número pelo slot, nome de costas pelo sobrenome. Porte pela posição (zagueiro forte, ponta magro).
- **Pool** (`mixamo3d.ts`): 2 goleiros + 8 de linha revezando os portes; goleiro só veste corpo de goleiro. O corpo vai pra quem a CÂMERA mostra (o craque da decisão e o dono da bola primeiro), não só pra quem está perto da bola. Rosto vivo (grito no gol, triste no gol sofrido, esforço na arrancada). Longe, segue o corpo leve instanciado (é o LOD).
- **Desempenho (Mac, AMD Radeon Pro 575):** em regime 60 fps, 0,8 ms de animação + 2,9 ms de desenho por quadro. Três travas achadas e resolvidas: (1) o Blender exporta um esqueleto por peça — 12 cópias por corpo, 120 texturas de osso por quadro, travava 60–240 ms no Metal → `unificarEsqueleto`; (2) redirecionar os clipes de uma vez travava a partida 2D ~1 s → fatiado em pedaços de 8 ms; (3) primeiro desenho de cada corpo na entrada do lance (~1 s) → pré-aquecimento escondido, um corpo a cada ¼ s, durante a partida 2D. `?xbot=1` (só DEV) volta pro X Bot pra comparar.
- **Câmera da decisão:** balança num arco atrás do craque (a volta inteira tirava ele do quadro).
- **Calção:** apertado (de costas parecia saia e marcava o quadril).
- Falta: medir no celular; ainda aparece trava de 50–200 ms enquanto os corpos carregam (no 2D, primeiros segundos).

### Fase 4C — Caimento e proporções (19/11, pedido do dev) ✅ feito, sem commit
- **Corpo:** braço mais curto (upperarm −0,25, lowerarm −0,2), trapézio na nuca (neck-back-depth +0,3), joelho e panturrilha cheios (knee +0,2, calf +0,35), rosto mais marcado (queixo mais alto e largo, testa à frente). **Dedos levemente fechados** no repouso (os clipes não mexem nos dedos). Metas seguem batendo: ombro/altura 0,26–0,265 · quadril/ombro 0,635–0,645 · cintura/quadril 0,85–0,86.
- **Camisa:** barra quase reta (afina 0,22). **O barril de costas no chute era PESO, não forma:** a barra herdava o osso da coxa da pele → `peso_da_coxa_pro_quadril` passa esse peso pro quadril.
- **Manga longa do goleiro:** acompanha o antebraço afinando e fecha num punho justo nos últimos ~8 cm (sem balão).
- **Calção:** pernas viram tubo reto de raio constante; sem decimação (na borda aberta ela serrilhava a barra). **A bola no glúteo no chute também era PESO (20/11):** o assento herdava o osso da coxa → `assento_no_quadril` deixa só 20% da coxa do cós até 6 cm acima do gancho (transição até 4 cm abaixo); a boca da perna segue a coxa inteira.
- **Luva:** +9 mm de volume na mão e +16 mm no punho (látex, não mão pintada). **Meião:** elástico marcado no topo.
- **Chuteira:** `shoes05` (tênis esportivo com sola) no lugar de `shoes01`, que era sapato social.
- **Orçamento:** linha 23,8–23,9 mil polígonos, goleiro 24,5 mil; 1,67–1,71 MB por corpo (camisa decimada a 40% paga o calção sem decimação).
- **Falta:** normal map/roughness por tecido.

### Fase 4D — Luz de estádio (20/11) ✅ feito, sem commit
- **Refletor principal com sombra de verdade** (`palco3d.ts › montarLuz`): luz direcional de um canto alto; só os corpos animados e a bola fazem sombra, numa caixa de 32 m que segue o ponto que a câmera olha (presa à grade do mapa, não treme). Mapa 1024 no celular, 2048 no computador, PCF suave.
- **Sombra redesenhada a cada 2 quadros:** com ela a cada quadro o p95 dobrava (17,7 → 33,4 ms); a cada 2, 54,7 fps e p95 17,5 ms — igual a sem sombra (52 fps, 17,7 ms) no mesmo lance. `?semsombra=1` (DEV) desliga pra comparar.
- **Contraluz fria** do canto oposto (contorna o jogador), céu/gramado baixo (1,25 → 0,55, lavava o volume) e reflexo suave de ambiente (`RoomEnvironment`, 0,32) na pele e no tecido.
- **Sombra em X** das 4 torres no pé de todos os 22 (atletas3d.ts): 4 lóbulos fracos fixos no mundo + núcleo escuro de contato. É a "oclusão" no gramado.
- **Sem SSAO:** no celular custaria mais que o lance inteiro. Oclusão no próprio corpo (axila, entre as pernas) fica pra um mapa assado no gerador, se fizer falta.
- **Falta:** medir no celular.

### Fase 4E — Barra da camisa lisa (20/11) ✅ feito, sem commit
- A camisa segue decimada a 40%, mas a **borda aberta (barra, mangas, gola) + 2 anéis em volta ficam fora da decimação** (`borda_guardada` → grupo `_guardar`, DECIMATE com `invert_vertex_group`, fator 1000; o grupo sai depois do apply, **pelo nome** — a referência fica velha e apagava o `mixamorig:Hips`).
- Medida no gerador (`[barra]` no log): arestas na barra 98 → 128–136; degrau médio entre vértices vizinhos 0,9 → 0,5–0,7 mm. Polígonos: médio 23.776, goleiro 24.356 (igual a antes ±0,5%).
- Visto no Close da comemoração e na câmera da decisão: o dente na lateral da barra sumiu.

### Fase 4F — Textura de tecido (20/11) ✅ feito, sem commit
- A malha não tem UV: o tecido é **calculado no shader pela posição de repouso** (`uniforme3d.ts`). `gAltura` (metros) vira relevo pela derivada de tela (o mesmo cálculo do bumpMap do three.js, sem textura); `gRug` soma na aspereza (`roughnessFactor`).
- **Camisa:** trama de laçadas em V (~4 mm, `malhaDe`) + **dobras que pendem** nos últimos 18 cm até a barra (7 por volta, 2,2 mm). **Calção:** microfibra mais fechada (~3 mm). **Meião:** o canelado virou relevo de verdade.
- A trama **só aparece quando a laçada tem ~8–14 px** (close de ~50–60 cm); abaixo disso some — com 0,25–0,7 ela virava listra/moiré a 1 m. As dobras ficam em qualquer distância.
- `?semtecido=1` (só dev) desliga, pra comparar. Lab: `/dev/atleta?perto=2&torso=0.45&dist=0.5` (`torso` e `dist` novos).
- Custo: 4 rodadas alternadas no mesmo lance sem diferença consistente (sem 29,3 / 42,1 fps; com 43,1 / 39,1) — máquina carregada (next-server + VM), números ruidosos; refazer com a máquina livre e no celular.
- **Falta:** brilho de cetim de verdade (sheen) — só com MeshPhysicalMaterial, que custa mais; medir no celular.

### Fase 4G — Entreperna do calção (20/11) ✅ feito, sem commit
- Fundador 20/11: "buraco na parte genital" (prints do goleiro e do branco). Causa: os dois tubos do calção (vindos da topologia da pele) tinham um **arco aberto de 2–4 cm** entre eles do gancho até a barra; a suavização ainda abria; e parado de pernas abertas cada tubo seguia a sua coxa e o arco subia até o gancho.
- Referência PES 2020 (Messi): fundilho baixo, as pernas do calção se encostam no meio e só abrem um "V" curto na barra; caimento reto, boca larga.
- **`fechar_entreperna`** (depois de alisar): o lado de dentro de cada perna vai até a fenda do meio — 3 mm no gancho, 8 mm na barra. Medido no .gltf: entreperna 2–4 cm → 0,2–0,8 cm nos 4 corpos.
- **`fundilho_no_quadril`**: o lado de dentro (só o que olha pro meio) segue o quadril com 80% do peso da coxa junto do gancho, caindo a 0% na barra (a barra segue a coxa inteira — com 30–40% a coxa do goleiro atravessava a frente do calção).
- **Pele da coxa por dentro** sai até 1,5 cm acima da barra (antes ficavam 7 cm): aparecia pela fenda como um retângulo marrom.
- Visto: médio de frente/costas (parado, repouso), goleiro parado, forte no chute, magro na corrida.
- **Falta:** no chute e no goleiro com a coxa alta ainda abre uma fenda escura curta junto do gancho (boca da perna levantando); fundilho de verdade (peça costurada entre as pernas) exigiria modelar o calção fora da topologia da pele.


### Fase 5 — PLAYER LAB (20/11) ✅ V1 funcional, sem commit
- Fábrica de atletas 3D em `/dev/player-lab` e `/admin/player-lab`. Tudo em **docs/PLAYER-LAB.md**.
- Gerador: 64 morphs de rosto (`f_<controle>_p/_n`) + 7 cortes por corpo; cabelo acompanha o crânio por escala (`cabelo_escalas`). Arquivo 1,7 → 3,0 MB por porte.
- Partida: jogador com DNA aprovado e vinculado entra com rosto/corpo/cabelo/pele do DNA (`mixamo3d.ts`); sem vínculo, os morphs de rosto são podados e nada muda (60 fps).
- Triângulos reais por atleta: ~37,5 mil (os "24 mil" das fases anteriores eram polígonos do Blender).


## Fase 4H — Porte, calção de verdade e relevo (21/11)

Pedido do fundador: sair de 5 pra 10 comparando com modelos estilo PES/FIFA. O que mudou:

- **Calção construído** (`gerar_atleta.py` §7): deixou de ser a pele da coxa empurrada. É um pano só do cós até o fundilho (7 cm abaixo do gancho do corpo) e dali duas pernas largas costuradas pelo meio. Não existe mais vão na frente. Pesos copiados da pele por proximidade (`pesos_da_pele`), cada perna só com a própria coxa.
- **Porte**: ombro, dorsal, peitoral, coxa e panturrilha maiores; cabeça um pouco menor. Referência de medidas: Serie A (coxa ≈ 0,30 × altura, panturrilha ≈ 0,20, cintura ≈ 0,41).
- **Camisa mais solta** (folga 1,9 cm, manga mais larga e 2 cm mais comprida) e **dobra nas bordas** (barra, manga, boca do calção) — o pano ganhou espessura. A gola fica sem dobra.
- **Sombra de contato gravada** por vértice (`assar_oclusao`, sai como `COLOR_0`): o shader do uniforme multiplica depois de pintar. Custo: +0,4 MB por corpo (3,0 → 3,4 MB).
- **Dobras no shader** (`uniforme3d.ts`, `dobras()`): diagonais da axila, cintura, anéis da manga, leque do fundilho; gola e punho em ribana com degrau.
- **Postura**: `soltarBracos` (postura.ts) fecha braço e antebraço no clipe parado.
- **Laboratório** (`/dev/atleta`): fundo escuro e luz com contraste, como as referências.

Em aberto: mãos (dedos abertos do clipe), rosto ainda liso (sem mapa de relevo de pele no pacote CC0), linha do cabelo serrilhada de perto, dobras são procedurais (não mudam com a pose), nada visto em partida real nem em celular.

**Mesma data, segunda passada (rosto e mãos):** `relaxarMaos` (postura.ts) devolve cada falange ao repouso do esqueleto e dobra pra palma — vale em todo clipe, calculado uma vez por boneco. Sobrancelha trocada pela `eyebrow012` (mais cheia; arquivo `sobrancelha.png` é compartilhado). Pele: couro cabeludo na cor do fio debaixo do cabelo, poros de perto e zona T com mais brilho (`barbaNaPele`, que agora roda sempre). `alphaToCoverage` no cabelo foi testado e descartado (borda branca).

**Terceira passada 21/11 (corte brasileiro):** fundador: "inflado e arredondado, cara de futebol americano". Camisa em corte atlético (folga 0,7 cm, `afina` 0,42 — acompanha o peito e afina pra cintura), ombro 0,6 cm, manga curta (15,5 cm) e justa; a camisa passa sempre por fora do cós (o pano do calção é calculado antes). Calção reto e curto (20 cm abaixo do gancho, sem roda). `meio_no_quadril`: o painel do meio do calção segue o quadril (acabou a prega em envelope no fundilho). Corpo: mais peitoral e deltoide, cintura sem acréscimo. Shader: costura raglan e lateral, painel de tela sob o braço, bainha de duas agulhas na camisa e no calção, costura do fundilho, cadarço e linha de sola na chuteira. Em aberto: gola serrilhada de perto, triângulo escuro no fundilho em alguns quadros do chute.

**Quarta passada 21/11 (dobras e detalhes):** `dobras()` refeita — onda de 7–9 cm (era 18 cm, não lia como dobra), perfil afiado (`v·|v|`) e em manchas (grupos de dobra com pano liso entre eles). Camisa: diagonais da axila, dobras em U na barriga, cintura, manga; o fundo da dobra escurece 4%. Calção: leque do fundilho, quadril e diagonais nas pernas. Gola recortada no shader (`discard` 6 mm abaixo da borda da malha): o decote virou linha limpa. Marca do fornecedor fictícia (um "Ó" com acento) no peito, do lado oposto ao escudo. Limite conhecido: as dobras não mudam com a pose.

**Quinta passada 21/11 (comparação com as referências):** proporção — cabeça voltou a encolher só 10–12% e o ombro recuou um ponto por porte (com 30% e ombro largo lia "super-herói"). Pele: calor no nariz, bochecha, orelha e joelho; sombra de contato quente em vez de cinza; contorno de luz no ângulo rasante (`contorno` em `prepara`, também no pano). Cabelo e sobrancelha com `alphaHash` (borda pontilhada, sem serrote) e ponta do fio na cor da raiz. Camisa com jacquard tonal em espinha de peixe. Teto do procedural: rosto (cabeça-base única, sem relevo de pele), cabelo em placas, chuteira que é um tênis — isso pede asset de artista.

**Sexta passada 21/11 (pacotes extras CC0 do MakeHuman):** baixados do site oficial (ficam FORA do git, em scratchpad e na pasta de dados do MPFB): Skins 02, Eyebrows 01, Hair 01, Shoes 01, Cheek/Ears/Nose 01. O que entrou no jogo:
- `texturas/pele_relevo.jpg` — mapa de normais do "Aksel" (Mindfront, CC0), 1024, aplicado em TODA pele (a UV é a mesma) com força 0,36 (inteiro envelhece). Dá músculo, joelho, clavícula e rugas finas.
- duas peles novas no Player Lab: `toigo_light_skin_male_bronze` ("Morena") e `mindfront_skin_male_african_middleage` ("Negra B"), geradas com `sips` a partir do pacote.
- meião subdividido e 8 mm fora da pele (a panturrilha furava o canhão).
Descartados: sobrancelhas Mindfront (fio a fio, ~15 mil polígonos cada), Shoes 01 (não tem chuteira). Cheek/Ears/Nose 01 e Hair 01 ainda não usados.
- corte novo `culturalibre_hair_02` ("Curto texturizado", Hair 01, CC0, 1.730 polígonos) em todos os corpos e no Player Lab. O resto do Hair 01 é feminino ou estilizado demais. Corpos: 3,4 → 3,6 MB.

**Sétima passada 21/11 (revisão de qualidade):** fundador: "jogadores deformados, texturas serrilhadas, cabelo só com pontos; peitoral ainda não atlético" + referência de modelo simples e proporcional.
- Deformado = base exagerada (ombro, deltoide, coxa) somada às medidas da fábrica. Base voltou a proporção natural (ombro 0,30/0,22/0,15, coxa 0,75/0,65/0,55, cabeça quase sem encolher).
- Peitoral: alvo de peitoral 0,85 e, na faixa do peito e só na frente, a camisa assenta no músculo em vez de fazer ponte reta (placa do peitoral + linha do meio).
- Camisa em caimento regular (folga 1,1 cm, `afina` 0,26): reta, sem cintura de vespa.
- Cabelo: `alphaHash` saiu (virava pontos); recorte 0,4 + `alphaToCoverage`. Comprido saiu do sorteio da fábrica.
- Serrilhado: jacquard sem cor, poros por derivada desligados (o relevo vem do mapa), dobras pela metade e sem escurecer, gola com borda por cobertura.
- Desempenho: `dobras()` sai sem calcular quando a onda é menor que ~5 pixels (câmera de jogo). NÃO medido em quadros por segundo: o painel do navegador estava oculto e a medição não vale.
- `soltarBracos` alvo 0,3 (com 0,2 o ombro afundava).

**Oitava passada 21/11 (extras de kit de estúdio):** análise de um kit feito em simulador de tecido. O que veio pro nosso sistema:
- Estampas com relevo: escudo, número, patrocínio, nome e marca saltam 0,5 mm e brilham mais (`estampa` no shader).
- Gola redonda: a MALHA agora é recortada em gola redonda alta (`no_decote`); a gola V é aberta no shader por cima. `Uniforme.gola: 'v' | 'redonda'`. A pele continua recortada pelo V (`no_decote_v`).
- `Uniforme.capitao`: braçadeira no braço esquerdo, com relevo.
- Marca fictícia ("Ó") na barra da perna direita do calção (`texMarca`); sanfona do meião no tornozelo.
- Laboratório com fundo cinza neutro de estúdio.
Falta: `gola` e `capitao` ainda não têm controle na tela do Player Lab nem campo no DNA.

**Nona passada 21/11 (anatomia conferida SEM ROUPA):** o corpo passou a ser fotografado nu em frente/lado/costas antes de vestir (`--nu` + render de bancada do Blender; script em scratchpad/nu/foto.py — vale trazer pro repositório). O que a foto mostrou e foi corrigido: tronco em tubo → caixa torácica larga e funda (`torso-scale-horiz` 0,6, `-depth` 0,3), ombro em cima dela; pescoço em cone → afinado (`neck-scale-horiz-decr`, `measure-neck-circ-decr`); coxa sem massa e panturrilha maior que a coxa → `measure-thigh-circ` 0,3 + profundidade da coxa 0,3, panturrilha 0,1; quadril sem afinar; cintura firme (0,42); peso geral 0,64/0,58/0,52. Medida impressa: coxa/altura 0,32 (referência 0,30).
- `posturaDeAtleta` (postura.ts): no parado a coluna alta estende 2° e a clavícula sobe e recua — ombro reto.
- Com o corpo maior: manga 1,3 cm fora do braço, meião 1,1 cm, mais pele recortada sob o calção; a pele dentro do decote V não escurece mais com o pano da gola redonda.
- Player Lab: `uniform.gola` e `uniform.capitao` no DNA (validados) e na aba Uniforme.

**Décima passada 21/11 (alvo do fundador: imagem "MELHORADO" + lista do Gemini):** comparado peça por peça com a imagem-alvo. Ferramenta nova: `scripts/atleta3d/foto_perto.py` (close de bancada do Blender em qualquer ângulo, com `--pose` do parado) — a geometria da roupa passa a ser conferida sem navegador.
- **Chuteira de jogo** (`chuteira_de_jogo` no gerador): o calçado do pacote é um tênis de cano alto. Cano cortado a 8,2 cm (`Z_CANO`), boca alisada, bico mais baixo e afilado, 10 travas por pé (somem na grama com o pé plantado). Shader: cabedal preto, sola/contraforte brancos, cunha lateral própria (não é marca de ninguém), cadarço, costura do bico. Preta é o padrão (`chuteira`/`chuteira2` continuam mandando).
- **Meião entra na chuteira:** a malha de pele não existe abaixo de ~15 cm, então o cano do meião é construído em anéis até 4,8 cm, afinando pro tornozelo e seguindo o osso do pé. A boca de cima agora morde a perna (antes ficava a 15 mm da pele, tubo solto).
- **Definição muscular pintada** (`definicao_muscular`): o sulco entre músculos escurece na cor por vértice da pele (até 30%, rosto e mão fora). A perna deixou de ser lisa.
- **Calção:** pernas nascem encostadas (`FENDA` 0,5 mm) e a parede de dentro segue mais o quadril até a barra (sem vão escuro entre as pernas no parado).
- **Braço de jogador parado** (`bracosDeAtleta`, postura.ts): cada osso do braço é mirado numa direção de repouso (braço junto do corpo, antebraço à frente, punho reto). Substitui `soltarBracos` no jogo, no laboratório e no Player Lab. `relaxarMaos` fecha 0,45 (somado ao repouso do gerador virava garra).
- **Goleiro:** manga longa nunca mais de 1,6 cm além do braço (não faz balão).
- **Pele em 2048 px** (`Uniforme.peleAlta`, arquivos `pele_<pele>_2k.jpg`): só laboratório e Player Lab; a partida fica na de 1024.
- **Laboratório no gramado** (`cenario3d.ts`): grama com faixas e fundo de estádio à noite desenhados em canvas; `?estudio=1` volta ao cinza.
- Metas do Gemini conferidas: "ombro/altura 0,26" vale pra largura com deltoide; a nossa régua mede outra coisa (0,29 com o deltoide somado) e o manequim já está na proporção — não mexi. "Decimar 40–50% e normais ponderadas" já é o que o gerador faz. "< 24 mil polígonos": hoje ~22,8 mil sem cabelos extras.

### Décima primeira passada 21/11 — olhos e cílios (material CC0 novo)

Pesquisa: **não existe cabeça escaneada em CC0** (Ten24/3D Scan Store = uso não comercial; o resto é pago). Do MakeHuman (CC0) entrou o que ajuda o rosto:
- **Cílios** (`eyelashes01` do pacote base, 184 faces, material `cilios`, textura `cilios.png`): seguem piscar/apertar e os morphs do rosto. O gerador **encurta** (em cima 45%, embaixo 20%) — do tamanho original liam como rímel. Os do pacote Eyelashes 01 (Mindfront) têm 8–15 mil faces: não servem pra celular.
- **Íris por jogador**: `Uniforme.olhos` / `appearance.olhos` no DNA (opcional; vazio = castanho) → `texturas/olhos_<cor>.jpg` (castanho, castanho_claro, mel, verde, azul, cinza; 512 px). A fábrica sorteia por pele, com sorteio à parte (não mexe na sequência do elenco); olho claro só em pele clara. Painel "Olhos" no Player Lab.
- Baixados e **não usados**: barbas em malha (Bodyparts 05) e cores de cabelo (System hair materials 01). Pacotes ficam fora do git (scratchpad).
- Na partida a cor dos olhos ainda é castanho pra todos (só o DNA aprovado leva cor).
- Visto de perto e ainda aberto: gola serrilhada no ombro esquerdo, pele vazando no ombro direito, placa reta do afro na têmpora.

### Décima segunda passada 21/11 — gola contínua e mão

- **Gola**: a linha da boca trocava da frente pras costas num plano (degrau de 4 cm no lado do pescoço = serrilhado no close). Agora é uma função contínua (`_linha_da_gola` no gerador, mesma conta em `dGola` no shader): mistura frente→costas numa faixa de 5 cm, costas `pescoço − 3 cm + 60·dx²`, teto em `pescoço + 4 mm`. A malha passa 1,2 cm da linha (quem corta é o shader). Mexeu num, mexe no outro.
- Pele atrás da gola: fica só 1,5 cm por dentro (3,5 cm furava o pano no trapézio).
- **Mão** (`relaxarMaos`, padrão 0,6): além de curvar, a base de cada dedo gira pro dedo médio e o polegar pro indicador — sai do leque espalmado.
- Aberto: entalhe pequeno no ombro direito de frente; placa do afro na têmpora; chute e corrida não revistos com a gola nova.

### Décima terceira passada 21/11 — cabelo

- A textura do fio é quase preta; multiplicada pela cor do jogador virava mancha chapada. Agora ela só dá o **desenho** do fio: o shader normaliza a luminância pela faixa p10–p90 de cada corte (`FAIXA_DO_FIO` em `uniforme3d.ts`, medida em linear) e a cor é a do jogador (×0,55 a ×1,7). Corte novo = medir a faixa e pôr na tabela.
- Crespo (`afro01`): fosco (rugosidade 0,95) e contraste menor — com brilho, as placas do corte apareciam na têmpora.
- `cabelo_<corte>_1k.png` (1024 px, ~1 MB cada) só com `peleAlta` (laboratório e Player Lab); a partida segue com 512.
- Aberto: goleiro com degrau na gola perto do queixo e retângulo claro na mandíbula; cabelo sem brilho anisotrópico; borda do corte é recorte duro.

### Décima quarta passada 21/11 — PORTE (fundador: "tronco gigante", "costas de fisiculturista")

Medido antes: ombro 29% da altura (a régua do próprio arquivo pedia 25–26%), quadril 61% do ombro, 8,6 cabeças. Agora: **ombro 25%**, **quadril 67% do ombro** (alvo do Gemini 64%), **cintura/quadril 0,90**, 8,2 cabeças.
- Saiu `torso-scale-horiz-incr`; `measure-shoulder-dist` = `t.ombro − 0,10`; dorsal 0,45 → 0,08; V 0,35 → 0,12; peitoral 0,85 → 0,5; deltoide 0,4 → 0,2; músculo geral −0,05/−0,06 por porte; quadril mais estreito; cabeça +0,5; braço um pouco mais cheio.
- Camisa: nos lados cai quase reta (afina 0,10), atrás acompanha (0,26), na frente volta pro abdômen (0,55) — reta em toda a volta dava barriga falsa de perfil.
- Boca do meião e da manga: entram as faces além da boca e o excesso é achatado nela (borda reta; antes seguia os triângulos grandes da pele). Elástico do meião morde 2 mm (6 mm furava atrás).
- Clavícula sobe 0,07 (0,14 fazia ombro em bola no corpo enxuto). Calção com barra mais solta.
- `OLE_ALVOS` / `OLE_FENO` (variáveis de ambiente) sobrepõem alvos e fenótipo pra estudar proporção sem editar o arquivo; `foto_corpo.py` fotografa o manequim.
- 🔴 Erro pego no caminho: uma regeneração saiu SEM alvos (linha `info["targets"]` presa num `if`). Agora há `assert len(info["targets"]) > 30`.
- Ainda diferente do alvo: rosto e pele (o alvo é imagem de IA), coxa e braço menos cheios, calção mais curto.

### Modelo comprado (21/11) — "Soccer Player - Rigged" (CGTrader, vendedor Hisenberg, US$ 14,99)

Pasta original (288 MB, mais o .zip de 273 MB ao lado; **não pode ir pro git nem pro deploy**): `arte-comprada/soccer-player-rigged-…/` (movida de `public/` em 21/11 e ignorada no git: dentro de `public/` o build do Vite a copiaria pro site).
- **O que é:** 9 peças soltas (cabeça, 2 braços, 2 pernas, 2 chuteiras, camisa, calção), ~22 mil triângulos, 5 texturas de 2048 px só de cor (sem relevo), sem pele por baixo da roupa, sem morphs, sem animação. Cabelo e barba são pintados na textura da cabeça. Os nós internos se chamam `Retopo_tripo_node…` (malha gerada por IA e retopologizada).
- **Esqueleto:** 60 ossos no padrão Auto-Rig Pro (`root.x`, `arm_stretch.l`…), pose T, escala 0,01.
- **Conversão:** `scripts/atleta3d/converter_comprado.py` → `public/partida3d/comprado/jogador01.glb` (6,5 MB, texturas 1024): metros, ossos renomeados pra `mixamorig:*`, ossos de torção fundidos no principal, materiais OPACOS (vinham com alfa ligado: no navegador o rosto "rasgava"), braço/coxa recortados por dentro da roupa.
- **Prova:** `/dev/atleta?comprado=1&perto=4` — as nossas animações (parado, corrida, chute) rodam nele sem ajuste no redirecionador.
- **Falta pra virar padrão:** cor de uniforme por time (hoje pintado na textura), número/nome/escudo, tom de pele e cabelo, rosto vivo (não tem morphs de piscar), variedade de cabeças (uma só), luva de goleiro, medir no celular. Conferir a chuteira (desenho de chevrons que lembra marca) e a licença pra jogo web.

**21/11 (noite) — o comprado veste o uniforme do jogo.** O conversor agora tira a textura de camisa e calção, corta a perna na boca do meião (0,476 m) e grava os MARCOS do corpo nos extras; os materiais saem como `camisa`, `calcao`, `meiao` e o shader de uniforme pinta cor, listra, número, nome e escudo. Arquivo: 1,3 MB. A boca da gola do shader passa acima da borda da malha (não há peito por baixo: nada pode ser recortado). No Player Lab virou o porte `comprado` (`types/dna.ts`, `character/atleta.ts`); `/dev/player-lab?jogador=john` abre o JOHN nele. Sem rosto editável, sem cortes de cabelo, sem tom de pele, chuteira com a textura do vendedor.

### PADRÃO JOHN (21/11, decisão do fundador: "ele é o nosso padrão de qualidade")

Os jogadores novos partem do corpo comprado convertido (`public/partida3d/comprado/jogador01.glb`, porte `comprado`).
- **Feito:** uniforme do jogo (cor, listra, número, nome, escudo, patrocínio); tom de pele (`tomPele` multiplica só o que é pele na textura — olho e dente ficam); cor de cabelo/barba (`corCabelo` pinta o que é escuro na textura da cabeça); chuteira na cor do time (padrão preta — some o desenho de chevrons); altura por escala. Código: ramo `comprado_` em `vestirAtleta` (`uniforme3d.ts`).
- **Elenco de teste:** `/dev/atleta?padrao=6` — seis jogadores do padrão lado a lado (`perto=0..5` aproxima).
- **Limite real:** é UMA cabeça. Mudar tom e cabelo dá seis variações do mesmo rosto, não seis pessoas. Rostos diferentes = outras cabeças (os outros modelos do mesmo vendedor trazem a cabeça como peça solta) ou transferir os controles de rosto do Player Lab pra essa malha (não feito).
- **Não feito:** fábrica do Player Lab sorteando no padrão; goleiro (luva, manga longa); piscar/expressão; corte de cabelo (é pintado); tom escuro ainda puxa pro avermelhado; medir no celular; trocar o corpo da partida real.

**21/11 (noite) — rosto editável no padrão JOHN.** O conversor transfere os 64 controles de rosto do Player Lab (`f_*`) da nossa cabeça gerada (`public/partida3d/atletas/medio.gltf`) pra cabeça comprada: alinha as duas por topo, ponta do nariz e largura nas orelhas, e cada ponto herda o deslocamento dos 4 vizinhos mais próximos. Arquivo: 1,7 MB. Os presets e deslizadores do Player Lab passam a valer no porte `comprado`; `/dev/atleta?padrao=6` dá um preset a cada jogador. **Resultado honesto:** a estrutura muda (estreito, mandíbula larga, alongado) sem rasgar a malha, mas de perto ainda lê como o mesmo homem — olho, sobrancelha, barba e cabelo são a mesma pintura. Identidade de verdade pede outras cabeças; a deformação multiplica cada uma.

**21/11 (noite) — a fábrica gera no padrão JOHN.** `LOTE_JOHN` (`player-factory/fabrica.ts`): todo atleta no porte `comprado`, uniforme amarelo e preto com OLEFOOT; sorteia preset de rosto + variação, tom de pele (8 tons, `TONS_JOHN`, escuros pouco saturados pra não avermelhar), cor de cabelo/barba coerente com o tom, altura (1,79 ± 5,5 cm) e medidas pela metade. A tela da fábrica abre nele; "Randomizar" mantém quem é do padrão no padrão. `/dev/atleta?padrao=6&semente=N` mostra o lote que a fábrica gera. Teste novo em `test:player-lab` (16).

**21/11 (noite) — goleiro no padrão JOHN.** `converter_comprado.py … --goleiro` → `public/partida3d/comprado/jogador01_goleiro.glb` (1,7 MB): do braço dele saem a MANGA LONGA (cópia 6 mm pra fora até o punho, material `camisa`) e a LUVA (a mão 8 mm pra fora, material `luva`); a pele do braço sai. Porte `comprado_gol` no Player Lab; `LOTE_JOHN` sorteia 1 goleiro a cada 11, com uniforme próprio (verde liso, luva clara). `/dev/atleta?padrao=3&gol=1&clip=goleiroParado` mostra só goleiros. Aberto: luva lisa (sem relevo de juntas), defesa/queda não revista de perto.

**21/11 (noite) — a PARTIDA usa o padrão JOHN.** `mixamo3d.ts`: `PADRAO_JOHN` (ligado; `VITE_ATLETA_ANTIGO=1` volta aos corpos gerados). Carrega 2 arquivos (linha e goleiro, 1,7 MB cada) em vez de 4 (3,7 MB cada); os três portes de linha dividem arquivo e clipes. Por jogador, pelo sorteio do id: tom de pele e cor de cabelo (`TONS_JOHN`), um preset de rosto (os morphs de rosto NÃO são podados nesse padrão) e altura (±4%, goleiro +4%). DNA aprovado e vinculado continua mandando. Visto em `/dev/3d` (câmeras Close e TV, 60 qps neste Mac). Não visto: partida LEGACY real, celular.

🔴 **21/11 — pose deformada na hora da escolha (fundador viu).** Os ajustes de postura (`posturaDeAtleta`, `bracosDeAtleta`, `nivelarCabeca`) giram ossos por cima do mixer, mas o mixer do three só reescreve um osso quando o valor da animação muda. Com o tempo parado (decisão, pausa) ele não reescrevia e o ajuste ACUMULAVA quadro a quadro: ombro na orelha, coluna torta. Correção: `animarSemAcumular(raiz, mixer, dt)` em `postura.ts` devolve os ossos ao que a animação deixou antes de atualizar o mixer. Partida, laboratório e Player Lab atualizam o mixer por ela — **nunca `mixer.update` direto onde há postura**. O erro existia desde que a postura entrou; não era do corpo novo.

## ELENCO JOHN fixo (21/11)

Fundador, vendo a fila da fábrica (`/dev/lab-3d?padrao=6`): "eles ficaram legais, podemos utilizar eles criando verdadeiramente no game".

- `scripts/atleta3d/fixar-elenco-john.mts` congela o sorteio da fábrica em `src/player-lab/player-dna/elenco-john.json`: 30 de linha + 4 goleiros (15 + 2 por time). Rodar de novo troca a cara de todo mundo — só com decisão do fundador.
- `src/player-lab/player-dna/elenco.ts` (`Escalacao`): numa partida, cada jogador sem atleta próprio vinculado é UMA pessoa do elenco, sem repetir dentro do time; o mesmo jogador começa sempre na mesma pessoa.
- `mixamo3d.ts` (`dnaDe`): vínculo do Player Lab primeiro, elenco fixo depois. Só visual: pele, cabelo, rosto, altura. Uniforme, número e nome nas costas seguem o time e a ficha.
- NÃO feito: a pessoa não fica gravada na ficha do jogador no servidor (precisa de migration — decisão do fundador). Enquanto isso a ligação é por sorteio estável do id; se dois do mesmo time caem na mesma pessoa, o segundo anda para a próxima livre, e aí depende da ordem em que entram em cena.
- Teste: `npm run test:player-lab` (17), caso "ELENCO JOHN fixo".

## Cortes de cabelo no JOHN (21/11)

- O cabelo do JOHN vem pintado na cabeça (raspado). `converter_comprado.py` agora traz os cortes em peça dos atletas gerados (`cabelo_<corte>` de `atletas/medio.gltf`), pelo mesmo alinhamento do rosto, colados no osso da cabeça. A distância ao couro é comprimida (`OLE_APERTO`, 0,55): como vinham, liam como capacete. A textura do fio não entra no arquivo: o jogo carrega a compartilhada (`atletas/texturas/cabelo_<corte>.png`).
- Julgados de perto: ficaram **short01, short04, afro01, culturalibre_hair_02** (+ o raspado pintado = `careca` no DNA). Fora: short02 (capacete, franja serrilhada), short03 (franja no olho), long01 e ponytail01 (peruca). `OLE_CORTES` troca a lista.
- Arquivos: `jogador01.glb` 1,7 → 2,3 MB; goleiro idem.
- Fábrica: corte sorteado por tom (`CORTES_JOHN`), em sorteio à parte e FORA da assinatura de repetidos — as 34 pessoas do elenco fixo ficaram idênticas, só ganharam corte (conferido campo a campo).
- Player Lab: no porte JOHN o painel mostra só esses cortes; "careca" aparece como "Raspado".
- Laboratório: `/dev/atleta?padrao=8&cortes=1` põe um corte por jogador, na ordem.
- Defeitos conhecidos: careca de verdade não existe (o raspado é o mínimo); cabelo loiro deixa a íris amarelada (a cor do cabelo pinta todo pixel escuro da cabeça — já era assim antes dos cortes); culturalibre tem um degrau pequeno na franja.

## Portes do JOHN (21/11)

- `PORTES_JOHN` em `src/player-lab/body-engine/corpo.ts`: magro, atlético (o dele) e forte, pelas medidas do Body Engine (escala na inversa de repouso do osso — a roupa dele acompanha porque é pesada nos mesmos ossos). Lista à parte de `PRESETS_CORPO`: entrar naquela mudaria o sorteio de quem já foi gerado.
- Forte = ombro, braço e perna; tórax quase parado e cintura igual (régua do fundador: atleta, não fisiculturista). Primeira versão (±0,3 a 0,8) quase não se lia; os valores atuais usam o curso quase todo.
- Fábrica: porte em sorteio à parte (linha 3 magro : 4 atlético : 3 forte; goleiro puxa pra atlético/forte). Elenco fixo regravado: 12 atléticos, 10 fortes, 8 magros na linha; conferido que nada além do porte mudou.
- Player Lab: no JOHN, "Tipo físico" mostra os três portes dele. Laboratório: `/dev/atleta?padrao=3&portes=1` põe a mesma pessoa nos três.
- Não visto: os portes em movimento de perto (chute, carrinho) e na partida.

## Barba do JOHN (22/11)

- A pintura da cabeça dele É a barba cheia. `scripts/atleta3d/barba_john.py` (Blender + numpy) gera `public/partida3d/comprado/cabeca_lisa.jpg` (106 KB): a região da barba preenchida com a pele em volta + grão de pele do pescoço; boca e narinas ficam, a costeleta afina. Coordenadas da textura 1024 dele (outro modelo comprado precisa das suas). Rodar de novo se o conversor trocar a textura da cabeça.
- Shader (`uniforme3d.ts`, ramo `comprado_cabeca`): mistura a pintura com a lisa por região da textura — sem, por fazer (pescoço limpo), cheia, cavanhaque (elipse boca+queixo), bigode. A densidade do DNA regula a mistura (não é enfeite). Sem `barba` no uniforme (jogador sem DNA) fica a pintura dele.
- Fábrica: barba em sorteio à parte (`semente ^ 0xba7ba`; 3 sem : 3,5 por fazer : 2,5 cheia : 1,5 cavanhaque : 0,5 bigode) e FORA da assinatura no JOHN. Elenco fixo regravado: 14 por fazer, 9 sem, 7 cheia, 4 cavanhaque; conferido que nada além da barba mudou.
- Laboratório: `/dev/atleta?padrao=5&barbas=1` (a mesma pessoa nos cinco; `&quem=K` troca a pessoa).
- Atenção: DNA do JOHN salvo antes disso tinha `estiloBarba: 'sem'` e aparecia de barba cheia; agora aparece sem barba.
- Defeitos conhecidos: contorno fino escuro sobre o lábio de cima no rosto sem barba (de perto); a pele inventada é mais lisa que a bochecha dele (sem sardas). Não visto: na partida, no celular, com cada tom de pele, a tela do Player Lab.

## Olhos e sobrancelha do JOHN (22/11)

- Também são pintura da cabeça dele; o shader (`uniforme3d.ts`, programa `padrao-john-rosto`) trata por posição na textura 1024.
- Olhos: a íris (dois círculos de ~6 px na pintura) recebe a cor do DNA (`IRIS_JOHN`, cores pouco saturadas — as primeiras ficaram neon); pupila e brilho ficam. Na região do olho não entram mais o tom de pele nem a cor do cabelo (corrige a íris amarela dos loiros).
- Sobrancelha (`appearance.sobrancelha`: fina | vazio = a dele | grossa; só o JOHN lê): fina mistura com a `cabeca_lisa.jpg` (que agora sai sem sobrancelha também); grossa escurece a franja do pelo.
- Fábrica: olhos por tom (`OLHOS_JOHN`, claro só em pele clara) e sobrancelha (5 média : 2,5 fina : 2,5 grossa), sorteios à parte. Elenco fixo regravado: 23 castanho, 10 castanho-claro, 1 verde; 19 média, 8 fina, 7 grossa; nada além disso mudou.
- Player Lab: "Sobrancelha" aparece só no JOHN; "Olhos" agora vale pra ele. Laboratório: `/dev/atleta?padrao=5&rostos=1&quem=K&perto=i`.
- Limite: a pele, as sardas, o nariz e a boca PINTADOS continuam os do JOHN em todos. Rosto pintado de outra pessoa só com outra cabeça comprada/autorizada.
- Não visto: na partida, no celular, a tela do Player Lab.

## Câmera do gol (25/11) — fundador: "quando saiu o gol a câmera não acompanhou"

Medido em 78 gols de 40 partidas do motor passando pelo diretor (`scripts/medir-camera-3d.mts`, portão `npm run test:camera-3d`) e conferido no palco de verdade (`/dev/3d-partida`, amostrando plano, câmera e bola a cada 100 ms).

| Defeito | Antes | Depois |
|---|---|---|
| Replay com a bola fora do quadro | 100% dos gols (34% dos quadros: o último terço era a rede vazia) | 0 |
| Chute visto de cima (o 3D entrava com o gol e ainda estava no mergulho) | 6,4% | 0 |
| Chute de fora da área / bola parada filmado da transmissão, a ~50 m | 3,8–10% | 0 |
| Bola fora do quadro no chute | 7–9% dos quadros | 0 |
| Câmera voando pelo campo no meio da jogada | 19% dos gols (3D já em cena) | 0 |

O que mudou (`diretor3d.ts`, salvo indicação):
- **Chute detectado** (bola sem dono, >12 m/s, na reta do gol que o time ataca): corta pra trás do gol na hora, de qualquer distância e até do meio do mergulho.
- **Mergulho curto** (0,9 s) quando o 3D entra com o gol já correndo; começa em cima da bola (tela em pé).
- **O olhar segue a bola mais rápido que o corpo da câmera** nos planos de perto.
- **Atrás do gol só no ataque** de quem tem a bola, e o gol filmado (`ladoDoGol`) não troca a cada toque do rival. Cena remontada ou troca de gol = corte seco; voltar pra transmissão também é corte.
- **Decisão do manager**: a câmera segue a bola até ela chegar a 10 m do craque; só então gira em volta dele.
- **Close no autor do gol** que a partida informa (gol de primeira: o último dono era quem cruzou).
- **Replay**: câmera de trás da rede mais recuada e baixa, olhando o campo através do gol; a beira do campo é escolhida uma vez, do lado onde a jogada termina (`zDaBeira`). `filme.ts`: o replay para 0,3 s depois de a bola entrar (antes, 0,7 s de bola parada) e liga um quadro no outro (era ~5 imagens por segundo, com os corpos do 3D parados deslizando).
- `encenacao.ts`: as faixas de cinema cobrem a jogada inteira do gol de bola parada (acabavam antes do chute).

Não visto: uma partida inteira no 3D com isso, celular, o corpo dos atletas no replay suavizado (só a conta de posição e velocidade). A jogada do gol continua comprimida em 4,2 s (bola a ~35 m/s no replay de jogada longa).
