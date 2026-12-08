# Avaliação — 50 partidas inteiras (06/12/2026)

Pedido do fundador: tirar os efeitos que só carregam a imagem (glow, fumaça, rastro da bola), rodar 50 partidas
inteiras olhando corpo e decisão, dar nota para **inteligência, dinâmica, realismo, engine e decisões**, e melhorar o
cérebro do jogador e da partida.

## Como foi medido

- **50 partidas inteiras** (90 minutos, nenhuma começando no 2º tempo), sementes `entrada(1000…1049)` de
  `test_cadeia_lances.py`: força dos times 55–90, intensidade, DNA e clássicos sorteados. Mesmas sementes antes e depois.
- Cada partida passou por todas as réguas que já existiam:
  - `bateria-partidas` (o que estraga a imagem);
  - `regua-partida` (fio da bola, bola fantasma, corpo, consequência, comando);
  - `medir-sem-bola` (o jogo sem a bola);
  - `medir-jogo-2d` (ritmo);
  - `medir-leitura` (a cabine);
  - `medir-corpo-3d` (corpo 3D);
  - `medir-goleiro`.
- Estatística do motor contra o futebol de verdade (script novo, mesmas 50).
- Comandos do manager: `estudo_comandos.py` com 1.000 partidas (300 é ruído de ±4 pp).
- Os intervalos travados do motor (`test:motor-posses`, 1.333 + 1.000 partidas) continuam passando.

## O que mudou

| | Antes | Depois | Onde |
|---|---|---|---|
| **Efeitos de enfeite** (bloom, grão, desfoque, fumaça, fogos, sinalizador, papel, rastro da bola) | ligados | **desligados** (`?efeitos=1` liga) | `partida3d/efeitos.ts` |
| **Esforço pela urgência**: sem tarefa, o jogador trota (3 m/s) longe do lance e só corre quando o lance pede (perto da bola, ruptura, recompor no nosso campo, fora do lugar) | todo mundo a 7,4–8,8 m/s | ver tabela | `coreografo.ts` (`tetoDoEsforco`; `SEM_ESFORCO=1` volta) |
| **Zona da linha**: zagueiro marca até 6 m à frente da linha, depois entrega o atacante | seguia o atacante até o meio | — | `semBola.ts` (`SEM_ZONA=1` volta) |
| **Vermelho**: direto 1% + 2% → 0,4% + 0,8% por falta no terço; o **pendurado** chega mais leve (amarelo ×0,45) | 0,52 por jogo | **0,20** | `motor_posses.py` |
| **Leitura do placar**: atrás no fim, joga pra área (cruzamento, lançamento, chute); na frente, segura (menos drible e lançamento) | só o chute mudava | ver tabela | `motor_posses.py` |
| **Circulação segura**: o time de posse toca de lado com mais segurança (fica com o minuto seguinte) | o estilo "posse" não mexia em nada | ver comandos | `motor_posses.py` (`posse_circula`) |
| Comandos no teto: acalmar, fechar, pressão, segurar | — | ver comandos | `comandos_ao_vivo.py` |
| Mando de campo no xG 0,14 → 0,12 (com menos vermelho, a casa passava de 48% no confronto igual) | 47,2% | **47,0%** | `motor_posses.py` |

## Números (50 partidas, antes → depois)

**Jogo sem a bola e ritmo**

| | Antes | Depois | Futebol de verdade |
|---|---|---|---|
| Velocidade média de quem está sem a bola | 4,96 m/s | **4,05 m/s** | ~2 m/s (o jogo na tela é o lance, não os 90') |
| Arrancadas sem a bola por partida | 71 | 38 (só as que o lance pede) | — |
| Opções de passe livres (2 ou mais) | 71% | 72% | — |
| Apoio a 6–14 m | 83% | 83% | — |
| Pressão com cobertura atrás | 45% | 46% | — |
| Linha de 4: desnível | 7,6 m | 7,2 m | 2–4 m |
| Impedimento | 1,5% | 1,3% | — |

**Motor contra o futebol de verdade**

| | Antes | Depois | Real |
|---|---|---|---|
| Vermelhos por jogo | 0,52 | **0,20** | 0,12–0,2 |
| Amarelos | 3,6 | 3,3 | ~4 |
| Gols / xG | 0,97 | 0,92 | ~1,0 |
| Conversão | 11% | 10% | 10–11% |
| 0×0 | 8% | 8% | ~7% |
| Pênaltis | 0,28 | 0,28 | ~0,28 |
| Posse da casa P10–P90 | 47–56% | 47–56% | 35–65% |
| Escanteios cobrados | 6,2 | — | ~10 |
| Gols de bola parada | 36% | 30% | 25–30% |

**Fim de jogo (400 partidas, depois dos 75')**

| | Antes | Depois |
|---|---|---|
| Quem está atrás: chute nas ações | 10,1% | **11,7%** |
| Quem está atrás: lançamento + cruzamento | 10,5% | 10,9% |
| Quem está na frente: passe nas ações | 43,5% | **48,0%** |
| Quem está na frente: drible + lançamento | 10,1% | 7,9% |
| Quem estava atrás aos 75' buscou o empate | 11,4% | 12,6% |

**Imagem e engine** (iguais antes e depois, todos verdes):
- régua da partida 9,4/10 (fio da bola 10; bola fantasma 9,5; corpo 9,5);
- 0 corpos sobrepostos, 0 campo congelado, 0 corrida irreal;
- goleiro: a bola nunca atravessa (G1 0%);
- pé patinando P95 7 cm;
- determinismo 100%.

## Notas

**Comandos do manager (1.000 partidas, mesmas sementes, com o comando × sem o comando)**: os que mexem no jogo para o
lado que prometem eram **5 de 11** e passaram a **6 de 11**. Nenhum comando virou atalho, e cobrar continua custando
cartão.
- Passaram a funcionar: acalmar (−0,16 cartão) e posse (−0,05 gol sofrido).
- Os outros 5 (atacar o espaço, segurar, fechar, pressão e contra-ataque) ganharam um **efeito próprio na ocupação do
  campo** (`BLOCO_DO_ESTILO` e `OCUPA_DA_ORDEM_*` em `comandos_ao_vivo.py`):
  - pressão sobe o bloco;
  - fechar e contra-ataque baixam o bloco e enchem a área;
  - o contra-ataque ganha a transição logo depois do roubo;
  - segurar prende o zagueiro na área;
  - atacar o espaço põe o atacante nas costas da defesa.
- Resultado: **11 de 11** cumprem a promessa (1.000 partidas). Nenhum passa do teto de +6 pp de vitória; o mais perto é
  o contra-ataque, com +5,7.
- Os testes travados do motor, a prova de causa, o plano salvo, a custódia e a uma verdade continuam passando: sem
  comando, nada muda.

| Nota (0–10) | Antes | Depois | Por quê |
|---|---|---|---|
| **Inteligência** | 6,5 | **7,0** | O jogador lê o placar (atrás, joga pra área; na frente, segura), o zagueiro entrega o atacante na zona e ninguém corre sem motivo. Falta recompor a linha e decidir pelo espaço (só 46% dos passes vão à célula mais livre). |
| **Dinâmica** | 6,5 | **7,0** | Arrancada sem a bola caiu de 71 para 38: o jogo tem calma e pico em vez de todo mundo correndo sempre. Ritmo de 34 toques por minuto de tela e fio da bola nota 10. A posse estreita (47–56%) ainda deixa as partidas parecidas. |
| **Realismo** | 6,5 | **7,0** | Sem efeitos, imagem limpa. Vermelhos 0,52 → 0,20 (real), gols/xG perto de 1, conversão real, goleiro sem bola atravessando. Contra: chute fantasma 14%, poucos escanteios e chutes, linha desnivelada 7 m. |
| **Engine** | 8,5 | **8,5** | Determinística, uma verdade só, custódia exata e 60 fps; os testes travados continuam passando. Nada a subir aqui sem mexer na estrutura (uma posse por minuto). |
| **Decisões** | 5,5 | **7,0** | As escolhas mudam com o placar, e os 11 comandos do manager mexem no jogo para o lado que prometem, sem virar atalho. |
| **Média** | 6,7 | **7,3** | |

## O que fica para depois (por ordem de ganho)

1. **Chute fantasma no 3D**: 14% dos toques saem com o jogador a mais de 2 m da bola, e 30% dos toques não têm golpe no 3D. É a maior falha de realismo que sobra no corpo.
2. **Posse estreita (47–56%)**: o motor tem uma posse por minuto e o time bom quase não fica mais com a bola. A circulação segura ajuda só quando há DNA de posse. Abrir isso mexe nos intervalos travados, e é decisão do fundador.
3. **Continuidade e 3D**: ver `ANALISE-CONTINUIDADE-E-3D.md`. O 3D está desligado por uma chave, e 40% dos lances começam a mais de 25 m de onde a bola estava.
4. **Linha de 4 com 7 m de desnível**: vem das transições (lateral que subiu e perdeu a bola). Falta uma regra de "recompor a linha" por fase.
5. **Escanteios (6/jogo) e chutes (20/jogo)** abaixo do real.
6. **A cabine (leitura)**: a linha rompida avisa perigo só um pouco mais que a fechada (34% × 26%). O perigo é do plano, e a leitura não pode olhar o futuro. Melhorar isso é decidir se a leitura pode usar o que o motor viu.
