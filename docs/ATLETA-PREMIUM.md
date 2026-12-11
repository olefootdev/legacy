# ATLETA PREMIUM — cabeça própria para lenda real

Criado em 02/12/2026. É o nível acima do Genesis digitalizado (`docs/PLAYER-LAB.md`, `scripts/digitalizar/`).

| | Genesis digitalizado | Atleta Premium |
|---|---|---|
| Cabeça | A cabeça-base (2.488 pontos) deformada pela foto | Malha própria, esculpida ou escaneada (até 30 mil triângulos) |
| Pele | Uma textura 2048 com a luz da foto | Cor sem luz (4096) + relevo (normal) + brilho (roughness) |
| Olhos | Pintados na textura | Globo de verdade: íris, córnea com reflexo, pálpebra que fecha |
| Cabelo | Lâminas geradas por receita | Mechas com transparência (cards) e brilho de fio |
| Onde vale | Em toda a partida | Close (card do gol, vitrine, apresentação) e corpo perto da câmera; longe usa o corpo leve |

Os três caminhos (A: escultor, B: escaneamento, C: feito em casa) entregam **o mesmo arquivo**, descrito abaixo. A engine lê só esse formato.

## O arquivo: `cabeca.glb`

Um glTF binário por atleta, em metros, Y para cima, rosto para +Z (padrão glTF).

> **11/12:** o corpo livre e o `kit_premium.py` foram apagados (o jogo só veste o JOHN). Um kit novo, sobre o JOHN, tem que ser refeito antes da próxima cabeça Premium.

**Ponto de partida obrigatório (até 11/12):** o `kit_cabeca.glb` (gerado por `scripts/atleta3d/kit_premium.py`, apagado). Ele traz o corpo livre em pose de repouso, o esqueleto (52 ossos `mixamorig:*`) e a cabeça-base. A cabeça nova é feita **em cima** desse kit, no mesmo lugar e na mesma escala.

### Peças (pelo nome do material)

| Material | Obrigatório | O que é | Orçamento |
|---|---|---|---|
| `premium_pele` | sim | Cabeça + pescoço até a gola. A borda de baixo (anel do pescoço) fica **onde está a da cabeça-base do kit**, para emendar no corpo sem degrau | ≤ 30 mil tri |
| `premium_olho` | sim | Os dois globos (esclera + íris + pupila na textura) | ≤ 2 mil tri |
| `premium_cornea` | sim | Casca transparente sobre cada globo (dá o brilho) | ≤ 1 mil tri |
| `premium_cabelo` | sim* | Cabelo em *cards* (tiras com textura de fios e alfa) | ≤ 40 mil tri |
| `premium_couro` | não | Casca rente ao couro cabeludo, cor da raiz, com alfa que desfia a linha do cabelo (a pele não aparece entre os fios). Material fosco no jogo | ≤ 2 mil tri |
| `premium_sobrancelha` | não | Cards de sobrancelha (se não estiver na textura) | ≤ 3 mil tri |
| `premium_barba` | não | Cards de barba (barba rala pode ir na textura) | ≤ 15 mil tri |
| `premium_dentes` | não | Dentes e língua, só se a boca abrir | ≤ 3 mil tri |

\* Careca não leva cabelo.

### Esqueleto e pesos

Toda peça é *skinned* nos ossos do kit, **com os mesmos nomes**. Pele: pescoço em `mixamorig:Neck`/`mixamorig:Spine2`, o resto em `mixamorig:Head`. Os pesos do anel do pescoço **copiam os da cabeça-base** (senão a emenda abre na corrida). Olhos, córnea, cabelo, barba e dentes: 100% em `mixamorig:Head`.

### Expressões (morph targets na `premium_pele`; nomes do padrão ARKit)

| Nome | Obrigatório | Uso |
|---|---|---|
| `eyeBlinkLeft`, `eyeBlinkRight` | sim | Piscar |
| `jawOpen` | não | Grito do gol, chute |
| `mouthSmileLeft`, `mouthSmileRight` | não | Comemoração |
| `browDownLeft`, `browDownRight` | não | Concentração no lance |

### Texturas (dentro do GLB)

| Peça | Mapa | Tamanho | Regra |
|---|---|---|---|
| Pele | cor (`baseColor`) | 4096 | **Sem luz nem sombra assada**: a luz é do jogo |
| Pele | relevo (`normal`, espaço tangente) | 4096 | Poro, ruga, barba por fazer |
| Pele | `metallicRoughness` (G = rugosidade) | 2048 | Testa e nariz mais lisos (brilham), resto fosco |
| Olho | cor | 1024 | Íris com a cor real |
| Cabelo | cor + alfa | 2048 | Fios em atlas; alfa recorta |

JPEG para cor, PNG só onde há alfa. GLB final **≤ 25 MB**. A engine faz a versão leve da partida (1024) sozinha.

### Medidas que o atleta manda junto (`ficha.json`)

```json
{ "id": "900", "nome": "…", "altura": 1.88, "porte": "forte", "corOlho": "#6b7a52", "corCabelo": "#4a3322" }
```

## Onde fica

- **Fora do git.** O repositório é público e a imagem de atleta real é sob contrato. A pasta `public/partida3d/premium/` é ignorada.
- Em produção, o arquivo vai para o armazenamento (R2 ou Supabase Storage) e a engine recebe a URL.

## Como a engine usa (`src/player-lab/premium/`)

1. Baixa o `cabeca.glb` e prende cada peça no esqueleto do boneco pelo nome do osso.
2. Esconde a cabeça-base e o cabelo genérico do boneco.
3. Materiais próprios: pele com luz atravessando (orelha e nariz contra a luz ficam vermelhos), cabelo com brilho de fio, córnea com reflexo.
4. Pisca pelos morphs. Fora do close (corpo leve, longe da câmera), segue o rosto digital de sempre.

## Como conferir (régua, antes de dar nota)

Lado a lado com 4 fotos reais (frente, 3/4, perfil e uma de jogo), **na mesma câmera e com a mesma luz**: card do gol e vitrine. Medir:

| Medida | Meta |
|---|---|
| Distância entre olhos / largura do rosto | ±3% da foto de frente |
| Comprimento do nariz / altura do rosto | ±3% |
| Perfil (testa–nariz–queixo) sobreposto à foto de lado | Encaixa sem degrau visível |
| fps no notebook, com 1 Premium em close | ≥ 55 |
| fps no celular simulado (CPU/4) | Queda ≤ 10% contra o rosto digital |
