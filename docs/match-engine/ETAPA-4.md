# Etapa 4 — A bola na velocidade do futebol · nota 9,2 (06/12)

Roteiro: `docs/match-engine/ROADMAP.md`.

## O que mudou

### Uma conta só para o tempo de voo (`src/partidaViva/cronograma.ts`, `tempoDeVoo`)

| Bola | Antes | Agora |
|---|---|---|
| passe, cruzamento, escanteio | `dist/24`, de 0,35 a 1,1 s; o lançamento de 40 m saía a 36 m/s | 14–24 m/s pela distância (`14 + 0,4·d`), sem mínimo de 0,35 s e sem teto de 1,1 s |
| lançamento | igual ao passe | 18–26 m/s (`18 + 0,25·d`) |
| chute, cobrança | 0,5 s de qualquer distância (de 40 m dava 80 m/s); no chute da encenação, `dist/40` | 31 m/s |
| cabeceio | 0,5 s | 20 m/s |
| ponte (os toques antes do lance) | 46 m/s, até 1,2 s | 25 m/s, até 1,8 s |
| teto do coreógrafo | 42 m/s (46 na ponte) | 26,5 m/s em passe e ponte, 33 no chute (o passo pode passar 5%: dá ≈ 28 e ≈ 35) |

A mesma conta vale em quatro lugares, e antes cada um tinha a sua:

- o cronograma do lance;
- a jogada do minuto (`duracaoDaAcao`);
- o chute da encenação (`chutar`);
- o ritmo do minuto (`espacoDaAcao` / `fatorDoMinuto`).

### O relógio espera, a bola não corre

- `espacoDaAcao` (ritmo) e `cortarParaCaber` (jogada) contavam o lançamento como 1,1 s fixo. A posse "cabia" no papel, mas a bola real voava mais e a posse seguinte a atropelava.
- Agora os dois contam o voo de verdade pela distância, mais 0,25 s de domínio. Se a posse não cabe, o **minuto da tela cresce** (`msDoMinuto`), em vez de a bola acelerar.
- O espaço de cada ação na agenda da jogada também é o voo real.

### O defeito que a régua da câmera achou

- Com a bola mais lenta, a **festa do gol começava com o chute ainda no ar**: o chute de 40 m ainda estava a 45 m do gol e a câmera 3D ficou na transmissão, a 76 m da bola.
- A festa era marcada pelo tempo do cronograma (`fim + 0,7 s`), e o cronograma contava 0,5 s para qualquer chute.
- Correção nas duas pontas:
  - o cronograma conta o chute pela distância;
  - a festa **espera a bola chegar** (até 3 s a mais), por segurança.

### As réguas (revisão de desenvolvedor sênior)

- **Velocidade por tipo de bola** (`regua-continuidade.ts`): o chute ganhou régua própria (`vel_chute_p95 ≤ 35`). Passe, lançamento e condução ficam em `vel_p95`, que tem meta de 28 dentro e fora do lance.
- **O estudo de tempo de tela contava errado** (`estudo-tempo-de-tela.ts`):
  - Contava todo minuto sem lance como 1,1 s fixo.
  - Desde o ritmo do minuto (24/11), o aparelho dá ao minuto de 0,5× a 4× conforme a jogada (`msDoMinuto`).
  - Contado como o aparelho conta, o relógio da partida é **2min43s, não 1min10s**.
  - A partida típica a 1× já levava **5min30s antes desta etapa**, e a régua dizia "DENTRO (3min55s)".
  - `RELOGIO_FIXO=1` refaz a conta antiga.
- `medir-camera-3d.mts`: o problema agora diz o número do gol (`gol #N`), para depurar com `CHUTE=N`.

## Números

| Régua | Antes | Agora | Meta |
|---|---|---|---|
| bola (passe, lançamento, condução) P95 | 41,1 m/s | **26,8** ✓ | ≤ 28 |
| bola P99 | 44,1 m/s | **27,8** ✓ | ≤ 35 |
| bola no lance P95 (sem o chute) | 42,0 m/s | **27,0** ✓ | ≤ 28 |
| chute P95 | (no meio dos outros, ~42) | **33,0** ✓ | ≤ 35 |
| câmera 3D acompanha os gols (40 partidas) | ✓ | ✓ (com 1 gol a 76 m antes da correção da festa) | ✓ |
| goleiro: a bola atravessa (60 partidas) | 0% | 0% ✓ | 0 |
| espetáculo, relógio (87), momentos 3D, leitura da cabine (120 partidas) | ✓ | ✓ | ✓ |
| papel que pisca / rajada | 0,7% / 0 | 0,9% / 0 ✓ | < 1% / 0 |
| régua da partida (30 partidas, mesmos planos) | 9,0 | 9,0 | — |
| saltos da bola · bola andando sozinha · bola pulando entre posses (p90) | 0 · 0,1 s · 4,9 m | 0 · 0,1 s · 4,9 m | — |
| linha de 4 organizada (40 partidas) | 4,2 m | 4,4 m | ≤ 4 |
| **tempo de tela, típico, 1×** (régua corrigida) | 5min30s | **5min56s** ✗ | ≤ 4 min |
| tempo de tela, típico, 2× | 3min18s | 3min32s | — |
| tempo de tela, típico, 4× | 2min13s | 2min20s | — |

**De onde vem o tempo a mais:** cada lance encenado passou de 2,6 s para 3,2 s em média.

- lançamento: 0,94 → 1,5 s;
- chute: 0,5 → 0,97 s;
- escanteio: 1,1 → 1,5 s;
- passe: 0,49 → 0,6 s.

É o tempo que a bola leva de verdade.

## O que fica para depois

- **Tempo de tela ≤ 4 min a 1×.**
  - A régua corrigida mostra que já não era cumprido antes desta etapa (5min30s).
  - O que traz a partida para 4 min é o roteiro: o modo Lances **pula minutos inteiros sem perigo** (o relógio leva 2min45s, quase metade da partida).
  - O próprio roteiro amarra isso ao diretor da Etapa 5, com orçamento por modo (Relâmpago ~3 min, Estendido ~5 min) e time-lapse de 4–8× com volta a 1× no perigo.
  - Pular sem a ponte de vinheta da Etapa 5 seria um corte seco, que o roteiro proíbe.
  - A Etapa 5 passa a usar esta régua corrigida.
- **Fio do lance** (`fio_lance` 30 m, `reinicio_com_corte` 60%): é a Etapa 3 (3.2, o lance começa da bola).
- **Linha organizada** 4,4 m (era 4,1–4,2): a posse dura mais agora e o lateral volta de mais longe.
- **D1 da régua da partida** (um comando "virou atalho") já falhava antes, no motor. Fica com a recalibração (Etapa 3 / Etapa 7).

## Partida inteira no navegador (semente etapa4, 4×)

- Resultado: 4×2, apito a apito, com a tela de fim de jogo.
- A bola medida quadro a quadro no navegador:
  - passe e condução: P95 **26,7 m/s**, P99 27,8 (2.550 amostras);
  - chute: P95 **32,4 m/s** (131 amostras).
- 3 amostras acima de 35 m/s. Foram saltos de 180–540 m/s, a bola recolocada de uma vez (reinício depois do gol), não um voo. A régua do 3D conta **1 teleporte** (eram 2 na Etapa 2).
- 3D: 60% do tempo em cena e **6/6 momentos**.
- Quadro P95 17 ms, 0 erros no console.

### Por que os 4 min a 1× não são desta etapa (medido)

- Testei pular os minutos sem perigo: a posse que não chega ao terço final nem termina em finalização ou escanteio fica com no máximo 1 minuto-base de tela.
- Mesmo assim a partida típica a 1× fica em **5min15s**.
- Só o que não é relógio já soma 2min53s: 38 lances (2min03s), gols, decisões, intervalo e entrada. Ainda faltam as chamadas antes dos lances.
- Os 4 min pedem **escolher menos lances**, que é a seleção do diretor da Etapa 5 (Relâmpago ~3 min com 4–6 chances; Estendido ~5 min).
- O limite também desfazia o pedido do fundador de 24/11 ("tem que ter um jogo no 2D"). Por isso foi desfeito, e o teste fica registrado aqui.
- A meta passa para a Etapa 5, medida com a régua corrigida, por modo.

## Nota da Etapa 4: **9,2 / 10**

| Critério | Nota |
|---|---|
| passe ≤ 28 m/s e chute ≤ 35 (2D, régua e navegador) | 10 |
| uma conta só de voo (cronograma, jogada, chute, ritmo); o relógio espera em vez de a bola correr | 9 |
| achou e corrigiu a festa antes da bola chegar (câmera a 76 m) | 10 |
| nada quebrou (câmera, goleiro, espetáculo, relógio, leitura com 120 partidas, papéis, régua da partida 9,0 = 9,0) | 9 (linha organizada 4,2 → 4,4 m) |
| custo de tela da velocidade real | 8 (+26 s, +8%, a 1×; a régua mentia e foi corrigida; os 4 min a 1× pedem a seleção de lances da Etapa 5, provado acima) |
