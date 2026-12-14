# Liga ao Vivo — plano (14/12/2026)

> Pedido do fundador: uma liga que acontece **todo dia à noite**, com **rodadas ao vivo**, em que o
> manager **precisa estar online**. Quem não estiver, **toma W.O.**
>
> **Situação: PROPOSTA. Nada foi implementado. Esperando o OK do fundador** nas 6 perguntas do fim.

---

## 1. Em uma frase

Todo dia, às **21h de São Paulo**, abre uma noite de **3 rodadas ao vivo** (21:00, 21:15, 21:30).
Quem está inscrito faz o **check-in** antes das 21h. Em cada rodada, o servidor junta os managers
online em duplas. **Quem não está online na hora do apito perde por W.O.** No fim da noite sai
o **campeão da noite**, e as noites somam num **ranking do mês**.

## 2. Horário

- **Padrão: 21h de São Paulo, todo dia.** São Paulo não tem mais horário de verão (desde 2019), então
  é sempre 00:00 UTC. A conta do dia é a mesma da Liga Global (`diaBrasilia`).
- **Opção "seguir a rodada real" (fase 2, não entra agora):** em dia com Brasileirão, a noite começa
  junto com o primeiro jogo da noite (entre 19h e 21h30). Sem jogo, fica nas 21h.
  - **Fonte confiável, com uso automático permitido:** uma API de futebol com cadastro, e não ler
    página do ge.globo (ela muda e quebra, e os termos de uso não deixam). Candidatas:
    **football-data.org** (grátis, 10 pedidos/min, tem o Brasileirão Série A; falta confirmar com
    uma chave se o Brasileirão está no plano grátis) e **API-Football** (grátis até 100 pedidos/dia).
    Basta 1 consulta por dia, às 6h, que guarda a agenda do dia.
  - **Hoje não faria diferença:** o Brasileirão 2026 acabou em **2/12** e o de 2027 só volta no fim
    de janeiro. Por isso a fase 1 é só às 21h, e a fonte entra quando o campeonato voltar.

## 3. Quantas rodadas por noite

**3 rodadas**, uma a cada 15 minutos: **21:00, 21:15 e 21:30**. A noite acaba perto de 21:45.

- Cada partida no modo **Relâmpago** (~3 min de tela, o diretor já faz isso) cabe com folga nos
  15 minutos. A folga cobre o servidor acordando, a tabela da rodada e o descanso entre as rodadas.
- O número de rodadas e o intervalo ficam numa linha de configuração (`RODADAS_POR_NOITE = 3`,
  `INTERVALO_MIN = 15`). Dá pra mudar pra 5 rodadas sem mexer em mais nada.

## 4. Como se entra

1. **Inscrição, uma vez só:** botão "Entrar na Liga ao Vivo" na página da liga. A inscrição vale
   para todas as noites.
2. **Check-in, toda noite, das 20:30 às 20:59:** basta abrir a página da Liga ao Vivo. Enquanto ela
   está aberta, o aparelho manda um **"estou aqui"** ao servidor a cada 20 segundos.
3. **Quem entra depois das 21h** joga as rodadas que faltam. As que já passaram contam como W.O.

## 5. Presença: o que é "estar online"

- **Online = o servidor recebeu um "estou aqui" nos últimos 60 segundos.** Quem conta a presença é
  o **servidor**, nunca o aparelho.
- O sinal sai **só com a página da Liga ao Vivo (ou a partida dela) aberta**. Abrir a home não basta.
  É a mesma ideia da Liga Global (abrir o app marca presença), mas aqui ela vale por minuto, não
  por dia.

## 6. W.O.

| Situação | O que acontece |
|---|---|
| Inscrito, **offline no apito** da rodada | **W.O.**: derrota por 0×3, 0 pontos. O adversário que estava online ganha 3×0 e 3 pontos, sem jogar. |
| Os dois da dupla offline | W.O. pros dois (0 pontos cada). |
| **3 noites seguidas** sem check-in | A inscrição cai (sai da liga) e ele precisa se inscrever de novo. Assim a tabela não enche de times fantasma. |
| Número ímpar online | Quem sobra joga contra o time de um inscrito ausente, que segue o **plano salvo dele** (isso já existe, `test:plano-salvo`). A partida vale normalmente. |

> As duplas são feitas **no apito de cada rodada, só com quem está online**, de preferência entre
> quem ainda não se enfrentou na noite e entre times de força parecida. Quem não está online no
> apito **não ganha dupla**: só leva o W.O. Por isso o W.O. que dá 3 pontos ao adversário só
> acontece quando alguém **cai entre o apito e o primeiro sinal da partida** (veja a seção 7).

## 7. O confronto: "ida e volta ao mesmo tempo"

Hoje uma partida do Olefoot é de **um** manager: ele decide os lances do time dele contra o time de
outro manager, que joga pelo motor. Pra um confronto ao vivo ser justo, sem esperar o modo dois
contra dois em tempo real:

- A dupla **A × B** joga **duas partidas ao mesmo tempo**: A manda em casa contra o time de B (no
  aparelho de A), e B manda em casa contra o time de A (no aparelho de B). As duas usam o plano do
  servidor, com a seed da rodada.
- **O confronto é decidido pela soma dos dois placares** (o agregado). Quem venceu o agregado leva
  **3 pontos**; empate no agregado dá **1 ponto pra cada**.
- Cada um vê, durante a sua partida, o placar da partida do rival **ao vivo**.
- Mais tarde, quando existir a partida dois contra dois de verdade (a sessão "Criar partida"), o
  confronto pode virar **uma** partida só. A tabela, a presença e o W.O. continuam iguais.

## 8. Quem cai no meio da partida

- O aparelho manda **cada escolha na hora** em que ela é feita (o momento decisivo, o batedor do
  pênalti).
- Se a conexão cai, **a partida não para**: o servidor fecha no fim do prazo com as escolhas que já
  recebeu. Os lances sem resposta usam a **escolha automática** que já existe (a mesma de quando
  acaba o tempo de decidir: o atleta escolhe pelo duelo de atributos).
- **Quem cai não toma W.O.**: o placar é o que o time dele fizer sem ele. W.O. é só pra quem não
  estava online no apito.
- Se ele voltar a tempo, a partida continua de onde está (o relógio é do servidor).
- **O placar que vale é a conta do servidor** sobre o plano dele e as escolhas recebidas (a mesma
  função `golDoLance` da custódia). O aparelho não manda placar.

## 9. Tabela

- **Tabela da noite:** pontos → saldo do agregado → gols pró → quem fez check-in antes.
  O 1º é o **Campeão da Noite**.
- **Ranking do mês:** soma os pontos de todas as noites do mês. A virada de temporada zera junto
  com as outras ligas (`CAMPOS_DA_TEMPORADA` e o SQL da virada).
- Os W.O. aparecem na tabela (coluna "W.O."), pra todo mundo ver quem falta.

## 10. Prêmios (proposta em EXP; o fundador fixa os valores)

| Prêmio | Quando | EXP |
|---|---|---|
| Jogou a noite inteira | as 3 rodadas, sem W.O. | 10 mil |
| Campeão da Noite | 1º da tabela da noite (com no mínimo 4 managers na noite) | 100 mil |
| 2º e 3º da noite | | 50 mil / 25 mil |
| Campeão do Mês | 1º do ranking do mês | 2 milhões + troféu |

Os prêmios saem pelo mesmo caminho da Legacy League: uma linha em `wallet_credits` com uma chave
única (`liga_ao_vivo:2026-12-14:campeao`), que nunca paga duas vezes.

## 11. O que muda no servidor

**Banco (Supabase), uma migração nova, fechada ao cliente como as outras ligas:**

- `liga_ao_vivo_inscritos`: quem está inscrito, desde quando, e as noites seguidas sem check-in.
- `liga_ao_vivo_presenca`: o último "estou aqui" de cada manager (uma linha por manager).
- `liga_ao_vivo_confrontos`: noite, rodada, A, B, seeds das duas partidas, placares, W.O., pontos.
- `liga_ao_vivo_escolhas`: as escolhas que chegam durante a partida.

**Rotas (Hono, `server/src/routes/ligaAoVivo.ts`)**, com as regras puras em `server/src/lib/ligaAoVivo.ts`:

- `GET  /api/liga-ao-vivo`: a noite de hoje (horários, rodada atual, minha dupla, tabela da noite e do mês).
- `POST /api/liga-ao-vivo/inscrever`: entra na liga.
- `POST /api/liga-ao-vivo/estou-aqui`: o sinal de presença a cada 20 s.
- `POST /api/liga-ao-vivo/escolha`: uma escolha durante a partida.
- `POST /api/liga-ao-vivo/tick`: fecha rodadas e faz as duplas. É chamada pelo agendador, com segredo.

**Tudo sai do relógio, sem depender de um job que pode falhar.** Como a Legacy League, a rodada é
fechada **em qualquer leitura** (quem abrir a página depois do prazo já força o fechamento). A dupla
de cada rodada é gravada uma vez só, com uma trava no banco (`unique(noite, rodada, manager)`), então
dois pedidos ao mesmo tempo não fazem duas duplas.

**O motor no Render grátis dorme depois de 15 min parado.** Para ele estar acordado às 21h:

- Um agendamento no **pg_cron do Supabase** (já usado pela Liga Global, roda sempre) chama o
  motor **às 20:25** pra acordar (leva até ~1 min) e depois **a cada 5 min até 22:00**, chamando o
  `tick`. Com as chamadas e os sinais de presença, ele não dorme durante a noite.
- Cuidado conhecido: o Render recusa `POST` sem cabeçalho `Origin`. O `tick` aceita `GET` com o
  segredo no cabeçalho, e o pg_cron chama com `GET`.
- Mesmo que o agendador falhe, a liga não trava: a primeira pessoa que abrir a página acorda o
  motor e fecha o que estiver atrasado.

## 12. O que muda na tela

- **Home:** um cartão "Liga ao Vivo · hoje 21h · faltam 2h10". Das 20:30 em diante vira
  **"Fazer check-in"**, e durante a noite mostra "Rodada 2 ao vivo".
- **Página `/liga-ao-vivo`:** contagem até o apito, botão de check-in/inscrição, a sua dupla da
  rodada, botão **Jogar agora**, o placar da partida do rival ao vivo e as tabelas da noite e do mês.
  Aviso fixo: **"Fique com o app aberto: offline no apito = W.O."**.
- **A partida** usa a mesma tela da Legacy League (`MatchQuickEngaged`, seed `…-LAV<confronto>`,
  modo Relâmpago). Não mexe em `src/partidaViva/` nem em `src/partida3d/`.
- **Lembrete:** aviso no Telegram às 20:30, porque o bot já existe. Notificação no celular fica pra
  depois.

## 13. Teste (`npm run test:liga-ao-vivo`)

O teste roda sem banco, só com as regras puras, e confere:

- os horários das rodadas em São Paulo (inclusive na virada do dia em UTC);
- que online é "sinal nos últimos 60 s";
- que offline no apito dá W.O. 0×3, e o adversário ganha 3 pontos;
- que o confronto agregado dá 3/1/0 pontos certos;
- que quem cai no meio não toma W.O. e a partida dele fecha com a escolha automática;
- que as duplas da rodada são feitas só com quem está online, que ninguém joga duas vezes na rodada
  e que o número ímpar é tratado;
- que a tabela segue o desempate;
- que fechar a mesma rodada duas vezes dá o mesmo resultado;
- que 3 noites sem check-in tiram a inscrição;
- que os prêmios têm chave única.

## 14. Perguntas para o fundador (para eu começar)

1. **21h todo dia** como padrão, e "seguir a rodada real" só quando o Brasileirão voltar, em janeiro.
   **OK?**
2. **3 rodadas por noite** (21:00 / 21:15 / 21:30). Ou prefere outro número?
3. **Confronto "ida e volta ao mesmo tempo"** (cada um joga a sua, e vale a soma dos placares).
   **OK pra começar?**
4. **W.O.** = derrota por 0×3 e 0 pontos, o adversário online ganha 3 pontos, e 3 noites sem
   check-in tiram a inscrição. **OK?**
5. **Valores dos prêmios** da seção 10. **OK ou quer mudar?**
6. **Os dias:** todo dia mesmo (inclusive domingo)?
