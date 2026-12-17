/**
 * MatchPlan — schema do plano de partida pré-computado pelo Python.
 *
 * O endpoint backend `POST /api/match/quick-plan` invoca o simulador Python
 * (smartfield/match_simulator.py) e devolve este objeto. O TS renderiza ele
 * em ~25s, animando cada evento com timing definido pelo `weightTier`.
 *
 * Determinístico: mesmo `seed` + lineups = mesmo plan (replay coerente).
 */

export type MatchEventKind =
  | 'goal_home' | 'goal_away'
  | 'shot_home' | 'shot_away'
  | 'chance_home' | 'chance_away'       // cara a cara perdido (quase-gol)
  | 'save_home' | 'save_away'           // defensaça do goleiro
  | 'woodwork_home' | 'woodwork_away'   // bola na trave
  | 'counter_home' | 'counter_away'     // contra-ataque perigoso
  | 'corner_home' | 'corner_away'       // escanteio
  | 'buildup_home' | 'buildup_away'     // construção / posse trabalhada
  | 'yellow_home' | 'yellow_away'
  | 'red_home' | 'red_away'
  | 'injury_home' | 'injury_away'
  | 'penalty_home' | 'penalty_away'
  | 'narrative';

export type MatchEventTier = 'epic' | 'big' | 'normal' | 'minor';

export type FieldZone = 'def' | 'mid' | 'att';

export type NarrativeArc =
  | 'underdog_fight'
  | 'dominant_control'
  | 'late_drama'
  | 'collapse'
  | 'balanced';

/** Canais de confronto setorial da Matchup Matrix (Fase A — Quick 2.0). */
export type MatchupChannel =
  | 'ataque_central'
  | 'corredor_esquerdo'
  | 'corredor_direito'
  | 'criacao'
  | 'bola_parada'
  | 'finalizacao_vs_gk'
  | 'pressao';

export interface MatchupChannelEntry {
  att: number;
  def: number;
  /** -1..+1 — positivo = vantagem do atacante nesse canal. */
  edge: number;
  label: string;
}

export interface MatchupMatrix {
  home: Record<MatchupChannel, MatchupChannelEntry>;
  away: Record<MatchupChannel, MatchupChannelEntry>;
}

/** Tier de efeito de uma escolha: 3 sempre presentes (neutro/positivo/negativo). */
export type ChoiceEffect = 'positive' | 'neutral' | 'negative';

export interface AnalystBeatChoice {
  id: string;
  label: string;
  channel: MatchupChannel;
  /** 'home' = mexe no xG do próprio time; 'away' = escolha defensiva (reduz xG deles). */
  target_side: 'home' | 'away';
  /** Peso calculado pelo Python a partir dos edges reais. Negativo = armadilha. */
  weight: number;
  /** Tier do efeito (neutro 0% / positivo +2.5% / negativo −2.5%). A resposta certa
   *  é INFERÍVEL do texto — o tier NÃO é exibido nos botões. */
  effect?: ChoiceEffect;
}

export interface AnalystBeat {
  id: string;
  minute: number;
  half: 1 | 2;
  /** Contexto do momento: ataque (fazer gol), defesa (salvar gol) ou leitura. */
  intent?: 'attack' | 'defend' | 'neutral';
  insight: {
    text: string;
    primary_channel: MatchupChannel;
    threat_channel: MatchupChannel;
    momentum_trend: 'rising' | 'falling' | 'stable';
  };
  choices: AnalystBeatChoice[];
  window_ms: number;
}

/** Decisão tomada pelo manager — ecoa de volta os pesos que o Python calculou. */
export interface QuickPlanDecision {
  beat_id: string;
  choice_id: string;
  channel: MatchupChannel;
  target_side: 'home' | 'away';
  weight: number;
}

/** Estado do 1º tempo enviado no replan (mode: 'second_half'). */
export interface QuickPlanFirstHalfState {
  home_score: number;
  away_score: number;
  momentum_end?: number;
  cards_home?: number;
  cards_away?: number;
  sent_off_home?: number;
  sent_off_away?: number;
  /** Quem foi expulso (o motor tira do mapa) e quem já tem amarelo (o 2º é vermelho) — Fase 3. */
  expulsos?: string[];
  amarelados?: string[];
  /** Etapa 7: o momento pós-gol que entra no plano novo (placar.ts `ContaDaPartida.choque`; o motor o põe no duelo). */
  choque?: number;
}

/**
 * PARTIDA VIVA (Fase 2) — como o lance aconteceu, contado pelo servidor
 * (`server/smartfield/cadeia_lances.py`). Pontos em METROS no referencial do
 * campo: x 0–105 (gol da casa → gol visitante), z 0–68; a casa ataca para +x.
 * A cadeia NUNCA muda o resultado: o desfecho visual sai do `kind` do evento.
 */
export type TipoAcaoDeLance =
  | 'passe' | 'lancamento' | 'cruzamento' | 'conducao' | 'drible' | 'desarme'
  | 'falta' | 'desvio' | 'escanteio' | 'cobranca' | 'chute' | 'cabeceio'
  /** Falta direta (bola parada perto da área): quem cobra é o autor. */
  | 'cobranca_falta';

export interface AcaoDeLance {
  t: TipoAcaoDeLance;
  /** Quem faz (em `falta`/`desvio`, alguém do time que defende). */
  de: string;
  /** Receptor (passe) ou rival (drible/desarme/falta). */
  para: string | null;
  x: number;
  z: number;
  /** Partida Viva, Fase 10: skill com nome (só quando o jogador tem atributo pra ela). */
  skill?: string;
  /** A nota do atributo que justifica a skill. */
  skill_nota?: number;
  /** Decisão com espaço (25/11): o que o motor viu em quem recebe o passe — 1 = solto (faixa aberta), −1 = marcado em cima. */
  e?: 1 | -1;
  /**
   * BRAIN-GAME B6 (08/12): como a bola trocou de dono — no `desarme` que abre a posse e na ação perdida:
   * desarme em pé, carrinho, interceptação (linha de passe) ou sobra (bola espirrada/rebatida).
   */
  c?: 'desarme' | 'carrinho' | 'intercepta' | 'recupera'
    // INTELIGÊNCIA fase 5 (16/12): o goleiro — saiu nos pés e ficou com a bola; no cruzamento, encaixou ou socou
    | 'goleiro_sai' | 'encaixa' | 'soca';
  /** B6: na ação perdida, quem tirou a bola (o campo não inventa o "mais perto"). */
  r?: string;
  /**
   * LEGACY BETA · FASE 3 (09/12): o cruzamento no ar, como o motor decidiu (só visual) — "z" a zaga cortou de cabeça
   * antes de chegar; "d" chegou e o atacante perdeu a disputa aérea (r = o zagueiro). Sem `ar`: chegou e virou lance.
   */
  ar?: 'z' | 'd';
  /**
   * LEGACY BETA · FASE 4 (09/12): o subtipo do passe que o motor escolheu (só visual) — o campo encena cada um: a tabela
   * (passa e acompanha), a enfiada (a corrida nas costas antes do passe), a inversão (o lado de lá abre), o recuo
   * (os zagueiros abrem pro goleiro), o apoio (o toque de lado) e o passe pra trás da área (`atras`).
   */
  st?: 'enfiada' | 'tabela' | 'inversao' | 'recuo' | 'apoio' | 'atras'
    // INTELIGÊNCIA (16/12): corta-luz e cruzamento rasteiro (fase 9), o goleiro driblado (fase 5), o chute de primeira e
    // no gol vazio
    | 'corta_luz' | 'rasteiro' | 'goleiro' | 'primeira' | 'vazio';
  /** B6: de onde o chute saiu (m, mesmo referencial de x/z) — o ponto da ação é onde a bola termina. */
  ox?: number;
  oz?: number;
}

export interface CadeiaDeLance {
  inicio: { x: number; z: number };
  acoes: AcaoDeLance[];
  finalizacao: 'chute' | 'cabeceio' | 'cobranca' | null;
  /** INTELIGÊNCIA fase 4 (16/12): as corridas sem bola da posse do lance (quem ataca o espaço, e qual). */
  corridas?: CorridaSemBola[];
  /** Lance de BAIXA TENSÃO comprimido no aparelho (src/partidaViva/compressao.ts): bola parada rápida, sem respiro. Só visual. */
  compacta?: boolean;
  /**
   * A PONTE (26/11): os toques da posse ANTES da cadeia (e os que a compressão pulou), em ordem — o campo leva a
   * bola por eles até `inicio`, em vez de cortar. `de` = quem fica com a bola ali. Só visual.
   */
  ponte?: { x: number; z: number; de: string | null }[];
  /**
   * Onde a jogada do lance COMEÇA de verdade (Etapa 3.2, 06/12): o 1º ponto antes da compressão — onde a posse anterior
   * deixou a bola. O campo leva a última ação da posse de antes até aqui. Só visual (posto pelo aparelho).
   */
  origem?: { x: number; z: number };
}

/** O momento decisivo como o motor o emite (server/smartfield/decisivo.py). */
export interface DecisivoDoMotor {
  intent: 'attack' | 'defend';
  /** Chave do contexto (o texto PT/EN fica em quickClutch.ts). */
  contexto: string;
  /** A opção certa pra este contexto. */
  melhor: string;
  rival: 'goleiro' | 'zagueiro' | 'meio';
  duelo: {
    nosso: { id: string; nome: string };
    deles: { id: string; nome: string };
    /** opção → [atributo nosso, atributo deles]. */
    por_opcao: Record<string, [number, number]>;
  };
  /** opção → o gol acontece? */
  opcoes: Record<string, boolean>;
  /** Fase 4 — LENDA COMO AGENTE: a opção que o atleta de verdade escolheria (vale sem resposta). */
  auto?: string;
}

export interface MatchPlanEvent {
  /** CARTÃO (10/12): a força da falta (0–1), se era PERIGO DE GOL (o último homem) e o jeito (carrinho/desarme). */
  falta?: { forca: number; perigo: boolean; como?: string };
  minute: number;
  kind: MatchEventKind;
  actor_id?: string;
  /** Nome do protagonista (v1.1+) — usado na comemoração de gol. */
  actor_name?: string;
  actor_side: 'home' | 'away';
  xg?: number;
  weight_tier: MatchEventTier;
  zone: FieldZone;
  /** Canal da Matchup Matrix de onde a jogada nasceu (chutes/gols, v1.1+). */
  channel?: MatchupChannel;
  /** Justificativa setorial humana-pronta ("corredor esquerdo dominado"). */
  reason?: string;
  /**
   * UMA VERDADE SÓ (Fase 0): todo gol natural é um momento decisivo, e o motor
   * manda os desfechos JÁ decididos de cada opção (`opcoes[opção] = o gol
   * acontece?`). O aparelho só escolhe o que mostrar; o placar é recalculado
   * das escolhas (server/src/lib/partida/placar.ts).
   */
  decisivo?: DecisivoDoMotor;
  /** UMA VERDADE SÓ: pênalti com o desfecho por batedor (casa) ou já decidido (fora). */
  penalti?: { batedor?: string; por_batedor?: Record<string, boolean>; gol?: boolean };
  /** Etapa 3 (minuto inteiro): o índice da posse do lance no minuto (0 = a 1ª). */
  k?: number;
  /** Gol: quem o simulador conta como assistência (Partida Viva). */
  assist_id?: string;
  /** Partida Viva (Fase 2): a jogada, toque a toque. */
  cadeia?: CadeiaDeLance;
  /** INTELIGÊNCIA fase 1 (16/12): o chute espirrou — rebote do goleiro, trave ou bloqueio — e quem chegou na bola
   * (`ataque` 1 = quem chutou ficou com ela; 0 = a zaga afastou). O campo mostra a bola espirrando no próprio lance. */
  sobra?: { tipo: 'rebote' | 'trave' | 'bloqueio'; ataque: 0 | 1; com?: string };
  /** Fase 4: narração do adversário ausente — a regra do plano salvo dele que disparou neste minuto. */
  plano_salvo?: { depois: number; quando: string; estilo?: string; grito?: string };
  /** Etapa 7: o técnico deles mexendo no time; `aprendeu` (F7 inovar 4) = o estilo do manager que ele leu. */
  tecnico?: { tipo: string; estilo?: string; postura?: number; aprendeu?: string };
  text: string;
}

/**
 * PARTIDA VIVA (Fase 2 do Motor de Posses) — a posse de UM minuto, como o
 * motor a decidiu: o campo encena isto entre os lances, sem inventar nada.
 * `ok: 0` = a ação falhou ali (passe interceptado, drible perdido…).
 */
export interface AcaoDaJogada extends AcaoDeLance { ok?: 0 }
export type ReinicioDaJogada = 'saida' | 'normal' | 'roubada' | 'tiro_meta' | 'lateral' | 'impedimento' | 'falta' | 'escanteio' | 'sobra';
export interface JogadaDoPlano {
  m: number;
  lado: 'h' | 'a';
  /** Como a posse começou (o reinício que aconteceu de fato). */
  inicio: ReinicioDaJogada;
  acoes: AcaoDaJogada[];
  fim: 'gol' | 'defesa' | 'fora' | 'escanteio' | 'falta' | 'perda' | 'lateral' | 'impedimento' | 'continua';
  reinicio: ReinicioDaJogada;
  /** Posse sem ação (raro): quem segura a bola e onde. */
  portador?: { id: string; x: number; z: number };
  /** A fase de cada time no começo da posse (Etapa 2, server/smartfield/fase_do_time.py): [quem ataca, quem defende]. */
  fase?: [FaseComBola, FaseSemBola];
  /**
   * MINUTO COM TEMPO (Etapa 3, o padrão desde 06/12): segundos de jogo em que a posse começa e acaba, e o índice dela no
   * minuto (o minuto pode ter 1 a 3 posses). Com `OLEFOOT_MINUTO=posse` (o motor de antes), ausentes: uma posse por minuto.
   */
  t0?: number;
  t1?: number;
  k?: number;
  /** OLEFOOT-EPIC-LAYER: a jogada da biblioteca que a posse jogou (epic_layer.py); `epok` = foi até o último passo. */
  ep?: string;
  epok?: 1;
  /** INTELIGÊNCIA fase 1 (inteligencia.py): a posse nasceu de uma segunda bola — rebote, bloqueio, trave, corte, soco. */
  sb?: 'rebote' | 'bloqueio' | 'trave' | 'corte' | 'soco';
  /** INTELIGÊNCIA fase 4: as corridas sem bola da posse (quem e pra quê) — o campo encena (corridas.ts). */
  corridas?: CorridaSemBola[];
}

/** INTELIGÊNCIA fase 4 (inteligencia.py): uma corrida sem bola — atacar o 1º/2º pau, infiltrar nas costas, passar por
 * fora (lateral) ou a isca que arrasta o zagueiro. */
export interface CorridaSemBola { id: string; t: '1o_pau' | '2o_pau' | 'infiltra' | 'sobrepor' | 'isca' }

export type FaseComBola = 'saida' | 'progressao' | 'ataque' | 'transicao_ofensiva';
export type FaseSemBola = 'transicao_defensiva' | 'pressao_alta' | 'bloco_medio' | 'bloco_baixo';

export interface MatchPlanMvp {
  player_id: string;
  name: string;
  rating: number;
  goals: number;
  assists: number;
}

export interface MatchPlan {
  version: '1.0' | '1.1';
  seed: string;
  /** 'full' = 90'; 'second_half' = replan dos minutos 46-90 (v1.1+). */
  mode?: 'full' | 'second_half' | 'from_minute';
  /** Id da custódia no servidor (SMART-PROFILE 2B). Só existe com manager logado. */
  plano_id?: string | null;
  /** 1 no full; 46 no replan de 2º tempo (v1.1+). */
  start_minute?: number;
  home_short: string;
  away_short: string;
  home_score: number;
  away_score: number;
  events: MatchPlanEvent[];
  momentum_curve: number[]; // 0-100 perspectiva home (90 valores full; 45 no second_half)
  /** Cruzamento setorial dos 22 jogadores — fonte dos beats e do gating de gol (v1.1+). */
  matchup_matrix?: MatchupMatrix;
  /** Leituras do Analista com decisões pesadas (v1.1+). */
  analyst_beats?: AnalystBeat[];
  mvp_projection: MatchPlanMvp | null;
  /** Partida Viva (Fase 3): classe do SMART-PROFILE de cada jogador em campo (id → classe). */
  classes?: Record<string, string>;
  /** Posse REAL da casa (% de minutos com a bola) — substitui o proxy de momento. */
  possession_home_pct?: number;
  /**
   * Partida Viva (Fase 12): o fluxo minuto a minuto — [minuto, 'h'|'a' (quem
   * tem a bola), terço ('def'|'mid'|'att'), 1 se acabou de roubar, id de quem carrega].
   */
  fluxo?: [number, 'h' | 'a', 'def' | 'mid' | 'att', 0 | 1, string][];
  /** Fase 3: a PROVA DE CAUSA do comando/decisão que pediu este replan (com × sem, mesmos dados). */
  prova?: import('./provaDeCausa').ProvaDeCausa;
  /** Partida Viva (Fase 2 do Motor de Posses): a posse de cada minuto, toque a toque. */
  jogadas?: JogadaDoPlano[];
  /** Fôlego dos 22 a cada 5 minutos: [minuto, {id: fadiga 0–100}]. */
  folego?: [number, Record<string, number>][];
  narrative_arc: NarrativeArc;
  generated_at_ms: number;
  duration_ms: number;
}

/** Duração em ms da animação de cada tier. Ritmo CALMO (~55-60s): o jogo
 *  respira pela barra de momento, cada lance tem espaço. Anti-frenético. */
export const TIER_ANIMATION_MS: Record<MatchEventTier, number> = {
  epic: 3400,
  big: 2300,
  normal: 1500,
  minor: 1000,
};

/** Tempo total estimado de render condensado de um plan completo. */
export function estimateRenderDurationMs(plan: MatchPlan): number {
  return plan.events.reduce((sum, e) => sum + TIER_ANIMATION_MS[e.weight_tier], 0);
}
