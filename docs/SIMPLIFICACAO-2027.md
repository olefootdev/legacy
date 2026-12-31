# Simplificação 2027 — menos texto, mais desenho, um botão

Aprovado pelo fundador em 31/12/2026: "simplificar o game, dar mais importância para os botões, enxugar os textos, deixar mais navegável".

## A regra de toda página
1. Abre com **uma ilustração, um título e, no máximo, uma frase curta** (`TopoPagina`).
2. **Um botão amarelo** por tela. O resto é contorno ou linha.
3. Regra, explicação e lista longa ficam **fechadas** (`Dobra`) até a pessoa pedir.
4. Letra de 14 px pra cima no que é novo; o antigo tem piso de 12,5 px (`.pagina-legivel`, em `index.css`).
5. Português do Brasil, "você". Nada de "em breve" na tela.

Peças: `src/components/ui/Porta.tsx` (`TopoPagina`, `PortaArte`, `LinhaPorta`, `Dobra`, `Arte`).
Artes: `public/historia-arte/pg-*.webp`, fora do git; moram em `olefoot-arte/historia/` e o robô de publicação copia.

## Onde cada coisa mora
- **Início**: Carreira, JOGAR e um próximo passo (`useProximoPasso.ts` escolhe). Cabe numa tela.
- **JOGAR**: Carreira, Partida (3D ou rápida), Liga, Amigo.
- **Clube**: Elenco, Treino, Estádio, Uniforme; plano de jogo; comissão, base, conselho, propostas, valores e coach em linha. O jogador que quer conversar é ouvido aqui.
- **Ligas**: uma porta por competição; voto da semana, troféus, conquistas e selos dobrados.
- **Mercado**: Comprar, Vender, Loja; lendas, leilões e bolsa em linha.
- **Perfil** (o rosto no topo): Respeito, missões, carteira, amigos, eventos, ajustes, ajuda e sair.
- **Cabine da direita**: só em tela larga (1536 px ou mais). Nada mora só nela.

## Missões do dia
Contam em qualquer partida jogada até o fim (`desafiosDepoisDaPartida`). Antes só andavam na Liga Global. `npm run test:missoes-do-dia`.
