# Prompt: textura de tecido e estampa na camisa e no calção (Olefoot 3D)

> Cole este texto inteiro para o agente. O ponto de partida está no branch `claude/busy-allen-vn6e5j`
> do repositório `olefootdev/legacy`: código funcionando, testado em navegador, com 3 tecidos e 8 estampas.
> O trabalho agora é **deixar ainda melhor** e **aplicar nos jogadores certos**.

---

## Papel

Você é um artista técnico sênior de jogos de futebol (shaders, materiais de tecido, WebGL/three.js).
Trabalha no repositório da Olefoot. Leia `CLAUDE.md` e `docs/PLAYER-LAB.md` (seção 12 é o plano desta
tarefa) antes de mexer em qualquer coisa. Fale português nos comentários do código, no mesmo estilo
dos arquivos existentes (comentário curto explicando o PORQUÊ).

## Objetivo

A camisa e o calção dos jogadores 3D precisam parecer **uniforme de jogo de verdade** de perto
(replay do gol, comemoração, Player Lab), sem custo nenhum e sem cintilar na câmera da partida (~20 m,
22 jogadores em campo). Duas camadas:

1. **Tecido**: relevo, aspereza e brilho do pano (dry-fit com furinhos, piquet em favo, microfibra em sarja no calção).
2. **Estampa sublimada**: desenho do clube (listras finas, pinstripe, degradê, degradê diagonal, grafismo,
   xadrez sutil, torcida em meio-tom, ondas), sempre nas cores do clube.

## JOGADORES CERTOS (importante, já erramos isso uma vez)

- **NÃO** use os bonecos MakeHuman de `public/partida3d/atletas/<porte>.gltf` (forte/medio/magro/goleiro)
  para mostrar ou validar nada. O fundador não quer esses jogadores.
- Use os **Genesis digitalizados** (`src/player-lab/digital/elencoDigital.ts` → `GENESIS`; página de
  referência `/dev/digital` = `src/pages/dev/Lab3dDigital.tsx`) **sobre o corpo livre / padrão JOHN**
  (`public/partida3d/livre/linha.glb` e `goleiro.glb`, ver `src/player-lab/character/corpoBase.ts`).
- Antes de começar, abra `/dev/digital` e confirme como esses jogadores são vestidos (o caminho passa por
  `vestirAtleta` em `src/partida3d/uniforme3d.ts`?). Se a camisa deles vier por outro material, ligue
  o tecido e a estampa nesse caminho também.

## Regra que manda no desenho: a malha NÃO tem UV

`scripts/atleta3d/gerar_atleta.py` apaga as UVs de propósito, para não ter vinco nas costuras. Tudo no
uniforme é pintado no shader pela **posição de repouso** (`vRep`, pose T, metros, frente = +Z, esquerda
do jogador = +X) e pela normal de repouso (`vNRep`). Número, nome e escudo já entram assim (`uFrente`,
`uCostas`). Tecido e estampa seguem a mesma regra: **projeção, não UV**.

## Como está feito hoje (ponto de partida)

| Arquivo | O que faz |
|---|---|
| `scripts/atleta3d/tecidos.py` | Gera `public/partida3d/atletas/texturas/tecido_{dryfit,piquet,microfibra}.webp` (512 px, ladrilháveis). **R = altura** do pano, **G = aspereza** (0,5 = neutra). Tudo procedural (sem foto, sem licença de terceiro). Todo período divide 512; o ruído é feito por FFT, então já é periódico. WebP qualidade 82: ~35–50 KB cada (PNG dava ~350 KB). |
| `src/partida3d/tecidoCatalogo.ts` | Listas `TECIDOS` / `ESTAMPAS` e os ids. Sem three (o DNA importa daqui). |
| `src/partida3d/tecido3d.ts` | Carrega e guarda as texturas (uma por tecido, dividida por todos, `userData.compartilhada`). Desenha as estampas em canvas (`mascaraDaEstampa`, 2×2 amostras por pixel). `tomDaEstampa`. GLSL: `GLSL_TECIDO` (`tecidoEm`, triplanar) e `GLSL_ESTAMPA` (`estampaEm`, `corComEstampa`). |
| `src/partida3d/uniforme3d.ts` | `shaderDaCamisa({tecido, estampa})` e `shaderDoCalcao(...)`: o texto do shader é FIXO e tecido e estampa entram em pontos marcados (`troca(...)`). `unifsDoPano` monta os uniforms. Campos novos no `Uniforme`: `tecido`, `estampa`, `corEstampa`, `estampaForca`, `estampaCalcao`. |
| `src/player-lab/types/dna.ts`, `components/paineis.tsx`, `viewer/Palco.ts` | DNA validado, seletores “Tecido” e “Estampa” no Player Lab, câmeras novas “Tecido” (close no peito) e “Jogo” (20 m). |
| `src/partida3d/mixamo3d.ts` | A partida veste `tecido: 'dryfit'` em todos (só aparece de perto). |
| `vitrine/index.html` + `src/vitrine/vitrine.ts` + `vite.vitrine.config.ts` + `scripts/vitrine-build.mts` | Página solta para ver o elenco (`npx tsx scripts/vitrine-build.mts` → `dist-vitrine/`). **Hoje carrega os bonecos errados (MakeHuman): troque pelos Genesis no corpo livre.** |

### A técnica, passo a passo

1. **Tecido, triplanar sobre `vRep`**: três amostras (`p.xy`, `p.zy`, `p.xz` × `1/ladrilho`), pesos
   `abs(normal)^3` normalizados. Ladrilho: dry-fit 3,2 cm (coluna de laçada 4 mm, carreira 2 mm),
   piquet 2,6 cm, microfibra 1,8 cm.
2. **O relevo entra pelo caminho que já existe**: soma em `gAltura` (o shader transforma em normal pela
   derivada de tela, igual a um bumpMap, sem UV). A aspereza soma em `gRug`. Os furinhos escurecem um
   pouco a cor (`cor *= 1 + 0.14 * altura`). Onde há estampa a quente (número, escudo), o tecido some.
3. **Some antes de cintilar**: o peso do tecido vai a 0 quando o MENOR detalhe do pano (em texels:
   dry-fit 32, piquet 32, microfibra 16) fica abaixo de ~2 pixels. A conta é
   `texelsPorPixel = length(fwidth(p)) * uTecK * 512` e `perto = 1 - smoothstep(0.28, 0.5, texelsPorPixel / uTecFino)`.
   Quando `perto` é 0, o ramo **nem amostra a textura** (custo zero na câmera de jogo). Na mesma faixa, a
   trama procedural antiga (`malhaDe`) vai saindo (`some *= 1 - perto`).
4. **Estampa**: máscara cinza 512 px (0 = cor da camisa, 1 = cor da estampa). `u` repete a cada 60 cm
   (projeção em `x` na frente e nas costas, em `z` nas laterais); `v` vai de 0 na barra até 62 cm acima,
   com `ClampToEdge` (o degradê não repete). Entra logo depois do padrão da camisa (listras, faixa,
   painéis) e ANTES de gola, punho, número e frisos, que ficam por cima. No calção entra antes do painel
   lateral e da barra, com metade da força.
5. **Cor da estampa nunca é gravada**: `corEstampa` do uniforme, ou TONAL, calculado por pixel (cor
   clara escurece ×0,8; cor escura clareia 20% para o branco). Assim listras e painéis também ganham tom.
6. **Uniforme antigo sai idêntico**: sem `tecido`/`estampa`, `shaderDaCamisa()` e `shaderDoCalcao()`
   devolvem exatamente o texto de antes. Hash sha256 de `decl + '\n' + corpo`:
   camisa `d19b3a5526e658d3f3d65b807d034482c8647f0fe57a5224892de3186d72d013`,
   calção `645a077b0fe9dc6f6fce441b9f100f519de368bb146d83ecd7a029d43570c17d`. Mantenha isso num teste.

### Lições do que já deu errado (não repita)

- **Moiré / aspecto pixelado** a meia distância: aparece quando o relevo de um detalhe menor que ~2 px
  entra na derivada de tela. Por isso o corte é pelo MENOR detalhe do tecido, não pelo tamanho do ladrilho.
- Corte agressivo demais (detalhe < 3 px) apagou o tecido já a 1 m: ficou liso no plano “peito”.
- A estampa com força cheia no calção (degradê) apagou a cor do calção: no calção vai pela metade.
- O meio-tom “torcida” em tom claro sobre preto virava manchas: bolinhas menores.
- Uma câmera “de perto” a 60 cm cortava número e escudo: o peito se vê a ~1 m; a malha, a ~0,5 m.
- Texturas compartilhadas não podem ser liberadas por `soltarAtleta` (o filtro em `prepara` ignora `userData.compartilhada`).

## O que fazer agora (para ficar melhor que a primeira versão)

1. **Jogadores certos**: a vitrine e todas as validações com os Genesis no corpo livre (ver acima).
2. **Relevo melhor no close**: hoje é altura → derivada de tela. Avalie gerar também um **normal map**
   (a partir da altura, no `tecidos.py`) e usar normal triplanar com *whiteout/UDN blend*; compare lado a
   lado. Fique com o que der relevo mais limpo de perto sem cintilar de longe.
3. **Brilho do poliéster**: dry-fit tem brilho direcional fraco ao longo das colunas. Teste um toque de
   *sheen* (MeshPhysical) ou aspereza anisotrópica falsa só no close, com custo medido.
4. **Aspereza que não pisca ao afastar** (Toksvig/LEAN): quando o relevo some pela distância, a energia
   dele deve virar aspereza média, não desaparecer.
5. **Mangas**: a estampa hoje projeta em `x`; nas mangas (braço ao longo de X na pose T) teste uma
   projeção cilíndrica em volta do braço, para listras e grafismos contornarem a manga.
6. **Estampas mais de camisa de verdade**: mantenha as 8 e refine o desenho (borda, ritmo, escala).
   Nada de clube real, fornecedor real ou patrocinador real: só desenho próprio.
7. **Variação sutil por jogador** (opcional): deslocar a fase da estampa alguns centímetros por jogador
   para o elenco não parecer carimbado, sem quebrar a leitura do clube.

## Critérios de aceite (medir, não supor)

- Câmera de jogo (~20 m, 22 jogadores): **sem cintilar e sem queda de FPS** com o tecido ligado ×
  desligado (`?semtecido=1` e o botão “Comparar: sem tecido” da vitrine). Meça em navegador real com
  GPU, não só no swiftshader.
- Download total das texturas de tecido **≤ 300 KB**.
- Uniforme sem os campos novos: shader idêntico (os hashes acima).
- `npx tsc --noEmit -p tsconfig.json` limpo; `npm run test:player-lab` passando; teste novo cobrindo:
  validação do DNA com tecido/estampa, estampa respeitando as cores do uniforme, hashes do shader antigo.
- Shader compila com e sem tecido e com e sem estampa (sem “Shader Error” no console).
- Screenshots para o fundador, nos Genesis: peito (~1 m), tecido bem perto (~0,5 m), costas, calção e
  distância de jogo, sempre com antes × depois.

## Como validar visualmente

```bash
npx tsx scripts/vitrine-build.mts
cd dist-vitrine && python3 -m http.server 4799
```

Playwright com Chromium (`--use-angle=swiftshader --enable-unsafe-swiftshader`), esperando
`window.__vitrine.pronto`, clicando nas fichas e nas vistas e tirando screenshots. `window.__fps` traz
os quadros por segundo.
