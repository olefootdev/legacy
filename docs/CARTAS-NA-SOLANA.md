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

### Aprovação
Fundador: aprovou arte e textos em 01/01/2027. **Lugano: falta, por escrito.** Os arquivos aprovados estão no repositório privado, em `solana/lugano/`; subir exatamente estes (sha256), sem gerar de novo:
- `prata.jpg` `56bccc8ff8146f394bef431c7f1938bce6458c9e6ab693b51475f5f804a24c26`
- `prata.mp4` `d05f2360b5a06d97dab174c487f00b418811707317005d789bc283dfc94c1e14`
- `rara.jpg` `cac0af087e52f397304d4460b5225e8027d3566fe5d224548a31d78cf1fc3d29`
- `rara.mp4` `5d729f8fe038ac3b5426c486eba248d7322a66ef1c69b0e8018396c211b20e35`
- `ouro.jpg` `39cb9e0b5c70c6e5df02f468ff3ac7e8dcf7e17b6a4f9565770553797b34f812`
- `ouro.mp4` `50237181147ad88fc3d0a73d9c08cf8de2043319c9db7721dd7ae279ade04fc3`
- `celeste.jpg` `fd7c0c1ebd5cc973d248ae5d80d6a62de44e7b8b4628403ccacbd7ef17ace6fb`
- `celeste.mp4` `fc173baa4752321629c9b527980ff002f26806bc31d8e3e36910ccad290ffe68`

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
