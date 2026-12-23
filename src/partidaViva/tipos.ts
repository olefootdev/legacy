/**
 * PARTIDA VIVA — tipos compartilhados (docs/PARTIDA-VIVA-PLANO.md).
 *
 * Regra nº 1 do plano: UMA verdade só. O palco nunca decide nada: ele recebe
 * o `QuadroAoVivo` que o `QuickPlanPlayer` emite (o lance JÁ resolvido — com
 * estilo, buff de lenda, formação e momento decisivo aplicados) e desenha.
 */
import type { CadeiaDeLance, JogadaDoPlano, MatchPlanEvent } from '@/match/quickPlanTypes';

/** Números da partida até agora (casa × fora). */
export interface NumerosAoVivo { posse: number; chutes: [number, number]; noGol: [number, number]; xg: [number, number]; escanteios: [number, number]; faltas: [number, number] }

/** Fases do `QuickPlanPlayer` (espelho de `PlayerPhase`). */
export type FaseDoPlayer =
  | 'playing' | 'beat' | 'halftime' | 'celebration' | 'penalty' | 'forced'
  | 'clutch' | 'sub' | 'shootout' | 'done' | 'leadin';

/** O que a partida está mostrando AGORA — emitido a cada mudança relevante. */
export interface QuadroAoVivo {
  minuto: number;
  fase: FaseDoPlayer;
  placarCasa: number;
  placarFora: number;
  /** 0–100 na perspectiva da casa (curva de momento do plano, já com os empurrões de gol). */
  momento: number;
  /** Lance comum em destaque (null fora de lance). */
  lance: MatchPlanEvent | null;
  /**
   * LEGACY BETA · CICLO 2 (09/12) — O EFEITO DO SEU COMANDO. O lance (ou gol) em cena só existe COM o comando do manager
   * (a prova de causa do servidor simulou com e sem: `so_com`). O campo põe o selo no autor, na hora do lance.
   */
  efeito?: { chave: string; rotulo: string; autorId?: string | null } | null;
  /**
   * LEGACY 5 · F7 INOVAR 6 (10/12) — O ARCO DO JOGADOR. O lance em cena é a volta de quem errou no gol sofrido
   * (`arco.ts`): o campo cola "REDENÇÃO · nome" nele (2D e 3D, como o selo do comando).
   */
  redencao?: { chave: string; nome: string; autorId: string } | null;
  /** Gol que acabou de sair (comemoração em curso). */
  gol: { chave: string; nome: string; lado: 'home' | 'away'; actorId?: string; cadeia?: CadeiaDeLance; xg?: number } | null;
  /** Últimas linhas do feed, mais recente primeiro. */
  narracao: { id: string; minuto: number; texto: string }[];
  /** Estilo de jogo atual (dock da Rápida) — o campo reage na hora. */
  estilo?: string;
  /** Decisão em aberto que o manager resolve SEM sair do campo (Fase 4). */
  decisao?: DecisaoNoCampo | null;
  /** LEGACY (Fase 4b): grito valendo (até o minuto `ate`), quando pode gritar de novo, ordens vigentes. */
  grito?: { tipo: string; ate: number } | null;
  gritoLivreEm?: number;
  ordens?: Record<string, string>;
  /** Fase 4c: quem está em campo pela casa (o palco troca a ficha quando muda). */
  emCampo?: string[];
  /** Fase 4c: reservas disponíveis (só no LEGACY) e trocas que ainda cabem. */
  banco?: { id: string; nome: string; pos: string; ovr: number; fadiga: number }[];
  subsRestantes?: number;
  /** Comando de voz (protótipo): lendas que ainda podem ser ativadas. */
  lendas?: { id: string; nome: string }[];
  /** Fase 12: a posse DESTE minuto, do plano (quem tem a bola, em que terço, quem carrega). */
  posse?: { lado: 'home' | 'away'; zona: 'def' | 'mid' | 'att'; roubou: boolean; ator: string } | null;
  /** Fase 3: a última PROVA DE CAUSA com um momento que só existiu sem o comando — o campo oferece o Mundo Paralelo. */
  paralelo?: { chave: string; rotulo: string; prova: import('@/match/provaDeCausa').ProvaDeCausa } | null;
  /** Fase 2 do Motor de Posses: a posse deste minuto, toque a toque — o campo encena ela (nada inventado). */
  jogada?: JogadaDoPlano | null;
  /** Todas as posses do minuto, em ordem (Etapa 3: 1 a 3 com o minuto inteiro). `jogada` é a primeira. */
  jogadasDoMinuto?: JogadaDoPlano[] | null;
  /**
   * MATCH DIRECTOR 2.0 (28/11): o lance DESTE minuto enquanto a chamada e o momento decisivo o seguram. O campo não toca
   * a jogada inteira (o gol depois voltava a bola pro começo e todo mundo corria de volta): toca só o que vem antes do
   * lance e leva quem vai agir pra perto de onde age. Só desenho — o desfecho chega no `lance`/`gol`.
   */
  aVista?: { chave: string; lado: 'home' | 'away'; cadeia: CadeiaDeLance; gol: boolean; autorId?: string; /** O lance é do minuto SEGUINTE: só posiciona quem não joga a posse de agora. */ cedo?: boolean } | null;
  /** Fôlego do servidor (só nos minutos em que muda): id → fadiga 0–100. O anel e o passo seguem isto. */
  folego?: Record<string, number>;
  /** Fase 12: os números ao vivo (até este minuto). */
  numeros?: NumerosAoVivo;
  /** Fase 12: acréscimos — minutos além do 45/90 que estão correndo (0 = sem). */
  acrescimo?: number;
  /** Fase 4c: prancheta aberta — o relógio da Rápida está parado. */
  pausado?: boolean;
  /**
   * ETAPA 5 — O DIRETOR (src/partidaViva/diretor.ts): o trecho deste minuto. `ponte`: o campo fica sob o cartão e não
   * toca posse. `entrada`: a imagem volta da ponte pela vinheta e o campo corta pra `inicio` (onde a bola está).
   * `orcamentos`: o pré-roll — cada posse de `jogadasDoMinuto` toca inteira em tantos segundos de tela.
   */
  diretor?: {
    modo: 'relampago' | 'estendido' | 'completa';
    tipo: 'jogo' | 'ponte' | 'preRoll' | 'lance';
    entrada?: boolean;
    inicio?: { x: number; z: number };
    orcamentos?: number[];
    /** Ciclo 2: pré-roll de construção (sem lance depois). */
    construcao?: boolean;
    /** Completa: há perigo neste minuto (fora dele, o time-lapse). */
    perigo?: boolean;
  } | null;
}

/**
 * Uma decisão da Partida Rápida, trazida pros trilhos. A resposta volta pelo
 * canal (`responder(id)`) e cai na MESMA função que o botão da Rápida chamaria
 * — a verdade não muda de lugar.
 */
export interface DecisaoNoCampo {
  tipo: 'analista' | 'reacao' | 'decisivo' | 'lesao' | 'expulsao' | 'penalti';
  /** Chave única da decisão (o palco reinicia o prazo quando muda). */
  chave: string;
  titulo: string;
  texto: string;
  opcoes: { id: string; rotulo: string; detalhe?: string }[];
  /** Prazo em ms (só a reação tem; as outras esperam o manager). */
  prazoMs?: number;
  /** Fase 9: o duelo do momento decisivo — o campo enquadra os dois. */
  duelo?: { nosso: { id: string; nome: string }; deles: { id: string; nome: string } };
  /** Auxiliar desenhado no campo (Fase 4c): onde está a nossa chance e o perigo deles. */
  corredores?: { nosso: string; perigo: string };
  /** Quem protagoniza (momento decisivo / lesão). */
  protagonista?: string;
}

/** Uma ficha em campo. */
export interface Ficha {
  id: string;
  nome: string;
  /** Iniciais pra quem não tem retrato (nunca foto aleatória). */
  iniciais: string;
  lado: 'home' | 'away';
  /** Slot canônico do catálogo de formações (gol, zag1, mc1, ata…). */
  slot: string;
  /** Retrato real (portraitTokenUrl → portraitUrl) ou null. */
  rosto: string | null;
  /** 0–100 (100 = exausto). */
  fadiga: number;
  /** Pé bom do cadastro do jogador (true = esquerdo). Sem valor, o 3D decide pelo DNA ou pela semente. Só desenho. */
  canhoto?: boolean;
  /** 0–100, só pra velocidade da ficha. */
  velocidade: number;
  /** Classe do SMART-PROFILE (regista, velocista, matador…) — vem do servidor com o plano. */
  classe?: string;
  /** Fase 12: o que o jogador decide fora dos lances (passe longo, encarar, correr). 0–100. */
  passe?: number;
  drible?: number;
  /** Card do gol (29/11): o overall e a posição de quem marcou. */
  ovr?: number;
  pos?: string;
  /** Rosto no 3D: id do Genesis digitalizado (catalogoGenesis.ts) ou `meu:<id>` = o jogador criado pelas fotos. Só visual. */
  visual3d?: string;
}

/**
 * Telas grandes que ainda são da Partida Rápida (intervalo, batedor de pênalti,
 * substituição manual, disputa de pênaltis, fim): o palco sai da frente.
 * Analista, reação, momento decisivo e lesão são decididos NOS TRILHOS (Fase 4).
 */
/** O pênalti (Fase 11) é decidido NO CAMPO: o batedor sai no trilho e a cobrança é encenada. */
export const FASES_FORA_DO_CAMPO: ReadonlySet<FaseDoPlayer> = new Set([
  'halftime', 'sub', 'shootout', 'done',
]);

/** A fita que o coreógrafo cola no autor do lance que só existiu por causa do comando (CICLO 2). No 3D ela vira o selo grande do palco. */
export const SELO_DO_COMANDO = /^(EFEITO DO SEU COMANDO|YOUR CALL DID THIS|REDENÇÃO|REDEMPTION) · /;
