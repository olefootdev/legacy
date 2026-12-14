# Bateria do corpo — relatório do dev (12/12)

O que foi feito no plano P1…P12, com os números da bateria em **3 partidas** (N=3, mesmas partidas antes e depois).
A bateria de 20 partidas **não foi rodada por mim** — fica para a revisão. Nada aqui foi publicado nem commitado.

## Resumo

| | antes (N=3) | depois (N=3) |
|---|---|---|
| corpos-quadro limpos | 62,84% | **98,35%** |
| com fantasma | 29,29% | 0,48% |
| com gramado | 9,54% | 0,99% |
| com irregularidade | 1,53% | 0,19% |

- **Alcançaram a meta em N=3:** P1, P2, P3, P4, P5, P6 (no limite), P7, P8, P9.
- **Melhorou mas não chegou:** P10 (bola dentro do goleiro 5,7 → 1,7 por partida; meta ≤ 1).
- **Não resolvido:** P11 (camisa) e P12 (corpo que pula de lugar: 17 → 17 por partida). Os dois têm causa encontrada e explicada abaixo.
- **Proteções:** todas dentro (pé na bola 92,7%, pé de apoio 81,1%, pé patinando 1,9 cm, custo P95 2,45 ms).

Arquivos mexidos: `src/partida3d/semAtravessar.ts` (novo), `src/partida3d/mixamo3d.ts`, `src/partidaViva/coreografo.ts`
(só a saída de bola, desligado por padrão), `src/partida3d/corpoAtleta.ts` e `src/pages/dev/Lab3dDigital.tsx` (experimento
da camisa, desligado por padrão).

## Avisos de leitura (importantes)

1. **As camadas novas usam a mesma conta da régua** (ossos como cápsulas, tronco como elipse, chão em y = 0). Por isso
   vários itens caem a zero exato: a pose é corrigida até o limite que a régua mede, com uma folga pequena. Isso mede
   **osso**, não malha. Não tirei fotos de antes/depois das correções de pose — o laboratório de fotos toca o clipe puro,
   sem estas camadas. Quem for conferir no olho precisa ver na partida.
2. Em N=3 os itens raros (bola dentro do corpo, corpo pula de lugar) são 5 a 50 ocorrências no total. Variam de rodada
   para rodada por qualquer mudança que mexa no caminho da partida.
3. O tempo do `atualizar()` oscilou entre rodadas iguais (P95 de 2,07 a 2,54 ms) porque a máquina estava com outros
   trabalhos rodando. Não dá para afirmar custo com precisão melhor que ±0,3 ms.
4. As camadas de braço, coluna e recuo do goleiro **não rodam no X Bot** (`c.tipo !== 'xbot'`). A régua de proteção
   (X Bot, 40 partidas) portanto não mede o custo delas; o custo no JOHN é o da bateria.

## A causa maior: a passada tocava pela metade (P8, e boa parte de P3 e P6)

`marcha()` em `mixamo3d.ts` contava "passadas" pelos vales da altura do pé esquerdo. Nos clipes de um ciclo só (corrida,
sprint, frente, esquerda, costas, passo…) ela achava mais vales do que passadas e tocava **só uma fração do clipe**,
voltando ao começo a cada volta: corrida tocava 0,267 s de 0,533 s; `esquerda` tocava 0,175 s de 0,7 s. A cada volta as
juntas saltavam. `direita` por acaso pegava o ciclo inteiro — por isso só o andar para a esquerda cruzava as pernas.
Não era o clipe espelhado: os clipes puros (espelhados também) não cruzam canela nem dobram joelho para trás.

- **Mudança:** `marcha()` conta os apoios com histerese também nos clipes Mixamo e toca o laço inteiro.
- **Chave:** `semPassadaInteira` (`SEM_PASSADA_INTEIRA=1` = como era).
- **Sem ela (o resto ligado), N=3:** tranco de junta 68 → 272 por partida; correndo no ar 0,99% → 1,72%.

## Passo a passo

Números "antes → depois" = N=3 sem nada → N=3 com tudo. "Sem a chave" = N=3 com tudo ligado menos aquela camada.

### P1 — braço dentro do tronco
- **Causa:** os clipes foram feitos para um corpo mais fino; no corpo de atleta a mão e o antebraço passam por dentro do
  tronco no balanço da corrida e parado. O `abre` de `jeito.ts` sozinho ainda piorava uns 5 pontos.
- **Mudança:** `bracosFora()` em `semAtravessar.ts`, chamada em `atualizar()` antes do `corpoVivo`. Tira mão, meio do
  antebraço e cotovelo da elipse do tronco girando o braço no ombro (até 3 passos, no máximo 35°); entra na hora e solta
  suave. Não entra quando as mãos estão no hino.
- **Chave:** `semBracoFora` (`SEM_BRACO_FORA`).
- **Números:** mão 27,91% → **0,17%** (meta ≤ 4%) · antebraço 12,65% → **0,15%** (≤ 2%) · cotovelo 0,77% → **0,09%** (≤ 0,2%).
  Sem a chave: 29,87% / 13,00% / 1,73%.
- **Sobra:** defesas do goleiro (`defesaEsq`, `defesaDir`, `pega2`) e sprint, onde 35° não bastam. O pior caso continua
  11–13 cm.

### P2 — mão dentro da coxa
- **Mudança:** a mesma `bracosFora()` também tira a mão das cápsulas das coxas.
- **Chave:** `semMaoNaCoxa` (`SEM_MAO_COXA`).
- **Números:** 1,22% → **0,01%** (meta ≤ 0,3%). Não medi esta chave sozinha; com `SEM_BRACO_FORA` (coxa ainda ligada) ficou 0,04%.

### P3 — pernas que se cruzam
- **Causa:** passada pela metade (acima) somada à trava do pé. Sem a trava dos pés o cruzamento já caía à metade.
- **Mudança:** `pernasSeparadas()` em `semAtravessar.ts`: canela × canela, canela × coxa e pé × canela; gira a perna que
  anda no quadril (até 23°). No andar roda depois do piso; no golpe roda antes do `peNaBola`.
- **Chave:** `semPernasSeparadas` (`SEM_PERNAS_SEPARADAS`).
- **Números:** canela × canela 0,68% → **0,14%** (meta ≤ 0,2%) · pé × canela 0,27% → **0,04%** (≤ 0,1%) · canela × coxa
  0,21% → 0,11%. Sem a chave: 1,04% / 0,25% / 0,51%.
- **Sobra:** quase tudo nos chutes (`lancamento`, `passe`, `passe2`), onde o pé na bola tem a última palavra. Deixei
  assim de propósito para não tirar o pé da bola. Canela × canela está perto do limite da meta.
- **Atenção:** sem esta chave o cruzamento fica **pior que o antes** (1,04% contra 0,68%). A passada inteira e o piso
  novo trazem mais cruzamento, e esta camada é quem segura. As três precisam andar juntas.

### P4 — pé abaixo do gramado
- **Mudança:** `pisoDosPes()` em `semAtravessar.ts`, última coisa do corpo em `atualizar()`: ponta do pé e tornozelo
  nunca abaixo do chão, subindo o pé com a mesma conta de perna do projeto (`ikPerna`). No chão, vale para a mão também.
- **Chave:** `semPiso` (`SEM_PISO`).
- **Números:** 7,76% (pior 35,5 cm) → **0,00%** (meta ≤ 1,5%, pior ≤ 6 cm). Sem a chave: 5,84%, pior 27 cm.

### P5 — corpo deitado abaixo do gramado
- **Mudança:** `pisoDoCorpo()` em `semAtravessar.ts`, chamada em `travarPes()`: lê a altura de joelhos, cotovelos,
  ombros, quadril, peito e cabeça e sobe o quadril o que faltar.
- **Chave:** `semPisoDoCorpo` (`SEM_PISO_CORPO`).
- **Números:** joelho 0,13% → **0** · tronco/cabeça 0,04% → **0** · mão/braço 0,04% → **0** (meta ≤ 0,05%).
  Sem a chave: 0,05% / 0,04% / 0,02%.

### P6 — correndo no ar
- **Causa:** o passo de ajuste (`t.passo` em `travarPes()`) parte de um ponto fixo no chão; a 7 m/s o corpo anda 1 m em
  0,15 s, a perna não alcança e o pé sobe 30–50 cm.
- **Mudança:** em `travarPes()`, o ponto de partida do passo nunca fica mais de 30 cm atrás do pé (`PASSO_ATRAS`).
- **Chave:** `semPassoCurto` (`SEM_PASSO_CURTO`).
- **Números:** 1,74% (pior 90,2 cm) → **0,99%** (pior 24,4 cm). Meta ≤ 1% e ≤ 25 cm: **passa por um fio** nos dois.
  Sem a chave: 1,08%, pior 47 cm. A maior parte do ganho em % vem da passada inteira.
- **Sobra:** 63% na corrida e 29% no sprint, média 13 cm. Não investiguei mais; pode não fechar a meta em 20 partidas.

### P7 — corpo gira num quadro só
- **Causa:** `virarCorpo` (em `partidaViva/corpo.ts`) usa ganho exponencial de 7 a 16, que dá até 96° num quadro.
- **Mudança:** em `atualizar()`, o giro pedido é limitado a 14,5 rad/s (`GIRO_MAX`, uns 28° por quadro a 30 qps).
- **Chave:** `semGiroSuave` (`SEM_GIRO_SUAVE`).
- **Números:** 460 → **39 por partida** (meta ≤ 80). Sem a chave: 460.
- **Sobra:** os 39 são os estalos do chute (`corpoNoChute`, `passe`, `passe2`). Não mexi, para não atrasar o contato.

### P8 — tranco de junta
- **Causa e mudança:** a passada pela metade (seção acima).
- **Números:** 298 → **68 por partida** (meta ≤ 80). O passo curto (P6) também ajuda: sem ele, 100.

### P9 — poses quebradas
- **Coluna:** `colunaNoLimite()` reparte o excesso acima de 70° entre os três ossos da coluna. Chave `semColuna`
  (`SEM_COLUNA`). 34 → **0 por partida**. A dobra de 77° do `passe2` está no próprio clipe.
- **Joelho para trás:** não vem do clipe; é feito em tempo real pelo pé na bola (`peNaBola`) e pelo `virarPe`.
  `joelhosPraFrente()` mantém o joelho a até 72° do lado da frente, só durante o golpe. Chave `semJoelhoFrente`
  (`SEM_JOELHO_FRENTE`). 11 → **0 por partida**; sem a chave, 11.
- **Tornozelo:** `tornozeloNoLimite()` mantém o ângulo pé–canela entre 16° e 130°. Chave `semTornozelo`
  (`SEM_TORNOZELO`). 50 → **0 por partida**.
- Coluna e tornozelo não foram medidos com a chave desligada sozinha.
- **Dúvida sobre a medida:** parte do "joelho para trás" de antes parece ser efeito do sinal que a régua usa quando o
  `virarPe` gira a coxa em torno da linha quadril–tornozelo. Não mexi na régua; a camada resolve nos dois casos.

### P10 — bola dentro do tronco do goleiro
- **Causa:** a bola cruza o corpo do goleiro na defesa, ou o tronco se inclina sobre a bola já segura (`pega`, `pega2`).
- **Mudança:** `recuarDaBola()` em `semAtravessar.ts`: o quadril do goleiro recua até 24 cm para a bola sair pela frente
  do peito ou por cima do ombro (o caminho mais curto), olhando a bola agora e 0,04–0,12 s à frente; os pés voltam ao lugar.
- **Chave:** `semRecuoDaBola` (`SEM_RECUO_BOLA`).
- **Números:** 5,7 → **1,7 por partida**. Meta ≤ 1: **não alcançada**. Sem a chave: 6.
- **Cuidado:** são 5 ocorrências em 3 partidas; outras rodadas com a mesma camada deram entre 2,0 e 3,3. O pior caso
  não mudou (12–13 cm).

### P11 — calção escuro aparecendo pela camisa
- **Não resolvido.**
- **O que achei:** nas fotos de `lancamento`, `passe2` e `levanta`, a mancha escura na barra **é a própria camisa** (a
  listra preta e o avesso da barra), não o calção. Vi isso por acidente: numa rodada o calção sumiu inteiro por um erro
  meu de shader e a mancha continuou igual. Essa foto foi sobrescrita, então a prova é só o meu relato.
- **O que tentei:** recolher o cós do calção e abrir a barra da camisa quando o tronco dobra (uniforme `uCos` em
  `corpoAtleta.ts`). Antes e depois ficaram iguais no defeito, e a barra passou a abrir de lado. **Deixei desligado por
  padrão.**
- **Chave:** `cos.ligado` em `corpoAtleta.ts`; no laboratório, `?cos=1` liga (ao contrário de `?torcao=0`, porque nasce
  desligado). Fotos antes (em cima) e com o experimento (embaixo): `docs/bateria/fotos-p11-dev.jpg`.
- **Próximo passo sugerido:** olhar o avesso e a bainha da camisa (`bainha`, `AVESSO`) e a deformação da listra, não o calção.

### P12 — corpo que pula de lugar
- **Não resolvido: 17 → 17 por partida** (meta ≤ 3).
- **Causa:** não é a animação. Todo salto medido é um salto do ponto 2D do jogador, feito pelo coreógrafo. Numa partida
  de 14 saltos:
  - quase todos são `cortar()` em bola parada (`cobradorNaBola`, `armarFalta`): um jogador só — goleiro no tiro de meta,
    cobrador de falta ou lateral — é colocado na bola e o coreógrafo chama `marcarCorte()`, que escurece a tela. É corte
    de transmissão. A régua só reconhece corte quando 3 ou mais corpos saltam juntos, por isso conta como salto.
  - **um caso é salto à vista de verdade:** na saída de bola depois do gol (`recomecar()`), quem dá a saída é levado ao
    centro sem acertar a posição anterior e desliza até 18 m em 3 quadros.
- **O que fiz:** em `recomecar()` (`coreografo.ts`), opção de ele aparecer no centro num corte de reinício.
  **Desligada por padrão** (`CORTE_SAIDA=1` liga), porque na régua da continuidade soma cerca de 2 cortes por partida
  (`reinicio_com_corte` 45,9% → 46,2%, meta < 20%; `cortes_parada` 44,6 → 46,9) e não baixa a conta da bateria.
- **Sugestões:** (a) a régua tratar como corte o quadro em que o coreógrafo marcou corte (`corteEm`), o que tiraria quase
  todos; (b) no jogo, o cobrador andar até a bola e quem dá a saída andar até o centro — é trabalho de coreografia.

## Proteções

Régua do corpo com o X Bot, 40 partidas, com todas as camadas (rodada `dev_tudo1`):

| proteção | referência | agora |
|---|---|---|
| pé na bola (folga ≤ 10 cm, 2D na bola) | 92,5% | **92,7%** |
| pé de apoio ≤ 3 cm (C5g) | 80,5% | **81,1%** |
| pé patinando P95 (C5) | 5,6 cm | **1,9 cm** |
| `atualizar()` P95 | 2,37 ms (limite 2,6) | **2,45 ms** |

- Uma rodada intermediária, só com a passada inteira, tinha dado pé de apoio 78,7%. Com o conjunto todo voltou a 81,1%.
- Esta rodada é anterior aos experimentos de P11 e P12, que ficaram desligados e não mudam o caminho do X Bot.
- Custo no JOHN (bateria, N=3): P50 1,62 → 1,90 ms e P95 2,44 → 2,54 ms na rodada final; outras rodadas iguais deram
  P95 2,07 e 2,42. Ver aviso 3.
- `npx tsc --noEmit`: limpo.
- `test:contatos`, `test:player-lab` (19), `test:uniforme` (6): passaram.
- `test:espetaculo`: o comando do npm **não roda nesta máquina** (chama `python3`, que não existe aqui). Rodei a parte
  que mede (`medir-espetaculo.mts`) nas 40 partidas da bateria: passou ("o espetáculo acontece", 0 presos na festa).

## Chaves novas

Todas são campos públicos de `Mixamo3D`, lidas do ambiente; ligar a variável = como era antes.

| chave | variável | passo |
|---|---|---|
| `semBracoFora` | `SEM_BRACO_FORA` | P1 |
| `semMaoNaCoxa` | `SEM_MAO_COXA` | P2 |
| `semPernasSeparadas` | `SEM_PERNAS_SEPARADAS` | P3 |
| `semPiso` | `SEM_PISO` | P4 |
| `semPisoDoCorpo` | `SEM_PISO_CORPO` | P5 |
| `semPassoCurto` | `SEM_PASSO_CURTO` | P6 |
| `semGiroSuave` | `SEM_GIRO_SUAVE` | P7 |
| `semPassadaInteira` | `SEM_PASSADA_INTEIRA` | P8 |
| `semColuna` | `SEM_COLUNA` | P9 |
| `semJoelhoFrente` | `SEM_JOELHO_FRENTE` | P9 |
| `semTornozelo` | `SEM_TORNOZELO` | P9 |
| `semRecuoDaBola` | `SEM_RECUO_BOLA` | P10 |

Fora do `Mixamo3D`, e **desligadas por padrão**: `cos.ligado` / `?cos=1` (P11, `corpoAtleta.ts`) e `CORTE_SAIDA=1`
(P12, `coreografo.ts`).

## O que fica em aberto

1. P11 sem conserto; a causa apontada depende de uma foto que não guardei.
2. P12 sem conserto; a decisão é entre mudar a régua ou a coreografia.
3. P10 abaixo da meta só se 20 partidas confirmarem; em N=3 ficou em 1,7.
4. P6 e canela × canela passam por pouco; podem não passar em 20 partidas.
5. Cruzamento de pernas nos chutes e braço no tronco nas defesas do goleiro continuam (pior caso 11–13 cm).
6. Itens entre dois jogadores (braço ou perna dentro de outro, tronco dentro de tronco) não foram tocados: 10 e 5 por partida.
7. Nenhuma correção de pose foi conferida em foto ou vídeo — só pela régua de ossos.
8. Não medi sozinhas as chaves `SEM_MAO_COXA`, `SEM_COLUNA` e `SEM_TORNOZELO`.
