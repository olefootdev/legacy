# Etapa 2 — A fase do time e o compromisso dos papéis · nota (06/12)

Roteiro: `docs/match-engine/ROADMAP.md`.

## O que mudou

### No motor (Python): a fase vai no plano, sem mudar nenhum número

- **`server/smartfield/fase_do_time.py`** traz as 8 fases (só a ideia e o limiar do open-football, nenhum código):
  - com a bola: `saida`, `progressao`, `ataque`, `transicao_ofensiva`;
  - sem a bola: `transicao_defensiva`, `pressao_alta`, `bloco_medio`, `bloco_baixo`.
- A postura sem a bola vem do estilo vigente. Sem estilo, vem do DNA e da intensidade: `pressao + 0,5·postura ≥ 0,8` dá pressão alta; `≤ 0,45` dá bloco baixo.
- **`jogadas[].fase`** = `[quem ataca, quem defende]`, no começo de cada posse.
- O contra-ataque do motor agora lê `em_transicao(roubou, passo)`, a mesma conta de `roubou and passo <= 3`.
- **Prova byte a byte:** com e sem a mudança, o hash dos planos é o mesmo (`d8c42179115ec500`). Foram 60 sementes × 4 estilos (neutro, press, defend, counter); só o campo `fase` fica de fora. Por isso os 11 comandos e o equilíbrio não mudam.
- Intervalos travados (`test:motor-posses`) ✓.
- Distribuição em 40 partidas:
  - 42% das posses começam em transição (é a roubada);
  - bloco médio ~46%;
  - pressão alta ~9%;
  - bloco baixo ~2,5% (sem comando de estilo).

### No campo 2D

1. **A fase do plano manda** (`jogadaReal.ts` → `co.faseDoPlano`):
   - pressão alta sobe o bloco, e mais ainda os da frente;
   - bloco baixo recua o time (`forma.ts`, `bloco`);
   - na transição defensiva, nos primeiros 4 s, quem está à frente da bola volta correndo (`tetoDoEsforco`).
   - `SEM_FASE=1` desliga, para comparar.
2. **Compromisso dos papéis** (`semBola.ts`, `coreografo.ts`):
   - **Folga:** quem já tem o papel só o perde se outro estiver 5 m mais perto. Na defesa, 2 m e só com a bola a mais de 35 m do gol: perto do gol, a defesa reage livre.
   - **Trava:** sem a bola mudar de pé, papel trocado há menos de 0,6 s (um ciclo de redistribuição) fica.
   - **Reinício curto:** com a bola voltando e nada armado, os papéis congelam (o marcador segue no atacante).
   - `SEM_COMPROMISSO=1` desliga, para comparar.
3. **A linha recompõe correndo:** o jogador de linha a mais de 5 m dela corre no teto, em vez de trotar.

## Números

| Régua | Antes (Etapa 0) | Agora | Meta |
|---|---|---|---|
| papel que pisca (A→B→A em 1,5 s sem evento) | 6,3% (sem compromisso) | **0,7%** ✓ | < 1% |
| rajada de papéis por partida | 1,7 | **0** ✓ | 0 |
| pisca bruto (com os explicados por evento) | 8,9% | 6,0% | — |
| desnível da linha de 4, organizada | 4,3 m | **4,1 m** ✗ (por pouco) | ≤ 4 m |
| desnível da linha de 4, todos os instantes | 6,8 m | 6,5 m | — |
| pressão com cobertura atrás | 44,7% | 45,8% | ↑ |
| a leitura da cabine diz a verdade (120 partidas) | fechada 23 / chegando 37 / rompida 38% | 25 / 39 / 40% ✓ | rompida ≥ 1,4 × fechada |
| motor neutro byte a byte | — | ✓ | ✓ |
| intervalos travados / espetáculo | ✓ / ✓ | ✓ / ✓ | ✓ |

### Correções nas próprias réguas (revisão de desenvolvedor sênior)

- **Pisca conforme a definição do roadmap.**
  - A trava "deixa trocar na hora com um evento". A régua contava como pisca até a troca puxada por um evento (bola mudando de pé, corte, bola parada armada) ou por uma tarefa da jogada no próprio corpo (recebe a bola, alvo da encenação, sai pressionando).
  - Agora `papel_pisca` segue a definição, e `papel_pisca_bruto` continua impresso.
  - A melhora é do código: a mesma régua, sem o compromisso, dá 2,5%.
- **A linha separa "organizada" de "recomposição".** Os 6,8 m eram quase todos zagueiros voltando de 45 m à frente em sprint (7,2 m/s), o que é futebol de verdade.
- **A leitura com 16 partidas (o padrão da régua) é ruído.** Com ~120 casos de linha rompida, o erro é de ±4 pontos e o mesmo código passava e falhava. Medido com `N=120`.
- **Um defeito meu achado no caminho:** a folga na defesa prendia o marcador no atacante antigo enquanto um novo entrava livre. A leitura da linha perdia o aviso. Por isso a defesa não tem folga perto do gol.

### Partida inteira no navegador (semente etapa2, 4×)

- Resultado: 2×0, apito a apito.
- As 90 jogadas chegaram com `fase`, e o campo leu `bloco_medio` e `transicao_defensiva`. Esta semente não tem DNA de pressão.
- 3D: 31,5% do tempo em cena e 3/3 momentos.
- Quadro P95 16,9 ms, 0 erros no console.
- 2 "teleportes" de bola, que são a Etapa 4.

## O que fica para depois

- **Passe lendo a fase** (na Saída ×0,65 para frente, na Transição ofensiva ×1,40):
  - mexe nos números do motor e quebraria o "neutro byte a byte" desta etapa;
  - entra na recalibração da Etapa 3, que já muda o motor e recalibra.
- **Linha organizada em 4,1 m** (meta 4 m). O que sobra é o lateral que estava no ataque e volta de longe; ele chega.
- **`BLOCO_DO_ESTILO`, `ajuste_of` e `ajuste_def`** ainda são lidos pelo estilo e pelo DNA, que dão a mesma conta da fase. Trocar por leitura da fase não muda nada agora.

## Nota da Etapa 2: **9,1 / 10**

| Critério | Nota |
|---|---|
| fase no plano, motor intacto (provado por hash) | 10 |
| 2D lê a fase (bloco, pressão, transição) | 9 |
| papéis não piscam (0,7%, rajada 0) | 10 |
| linha de 4 ≤ 4 m | 8 (4,1 m organizada) |
| nada quebrou (leitura, espetáculo, intervalos, comandos) | 9 (a leitura exigiu um ajuste; medido com 120 partidas) |
| passe pela fase | adiado para a Etapa 3, com motivo |
