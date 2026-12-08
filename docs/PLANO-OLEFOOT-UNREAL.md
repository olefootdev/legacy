# PLANO OLEFOOT-UNREAL — cinema no jogo, sem trocar o motor

Criado em 05/12/2026 · **para aprovação do fundador** · nada disto foi implementado ainda.

## A ideia em uma frase

**A partida ao vivo continua no navegador (three.js). O Unreal vira o nosso estúdio de cinema:** ele lê a mesma verdade
da partida (o MatchPlan) e devolve **vídeos e imagens** — o gol da rodada filmado como TV, a entrada do time, a taça,
o card do craque. O jogador vê Unreal sem precisar de uma placa de vídeo, e nós não pagamos royalty nem servidor de GPU por usuário.

---

## 1. O que a varredura encontrou no nosso 3D (hoje)

O 3D já existe e está ligado na partida (o CLAUDE.md ainda diz que não — está desatualizado). Ele **só desenha** a verdade:
servidor → MatchPlan → coreógrafo 2D (22 jogadores + bola, 10 vezes por segundo) → o palco 3D desenha o mesmo quadro.

| Já é forte | Onde está fraco (o que o olho percebe) |
|---|---|
| Estádio com 4 arquibancadas, placas de LED com "GOL", refletores | Grama lisa (uma textura listrada, sem brilho de corte nem desgaste) |
| ~9.000 torcedores em cards com humor (tensão, "uuuh", festa, ola) | Torcida em "figurinha" 2D; só noite, sem chuva/entardecer |
| Bola com gomos, brilho, giro e rastro; rede que estufa | **Nenhuma partícula**: gol sem confete, fumaça, sinalizador |
| JOHN com uniforme novo (tecido, estampa, caimento) nos 10 mais perto da bola | Câmera sempre longe (cabeça ≤ 12 px) — o detalhe do jogador não aparece |
| 59 animações Mixamo, pé travado no chão, mão do goleiro | Sem profundidade de campo, sem borrão de movimento no replay |
| 13 tipos de câmera (TV, atrás do gol, aranha, falta, grua do gol, replay) | Pé ainda patina nos giros (clipes de giro desligados) |
| Teto de desempenho medido (P95 ≤ 33 ms no celular) | Nunca medido num celular de verdade |

**Conclusão:** a base é boa. Falta *emoção visual* nos momentos certos — e é exatamente aí que o Unreal brilha.

## 2. O que a pesquisa mostrou (como os outros usam o Unreal)

| Jogo | Motor | O que tiramos dele |
|---|---|---|
| **Football Manager 26** | **Unity** (não Unreal), só no gráfico; a simulação continua deles | Ganhou com **câmera de TV, profundidade de campo, luz e clima na grama**, não com gráfico de FIFA. A crítica: "motor de partida ótimo, feio de ver". Lição: *contar a história do lance* vale mais que polígono. |
| **eFootball** | Unreal 4 → **Unreal 5.7** (atualização de 03/12/2026) | Sombras em alta, grama nova, respingo de água, grama voando no carrinho |
| **Rematch** (Sloclap) | Unreal 5 | Arte estilizada + animação feita à mão que se mistura no contato — **estilo bate realismo** com time pequeno |
| **UFL** | Unreal 5 | Free-to-play; detalhes técnicos não confirmados |
| **ESPN "Toy Story Funday Football"** | (Beyond Sports) | **Dados reais da partida viram desenho animado** — ganhou Emmy. É a nossa ideia: MatchPlan → filme. |
| **BBC Sport, FOX Sports** | Unreal na TV | Grafismo de transmissão: placar, linhas, estúdio virtual |

**Nenhum jogo de gerenciamento roda em Unreal.** O espaço de "manager com cinema de TV" está livre.

**O que o Unreal nos dá de útil:**
- **Sequencer + Movie Render Queue**: filmar uma cena e renderizar em vídeo **por linha de comando** (dá pra automatizar).
- **Lumen** (luz global) roda sem placa RTX; **Niagara** para confete, fumaça, chuva, sinalizador.
- **MetaHuman**: grátis até US$ 1 mi de receita, e desde a 5.6 pode ser usado fora do Unreal.
- **Game Animation Sample**: 500+ animações grátis — mas **tratar como só-Unreal** (não exportar pro navegador).

**Licença (o ponto que decide o desenho):** royalty de 5% só vale para produto que **leva o motor junto**, acima de US$ 1 mi.
**Vídeo e imagem renderizados não pagam royalty** (lido nos trechos da EULA; a página bloqueou leitura direta — confirmar com advogado antes de lançar).
Já o **Pixel Streaming** (rodar Unreal na nuvem e transmitir pro jogador) conta como distribuir o motor, custa ~US$ 1/hora **por jogador** e foi recusado no nosso próprio plano 3D. **Fica fora.**

## 3. O plano — 4 fases

### Fase 1 · "Noite de Final" — o salto no three.js (notebook, 2 semanas, já dá pra começar)

> **Status (05/12/2026): primeira versão rodando em `/dev/noite` (só página de dev).**
> - Entrada de câmera de fora pra dentro: cidade, fachada OLEFOOT acesa, passa por cima do teto e chega no túnel.
> - Times saindo do túnel inflável, perfilados na linha, hino de 5 s (som original, Web Audio) com mão no peito e close nos Genesis.
> - Mosaico OLEFOOT na arquibancada, fita de LED, gramado novo (faixas de corte, desgaste, chuva), climas noite/entardecer/chuva.
> - Desfoque na decisão; gol com fumaça, sinalizadores, papel picado e fogos.
> - Arquivos novos: `grama3d`, `clima3d`, `festa3d`, `entorno3d`, `cerimonia3d`, `somDaNoite` (em `src/partida3d/`).
> - Falta:
>   - boca cantando (o rosto digital não tem morph de boca);
>   - clipe de caminhada (eles entram trotando);
>   - ligar na partida real (`PartidaVivaPalco`);
>   - fps no Iris Xe: ~30 no jogo e ~14 no close do hino com 22 corpos.

Antes do Unreal, o que o jogador sente em **toda** partida, rodando no celular:

1. **Grama de estádio**: corte em faixas com brilho que muda com o ângulo da luz, marcas de desgaste na área e no meio.
2. **Gol com festa**: confete nas cores do clube, fumaça colorida atrás do gol, sinalizador na torcida, papel picado caindo na câmera.
3. **Momento de decisão em foco**: fundo desfocado (profundidade de campo) só quando o lance congela para o manager escolher.
4. **Replay com câmera de perto**: no replay, a regra dos 12 px não vale — aparece o JOHN com o uniforme novo.
5. **Clima**: chuva (brilho na grama, respingo na bola) e **entardecer** (céu laranja, sombra longa).
6. **Torcida da frente com corpo**: as 2 primeiras fileiras com bonecos 3D leves; o resto continua em card.

**Critério:** cada item ligado/desligado por URL, medido no `?medir=1` (celular ≤ 33 ms), fotos antes × depois.

### Fase 2 · "Biblioteca de Momentos" — os primeiros vídeos Unreal (máquina com GPU, 3 semanas)

Clipes renderizados **uma vez** e tocados como vídeo dentro do jogo — custo zero por partida:

| Momento | Onde aparece | Variações |
|---|---|---|
| Entrada do túnel + estádio de cima com sinalizadores | Antes da partida | dia / noite / chuva |
| Apito inicial (câmera de grua descendo no círculo) | Início | — |
| Comemorações (corrida para a torcida, deslize de joelho, abraço do time) | Depois do card do gol | 6 tipos |
| Apito final (vitória / derrota) | Fim | 2 |
| **Levantar a taça** com fogos e papel picado | Campeão | por competição |

Os uniformes mudam de cor **no próprio vídeo** (renderizamos uma camada com a máscara da camisa e o navegador pinta com as cores do clube) — um clipe serve para todos os times.
Vídeo curto (4–8 s), 1080p, ~1–2 MB cada, servido pelo Cloudflare.

### Fase 3 · "Gol de Cinema" — a verdade da partida filmada (4–6 semanas)

O momento "uau" do plano. **O gol que aconteceu na sua partida, filmado em Unreal como transmissão de TV.**

```
partida termina → servidor pega o lance do gol (MatchPlan + trilha dos 22 jogadores e da bola)
  → fila de render → Unreal (sem janela) monta a cena no Sequencer: estádio, JOHN com o uniforme do clube, Lumen, Niagara
  → 3 câmeras: TV, atrás do gol, câmera lenta do chute
  → vídeo de 10 s (MP4) → aparece no pós-jogo e no "Gol da Rodada"
```

- **Não é ao vivo**: fica pronto minutos depois. Começa só com o **Gol da Rodada** (1 por rodada da liga), não com todos os gols.
- A mesma trilha que o 3D do navegador já usa — **uma verdade só**, nada é inventado no vídeo.
- Vira conteúdo de rede social: **"Gols da Semana"** montado automaticamente.

**Critério:** um gol real de uma partida de teste, lado a lado: navegador × Unreal. Render ≤ 3 min por gol na máquina escolhida.

### Fase 4 · "Estúdio do Craque" — imagens premium (junto com a Fase 3)

- **Cards e retratos** dos atletas com luz de estúdio (MetaHuman ou JOHN + rosto Genesis), renderizados em lote como imagem.
- **Pôster da final** e capa da temporada.
- Volta a Etapa C do `PLANO-ATLETA-3D.md` (cabelo de fios, Game Animation Sample) — só dentro do Unreal, nunca exportado.

## 4. O que **não** vamos fazer

- ❌ Trocar o jogo para Unreal ou rodar Unreal na nuvem por jogador (Pixel Streaming): caro, royalty, latência.
- ❌ Exportar conteúdo marcado "UE-Only" (amostras da Epic, Quixel antigo) para o navegador.
- ❌ Mandar foto de atleta para GPU alugada ou serviço de terceiros.

## 5. A máquina (o que trava hoje)

O notebook (Iris Xe) **não aguenta Unreal de produção**: a pesquisa confirma o que vimos (cabelo travou a placa, Nanite/Lumen instáveis).
A Fase 1 roda nele. As Fases 2–4 precisam de uma destas:

| Opção | Custo | Observação |
|---|---|---|
| **Seu Mac**, se for Apple Silicon **M2 ou mais novo** | zero | Editor nativo desde a 5.2, Lumen funciona; MetaHuman Creator no Mac a partir da 5.7 (lido em trecho da Epic — testar) |
| PC com RTX 4070/4080 + 32 GB | compra (estimativa R$ 10–15 mil) | O mais previsível; vira o "servidor de render" do Gol da Rodada |
| GPU alugada por hora (máquina que a gente controla e apaga) | por uso | Só cenário e dados da partida; **rostos de atletas reais não sobem** — nesse caso o vídeo usa rostos genéricos |

## 6. Ordem e prazo

| Quando | O quê | Onde |
|---|---|---|
| Semanas 1–2 | Fase 1 (Noite de Final) | notebook |
| Semana 2 | Teste do Unreal no seu Mac (abrir, Lumen, render de 5 s) | Mac |
| Semanas 3–5 | Fase 2 (Biblioteca de Momentos) | máquina escolhida |
| Semanas 6–11 | Fases 3 e 4 (Gol de Cinema + Estúdio do Craque) | máquina escolhida + servidor |

## 7. Decisões que são suas

1. **Aprova o desenho** — Unreal como estúdio de vídeo/imagem, partida ao vivo continua no navegador?
2. **Começo a Fase 1 agora** no notebook?
3. **Qual é o seu Mac** (chip M1/M2/M3/M4, memória)? Se for M2+, testo o Unreal nele antes de pensar em comprar máquina.
4. **Gol de Cinema**: começar só com o Gol da Rodada (recomendado) ou já com o gol de cada partida do usuário (exige servidor de render ligado)?

---

### Fontes

- FM26 em Unity, novidades e crítica: wikipedia.org/wiki/Football_Manager_26 · footballmanager.com/fm26/features/where-storytelling-evolves-fm26s-match-day-experience · techradar.com/gaming/football-manager-26-review · opencritic.com/game/19479
- eFootball em UE 5.7: konami.com/efootball/en/page/v6/versioninfo_v6-20
- Rematch: unrealengine.com/developer-interviews/rematch-reinvents-football-using-unreal-engine-5 · UFL: gematsu.com/games/ufl
- ESPN/Beyond Sports: beyondsports.nl/nfl-toystory-funday-football
- Render por linha de comando: dev.epicgames.com (using-command-line-rendering-with-move-render-queue)
- Game Animation Sample: unrealengine.com/tech-blog/download-the-latest-game-animation-sample-project-now-updated-for-ue-5-8
- MetaHuman licença: metahuman.com/license · Mac: dev.epicgames.com/documentation/unreal-engine/macos-development-requirements-for-unreal-engine
- Royalty: pcgamer.com/unreal-engine-games-no-longer-owe-royalties-on-their-first-dollar1m-in-revenue · EULA: unrealengine.com/eula
- Pixel Streaming custo: forums.unrealengine.com/t/pixel-streaming-cost/660659 · Fab fora do Unreal: forums.unrealengine.com/t/ability-to-use-purchased-items-outside-of-unreal-engine/2370367
- Iris Xe: forums.unrealengine.com/t/support-status-of-intel-iris-xe/481132
