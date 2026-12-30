# Respeito: EXP, crescimento e as 47 medalhas

`npm run test:respeito` (regras) · `npm run estudo:respeito` (números) · código em `src/respeito/`

## A regra

**EXP é combustível. Respeito é história.**

| | EXP | Respeito |
|---|---|---|
| Ganha | jogando, em prêmio, vendendo jogador | só com feito: partida, treino e medalha |
| Gasta | contratar, treinar, construir | nunca |
| Compra | sim, na loja | nunca |
| Na virada da temporada | fica | fica |
| Diz | o que você pode fazer | quem você é |

## O que já funciona

- **9 níveis** (`NIVEIS`): 0, 100, 350, 900, 2.000, 4.000, 7.500, 13.000 e 21.000. Cada nível do 2 ao 8 pinta um traço do 9.
- **Rotina**: vitória na Liga Olé ou Legends Cup 25, outra vitória 10, treino concluído 8, empate 4, derrota 2. Teto de 120 por dia.
- **47 medalhas**: Chão 40, Corre 150, Respeito 500, Lenda 1.500 pontos, uma vez cada. 40 já podem ser ganhas (as 10 da história em `docs/HISTORIA.md`); 7 estão "em breve".
- **Quem já joga recebe na hora** o que o save ainda prova, inclusive antes de a virada zerar os títulos.
- **Dois aparelhos**: medalha nunca some; vale a data mais antiga.
- **Telas**: álbum em `/manager/medalhas`, cartão no Manager e cerimônia fora da partida.

O save mora no aparelho e sobe para a nuvem. Ele não serve para prêmio em dinheiro nem ranking com valor: para isso, a conta precisa ser refeita no servidor.

## A arte

As imagens ficam fora deste repositório, que é público. Vão para `respeito/` no repositório privado `olefoot-arte`, e `publicar.yml` copia para `public/respeito/`. Sem elas, a medalha mostra o número no metal.

## A economia (ajuste aplicado em 29/12)

| | Antes | Agora | Onde |
|---|---|---|---|
| Vitória com 2 gols | 270 | 3.000 | `expBaseDaPartida` |
| Derrota sem gol | 80 | 900 | `expBaseDaPartida` |
| Legends Cup campeã | 177,5 milhões, até 4× | 3,5 milhões, até 2× | `LEGENDS_CUP_PHASE_EXP` |
| Boas-vindas | carteira e carreira | só carteira | `grantGiftExp` |
| Estruturas até o nível 3 | 20.350 | 1,2 milhão | `EXP_UPGRADE_COSTS` |

- Ninguém perde saldo, carreira nem estrutura já feita.
- Todo mundo começa Fraldinha: cargo é conquista. O cargo de Lenda passa de 2 copas para cerca de 37, contando só a Legends Cup.
- "Indicado ativo" no servidor é quem tem EXP de carreira acima de zero. Agora só ativa quem jogou.
- Conta nova tem carreira zero: em outro aparelho, no empate, a nuvem vence (`pickHigherFinance`).

- Bônus de desempenho ×10 (hat-trick 1.200, virada 900), para acompanhar a nova base.
- Estádio (em casa) e Megaloja (na vitória, ×10) rendem também na partida com plano do servidor. A renda é fixa: não multiplica com sequência nem com leitura de jogo.
- O teto ao abrir o save subiu para 1 trilhão. Antes cortava o saldo em 10 milhões e a carreira em 50 milhões.

## O que cada nível abre (próximas etapas)

Nunca força de time e nunca trava de capítulo: abre lugar na cidade.

| Nível | Abre |
|---|---|
| 2 · Conhecido na rua | Seu nome no Muro público |
| 3 · Nome no bairro | Encosta aí: desafio por link |
| 4 · Falado no morro | Apadrinhar um jovem de outro manager |
| 5 · Dono do pedaço | Rival declarado |
| 6 · Capa da resenha | Manchete própria no jornal |
| 7 · Respeitado na cidade | Chefes voltam para revanche |
| 8 · Referência | Disputar um bairro |
| 9 · 9 de Respeito | A 9 dourada com o nome que você escolheu |

## Quatro crescimentos, um caminho

1. **Você**: Respeito. O 9 que se pinta.
2. **Seus craques**: evolução por jogo e treino, idade, aposentadoria (existe).
3. **Seu clube**: estruturas, torcida e conselho (existe).
4. **Sua cidade**: bairros e amigos (vem com a história).

Jogar dá EXP e Respeito. O EXP melhora craques e clube. O time melhor vence o próximo chefe, que dá medalha. A medalha sobe o nível, e o nível abre gente nova para enfrentar.

## Ritmo (simulado, não medido em jogador real)

Dias até cada nível, com a história completa no ar. Supõe um ritmo de medalhas por metal; precisa ser calibrado com managers de verdade.

| Perfil | N3 | N5 | N7 | N9 |
|---|---|---|---|---|
| Casual, 2 por dia em 4 dias da semana | 7 | 33 | 174 | 820 |
| Regular, 5 por dia em 6 dias | 3 | 15 | 67 | 247 |
| Dedicado, 12 por dia | 2 | 9 | 33 | 118 |
