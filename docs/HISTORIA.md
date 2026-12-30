# Modo história: 9 de Respeito

Sete capítulos em `/historia`. Cada campo tem um dono; cada vitória pinta um traço do 9.
O plano completo está em `docs/reset-2027/PLANO.md`. Aqui está o que o código faz.

## Regras

- **O placar é só do motor.** O chefe é um adversário comum da Partida Rápida, com id `historia-c1` a `historia-c7`.
- **Duas portas, a mesma partida:** "Entrar em campo" abre em 3D (`/match/ao-vivo`); "Jogar só no painel" abre `/match/quick`.
- **Decidido nos pênaltis:** a vitória guarda `pen: true`, e o resultado, a lista e a capa dizem isso.
  A história lê o resultado depois (`comPartidaNaHistoria`, no reducer). Pênaltis valem.
- **Um capítulo abre o outro.** O prêmio (20, 30, 40, 50, 60, 80 e 100 mil EXP) é pago uma vez, na primeira vitória.
- **Força fixa.** O chefe não acompanha o time de quem joga: treinar, escalar e contratar fazem diferença.
- **Escolhas** são uma vez só e mexem no chefe em no máximo 3 pontos (`ajusteDoChefe`).
- **Missão extra**: uma por capítulo. Pode ser feita voltando ao capítulo vencido.
- **O nome a giz** fica no save da pessoa. Não aparece na capa que ela manda nem para outro jogador.
- **Nada à venda** muda capítulo, missão ou medalha. O link da capa não usa código de indicação.
- **Nunca zera na virada.** Viaja no `onboarding_flags` (sem migration) e junta os aparelhos.

| Escolha | Peso no chefe |
|---|---|
| 2 · aceitar o envelope do Ícaro (+30 mil na carteira) | Ícaro +2 |
| 3 · arriscar o craque | Capitão −2, Gêmeos +2 |
| 4 · chamar a Tita | Doutora +1, Ícaro −1 |
| 5 · ler o caderno | Doutora −2, Ícaro +2 |
| 6 · contar quem é o Ícaro | Seu Nove +1, Ícaro −2 |

## Medalhas

As 10 da família `historia` agora se ganham: uma por capítulo, Meu 9 (escrever o nome), Capa da Resenha
(as 7 vitórias) e 9 de Respeito (7 capítulos e 7 missões). A ordem depois da vitória é traço, capa, texto e medalha.

## Dificuldade

`npm run estudo:historia` (`N=1000` para fechar números). Vitória, com pênaltis meio a meio:

```
50 cartas do catálogo · 1000 partidas por confronto, 5 clubes sorteados · % de vitória (pênaltis meio a meio)
Clube                   média   OVR     TER     COR     EST     FAI     CEN     VEL     ICA
Grátis, sem craque         30    40     38%     34%     18%     20%     17%     12%      9%
Grátis, 1 craque           35    44     51%     53%     30%     36%     32%     24%     16%
Preparado (+6)             40    45     60%     67%     38%     47%     41%     32%     22%
Montado (+14)              51    52     73%     85%     60%     70%     64%     57%     41%
Forte (+24)                61    63     81%     92%     72%     88%     82%     77%     61%
Chefe (média/OVR)                     32/40   43/45   43/45   51/53   55/57   59/61   64/66
Gols por jogo, clube preparado      1.7-1.2 2.2-1.3 1.3-1.8 1.8-1.9 1.6-2.0 1.5-2.3 1.1-2.6
```

O clube do teste usa cartas Basic e Rare do catálogo; "craque" é o jogador criado, com 82 ou mais em tudo.

Mexeu em `src/historia/chefes.ts` ou no motor: rode de novo. A formação pesa muito: no motor de hoje,
4-4-2 e 4-2-3-1 rendem bem menos que 4-3-3 e 5-3-2 com os mesmos jogadores.

## Arquivos

- `src/historia/historia.ts`: estado e regras (puro). `chefes.ts`: os 7 times. `capitulos.ts`: os textos.
- `src/historia/Palco.tsx`: as animações (abertura, chefe, traço, capa, nome). Toque pula; com menos movimento, quadro parado.
- `src/pages/Historia.tsx`: mapa, capítulo, ficha do chefe e resultado. `HistoriaCard.tsx`: o banner do Modo Carreira na Home, logo abaixo do nome do manager; a aba Carreira do menu fica em `Layout.tsx`.
- Arte: `public/historia-arte/` (`cena-1..7`, `chefe-1..7`), **fora do git**. Na publicação vem da pasta `historia/`
  do `olefoot-arte`. Sem ela, a história roda com fundo liso.
- `npm run test:historia`: 33 verificações.

## O Muro (`/muro`) e o desafio por link (`/segura`)

Os dois abrem sem conta. O que a pessoa fez fica no aparelho (`nove-muro`) e entra no clube quando ele nasce (`LevaDoMuro.tsx`).

- **O Muro:** escreve um nome, recebe o cartão (PNG feito no aparelho), manda. O nome não vai no link nem no servidor.
- **Muro público:** só se a pessoa pedir. Só primeiro nome ou apelido, pelo filtro de `server/src/lib/muro.ts` (o aparelho
  avisa, o servidor manda). O banco guarda o nome e o hash de uma chave; a chave fica no aparelho e só ela apaga. Três
  denúncias de pessoas diferentes tiram o nome do ar até o admin decidir (Admin → Sistema → Suporte). O filtro não
  adivinha tudo: a denúncia existe para isso.
- **Segura a bronca:** 70 minutos, 1×0, o Terrão contra o Corre do Morro. Três escolhas de como segurar e os lances
  decisivos. O placar é do motor (`from_minute`). O link leva a partida (`?j=`) e os minutos: todos jogam a mesma. Vai sem
  a sessão de propósito, para o DNA do clube não mudar a partida. Não paga EXP nem medalha; guarda só o recorde.
- **As 24 partidas** (`seguraSementes.ts`) foram escolhidas entre 330 por `scripts/escolher-sementes.mts`: as que dependem
  da decisão. Fechar, segurar a bola e contra-atacar seguram até o fim em 50%, 46% e 46%. **Mudou o motor, refaça.**
- **Preview no WhatsApp:** o build grava uma cópia do `index.html` por link (`scripts/preview-dos-links.ts`), com a imagem
  de `public/og` (`npm run gerar:og`). Não depende do servidor estar acordado.
- **Contagem:** `muro_contas` soma por dia quantos abriram, escreveram e mandaram. Só número.
- **Para o muro público abrir:** migração `20261230120000_muro_nomes.sql` e deploy do `server/`. Sem isso, o cartão e o
  desafio funcionam; só a parte pública não aparece.
- `npm run test:muro`: 30 verificações.

## Ainda não existe

Doutora lendo os hábitos de quem joga (hoje ela só joga pelos atributos); plano salvo do Ícaro.
