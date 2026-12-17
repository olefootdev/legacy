/**
 * PARTIDA VIVA — coreógrafo.
 *
 * Transforma o `QuadroAoVivo` (a verdade que a Partida Rápida está mostrando)
 * em movimento. NUNCA decide nada: só encena o lance que já aconteceu.
 *
 * - Passo fixo de 10 Hz (`DT`), sorteio pela seed do plano (sem Math.random).
 * - Forma do time (Fase 3, `forma.ts`): intenção por time (construção, ataque,
 *   pressão, blocos, transição) + a classe do SMART-PROFILE de cada um.
 * - Movimento natural (`fisica.ts`): inércia, chegada suave, separação.
 * - Lances e gols (`encenacao.ts`): jogada contada pelo servidor (Fase 2),
 *   câmera lenta pelo xG, gol congela, faixas de cinema (Fase 3).
 *
 * O estado é exposto (sem `private`) só pros módulos de encenação.
 */
import { FORMATION_BASES } from '@/match-engine/formations/catalog';
import type { FormationSchemeId } from '@/match-engine/types';
import type { JogadaDoPlano, MatchPlanEvent } from '@/match/quickPlanTypes';
import { BOLA_PERTO, C, DT, L, PE_NA_BOLA, TELEPORTE_ANTIGO, esquema, lim, moverCorpo, semente, type Corpo, type Voo } from './fisica';
import { L as T } from '@/i18n/L';
import { ajustarPorConsequencia, ajustarPorEstilo, ajustarPorGrito, alvoNaForma, CLASSES_QUE_PRESSIONAM, formaDe, intencaoDoTime, profundidade, type Forma } from './forma';
import { encenarGol, encenarLance, entrarEmCampo, posicionarParaOLance } from './encenacao';
import { caudaDoGol, origemDoLance } from './compressao';
import { alvoDoPapel, distribuirPapeis, type Cena, type Papel } from './semBola';
import { aplicarPosse, decidirToque, xDaZona, type PosseDoPlano } from './jogoAmbiente';
import { tocarJogada } from './jogadaReal';
import { soltarBolaParada } from './bolaParada';
import type { EventoDeSom } from './som';
import type { SkillEmCampo } from './skills';
import type { Ficha, QuadroAoVivo } from './tipos';

export { DT } from './fisica';

/** FASE 6: a que distância da bola o 1º pressionador encosta (m; antes 1,6). */
/**
 * BATERIA DO CORPO · P12: CORTE_SAIDA=1 liga o corte de reinício na saída de bola depois do gol. DESLIGADO por padrão: tira
 * o deslize de 18 m de quem dá a saída, mas soma ~2 cortes por partida na régua da continuidade (reinicio_com_corte
 * 45,9 → 46,2%, meta < 20%). O conserto certo é ele ANDAR até o centro antes do apito.
 */
const CORTE_NA_SAIDA = typeof process !== 'undefined' && !!process.env?.CORTE_SAIDA;
const DISTANCIA_DO_BOTE_M = Number(typeof process !== 'undefined' && process.env?.BOTE_M) || 1.0;
/** Ciclo 2: o esforço de quem abre a linha de passe (0 = trote, 1 = teto). */
const RAIOS_DA_ABERTURA = (typeof process !== 'undefined' && process.env?.RAIOS_ABRE ? process.env.RAIOS_ABRE.split(",").map(Number) : [3, 6, 9]);
const ESFORCO_DA_ABERTURA = Number(typeof process !== 'undefined' && process.env?.ESF_ABRE) || 0.85;
/** A linha de 4 (zagueiros e laterais). */
/** FASE 5: quanto o de trás sem a bola pode sair da linha com a bola longe (m). */
const FOLGA_DA_LINHA_M = Number(typeof process !== 'undefined' && process.env?.FOLGA_LINHA) || 4; // 6 → 4 (régua N=10: linha 66→68%, item 5 8,1→8,4; 3 não melhora)
/** Ciclo 2: a que velocidade a linha de 4 recompõe junta (m/s). */
const VEL_DA_LINHA = Number(typeof process !== 'undefined' && process.env?.VEL_LINHA) || 3.5; // ciclo 2: medido 6,5 · 4,5 · 3,5 — 3,5 é a que junta mais
const LINHA_DE_4 = new Set(['zag1', 'zag2', 'le', 'ld']);
/** F7 ciclo 3: quanto o de trás pode se afastar da média dos outros da linha (m). */
const COESAO_M = Number(typeof process !== 'undefined' && process.env?.COESAO) || 2.5;
/**
 * GRAVIDADE NA BOLA (10/12, anotação do fundador: "a bola fica numa altura do campo… só não pode ficar voando sem
 * lógica"). A bola alta faz a PARÁBOLA da gravidade (h = h0 + (h1−h0)·t/T + g·t·(T−t)/2: o topo é g·T²/8 — passe mais
 * forte = voo mais curto = mais baixo; cruzamento longo sobe mais); a rasteira rola no chão; fora de voo e fora das mãos
 * a bola CAI e QUICA (restituição 0,5; dominada, 0,2). `SEM_GRAVIDADE=1` = o arco antigo (seno com a altura fixa).
 */
const G = 9.8;
const SEM_GRAVIDADE = !!globalThis.process?.env?.SEM_GRAVIDADE;
/**
 * IMPEDIMENTO (10/12, anotação do fundador: "o jogador isolado esperando a bola contra o goleiro"). Quem ataca sem a
 * bola não passa da LINHA DO IMPEDIMENTO — o penúltimo defensor (o goleiro conta), a bola, ou o meio-campo, o que for
 * mais à frente — até o passe sair: aí quem recebe arranca (o passe mira onde ele chega). Bola parada (escanteio,
 * lateral montado) não tem. `SEM_IMPEDIMENTO=1` = antes.
 */
const SEM_IMPEDIMENTO = !!globalThis.process?.env?.SEM_IMPEDIMENTO;
/** LATERAL (10/12): quanto atrás da linha lateral quem cobra fica (m). */
const FORA_DA_LINHA = 0.45;
type Ponto = { x: number; z: number };
/** FASE 2 (09/12): quanto o passe pode demorar a mais pra quem recebe chegar. 0,3 s foi medido e piorou a construção (10 partidas): fica 1 s. */
const FOLGA_DO_PASSE_S = Number(typeof process !== 'undefined' && process.env?.FOLGA_PASSE) || 1.0;
/** FASE 2 (09/12): de quanto em quanto tempo os papéis sem bola se redistribuem. 0,25 s foi medido e piorou reação e duelos: fica 0,5 s. */
const CICLO_DOS_PAPEIS_S = Number(typeof process !== 'undefined' && process.env?.CICLO_PAPEIS) || 0.5;

export interface QuadroDoPalco {
  /** CERIMÔNIA (Noite de Final): quem anda olha pra onde vai, parado olha pra bola. Sem isso, quem acelerava saindo do túnel virava pra bola escondida atrás e andava de costas. */
  cerimonia?: boolean;
  /** O chute em voo vai ENTRAR (o 3D não deixa o goleiro chegar nele: nem corpo no caminho, nem mão na bola). */
  chuteEntra?: { x: number; z: number } | null;
  /**
   * LEGACY 5 · F2: o chute em voo é uma DEFESA — onde e em que altura a bola chega no goleiro, e se é de mergulho (a
   * narração conta "voou"). O 3D escolhe o gesto por isto, não pela estimativa do começo do voo (que errava o lado).
   */
  defesa?: { x: number; z: number; h: number; voo: boolean; /** quanto falta (s) pra bola chegar nele */ falta: number } | null;
  jogadores: { f: Ficha; x: number; z: number; vx: number; vz: number; apagado: boolean }[];
  bola: { x: number; z: number; h: number };
  rastro: { x: number; z: number; h: number }[];
  dono: Ficha | null;
  camera: { x: number; z: number; zoom: number };
  /** Faixas de cinema (lance grande, jogada que termina em chute, gol). */
  cinema: boolean;
  /** Linha pontilhada: o passe que o portador está vendo. */
  passe: { x0: number; z0: number; x1: number; z1: number } | null;
  /** Arcos de giz (lançamento do regista/maestro), com idade em segundos. */
  arcos: { x0: number; z0: number; x1: number; z1: number; idade: number }[];
  /** INTELIGÊNCIA (16/12, corridas.ts): o giz das corridas sem bola — de quem corre até onde ele ataca; `isca` = arrasta. */
  corridas?: { x0: number; z0: number; x1: number; z1: number; idade: number; isca: boolean }[];
  /** Rastro pontilhado do matador atacando a área. */
  trilhaDoMatador: Ponto[];
  /** Fitas coladas no campo (DRIBLE, ROUBOU!, nomes na entrada…). */
  fitas: { x: number; z: number; texto: string; forte: boolean }[];
  /** Gol em festa: quem marcou (o palco 3D faz o autor/time comemorar e o rival lamentar). */
  festa?: { id: string; lado: 'home' | 'away' } | null;
  /** Quem tem a posse no campo (o lance em cena diz, mesmo com a bola no ar). */
  posse?: 'home' | 'away';
  /** O próximo chute (corpo.ts): quem vai bater e pra onde — o corpo dele vira pro alvo antes da bola sair. */
  mira?: { id: string; x: number; z: number } | null;
  /** Quem vai receber a bola que está no ar (e onde ela pousa). */
  recebe?: { id: string; x: number; z: number } | null;
  /** O último TOQUE na bola: quem bateu (o 3D anima ESTE, não quem estava com ela antes) — seq muda a cada toque. */
  toque?: { seq: number; id: string | null; x: number; z: number; /** Pra onde a bola vai (S2: o corpo vira com ela no quadro do toque). */ x1?: number; z1?: number; /** LEGACY 5 · F4: a força do toque (0–1, `forcaDoToque`) e se é finalização. */ forca?: number; chute?: boolean };
  /** Gestos do lance (Fase A do 3D): desarme, falta (quem derruba e quem cai), domínio. O 3D toca cada um uma vez (pelo `seq`). */
  gestos?: { seq: number; id: string; g: TipoDeGesto }[];
  /** O jeito do próximo toque de alguém: lateral (com a mão), cobrança (pênalti/falta direta), goleiro com a bola na mão. */
  jeitos?: { id: string; g: 'lateral' | 'cobranca' | 'mao'; ate: number }[];
  /** O CARTÃO mostrado agora (10/12): em quem, a cor e quando (t do jogo) — o 3D desenha sobre a cabeça dele. */
  cartao?: { id: string; cor: 'amarelo' | 'vermelho'; t: number } | null;
  /** Quem o MOTOR viu solto pra receber (o `e: 1` da posse), enquanto o passe não chega. Só leitura (leitura.ts). */
  soltos?: string[];
  /** Bola parada armada (o 3D põe a câmera atrás da bola na falta direta). */
  cobranca?: { tipo: 'falta' | 'escanteio' | 'penalti'; direta: boolean; x: number; z: number; lado: 'home' | 'away' } | null;
  /**
   * MATCH DIRECTOR 2.0 (28/11): os próximos toques na bola, pro 3D PREPARAR o gesto antes da bola sair (até 1,2 s à
   * frente). `em` no relógio do jogo (o mesmo de `t`); `certo` = a bola sai nessa hora (jogada gravada, com hora); sem
   * `certo`, sai quando o pé chegar — o 3D prepara e segura no contato até o `toque`. Só leitura: nada aqui muda o jogo.
   */
  agenda?: { id: string; em: number; g: 'passe' | 'chute' | 'cabeceio'; x: number; z: number; certo: boolean; /** LEGACY 5 · F3: a altura em que a bola chega nele (o cruzamento) */ h?: number; /** LEGACY 5 · F4: a força do toque (0–1) */ forca?: number }[];
  /** O relógio do jogo NESTE quadro (interpolado entre o passo anterior e o atual), na mesma conta de `agenda.em`. */
  t?: number;
}

/** Gesto de um jogador que o 3D toca (o 2D ignora). */
export type TipoDeGesto = 'desarme' | 'carrinho' | 'falta' | 'tombo' | 'dominio' | 'coxa' | 'peito'
  // LEGACY 5 · F1 (10/12): o bote em pé (a estocada no pé da bola) e o ombro a ombro (lado a lado na corrida).
  | 'boteEmPe' | 'ombro'
  // LEGACY 5 · F5: o tranco de quem perde a bola no contato (sem cair) e a roleta do drible com o marcador colado.
  | 'tranco' | 'roleta'
  // ANIMAÇÕES · onda 3 (10/12): o cartão — quem levou reclama, o companheiro se frustra (só comportamento, sem clipe de golpe).
  | 'cartao';

/** LEGACY 5 · F1: a distância em que há contato de corpo (a queda e a roubada só acontecem aqui). */
export const RAIO_DO_CONTATO = 1.2;
/** LEGACY 5 · F3: quanto o toque da fila espera com o pé na bola, com o 3D em cena (o preparo do passe é 0,22 s). */
export const PREPARO_DO_PE_S = 0.4;
const F3_PONTE = !globalThis.process?.env?.SEM_F3_PONTE;

/** Um quadro do filme do gol (pro replay). */
export interface QuadroDoFilme { t: number; pos: number[]; bola: { x: number; z: number; h: number } }

/** Identidade de um lance (minuto, tipo, autor, texto) — sobrevive a JSON. */
export const chaveDoLance = (l: MatchPlanEvent) => `${l.minute}|${l.kind}|${l.actor_id ?? ''}|${l.text ?? ''}`;

/** Número de verdade ou o padrão (NaN/undefined no fôlego congelava o campo inteiro). */
const num = (v: unknown, padrao: number) => (typeof v === 'number' && Number.isFinite(v) ? v : padrao);
/** Ficha com fôlego e velocidade sempre numéricos. */
const fichaSegura = (f: Ficha): Ficha => ({ ...f, fadiga: lim(num(f.fadiga, 0), 0, 100), velocidade: lim(num(f.velocidade, 65), 1, 100) });
/** Passo máximo de cada um (m/s): velocidade da ficha, menos o cansaço. */
/** smoothstep (0 abaixo de a, 1 acima de b). */
const suave = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const vmaxDe = (f: Ficha) => (5.4 + (f.velocidade / 100) * 3.4) * (1 - f.fadiga * 0.0025);
/**
 * O FIO DA BOLA (fundador 26/11: "a bola está num lado e de repente já está do outro"). A bola tem corpo:
 * no ar, no máximo BOLA_MAX m/s; quando alguém fica com ela longe do pé, ela ROLA até ele (BOLA_ROLA m/s) —
 * nunca aparece no lugar. E ninguém aparece no lugar: quem precisa chegar longe corre, até um sprint.
 */
// A BOLA NA VELOCIDADE DO FUTEBOL (Etapa 4, 06/12): o teto era 42 m/s (46 na ponte) — o passe médio no P95 saía a
// 41 m/s, mais rápido que um chute forte. Futebol: passe 12–24 m/s, lançamento até 28, chute até 35.
// O passo pode passar 5% do teto (a bola alcançando o voo): 26,5 × 1,05 ≈ 28 e 33 × 1,05 ≈ 35.
export const BOLA_MAX = 26.5;
export const BOLA_CHUTE = 33;
export { forcaDoToque, CHUTE_FORTE_2D } from './forca';
import { forcaDoToque } from './forca';
export const BOLA_ROLA = 24;
/** A ponte (o fio dos toques de antes do lance) corre um pouco mais que um passe, nunca como um chute. */
export const BOLA_PONTE = 26.5;
/** Sprint de gente (27/11: 11–12 m/s na bateria era corrida de desenho; o mais rápido do futebol passa pouco de 9,5). */
export const VMAX_SPRINT = 9.5;
/** A jogada do GOL tem hora (câmera e replay contam com ela): lá o sprint vai um pouco além (9,8; era 10,5). */
export const VMAX_SPRINT_GOL = 9.8;
/** Bola solta longe de quem vai ficar com ela: rola devagar (m/s) enquanto ele corre até ela. */
export const BOLA_SOLTA = 3;
export { BOLA_PERTO, PE_NA_BOLA } from './fisica';

/** ETAPA 6 — na jogada do gol, quanto a bola espera o pé de quem toca (s) e quanto o passe pode durar a mais pra quem recebe chegar. */
const ESPERA_DO_PE_NO_GOL_S = 1.6;
const FOLGA_DO_PASSE_NO_GOL_S = 1.2;
const PASSE_MAIS_LENTO_NO_GOL = 10;
const ESPERA_COM_RIVAL_NA_BOLA_S = 1.3;

export class Coreografo {
  corpos: Corpo[] = [];
  bola = { x: C / 2, z: L / 2, h: 0 };
  pbola = { x: C / 2, z: L / 2, h: 0 };
  dono: Corpo | null = null;
  voo: Voo | null = null;
  /** Régua do goleiro: true = como era antes (o goleiro ia pro ponto exato do gol). */
  semGoleiroBatido = false;
  /**
   * LEGACY 5 · F2 (10/12): a próxima defesa é de MERGULHO (a narração diz "voou"/"milagre") — a bola vai longe dele.
   * Sem isso a defesa é de PEGA: a bola vem no alcance e ele fica na linha dela (antes ele saía pra um ponto sorteado
   * a até 2,5 m e o 3D o fazia mergulhar numa bola que acabava na mão dele).
   */
  defesaDeVoo = false;
  /** Régua (F2): desligar a defesa na linha da bola (antes × depois). */
  semDefesaNaLinha = false;
  posse: 'home' | 'away' = 'home';
  /** Momento do plano (0–100, casa) — zona do jogo ambiente e pressão. */
  momento = 50;
  /** Estilo do dock da Rápida (casa) — a forma reage na hora. */
  estiloCasa: string | undefined;
  /** LEGACY (Fase 4b): grito valendo e ordens individuais da casa. */
  gritoCasa: string | undefined;
  /** Passos dados desde o apito — o relógio do filme (Fase 6). */
  passos = 0;
  /** Fase 10: skills com nome que acabaram de acontecer (o palco mostra no trilho). */
  skills: SkillEmCampo[] = [];
  private skillSeq = 0;
  ordens: Record<string, string> = {};
  rnd: () => number;
  t = 0;
  fila: Array<{ em: number; faz: () => void }> = [];
  envolvidos: Set<Corpo> | null = null;
  festa: Corpo | null = null;
  /** Pra onde cada um vai na comemoração, e a que passo (encenacao.ts). As limpezas do lance não mexem aqui. */
  readonly festaAlvos = new Map<Corpo, { x: number; z: number; v: number }>();
  cinemaAte = -1;
  lento: { desde: number; ate: number; fator: number } | null = null;
  congelarPedido = false;
  passesAgendados: { em: number; de: Corpo; x: number; z: number }[] = [];
  /** Cobrança de falta esperando todos no lugar (encenacao.quandoPronta): o toque seguinte espera ela sair. */
  cobrancaPendente = false;
  /** A posse que chegou durante a falta armada e espera a cobrança (jogadaReal.ts). */
  jogadaPendente: unknown = null;
  /** Os toques da posse do minuto já agendados (só pro corpo de quem toca virar antes — corpo.ts). */
  /** `g`: que toque é (o 3D prepara o gesto certo — Match Director 2.0); sem `g`, passe. */
  mirasAgendadas: { em: number; de: Corpo | null; para: Corpo | null; x: number; z: number; g?: 'passe' | 'chute' | 'cabeceio' }[] = [];
  arcos: { x0: number; z0: number; x1: number; z1: number; em: number }[] = [];
  /** INTELIGÊNCIA (16/12, corridas.ts): as corridas sem bola em curso (o giz) e quem o motor mandou correr nesta jogada. */
  corridasVistas: { de: Corpo; x1: number; z1: number; em: number; isca: boolean }[] = [];
  readonly corredores = new Map<string, string>();
  /** INTELIGÊNCIA fase 1 (16/12): a sobra do chute do lance em cena (encenacao.chutar) e quando a bola espirrou nele. */
  sobraDoLance: { tipo: 'rebote' | 'trave' | 'bloqueio'; ataque: 0 | 1; com?: string } | null = null;
  sobraNoLanceEm = -99;
  /** Sons/vibrações pendentes — o palco consome a cada quadro. */
  sons: EventoDeSom[] = [];
  fitas: { x: number; z: number; texto: string; ate: number; forte: boolean; de?: Corpo }[] = [];
  /** Gravação do gol (replay). */
  gravando = false;
  /** O lance em cena termina em GOL (3D já em cena, sem gravar): também tem hora — nada de esperas a mais. */
  lanceDeGol = false;
  /** A jogada tem hora marcada (o gol: câmera, replay)? Então não ganha as esperas de quem chega atrasado. */
  comHora(): boolean { return this.gravando || this.lanceDeGol; }
  /**
   * O palco 3D está em cena (Match Director 2.0): o toque fora da hora espera um décimo na fila pra o corpo preparar o
   * gesto. Só tempo de desenho — quem toca, pra onde e o placar não mudam; sem 3D (ou no teste da câmera), false.
   */
  preparoDoCorpo = false;
  /** Até quando a entrada em campo manda (lances esperam). */
  entradaAte = -1;
  /** Posição de saída de cada um (o seu campo, na formação) — a foto antes do apito. */
  saida = new Map<Corpo, { x: number; z: number }>();
  /** Fase 12: a posse do minuto, do plano (o jogo entre os lances joga ela). */
  posseDoPlano: PosseDoPlano | null = null;
  /** Quem o plano diz que carregou a bola neste minuto (ainda não recebeu). */
  carregadorDoMinuto: string | null = null;
  /** Lateral / tiro de meta / impedimento em curso: ninguém toca até o reinício. */
  reinicioAte = -1;
  /** Até quando um LANCE do plano está em cena: a posse do minuto não atropela a jogada (escanteio montado, cruzamento no ar). */
  encenandoAte = -1;
  private posseMinuto = -1;
  /** O lance que vem já posicionado (o quadro dele chega mais de uma vez: no minuto antes, na chamada, no decisivo). */
  private ultimoAVista: string | null = null;
  private ultimoCedo: string | null = null;
  /**
   * ETAPA 3.2 NO 2D (06/12) — O LANCE NASCE DA BOLA. Onde o lance do minuto seguinte começa (o 1º ponto do que ele
   * mostra: a ponte, senão o `inicio`). A última ação da posse de agora leva a bola até lá — no plano é o mesmo ponto
   * (a posse anterior acaba onde o lance começa); no 2D o passe ia ao pé de quem recebe, a 20–30 m dali.
   */
  lanceQueVem: { x: number; z: number; chave: string } | null = null;
  /** Motor de Posses, Fase 2: o plano traz a posse de cada minuto — o campo não inventa jogo. */
  temJogadas = false;
  /** A jogada em curso (cada nova invalida os passos pendentes da anterior). */
  jogadaSeq = 0;
  /** Quem a jogada pôs correndo pra um ponto (solto quando a próxima chega). */
  jogadaAlvos = new Set<Corpo>();
  /** Quando chegou a última jogada e quanto dura um minuto na tela (orçamento da compressão). */
  jogadaChegouEm = -1;
  minutoNaTela = -1;
  /** O fator de ritmo da jogada em curso (ritmo.ts): o minuto dela dura base × fator. */
  fatorDaJogada = 1;
  /** A fração do minuto que a posse em curso tem na tela (Etapa 3: várias posses no minuto). */
  fracaoDaJogada = 1;
  jogadaAte = -1;
  /** Bola parada: quem está posicionado (escanteio, barreira, pênalti) — o fim da jogada solta. */
  posicionados = new Set<Corpo>();
  /**
   * ETAPA 5 — O DIRETOR: o minuto está sob o cartão da ponte (nada toca), o último minuto em que a imagem voltou (o corte
   * da entrada) e o orçamento explícito de cada posse do pré-roll (s de tela: ela toca inteira).
   */
  naPonte = false;
  entradaFeita = -1;
  orcamentoDe = new WeakMap<JogadaDoPlano, number>();
  /** A última ação da posse em curso já saiu do pé? (o relógio do pré-roll espera ela e o voo dela — `posseNoAr`) */
  ultimaAcaoFeita = true;
  /** A posse do pré-roll ainda não chegou ao fim na tela: a última ação não saiu, ou a bola ainda voa / espera o pé. */
  /** Estudo da cronologia · C3 (15/12): um lance ainda está em cena (a jogada encenada, o chute, o rebote) — o relógio
   *  não vira o minuto no meio dele. */
  get lanceEmCena(): boolean { return !this.festa && Number.isFinite(this.encenandoAte) && this.t < this.encenandoAte - 0.8; }
  get posseNoAr(): boolean { return !this.festa && (!this.ultimaAcaoFeita || !!this.voo || !!this.vooEspera || this.jogadaAte > this.t + 0.05); }
  /** Pré-apito: todos já na posição de saída; o apito sai no fim da contagem (3, 2, 1). */
  preApito: { limite: number } | null = null;
  private apitoPendente = false;
  filme: QuadroDoFilme[] = [];
  /** Fase 3 (26/11): o que aconteceu muda o que se vê (gol sofrido, cartão, expulsão, cansaço). Desligável só pra régua. */
  consequencias = true;
  /** Expulsos: saem de campo e ninguém mais conta com eles. */
  readonly expulsos = new Set<Corpo>();
  /** Onde o expulso jogava (a âncora dele) — alguém do time passa a cobrir. */
  readonly lugarDoExpulso = new Map<Corpo, Ponto>();
  /** Quem recuou pra cobrir um expulso. */
  private readonly cobrindo = new Set<Corpo>();
  /** Pendurados: marcam um passo mais longe e não dão o bote (o cartão mudou o jeito de defender). */
  readonly amarelados = new Set<Corpo>();
  /** O placar e o minuto que a Rápida está mostrando (a forma reage ao jogo). */
  private placar = { home: 0, away: 0 };
  private minutoAtual = 0;
  /** Quem acabou de sofrer o gol sobe e aperta até este minuto. */
  private reacao: { lado: 'home' | 'away'; ate: number } | null = null;
  golGravado: { cadeia: import('@/match/quickPlanTypes').CadeiaDeLance; autorId?: string } | null = null;

  private esquemas: Record<'home' | 'away', FormationSchemeId>;
  private centroProf: Record<'home' | 'away', number> = { home: 0.45, away: 0.45 };
  private forma: Record<'home' | 'away', Forma> = { home: formaDe('bloco_medio', '4-3-3'), away: formaDe('bloco_medio', '4-3-3') };
  private possePrev: 'home' | 'away' = 'home';
  private transicaoAte = -1;
  pressionando = new Set<Corpo>();
  /** B7 (08/12): o 2º e o 3º da pressão não correm na bola — cada um fecha a linha de passe de um receptor. */
  private fechando = new Map<Corpo, Corpo>();
  /**
   * LEGACY BETA · FASE 2 (09/12) — ANTECIPAÇÃO: o campo já sabe pra onde vai o próximo passe (o voo no ar ou o passe
   * agendado nos próximos 0,6 s). O rival mais perto do ponto sai pra ele ANTES — no lado do próprio gol, pronto pro
   * bote na recepção. Antes ninguém mexia até a bola chegar (o atraso que o fundador viu: "a reação mata a beleza").
   */
  antecipa = new Map<Corpo, Ponto>();
  /** FASE 4 (09/12): os subtipos de passe encenados no campo (a régua conta a construção que dá pra LER). */
  readonly subtiposVistos = new Map<string, number>();
  /** FASE 3: até quando a bola fica na altura da cabeça, esperando o cabeceio. */
  naCabecaAte = -1;
  /** Régua: sem a antecipação (como antes de 09/12). */
  semAntecipacao = typeof process !== 'undefined' && !!process.env?.SEM_ANTECIPACAO;
  private ultimaPosse: string | null = null;
  private posseTrocouEm = -99;
  /** Fora do lance: quem pode ficar a menos de 8 m da bola (os mais perto de cada time). Vazio = sem limite. */
  private naBola = new Set<Corpo>();
  /** O jogo sem a bola (semBola.ts): o papel de quem está perto da jogada, redistribuído a cada meio segundo. */
  papeis = new Map<Corpo, Papel>();
  /** A fase que o MOTOR deu à posse em curso (Etapa 2, `jogadas[].fase`): quem ataca, a fase dele e a postura de quem defende. */
  faseDoPlano: { ataca: 'home' | 'away'; comBola: string; semBola: string; desde: number } | null = null;
  /** Régua: sem ler a fase do plano (o 2D infere sozinho, como antes de 06/12). */
  semFase = typeof process !== 'undefined' && !!process.env?.SEM_FASE;
  /** Quando cada corpo trocou de papel pela última vez (a trava de compromisso). */
  private papelDesde = new Map<Corpo, number>();
  private papeisEm = -1;
  /** Decisão com espaço: o que o motor viu em quem vai receber (1 solto, −1 marcado) e até quando vale. */
  private readonly colados = new Map<Corpo, Corpo>();
  readonly espacoDoPlano = new Map<Corpo, { e: 1 | -1; ate: number }>();
  private papeisDe: Corpo | null = null;
  /** O último a ter a bola: enquanto ela voa, os papéis continuam valendo em relação a ele. */
  private referencia: Corpo | null = null;
  alturaDaLinha: Record<'home' | 'away', number> = { home: 25, away: C - 25 };
  proxToque = 2;
  /** Quem deu o último passe (o jogo ambiente não devolve pra ele — sem pingue-pongue). */
  ultimoPassador: Corpo | null = null;
  /** Desde quando há bola parada montada (válvula: ninguém fica posicionado pra sempre). */
  private posicionadosDesde = -1;
  private ultimoLance: MatchPlanEvent | null = null;
  private ultimoGol: string | null = null;
  private rastro: { x: number; z: number; h: number }[] = [];
  private trilha: Ponto[] = [];
  private camera = { x: C / 2, z: L / 2, zoom: 1 };

  constructor(fichas: Ficha[], formacaoCasa: string, formacaoFora: string, seed: string, comEntrada = false) {
    this.rnd = semente(seed || 'olefoot');
    this.esquemas = { home: esquema(formacaoCasa), away: esquema(formacaoFora) };
    const bases = { home: FORMATION_BASES[this.esquemas.home], away: FORMATION_BASES[this.esquemas.away] };
    for (const f0 of fichas) {
      const f = fichaSegura(f0);
      const b = bases[f.lado][f.slot] ?? bases[f.lado].mc1!;
      const nx = f.lado === 'home' ? b.nx : 1 - b.nx;
      const nz = f.lado === 'home' ? b.nz : 1 - b.nz;
      // Antes do apito, cada time no seu campo.
      const ax = f.lado === 'home' ? Math.min(nx * C * 0.92, C / 2 - 2) : Math.max(nx * C * 0.92 + C * 0.08, C / 2 + 2);
      const ancora = { x: nx * C, z: nz * L };
      const vmax = vmaxDe(f);
      const corpo: Corpo = { f, x: ax, z: ancora.z, vx: 0, vz: 0, px: ax, pz: ancora.z, ancora, alvo: null, vmax };
      this.corpos.push(corpo);
      this.saida.set(corpo, { x: ax, z: ancora.z });
    }
    this.dono = this.achar('home', 'mc1') ?? this.corpos.find((c) => c.f.lado === 'home') ?? null;
    for (const lado of ['home', 'away'] as const) {
      const linha = this.corpos.filter((c) => c.f.lado === lado && c.f.slot !== 'gol');
      if (linha.length) this.centroProf[lado] = linha.reduce((s, c) => s + profundidade(lado, c.ancora.x), 0) / linha.length;
    }
    // Com entrada: o jogo só começa no APITO (entradaAte = ∞ até lá — ver apitar()).
    if (comEntrada) { entrarEmCampo(this); this.entradaAte = Infinity; }
  }

  /** Recebe o que a Partida Rápida está mostrando agora. */
  receber(q: QuadroAoVivo): void {
    this.momento = q.momento;
    this.placar = { home: q.placarCasa ?? 0, away: q.placarFora ?? 0 };
    this.minutoAtual = q.minuto;
    this.estiloCasa = q.estilo;
    this.ouvirComandos(q);
    // CICLO 2 (09/12): o lance que só existe por causa do comando leva o selo no autor (item 8 da régua do legacy).
    if (q.efeito && q.efeito.chave !== this.ultimoEfeito) {
      this.ultimoEfeito = q.efeito.chave;
      const autor = q.efeito.autorId ? this.corpos.find((c) => c.f.id === q.efeito!.autorId) : undefined;
      this.efeitosMostrados++;
      this.fita(T(`EFEITO DO SEU COMANDO · ${q.efeito.rotulo}`, `YOUR CALL DID THIS · ${q.efeito.rotulo}`), autor?.x ?? C / 2, autor?.z ?? L / 2, 2.8, true, autor);
    }
    // F7 inovar 6: a volta de quem errou no gol sofrido leva a fita da redenção (mesmo lugar do selo do comando)
    if (q.redencao && q.redencao.chave !== this.ultimaRedencao) {
      this.ultimaRedencao = q.redencao.chave;
      const autor = this.corpos.find((c) => c.f.id === q.redencao!.autorId);
      this.fita(T(`REDENÇÃO · ${q.redencao.nome}`, `REDEMPTION · ${q.redencao.nome}`), autor?.x ?? C / 2, autor?.z ?? L / 2, 2.8, true, autor);
    }
    if (q.folego) this.aplicarFolego(q.folego);
    if (this.t < this.entradaAte) return; // a entrada em campo termina primeiro
    // (o lance do minuto SEGUINTE: guardado antes da jogada deste quadro, que já toca sabendo dele)
    const avc = q.aVista;
    const preRoll = q.diretor?.tipo === 'preRoll' && !q.diretor.construcao;
    if (avc && (avc.cedo || preRoll) && avc.chave !== this.lanceQueVem?.chave) { const p0 = origemDoLance(avc.cadeia); this.lanceQueVem = { x: p0.x, z: p0.z, chave: avc.chave }; }
    // 27/11: a SAÍDA DO 2º TEMPO — volta do intervalo (corte de TV) com a bola no centro e quem sai jogando nela.
    if (q.minuto >= 46 && !this.segundoTempo && !q.gol) { this.segundoTempo = true; this.saidaDoSegundoTempo(); }
    // Gol em cena: o quadro não encena mais nada (repetido ou não) — senão
    // o mesmo quadro entregue duas vezes encenaria o lance na 2ª (e o filme diverge).
    if (q.gol) {
      if (q.gol.chave !== this.ultimoGol) {
        this.ultimoGol = q.gol.chave;
        // Quem sofreu reage: linha lá em cima e pressão nos minutos seguintes (Fase 3).
        if (this.consequencias) this.reacao = { lado: q.gol.lado === 'home' ? 'away' : 'home', ate: q.minuto + 5 };
        encenarGol(this, q.gol.lado, q.gol.actorId, q.gol.cadeia, q.gol.xg ?? 0.4);
      }
      return;
    }
    if (!q.gol && this.festa) this.recomecar(!!q.diretor);
    // A SAÍDA DO 2º TEMPO APARECE (bateria 27/11: o lance do 46' começava em menos de 1 s, já num drible perto da
    // área): o 1º lance/posse do 2º tempo espera a bola sair do centro. O quadro mais novo que chegar na espera é o
    // que vale quando ela acaba.
    if (this.t < this.saidaAte && (q.lance || q.jogada)) {
      const vazio = !this.quadroNaSaida;
      this.quadroNaSaida = q;
      if (vazio) this.depois(this.saidaAte - this.t + 0.05, () => { const p = this.quadroNaSaida; this.quadroNaSaida = null; if (p) this.receber(p); });
      return;
    }
    this.quadroNaSaida = null;
    // ETAPA 5 — O DIRETOR. Sob o cartão da ponte o campo não toca posse. A imagem que volta da ponte entra pela vinheta
    // e o campo CORTA pra onde a bola está (a vinheta cobre: nunca um corte seco).
    const dir = q.diretor;
    this.naPonte = dir?.tipo === 'ponte';
    if (dir?.entrada && q.minuto !== this.entradaFeita && !q.lance) {
      this.entradaFeita = q.minuto;
      this.entrarNaPosse(dir.inicio ?? null, q.jogadasDoMinuto?.[0] ?? q.jogada ?? null);
    }
    if (this.naPonte && !q.lance) { this.posseMinuto = q.minuto; return; }
    // Pela CHAVE, não pela referência: o filme (Fase 6) relê os quadros do disco
    // e cada um traz um objeto novo — o mesmo lance não pode ser encenado de novo.
    if (q.lance && chaveDoLance(q.lance) !== (this.ultimoLance && chaveDoLance(this.ultimoLance))) {
      this.ultimoLance = q.lance;
      this.lanceQueVem = null;
      encenarLance(this, q.lance);
      // A posse deste minuto JÁ foi encenada pelo lance: a jogada dele não toca de novo. Lance SEM jogada contada
      // (o vermelho, o lance de plano antigo) não encena a posse — ela toca (26/11: a bola ficava 80 m pra trás).
      if (q.jogada && q.lance.cadeia?.acoes.length) this.posseMinuto = q.minuto;
      else if (q.jogada && q.minuto !== this.posseMinuto) {
        this.temJogadas = true;
        this.posseMinuto = q.minuto;
        if (q.posse) { this.posseDoPlano = q.posse; this.carregadorDoMinuto = null; }
        this.tocarDoMinuto(q);
      }
    } else if (!q.lance) {
      this.ultimoLance = null;
      if (this.fila.length === 0) this.envolvidos = null;
      // Motor de Posses, Fase 2: a POSSE DE VERDADE do minuto, toque a toque.
      if (q.jogada) {
        this.temJogadas = true;
        if (q.minuto !== this.posseMinuto) {
          this.posseMinuto = q.minuto;
          if (q.posse) { this.posseDoPlano = q.posse; this.carregadorDoMinuto = null; }
          this.tocarDoMinuto(q);
        }
      } else if (q.posse) {
        // Fase 12 (plano antigo): a posse vem do fluxo e o jogo entre os lances é ambiente.
        if (q.minuto !== this.posseMinuto) { this.posseMinuto = q.minuto; aplicarPosse(this, q.posse); }
      } else if (q.momento >= 54) this.posse = 'home';
      else if (q.momento <= 46) this.posse = 'away';
      // MATCH DIRECTOR 2.0 (28/11) — O LANCE QUE VEM. A geometria do plano e a forma do time no 2D não batem: quem vai
      // agir no gol estava a 20–70 m do ponto dele, e a bola saía sem ninguém nela (o chute fantasma longo). Quem vai
      // agir no lance e não joga a posse de agora já vai se aproximando: no minuto ANTES (`cedo`) e na chamada/no
      // decisivo do minuto do lance. A posse do minuto toca inteira (tocar só o pedaço de antes do lance deixava a bola
      // noutro lugar — a régua mediu pior). Só desenho: o desfecho chega no `lance`/`gol`.
      const av = q.aVista;
      const cedo = !!av?.cedo || preRoll;
      if (av && (cedo ? av.chave !== this.ultimoCedo : av.chave !== this.ultimoAVista)) {
        if (cedo) this.ultimoCedo = av.chave; else this.ultimoAVista = av.chave;
        const poupar = new Set<string>();
        for (const a of q.jogada?.acoes ?? []) { if (a.de) poupar.add(a.de); if (a.para) poupar.add(a.para); }
        const minuto = this.minutoNaTela > 0 ? this.minutoNaTela * this.fatorDaJogada : 2;
        posicionarParaOLance(this, av.gol ? caudaDoGol(av.cadeia) : av.cadeia, av.lado, av.gol, { autorId: av.autorId, prazo: cedo ? minuto + 1.4 : 1.4, poupar, segurar: !cedo });
      }
    }
  }

  /**
   * Substituição (Fase 4c): quem entra assume o slot de quem sai e chega
   * correndo da linha lateral, perto do banco. Devolve a ficha nova (o palco
   * troca o desenho) ou null se quem sai não está em campo.
   */
  trocar(saiId: string, entra: Ficha): Ficha | null {
    const c = this.corpos.find((k) => k.f.id === saiId);
    if (!c) return null;
    const nova: Ficha = fichaSegura({ ...entra, lado: c.f.lado, slot: c.f.slot });
    c.f = nova;
    // Quem sai estava posicionado numa bola parada (cobrador, barreira, área)?
    // Então quem entra ASSUME o lugar dele — senão a cobrança fica sem cobrador
    // (o reserva entrando pela lateral a 50 m da bandeirinha; achado do estresse).
    if (!this.posicionados.has(c)) {
      c.x = c.px = C / 2 - 4;
      c.z = c.pz = L + 0.5;
      c.vx = c.vz = 0;
      c.alvo = null;
    }
    c.vmax = vmaxDe(nova);
    if (this.dono === c) this.dono = this.maisPerto(c.f.lado, this.bola.x, this.bola.z, false);
    this.fita(T(`ENTRA ${nova.nome}`, `ON ${nova.nome}`), c.x, c.z, 2.4, true, c);
    return nova;
  }

  /** Grito novo → fita no meio do time; ordem nova → fita presa no jogador. */
  private ouvirComandos(q: QuadroAoVivo): void {
    const grito = q.grito?.tipo;
    if (grito && grito !== this.gritoCasa) {
      const casa = this.corpos.filter((c) => c.f.lado === 'home');
      const cx = casa.reduce((s, c) => s + c.x, 0) / Math.max(1, casa.length);
      const texto = { incentivar: T('VAMO!', 'COME ON!'), cobrar: T('APERTA!', 'PRESS!'), acalmar: T('CALMA!', 'EASY!') }[grito] ?? '';
      if (texto) this.fita(texto, cx, L / 2, 2.2, true);
    }
    this.gritoCasa = grito;
    for (const [id, ordem] of Object.entries(q.ordens ?? {})) {
      if (this.ordens[id] === ordem) continue;
      const c = this.corpos.find((k) => k.f.id === id);
      const texto = { segurar: T('SEGURA', 'HOLD'), atacar_espaco: T('ESPAÇO', 'SPACE'), marcar: T('MARCA', 'MARK') }[ordem] ?? '';
      if (c && texto) this.fita(texto, c.x, c.z, 1.8, false, c);
    }
    this.ordens = { ...(q.ordens ?? {}) };
  }

  /**
   * O apito inicial: todos na posição de saída (ou estourou o limite). A bola
   * no centro com o atacante da casa, e a partida começa (o palco avisa a Rápida).
   */
  apitar(): void {
    this.preApito = null;
    for (const c of this.corpos) c.alvo = null;
    this.bola = { x: C / 2, z: L / 2, h: 0 };
    this.dono = this.achar('home', 'ata') ?? this.achar('home', 'mc1');
    this.sons.push('apito');
    this.entradaAte = this.t;
    this.apitoPendente = true;
  }

  /** Contagem antes do apito (3, 2, 1) — null quando a bola já rola. */
  contagem(): number | null {
    return this.preApito ? Math.max(1, Math.ceil(this.preApito.limite - this.t - 1e-6)) : null;
  }

  /** O apito inicial acabou de soar (uma vez). */
  consumirApito(): boolean {
    const a = this.apitoPendente;
    this.apitoPendente = false;
    return a;
  }

  passo(): void {
    this.passos++;
    // Todos já estão na posição: o apito sai quando a contagem (3, 2, 1) acaba.
    if (this.preApito && this.t >= this.preApito.limite) this.apitar();
    this.t += DT;
    while (this.fila.length && this.fila[0]!.em <= this.t) this.fila.shift()!.faz();
    for (const c of this.corpos) { c.ppx = c.px; c.ppz = c.pz; c.px = c.x; c.pz = c.z; }
    this.pbola = { ...this.bola };
    // Antes do apito a bola não rola (entradaAte = ∞ durante a entrada).
    // Bola parada montada (pênalti esperando o batedor): ninguém toca na bola.
    if (!this.voo && !this.festa && this.fila.length === 0 && this.t >= this.proxToque && this.t >= this.entradaAte && this.posicionados.size === 0 && this.t >= this.reinicioAte) this.toqueAmbiente();
    this.lerOJogo();
    this.buscarBolaSolta();
    // LEGACY BETA · CICLO 2 (09/12): a bola trocou de dono → quem PERDEU larga a ordem velha da jogada (o zagueiro que
    // abria pro goleiro sair jogando seguia correndo pra lá com o rival atacando; régua: linha "aberta recompondo").
    if (this.posse !== this.posseDasOrdens) {
      const perdeu = this.posseDasOrdens;
      this.posseDasOrdens = this.posse;
      if (perdeu && !this.semRecomporJunto && !this.posicionados.size && !this.cobranca && !this.festa) {
        for (const c of this.corpos) if (c.f.lado === perdeu && c.alvo && !this.envolvidos?.has(c) && c !== this.dono) c.alvo = null;
      }
    }
    const linhaImp = this.linhaDoImpedimento();
    for (const c of this.corpos) {
      // LEGACY BETA · FASE 5 (09/12): quem a jogada mandou pra um lugar (o lateral que subiu, o zagueiro na área) e já
      // chegou, com a bola a mais de 25 m e fora de lance/bola parada, VOLTA a jogar sem a bola — antes ficava parado
      // lá até o próximo corte (régua: todos os "perdidos" que sobravam eram esses, a 50–80 m da função).
      if (c.alvo && !this.semLinhaJunta && !this.envolvidos?.has(c) && !this.posicionados.size && !this.cobranca && c !== this.dono
        && Math.hypot(c.x - c.alvo.x, c.z - c.alvo.z) < 1.5 && Math.hypot(c.x - this.bola.x, c.z - this.bola.z) > 25) c.alvo = null;
      let alvo = this.alvoDaForma(c);
      // LEGACY 5 · F1 (10/12): com a bola nas MÃOS do goleiro ninguém o pressiona — o atacante que encostava ficava
      // parado a 2 m dele (a régua contava 2/3 das "travas" aqui). Quem vier fica a 7 m, como no futebol.
      const gk = this.dono && this.dono.f.slot === 'gol' && !this.voo ? this.dono : null;
      if (gk && c.f.lado !== gk.f.lado && !this.festa) {
        const k = Math.hypot(alvo.x - gk.x, alvo.z - gk.z);
        if (k < 7) {
          const ux = k > 0.01 ? (alvo.x - gk.x) / k : (gk.f.lado === 'home' ? 1 : -1), uz = k > 0.01 ? (alvo.z - gk.z) / k : 0;
          alvo = { x: lim(gk.x + ux * 7, 1, C - 1), z: lim(gk.z + uz * 7, 1, L - 1) };
        }
      }
      // LEGACY 5 · F1: o dono que ESPERA (a jogada o pôs no lugar e o toque ainda não saiu) com um rival encostado não
      // fica estátua — PROTEGE: dá as costas pro rival e anda meio passo pra longe dele, devagar (a "trava" do fundador).
      if (c === this.dono && !this.voo && !this.festa && !this.cobranca && c.f.slot !== 'gol' && Math.hypot(alvo.x - c.x, alvo.z - c.z) < 0.8) {
        let r: Corpo | null = null, rd = 2.6;
        for (const o of this.corpos) {
          if (o.f.lado === c.f.lado || this.expulsos.has(o)) continue;
          const d = Math.hypot(o.x - c.x, o.z - c.z);
          if (d < rd) { rd = d; r = o; }
        }
        if (r) {
          const ux = (c.x - r.x) / (rd || 1), uz = (c.z - r.z) / (rd || 1);
          alvo = { x: lim(c.x + ux * 1.4, 2, C - 2), z: lim(c.z + uz * 1.4, 2, L - 2) };
          c.vmax = Math.min(c.vmax, 2.2);
        }
      }
      // Cansaço (Fase 3): quem está no vermelho, longe da bola e sem nada pra fazer, ANDA — economiza.
      const vm = c.vmax;
      if (this.consequencias && c.f.fadiga >= 70 && !c.alvo && c !== this.dono && !this.expulsos.has(c) && c.f.slot !== 'gol'
        && Math.hypot(c.x - this.bola.x, c.z - this.bola.z) > 28) {
        // FASE 5 (09/12): cansado anda — mas fora do lugar (> 10 m) TROTA de volta (andando a 2,2 m/s, ficava "perdido"
        // 15 s depois de cada perda; régua: 1/3 dos perdidos eram cansados parados longe da função).
        const longe = !this.semLinhaJunta && Math.hypot(alvo.x - c.x, alvo.z - c.z) > 10;
        c.vmax = Math.min(vm, longe ? 4.0 : 2.2);
      }
      // ESFORÇO PELA URGÊNCIA (06/12, bateria de 50 partidas: quem estava sem a bola andava a 5 m/s de média — o time
      // inteiro correndo sem parar). Sem tarefa da jogada, o jogador corre no que o lance pede: perto da bola, na
      // ruptura/ultrapassagem, voltando atrás da linha da bola na perda, ou muito fora do lugar; longe, TROTA pra forma.
      if (!this.semEsforco && !c.alvo && c !== this.dono && c !== this.buscador && !this.pressionando.has(c) && !this.antecipa.has(c) && !this.expulsos.has(c)
        && c.f.slot !== 'gol' && !this.festa && !this.envolvidos?.has(c)) c.vmax = Math.min(c.vmax, this.tetoDoEsforco(c, alvo));
      // Pendurado perto de um atacante (sem a jogada mandar nele): freia, não entra no duelo.
      if (this.amarelados.has(c) && !c.alvo && this.posse !== c.f.lado && this.cobranca?.tipo !== 'falta'
        && this.corpos.some((o) => o.f.lado !== c.f.lado && !this.expulsos.has(o) && Math.hypot(o.x - c.x, o.z - c.z) < 5)) c.vmax = Math.min(c.vmax, 3);
      // LATERAL (10/12): com a bola nas mãos, quem cobra fica PLANTADO atrás da linha até soltar (só vira pro campo).
      // (impedimento: o alvo de quem ataca sem a bola fica meio metro aquém da linha)
      if (linhaImp !== null && c.f.lado === this.posse && c !== this.dono && c.f.slot !== 'gol' && !this.expulsos.has(c) && !(this.voo && this.voo.para === c)) {
        const dir = c.f.lado === 'home' ? 1 : -1;
        if (alvo.x * dir > linhaImp * dir - 0.5) alvo = { x: linhaImp - dir * 0.6, z: alvo.z };
      }
      const il = this.indoProLateral;
      if (il && il.c === c && this.t < il.ate && (this.dono === c || !this.voo)) { alvo = il.p; c.vmax = Math.max(c.vmax, vmaxDe(c.f)); }
      // (com a bola e atrás da linha lateral só se está cobrando: a bola fica nas mãos até ele soltar)
      if (c === this.dono && !this.voo && (c.z < -0.1 || c.z > L + 0.1) && c.f.slot !== 'gol') {
        const j0 = this.jeitos.get(c);
        if (!j0 || j0.g !== 'lateral' || j0.ate < this.t + 0.2) this.jeito(c, 'lateral', 0.3);
      }
      const jl = c === this.dono && !this.voo ? this.jeitos.get(c) : undefined;
      if (jl && jl.g === 'lateral' && jl.ate > this.t && (c.z < 0.2 || c.z > L - 0.2)) { c.vx = c.vz = 0; c.vmax = vm; continue; }
      // NINGUÉM SAI DO CAMPO COM A BOLA (10/12, anotação do fundador): quem conduz mira sempre dentro das linhas — a bola
      // no pé vai 0,8 m à frente dele, então o alvo fica a 1,2 m da linha.
      if (c === this.dono && !this.voo && !this.festa && !(il && il.c === c && this.t < il.ate)) alvo = { x: lim(alvo.x, 1.2, C - 1.2), z: lim(alvo.z, 1.2, L - 1.2) };
      moverCorpo(c, alvo, this.corpos);
      c.vmax = vm;
    }
    this.separar();
    this.moverBola();
    this.moverCamera();
    this.registrarAssinaturas();
    this.sanear();
    if (this.gravando) this.filme.push({ t: this.t, pos: this.corpos.flatMap((c) => [c.x, c.z]), bola: { ...this.bola } });
  }

  /** Uma skill com nome aconteceu (só registro — não mexe no jogo). */
  registrarSkill(codigo: string, nota: number, de: Corpo): void {
    this.skills.push({ codigo, nota, jogador: de.f.nome, lado: de.f.lado, id: ++this.skillSeq });
  }

  consumirSkills(): SkillEmCampo[] {
    const s = this.skills;
    this.skills = [];
    return s;
  }

  /** Sons e vibrações desde o último quadro. */
  consumirSons(): EventoDeSom[] {
    const s = this.sons;
    this.sons = [];
    return s;
  }

  /** Cola uma fita no campo por `seg` segundos (presa ao jogador, se houver). */
  fita(texto: string, x: number, z: number, seg = 1.4, forte = false, de?: Corpo): void {
    this.fitas.push({ texto, x, z, ate: this.t + seg, forte, de });
  }

  /** Câmera lenta (0,32–1): o palco multiplica o tempo real por isto. */
  escalaDoTempo(): number {
    return this.lento && this.t < this.lento.ate ? this.lento.fator : 1;
  }

  /** O gol acabou de entrar: o palco congela a imagem (uma vez por gol). */
  consumirCongelamento(): boolean {
    const p = this.congelarPedido;
    this.congelarPedido = false;
    return p;
  }

  quadro(alpha: number): QuadroDoPalco {
    const a = lim(alpha, 0, 1);
    const prox = this.dono ? this.passesAgendados.find((p) => p.de === this.dono && p.em > this.t - 0.05) : undefined;
    if (this.mirasAgendadas.length > 40) this.mirasAgendadas = this.mirasAgendadas.filter((p) => p.em > this.t - 0.5);
    return {
      jogadores: this.corpos.map((c) => ({
        f: c.f,
        ...this.entreOsPassos(c, a),
        vx: c.vx,
        vz: c.vz,
        apagado: (this.envolvidos !== null && !this.envolvidos.has(c)) || (this.festa !== null && c.f.lado !== this.festa.f.lado),
      })),
      bola: {
        x: this.pbola.x + (this.bola.x - this.pbola.x) * a,
        z: this.pbola.z + (this.bola.z - this.pbola.z) * a,
        h: this.pbola.h + (this.bola.h - this.pbola.h) * a,
      },
      rastro: this.rastro,
      dono: this.dono?.f ?? null,
      camera: this.camera,
      cinema: this.t < this.cinemaAte,
      passe: prox ? { x0: this.bola.x, z0: this.bola.z, x1: prox.x, z1: prox.z } : null,
      arcos: this.arcos.map((r) => ({ ...r, idade: this.t - r.em })),
      corridas: this.corridasVistas.map((r) => ({ x0: r.de.x, z0: r.de.z, x1: r.x1, z1: r.z1, idade: this.t - r.em, isca: r.isca })),
      trilhaDoMatador: this.trilha,
      fitas: this.fitas.filter((f) => f.ate > this.t).map((f) => ({ x: f.de ? f.de.x : f.x, z: f.de ? f.de.z : f.z, texto: f.texto, forte: f.forte })),
      festa: this.festa ? { id: this.festa.f.id, lado: this.festa.f.lado } : null,
      posse: this.posse,
      mira: this.miraAgora(),
      toque: this.toque,
      recebe: this.voo?.para ? { id: this.voo.para.f.id, x: this.voo.x1, z: this.voo.z1 } : null,
      defesa: this.voo?.chute && this.voo.para?.f.slot === 'gol' ? { x: this.voo.x1, z: this.voo.z1, h: this.voo.h1 ?? 0, voo: !!this.voo.mergulho, falta: Math.max(0, this.voo.dur - this.voo.t) } : null,
      chuteEntra: this.voo?.chute && !this.voo.para && (this.voo.x1 > C + 0.5 || this.voo.x1 < -0.5) && Math.abs(this.voo.z1 - L / 2) < 3.66 ? { x: this.voo.x1, z: this.voo.z1 } : null,
      cobranca: this.cobranca && this.posicionados.size ? this.cobranca : null,
      gestos: this.gestos,
      jeitos: this.jeitosNoQuadro(),
      cartao: this.cartaoMostrado && this.t - this.cartaoMostrado.t < 3 ? this.cartaoMostrado : null,
      agenda: this.agendaNoQuadro(),
      soltos: this.soltosNoQuadro(),
      t: this.t - DT + a * DT,
    };
  }

  private soltosNoQuadro(): string[] | undefined {
    let r: string[] | undefined;
    for (const [c, v] of this.espacoDoPlano) if (v.e === 1 && v.ate >= this.t) (r ??= []).push(c.f.id);
    return r;
  }

  /**
   * Toques agendados que JÁ SAÍRAM do pé (a agenda do 3D não os mostra mais). Só leitura do 3D: as listas da mira
   * (`passesAgendados`/`mirasAgendadas`) seguem como sempre.
   */
  private agendaFeita = new WeakSet<object>();
  /** A bola saiu do pé de `de`: o toque agendado mais próximo dele (ou sem dono, na ponte) está feito. */
  private marcarToqueFeito(de: Corpo | null): void {
    let melhor: object | null = null, dm = 0.45;
    for (const p of [...this.passesAgendados, ...this.mirasAgendadas]) {
      if (this.agendaFeita.has(p) || (p.de && p.de !== de)) continue;
      const d = Math.abs(p.em - this.t) + (p.de ? 0 : 0.05);
      if (p.em <= this.t + 0.35 && d < dm) { dm = d; melhor = p; }
    }
    if (melhor) this.agendaFeita.add(melhor);
  }
  /**
   * Quem bate o toque agendado sem dono (a ponte decide na hora: quem estiver na bola). A mesma conta da saída: com a
   * bola no ar, quem vai recebê-la; senão o dono, ou o mais perto do time da posse.
   */
  private quemBateAgendado(): Corpo | null {
    if (this.voo) return this.voo.para ?? null;
    return this.dono ?? this.maisPerto(this.posse, this.bola.x, this.bola.z, false);
  }

  /**
   * Os toques que vêm aí (até 1,2 s): a jogada agendada e o chute da fila que já tem o pé na bola. Um toque atrasado
   * (a falta cruzada espera todos no lugar; a fila espera a bola pousar) fica na agenda até sair do pé — até 1 s.
   */
  semAgendaNoAr = !!globalThis.process?.env?.SEM_AGENDA_NO_AR;
  private agendaNoQuadro(): QuadroDoPalco['agenda'] {
    const out: NonNullable<QuadroDoPalco['agenda']> = [];
    const janela = (p: { em: number }) => !this.agendaFeita.has(p) && p.em > this.t - 1.0 && p.em - this.t < 1.2;
    for (const p of this.passesAgendados) if (p.de && janela(p) && !this.expulsos.has(p.de)) out.push({ id: p.de.f.id, em: p.em, g: 'passe', x: p.x, z: p.z, certo: this.gravando });
    for (const p of this.mirasAgendadas) {
      if (!janela(p)) continue;
      // (a ponte agenda o toque sem saber de quem: o palpite só vale perto da hora)
      const de = p.de ?? (p.em - this.t < 0.5 ? this.quemBateAgendado() : null);
      if (!de || this.expulsos.has(de)) continue;
      // (o cabeceio de quem a bola no ar procura: a altura em que ela chega — o 3D escolhe de pé ou com salto)
      const h = p.g === 'cabeceio' && this.voo && this.voo.para === de && this.voo.h1 !== undefined ? this.voo.h1 : undefined;
      out.push({ id: de.f.id, em: p.em, g: p.g ?? 'passe', x: p.para ? p.para.x : p.x, z: p.para ? p.para.z : p.z, certo: this.gravando && !!p.de, h });
    }
    // O chute da fila com quem vai bater JÁ na bola: sai no próximo passo.
    const e = this.chutes[0];
    if (e && !this.voo) {
      const quem = e.escolhido ?? this.quemBate(e);
      if (quem && Math.hypot(quem.x - this.bola.x, quem.z - this.bola.z) <= PE_NA_BOLA) {
        const d = this.destino(e.v);
        // (LEGACY 5 · F3 ciclo 2: o toque da fila é a hora de verdade — a mira com a hora do plano, que já passou, sai; o 3D
        // pegava a primeira da lista, a velha, e o clipe saltava pro contato)
        if (!this.semAgendaNoAr) for (let i = out.length - 1; i >= 0; i--) if (out[i]!.id === quem.f.id) out.splice(i, 1);
        out.push({ id: quem.f.id, em: Math.max(this.t + DT, (e.naBolaDesde ?? this.t) + (this.preparoDoCorpo ? PREPARO_DO_PE_S : 0)), g: e.v.chute ? 'chute' : 'passe', x: d.x, z: d.z, certo: false });
      }
    }
    // LEGACY 5 · F3 ciclo 2: o chute da fila que espera a bola NO AR chegar em quem vai bater (o cabeceio, o voleio do
    // cruzamento) — a hora é a chegada dela; a altura diz cabeça ou pé. Antes a agenda só o mostrava com a bola no chão.
    if (e && this.voo && this.voo.para && !this.voo.chute && !this.semAgendaNoAr) {
      const quem = e.escolhido ?? e.quem;
      if (quem === this.voo.para && !this.expulsos.has(quem)) {
        const d = this.destino(e.v);
        // (a mira agendada dele, com a hora do plano, sai: a bola não chega antes do voo)
        for (let i = out.length - 1; i >= 0; i--) if (out[i]!.id === quem.f.id) out.splice(i, 1);
        const h = this.voo.h1 ?? (this.voo.altura > 1.2 ? this.voo.altura : undefined);
        out.push({ id: quem.f.id, em: this.t + Math.max(DT, this.voo.dur - this.voo.t), g: e.v.chute && h !== undefined && h > 0.9 ? 'cabeceio' : e.v.chute ? 'chute' : 'passe', x: d.x, z: d.z, certo: false, h });
      }
    }
    // LEGACY 5 · F3 ciclo 2: o chute do lance (noPe, em encenacao.ts) — a bola no ar chegando nele (o cabeceio do
    // cruzamento: a hora é a chegada) ou já no pé, segurando o preparo (`chuteNoPe`). A mira com a hora do plano sai.
    const mm = this.miraManual;
    if (mm && mm.ate > this.t && !this.expulsos.has(mm.c) && !this.semAgendaNoAr) {
      const de = mm.c;
      const noAr = this.voo && this.voo.para === de && !this.voo.chute ? this.voo : null;
      const em = noAr ? this.t + Math.max(DT, noAr.dur - noAr.t) : this.chuteNoPe?.de === de ? this.chuteNoPe.em : null;
      if (em !== null) {
        // (o gesto e a altura da mira que ele já tinha ficam — só a hora muda; sem mira, a altura escolhe cabeça ou pé)
        const velho = out.find((a) => a.id === de.f.id);
        const h = velho ? velho.h : noAr ? noAr.h1 ?? (noAr.altura > 1.2 ? noAr.altura : undefined) : this.bola.h > 0.9 ? this.bola.h : undefined;
        const g = velho ? velho.g : h !== undefined && h > 0.9 ? 'cabeceio' : 'chute';
        for (let i = out.length - 1; i >= 0; i--) if (out[i]!.id === de.f.id) out.splice(i, 1);
        out.push({ id: de.f.id, em, g, x: mm.x, z: mm.z, certo: false, h });
      }
    }
    // LEGACY 5 · F4: a força de cada toque que vem aí (o 3D arma o gesto certo: o chute forte tem preparo longo)
    // (a bola sai da bola: com ele já perto dela, a conta parte dela, não do corpo)
    for (const a of out) { const c = this.corpos.find((k) => k.f.id === a.id); if (!c) continue; const perto = Math.hypot(c.x - this.bola.x, c.z - this.bola.z) <= 3; a.forca = forcaDoToque(perto ? this.bola.x : c.x, perto ? this.bola.z : c.z, a.x, a.z, a.g === 'chute'); }
    return out.length ? out.sort((a, b) => a.em - b.em) : undefined;
  }
  /** LEGACY 5 · F3 ciclo 2: o chute do lance com quem bate já na bola — sai em `em` (o corpo prepara o gesto). */
  chuteNoPe: { de: Corpo; em: number } | null = null;

  /**
   * MATCH DIRECTOR 2.0 — S4: onde o corpo está ENTRE dois passos (0,1 s). Antes era uma reta de um passo ao outro, e
   * a velocidade trocava de uma vez a cada décimo (o corpo "quebrava" 10× por segundo — no 3D, a passada tropeçava).
   * Agora é uma curva de Hermite: a velocidade na entrada de um trecho é a da saída do anterior. Corte de câmera ou
   * salto (> 3 m num passo): reta, como antes. A bola fica em reta (chute, quique e desvio não se suavizam).
   */
  private entreOsPassos(c: Corpo, a: number): { x: number; z: number } {
    const p0x = c.px, p0z = c.pz, p1x = c.x, p1z = c.z;
    const m1x = p1x - p0x, m1z = p1z - p0z;
    const m0x = c.ppx !== undefined ? p0x - c.ppx : m1x, m0z = c.ppz !== undefined ? p0z - c.ppz : m1z;
    if (Math.hypot(m1x, m1z) > 3 || Math.hypot(m0x, m0z) > 3 || globalThis.process?.env?.SEM_S4) return { x: p0x + m1x * a, z: p0z + m1z * a };
    const a2 = a * a, a3 = a2 * a;
    const h00 = 2 * a3 - 3 * a2 + 1, h10 = a3 - 2 * a2 + a, h01 = -2 * a3 + 3 * a2, h11 = a3 - a2;
    return { x: h00 * p0x + h10 * m0x + h01 * p1x + h11 * m1x, z: h00 * p0z + h10 * m0z + h01 * p1z + h11 * m1z };
  }

  /** Gestos (os últimos 30): o 3D guarda o último `seq` que tocou. */
  readonly gestos: { seq: number; id: string; g: TipoDeGesto }[] = [];
  private seqGesto = 0;
  gesto(c: Corpo | null | undefined, g: TipoDeGesto): void {
    if (!c || this.expulsos.has(c)) return;
    this.gestos.push({ seq: ++this.seqGesto, id: c.f.id, g });
    if (this.gestos.length > 30) this.gestos.splice(0, this.gestos.length - 30);
  }
  /** O jeito do próximo toque de alguém (vale até `ate`). */
  readonly jeitos = new Map<Corpo, { g: 'lateral' | 'cobranca' | 'mao'; ate: number }>();
  jeito(c: Corpo | null | undefined, g: 'lateral' | 'cobranca' | 'mao', seg: number): void { if (c) this.jeitos.set(c, { g, ate: this.t + seg }); }
  private jeitosNoQuadro(): QuadroDoPalco['jeitos'] {
    if (!this.jeitos.size) return undefined;
    const out: NonNullable<QuadroDoPalco['jeitos']> = [];
    for (const [c, j] of this.jeitos) { if (j.ate < this.t) this.jeitos.delete(c); else out.push({ id: c.f.id, g: j.g, ate: j.ate }); }
    return out;
  }

  /** Quem vai chutar o próximo chute pedido (o lance diz quem) e pra onde mira. */
  miraManual: { c: Corpo; x: number; z: number; ate: number } | null = null;
  /** A bola parada armada agora (bolaParada.ts preenche). */
  cobranca: QuadroDoPalco['cobranca'] = null;
  private miraAgora(): QuadroDoPalco['mira'] {
    const e = this.chutes[0];
    if (e) {
      // Quem vai bater é o MESMO que o chute vai usar (quemBate) — antes a mira escolhia um e o chute saía de outro.
      const quem = this.voo ? (e.quem && !this.expulsos.has(e.quem) ? e.quem : this.voo.para) : (e.escolhido ?? this.quemBate(e));
      // ...e ele vira pra onde a bola VAI de verdade (o pé de quem recebe), não pro ponto do plano.
      if (quem) { const d = this.destino(e.v); return { id: quem.f.id, x: d.x, z: d.z }; }
    }
    const m = this.miraManual;
    if (m && this.t < m.ate) return { id: m.c.f.id, x: m.x, z: m.z };
    // O próximo toque agendado (a jogada do lance ou a posse do minuto) sai do pé de QUEM ESTÁ COM A BOLA — é ele
    // que vira pro alvo (o alvo vivo: quem vai receber, onde estiver).
    // (dono longe da bola: quem do time dele está nela é quem toca)
    const naBola = this.dono && Math.hypot(this.dono.x - this.bola.x, this.dono.z - this.bola.z) > BOLA_PERTO ? this.maisPerto(this.dono.f.lado, this.bola.x, this.bola.z, false) : null;
    const quem = (naBola && Math.hypot(naBola.x - this.bola.x, naBola.z - this.bola.z) <= BOLA_PERTO ? naBola : null) ?? this.dono ?? this.voo?.para ?? null;
    // O toque agendado MAIS PRÓXIMO — e, havendo um que sai do pé de quem está na bola, é esse (a mira de outro toque
    // virava o corpo pro lado errado: 27/11, 2ª bateria).
    const cands: { em: number; x: number; z: number; de: Corpo | null }[] = [];
    for (const p of this.passesAgendados) if (p.em > this.t - 0.05 && p.em - this.t < 0.9) cands.push(p);
    for (const p of this.mirasAgendadas) if (p.em > this.t - 0.05 && p.em - this.t < 0.9) cands.push({ em: p.em, x: p.para ? p.para.x : p.x, z: p.para ? p.para.z : p.z, de: p.de });
    cands.sort((a, b) => a.em - b.em);
    const melhor = (quem && cands.find((p) => p.de === quem)) || cands[0] || null;
    // Bola solta (ninguém com ela): quem vai tocar é quem o toque agendado diz — ele chega na bola já virado pro alvo.
    let perto: Corpo | null = null, dp = BOLA_PERTO;
    if (!quem && melhor) for (const c of this.corpos) { const d = Math.hypot(c.x - this.bola.x, c.z - this.bola.z); if (d < dp && !this.expulsos.has(c)) { dp = d; perto = c; } }
    const vai = quem ?? perto ?? melhor?.de ?? null;
    return melhor && vai ? { id: vai.f.id, x: melhor.x, z: melhor.z } : null;
  }

  // ── leitura do jogo ──────────────────────────────────────────────────────

  /** Uma vez por passo: intenção e forma de cada time + quem sai pra pressionar. */
  private lerOJogo(): void {
    if (this.posse !== this.possePrev) { this.transicaoAte = this.t + 3.5; this.possePrev = this.posse; }
    const ultimo = this.ultimoLance?.kind.replace(/_(home|away)$/, '') ?? '';
    for (const lado of ['home', 'away'] as const) {
      const intencao = intencaoDoTime({
        comBola: this.posse === lado,
        profBola: profundidade(this.posse, this.bola.x),
        emTransicao: this.t < this.transicaoAte,
        ultimoLanceChute: ['shot', 'save', 'chance', 'woodwork'].includes(ultimo),
        dominio: lado === 'home' ? this.momento : 100 - this.momento,
      });
      const base = formaDe(intencao, this.esquemas[lado]);
      const comando = lado === 'home' ? ajustarPorGrito(ajustarPorEstilo(base, this.estiloCasa, this.posse === lado), this.gritoCasa, this.posse === lado) : base;
      const outro = lado === 'home' ? 'away' : 'home';
      this.forma[lado] = this.consequencias
        ? ajustarPorConsequencia(comando, {
          reagindo: this.reacao?.lado === lado && this.minutoAtual <= this.reacao.ate,
          meu: this.placar[lado], deles: this.placar[outro], minuto: this.minutoAtual,
          aMenos: [...this.expulsos].filter((c) => c.f.lado === lado).length - [...this.expulsos].filter((c) => c.f.lado === outro).length,
        })
        : comando;
    }
    // ESPAÇO EM VOLTA DA BOLA (P1 da bateria, 27/11: "bolo" de 7+ jogadores a 8 m dela na posse comum): fora do
    // lance, só os mais perto de cada time ficam na bola — 2 (3 de quem defende a própria área); o resto segura a forma a 8,5 m.
    this.naBola.clear();
    if (!this.envolvidos && !this.festa && !this.posicionados.size) {
      for (const lado of ['home', 'away'] as const) {
        const golMeu = lado === 'home' ? 0 : C;
        const n = Math.abs(this.bola.x - golMeu) < 20 ? 3 : 2;
        this.corpos.filter((c) => c.f.lado === lado && c.f.slot !== 'gol' && !this.expulsos.has(c))
          .map((c) => ({ c, d: Math.hypot(c.x - this.bola.x, c.z - this.bola.z) }))
          .sort((x, y) => x.d - y.d).slice(0, n).forEach(({ c }) => this.naBola.add(c));
      }
    }
    // Pressão no portador: o mais perto sai (se a forma pede, ou se é de classe que pressiona).
    this.pressionando.clear();
    this.fechando.clear();
    this.lerSemBola();
    this.lerAntecipacao();
    // (falta armada: ninguém pressiona o cobrador — quem defende vai pros 9 m)
    if (this.envolvidos || this.festa || !this.dono || this.cobranca?.tipo === 'falta') return;
    const defende = this.posse === 'home' ? 'away' : 'home';
    const perto = this.corpos
      .filter((c) => c.f.lado === defende && c.f.slot !== 'gol' && !c.alvo && !this.expulsos.has(c) && !this.amarelados.has(c))
      .map((c) => ({ c, d: Math.hypot(c.x - this.bola.x, c.z - this.bola.z) }))
      .filter((o) => o.d < 18)
      // LEGACY 5 · F7 ciclo 3 (10/12): com a bola a 35 m+ do gol, quem pressiona é o meio-campo — o de trás só sai no
      // portador que está em cima dele (≤ 6 m). Antes o zagueiro saía da linha no meio-campo e a linha de 4 abria.
      .filter((o) => this.semCoesao || o.d <= 6 || !LINHA_DE_4.has(o.c.f.slot) || Math.abs(this.bola.x - (defende === 'home' ? 0 : C)) <= 35)
      .sort((a, b) => a.d - b.d);
    // B7 (08/12) — pressão de 1 a 3, pelo estilo e pelo gatilho: o 1º vai no portador; o 2º e o 3º fecham as linhas de
    // passe dos receptores mais perto (sombra de cobertura), em vez de todo mundo correr na bola. Logo depois de perder
    // a bola (4 s) o time contrapressiona: o gatilho sobe. Bola na área rival de quem defende = gatilho alto (pressão alta).
    if (this.posse !== this.ultimaPosse) { this.ultimaPosse = this.posse; this.posseTrocouEm = this.t; }
    const golDef = defende === 'home' ? 0 : C;
    const longeDoMeuGol = Math.abs(this.bola.x - golDef) / C;
    let gatilho = this.forma[defende].pressao;
    if (this.t - this.posseTrocouEm < 4) gatilho += 0.3;
    if (longeDoMeuGol > 0.7) gatilho += 0.1;
    else if (longeDoMeuGol < 0.3) gatilho += 0.15; // na frente da própria área ninguém deixa o portador de frente
    const quantos = gatilho > 0.75 ? 3 : gatilho > 0.5 ? 2 : 1;
    const primeiro = perto[0];
    if (primeiro && (gatilho > 0.35 || CLASSES_QUE_PRESSIONAM.has(primeiro.c.f.classe ?? ''))) this.pressionando.add(primeiro.c);
    if (quantos < 2 || !this.pressionando.size) return;
    const dono = this.dono;
    const receptores = this.corpos
      .filter((c) => c.f.lado === dono.f.lado && c !== dono && c.f.slot !== 'gol' && !this.expulsos.has(c))
      .map((c) => ({ c, d: Math.hypot(c.x - this.bola.x, c.z - this.bola.z) }))
      .filter((o) => o.d < 22)
      .sort((a, b) => a.d - b.d)
      .slice(0, quantos - 1);
    const livres = perto.slice(1);
    for (const { c: r } of receptores) {
      // quem fecha é o defensor mais perto da linha bola→receptor
      let melhor = -1, dMelhor = 14;
      livres.forEach(({ c }, i) => {
        if (this.pressionando.has(c)) return;
        const mx = this.bola.x + (r.x - this.bola.x) * 0.55, mz = this.bola.z + (r.z - this.bola.z) * 0.55;
        const d = Math.hypot(c.x - mx, c.z - mz);
        if (d < dMelhor) { dMelhor = d; melhor = i; }
      });
      if (melhor < 0) continue;
      const c = livres[melhor].c;
      this.pressionando.add(c);
      this.fechando.set(c, r);
    }
  }

  /**
   * A POSSE (ou as posses) DO MINUTO. Etapa 3 — minuto inteiro: o minuto pode ter 1 a 3 posses, cada uma com t0/t1 em
   * segundos de jogo. A 1ª toca na chegada; as outras entram na hora dela, proporcional ao tempo de jogo dentro do
   * minuto na tela, e cada uma fica com a sua fração do orçamento. Sem t0 (motor de hoje): uma posse, como sempre.
   */
  private tocarDoMinuto(q: QuadroAoVivo): void {
    const lista = (q.jogadasDoMinuto?.length ? q.jogadasDoMinuto : q.jogada ? [q.jogada] : []);
    if (!lista.length) return;
    // ETAPA 5 — PRÉ-ROLL: o diretor deu o tempo de tela de cada posse; elas tocam inteiras, uma depois da outra.
    const orc = q.diretor?.orcamentos;
    if (orc && orc.length === lista.length) {
      const minutoDoPlano = q.minuto;
      let em = 0;
      lista.forEach((j, k) => {
        this.orcamentoDe.set(j, orc[k]!);
        const tocar = () => { if (this.posseMinuto === minutoDoPlano && !this.festa) { this.fracaoDaJogada = 1; tocarJogada(this, j, false, false, k > 0); } };
        if (k === 0) tocar(); else this.depois(em, tocar);
        em += orc[k]!;
      });
      return;
    }
    if (lista.length < 2 || lista.some((j) => j.t0 == null)) { this.fracaoDaJogada = 1; tocarJogada(this, lista[0]!); return; }
    const fimDoMinuto = q.minuto * 60;
    const fracao = (k: number) => Math.max(0.15, Math.min(1, ((lista[k + 1]?.t0 ?? fimDoMinuto) - lista[k]!.t0!) / 60));
    this.fracaoDaJogada = fracao(0);
    tocarJogada(this, lista[0]!);
    const minuto = (this.minutoNaTela < 0 ? 1.1 : this.minutoNaTela) * this.fatorDaJogada;
    const minutoDoPlano = q.minuto;
    for (let k = 1; k < lista.length; k++) {
      const j = lista[k]!;
      this.depois(((j.t0! - lista[0]!.t0!) / 60) * minuto, () => {
        if (this.posseMinuto !== minutoDoPlano || this.festa) return;
        this.fracaoDaJogada = fracao(k);
        tocarJogada(this, j, false, false, true);
      });
    }
  }

  /** FASE 2 — quem antecipa o próximo passe (ver `antecipa`). */
  private lerAntecipacao(): void {
    this.antecipa.clear();
    if (this.semAntecipacao || this.festa || this.posicionados.size || this.t < this.entradaAte || this.t < this.reinicioAte || this.cobranca?.tipo === 'falta') return;
    let ponto: Ponto | null = null, ataca: 'home' | 'away' | null = null;
    const v = this.voo;
    if (v && !v.chute && !v.rola && v.para && v.t < v.dur) { ponto = { x: v.x1, z: v.z1 }; ataca = v.para.f.lado; }
    else if (!v && this.chutes[0] && !this.chutes[0].v.chute && !this.chutes[0].v.rola) {
      // o passe na fila (esperando o pé de quem bate): o destino já é conhecido
      const e = this.chutes[0]; const d = this.destino(e.v);
      ponto = { x: d.x, z: d.z }; ataca = e.v.para?.f.lado ?? e.quem?.f.lado ?? this.posse;
    } else if (!v) {
      const p = this.passesAgendados.find((x) => x.em > this.t - 0.05 && x.em - this.t <= 0.6 && !this.expulsos.has(x.de));
      if (p) { ponto = { x: p.x, z: p.z }; ataca = p.de.f.lado; }
      // (o passe da posse comum: a mira agendada de quem vai tocar — jogadaReal — também avisa pra onde a bola vai)
      else {
        const mi = this.mirasAgendadas.find((x) => x.de && x.g !== 'chute' && x.g !== 'cabeceio' && x.em > this.t - 0.05 && x.em - this.t <= 0.6 && !this.expulsos.has(x.de));
        if (mi?.de) { ponto = mi.para ? { x: mi.para.x, z: mi.para.z } : { x: mi.x, z: mi.z }; ataca = mi.de.f.lado; }
      }
    }
    if (!ponto || !ataca) return;
    const defende = ataca === 'home' ? 'away' : 'home';
    const golDef = defende === 'home' ? 0 : C;
    const quem = this.corpos
      .filter((c) => c.f.lado === defende && c.f.slot !== 'gol' && !c.alvo && !this.expulsos.has(c))
      .map((c) => ({ c, d: Math.hypot(c.x - ponto!.x, c.z - ponto!.z) }))
      .filter((o) => o.d > 1 && o.d < 25)
      .sort((a, b) => a.d - b.d)[0];
    if (!quem) return;
    // No lado do próprio gol, a 1,5 m do ponto: chega pro bote sem deixar o atacante girar.
    const gx = golDef - ponto.x, gz = L / 2 - ponto.z, g = Math.max(0.01, Math.hypot(gx, gz));
    this.antecipa.set(quem.c, { x: lim(ponto.x + (gx / g) * 1.5, 1, C - 1), z: lim(ponto.z + (gz / g) * 1.5, 1, L - 1) });
  }

  /** O jogo sem a bola: quem tem papel (apoio, profundidade, marcação, cobertura, linha) e a altura da linha de trás. */
  private lerSemBola(): void {
    if (this.dono) this.referencia = this.dono;
    // FASE 2 (09/12): com o passe no ar, o jogo sem a bola se arma em volta de QUEM VAI RECEBER (antes era quem passou).
    else if (!this.semAntecipacao && this.voo?.para && !this.voo.chute && !this.voo.rola && !this.expulsos.has(this.voo.para)) this.referencia = this.voo.para;
    const ref = this.referencia;
    // REINÍCIO CURTO (Etapa 2): com a bola voltando ao jogo e nada armado, os papéis CONGELAM — o marcador segue no
    // atacante. Apagar e redistribuir dali a pouco fazia o papel ir e voltar (A→sem papel→A, 5% das trocas).
    if (ref && !this.festa && !this.posicionados.size && this.t >= this.entradaAte && this.t < this.reinicioAte
      && this.corpos.includes(ref) && this.papeis.size && !this.semCompromisso) return;
    // Sem jogo corrido (festa, bola parada montada, entrada em campo, reinício) ninguém tem papel.
    if (!ref || this.festa || this.posicionados.size || this.t < this.entradaAte || this.t < this.reinicioAte || !this.corpos.includes(ref)) {
      this.papeis.clear(); this.papeisDe = null;
      return;
    }
    for (const lado of ['home', 'away'] as const) {
      const tras = this.corpos.filter((c) => c.f.lado === lado && ['zag1', 'zag2', 'le', 'ld'].includes(c.f.slot));
      if (tras.length) this.alturaDaLinha[lado] = tras.reduce((s, c) => s + this.naForma(c).x, 0) / tras.length;
    }
    if (ref !== this.papeisDe || this.t - this.papeisEm >= (this.semAntecipacao ? 0.5 : CICLO_DOS_PAPEIS_S)) {
      const trocouDePe = ref !== this.papeisDe;
      this.papeisDe = ref; this.papeisEm = this.t;
      const antes = this.papeis;
      this.papeis = distribuirPapeis(this.cenaSemBola());
      // TRAVA DE COMPROMISSO (Etapa 2; open-football: 120–200 ms): sem a bola mudar de pé, quem trocou de papel há
      // menos de 0,6 s (um ciclo de redistribuição inteiro) fica no papel novo — a redistribuição forçada (o motor viu espaço) não o faz piscar de novo.
      if (!trocouDePe && !this.semCompromisso) {
        for (const [c, p] of antes) {
          if (this.t - (this.papelDesde.get(c) ?? -9) < 0.6 && this.papeis.get(c)?.tipo !== p.tipo && !c.alvo && !this.pressionando.has(c)) this.papeis.set(c, p);
        }
      }
      for (const c of this.corpos) {
        const novo = this.papeis.get(c)?.tipo, velho = antes.get(c)?.tipo;
        if (novo !== velho) this.papelDesde.set(c, this.t);
      }
      this.colados.clear();
      for (const [c, p] of this.papeis) if (p.colada && p.de) this.colados.set(p.de, c);
    }
    // A linha acompanha o companheiro de trás que está marcando mais fundo (até 7 m além da forma):
    // quem sobra não fica pra trás dando condição, nem na frente abrindo um buraco.
    for (const lado of ['home', 'away'] as const) {
      const marcando = this.corpos.filter((c) => c.f.lado === lado && ['zag1', 'zag2', 'le', 'ld'].includes(c.f.slot) && this.papeis.get(c)?.tipo === 'marca');
      if (!marcando.length) continue;
      const linha = this.alturaDaLinha[lado];
      let fundo = lado === 'home' ? Math.min(...marcando.map((c) => c.x)) : Math.max(...marcando.map((c) => c.x));
      // FASE 5 (09/12): o "até 7 m além da forma" que o comentário prometia — sem o teto, um zagueiro colado no 9 deles
      // dentro da área levava a linha de 4 inteira pra 9 m do gol com a bola no meio-campo (régua: linha aberta).
      if (!this.semLinhaJunta) fundo = lado === 'home' ? Math.max(fundo, linha - 7) : Math.min(fundo, linha + 7);
      this.alturaDaLinha[lado] = lado === 'home' ? Math.min(linha, fundo) : Math.max(linha, fundo);
    }
    if (!this.semLinhaJunta && !this.semRecomporJunto) this.recomporJunto();
  }

  /** Régua: sem a linha que recompõe junta (ciclo 2). */
  /** Régua (F7): sem a linha que espera o atrasado. */
  semLinhaEspera = typeof process !== 'undefined' && !!process.env?.SEM_ESPERA;
  semRecomporJunto = typeof process !== 'undefined' && !!process.env?.SEM_RECOMPOR;
  private ultimoEfeito: string | null = null;
  private ultimaRedencao: string | null = null;
  /** Régua: quantos selos de "efeito do seu comando" o campo mostrou. */
  efeitosMostrados = 0;
  private posseDasOrdens: 'home' | 'away' | null = null;
  private linhaViva: Record<'home' | 'away', number | null> = { home: null, away: null };
  private linhaVivaEm = -1;
  private linhaVivaPosse: 'home' | 'away' | null = null;
  /**
   * LEGACY BETA · CICLO 2 (09/12) — A LINHA RECOMPÕE JUNTA. Perdida a bola, os 4 de trás estavam espalhados (o lateral
   * lá na frente, o zagueiro atrás) e cada um corria pra altura certa no seu tempo: a linha ficava aberta 3–5 s depois
   * de cada perda (régua: 18% do tempo "aberta recompondo"). Agora a altura que eles perseguem nasce na MÉDIA deles e
   * vai até a certa a 6,5 m/s: os mais adiantados voltam, os de trás seguram — e a linha anda como uma. Com a bola a
   * menos de 22 m da linha, vale a altura certa na hora (segurança primeiro).
   */
  private recomporJunto(): void {
    const dt = this.linhaVivaEm < 0 ? 0 : Math.max(0, Math.min(0.5, this.t - this.linhaVivaEm));
    this.linhaVivaEm = this.t;
    const trocou = this.posse !== this.linhaVivaPosse;
    this.linhaVivaPosse = this.posse;
    for (const lado of ['home', 'away'] as const) {
      const certa = this.alturaDaLinha[lado];
      if (this.posse === lado) { this.linhaViva[lado] = null; continue; }
      const quatro = this.corpos.filter((c) => c.f.lado === lado && LINHA_DE_4.has(c.f.slot) && !this.expulsos.has(c) && !this.pressionando.has(c) && c !== this.buscador);
      if (trocou || this.linhaViva[lado] == null) this.linhaViva[lado] = quatro.length ? quatro.reduce((a, c) => a + c.x, 0) / quatro.length : certa;
      let viva = this.linhaViva[lado]!;
      const passo = VEL_DA_LINHA * dt;
      viva += Math.max(-passo, Math.min(passo, certa - viva));
      if (Math.abs(this.bola.x - certa) < 22) viva = certa;
      // LEGACY 5 · F7 — A LINHA ESPERA O ATRASADO. Com a bola longe, os de trás SOBEM até o que ficou lá na frente (o
      // zagueiro que foi no escanteio, o lateral que passou) e descem com ele: antes os três recuavam e ele voltava sozinho
      // 15–20 m à frente (régua: 3 em 4 amostras de linha aberta). Nunca à frente da bola (10 m atrás dela), e só com a bola a 35 m+ do gol.
      if (!this.semLinhaEspera && quatro.length >= 3 && Math.abs(this.bola.x - (lado === 'home' ? 0 : 105)) > 35) {
        const dirAt = lado === 'home' ? 1 : -1;
        const frente = quatro.reduce((m, c) => (c.x * dirAt > m * dirAt ? c.x : m), quatro[0]!.x) - dirAt * 2;
        const teto = this.bola.x - dirAt * 10;
        const alvo = dirAt > 0 ? Math.min(frente, teto) : Math.max(frente, teto);
        if ((alvo - viva) * dirAt > 0) viva = alvo;   // (de uma vez: subir aos poucos, a 4–12 m/s, juntou menos — 75–77% × 79%)
      }
      this.linhaViva[lado] = viva;
      this.alturaDaLinha[lado] = viva;
    }
  }

  private cenaSemBola(): Cena {
    const corpos = this.expulsos.size ? this.corpos.filter((c) => !this.expulsos.has(c)) : this.corpos;
    return { corpos, dono: this.referencia, bola: this.bola, t: this.t, ocupados: this.pressionando, doPlano: this.espacoVivo(), colados: this.colados, antes: this.papeis };
  }

  /** O motor viu espaço (1) ou marcação em cima (−1) em quem vai receber: vale de um pouco antes do passe até a bola chegar. */
  marcarEspaco(quem: Corpo, e: 1 | -1, ate: number): void {
    this.espacoDoPlano.set(quem, { e, ate });
    this.papeisEm = -1; // redistribui os papéis já
  }

  private espacoVivo(): Map<Corpo, 1 | -1> {
    const vivo = new Map<Corpo, 1 | -1>();
    for (const [c, v] of this.espacoDoPlano) {
      if (v.ate < this.t) this.espacoDoPlano.delete(c);
      else vivo.set(c, v.e);
    }
    return vivo;
  }

  /** Ninguém da defesa encosta em quem o motor viu SOLTO: o alvo que cairia a menos de 6 m dele abre. */
  private abrirBrecha(c: Corpo, p: Ponto): Ponto {
    if (!this.espacoDoPlano.size) return p;
    let { x, z } = p;
    for (const [at, v] of this.espacoDoPlano) {
      if (v.e !== 1 || v.ate < this.t || at.f.lado === c.f.lado) continue;
      const k = Math.hypot(x - at.x, z - at.z);
      if (k < 6 && k > 0.01) { x += ((x - at.x) / k) * (6 - k); z += ((z - at.z) / k) * (6 - k); }
    }
    return { x: lim(x, 2, C - 2), z: lim(z, 2, L - 2) };
  }

  private alvoDaForma(c: Corpo): Ponto {
    // Expulso: sai de campo andando, pela lateral mais perto, e não volta.
    if (this.expulsos.has(c)) { c.vmax = 4.5; return { x: lim(c.x, 4, C - 4), z: c.z < L / 2 ? -3.5 : L + 3.5 }; }
    const fa = this.festa ? this.festaAlvos.get(c) : undefined;
    if (fa) { c.vmax = fa.v; return fa; }
    // Ficou com a bola e ela está longe do pé: primeiro vai buscá-la, correndo (depois segue a jogada).
    if ((c === this.dono || c === this.buscador) && !this.voo && Math.hypot(this.bola.x - c.x, this.bola.z - c.z) > (c === this.buscador ? 0.5 : BOLA_PERTO)) {
      c.vmax = Math.max(c.vmax, Math.min(this.sprint(), vmaxDe(c.f) * 1.25));
      return { x: this.bola.x, z: this.bola.z };
    }
    // (falta armada: o alvo da encenação — o "ir" de quem fez a falta, a 3 m dela — também respeita os 9 m; régua F1 08/12)
    if (c.alvo) return this.aDistancia(c, c.alvo);
    const dir = c.f.lado === 'home' ? 1 : -1;
    if (c.f.slot === 'gol') return this.lugarDoGoleiro(c);
    const ant = this.antecipa.get(c);
    if (ant) { c.vmax = Math.max(c.vmax, Math.min(this.sprint(), vmaxDe(c.f) * 1.1)); return ant; }
    // Quem pressiona fecha a linha entre o portador e o próprio gol.
    const fecha = this.fechando.get(c);
    if (fecha) {
      // sombra de cobertura: na linha do passe, a 55% do caminho, um passo pro lado do próprio gol
      c.vmax = Math.max(c.vmax, vmaxDe(c.f) * 0.95);
      return { x: this.bola.x + (fecha.x - this.bola.x) * 0.55 - dir * 0.8, z: this.bola.z + (fecha.z - this.bola.z) * 0.55 };
    }
    // LEGACY BETA · FASE 6 (09/12) — O BOTE: o 1º que pressiona ENCOSTA no portador (a 1 m, do lado do gol) em vez de
    // parar a 1,6 m da bola olhando — o duelo aparece (régua: 18 duelos/partida, meta ≥ 25).
    if (this.pressionando.has(c)) { const k = this.fechando.has(c) ? 1.6 : DISTANCIA_DO_BOTE_M; return { x: this.bola.x - dir * k, z: this.bola.z + (c.z > this.bola.z ? 1 : -1) * Math.min(1, k * 0.6) }; }
    const papel = this.papeis.get(c);
    // LEGACY BETA · FASE 5 (09/12) — A LINHA SOBE E DESCE JUNTA. Sem a bola, o de trás que não tem marcação, cobertura
    // nem lance pra fazer fica na ALTURA DA LINHA (a mesma dos outros), não no x da forma dele: antes, sem papel (no
    // reinício) cada um ia pro seu x e a linha de 4 ficava aberta (régua: junta 48% do tempo sem a bola).
    if (!this.semLinhaJunta && this.posse !== c.f.lado && LINHA_DE_4.has(c.f.slot) && (!papel || papel.tipo === 'linha') && !this.envolvidos?.has(c)) {
      const nf = this.naForma(c);
      return this.aDistancia(c, this.foraDoBolo(c, { x: this.coeso(c, this.alturaDaLinha[c.f.lado]), z: nf.z }));
    }
    // Quem está num lance encenado segue a encenação; os outros jogam sem a bola.
    const nf = this.naForma(c);
    let alvo = papel && !(this.envolvidos?.has(c))
      ? alvoDoPapel(this.cenaSemBola(), c, papel, nf, this.alturaDaLinha[c.f.lado])
      : nf;
    if (papel && !this.envolvidos?.has(c) && !this.semLinhaJunta) alvo = this.mapaDaFuncao(c, papel, alvo, nf);
    if (!this.envolvidos?.has(c)) alvo = this.abrirLinhaDePasse(c, alvo);
    let fim = this.abrirBrecha(c, this.pendurado(c, alvo));
    // (F7 ciclo 3: a coesão vale pro alvo FINAL do de trás — a marcação, a cobertura, a brecha e o pendurado o tiravam
    // 7–9 m da média dos outros depois da trava da função)
    if (LINHA_DE_4.has(c.f.slot) && !this.envolvidos?.has(c) && (!papel?.colada || Math.hypot(fim.x - this.bola.x, fim.z - this.bola.z) > 15)) fim = { x: this.coeso(c, fim.x), z: fim.z };
    return this.aDistancia(c, this.foraDoBolo(c, fim));
  }

  /**
   * LEGACY BETA · FASE 5 (09/12) — O MAPA DE ATIVIDADE DA FUNÇÃO. O papel escolhe o alvo; a função diz até onde ele
   * pode ir: 20 m do lugar da forma (24 nas corridas de ruptura/ultrapassagem). Antes, o volante marcava o 10 deles
   * até a outra ponta e o lateral virava centroavante ("perdidos", régua 3,1%). Perto da bola (≤ 15 m) vale tudo —
   * o lance manda. O de trás sem a bola não sai mais de 6 m da linha (a linha de 4 sobe e desce junta).
   */
  private mapaDaFuncao(c: Corpo, papel: { tipo: string; colada?: boolean }, alvo: Ponto, nf: Ponto): Ponto {
    // (ciclo 2: a COBERTURA de um dos 4 de trás é na altura da linha — a cobertura "7 m atrás da bola" tirava o zagueiro
    // da linha com a bola a 40 m do gol; ele só sai pra cobrir com a bola a menos de 25 m da linha)
    const coberturaDaLinha = !this.semRecomporJunto && papel.tipo === 'cobertura' && LINHA_DE_4.has(c.f.slot) && this.posse !== c.f.lado
      && Math.abs(this.bola.x - this.alturaDaLinha[c.f.lado]) > 25;
    if (!coberturaDaLinha && (papel.colada || Math.hypot(alvo.x - this.bola.x, alvo.z - this.bola.z) <= 15)) return alvo;
    let { x, z } = alvo;
    if (LINHA_DE_4.has(c.f.slot) && this.posse !== c.f.lado) {
      const al = this.alturaDaLinha[c.f.lado];
      x = this.coeso(c, lim(x, al - FOLGA_DA_LINHA_M, al + FOLGA_DA_LINHA_M));
    }
    const R = papel.tipo === 'profundidade' || papel.tipo === 'ultrapassagem' ? 24 : 20;
    const dx = x - nf.x, dz = z - nf.z, d = Math.hypot(dx, dz);
    if (d > R) { x = nf.x + (dx / d) * R; z = nf.z + (dz / d) * R; }
    return { x, z };
  }
  /** Régua (F7 ciclo 3): sem a coesão da linha de 4 nem o de trás fora da pressão no meio-campo. */
  semCoesao = typeof process !== 'undefined' && !!process.env?.SEM_COESAO;
  /**
   * LEGACY 5 · F7 ciclo 3 (10/12) — A LINHA ANDA COMO UMA. Com a bola a 30 m+ do gol, o de trás nunca vai a mais de
   * `COESAO_M` da média dos outros da linha (fora quem pressiona, está no lance ou tem alvo): quando a altura muda, o mais
   * rápido não dispara — a linha sobe e desce no passo do mais lento. Antes cada um corria pro alvo no seu tempo
   * (régua: o defensor mais longe da média estava NA altura certa — os outros é que ainda iam).
   */
  private coeso(c: Corpo, x: number): number {
    if (this.semCoesao || this.posse === c.f.lado) return x;
    if (Math.abs(this.bola.x - (c.f.lado === 'home' ? 0 : C)) <= 30) return x;
    let s = 0, n = 0;
    for (const o of this.corpos) {
      if (o === c || o.f.lado !== c.f.lado || !LINHA_DE_4.has(o.f.slot) || this.expulsos.has(o) || this.pressionando.has(o) || o.alvo || this.envolvidos?.has(o)) continue;
      s += o.x; n++;
    }
    if (n < 2) return x;
    const xm = s / n;
    return lim(x, xm - COESAO_M, xm + COESAO_M);
  }
  /** Régua: sem procurar a linha de passe livre (ciclo 2). */
  semAbrirLinha = typeof process !== 'undefined' && !!process.env?.SEM_ABRIR_LINHA;
  private aberturas = new Map<Corpo, { em: number; dx: number; dz: number }>();
  /** A bola sai de `de` e chega em `para`: algum rival a corta? (bate nele — 0,9 m da linha — ou chega antes dela). */
  linhaLivre(de: Ponto, para: Ponto, lado: 'home' | 'away'): boolean {
    const dx = para.x - de.x, dz = para.z - de.z, dd = Math.hypot(dx, dz);
    if (dd < 1) return true;
    for (const o of this.corpos) {
      if (o.f.lado === lado || this.expulsos.has(o)) continue;
      const ox = o.x - de.x, oz = o.z - de.z, proj = (ox * dx + oz * dz) / dd, perp = Math.abs(ox * dz - oz * dx) / dd;
      if (proj > 0 && proj < dd && perp < 0.9) return false;
      if (proj < -8 || proj > dd + 8 || perp > dd / 2 + 4) continue;
      for (let sAt = 1; sAt <= dd; sAt += 1.5) {
        const px = de.x + (dx / dd) * sAt, pz = de.z + (dz / dd) * sAt;
        if (0.25 + Math.hypot(o.x - px, o.z - pz) / 7 <= sAt / 15) return false;
      }
    }
    return true;
  }
  /**
   * LEGACY BETA · CICLO 2 (09/12) — A LINHA DE PASSE LIVRE. Quem joga com a bola no time e está a 8–30 m do portador
   * confere (a cada 0,25 s) se o passe nele passa; se não, procura o ponto mais perto — até 6 m do alvo do papel — onde
   * passa. É o "≥ 2 opções reais" do plano (régua: 69% do tempo; o pressionador e os marcadores fechavam as linhas e
   * ninguém se mexia pra abrir).
   */
  private abrirLinhaDePasse(c: Corpo, alvo: Ponto): Ponto {
    // (com o passe no ar, a referência já é quem VAI receber, no ponto onde a bola chega: o apoio se arma ANTES da
    // recepção — régua: metade das faltas de opção era no 1º segundo com a bola)
    const v = this.voo;
    const quem = this.dono ?? (v && v.para && !v.chute && !v.rola ? v.para : null);
    if (this.semAbrirLinha || !quem || c === quem || c.f.lado !== quem.f.lado || c.f.slot === 'gol' || c.alvo || this.festa || this.posicionados.size) return alvo;
    if (v && (v.chute || v.rola)) return alvo;
    const d0: Ponto = this.dono ? this.dono : { x: v!.x1, z: v!.z1 };
    const dd = Math.hypot(alvo.x - d0.x, alvo.z - d0.z);
    if (dd < 8 || dd > 30) { this.aberturas.delete(c); return alvo; }
    const ab = this.aberturas.get(c);
    if (ab && this.t - ab.em < 0.25) return { x: lim(alvo.x + ab.dx, 2, C - 2), z: lim(alvo.z + ab.dz, 2, L - 2) };
    let melhor = { dx: 0, dz: 0 };
    if (!this.linhaLivre(d0, alvo, c.f.lado)) {
      let achou = false;
      for (const raio of RAIOS_DA_ABERTURA) {
        for (let k = 0; k < 12 && !achou; k++) {
          const a = (k / 12) * Math.PI * 2, ddx = Math.cos(a) * raio, ddz = Math.sin(a) * raio;
          const p = { x: lim(alvo.x + ddx, 2, C - 2), z: lim(alvo.z + ddz, 2, L - 2) };
          const dp = Math.hypot(p.x - d0.x, p.z - d0.z);
          if (dp >= 8 && dp <= 30 && this.linhaLivre(d0, p, c.f.lado)) { melhor = { dx: ddx, dz: ddz }; achou = true; }
        }
        if (achou) break;
      }
      if (!achou && ab) melhor = { dx: ab.dx, dz: ab.dz };
    }
    this.aberturas.set(c, { em: this.t, ...melhor });
    return { x: lim(alvo.x + melhor.dx, 2, C - 2), z: lim(alvo.z + melhor.dz, 2, L - 2) };
  }
  /** Régua: sem a linha junta da Fase 5 (09/12). */
  semLinhaJunta = typeof process !== 'undefined' && !!process.env?.SEM_LINHA_JUNTA;
  /** Régua (Fase 5): onde a FUNÇÃO põe este jogador agora (a forma com o bloco), pra medir quem está perdido. */
  naFormaDe(c: Corpo): Ponto { return this.naForma(c); }
  /** Régua: sem o compromisso dos papéis (Etapa 2) — apaga no reinício, como antes de 06/12. */
  semCompromisso = typeof process !== 'undefined' && !!process.env?.SEM_COMPROMISSO;
  /** Régua: sem o esforço pela urgência (todo mundo no teto, como antes de 06/12). */
  semEsforco = typeof process !== 'undefined' && !!process.env?.SEM_ESFORCO;
  /**
   * O teto de velocidade de quem joga sem a bola (m/s): o trote (3,4) longe do lance, o teto cheio quando o lance pede.
   * Urgência 1: a menos de 10 m da bola; ruptura/ultrapassagem; marcando perto da área; o rival tem a bola no nosso
   * campo e ele está do lado errado (mais adiantado que ela). Muito fora do lugar (> 18 m): 0,6. Entre 10 e 26 m da bola
   * cai aos poucos até o trote (3 m/s).
   */
  private tetoDoEsforco(c: Corpo, alvo: Ponto): number {
    const TROTE = 3.0;
    const dBola = Math.hypot(c.x - this.bola.x, c.z - this.bola.z);
    const papel = this.papeis.get(c)?.tipo;
    const prof = (x: number) => (c.f.lado === 'home' ? x : C - x);
    let u = 1 - suave(dBola, 10, 26);
    if (papel === 'profundidade' || papel === 'ultrapassagem') u = 1;
    if (papel === 'marca' && prof(this.bola.x) < 40) u = 1;
    // (recompor só vale com a bola no NOSSO campo: com o rival tocando lá atrás, o atacante não corre de volta)
    if (this.posse !== c.f.lado && prof(this.bola.x) < 55 && prof(c.x) > prof(this.bola.x) + 4) u = 1;
    // (ciclo 2: quem está ABRINDO a linha de passe vai firme — trotando, chegava depois de a bola já ter saído)
    const ab = this.aberturas.get(c);
    if (ab && (ab.dx || ab.dz) && this.dono?.f.lado === c.f.lado) u = Math.max(u, ESFORCO_DA_ABERTURA);
    const fora = Math.hypot(alvo.x - c.x, alvo.z - c.z);
    // FASE 5 (09/12): muito fora do lugar volta CORRENDO (antes 0,6 a partir de 18 m — trotando, ficava "perdido" 10 s).
    if (fora > 12) u = Math.max(u, this.semLinhaJunta ? (fora > 18 ? 0.6 : 0) : 0.6 + 0.4 * suave(fora, 12, 20));
    // RECOMPOR A LINHA (Etapa 2, 06/12): o de trás com papel de linha a mais de 5 m dela CORRE. Trotando, ele ficava
    // 23 m atrás da altura da linha depois da perda e a linha de 4 tinha 6,8 m de desnível (medir-sem-bola).
    if (papel === 'linha' && Math.abs(alvo.x - c.x) > 5) u = 1;
    // FASE 5 (09/12): a linha de 4 sem a bola acerta a altura correndo a partir de 1,5 m (trotando, ficava 3–8 m fora).
    if (!this.semLinhaJunta && this.posse !== c.f.lado && LINHA_DE_4.has(c.f.slot) && (!papel || papel === 'linha') && Math.abs(alvo.x - c.x) > 1.5) u = 1;
    // TRANSIÇÃO DEFENSIVA (a fase do plano): nos primeiros 4 s depois de perder a bola, quem está à frente dela volta
    // correndo — o time inteiro, não só quem está perto.
    const f = this.faseDoPlano;
    if (f && !this.semFase && f.semBola === 'transicao_defensiva' && f.ataca !== c.f.lado && this.t - f.desde < 4
      && prof(c.x) > prof(this.bola.x) - 6) u = 1;
    return TROTE + (c.vmax - TROTE) * u;
  }

  /** Quem não é dos mais perto da bola não entra no raio de 8 m dela (abre pra fora, pelo lado de onde vinha). */
  private foraDoBolo(c: Corpo, p: Ponto): Ponto {
    if (!this.naBola.size || this.naBola.has(c) || this.pressionando.has(c)) return p;
    const d = Math.hypot(p.x - this.bola.x, p.z - this.bola.z);
    if (d >= 8.5) return p;
    const ux = d > 0.5 ? (p.x - this.bola.x) / d : (c.x - this.bola.x) / Math.max(0.5, Math.hypot(c.x - this.bola.x, c.z - this.bola.z));
    const uz = d > 0.5 ? (p.z - this.bola.z) / d : (c.z - this.bola.z) / Math.max(0.5, Math.hypot(c.x - this.bola.x, c.z - this.bola.z));
    return { x: lim(this.bola.x + ux * 8.5, 1, C - 1), z: lim(this.bola.z + uz * 8.5, 1, L - 1) };
  }

  /** Falta armada e pronta pra cobrar: quem defende a 9 m da bola e cada um no lugar (ou quase parado nele). */
  faltaPronta(): boolean {
    const cb = this.cobranca;
    if (!cb || cb.tipo !== 'falta') return true;
    for (const c of this.corpos) {
      if (this.expulsos.has(c)) continue;
      if (c.f.lado !== cb.lado && c.f.slot !== 'gol' && Math.hypot(c.x - cb.x, c.z - cb.z) < 9) return false;
      if (c.alvo && (this.posicionados.has(c) || this.jogadaAlvos.has(c)) && Math.hypot(c.alvo.x - c.x, c.alvo.z - c.z) > 1.5) return false;
    }
    return true;
  }

  /** Falta armada: quem defende não chega a menos de 9,15 m da bola até a cobrança. */
  private aDistancia(c: Corpo, p: Ponto): Ponto {
    const cb = this.cobranca;
    if (!cb || cb.tipo !== 'falta' || c.f.lado === cb.lado) return p;
    const d = Math.hypot(p.x - cb.x, p.z - cb.z);
    // Quem ainda está dentro do raio sai no trote rápido (antes saía andando e a cobrança saía com ele a 5 m).
    if (Math.hypot(c.x - cb.x, c.z - cb.z) < 9.6) c.vmax = Math.max(c.vmax, Math.min(this.sprint(), 7));
    // (alvo fora do raio, mas do OUTRO lado da bola: ele cruzava o raio inteiro — sai primeiro pelo lado em que está)
    const dc = Math.hypot(c.x - cb.x, c.z - cb.z);
    if (d >= 9.6 && (dc >= 9.6 || (p.x - cb.x) * (c.x - cb.x) + (p.z - cb.z) * (c.z - cb.z) >= 0)) return p;
    const dir = c.f.lado === 'home' ? -1 : 1; // pro lado do próprio gol
    const [rx, rz, rd] = dc < 9.6 && dc > 0.5 ? [c.x - cb.x, c.z - cb.z, dc] : [p.x - cb.x, p.z - cb.z, d];
    const ux = rd > 0.5 ? rx / rd : dir, uz = rd > 0.5 ? rz / rd : 0;
    return { x: lim(cb.x + ux * 9.8, 1, C - 1), z: lim(cb.z + uz * 9.8, 1, L - 1) };
  }

  /**
   * O GOLEIRO LIGADO NO JOGO (fundador 27/11: "não pode estar desligado da partida"). Fica na reta entre a bola
   * e o meio do gol (fecha o ângulo), sai mais quanto mais perto e mais de frente a bola vem, e lê o ataque: os
   * atacantes deles na área puxam ele um passo pro lado onde estão. Com o time dele atacando lá na frente, vira
   * líbero — sobe atrás da linha de defesa, até a entrada da área, pronto pra bola nas costas e pro recuo.
   */
  lugarDoGoleiro(c: Corpo): Ponto {
    // Com a bola no pé (o recuo, o tiro de meta): fica onde está e sai jogando.
    if (c === this.dono) return { x: c.x, z: c.z };
    const casa = c.f.lado === 'home';
    const gx = casa ? 0 : C;
    const b = this.bola;
    const dx = b.x - gx, dz = b.z - L / 2;
    const db = Math.max(0.5, Math.hypot(dx, dz));
    let sai: number;
    const linha = casa ? this.alturaDaLinha.home : C - this.alturaDaLinha.away;
    if (this.posse === c.f.lado && db > 38) sai = lim(linha - 15, 4, 15);           // líbero
    else if (db > 30) sai = lim(5 + (db - 30) * 0.12, 5, 10);                     // bola no meio: fora do gol, atento
    else sai = db < 7 ? 1 : lim(1.3 + (db - 7) * 0.16, 1.3, 5);                    // fecha o ângulo
    let x = gx + (dx / db) * sai, z = L / 2 + (dz / db) * sai;
    // Lê o ataque: os rivais perto do gol (sem a bola) puxam o goleiro pro lado deles.
    if (db < 40) {
      let soma = 0, peso = 0;
      for (const o of this.corpos) {
        if (o.f.lado === c.f.lado || o === this.dono || this.expulsos.has(o)) continue;
        const dg = Math.hypot(o.x - gx, o.z - L / 2);
        if (dg > 22) continue;
        const w = 1 / (1 + dg / 6);
        soma += (o.z - z) * w; peso += w;
      }
      if (peso) z += lim(soma / peso, -5, 5) * 0.18;
    }
    z = lim(z, L / 2 - 5, L / 2 + 5);
    x = casa ? lim(x, 0.5, 17) : lim(x, C - 17, C - 0.5);
    return { x, z };
  }

  /** O pendurado defende um passo atrás (do lado do próprio gol) — não arrisca o segundo amarelo. */
  private pendurado(c: Corpo, p: Ponto): Ponto {
    if (!this.amarelados.has(c) || this.posse === c.f.lado) return p;
    // Um passo atrás (do lado do próprio gol) e nunca colado: fica a 5 m do atacante mais perto, sem dar o bote.
    let x = p.x + (c.f.lado === 'home' ? -2.2 : 2.2), z = p.z;
    for (const o of this.corpos) {
      if (o.f.lado === c.f.lado || this.expulsos.has(o)) continue;
      const d = Math.hypot(x - o.x, z - o.z);
      if (d < 5 && d > 0.01) { x = o.x + ((x - o.x) / d) * 5; z = o.z + ((z - o.z) / d) * 5; }
    }
    return { x: lim(x, 2, C - 2), z: lim(z, 2, L - 2) };
  }

  /** Cartão amarelo (Fase 3): o pendurado passa a defender com cuidado. */
  /** O cartão que o 3D mostra sobre a cabeça de quem levou (10/12). */
  cartaoMostrado: { id: string; cor: 'amarelo' | 'vermelho'; t: number } | null = null;
  mostrarCartao(c: Corpo, cor: 'amarelo' | 'vermelho'): void { this.cartaoMostrado = { id: c.f.id, cor, t: this.t }; }
  amarelar(c: Corpo): void {
    if (this.consequencias) this.amarelados.add(c);
  }

  /**
   * Expulsão (Fase 3): sai de campo andando e ninguém mais conta com ele. Se jogava atrás ou no meio, o
   * companheiro mais à frente e mais perto da posição dele recua pra cobrir; atacante expulso não é coberto
   * (o time fica com um a menos lá na frente, como no futebol de verdade).
   */
  expulsar(c: Corpo): void {
    if (!this.consequencias || this.expulsos.has(c)) return;
    this.expulsos.add(c);
    this.envolvidos?.delete(c);
    this.posicionados.delete(c);
    this.pressionando.delete(c);
    this.fechando.delete(c);
    c.alvo = null;
    const lado = c.f.lado;
    if (this.dono === c) this.dono = this.maisPerto(lado, this.bola.x, this.bola.z, true);
    const profAnc = profundidade(lado, c.ancora.x);
    if (profAnc < 0.62) {
      this.lugarDoExpulso.set(c, { ...c.ancora });
      // Quem já está cobrindo outro expulso não larga o buraco dele pra cobrir este.
      const time = this.corpos.filter((o) => o.f.lado === lado && o !== c && o.f.slot !== 'gol' && !this.expulsos.has(o) && !this.cobrindo.has(o));
      const daFrente = time.filter((o) => profundidade(lado, o.ancora.x) > profAnc + 0.05);
      const quem = (daFrente.length ? daFrente : time).sort((a, b) => Math.hypot(a.ancora.x - c.ancora.x, a.ancora.z - c.ancora.z) - Math.hypot(b.ancora.x - c.ancora.x, b.ancora.z - c.ancora.z))[0];
      if (quem) {
        quem.ancora = { ...c.ancora };
        this.cobrindo.add(quem);
        this.fita(T('COBRE', 'COVERS'), 0, 0, 1.8, false, quem);
      }
      const linha = this.corpos.filter((o) => o.f.lado === lado && o.f.slot !== 'gol' && !this.expulsos.has(o));
      if (linha.length) this.centroProf[lado] = linha.reduce((s, o) => s + profundidade(lado, o.ancora.x), 0) / linha.length;
    }
  }

  /** Onde a forma do time (bloco, classe, ordem do manager) põe este jogador. */
  private naForma(c: Corpo): Ponto {
    return alvoNaForma({
      lado: c.f.lado,
      ancoraProf: profundidade(c.f.lado, c.ancora.x),
      ancoraZ: c.ancora.z,
      centroProf: this.centroProf[c.f.lado],
      forma: this.forma[c.f.lado],
      bola: this.bola,
      comBola: this.posse === c.f.lado,
      classe: c.f.classe,
      ordem: c.f.lado === 'home' ? this.ordens[c.f.id] : undefined,
      bloco: this.faseDoPlano && !this.semFase && this.faseDoPlano.ataca !== c.f.lado ? this.faseDoPlano.semBola : undefined,
      oscilacao: { x: Math.sin(this.t * 0.7 + c.ancora.z) * 0.6, z: Math.cos(this.t * 0.5 + c.ancora.x) * 0.5 },
    });
  }

  // ── jogo ambiente (sem lance) ────────────────────────────────────────────

  /**
   * CENA LIMPA antes de um lance novo (bug do fundador 10/10: o campo "travou
   * no loop de uma jogada"). Zerar a fila jogava fora as limpezas pendentes —
   * do lance anterior E do jogo ambiente (drible, lateral, tiro de meta,
   * impedimento) — e quem estava nelas ficava PRESO no alvo pra sempre, com a
   * velocidade do lance. Agora ninguém fica preso: alvos soltos, velocidade
   * de volta, bola parada desmontada, e só então a fila zera.
   */
  limparCena(): void {
    this.festaAlvos.clear();
    this.lanceDeGol = false;
    this.vooEspera = null;
    this.cobrancaPendente = false;
    this.mirasAgendadas = [];
    this.passesAgendados = [];
    this.miraManual = null;
    this.cobranca = null;
    this.fila = [];
    this.jogadaSeq++;
    this.jogadaAlvos.clear();
    this.voo = null;
    for (const c of this.corpos) { c.alvo = null; c.vmax = vmaxDe(c.f); }
    this.posicionados.clear();
    this.reinicioAte = -1;
    this.encenandoAte = -1;
  }

  segundoTempo = false;
  /** Até quando a saída do 2º tempo segura o 1º lance (a bola sai do centro primeiro). */
  saidaAte = -1;
  private quadroNaSaida: QuadroAoVivo | null = null;
  /** O 2º tempo começa como o 1º: cada time no seu campo, a bola no centro, o atacante de fora nela (saem jogando). */
  saidaDoSegundoTempo(): void {
    this.festa = null;
    this.limparCena();
    this.envolvidos = null;
    this.passesAgendados = [];
    for (const c of this.corpos) {
      if (this.expulsos.has(c)) continue;
      const s = this.saida.get(c) ?? c.ancora;
      const x = c.f.lado === 'home' ? Math.min(s.x, C / 2 - 2) : Math.max(s.x, C / 2 + 2);
      c.x = c.px = x; c.z = c.pz = s.z; c.vx = c.vz = 0;
    }
    const sai = this.achar('away', 'ata') ?? this.achar('away', 'mc1');
    const casa = this.achar('home', 'ata');
    if (casa) { casa.x = casa.px = C / 2 - 9.5; casa.z = casa.pz = L / 2; }
    this.bola = { x: C / 2, z: L / 2, h: 0 }; this.pbola = { ...this.bola };
    this.posse = 'away';
    this.dono = sai;
    if (sai) { sai.x = sai.px = C / 2 + 0.8; sai.z = sai.pz = L / 2; }
    this.reinicioAte = this.t + 0.8;
    this.marcarCorte();
    this.proxToque = this.t + 0.8;
    this.saidaAte = this.t + 1.5;
    this.sons.push('apito');
  }

  /**
   * ETAPA 5 — A IMAGEM VOLTA DA PONTE. O relógio correu sob o cartão; o campo corta pra onde a bola está agora (onde a
   * posse anterior a deixou) e cada um pro seu lugar na forma. A vinheta cobre o corte (não é teleporte à vista).
   */
  entrarNaPosse(inicio: Ponto | null, j: JogadaDoPlano | null): void {
    this.festa = null;
    this.limparCena();
    this.envolvidos = null;
    // (o lance que vem, já guardado neste quadro, fica: a posse que começa aqui leva a bola até ele)
    const lado: 'home' | 'away' = j ? (j.lado === 'h' ? 'home' : 'away') : this.posse;
    const p = inicio ?? { x: this.bola.x, z: this.bola.z };
    this.bola = { x: lim(p.x, 1, C - 1), z: lim(p.z, 1, L - 1), h: 0 };
    this.pbola = { ...this.bola };
    this.posse = lado;
    const primeiro = j?.acoes.find((a) => a.de)?.de ?? j?.portador?.id;
    const dono = (primeiro && this.corpos.find((c) => c.f.id === primeiro && !this.expulsos.has(c))) || this.maisPerto(lado, this.bola.x, this.bola.z, false);
    for (const c of this.corpos) {
      if (this.expulsos.has(c) || c === dono) continue;
      const a = this.naForma(c);
      c.x = c.px = a.x; c.z = c.pz = a.z; c.vx = c.vz = 0;
    }
    if (dono) {
      const dir = dono.f.lado === 'home' ? 1 : -1;
      dono.x = dono.px = lim(this.bola.x - dir * 0.6, 1, C - 1); dono.z = dono.pz = this.bola.z; dono.vx = dono.vz = 0;
      this.dono = dono;
    }
    this.marcarCorte(true);
  }

  private recomecar(semEspera = false): void {
    const sofreu = this.festa?.f.lado === 'home' ? 'away' : 'home';
    this.festa = null;
    this.limparCena();
    this.voo = null;
    this.envolvidos = null;
    this.passesAgendados = [];
    for (const c of this.corpos) c.alvo = null;
    this.posicionados.clear();
    this.bola = { x: C / 2, z: L / 2, h: 0 };
    this.posse = sofreu;
    this.dono = this.achar(sofreu, 'ata') ?? this.achar(sofreu, 'mc1');
    this.proxToque = this.t + 1.2;
    if (this.dono) {
      // BATERIA DO CORPO · P12 (12/12) → 13/12: quem dá a saída já veio trotando pro centro durante a festa (comemorar,
      // encenacao.ts). Se ainda não chegou, CORRE até a bola (o dono longe da bola vai buscá-la — alvoDaForma) e a 1ª
      // posse espera ele chegar (`saidaAte`, como na saída do 2º tempo). Antes ele aparecia no centro de uma vez: 5–15 m
      // num quadro, sem corte. CORTE_SAIDA=1: o jeito antigo com um corte de reinício.
      const x = C / 2 + (sofreu === 'home' ? -1 : 1), d = Math.hypot(this.dono.x - x, this.dono.z - L / 2);
      if (TELEPORTE_ANTIGO && !CORTE_NA_SAIDA) { this.dono.x = x; this.dono.z = L / 2; }
      else if (d > 2.2 && CORTE_NA_SAIDA) {
        this.dono.x = this.dono.px = x; this.dono.z = this.dono.pz = L / 2; this.dono.vx = this.dono.vz = 0; this.marcarCorte(true);
      } else if (d > BOLA_PERTO) {
        this.dono.vmax = Math.max(this.dono.vmax, Math.min(this.sprint(), vmaxDe(this.dono.f) * 1.25));
        const chega = this.tempoAte(this.dono, this.bola) + 0.4;
        this.proxToque = this.t + Math.max(1.2, chega);
        // (com o diretor, a ponte cobre a corrida e a entrada corta pra posse: o quadro não espera)
        if (!semEspera) this.saidaAte = Math.max(this.saidaAte, this.t + Math.min(3, chega));
      }
    }
    this.sons.push('apito');
  }

  /** Faixa do campo onde o time com a bola joga agora (o momento do plano empurra). */
  private zonaDeJogo(lado: 'home' | 'away'): number {
    return xDaZona(this, lado);
  }

  /**
   * Fôlego do servidor (Fase 2): o anel de cada ficha e o passo dela seguem o
   * cansaço que o motor contou — quem correu o jogo todo chega mais devagar.
   */
  aplicarFolego(folego: Record<string, number>): void {
    for (const c of this.corpos) {
      const f = folego[c.f.id];
      if (typeof f !== 'number' || !Number.isFinite(f) || f === c.f.fadiga) continue;
      c.f = { ...c.f, fadiga: lim(f, 0, 100) };
      if (!c.alvo) c.vmax = vmaxDe(c.f);
    }
  }

  private toqueAmbiente(): void {
    // Com as jogadas do motor, o campo não inventa toque: quem está com a bola segura
    // até a próxima posse (que já diz o que ele fez com ela).
    if (this.temJogadas) { this.proxToque = this.t + 1; return; }
    const lado = this.posse;
    const outro = lado === 'home' ? 'away' : 'home';
    const daVez = this.dono && this.dono.f.lado === lado ? this.dono : this.maisPerto(lado, this.bola.x, this.bola.z, false);
    if (!daVez) return;
    // Roubada ambiente (só plano antigo, sem fluxo): quem domina perde menos a bola.
    const dominio = lado === 'home' ? this.momento : 100 - this.momento;
    if (!this.posseDoPlano && this.rnd() < 0.2 - dominio * 0.0012) {
      const ladrao = this.maisPerto(outro, this.bola.x, this.bola.z, true);
      if (ladrao) {
        ladrao.alvo = { x: this.bola.x, z: this.bola.z };
        // (LEGACY 5 · F1: com o bote antes da troca)
        this.depois(0.3, () => { if (this.dono && this.dono.f.lado !== outro) this.gesto(ladrao, this.qualBote(ladrao, this.dono)); });
        this.depois(0.6, () => { ladrao.alvo = null; this.dono = ladrao; this.posse = outro; this.sons.push('roubada'); });
        this.proxToque = this.t + 1.8;
        return;
      }
    }
    // Fase 12: o portador DECIDE pelo perfil (encarar, inverter, profundidade, tocar curto).
    if (!decidirToque(this, daVez)) this.proxToque = this.t + 1;
  }

  // ── bola, câmera, assinaturas ────────────────────────────────────────────

  /** A bola vai até o ponto rolando/voando (no máximo `vel` m/s) — nunca aparece lá. Devolve quanto leva (s). */
  levarBola(p: Ponto, vel = BOLA_ROLA, altura?: number): number {
    const d = Math.hypot(p.x - this.bola.x, p.z - this.bola.z);
    this.dono = null;
    this.vooEspera = null; // a bola foi levada pra outro lugar (cobrança, falta): chute velho na fila não sai mais
    if (d < 1.2) { this.voo = null; this.bola = { x: p.x, z: p.z, h: 0 }; return 0; }
    // Longe demais pro passo pedido: vira um chutão (nunca mais de 1,6 s com a bola no ar).
    const dur = Math.min(Math.max(0.3, d / vel), Math.max(1.6, d / BOLA_MAX));
    this.voo = { x0: this.bola.x, z0: this.bola.z, x1: p.x, z1: p.z, t: 0, dur, altura: altura ?? Math.min(1.6, d * 0.03), para: null, fixo: true, rola: true };
    return dur;
  }

  /** Corre até o ponto pra chegar no prazo (s), no limite de um sprint — ninguém aparece no lugar. */
  correr(c: Corpo, p: Ponto, prazo: number): void {
    c.alvo = { x: lim(p.x, 0.6, C - 0.6), z: lim(p.z, 0.6, L - 0.6) };
    const d = Math.hypot(c.alvo.x - c.x, c.alvo.z - c.z);
    c.vmax = lim(d / Math.max(0.3, prazo * 0.8), vmaxDe(c.f), this.sprint());
  }

  /**
   * Onde `c` consegue estar daqui a `seg` segundos correndo pro ponto (até um sprint). O passe mira AQUI: a bola
   * chega junto com quem recebe, em vez de pousar num ponto vazio e rolar sozinha até ele.
   */
  alcance(c: Corpo, p: Ponto, seg: number): Ponto {
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    // O que ele corre de verdade em `seg` s: sai da velocidade que já tem na direção do ponto e acelera (10 m/s²,
    // o mesmo de moverCorpo) até o sprint — antes contava o sprint desde o primeiro instante e a bola pousava
    // longe do pé dele num passe curto.
    const t = Math.max(0, seg);
    const v0 = d > 1e-6 ? Math.max(0, (c.vx * (p.x - c.x) + c.vz * (p.z - c.z)) / d) : 0;
    const vm = this.sprint() * 0.85, tAcel = Math.max(0, (vm - v0) / 10);
    const corre = t <= tAcel ? v0 * t + 5 * t * t : v0 * tAcel + 5 * tAcel * tAcel + vm * (t - tAcel);
    const vai = Math.min(d, Math.max(0, corre - 0.5));
    return d < 1e-6 ? { x: c.x, z: c.z } : { x: c.x + ((p.x - c.x) / d) * vai, z: c.z + ((p.z - c.z) / d) * vai };
  }

  /** O alvo que o passe deu a quem recebe (o ponto do pouso): solto quando a bola pousa ou outro passe sai. */
  private alvoDoPasse: { c: Corpo; a: Ponto } | null = null;
  private soltarAlvoDoPasse(): void {
    const p = this.alvoDoPasse;
    if (p && p.c.alvo === p.a) { p.c.alvo = null; this.passoNormal(p.c); }
    this.alvoDoPasse = null;
  }

  /** Em quantos segundos `c` chega a 1 m do ponto correndo (a mesma física de moverCorpo, sem os outros). */
  tempoAte(c: Corpo, p: Ponto): number {
    let x = c.x, z = c.z, vx = c.vx, vz = c.vz;
    for (let i = 0; i < 25; i++) {
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      if (d <= 1) return i * DT;
      const v = Math.min(c.vmax, Math.sqrt(2 * 7 * Math.max(0, d - 0.15)));
      let ax = (dx / d) * v - vx, az = (dz / d) * v - vz;
      const m = Math.hypot(ax, az), A = 10 * DT;
      if (m > A) { ax = (ax / m) * A; az = (az / m) * A; }
      vx += ax; vz += az; x += vx * DT; z += vz * DT;
    }
    return 2.5;
  }

  /** Quando foi o último corte de transmissão (o palco escurece a tela por um instante). */
  corteEm = -1;
  /** O último corte foi com a bola EM JOGO? (só bola parada / reinício podem cortar — a régua confere.) */
  corteEmJogo = false;
  montandoBolaParada = false;
  /** Quantos cortes já houve (dois no mesmo instante — a saída do 2º tempo e a entrada do diretor — contam dois). */
  cortesN = 0;
  marcarCorte(daPonte = false): void {
    this.bolaVh = 0;
    this.cortesN++;
    this.corteEm = this.t;
    this.corteEmJogo = !daPonte && !this.montandoBolaParada && this.posicionados.size === 0 && this.t >= this.reinicioAte;
  }

  /**
   * CORTE DE TRANSMISSÃO — só com a bola FORA DE JOGO (bola parada sendo armada), como na TV: quem não chega
   * correndo no prazo (o cobrador a 60 m da bandeirinha) aparece a `perto` metros do lugar e corre o resto à
   * vista. O palco escurece a tela por um instante: é um corte, não um teletransporte no meio da jogada.
   */
  cortar(c: Corpo, p: Ponto, perto: number): void {
    if (this.expulsos.has(c)) return;
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    if (d <= perto) return;
    const k = perto / d;
    c.x = c.px = p.x + (c.x - p.x) * k;
    c.z = c.pz = p.z + (c.z - p.z) * k;
    c.vx = c.vz = 0;
    this.marcarCorte();
  }

  /**
   * A bola da bola parada (fora de jogo) vai pro lugar da cobrança: rolando, se chega no prazo; senão entra
   * no corte de transmissão (a tela escurece) já no lugar — nunca é cobrada de onde ainda estava rolando.
   */
  bolaPraCobranca(p: Ponto, _prazo: number): void {
    // BOLA FANTASMA NO 2D (27/11): a bola rolava sozinha até o lugar da cobrança e ficava lá, sem ninguém, até o
    // cobrador chegar. Agora é como na TV: um corte só (a bola está fora de jogo) e a imagem volta com a bola no
    // lugar e o cobrador nela (cobradorNaBola / bolaParada). Bola já no lugar (a 1,2 m): nem corta.
    this.levarBola(p);
    if (this.voo) { this.voo = null; this.bola = { x: p.x, z: p.z, h: 0 }; this.pbola = { ...this.bola }; this.marcarCorte(); }
  }

  /**
   * QUEM COBRA ESTÁ NA BOLA (27/11): lateral, tiro de meta, falta, impedimento — a bola está FORA DE JOGO. O cobrador
   * corre até ela se chega no prazo; senão entra o corte de transmissão (a tela escurece) e ele aparece a 1 m dela.
   * Devolve o ponto onde ele fica (a bola sai do pé dele).
   */
  /** Quem vai cobrar o lateral, o ponto atrás da linha e até quando o ponto manda nele. */
  private indoProLateral: { c: Corpo; p: Ponto; ate: number } | null = null;
  cobradorNaBola(c: Corpo, bola: Ponto, prazo: number, lado: 'home' | 'away'): Ponto {
    // LATERAL (10/12, anotação do fundador: "cobrando lateral fora da linha, quase dentro de campo"): quem cobra fica
    // ATRÁS da linha lateral, de frente pro campo — antes ficava 0,9 m ao lado da bola, dentro do campo.
    const lateral = bola.z <= 1 || bola.z >= L - 1;
    const atras = lateral ? { x: lim(bola.x, 0.3, C - 0.3), z: bola.z < L / 2 ? -FORA_DA_LINHA : L + FORA_DA_LINHA }
      : { x: lim(bola.x - (lado === 'home' ? 0.9 : -0.9), 0.3, C - 0.3), z: bola.z };
    // Com a bola parada no lugar e ninguém nela, a bola fica sozinha na tela: o corte já traz o cobrador junto dela.
    const d = Math.hypot(c.x - atras.x, c.z - atras.z);
    // TELEPORTE NO CORTE (13/12, bateria do corpo): quem chega correndo no prazo (o goleiro a 6–9 m da marca do tiro de
    // meta) NÃO entra pelo corte — ia aparecer na bola no clarão, sozinho (o 3D o via pular de lugar). Corre à vista.
    // (quem está ATRÁS da linha de fundo — o goleiro que foi atrás da bola que saiu — entra pelo corte: andando de lá ele
    // contorna a rede, e o 3D, que não deixa o corpo cruzar o pano, o empurrava 2,5 m de lado num quadro)
    const atrasDoFundo = c.x < 0.3 || c.x > C - 0.3;
    const ate = this.alcance(c, atras, prazo), chega = !TELEPORTE_ANTIGO && !atrasDoFundo && Math.hypot(ate.x - atras.x, ate.z - atras.z) <= (lateral ? 0.6 : 1.2);
    if ((lateral ? d > 1.2 : d > 2.2) && !chega) this.cortar(c, atras, lateral ? 0 : 1);
    this.correr(c, atras, prazo);
    // (o alvo é dele até a cobrança: a forma e a jogada não o puxam de volta pro campo no meio do caminho)
    if (lateral) { c.alvo = { ...atras }; this.indoProLateral = { c, p: atras, ate: this.t + prazo + 0.8 }; }
    return atras;
  }

  /** A bola foi pra fora / pro lugar da cobrança: com alguém no pé dela sai voando; sem ninguém, é corte de TV. */
  bolaParaFora(p: Ponto, dur: number, altura: number): number {
    if (this.peNaBola(this.dono)) {
      this.vooEspera = null;
      // (não é um passe: é a bola saindo de campo depois do último toque)
      // (estudo da cronologia 15/12: com quem bateu — antes a bola saía sem dono e o 3D não mostrava o toque)
      this.voo = { x0: this.bola.x, z0: this.bola.z, x1: p.x, z1: p.z, t: 0, dur, altura, para: null, de: this.dono ?? undefined, fixo: true, rola: true };
      this.dono = null;
      return dur;
    }
    this.voo = null; this.vooEspera = null; this.dono = null;
    this.bola = { x: p.x, z: p.z, h: 0 }; this.pbola = { ...this.bola };
    this.marcarCorte();
    return 0;
  }

  /** De volta ao passo de sempre (o da ficha, com o cansaço). */
  /**
   * NINGUÉM ENTRA NO OUTRO (P1 da bateria, 27/11: no duelo do meio-campo dois corpos se cruzavam — no 3D um atravessa
   * o outro): depois de todos andarem, quem ficou a menos de 0,7 m é afastado até 0,7 m (metade pra cada um; quem
   * está com a bola cede menos). Correção de centímetros por décimo — nunca um salto.
   */
  private separar(): void {
    const MIN = 0.7;
    const vivos = this.corpos.filter((c) => !this.expulsos.has(c));
    for (let i = 0; i < vivos.length; i++) {
      for (let j = i + 1; j < vivos.length; j++) {
        const a = vivos[i]!, b = vivos[j]!;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d >= MIN) continue;
        const ux = d > 1e-3 ? dx / d : 1, uz = d > 1e-3 ? dz / d : 0, falta = Math.min(0.3, MIN - d);
        const ka = a === this.dono ? 0.2 : b === this.dono ? 0.8 : 0.5;
        // (o empurrão nunca tira ninguém do campo: a bateria viu um ponta empurrado pra fora na bandeirinha)
        a.x = lim(a.x - ux * falta * ka, -1.2, C + 1.2); a.z = lim(a.z - uz * falta * ka, -1.2, L + 1.2);
        b.x = lim(b.x + ux * falta * (1 - ka), -1.2, C + 1.2); b.z = lim(b.z + uz * falta * (1 - ka), -1.2, L + 1.2);
      }
    }
  }

  /** O sprint de agora (m/s): de gente no jogo; o antigo na jogada do gol. */
  sprint(): number { return this.comHora() ? VMAX_SPRINT_GOL : VMAX_SPRINT; }

  passoNormal(c: Corpo): void {
    c.vmax = vmaxDe(c.f);
  }

  passar(para: Corpo, dur: number, altura: number): void {
    this.ultimoPassador = this.dono;
    this.lancar({ x0: this.bola.x, z0: this.bola.z, x1: para.x, z1: para.z, t: 0, dur, altura, para }, this.dono);
  }

  /**
   * NINGUÉM CHUTA O AR (27/11 — "a bola anda sozinha"): todo chute sai do PÉ de alguém.
   *  - a bola ainda está no ar (o passe anterior não chegou): o chute espera ela pousar no pé de quem recebe;
   *  - ninguém está na bola: quem vai chutar corre até ela e só então solta (no máximo 1,5 s esperando).
   * O voo sai de onde a bola estiver na hora (x0/z0 são refeitos).
   */
  /** Os chutes pedidos que esperam o pé (em ORDEM: a ponte antes do passe, o passe antes do chute). */
  chutes: { v: Voo; quem: Corpo | null; desde: number; buscou?: Corpo; pe: number; espera: number; escolhido?: Corpo | null; /** LEGACY 5 · F3: quando quem bate chegou na bola */ naBolaDesde?: number }[] = [];
  /** O próximo chute esperando (null = nenhum). Atribuir null cancela todos. */
  get vooEspera(): { v: Voo; quem: Corpo | null; desde: number; buscou?: Corpo; pe: number; espera: number } | null { return this.chutes[0] ?? null; }
  set vooEspera(v: null) { for (const c of this.chutes) if (c.buscou) c.buscou.alvo = null; this.chutes = []; }
  /** `pe`: a que distância vale como "na bola" (bola parada: o cobrador toma distância pra bater — até 4 m). */
  lancar(v: Voo, quem: Corpo | null = null, pe = PE_NA_BOLA, espera = 2): void {
    // MATCH DIRECTOR 2.0 — S1, o CHUTE FANTASMA da jogada gravada (28/11: 18% dos toques com hora saíam com quem bate
    // a mais de 2 m da bola). A jogada com hora não espera o pé (`Infinity`) — mas quem CHEGA na bola em até 1,6 s
    // vale esperar: a bola sai do pé dele, um instante depois. Mais longe que isso, sai na hora. (Etapa 6: era 0,8 s; com
    // a jogada encadeada — encenacao.ts, `aposOAnterior` — a espera empurra o resto da jogada junto, sem atropelar.)
    if (pe === Infinity && (this.gravando || this.lanceDeGol) && quem && !v.rola && !this.expulsos.has(quem) && !globalThis.process?.env?.SEM_S1) {
      const d = Math.hypot(quem.x - this.bola.x, quem.z - this.bola.z);
      const t = d > PE_NA_BOLA ? this.tempoAte(quem, this.bola) : 0;
      if (d > PE_NA_BOLA && t <= ESPERA_DO_PE_NO_GOL_S) { pe = PE_NA_BOLA; espera = t + 0.15; }
    }
    // LEGACY 5 · F3: com o 3D em cena, o toque com hora de quem JÁ está na bola também passa pela fila — espera o preparo
    // do pé (PREPARO_DO_PE_S) com a agenda mostrando o toque (antes saía no mesmo passo: o passe sem preparo).
    // (ciclo 2: o mesmo pro toque da ponte e de toda jogada com hora — `comHora` soltava no mesmo passo quem já estava na bola)
    let segura = false;
    if ((pe === Infinity || (F3_PONTE && this.comHora() && this.bola.h < 0.6)) && this.preparoDoCorpo && quem && !v.rola && !this.expulsos.has(quem) && Math.hypot(quem.x - this.bola.x, quem.z - this.bola.z) <= PE_NA_BOLA && !globalThis.process?.env?.SEM_F3_FILA) { pe = PE_NA_BOLA; espera = Math.max(pe === Infinity ? 0 : espera, PREPARO_DO_PE_S + 0.1); segura = true; }
    // espera = quanto o chute aguarda o pé (o lance encenado tem tempo contado: 0,5 s, e não espera quem está longe).
    // CORPO PRONTO PRO CHUTE (P1 27/11): fora da jogada com hora, quem vai bater e ainda não tinha a mira (o corpo
    // virado pra outro lado) ganha um décimo na fila — a mira chega nele e o 3D vira o corpo antes do golpe.
    // MATCH DIRECTOR 2.0: com o 3D em cena (`preparoDoCorpo`), todo toque fora da hora espera esse décimo — a agenda
    // mostra o toque e o corpo prepara o gesto (sem ele, o passe saía no mesmo passo: o chute sem preparo).
    const pronto = !segura && (pe === Infinity || this.comHora()) || !quem || (!this.preparoDoCorpo && this.miraAgora()?.id === quem.f.id);
    if (pronto && !this.voo && !this.chutes.length && (pe === Infinity || this.peNaBola(quem, pe))) {
      // Sai do pé de quem ESTÁ na bola: o pedido, se está nela; senão quem está (do time dele, de preferência).
      const d = (c: Corpo) => Math.hypot(c.x - this.bola.x, c.z - this.bola.z);
      const naBola = (lado?: string) => this.corpos.filter((c) => !this.expulsos.has(c) && (!lado || c.f.lado === lado) && d(c) <= PE_NA_BOLA).sort((a, b) => d(a) - d(b))[0];
      // (nunca o rival: com a bola ainda no alcance dele, quem bate é o pedido)
      const de = !quem ? naBola() ?? null : d(quem) <= Math.max(pe === Infinity ? BOLA_PERTO : pe, BOLA_PERTO) ? quem : naBola(quem.f.lado) ?? quem;
      this.dono = null;
      this.voo = { ...v, x0: this.bola.x, z0: this.bola.z, t: 0, de };
      return;
    }
    // Espera na fila: o tempo de espera conta a partir de quando ele vira o próximo (desde < 0 até lá).
    this.chutes.push({ v, quem, desde: this.chutes.length ? -1 : this.t, pe, espera });
  }

  toque: { seq: number; id: string | null; x: number; z: number; x1?: number; z1?: number; forca?: number; chute?: boolean } = { seq: 0, id: null, x: 0, z: 0 };
  /** Diagnóstico: quando e pra quem a última bola pousou. */
  pousouEm = -1;
  pousouPara: Corpo | null = null;
  /** Quem corre pra bola solta (ninguém com ela, nada no ar): o mais perto do time que tem a posse. */
  buscador: Corpo | null = null;
  private semBuscarFora = typeof process !== 'undefined' && !!process.env?.SEM_BUSCAR_FORA;
  /**
   * BOLA SOLTA NÃO FICA SOZINHA (27/11): bola em jogo, no chão, sem dono e sem chute pendente — o mais perto do
   * time da posse vai nela e fica com ela quando chega. (Com dono longe, o próprio dono vai: alvoDaForma.)
   */
  private buscarBolaSolta(): void {
    this.buscador = null;
    // (bola fora de jogo — reinício em curso: quem cobra já está indo nela)
    if (this.voo || this.dono || this.vooEspera || this.festa || this.t < this.entradaAte || this.posicionados.size || this.t < this.reinicioAte) return;
    const b = this.bola;
    if (b.x < 0 || b.x > C || b.z < 0 || b.z > L) {
      // F7 ciclo 3: a bola saiu e o reinício ainda não foi montado — o mais perto (o goleiro, no tiro de meta) já vai
      // buscá-la, em vez de todo mundo parado olhando a bola atrás da linha.
      if (this.semBuscarFora) return;
      const f = this.corpos.filter((c) => !this.expulsos.has(c)).map((c) => ({ c, d: Math.hypot(c.x - b.x, c.z - b.z) })).sort((p, q) => p.d - q.d)[0];
      if (f && f.d < 30 && f.d > 1.5) this.buscador = f.c;
      return;
    }
    const c = this.maisPerto(this.posse, b.x, b.z, Math.abs(b.x - (this.posse === 'home' ? 0 : C)) > 18);
    if (!c) return;
    if (Math.hypot(c.x - b.x, c.z - b.z) <= PE_NA_BOLA) { this.dono = c; return; }
    this.buscador = c;
  }

  /** Alguém (de preferência `quem`) está com o pé na bola? */
  private peNaBola(quem: Corpo | null, pe = PE_NA_BOLA): boolean {
    if (quem && Math.hypot(quem.x - this.bola.x, quem.z - this.bola.z) <= pe) return true;
    // Alguém DO TIME de quem toca na bola (o rival colado nela não dá o passe por ele — 27/11: o corpo errado chutava).
    // ETAPA 6: o filtro do time faltava — com um RIVAL na bola, o passe saía na hora do pé de quem estava a 10 m dela
    // (o "chute fantasma" fora da jogada do gol). Sem `quem`, qualquer um na bola serve (o toque sai do pé dele).
    return this.corpos.some((c) => !this.expulsos.has(c) && (!quem || c.f.lado === quem.f.lado) && Math.hypot(c.x - this.bola.x, c.z - this.bola.z) <= PE_NA_BOLA);
  }

  /**
   * Onde a bola do voo `v` vai pousar de verdade (a mesma conta de moverBola no 1º décimo): o passe fixo pra alguém
   * pousa onde ele ALCANÇA — a mira do corpo de quem chuta aponta pra lá, não pro ponto do plano.
   */
  destino(v: Voo): Ponto {
    if (v.para && !v.fixo) return { x: v.para.x, z: v.para.z };
    if (!v.para || this.expulsos.has(v.para)) return { x: v.x1, z: v.z1 };
    const r = this.alcance(v.para, { x: v.x1, z: v.z1 }, v.dur + (this.comHora() ? 0 : 1.0));
    const ax = v.x1 - this.bola.x, az = v.z1 - this.bola.z, bx = r.x - this.bola.x, bz = r.z - this.bola.z;
    const cos = (ax * bx + az * bz) / Math.max(1e-6, Math.hypot(ax, az) * Math.hypot(bx, bz));
    return Math.hypot(r.x - v.x1, r.z - v.z1) > 0.5 && (Math.hypot(bx, bz) < 2 || cos > 0 || v.ponte) ? r : { x: v.x1, z: v.z1 };
  }

  /**
   * QUEM BATE o chute da fila (27/11, 2ª bateria: "chute sem ninguém no pé"): quem está COM O PÉ na bola, se há
   * alguém do time que toca; senão quem CHEGA NELA PRIMEIRO desse time — o pedido tem 0,4 s de preferência (é ele que
   * o plano escolheu; mas o que estava a 10 m não toca uma bola que o companheiro alcança antes).
   */
  private quemBate(e: { v: Voo; quem: Corpo | null }): Corpo | null {
    const pedido = e.quem && !this.expulsos.has(e.quem) ? e.quem : null;
    const lado = pedido?.f.lado ?? e.v.para?.f.lado ?? this.dono?.f.lado ?? this.posse;
    const d = (c: Corpo) => Math.hypot(c.x - this.bola.x, c.z - this.bola.z);
    if (pedido && d(pedido) <= PE_NA_BOLA) return pedido;
    if (this.dono && this.dono.f.lado === lado && d(this.dono) <= PE_NA_BOLA) return this.dono;
    let melhor = pedido, tm = pedido ? this.tempoAte(pedido, this.bola) - 0.4 : Infinity;
    for (const c of this.corpos) {
      if (c === pedido || c.f.lado !== lado || this.expulsos.has(c) || d(c) > 18) continue;
      if (c.f.slot === 'gol' && pedido?.f.slot !== 'gol') continue;
      const t = d(c) <= PE_NA_BOLA ? 0 : this.tempoAte(c, this.bola);
      if (t < tm) { tm = t; melhor = c; }
    }
    return melhor ?? this.dono;
  }

  /** O chute que esperava: sai quando a bola pousou e alguém chegou nela (ou o tempo acabou). */
  private soltarChute(): void {
    const e = this.chutes[0];
    // A espera pelo pé conta a partir de quando a bola POUSA (antes contava com ela no ar e, ao pousar, já tinha
    // acabado: o chute saía na hora, com quem ia tocar ainda a metros dela).
    if (e && this.voo) { e.desde = -1; return; }
    if (!e) return;
    if (e.desde < 0) e.desde = this.t;
    // (entrou na fila agora: espera um décimo — o quadro mostra a mira e o corpo vira antes do golpe; fora do gol)
    if (e.pe !== Infinity && !this.comHora() && this.t - e.desde < DT * 0.5) { e.escolhido = this.quemBate(e); return; }
    // Quem a mira mostrou continua sendo quem bate, se está na bola (a escolha não troca de um décimo pro outro).
    const esc = e.escolhido && !this.expulsos.has(e.escolhido) && Math.hypot(e.escolhido.x - this.bola.x, e.escolhido.z - this.bola.z) <= PE_NA_BOLA ? e.escolhido : null;
    const quem = esc ?? this.quemBate(e);
    e.escolhido = quem;
    const esperou = this.t - e.desde;
    // Fora da jogada do gol (que tem hora), quem está CORRENDO pra bola e chega em até 1,2 s ganha esse tempo a mais:
    // o toque sai do pé dele, não de um gramado vazio.
    const chegaJa = quem && !this.comHora() && this.tempoAte(quem, this.bola) <= 1.2 && esperou < e.espera + 1.2;
    // ETAPA 6: com um RIVAL na bola (o plano diz que a bola é nossa), o passe espera o nosso pé só se ele chega logo
    // (`ESPERA_COM_RIVAL_NA_BOLA_S`). Esperar mais segurava o contra-ataque, e o perigo da linha rompida não vinha
    // nos 4 s seguintes (régua da leitura). Mais longe que isso, sai como antes.
    const rivalNaBola = !!quem && this.corpos.some((c) => !this.expulsos.has(c) && c.f.lado !== quem.f.lado && Math.hypot(c.x - this.bola.x, c.z - this.bola.z) <= PE_NA_BOLA);
    const desisteDoPe = rivalNaBola && this.tempoAte(quem!, this.bola) > ESPERA_COM_RIVAL_NA_BOLA_S;
    if (e.pe !== Infinity && !desisteDoPe && !this.peNaBola(quem, e.pe) && (esperou < e.espera || chegaJa)) {
      // Quem busca mudou: o anterior volta pro jogo (senão ficava preso no alvo velho).
      if (e.buscou && e.buscou !== quem) { e.buscou.alvo = null; this.passoNormal(e.buscou); }
      if (quem) {
        quem.alvo = { x: this.bola.x, z: this.bola.z }; e.buscou = quem;
        // vai na bola no pique (sem passar do sprint de gente)
        quem.vmax = Math.max(quem.vmax, Math.min(this.sprint(), vmaxDe(quem.f) * 1.3));
      }
      return;
    }
    // LEGACY 5 · F3: com o 3D em cena, quem chegou na bola segura o toque PREPARO_DO_PE_S — a agenda já mostra o toque e o
    // corpo faz o preparo inteiro (antes a bola saía no passo seguinte: o 3D sabia 0,07 s antes e o pé batia no vazio).
    if (this.preparoDoCorpo && e.pe !== Infinity && quem && this.peNaBola(quem, e.pe)) {
      if (e.naBolaDesde === undefined) e.naBolaDesde = this.t;
      if (this.t - e.naBolaDesde < PREPARO_DO_PE_S - 1e-6) return;
    }
    if (e.buscou) { e.buscou.alvo = null; this.passoNormal(e.buscou); }
    this.chutes.shift();
    this.dono = null;
    this.voo = { ...e.v, x0: this.bola.x, z0: this.bola.z, t: 0, de: quem };
  }

  /** A linha do impedimento de quem tem a posse (x em metros), ou null quando não vale (bola parada, festa, chute). */
  private linhaDoImpedimento(): number | null {
    if (SEM_IMPEDIMENTO || this.festa || this.posicionados.size || this.cobranca || this.voo?.chute || this.t < this.entradaAte) return null;
    const lado = this.posse, dir = lado === 'home' ? 1 : -1;
    let a = -Infinity, b = -Infinity; // os dois rivais mais adiantados no sentido do ataque (a ≥ b)
    for (const o of this.corpos) {
      if (o.f.lado === lado || this.expulsos.has(o)) continue;
      const v = o.x * dir;
      if (v > a) { b = a; a = v; } else if (v > b) b = v;
    }
    const meio = (C / 2) * dir, bola = this.bola.x * dir;
    return Math.max(b, bola, meio) * dir;
  }
  /** Velocidade vertical da bola fora de voo (m/s, + pra cima). */
  private bolaVh = 0;
  /** O voo é pelo alto (parábola da gravidade) ou rasteiro (rola no chão)? */
  private vooAlto(v: Voo): boolean { return v.altura > 0.6 || (v.h1 ?? 0) > 0.5 || (v.h0 ?? 0) > 0.5; }
  /**
   * O topo da parábola: o da gravidade pro tempo de voo (g·T²/8), no máximo 1,6× a altura que o lance pediu — o voo que
   * espera quem recebe (2–4 s) subia 10–20 m; assim o cruzamento sobe até ~3,8 m, o lançamento até ~2 m, e o passe
   * curto e forte fica baixo (a gravidade manda).
   */
  private topoDoVoo(v: Voo): number { return Math.min((G * v.dur * v.dur) / 8, 1.6 * Math.max(0.8, v.altura)); }
  /** Um décimo de queda livre: a bola cai, quica e para no chão. */
  private cair(restituicao: number): number {
    if (SEM_GRAVIDADE) { this.bolaVh = 0; return 0; }
    if (this.bola.h <= 0 && this.bolaVh <= 0) { this.bolaVh = 0; return 0; }
    this.bolaVh -= G * DT;
    let h = this.bola.h + this.bolaVh * DT;
    if (h <= 0) { h = 0; this.bolaVh = this.bolaVh < -2 ? -this.bolaVh * restituicao : 0; }
    return h;
  }
  private moverBola(): void {
    this.soltarChute();
    if (this.voo) {
      const v = this.voo;
      // Nenhuma bola mais rápida que um chute forte: o voo curto demais pra distância ganha o tempo que falta.
      if (v.t === 0) {
        // (quem bateu: o 3D anima ele — antes animava quem estava com a bola, que no toque da fila era outro)
        { const d = this.destino(v); this.toque = { seq: this.toque.seq + 1, id: v.de?.f.id ?? null, x: v.x0, z: v.z0, x1: d.x, z1: d.z, forca: forcaDoToque(v.x0, v.z0, v.x1, v.z1, !!v.chute, v.altura), chute: !!v.chute }; }
        this.marcarToqueFeito(v.de ?? null);
        // BOLA FANTASMA (27/11): o passe pousa NO PÉ de quem recebe. Se ele não chega ao ponto a tempo, a bola
        // pousa onde ele alcança — nunca num gramado vazio, rolando sozinha até ele depois.
        if (v.para && v.fixo && !this.expulsos.has(v.para)) {
          // O ponto do plano é a INTENÇÃO (o placar não depende dele); a bola no pé é o que o olho cobra: ela pousa
          // onde ele alcança — e o próximo toque sai do pé dele, não de um gramado vazio.
          // Fora da jogada do gol, o passe pode demorar até 1 s a mais (um passe mais macio) pra quem recebe chegar
          // nele — a bateria de 27/11 mostrou o passe pousando com ele a 10+ m, correndo atrás.
          // (FOLGA_DO_PASSE_S: medida na Fase 2, 09/12)
          const folga = this.comHora() ? 0 : this.semAntecipacao ? 1.0 : FOLGA_DO_PASSE_S;
          const r = this.alcance(v.para, { x: v.x1, z: v.z1 }, v.dur + folga);
          const k = Math.hypot(r.x - v.x1, r.z - v.z1);
          // ...mas nunca PRA TRÁS de quem chuta (27/11: "o atacante de frente chutou uma bola que foi pra trás"):
          // se o pé de quem recebe fica a mais de 90° da direção do passe, a bola vai ao ponto e ele ataca a bola.
          const ax = v.x1 - v.x0, az = v.z1 - v.z0, bx = r.x - v.x0, bz = r.z - v.z0;
          const cos = (ax * bx + az * bz) / Math.max(1e-6, Math.hypot(ax, az) * Math.hypot(bx, bz));
          if (k > 0.5 && (Math.hypot(bx, bz) < 2 || cos > 0 || v.ponte)) { v.x1 = r.x; v.z1 = r.z; }
          // BOLA FANTASMA NO 2D (fundador 27/11): quem recebe corre PRO PONTO ONDE A BOLA POUSA, no tempo do voo —
          // antes corria pro ponto do plano no passo dele e chegava atrasado (a bola parava sozinha e o próximo
          // toque saía de um gramado vazio). Depois do pouso, a jogada manda nele de novo.
          const ate = { x: v.x1, z: v.z1 };
          this.soltarAlvoDoPasse();
          if (Math.hypot(ate.x - v.para.x, ate.z - v.para.z) > 0.6) { this.correr(v.para, ate, v.dur); this.alvoDoPasse = { c: v.para, a: v.para.alvo! }; }
          // Quanto ele leva DE VERDADE pra chegar ali (a corrida simulada: aceleração, frenagem, o passo dele): a bola
          // leva o mesmo — chega junto com ele, não 2–5 m antes (no máximo 0,35 s a mais que o passe pedia).
          // ETAPA 6: na jogada do gol também (até 1,2 s): a jogada é encadeada, o que vem depois espera este passe pousar.
          const chega = this.tempoAte(v.para, ate);
          // (na jogada do gol, a folga nunca deixa a bola mais lenta que um passe de verdade: ≥ 10 m/s)
          const tetoDoGol = Math.max(v.dur, Math.hypot(v.x1 - v.x0, v.z1 - v.z0) / PASSE_MAIS_LENTO_NO_GOL);
          if (chega > v.dur) v.dur = Math.min(chega, this.gravando ? Math.min(v.dur + FOLGA_DO_PASSE_NO_GOL_S, tetoDoGol) : v.dur + Math.max(0.35, folga));
        }
        v.dur = Math.max(v.dur, Math.hypot(v.x1 - v.x0, v.z1 - v.z0) / (v.chute ? BOLA_CHUTE : v.ponte ? BOLA_PONTE : BOLA_MAX));
        // Saiu da MÃO (lateral, goleiro): a bola parte da altura das mãos, não do chão.
        if (v.h0 === undefined && this.bola.h > 0.5) v.h0 = this.bola.h;
        // O jeito de quem soltou vale só pra este toque (o 3D ainda lê por meio segundo; o próximo é com o pé).
        for (const [c, j] of this.jeitos) if (Math.hypot(c.x - v.x0, c.z - v.z0) < 2.5) j.ate = Math.min(j.ate, this.t + 0.5);
      }
      v.t += DT;
      if (v.para && !v.fixo && !v.mergulho) { v.x1 = v.para.x; v.z1 = v.para.z; }
      // (o mergulho: a bola vai aonde a mão do clipe chega, relativo ao goleiro — ele mergulha de frente pro campo — e fica no
      // lado dela, onde a mão dele chega)
      else if (v.para && v.mergulho) { v.x1 = v.para.x + (v.para.f.lado === 'home' ? 1 : -1) * v.mergulho.frente; v.z1 = lim(v.para.z + v.mergulho.lado, 0.5, L - 0.5); }
      // Quem recebe não larga o passe no meio (a posse seguinte limpava os alvos e ele parava a 10 m do pouso): sem
      // alvo com a bola no ar, volta a correr pro ponto onde ela cai.
      else if (v.para && v.fixo && !v.para.alvo && !v.chute && !this.expulsos.has(v.para) && v.t < v.dur) {
        this.correr(v.para, { x: v.x1, z: v.z1 }, Math.max(0.2, v.dur - v.t));
        this.alvoDoPasse = { c: v.para, a: v.para.alvo! };
      }
      const e = Math.min(1, v.t / v.dur);
      // A BOLA ENCONTRA O PÉ (27/11): no último terço do voo, se quem recebe está a até 6 m de onde ela ia pousar,
      // ela termina no pé dele — como o passe bem dado. Antes pousava no ponto e ele chegava 2–5 m depois; o toque
      // seguinte saía de um gramado vazio (a bola fantasma do 2D).
      // A correção de rota é um DESVIO somado à reta do voo, que anda no máximo 0,45 m por décimo (nunca um salto; a
      // reta em si continua no tempo que o voo pediu — o chute chega no gol na hora certa).
      let ox = 0, oz = 0;
      if (v.para && v.fixo && e > 0.2 && v.dur >= 0.4 && !this.expulsos.has(v.para)) {
        const pe = { x: v.para.x + (v.para.f.lado === 'home' ? 0.5 : -0.5), z: v.para.z };
        const falta = Math.hypot(pe.x - v.x1, pe.z - v.z1);
        const max = Math.min(6, 8 * v.dur);
        if (falta < 6.5) {
          const k = (e - 0.2) / 0.8, s = (k * k * (3 - 2 * k)) * Math.min(1, max / Math.max(1e-6, falta));
          ox = (pe.x - v.x1) * s * e; oz = (pe.z - v.z1) * s * e;
        }
      }
      const ax = v.ox ?? 0, az = v.oz ?? 0, mv = Math.hypot(ox - ax, oz - az);
      if (mv > 0.45) { ox = ax + ((ox - ax) / mv) * 0.45; oz = az + ((oz - az) / mv) * 0.45; }
      v.ox = ox; v.oz = oz;
      let nx = v.x0 + (v.x1 - v.x0) * e + ox, nz = v.z0 + (v.z1 - v.z0) * e + oz;
      // Nunca um salto: fora o chute (que tem hora pra entrar no gol), a bola anda no máximo o passo de um chute
      // forte por décimo — o receptor que corre muda o destino de um passe que o segue, e a bola ia junto num pulo.
      const dx = nx - this.bola.x, dz = nz - this.bola.z, passo = Math.hypot(dx, dz), teto = (v.chute ? BOLA_CHUTE : v.ponte ? BOLA_PONTE : BOLA_MAX) * DT * 1.05;
      if (!v.chute && passo > teto && v.t > DT * 1.5) { nx = this.bola.x + (dx / passo) * teto; nz = this.bola.z + (dz / passo) * teto; }
      if (e >= 1) { v.x1 = nx; v.z1 = nz; }
      if (SEM_GRAVIDADE || v.chute) this.bola = { x: nx, z: nz, h: Math.sin(Math.PI * e) * v.altura + (v.h0 ?? 0) * (1 - e) + (v.h1 ?? 0) * e };
      else if (this.vooAlto(v)) this.bola = { x: nx, z: nz, h: (v.h0 ?? 0) * (1 - e) + (v.h1 ?? 0) * e + 4 * this.topoDoVoo(v) * e * (1 - e) };
      else this.bola = { x: nx, z: nz, h: 0 };
      if (e >= 1) this.bolaVh = SEM_GRAVIDADE || v.chute || !this.vooAlto(v) ? 0 : ((v.h1 ?? 0) - (v.h0 ?? 0) - 4 * this.topoDoVoo(v)) / v.dur;
      if (v.altura > 0.6) { this.rastro.push({ ...this.bola }); if (this.rastro.length > 8) this.rastro.shift(); }
      if (e >= 1) {
        this.soltarAlvoDoPasse();
        this.pousouEm = this.t; this.pousouPara = v.para;
        // FASE 3 (09/12): a bola que chegou na CABEÇA fica lá até o cabeceio sair (no máximo 0,45 s) — antes caía no pé
        // no décimo seguinte e o cabeceio saía da grama.
        if (v.h1 && v.h1 > 1) this.naCabecaAte = this.t + 0.45;
        this.voo = null; this.dono = v.para; if (v.para) this.posse = v.para.f.lado;
        // O domínio (3D): quem recebe mata a bola — no pé, na coxa ou no peito, pela altura do passe. De primeira
        // (um toque já esperando na fila) não domina: o próximo golpe já sai.
        if (v.para && !v.rola && !v.ponte && v.para.f.slot !== 'gol' && !this.chutes.length && !v.h1) this.gesto(v.para, v.altura > 2 ? 'peito' : v.altura > 1.2 ? 'coxa' : 'dominio');
      }
    } else if (this.dono && this.t < this.naCabecaAte) {
      // (a bola na cabeça esperando o cabeceio: parada no ar, em cima de quem vai cabecear)
      this.bolaVh = 0;
    } else if (this.dono) {
      const c = this.dono, s = Math.hypot(c.vx, c.vz);
      const dir = c.f.lado === 'home' ? 1 : -1;
      const pe = { x: c.x + (s > 0.5 ? (c.vx / s) * 0.8 : dir * 0.8), z: c.z + (s > 0.5 ? (c.vz / s) * 0.8 : 0) };
      // Ficou com a bola longe do pé (bola solta, o passe pousou e ele ainda chegava): ELE vai buscá-la
      // (alvoDaForma) e ela rola devagar ao encontro dele — como uma bola solta, não puxada por um fio.
      const d = Math.hypot(pe.x - this.bola.x, pe.z - this.bola.z);
      // 27/11: bola longe do dono NÃO anda sozinha (era a "bola fantasma"): fica onde está até ele chegar nela.
      const passo = BOLA_ROLA * DT;
      // Bola na mão (lateral, goleiro que encaixou): fica na altura das mãos, junto ao corpo.
      const j = this.jeitos.get(c);
      const mao = j && j.ate > this.t && (j.g === 'lateral' || j.g === 'mao') ? (j.g === 'lateral' ? 2.05 : 1.15) : 0;
      // (no lateral, a bola fica EM CIMA da cabeça, um palmo pra dentro do campo)
      if (mao) this.bolaVh = 0;
      if (mao && j!.g === 'lateral' && (c.z < 0.2 || c.z > L - 0.2)) this.bola = { x: c.x, z: c.z + (c.z < L / 2 ? 0.15 : -0.15), h: mao };
      else if (mao && d <= BOLA_PERTO) this.bola = { x: c.x + (pe.x - c.x) * 0.3, z: c.z + (pe.z - c.z) * 0.3, h: mao };
      else if (d <= BOLA_PERTO) {
        // (a bola no pé não cruza a linha: o pé vira pra dentro do campo)
        const fim = { x: lim(pe.x, 0.15, C - 0.15), z: lim(pe.z, 0.15, L - 0.15) };
        const df = Math.hypot(fim.x - this.bola.x, fim.z - this.bola.z);
        // (dominada: a bola alta desce no corpo dele — cai com a gravidade e quase não quica)
        const h = SEM_GRAVIDADE ? 0 : this.cair(0.2);
        this.bola = df > passo * 1.2 ? { x: this.bola.x + ((fim.x - this.bola.x) / df) * passo, z: this.bola.z + ((fim.z - this.bola.z) / df) * passo, h } : { ...fim, h };
      } else if (!SEM_GRAVIDADE) this.bola = { ...this.bola, h: this.cair(0.5) };
    } else if (!SEM_GRAVIDADE) {
      // (bola solta, sem ninguém: cai e quica onde está)
      this.bola = { ...this.bola, h: this.cair(0.5) };
    }
    if (!this.voo || this.voo.altura <= 0.6) { if (this.rastro.length) this.rastro.shift(); }
  }

  private moverCamera(): void {
    const perigo = this.bola.x > C * 0.76 || this.bola.x < C * 0.24 || this.envolvidos !== null || this.festa !== null;
    const zoom = this.festa ? 1.45 : perigo ? 1.3 : 1;
    const tx = C / 2 + (this.bola.x - C / 2) * (zoom > 1 ? 0.7 : 0.3);
    const tz = L / 2 + (this.bola.z - L / 2) * (zoom > 1 ? 0.45 : 0.15);
    const k = Math.min(1, DT * 1.8);
    this.camera = { x: this.camera.x + (tx - this.camera.x) * k, z: this.camera.z + (tz - this.camera.z) * k, zoom: this.camera.zoom + (zoom - this.camera.zoom) * k };
  }

  /** Rastro do matador atacando a área; arcos de giz envelhecem. */
  private registrarAssinaturas(): void {
    this.arcos = this.arcos.filter((r) => this.t - r.em < 3.5);
    // (a corrida some quando ele chega, ou em 2,6 s)
    this.corridasVistas = this.corridasVistas.filter((r) => this.t - r.em < 2.6 && Math.hypot(r.de.x - r.x1, r.de.z - r.z1) > 1.5);
    this.fitas = this.fitas.filter((f) => f.ate > this.t);
    const matador = this.envolvidos ? [...this.envolvidos].find((c) => c.f.classe === 'matador' && Math.hypot(c.vx, c.vz) > 2.5) : undefined;
    if (matador && Math.round(this.t * 10) % 2 === 0) { this.trilha.push({ x: matador.x, z: matador.z }); if (this.trilha.length > 24) this.trilha.shift(); }
    else if (!this.envolvidos && this.trilha.length) this.trilha.shift();
  }

  /**
   * VÁLVULAS (bug do fundador 10/10: "no 16' travou no loop de uma jogada").
   * Nada pode deixar o campo preso: número que não é número volta pro lugar,
   * passe que não chega termina, bola parada esquecida solta.
   */
  private sanear(): void {
    for (const c of this.corpos) {
      if (Number.isFinite(c.x) && Number.isFinite(c.z) && Number.isFinite(c.vx) && Number.isFinite(c.vz)) continue;
      c.x = c.px = num(c.ancora.x, C / 2); c.z = c.pz = num(c.ancora.z, L / 2);
      c.vx = c.vz = 0;
      c.alvo = null;
      if (!Number.isFinite(c.vmax)) c.vmax = 6;
    }
    const v = this.voo;
    if (v && (!Number.isFinite(v.x0 + v.z0 + v.x1 + v.z1 + v.dur + v.t) || v.t > v.dur + 2)) {
      this.voo = null;
      this.dono = v.para ?? this.maisPerto(this.posse, this.bola.x, this.bola.z, false);
    }
    if (!Number.isFinite(this.bola.x + this.bola.z + this.bola.h)) {
      this.bola = this.dono ? { x: this.dono.x, z: this.dono.z, h: 0 } : { x: C / 2, z: L / 2, h: 0 };
    }
    if (this.lento && !Number.isFinite(this.lento.fator)) this.lento = null;
    // Pênalti marcado cuja cobrança nunca veio: a cena não fica "em lance" pra sempre.
    if (this.encenandoAte === Infinity && this.posicionados.size === 0) this.encenandoAte = -1;
    if (this.posicionados.size) {
      if (this.posicionadosDesde < 0) this.posicionadosDesde = this.t;
      // Pênalti esperando o batedor tem 10 s de prazo na Rápida; 25 s é esquecido.
      else if (this.t - this.posicionadosDesde > 25 && !this.festa) { soltarBolaParada(this); this.posicionadosDesde = -1; this.encenandoAte = -1; }
    } else this.posicionadosDesde = -1;
  }

  // ── utilidades (usadas também pela encenação) ────────────────────────────

  depois(seg: number, faz: () => void): void {
    this.fila.push({ em: this.t + seg, faz });
    this.fila.sort((a, b) => a.em - b.em);
  }

  /**
   * LEGACY 5 · F1 (10/12) — O CONTATO DE VERDADE. O autor persegue a vítima (o alvo é refeito a cada décimo, onde ela
   * vai estar) e `faz(true)` sai quando os dois se encostam (≤ RAIO_DO_CONTATO). Se não chegar em `max` segundos,
   * `faz(false)`: o desfecho do motor acontece do mesmo jeito, mas ninguém cai sozinho (a régua via 95% das quedas
   * com o rival a mais de 1,2 m — o tombo saía por relógio).
   */
  contato(autor: Corpo | null | undefined, vitima: Corpo | null | undefined, faz: (tocou: boolean) => void, max = 0.8): void {
    if (!autor || !vitima || autor === vitima) { faz(false); return; }
    const t0 = this.t;
    // (o alvo da perseguição não fica pra trás: quem não alcançou volta pro que fazia — a linha não fica furada)
    const fim = (tocou: boolean): void => { this.largarCaca(autor); faz(tocou); };
    const tenta = (): void => {
      if (this.expulsos.has(autor) || this.expulsos.has(vitima)) { fim(false); return; }
      const d = Math.hypot(autor.x - vitima.x, autor.z - vitima.z);
      if (d <= RAIO_DO_CONTATO) { fim(true); return; }
      if (this.t - t0 >= max) { fim(false); return; }
      this.cacar(autor, { x: vitima.x + vitima.vx * 0.25, z: vitima.z + vitima.vz * 0.25 });
      this.depois(DT, tenta);
    };
    tenta();
  }

  /**
   * LEGACY 5 · F1 — A PERSEGUIÇÃO: por `seg` segundos o autor corre pro ponto onde a vítima VAI estar (refeito a cada
   * décimo), no máximo da corrida dele. Antes o alvo era o lugar dela no começo da ação: ela andava e a entrada chegava
   * no vazio.
   */
  perseguir(autor: Corpo | null | undefined, vitima: Corpo | null | undefined, seg: number, encontro = false, firme = false): void {
    if (!autor || !vitima || autor === vitima) return;
    const ate = this.t + seg;
    // ENCONTRO (a falta): quem entra acelera e quem conduz freia — a falta É contato (sem isso 4 de 5 faltas saíam
    // sem ninguém encostar, régua F1). As velocidades voltam no fim.
    if (encontro) {
      const va = autor.vmax, vv = vitima.vmax;
      autor.vmax = Math.max(va, vmaxDe(autor.f) * 1.15); vitima.vmax = Math.min(vv, 2.5);
      this.depois(seg + 0.4, () => { autor.vmax = va; vitima.vmax = vv; });
    }
    const vai = (): void => {
      const c = this.cacas.get(autor);
      // (alguém — a jogada — mudou o alvo dele no meio: a perseguição acaba e o alvo novo fica; a FIRME — quem vai
      // fazer a falta/o bote que o plano já decidiu — não larga: o encontro é a verdade do motor)
      if (c && autor.alvo !== c.meu && !firme) { this.cacas.delete(autor); return; }
      if (this.t > ate || this.expulsos.has(autor) || this.expulsos.has(vitima)) { this.largarCaca(autor); return; }
      const d = Math.hypot(autor.x - vitima.x, autor.z - vitima.z);
      const ant = Math.min(0.6, d / Math.max(4, autor.vmax));
      this.cacar(autor, { x: vitima.x + vitima.vx * ant, z: vitima.z + vitima.vz * ant });
      this.depois(DT, vai);
    };
    vai();
  }

  /** LEGACY 5 · F1: o alvo que o jogador tinha ANTES de sair caçando alguém (perseguir/contato), pra voltar a ele. */
  private cacas = new Map<Corpo, { antes: Ponto | null; meu: Ponto }>();
  private cacar(c: Corpo, p: Ponto): void {
    const atual = this.cacas.get(c);
    this.cacas.set(c, { antes: atual && c.alvo === atual.meu ? atual.antes : c.alvo, meu: p });
    c.alvo = p;
  }
  private largarCaca(c: Corpo): void {
    const k = this.cacas.get(c);
    if (!k) return;
    this.cacas.delete(c);
    if (c.alvo === k.meu) c.alvo = k.antes;
  }

  /**
   * LEGACY 5 · F1 — QUAL BOTE. Pela geometria do encontro: lado a lado com os dois correndo → ombro a ombro; por trás ou
   * de lado com espaço e velocidade → carrinho; de frente / perto → o bote em pé (a estocada no pé da bola).
   */
  qualBote(ladrao: Corpo, dono: Corpo): 'boteEmPe' | 'ombro' | 'carrinho' {
    const dx = ladrao.x - dono.x, dz = ladrao.z - dono.z, d = Math.hypot(dx, dz) || 0.01;
    const v = Math.hypot(dono.vx, dono.vz), vl = Math.hypot(ladrao.vx, ladrao.vz);
    if (v < 1.5) return 'boteEmPe';
    const cos = (dono.vx * dx + dono.vz * dz) / (v * d); // 1 = o ladrão na frente, -1 = atrás
    if (cos > -0.45 && cos < 0.45 && vl > 2.5 && d < 3) return 'ombro';
    if (cos <= -0.2 && vl > 3.5 && d > 1.4) return 'carrinho';
    return 'boteEmPe';
  }

  achar(lado: 'home' | 'away', slot: string): Corpo | null {
    return this.corpos.find((c) => c.f.lado === lado && c.f.slot === slot && !this.expulsos.has(c)) ?? null;
  }

  maisPerto(lado: 'home' | 'away', x: number, z: number, semGoleiro: boolean): Corpo | null {
    let melhor: Corpo | null = null, md = Infinity;
    for (const c of this.corpos) {
      if (c.f.lado !== lado || (semGoleiro && c.f.slot === 'gol') || this.expulsos.has(c)) continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < md) { md = d; melhor = c; }
    }
    return melhor;
  }

  zDoCanal(ev: MatchPlanEvent, lado: 'home' | 'away'): number {
    const esp = (z: number) => (lado === 'home' ? z : L - z);
    switch (ev.channel) {
      case 'corredor_esquerdo': return esp(12);
      case 'corredor_direito': return esp(56);
      case 'bola_parada': return esp(this.rnd() < 0.5 ? 8 : 60);
      case 'criacao': return L / 2 + (this.rnd() - 0.5) * 16;
      default: return L / 2 + (this.rnd() - 0.5) * 10;
    }
  }
}
