# Dez partidas gravadas × as partidas épicas (16/12)

Pedido do fundador: rodar 10 partidas no aparelho, gravar, comparar com as partidas épicas, dar nota de 0 a 10,
fazer um plano de melhorias com foco no 3D, executar e entregar para conferir.

## Como foi feito

- **10 partidas no 3D** (sementes `grava-01` … `grava-10`, modo Estendido, a página `/dev/partida-inteira`):
  5 na câmera **Cabine** e 5 na **TV**, gravadas do próprio canvas do 3D, a 30 quadros/s, em 1280×720.
  Os vídeos e os planos de cada partida ficam em `C:\projetors-dev\olefoot-epic\nossas\`, fora do git.
- **As épicas:** as 7 partidas completas anotadas quadro a quadro (`olefoot-epic/jogos/*/lances.jsonl`,
  ~600 lances) e os vídeos delas.
- **Três notas**, cada uma de 0 a 10:
  1. **O jogo** (`server/smartfield/estudo_dez.py`): os lances das 10 partidas gravadas × os lances anotados nas
     épicas (de onde vem a jogada, como termina, drible, cruzamento, enfiada, famílias de jogada, inteligência).
     Escala: 10 = igual ao real, 5 = metade ou o dobro, 0 = 4× de diferença.
  2. **O 3D no campo**: a régua do Legacy (`regua:legacy`, nota 0–10 já combinada) mais as portas do 3D
     (`test:camera-3d`, `regua:adrenalina`, `regua:corpo-3d`).
  3. **Cara de TV**: os nossos vídeos × os vídeos das épicas, pela mesma conta, quadro a quadro (4 quadros/s):
     quanto do tempo é plano aberto, quanto é plano fechado (torcida, banco), cortes por minuto, duração de um plano.
     Só as 4 transmissões com cor de TV moderna entram como referência (as de 1992, 2007 e 2026 a conta do gramado
     não lê).

## Antes: as notas

| Parte | Nota | De onde |
|---|---|---|
| O jogo × as épicas | **6,7** | lance 7,8 · famílias de jogada 6,6 · inteligência 5,6 (as 10 partidas gravadas) |
| O 3D no campo | **8,9** | régua do Legacy; `test:camera-3d` e `regua:adrenalina` passam |
| Cara de TV | **2,2** | Cabine 2,0 · TV 2,4 (as 10 gravadas): 99% do tempo no plano aberto (épicas 75%), 0% fechado (épicas 16%), 0,7 corte/min na Cabine e 2,4 na TV (épicas 8), um plano dura 68 s / 17 s (épicas 3,5 s) |
| **Nota geral** | **5,9** | a média das três |

Detalhe do jogo: o que mais destoa das épicas é o cruzamento rasteiro da linha de fundo (2,7 por partida × 8,7),
o chute de fora (3,3 × 1,0), as dobras da defesa (9,4 × 1,0), a simulação/pedido de pênalti (0,2 × 5,6) e as
corridas sem bola (111 × 58, demais). O craque do jogo errado apareceu em 1 das 10 (1×0 com "3 gols").

## O que a comparação mostrou

**No 3D (o que se vê):**

1. **Os 4 cantos do estádio são buracos pretos.** Em quase todo quadro aberto aparece o vão entre duas
   arquibancadas (um bloco de concreto escuro, que de noite vira preto). A TV de verdade nunca mostra um vão.
2. **O gramado é chapado.** As faixas de corte existem no shader, mas do lado das câmeras (z negativo) a parte
   "pintada" tinha o sinal contra o "deitado" da grama e as duas se anulavam: sobravam ±3% de diferença entre
   faixas. Nas épicas as faixas são a primeira coisa que se vê.
3. **Um plano só, sem respiro.** As épicas passam ~75% do tempo no plano aberto e cortam a cada ~4 s (torcida,
   banco, reação, replay). A nossa Cabine fica ~40 s sem cortar, a TV ~17 s, e 0% do tempo fora do plano aberto.
   A regra da câmera de longe (cabeça ≤ 12 px) segue valendo: nada de close de jogador.
4. **O craque do jogo mente.** Numa vitória de 1×0 o post-it dizia "3 gols": a projeção do servidor conta os gols
   do plano antes das escolhas da partida.

**No jogo (o que acontece):**

5. **Pouco cruzamento rasteiro da linha de fundo**: 2 por partida × 8,7 nas épicas.
6. **O goleiro decide pouco**: sai, encaixa ou soca ~3,8 vezes por partida × ~10 nas épicas.

## O plano (executado)

| # | O quê | Onde | Meta |
|---|---|---|---|
| 1 | Cantos do estádio viram arquibancada curva (o mesmo perfil girado), com os camarotes acesos e torcida | `estadio3d.ts`, `entorno3d.ts` | nenhum vão preto no plano aberto |
| 2 | Faixas do gramado fortes do lado das câmeras | `grama3d.ts` | faixas visíveis como na TV (±12%) |
| 3 | Corte de TV: depois do chute que não entra e deixa a bola morta (fora, ou na mão do goleiro), ~1,5 s de torcida atrás daquele gol | `diretor3d.ts` | mais cortes por minuto, bola viva sempre no quadro, cabeça ≤ 12 px |
| 4 | O craque do jogo com os gols que aconteceram | `QuickPlanPlayer.tsx` | post-it = placar |
| 5 | Mais rasteiro da linha de fundo e goleiro que sai no cruzamento | `inteligencia.py` (calibração) | rasteiro ~4/partida, goleiro ~5, gols e goleadas iguais |

Cada item tem um jeito de desligar para comparar: `?cantos=0`, `?faixas=0`, `?reacao=0` (ou `SEM_REACAO=1` nas
réguas).

## Resultado (depois)

| Parte | Antes | Depois | O que mudou |
|---|---|---|---|
| O jogo × as épicas | 6,7 | **6,8** | rasteiro da linha de fundo 2,7 → 5,1 por partida (nota 1,6 → 6,1), goleiro que decide 6,8 → 9,1 (7,2 → 9,3), cruzamento rasteiro 3,0 → 5,1 (0,6 → 4,5). O resto oscila: 10 partidas é pouco pra itens que aparecem 1–2 vezes por jogo |
| O 3D no campo | 8,9 | **8,9** | régua do Legacy 8,9 (o item do cruzamento conta o goleiro que encaixa no alto como disputa aérea; sem isso 8,8 — `GOL_NAO_CONTA=1`) |
| Cara de TV | 2,1 | **2,7** | mesmas sementes (01 Cabine, 02 TV): Cabine 0,7 → 3,2 cortes/min, plano de 42 s → 20 s, 1,7% de plano fechado (era 0%); TV 2,2 → 2,4 cortes/min |
| **Nota geral** | **5,9** | **6,1** | |

O que a nota de TV não mede e se vê no vídeo: **os cantos pretos sumiram** (arquibancada curva com torcida) e as
**faixas do gramado** aparecem como na transmissão — `comparar-canto.jpg` e `folha-depois-02.jpg` em
`olefoot-epic/nossas/`.

Portas (16/12, depois de tudo): `tsc` limpo · `test:custodia` 31/31 · `test:uma-verdade` 14/14 · `test:camera-3d`
✓ (86 gols, bola sempre no quadro; a 2ª parte do script, `ENTRADA=dentro`, não roda no Windows — igual antes) ·
`regua:adrenalina` ✓ (cabeça ≤ 12 px, bola fora do quadro 0,46%) · `regua:corpo-3d` igual ou um pouco melhor ·
motor em 1.000 partidas: gols 2,95 → 2,84, goleada 4,5% → 4,4%, empate 28% → 24%, casa vence 39% → 43%.

## O que fica pra próxima (não feito)

A cara de TV segue sendo a parte mais longe das épicas (2,7). O que falta é estrutura, não ajuste:

1. **Replay da grande chance** (trave, defesaça), não só do gol — a TV de verdade repete as 2–3 melhores
   chances de cada jogo. Hoje o replay é só do gol e é o 2D que manda.
2. **O corte entre os lances do diretor** (Relâmpago/Estendido) virar corte de TV de verdade (outro ângulo,
   torcida, banco) em vez da ponte contínua — é onde as épicas cortam e nós emendamos.
3. **Banco e técnico** como plano de corte na bola parada longa (lateral, substituição) — com a regra dos 12 px
   isso pede o banco filmado de longe.
4. No jogo: dobras da defesa e corridas sem bola acima do real; simulação/pedido de pênalti quase não existe.
