# Revisão final — MVP da partida 3D (14/12/2026)

## Veredito

**A partida 3D está pronta como MVP neste computador. Ainda não está no ar.** O site (game.olefoot.ai) roda o `main`, e o
trabalho do corpo 3D das últimas rodadas está aqui sem commit: corpo de atleta, bateria do corpo, palco sólido (rede e
trave), sem-atravessar e os teleportes. Para entregar falta um passo: trazer o `main` para cá, commitar, abrir o PR, fazer
o merge e o deploy (o site sai sozinho; o motor no Render precisa do Manual Deploy).

## O que foi conferido

| o que | resultado |
|---|---|
| tipos (`tsc`) e build de produção | limpos |
| partida inteira no navegador (`/dev/partida-inteira`) | apito → 2D → momento decisivo no 3D → escolha → lance → 2D segue; sem erro no console (só um 401 de login, esperado no dev) |
| velocidade do 3D neste PC (corpo novo ligado, modo dev) | mediana 60 quadros/s (16,7 ms), com engasgos que puxam a média a 49 |
| régua do legacy | **8,8 / 10** (meta 8) |
| régua da partida | **9,5 / 10** (pior: "o manager interfere" 6,5) |
| régua do goleiro (60 partidas, 122 gols) | bola atravessando o goleiro: **0** |
| diretor | Relâmpago 3min01s, Estendido 5min03s; todo gol visto; 0 corte seco |
| bateria do corpo (20 partidas) | corpos limpos 98,57%; teleporte à vista 0,6/partida |
| câmera 3D, espetáculo, leitura, adrenalina, relógio, uniforme, Player Lab, contatos, voz, momentos 3D, uma verdade, custódia, plano, filme, arena, motor de posses, prova de causa, plano salvo, cadeia de lances, liga, liga legacy, temporada | passam |
| motor e site de produção | respondem (`/health` ok, site 200) |

## O que bloqueia a entrega

1. **Trabalho sem commit e `main` 9 commits na frente.** O `main` apagou o corpo livre e mexeu em 9 arquivos que também
   mudaram aqui (`publicar.yml`, `vite.config.ts`, `uniforme3d.ts`, `corpoBase.ts`, `vitrine.ts`…). Nesses, a versão
   daqui é um rascunho mais velho do que foi para o `main`: no merge fica a do `main`, mais o que é novo daqui. As
   mudanças locais em `public/partida3d/livre/` (corpo apagado) são descartadas.
2. **Nada de arte comprada no repositório público:** o corpo novo é código (procedural, sem arquivo), então pode ir.
   O JOHN continua indo pelo `olefoot-arte`.

## O que não bloqueia, mas vale ver logo

- **`test:partida-viva`: 4 falhas que já existiam no código commitado** (não são desta rodada): jogador correndo antes do
  apito (até 6,9 m), som do gol, barreira da falta fora dos 2–9,15 m, um jogador dentro da área no pênalti.
- **"Chute de 56 m"** apareceu no momento decisivo com o atacante a uns 25 m do gol: a frase sai do quadro do 2D, que
  pode estar em outro lugar do que o 3D mostra. Conferir.
- **Corpo novo no celular** não foi testado (etapa 8.3 do PLANO-CORPO-ATLETA). Testar no aparelho antes de divulgar.
- **Os cortes longos** (cobrador de falta a 20–80 m, lateral, impedimento) ainda aparecem no lugar debaixo do clarão.
- `package.json` tem a chave `test:uniforme` duas vezes (vale a última).
- No Windows, vários testes chamam `python3`, que não existe aqui: rodam com `PYTHON_BIN` e `PYTHONIOENCODING=utf-8`.
