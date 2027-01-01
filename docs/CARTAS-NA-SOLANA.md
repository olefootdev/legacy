# Cartas numeradas na Solana

Decisão do fundador (01/01/2027): começar pelas cartas, com a pré-venda do token fechada. Primeiro na **rede de teste**.

## Como funciona
1. **Pix segura a vaga.** Gerar o Pix de uma carta de edição fechada reserva 1 vaga por 45 min (o Pix vence em 31). Sem vaga, não existe cobrança.
2. **Pagar dá o número.** O menor livre: "17 de 95". A carta entra no time na hora. Uma por conta em cada edição.
3. **Levar para a carteira** (tela Carteira). A Olefoot paga a taxa e a carta nasce na carteira Solana vinculada e assinada.
4. **Pix devolvido.** Se a carta nunca saiu do jogo, o número volta à venda. Se já saiu, o número morre e a carta é cancelada na rede à mão.

Na 1ª versão a carta **não se revende**, nem fora nem dentro do jogo. Abrir depois é uma transação por edição (destravar a coleção) mais a regra que passa o número ao novo dono, que ainda não existe.

## O que garante
- Nunca existe a 96ª: a trava é no banco (`carta_reservar` e o gatilho do pagamento).
- Nunca existem duas nº 17: o endereço sai da chave do emissor + carta + número, e a rede recusa repetir.
- Pix pago depois do prazo e sem vaga: não confirma. Fica em `payment_webhooks_log.error_message` com `EDICAO_ESGOTADA` ou `CARTA_REPETIDA`. **O dinheiro tem que ser devolvido à mão no Mercado Pago.**

## Ordem para ligar
1. Importar `legends/lugano/legend.json` no painel.
2. SQL `supabase/manual-patches/20270103_lugano_edicao_fechada.sql`.
3. SQL `supabase/manual-patches/20270103_cartas_numeradas.sql`.
4. Deploy do servidor no Render e do site.
5. Só então pôr à venda. Sem o passo 3 a carta vende **sem número e sem trava**.
6. Subir as mídias no Arweave (seção abaixo).
7. Ligar a Solana, quando for a hora: `SOLANA_CARTAS_REDE` e `SOLANA_CARTAS_CHAVE` no Render (e `SOLANA_CARTAS_RPC`, opcional). Sem elas a pessoa vê o número e o botão não aparece.

## A chave do emissor
- Criada pelo fundador, no computador dele. Nunca em chat, git ou print.
- **Não é a chave da tesouraria do token.** Carteira separada, com pouco SOL (uns 0,5 por vez).
- Não trocar com a venda em andamento: os endereços saem dela. Guardar cópia.
- A rede de teste e a principal usam chaves diferentes. Carta começada numa rede não muda para a outra: **não ligar a rede de teste no servidor de produção com cartas vendidas de verdade.**

## As mídias (imagem, vídeo e ficha)
A Solana guarda dono, número e total. A ficha com nome, história, imagem e vídeo mora no **Arweave**: paga uma vez, não depende do nosso site e **não dá para apagar nem corrigir**. São quatro conjuntos, um por edição; o número não aparece na arte porque a mesma serve a edição inteira.

1. `npm run gerar:midias-solana -- <pasta>` grava as quatro imagens (1600×1600) e vídeos (6 s, em volta) a partir do card do Álbum. Precisa da arte em `public/historia-arte`. A saída é arte: repositório privado.
2. `npm run cartas:midias -- <pasta>` mostra as fichas. Com uma chave de teste, sobe no ambiente de teste (apaga em ~3 dias, nunca vai para o Arweave).
3. **O fundador e o Lugano aprovam arte e textos, por escrito.**
4. O fundador roda com `--de-verdade`, no computador dele, e o resultado vai para `PERMANENTE` em `server/src/lib/cartas/midias.ts`. Deploy no Render.

Sem o passo 4 a rede de verdade não emite: o botão não aparece. O envio usa o Turbo, da ArDrive, pago em SOL. O Irys, dos tutoriais antigos, parou de gravar no Arweave em 01/11/2026.

### O verso
Cada fase mostra o que ela É no jogo: camisa, força inicial, os 13 atributos, as habilidades que disparam na partida, o bônus do time e uma estampa própria. Os dados moram em `src/album/lugano.ts`; `npm run test:verso-lugano` confere com o `legend.json` e com `skills.py`. Mudou atributo? Gerar as mídias de novo **antes** de subir no Arweave.

### Aprovação
Fundador: aprovou frente e verso em 01/01/2027. **Lugano: falta, por escrito.** Subir exatamente estes arquivos (sha256), de `solana/lugano/` no repositório privado, sem gerar de novo:
- `prata.jpg` `56bccc8ff8146f394bef431c7f1938bce6458c9e6ab693b51475f5f804a24c26`
- `prata.mp4` `a931d4f24c5f5da2a1ec79ef7f094eb82fd6ac849a33d9f2d80c89b9d48862f9`
- `rara.jpg` `cac0af087e52f397304d4460b5225e8027d3566fe5d224548a31d78cf1fc3d29`
- `rara.mp4` `5f56b0843ae04ac9a9950f87aeea62962889f39716cbd5f290a40ab55f2aa70f`
- `ouro.jpg` `39cb9e0b5c70c6e5df02f468ff3ac7e8dcf7e17b6a4f9565770553797b34f812`
- `ouro.mp4` `b15e59d5600d75b559d67ecf4b497f79e753d209db964ac61edf4b48feb06966`
- `celeste.jpg` `fd7c0c1ebd5cc973d248ae5d80d6a62de44e7b8b4628403ccacbd7ef17ace6fb`
- `celeste.mp4` `42208ed12d269d94302eaa00f112a6bafabf3bac5bae2a8a03f9a65602ee70ea`

## Custo medido
Solana local, com o programa oficial: 0,0024 SOL por carta, 0,0012 por coleção. As 3.600 cartas, perto de 9 SOL.

## Conferir
```bash
npm run test:cartas-numeradas   # vaga, número, devolução, portas do banco
npm run test:carta-na-rede      # emissão numa Solana local com o programa oficial
npm run cartas:rede-de-teste -- chave-de-teste.json   # emite de verdade na rede de teste
```

## Falta
- Ver a carta numa Phantom. Na rede de teste já saíram as nº 1 e 2 (01/01/2027), coleção `CaLxiNdPvKhAWNjt8xDhnjE4QVka9co4EzC9hhF1M7eu`.
- Parecer jurídico e contrato do Lugano cobrindo a carta digital.
- Botão no painel para cancelar na rede a carta de um Pix devolvido.
- Revenda.
