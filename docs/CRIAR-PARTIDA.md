# Criar Partida — desafie um amigo, ao vivo

> 14/12. Modo amistoso entre dois managers, os dois online ao mesmo tempo. **v1 pronta no local (não commitada).**
> Teste: `npm run test:criar-partida` (motor + espelho + sala; `N=30` padrão).

## 1. Como funciona pro manager

1. Em **/match/criar** (ou "⚔ Desafiar um amigo ao vivo" na home) ele escolhe como o time entra (Fechadinho / Equilibrado / Pra cima) e **uma provocação** da lista (sem texto livre: nada de ofensa entre managers).
2. Sai um **código de 5 letras** e o link `/match/sala/CÓDIGO`, com botão de WhatsApp e de copiar.
3. O amigo abre o link, vê quem desafiou e a provocação, escolhe a postura e **aceita**. Sem conta, o link leva ao cadastro e **volta pra sala** depois (`guardarSalaPendente`). Sem time montado (menos de 7 jogadores), vai montar o time e volta.
4. No vestiário os dois apertam **"Estou pronto"**. O servidor gera **um plano só** e os dois veem uma contagem de 8 s até o apito, no mesmo relógio.
5. A partida roda na Legacy TV de cada um. **Quem ataca decide o lance**: no gol do seu time, você escolhe a opção (ou o batedor do pênalti). No lance do rival, seu aparelho mostra **"O rival decide"** e espera a escolha dele chegar.
6. No fim, os dois veem o mesmo placar, calculado pelo servidor, com **Revanche** e compartilhar no WhatsApp.

## 2. Uma verdade só (como nas outras partidas)

- **Um plano por partida**, com o dono da sala em casa. O motor roda com `pvp: true`:
  - no gol de fora, o rival também ganha opções (`decisivo.py`, `momento_decisivo(..., pvp=True)`);
  - no pênalti de fora, ele ganha a tabela por batedor (`penalti_de_fora_no_duelo`).
- Sem `pvp`, o motor é **idêntico** ao de antes: o teste confere partidas normais iguais, e `test:uma-verdade`, `test:custodia` e `test:motor-posses` passam.
- **O convidado recebe o mesmo plano espelhado** (`server/src/lib/partida/espelho.ts`):
  - casa e fora trocam de lado;
  - o campo gira 180°;
  - posse e momentum viram `100 − v`.
  - Assim ele joga "em casa" no aparelho dele. Ids repetidos nos dois elencos são renomeados e destrocados na visão de cada um.
- **O aparelho só escolhe.** As escolhas viajam pelo servidor, e **a primeira de cada lance vale e não muda**. O placar oficial é `contarPartida(plano, escolhas)`, a mesma conta da Partida Rápida. Nenhum aparelho diz o placar.
- **Lance sem resposta**: depois de 40 s o aparelho que espera segue com a **escolha automática**, a mesma do jogo solo.

## 3. Presença e W.O. (a mesma regra da Liga ao vivo)

- Cada aparelho consulta a sala a cada ~1,5 s (3 s com o campo aberto). Isso é o "estou aqui".
- **Quem não apareceu no último minuto antes do apito toma W.O.** (3 × 0 pro outro).
- **Quem cai com a bola rolando não toma W.O.**: a partida segue, os lances dele vão na escolha automática e o placar é a conta de sempre. É a regra de `docs/LIGA-AO-VIVO.md` §6.
  - Motivo: no teste num PC carregado, o 3D chegou a travar a aba por mais de 1 minuto. Com a regra antiga (W.O. no meio do jogo), celular fraco perderia partida sem culpa.
- Os dois sumidos: a partida segue e ninguém ganha no grito. Se nenhum aparelho fechar a partida, **o servidor fecha sozinho** 20 min depois do apito, com a conta.

## 4. O que a v1 NÃO tem (de propósito)

- **Sem comandos durante o jogo** (estilo, substituição, grito, replanejamento) e sem painel do intervalo. Vale o time que entrou, e cada lance do seu time é decisão sua. Replanejar exigiria os dois aparelhos trocarem de plano no mesmo instante. Fica pra v2.
- **Amistoso**: não mexe em progressão, ranking, liga, carteira nem filme da partida.
- **Salas na memória do servidor**: somem se ele reiniciar. Elas vivem 2 h. Basta pra uma partida de ~5 min.
- Sem conferir o elenco do amigo contra o cadastro dele no banco. O servidor limpa o time (7–11 titulares, atributos 20–99, ids únicos), mas confia nos números. Num amistoso sem prêmio isso é aceitável; **antes de valer qualquer coisa, o servidor precisa ler o elenco do banco**.

## 5. Segundo momento: desafios marcados

1. **Desafio com hora**: "Sábado 21h, eu × você". Fica numa tabela `desafios` (quem, contra quem, hora, provocação, status). A sala abre sozinha 10 min antes.
2. **Aviso**: notificação no app e push "seu desafio começa em 10 min". O W.O. do apito é a mesma regra.
3. **Conferência do elenco** pelo servidor (ver §4) antes de qualquer desafio que valha algo.
4. **Histórico de confrontos** ("Você 3 × 1 ele no geral") e o **rival declarado** do `docs/RPG-SOCIAL.md`. É aí que entra a resenha.
5. Mais tarde: desafio com aposta em OLE (só depois do item 3, com o saldo como verdade do servidor).

## 6. Arquivos

| Onde | O quê |
|---|---|
| `server/smartfield/decisivo.py`, `motor_posses.py` | `pvp`: decisão e pênalti de fora com opções |
| `server/src/lib/partida/placar.ts` | pênalti de fora com tabela usa o batedor escolhido |
| `server/src/lib/partida/espelho.ts` | o plano no ponto de vista do convidado |
| `server/src/lib/sala.ts` | a regra da sala (pura) |
| `server/src/routes/sala.ts` | `/api/sala…` com limite próprio por IP+sala |
| `src/match/salaClient.ts` | chamadas, o time da sala e a ponte do duelo |
| `src/pages/CriarPartida.tsx` | as telas: criar, convite, espera, vestiário, campo, resultado |
| `src/match/QuickPlanPlayer.tsx`, `src/pages/MatchQuickEngaged.tsx` | prop `duelo` / `sala`: esperar o rival, mandar a escolha |
| `scripts/test-criar-partida.ts` | o teste |

## 7. Medido

- 30 duelos: 31/31 gols de fora decididos por quem ataca; espelho 270/270 contas iguais e 30/30 voltas exatas.
- 40 duelos: 71 gols da casa × 41 de fora. **O motor dá vantagem a quem joga em casa**, e o dono da sala é sempre a casa. Na revanche vale trocar: quem aceitou cria. Num duelo que valha algo, sortear o mando ou jogar ida e volta.
- No navegador (Chrome, 14/12):
  - criar, convite com provocação, entrar, vestiário, contagem e apito funcionaram;
  - os dois aparelhos com o mesmo jogo espelhado (posse 67 × 33 de um lado, 33 × 67 do outro);
  - as escolhas dos dois lados chegaram ao servidor (as do rival e a do dono, no minuto 20);
  - o W.O. saiu igual nas duas telas.
  - **Não vi uma partida até o apito final no navegador.** Neste PC o 3D da Legacy TV travou a aba do Chrome (16–32 s por quadro), e no lance 3D a aba ficou presa. O 2D roda normal (23 ms por quadro). O placar final está coberto pelo teste (`contarPartida`), não por uma partida assistida. **Falta jogar uma de verdade em dois aparelhos** (PC + celular).
