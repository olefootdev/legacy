/** Clipes do "Soccer Game Pack" (Mixamo) usados no palco 3D — fonte única do empacotador e do animador. */
/** Clipes em laço, misturados por peso a cada quadro. */
export type Loco = 'parado' | 'frente' | 'corrida' | 'costas' | 'esquerda' | 'direita' | 'goleiroParado' | 'comemora' | 'lamenta' | 'goleiroOrganiza'
  // Fase D (28/11): OPCIONAIS — só entram se o arquivo estiver em public/partida3d/mixamo/novos/ (ver PASTA_NOVOS).
  | 'sprint' | 'conduz' | 'comemora2' | 'comemora3' | 'comemora4' | 'trote'
  // Match Director 2.0, rodada 3 (29/11): passo lateral do goleiro e o COMPORTAMENTO (pedir bola, apontar, reclamar,
  // aplaudir, frustração, puxar a torcida) — laços que tocam no corpo inteiro parado ou só no tronco correndo.
  | 'gkLadoE' | 'gkLadoD' | 'pedeBola' | 'aponta' | 'reclama' | 'aplaude' | 'frustra' | 'torcida';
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
  | 'passe2' | 'dominio2';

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
export const CLIPES: Record<Loco | Golpe, { arq: string; v?: number; manterRaiz?: boolean; contato?: number; foraDoPack?: boolean; max?: number; opcional?: boolean; corte?: [number, number] }> = {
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
  passe: { arq: 'kick soccerball', contato: 0.22 },
  // Passe de chapa com balanço ("Soccer Pass", 1,6 s): pé na bola aos ~0,45 s (pico da ponta 0,40–0,53 s).
  passe2: { arq: 'novos/novos3/Soccer Pass', foraDoPack: true, opcional: true, contato: 0.45, max: 0.9 },
  // Domínio curto no lugar ("Receive", 1,4 s): o pé amortece aos ~0,33 s (o do pack anda 2,8 m em 5 s).
  dominio2: { arq: 'novos/novos3/Receive', foraDoPack: true, opcional: true, contato: 0, max: 1.2 },
  chute: { arq: 'kick soccerball (2)', contato: 0.36 },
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
  cobranca: { arq: 'soccer penalty kick', contato: 0.62 },
  chuteCorrendo: { arq: 'strike foward jog', contato: 0.32 },
  // Goleiro com a bola: na mão (lança ou dá o chutão) ou rolando no chão.
  maoGoleiro: { arq: 'goalkeeper overhand throw', contato: 1.45 },
  chutao: { arq: 'goalkeeper drop kick', contato: 2.0 },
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
};
