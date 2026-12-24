# Create Your Player — o que foi construído (23/12/2026)

> Pedido do fundador: "CREATE YOUR PLAYER (crie seu jogador) recebendo 5 fotos da pessoa e recriando em 3D".
> Regra que vale desde 04/12: **fotos de pessoas nunca vão para serviço de terceiros** — tudo roda no nosso código.

## 0. Como ficou (a decisão que mudou o plano)

O plano abaixo previa um servidor com GPU alugada. Na construção, ficou claro que **não precisa de servidor**: o
detector de rosto (MediaPipe, Apache-2.0) e o gerador Genesis "e5" já rodam em JavaScript. Então **o rosto é montado
no próprio celular da pessoa**:

- a foto **nunca sai do aparelho** (nem pro nosso servidor) — vive na memória da página e some ao salvar ou sair;
- sem terceiro, sem GPU alugada, sem biometria guardada no servidor (a decisão 1 do §8 deixou de existir);
- fica guardado **só no aparelho** (IndexedDB `olefoot-criar-jogador`) o que o jogo usa: forma da cabeça, textura
  da pele (~120 KB), cabelo (≈4.200 e 2.200 triângulos);
- custo por jogador: zero. Tempo: ~9 s num computador; num celular médio, estimativa 20–40 s.

**Fluxo** (`/criar-jogador`, botão "Crie seu jogador" no Elenco). **Em pé** (fundador, 23/12: deitado ficou horrível pra foto do rosto) — diferente do resto do jogo; com o celular deitado, a tela pede pra virar. A câmera abre uma vez e as 5 etapas andam em sequência sem sair dela:
1. 18+ e consentimento destacado (dado biométrico, LGPD art. 11) — só então o gerador começa a carregar.
2. 4 fotos guiadas (frente, ¾ pra cada lado, queixo erguido), pela câmera (tira sozinha quando o ângulo fica certo)
   ou pela galeria; cada foto é conferida: um rosto só, tamanho, luz, olhos abertos, ângulo; os dois ¾ têm que ser
   pra lados opostos.
3. Selfie ao vivo: piscar → virar pra um lado → pro outro → voltar de frente; depois a selfie é comparada com a foto
   de frente (forma dos 468 pontos + aparência do retrato normalizado).
4. O rosto é gerado (a frente dá a forma e a pele; a cor do cabelo é lida da foto).
5. Ajustes com a prévia 3D: 12 cortes (receitas dos Genesis: careca, raspado, baixo, curto, pra trás, degradê,
   crespo, black, cacheado, dread, moicano, longo), 6 cores, 4 barbas, tom de pele, porte (5), altura, nome,
   posição, pé.
6. Salvar: o jogador entra no elenco (1 por conta; refazer troca o rosto do mesmo; dá pra apagar).

**No jogo:** atleta do elenco, vitalício, fora do mercado, força de entrada igual pra todos (OVR ~60, decisão 3 do
§8 tomada assim por padrão — dá pra mudar). Na partida 3D o palco liga os rostos sozinho: o criado (`meu:<id>`) e,
junto, **os Genesis com o rosto deles** (Fase 0 — antes só ligavam nas páginas /dev).

**Freepik:** `POST /api/academy/generate-portrait` responde 410 (desligada; mandava a selfie pro Freepik). Precisa
do Manual Deploy do Render para valer no ar.

### Limites honestos

- **O rosto mora no aparelho.** Em outro celular (ou no do adversário) o jogador aparece com o rosto padrão. Levar
  pra nuvem = subir só os arquivos do jogo (não a foto) num bucket — passo seguinte, depende de decisão do fundador.
- **A conferência "mesma pessoa" é básica** (geometria + aparência, sem modelo de reconhecimento facial): na
  calibração com 39 rostos Genesis diferentes, 24% dos pares de estranhos passariam. Segura erro e troca boba de
  foto, não um impostor caprichado. Próximo passo: um modelo de reconhecimento no aparelho (licença a conferir).
- **A semelhança vem da foto de frente** (como o e5). As fotos de ¾ e de queixo erguido hoje servem de conferência
  de qualidade e de prova de que há uma pessoa real; usá-las para a forma lateral é melhoria futura.
- **Prova de vida** pede gesto (piscar e virar), não detecta tela/foto impressa com rigor.

### Arquivos

| O quê | Onde |
|---|---|
| Página (fluxo inteiro) | `src/pages/CriarJogador.tsx` |
| Câmera guiada + prova de vida | `src/criarJogador/Camera.tsx`, `deteccao.ts` |
| Gerador (transcrição do e5) | `src/criarJogador/gerarRosto.ts`, API tipada em `gerador.ts` |
| Cortes, barbas, cores | `src/criarJogador/estilos.ts` |
| Cabelo leve pra partida | `src/criarJogador/cabeloLeve.ts` |
| Guardar no aparelho | `src/criarJogador/armazem.ts` |
| Jogador no elenco | `src/criarJogador/jogador.ts`, actions `CRIAR_JOGADOR_POR_FOTO`/`APAGAR_JOGADOR_POR_FOTO` |
| Prévia 3D | `src/criarJogador/Previa3D.tsx` |
| Rostos na partida real | `PartidaVivaPalco.tsx` (`ligarRostos`), `escalacao.ts` (`visual3dDe`), `elencoDigital.ts` (`meu:`) |
| Modelo do detector | `public/mp/face_landmarker.task` (o wasm é copiado de `node_modules` no dev/build) |

**Testes:** `npm run test:criar-jogador` (reducer, força, cortes, cabelo leve, assinatura de forma);
`/dev/criar-jogador-teste?id=007` (gerador do app × arquivo do Genesis: forma com diferença média 0,00017, textura
< 1/255); `/dev/criar-jogador?teste=1` (o fluxo sem login, aceita a selfie da galeria);
`/dev/partida-inteira?producao=1&meu=home-4:<id>&seguir=home-4` (a partida liga os rostos como no ar).

---

# O plano original (pesquisa de 23/12)

## 0.1 Perfis lendários (fundador, 23/12)

Na criação, depois de escolher a posição, o jogador **sorteia um perfil lendário** dela: "Você vai jogar como o
Ronaldo de 2002". Código em `src/criarJogador/lendas.ts` (catálogo + regras) e `src/criarJogador/Sorteio.tsx` (tela).

- **100 perfis, 10 por posição** (GOL, ZAG, LD, LE, VOL, MC, MEI, PD, PE, ATA). Cada um: nome, temporada, pé,
  13 atributos no pico, estilo, marca registrada e um feito público.
- **Nasce com OVR 89** (o máximo que o fundador liberou: é um por time, pode ser um super jogador), no **formato** do
  craque: cada atributo do pico encolhe ou estica na mesma proporção, então o forte continua forte e o fraco continua
  fraco. Todo perfil nasce igual de forte; muda o jeito de jogar.
- **Evolui rumo ao pico** (`playerEvolution.ts`): o ganho vai pro atributo mais longe do pico em proporção. Passado o
  pico, cada atributo vai no máximo 8 além do dele (o atacante não vira zagueiro). O teto é o de todo jogador (99).
  O elenco mostra "% do caminho até o pico".
- **Sorteio preso ao clube**: a fila dos perfis da posição é embaralhada pelo id do clube. Uma **troca grátis** (o
  próximo da fila), nenhuma paga (não vira loot box). Apagar e criar de novo dá a mesma fila. O reducer
  (`LENDA_DO_CRIADO`) só aceita o perfil que o sorteio deu, uma vez; trocar de posição desfaz e sorteia de novo.
- **Sem imagem de craque em lugar nenhum.** Os atributos são nossos: a régua escrita no topo de `lendas.ts` aplicada
  a fatos públicos. Nunca copiados de EA FC / FIFA / PES / Football Manager.
- **Nome real ligado** (fundador, 23/12: "Publicar com nomes reais"), mostrando "Ronaldo 2002" e o feito. O risco
  de usar nome de pessoa em produto pago (Código Civil art. 18) foi apontado e a decisão é do fundador.
  `VITE_LENDAS_NOMES=0` no build desliga e volta ao arquétipo ("Centroavante arrasador · 2002").
- Jogador criado antes dos perfis: a página mostra "Sortear o perfil lendário" e ele passa a nascer com 89.

## 1. A recomendação em uma frase

Usar **o caminho que já é nosso** (o gerador de rosto Genesis "e5" + o pipeline do jogador real), automatizado
para receber 5 fotos: os pontos do rosto (MediaPipe, licença Apache) deformam a cabeça do **JOHN**, a **pele vem
das próprias fotos** projetada na textura do JOHN, o **cabelo é escolhido de uma biblioteca** com a cor da foto e o
**corpo sai de controles** (5 portes + altura). Roda num servidor nosso com GPU alugada por segundo
(~US$ 0,03–0,10 por jogador). O close em Gaussian splats (UIKA) fica para uma segunda etapa, depois de resolver a
licença do FLAME.

Por que não um modelo pronto de "foto → avatar": os que geram gaussianas (UIKA, LAM, GAGAvatar, Avat3r) não
viram malha com a UV do JOHN; os que encaixam em malha (DECA, EMOCA, MICA) são **não comerciais**; os serviços
prontos (Ready Player Me, fechado em 31/01/2026; Avaturn; Game Face da EA) mandam a foto para fora.

## 2. O que já temos (e dá para reaproveitar)

| Peça | O que faz | Estado hoje |
|---|---|---|
| **Corpo JOHN** (`src/player-lab/character/corpoBase.ts`) | o corpo de todos os jogadores, 52 ossos | no ar (arte no repo privado `olefoot-arte`) |
| **e5** (`scripts/digitalizar/e5.js`) | foto → 468 pontos (MediaPipe) → deforma a cabeça do JOHN (alinhamento + RBF) → `forma_/normal_/tex_/tom_/cabelo_` | funciona, mas **cada jogador tem receita escrita à mão** (cabelo, barba, mechas); feito para Mac/Chrome headless |
| **Pipeline do jogador real** (`scripts/digitalizar/real/`: forma, pele, cabelo_foto, regua) | 3 fotos → ajuste leve da forma + pele e cabelo das fotos. Lição do Lugano: "a identidade vem da pele", não de empilhar deformação | só nesta máquina, caminhos presos a uma sessão antiga; o 900 **não foi aprovado** |
| **Régua de semelhança** (`regua_rosto.py`) | nota 0–10 foto × jogo (75% forma, 25% pele) | pronta — vira o "controle de qualidade" automático |
| **DNA facial / PCA** (`dna_facial.py`, `motorRosto.ts`) | rosto como ~26 genes sobre os 2.114 pontos do JOHN, em milissegundos | protótipo — serve para **segurar o rosto dentro do "humano possível"** (sem monstro) |
| **Carregador no jogo** (`src/player-lab/digital/rostoDigital.ts`) | baixa forma + textura + cabelo e veste o JOHN; pisca sozinho | pronto, **mas só ligado nas páginas /dev** (ver §6, Fase 0) |
| **Corpo de atleta** (`corpoAtleta.ts`, `corpoDigital.ts`) | 5 portes, suor, barro, pano | aprovado em 12/12 |
| **Uniforme** (`uniforme3d.ts`) | cores, tecido, estampa, número, nome, chuteira | no ar |
| **UIKA** (`C:\projetors-dev\UIKA`) | várias fotos → cabeça em Gaussian splats (close) | só nesta máquina, ~4–13 min na CPU; **bloqueado para lançar**: usa o FLAME 2023 comum (só pesquisa) + DINOv3 |
| **Splats no navegador** (`LabUika.tsx`, `splatCabeca.ts`) | mostra a cabeça UIKA no corpo do JOHN | teste em dev |
| **Upload de selfie** (`POST /api/academy/upload-selfie`, bucket privado) | guarda a foto com link assinado | existe no servidor; a tela foi apagada em 05/10 |

**Descartado (não voltar):** cabeça procedural do Blender (nota 1/10), MakeHuman/corpo livre, e5 puro para
jogador real (rosto não reconhecível), ajustes de geometria empilhados (Lugano v14).

**Contradição a corrigir:** `POST /api/academy/generate-portrait` manda a selfie para o Freepik Seedream —
fere a regra das fotos. Desligar ou trocar antes de qualquer captura de rosto ir ao ar.

## 3. O que o mercado oferece (resumo da pesquisa)

| Caminho | Encaixa no JOHN? | Licença comercial | Uso no plano |
|---|---|---|---|
| Pontos MediaPipe + deformar a cabeça do jogo (o nosso e5) | **sim** | Apache | **base da partida** |
| FLAME 2023 **Open** + "wrap" para a cabeça do jogo (padrão Mesh to MetaHuman) | sim, com mapa feito uma vez | CC-BY 4.0 (só a versão *Open*) | alternativa se a forma pelo MediaPipe não bastar |
| Textura: projetar as próprias fotos na UV + preencher com a pele-base | sim | nossa | **base da pele** (não usar o albedo do FLAME, que é NC) |
| Completar textura com IA (FreeUV, FUVT do UIKA) | sim | a confirmar | opcional |
| UIKA / LAM / GAGAvatar (gaussianas) | não | UIKA MIT (mas FLAME/DINOv3 à parte); LAM pesos sem licença clara | **close/comemoração**, depois |
| Cabelo em fios (DiffLocks, Im2Haircut, HairStep) | não roda em 22 jogadores | pesquisa | só como referência; no jogo, **biblioteca de cortes** |
| Corpo pelas fotos (SMPL-X, Multi-HMR) | — | pagos / NC | **não**: controles de porte e altura |

**Como os jogos fazem (para copiar a experiência):** NBA 2K e Game Face sofrem com rosto "monstro" e luz ruim.
O padrão que funciona: captura guiada (luz, enquadramento, 3 ângulos), prévia na hora e ajustes manuais depois.

## 4. Como vai funcionar para o jogador

1. **Antes:** aviso claro e consentimento destacado (dado biométrico, LGPD art. 11), só para **18+**.
2. **Captura guiada, 5 fotos:** frente, ¾ esquerda, ¾ direita, perfil, e uma **selfie viva** (piscar/virar)
   — a câmera mostra a moldura do rosto e avisa luz ruim, óculos, boné.
3. **Prova de que é você:** a selfie viva é comparada com as 5 fotos (YuNet + SFace, Apache — o InsightFace é NC).
   Bloqueia rosto de outra pessoa e de famosos.
4. **Gerando (~1–2 min):** o servidor faz forma + pele + escolhe cabelo; a régua de semelhança dá a nota.
5. **Prévia 3D girando** no corpo do JOHN, com o uniforme do clube. Ajustes: tom de pele, corte e cor do cabelo,
   barba, porte, altura, pé bom.
6. **Pronto:** as fotos e os vetores de rosto são **apagados**; fica só o que o jogo usa (forma, textura, cabelo).
   O jogador entra no clube e aparece na partida 3D.

## 5. Arquitetura (planejada — trocada pelo §0: tudo no aparelho)

```
App (captura guiada + prova de vida)
   │  fotos → bucket privado temporário (Supabase, apagado ao fim)
   ▼
Servidor Olefoot (Hono) — cria o pedido, controla 1 jogador por conta, fila
   ▼
Worker nosso em GPU alugada por segundo (código e modelos nossos/abertos)
   1. checa qualidade das fotos + confere selfie × fotos
   2. pontos do rosto em cada foto (MediaPipe) → forma da cabeça do JOHN
      (deformação limitada pelo DNA/PCA: nada fora do "humano possível")
   3. projeta as fotos na textura do JOHN e preenche o resto com a pele-base (pele.py)
   4. classifica corte e cor de cabelo → biblioteca (cabelo_foto.py)
   5. régua de semelhança (nota) → se baixa, pede fotos novas
   ▼
Arquivos do jogador: forma_/normal_/rosto1k_/cabelo_/tom_ (os mesmos dos Genesis)
   ▼
Jogo: o mesmo carregador dos Genesis (rostoDigital.ts) veste o JOHN
```

## 6. Fases

| Fase | Entrega | Pronto quando | Tamanho |
|---|---|---|---|
| **0. Base** | Ligar os rostos Genesis **na partida real** (hoje só ligam em /dev). Tabela e bucket privado para "jogador criado". Desligar o envio de selfie ao Freepik. | Um Genesis aparece com o rosto dele em game.olefoot.ai | ~1 semana |
| **1. Prova de semelhança** (vai/não vai) | Pipeline automático offline: 5 fotos → JOHN, sem receita à mão. Teste com o fundador + 3 voluntários. | Foto × jogo lado a lado aprovado pelo fundador e régua ≥ 7 nos 4 | 1–2 semanas |
| **2. Servidor GPU** | Worker em GPU alugada, fila, apagar fotos ao fim, custo medido | 20 jogadores seguidos, < 2 min cada, < US$ 0,10 | 1–2 semanas |
| **3. Captura no app** | Fluxo guiado deitado (padrão `horiz:`), prova de vida, consentimento, prévia e ajustes | Um testador cria o próprio jogador do celular sem ajuda | 1–2 semanas |
| **4. No jogo** | Jogador criado entra no elenco (card + 3D), joga a partida, aparece na comemoração | Ver o próprio rosto marcando gol na partida 3D | ~1 semana |
| **5. Close premium** | UIKA na GPU para o close da comemoração e o card | Licença FLAME *Open* testada (ou negociada) | depois |

A Fase 1 é o maior risco (o e5 puro levou 1/10 em jogador real; o Lugano melhorou com "a pele dá a identidade",
mas não foi aprovado). Por isso ela vem antes de qualquer tela: se não ficar parecido, o resto não vale.

## 7. Custos

- GPU por jogador: ~US$ 0,03–0,10 (RTX 4090 por segundo ~US$ 1,15/h). 10 mil jogadores ≈ US$ 300–1.000.
- Armazenamento: só os arquivos do jogo (~1–2 MB por jogador).
- Jurídico: parecer sobre LGPD (biometria, RIPD) e licenças (FLAME, DINOv3, modelos de rosto).

## 8. Decisões que são do fundador

1. **GPU alugada conta como "terceiro"?** É o nosso código numa máquina alugada (a foto não vai para um serviço de
   IA de outra empresa). Se não puder, precisamos de máquina com placa NVIDIA própria.
2. **Só 18+ no lançamento?** (recomendado: o ECA Digital, em vigor desde 17/03/2026, exige verificação de idade e
   consentimento dos pais.)
3. **O que é o jogador criado no jogo:** um atleta do elenco? o próprio manager em campo? tem custo (OLE)?
   pode ser vendido/negociado? quantos por conta?
4. **Parecer jurídico** antes de abrir ao público (LGPD + licenças).
5. **O destino da geração de retrato pelo Freepik** (desligar ou trocar por algo nosso).

## 9. Riscos

- **Semelhança** fraca (o maior) → Fase 1 com vai/não vai e régua automática.
- **Rosto "monstro"** com foto ruim → captura guiada + DNA/PCA limitando a forma + régua pedindo foto nova.
- **Uso do rosto de outra pessoa** → selfie viva + comparação + moderação de famosos.
- **Licenças**: FLAME só a versão *Open*; UIKA/LAM/SMIRK podem ter sido treinados com FLAME não-Open
  (por isso a base da partida não depende deles).
- **Cabelo**: a biblioteca precisa cobrir cabelo crespo/afro, black power, tranças, careca — medir com os voluntários.

Fontes: pesquisa de mercado de 23/12 (links em cada item do relatório da sessão) e o inventário do repositório
(`docs/ROSTO-JOGADOR-REAL.md`, `docs/PLAYER-LAB.md`, `docs/PLAYER-FACTORY.md`, `docs/PLANO-CORPO-ATLETA.md`,
`arte-comprada/pacote-notebook/LEIA-PRIMEIRO.md`).
