# Etapa 0 — Bancada e réguas · nota e linha de base (06/12)

Roteiro: `docs/match-engine/ROADMAP.md`. Aceite da etapa: as quatro réguas rodando e a linha de base salva; nenhum
comportamento do jogo muda.

## O que existe agora

| Régua | Comando | Saída |
|---|---|---|
| 0.1 Bancada (200 partidas, metas com proveniência) | `npm run bancada` (`--html`, `--salvar-base`, `--estrito`, `--varredura`) | terminal / HTML, `server/smartfield/bancada/base-200.json` |
| 0.2 Continuidade (o que o olho vê entre as coisas) | `npm run regua:continuidade` (`RITMO=completa`, `JSON=1`) | terminal, `bancada/continuidade-base-30.json` |
| 0.3 3D na partida (no navegador) | colar `scripts/regua-3d-no-navegador.js` na página e chamar `__regua3d.relatorio()` | objeto com % em 3D, quadro P50/P95, bola, teleportes, erros |
| 0.4 Grafos | `npm run bancada:grafo` (motor) + régua da continuidade (2D) | `bancada/grafo.dot` (ação→ação), `bancada/grafo-papeis.dot` (papel→papel) |

A cabeça em px na câmera de longe já tem régua própria: `npm run regua:adrenalina`.

## Revisão de desenvolvedor sênior: o que estava errado nas próprias réguas, e foi consertado

1. **O grafo dava alarme falso.** Ele dizia que `recuo`, `apoio`, `tabela` e `desvio` nunca aconteciam. Na verdade:
   - as três primeiras são decisões do softmax gravadas como `passe`;
   - o `desvio` vai na `origem` da posse seguinte.

   O vocabulário agora é o que o motor escreve e o falso positivo sumiu. Hoje: "ação que nunca acontece: nenhuma".
2. **Não havia prova de determinismo.** A custódia do servidor depende de a mesma semente dar o mesmo plano.
   - A bancada agora roda 3 sementes duas vezes e compara byte a byte.
   - Os carimbos de relógio (`generated_at_ms`, `duration_ms`) ficam de fora: eram a única diferença, e dariam um ✗ falso.
   - O determinismo quebrado faz a bancada sair com erro. `--estrito` também reprova por meta com fonte.
3. **Faltava a posse por faixa de força (0/5/10/20).** Agora é medida. Ela revelou um problema real do motor (abaixo).
4. **Faltava o grafo papel→papel do 2D.** Agora é escrito, junto com a métrica `papel_rajada_por_partida`: mais de 3 trocas de papel em 1 s.
5. **A página da partida recarregava sozinha.** O Vite observava o repositório inteiro, e salvar um `.py`, `.md` ou
   script jogava fora a partida em andamento. Em teste de verdade, isso derrubaria o jogo do fundador no meio.
   - O `vite.config.ts` passou a ignorar `**/*.py`, `**/*.md`, `server/smartfield/**` e `scripts/**`.
   - `server/src` continua observado, porque o placar é compartilhado com o cliente.
   - Nada do `src/` importa dessas pastas (conferido).
6. **A régua do 3D lia zero quadros.** O painel do app segura o `requestAnimationFrame` quando está escondido. Agora a bola e o 3D são amostrados por relógio (50 ms). O tempo de quadro só vale com a aba visível.

## Partida inteira no navegador (semente `etapa0`, 4×, decisões automáticas)

Apito inicial → intervalo → 2º tempo → "Fim de jogo 1×0". A partida terminou sem recarregar.

| Medida | Valor | Leitura |
|---|---|---|
| 3D em cena | **0%**, 0 entradas | a porta está fechada (`VITE_MOMENTOS_3D` desligado): é a Etapa 1 |
| quadro P50 / P95 | 16,7 / 16,9 ms | 60 Hz no PC, 0% acima de 33 ms |
| bola P95 | 42 m/s | passe real ≤ 28 m/s: é a Etapa 4 |
| teleporte (> 60 m/s sem voo nem corte) | 0 | |
| erros no console | 0 | |

## Linha de base (o "antes" de todas as etapas)

**Bancada — 200 partidas.** Determinismo ✓.

| Métrica | Hoje | Meta | Proveniência | Etapa que mexe |
|---|---|---|---|---|
| gols | 2,41 ✗ | 2,555–3,123 | medida | 3 (recalibrar) |
| casa vence | 38,5% ✗ | 41,8–48,4 | medida | 3 / 7 |
| chutes no alvo | 33% ✗ | 45–50 | citada | 3 |
| amarelos | 3,07 ✗ | 3,39–5,27 | citada | 3 |
| vermelhos | 0,18 ✓ | 0,12–0,27 | citada | |
| bola rolando | — | 55–58 min | citada | 3 (`t0`/`t1`) |
| passes | 259 ~ | 600–1100 | orientação | 3 |
| posse do melhor por diferença de força 0/5/10/20 | 50,9 / 50,2 / 50,4 / 51,1 | tem de subir | orientação | **7** |

Gols por quarto de hora, hoje × real (orientação):

| | 0–15 | 15–30 | 30–45 | 45–60 | 60–75 | 75–90 |
|---|---|---|---|---|---|---|
| hoje | 11% | 17% | 19% | 16% | 19% | 19% |
| real | 11% | 14% | 16% | 15% | 18% | 26% |

O fim do jogo está morno: faltam gols nos últimos 15 minutos. Isso fica para a Etapa 7 (urgência e psicologia).

**Achado novo:** a posse **não sobe com a força**. Um time 20 pontos melhor fica com a mesma bola. Vai para a Etapa 7 (habilidade no duelo) com a meta 55–65%.

**Continuidade — 30 partidas, ritmo Lances.** 1/11 metas.

| Métrica | Hoje | Meta |
|---|---|---|
| fio até a posse (mediana / > 25 m) | 18 m / 38% | < 8 m / < 10% |
| fio até o lance (mediana / > 25 m) | 27,6 m / 55% | < 8 m / < 10% |
| velocidade da bola P95 / P99 | 41 / 44 m/s | ≤ 28 / ≤ 35 |
| reinício com corte | 61% | < 20% |
| papel que pisca (A→B→A) | 8,8% | < 1% |
| rajada de papéis por partida | 2,3 | 0 |
| corte com a bola em jogo | 0 ✓ | 0 |

O grafo dos papéis mostra que as trocas mais comuns são entre `apoio`, `linha` e `marca` passando por "sem papel" (`-`): o jogador perde o papel e o retoma. Esse é o pisca que a Etapa 2 (compromisso de 120–200 ms) resolve.

## Nota da Etapa 0: **9,3 / 10**

| Critério | Nota | Por quê |
|---|---|---|
| as quatro réguas rodam | 10 | as quatro rodam de ponta a ponta, até a partida inteira no navegador |
| base salva e reprodutível | 10 | bancada idêntica à base e determinismo provado; continuidade salva em JSON |
| réguas sem alarme falso | 9 | dois falsos positivos achados e consertados (grafo, determinismo) |
| nada do jogo mudou | 10 | só ferramentas e o `watch` do Vite |
| cobertura do roteiro | 8 | a régua do 3D é um trecho colado na página, não Playwright (o projeto não tem Playwright e não entra dependência nova nesta etapa); a cabeça em px fica na `regua:adrenalina` |

Acima de 9: segue para a Etapa 1.
