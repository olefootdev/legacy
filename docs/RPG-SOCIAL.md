# RPG SOCIAL — o Olefoot como um mundo que todos mexem (14/12)

Pedido do fundador: "Hoje o Olefoot é muito sobre decisões do manager. Queria um espírito de RPG:
a pessoa toma decisões que interferem na vida de todos do game — aumentar o preço dos jogadores,
comprar e vender entre managers, descobrir jogadores, fazer propostas… Mexer com o brio, o ego e a
resenha."

## O diagnóstico em uma frase

O Olefoot **já tem a economia** de um RPG compartilhado (preço que se move, mercado entre managers,
propostas, leilão), mas ela acontece **em silêncio**: quem compra não é visto, quem é vendido não fica
sabendo do lucro do outro, quem perde não tem como cobrar. Falta a **camada social** — a fama, a
rivalidade e a conversa em volta de cada ação. É ela que dá brio, ego e resenha.

## O que já existe (medido no código)

| Peça | Onde | Estado |
|---|---|---|
| Preço do jogador muda com o jogo (OVR, forma, idade, raridade, lesão) | `src/economy/marketValue.ts` | vivo, mas **só no aparelho** |
| Bolsa ao vivo: ticker, OLE-100, índice, leilão-relâmpago do MVP | `/mercado/vivo` (`MercadoVivo.tsx`) | vivo |
| Compra e venda entre managers, preço livre, ágio visível | `squadMarket.ts` + `/clube/valores` | vivo |
| Proposta, contraproposta, aceite (negociação P2P) | `marketOffers.ts` | vivo (só prospects, em EXP) |
| Empréstimo / aluguel de jogador | `squadMarket.ts` (`list-loan`, `rent`) | vivo |
| Feed público do mercado | tabela `market_activities` | existe, **ninguém mostra direito** |
| Amizade real entre managers, busca por nome | `manager_friendships` + `/manager/amigos` | vivo |
| Arena: assumir o lance do filme de outro manager e fazer melhor | `/match/arena` | vivo |
| O adversário ausente joga com o plano salvo dele | `planoSalvo.ts` | vivo |
| Coroas do dia, ranking, Liga Global | `daily_crowns`, `/ranking` | vivo |

O plano da economia (`docs/RPG-PRICE-LIVE.md`) já cobre o lado do **dinheiro**. Este documento cobre o
lado das **pessoas**.

## Os 4 motores de engajamento social (e o que cada um mexe)

1. **Ser visto** (ego): tudo o que você faz de grande vira notícia com o seu nome.
2. **Ser cobrado** (brio): alguém que você venceu, vendeu ou humilhou tem como responder.
3. **Ter uma história com alguém** (rivalidade): o jogo lembra o que aconteceu entre dois managers.
4. **Ter o que falar** (resenha): cada fato vira uma figurinha que dá vontade de mandar no grupo.

## 10 propostas, da mais barata à mais ousada

### 1 · O JORNAL DA RODADA (resenha) — custo baixo
Um mural público, estilo manchete de jornal popular, alimentado pelo que **já acontece**:
`market_activities`, resultados, arena, leilão. Exemplos de manchete gerada:
- "**@fulano** vendeu o zagueiro por 3× o que pagou. **@ciclano** pagou."
- "**@beltrano** levou 4 do **@fulano** e ainda não respondeu o desafio."
- "Ninguém segura o FC Tal: 6 vitórias seguidas."
Cada manchete tem **botão de compartilhar** (card pronto pro WhatsApp/Instagram) e reações
(🔥 😂 🤡). É o mesmo filão do "Cartola + grupo de WhatsApp", só que nascendo dentro do jogo.

### 2 · RIVAL DECLARADO (brio) — custo baixo
Depois de uma derrota para um manager real, aparece **"Declarar rivalidade"**. A partir daí, o jogo
guarda o **retrospecto** dos dois (vitórias, gols, maior goleada, jogadores negociados entre eles) e
toda partida entre eles vale **o dobro de pontos de ranking** e vira manchete. O rival recebe uma
notificação: "**@fulano** te declarou rival".

### 3 · A LEI DO EX (resenha + RPG) — custo médio
Jogador vendido por um manager **guarda a memória** do ex-dono. Quando enfrenta o ex-time, ganha um
pequeno bônus de mentalidade (o motor já tem psicologia e skills por jogador) e, se marcar, a manchete
sai sozinha: "**Lei do ex!** O atacante que o @fulano vendeu fez o gol da vitória". Toda venda vira
um risco com nome.

### 4 · OLHEIRO PIONEIRO (descobrir jogadores) — custo médio
Cada manager tem **um palpite de olheiro por dia**: marca um jogador barato (prospect, revelação) do
mercado. Se o preço dele subir 50% em 7 dias, o manager ganha o selo **"Descobriu"** no perfil do
jogador **pra sempre** ("descoberto por @fulano") e uma pequena comissão. Quem descobre primeiro leva:
corrida pública, ego no perfil, e o mercado ganha "informação" que os outros podem seguir.

### 5 · PROPOSTA PÚBLICA / CHAPÉU (ego + RPG) — custo médio
Hoje a proposta é privada. Opção de fazer **proposta pública** por um jogador de outro manager: todo
mundo vê "**@fulano** ofereceu 20 mil pelo seu camisa 10". Recusar também vira notícia. Outros
managers podem **cobrir** a oferta (leilão aberto, prazo de 1h). Mexe com o dono ("vai vender o
craque?") e com quem perdeu a disputa.

### 6 · CLÁUSULA DE RESCISÃO (RPG que interfere na vida dos outros) — custo médio
Cada jogador tem uma cláusula = valor de mercado × 2 (o dono pode subir, pagando uma taxa semanal).
**Qualquer manager pode pagar a cláusula e levar o jogador sem pedir licença.** É a ação de RPG que
mais "interfere na vida do outro": obriga todo mundo a decidir quanto protege cada craque. O dono
recebe o dinheiro e a manchete ("**@fulano** pagou a multa e levou seu artilheiro").

### 7 · INFLUÊNCIA NO PREÇO (interferir no mercado de todos) — custo médio
O preço hoje muda pelo jogo. Somar **demanda real**: quanto mais managers procuram, propõem ou
seguem um jogador, mais o preço dele sobe para todos. Uma "corrida" por um atacante encarece o
atacante — o jogador que "descobriu" primeiro (nº 4) lucra, quem chega tarde paga caro. É o
mecanismo que faz uma decisão de um afetar o bolso de todos. (Precisa antes do *gap nº 1* do
RPG-PRICE-LIVE: o preço como verdade no servidor, não só no aparelho.)

### 8 · REPUTAÇÃO DO MANAGER (ego) — custo baixo
Um título que muda com o que a pessoa faz, visível em todo lugar onde o nome aparece:
"Tubarão do mercado" (lucro em vendas), "Pai da base" (prospects que valorizaram), "Carrasco"
(goleadas aplicadas), "Freguês" (derrotas seguidas para o mesmo rival), "Fujão" (W.O. na liga ao
vivo, recusou desafio). Os negativos são os que mais geram resenha — e todo mundo quer tirar o seu.

### 9 · DESAFIO COM PROVOCAÇÃO (brio) — junto com o CRIAR PARTIDA
O convite do desafio leva uma **frase de provocação** escolhida de uma lista (sem texto livre, pra não
virar ofensa): "Vem perder de novo", "Hoje não tem VAR pra te salvar"… O resultado gera o card da
resenha com o placar e a provocação. Recusar ou não aparecer vira "Fujão" por 24h.

### 10 · O CONSELHO DOS MANAGERS (interferir na vida de todos) — ousado
Uma vez por semana, os 20 managers mais bem colocados votam **uma regra da semana** entre três
opções do jogo: "mercado com taxa 0", "pênalti vale em dobro no ranking", "cláusulas -20%". A decisão
de alguns muda o jogo de todos por 7 dias — política, alianças e muita resenha.

## O que eu faria primeiro (ordem)

1. **Criar Partida** (desafio ao vivo entre amigos) — é o pedido 3 e o melhor motor de resenha que
   existe: dois amigos, ao mesmo tempo, um placar pra cobrar no grupo. Entra junto a **provocação**
   (nº 9) e o **card de resultado** pra compartilhar.
2. **Jornal da Rodada** (nº 1) + **Reputação** (nº 8) — usam dados que já existem, transformam o
   silêncio em notícia e põem o nome do manager em evidência.
3. **Rival declarado** (nº 2) — amarra o Criar Partida, a Liga ao vivo e o ranking numa história.
4. **Olheiro pioneiro** (nº 4) e **Proposta pública** (nº 5) — o RPG do mercado com nome e sobrenome.
5. **Cláusula** (nº 6) e **Influência no preço** (nº 7) — depois do preço virar verdade no servidor.
6. **Conselho** (nº 10) — quando houver gente suficiente pra ter política.

## Cuidados

- **Nada de texto livre entre managers** no começo (provocação por lista, reações por emoji): a
  resenha não pode virar ofensa nem dar problema de moderação antes de ter equipe pra isso.
- **Tudo que mexe no dinheiro dos outros** (cláusula, influência no preço, conselho) precisa do preço
  e do saldo como verdade **no servidor** antes — senão vira porta para trapaça.
- Os títulos negativos ("Fujão", "Freguês") **sempre têm saída**: some depois de uma vitória ou de 24h.
