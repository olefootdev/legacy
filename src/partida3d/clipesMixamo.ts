/** Clipes do "Soccer Game Pack" (Mixamo) usados no palco 3D — fonte única do empacotador e do animador. */
/** Clipes em laço, misturados por peso a cada quadro. */
export type Loco = 'parado' | 'frente' | 'corrida' | 'costas' | 'esquerda' | 'direita' | 'goleiroParado' | 'comemora' | 'lamenta' | 'goleiroOrganiza'
  // Fase D (28/11): OPCIONAIS — só entram se o arquivo estiver em public/partida3d/mixamo/novos/ (ver PASTA_NOVOS).
  | 'sprint' | 'conduz' | 'conduzG' | 'comemora2' | 'comemora3' | 'comemora4' | 'trote'
  // Match Director 2.0, rodada 3 (29/11): passo lateral do goleiro e o COMPORTAMENTO (pedir bola, apontar, reclamar,
  // aplaudir, frustração, puxar a torcida) — laços que tocam no corpo inteiro parado ou só no tronco correndo.
  | 'gkLadoE' | 'gkLadoD' | 'pedeBola' | 'aponta' | 'reclama' | 'aplaude' | 'frustra' | 'torcida'
  // Onda 2 (06/12): as corridas DIAGONAIS do pack (frente/costas × esquerda/direita) — antes a diagonal era a soma do
  // trote pra frente com o de lado, duas passadas diferentes ao mesmo tempo.
  | 'frenteE' | 'frenteD' | 'costasE' | 'costasD'
  // Onda 3 (06/12): o ANDAR (saída do túnel, ida às posições) — da Epic, o Manny do motor retargetado na Unreal.
  | 'andar'
  // GASP (06/12): a passada da Epic em 8 direções — andando e correndo — (+ disparada pra frente e nas diagonais da
  // frente) — só com o mixamo/epic.glb (fora do git); sem ele, a mistura antiga do Mixamo.
  | 'andarFE' | 'andarFD' | 'andarC' | 'andarCE' | 'andarCD' | 'andarE' | 'andarD'
  | 'corre' | 'correFE' | 'correFD' | 'correC' | 'correCE' | 'correCD' | 'correE' | 'correD'
  | 'dispara' | 'disparaFE' | 'disparaFD'
  // F8 onda 4 (10/12): o ANDAR DO MIXAMO pra frente e de costas (Standard Walk, Walking Backwards) — a locomoção própria
  // do site (sem a Epic): devagar, anda em vez de trotar. (Os de lado — Left/Right Strafe Walking — patinavam 11–16 cm
  // no P95 com qualquer `v`: a passada deles cruza o pé; de lado segue o jog strafe.)
  | 'passo' | 'passoC'
  // F8 · bateria do Mixamo (10/12, novos/pack6): duas comemorações (soco no ar ajoelhado, os dois punhos), o ofegante
  // (parado depois do pique) e a reclamação nervosa (variação da reclama).
  | 'comemora5' | 'comemora6' | 'ofegante' | 'reclama2';
export type Golpe = 'passe' | 'chute' | 'cabeceio' | 'defesaEsq' | 'defesaDir' | 'pega'
  // Fase A do 3D vendável (27/11): os gestos do pack que já estavam na máquina.
  | 'carrinho' | 'carrinho2' | 'tombo' | 'levanta' | 'dominio' | 'peito' | 'coxa' | 'lateral' | 'cobranca'
  | 'chuteCorrendo' | 'maoGoleiro' | 'chutao' | 'rolaGoleiro'
  // Fase D (28/11): OPCIONAIS, baixados pelo fundador (pasta novos/).
  | 'cabeceioAlto' | 'levanta2'
  // Rodada 3 (29/11): VIRADAS (§8 do PDF) — giro no lugar 90°/180°, virada correndo 180°, corte correndo, frenagem.
  // `E` = espelhado no Mixamo (gira pra esquerda). O giro do quadril do clipe vira o giro do corpo (ver mixamo3d).
  | 'giro90' | 'giro90E' | 'giro180' | 'giro180E' | 'virada180' | 'virada180E' | 'viradaCorrendo' | 'viradaCorrendoE' | 'freia'
  // Finalização e goleiro: cavadinha/lançamento correndo, bicicleta, pegada no alto, bloqueio no chão, salto que não alcança.
  | 'lancamento' | 'bicicleta' | 'gkPegaAlto' | 'gkBloqueio' | 'gkErra'
  // Rodada 5 (29/11, do fundador): o passe de chapa com preparo ("Soccer Pass") e o domínio curto no lugar ("Receive").
  | 'passe2' | 'dominio2'
  // Onda 2 (06/12), goleiro: bola rasteira nele (abaixa e recolhe), a outra pegada no peito e os bloqueios baixos pro lado.
  | 'gkScoop' | 'pega2' | 'gkBloqueioE' | 'gkBloqueioD'
  // LEGACY 5 · F5 (10/12), do disco (reexportados pelo Blender, novos/pack3): caído no chão, a queda por cima do carrinho que levanta sozinha, a outra coxa.
  | 'noChao' | 'tomboRola' | 'coxa2'
  // F5, do Mixamo (10/12, novos/pack4): o tranco de quem perde a bola no contato (parado, andando, com giro) e a roleta do drible.
  | 'trancoParado' | 'trancoAndando' | 'trancoGiro' | 'roleta'
  // F8 · bateria do Mixamo (10/12, novos/pack6): o tropeço correndo (camada do tranco em velocidade), a queda de quem é
  // derrubado correndo e a dor no chão (variação do caído).
  | 'tropeco' | 'caiCorrendo' | 'dor';

/**
 * Arquivo (no pack, ou na raiz de public/partida3d/mixamo/ com `foraDoPack`) +
 * velocidade natural (m/s) dos clipes de locomoção.
 */
/**
 * `contato`: segundo do clipe em que o pé/mão/cabeça toca a bola (medido pela velocidade do osso, ver o
 * histórico de 27/11) — o golpe começa dali, porque a bola já saiu. `max`: quanto do clipe toca (s) antes de
 * voltar pra corrida (clipes longos, como o domínio de 5 s, seguem a partir dali como locomoção).
 */
/**
 * Clipes novos (Fase D): baixar do Mixamo "In Place", sem pele ("Without Skin"), 30 fps, e salvar em
 * public/partida3d/mixamo/novos/ com o nome do `arq` (sprint.fbx, conduz.fbx, comemora2.fbx…). Faltando,
 * o empacotador pula e o animador segue com o que tem (sprint → corrida, conduz → corrida/trote,
 * comemora2–4 → comemora, trote → jog forward lento, cabeceioAlto → cabeceio, levanta2 → levanta).
 * A pasta fica fora do git (licença: o FBX cru não se distribui).
 * Os baixados vieram COM deslocamento (não "In Place"): o empacotador zera X/Z do quadril, dá no mesmo.
 */
export const PASTA_NOVOS = 'novos';
/** `corte`: trecho do arquivo que entra no pacote ([de, até] em s) — as comemorações longas não pesam no celular. */
export const CLIPES: Record<Loco | Golpe, { arq: string; v?: number; manterRaiz?: boolean; contato?: number; foraDoPack?: boolean; max?: number; opcional?: boolean; corte?: [number, number]; unreal?: boolean;
  /** F8 onda 4 (10/12): laço baixado COM deslocamento — o quadril perde só a tendência (o andar), fica o balanço. */
  balanco?: boolean }> = {
  parado: { arq: 'offensive idle' },
  goleiroParado: { arq: 'goalkeeper idle (2)' },
  frente: { arq: 'jog forward', v: 2.59 },
  corrida: { arq: 'corrida', v: 5.7, foraDoPack: true },
  costas: { arq: 'jog backward', v: 2.38 },
  esquerda: { arq: 'jog strafe left', v: 3.0 },
  direita: { arq: 'jog strafe right', v: 2.4 },
  comemora: { arq: 'Victory' },
  lamenta: { arq: 'Disappointed' },
  // Opcionais (Fase D). `v` = deslocamento do quadril no FBX ÷ duração (assim saíram 2,59 do jog forward e
  // 5,7 da corrida), × 1,177 nos baixados (esqueleto menor: perna 81,1 cm × 95,5 do boneco — ver o
  // empacotador). Sprint: 2,95 m em 0,53 s × 1,177 = 6,5 m/s; trote ("Jogging"): 4,55 m em 2,57 s → 2,08 m/s.
  sprint: { arq: 'novos/sprint', v: 6.5, foraDoPack: true, opcional: true },
  trote: { arq: 'novos/trote', v: 2.08, foraDoPack: true, opcional: true },
  // Condução ("Dribble", 29/11): 4,33 m em 1,73 s × 1,177 = 2,94 m/s.
  conduz: { arq: 'novos/conduz', v: 2.94, foraDoPack: true, opcional: true },
  // Comemorações (29/11): "Victory" (8,5 s, corta em 4), "Cheering" (dois punhos), "Fist Pump" (de joelho).
  comemora2: { arq: 'novos/comemora2', foraDoPack: true, opcional: true, corte: [0, 4.2] },
  comemora3: { arq: 'novos/comemora3', foraDoPack: true, opcional: true },
  comemora4: { arq: 'novos/comemora4', foraDoPack: true, opcional: true },
  // Passo lateral do goleiro ("Goalkeeper Left/Right Sidestep"): 1,12 m em 0,53 s e 1,40 m em 0,50 s, × 1,177.
  gkLadoE: { arq: 'novos/gkLadoA', v: 2.48, foraDoPack: true, opcional: true },
  gkLadoD: { arq: 'novos/gkLadoB', v: 3.31, foraDoPack: true, opcional: true },
  // Comportamento (laços parados; no tronco em movimento).
  pedeBola: { arq: 'novos/pedeBola', foraDoPack: true, opcional: true },
  aponta: { arq: 'novos/aponta', foraDoPack: true, opcional: true },
  reclama: { arq: 'novos/reclama', foraDoPack: true, opcional: true },
  aplaude: { arq: 'novos/aplaude', foraDoPack: true, opcional: true },
  frustra: { arq: 'novos/frustra', foraDoPack: true, opcional: true, corte: [0.6, 4.6] },
  torcida: { arq: 'novos/torcida', foraDoPack: true, opcional: true, corte: [0, 4.2] },
  // Viradas: o giro inteiro do quadril (medido: −83°/−180°/−36°; E = +) acontece entre `contato` e o fim. `contato` 0 = começa
  // do início. `max` = quanto toca antes de voltar pra corrida.
  giro90: { arq: 'novos/giro90', foraDoPack: true, opcional: true, contato: 0.3, max: 1.15 },
  giro90E: { arq: 'novos/giro90E', foraDoPack: true, opcional: true, contato: 0.3, max: 1.15 },
  giro180: { arq: 'novos/giro180', foraDoPack: true, opcional: true, contato: 0.25, max: 0.75 },
  giro180E: { arq: 'novos/giro180E', foraDoPack: true, opcional: true, contato: 0.25, max: 0.75 },
  virada180: { arq: 'novos/virada180', foraDoPack: true, opcional: true, contato: 0.05, max: 0.6 },
  virada180E: { arq: 'novos/virada180E', foraDoPack: true, opcional: true, contato: 0.05, max: 0.6 },
  viradaCorrendo: { arq: 'novos/viradaCorrendo', foraDoPack: true, opcional: true, contato: 0.2, max: 0.55 },
  viradaCorrendoE: { arq: 'novos/viradaCorrendoE', foraDoPack: true, opcional: true, contato: 0.2, max: 0.55 },
  // Frenagem ("Run To Stop"): 2,55 → 0,16 m/s em 0,9 s.
  freia: { arq: 'novos/freia', foraDoPack: true, opcional: true, contato: 0, max: 0.85 },
  // `contato`: segundo do clipe em que o pé/cabeça toca a bola — começa dali (a bola já saiu).
  passe: { arq: 'kick soccerball', contato: 0.15 },
  // Passe de chapa com balanço ("Soccer Pass", 1,6 s): pé na bola aos ~0,45 s (pico da ponta 0,40–0,53 s).
  passe2: { arq: 'novos/novos3/Soccer Pass', foraDoPack: true, opcional: true, contato: 0.465, max: 0.9 },
  // Domínio curto no lugar ("Receive", 1,4 s): o pé amortece aos ~0,33 s (o do pack anda 2,8 m em 5 s).
  dominio2: { arq: 'novos/novos3/Receive', foraDoPack: true, opcional: true, contato: 0, max: 1.2 },
  chute: { arq: 'kick soccerball (2)', contato: 0.13 },
  cabeceio: { arq: 'header soccerball', contato: 0.75 },
  defesaEsq: { arq: 'goalkeeper diving save', manterRaiz: true, contato: 0.35 },
  defesaDir: { arq: 'goalkeeper diving save (2)', manterRaiz: true, contato: 0.35 },
  pega: { arq: 'goalkeeper catch (2)', contato: 0.2 },
  goleiroOrganiza: { arq: 'goalkeeper directing' },
  // Desarme e falta: o carrinho de quem tira a bola; quem sofre a falta cai, fica no chão e levanta.
  carrinho: { arq: 'soccer tackle (2)', contato: 0.2 },
  carrinho2: { arq: 'soccer tackle', contato: 0.55 },
  tombo: { arq: 'soccer trip', contato: 0.3 },
  levanta: { arq: 'standing up', contato: 0 },
  // Domínio: no pé (bola rasteira), na coxa (meia altura), no peito (bola alta).
  dominio: { arq: 'receive soccerball', contato: 0, max: 1.1 },
  coxa: { arq: 'kneeing soccerball (2)', contato: 0 },
  peito: { arq: 'stall soccerball (3)', contato: 0.8, max: 1.3 },
  // Bola parada e chute em velocidade.
  lateral: { arq: 'throw in', contato: 1.45 },
  cobranca: { arq: 'soccer penalty kick', contato: 0.74 },
  chuteCorrendo: { arq: 'strike foward jog', contato: 0.41 },
  // Goleiro com a bola: na mão (lança ou dá o chutão) ou rolando no chão.
  maoGoleiro: { arq: 'goalkeeper overhand throw', contato: 1.45 },
  chutao: { arq: 'goalkeeper drop kick', contato: 2.08 },
  rolaGoleiro: { arq: 'goalkeeper pass', contato: 1.05 },
  // Cabeceio com salto ("Soccer Header"): cabeça no alto aos 1,15 s (+0,3 m sobre o de pé), aterrissa 1,6 s.
  cabeceioAlto: { arq: 'novos/cabeceioAlto', contato: 1.1, max: 0.75, foraDoPack: true, opcional: true },
  // Levantar devagar ("Standing Up", 6 s deitado de costas): entra sentado (1,8 s, quadril na altura do fim
  // do tombo) e fica até estar de pé (3,9 s). Só pra quem não foi chamado pelo jogo — com pressa, `levanta`.
  levanta2: { arq: 'novos/levanta2', contato: 1.8, max: 2.1, foraDoPack: true, opcional: true },
  // Cavadinha/lançamento correndo ("Chip", ponta do pé na bola aos 0,52 s) e bicicleta ("Scissor Kick", pé a 1,8 m aos 0,8 s).
  lancamento: { arq: 'novos/cavadinha', contato: 0.52, max: 0.7, foraDoPack: true, opcional: true },
  bicicleta: { arq: 'novos/bicicleta', contato: 0.8, max: 1.6, foraDoPack: true, opcional: true },
  // Goleiro (pack): pegada saltando no alto (mãos no alto aos 0,85 s), bloqueio no chão (mergulho baixo), salto que não alcança.
  gkPegaAlto: { arq: 'goalkeeper catch (4)', contato: 0.85, max: 1.0 },
  gkBloqueio: { arq: 'goalkeeper body block', contato: 0.5, max: 1.6 },
  gkErra: { arq: 'goalkeeper miss', contato: 0.75, max: 1.4 },
  // Onda 2 (06/12) — o resto do pack. As diagonais e a tesoura não abrem no FBXLoader (o arquivo do pack tem uma
  // propriedade que ele não conhece): passam pelo Blender e vão pra novos/pack2/ (fora do git), ver
  // scripts/atleta3d/refazer_fbx.py. `v` medida por scripts/medir-clipes-novos.mts (+X do clipe = esquerda).
  frenteE: { arq: 'novos/pack2/jog_forward_diagonal_2', v: 2.62, foraDoPack: true, opcional: true },
  frenteD: { arq: 'novos/pack2/jog_forward_diagonal', v: 2.77, foraDoPack: true, opcional: true },
  costasE: { arq: 'novos/pack2/jog_backward_diagonal_2', v: 2.46, foraDoPack: true, opcional: true },
  costasD: { arq: 'novos/pack2/jog_backward_diagonal', v: 2.19, foraDoPack: true, opcional: true },
  // Goleiro: "scoop" (mão no chão, 0,22 m, aos 0,8 s), "catch" (bola no peito, mão a 0,5 m aos 0,8 s), "body block (3)"
  // (cai pra esquerda, mão a 2 m do corpo aos 1,0 s) e "body block (2)" (pra direita, aos 0,8 s).
  // Onda 3 (06/12): o ANDAR — era o do Manny (MoverExamples, a02_retarget.py); agora o do GASP (abaixo). Fora do git.
  // F8 · bateria do Mixamo (10/12, pack6): "Fist Pump" (High Enthusiasm), "Cheering" (Two Fists Pump), "Idle" (Male
  // Fitness Idle With Breathing) e "Angry Gesture" (Angry Forward Gesture) — laços no lugar.
  comemora5: { arq: 'novos/pack6/comemora5', foraDoPack: true, opcional: true },
  comemora6: { arq: 'novos/pack6/comemora6', foraDoPack: true, opcional: true },
  ofegante: { arq: 'novos/pack6/ofegante', foraDoPack: true, opcional: true, corte: [0, 3.3] },
  reclama2: { arq: 'novos/pack6/reclama2', foraDoPack: true, opcional: true },
  passo: { arq: 'novos/pack5/andarFrente', v: 1.39, foraDoPack: true, opcional: true, balanco: true },
  passoC: { arq: 'novos/pack5/andarCostas', v: 1.02, foraDoPack: true, opcional: true, balanco: true },
  andar: { arq: 'novos/gasp/GX_M_Neutral_Walk_Loop_F', v: 2.35, foraDoPack: true, opcional: true, unreal: true },
  // GASP (06/12): Game Animation Sample (Epic, UE 5.8), retarget UEFN Mannequin → X Bot (OlefootUnreal/Scripts/anim/
  // a04_gasp.py) e no mundo pelo empacotador. `v` = a da raiz na Unreal (a05_vel_gasp.py: andar 2,0 / costas 1,5 / lado 1,8;
  // correr 5,0 / 3,0 / 3,5; disparada 7,0 m/s) × o passo do X Bot: no retarget a passada sai ~1,2× mais longa (perna
  // maior) — na corrida e na disparada a `v` é a que zera o pé andando no chão (busca em linha reta, 06/12: 9 → 1 cm por
  // apoio). No ANDAR a busca ignora o "apoio" curto da ponta raspando no balanço (senão achava a v errada e o pé
  // patinava 12–20 cm): ~1,17× também. De lado e de costas na diagonal a busca não fecha: a do lado espelhado.
  andarFE: { arq: 'novos/gasp/GX_M_Neutral_Walk_Loop_FL', v: 2.34, foraDoPack: true, opcional: true, unreal: true },
  andarFD: { arq: 'novos/gasp/GX_M_Neutral_Walk_Loop_FR', v: 2.34, foraDoPack: true, opcional: true, unreal: true },
  andarC: { arq: 'novos/gasp/GX_M_Neutral_Walk_Loop_B', v: 1.78, foraDoPack: true, opcional: true, unreal: true },
  andarCE: { arq: 'novos/gasp/GX_M_Neutral_Walk_Loop_BL', v: 1.76, foraDoPack: true, opcional: true, unreal: true },
  andarCD: { arq: 'novos/gasp/GX_M_Neutral_Walk_Loop_BR', v: 1.76, foraDoPack: true, opcional: true, unreal: true },
  andarE: { arq: 'novos/gasp/GX_M_Neutral_Walk_Loop_LL', v: 2.07, foraDoPack: true, opcional: true, unreal: true },
  andarD: { arq: 'novos/gasp/GX_M_Neutral_Walk_Loop_RR', v: 2.07, foraDoPack: true, opcional: true, unreal: true },
  corre: { arq: 'novos/gasp/GX_M_Neutral_Run_Loop_F', v: 5.94, foraDoPack: true, opcional: true, unreal: true },
  correFE: { arq: 'novos/gasp/GX_M_Neutral_Run_Loop_FL', v: 5.92, foraDoPack: true, opcional: true, unreal: true },
  correFD: { arq: 'novos/gasp/GX_M_Neutral_Run_Loop_FR', v: 6.07, foraDoPack: true, opcional: true, unreal: true },
  correC: { arq: 'novos/gasp/GX_M_Neutral_Run_Loop_B', v: 3.57, foraDoPack: true, opcional: true, unreal: true },
  correCE: { arq: 'novos/gasp/GX_M_Neutral_Run_Loop_BL', v: 3.77, foraDoPack: true, opcional: true, unreal: true },
  correCD: { arq: 'novos/gasp/GX_M_Neutral_Run_Loop_BR', v: 3.62, foraDoPack: true, opcional: true, unreal: true },
  correE: { arq: 'novos/gasp/GX_M_Neutral_Run_Loop_LL', v: 4.24, foraDoPack: true, opcional: true, unreal: true },
  correD: { arq: 'novos/gasp/GX_M_Neutral_Run_Loop_RR', v: 4.23, foraDoPack: true, opcional: true, unreal: true },
  // B9 (08/12): a CONDUÇÃO da Epic — a corrida relaxada (tronco em pé, passada mais curta), na passada do GASP. Sem ela,
  // quem conduzia trocava pro `conduz` do Mixamo no meio da corrida da Epic: duas passadas misturadas, o pé patinava.
  conduzG: { arq: 'novos/gasp/GX_M_Relaxed_Run_Loop_F', v: 4.46, foraDoPack: true, opcional: true, unreal: true },
  dispara: { arq: 'novos/gasp/GX_M_Neutral_Sprint_Loop_F', v: 8.4, foraDoPack: true, opcional: true, unreal: true },
  disparaFE: { arq: 'novos/gasp/GX_M_Neutral_Sprint_Loop_FL', v: 8.2, foraDoPack: true, opcional: true, unreal: true },
  disparaFD: { arq: 'novos/gasp/GX_M_Neutral_Sprint_Loop_FR', v: 8.2, foraDoPack: true, opcional: true, unreal: true },

  gkScoop: { arq: 'goalkeeper scoop', contato: 0.8, max: 1.3 },
  pega2: { arq: 'goalkeeper catch', contato: 0.8, max: 1.4 },
  gkBloqueioE: { arq: 'goalkeeper body block (3)', contato: 1.0, max: 2.0 },
  gkBloqueioD: { arq: 'goalkeeper body block (2)', contato: 0.8, max: 1.8 },
  // F5: "Fallen Idle" (na pose de começo do "Standing Up": a virada de 90° do tombo pro levantar acontece aqui, devagar),
  // "Soccer Tackle" (3) = "Running Fall Over A Soccer Slide Tackle" (salta, cai e levanta em 2,3 s: a outra queda da vítima do carrinho) e "Kneeing Soccerball" (esquerda). O FBX original não abre no three: scripts/reexportar-fbx.py.
  noChao: { arq: 'novos/pack3/queda', foraDoPack: true, opcional: true, contato: 0 },
  tomboRola: { arq: 'novos/pack3/tomboRola', foraDoPack: true, opcional: true, contato: 0.3 },
  coxa2: { arq: 'novos/pack3/coxa2', foraDoPack: true, opcional: true, contato: 0 },
  // "Shove Reaction" (Standing Reaction To Shove / Getting Shoved While Walking), "Shoved Reaction With Spin" e "Soccer
  // Spin" (a roleta, 360°). `contato` = o tranco chega (o pico da cabeça, medido).
  trancoParado: { arq: 'novos/pack4/trancoParado', foraDoPack: true, opcional: true, contato: 0.3, max: 1.2 },
  trancoAndando: { arq: 'novos/pack4/trancoAndando', foraDoPack: true, opcional: true, contato: 0.7, max: 1.3 },
  trancoGiro: { arq: 'novos/pack4/trancoGiro', foraDoPack: true, opcional: true, contato: 1.4, max: 1.8 },
  roleta: { arq: 'novos/pack4/giro360', foraDoPack: true, opcional: true, contato: 0, max: 1.25 },
  // F8 · bateria do Mixamo (10/12, pack6): "Jogging Stumble", "Hit To The Legs" (derrubado correndo: cai aos ~1,0 s do
  // original; o corte tira a corrida de antes e o chão longo — o caído segue no noChao/dor) e "Writhing In Pain".
  tropeco: { arq: 'novos/pack6/tropeco', foraDoPack: true, opcional: true, contato: 0.3, max: 1.0 },
  caiCorrendo: { arq: 'novos/pack6/caiCorrendo', foraDoPack: true, opcional: true, contato: 0.35, corte: [0.3, 2.3] },
  dor: { arq: 'novos/pack6/dor', foraDoPack: true, opcional: true, contato: 0, corte: [0, 3.0] },
};

/**
 * GASP (Game Animation Sample da Epic, UE 5.8 — 06/12): quando o `mixamo/epic.glb` (fora do git) traz o clipe
 * `epic:<papel>`, ele ENTRA NO LUGAR do clipe do Mixamo naquele papel, com a velocidade dele (`v`). Sem o arquivo
 * (site publicado, até a autorização da Epic), fica o Mixamo. Retarget UEFN Mannequin → X Bot na Unreal
 * (OlefootUnreal/Scripts/anim/a04_gasp.py, rodado no projeto do GASP) e no mundo pelo empacotador.
 * `v` = o quadril retargetado anda X m em T s (o empacotador imprime) — já na escala do boneco.
 */
// Viradas da Epic (GASP, 06/12): a frenagem e as viradas de 180° correndo. Só a parte que importa — a frenagem corre até
// 0,8 s e planta; a virada corre até 0,8 s, planta e volta. Os giros no lugar (Stand_Turn) ficaram de fora: começam noutra
// base de pés que a parada do jogo, e na entrada (0,2 s) o pé varria até 1 m — régua (40 partidas) 36/44 cm × 7/0,5 do Mixamo.
export const TROCA_EPIC: Partial<Record<Loco | Golpe, { arq: string; v?: number; contato?: number; max?: number; corte?: [number, number] }>> = {
  parado: { arq: 'novos/gasp/GX_M_Neutral_Stand_Idle_Loop' },
  virada180: { arq: 'novos/gasp/GX_M_Neutral_Run_Turn_R_180_Rfoot', contato: 0.85, max: 0.75 },
  virada180E: { arq: 'novos/gasp/GX_M_Neutral_Run_Turn_L_180_Lfoot', contato: 0.85, max: 0.75 },
  freia: { arq: 'novos/gasp/GX_M_Neutral_Run_Stop_F_Lfoot', contato: 0.65, max: 0.6 },
};

/**
 * MOVIMENTO 2 (12/12): as marcas de contato antigas dos golpes de pé. Estavam até 0,23 s fora: no chute correndo a perna
 * ainda vinha atrás quando a bola saía, no chute parado ela já voltava. A régua não via (contava o pé de apoio, que fica
 * ao lado da bola). As novas são o instante em que o pé que bate passa mais rápido pela altura da bola. Fica pra comparar.
 */
export const CONTATO_ANTIGO: Partial<Record<Golpe, number>> = { passe: 0.22, passe2: 0.45, chute: 0.36, cobranca: 0.62, chuteCorrendo: 0.32, chutao: 2.0 };
export function usarContatoAntigo(): void { for (const [g, t] of Object.entries(CONTATO_ANTIGO)) CLIPES[g as Golpe].contato = t; }
if (globalThis.process?.env?.CONTATO_ANTIGO) usarContatoAntigo();
