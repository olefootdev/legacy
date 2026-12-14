# PLANO DE MOVIMENTO 2 — rig, gestos próprios e realismo

12/12/2026. Situação: **as 6 etapas construídas em 12/12, sem commit**; a captura por vídeo da etapa 5 ficou pendente (resultado na seção 5). Continua `PLANO-MOVIMENTO-E-GOLEIRO.md` e `PLANO-CORPO-ATLETA.md`.

## 1. O que o vídeo ensina (Mr omi, "Ultra-Realistic Game Using Claude in Unreal Engine", 8:46)

É um jogo de **carro**. Não mostra personagem, peso de pele nem animação humana. O que serve:

| Momento | Conceito | No Olefoot |
|---|---|---|
| 1:07 | Dar uma referência para a IA seguir, não só um pedido | Vídeo de referência por gesto, lado a lado com o nosso |
| 2:14 | Montar o rig com os **mesmos nomes de osso** do modelo, e a animação pronta funciona | Já temos: o JOHN usa os 52 ossos do Mixamo. Regra: osso novo entra **a mais**, sem renomear |
| 3:30 | Conferir a unidade (metro × centímetro) | O empacotador já converte |
| 3:55 | Piloto automático que testa sozinho; achar a causa antes de corrigir | Nossas réguas. Falta uma por gesto |
| 6:00 | Testar o jogo empacotado, não só o editor | Medir sempre com as animações **do site** (`SEM_EPIC=1`) |

## 2. Como está hoje (medido)

**Rig: aguenta.** Conferido em cabeceio, chute, carrinho, lateral e bicicleta. Refazer do zero (Rigify, auto-rig) perderia os
pesos e clipes que já funcionam. Faltas pontuais:

| Ponto | Medida |
|---|---|
| Punho torcido 80° | afina 17% (não há osso de torção no antebraço) |
| Manga com o braço torcido 70° | afina 15% |
| Virilha com a coxa a 100° | 16% dos triângulos do calção amassam a menos da metade |
| Ombro com o braço a 160° | 7% amassam: aceitável |

**Movimento** (40 partidas, animações do site, sem as da Epic):

| Ponto | Medida | Meta |
|---|---|---|
| Pé de apoio anda durante o chute | passa de 3 cm em 47% dos golpes; pior caso (P95) 29,5 cm | ≤ 3 cm em 80%; P95 ≤ 12 |
| Viradas: tocadas × recusadas por não caberem | 146 × 1.382 | ≥ 500 tocadas |
| Pé patinando na corrida (P95) | 8,4 cm | ≤ 6 |
| Preparo ≥ 0,2 s antes da bola sair | 80% | ≥ 90% |
| Pé na bola no contato | 6 cm na mediana | manter |

## 3. Etapas (ordem = ganho visível ÷ custo)

1. **Chute plantado.** Travar o pé de apoio durante o golpe; o quadril compensa. É o defeito mais visível de perto.
2. **Viradas que cabem.** Prever a curva pelo caminho do jogo; versões curtas das viradas (45°, 90°, corte).
3. **Rig: três reforços, sem trocar nada.** Ossos de torção em antebraço, braço e coxa (calculados na hora); correção de virilha e
   ombro; ponta da chuteira que dobra na arrancada.
4. **Jeito de cada um.** Cadência, inclinação do tronco, amplitude do braço e postura por porte, posição e cansaço.
5. **Gestos próprios.** Vídeo → pose → animação no nosso esqueleto, tudo nesta máquina. Começar por um piloto com um chute só e
   comparar com o atual antes de fazer os outros. Candidatos: chapa, trivela, peito do pé, drible curto, proteção de bola, bote.
6. **Acabamento.** Olhar que antecipa a bola, mão que reage ao contato, recuperação do equilíbrio depois do golpe.

Cada etapa: implementar, medir contra a tabela acima, ver na partida, dar nota, só então avançar.

## 4. Regras

- Gesto próprio: só vídeo **gravado por nós** ou com licença. Transmissão de TV serve para estudar, não para extrair a animação.
- Vídeo não sai desta máquina.
- Captura com uma câmera só erra profundidade e pé no chão: todo gesto passa pela trava do pé e por acerto manual.
- Texto-para-movimento: só para o que faltar, e depois de ler a licença do serviço.
- Animação da Epic segue fora do site.
- Fluidez: nunca abaixo de 50 quadros por segundo no mesmo notebook.

## 5. Resultado (12/12, 40 partidas, animações do site)

| Ponto | Antes | Depois | Meta |
|---|---|---|---|
| **Pé que bate na bola na hora do toque** (≤ 10 cm) | 47,9% | 92,5% | ≥ 90 ✓ |
| Golpe armado congelado enquanto o corpo desliza | 142 s | 8,6 s | — |
| Pé de apoio ≤ 3 cm no golpe | 53,4% | 80,5% | 80 ✓ |
| Pé de apoio, pior caso (P95) | 29,3 cm | 18,5 cm | 12 ✗ |
| Pé patinando na corrida (P95) | 8,4 cm | 5,6 cm | 6 ✓ |
| Pé durante a virada (P95) | 5,0 cm | 2,5 cm | — |
| Viradas tocadas | 146 | 146 | 500 ✗ |
| Preparo ≥ 0,2 s na tela | 89,0% | 87,7% | 90 ✗ |
| Custo por quadro (P50 / P95) | 1,11 / 1,67 ms | 1,64 / 2,37 ms | — |

Partida no notebook, dentro do app: 52 quadros por segundo.

**Correções ao que este plano dizia**
- "Pé na bola 6 cm, manter" era falso: a régua contava o pé mais perto, que era o de **apoio**. As marcas de contato de 6 clipes
  estavam fora (até 0,23 s). `CONTATO_ANTIGO=1` volta às antigas; `PE_MAIS_PERTO=1` volta a régua antiga.
- "1.382 viradas recusadas" eram tentativas por quadro, não viradas perdidas. Em vez de tocar mais clipes, o corpo passou a deitar na curva.
- A ponta da chuteira já dobrava. A virilha, conferida de perto, não precisou de correção. A coxa torce só 32° e ficou sem reforço.
- O "preparo ≥ 0,2 s" medido em tempo de clipe não vale mais (os clipes de passe e chute curtos começam antes e mais devagar): usar o "em tempo de tela".

**O que foi feito**: 1 `faltaPraTocar`, `plantioDe`, marcas de contato · 2 `deitarCorpo` · 3 `torcerAntebraco`, `uTorce` ·
4 `jeito.ts` · 5 `gestosProprios.ts` (chapa, trivela, proteger, finta, desenhados por pose) · 6 olhada por cima do ombro, olho à
frente da bola, braços que equilibram, cabeça que não deita na curva.

**Falta na etapa 5**: capturar de vídeo. Não há vídeo nosso nem programa de captura de pose nesta máquina.

**Notas** (minhas): 1 chute 8,5 · 2 viradas 7 · 3 rig 8 · 4 jeito 7 · 5 gestos 6,5 (sem a captura) · 6 acabamento 7,5.

Ver antes × depois: `/dev/movimento`. Desligar um a um: `SEM_ESPERA_NOVA`, `SEM_PLANTIO`, `SEM_DEITAR`, `SEM_JEITO`, `SEM_GESTO_PROPRIO`, `SEM_VIDA`.
