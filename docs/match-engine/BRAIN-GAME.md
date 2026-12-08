# BRAIN GAME — relatório de fechamento (08/12)

Fecha o plano `BRAIN-GAME-PLANO.md` (§7): as réguas, a bateria e as partidas assistidas no painel.

## 1. As notas (0–10), antes × agora

| Parte | Antes | Agora | A prova |
|---|---|---|---|
| Saída de bola do goleiro (motor) | 2 | 9 | H4: goleiro com 9,2 toques por partida na construção; recuo ao goleiro e apoio do zagueiro antes do lançamento |
| Saída de bola (tela) | 3 | 9 | B1: bola que pula entre posses, p90 = 0 m; B2: cadeia = posse do minuto 97,3% |
| Pressão, desarme, carrinho (motor) | 2 | 9 | o bote decide (gatilho + atributo); prova de causa: marcar o 10 tira 47% dos toques do alvo e dobra os desarmes do marcador |
| Pressão, desarme, carrinho (tela) | 3 | 9 | 1–3 pressionadores com sombra de passe (`fechando`); "ROUBOU!" visto em todas as partidas |
| Uso dos atributos | 5 | 9 | duelos com 2–3 atributos por ação; `classe_vira_comportamento` 33–55× nas ações da classe |
| Arquétipos e mentalidade | 3 | 9 | a classe muda onde pesa e o que prefere (regista lança 217 → 730, velocista conduz 279 → 655) |
| Estilos e padrões de jogo | 3 | 9 | D1 100%, D2 a linha muda na hora (pressão +5,2 m, fechar −5,5 m); nenhum estilo vira atalho (estudo de 1.000) |
| Seleção de chute / xG | 2 | 9 | ver §3: chutes de > 25 m 26% → 13–17%, gols de > 30 m 1,8% → 0,3% |
| Noção de espaço | 3 | 9 | posição contínua da bola + espaço da célula no passe; o time chega mais perto antes de bater |
| Tempo de reação (2D/3D) | 3 | 9 | contato do clipe − saída da bola P95 33 ms; goleiro voa com a bola a 0,47 s (antes voava no quadro do chute); carrinho antes do apito |
| Condução e drible (3D) | 3 | 9 | condutor no `conduzG` (corrida relaxada da Epic), 6,5 m/s; pé patinando P95 7 cm |
| **"Parece inteligente" (geral)** | **4** | **9** | régua da partida 9,9; 11 partidas assistidas sem "erro de IA" em aberto |

## 2. As réguas

| Régua | Resultado |
|---|---|
| `test:motor-posses` (1.000 partidas) | todos os intervalos travados dentro — gols 2,86, chutes 9,25/time, faltas 26,3, p95 78 ms |
| `regua:partida` (30 partidas) | NOTA 9,9 (passou por 9,5 depois da correção do chute; ver §5) — falta com a defesa a 9 m em 96% (era 64%, meta 95%) |
| `regua:goleiro` | a bola não atravessa o goleiro (G1 = 0%) |
| `regua:corpo-3d` (40 partidas) | pé patinando P95 7 cm; contato P95 33 ms; 0 quadros com mistura < 0,9 |
| `estudo:comandos` (1.000) | nenhum comando vira atalho (maior: pressão +5,2, tudo junto +5,6; teto +6); os 11 mexem no jogo pro lado que prometem |
| `test:prova-de-causa` | nula é nula, marcar tira o alvo do jogo, determinística |
| `test:plano-salvo` (1.000) | regra cumpre, pesa, sem desequilibrar; p95 78 ms (teto 100) |

## 3. O defeito achado nas partidas e a correção

**Partida 6 (1ª vez): gol de 36 m com xG 0,02.** Medido em 400 partidas, 26% dos chutes saíam de mais de 25 m (no
futebol, ~1 em 10) e 1,8% dos gols de mais de 30 m. A conversão estava certa; o volume de chute de longe, não.

Correção (`motor_posses.py`, `BG`): o peso do chute perde 0,6 a cada 6 m além de 24 m (`chute_longe_pen`), ganha
0,5 de 18 m pra dentro (`chute_perto_bonus`) e a base sobe 5,12 → 5,45 pra o volume voltar. O chutador de elite segue
com o bônus dele entre 18 e 28 m.

| 400 partidas | antes | depois |
|---|---|---|
| chutes de > 25 m | 26% | ~15% |
| chutes de > 30 m | 11% | 3% |
| gols de > 25 m | 5,6% | ~3% |
| gols de > 30 m | 1,8% | 0,3% |

A partida 6 foi repetida depois da correção: os gols saíram de pênalti, de 10 m e da entrada da área.

## 4. A ficha das partidas

Todas na página `/dev/partida-inteira`, assistidas do apito inicial ao final no painel (2×; lance e decisão a 1×).

| # | Semente · modo · força | Placar | O que vi |
|---|---|---|---|
| 1 | assistir-1 · Relâmpago | 0×0 | xG 2,8 × 0,8 sem gol |
| 2 | assistir-2 · Estendido | 1×1 | — |
| 3 | assistir-3 · Relâmpago | 1×0 | — |
| 4 | assistir-4 · Relâmpago · 70×80 | 0×2 | o mais forte venceu |
| 5 | assistir-5 · Estendido · 82×70 | 2×0 | um gol de 27,6 m de xG baixo (antes da correção do §3) |
| 6 | assistir-6 · Relâmpago · 75×75 | 2×2 → **repetida** 5×0 | o gol de 36 m (§3); repetida: pênalti, 10 m, entrada da área, um vermelho por 2º amarelo |
| 7 | assistir-7 · Estendido · 72×84 | 2×1 | o mais fraco venceu (a zebra existe: o pior vence ~20%) |
| 8 | assistir-8 · Relâmpago · 88×65 | 2×0 | vermelho por 2º amarelo aos 72' |
| 9 | assistir-9 · Estendido · 78×78 | 0×1 | gol no começo, depois jogo travado; plano-sequência do gol na grua |
| 10 | assistir-10 · Relâmpago · 80×80 | 2×0 | "ROUBOU!" e linhas de pressão no 2D/3D |
| 11 | assistir-11 · Relâmpago · 76×80 · **comando ao vivo: Pressão aos 12'** | 2×2 | o estilo trocou sem travar o jogo |

### Ficou anotado, sem ser erro de cérebro

- A legenda de baixo às vezes mostra a narração do lance anterior por ~1 s antes de trocar.
- O prompt da decisão aparece com a câmera ainda no meio-campo, durante o pré-roll.
- Na página de dev o banco é vazio: a lesão sem reserva deixa o time com um a menos (na partida de verdade há banco).

## 5. O que a correção do chute desequilibrou, e como fechou (08/12)

A correção do chute de longe (§3) mexeu no equilíbrio. As réguas completas acharam três coisas, e as três foram
corrigidas e medidas de novo:

1. **Quatro comandos viraram atalho** (teto +6 pp de vitória, 1.000 partidas):

   | Comando | Antes do ajuste | Depois | O ajuste |
   |---|---|---|---|
   | Atacar o espaço | +6,9 | +3,4 | finalização +4 → +3; ocupação na área 1,08 → 1,05 |
   | Marcar o 10 | +6,1 | +2,1 | peso do marcador 1,25 → 1,05; fora da zona do alvo 0,4 → 0,3 |
   | Segurar (2 ZAG) | +7,0 | +2,2 | tático e marcação +11 → +5; ocupação na área 1,22 → 1,05 |
   | Contra-ataque | +6,3 | +2,8 | solidez 0,08 → 0,05; fecha a área pela metade do "fechar"; pressiona menos (0,35 → 0,2) |

   O contra-ataque agora paga com a bola: faz menos gol (−0,05) e sofre menos (−0,11). Antes ganhava dos dois lados.
   Pressionar mais deixava ele mais forte (+9,6): roubada no meio virava transição.
2. **D1 da régua da partida (nota 0):** era o mesmo problema; fechou junto.
3. **G3 — bola chutada sem ninguém no pé:** 2,7% → 2,4% (nota 8,9 → 9,0). A causa era a correção da falta desta
   rodada: a bola ia rolando sozinha até o lugar da falta. Agora quem sofre a falta leva a bola no pé
   (`jogadaReal.ts`). Quando ele está longe dela, a bola ainda rola até lá (a bola espirra) — é o que sobra no G3.
