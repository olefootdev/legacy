# OLEFOOT MOTION LAB — motor de movimento proprietário

17/12/2026. Primeira entrega: auditoria, decisões e o pipeline das 11 etapas rodando nesta máquina.
Código: `motion-lab/` (Python + Blender + Unreal). Dados (vídeos, capturas, FBX, biblioteca): **fora do git**, em
`C:/projetors-dev/motion-lab-dados` (o repositório é público). Nada disto mexe no jogo que está no ar.

## 1. Auditoria do que já existe

| Peça | Onde | O que serve para o Motion Lab |
|---|---|---|
| Jogo 3D no navegador (three.js) | `src/partida3d/` | É onde a animação aparece de verdade. 59 clipes Mixamo + Epic só local (`clipesMixamo.ts`, `mixamo3d.ts`), trava de pé, IK do pé na bola, canhotos por espelho (`espelhar.ts`), jeito por DNA (`jeito.ts`). |
| Esqueleto único | 52 ossos `mixamorig:*` no JOHN (`comprado/jogador01.glb`) | Vira o **Master Rig v1** (+ osso `root`). Todos os clipes e corpos já falam esse esqueleto. |
| Empacotador | `scripts/empacotar-mixamo.mts` | Caminho futuro de um clipe da biblioteca para o `jogador.glb` do site (lê FBX, limpa trilhas). |
| Validador de contato | `npm run test:contatos` | Mesma ideia da marca `contato_bola` da biblioteca. |
| Unreal 5.8 | `C:/projetors-dev/OlefootUnreal`, `Scripts/anim/a0*.py` | Oficina sem janela (`-run=pythonscript -nullrhi`): retarget da Epic já roda assim. O Motion Lab usa o mesmo caminho. |
| Blender 4.5 | `scripts/atleta3d/` | Conversões e réguas. O retarget novo roda nele sem janela. |
| "Assistir partidas" | `C:/projetors-dev/olefoot-epic/jogos/*` (8 jogos, `lances.jsonl` anotado à mão) | Vira a **etapa 1**: o olheiro usa as anotações para varrer só os replays depois dos gols. |
| GameSpirit / servidor | `server/smartfield/`, `placar.ts`, `custodia.ts` | Continua dono do resultado. A animação só desenha o que o plano manda. |

**Limites da máquina:** Iris Xe, sem CUDA, 16 GB. Tudo foi escolhido para rodar no processador.

## 2. Decisões técnicas (e o que foi recusado)

| Etapa | Escolha | Licença | Recusado e por quê |
|---|---|---|---|
| 1. Video Intelligence | Olheiro próprio: YOLOX + proporção do corpo + bola no pé + corte de cena + `lances.jsonl` | código nosso | — |
| 2. Detecção | **YOLOX-M** oficial (Megvii) em ONNX | Apache-2.0 | **YOLO da Ultralytics**: AGPL-3.0 (obriga abrir o código ou pagar licença) |
| 2. Rastreio | **ByteTrack** reescrito aqui (~60 linhas) | MIT (ideia) | biblioteca pronta: dependência a mais para 60 linhas |
| 2. Câmera | **OpenCV**: homografia ORB+RANSAC só no fundo, acumulada | Apache-2.0 | — |
| 3. Pose | **MediaPipe Pose Landmarker Heavy**: 33 pontos 2D **e 3D métrico**, com calcanhar e ponta do pé | Apache-2.0 (código e modelo) | **ViTPose**: melhor em 2D, mas sem 3D e ~4× mais caro no processador · **Sapiens**: CC BY-NC |
| 3. Segunda opinião | **RTMPose-m Halpe26** (só vota na confiança, não gera dado) | código Apache-2.0; pesos treinados em bases de termos mistos | — |
| 4. 3D | Profundidade do MediaPipe só dá o **sinal**; o tamanho sai do 2D por **Taylor (2000)**: \|Δz\| = √(L² − d²) com ossos medidos no próprio 2D · troca esquerda/direita corrigida com o voto do RTMPose · **raiz ancorada no pé de apoio** | código nosso | **GVHMR**: código não comercial + SMPL · **WHAM / TRAM / 4DHumans**: corpo SMPL/SMPL-X (licença de pesquisa; comercial só pago à Meshcapade) · **MotionBERT**: pesos de Human3.6M (só pesquisa) |
| 5. Master Rig | 52 `mixamorig:*` + `root` (regra: osso novo entra a mais, nunca renomeia) | — | esqueleto novo: quebraria os 59 clipes e os 40 corpos |
| 6. Retarget | **Analítico em Python no Blender**: direção + eixo de dobra por osso, pernas por IK na proporção do JOHN | código nosso | constraints + bake (mais lento e sem controle da torção) · IK Retargeter da Unreal (fica para clipes da Epic) |
| 7. Limpeza | numpy: suavização com impacto preservado, ossos constantes e simétricos, chão, trava do pé + IK, limites, centro de gravidade (Winter) | código nosso | — |
| 8. Biblioteca | pasta versionada + `indice.json` + `meta.json` por versão + FBX + `.blend` | — | banco de dados: cedo demais para ~1 movimento |
| 9. Variações | transformações nos pontos 3D antes do retarget (herdam a trava dos pés) | código nosso | — |
| 10. Unreal | import no esqueleto do JOHN, Root Motion, **Sync Marker "ContatoBola"** | — | Pixel Streaming e trocar o jogo para Unreal (ver `PLANO-OLEFOOT-UNREAL.md`) |
| 11. Aprendizado | assinatura do gesto (32 amostras, canhoto espelhado) → duplicado / variação / inédito | código nosso | aprender sozinho sem validação: nada vai à produção sem `promover` |

**Próximo salto de qualidade (quando houver placa de vídeo):** SAM 3D Body (Meta, nov/2025; licença SAM permite uso comercial; rig MHR Apache-2.0) no lugar do 3D do MediaPipe. Confirmar a licença no texto oficial antes de adotar.

## 3. O pipeline

```
olefoot-epic/jogos/<jogo>/video.mp4 + lances.jsonl
  1 v1_olheiro      planos fechados, corpo inteiro, bola no pé (ou só os replays dos gols: --so-gols)
  2 v2_rastreio     YOLOX a ~20 Hz + ByteTrack + homografia do fundo; para no corte de cena
  3 v3_pose         MediaPipe 2D+3D no recorte que segue o jogador; RTMPose vota
  4 v4_reconstrucao 3D (Taylor sobre o 2D, sinal do MediaPipe), esq/dir corrigido, raiz pelo pé de apoio,
                    PORTÃO DE CONFIANÇA (rejeita sozinho)
  5 v5_lance        pé que bate, quadro do contato pela bola, chapa × peito do pé × condução
                    (na dúvida diz toque_indefinido; uma pessoa valida com --tipo-validado, e o meta guarda os dois)
  7 v7_limpeza      tremor, ossos, chão, trava, limites, CG — medidas antes × depois
    producao        60 fps (grade da Unreal) → Blender (Master Rig, retarget, FBX root motion + in place, .blend, render)
  8 biblioteca      deduplica, versiona, meta.json com os 14 campos pedidos
  9 variacoes       canhoto, cansado, craque, forte/pesado → mesmo retarget
 10 unreal          importar_validar.py: esqueleto do JOHN, Root Motion, Sync Marker, confere duração e deslocamento
    previa          vídeo lado a lado: referência com o esqueleto | JOHN
```

Comandos (em `motion-lab/`, com o Python do venv `C:/projetors-dev/motion-lab-dados/.venv`):

```
python -m olefoot_motion.v1_olheiro <jogo> --fps 3 --so-gols
python -m olefoot_motion.captura <jogo> --melhores 10
python -m olefoot_motion.producao <pasta da captura> --id ole_passe_chapa_d_001 --variacoes --unreal
       [--tipo-validado passe_chapa --contato-validado 65 --validado-por <quem>]   # validação humana
       [--diagnostico]                                  # render e medidas, fora da biblioteca
python -m olefoot_motion.biblioteca buscar --categoria passe --pe D --qualidade 0.6
python -m testes.teste_motion_lab                       # autoteste sem vídeo (13 conferências)
UnrealEditor-Cmd.exe OlefootUnreal.uproject -run=pythonscript -script=motion-lab/unreal/importar_validar.py -nullrhi   (MOTION_LAB_UE_JOB=job.json)
```

## 4. Regras que não mudam

- **Fonte de TV não vai para produção.** Os 8 jogos são transmissões: servem para desenvolver o pipeline e de
  referência do gesto. Todo movimento tirado deles entra com `licenciamento.producao = false`, e `biblioteca promover`
  recusa fonte `transmissao_tv`. Para ir ao site: recapturar com vídeo autorizado (o pipeline é o mesmo).
- O servidor e o GameSpirit decidem o lance; a animação só representa. A biblioteca entrega o **gesto** e a hora do
  contato; quem posiciona a bola é o plano da partida.
- Mixamo continua como reserva: cada movimento aponta o clipe Mixamo equivalente (`fallback_mixamo`).
- Captura de baixa confiança é rejeitada sozinha (visibilidade, concordância entre os dois estimadores, osso
  constante, tremor).

## 5. Resultado da prova de conceito


Rodada de 17/12/2026, tudo no processador deste PC (i7-1255U, sem placa de vídeo). Movimento
**`ole_passe_chapa_d_001` v001**: passe de chapa com o pé direito de um goleiro, replay de gol de
`inglaterra-argentina-2026` (04:14:46), 60 fps. **Estudo — `producao = false`** (fonte de TV).

| Pedido | Medida | Leitura |
|---|---|---|
| Captura | confiança **0,932** (aceita; portão 0,6) · visibilidade 0,83 · MediaPipe × RTMPose 0,051 tronco · Taylor: 1,4% dos ossos presos, 4 quadros esq/dir corrigidos | das 7 tomadas processadas, 3 foram rejeitadas sozinhas; as outras aceitas eram andar, duelo ou chute, não passe |
| Precisão (2D) | membros reprojetados a < 4% da altura (autoteste); folha mostra JOHN na mesma postura nos 5 instantes | no fim do chute (1,05 s) o 2D escorrega da perna que bate — a perna do JOHN segue, mas sem a mesma altura |
| Contato com a bola | quadro 65 do vídeo = 53 do clipe = **0,883 s**, pela bola saindo do pé · Sync Marker `ContatoBola` na Unreal no mesmo tempo | o classificador automático disse `toque_indefinido` (não viu o apoio plantado; bola medida a 2 m/s, baixa); **validado por pessoa** como chapa, o meta guarda os dois |
| Patinação do pé | captura 1,8 cm máx → limpo 1,3 cm (apoios recalculados) · **no rig do JOHN: 1,6 cm (E) / 1,4 cm (D)** · erro do IK do tornozelo ≤ 2,5 cm | medido nos apoios originais o limpo dá 4,4 cm: a suavização desloca a borda dos apoios em 1–2 quadros |
| Naturalidade | tremor 122 → 29 m/s² · penetração no chão 5,4 → 0 cm · joelho e cotovelo dentro do limite · CG a 14 cm do pé de apoio no contato | revisão visual por folha e prévia; falta o olho do fundador |
| Unreal 5.8 | 2 clipes importados no esqueleto do JOHN (root motion e in place), 1,30 s, 78 quadros; root motion confere com o Blender a **0,7 cm** | importação sem interface (`-nullrhi`); tocar no Sequencer com o JOHN da Unreal ainda não foi feito |
| Variações | canhoto, cansado (95 quadros), craque, forte/pesado: FBX + `.blend` cada | patinação no rig sobe a 2–5,6 cm (pior no cansado): a trava dos pés ainda não é refeita depois de variar |
| Custo | rastreio 57 s + pose 32 s + 3D 0,1 s + limpeza 0,05 s + Blender 22 s + Unreal 34 s (+ ~5 min de abertura da Unreal) | **~2,5 min de máquina por lance de 1,3 s**, um trabalho pesado por vez (dois juntos derrubam o chip de 15 W) |

Arquivos (fora do git, `C:/projetors-dev/motion-lab-dados/`): `biblioteca/movimentos/ole_passe_chapa_d_001/v001/`
(FBX root motion e in place, `.blend`, `meta.json` com os 14 campos, `pose.npz`, `previa.mp4`, `unreal.json`) e
`mestre/OLEFOOT_MASTER_RIG_v1_JOHN.fbx`.

**O que falta para ir ao site:** (1) vídeo autorizado — gravar um atleta do projeto com celular a 60 fps, de lado,
corpo inteiro, e rodar o mesmo pipeline; (2) refazer a trava dos pés depois das variações; (3) classificador do
apoio plantado mais tolerante (aqui errou e precisou de validação humana); (4) levar o clipe ao `clipesMixamo.ts`
como alternativa ao `passe2`, atrás de uma chave, sem tirar o Mixamo.
