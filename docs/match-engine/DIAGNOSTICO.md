# Diagnóstico do match engine — OLEFOOT (06/12/2026)

Resposta à seção 5 do `OLEFOOT_MATCH_ENGINE_PROMPT.md` (fundador). Nada foi mudado para escrever isto. Os números vêm de:
- 200 partidas novas (sementes `entrada(2000…2199)`, motor de posses atual);
- 50 partidas da avaliação (`docs/AVALIACAO-50-PARTIDAS.md`);
- uma partida medida no navegador (`docs/ANALISE-CONTINUIDADE-E-3D.md`).

## O que foi lido

- **OLEFOOT:**
  - `server/smartfield/motor_posses.py` (motor), `comandos_ao_vivo.py`, `plano_salvo.py`, `decisivo.py`;
  - `server/src/routes/matchPlan.ts`, `server/src/lib/partida/placar.ts`;
  - `src/match/QuickPlanPlayer.tsx`, `src/pages/MatchQuickEngaged.tsx`;
  - `src/partidaViva/` (coreografo, jogadaReal, semBola, ritmo, relogio, PartidaVivaPalco);
  - `src/partida3d/` (momentos3d, naPartida, palco3d, mixamo3d);
  - `src/engine/runMatchMinute.ts`, `docs/PLANO-OLEFOOT-UNREAL.md`.
- **open-football** (Apache 2.0, em `../_refs`):
  - `match-engine-report.html`;
  - `engine/tick/` (driver, lifecycle, positions);
  - `teamplay/tactical/phase.rs` e `signals.rs`;
  - `player/strategies/*/states`, `processor.rs`, `player/state.rs`;
  - `ball/ball/` (flight, contest, restarts/stall);
  - `flow/result/highlights.rs`, `result.rs`;
  - `src/match/src/broadcast/`, `players/actors/` (strike, pre_roll);
  - `psychology/`, `teamplay/coach/stance.rs`, `calibration.rs`.
- **Openfoot Manager** (GPLv3, **só ideias**):
  - `docs/MATCH_SIMULATION.md`;
  - `sim-bench/src/` (targets, main), `engine/src/ai.rs`;
  - `ofm_core/.../familiarity.rs`, `turn/dormant.rs`;
  - os componentes de velocidade da partida.

### Correções ao prompt (o que a leitura mostrou diferente)

| O prompt diz | O que existe |
|---|---|
| "Unreal Engine embarcado" | O 3D do jogo é **three.js no navegador** (`src/partida3d/`). A Unreal 5.8 é usada **fora do jogo**: retarget das animações (Manny/GASP → `epic.glb`) e o plano de estúdio de vídeo (`PLANO-OLEFOOT-UNREAL.md`, não implementado). A seção 4 do prompt vale para o three.js hoje e para o estúdio Unreal depois. |
| `MatchEngine.ts`, `TacticalSimLoop.ts`, `BallSystem.ts`, `MatchTruthWorld`, Yuka/GOAP | **Removidos.** Sobram só citações em comentário. Ficaram `src/engine/runMatchMinute.ts` + `src/simulation/InteractionResolver.ts` (partidas de fundo e da liga, modo `auto`) e `src/yuka.d.ts` (só tipo). |
| open-football: coach "WasteTime → AllOutAttack" a cada 5 s | Não existe mais no código: virou uma **postura contínua de −1 a +1** (`teamplay/coach/stance.rs`), que modela o resto do jogo como Poisson. O relatório HTML deles está desatualizado. |
| open-football: "lapsos que se agrupam" | **Não implementado** (`mistake_memory_tick` é escrito e nunca lido). O agrupamento só vem da confiança que cai depois de um erro. |
| open-football: 78 estados | São **81**: goleiro 18, defensor 21, meio 22, atacante 20. |
| open-football: o HighlightSelector pesa tipo, drama e raridade | Escolhe **só por xG** (xG ≥ 0,075), com 5 por time e espaçamento de 1/45 da partida. Drama e importância são ideia do FM26, não do open-football. |
| A gravação traz "intenção" | O open-football **não grava intenção** (nem os passes). Grava trilhas a cada 30 ms, eventos e troca de estado. A intenção seria ideia nossa, e nós já temos: a cadeia do lance diz quem passa para quem. |

## A. Arquitetura e tempo

- **Onde está o loop:** `motor_posses.py`, `for minute in range(start_minute, 91)` (~linha 560). **O passo é 1 minuto = 1 posse.** Os dados do minuto vêm de `_rng(f"{seed}|{minute}")`. Nada depende de frame rate: é Python no servidor, sem tela.
- **Headless:** sim. `POST /api/match/quick-plan` → `match_simulator.simulate()` → `motor_posses`. Simula 90' em **19 ms (P50) / 23 ms (P95)** no PC. Meta do prompt: < 1 s.
- **Reprodutível por semente:** sim.
  - Mesma semente → mesmo plano.
  - Determinismo 100% na régua da partida.
  - `test:prova-de-causa`: "divergência antes do replan: 0".
  - Comandos e intervalo refazem o plano **a partir de m+1** com a mesma semente (`from_minute`). O passado não muda.
- **Quem decide a posição dos jogadores na tela:** o **coreógrafo 2D** (`src/partidaViva/coreografo.ts`), com passo fixo de 10 Hz e desenho interpolado.
  - Ele é **determinístico pela semente** e só encena o plano: o placar é `golDoLance(lance, escolhas)` (`placar.ts`), conferido pela custódia no servidor.
  - O 3D (`mixamo3d.ts`) desenha a posição do coreógrafo. A raiz do corpo vem do 2D e a animação ajusta só membros (pé travado, IK).
  - **Nenhuma física da tela decide posse, desarme ou gol.** A regra de ouro 4 do prompt já é cumprida.
- **Compressão do tempo hoje:**
  - Cada minuto de jogo tem um **orçamento de tela**: `relogioMs` de 1.100 ms no modo Lances e 2.600 ms no Completo, ×1/2/4.
  - A posse do minuto é tocada nesse orçamento. Se não cabe, `cortarParaCaber()` (`jogadaReal.ts`) **toca só o fim** dela.
  - Lances e decisões sempre a 1× (`velocidadeDaHora`).
  - **É a filosofia FIFA (relógio acelerado) sem a física em 1×**: a bola chega a 40–75 m/s para caber.
  - **O motor não modela o resto do minuto** (bola parada, segunda posse).

## B. Inteligência dos agentes

- **Máquinas de estado:** não há máquina de estados por jogador. A inteligência está em dois lugares.
  - **No motor (decisão):** na posse, cada ação do portador sai de um softmax com 10 opções: passe, condução, drible, lançamento, cruzamento, chute, recuo, recuo ao goleiro, apoio, tabela (`motor_posses.py` ~1030–1110). Os pesos vêm de:
    - atributos e cansaço;
    - a célula e o espaço dela (`sobra`/`espaco_em`);
    - o DNA do time;
    - a classe do jogador (SMART-PROFILE, `CLASSE_DECIDE`);
    - a urgência do placar e a leitura do placar (06/12);
    - os comandos (06/12: `BLOCO_DO_ESTILO`).
    - Cada ação vira um **duelo de atributos** (`_duelo`).
  - **No 2D (sem a bola):** `semBola.ts` dá **papéis** (apoio, profundidade, ultrapassagem, marca, cobertura, linha) a quem não tem a bola. `coreografo.tetoDoEsforco` decide quanto cada um corre.
  - **Grafo de transições (`.dot`):** não se aplica tal como no prompt. O equivalente auditável é o conjunto ação→ação do motor e papel→papel do 2D (ver Roadmap, Etapa 0).
- **Snapshot congelado:**
  - **Motor: sim.** A ocupação, a pressão, a linha de passe e o espaço por célula são calculados **uma vez por minuto**, antes da posse (`of_tab`, `def_atk`, `pressao_cel`, `espaco_cel`), e todos leem o mesmo mundo.
  - **2D: parcial.** `semBola` lê o passo atual; os corpos andam um a um no mesmo passo. Não medimos viés de ordem.
- **Fases de jogo do time:** **não existem como conceito.** Existem pedaços:
  - o bloco sobe e desce pelo DNA e pelo estilo (`ajuste_of`/`ajuste_def`, `BLOCO_DO_ESTILO`);
  - a "transição" está implícita (`roubou and passo <= 3`, contra-ataque);
  - o 2D tem altura de linha e recomposição pelo esforço.
  - Nenhum agente consulta uma fase única do time. As 8 fases do open-football (BuildUp, Progression, Attack, AttackingTransition, DefensiveTransition, MidBlock, LowBlock, HighPress) seriam a peça que une isso.
- **Anti-flicker:**
  - Motor: não precisa, porque decide uma ação por vez e não reavalia em tick.
  - 2D: **não há trava de compromisso** nos papéis de `semBola`. Um jogador pode trocar de papel a cada passo (100 ms). O open-football segura a reversão por 120–200 ms (`DecisionCommitment`).
- **Módulos ligados ao loop:**
  - **SmartField** (`smartfield_snapshot.json`): **não entra no motor de posses**. O motor tem a grade 3×3 própria.
  - **Skills** (`src/skills/skillEngine.ts`, `triggerChance`): **ligadas só ao GameSpirit** (partidas de fundo). No motor de posses as skills **só dão nome** às ações da cadeia (`nomear_skills`, `cadeia_lances.py`): não mudam nenhum duelo.
  - **GameSpirit:** resolve as partidas de fundo (`runMatchMinute`). Na Partida Rápida a narração vem do motor (`event_text`) e do analista (`analyst_beats.py`).
  - **Coach AI:** o adversário ausente joga por **regras salvas** (`plano_salvo.py`), sem reação automática.
  - **Este é o risco que o prompt aponta, e ele é real:** três camadas (SmartField, skillEngine, GameSpirit) não mexem no resultado da partida principal.
- **Rede anti-travamento:**
  - Motor: não trava por construção (cada minuto termina; `max_acoes` e `segundos < 55`).
  - 2D: há o laço que nunca morre (`PartidaVivaPalco`, "o campo travou no 16'"). A bateria (`bateria-partidas`) mede campo congelado (0) e corpos sobrepostos (0).

## C. Bola e contestos

- **Física da bola:**
  - No **motor não há física**: a bola é célula + ação.
  - No **2D** (`coreografo.ts`, `fisica.ts`) a bola voa em reta ou em parábola (`voo` com altura, `rola`), mas **sem arrasto, efeito nem atrito calibrados**.
  - No **3D** (`bola3d.ts`) a bola gira e quica para a imagem.
  - Comparação: o open-football tem gravidade, arrasto quadrático, Magnus, atrito no chão e quique (0,3) por tick.
- **Distâncias físicas:**
  - 2D: domínio a `BOLA_PERTO` (fisica.ts).
  - Régua do corpo 3D: 14% dos toques saem com o chutador a mais de 2 m da bola ("chute fantasma"), e 30% dos toques não têm golpe.
  - open-football: domínio 1,5 m, 50-50 a 0,6 m, bola "no pé" a 0,25 m.
  - **Não há uma tabela única de distâncias** entre motor, 2D e 3D.
- **Velocidade da bola:**
  - Duração do passe = distância/24 m/s, com mínimo de 0,35 s (`duracaoDaAcao`). O mínimo faz passes curtos andarem devagar e os longos pedirem 30–55 m/s.
  - Medido no navegador: voos a **40–75 m/s** quando o minuto aperta.
  - Real: passe 15–25 m/s, chute forte ~30 m/s. open-football: teto de 3,2 u/tick = 40 m/s só no chute mais forte.
- **Ordem de resolução:** dentro da posse ela é sequencial e única (ação → duelo → próxima). O teleporte da bola parada acontece na virada de minuto, e no 2D vira um **corte de transmissão** (`marcarCorte`).

## D. Credibilidade estatística — 200 partidas

Sementes fixas `entrada(2000…2199)`: forças 55–90, intensidade, DNA e clássicos sorteados. Script em
`scratchpad/stats200.py`; vira `bancada` na Etapa 0.

| Métrica (por partida) | Referência | Fonte da referência | OLEFOOT hoje |
|---|---|---|---|
| Gols | 2,56–3,12 (mediana 2,71) | **Medida**: openfootball CC0, Big 5, 14.534 jogos, 2014–24 (via OFM) | **2,41** ✗ baixo |
| Chutes (ambos) | 18–32 | *orientação* (sem fonte) | 20,4 ✓ |
| Chutes no alvo (sem bloqueados) | 45–50% | **Citada**: premierleague.com, 27/05/2024 | **33%** ✗ baixo |
| Posse do melhor time (força ≥ 10 acima) | 50–65% | *orientação* (nenhuma das referências tem meta) | **50,6%** (P90 56%) ✗ achatada |
| Passes certos | 75–88% | *orientação* (open-football) | **90%** ✗ alto |
| Passes por partida (ambos) | ~800–1.000 | *orientação* | **259** ✗ (uma posse por minuto) |
| Faltas | 18–28 | *orientação* | 20,2 ✓ |
| Amarelos / vermelhos | 3,39–5,27 / 0,12–0,27 | **Citada**: CIES Football Observatory, Monthly Report 57 (2020) | 3,07 ✗ / 0,18 ✓ |
| Escanteios | 8–14 | *orientação* | **6,5** ✗ |
| Vitória casa / empate / fora | casa 41,8–48,4% | **Medida** (openfootball CC0); empate e fora sem meta | 38 / **34** / 28 ✗ empate alto |
| Bola rolando | 55–58 min | **Medida**: Opta/The Analyst, PL 2023–27 | **não modelada** (uma posse ≈ 10 s por minuto) |
| Simulação de 90' headless | < 1 s | meta do prompt | **19 ms** ✓ |

Notas:
- Os intervalos travados de `test:motor-posses` (1.333 + 1.000 partidas com outro sorteio de times) dão casa 47%, gols
  2,68–2,72 e cartões 3,24. A diferença para a tabela acima é o sorteio de times: esta usa forças de 55 a 90.
- Faixas sem fonte ficam como *orientação* (lição do sim-bench do OFM): não calibrar contra elas.

## E. Apresentação

- **Gravação que o 3D reproduz:** não há arquivo gravado da partida ao vivo.
  - O plano (JSON: eventos com cadeia, `jogadas` por minuto, fôlego, momento) vai para o celular.
  - O coreógrafo gera as posições na hora, deterministicamente.
  - O **filme** (`/match/filme`, Fase 6) grava os quadros entregues (`gravacao.ts`) para reassistir.
- **Lances do resumo hoje:**
  - `momentos3d.ts` escolhe os momentos 3D: todo lance que pode virar gol, mais 3–5 extras por peso de tipo e tier, com espaçamento de 6'.
  - No 2D **não há modo resumo**. O modo "Lances" acelera os minutos sem lance, mas toca a partida inteira.
- **Transições:**
  - Entre os minutos não há tela morta, porque o 2D está sempre jogando.
  - Mas ~25% das viradas de minuto são reinícios que atravessam o campo (corte ou voo de 54 m).
  - **40% dos lances começam a mais de 25 m** de onde a bola estava.
- **3D na partida:** desligado em todos os ambientes (`VITE_MOMENTOS_3D` e `VITE_CABINE` ausentes). Na partida medida, 0 quadros em 3D.
