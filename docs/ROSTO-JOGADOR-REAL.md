# ROSTO DE JOGADOR REAL — o método (11/12/2026)

Como fazer a cabeça 3D de um jogador real (lenda sob contrato) com qualidade de close. É o caminho do primeiro deles
(id `900`) e de todos os próximos.

> **O repositório é público.** Fotos, cabeças, exportações do MetaHuman e qualquer arquivo de jogador real ficam
> **fora do git** (`arte-comprada/`, `public/partida3d/comprado/`, e `*_9xx.*`, que estão no `.gitignore`). Aqui só
> entram as ferramentas e o método. O nome do jogador não aparece no código: use o id.

## Por que este caminho

| Tentativa | Resultado |
|---|---|
| Gerador caseiro (e5: uma foto → cabeça-base deformada) | Serve para os Genesis, mas para jogador real ficou em nota 1/10: o rosto não é reconhecido |
| Fusão de várias fotos no e5 (`a3d`) | Melhora a forma, mas a pele e o cabelo continuam de jogo antigo |
| **UIKA** (IA que reconstrói a cabeça a partir de fotos, licença MIT) | Reconhecível. Vira a **entrada** do MetaHuman |
| **MetaHuman** (Epic, grátis até US$ 1 mi/ano, uso fora do Unreal liberado desde 06/2025) | Pele, olhos, dentes e cabelo de nível AAA. É a **saída** |

PRNet, 3DDFA_V2, DECA e afins ficaram de fora: o modelo de rosto deles (Basel/FLAME) é só para pesquisa.

## O passo a passo

```
fotos → UIKA → splat_malha.py → cabeça .obj/.fbx → Mesh to MetaHuman (Mac) → ajuste no Creator → exportar → .glb premium → régua
```

### 1. Fotos (no PC, nunca em serviço de terceiros)

- 4 a 6 fotos: 1 close de frente com boa luz (a principal), 1–2 de frente, 1–2 a 3/4. Corpo inteiro ajuda pouco.
- Recorte cada uma na cabeça e nos ombros (PNG ou JPG; o UIKA não aceitou PNG grande: converta para JPG ≤ 1024 px).
- Guarde em `arte-comprada/<jogador>/fundador-AAAA-MM-DD/`.

### 2. UIKA (≈ 13 min no processador)

```
cd C:\projetors-dev\UIKA
.venv\Scripts\python.exe olefoot\rodar.py olefoot\fotos_<jogador> olefoot\saidas\<jogador>_orbita --quadros 12 --orbita
```

Sai `cabeca_canonica.ply` (os "splats" da cabeça em pose neutra) e `video.mp4` (a cabeça girando, para conferir).

### 3. Splats → cabeça com textura (Blender, ≈ 1 min)

```
blender -b -P scripts/digitalizar/splat_malha.py -- cabeca_canonica.ply SAIDA 1.4
blender -b -P scripts/digitalizar/previa_obj.py  -- SAIDA.obj PREVIA     (frente, 45°, lado, topo)
```

`splat_malha.py`: pontos → volume → superfície (remesh por voxel, ~60 mil triângulos), em pé (topo +Z, rosto para −Y),
só cabeça e pescoço, com a cor assada numa textura de 4096 (Blender 4.5: `C:\Program Files\Blender Foundation\Blender 4.5\blender.exe`).

### 4. MetaHuman (no Mac, Unreal 5.7+)

O guia completo está em `arte-comprada/pacote-mac-metahuman/LEIA-PRIMEIRO.md`. Em resumo: importar o `.fbx` →
MetaHuman Identity → Components from Mesh → marcadores conferidos à mão (olhos, boca, queixo) → Identity Solve →
Conform from Identity → ajuste de pele, olhos, cabelo (versão *cards*) e barba no Creator, olhando a foto principal.

### 4b. Cabelo

Cabelo no jogo = lâminas (cards) com atlas de fios, nunca fio a fio. Dois caminhos:
- **MetaHuman:** groom de fábrica mais parecido no formato, exportado na versão cards (malhas `Cards` em FBX + atlas).
  O conversor (`scripts/atleta3d/metahuman_para_premium.py`) leva para `premium_cabelo`. Export ainda não testado.
- **No PC (cabelo2):** `scripts/digitalizar/atlas_cabelo.py` (Blender renderiza tufos de fios: crespo 4C, cacheado,
  ondulado, liso; 2048², ~1 min) + `scripts/digitalizar/cabelo2.py` (lâminas em pé, na escala real do atlas, com camada
  rala no contorno). No laboratório: `/dev/digital?cabelo2=1`. Hoje cobre os cortes "cacho" e "curto"; comprido,
  dread e moicano seguem o gerador antigo.

### 5. De volta ao jogo

A exportação do MetaHuman vira o `cabeca.glb` premium (`docs/ATLETA-PREMIUM.md`: ≤ 30 mil triângulos, materiais
`premium_pele/olho/cornea/cabelo`). *O conversor (item 3 do plano do motor de rostos) espera o primeiro export do Mac.*

### 6. Régua de semelhança (obrigatória antes de mostrar)

```
python scripts/digitalizar/regua_rosto.py PARES.json MEDIDAS.json --saida PASTA --folha
```

Nota 0–10 por jogador (forma do rosto + cor da pele) e "quem é": se o 3D do jogador é reconhecido entre as fotos de
todo o elenco. Ver a seção da régua abaixo. **Só sai para aprovação o que tiver nota melhor que a versão anterior.**

## As ferramentas do motor de rostos

| Arquivo | O que faz |
|---|---|
| `scripts/digitalizar/splat_malha.py`, `previa_obj.py` | Splats do UIKA → cabeça com textura; prévia de 4 lados |
| `scripts/digitalizar/atlas_cabelo.py`, `cabelo2.py` | Atlas de fios renderizado no Blender + lâminas novas (cabelo2) |
| `scripts/digitalizar/regua_rosto.py` | Régua de semelhança: foto × 3D → nota 0–10 comparativa (o 3D está mais perto da foto certa do que das erradas?) |
| `scripts/digitalizar/dna_facial.py` | DNA facial: o nosso modelo de rosto (PCA dos rostos do elenco na cabeça do JOHN). Jogador real fica fora |
| `scripts/digitalizar/rosto_imagem.py` | Rosto como imagem: forma ⇄ mapa de posição na planta da textura; mistura regiões entre rostos |
| `src/player-lab/digital/motorRosto.ts` | Camadas no aparelho: DNA, idade, expressão, suor, barro, corte |
| `src/player-lab/digital/jovemDigital.ts` | Jovens da base sem clones (semente → rosto novo) |
| `/dev/digital?motor=1` | Painel do motor no laboratório |

### A régua por dentro

1. Mede os 478 pontos do rosto (MediaPipe, licença Apache) na foto e na captura do 3D (frente e 45°).
2. Alinha os pontos que dizem quem a pessoa é (contorno, olhos, sobrancelhas, nariz, queixo; a boca pesa pouco por
   causa do sorriso) em 3D, tirando posição, giro e escala, e mede a diferença em distâncias entre os olhos.
3. Converte em nota **comparando com o elenco inteiro**: o 3D do jogador contra a foto dele, contra as fotos dos
   outros, e a foto dele contra o 3D dos outros. Forma 8 = o 3D está mais perto da foto certa do que de 80% das
   erradas. "quem é" = em que posição a foto certa aparece entre todas (1º = a régua reconhece o jogador pelo 3D).
4. Pele: ΔE (Lab) da cor média das bochechas. Nota final = 75% forma + 25% pele. **O cabelo ainda não entra.**

Por que comparativa: a 1ª versão calibrava "fotos da mesma pessoa = 10", mas fotos da mesma pessoa em ângulos e
sorrisos diferentes variam MAIS que os cards do elenco entre si (que saem todos de frente e sérios): a escala saía
invertida. Comparar com o elenco não depende de quantas fotos cada um tem.

Primeira rodada (11/12/2026, 40 rostos): média 7,8; 13 de 40 reconhecidos em 1º lugar. Limites:
- **Sorriso derruba a nota**: o 3D está de boca fechada; quem sorri no card (033, 050, 008) cai para o meio da lista.
- **O jogador real compara contra cards gerados**, com outra luz e outro estilo: a nota dele é só um ponto de partida
  para medir o antes × depois, não um veredito.
- O cabelo não entra.

## Correção de rumo (12/12/2026) — jogador real segue a receita dos Genesis

O primeiro jogador real (900) ficou deformado na v14 porque empilhou ajustes de geometria que nenhum Genesis usa
(alvo da UIKA, encaixe de vértices, olhos igualados, retoques): nariz chato de perfil, queixo em bloco, olhos apertados.
As proporções do JOHN já ficavam a 0–2,4 mm das dele. **Não forçar a geometria: a identidade vem da pele.**

- `scripts/digitalizar/real/forma.py`: marcos da frente + contorno do perfil, deslocamento pequeno.
- `real/pele.py`: pele da foto de frente e de perfil, com a cor conferida dentro do jogo (`real/mede.py`).
- `real/cabelo_foto.py`: cabelo das 3 fotos (frente, perfil, costas) numa casca com recorte de fios (`atlas: 3`,
  textura `cabelofoto_ID.png`). Substitui as lâminas crescidas, que liam como palha.
- `tom_ID.json` ganhou `pele` (cor de verdade, sRGB). `tom` é multiplicador: usado como cor, a pálpebra saía branca.
- Os scripts leem e gravam na bancada temporária (caminhos no topo); fotos, texturas e v15 ficam fora do git.

### Franja em camada própria (v16, 12/12/2026)

- A franja saiu da casca: é uma malha só dela na frente da testa, com a foto de frente em resolução cheia. Na casca (recorte duro, `alphaTest`) o fio fino engrossava e quebrava.
- `real/mate.py` separa fio de pele: só aceita traço comprido (o poro some) e o peso do fio é quanto ele escurece a pele ao lado.
- No binário, `franja: N` = os últimos N índices; `rostoDigital.ts` desenha esse pedaço com transparência de verdade. Vale para as versões `cabelo_` e `cabelo_meio_`.

### Nariz, pele e cabelo do lado (v17, 12/12/2026)

- **Medir antes de mexer**: `real/regua.py` compara 468 pontos da foto com a captura do jogo. No Lugano a frente já batia (1,5 mm → 1,2 mm); o que derrubava a nota era luz, pele e orelha descoberta.
- **Nariz**: `forma.py` encosta o perfil na silhueta da foto (erro médio 0,3 mm) e sobe a boca 2,4 mm. Só a faixa do meio se move.
- **Pele** (só jogador com `pele` no tom): detalhe fino da foto reforçado (`uDetalhe` 1,4, com relevo, menos nos olhos), barba por fazer e brilho puxado pro tom da pele (a contraluz azul deixava o nariz lilás).
- **Lado**: têmpora e topo da orelha têm camada própria da foto de perfil; os cachos da foto de frente passam na frente da orelha e somem quando vistos de lado.

### Transição do perfil (v18, 12/12/2026)

- A linha embaixo da orelha era da **textura**, não da malha: a foto de perfil acabava num corte seco. `pele.py` refaz o lado num tom contínuo (borrão largo) + o poro da bochecha onde faltava, até a nuca.
- A camada de cabelo do lado desce até a nuca e cobre o recorte da casca em cima da orelha.
- Para achar a causa de uma emenda: olhar a textura crua projetada de lado e a malha sem textura, lado a lado.

## v19 — na partida (12/12)

Conferido dentro de `/dev/partida-inteira?escalar=900:home-2&seguir=home-2&visao=cabine` (setas giram e aproximam, C solta a câmera).

- **Cor da pele:** a luz da partida é mais fraca que a do laboratório; o rosto saía escuro e alaranjado e o braço mais claro.
  `pele.py .91` ganhou o ajuste de partida (1,08 · 1,25 · 1,32) e `tom_do_corpo.py` acerta braço e perna pelo pescoço do rosto.
  Sempre conferir a cor na partida, não só no laboratório.
- **Pontinhos verdes e riscos na borda do cabelo (todos os jogadores e a torcida):** a tela do 3D era transparente e o campo 2D
  vazava pelas bordas. `palco3d.ts` agora pede a tela opaca.
- **Cachos na frente da orelha:** somem mais cedo quando ele vira (em 3/4 aparecia um corte reto).
