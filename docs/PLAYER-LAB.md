# OLEFOOT PLAYER LAB — fábrica de atletas 3D

**Estado: V1 funcional (20/11), sem commit.** Abre em `/dev/player-lab` (dev) e `/admin/player-lab` (painel admin).
Código em `src/player-lab/`; gerador em `scripts/atleta3d/gerar_atleta.py`; testes em `npm run test:player-lab`.

## 1. O que é

Uma ferramenta pra criar, editar, organizar, aprovar e exportar atletas 3D com identidade própria,
em cima dos MESMOS corpos e do MESMO código que a partida 3D usa. Não é um segundo motor: o que
aparece no Lab é o que entra em campo.

A ideia central é o **Player DNA**: um JSON pequeno com as escolhas do atleta (porte, 32 controles
de rosto, 11 medidas de corpo, cabelo, barba, pele, uniforme). O DNA não guarda malha. O mesmo DNA
monta o mesmo atleta no Lab e na partida.

## 2. Auditoria (o que existia e o que mudou)

| Parte | Antes | Decisão |
|---|---|---|
| Corpos (`public/partida3d/atletas/<porte>.gltf`) | 4 portes MPFB/MakeHuman, 10 morphs de expressão + 4 de olhar, 4 cortes | **Preservado.** Ganhou 64 morphs de rosto e 3 cortes |
| Uniforme (`uniforme3d.ts`) | Pintado no shader pela posição de repouso (sem UV) | **Preservado.** Ganhou barba "bigode" e `soltarAtleta` (libera materiais no editor) |
| Esqueleto / clipes (`mixamo3d.ts`, `redirecionar.ts`) | Mixamo, clipes só com rotação + posição do quadril | **Preservado.** É o que permite mexer no corpo sem tocar nos clipes |
| Rosto vivo (`vida.ts`) | Expressões por nome de morph | **Preservado** (os morphs de rosto usam prefixo `f_`, não colidem) |
| Identidade do jogador | Sorteada pelo hash do id (pele, cabelo, barba) | **Mantida como padrão.** Quem tem DNA aprovado e vinculado usa o DNA |
| Simulação, servidor, regras | — | **Não tocados** |

Limites que a auditoria confirmou e que a V1 **não** resolve (ver § 11): cabelo em malha com recorte
(serrilha de perto), pele só com textura de cor, olhos sem cor por jogador, rosto esculpido de
jogador real.

## 3. Arquitetura

```
src/player-lab/
  types/dna.ts              schema v1, validação (sempre devolve valor na faixa), migração (v0 → v1)
  face-engine/controles.ts  32 controles (cada um = 2 morphs reais), teto de plausibilidade
  face-engine/presets.ts    30 bases de rosto em 10 categorias
  face-engine/aplicar.ts    liga os morphs; cabelo acompanha o crânio por escala; podarRosto (partida)
  body-engine/corpo.ts      medidas pelo esqueleto (inversas de repouso + posição dos ossos), 8 tipos físicos
  character/atleta.ts       DNA → atleta montado (uniforme + rosto + corpo)
  player-dna/semente.ts     sorteio reproduzível
  player-dna/vinculos.ts    ponte com a partida (DNA aprovado por id de jogador)
  player-dna/visual.ts      DNA → pele/cabelo/barba do shader
  player-factory/fabrica.ts geração em lote com coerência e sem clones
  player-library/banco.ts   biblioteca em IndexedDB atrás da interface `Repositorio`
  export-engine/exportar.ts GLB (GLTFExporter) + validação por reimportação
  quality-control/qc.ts     9 indicadores + regra de aprovação
  viewer/Palco.ts           estúdio: órbita, luz, clipes, miniatura, medidas
  components/, PlayerLab.tsx interface (celular primeiro)
  utils/zip.ts              .zip sem dependência
```

Dependências novas: **nenhuma** (three, React, lucide-react e Tailwind já estavam no projeto).

### Como o rosto é editado (geometria real)
O gerador carrega cada alvo do MakeHuman em cima do rosto já montado, mede o deslocamento de cada
vértice e grava como morph target: `f_<controle>_p` (mais) e `f_<controle>_n` (menos). Sobrancelha,
olhos e dentes acompanham (olho e dente andam rígidos, pela média). O cabelo não leva morph: o
gerador grava quanto o crânio cresce em cada eixo por morph (`cabelo_escalas`) e o jogo escala o
corte em volta do centro do crânio. O slider vai de −1 a +1 e a influência final é `valor × max`
do controle. Há um teto de "energia" (soma dos controles): passou, todos encolhem na mesma proporção.

### Como o corpo é editado (sem quebrar animação)
Duas operações no espaço local de cada osso: **espessura** = escala X/Z na matriz inversa de repouso
(os filhos não herdam, então joelho dobrado não cisalha); **comprimento** = a posição do osso-filho
anda e o pai ganha escala Y na inversa (a malha estica por igual). Altura = escala uniforme. Perna
mais longa levanta o boneco o mesmo tanto. Os clipes só têm rotação, então nada disso é desfeito.
Cursos conservadores (7–14%) em `CURSO`.

## 4. Base humana — comparação

| Opção | Qualidade | Custo | Licença | Integração | Veredito |
|---|---|---|---|---|---|
| **MakeHuman / MPFB (atual)** | Boa anatomia, rosto genérico, centenas de alvos de forma | Zero | CC0 (assets) | Já integrado: esqueleto Mixamo, alvos viram morphs | **Base da V1** |
| Blender Studio Human Base Meshes | Topologia limpa pra escultura | Zero | CC0 | Sem esqueleto nem morphs: exige rig e skin do zero | Bom ponto de partida pra **cabeças esculpidas** |
| Character Creator (Reallusion) | Muito alta (rosto, pele, cabelo em cartões) | Licença paga | Comercial — conferir os termos de exportação pra jogo antes de comprar | Exporta FBX/GLB com rig próprio: precisa de retarget | Candidato pro nível HERO, depende de compra |
| Assets comerciais avulsos | Variável | Por asset | Variável (muitos proíbem redistribuição do arquivo) | Caso a caso | Só com licença lida |
| Artista próprio | A mais alta e a única que dá **semelhança** | Por cabeça | Do Olefoot | Cabeça esculpida entra como morph/malha na mesma topologia | **Caminho pra jogador real** |

O editor não depende de nenhum serviço pago. O que não foi comprado não está fingido no produto.

## 5. Como usar

1. `npm run dev` → `http://localhost:5173/dev/player-lab`.
2. **Criar atleta** (ou abrir um da biblioteca).
3. Abas: **Rosto** (base + 32 controles) · **Corpo** (tipo físico, malha, altura, 10 medidas) ·
   **Cabelo e barba** · **Pele** · **Uniforme** · **Referências** · **Qualidade** · **Fábrica**.
4. Barra de baixo: clipes (Parado, Corrida, Chute… com ✓ nos já vistos), pausa, quadro a quadro,
   expressões, luz, grade e régua. Câmeras no canto do estúdio.
5. **Salvar** grava versão no histórico; há autosave em 2,5 s. **Histórico** restaura versão.
6. **Aprovar** exige: nenhum indicador em falha e os clipes Parado, Corrida e Chute vistos.
   Editar rosto/corpo/aparência de um aprovado devolve pra "Em revisão".
7. **Exportar**: GLB, pacote .zip (GLB + DNA + relatório) ou só o DNA.

### Produzir 50 jogadores
Aba **Fábrica** → quantidade 50, variação, semente, pesos de pele e porte → **Gerar**. Os 50 entram
como "Em revisão" com miniatura. Depois: abrir cada um, ajustar, ver os 3 clipes, aprovar ou
reprovar. **Exportar aprovados** baixa um .zip com tudo. Medido: 50 identidades + 50 miniaturas em
~11 s; a mesma semente refaz o mesmo elenco.

### Levar um atleta pro jogo
Aba Qualidade → "Id do jogador no jogo" (o id da ficha) → aprovar. A partida 3D passa a montar
aquele jogador com o rosto, o corpo, o cabelo e a pele do DNA; o uniforme continua sendo o do time.
**Limite da V1:** a biblioteca é do aparelho (IndexedDB). O vínculo vale no navegador onde o atleta
foi aprovado. Pra valer pra todo mundo falta o servidor (§ 11).

### Regenerar os corpos
Comandos no cabeçalho de `gerar_atleta.py` (Blender 4.5 + MPFB 2.0.18 + assets CC0, fora do git).
`--sem-morfos` gera sem os morphs de rosto.

## 6. DNA

`schemaVersion: 1`. Campos: `playerId`, `visualSeed`, `name`, `origem` (criado | fabrica | importado),
`vinculo.jogadorId`, `face { preset, morphs }`, `body { base, preset, altura, 10 medidas }`,
`appearance { pele, tomPele, cabelo, corCabelo, estiloBarba, barba }`, `uniform { … }`, `status`,
`qc { animTestadas, exportacao, decisao }`, `versao`, datas. `validarDna` prende tudo na faixa e
devolve avisos; `migrarDna` aceita o exemplo conceitual (v0) e qualquer registro antigo.

Status: `draft` → `needs_review` → `approved` | `rejected` → `exported`. `processing` é reservado
pra fila. Aprovar e reprovar são sempre ato do usuário.

## 7. Exportação (perfil `olefoot-atleta-v1`)

O GLB sai com: esqueleto Mixamo, medidas do corpo, **rosto do DNA embutido na malha**, morphs de
expressão e olhar, só o corte escolhido, pele embutida, marcos do corpo e o DNA nos extras, e 3
clipes (parado, corrida, chute). Depois de gerar, o arquivo é **reaberto** e inspecionado
(malhas, normais, pesos, ossos obrigatórios, escala, orientação, DNA): só conta como exportado se
reabrir limpo.

Duas coisas pra saber:
- As peças do uniforme saem com o **nome** do material e a cor principal. O desenho do uniforme é
  pintado pelo shader do jogo (as peças não têm UV), então fora do Olefoot o uniforme aparece liso.
- O jogo **não consome GLB por jogador**: consome o DNA em cima dos corpos do pool. O GLB serve pra
  revisão, arquivo, marketing e pra outro programa 3D.

Importar: `.glb`. GLB exportado pelo Lab volta **editável** (o DNA está dentro). GLB de fora entra
como arquivo: é mostrado, medido e guardado, com relatório de compatibilidade.

## 8. Níveis de detalhe e desempenho (medido, notebook de referência, 20/11)

| Nível | Onde | O que é hoje |
|---|---|---|
| HERO | Player Lab, close | Corpo completo, 74 morphs, sombra 1024 |
| STANDARD | Corpos animados do lance (pool de 10) | O mesmo arquivo; morphs de rosto só ficam na placa se houver jogador vinculado |
| FIELD | Os 22 de longe | Corpo leve instanciado (`atletas3d.ts`), sem mudança |

| Medida | Valor |
|---|---|
| Triângulos por atleta (cabelo curto) | 37,5–38,3 mil (com cabelo comprido, 39,8 mil) |
| Arquivo por porte | 3,0 MB (.bin), ~1,5 MB comprimido. Era 1,7 MB antes dos morphs e dos 3 cortes |
| Lance 3D sem vínculo | 60,1 fps, p95 18,2 ms, 0 quadros acima de 50 ms |
| Lance 3D com 1 jogador vinculado | 60 fps |
| Player Lab (1 atleta) | 58–60 fps |
| Exportar 1 GLB (com reimportação) | 0,5–0,65 s; 7,1 MB com 3 clipes |
| Fábrica: 50 identidades + 50 miniaturas | ~11 s |

Orçamento do QC (`ORCAMENTO`): 42 mil triângulos, 16 desenhos — ~10% acima do maior medido.
**Não medido:** celular de verdade, memória de vídeo, lance com muitos jogadores vinculados.

Correção de registro: as notas antigas do plano 3D falavam em "menos de 24 mil polígonos". Aquilo é
a contagem do Blender (quadriláteros). Em triângulos, que é o que a placa desenha, são ~37,5 mil.

## 9. Testes

`npm run test:player-lab` (15 testes): DNA e validação, migração v0, plausibilidade, 30 presets
distintos, 8 tipos físicos, semente, 50 identidades válidas e únicas, reprodutibilidade, sem clones,
coerência, cancelamento, não repetir quem já está na biblioteca, randomizar, ZIP.

Aceitação (feita no navegador em 20/11):

| # | Teste | Resultado |
|---|---|---|
| 1 | O Lab abre no projeto | ✅ |
| 2 | Criar jogador | ✅ |
| 3 | Importar GLB | ✅ (X Bot de fora: abriu e acusou a escala em centímetros) |
| 4 | Câmera | ✅ órbita + 6 câmeras |
| 5 | Corpo editável | ✅ ombros 38,6 → 43,7 cm, coxa 12% mais grossa, medido nos ossos |
| 6 | Morph facial altera a geometria | ✅ "largura do nariz" move 434 vértices |
| 7 | Cabelo e barba | ✅ (visto na partida: careca + barba cheia) |
| 8 | Uniforme | ✅ |
| 9 | Salvar e recuperar DNA | ✅ |
| 10 | Identidade depois de recarregar | ✅ |
| 11 | Gerar 50 identidades | ✅ |
| 12 | Biblioteca organiza | ✅ busca, status, porte |
| 13 | Aprovar | ✅ |
| 14 | Exportar GLB | ✅ pelo motor de exportação; **o clique que baixa o arquivo não foi testado** |
| 15 | Reimportar o exportado | ✅ volta editável, rosto/corpo/aparência idênticos |
| 16 | Esqueleto | ✅ 52 ossos, nenhum obrigatório faltando |
| 17 | Animações | ✅ 3 clipes no arquivo; clipes rodam no Lab |
| 18 | Aparece no jogo | ✅ no lance 3D do `/dev/3d`; **não testado numa partida de verdade** |
| 19 | Desempenho medido | ✅ § 8 (só no notebook) |
| 20 | O jogo original continua | ✅ lance 3D a 60 fps; `tsc` do projeto inteiro passa |

Não testado: exportação em lote (.zip) de ponta a ponta, histórico/restaurar pela tela, aba
Referências com foto de verdade, Safari/iOS.

## 10. Regras de produto que o código já impõe

- Foto de referência só entra com **origem** e **direito de uso** declarados; fica no aparelho;
  não é projetada no rosto nem passa por reconhecimento facial.
- A fábrica não sorteia cabelo preso; cabelo comprido sai sempre com barba (com rosto fino, lia
  como silhueta feminina — preocupação recorrente do fundador).
- Aprovação é decisão explícita; os indicadores só informam.

## 11. Limites conhecidos e próximos passos

1. **Servidor.** A biblioteca é local. Falta tabela + sincronização (a interface `Repositorio` já
   isola isso) pra o DNA aprovado valer pra todos os aparelhos. Envolve migration: decisão do fundador.
2. **Rosto de jogador real.** Os 30 presets são combinações sobre uma cabeça-base; não dão
   semelhança. Semelhança exige cabeça esculpida por artista + autorização de imagem.
3. **Cabelo.** Malhas do MakeHuman com recorte de alfa: serrilha de perto. Cartões de cabelo exigem
   assets novos. Degradê, cacheado e ondulado como cortes próprios não existem.
4. **Pele e olhos.** Só textura de cor; sem relevo de poro, sem cor de olho por jogador.
5. **Barba.** Pontilhado no shader (rala, cheia, cavanhaque, bigode). Sem barba em malha.
6. **Uniforme.** Costura, gola e dobras são do shader/gerador; não há peças alternativas de modelagem.
7. **Volume muscular contínuo.** O slider engrossa membros e tórax pelo esqueleto; a musculatura
   de base vem da malha do porte (3 portes + goleiro).
8. **Peso.** +1,3 MB por corpo no download. Se pesar no celular: gerar com `--sem-morfos` pro jogo
   e manter os morphs só nos arquivos do Lab.
9. **Fenda do calção** com a coxa alta (ver PARTIDA-3D-PLANO, Fase 4G).

## 12. Plano aprovado (06/12): textura de verdade na camisa e no calção

**Objetivo:** a camisa e o calção deixam de ser só cor + trama calculada e passam a ter textura de
tecido de jogo de verdade (relevo, brilho e furinhos do dry-fit; microfibra no calção) e estampa
sublimada por clube. Tudo continua no mesmo `uniforme3d.ts`, ou seja, o Lab e a partida mudam juntos.

**Restrição que manda no desenho:** a malha não tem UV de propósito (`gerar_atleta.py` apaga as UVs
pra não ter vinco nas costuras). Então a textura entra **projetada pela posição de repouso** (`vRep`),
como o número e o nome já entram, e não por UV.

### 12.1 Duas camadas

| Camada | O que é | Como entra | Peso |
|---|---|---|---|
| **Tecido** | Mapa de relevo (normal) + aspereza de malha de camisa (dry-fit / piquet com furinho) e de microfibra de calção | Projeção triplanar sobre `vRep`, ladrilhada (~4 cm de lado). Substitui `malhaDe()` no close; o relevo soma com `gAltura` | 1 jogo de mapas por TIPO de tecido, compartilhado por todos os 22 (≈ 2 × 512 px, KTX2/WebP) |
| **Estampa** | Desenho sublimado do clube: degradê, grafismo, listras finas, textura de torcida etc. Em tons de cinza (máscara), que o shader pinta com as cores do `Uniforme` | Projeção plana frente/costas (igual a `uFrente`/`uCostas`) + cilíndrica nas mangas e nas pernas do calção | 1 imagem por modelo de camisa (1024 px), reaproveitada por todos os clubes que usam esse modelo |

As duas são presas por regras de qualidade:
- **Distância:** de longe, a câmera de jogo com 22 em campo continua no shader atual. A textura do
  tecido só aparece no close (o mesmo `some` que já existe), e a estampa usa mipmaps pra não cintilar.
- **Cor:** a estampa é máscara, então a cor continua vindo do `Uniforme`. Não existe camisa com cor
  "gravada" que ignora o clube.
- **Sem marca de terceiros:** só desenho próprio da Olefoot ou textura com licença CC0. Nada de camisa
  de clube real, fornecedor ou patrocinador real.

### 12.2 Fontes
1. **Tecido:** mapas CC0 de tecido de malha (ex.: ambientCG, Poly Haven), recortados pra ladrilhar
   sem emenda e reduzidos pra 512 px. Ficam em `public/partida3d/atletas/texturas/tecido_*`.
2. **Estampa:** biblioteca de modelos próprios (começar com 8: liso, listras finas, degradê vertical,
   degradê diagonal, grafismo geométrico, pinstripe, xadrez sutil, "torcida"). Feitos em canvas
   (procedural, versionado no código) ou PNG em tons de cinza.

### 12.3 Passos
1. `uniforme3d.ts`: amostrador triplanar sobre `vRep` + uniform do mapa de tecido em camisa e calção;
   trocar `malhaDe()` pelo mapa no close e manter o fallback procedural (`?semtecido=1` segue valendo).
2. `Uniforme`: campos novos `tecido?: 'dryfit' | 'piquet' | 'microfibra'` e `estampa?: string` (id do modelo).
   O DNA/Uniforme antigo sem esses campos continua igual (migração neutra).
3. Estampa na camisa (frente, costas e mangas) e no calção (pernas, com a faixa lateral por cima).
4. Player Lab: seletor de tecido e de estampa + visualização em close e na distância de jogo.
5. Medir: custo de frame com 22 em campo (notebook de referência e celular) e peso do download.
   Critério: **sem queda de FPS na câmera de jogo**; download ≤ +300 KB no total.
6. `npm run test:player-lab` + teste novo: estampa respeita as cores do `Uniforme`, o shader compila
   com e sem textura, e a camisa antiga (sem campos novos) sai idêntica.
