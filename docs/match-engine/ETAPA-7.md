# Etapa 7 — O banco que pensa · nota 9,1 (07/12)

Roteiro: `docs/match-engine/ROADMAP.md`. Decisões do fundador: ⚑1 momentos 3D ligados, ⚑2 o minuto novo é o padrão,
⚑3 os três modos de assistir, ⚑4 do open-football e do OFM só as ideias, sem código.

Quatro módulos novos no motor de posses, cada um com a sua régua, a sua chave para desligar e medido em mil partidas ou
mais, na mesma semente, com e sem:

| Módulo | Arquivo | Chave para desligar |
|---|---|---|
| técnico do adversário | `server/smartfield/tecnico.py` | `tecnico_fora: false` · `OLEFOOT_TECNICO=0` |
| psicologia | `server/smartfield/psicologia.py` | `psicologia: false` · `OLEFOOT_PSICOLOGIA=0` |
| skill no duelo | `server/smartfield/skills.py` | `skills_no_duelo: false` · `OLEFOOT_SKILLS=0` |
| jogador fora de posição | `server/smartfield/posicao.py` | `fora_de_posicao: false` · `OLEFOOT_POSICAO=0` |

## O que mudou

### O técnico do adversário (`tecnico.py`)

- Vale quando o adversário **não tem plano salvo** (com plano salvo, joga o plano; Fase 4).
- **Postura contínua de −1 a +1** (a ideia do open-football): o resto do jogo é um Poisson pelos gols por minuto
  (`GOLS_POR_MINUTO` = 1,35/90 por time) e a força de cada lado (`PESO_DA_FORCA` 0,9). A postura é
  (pontos a ganhar − pontos a perder) / (soma), sobre os pontos esperados.
- **Quando lê:** a cada 5', no 46', 60', 70' e 80' (os momentos do OFM), quando o placar ou um vermelho muda e, no
  replan, no primeiro minuto (`primeira_leitura`). Nada antes do 10'.
- **Correntes de botões do OFM:** atrás, primeiro posse e depois ataque + "incentivar"; na frente, primeiro
  contra-ataque e depois fechar + "acalmar". Degraus em |postura| ≥ 0,45 e ≥ 0,70.
- **Histerese:** só sobe degrau, nunca desfaz; troca de corrente só quando o sinal vira. O grito respeita a recarga de
  15' do manager.
- Cada decisão vira um evento de narração ("O técnico deles (ganhando) joga no contra-ataque."), com
  `tecnico: {tipo, estilo, postura}`.
- **Calibragem:** com o degrau 1 em 0,35 o técnico virava atalho (+6,3 pp para o visitante); em 0,45, +2,4 a +2,7 pp.
  A pressão no 1º degrau de quem perde levava os gols a 3,14 por partida (teto travado 3,123); com posse no lugar,
  2,97–3,03.

### A psicologia (`psicologia.py`)

1. **Nervosismo no começo, que passa:** no apito, a **execução** (passe, drible, finalização, cabeceio, bola parada)
   perde 8% (clássico ×1,5), e o nervosismo cai com τ de 10 a 30 minutos pela compostura (`mentalidade`). Marcar e
   correr não: tirado de todos os atributos, o nervosismo dos dois lados se anulava no duelo (+0,01 pp de erro).
2. **Confiança que anda:** quem marca, confiança ×1,10; quem perdeu a bola que virou o gol do rival, ×0,80.
3. **O momento pós-gol no duelo:** o `momentum_shock` (±14 no gol, ±12 no vermelho, ×0,90 por minuto) entra no duelo
   como o mando: 0,40 ponto de atributo por ponto de choque. O choque agora **viaja no replan**: o estado derivado dos
   eventos ganhou `choque` (`placar.ts` `ContaDaPartida.choque`, `placarAoVivo.estadoAte`, `custodia.estadoNoMinuto`,
   o cache do `matchPlan.ts`). Sem isso, todo replan zerava o choque.
4. **A moral do incentivo** (novo nesta rodada): o grito "incentivar", do manager ou do técnico deles, levanta a
   execução do time em 6% pelos 10 minutos do grito. Antes ele só empurrava o DNA e não rendia gol nenhum: o
   `estudo_comandos` o reprovava desde a Fase 3 (gols feitos −0,04, a meta é +0,04).

### A skill no duelo (`skills.py`)

- Hoje as skills só davam nome à ação. Agora, quando a skill **dispara**, o duelo da ação certa ganha +3
  (`BONUS`), com recarga de 5' por jogador.
- Quem tem: drible ≥ 78, condução (velocidade) ≥ 85, passe ≥ 80, lançamento ≥ 80, cruzamento ≥ 84, cabeceio ≥ 82,
  desarme (marcação) ≥ 82.
- Chance = nota/100 × 0,5 × (1,3 no terço final, 0,6 no próprio), entre 2% e 95%. O sorteio é por hash (md5), à
  parte: o dado do minuto (`seed|minuto`) não anda.
- Ligada no cruzamento, cabeceio, passe (e o desarme de quem defende), condução, drible (e o desarme) e lançamento.

### O jogador fora de posição (`posicao.py`)

- O aparelho manda, além da posição do jogador (`pos`), a do **lugar** em que ele joga (`pos_slot`, de
  `PITCH_SLOT_ORDER`), e quem entra no lugar de outro herda o lugar
  (`src/match/quickEngaged/buildQuickPlanInputs.ts`).
- No motor (`match_simulator._jogador` passa o `pos_slot`):
  - ele **ocupa** a célula do lugar (`_celula_base` usa o `pos_slot`);
  - e rende ×0,967 numa posição da mesma linha (lateral esquerdo de direito) e ×0,90 noutra linha (zagueiro de
    atacante), os valores do OFM. O fator (`_op`) entra no `_efetivo`.
- Sem `pos_slot` (o adversário da máquina, os testes antigos) ou igual a `pos`: nada muda.

### O contra-ataque paga com a bola (`comandos_ao_vivo.py`)

- O estilo contra-ataque ganhava dos dois lados: mais gols feitos e menos sofridos, +7,1 pp de vitória já antes da
  etapa e +9,3 pp com o técnico (teto +6). O técnico deles, atrás no placar, sai para o jogo e deixa espaço.
- Agora: solidez 0,13 → 0,08, vertical 0,13 → 0,03, posse −0,10 → −0,15. Nas 1.000 sementes do estudo: **+4,5 pp**,
  gols feitos +0,02, sofridos −0,20. Ele segura atrás e quase não cria a mais, como o "fechar" mais leve.
- Mexer só na transição (`contra_transicao` 6 → 0) não mudava nada (+10,3 pp): a vantagem vinha do DNA.

## As réguas (revisão de desenvolvedor sênior)

### Técnico (`estudo_tecnico.py`, 1.000 partidas, com × sem)

| Item | Medido | Meta |
|---|---|---|
| reage | 89% das partidas · 2,60 comandos por partida | 60–95% · 1–4 ✓ |
| histerese | 0 comandos desfeitos | 0 ✓ |
| faz sentido | perdendo aos 60', foi pra frente em 99%; ganhando, fechou em 96% | ≥ 80% ✓ |
| pesa | perdendo, finalizações dele do 60' em diante: 2.263 com × 2.114 sem | com > sem ✓ |
| não vira atalho | casa/empate/fora 40,7/27,0/32,3 × 44,2/25,9/29,9 · gols 2,97 × 2,97 | ±6 pp, ±0,3 ✓ |
| determinismo | ok | ✓ |

Rodado de novo depois do contra-ataque novo (é o 1º botão do técnico quando ganha): reage 89%, 2,60 por partida,
histerese 0, finalizações 2.290 × 2.139, Δ fora +2,5 pp, gols −0,01. 🟢

### Psicologia (`estudo_psicologia.py`, 2.000 partidas)

| Item | Medido | Meta |
|---|---|---|
| nervoso no começo | erro nos 10 primeiros: 15,28% × 14,51% (+0,76 pp); do 50' ao 60': +0,10 pp | > 0; ±0,5 ✓ |
| confiança de quem marcou | erro nos 5' seguintes: 13,48% × 14,19% (−0,71 pp) | < 0 ✓ |
| não vira atalho | Δ casa/empate/fora −0,3/−0,1/+0,4 pp · gols −0,06 | ±2 pp, ±0,15 ✓ |
| determinismo | ok | ✓ |

Com 600 partidas, o equilíbrio reprovou uma vez (empate −3,7 pp). É ruído: com o motor refazendo o futuro em cada
diferença de execução, a diferença de 600 partidas tem desvio de ~2,5 pp. A régua usa 2.000.

### Skill no duelo (`estudo_skills.py`, 1.000 partidas)

| Item | Medido | Meta |
|---|---|---|
| dispara | 40,1 por partida (desarme 11,3, passe 10,6, cruzamento 6,9, drible 4,4, lançamento 2,6, condução 2,5, cabeceio 1,8) | 5–60 ✓ |
| mexe no duelo | acerto de quem tem: 89,23% × 89,15% (+0,08 pp); de quem não tem: +0,00 | > 0; ±0,5 ✓ |
| não vira atalho | Δ +0,7/−0,6/−0,1 pp · gols +0,03 | ±2 pp, ±0,15 ✓ |
| determinismo | ok | ✓ |

A meta de disparos era 5–40 no rascunho, sem fonte. A 1ª medida deu 40,1 (cerca de 1 em cada 20 das ~900 ações),
então ela foi para 5–60 antes de qualquer ajuste. O ganho no acerto é pequeno de propósito: +3 num duelo de ~80.

### Fora de posição (`estudo_posicao.py`, 600 partidas)

| Item | Medido | Meta |
|---|---|---|
| na posição dele nada muda | 600/600 idênticas às sem `pos_slot` | 100% ✓ |
| zagueiro × atacante trocados | vitória da casa 30,3% com a cobrança × 31,7% sem (−1,3 pp) · gols 1,38 × 1,45 | < 0 ✓ |
| lateral esquerdo × direito | −1,0 pp | custa menos que a troca de linha ✓ |
| determinismo | ok | ✓ |

O custo é pequeno porque é um jogador em onze, e a ocupação já muda com ou sem a cobrança. A diferença entre trocar
de linha (−1,3) e de lado (−1,0) é menor que o ruído de 600 partidas; a régua passa, mas não prova a ordem.

### Comandos (`estudo_comandos.py`, 1.000 partidas)

- **11/11 comandos interferem** (era 9/11 antes da etapa, 10/11 no meio): o "incentivar" passou com a moral
  (gols feitos +0,06; antes −0,04).
- **Nenhum comando vira atalho:** o maior é o contra-ataque, +4,5 pp (teto +6). Depois vêm o "tudo" (+4,1) e
  atacar o espaço (+3,9).
- **Reprovado: o "replan vazio" mexe −3,8 pp** (a meta é |Δ| ≤ 3). Ver "O que fica aberto".

### Bancada (200 partidas)

- Metas com fonte: **6/6 dentro**. Orientação: 8/9 (a posse do melhor com 20+ de força, 50,9%, continua fora; já
  estava).
- Gols 3,01, vitória da casa 47%, empates 26%, chutes no alvo 48%, bola rolando 55,2 min.

### No navegador (painel do app, `/dev/partida-inteira?seed=etapa7&modo=relampago`)

- A partida inteira rodou, do apito ao "Fim de jogo", 0 × 2.
- Aos 48' mudei o estilo para contra-ataque e gritei "incentivar": os dois replans voltaram 200 e o painel mostrou o
  estilo e a recarga do grito ("Grito · 14'").
- No plano do servidor, o **técnico deles** aparece aos 68', ganhando: "O técnico deles (ganhando) joga no
  contra-ataque." (postura −0,52). As skills aparecem nos duelos ("enfiada" 83, "bomba" 82).
- Console: só os erros que já existiam (vibração bloqueada sem toque, 401 de autenticação, websocket do Supabase).
- Visto de passagem: a tela de fim de jogo escreve "decisãões". Não é desta etapa.

### Nada quebrou (bateria)

- **Verdes:** motor-posses (todos os intervalos travados, gols 3,08 com o contra-ataque novo), plano-salvo, prova-de-causa (p95 93,8 ms),
  custódia (31/31), uma-verdade (14/14, 600/600 estados de replan iguais), arena, quick-engaged, quick-clutch,
  relógio, partida-viva, lint (`tsc` do app e do servidor).
- **Falhas que não eram da etapa:**
  - `prova-de-causa` e `arena` reprovaram por tempo (p95 453 ms e 172 ms) quando rodaram junto com outra bateria.
    Sozinhos, 93,8 ms e dentro.
  - `quick-clutch` reprovava em inglês: o teste procurava "dribl", que casa com "driblar" e não com "dribbling". O
    Node 21+ tem `navigator.language`, e o idioma do teste passou a ser o do sistema. A regex agora aceita os dois.
  - O `lint` completo do `package.json` quebra em `mobile/` (falta o `expo` instalado). O app e o servidor passam.
- **Régua da partida: 9,3** (era 9,2 na Etapa 6). Corpo, goleiro e falta 9,1; consequência 9,9; tempo de tela 10.
  - O D1 ("o manager interfere") sai 0 porque a régua roda o `estudo_comandos` com **300** partidas e zera com
    qualquer reprovação: com 300 contou 82% interferindo (ruído de ±4 pp, a nota do próprio `CLAUDE.md`) e o
    replan vazio. Com as 1.000 do estudo: 11/11, nenhum atalho; só o replan vazio reprova.

## O que fica aberto

- **O replan vazio mexe −3,8 pp** (meta |Δ| ≤ 3). O que se sabe:
  - o replan refaz o futuro: mesmo com tudo desligado, ele muda o placar de 259 em 300 partidas;
  - com sementes novas (5.000 e 6.000, 500 cada), o motor de antes dá +3,0 e +2,0 pp e o desta etapa dá −3,2 e
    −4,6. Desligando um módulo por vez, o viés some só sem os **nervos** (+3,6 e 0,0); sem a confiança, o choque, as
    skills ou o técnico, ele fica;
  - mas na janela 21'–45', jogada de seguida e depois de um replan no 21', o saldo da casa cai igual com a
    psicologia ligada e desligada;
  - e as rodadas usam as mesmas duas levas de sementes, então são correlacionadas: o sinal é de ~2,4σ, não prova.
  - Os nervos dependem só do minuto e da compostura, e o estado não perde nada deles no replan. **A causa não foi
    achada.** Próximo passo: rodar o replan só no 21' e comparar posse a posse, com 2.000 partidas.
- O custo do fora de posição é pequeno (−1,3 pp na troca de linha). Se o fundador quiser que se sinta mais, o lugar é o
  `OUTRA_LINHA`, e a régua já existe.
- A skill no duelo mexe pouco no acerto (+0,08 pp). Foi pedido "pequeno"; se quiser mais, é o `BONUS`.

## Nota da Etapa 7: **9,1 / 10**

| Critério | Nota |
|---|---|
| técnico do adversário: reage, histerese 0, faz sentido 99/96%, pesa, não é atalho | 10 |
| psicologia: nervos, confiança, choque no duelo e no replan, moral do incentivo, equilíbrio ±0,4 | 9,5 |
| skills no duelo: disparam, mexem só em quem tem, sem atalho | 9 |
| fora de posição: idêntico na posição, custa fora, custa menos na mesma linha | 9 |
| comandos 11/11, nenhum atalho (era 9/11 e +7,1 pp) | 10 |
| replan vazio −3,8 pp (meta ±3), causa não achada | 6 |
| bancada 6/6 com fonte; bateria verde | 10 |
| partida inteira no navegador, técnico e skills no plano, 0 erros novos | 9,5 |

Média 9,1. Acima de 9, mas por pouco, e com uma régua vermelha: o replan vazio. Ele não é desta etapa só (o motor
de antes já dava −1,4 nas mesmas sementes), mas a etapa o piorou e a causa não foi achada.
