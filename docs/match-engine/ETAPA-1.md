# Etapa 1 — Abrir a porta do 3D · nota (06/12)

Roteiro: `docs/match-engine/ROADMAP.md`, decisão ⚑1: momentos 3D ligados; a cabine continua opcional.

## O que mudou

1. **3D ligado por padrão** (`src/partida3d/momentos3d.ts`, `momentos3dLigados`).
   - Antes, nenhum `.env` ligava `VITE_MOMENTOS_3D` e o 3D nunca entrava na partida.
   - Agora só `VITE_MOMENTOS_3D=0` desliga. `?3d=0` / `?3d=1` continuam valendo por aparelho.
   - Sem WebGL 2, continua 2D.
   - A mudança ficou no código, não num `.env`: os `.env` estão fora do git e a próxima máquina voltaria ao 2D.
2. **Palco preparado antes do apito na página de dev** (`/dev/partida-inteira`), como a Partida Rápida já fazia.
   - O palco nasce quando o plano chega.
   - O botão mostra "Aquecendo os atletas em 3D…" e o apito espera o palco, com teto de 25 s.
   - Era o "no começo o 3D não funcionou": o palco só começava a carregar no apito.
3. **Defeito achado na revisão: os extras 3D morriam no replan.**
   - Defesaça, trave e expulsão eram escolhidas uma vez, no plano do 1º tempo.
   - Depois do intervalo ou de qualquer comando do técnico (`from_minute`), os lances novos nunca viravam 3D.
   - Correção: `MomentosDaPartida.emendar(eventos, desde)` mantém o mesmo `Set` (o palco guarda a referência) e o passado intacto. Do minuto do plano novo em diante, refaz a conta de 3 a 5 momentos sobre a partida emendada.
   - Ligado nas duas páginas (`MatchQuickEngaged`, `PartidaInteira`).
4. **Régua do 3D mede momentos.** Cada lance que devia virar 3D (gol, decisivo, pênalti, extra escolhido) e se o 3D
   entrou em até 4 s: `momentos_pedidos`, `momentos_em3d`, `momentos_perdidos`.

## Testes

- `npm run test:momentos-3d`:
  - toda partida tem 3 a 5 momentos;
  - nenhum gol fica fora do 3D;
  - escolher não muda o plano nem o placar;
  - **novo:** "replan emenda os extras: mesmo Set, passado intacto, futuro do plano novo" (299 emendas). ✓
- `tsc` sem erro nos arquivos tocados.

## Partidas inteiras no navegador (4×, decisões automáticas)

| Semente | Placar | 3D em cena | Entradas | Momentos em 3D | Quadro P95 | Erros |
|---|---|---|---|---|---|---|
| etapa0 | 1×0 | 18,9% | 2 | 2/2 (o 3º decisivo sumiu no replan do intervalo) | 16,9 ms | 0 |
| etapa1 | 2×0 | 30,6% | 4 | 3/3 | 16,9 ms | 0 |

Antes desta etapa (Etapa 0): 0% em 3D e 0 entradas.

**Régua do roadmap:**
- 3D em cena em 100% das partidas com gol ✓ (2/2 no navegador; 1.000/1.000 na escolha);
- 0 erros ✓;
- P95 ≤ 33 ms no PC ✓.

## O que não fecha aqui

- **Celular:** nunca foi medido. O `?medir=1` grava os resumos em `localStorage` (`olefoot:3d:medidas`) para o fundador mandar o número.
- **Vigia de queda para o 2D:** existe só para a cabine (`VigiaDaCabine`). Os momentos duram segundos; o palco desce de qualidade sozinho (`nivel`).
- **Aparelho lento:** se o palco não ficou pronto em 25 s, os momentos que chegam antes dele ficam no 2D (regra antiga, de propósito: nada de boneco de blocos).
- **Bola rápida e 2 "teleportes"** (> 60 m/s sem voo nem corte) na partida etapa1: é a Etapa 4.

## Nota da Etapa 1: **9,2 / 10**

| Critério | Nota |
|---|---|
| o 3D entra na partida, sem chave nenhuma | 10 |
| palco pronto antes do apito, nas duas telas | 10 |
| nenhum momento perdido (gol, decisivo, extra, também depois do replan) | 9 (defeito do replan achado e consertado, com teste) |
| desempenho no PC, 0 erros | 10 |
| celular medido | 6 (fora do meu alcance; ferramenta pronta) |
