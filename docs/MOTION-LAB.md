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
| 7c. Pé no contato | `pe_contato.py`: no peito do pé, o pé aponta na linha do balanço com a ponta para baixo (até −55°) de −0,3 a +0,5 s do contato; o tornozelo sobe o que falta para a ponta não entrar no chão (joelho refeito por IK de dois ossos, ossos do mesmo tamanho); só a perna que bate | código nosso | aceitar o pé chato da TV (borrão no contato) |
| 7b. Postura atlética | `bracos.py`: braço de equilíbrio (oposto ao pé que bate) abre até ~78° no contato, braço do chute faz contrapeso (à frente no balanço, para trás depois), tronco limitado a 8° para trás; alvos em graus no referencial do tronco, só da cintura para cima | código nosso | copiar o braço da TV como veio: passivo, colado no corpo |
| 7d. Bola e cabeça | `bola.py`: cada gesto tem a sua bola (altura, força, parte do pé) e ela sai no balanço da perna — na condução, para onde o corpo segue se isso pedir menos giro do pé; `cabeca.py`: o rosto olha para o ponto do toque e depois para a bola, metade no pescoço e metade na cabeça, com limites (70° de giro, 60° para baixo); no chute, cruzamento e lançamento os braços abrem mais (`bracos.ALVOS["forte"]`) | código nosso | cabeça da TV como veio (olha para a câmera, para o marcador) · física da bola na animação (quem decide o lance é o servidor) |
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
 7b bracos         postura atlética: braços que equilibram e fazem contrapeso, tronco sobre a bola (--bracos 0..1)
 7c pe_contato     que parte do pé bate: peito do pé = ponta para baixo na linha do balanço (--contato-pe peito)
 7d bola, cabeca → 7e profundidade, plausivel (+ auditoria_rig no Blender)   para onde a bola vai (meta.bola, só referência) e o olhar na bola (--cabeca 0..1)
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
blender <v002>.blend --python motion-lab/blender/ver_movimento.py -- --comparar <v001>.blend --rotulo v002 --rotulo-comparar v001   # ver na tela, lado a lado, com a bola
python -m olefoot_motion.biblioteca buscar --categoria passe --pe D --qualidade 0.6
python -m testes.teste_motion_lab                       # autoteste sem vídeo (41 conferências)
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

**v002 — postura atlética (17/12, pedido do fundador: braços mais atléticos no passe).** *(Feita ainda com o pé trocado — ver a correção logo abaixo.)* Mesma captura refeita com
`bracos.py`; a biblioteca registra como `reprocessado` (mesma origem → versão nova, v001 guardada). Braço de
equilíbrio (E) no contato: **15° → 79°** de abertura; braço do chute em contrapeso (−15° no contato, −30° depois);
tronco já estava sobre a bola (+20° à frente), a correção não precisou agir. Pés intocados: patinação no rig igual à
v001 (1,6 / 1,4 cm); ossos do braço com comprimento constante; folga braço–tronco ≥ 5 cm. Unreal: os dois clipes
reimportados, root motion a 0,7 cm, `ContatoBola` no lugar. Autoteste 20/20.

**Correção do pé (17/12, o fundador viu no Blender: "arruma o corpo para um lado e toca com a outra perna").**
O goleiro está **de costas**: quem bate é o pé **esquerdo**; o direito é plantado colado na bola. Dois erros juntos:
(1) o classificador escolhia o pé pelo maior pico de velocidade do clipe — era um passo da aproximação; (2) na
finalização, quando a perna cruza o corpo, o rótulo E/D do detector piscava quadro a quadro (saltos de 60–96 px).
Com o pé trocado, a limpeza travou no chão o pé que chuta e a postura atlética abriu o braço do lado errado.
A minha conferência visual também errou (li a imagem como se ele estivesse de frente). Consertos:
- `v4_reconstrucao.continuidade_das_pernas`: Viterbi por trecho — destroca as pernas onde o salto total (relativo ao
  quadril) cai, com um custo pequeno por troca para o detector valer onde está certo (3 quadros neste lance).
- `v5_lance._votar_pe`: o pé é votado **no toque** — o outro está parado na imagem (2,5), sobe na finalização (1,5),
  mais rápido no toque (1), perto da bola (0,5: no passe de chapa o apoio fica colado na bola). Aqui: E com certeza 0,91.
- `producao.coerencia_pe`: recusa produzir se o pé que bate está plantado no toque ou se quem sobe na finalização é o
  outro; `--pe-validado` deixa a pessoa corrigir (atenção: jogador de costas inverte a tela).
- `ole_passe_chapa_d_001` (v001 e v002) foi para `biblioteca/_descartados/` com o motivo; o certo é `ole_passe_chapa_e_001`.

**Peito do pé, não chapa (17/12, o fundador viu no Blender: "pela posição do corpo ele deveria chutar com o peito
do pé").** No contato o pé da TV vinha chato (−2°) e, na finalização, com a ponta subindo (+24°), um jeito de chapa
que o corpo não pedia. `pe_contato.peito_do_pe` aponta o pé na linha do balanço, com a ponta para baixo (−55° no
contato e −48° na finalização), e sobe o tornozelo até 11 cm. Produção: `--tipo-validado passe_peito_pe`. A bola
do `ver_movimento.py` sai para onde a parte do pé manda: peito do pé, na linha do pé; chapa, para o lado de
dentro, perpendicular ao pé. Antes ela saía para a frente com o pé virado de lado, o que não existe. Cada boneco
tem a sua bola, lida do seu `meta.json`. Na biblioteca virou **`ole_passe_peito_e_001` v001**; a chapa foi para
`_descartados/ole_passe_chapa_e_001_v001`.

**Lote de 10 (17/12, pedido do fundador: "mais qualidade... braços, pernas, cabeça e pra onde a bola vai").**
Cada gesto agora sai com quatro camadas: braços (equilíbrio e contrapeso, mais abertos no chute, cruzamento e
lançamento), perna e pé (peito do pé ou chapa, conforme o gesto), cabeça (olha a bola: de ~95° fora para ~20°)
e bola (`meta.bola`: direção, altura e força; o servidor continua decidindo o lance). A conferência é a
`blender/folha_gesto.py`: vistas de cima e de lado, com a bola, de −12 a +18 quadros do contato. O que ela pegou
neste lote: (a) um lançamento marcado no recuo da perna, com o clipe acabando antes do chute — descartado e
recapturado mais longo; (b) dribles em que a bola "atrás do corpo" pedia o pé girado 135–170° — a condução passou
a escolher entre o rumo do corpo e o balanço da perna, o que pedir menos giro do pé; (c) a regra "quem sobe na
finalização" não vale para condução (o passo seguinte levanta o outro pé); (d) "pé plantado no toque" agora
exige também a ponta parada (< 1,5 m/s) — no passe curto o pé passa rente ao chão andando, e o detector de
apoio marcava como chão; (e) um drible em que o rastreio se perde logo depois do toque foi descartado. O jogo de 1992 (Racing × Flamengo,
640×480 e borrado) foi recusado inteiro pelo portão de confiança (notas 0,22–0,35).

**Corpo plausível (18/12, o fundador: "não podemos fazer movimentos estilo zumbi... nem distorcidos ou ilógicos").**
Olhando quadro a quadro, o rig tinha: cabeça tombada 35–49°, joelhos dobrando de lado 50–80°, punhos até 178°,
pé de apoio 16–20 cm afundado no gramado, coxa na horizontal na condução ("chute de karatê"), braços travados
(os dois antebraços à frente do peito) e mãos abertas em estrela. Agora há uma **auditoria do rig final**
(`blender/auditoria_rig.py`, quadro a quadro no JOHN: joelho, giro do quadril, cotovelo, punho, pescoço, tronco,
coxa alta, pé afundado/flutuando, tranco, braço parado; nota 0–1) e as causas foram corrigidas na origem:

| camada | o quê |
|---|---|
| `profundidade.py` (antes da limpeza) | perna à frente ou atrás: a câmera única não sabe; o MediaPipe chuta o sinal. As 4 combinações de cada perna, com o mesmo 2D e os mesmos ossos, pesadas por plausibilidade (joelho não dobra para trás, coxa ≤ 80° fora do chute), fidelidade e continuidade — Viterbi no clipe inteiro |
| `plausivel.py` (depois do olhar na bola) | a bacia nunca fica a mais de 40° do peito (a TV troca o quadril E pelo D quando o jogador vira de costas: 170° de torção); a perna que ainda fizer o impossível (coxa > 80°, tornozelo > 14 m/s ou > 400 m/s²) é refeita pela vizinhança, no referencial da bacia |
| `bracos.py` | base de corrida no clipe inteiro: cada braço vai à frente com a perna do outro lado, cotovelo de 25° (parado) a 80° (correndo); o gesto do toque entra por cima |
| `retarget_mestre.py` | pé de apoio chato e travado, sola nunca abaixo do gramado (bacia desce se a perna não alcança); joelho só gira até 35° em volta da coxa (rotação do quadril humano), o resto do giro do pé é do tornozelo; tornozelo −25/+50° do repouso; cabeça e pescoço na faixa do peito; punho neutro; dedos relaxados (sinal conferido de perto); nenhum osso gira no mundo mais rápido que o corpo consegue (perna 1 500°/s, o resto 1 100; a perna que bate, no toque, 2 300), alisado na pose do mundo antes de virar rotação local (alisar no espaço do pai entortava a perna quando a bacia girava de verdade); joelho nunca dobra para trás |

Na condução que serviu de cobaia (`ole_conducao_e_002`) a nota da auditoria foi de 0,00 para 1,00. Refeitas as 10: chute 0,99,
passes de peito 1,00 e 0,93, passes de chapa 1,00 e 1,00, conduções 0,99, 1,00 e 1,00, drible 0,87. O cruzamento
passou na auditoria (0,90) mas foi **descartado** na conferência a olho: depois do toque o corpo gira 180° e a perna
termina chutando para trás — cada articulação na faixa, o gesto inteiro impossível. A auditoria não substitui olhar
a tira (`ver_movimento.py` + vista de lado) antes de aprovar.

**A verdade vem do vídeo, não do boneco (18/12, depois do veredito "só o chute 001 está aprovado").** Olhando cada
lance quadro a quadro no vídeo original (folha com as pernas coloridas e a bola), 6 de 9 tinham o toque marcado
3–7 quadros fora, um "passe" era o jogador andando, um passe de chapa D era do pé E, e o esqueleto pulava para a
perna do marcador. O chute aprovado era justamente o que tinha sido produzido no quadro certo. Agora
`olefoot_motion/bola_medida.py` mede na imagem:

| peça | o quê | conferido |
|---|---|---|
| `redetectar` | bola em TODO quadro, num recorte em volta dos pés ampliado (antes: imagem inteira, um quadro sim outro não — a bola sumia no toque); guarda as caixas de gente | cobertura 0,49→0,82 (chute) |
| `toques_2d` | toque = bola colada no pé (≤ 20 cm) e mudança de velocidade > 1,5 m/s; o pé é o que se mexe em relação à bacia | 7/7 lances com toque caem no quadro visto a olho |
| `perna_de_outro` | ponto da perna fora da caixa do jogador / na caixa do outro, ou cor da canela diferente com outro jogador encostado | pega Messi×City e Ronaldinho×Real; o chute fica limpo |
| `triar` | serve se: há toque medido, ≥ 0,5 s antes e ≥ 0,3 s depois, sem perna de outro perto do toque; devolve toque e pé medidos | 9/9 iguais à conferência a olho (4 servem) |

Testado e largado, porque piorou ou não mede: custo de "coxas cruzadas" na continuidade das pernas (o chute e a
corrida de costas cruzam de verdade); comprimento 2D dos ossos como sinal de contaminação (a perna para a câmera
encurta); **inclinação da câmera** pelo plano dos pés de apoio — a rolagem, que tem de dar ~0°, deu de −13° a +43°:
o pé do MediaPipe erra 5–12 cm, não dá para medir poucos graus. Nivelar de verdade pede um modelo que estime a
câmera junto com o corpo (WHAM/GVHMR/TRAM — dependem do SMPL, licença não comercial: conferir antes).

**O que falta para ir ao site:** (1) vídeo autorizado — gravar um atleta do projeto com celular a 60 fps, de lado,
corpo inteiro, e rodar o mesmo pipeline; (2) refazer a trava dos pés depois das variações; (3) classificador do
apoio plantado mais tolerante (aqui errou e precisou de validação humana); (4) levar o clipe ao `clipesMixamo.ts`
como alternativa ao `passe2`, atrás de uma chave, sem tirar o Mixamo.
