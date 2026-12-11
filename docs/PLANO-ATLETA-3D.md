# PLANO DO ATLETA 3D — o que dá com a máquina que temos

Criado em 05/12/2026, depois do primeiro dia com Unreal 5.8 + MetaHuman no notebook (i7-1255U, Intel Iris Xe integrada, ~16 GB).

## Onde estamos (entregue hoje)

**Jogador completo com o uniforme Olefoot, rodando no navegador** — `/dev/digital?so=001&cam=corpo&corpo=john`.

**Corpo-base = JOHN (comprado).** É o único corpo: o corpo livre (MakeHuman) foi reprovado e apagado em 11/12, e o site publicado veste o JOHN (arte no repositório privado `olefootdev/olefoot-arte`).

| | |
|---|---|
| Corpo | JOHN (52 ossos `mixamorig:*`), porte atlético, 1,78 m |
| Rosto | Genesis 001 digitalizado (rosto da foto sobre a cabeça-base) |
| Uniforme | Listras amarelo/preto, calção preto, meião amarelo, chuteira branca, número 14 e nome nas costas, sigla OLE |
| Animação | parado, corrida, chute (os clipes do jogo, redirecionados) |
| Arquivo | `public/partida3d/premium/entrega/genesis001_john_olefoot.glb` — 12,7 MB, 29.079 triângulos, 52 ossos (fora do git: o JOHN é comprado) |
| Fotos | frente, 45°, costas, busto e corrida em `public/partida3d/premium/entrega/` (fora do git) |
| Botão novo | **baixar GLB** no `/dev/digital`: exporta o jogador da tela (corpo + rosto + uniforme + 3 clipes) |

O uniforme sai no GLB com o **nome** de cada peça e a cor principal; o desenho (listras, número) é pintado pelo shader do jogo. Fora do Olefoot ele aparece liso.

### O que o Unreal provou hoje

- MetaHuman roda **por script**, sem abrir janela: criar, ajustar a cabeça ao nosso molde, exportar a malha (GLB). Funciona no notebook.
- Pele, cabelo, barba e sobrancelha do MetaHuman foram aplicados no Genesis 001 por script.
- O esqueleto automático vem da nuvem da Epic (1 a 10 min, login já gravado).
- **O limite:** desenhar o MetaHuman com cabelo de fios trava a Iris Xe (GPU timeout). Montar o personagem completo também não passou ("sem rigging" mesmo após o esqueleto chegar — ainda sem explicação).

## O plano

### Etapa A — detalhe no JOHN (notebook, 3–5 dias)

Lido nas fotos de 05/12 (frente, 45°, costas, rosto, corrida), do que mais salta ao olho para o que menos:

| # | Onde | O que se vê hoje | O que fazer |
|---|---|---|---|
| 1 | Cabelo | Capacete fofo; a mecha vermelha é uma mancha; a linha do cabelo na testa é dura | Mechas em *cards* com alfa (`cabelo_esculpido.py`), degradê raspado nas laterais, mecha vermelha como faixa desenhada, linha da testa desfiada (`premium_couro`) |
| 2 | Pálpebra | Na piscada a pálpebra fica clara/brilhante (olho parece branco) | Pálpebra com a cor da pele em volta do olho e sem brilho |
| 3 | Pele | Luz da foto "gravada"; sem poro nem brilho de suor | Relevo (normal) de poro e brilho leve na testa/nariz; reduzir a sombra gravada |
| 4 | Camisa | Plástico liso: sem trama, sem dobra | Normal de tecido (trama + 2–3 dobras no tronco), punho e gola com debrum |
| 5 | Escudo e marca | Escudo OLE ok; o "ó" do lado esquerdo parece solto | Escudo bordado (relevo), marca menor e alinhada |
| 6 | Nome nas costas | "AYO" pequeno demais perto do 14 | Nome maior, mesma fonte do número |
| 7 | Calção e meião | Lisos | Trama + barra do meião com elástico |
| 8 | Pose parado | Braços duros, mãos abertas | Ombro mais solto, mão semifechada |
| 9 | Luz do lab | Sem oclusão nem contraluz forte | AO de tela leve + contraluz de estádio (o que o jogo já usa no 3D) |

**Rodada 1 (05/12, feita):**
- Pálpebra: `palp`/`tom` agora convertidos de sRGB (antes a pálpebra entrava ~2× mais clara); piscada rápida (fecha em 70 ms).
- Pele: poro por relevo de tela + zona T (testa e nariz) mais lisa e com brilho; aspereza 0,92 → 0,78.
- Cabelo (shader): degradê nas laterais e na nuca, mecha vermelha com o claro/escuro dos fios, brilho de fio no contorno. A malha do cabelo ainda é a mesma (mechas novas = rodar `scripts/digitalizar/e5.js` de novo).
- Uniforme (vale no jogo todo): nome das costas maior e com contorno, escudo com borda bordada, marca menor e alinhada com o escudo, vale das dobras mais marcado.
- Pose: mãos mais fechadas no lab. Braços: ainda iguais.
- Luz: contraluz de estádio mais forte. AO de tela existe com `?ao=1`, mas marca um retângulo escuro no gramado — fica desligado.
- Fotos antes/depois: `public/partida3d/premium/entrega/` (antes) e `entrega/depois/`.

**Rodada 2 (05/12, feita — plano aprovado, rodado inteiro no notebook):**
- **Textura de tecido** (vale no jogo todo, `uniforme3d.ts`): camisa com malha piquê (furinho de dry-fit) + faixas tonais em chevron; calção com sarja diagonal. São texturas geradas no código (sem arquivo), projetadas pela posição do corpo; mexem na cor, no relevo e no brilho. A gola e o que é estampado (número, escudo) ficam lisos.
- **Pose parado**: cotovelo levemente dobrado e cabeça sem inclinar de lado (`bracosDeAtleta(…, cotovelo)`, `nivelarCabeca(…, rolagem)`).
- **Lote**: os 36 Genesis exportados no corpo JOHN em `public/partida3d/premium/entrega/lote/olefoot_<id>.glb` (fora do git) — todos validados por reimportação, 52 ossos, 10,4–13,3 MB, 20,7–39,5 mil triângulos (427 MB no total). O 900 ficou fora (não é Genesis).
- **Fotos finais**: `entrega/final/` (frente, 45°, costas, busto, rosto, corrida).
- **Não deu neste notebook:**
  - *Cabelo em mechas novas*: o digitalizador (`scripts/digitalizar/e5.js`) precisa do MediaPipe (não instalado aqui), foi escrito para o Mac (Chrome e `sips`) e o cabelo do JOHN (`comprado/digital/`) saiu de outra rodada que não a do `publicar.sh`. O cabelo ficou com as melhorias do shader (Rodada 1).
  - *Etapa B*: não rodei o Unreal de novo — a montagem completa ainda para em "sem rigging" e a prévia com cabelo trava a Iris Xe. Fica para o Mac ou outra máquina.
  - Abrir o lab com **todos** os jogadores juntos (sem `?so=`) dá erro de carga (um arquivo de rosto/cabelo com tamanho inválido); um por um (`?so=<id>`) funciona em todos os 36.

**Cada item é medido com as mesmas 6 fotos** (frente, 45°, costas, rosto, piscada, corrida) — antes × depois, lado a lado.

### Etapa B — Unreal como fábrica de cabeça, sem tela (notebook, 1 semana)

Usar o MetaHuman só onde o notebook aguenta: **geometria**, não imagem.

1. Molde da foto → MetaHuman ajustado (já funciona) → exportar a cabeça (já funciona).
2. Encaixar essa cabeça no corpo JOHN no formato do `docs/ATLETA-PREMIUM.md` (`premium_pele` + olhos + córnea), com o anel do pescoço igual ao da cabeça-base.
3. Testar se a pele do MetaHuman (síntese de textura, roda no processador) exporta sem abrir a prévia. Se exportar, ela substitui a textura pintada.
4. Cabelo continua nosso (cards), porque o de fios do MetaHuman não vai pro navegador.

**Critério:** o Genesis 001 com cabeça MetaHuman ficar melhor que o de hoje lado a lado no `/dev/digital`, com GLB ≤ 10 MB.

### Etapa C — Unreal completo (precisa de outra máquina)

O que só vem com uma placa de vídeo dedicada:

- MetaHuman com cabelo de fios, fotos de cinema (card do gol, vitrine, apresentação).
- Game Animation Sample (corrida, drible, chute de verdade) redirecionado pro nosso esqueleto.
- O lance do gol em Unreal lendo o MatchPlan (Fase 2 combinada).

**Opções de máquina (decisão sua):**
| Opção | Custo | Observação |
|---|---|---|
| O Mac que você usa | zero | Se for Apple Silicon, aguenta bem mais. **Falta confirmar** se o editor do MetaHuman roda no Mac. |
| PC com RTX 3060 12 GB + 32 GB | compra | É o mínimo confortável para MetaHuman com cabelo de fios |
| GPU alugada por hora | por uso | Só para gerar o lote; nada de foto de atleta real sai da nossa máquina |

Fotos de atletas reais continuam só em máquina nossa — vale para as três opções.

## Decisões que são suas

1. Começo a Etapa A agora?
2. O Mac é Apple Silicon? Se sim, eu testo o MetaHuman nele antes de pensar em comprar máquina.
3. Escudo Olefoot no peito: usar o logo atual do jogo?
