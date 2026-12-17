# OLEFOOT-EPIC-LAYER — jogadas reais no motor (16/12)

**Ideia do fundador:** em vez de listar à mão o que falta ("não tem jogada pela lateral, não tem cruzamento…"), assistir partidas épicas reais, anotar lance a lance e transformar o que se repete em jogadas que o Olefoot sabe fazer.

## 1. Como as partidas foram assistidas

- 8 vídeos (YouTube, 720p): Barcelona 6×1 PSG (UCL 16/17), Real Madrid 4×2 Bayern (UCL 16/17, prorrogação), Barcelona 4×0 Manchester City (UCL 16/17), Brasil 4×0 Chile (2007), Alemanha 0×2 Brasil (final da Copa 2002), Racing 1×0 Flamengo (Supercopa 1992), Real Madrid 0×3 Barcelona (La Liga 05/06, só melhores momentos), Inglaterra × Argentina (semifinal da Copa 2026).
- Cada jogo foi cortado em folhas de 16 quadros (1 quadro por segundo, com o tempo do vídeo) e assistido inteiro, folha a folha. Anotação minuto a minuto + uma linha por lance que chega ao terço final (origem, zona, ações, desfecho, padrão, confiança).
- Os vídeos e as anotações ficam **fora do repositório** (`C:\projetors-dev\olefoot-epic\`): `jogos/<jogo>/notas.md` e `lances.jsonl`. Aqui fica só o que virou regra do jogo.
- **Limite honesto:** a câmera aberta da TV mostra jogadores pequenos e corta para close e replay; perto de metade dos lances ficou com `confianca: baixa`. As contagens são direção e ordem de grandeza, não medida exata.

## 2. O que os jogos mostraram (6 partidas completas, 530 lances)

Lances por partida que chegam ao terço final, por família (o mesmo classificador lê o motor em `estudo_epic.py`):

| Família | Real | Motor antes | Motor com a camada |
|---|---|---|---|
| Escanteio levantado na área | 9,5 | 6,5 | 6,5 |
| Escanteio curto | 1,3 | **0** | 0,9 |
| Falta levantada na área | 9,2 | 4,7 | 7,0 |
| Falta direta / pênalti | 2,7 | 1,4 | 2,1 |
| Ponta corta pra dentro | 2,8 | 0,2 | 0,9 (2,1 iniciadas) |
| Linha de fundo e bola rolada pra trás | 8,7 | 0,2 | 0,4 (+ cruzamento do fundo; 8,5 iniciadas) |
| Cruzamento alto | 6,8 | 8,5 | 9,5 |
| Bola nas costas da zaga | 9,0 | **20,2** | 6,9 |
| Tabela | 2,6 | 4,1 | 5,1 |
| Conduz e dribla | 13,9 | **3,9** | 6,7 |
| Conduz | 16,3 | 10,9 | 13,8 |
| Total no terço final | 86,7 | 66,9 | 65,0 |

O que se repetiu em vários jogos:
1. **Bola parada levantada na área** (escanteio + falta lateral): a jogada mais comum em 5 dos 6 jogos; o Racing de 1992 e a Alemanha de 2002 viviam disso.
2. **O ponta de pé trocado conduz em diagonal pra dentro** (Robben, Messi, Ronaldinho, Ribéry): todos os 3 gols do Real 0×3 Barça, o pênalti do Bayern.
3. **Linha de fundo e bola rolada pra trás/rasteira** (gol contra do Kurzawa, gol do Racing, gol do Bayern).
4. **Rouba e arranca com a bola** (2 gols do Real na prorrogação, Messi contra o City, Ronaldinho no Bernabéu).
5. **O meia conduz por dentro até a meia-lua e resolve** (Messi contra o City: 3 dos 4 gols; o 2º gol do Ronaldo em 2002).
6. **O lateral que vira ponta** (Alaba, Marcelo, Daniel Alves, Salgado).
7. **Escanteio curto** (o Chile usou o jogo todo).

O motor de antes fazia **o dobro de bolas nas costas** do real e **um terço das conduções com drible**; não tinha escanteio curto nem o corte pra dentro.

## 3. Como a camada funciona (`server/smartfield/epic_layer.py`)

- **Biblioteca de jogadas**: cada jogada é uma sequência curta de passos do motor com direção — `corta_pra_dentro` (conduz pra dentro → dribla pra dentro → chuta), `linha_de_fundo` (conduz pro fundo → rola pra trás), `encara_e_fundo`, `lateral_por_fora` (passe pro lateral por fora → fundo → cruza), `arrancada` (só na transição e com campo livre), `conduz_por_dentro`, `tabela_e_entra`.
- **Quando o time vê uma jogada**: a cada célula nova da posse, se a situação pede (bola aberta entre 55 e 88% do campo, ou no meio na entrada da área, ou a transição com espaço), o portador escolhe uma — mais provável conforme a **classe** dele (ponta driblador, velocista, maestro…), o **atributo** que a jogada pede, o **DNA** do time e o **pé** (o canhoto na direita corta mais).
- **O que a jogada faz**: empurra o peso da próxima ação e dá a **direção** da condução/drible (pra dentro, pro fundo, pro gol) ou o **receptor** (o lateral por fora). **Não decide nada**: o duelo de cada toque, o xG e o placar continuam nas contas do motor. Se o portador escolhe outra coisa ou perde o duelo, a jogada morre.
- **Bola parada**: escanteio curto (13%) e falta do meio-campo ofensivo levantada na área (20%).
- **Equilíbrio** (bateria de 1.000 partidas, todas as faixas dentro): com mais condução, cada condução derruba um pouco menos (`falta_k` 0,72); a bola nas costas pesa menos quando não é a jogada escolhida (`freia_costas` 0,60); o atributo pesa pouco em *ver* a jogada (`attr_div` 120 — com 45 o craque via muito mais e as goleadas iam a 8%). Antes × depois: gols 2,88 → 2,84 · goleadas 5,3% → 5,4% · casa 47,2% → 43,2% · faltas 27,7 → 26,0 · cartões 4,7. `test:uma-verdade` 14/14, `test:custodia` 31/31, `test:prova-de-causa`, `test:plano-salvo` e `test:criar-partida` ✓.
- **Saída**: cada posse no plano ganha `ep` (a jogada) e `epok` (foi até o último passo). O campo 2D/3D ainda não lê isso — é o próximo passo.
- `OLEFOOT_EPIC=0` (ou `epic: false` no pedido) = o motor sem a camada.

## 4. Próximos passos

1. O campo 2D/3D ler `ep`: o lateral correndo por fora antes do passe, o ponta cortando pra dentro com o corpo virado.
2. Cruzamento rasteiro de verdade (hoje o "rolar pra trás" só existe da linha de fundo; o resto vira cruzamento alto).
3. Lateral longo na área, a "deixada" (corta-luz) e o chute de fora depois de rebote — vistos, ainda fora da biblioteca.
4. Somar a Copa 2026 (anotada por último: 64 lances, 1×2 com virada nos acréscimos; goleiro saindo, 1×1 na ponta e segunda bola dominam) às contagens da tabela.
