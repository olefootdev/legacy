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
- **Ligar:** `VITE_MOMENTOS_3D=1` liga pra todos. `?3d=1` ou `?3d=0` na URL liga ou desliga só naquele aparelho, e fica lembrado. Sem WebGL 2, o 3D nunca liga. Hoje está **desligado por padrão**.
- **Custo:** o three.js vem num pedaço à parte (`naPartida`, 173 KB gzip), baixado só com o 3D ligado, mais o `jogador.glb` de 2 MB.
- **Falta:**
  - modo **Clipe 60**;
  - ver numa partida de verdade, logada, no celular;
  - medir fps no aparelho fraco (Fase 6).

### Fase 5 — O retrato que respira (≤ 1 semana) · substitui a cabeça 3D (decisão 19/11)
- Admin gera, uma vez por retrato, o mapa de profundidade (Depth Anything v2) e guarda junto da arte.
- Painel do gol/decisivo: retrato grande com movimento 2,5D suave, luz do estádio, nome e fase.
- Boneco 3D de cada lenda com cabelo e pele escolhidos pelo retrato (biblioteca de cabelos).
- Comemoração assinatura da lenda com HY-Motion (offline) → animação ligada ao card.

### Fase 6 — Celular de verdade + volta diária (1 semana)
- Níveis de qualidade automáticos (alto/médio/2D), Telegram Mini App, iPhone sem trava de rotação.
- Telemetria: momento visto/pulado, fps p10, tempo até o 3D.
- Gancho diário: notificação "seu gol em 3D da noite passada" → abre o filme do momento (Liga Global, partidas contra o seu time).

### Depois do BETA
- Cabeça IA pra todo jogador do elenco do manager (sob demanda, cobrado em OLE/EXP = consumo do token).
- Estádio do clube evolui com as Estruturas (arquibancada maior, telão) — progressão visível.
- Vídeo Runway da chegada de cada lenda.

---

## 7. Como medir se valeu
| Métrica | Meta BETA |
|---|---|
| Momentos 3D pulados | < 30% |
| fps p10 nos aparelhos reais | ≥ 25 |
| Partidas por manager ativo/dia | sobe vs. antes do 3D |
| D1 / D7 de quem viu um momento 3D vs. quem não viu | D7 maior |
| Filmes de gol abertos pela notificação | > 20% |

## 8. Riscos
| Risco | Resposta |
|---|---|
| Celular fraco engasga | Portão da Fase 0 + níveis de qualidade + recuo pro 2D |
| Arte gerada por IA com cara de "IA" | Estilo levemente estilizado (não fotorrealista) + freelancer na limpeza |
| Animação "deslizando" no chão | Ajuste de passada pela velocidade + sincronia do chute com a cadeia |
| 3D tirar o foco da decisão | Toda cena 3D termina numa escolha ou numa consequência dela |
| Licença do HY-Motion / assets | Conferir licença antes de usar em produção |

---

## 9. Onde entra (confirmado 19/11)
`/match/ao-vivo` → `MatchAoVivo` (`src/pages/MatchQuick.tsx:649`) → `MatchQuickEngaged aoVivoInicial` = a **Partida Viva / LEGACY** (palco PixiJS em `src/partidaViva/`). Também abre pela LEGACY LEAGUE (`?liga=`). É aqui que os momentos 3D entram. A Partida Rápida (`/match/quick`) fica como está.

## 10. Lendas vivas — o rosto e o jeito de quem vendemos

Banco em 19/11: **26 cards de lenda, todos com retrato** (Palhinha 92/93/97, Gonçalves 93/95/98, Adauto, Cocito, Johnson, Nem, William, Juca…). **Lugano não está cadastrado.** Em `card_sales` só há 4 vendas registradas (Gonçalves98, 1 comprador) — as ideias abaixo existem pra **fazer vender**, não só pra enfeitar.

### 10.0 ✅ DECISÃO DO FUNDADOR (19/11): partida 3D, rosto fica no retrato do card
- **Estádio, jogadores, câmeras e lances em 3D: sim** (Fases 0–4 e 6 seguem).
- **Rosto 3D: não agora.** Na câmera de transmissão o rosto tem poucos pixels — quem identifica o jogador é **camisa, número, cabelo, tom de pele e o nome** em cima dele. Cabelo e pele do boneco são escolhidos pra lembrar o retrato (ex.: Palhinha = cabelo escuro cacheado).
- **No gol (e no decisivo), abre o rosto grande:** o retrato do card (2:3, a arte que já existe e a lenda já aprovou) num painel por cima do 3D, com **leve movimento 2,5D** — a profundidade por IA testada em 19/11 fica muito boa em ângulos pequenos (±10°), que é exatamente o uso aqui. Custo zero por jogador; o mapa de profundidade é gerado uma vez e guardado junto do retrato.
- **Durante o momento 3D:** ficha redonda com o rosto (`portraitTokenUrl`) flutuando sobre o protagonista.
- A Fase 5 deixa de gerar cabeça; vira **"o retrato que respira"** (abaixo). Cabeça 3D só volta se o BETA tracionar.

### 10.1 (adiado) O rosto 3D — caminho caso volte
As lendas estão vivas e são parceiras (têm `beneficiary_user_id`). Isso muda tudo: não precisamos adivinhar o rosto a partir de uma foto.

| Qualidade | Como | Custo |
|---|---|---|
| ⭐⭐⭐ | **Sessão de 5 min com a lenda:** vídeo do celular girando em volta da cabeça (ou 15–20 fotos) → reconstrução (KeenTools FaceBuilder, Polycam/KIRI, ou imagem multi-vista→3D no Tripo/Hunyuan3D) → cabeça leve de jogo | US$ 0–50 + 1–2 h de ajuste por lenda |
| ⭐⭐ | Só com fotos que já temos (retrato do card + 2–3 de arquivo) → imagem→3D | ~US$ 1–5 |
| ⭐ | Só o retrato atual → imagem→3D | centavos, resultado variável |

- **Estilo levemente estilizado, não fotorrealista.** Rosto real "quase certo" assusta (vale da estranheza); estilizado lisonjeia e combina com o DS.
- **Uma cabeça por fase:** Palhinha 92 (revelação) mais jovem, Palhinha 97 (expansão) mais velho — a IA envelhece/rejuvenesce a partir da mesma base. As 3 fases do card viram 3 rostos.
- **A lenda aprova antes de ir ao ar** (tela no admin: gira a cabeça, aprova/recusa).
- **⚠️ Contrato:** confirmar que o acordo com cada lenda cobre **imagem em 3D, movimento e voz** — não só a foto do card. Sem cláusula, não publica. Escudos de clube reais também ficam fora (uniforme genérico nas cores) até ter licença.

### 10.2 Ideias pra dar vida e vender mais
| # | Ideia | Por que vende | Custo |
|---|---|---|---|
| 1 | **Protagonista garantido:** com a lenda no seu XI, pelo menos 1 dos momentos 3D da partida é dela (close com o rosto). O diretor escolhe *qual* lance mostrar; o placar não muda | Ter o card = ver o ídolo em todo jogo | baixo (diretor já sabe o futuro) |
| 2 | **Comemoração de verdade:** a lenda grava a comemoração dela no celular → vídeo vira animação (Rokoko Vision/Move.ai ou HY-Motion como ajuste) | Só quem tem o card vê | ~US$ 0–30 por lenda |
| 3 | **Voz da lenda:** 20–30 frases gravadas pelo próprio atleta ("Bate colocado!", "É nosso!") tocando no decisivo e no gol | Emoção que nenhum outro jogo tem | 30 min de gravação |
| 4 | **Conselho da lenda no decisivo:** o `auto` (lenda como agente) aparece com o rosto: "Palhinha batia colocado" | Torna o card útil na decisão | baixo — já existe |
| 5 | **Lance Histórico:** o gol real mais famoso da lenda recriado em 3D (a cadeia escrita à mão) — edição limitada, vendida à parte ou bônus de quem tem as 3 fases | Produto novo pra vender, conteúdo pro Instagram | ~2–3 dias por lance |
| 6 | **Trajetória completa:** quem junta revelação + consolidação + expansão desbloqueia o filme 3D da carreira (3 clipes, 3 idades) | Motivo pra comprar as 3 fases | médio |
| 7 | **O NFT vira 3D:** o card on-chain ganha o busto 3D girando (GLB no `animation_url` do metadado) | Vale mais no marketplace, vira vitrine | baixo depois que a cabeça existe |
| 8 | **Desafio da Lenda (semanal):** o time da lenda, jogando pelo plano dela, contra os donos do card; prêmio em OLEFOOT; a lenda divulga | Volta toda semana + a lenda faz marketing (ela ganha royalty de 3%) | médio |
| 9 | **Câmera do Craque 3D:** replay de todos os toques da lenda na partida | Já previsto no filme; fica 3D | baixo |

Ordem sugerida: 1 → 4 → 3 → 2 (BETA), depois 7 → 5 → 6 → 8.

---

Fontes consultadas (nov/2026): comparativo de preços de IA 3D (3daistudio.com, docs.meshy.ai), WebGPU no iOS 26 e Three.js com recuo pra WebGL 2 (web.dev, appdevelopermagazine.com, vr.org), HY-Motion 1.0 (arxiv 2512.23464).
