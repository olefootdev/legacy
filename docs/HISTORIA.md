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
50 cartas do catálogo · 300 partidas por confronto, 5 clubes sorteados · % de vitória (pênaltis meio a meio)
Clube                   média   OVR     TER     COR     EST     FAI     CEN     VEL     ICA
Grátis, sem craque         30    40     53%     43%     18%     19%     17%     13%      9%
Grátis, 1 craque           35    44     67%     65%     31%     34%     31%     25%     16%
Preparado (+6)             40    45     74%     76%     41%     48%     37%     31%     23%
Montado (+14)              51    52     80%     88%     63%     73%     61%     55%     35%
Forte (+24)                61    63     85%     96%     69%     88%     82%     77%     60%
Chefe (média/OVR)                     24/40   39/42   43/45   51/53   55/57   59/61   64/66
Gols por jogo, clube preparado      2.1-0.9 2.5-1.1 1.4-1.8 1.7-1.9 1.5-2.1 1.4-2.3 1.1-2.6
```

Conta nova de verdade (sorteio da fundação, 20 contas, 400 partidas por capítulo, margem ±5 pontos), time descansado:

```
                 TER  COR  EST  FAI  CEN  VEL  ICA
sem card         60%  56%  27%  32%  28%  24%  11%
com o card       66%  61%  33%  34%  33%  27%  17%
```

Em 30/12 a Cida caiu de 32 para 22 e o Mola de 42 para 38: o primeiro jogo de quem chega não pode ser cara ou coroa.

### Cansaço

- Capítulo que ainda não foi vencido **não cansa** o time: perder não deixa a próxima tentativa mais difícil.
- A **primeira vitória** de cada capítulo descansa o elenco inteiro (7 vezes na vida, sem como repetir).
- Jogar de novo um capítulo vencido cansa como qualquer partida.
- Titulares com 40% ou mais de cansaço: a ficha do chefe e a tela de derrota avisam e levam ao descanso no treino.

O clube do teste usa cartas Basic e Rare do catálogo; "craque" é o jogador criado, com 82 ou mais em tudo.

Mexeu em `src/historia/chefes.ts` ou no motor: rode de novo. A formação pesa muito: no motor de hoje,
4-4-2 e 4-2-3-1 rendem bem menos que 4-3-3 e 5-3-2 com os mesmos jogadores.

## O card do craque

`src/historia/card.ts` (regra, pura), `CardDoCraque.tsx` (desenho e tela de montar), `cardPraMandar.ts` (PNG feito no aparelho).

- Montado no capítulo 1, depois do nome a giz, ou no mapa da história. Dá para pular e fazer depois.
- 16 rostos desenhados e inventados, apelido (filtro do Muro contra palavrão; sobrenome vale) e posição. **Sem foto, de graça.**
- Um por conta (`cardDaHistoria` no jogador, id `card_…`). Mudar rosto, apelido ou posição mexe no mesmo jogador, e ir e voltar de posição não dá força.
- Nasce com a mesma força do jogador criado (~60) e entra no lugar do titular mais fraco da posição, se for melhor que ele.
- Cada capítulo vencido soma 2 pontos nos atributos, uma vez só. Fica dourado no sétimo.
- Contrato sem fim; não se vende nem se empresta (o servidor recusa também). Vale a medalha "Meu craque".
- No campo 3D ele usa o corpo padrão: o rosto desenhado aparece no card, no elenco e nas fichas. Rosto próprio em 3D continua em `/criar-jogador`.

## Arquivos

- `src/historia/historia.ts`: estado e regras (puro). `chefes.ts`: os 7 times. `capitulos.ts`: os textos.
- `src/historia/Palco.tsx`: as animações (abertura, chefe, traço, capa, nome). Toque pula; com menos movimento, quadro parado.
- `src/pages/Historia.tsx`: mapa, capítulo, ficha do chefe e resultado. `HistoriaCard.tsx`: o banner do Modo Carreira na Home, logo abaixo do nome do manager; a aba Carreira do menu fica em `Layout.tsx`.
- Arte: `public/historia-arte/` (`cena-1..7`, `chefe-1..7`, `rosto-01..16`, `cara-01..16`), **fora do git**. Na publicação vem da pasta `historia/`
  do `olefoot-arte`. Sem ela, a história roda com fundo liso.
- `npm run test:historia`: 45 verificações.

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

## O Álbum (31/12)

`/album`, com porta no menu do computador (COLECIONÁVEIS), no Perfil e na Carreira. São os cards holográficos 3D dos sete chefes, separados do mercado.

- **Regra** (`src/album/album.ts`): venceu o chefe = card de **Prata**; cumpriu a missão extra dele = **Ouro**. Nasce de costas e a pessoa vira (`ALBUM_VIRAR`, guardado em `historia.cards`). Subiu para Ouro, volta de costas.
- **Embaixador**: Diego Lugano, o oitavo card. Prata (a corrida com a bola no ar) com o primeiro chefe vencido, Rara (a taça) com o quarto, Ouro (o chute) com os sete, Celeste (o mais raro, só dele) com os sete e as sete missões. Textos em `src/album/ficha.ts`; arte privada `card-lugano-1/2/3/4.webp` e `cena-lugano-1/2/3/4.webp`. Para o Mercado, `busto-lugano-1/2/3/4.webp`: busto centralizado, 1000×1000. Carta com esse retrato vira figurinha em pé (`src/components/legacy/Figurinha.tsx`), com `figurinha-<nome>-N.webp` e `figurinha-fundo-N.webp` (1 Prata, 2 Ouro, 3 Celeste, 4 Rara). Falta a aprovação dele.
- É lembrança: sem preço, fora do mercado, não muda força, EXP nem medalha. Não tem numeração limitada; "2 de 7" é o lugar na coleção. Edição limitada de verdade precisa de contagem no banco.
- **Desenho** (`src/album/shader.ts`, `cartao3d.ts`): um passe de WebGL2 com camadas em profundidades diferentes (cenário, o 9 de metal, luz, moldura, personagem, placa). O card nunca se desmonta. Sem WebGL2 aparece a ilustração parada.
- **Arte** (privada): `historia/card-1.webp` a `card-7.webp` são os recortes dos chefes, 902×1200, fundo transparente; o cenário é a `cena-N`.
- Inclinar o celular mexe no card no Android. No iPhone, só o dedo: o Safari exigiria um pedido de permissão.
