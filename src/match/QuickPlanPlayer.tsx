/**
 * QuickPlanPlayer — renderiza um MatchPlan pré-computado em ~25s por tempo.
 *
 * Fase B (Quick 2.0): scheduler SEQUENCIAL pausável, não mais timeouts
 * absolutos. O jogo roda em dois planos:
 *   • Plano físico — barra de momento + eventos com timing por weight_tier
 *     (epic 3.5s / big 1.8s / normal 0.5s / minor 0.15s)
 *   • Plano mental — analyst beats pausam o relógio e o manager decide.
 *
 * UMA VERDADE SÓ (Partida Viva, Fase 0): esta tela NÃO decide lance nenhum.
 *   • Todo gol natural é um momento decisivo cujos desfechos por opção já vêm
 *     do motor (`event.decisivo`); o pênalti vem com o desfecho por batedor
 *     (`event.penalti`). Aqui só se ESCOLHE e se lê o desfecho (placarAoVivo).
 *   • Estilo, formação, leitura do Analista, reação, substituição, grito,
 *     ordem e lenda só chegam ao resultado pelo REPLAN no servidor, a partir
 *     de 3 minutos depois; o relógio espera o replan emendar no minuto certo.
 *   • As escolhas vão no relato do fim da partida; o servidor recalcula o
 *     placar com a mesma função (server/src/lib/partida/placar.ts).
 *
 * No 45', se `onSecondHalf` for fornecido, o player pausa e pede o replan
 * (Python re-simula 46-90' com o ledger). Sem o hook, segue o plano baseline.
 * Veredito por decisão + Leitura de Jogo aparecem no apito final.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { DecisaoNoCampo, QuadroAoVivo } from '@/partidaViva/tipos';
import { motion, AnimatePresence } from 'motion/react';
import { Crosshair, ShieldAlert, Target, Cross, AlertTriangle, ArrowRightLeft } from 'lucide-react';
import type {
  AnalystBeat,
  JogadaDoPlano,
  AnalystBeatChoice,
  MatchEventTier,
  MatchPlan,
  MatchPlanEvent,
} from './quickPlanTypes';
import {
  computeBeatVerdicts,
  computeReadingScore,
  toDecisionRecord,
  hashSeed,
  buildLiveAnalystBeat,
  EFFECT_BUFF_PCT,
  buffPctToWeight,
  classifyTransition,
  QUICK_PLAN_FEED_MAX,
  type BeatDecisionRecord,
  type BeatVerdict,
  type QuickPlanFeedItem,
  type TransitionLeadIn,
  type ReactionChoice,
} from './quickBeatDirector';
import { SpiritRng } from '../../shared/gamespirit/SpiritRng';
import { montarDecisivo, dueloDoDecisivo, textoDoDesfecho, type AtributoDoDuelo, type ClutchMoment, type ClutchKey, type Duelo } from './quickClutch';
import { comprimirEventos } from '@/partidaViva/compressao';
import { FORMATIONS } from './formacoes';
import { emendarEventos, escolhaAutomatica, escolhasVazias, estadoAte, golDoLance, lanceDe, type Escolhas } from './placarAoVivo';
import type { ComandoAoVivo } from './quickPlanClient';
import { fraseDaProva, leituraDasProvas, type CausaDoReplan, type ProvaDeCausa } from './provaDeCausa';
import { leituraDoIntervalo, type LeituraDoIntervalo } from './auxiliarDoIntervalo';
import { AnalystBeatCard } from '@/components/matchquick/AnalystBeatCard';
import { MomentumBar } from '@/components/match/MomentumBar';
import { QuickGoalCelebration } from '@/components/matchquick/QuickGoalCelebration';
import { PenaltyShootout, type ShootoutSetup } from '@/components/matchquick/PenaltyShootout';
import { TelaDeitada } from '@/partidaViva/TelaDeitada';
import type { ShootoutResult } from '@/match/quickEngaged/penaltyShootout';
import { renderQuickFeedRichText } from '@/match/quickMatchFeed';
import { styleMomentumBias, nudgeMomentumCurve, STYLE_LABEL } from '@/match/quickTacticalLive';
import { track } from '@/analytics/track';
import { TACTICAL_INTENSITY_PRESETS, type TacticalIntensityLevel } from '@/match/quickTacticalIntensity';
import { detectLiveArc, getArcDescription } from '@/match/quickNarrativeArcs';
import { QuickNarrativeArcIndicator } from '@/components/matchquick/QuickNarrativeArcIndicator';
import { ResultadoRua } from '@/components/match/ResultadoRua';
import { buildAgentEcho, type AgentEchoTrait } from '@/match/quickAgentEcho';
import { L, emIngles } from '@/i18n/L';
import { msDoMinuto } from '@/partidaViva/ritmo';
import { arcoDoLance, arcosDaPartida, type Arco } from '@/partidaViva/arco';
import { msDoTrecho, roteiroDaPartida, VINHETA_MS, type ModoDeAssistir, type Roteiro } from '@/partidaViva/diretor';
import { chaveDoMomento } from '@/partida3d/momentos3d';
import { acrescimoDaEtapa, HOLD_MS, LEADIN_MS, LEADIN_REACT_MS, MINUTO_COM_LANCE_MS, PRAZO_DECISIVO_MS } from './temposDoLance';
import type { RelogioDaPartida } from '@/partidaViva/relogio';

/** Rótulo de posição só pra tela (o valor `pos` não muda). */
const POS_EN: Record<string, string> = {
  GOL: 'GK', ZAG: 'CB', LAT: 'FB', LD: 'RB', LE: 'LB', VOL: 'DM', MEI: 'AM', MC: 'CM', PE: 'LW', PD: 'RW', ATA: 'ST', CA: 'ST',
};
const posLabel = (pos: string): string => L(pos, POS_EN[pos] ?? pos);
/** Rótulo do buff Legacy só pra tela (o valor `label` é comparado em quickPlanClient). */
const LEGACY_LABEL_EN: Record<string, string> = { MORAL: 'MORALE', POSSE: 'POSSESSION', ATAQUE: 'ATTACK', DEFESA: 'DEFENCE' };
const legacyLabel = (label: string): string => L(label, LEGACY_LABEL_EN[label] ?? label);

/** Lance importante ganha o palco central; construção só alimenta o momento. */
function isHighSignal(e: MatchPlanEvent): boolean {
  return e.weight_tier === 'epic' || e.weight_tier === 'big' || e.kind.startsWith('goal_');
}

export interface QuickPlanHalftimeContext {
  ledger: BeatDecisionRecord[];
  homeScore: number;
  awayScore: number;
  momentumEnd: number;
  cardsHome: number;
  cardsAway: number;
  sentOffHome: number;
  sentOffAway: number;
  /** Substituições já gastas (1º tempo) — pra o intervalo respeitar o teto de 5. */
  subsUsed: number;
  /** Partida Viva, Fase 9: o auxiliar aponta UM problema do 1º tempo (só no intervalo). */
  auxiliar?: LeituraDoIntervalo;
  /** UMA VERDADE SÓ: todos os comandos dados até aqui (estilo, grito, ordem, lenda) — o motor aplica. */
  comandos: ComandoAoVivo[];
  /** UMA VERDADE SÓ: as escolhas feitas até aqui — o servidor deriva o estado do replan delas. */
  escolhas: Escolhas;
  /** Quem foi expulso e quem tem amarelo no início do plano novo (o motor não devolve o expulso ao campo). */
  expulsos: string[];
  amarelados: string[];
  /** Etapa 7: o momento pós-gol no início do plano novo (placarAoVivo.estadoAte). */
  choque?: number;
}

export interface QuickPlanPlayResult {
  homeScore: number;
  awayScore: number;
  ledger: BeatDecisionRecord[];
  verdicts: BeatVerdict[];
  reading: { good: number; total: number };
  replanned: boolean;
  /** Tally por jogador (gols/chutes/defesas) — base da nota e do crédito (Fase D). */
  playerStats: Record<string, { goals: number; shots: number; saves: number; side: 'home' | 'away' }>;
  /** Quem terminou em campo (pra minutos/recovery). */
  homeOnPitch: string[];
  /** Agregados pro crédito (bônus de performance). */
  stats: { homeShots: number; awayShots: number; possessionHome: number; wasLosing: boolean };
  /** Disputa de pênaltis quando o jogo empatou (nenhum jogo termina empatado). */
  shootout?: {
    winner: 'home' | 'away';
    homeTally: number;
    awayTally: number;
    /** FABLE/Cicatrizes — cobranças da CASA (quem converteu/errou). */
    homeKicks: { kickerId: string; scored: boolean }[];
  };
  /** FABLE/DNA — estilos ativados no dock ao vivo, na ordem. */
  styleLog: TacticalIntensityLevel[];
  /** FABLE/Cicatrizes — autores de gol da casa aos 85'+ (herói do fim). */
  lateHeroIds: string[];
  /** UMA VERDADE SÓ: as escolhas do manager — vão no relato; o servidor recalcula o placar delas. */
  escolhas: Escolhas;
}

interface Props {
  plan: MatchPlan;
  /** EXP real do bônus de performance (vem do pai depois do crédito) — entra na fita do resultado. */
  resultadoExp?: number | null;
  onComplete?: (plan: MatchPlan, result: QuickPlanPlayResult) => void;
  /** Reduz duração total se o user quiser ainda mais rápido (default 1.0). */
  speedMultiplier?: number;
  /**
   * Seam do intervalo (Fase C pluga a UI real aqui): recebe o estado do 1º
   * tempo + ledger e devolve o plano replanejado do 2º tempo (ou null pra
   * seguir com o baseline).
   */
  onSecondHalf?: (ctx: QuickPlanHalftimeContext) => Promise<MatchPlan | null>;
  /** Resolve a foto do protagonista de um evento (item 8 — conta história). */
  portraitOf?: (actorId: string | undefined, side: 'home' | 'away' | undefined) => string | null;
  /** Brasões reais dos times (placar cinematográfico). */
  homeCrestUrl?: string | null;
  awayCrestUrl?: string | null;
  homeName?: string;
  awayName?: string;
  /** Lendas (isLegacy) titulares — ativam um BUFF de time por ~15' (1 uso/jogo). */
  legacyBoosters?: { id: string; name: string; label: string; pct: number }[];
  /** Mapa id→buff de TODAS as lendas do elenco (titular ou banco). Usado pra
   *  derivar os buffs do elenco VIVO em campo — assim a lenda que entra por
   *  substituição também passa a oferecer o buff. */
  legacyLookup?: Record<string, { name: string; label: string; pct: number }>;
  /** Formação inicial (ex.: '4-3-3') — o seletor ao vivo cicla a partir dela. */
  initialFormation?: string;
  /** Titulares em campo — alimentam os 5 cards (3 melhores + 2 piores por OVR). */
  fieldCards?: SquadCard[];
  /** Onze do adversário — pros 5 cards do outro time (só leitura). */
  awayCards?: SquadCard[];
  /** Reservas no banco — pra substituir a qualquer momento (ou em lesão). */
  benchCards?: SquadCard[];
  /** Avisa o pai que houve substituição (atualiza o elenco vivo: out→in). */
  onSubstitution?: (outId: string, inId: string) => void;
  /** Elenco vivo APÓS o intervalo (subs do halftime acontecem no pai). Sincroniza
   *  o field/bench internos pra a lenda que ENTRA no 2º tempo oferecer o buff. */
  secondHalfLineup?: () => { field: SquadCard[]; bench: SquadCard[] } | null;
  /** Narração IA (Sonnet) pré-buscada — mescla nos beats e na comemoração de gol. */
  narration?: QuickNarrationOverride;
  /** Monta os dados da disputa de pênaltis (elenco vivo + goleiros) no empate.
   *  O pai (MatchQuickEngaged) tem os atributos; retorna null pra pular a disputa. */
  buildShootout?: () => ShootoutSetup | null;
  /** FABLE — Eco do agente: traços (agentProfile) por playerId. Ao trocar o
   *  estilo, UM jogador do XI reage no feed coerente com a personalidade. */
  agentTraits?: Record<string, AgentEchoTrait>;
  /** PARTIDA VIVA — o palco em campo assina o que esta tela MOSTRA (lance já
   *  resolvido). Só leitura: o palco nunca devolve nada pro jogo. */
  onAoVivo?: (quadro: QuadroAoVivo) => void;
  /** PARTIDA VIVA — tempo mínimo (ms) que um lance fica na tela, pro campo
   *  conseguir mostrar a jogada inteira. Só apresentação: não muda desfecho. */
  segurarLance?: (ev: MatchPlanEvent) => number;
  /** PARTIDA VIVA — o relógio único: com o campo aberto, toda espera do minuto anda no tempo de JOGO que o campo mede
   *  (velocidade, câmera lenta e pausa inclusas). `relogioMs` e `segurarLance` são ms de jogo (1×). */
  relogio?: RelogioDaPartida;
  /** PARTIDA VIVA — ms de tela por minuto sem lance (modo Completa, velocidade,
   *  pular). Ausente = ritmo normal da Rápida. Só apresentação. */
  relogioMs?: number;
  /** PARTIDA VIVA (Fase 4) — o campo responde decisões/comandos por aqui; as
   *  respostas caem nas MESMAS funções dos botões desta tela. */
  registrarResposta?: (fn: ((id: string) => void) | null) => void;
  /** PARTIDA VIVA (Fase 5) — no gol, espera o campo terminar replay + giz
   *  (resposta 'seguir'); trava de segurança de 30 s. Só ritmo de exibição. */
  golEsperaCampo?: boolean;
  /** UMA VERDADE SÓ — todo comando (estilo, formação, leitura, reação, troca,
   *  grito, ordem, lenda) chega ao resultado por aqui: o pai refaz o plano no
   *  servidor a partir de `ctx.inicio` (minuto+1); o player emenda o futuro
   *  exatamente ali (o passado não muda) e o relógio espera a resposta. */
  pedirReplan?: (ctx: ContextoDoReplan) => Promise<MatchPlan | null>;
  /** LEGACY (Partida Viva): o campo está aberto — trilhos, prazos, acréscimos, números ao vivo. */
  modoCampo?: boolean;
  /**
   * ETAPA 5 — O DIRETOR (src/partidaViva/diretor.ts): com o campo aberto, o modo de assistir. Relâmpago/Estendido
   * escolhem os lances e o resto vira ponte; Completa toca tudo (o time-lapse é do campo). Sem isto: tudo, como antes.
   */
  modoDeAssistir?: ModoDeAssistir;
  /** A formação trocada no dock vai ao pai (é ele que monta a escalação do replan). */
  onFormationChange?: (formation: string) => void;
  /** PLANO DE JOGO (F1 dos 3 menus): o estilo escolhido na home antes do jogo. Vira o
   *  comando de estilo no minuto 1 — o mesmo do dock, replan no servidor e custódia. */
  estiloInicial?: TacticalIntensityLevel;
  /**
   * CRIAR PARTIDA (14/12, docs/CRIAR-PARTIDA.md): duelo ao vivo contra outro manager. Quem decide o lance é quem
   * ataca: no do seu time você escolhe (e a escolha vai pra sala); no do rival o jogo para no lance e espera a
   * escolha DELE chegar. Sem isto, o jogo solo de sempre.
   */
  duelo?: DueloNoAparelho;
}

export interface DueloNoAparelho {
  /** A sua escolha num lance do seu time — vai pra sala. */
  enviar: (tipo: 'decisivo' | 'penalti', minuto: number, valor: string) => void;
  /** A escolha do rival num lance do time dele (null = ele não respondeu: vale a escolha automática). */
  esperar: (tipo: 'decisivo' | 'penalti', minuto: number) => Promise<string | null>;
  nomeDoRival: string;
}

/** Contexto de um replan: o do intervalo + o minuto do comando, o minuto em que o plano novo começa e quando cada reserva entrou. */
export type ContextoDoReplan = QuickPlanHalftimeContext & { minuto: number; inicio: number; entradas: Record<string, number>; causa?: CausaDoReplan };

export type ComandoSemMinuto =
  | { tipo: 'incentivar' | 'cobrar' | 'acalmar' }
  | { tipo: 'ordem'; ordem: 'segurar' | 'atacar_espaco' | 'marcar'; jogador: string; alvo?: string }
  | { tipo: 'estilo'; estilo: TacticalIntensityLevel }
  | { tipo: 'lenda'; jogador: string };
const RECARGA_GRITO_MIN = 15;
/** Quanto o relógio espera um replan antes de abandonar o pedido (o plano na tela segue). */
const ESPERA_REPLAN_MS = 8000;
/** O vermelho é aviso (não há o que escolher): o jogo segue com 10 sozinho depois disto. */
const PRAZO_VERMELHO_MS = 4000;
const DURACAO_GRITO_MIN = 10;

/** Narração rica vinda do backend (Sonnet) — chaves por beat_id e por minuto. */
export interface QuickNarrationOverride {
  beats: Record<string, string>;
  goals: Record<string, string>;
  reading?: string;
}

/** Carta de jogador pros 5 cards + banco (OVR cartola). */
export interface SquadCard {
  id: string;
  name: string;
  pos: string;
  ovr: number;
  fatigue: number;
  portrait: string | null;
  /** Ponte #2: fair play do jogador (risco de cartão). */
  fairPlay?: number;
  /** Partida Viva, Fase 9: atributos do duelo no momento decisivo. */
  attrs?: Partial<Record<AtributoDoDuelo, number>>;
}

/** Rótulo curto do lance pro eyebrow do banner amarelo. */
function eventKindLabel(e: MatchPlanEvent): string {
  if (e.kind.startsWith('goal_')) return L('Gol', 'Goal');
  const base = e.kind.replace(/_(home|away)$/, '');
  return ({
    save: L('Defesa', 'Save'), chance: L('Chance', 'Chance'), woodwork: L('Na trave', 'Woodwork'), counter: L('Contra-ataque', 'Counter-attack'),
    penalty: L('Pênalti', 'Penalty'), red: L('Vermelho', 'Red card'), shot: L('Finalização', 'Shot'),
  } as Record<string, string>)[base] ?? L('Lance', 'Play');
}

/** Estado físico em uma palavra com emoção (voz da marca). */
function fatigueWord(f: number): string {
  if (f <= 35) return L('inteiro', 'fresh');
  if (f <= 65) return L('no ritmo', 'in rhythm');
  if (f <= 85) return L('no limite', 'at the limit');
  return L('apagando', 'fading');
}

/** Nome curto pra UI: apelido entre aspas ("Juca") ou corta o sufixo " — fase".
 *  Ex.: 'José Carlos "Juca" de Andrade — Consolidação' → 'Juca'. */
function shortName(name: string | undefined): string {
  const raw = (name ?? '').trim();
  const nick = raw.match(/"([^"]+)"/);
  if (nick) return nick[1]!.trim();
  return raw.split(' — ')[0]!.trim();
}

/** Papel do jogador inferido da posição (pt-BR) — pondera a nota por função. */
function inferRatingRole(pos: string): 'gk' | 'def' | 'mid' | 'att' {
  const p = pos.toUpperCase();
  if (p.includes('GOL') || p === 'GK') return 'gk';
  if (/(ZAG|LD|LE|LAT|DEF)/.test(p)) return 'def';
  if (/(VOL|MC|MEI|MED|MD|ME)/.test(p)) return 'mid';
  return 'att';
}

/** Contexto vivo da partida pra nota respirar (placar, momento, minuto). */
export interface RatingCtx {
  pos: string;
  side: 'home' | 'away';
  /** Gols do time do jogador / gols sofridos. */
  teamGoals: number;
  oppGoals: number;
  /** Momento atual 0–100 na perspectiva da casa. */
  momentumHome: number;
  /** Minuto corrido — rampa o peso do contexto (começa neutro, diverge). */
  minute: number;
}

/**
 * Nota da partida (cartola) — VIVA. Sem ctx, cai na fórmula simples (compat).
 * Com ctx, a nota respira: atacante sobe com o time dominando, zagueiro/goleiro
 * pune gol sofrido e premia jogo limpo, goleiro cresce nas defesas. O OVR só
 * dá um empurrão suave — o protagonista é o que acontece em campo.
 */
export function matchRating(
  ovr: number,
  t?: { goals: number; shots: number; saves?: number },
  ctx?: RatingCtx,
): number {
  const goals = t?.goals ?? 0;
  const shots = t?.shots ?? 0;
  const saves = t?.saves ?? 0;

  if (!ctx) {
    const base = 6.0 + (ovr - 60) / 50;
    return Math.max(5.0, Math.min(9.9, base + goals * 0.9 + shots * 0.12));
  }

  const role = inferRatingRole(ctx.pos);
  let r = 6.2 + (ovr - 70) / 45;          // âncora ~6.2, OVR nudge ±~0.4
  r += goals * 1.05 + shots * 0.14 + saves * 0.22;

  const ramp = Math.min(1, ctx.minute / 30); // contexto entra ao longo do jogo
  const sideMom = ctx.side === 'home' ? ctx.momentumHome : 100 - ctx.momentumHome;
  const momTilt = (sideMom - 50) / 100;       // -0.5..+0.5

  if (role === 'att') {
    r += (ctx.teamGoals * 0.16 + momTilt * 0.9) * ramp;
  } else if (role === 'mid') {
    r += (ctx.teamGoals * 0.12 - ctx.oppGoals * 0.08 + momTilt * 0.7) * ramp;
  } else if (role === 'def') {
    r += (ctx.oppGoals === 0 ? 0.35 : -ctx.oppGoals * 0.34) * ramp + momTilt * 0.45 * ramp;
  } else {
    r += (ctx.oppGoals === 0 ? 0.45 : -ctx.oppGoals * 0.30) * ramp + saves * 0.05;
  }

  return Math.max(5.0, Math.min(9.9, r));
}

/** Linha de elenco no padrão editorial "Today's roster" (rail por estado). */
function RosterRow({ card, isTop, rating, subbable, onSub }: {
  card: SquadCard;
  isTop: boolean;
  rating?: number;
  subbable?: boolean;
  onSub?: () => void;
}) {
  // DS 2027: rail rua pro destaque, atenção pro cansado, linha pro resto.
  const rail = isTop ? 'border-l-rua' : card.fatigue > 85 ? 'border-l-atencao' : 'border-l-linha';
  const tired = card.fatigue > 85;
  const inner = (
    <>
      {/* Foto do jogador — destaque (anel rua) pra quem brilha, cinza pros demais. */}
      {card.portrait ? (
        <img
          src={card.portrait}
          alt=""
          className={`h-9 w-9 shrink-0 rounded-full object-cover object-top ${isTop ? 'border-2 border-rua' : 'grayscale opacity-90'}`}
        />
      ) : (
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-concreto font-impact text-[14px] text-suave ${isTop ? 'border-2 border-rua' : ''}`}
          aria-hidden
        >
          {card.name.trim().charAt(0).toUpperCase() || '?'}
        </span>
      )}
      <span className={`w-8 shrink-0 text-center font-impact text-[18px] leading-none tabular-nums ${isTop ? 'text-rua' : 'text-papel'}`}>
        {card.ovr}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-voz text-[19px] leading-none text-papel">
          {shortName(card.name)}
        </span>
        <span className={`mt-1 block font-prova text-[9.5px] font-bold uppercase tracking-[0.1em] ${tired ? 'text-atencao' : 'text-mudo'}`}>
          {posLabel(card.pos)} · {fatigueWord(card.fatigue)}
        </span>
      </span>
      {rating !== undefined && (
        <span className={`shrink-0 font-spray font-black text-[20px] leading-none tabular-nums ${rating >= 7.5 ? 'text-rua' : 'text-suave'}`}>
          {rating.toFixed(1)}
        </span>
      )}
      {subbable && <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-rua" strokeWidth={2.5} aria-hidden />}
    </>
  );
  const cls = `flex min-h-[50px] w-full min-w-0 items-center gap-2.5 border-l-[3px] bg-concreto px-2.5 py-1.5 text-left ${rail}`;
  return subbable ? (
    <button type="button" onClick={onSub} className={`${cls} transition-colors hover:bg-linha active:translate-y-px`}>{inner}</button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

type PlayerPhase = 'playing' | 'beat' | 'halftime' | 'celebration' | 'penalty' | 'forced' | 'clutch' | 'sub' | 'shootout' | 'done' | 'leadin';

/** Momento forçado: lesão (escolhe quem entra) ou vermelho (banner + 10 em campo). */
interface ForcedMoment {
  kind: 'injury' | 'red';
  idx: number;
  minute: number;
  outName: string;
  outId?: string;
}

/** Batedor disponível pra cobrar pênalti (item: escolha no feed, sem modal). */
export interface PenaltyTaker {
  id: string;
  name: string;
  finalizacao: number;
  portrait: string | null;
}

interface GoalCelebration {
  key: string;
  name: string;
  portrait: string | null;
  narrative: string;
  side: 'home' | 'away';
}

/** Chips do dock de estilo (ordem defesa → ataque, como o eixo do fit). */
const STYLE_CHIPS: { id: TacticalIntensityLevel; label: string }[] = [
  { id: 'defend', label: L('Retranca', 'Park the bus') },
  { id: 'counter', label: L('Contra', 'Counter') },
  { id: 'possession', label: L('Posse', 'Possession') },
  { id: 'press', label: L('Pressão', 'Press') },
  { id: 'attack', label: L('Ataque', 'Attack') },
];

/** Formações que o seletor ao vivo cicla + viés territorial (afeta o momento). */
const FORMATION_TILT: Record<string, number> = {
  '3-4-3': 5, '4-3-3': 2, '4-2-3-1': 1, '4-4-2': 0, '3-5-2': 0, '5-3-2': -5,
};

const FEED_STYLE: Record<QuickPlanFeedItem['kind'], string> = {
  insight: 'text-suave',
  decision: 'text-rua',
  goal_home: 'text-rua font-bold',
  goal_away: 'text-papel font-bold',
  save: 'text-papel',
  chance: 'text-papel',
  woodwork: 'text-atencao font-semibold',
  counter: 'text-papel',
  penalty: 'text-rua font-bold',
  red: 'text-[var(--color-event-card-red)] font-semibold',
  yellow: 'text-[var(--color-event-card-yellow)] font-semibold',
  injury: 'text-atencao font-semibold',
  halftime: 'font-prova text-mudo uppercase tracking-[0.2em] text-[10px]',
};

/** Tempo real por minuto de jogo CORRIDO (relógio 1,2,3…). 90 min ≈ 22s. */
const CLOCK_MS = 240;
// Os tempos de tela do lance moram em temposDoLance.ts (uma conta só com o diretor e as réguas).
export { acrescimoDaEtapa, HOLD_MS, LEADIN_MS, LEADIN_REACT_MS, MINUTO_COM_LANCE_MS, PRAZO_DECISIVO_MS } from './temposDoLance';


export function QuickPlanPlayer({ plan, resultadoExp, onComplete, speedMultiplier = 1.0, onSecondHalf, portraitOf, homeCrestUrl, awayCrestUrl, homeName, awayName, legacyBoosters, legacyLookup, initialFormation, fieldCards, awayCards, benchCards, onSubstitution, secondHalfLineup, narration, buildShootout, agentTraits, onAoVivo, segurarLance, relogioMs, relogio, registrarResposta, golEsperaCampo, pedirReplan, modoCampo = false, modoDeAssistir, onFormationChange, estiloInicial, duelo }: Props) {
  void speedMultiplier;
  const [phase, setPhase] = useState<PlayerPhase>('playing');
  const [minute, setMinute] = useState(0);
  const [highlight, setHighlight] = useState<MatchPlanEvent | null>(null);
  // Elenco vivo (subs a qualquer momento mexem aqui).
  const [field, setField] = useState<SquadCard[]>(fieldCards ?? []);
  const [benchPool, setBenchPool] = useState<SquadCard[]>(benchCards ?? []);
  // Teto de 5 substituições (intervalo + durante o jogo, budget compartilhado).
  // Lesão NÃO conta (é forçada). Atacante pode entrar no gol — sem filtro de
  // posição; ele joga com os atributos dele, então "pesa" naturalmente no time.
  const MAX_SUBS = 5;
  const [subsUsed, setSubsUsed] = useState(0);
  const subsUsedRef = useRef(0);
  const pausadoRef = useRef(false);
  /** Aba escondida (27/11): o relógio espera o manager voltar — antes a partida corria sem ninguém olhando. */
  const ocultoRef = useRef(false);
  const adiadoRef = useRef<number | null>(null);
  const bumpSubs = (n: number) => { if (n <= 0) return; subsUsedRef.current += n; setSubsUsed(subsUsedRef.current); };
  const [subOut, setSubOut] = useState<string | null>(null); // id do titular escolhido pra sair
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [activeBeat, setActiveBeat] = useState<AnalystBeat | null>(null);
  // FX flutuante do impacto da decisão (sobe da barra de momento e some).
  const [floatFx, setFloatFx] = useState<{ key: number; text: string; tier: 'pos' | 'neg' | 'neutral' | 'crit' } | null>(null);
  // Chamada de transição ("Olha o contra-ataque!") antes de um lance de alto sinal.
  const [leadIn, setLeadIn] = useState<TransitionLeadIn | null>(null);
  // A chamada vira reação opcional (1 toque): a leitura certa vira peso no replan.
  const [leadInReactable, setLeadInReactable] = useState(false);
  const [feed, setFeed] = useState<QuickPlanFeedItem[]>([]);
  // Estilo de jogo AO VIVO — escolha certa converte gol, errada custa caro.
  const [style, setStyle] = useState<TacticalIntensityLevel>('possession');
  // LEGACY — cada lenda em campo dá um buff de time (1 uso CADA, dura ~15').
  // O manager escolhe QUAL ativar e QUANDO (defesa sob pressão, ataque pra pressionar).
  const [legacyActive, setLegacyActive] = useState(false);
  const [legacyUsedIds, setLegacyUsedIds] = useState<Set<string>>(() => new Set());
  const [legacyPickerOpen, setLegacyPickerOpen] = useState(false);
  // Formação ao vivo — cicla a partir da inicial. Mexe na barra de momento; no jogo, só pelo replan (papéis novos no motor).
  const [formation, setFormation] = useState<string>(initialFormation ?? '4-3-3');
  const formationRef = useRef<string>(initialFormation ?? '4-3-3'); // lido no tick
  const [celebration, setCelebration] = useState<GoalCelebration | null>(null);
  const [penalty, setPenalty] = useState<{ idx: number; minute: number } | null>(null);
  /** CRIAR PARTIDA: o lance é do rival — o jogo segura aqui até a escolha dele chegar. */
  const [esperaRival, setEsperaRival] = useState<{ tipo: 'decisivo' | 'penalti'; idx: number; minute: number; texto: string } | null>(null);
  const esperaRivalRef = useRef(esperaRival);
  esperaRivalRef.current = esperaRival;
  const [forced, setForced] = useState<ForcedMoment | null>(null);
  const [clutch, setClutch] = useState<{ moment: ClutchMoment; idx: number; duelo: Duelo | null } | null>(null);
  const [shootoutSetup, setShootoutSetup] = useState<ShootoutSetup | null>(null);
  const [shootoutResult, setShootoutResult] = useState<ShootoutResult | null>(null);
  const [doneInfo, setDoneInfo] = useState<{
    verdicts: BeatVerdict[];
    reading: { good: number; total: number };
    skipped: number;
    stats: { homeShots: number; awayShots: number; homeSaves: number; awaySaves: number; possessionHome: number };
  } | null>(null);

  // UMA VERDADE SÓ: os lances são os do plano do servidor, e só eles (cartão,
  // lesão e expulsão também — o aparelho não semeia nada).
  // LEGACY: lances de baixa tensão comprimidos (só o visual; ver src/partidaViva/compressao.ts).
  const naTela = (evs: readonly MatchPlanEvent[]) => (modoCampo ? comprimirEventos(evs) : [...evs]);
  const eventsRef = useRef<MatchPlanEvent[]>(naTela(plan.events));
  /** As escolhas do manager (momento decisivo por minuto, batedor por minuto) — vão no relato. */
  const escolhasRef = useRef<Escolhas>(escolhasVazias());
  const beatsQueueRef = useRef<AnalystBeat[]>([...(plan.analyst_beats ?? [])]);
  const momentumRef = useRef<number[]>([...plan.momentum_curve]);
  /** Fase 12: o fluxo do plano por minuto (o replan reescreve do minuto dele em diante). */
  const fluxoRef = useRef(new Map((plan.fluxo ?? []).map((f) => [f[0], f] as const)));
  /** Fase 2 do Motor de Posses: a jogada de cada minuto e o fôlego do servidor (o replan reescreve do minuto dele). */
  const jogadasRef = useRef(new Map<number, JogadaDoPlano>());
  /** Etapa 3 (minuto inteiro): todas as posses de cada minuto, em ordem; `jogadasRef` guarda a primeira. */
  const jogadasDoMinutoRef = useRef(new Map<number, JogadaDoPlano[]>());
  /** Sobe a cada vez que as jogadas mudam (o roteiro do diretor é refeito com elas). */
  const jogadasVersaoRef = useRef(0);
  const guardarJogadas = (lista: readonly JogadaDoPlano[], desde: number) => {
    jogadasVersaoRef.current += 1;
    for (const m of [...jogadasDoMinutoRef.current.keys()]) if (m >= desde) { jogadasDoMinutoRef.current.delete(m); jogadasRef.current.delete(m); }
    for (const j of lista) {
      if (j.m < desde) continue;
      const l = jogadasDoMinutoRef.current.get(j.m) ?? [];
      l.push(j);
      jogadasDoMinutoRef.current.set(j.m, l);
      if (!jogadasRef.current.has(j.m)) jogadasRef.current.set(j.m, j);
    }
  };
  if (!jogadasDoMinutoRef.current.size && plan.jogadas?.length) guardarJogadas(plan.jogadas, 0);
  const folegoRef = useRef(new Map((plan.folego ?? []).map((f) => [f[0], f[1]] as const)));
  const emendarFluxo = (novo: MatchPlan, desde: number) => {
    for (const f of novo.fluxo ?? []) if (f[0] >= desde) fluxoRef.current.set(f[0], f);
    guardarJogadas(novo.jogadas ?? [], desde);
    for (const f of novo.folego ?? []) if (f[0] >= desde) folegoRef.current.set(f[0], f[1]);
  };
  /**
   * Fase 12 — CONSEQUÊNCIA VISÍVEL: 10' depois de um comando (grito, ordem, troca,
   * estilo), a narração conta o que mudou — posse, roubadas e chutes NAQUELA janela,
   * medidos do fluxo e dos lances mostrados. Só o que aconteceu, sem inventar.
   */
  const efeitosRef = useRef<{ id: string; rotulo: string; desde: number }[]>([]);
  const registrarEfeito = (rotulo: string) => {
    if (!modoCampo) return;
    const m = minuteRef.current;
    efeitosRef.current = [...efeitosRef.current.filter((e) => e.rotulo !== rotulo), { id: `${rotulo}-${m}`, rotulo, desde: m }];
  };
  /** Acréscimos: o juiz soma o tempo parado do tempo (gols, cartões, lesões, trocas). */
  const acrescimoRef = useRef(0);
  const [acrescimo, setAcrescimo] = useState(0);
  const acrescimoDe = (tempo: 1 | 2) => acrescimoDaEtapa(eventsRef.current.slice(0, eventIdxRef.current), tempo, subsUsedRef.current);
  const posseDoMinuto = (m: number) => {
    const f = fluxoRef.current.get(m);
    return f ? { lado: f[1] === 'h' ? 'home' as const : 'away' as const, zona: f[2], roubou: f[3] === 1, ator: f[4] } : null;
  };
  /** Números ao vivo: dos lances JÁ mostrados (com estilo/decisões aplicados) + posse do fluxo. */
  const numerosAte = (m: number) => {
    const vistos = eventsRef.current.slice(0, eventIdxRef.current);
    const n = { chutes: [0, 0] as [number, number], noGol: [0, 0] as [number, number], xg: [0, 0] as [number, number], escanteios: [0, 0] as [number, number], faltas: [0, 0] as [number, number] };
    for (const e of vistos) {
      const i = e.actor_side === 'home' ? 0 : 1;
      const k = e.kind.replace(/_(home|away)$/, '');
      // 'narrative' com xG = o gol que virou momento decisivo (resolvido): continua sendo um chute.
      if (['shot', 'save', 'chance', 'woodwork', 'goal'].includes(k) || (k === 'narrative' && (e.xg ?? 0) > 0)) { n.chutes[i]++; n.xg[i] += e.xg ?? 0; }
      if (k === 'save' || k === 'goal') n.noGol[i]++;
      const acoes = e.cadeia?.acoes ?? [];
      if (k === 'corner' || acoes.some((a) => a.t === 'escanteio')) n.escanteios[i]++;
      // Falta: quem COMETE (no cartão é o autor; nas jogadas, o time que defende).
      if (k === 'yellow' || k === 'red') n.faltas[i]++;
      else if (acoes.some((a) => a.t === 'falta')) n.faltas[1 - i]++;
    }
    let casa = 0, total = 0;
    for (const [min, f] of fluxoRef.current) if (min <= m) { total++; if (f[1] === 'h') casa++; }
    return { posse: total ? Math.round((100 * casa) / total) : 50, ...n, xg: [Math.round(n.xg[0] * 10) / 10, Math.round(n.xg[1] * 10) / 10] as [number, number] };
  };
  const styleRef = useRef<TacticalIntensityLevel>('possession'); // lido no tick (closure sempre fresca)
  // FABLE/DNA — log dos estilos ativados ao vivo (alimenta o eixo do clube).
  const styleLogRef = useRef<TacticalIntensityLevel[]>([]);
  const legacyActiveRef = useRef(false);
  const legacyUntilRef = useRef(0);
  const legacyNameRef = useRef('');
  const ledgerRef = useRef<BeatDecisionRecord[]>([]);
  const minuteRef = useRef(0);          // relógio corrido
  const eventIdxRef = useRef(0);        // ponteiro no próximo evento (lista ordenada por minuto)
  const timerRef = useRef<number | null>(null);
  const scoreRef = useRef({ home: 0, away: 0 });
  // Ponte #1: a casa esteve atrás em algum momento? Habilita o bônus "Virada Épica".
  const wasLosingRef = useRef(false);
  const cardsRef = useRef({ cardsHome: 0, cardsAway: 0, sentOffHome: 0, sentOffAway: 0 });
  const offeredRef = useRef(0);
  const offeredBeatsRef = useRef<AnalystBeat[]>([]);
  const htDoneRef = useRef(false);
  const replannedRef = useRef(false);
  const completedRef = useRef(false);
  const fxSeqRef = useRef(0); // chave única do FX flutuante (retrigger AnimatePresence)
  const prevEventKindRef = useRef<MatchPlanEvent['kind'] | undefined>(undefined); // p/ detectar rebote
  const leadInPendingRef = useRef<{ ev: MatchPlanEvent; idx: number } | null>(null); // lance aguardando a reação
  /** MATCH DIRECTOR 2.0 (28/11): o lance deste minuto, enquanto a chamada/o decisivo seguram ele — o campo se posiciona. */
  const aVistaRef = useRef<MatchPlanEvent | null>(null);
  // (no minuto ANTES do lance, `cedo`: o campo já começa a aproximar quem vai agir nele)
  const aVistaDe = (ev: MatchPlanEvent | null | undefined, m: number, cedo = false) =>
    ev && ev.minute === (cedo ? m + 1 : m) && ev.cadeia?.acoes.length && !ev.kind.startsWith('penalty_')
      ? { chave: `${ev.minute}-${ev.kind}-${ev.actor_id ?? ''}`, lado: ev.actor_side, cadeia: ev.cadeia, gol: ev.kind.startsWith('goal_'), autorId: ev.actor_id ?? undefined, cedo }
      : null;
  const leadInResolvedRef = useRef(false); // evita reação + timeout dispararem 2×
  // Tally por jogador (gols/chutes/defesas) → nota da partida + crédito (Fase D).
  const statsRef = useRef<Record<string, { goals: number; shots: number; saves: number; side: 'home' | 'away' }>>({});

  const tally = (id: string | undefined, side: 'home' | 'away', field: 'goals' | 'shots' | 'saves') => {
    if (!id) return;
    const cur = statsRef.current[id] ?? { goals: 0, shots: 0, saves: 0, side };
    cur[field] += 1;
    statsRef.current[id] = cur;
  };

  const feedSeqRef = useRef(0);
  const pushFeed = (item: QuickPlanFeedItem) => {
    feedSeqRef.current += 1;
    const unique = { ...item, id: `${item.id}#${feedSeqRef.current}` }; // key sempre única
    setFeed((prev) => [...prev, unique].slice(-QUICK_PLAN_FEED_MAX));
  };

  /** Troca de estilo AO VIVO: empurra a barra de momento (sensação na hora) e
   *  anuncia. UMA VERDADE SÓ: o efeito no PLACAR vem só pelo servidor — o estilo
   *  vira um comando e o motor refaz o futuro a partir de 3 minutos depois. */
  const changeStyle = (next: TacticalIntensityLevel) => {
    if (next === styleRef.current) return;
    styleRef.current = next;
    setStyle(next);
    styleLogRef.current.push(next); // FABLE/DNA — cada escolha marca o eixo do clube
    registrarEfeito(L(`o estilo ${STYLE_LABEL[next]}`, `the ${STYLE_LABEL[next]} style`));
    comandar({ tipo: 'estilo', estilo: next });
    const m = minuteRef.current;
    momentumRef.current = nudgeMomentumCurve(momentumRef.current, m, styleMomentumBias(next));
    pushFeed({ id: `style-${m}`, minute: m, kind: 'decision', text: L(`Estilo: ${STYLE_LABEL[next]} — ${TACTICAL_INTENSITY_PRESETS[next].description}`, `Style: ${STYLE_LABEL[next]} — ${TACTICAL_INTENSITY_PRESETS[next].description}`) });
    // FABLE — ECO DO AGENTE: um jogador do XI responde ao comando no feed,
    // coerente com o agentProfile dele (abraça / resmunga / cumpre). O comando
    // deixa de ser toggle mudo e vira conversa com o elenco.
    const echo = buildAgentEcho({
      style: next,
      field: field.map((c) => ({ id: c.id, name: c.name, pos: c.pos })),
      traits: agentTraits ?? {},
      seed: plan.seed,
      minute: m,
    });
    if (echo) {
      window.setTimeout(() => {
        pushFeed({ id: `echo-${m}`, minute: m, kind: 'insight', text: echo.text, side: 'home', actorId: echo.playerId });
      }, 900);
    }
  };

  // Buffs de legacy DISPONÍVEIS agora — derivados do elenco VIVO em campo (field),
  // então uma lenda que ENTRA por substituição também passa a oferecer o buff.
  // Fallback pro prop legacyBoosters (kickoff) quando não há lookup.
  const liveBoosters = useMemo<{ id: string; name: string; label: string; pct: number }[]>(() => {
    if (legacyLookup && Object.keys(legacyLookup).length) {
      const out: { id: string; name: string; label: string; pct: number }[] = [];
      for (const c of field) {
        const lg = legacyLookup[c.id];
        if (lg) out.push({ id: c.id, name: lg.name, label: lg.label, pct: lg.pct });
      }
      return out.slice(0, 3);
    }
    return legacyBoosters ?? [];
  }, [field, legacyLookup, legacyBoosters]);
  const availableBoosters = liveBoosters.filter((b) => !legacyUsedIds.has(b.id));

  /** LEGACY: ativa UM buff escolhido (1 uso por lenda, ~15'). Empurra a barra de
   *  momento na hora; UMA VERDADE SÓ: o efeito no jogo é um comando `lenda` que
   *  o motor aplica por 15' no replan (nada de gol extra sorteado aqui). */
  const activateLegacy = (buff: { id: string; name: string; label: string; pct: number }) => {
    if (legacyActiveRef.current || legacyUsedIds.has(buff.id)) return;
    const m = minuteRef.current;
    legacyNameRef.current = buff.name;
    legacyActiveRef.current = true;
    legacyUntilRef.current = m + 15;
    setLegacyActive(true);
    setLegacyUsedIds((prev) => new Set(prev).add(buff.id));
    setLegacyPickerOpen(false);
    momentumRef.current = nudgeMomentumCurve(momentumRef.current, m, Math.min(18, buff.pct * 2 + 4));
    pushFeed({ id: `legacy-${buff.id}-${m}`, minute: m, kind: 'decision', text: `Legacy: @${buff.name} +${buff.pct}% ${legacyLabel(buff.label)}` });
    comandar({ tipo: 'lenda', jogador: buff.id });
  };

  /** Cicla a formação ao vivo: muda a forma do time e empurra a barra de momento
   *  conforme o quão ofensiva ela é. UMA VERDADE SÓ: a formação nova vai ao pai e
   *  o motor refaz o futuro com os papéis novos (matchup matrix nova). */
  const cycleFormation = () => {
    const idx = FORMATIONS.indexOf(formation);
    aplicarFormacao(FORMATIONS[(idx + 1) % FORMATIONS.length] ?? '4-3-3');
  };
  /** Troca pra uma formação ESPECÍFICA (botão cicla; a voz diz qual). */
  const aplicarFormacao = (next: string) => {
    if (!FORMATIONS.includes(next) || next === formationRef.current) return;
    formationRef.current = next;
    setFormation(next);
    onFormationChange?.(next);
    const m = minuteRef.current;
    momentumRef.current = nudgeMomentumCurve(momentumRef.current, m, FORMATION_TILT[next] ?? 0);
    pushFeed({ id: `form-${m}-${next}`, minute: m, kind: 'decision', text: L(`Formação: ${next}`, `Formation: ${next}`) });
    registrarEfeito(L(`a formação ${next}`, `the ${next} formation`));
    replanAoVivo();
  };

  /** Agenda o próximo passo do relógio (pausa quando uma decisão está aberta). */
  const pararRelogio = () => {
    if (timerRef.current != null) window.clearTimeout(timerRef.current);
    if (relogio?.pendente) relogio.cancelar();
  };
  const passoDoRelogio = () => { relogioIdRef.current = null; ultimoTickRef.current = Date.now(); tickRef.current(); };
  const scheduleNext = (delay: number) => {
    pararRelogio();
    if (pausadoRef.current) return; // prancheta do LEGACY: o relógio espera o manager voltar ao jogo
    // LEGACY: o minuto anda no tempo do campo (aba escondida = campo parado = relógio parado).
    if (modoCampoRef.current && relogio) { timerRef.current = null; relogio.agendar(delay, passoDoRelogio); return; }
    if (ocultoRef.current) { adiadoRef.current = delay; return; } // aba escondida: segue quando voltar
    const id = window.setTimeout(() => { if (timerRef.current === id) timerRef.current = null; passoDoRelogio(); }, delay);
    timerRef.current = id;
    relogioIdRef.current = id;
  };
  /** O timeout pendente é o do relógio (e não o de outra fase que também usa timerRef)? */
  const relogioIdRef = useRef<number | null>(null);
  /** Quando o relógio andou pela última vez (o vigia abaixo destrava se parar sem motivo). */
  const ultimoTickRef = useRef(Date.now());
  const tickRef = useRef<() => void>(() => {});
  const modoCampoRef = useRef(modoCampo);
  modoCampoRef.current = modoCampo;
  // ETAPA 5 — O DIRETOR. O roteiro sai do plano que está na tela; o replan (eventos novos) e a troca de modo refazem o
  // futuro a partir do minuto atual — o que já passou fica como foi mostrado.
  const modoDeAssistirRef = useRef(modoDeAssistir);
  modoDeAssistirRef.current = modoDeAssistir;
  /** Fase 3 — as provas que voltaram com os replans, esperando a janela de 10 posses fechar. */
  const provasRef = useRef<{ rotulo: string; prova: ProvaDeCausa }[]>([]);
  /** As provas já fechadas (o analista do intervalo lê qual comando mais mudou o jogo). */
  const provasFechadasRef = useRef<{ rotulo: string; prova: ProvaDeCausa }[]>([]);
  const roteiroRef = useRef<{ evs: MatchPlanEvent[]; modo: ModoDeAssistir; versao: number; provas: number; r: Roteiro } | null>(null);
  /** F7 inovar 6: os arcos do manager (quem errou no gol sofrido e o lance de volta), refeitos com o roteiro. */
  const arcosRef = useRef<Arco[]>([]);
  const roteiroAgora = (): Roteiro | null => {
    const modo = modoDeAssistirRef.current;
    if (!modoCampoRef.current || !modo) return null;
    const evs = eventsRef.current;
    const c = roteiroRef.current;
    // (a prova do comando chega junto com o replan: o roteiro refaz pra pôr na tela o lance que só existe com ele)
    const provas = provasRef.current.length + provasFechadasRef.current.length;
    if (c && c.evs === evs && c.modo === modo && c.versao === jogadasVersaoRef.current && c.provas === provas) return c.r;
    const todas = [...jogadasDoMinutoRef.current.values()].flat();
    arcosRef.current = arcosDaPartida(evs, todas, 'home');
    const r = roteiroDaPartida(evs, todas, modo, {
      arcos: arcosRef.current,
      desde: minuteRef.current, anterior: c?.r, beats: (plan.analyst_beats ?? []).map((b) => b.minute), momento: momentumRef.current,
      doComando: [...provasRef.current, ...provasFechadasRef.current].map((p) => p.prova.so_com),
    });
    roteiroRef.current = { evs, modo, versao: jogadasVersaoRef.current, provas, r };
    return r;
  };
  /** O lance entra em cena? Fora do roteiro (Relâmpago/Estendido), ele só vai pro feed e pros números. */
  const encena = (e: MatchPlanEvent): boolean => { const r = roteiroAgora(); return !r || r.encenados.has(chaveDoMomento(e)); };
  /** O próximo lance que entra em cena (a partir do evento da vez). */
  const proximoEmCena = (): MatchPlanEvent | undefined => {
    for (let i = eventIdxRef.current; i < eventsRef.current.length; i++) { const e = eventsRef.current[i]!; if (encena(e)) return e; }
    return undefined;
  };
  // Saiu do campo no meio: a espera em andamento passa pro relógio da Rápida. Campo montando (PixiJS) ou morto: o
  // relógio anda por aqui, em 1×, até o laço do campo bater.
  useEffect(() => {
    if (!relogio) return undefined;
    if (!modoCampo) {
      const falta = relogio.restante;
      if (falta != null) scheduleNext(Math.min(falta, 600));
      return undefined;
    }
    const iv = window.setInterval(() => {
      if (!document.hidden && !pausadoRef.current && relogio.semCampo(performance.now())) relogio.andar(200);
    }, 200);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modoCampo, relogio]);
  // A partida ao vivo não anda com a aba escondida: o campo (requestAnimationFrame) para sozinho; o relógio,
  // não — abrir a partida atrás de outra janela fazia o manager chegar e encontrar o jogo no 10'.
  useEffect(() => {
    if (!modoCampo || typeof document === 'undefined') return undefined;
    const mudou = () => {
      if (document.hidden) {
        if (ocultoRef.current) return;
        ocultoRef.current = true;
        const t = timerRef.current;
        if (t != null && t === relogioIdRef.current) { window.clearTimeout(t); timerRef.current = null; relogioIdRef.current = null; adiadoRef.current = 400; }
        return;
      }
      ocultoRef.current = false;
      const d = adiadoRef.current;
      adiadoRef.current = null;
      if (d != null) scheduleNext(Math.max(400, d));
    };
    mudou();
    document.addEventListener('visibilitychange', mudou);
    return () => document.removeEventListener('visibilitychange', mudou);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modoCampo]);

  /**
   * UMA VERDADE SÓ: a ÚNICA função que soma gol no placar desta tela. Só é
   * chamada depois que `golDoLance` (a mesma função da custódia) disse que o
   * gol deste lance acontece — pela escolha do manager ou pelo que o motor
   * decidiu. `feedId` null = quem chamou já escreveu no feed.
   */
  const marcarGol = (side: 'home' | 'away', autorId: string | undefined, minute: number, feedId: string | null, text: string) => {
    if (side === 'home') {
      scoreRef.current.home += 1;
      setHomeScore((v) => v + 1);
    } else {
      scoreRef.current.away += 1;
      setAwayScore((v) => v + 1);
      if (scoreRef.current.away > scoreRef.current.home) wasLosingRef.current = true;
    }
    tally(autorId, side, 'goals');
    tally(autorId, side, 'shots');
    if (feedId) pushFeed({ id: feedId, minute, kind: side === 'home' ? 'goal_home' : 'goal_away', text, side, actorId: autorId });
  };

  const processEvent = (e: MatchPlanEvent, idx: number) => {
    const base = e.kind.replace(/_(home|away)$/, '');
    // Tally por jogador (nota): chute do autor (o gol tabula em `marcarGol`).
    if (base === 'shot' || base === 'chance' || base === 'woodwork') tally(e.actor_id, e.actor_side, 'shots');
    if (base === 'goal') {
      // Gol SEM momento decisivo (plano de antes da Fase 0): vale o que o motor decidiu.
      const lance = lanceDe(e);
      if (lance && golDoLance(lance, escolhasRef.current)) marcarGol(e.actor_side, e.actor_id, e.minute, `g-${idx}`, e.text);
    } else if (e.kind === 'yellow_home') {
      cardsRef.current.cardsHome += 1;
      pushFeed({ id: `y-${idx}`, minute: e.minute, kind: 'yellow', text: e.text, side: 'home', actorId: e.actor_id });
    } else if (e.kind === 'yellow_away') {
      cardsRef.current.cardsAway += 1;
      pushFeed({ id: `y-${idx}`, minute: e.minute, kind: 'yellow', text: e.text, side: 'away', actorId: e.actor_id });
    } else if (e.kind === 'injury_away') {
      pushFeed({ id: `inj-${idx}`, minute: e.minute, kind: 'injury', text: e.text, side: 'away', actorId: e.actor_id });
    } else if (e.kind === 'red_home') {
      cardsRef.current.sentOffHome += 1;
      pushFeed({ id: `r-${idx}`, minute: e.minute, kind: 'red', text: e.text, side: 'home', actorId: e.actor_id });
    } else if (e.kind === 'red_away') {
      cardsRef.current.sentOffAway += 1;
      pushFeed({ id: `r-${idx}`, minute: e.minute, kind: 'red', text: e.text, side: 'away', actorId: e.actor_id });
    } else if (e.kind === 'narrative' && e.tecnico?.aprendeu) {
      // F7 inovar 4: o técnico deles LEU o hábito do manager (tecnico.habito) — o manager vê que foi lido.
      pushFeed({ id: `tl-${idx}`, minute: e.minute, kind: 'insight', text: e.text, side: 'away' });
    } else if (e.kind === 'narrative' && e.plano_salvo) {
      // Fase 4: o adversário AUSENTE comandando pelo plano salvo dele (o que ele decidiu de verdade).
      pushFeed({ id: `ps-${idx}`, minute: e.minute, kind: 'insight', text: e.text, side: 'away' });
    } else if (base === 'save' || base === 'chance' || base === 'woodwork' || base === 'counter') {
      // Momentos dramáticos de construção entram no feed (contam a história).
      pushFeed({ id: `m-${idx}`, minute: e.minute, kind: base as 'save' | 'chance' | 'woodwork' | 'counter', text: e.text, side: e.actor_side, actorId: e.actor_id });
    }
    // buildup/corner/shot ficam só no palco principal (ritmo, sem poluir o feed)
  };

  const finalize = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    const verdicts = computeBeatVerdicts(eventsRef.current, ledgerRef.current);
    const reading = computeReadingScore(ledgerRef.current, offeredRef.current);
    // Estatísticas pro pós-jogo (a partir dos eventos do plano).
    const isShotKind = (k: string) => /^(shot|chance|goal|save|woodwork)_/.test(k);
    const evs = eventsRef.current;
    const stats = {
      homeShots: evs.filter((e) => isShotKind(e.kind) && e.actor_side === 'home').length,
      awayShots: evs.filter((e) => isShotKind(e.kind) && e.actor_side === 'away').length,
      // "Defesaça do nosso goleiro" = finalização do adversário que foi defendida.
      homeSaves: evs.filter((e) => e.kind === 'save_away').length,
      awaySaves: evs.filter((e) => e.kind === 'save_home').length,
      // Posse REAL do motor (minutos de bola) quando disponível; senão, o velho
      // proxy de média de momento (compat com planos antigos).
      possessionHome: plan.possession_home_pct != null
        ? Math.round(plan.possession_home_pct)
        : momentumRef.current.length
          ? Math.round(momentumRef.current.reduce((s, m) => s + m, 0) / momentumRef.current.length)
          : 50,
    };
    const skipped = Math.max(0, offeredBeatsRef.current.length - ledgerRef.current.length);
    setDoneInfo({ verdicts, reading, skipped, stats });

    const emitComplete = (shootout?: ShootoutResult) => {
      // FABLE/Cicatrizes — herói do fim: gol da casa aos 85'+ no tempo normal.
      const lateHeroIds = [...new Set(
        eventsRef.current
          .filter((e) => e.kind === 'goal_home' && e.minute >= 85 && e.actor_id)
          .map((e) => e.actor_id as string),
      )];
      onComplete?.(plan, {
        homeScore: scoreRef.current.home,
        awayScore: scoreRef.current.away,
        ledger: [...ledgerRef.current],
        verdicts,
        reading,
        replanned: replannedRef.current,
        playerStats: { ...statsRef.current },
        homeOnPitch: field.map((p) => p.id),
        stats: { homeShots: stats.homeShots, awayShots: stats.awayShots, possessionHome: stats.possessionHome, wasLosing: wasLosingRef.current },
        shootout: shootout
          ? {
              winner: shootout.winner,
              homeTally: shootout.homeTally,
              awayTally: shootout.awayTally,
              // FABLE/Cicatrizes — cobranças da casa (erro marca; conversão cura).
              homeKicks: shootout.kicks
                .filter((k) => k.side === 'home')
                .map((k) => ({ kickerId: k.kickerId, scored: k.scored })),
            }
          : undefined,
        styleLog: [...styleLogRef.current],
        lateHeroIds,
        escolhas: { decisivos: { ...escolhasRef.current.decisivos }, penaltis: { ...escolhasRef.current.penaltis } },
      });
    };
    completeMatchRef.current = emitComplete;

    // EMPATE → DISPUTA DE PÊNALTIS (nenhum jogo termina empatado).
    if (scoreRef.current.home === scoreRef.current.away && buildShootout) {
      const setup = buildShootout();
      if (setup && setup.homeKickers.length >= 5 && setup.awayKickers.length >= 1) {
        setShootoutSetup(setup);
        setPhase('shootout');
        return; // emitComplete dispara quando a disputa terminar
      }
    }
    setPhase('done');
    emitComplete();
  };
  const completeMatchRef = useRef<(s?: ShootoutResult) => void>(() => {});

  const runHalftime = async () => {
    htDoneRef.current = true;
    const ctx: QuickPlanHalftimeContext = {
      ledger: [...ledgerRef.current],
      homeScore: scoreRef.current.home,
      awayScore: scoreRef.current.away,
      momentumEnd: momentumRef.current[44] ?? 50,
      ...cardsRef.current,
      subsUsed: subsUsedRef.current,
      auxiliar: (() => {
        const a = leituraDoIntervalo(eventsRef.current.slice(0, eventIdxRef.current), { casa: scoreRef.current.home, fora: scoreRef.current.away });
        const causa = leituraDasProvas(provasFechadasRef.current);
        return causa ? { ...a, causa } : a;
      })(),
      comandos: [...comandosRef.current],
      escolhas: { decisivos: { ...escolhasRef.current.decisivos }, penaltis: { ...escolhasRef.current.penaltis } },
      ...(() => { const e = estadoAte(eventsRef.current, escolhasRef.current, 46); return { expulsos: e.expulsos, amarelados: e.amarelados, choque: e.choque }; })(),
    };
    pushFeed({
      id: 'ht',
      minute: 45,
      kind: 'halftime',
      text: L(`Intervalo — ${ctx.homeScore} x ${ctx.awayScore}`, `Half-time — ${ctx.homeScore} x ${ctx.awayScore}`),
    });
    try {
      const h2 = await onSecondHalf?.(ctx);
      // UMA VERDADE SÓ: o 2º tempo emenda exatamente no 46' (a mesma regra da custódia).
      const emenda = h2 && Array.isArray(h2.events) ? emendarEventos(eventsRef.current, eventIdxRef.current, minuteRef.current, h2) : null;
      if (h2 && emenda) {
        replannedRef.current = true;
        eventsRef.current = naTela(emenda.events);
        beatsQueueRef.current = (h2.analyst_beats ?? []).filter((b) => b.minute >= emenda.inicio);
        momentumRef.current = [...momentumRef.current.slice(0, emenda.inicio - 1), ...h2.momentum_curve];
        emendarFluxo(h2, emenda.inicio);
      }
    } catch {
      // Replan falhou: segue o 2º tempo baseline do plano original
    }
    // Sincroniza o elenco vivo com as substituições feitas no INTERVALO (no pai):
    // sem isso, a lenda que ENTRA no 2º tempo não entraria em `field` e o buff dela
    // nunca apareceria no seletor de Legacy. Agora aparece (request #2).
    const ll = secondHalfLineup?.();
    if (ll) {
      // Conta no teto de 5 as trocas feitas no INTERVALO (quem entrou e não
      // estava em campo antes).
      bumpSubs(ll.field.filter((nf) => !field.some((of) => of.id === nf.id)).length);
      setField(ll.field);
      setBenchPool(ll.bench);
    }
    // minuteRef segue em 45 → ao retomar, o relógio avança pro 46 e roda o 2º tempo.
    setPhase('playing');
    scheduleNext(600);
  };

  /** Entrada do evento: ANTES de mostrar um lance de alto sinal (gol, contra-ataque,
   *  chance grande), anuncia a CHAMADA de contexto ("Olha o contra-ataque!") por um
   *  instante — assim o desfecho nunca sai "do nada". Depois processa o lance. */
  const handleEvent = (next: MatchPlanEvent, idx: number) => {
    // ETAPA 5: lance fora do roteiro — sem chamada e sem cena (só o feed e os números).
    if (!encena(next)) { prevEventKindRef.current = next.kind; processSignalEvent(next, idx); return; }
    aVistaRef.current = next.cadeia?.acoes.length ? next : null;
    const lead = classifyTransition({
      event: next,
      momentumHome: momentumRef.current[Math.max(0, Math.min(89, next.minute - 1))] ?? 50,
      prevKind: prevEventKindRef.current,
    });
    prevEventKindRef.current = next.kind;
    if (lead) {
      const isGoalEv = next.kind === 'goal_home' || next.kind === 'goal_away';
      // Gol já tem o "momento decisivo" (clutch) como interação. As demais
      // situações viram ESCOLHA de 3 opções (neg/neutro/pos): a certa dá buff.
      const reactable = !isGoalEv && lead.reactions.length === 3;
      setLeadIn(lead);
      setLeadInReactable(reactable);
      setPhase('leadin');
      leadInPendingRef.current = reactable ? { ev: next, idx } : null;
      leadInResolvedRef.current = false;
      pararRelogio();
      const semEscolha = () => {
        if (leadInResolvedRef.current) return; // não escolheu → neutro, sem buff
        leadInResolvedRef.current = true;
        leadInPendingRef.current = null;
        setLeadIn(null);
        setLeadInReactable(false);
        // (a chamada acabou: sem isto a fase ficava 'leadin' por minutos e barrava Analista, prancheta, voz e trocas)
        setPhase('playing');
        processSignalEvent(next, idx);
      };
      // Só anúncio: anda no relógio da partida. Com escolha: é tempo de gente lendo, em segundos de verdade.
      if (!reactable && modoCampoRef.current && relogio) relogio.agendar(LEADIN_MS, semEscolha);
      else timerRef.current = window.setTimeout(semEscolha, reactable ? LEADIN_REACT_MS : LEADIN_MS);
      return;
    }
    processSignalEvent(next, idx);
  };

  /** REAÇÃO À CHAMADA: 3 opções (neg/neutro/pos). UMA VERDADE SÓ: a reação não
   *  vira gol aqui — a certa (positiva) entra como decisão a favor e a errada
   *  (negativa) contra, com o canal do lance, e o motor aplica no replan a
   *  partir de 3 minutos depois. Não escolher = neutro (sem efeito). */
  const reactToLeadIn = (choice: ReactionChoice) => {
    const pend = leadInPendingRef.current;
    const lead = leadIn;
    if (!pend || !lead || leadInResolvedRef.current) return;
    leadInResolvedRef.current = true;
    leadInPendingRef.current = null;
    pararRelogio();
    const { ev, idx } = pend;
    const attack = lead.intent === 'attack';
    const effect = choice.effect;

    if (effect !== 'neutral') {
      const pct = EFFECT_BUFF_PCT[effect]; // +2.5% / −2.5%
      reacoesRef.current.push({
        beat_id: `reac-${ev.minute}-${ev.kind}`,
        choice_id: `reac-${ev.minute}-${ev.kind}-${effect}`,
        minute: ev.minute,
        half: ev.minute <= 45 ? 1 : 2,
        label: choice.label,
        channel: ev.channel ?? 'ataque_central',
        target_side: attack ? 'home' : 'away',
        weight: buffPctToWeight(pct), // sinal embutido
      });
      const side = attack ? L('ATAQUE', 'ATTACK') : L('DEFESA', 'DEFENCE');
      const positive = effect === 'positive';
      const fxKey = (fxSeqRef.current += 1);
      setFloatFx({
        key: fxKey,
        text: `${positive ? L('ACERTO!', 'NAILED IT!') : L('ERROU!', 'MISSED!')} ${pct > 0 ? '+' : ''}${pct.toFixed(1)}% ${side}`,
        tier: positive ? 'pos' : 'neg',
      });
      window.setTimeout(() => setFloatFx((f) => (f && f.key === fxKey ? null : f)), 1500);
      pushFeed({ id: `reac-${ev.minute}`, minute: ev.minute, kind: 'decision', text: `${positive ? L('Leu bem', 'Good read') : L('Leu errado', 'Wrong read')}: ${choice.label}` });
      replanAoVivo({ causa: { tipo: 'decisao' }, rotulo: L(`a reação "${choice.label}"`, `the "${choice.label}" reaction`) });
    } else {
      const fxKey = (fxSeqRef.current += 1);
      setFloatFx({ key: fxKey, text: L('Plano mantido', 'Plan kept'), tier: 'neutral' });
      window.setTimeout(() => setFloatFx((f) => (f && f.key === fxKey ? null : f)), 1500);
      pushFeed({ id: `reac-${ev.minute}`, minute: ev.minute, kind: 'decision', text: L(`Manteve: ${choice.label}`, `Kept: ${choice.label}`) });
    }

    setLeadIn(null);
    setLeadInReactable(false);
    setPhase('playing');
    processSignalEvent(ev, idx);
  };

  /** Processa UM evento que caiu no minuto atual. Decisões pausam; lances
   *  comuns destacam no palco e seguram o relógio por HOLD_MS. */
  const processSignalEvent = (next: MatchPlanEvent, idx: number) => {
    if (next.kind === 'penalty_home') {
      pushFeed({ id: `pen-${idx}`, minute: next.minute, kind: 'penalty', text: L('Pênalti pra gente!', 'Penalty to us!'), side: 'home' });
      setPenalty({ idx, minute: next.minute });
      // LEGACY: o campo mostra a falta na área e os times se posicionando; o batedor sai no trilho.
      if (modoCampo) setHighlight(next);
      setPhase('penalty');
      return;
    }
    if (next.kind === 'penalty_away' && duelo && next.penalti?.por_batedor && !(String(next.minute) in escolhasRef.current.penaltis)) {
      // CRIAR PARTIDA: o batedor deles é escolha do rival — o jogo espera (a mesma conta do servidor depois).
      const texto = L(`Pênalti pra eles! ${duelo.nomeDoRival} escolhe o batedor…`, `Penalty to them! ${duelo.nomeDoRival} picks the taker…`);
      pushFeed({ id: `pen-${idx}`, minute: next.minute, kind: 'penalty', text: texto, side: 'away' });
      if (modoCampo) setHighlight(next);
      setEsperaRival({ tipo: 'penalti', idx, minute: next.minute, texto });
      setPhase('clutch');
      void duelo.esperar('penalti', next.minute).then((v) => {
        const tabela = next.penalti?.por_batedor ?? {};
        const batedor = v && v in tabela ? v : (next.penalti?.batedor ?? next.actor_id ?? '');
        escolhasRef.current.penaltis[String(next.minute)] = batedor;
        const ev = { ...next, actor_id: batedor };
        eventsRef.current = eventsRef.current.map((e, i) => (i === idx ? ev : e));
        setEsperaRival(null);
        setPhase('playing');
        processSignalRef.current(ev, idx);
      });
      return;
    }
    if (next.kind === 'penalty_away') {
      // UMA VERDADE SÓ: a cobrança deles já veio decidida do motor (`penalti.gol`).
      const lance = lanceDe(next);
      if (lance && golDoLance(lance, escolhasRef.current)) {
        marcarGol('away', next.actor_id, next.minute, `pen-${idx}`, L('Pênalti convertido pelo adversário. Dói, mas segue.', 'Penalty converted by the opponent. It hurts, but we go on.'));
        momentumRef.current = nudgeMomentumCurve(momentumRef.current, next.minute, -15); // gol deles puxa o momento
        setCelebration({ key: `pen-away-${idx}`, name: plan.away_short, portrait: null, narrative: goalLine(next.minute, L('Pênalti convertido pelo adversário. Dói, mas segue.', 'Penalty converted by the opponent. It hurts, but we go on.')), side: 'away' });
        setPhase('celebration');
      } else {
        momentumRef.current = nudgeMomentumCurve(momentumRef.current, next.minute, 16); // paredão! a torcida vira o jogo
        pushFeed({ id: `pen-${idx}`, minute: next.minute, kind: 'save', text: L('PEGOU! Pênalti defendido — que paredão!', 'SAVED! Penalty stopped — what a wall!'), side: 'home' });
        // LEGACY: a cobrança defendida aparece no campo (falta, posicionamento, cobrança, defesa).
        const defendido = { ...next, kind: 'save_away' as const };
        if (modoCampo) setHighlight(defendido);
        scheduleNext(Math.max(HOLD_MS.big, modoCampo ? segurarLance?.(defendido) ?? 0 : 0));
      }
      return;
    }
    if (next.kind === 'injury_home') {
      pushFeed({ id: `inj-${idx}`, minute: next.minute, kind: 'chance', text: next.text, side: 'home', actorId: next.actor_id });
      // O lance de lesão pode vir sem nome: busca no elenco (antes saía "starter is hurt").
      const lesionado = next.actor_name ?? field.find((c) => c.id === next.actor_id)?.name ?? L('um titular', 'a starter');
      setForced({ kind: 'injury', idx, minute: next.minute, outName: lesionado, outId: next.actor_id });
      setPhase('forced');
      return;
    }
    if (next.kind === 'red_home') {
      cardsRef.current.sentOffHome += 1;
      pushFeed({ id: `red-${idx}`, minute: next.minute, kind: 'red', text: next.text, side: 'home', actorId: next.actor_id });
      setForced({ kind: 'red', idx, minute: next.minute, outName: next.actor_name ?? L('jogador', 'player') });
      setPhase('forced');
      return;
    }
    // MOMENTO DECISIVO: gol natural vira escolha de última fração (faz/salva).
    // UMA VERDADE SÓ: os desfechos por opção já vêm do motor (`decisivo`).
    if (next.kind === 'goal_away' && duelo && next.decisivo) {
      // CRIAR PARTIDA: o lance é do rival (ele ataca, ele decide) — o campo segura o lance e espera a escolha dele.
      const moment = montarDecisivo(next, plan.away_short);
      if (moment) {
        const texto = L(`${duelo.nomeDoRival} está decidindo o lance…`, `${duelo.nomeDoRival} is making the call…`);
        setClutch({ idx, moment, duelo: dueloDoDecisivo(next, moment) });
        setEsperaRival({ tipo: 'decisivo', idx, minute: next.minute, texto });
        setPhase('clutch');
        void duelo.esperar('decisivo', next.minute).then((v) => {
          const d = next.decisivo!;
          resolverRivalRef.current(idx, next, v && v in d.opcoes ? v : escolhaAutomatica(d));
        });
        return;
      }
    }
    if (next.kind === 'goal_home' || next.kind === 'goal_away') {
      const intent = next.kind === 'goal_home' ? 'attack' : 'defend';
      const moment = montarDecisivo(next, intent === 'attack' ? plan.home_short : plan.away_short);
      if (moment) {
        setClutch({ idx, moment, duelo: dueloDoDecisivo(next, moment) });
        setPhase('clutch');
        return;
      }
    }

    processEvent(next, idx);

    // Gol sem momento decisivo (plano de antes da Fase 0) → já contado; comemora direto.
    if (next.kind === 'goal_home' || next.kind === 'goal_away') {
      const side = next.actor_side;
      // Gol sacode o momento (a barra reage ao placar).
      momentumRef.current = nudgeMomentumCurve(momentumRef.current, next.minute, side === 'home' ? 14 : -14);
      setCelebration({
        key: `goal-${idx}`,
        name: next.actor_name ?? (side === 'home' ? plan.home_short : plan.away_short),
        portrait: portraitOf?.(next.actor_id, side) ?? null,
        narrative: goalLine(next.minute, next.text.replace(/^\d+'\s*—\s*/, '')),
        side,
      });
      setPhase('celebration');
      return;
    }

    // ETAPA 5: fora do roteiro, o relógio segue (o lance já entrou no feed).
    if (!encena(next)) { scheduleNext(40); return; }
    // Lance comum: destaca no palco e segura o relógio um instante.
    setHighlight(next);
    scheduleNext(Math.max(HOLD_MS[next.weight_tier], segurarLance?.(next) ?? 0));
  };

  /** Sobrepõe a leitura do beat pela narração rica (Sonnet), se houver. */
  function narrateBeat(beat: AnalystBeat): AnalystBeat {
    const rich = narration?.beats[beat.id];
    return rich ? { ...beat, insight: { ...beat.insight, text: rich } } : beat;
  }
  /** Narração rica do gol por minuto (Sonnet), com fallback pro texto do Python. */
  function goalLine(minute: number, fallback: string): string {
    return narration?.goals[String(minute)] ?? fallback;
  }

  /** RELÓGIO CORRIDO: roda minuto a minuto; eventos/decisões caem no seu minuto. */
  const tick = () => {
    const m = minuteRef.current;

    // 1) Há decisão/evento AINDA no minuto atual? (colisões no mesmo minuto)
    const beat = beatsQueueRef.current[0];
    if (m > 0 && beat && beat.minute === m) {
      beatsQueueRef.current = beatsQueueRef.current.slice(1);
      offeredRef.current += 1;
      offeredBeatsRef.current.push(beat);
      // Analista REAL ≤5 palavras: gera o beat com o estado vivo da partida
      // (3 tipos rotativos: @setor cansado / @teu destaque / @time), a escolha
      // "fazer" vira peso no motor pelo replan (nunca muda lance no aparelho).
      const liveBeat = buildLiveAnalystBeat({
        beatId: beat.id,
        minute: beat.minute,
        index: offeredRef.current - 1,
        homeScore: scoreRef.current.home,
        awayScore: scoreRef.current.away,
        momentum: momentumRef.current[Math.max(0, m - 1)] ?? 50,
        homeStats: Object.entries(statsRef.current).map(([id, s]) => ({ id, side: s.side, goals: s.goals, shots: s.shots })),
        homeNameById: Object.fromEntries(field.map((c) => [c.id, c.name])),
        awayPlayers: (awayCards ?? []).map((c) => ({ pos: c.pos, fatigue: c.fatigue })),
      });
      offeredBeatsRef.current[offeredBeatsRef.current.length - 1] = liveBeat;
      pushFeed({ id: `i-${beat.id}`, minute: beat.minute, kind: 'insight', text: liveBeat.insight.text });
      setActiveBeat(liveBeat);
      // LEGACY CONTÍNUO (feedback 10/10): a leitura fica no trilho com prazo e o
      // jogo SEGUE — a escolha vale pros lances que ainda não aconteceram.
      if (modoCampo) { scheduleNext(relogioMs ?? CLOCK_MS); return; }
      setPhase('beat');
      return;
    }
    const ev = eventsRef.current[eventIdxRef.current];
    if (m > 0 && ev && ev.minute === m) {
      const idx = eventIdxRef.current;
      eventIdxRef.current = idx + 1;
      // UMA VERDADE SÓ: o lance é mostrado como o servidor o emitiu. Nenhum
      // sorteio local (estilo, lenda, formação) muda o que acontece.
      handleEvent(ev, idx);
      return;
    }

    // 2) Nada mais neste minuto → o relógio anda.
    // UMA VERDADE SÓ: com um replan pendente, o relógio não passa do minuto
    // anterior ao início dele — o plano novo emenda exatamente ali, como a
    // custódia costura. Trava de segurança: depois de 8 s o pedido é abandonado.
    const pendente = replanPendenteRef.current;
    if (pendente && m + 1 >= pendente.inicio && !(m === 45 && !htDoneRef.current && onSecondHalf)) {
      if (Date.now() - pendente.desde < ESPERA_REPLAN_MS) { scheduleNext(120); return; }
      replanPendenteRef.current = null;
    }
    // LEGACY (Fase 12): ACRÉSCIMOS no 45' e no 90' — o relógio mostra 45+1, 45+2…
    // (sem lances novos: o plano termina no minuto cheio; é o tempo que o juiz dá).
    if (modoCampo && (m === 45 || m === 90) && !(m === 45 && htDoneRef.current)) {
      const total = acrescimoDe(m === 45 ? 1 : 2);
      if (acrescimoRef.current < total) {
        acrescimoRef.current += 1;
        setAcrescimo(acrescimoRef.current);
        if (acrescimoRef.current === 1) pushFeed({ id: `acr-${m}`, minute: m, kind: 'insight', text: L(`+${total} de acréscimo.`, `+${total} minutes of added time.`) });
        scheduleNext(relogioMs ?? CLOCK_MS);
        return;
      }
      acrescimoRef.current = 0;
      setAcrescimo(0);
    }
    if (m >= 90) { finalize(); return; }
    const nm = m + 1;
    // INTERVALO ao cruzar o 45'.
    if (nm === 46 && !htDoneRef.current && onSecondHalf) {
      setPhase('halftime');
      void runHalftime();
      return;
    }
    minuteRef.current = nm;
    setMinute(nm);
    setHighlight(null);
    // LEGACY ("comprime!", 14/10): minuto com lance encenado vai direto ao lance — a posse
    // do minuto É o lance; tocá-la antes por 1,1 s mostrava a mesma jogada duas vezes.
    const prox = eventsRef.current[eventIdxRef.current];
    const lanceJa = modoCampo && !!prox && prox.minute === nm && !!prox.cadeia?.acoes.length;
    // RITMO (24/11): no campo o minuto dura conforme a jogada — posse rica ganha tempo, posse pobre passa rápido.
    const baseMs = relogioMs ?? CLOCK_MS;
    // ETAPA 5 — O DIRETOR: o minuto dura o trecho do roteiro (ponte, pré-roll, lance ou jogo); a imagem que volta da
    // ponte ganha a vinheta.
    const r = roteiroAgora();
    if (r && r.modo !== 'completa') { scheduleNext(msDoTrecho(r, nm, jogadasRef.current.get(nm), baseMs) + (r.minutos.get(nm)?.entrada ? VINHETA_MS : 0)); return; }
    scheduleNext(lanceJa ? MINUTO_COM_LANCE_MS : modoCampo ? msDoMinuto(jogadasRef.current.get(nm), baseMs) : baseMs);
  };
  tickRef.current = tick;
  /** CRIAR PARTIDA: o lance do rival volta pro fluxo de sempre quando a escolha dele chega. */
  const processSignalRef = useRef(processSignalEvent);
  processSignalRef.current = processSignalEvent;

  /** Resolve o momento decisivo: registra a escolha e lê o desfecho que o motor
   *  já decidiu pra ela (UMA VERDADE SÓ) — e escreve o feedback da leitura. */
  const resolveClutchChoice = (key: ClutchKey) => {
    const c = clutch;
    setClutch(null);
    if (!c) return;
    const ev = eventsRef.current[c.idx];
    const lance = ev ? lanceDe(ev) : null;
    escolhasRef.current.decisivos[String(c.moment.minute)] = key;
    duelo?.enviar('decisivo', c.moment.minute, key);
    const gol = !!lance && golDoLance(lance, escolhasRef.current);
    const res = textoDoDesfecho(c.moment, key, gol);
    // O gol planejado foi "consumido" pelo momento decisivo: neutraliza o evento
    // original pra ele não reaparecer como card de gol ao retomar o jogo.
    eventsRef.current = eventsRef.current.map((e, i) =>
      i === c.idx ? { ...e, kind: 'narrative', weight_tier: 'minor', text: res.headline } : e,
    );
    pushFeed({
      id: `clutch-${c.idx}`,
      minute: c.moment.minute,
      kind: c.moment.intent === 'attack' ? (res.success ? 'goal_home' : 'chance') : (res.success ? 'save' : 'goal_away'),
      text: `${res.headline} ${res.feedback}`,
      side: c.moment.intent === 'attack' ? 'home' : 'away',
      actorId: ev?.actor_id,
    });

    const homeScores = c.moment.intent === 'attack' && gol;
    const awayScores = c.moment.intent === 'defend' && gol;

    if (homeScores || awayScores) {
      marcarGol(homeScores ? 'home' : 'away', ev?.actor_id, c.moment.minute, null, res.headline);
      // O gol SACODE o momento: a barra reage ao placar (o % deixa de parecer ilusório).
      momentumRef.current = nudgeMomentumCurve(momentumRef.current, c.moment.minute, homeScores ? 14 : -14);
      setCelebration({
        key: `clutch-${c.idx}`,
        name: homeScores ? c.moment.actorName : plan.away_short,
        portrait: homeScores ? (portraitOf?.(ev?.actor_id, 'home') ?? null) : null,
        narrative: goalLine(c.moment.minute, res.feedback),
        side: homeScores ? 'home' : 'away',
      });
      setPhase('celebration');
    } else {
      setHighlight(null);
      setPhase('playing');
      scheduleNext(1100);
    }
  };

  /** CRIAR PARTIDA: a escolha do rival chegou (ou o prazo dele venceu) — o lance dele se resolve igual à conta do servidor. */
  const resolverRival = (idx: number, ev: MatchPlanEvent, key: string) => {
    setClutch(null);
    setEsperaRival(null);
    const minuto = ev.minute;
    escolhasRef.current.decisivos[String(minuto)] = key;
    const lance = lanceDe(ev);
    const gol = !!lance && golDoLance(lance, escolhasRef.current);
    const rotulo = montarDecisivo(ev, plan.away_short)?.options.find((o) => o.key === key)?.label ?? key;
    const rival = duelo?.nomeDoRival ?? plan.away_short;
    const texto = gol
      ? L(`${rival} mandou ${rotulo.toLowerCase()} — GOL deles.`, `${rival} called ${rotulo.toLowerCase()} — THEIR goal.`)
      : L(`${rival} mandou ${rotulo.toLowerCase()} — e a gente segurou!`, `${rival} called ${rotulo.toLowerCase()} — and we held!`);
    eventsRef.current = eventsRef.current.map((e, i) => (i === idx ? { ...e, kind: 'narrative', weight_tier: 'minor', text: texto } : e));
    if (gol) {
      marcarGol('away', ev.actor_id, minuto, null, texto);
      momentumRef.current = nudgeMomentumCurve(momentumRef.current, minuto, -14);
      setCelebration({ key: `clutch-${idx}`, name: plan.away_short, portrait: null, narrative: goalLine(minuto, texto), side: 'away' });
      setPhase('celebration');
    } else {
      pushFeed({ id: `clutch-${idx}`, minute: minuto, kind: 'save', text: texto, side: 'home', actorId: ev.actor_id });
      setHighlight(null);
      setPhase('playing');
      scheduleNext(1100);
    }
  };
  const resolverRivalRef = useRef(resolverRival);
  resolverRivalRef.current = resolverRival;

  // LEGACY: prazo do momento decisivo. Sem resposta, o jogador escolhe sozinho —
  // pela maior vantagem no duelo (a leitura dele, não a do técnico). A regra é
  // a mesma da custódia (`escolhaAutomatica`), então o servidor confere igual.
  const resolverClutchRef = useRef(resolveClutchChoice);
  resolverClutchRef.current = resolveClutchChoice;
  const clutchChave = phase === 'clutch' && clutch ? clutch.idx : null;
  useEffect(() => {
    if (clutchChave === null || !modoCampo || esperaRivalRef.current) return undefined;
    const t = window.setTimeout(() => {
      const c = clutch;
      if (!c) return;
      const d = eventsRef.current[c.idx]?.decisivo;
      const key = d ? escolhaAutomatica(d) : c.moment.options[0]?.key;
      const escolha = c.moment.options.find((o) => o.key === key) ?? c.moment.options[0];
      if (!escolha) return;
      pushFeed({ id: `clutch-auto-${c.idx}`, minute: c.moment.minute, kind: 'insight', text: d?.auto
        ? L(`Sem ordem do técnico: ${c.moment.actorName} decidiu como o atleta de verdade decide — ${escolha.label}.`, `No call from the bench: ${c.moment.actorName} decided like the real athlete does — ${escolha.label}.`)
        : L(`Sem ordem do técnico: ${c.moment.actorName} decidiu sozinho — ${escolha.label}.`, `No call from the bench: ${c.moment.actorName} decided alone — ${escolha.label}.`) });
      resolverClutchRef.current(escolha.key);
    }, PRAZO_DECISIVO_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clutchChave, modoCampo]);

  const dismissCelebration = () => {
    setCelebration(null);
    setHighlight(null);
    setPhase('playing');
    scheduleNext(320);
  };

  /** Aplica uma troca no elenco vivo + no banco + avisa o pai. */
  const swapInField = (outId: string | undefined, inCard: SquadCard) => {
    setField((prev) => (outId ? prev.map((p) => (p.id === outId ? inCard : p)) : prev));
    setBenchPool((prev) => prev.filter((b) => b.id !== inCard.id));
    if (outId) onSubstitution?.(outId, inCard.id);
  };

  /** Lesão: o reserva escolhido entra; o jogo segue (e o motor refaz o futuro com quem entrou). */
  const resolveInjury = (inCard: SquadCard) => {
    const f = forced;
    setForced(null);
    if (f) {
      pushFeed({ id: `subin-${f.idx}`, minute: f.minute, kind: 'insight', text: L(`Entra ${inCard.name} no lugar de ${f.outName}.`, `${inCard.name} comes on for ${f.outName}.`) });
      swapInField(f.outId, inCard);
      entradasRef.current[inCard.id] = minuteRef.current;
      replanAoVivo();
    }
    setPhase('playing');
    scheduleNext(500);
  };

  /** Substituição A QUALQUER MOMENTO: pausa o relógio pra escolher o reserva. */
  const openSub = (outId: string) => {
    if (phase !== 'playing' || benchPool.length === 0 || subsUsedRef.current >= MAX_SUBS) return;
    pararRelogio();
    setSubOut(outId);
    setPhase('sub');
  };

  /** Confirma a troca no meio do jogo: mexe no elenco e o motor refaz o futuro com quem entrou. */
  const applyAnytimeSub = (inCard: SquadCard) => {
    const outId = subOut;
    setSubOut(null);
    if (outId) { efetivarTroca(outId, inCard); replanAoVivo(); }
    setPhase('playing');
    scheduleNext(450);
  };

  /** A troca em si (botão da Rápida ou arrastando do banco no LEGACY). UMA
   *  VERDADE SÓ: o efeito no jogo é o replan com a escalação nova — nada é
   *  sorteado aqui (o antigo "empurrão da troca" saiu). */
  const efetivarTroca = (outId: string, inCard: SquadCard) => {
    const outCard = field.find((p) => p.id === outId);
    pushFeed({ id: `sub-${minute}-${outId}`, minute, kind: 'insight', text: L(`Substituição: entra ${inCard.name}${outCard ? `, sai ${outCard.name}` : ''}.`, `Substitution: ${inCard.name} on${outCard ? `, ${outCard.name} off` : ''}.`) });
    swapInField(outId, inCard);
    bumpSubs(1); // conta no teto de 5
    entradasRef.current[inCard.id] = minuteRef.current;
  };

  /** Vermelho: segue com 10. O motor já joga o resto do plano com um a menos
   *  (força e momento) — o aparelho não aplica castigo nenhum por cima. */
  const resolveRedCard = () => {
    const f = forced;
    setForced(null);
    if (f) pushFeed({ id: `red10-${f.idx}`, minute: f.minute, kind: 'insight', text: L('Analista — com um a menos, vai ser na raça.', 'Analyst — a man down, it\'s all heart now.') });
    setPhase('playing');
    scheduleNext(500);
  };

  /** Lesão sem ninguém no banco: segue com 10 (o plano do motor já joga sem o lesionado). */
  const resolveInjurySemBanco = () => {
    const f = forced;
    setForced(null);
    if (f) pushFeed({ id: `inj10-${f.idx}`, minute: f.minute, kind: 'insight', text: L(`Sem reserva no banco: ${f.outName} sai e o time segue com um a menos.`, `No one on the bench: ${f.outName} goes off and the team plays a man down.`) });
    setPhase('playing');
    scheduleNext(500);
  };

  /** Reservas na ordem em que o trilho oferece na lesão: primeiro quem joga na posição de quem saiu, depois por OVR. */
  const reservasPraLesao = useMemo<SquadCard[]>(() => {
    const pos = forced?.kind === 'injury' ? field.find((c) => c.id === forced.outId)?.pos : undefined;
    return [...benchPool].sort((a, b) => Number(b.pos === pos) - Number(a.pos === pos) || b.ovr - a.ovr);
  }, [benchPool, field, forced]);

  // LEGACY (25/11): a lesão tinha a única decisão SEM prazo — o jogo ficava parado até o manager escolher, e
  // sem reserva no banco não havia o que escolher (parava pra sempre). Agora: 10 s, depois entra o primeiro da lista.
  const resolveInjuryRef = useRef(resolveInjury);
  resolveInjuryRef.current = resolveInjury;
  const semBancoRef = useRef(resolveInjurySemBanco);
  semBancoRef.current = resolveInjurySemBanco;
  const reservasRef = useRef(reservasPraLesao);
  reservasRef.current = reservasPraLesao;
  const lesaoChave = phase === 'forced' && forced?.kind === 'injury' ? forced.idx : null;
  useEffect(() => {
    if (lesaoChave === null || !modoCampo) return undefined;
    const t = window.setTimeout(() => {
      const entra = reservasRef.current[0];
      if (entra) resolveInjuryRef.current(entra); else semBancoRef.current();
    }, reservasRef.current.length ? PRAZO_DECISIVO_MS : 2500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesaoChave, modoCampo]);

  // 27/11 — O JOGO PAROU NO 85' (fundador): o VERMELHO era a única decisão sem prazo — o campo esperava o clique em
  // "Seguir com 10" pra sempre. Agora: 4 s (o trilho mostra a contagem), depois segue sozinho.
  const resolveRedRef = useRef(resolveRedCard);
  resolveRedRef.current = resolveRedCard;
  const vermelhoChave = phase === 'forced' && forced?.kind === 'red' ? forced.idx : null;
  useEffect(() => {
    if (vermelhoChave === null || !modoCampo) return undefined;
    const t = window.setTimeout(() => resolveRedRef.current(), PRAZO_VERMELHO_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vermelhoChave, modoCampo]);

  /** Batedores possíveis AGORA: quem está em campo e tem desfecho na tabela do
   *  motor (`penalti.por_batedor` — 11 + banco), os 4 de mais finalização.
   *  Ninguém de campo na tabela (borda): os de campo mesmo — sem batedor o pênalti ficava sem prazo, parado. */
  const batedores = useMemo<PenaltyTaker[]>(() => {
    const ev = penalty ? eventsRef.current[penalty.idx] : undefined;
    const tabela0 = ev?.penalti?.por_batedor;
    const tabela = tabela0 && field.some((c) => c.id in tabela0) ? tabela0 : undefined;
    return field
      .filter((c) => !tabela || c.id in tabela)
      .map((c) => ({ id: c.id, name: c.name, finalizacao: Math.round(c.attrs?.finalizacao ?? c.ovr), portrait: c.portrait }))
      .sort((a, b) => b.finalizacao - a.finalizacao)
      .slice(0, 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [penalty, field]);

  /** Resolve o pênalti da casa com o batedor escolhido: o desfecho DESTE batedor
   *  já veio do motor (`penalti.por_batedor`) — UMA VERDADE SÓ. */
  const takePenalty = (taker: PenaltyTaker) => {
    const pen = penalty;
    setPenalty(null);
    if (!pen) return;
    // LEGACY: a cobrança no campo é do batedor ESCOLHIDO — o lance passa a ser só a cobrança dele.
    const evPen = eventsRef.current[pen.idx];
    const cobrancaDoBatedor = evPen ? {
      ...evPen, actor_id: taker.id, actor_name: taker.name,
      cadeia: { inicio: { x: 94, z: 34 }, acoes: [{ t: 'cobranca' as const, de: taker.id, para: null, x: 104.5, z: 34 }], finalizacao: 'cobranca' as const },
    } : null;
    if (cobrancaDoBatedor) eventsRef.current = eventsRef.current.map((e, i) => (i === pen.idx ? cobrancaDoBatedor : e));
    escolhasRef.current.penaltis[String(pen.minute)] = taker.id;
    duelo?.enviar('penalti', pen.minute, taker.id);
    const lance = evPen ? lanceDe(evPen) : null;
    const scored = !!lance && golDoLance(lance, escolhasRef.current);
    if (scored) {
      // (com a linha no feed: sem ela o gol saía sem autor, o campo não comemorava e o jogo ficava 30 s parado)
      marcarGol('home', taker.id, pen.minute, `peng-${pen.idx}`, L(`Pênalti! ${taker.name} bate com categoria e marca!`, `Penalty! ${taker.name} strikes with class and scores!`));
      momentumRef.current = nudgeMomentumCurve(momentumRef.current, pen.minute, 15); // pênalti convertido empurra o momento
      setCelebration({
        key: `pen-${pen.idx}`,
        name: taker.name,
        portrait: taker.portrait,
        narrative: L(`Pênalti! ${taker.name} bate com categoria e marca!`, `Penalty! ${taker.name} strikes with class and scores!`),
        side: 'home',
      });
      setPhase('celebration');
    } else {
      // PÊNALTI PERDIDO: choque psicológico — o momento pende pro adversário (#2).
      momentumRef.current = nudgeMomentumCurve(momentumRef.current, pen.minute, -16);
      pushFeed({ id: `penm-${pen.idx}`, minute: pen.minute, kind: 'chance', text: L(`${taker.name} bateu o pênalti e o goleiro pegou! Que azar.`, `${taker.name} took the penalty and the keeper saved it! Unlucky.`), side: 'home', actorId: taker.id });
      setPhase('playing');
      // LEGACY: o goleiro pegando aparece no campo antes do jogo seguir.
      if (modoCampo && cobrancaDoBatedor) {
        const defesa = { ...cobrancaDoBatedor, kind: 'save_home' as const };
        setHighlight(defesa);
        scheduleNext(Math.max(900, segurarLance?.(defesa) ?? 0));
      } else scheduleNext(900);
    }
  };

  // LEGACY: prazo do pênalti — sem escolha, bate quem tem mais finalização.
  const takePenaltyRef = useRef(takePenalty);
  takePenaltyRef.current = takePenalty;
  const penChave = phase === 'penalty' && penalty ? penalty.idx : null;
  useEffect(() => {
    if (penChave === null || !modoCampo || !batedores.length) return undefined;
    const t = window.setTimeout(() => {
      const melhor = batedores[0];
      if (melhor) takePenaltyRef.current(melhor);
    }, PRAZO_DECISIVO_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [penChave, modoCampo]);

  // Inicia o relógio corrido no mount; limpa o timer ao desmontar.
  useEffect(() => {
    scheduleNext(relogioMs ?? CLOCK_MS);
    return () => { pararRelogio(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Encerra a janela do Legacy quando o relógio passa dos ~15'.
  useEffect(() => {
    if (legacyActiveRef.current && minute > legacyUntilRef.current) {
      legacyActiveRef.current = false;
      setLegacyActive(false);
    }
  }, [minute]);

  const handleBeatChoice = (choice: AnalystBeatChoice | null) => {
    const beat = activeBeat;
    if (beat && choice) {
      const effect = choice.effect ?? (choice.weight > 0 ? 'positive' : choice.weight < 0 ? 'negative' : 'neutral');
      const pct = EFFECT_BUFF_PCT[effect];
      ledgerRef.current.push(toDecisionRecord(beat, choice));
      pushFeed({ id: `d-${beat.id}`, minute: beat.minute, kind: 'decision', text: L(`Você: ${choice.label}`, `You: ${choice.label}`) });

      // FX flutuante do impacto (sobe da barra de momento e some).
      const side = choice.target_side === 'away' ? L('DEFESA', 'DEFENCE') : L('ATAQUE', 'ATTACK');
      const sign = pct > 0 ? '+' : '';
      const fxTier: 'pos' | 'neg' | 'neutral' | 'crit' = effect === 'positive' ? 'pos' : effect === 'negative' ? 'neg' : 'neutral';
      const fxText = effect === 'neutral' ? L('Plano mantido', 'Plan kept') : `${sign}${pct.toFixed(1)}% ${side}`;
      const key = (fxSeqRef.current += 1);
      setFloatFx({ key, text: fxText, tier: fxTier });
      window.setTimeout(() => setFloatFx((f) => (f && f.key === key ? null : f)), 1500);
      // UMA VERDADE SÓ: a leitura vira peso no motor pelo replan (minuto+1); nada muda aqui.
      if (effect !== 'neutral') replanAoVivo({ causa: { tipo: 'decisao' }, rotulo: L(`a leitura "${choice.label}"`, `the "${choice.label}" read`) });
    }
    setActiveBeat(null);
    // Só quem PAROU o relógio (Rápida) retoma ele; no LEGACY contínuo o jogo nunca parou.
    if (phase === 'beat') {
      setPhase('playing');
      scheduleNext(350);
    }
  };
  // LEGACY contínuo: a leitura some sozinha no fim do prazo (sem escolha = plano mantido).
  const beatAbertoId = activeBeat && phase !== 'beat' ? activeBeat.id : null;
  useEffect(() => {
    if (!beatAbertoId || !modoCampo) return undefined;
    const ms = (activeBeat?.window_ms ?? 8000) + 4000;
    const t = window.setTimeout(() => setActiveBeat((b) => (b && b.id === beatAbertoId ? null : b)), ms);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beatAbertoId, modoCampo]);

  // Gritos, ordens, estilo e lenda — os comandos do manager que o motor aplica.
  const [gritoAtivo, setGritoAtivo] = useState<{ tipo: string; ate: number } | null>(null);
  const gritoLivreEmRef = useRef(0);
  const [ordens, setOrdens] = useState<Record<string, string>>({});
  /** Todos os comandos dados até aqui, com o minuto: vão inteiros em cada replan (o motor valida). */
  const comandosRef = useRef<ComandoAoVivo[]>([]);
  /** Reações às chamadas: decisões a favor/contra que vão ao motor junto com o ledger (sem contar na Leitura). */
  const reacoesRef = useRef<BeatDecisionRecord[]>([]);
  /** Minuto em que cada reserva entrou (o servidor não cobra fôlego de quem estava no banco). */
  const entradasRef = useRef<Record<string, number>>({});
  const [pausado, setPausado] = useState(false);
  /** UMA VERDADE SÓ — o replan pendente: o relógio não passa de `inicio − 1` até ele chegar. */
  const replanPendenteRef = useRef<{ inicio: number; desde: number } | null>(null);
  const replanEmVooRef = useRef(false);
  /** Comando dado com um replan em voo: refaz assim que o atual pousar. */
  const replanSujoRef = useRef(false);
  const ultimoInicioRef = useRef(0);
  /** Emenda o futuro de um replan: exatamente no `start_minute` dele (o relógio
   *  esperou ali). O que já passou e o que falta até lá ficam do plano antigo. */
  const emendarReplan = (novo: MatchPlan) => {
    const emenda = emendarEventos(eventsRef.current, eventIdxRef.current, minuteRef.current, novo);
    if (!emenda) return; // chegou tarde (o pedido já tinha sido abandonado): o plano na tela segue
    eventsRef.current = naTela(emenda.events);
    const inicio = emenda.inicio;
    beatsQueueRef.current = [
      ...beatsQueueRef.current.filter((b) => b.minute < inicio),
      ...(novo.analyst_beats ?? []).filter((b) => b.minute >= inicio),
    ];
    momentumRef.current = [...momentumRef.current.slice(0, inicio - 1), ...novo.momentum_curve];
    emendarFluxo(novo, inicio);
    replannedRef.current = true;
  };
  /**
   * Pede ao servidor que refaça o futuro com TUDO que o manager fez até agora
   * (ledger, reações, comandos, escalação, escolhas). Começa em minuto+1 (ou
   * um minuto depois do último replan — o servidor exige ordem crescente). No
   * 1º tempo nenhum replan começa depois do 45': o do intervalo leva tudo.
   * Um pedido por vez; comando durante o voo refaz quando o atual pousa.
   */
  const motivoPendenteRef = useRef<{ causa: CausaDoReplan; rotulo: string } | undefined>(undefined);
  const replanAoVivo = (motivo?: { causa: CausaDoReplan; rotulo: string }) => {
    if (!pedirReplan) return;
    if (replanEmVooRef.current) { replanSujoRef.current = true; if (motivo) motivoPendenteRef.current = motivo; return; }
    const m = minuteRef.current;
    // O comando vale a partir do MINUTO SEGUINTE (26/11; era m+3): o relógio espera o plano novo no fim deste minuto.
    const inicio = Math.max(m + 1, ultimoInicioRef.current + 1);
    if ((m <= 45 && inicio > 45) || inicio > 90) return;
    // O estado no COMEÇO do plano novo (os lances entre agora e lá ainda vão
    // acontecer, do plano antigo) — a mesma conta que o servidor faz da custódia.
    const est = estadoAte(eventsRef.current, escolhasRef.current, inicio);
    const ctx: ContextoDoReplan = {
      // Em ordem de minuto: a decisão que pediu ESTE replan é a última (a prova tira a última).
      ledger: [...ledgerRef.current, ...reacoesRef.current].sort((a, b) => a.minute - b.minute), homeScore: est.home_score, awayScore: est.away_score,
      momentumEnd: momentumRef.current[Math.max(0, m - 1)] ?? 50,
      cardsHome: est.cards_home, cardsAway: est.cards_away, sentOffHome: est.sent_off_home, sentOffAway: est.sent_off_away,
      subsUsed: subsUsedRef.current,
      comandos: [...comandosRef.current],
      escolhas: { decisivos: { ...escolhasRef.current.decisivos }, penaltis: { ...escolhasRef.current.penaltis } },
      expulsos: est.expulsos, amarelados: est.amarelados, choque: est.choque,
      minuto: m, inicio, entradas: { ...entradasRef.current },
      causa: motivo?.causa,
    };
    replanEmVooRef.current = true;
    ultimoInicioRef.current = inicio;
    replanPendenteRef.current = { inicio, desde: Date.now() };
    void pedirReplan(ctx)
      .then((novo) => {
        if (!novo || !Array.isArray(novo.events) || replanPendenteRef.current?.inicio !== inicio) return;
        emendarReplan(novo);
        // A PROVA chegou: ela substitui a medição simples desse comando (Fase 12).
        if (novo.prova && motivo) {
          provasRef.current = [...provasRef.current, { rotulo: motivo.rotulo, prova: novo.prova }];
          efeitosRef.current = efeitosRef.current.filter((e) => e.rotulo !== motivo.rotulo);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        replanEmVooRef.current = false;
        if (replanPendenteRef.current?.inicio === inicio) replanPendenteRef.current = null;
        if (replanSujoRef.current) {
          replanSujoRef.current = false;
          const pendente = motivoPendenteRef.current;
          motivoPendenteRef.current = undefined;
          replanAoVivo(pendente);
        }
      });
  };
  /** LEGACY (Fase 4c): substituição arrastada do banco — sem sair do campo, sem pausar. */
  const trocarNoCampo = (outId: string, inId: string) => {
    // Qualquer momento de jogo corrido (jogando, reação a um lance, leitura do Analista);
    // só não troca com a bola parada numa decisão (pênalti, momento decisivo, lesão) ou fora do campo.
    if (!['playing', 'leadin', 'beat'].includes(phase) || subsUsedRef.current >= MAX_SUBS) return;
    const inCard = benchPool.find((b) => b.id === inId);
    if (!inCard || !field.some((p) => p.id === outId)) return;
    efetivarTroca(outId, inCard);
    registrarEfeito(L(`a entrada de ${inCard.name}`, `${inCard.name} coming on`));
    replanAoVivo(); // a verdade refaz o futuro com quem entrou
  };
  /** O nome curto de qualquer um dos 22 (ou do banco) — pra frase da prova. */
  const nomeDe = (id: string) => shortName([...field, ...benchPool, ...(awayCards ?? [])].find((c) => c.id === id)?.name ?? id);
  /** Fase 3: o rival mais perigoso (maior finalização, fora o goleiro) — o alvo padrão de "marcar de perto". */
  const alvoPadrao = (): string | undefined => [...(awayCards ?? [])]
    .filter((c) => !/GOL|GK/i.test(c.pos))
    .sort((a, b) => (b.attrs?.finalizacao ?? b.ovr) - (a.attrs?.finalizacao ?? a.ovr))[0]?.id;
  const comandar = (cmd: ComandoSemMinuto) => {
    const m = minuteRef.current;
    let motivo: { causa: CausaDoReplan; rotulo: string } | undefined;
    let enviado: ComandoSemMinuto = cmd;
    if (cmd.tipo === 'ordem') {
      const ordem = cmd.ordem === 'marcar' && !cmd.alvo ? { ...cmd, alvo: alvoPadrao() } : cmd;
      enviado = ordem;
      setOrdens((o) => ({ ...o, [ordem.jogador]: ordem.ordem }));
      const nome = [...field, ...benchPool].find((c) => c.id === ordem.jogador)?.name ?? '';
      const alvo = ordem.alvo ? nomeDe(ordem.alvo) : '';
      const o = { segurar: L('segura a posição', 'holds position'), atacar_espaco: L('ataca o espaço', 'attacks the space'),
        marcar: alvo ? L(`marca de perto ${alvo}`, `marks ${alvo} tight`) : L('marca de perto', 'marks tight') }[ordem.ordem];
      pushFeed({ id: `ordem-${m}-${ordem.jogador}`, minute: m, kind: 'decision', text: L(`🗣️ Ordem: ${nome} ${o}.`, `🗣️ Order: ${nome} ${o}.`) });
      const rotulo = L(`a ordem pra ${shortName(nome)}`, `the order to ${shortName(nome)}`);
      registrarEfeito(rotulo);
      motivo = { rotulo, causa: { tipo: 'comando', jogador: ordem.jogador, ordem: ordem.ordem, ...(ordem.alvo ? { alvo: ordem.alvo } : {}) } };
    } else if (cmd.tipo === 'estilo') {
      motivo = { rotulo: L(`o estilo ${STYLE_LABEL[cmd.estilo]}`, `the ${STYLE_LABEL[cmd.estilo]} style`), causa: { tipo: 'comando', estilo: cmd.estilo } };
    } else if (cmd.tipo === 'lenda') {
      motivo = { rotulo: L(`o Legacy de ${shortName(legacyNameRef.current)}`, `${shortName(legacyNameRef.current)}'s Legacy`), causa: { tipo: 'comando', jogador: cmd.jogador } };
    } else if (cmd.tipo === 'incentivar' || cmd.tipo === 'cobrar' || cmd.tipo === 'acalmar') {
      if (m < gritoLivreEmRef.current) return; // recarga (o servidor também confere)
      gritoLivreEmRef.current = m + RECARGA_GRITO_MIN;
      setGritoAtivo({ tipo: cmd.tipo, ate: m + DURACAO_GRITO_MIN });
      const frase = { incentivar: L('incentiva o time — "VAMO!"', 'fires the team up — "COME ON!"'),
        cobrar: L('cobra o time — "APERTA A SAÍDA DELES!"', 'demands more — "PRESS THEM!"'),
        acalmar: L('acalma o time — "CALMA, TOCA A BOLA!"', 'calms the team — "EASY, KEEP IT!"') }[cmd.tipo];
      pushFeed({ id: `grito-${m}`, minute: m, kind: 'decision', text: L(`📣 O técnico ${frase}`, `📣 The coach ${frase}`) });
      const rotulo = { incentivar: L('o grito "Incentivar"', 'the "Fire up" shout'), cobrar: L('o grito "Cobrar"', 'the "Demand" shout'), acalmar: L('o grito "Acalmar"', 'the "Calm down" shout') }[cmd.tipo];
      registrarEfeito(rotulo);
      motivo = { rotulo, causa: { tipo: 'comando', grito: cmd.tipo } };
    }
    // estilo e lenda: quem chamou já anunciou no feed.
    comandosRef.current = [...comandosRef.current, { ...enviado, minuto: Math.max(1, m) } as ComandoAoVivo];
    replanAoVivo(motivo);
  };
  useEffect(() => { if (gritoAtivo && minute >= gritoAtivo.ate) setGritoAtivo(null); }, [minute, gritoAtivo]);
  // PLANO DE JOGO — o estilo da home entra como comando no minuto 1 (uma vez por partida).
  const planoAplicadoRef = useRef(false);
  useEffect(() => {
    if (planoAplicadoRef.current || minute < 1 || !estiloInicial) return;
    planoAplicadoRef.current = true;
    if (estiloInicial !== styleRef.current) {
      changeStyle(estiloInicial);
      track('plano_aplicado', { estilo: estiloInicial });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minute, estiloInicial]);
  // Fase 3 — a PROVA DE CAUSA: fechada a janela de 10 posses, a frase com × sem.
  // No campo (LEGACY), se houve um lance que só existiu SEM o comando, o Mundo Paralelo fica à mão.
  // CICLO 2 (09/12): o lance em cena está no `so_com` de uma prova aberta (só existe COM o comando) → o selo no campo.
  const redencaoDoLance = (ev: MatchPlanEvent | null | undefined): { chave: string; nome: string; autorId: string } | null => {
    const a = arcoDoLance(ev, arcosRef.current);
    return a ? { chave: `${a.gol.minute}-${a.culpado}`, nome: nomeDe(a.culpado), autorId: a.culpado } : null;
  };
  const efeitoDoComando = (ev: MatchPlanEvent | null | undefined): { chave: string; rotulo: string; autorId?: string | null } | null => {
    if (!ev) return null;
    const k = ev.kind.replace(/_(home|away)$/, '');
    for (const p of [...provasRef.current, ...provasFechadasRef.current]) {
      const hit = p.prova.so_com.find((x) => x.m === ev.minute && x.k === k && x.lado === ev.actor_side);
      if (hit) return { chave: `${ev.minute}-${k}-${p.rotulo}`, rotulo: p.rotulo, autorId: hit.a ?? ev.actor_id };
    }
    return null;
  };
  const [paralelo, setParalelo] = useState<{ chave: string; rotulo: string; prova: ProvaDeCausa; ate: number } | null>(null);
  useEffect(() => {
    if (paralelo && minute > paralelo.ate) setParalelo(null);
    const prontas = provasRef.current.filter((p) => minute > p.prova.janela[1]);
    if (!prontas.length) return;
    provasRef.current = provasRef.current.filter((p) => minute <= p.prova.janela[1]);
    for (const p of prontas) {
      provasFechadasRef.current = [...provasFechadasRef.current, p];
      pushFeed({ id: `prova-${p.prova.janela[0]}-${p.rotulo}`, minute, kind: 'insight', text: fraseDaProva(p.prova, p.rotulo, nomeDe) });
      if (modoCampo && p.prova.so_sem.length && p.prova.jogadas_sem?.length) {
        setParalelo({ chave: `${p.prova.janela[0]}-${p.rotulo}`, rotulo: p.rotulo, prova: p.prova, ate: minute + 12 });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minute]);
  useEffect(() => {
    const prontos = efeitosRef.current.filter((e) => minute >= e.desde + 10);
    if (!prontos.length) return;
    efeitosRef.current = efeitosRef.current.filter((e) => minute < e.desde + 10);
    const vistos = eventsRef.current.slice(0, eventIdxRef.current);
    for (const e of prontos) {
      const de = e.desde + 1, ate = e.desde + 10;
      let casa = 0, total = 0, roubadas = 0;
      for (let mm = de; mm <= ate; mm++) {
        const f = fluxoRef.current.get(mm);
        if (!f) continue;
        total++;
        if (f[1] === 'h') { casa++; if (f[3] === 1) roubadas++; }
      }
      const chutes = [0, 0];
      for (const ev of vistos) {
        if (ev.minute < de || ev.minute > ate) continue;
        if (/^(shot|save|chance|woodwork|goal)_/.test(ev.kind)) chutes[ev.actor_side === 'home' ? 0 : 1]++;
      }
      const posse = total ? Math.round((100 * casa) / total) : 50;
      pushFeed({
        id: `efeito-${e.id}`, minute, kind: 'insight',
        text: L(`📊 Depois de ${e.rotulo} (${e.desde}'–${ate}'): posse ${posse}%, ${roubadas} roubada${roubadas === 1 ? '' : 's'}, chutes ${chutes[0]}×${chutes[1]}.`,
          `📊 After ${e.rotulo} (${e.desde}'–${ate}'): ${posse}% possession, ${roubadas} ball${roubadas === 1 ? '' : 's'} won, shots ${chutes[0]}–${chutes[1]}.`),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minute]);

  // PARTIDA VIVA — emite o quadro pro palco em campo (só quando alguém assina).
  const onAoVivoRef = useRef(onAoVivo);
  onAoVivoRef.current = onAoVivo;
  useEffect(() => {
    const emitir = onAoVivoRef.current;
    if (!emitir) return;
    const golDoFeed = celebration ? [...feed].reverse().find((f) => f.kind === 'goal_home' || f.kind === 'goal_away') : undefined;
    // A chave da comemoração termina no índice do evento (goal-7, clutch-7…): a jogada vem dele.
    const idxDoGol = celebration ? Number(/-(\d+)$/.exec(celebration.key)?.[1]) : NaN;
    const eventoDoGol = Number.isFinite(idxDoGol) ? eventsRef.current[idxDoGol] : undefined;
    const cadeiaDoGol = eventoDoGol?.cadeia;
    // Decisão em aberto, pros trilhos do campo (Fase 4).
    let decisao: DecisaoNoCampo | null = null;
    const beatNoTrilho = activeBeat && (phase === 'beat' || (modoCampo && phase === 'playing'));
    if (beatNoTrilho && activeBeat) {
      decisao = {
        tipo: 'analista', chave: `beat-${activeBeat.id}`, titulo: L('Leitura do Analista', 'Analyst read'),
        prazoMs: modoCampo ? (activeBeat.window_ms ?? 8000) + 4000 : undefined,
        texto: activeBeat.insight.text, opcoes: activeBeat.choices.map((c) => ({ id: c.id, rotulo: c.label })),
        corredores: { nosso: activeBeat.insight.primary_channel, perigo: activeBeat.insight.threat_channel },
      };
    } else if (phase === 'leadin' && leadIn && leadInReactable) {
      decisao = {
        tipo: 'reacao', chave: `leadin-${minute}-${leadIn.kind}`, titulo: L('Reação', 'React'), texto: leadIn.text,
        opcoes: leadIn.reactions.map((r, i) => ({ id: String(i), rotulo: r.label })), prazoMs: LEADIN_REACT_MS,
      };
    } else if (phase === 'clutch' && esperaRival) {
      decisao = {
        tipo: 'decisivo', chave: `rival-${esperaRival.idx}`, titulo: L('O rival decide', 'Their call'),
        texto: esperaRival.texto, protagonista: clutch?.moment.actorName, opcoes: [],
        duelo: clutch?.duelo ? { nosso: { id: clutch.duelo.nosso.id, nome: clutch.duelo.nosso.nome }, deles: { id: clutch.duelo.deles.id, nome: clutch.duelo.deles.nome } } : undefined,
      };
    } else if (phase === 'clutch' && clutch) {
      decisao = {
        tipo: 'decisivo', chave: `clutch-${clutch.idx}`,
        titulo: clutch.moment.intent === 'attack' ? L('Momento decisivo', 'Decisive moment') : L('Segura o gol', 'Save it'),
        texto: clutch.moment.context, protagonista: clutch.moment.actorName,
        prazoMs: modoCampo ? PRAZO_DECISIVO_MS : undefined,
        opcoes: clutch.moment.options.map((o) => {
          const c = clutch.duelo?.porOpcao[o.key];
          return { id: o.key, rotulo: o.label, detalhe: c ? `${c.rotuloNosso} ${c.nosso} × ${c.deles} ${c.rotuloDeles}` : undefined };
        }),
        duelo: clutch.duelo ? { nosso: { id: clutch.duelo.nosso.id, nome: clutch.duelo.nosso.nome }, deles: { id: clutch.duelo.deles.id, nome: clutch.duelo.deles.nome } } : undefined,
      };
    } else if (phase === 'forced' && forced) {
      decisao = forced.kind === 'red'
        ? { tipo: 'expulsao', chave: `red-${forced.idx}`, titulo: L('Expulso', 'Sent off'), texto: L(`${forced.outName} foi expulso.`, `${forced.outName} was sent off.`), protagonista: forced.outName, prazoMs: modoCampo ? PRAZO_VERMELHO_MS : undefined, opcoes: [{ id: 'ok', rotulo: L('Seguir com 10', 'Play on with 10') }] }
        : { tipo: 'lesao', chave: `inj-${forced.idx}`, titulo: L('Lesão', 'Injury'), texto: reservasPraLesao.length ? L(`${forced.outName} sentiu. Quem entra?`, `${forced.outName} is hurt. Who comes on?`) : L(`${forced.outName} sentiu e não há reserva no banco.`, `${forced.outName} is hurt and the bench is empty.`), protagonista: forced.outName,
            prazoMs: modoCampo ? (reservasPraLesao.length ? PRAZO_DECISIVO_MS : 2500) : undefined,
            opcoes: reservasPraLesao.length
              ? reservasPraLesao.slice(0, 6).map((b) => ({ id: b.id, rotulo: b.name, detalhe: `${b.pos} · ${b.ovr}` }))
              : [{ id: 'ok', rotulo: L('Seguir com 10', 'Play on with 10') }] };
    } else if (phase === 'penalty' && penalty && modoCampo && batedores.length) {
      // LEGACY: o batedor sai no trilho; o campo mostra os times posicionados esperando.
      decisao = {
        tipo: 'penalti', chave: `pen-${penalty.idx}`, titulo: L('Pênalti! Quem bate?', 'Penalty! Who takes it?'),
        texto: L('Quanto mais finalização, mais chance de gol.', 'More finishing, better odds.'), prazoMs: PRAZO_DECISIVO_MS,
        opcoes: batedores.map((t) => ({ id: t.id, rotulo: t.name, detalhe: `${L('finalização', 'finishing')} ${t.finalizacao}` })),
      };
    }
    const roteiro = roteiroAgora();
    const trecho = roteiro?.minutos.get(minute);
    emitir({
      minuto: minute,
      estilo: style,
      grito: gritoAtivo,
      gritoLivreEm: modoCampo ? gritoLivreEmRef.current : undefined,
      ordens: modoCampo ? ordens : undefined,
      emCampo: field.map((c) => c.id),
      banco: modoCampo ? benchPool.map((b) => ({ id: b.id, nome: b.name, pos: b.pos, ovr: b.ovr, fadiga: b.fatigue })) : undefined,
      subsRestantes: modoCampo ? Math.max(0, MAX_SUBS - subsUsed) : undefined,
      // Voz (protótipo): as lendas que ainda podem ser chamadas ("ativa a lenda").
      lendas: modoCampo && !legacyActive ? availableBoosters.map((b) => ({ id: b.id, nome: b.name })) : undefined,
      pausado: modoCampo ? pausado : undefined,
      decisao,
      fase: phase,
      placarCasa: homeScore,
      placarFora: awayScore,
      momento: momentumRef.current[Math.max(0, Math.min(momentumRef.current.length - 1, minute - 1))] ?? 50,
      lance: highlight,
      efeito: modoCampo ? efeitoDoComando(eventoDoGol ?? highlight) : null,
      redencao: modoCampo ? redencaoDoLance(eventoDoGol ?? highlight) : null,
      gol: celebration ? { chave: celebration.key, nome: celebration.name, lado: celebration.side, actorId: eventoDoGol?.actor_id ?? golDoFeed?.actorId, cadeia: cadeiaDoGol, xg: eventoDoGol?.xg } : null,
      narracao: [...feed].reverse().slice(0, 6).map((f) => ({ id: f.id, minuto: f.minute, texto: f.text })),
      posse: posseDoMinuto(minute),
      // (pré-roll do diretor: só as posses que levam ao lance, cada uma com o seu tempo de tela)
      // (minuto do lance no roteiro: a posse dele É o lance — entregá-la cortava no meio a posse do pré-roll)
      jogada: trecho?.tipo === 'lance' ? null : trecho?.posses?.[0] ?? jogadasRef.current.get(minute) ?? null,
      jogadasDoMinuto: trecho?.tipo === 'lance' ? null : trecho?.posses ?? jogadasDoMinutoRef.current.get(minute) ?? null,
      // O lance que vem (só na chamada e no decisivo): o campo posiciona quem vai agir — o desfecho continua no lance.
      aVista: !modoCampo ? null
        : phase === 'leadin' || phase === 'clutch' ? aVistaDe(aVistaRef.current, minute)
        : phase === 'playing' ? aVistaDe(proximoEmCena(), minute) ?? aVistaDe(proximoEmCena(), minute, true)
        : null,
      diretor: roteiro ? {
        modo: roteiro.modo, tipo: trecho?.tipo ?? 'jogo', entrada: trecho?.entrada, inicio: trecho?.inicio,
        orcamentos: trecho?.orcamentos, construcao: trecho?.construcao, perigo: trecho?.perigo,
      } : null,
      paralelo: paralelo ? { chave: paralelo.chave, rotulo: paralelo.rotulo, prova: paralelo.prova } : null,
      folego: folegoRef.current.get(minute),
      acrescimo: modoCampo ? acrescimo : undefined,
      numeros: modoCampo ? numerosAte(minute) : undefined,
    });
  }, [minute, phase, homeScore, awayScore, highlight, celebration, feed, style, activeBeat, leadIn, leadInReactable, clutch, forced, benchPool, reservasPraLesao, gritoAtivo, ordens, field, subsUsed, pausado, acrescimo, batedores, modoCampo, modoDeAssistir, paralelo, liveBoosters, legacyUsedIds, legacyActive]);

  // PARTIDA VIVA (Fase 4) — respostas vindas do campo caem nas mesmas funções dos botões.
  const responderRef = useRef<(id: string) => void>(() => {});
  responderRef.current = (id: string) => {
    if (id === 'seguir') { if (phase === 'celebration') dismissCelebration(); return; }
    // LEGACY (Fase 4b): 'grito:cobrar' · 'ordem:<jogador>:<ordem>'
    if (id.startsWith('grito:')) {
      const g = id.slice('grito:'.length);
      if (g === 'incentivar' || g === 'cobrar' || g === 'acalmar') comandar({ tipo: g });
      return;
    }
    // COMANDO DE VOZ (protótipo 14/10): marcar UM rival escolhido, formação dita, lenda dita.
    if (id.startsWith('marcar:')) {
      const [jogador, alvo] = id.slice('marcar:'.length).split('|');
      if (jogador && alvo) comandar({ tipo: 'ordem', ordem: 'marcar', jogador, alvo });
      return;
    }
    if (id.startsWith('formacao:')) {
      if (modoCampo && (phase === 'playing' || phase === 'leadin')) aplicarFormacao(id.slice('formacao:'.length));
      return;
    }
    if (id.startsWith('lenda:')) {
      const b = availableBoosters.find((x) => x.id === id.slice('lenda:'.length));
      if (b) activateLegacy(b);
      return;
    }
    if (id.startsWith('ordem:')) {
      const resto = id.slice('ordem:'.length), k = resto.lastIndexOf(':');
      const jogador = resto.slice(0, k), ordem = resto.slice(k + 1);
      if (jogador && (ordem === 'segurar' || ordem === 'atacar_espaco' || ordem === 'marcar')) comandar({ tipo: 'ordem', ordem, jogador });
      return;
    }
    // LEGACY (Fase 4c): prancheta (pausa) e troca arrastada do banco ('sub:<sai>|<entra>').
    if (id === 'pausar') {
      if (phase !== 'playing' || !modoCampo) return;
      pausadoRef.current = true;
      pararRelogio();
      setPausado(true);
      return;
    }
    if (id === 'retomar') {
      if (!pausadoRef.current) return;
      pausadoRef.current = false;
      setPausado(false);
      scheduleNext(250);
      return;
    }
    if (id.startsWith('sub:')) {
      const [sai, entra] = id.slice('sub:'.length).split('|');
      if (sai && entra) trocarNoCampo(sai, entra);
      return;
    }
    if (id.startsWith('estilo:')) {
      const nivel = id.slice('estilo:'.length) as TacticalIntensityLevel;
      if (nivel in TACTICAL_INTENSITY_PRESETS) changeStyle(nivel);
      return;
    }
    if (activeBeat && (phase === 'beat' || (modoCampo && phase === 'playing'))) { const c = activeBeat.choices.find((x) => x.id === id); if (c) handleBeatChoice(c); return; }
    if (phase === 'leadin' && leadIn && leadInReactable) { const r = leadIn.reactions[Number(id)]; if (r) reactToLeadIn(r); return; }
    if (phase === 'clutch' && esperaRival) return;
    if (phase === 'clutch' && clutch) { const o = clutch.moment.options.find((x) => x.key === id); if (o) resolveClutchChoice(o.key); return; }
    if (phase === 'penalty' && penalty) { const t = batedores.find((x) => x.id === id); if (t) takePenalty(t); return; }
    if (phase === 'forced' && forced) {
      if (forced.kind === 'red') { resolveRedCard(); return; }
      const b = benchPool.find((x) => x.id === id);
      if (b) resolveInjury(b);
      else if (id === 'ok' && benchPool.length === 0) resolveInjurySemBanco();
    }
  };
  // Trava de segurança: com o campo segurando o gol, nunca mais que 30 s (o card do gol espera o CTA ~13 s; com
  // "ver o replay", mais replay + giz).
  const celebracaoChave = celebration?.key;
  useEffect(() => {
    if (!golEsperaCampo || !celebracaoChave) return undefined;
    const t = window.setTimeout(() => dismissCelebration(), 30000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [golEsperaCampo, celebracaoChave]);

  // VIGIA DO RELÓGIO (27/11): o fundador viu o relógio parar de vez depois de um comando de voz e não deu
  // pra reproduzir aqui. Com a bola rolando (sem decisão, prancheta, gol na tela ou aba escondida), o
  // relógio anda a cada poucos segundos; parado 30 s é trava — registra o estado (pra achar a causa) e destrava.
  const vigiaRef = useRef({ phase, pausado, celebracao: !!celebration });
  vigiaRef.current = { phase, pausado, celebracao: !!celebration };
  // Decisão presa (27/11, jogo parado no 85'): toda decisão tem prazo; se alguma passar de 45 s, o vigia registra e
  // resolve com a escolha padrão (a mesma do prazo) — o jogo nunca fica parado esperando.
  const faseDesdeRef = useRef({ phase, desde: Date.now() });
  if (faseDesdeRef.current.phase !== phase) faseDesdeRef.current = { phase, desde: Date.now() };
  const batedoresRef = useRef(batedores);
  batedoresRef.current = batedores;
  const clutchRef = useRef(clutch);
  clutchRef.current = clutch;
  const forcedRef = useRef(forced);
  forcedRef.current = forced;
  useEffect(() => {
    if (!modoCampo) return undefined;
    const iv = window.setInterval(() => {
      const f = faseDesdeRef.current;
      if (esperaRivalRef.current) { ultimoTickRef.current = Date.now(); return; } // CRIAR PARTIDA: esperar o rival não é estar preso
      if (['forced', 'penalty', 'clutch', 'leadin'].includes(f.phase) && !pausadoRef.current && !ocultoRef.current && Date.now() - f.desde > 45000) {
        console.warn('[relógio] decisão presa há', Math.round((Date.now() - f.desde) / 1000), 's — resolvendo', { fase: f.phase, minuto: minuteRef.current, forced: forcedRef.current?.kind });
        faseDesdeRef.current = { phase: f.phase, desde: Date.now() };
        if (f.phase === 'forced' && forcedRef.current?.kind === 'red') resolveRedRef.current();
        else if (f.phase === 'forced') { const entra = reservasRef.current[0]; if (entra) resolveInjuryRef.current(entra); else semBancoRef.current(); }
        else if (f.phase === 'penalty' && batedoresRef.current[0]) takePenaltyRef.current(batedoresRef.current[0]);
        else if (f.phase === 'clutch' && clutchRef.current) { const o = clutchRef.current.moment.options[0]; if (o) resolverClutchRef.current(o.key); }
        else { setPhase('playing'); scheduleNext(0); }
        return;
      }
      const v = vigiaRef.current;
      if (v.phase !== 'playing' || v.pausado || v.celebracao || ocultoRef.current || pausadoRef.current) { ultimoTickRef.current = Date.now(); return; }
      const parado = Date.now() - ultimoTickRef.current;
      if (parado < 30000) return;
      console.warn('[relógio] parado há', Math.round(parado / 1000), 's — destravando', {
        minuto: minuteRef.current, timer: timerRef.current, relogio: relogioIdRef.current,
        replanPendente: replanPendenteRef.current, replanEmVoo: replanEmVooRef.current, replanSujo: replanSujoRef.current,
        evento: eventIdxRef.current, adiado: adiadoRef.current,
      });
      ultimoTickRef.current = Date.now();
      replanPendenteRef.current = null;
      scheduleNext(0);
    }, 5000);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modoCampo]);

  useEffect(() => {
    if (!registrarResposta) return undefined;
    registrarResposta((id) => responderRef.current(id));
    return () => registrarResposta(null);
  }, [registrarResposta]);

  const currentEvent = highlight;
  const currentMinute = minute;
  const progress = Math.min(1, currentMinute / 90);

  // 5 cards por time: 3 melhores (OVR) + 2 piores (candidatos a sair no nosso).
  const pickFive = (cards: SquadCard[]) => {
    const ranked = [...cards].sort((a, b) => b.ovr - a.ovr);
    return [...ranked.slice(0, 3), ...ranked.slice(-2).filter((p) => !ranked.slice(0, 3).includes(p))];
  };
  const homeFive = pickFive(field);
  const homeTopId = homeFive.length ? homeFive[0]!.id : '';
  const canSubNow = phase === 'playing' && benchPool.length > 0 && subsUsed < MAX_SUBS;
  // Momento atual (perspectiva casa) — alimenta a nota VIVA por jogador.
  const liveMomentum = momentumRef.current[Math.max(0, Math.min(89, currentMinute - 1))] ?? 50;
  const ratingCtx = (card: SquadCard, side: 'home' | 'away'): RatingCtx => ({
    pos: card.pos,
    side,
    teamGoals: side === 'home' ? homeScore : awayScore,
    oppGoals: side === 'home' ? awayScore : homeScore,
    momentumHome: liveMomentum,
    minute: currentMinute,
  });

  // PAINEL AO VIVO (preenche o palco quando não há lance): dados REAIS.
  const liveRead = (() => {
    const press = momentumRef.current[Math.max(0, Math.min(89, currentMinute - 1))] ?? 50;
    const processed = eventsRef.current.slice(0, eventIdxRef.current);
    const isShot = (k: string) => /^(shot|chance|goal|save|woodwork)_/.test(k);
    const hShots = processed.filter((e) => isShot(e.kind) && e.actor_side === 'home').length;
    const aShots = processed.filter((e) => isShot(e.kind) && e.actor_side === 'away').length;
    const pick = (m?: Record<string, { edge: number; label: string }>) => {
      if (!m) return null;
      return Object.entries(m)
        .filter(([k]) => k !== 'finalizacao_vs_gk' && k !== 'pressao')
        .sort((a, b) => b[1].edge - a[1].edge)[0]?.[1] ?? null;
    };
    const bestHome = pick(plan.matchup_matrix?.home);
    const threat = pick(plan.matchup_matrix?.away);
    const homeShort = homeName ?? plan.home_short;
    const awayShort = awayName ?? plan.away_short;
    // Neutro NUNCA repete "Jogo equilibrado" (a barra de momento já diz isso):
    // aponta o que vai TIPAR o jogo, girando por minuto pra não repetir a linha.
    const balancedReads = [
      bestHome ? L(`Pode abrir ${bestHome.label}`, `Can open up ${bestHome.label}`) : L('Quem marcar primeiro decide', 'First goal decides it'),
      threat ? L(`Olho ${threat.label} deles`, `Watch their ${threat.label}`) : L('Jogo de detalhes', 'Game of fine margins'),
      L('Quem marcar primeiro decide', 'First goal decides it'),
    ];
    const headline = press >= 58
      ? L(`${homeShort} no ataque`, `${homeShort} on the attack`)
      : press <= 42
      ? L(`${awayShort} pressiona`, `${awayShort} pressing`)
      : balancedReads[Math.floor(currentMinute / 6) % balancedReads.length]!;
    // Detalhe gira por minuto pra não ficar estático (3 leituras reais).
    const beat = Math.floor(currentMinute / 7) % 3;
    let detail: string;
    if (beat === 0 && bestHome) detail = L(`Tua força: ${bestHome.label}`, `Your edge: ${bestHome.label}`);
    else if (beat === 1 && threat) detail = L(`O perigo deles: ${threat.label}`, `Their threat: ${threat.label}`);
    else detail = L(`Finalizações ${hShots} – ${aShots}`, `Shots ${hShots} – ${aShots}`);
    return { headline, detail, press };
  })();

  // Nomes pra destacar em Moret (jogador/clube): casa = amarelo, fora = branco.
  const homeNames = [...field.map((c) => c.name), ...benchPool.map((c) => c.name), homeName ?? ''].filter(Boolean);
  const awayNames = [...(awayCards ?? []).map((c) => c.name), awayName ?? ''].filter(Boolean);
  const richText = (text: string, fontSize: string) => renderQuickFeedRichText(text, {
    homeShort: plan.home_short,
    awayShort: plan.away_short,
    homeNames,
    awayNames,
    homeClassName: 'text-rua',
    awayClassName: 'text-papel',
    fontSize,
  });
  const momentumNow = momentumRef.current[Math.max(0, Math.min(89, currentMinute - 1))] ?? 50;

  return (
    <div className="relative mx-auto w-full max-w-2xl overflow-hidden bg-asfalto-27">
      {/* PLACAR AO VIVO (DS 2027): spray em rua, times em Anton, minuto em spray.
          No fim de jogo some — o RESULTADO (spray gigante) assume o palco. */}
      {phase !== 'done' && (
        <div className="rua-grao bg-concreto px-4 pb-4 pt-3">
          <div className="mb-2 flex min-w-0 items-center justify-between gap-3">
            {phase === 'halftime' ? (
              <span className="font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-mudo">{L('Intervalo', 'Half-time')}</span>
            ) : phase === 'shootout' ? (
              <span className="font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-rua">{L('Pênaltis', 'Penalties')}</span>
            ) : (
              <span className="inline-flex items-center gap-1.5 bg-rua px-2 py-0.5 font-prova text-[11px] font-bold uppercase tracking-[0.1em] text-asfalto-27">
                <span aria-hidden className="animate-pulse">●</span> {L('Ao vivo', 'Live')}
              </span>
            )}
            <span className="flex items-baseline gap-1 font-spray font-black leading-none tabular-nums text-papel" aria-label={L(`Minuto ${currentMinute}`, `Minute ${currentMinute}`)}>
              {phase === 'beat' || phase === 'clutch' || phase === 'penalty' || phase === 'forced' || phase === 'leadin' ? (
                <span className="font-prova text-[11px] font-bold text-mudo">{L('PAUSA', 'PAUSED')}</span>
              ) : null}
              <span className="text-[28px]">{currentMinute}</span>
              <span className="text-[18px] text-mudo">&prime;</span>
            </span>
          </div>

          <div className="flex items-center justify-center gap-2.5 sm:gap-5">
            {/* Casa */}
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
              <p className="min-w-0 truncate text-right font-impact text-[15px] uppercase leading-none text-papel sm:text-[18px]">
                {homeName ?? plan.home_short}
              </p>
              {homeCrestUrl ? (
                <img src={homeCrestUrl} alt="" referrerPolicy="no-referrer" draggable={false}
                  className="h-9 w-9 shrink-0 object-contain sm:h-11 sm:w-11" />
              ) : (
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-rua sm:h-11 sm:w-11">
                  <span className="font-impact text-[10px] text-rua">{plan.home_short}</span>
                </div>
              )}
            </div>

            {/* Placar em spray */}
            <div className="flex shrink-0 items-center font-spray font-black leading-[0.85] tabular-nums text-rua" style={{ fontSize: 'clamp(52px, 15vw, 76px)' }}>
              <span>{homeScore}</span>
              <span className="mx-[0.08em] text-[0.55em]">×</span>
              <span>{awayScore}</span>
            </div>

            {/* Visitante */}
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {awayCrestUrl ? (
                <img src={awayCrestUrl} alt="" referrerPolicy="no-referrer" draggable={false}
                  className="h-9 w-9 shrink-0 object-contain sm:h-11 sm:w-11" />
              ) : (
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-fio sm:h-11 sm:w-11">
                  <span className="font-impact text-[10px] text-suave">{plan.away_short}</span>
                </div>
              )}
              <p className="min-w-0 truncate font-impact text-[15px] uppercase leading-none text-suave sm:text-[18px]">
                {awayName ?? plan.away_short}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Progress bar do tempo de jogo */}
      {phase !== 'done' && (
        <div className="h-1 bg-linha">
          <motion.div
            className="h-full bg-rua"
            initial={{ width: 0 }}
            animate={{ width: `${progress * 100}%` }}
            transition={{ ease: 'linear', duration: 0.3 }}
          />
        </div>
      )}

      {/* Barra de MOMENTO — persistente durante o jogo (nunca desmonta até o apito
          final): narra o jogo o tempo todo, inclusive durante decisões. */}
      <div className={phase === 'done' ? 'hidden' : 'relative px-5 pt-4'}>
        <MomentumBar
          momentum={momentumNow / 100}
          homeShort={plan.home_short}
          awayShort={plan.away_short}
        />

        {/* FX FLUTUANTE do impacto da decisão (#1): sobe da barra e some — sem
            empilhar texto sobre texto (some sozinho em ~1.5s). */}
        <AnimatePresence>
          {floatFx && (
            <motion.div
              key={floatFx.key}
              initial={{ opacity: 0, y: 6, scale: 0.9 }}
              animate={{ opacity: 1, y: -26, scale: 1 }}
              exit={{ opacity: 0, y: -44 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className={`pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 font-impact tabular-nums ${
                floatFx.tier === 'crit' ? 'bg-ouro-27 text-asfalto-27' : 'bg-asfalto-27'
              } ${floatFx.tier === 'pos' ? 'text-alta' : floatFx.tier === 'neg' ? 'text-baixa' : floatFx.tier === 'crit' ? '' : 'text-suave'}`}
              style={{ fontSize: floatFx.tier === 'crit' ? '17px' : '15px' }}
            >
              {floatFx.text}
            </motion.div>
          )}
        </AnimatePresence>

      </div>

      {/* Ponte #3 — ARCO NARRATIVO ao vivo: lê o drama do jogo (virada, domínio,
          luta do azarão) e dá nome ao momento. Só durante o jogo e quando há
          tensão real (arc !== 'balanced' some sozinho). */}
      {phase === 'playing' && (() => {
        const isShot = (k: string) => /^(shot|chance|goal|save|woodwork)_/.test(k);
        const processed = eventsRef.current.slice(0, eventIdxRef.current);
        const shotsHome = processed.filter((e) => isShot(e.kind) && e.actor_side === 'home').length;
        const shotsAway = processed.filter((e) => isShot(e.kind) && e.actor_side === 'away').length;
        const live = detectLiveArc({ minute: currentMinute, homeScore, awayScore, momentum: momentumNow, shotsHome, shotsAway });
        if (live.arc === 'balanced') return null;
        return (
          <div className="px-5 pt-3">
            <QuickNarrativeArcIndicator arc={live.arc} intensity={live.intensity} />
          </div>
        );
      })()}

      {/* DOCK DE ESTILO — controle tático AO VIVO. O estilo certo pro momento
          converte chance em gol e blinda o perigo; o errado custa caro. Faixa
          fina, sempre à mão (não some durante o jogo). */}
      <div className={phase === 'done' ? 'hidden' : 'px-5 pt-4'}>
        {/* Header do dock: rótulo + RISCO do estilo atual (trade-off legível). */}
        <div className="mb-2 flex items-center justify-between px-0.5">
          <span className="font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-mudo">— {L('Estilo', 'Style')}</span>
          {(() => {
            const d = TACTICAL_INTENSITY_PRESETS[style].defensiveBonus;
            const r = d <= -0.08
              ? { t: L('Risco alto', 'High risk'), c: 'var(--color-baixa)' }
              : d <= 0.05
              ? { t: L('Risco médio', 'Medium risk'), c: 'var(--color-atencao)' }
              : { t: L('Risco baixo', 'Low risk'), c: 'var(--color-alta)' };
            return <span className="font-prova text-[10.5px] font-bold uppercase tracking-[0.14em]" style={{ color: r.c }}>{r.t}</span>;
          })()}
        </div>
        <div className="grid grid-cols-5 gap-1.5 pb-1 pr-1">
          {STYLE_CHIPS.map((c) => {
            const on = style === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => changeStyle(c.id)}
                aria-pressed={on}
                className={`min-h-[46px] min-w-0 px-0.5 font-impact text-[12px] uppercase leading-[1.05] transition-[transform,box-shadow,background-color,color] [overflow-wrap:anywhere] sm:text-[14px] ${
                  on
                    ? 'bg-rua text-asfalto-27 shadow-[3px_3px_0_var(--color-papel)]'
                    : 'border-2 border-linha text-suave hover:border-papel hover:text-papel active:translate-y-px'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Área principal: o palco muda por fase; a barra acima permanece. */}
      <div className="min-h-[160px] sm:min-h-[200px] px-5 pb-4 pt-3 flex items-center justify-center">
        {phase === 'playing' && (() => {
          // UM banner persistente, duas variações:
          //   • AMARELA — lance destaque (gol/defesa/chance/trave…)
          //   • CINZA — jogo normal (painel ao vivo com info real)
          // As frases de construção NÃO viram linha solta: somem no ritmo.
          const hl = currentEvent && isHighSignal(currentEvent) ? currentEvent : null;
          const yellow = !!hl;
          // Ideia viral #2 — FRASE LENDÁRIA colecionável: gol épico tem chance rara
          // (~8%, determinística por seed) de virar um lance "lendário" com brilho.
          // Reforço de razão variável (slot machine): o raro dá vontade de mostrar.
          const legendary = !!hl && hl.kind.startsWith('goal_')
            && new SpiritRng(hashSeed(`${plan.seed}:legend:${hl.minute}:${hl.kind}`)).next() < 0.08;
          const eyebrow = legendary
            ? `✦ ${L('Frase Lendária', 'Legendary Line')} · ${currentMinute}'`
            : hl ? `${eventKindLabel(hl)} · ${currentMinute}'` : `${L('Ao vivo', 'Live')} · ${currentMinute}'`;
          const headline = hl ? hl.text : liveRead.headline;
          const detail = hl ? hl.reason : liveRead.detail;
          // VOLT2: lance épico vira placa volt chapada (impacto pela cor, sem brilho).
          const solidVolt = yellow && !legendary && hl!.weight_tier === 'epic';
          return (
            <AnimatePresence mode="wait">
              <motion.div
                key={yellow ? `hl-${minute}-${hl!.kind}` : `live-${Math.floor(currentMinute / 7)}-${liveRead.headline}`}
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.22 }}
                className={`relative w-full overflow-hidden px-4 py-4 ${
                  legendary
                    ? '-rotate-1 bg-ouro-27 text-asfalto-27'
                    : solidVolt
                    ? 'bg-rua text-asfalto-27'
                    : yellow
                    ? 'border-l-[4px] border-rua bg-concreto text-papel'
                    : 'border-l-[4px] border-linha bg-concreto text-papel'
                }`}
              >
                {solidVolt && (
                  <span aria-hidden className="rua-alambrado pointer-events-none absolute inset-x-0 top-0 h-16 [--alambrado:rgba(13,13,12,0.22)]" />
                )}
                <p
                  className={`relative mb-1.5 font-prova text-[10.5px] font-bold uppercase tracking-[0.2em] ${
                    legendary || solidVolt ? 'text-asfalto-27/75' : yellow ? 'text-rua' : 'text-mudo'
                  }`}
                >
                  {eyebrow}
                </p>
                <p
                  className={`relative mb-1.5 leading-[1.05] ${yellow || legendary ? 'font-impact uppercase' : 'font-voz'}`}
                  style={{ fontSize: yellow || legendary ? 'clamp(22px, 5.4vw, 30px)' : 'clamp(24px, 6vw, 32px)' }}
                >
                  {headline}
                </p>
                {detail && (
                  <p className={`relative text-[13px] leading-snug ${legendary || solidVolt ? 'text-asfalto-27/80' : 'text-suave'}`}>
                    {detail}
                  </p>
                )}
              </motion.div>
            </AnimatePresence>
          );
        })()}

        <AnimatePresence mode="wait">
          {phase === 'leadin' && leadIn && (() => {
            const tone = leadIn.intent === 'attack'
              ? 'var(--color-rua)'
              : leadIn.intent === 'defend'
              ? 'var(--color-baixa)'
              : 'var(--color-papel)';
            return (
              <motion.div
                key={`leadin-${leadIn.kind}-${currentMinute}`}
                initial={{ opacity: 0, scale: 0.92, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 1.06 }}
                transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                className="w-full border-l-[4px] bg-concreto px-4 py-5 text-center"
                style={{ borderLeftColor: tone }}
              >
                <motion.p
                  animate={{ opacity: [0.5, 1, 0.5] }}
                  transition={{ duration: 0.9, repeat: Infinity }}
                  className="mb-2 font-prova text-[11px] font-bold uppercase tracking-[0.24em]"
                  style={{ color: tone }}
                >
                  — {L('Atenção', 'Heads up')}
                </motion.p>
                <p
                  className="font-voz leading-[1.02] text-papel"
                  style={{ fontSize: 'clamp(28px, 7.5vw, 38px)' }}
                >
                  {leadIn.text}
                </p>

                {/* REAÇÃO — 3 opções (neg/neutro/pos). A certa é inferível do texto;
                    o tier NÃO é revelado. Acertar dá buff; errar pune; ignorar = neutro. */}
                {leadInReactable && (
                  <>
                    <div className="mt-4 flex flex-col gap-2.5">
                      {leadIn.reactions.map((c) => (
                        <button
                          key={`${c.effect}-${c.label}`}
                          type="button"
                          onClick={() => reactToLeadIn(c)}
                          className="flex min-h-[50px] items-center justify-between gap-3 border-2 border-papel px-4 text-left font-impact text-[17px] uppercase leading-[1.05] text-papel transition-[transform,box-shadow,background-color,color,border-color] hover:border-rua hover:bg-rua hover:text-asfalto-27 hover:shadow-[4px_4px_0_var(--color-papel)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
                        >
                          <span className="min-w-0">{c.label}</span>
                          <span aria-hidden className="shrink-0">→</span>
                        </button>
                      ))}
                    </div>
                    <div className="mx-auto mt-3 h-1 w-32 overflow-hidden bg-linha">
                      <motion.div
                        className="h-full"
                        style={{ backgroundColor: tone }}
                        initial={{ width: '100%' }}
                        animate={{ width: '0%' }}
                        transition={{ ease: 'linear', duration: LEADIN_REACT_MS / 1000 }}
                      />
                    </div>
                  </>
                )}
              </motion.div>
            );
          })()}

          {phase === 'beat' && activeBeat && (
            <AnalystBeatCard key={activeBeat.id} beat={activeBeat} onChoose={handleBeatChoice} />
          )}

          {phase === 'halftime' && modoCampo && (
            <TelaDeitada key="halftime-deitado" rotulo={L('Intervalo', 'Half-time')}>
              <div className="flex min-h-full flex-col items-center justify-center text-center">
                <p className="mb-2 font-prova text-[11px] font-bold uppercase tracking-[0.24em] text-rua">— {L('Intervalo', 'Half-time')}</p>
                <p className="font-spray text-[clamp(40px,14vh,72px)] font-black leading-none tabular-nums text-rua">{homeScore}<span className="mx-2 text-[0.6em]">×</span>{awayScore}</p>
                <p className="mt-3 font-voz text-[24px] leading-[1.05] text-papel">{L('Recalculando o jogo com as suas decisões…', 'Recalculating the match with your decisions…')}</p>
              </div>
            </TelaDeitada>
          )}
          {phase === 'halftime' && !modoCampo && (
            <motion.div
              key="halftime"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-center"
            >
              <p className="mb-2 font-prova text-[11px] font-bold uppercase tracking-[0.24em] text-rua">
                — {L('Intervalo', 'Half-time')}
              </p>
              <p className="font-voz text-[26px] leading-[1.05] text-papel">
                {L('Recalculando o jogo com as suas decisões…', 'Recalculating the match with your decisions…')}
              </p>
            </motion.div>
          )}

          {phase === 'penalty' && penalty && (
            <motion.div
              key={`penalty-${penalty.idx}`}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="relative w-full overflow-hidden bg-rua text-asfalto-27"
            >
              <span aria-hidden className="rua-alambrado pointer-events-none absolute inset-x-0 top-0 h-20 [--alambrado:rgba(13,13,12,0.24)]" />
              <p className="relative flex items-center gap-2 px-4 pt-3 font-prova text-[11px] font-bold uppercase tracking-[0.2em]">
                <Target className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden /> {L('Pênalti', 'Penalty')} · {penalty.minute}&prime;
              </p>
              <p className="relative px-4 pb-3 pt-1 font-impact text-[30px] uppercase leading-none">{L('Quem vai bater?', 'Who takes it?')}</p>
              <div className="relative flex flex-col gap-2 px-4 pb-4">
                {(batedores.length > 0
                  ? batedores
                  : [{ id: eventsRef.current[penalty.idx]?.actor_id ?? 'def', name: eventsRef.current[penalty.idx]?.actor_name ?? L('Capitão', 'Captain'), finalizacao: 75, portrait: null }]
                ).slice(0, 4).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => takePenalty(t)}
                    className="flex min-h-[54px] min-w-0 items-center gap-3 bg-asfalto-27 px-3 py-2 text-left text-papel transition-[transform,box-shadow] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_var(--color-papel)] active:translate-x-0 active:translate-y-0 active:shadow-none"
                  >
                    {t.portrait ? (
                      <img src={t.portrait} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover object-top" />
                    ) : (
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-rua text-rua"><Target className="h-4 w-4" strokeWidth={2.5} aria-hidden /></span>
                    )}
                    <span className="min-w-0 flex-1 truncate font-voz text-[20px] leading-none">{t.name}</span>
                    <span className="shrink-0 font-impact text-[20px] leading-none tabular-nums text-rua">
                      {t.finalizacao}
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {phase === 'clutch' && esperaRival && (
            <motion.div
              key={`rival-${esperaRival.idx}`}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="w-full border-l-[4px] border-baixa bg-concreto px-4 py-4"
            >
              <p className="font-prova text-[11px] font-bold uppercase tracking-[0.18em] text-mudo">{L('Lance do rival', 'Their play')} · {esperaRival.minute}&apos;</p>
              <p className="mt-1 font-display text-lg font-black text-white">{esperaRival.texto}</p>
              <p className="mt-1 text-xs text-mudo">{L('Quem ataca decide. Segura a respiração.', 'Whoever attacks decides. Hold your breath.')}</p>
            </motion.div>
          )}
          {phase === 'clutch' && clutch && !esperaRival && (
            <motion.div
              key={`clutch-${clutch.idx}`}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 280, damping: 26 }}
              className={`w-full border-l-[4px] bg-concreto ${clutch.moment.intent === 'attack' ? 'border-rua' : 'border-baixa'}`}
            >
              {(() => {
                const atk = clutch.moment.intent === 'attack';
                const Icon = atk ? Crosshair : ShieldAlert;
                return (
                  <>
                    <div className="flex min-w-0 items-center justify-between gap-3 px-4 pt-3">
                      <p className={`flex min-w-0 items-center gap-2 font-prova text-[11px] font-bold uppercase tracking-[0.2em] ${atk ? 'text-rua' : 'text-baixa'}`}>
                        <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden />
                        <span className="truncate">— {atk ? L('Chance de gol', 'Goal chance') : L('Perigo na área', 'Danger in the box')}</span>
                      </p>
                      <span className={`shrink-0 font-spray font-black text-[26px] leading-none tabular-nums ${atk ? 'text-rua' : 'text-baixa'}`}>{clutch.moment.minute}&prime;</span>
                    </div>
                    <p className="px-4 pb-1 pt-2 font-voz text-[26px] leading-[1.04] text-papel">{clutch.moment.context}</p>
                    <p className="px-4 pb-3 text-[13px] text-suave">
                      {atk ? L(`${clutch.moment.actorName} na bola — o que fazer?`, `${clutch.moment.actorName} on the ball — what now?`) : L('Decisão na hora — como parar?', 'Split-second call — how to stop it?')}
                    </p>
                    <div className="grid grid-cols-3 gap-2 px-4 pb-4">
                      {clutch.moment.options.map((o) => (
                        <button
                          key={o.key}
                          type="button"
                          onClick={() => resolveClutchChoice(o.key)}
                          className="min-h-[54px] min-w-0 border-2 border-papel px-1 font-impact text-[15px] uppercase leading-[1.05] text-papel transition-[transform,box-shadow,background-color,color,border-color] [overflow-wrap:anywhere] hover:border-rua hover:bg-rua hover:text-asfalto-27 hover:shadow-[4px_4px_0_var(--color-papel)] active:translate-x-0.5 active:translate-y-0.5 active:bg-rua active:text-asfalto-27 active:shadow-[2px_2px_0_var(--color-papel)]"
                        >
                          {o.label}
                          {/* Fase 9: o duelo — o número é o que o resultado sente. */}
                          {clutch.duelo?.porOpcao[o.key] && (
                            <span className="mt-1 block font-prova text-[10px] normal-case tracking-normal opacity-75">
                              {clutch.duelo.porOpcao[o.key]!.nosso} × {clutch.duelo.porOpcao[o.key]!.deles}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                    {clutch.duelo && (
                      <p className="px-4 pb-3 -mt-2 font-prova text-[11px] text-mudo">
                        {clutch.duelo.nosso.nome} × {clutch.duelo.deles.nome}
                      </p>
                    )}
                  </>
                );
              })()}
            </motion.div>
          )}

          {phase === 'forced' && forced?.kind === 'injury' && (
            <motion.div
              key={`inj-${forced.idx}`}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="w-full border-l-[4px] border-atencao bg-concreto"
            >
              <p className="flex items-center gap-2 px-4 pb-1 pt-3 font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-atencao">
                <Cross className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden /> {L('Lesão', 'Injury')} · {forced.minute}&prime;
              </p>
              <p className="px-4 pb-3 text-[14px] text-suave">
                <span className="font-voz text-[24px] leading-none text-papel">{forced.outName}</span> {L('caiu. Quem entra?', 'is down. Who comes on?')}
              </p>
              <div className="flex flex-col gap-2 px-4 pb-4">
                {(benchPool.length > 0
                  ? benchPool
                  : [{ id: 'res', name: L('Reserva', 'Sub'), pos: '—', ovr: 70, fatigue: 0, portrait: null }]
                ).slice(0, 4).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => resolveInjury(b)}
                    className="flex min-h-[52px] min-w-0 items-center gap-3 border-2 border-linha bg-asfalto-27 px-3 py-2 text-left transition-colors hover:border-rua"
                  >
                    <span className="w-8 shrink-0 text-center font-impact text-[19px] leading-none tabular-nums text-papel">{b.ovr}</span>
                    <span className="min-w-0 flex-1 truncate font-voz text-[20px] leading-none text-papel">{b.name}</span>
                    <span className="shrink-0 font-prova text-[10px] font-bold uppercase tracking-[0.1em] text-mudo">{posLabel(b.pos)}</span>
                    <span aria-hidden className="shrink-0 font-impact text-[17px] text-rua">→</span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {phase === 'sub' && (modoCampo ? (
            <TelaDeitada key="sub-deitado" rotulo={L('Substituição', 'Substitution')}>
              <div className="mx-auto w-full max-w-[760px] [&_.flex-col.gap-2]:grid [&_.flex-col.gap-2]:grid-cols-2">
            <motion.div
              key="sub-picker"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="w-full border-l-[4px] border-rua bg-concreto"
            >
              <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-3">
                <span className="flex min-w-0 items-center gap-2 font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-rua">
                  <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden /> <span className="truncate">{L('Substituição', 'Substitution')} · {minute}&prime;</span>
                </span>
                <button type="button" onClick={() => { setSubOut(null); setPhase('playing'); scheduleNext(300); }} className="min-h-[40px] shrink-0 font-prova text-[11px] font-bold uppercase tracking-[0.16em] text-mudo hover:text-papel">{L('Cancelar', 'Cancel')}</button>
              </div>
              <p className="px-4 pb-3 text-[13px] text-suave">
                {emIngles()
                  ? <>Off: <span className="font-voz text-[22px] leading-none text-papel">{field.find((p) => p.id === subOut)?.name}</span> — who comes on? <span className="text-mudo">(any position)</span></>
                  : <>Sai <span className="font-voz text-[22px] leading-none text-papel">{field.find((p) => p.id === subOut)?.name}</span> — quem entra? <span className="text-mudo">(qualquer posição)</span></>}
              </p>
              <div className="flex flex-col gap-2 px-4 pb-4">
                {benchPool.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => applyAnytimeSub(b)}
                    className="flex min-h-[52px] min-w-0 items-center gap-3 border-2 border-linha bg-asfalto-27 px-3 py-2 text-left transition-colors hover:border-rua"
                  >
                    <span className="w-8 shrink-0 text-center font-impact text-[19px] leading-none tabular-nums text-papel">{b.ovr}</span>
                    <span className="min-w-0 flex-1 truncate font-voz text-[20px] leading-none text-papel">{b.name}</span>
                    <span className="shrink-0 font-prova text-[10px] font-bold uppercase tracking-[0.08em] text-mudo">{posLabel(b.pos)} · {L('fad', 'fat')} {Math.round(b.fatigue)}%</span>
                  </button>
                ))}
              </div>
            </motion.div>
              </div>
            </TelaDeitada>
          ) : (
            <motion.div
              key="sub-picker"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="w-full border-l-[4px] border-rua bg-concreto"
            >
              <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-3">
                <span className="flex min-w-0 items-center gap-2 font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-rua">
                  <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden /> <span className="truncate">{L('Substituição', 'Substitution')} · {minute}&prime;</span>
                </span>
                <button type="button" onClick={() => { setSubOut(null); setPhase('playing'); scheduleNext(300); }} className="min-h-[40px] shrink-0 font-prova text-[11px] font-bold uppercase tracking-[0.16em] text-mudo hover:text-papel">{L('Cancelar', 'Cancel')}</button>
              </div>
              <p className="px-4 pb-3 text-[13px] text-suave">
                {emIngles()
                  ? <>Off: <span className="font-voz text-[22px] leading-none text-papel">{field.find((p) => p.id === subOut)?.name}</span> — who comes on? <span className="text-mudo">(any position)</span></>
                  : <>Sai <span className="font-voz text-[22px] leading-none text-papel">{field.find((p) => p.id === subOut)?.name}</span> — quem entra? <span className="text-mudo">(qualquer posição)</span></>}
              </p>
              <div className="flex flex-col gap-2 px-4 pb-4">
                {benchPool.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => applyAnytimeSub(b)}
                    className="flex min-h-[52px] min-w-0 items-center gap-3 border-2 border-linha bg-asfalto-27 px-3 py-2 text-left transition-colors hover:border-rua"
                  >
                    <span className="w-8 shrink-0 text-center font-impact text-[19px] leading-none tabular-nums text-papel">{b.ovr}</span>
                    <span className="min-w-0 flex-1 truncate font-voz text-[20px] leading-none text-papel">{b.name}</span>
                    <span className="shrink-0 font-prova text-[10px] font-bold uppercase tracking-[0.08em] text-mudo">{posLabel(b.pos)} · {L('fad', 'fat')} {Math.round(b.fatigue)}%</span>
                  </button>
                ))}
              </div>
            </motion.div>
          ))}

          {phase === 'forced' && forced?.kind === 'red' && (
            <motion.div
              key={`red-${forced.idx}`}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="rua-grao w-full bg-concreto px-4 pb-4 pt-4 text-center"
            >
              {/* O cartão em si: retângulo do token de evento, levantado torto. */}
              <span aria-hidden className="mx-auto mb-3 block h-14 w-10 rotate-[8deg] bg-[var(--color-event-card-red)] shadow-[3px_3px_0_var(--color-asfalto-27)]" />
              <p className="flex items-center justify-center gap-2 font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--color-event-card-red)]">
                <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden /> {L('Cartão vermelho', 'Red card')} · {forced.minute}&prime;
              </p>
              <p className="mt-2 font-voz text-[30px] leading-none text-papel">{forced.outName}</p>
              <p className="mb-4 mt-1.5 text-[14px] text-suave">
                {L('Foi expulso. Vai ter que segurar com 10.', 'Sent off. Hold on with 10.')}
              </p>
              <div>
                <button
                  type="button"
                  onClick={resolveRedCard}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 bg-rua font-impact text-[19px] uppercase leading-none text-asfalto-27 shadow-[5px_5px_0_var(--color-papel)] transition-[transform,box-shadow] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0_var(--color-papel)]"
                >
                  {L('Segurar com 10', 'Hold with 10')} <span aria-hidden>→</span>
                </button>
              </div>
            </motion.div>
          )}

          {phase === 'shootout' && shootoutSetup && modoCampo && (
            <TelaDeitada key="shootout-deitado" rotulo={L('Disputa de pênaltis', 'Penalty shootout')}>
              <div className="mx-auto flex min-h-full w-full max-w-[1100px] items-center">
                <PenaltyShootout
                  setup={shootoutSetup}
                  seed={`${plan.seed}|so`}
                  homeName={homeName ?? plan.home_short}
                  awayName={awayName ?? plan.away_short}
                  onDone={(res) => {
                    setShootoutResult(res);
                    setPhase('done');
                    completeMatchRef.current(res);
                  }}
                />
              </div>
            </TelaDeitada>
          )}
          {phase === 'shootout' && shootoutSetup && !modoCampo && (
            <motion.div
              key="shootout"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full"
            >
              <PenaltyShootout
                setup={shootoutSetup}
                seed={`${plan.seed}|so`}
                homeName={homeName ?? plan.home_short}
                awayName={awayName ?? plan.away_short}
                onDone={(res) => {
                  setShootoutResult(res);
                  setPhase('done');
                  completeMatchRef.current(res);
                }}
              />
            </motion.div>
          )}

          {phase === 'done' && doneInfo && (
            <motion.div
              key="done"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full text-left"
            >
              {/* O RESULTADO (DS 2027, PDF pág. 6) — placar em spray, frase na voz,
                  MVP em post-it de ouro, fita com o EXP real. Funde o antigo
                  "Vitória · arco" + card amarelo de MVP numa peça só. #9: assists
                  reais + fallback quando ninguém marcou (0-0): premia o goleiro/
                  destaque por defesas/finalizações (statsRef) pra NUNCA ficar sem craque. */}
              {(() => {
                // No empate, a disputa de pênaltis decide o vencedor.
                const decided = shootoutResult ? shootoutResult.winner : homeScore > awayScore ? 'home' : homeScore < awayScore ? 'away' : null;
                const res = decided === 'home' ? 'win' : decided === 'away' ? 'loss' : 'draw';
                const detail = shootoutResult
                  ? L(`nos pênaltis ${shootoutResult.homeTally}–${shootoutResult.awayTally}`, `on penalties ${shootoutResult.homeTally}–${shootoutResult.awayTally}`)
                  : getArcDescription(plan.narrative_arc); // #14: arco em PT legível
                // (16/12: a projeção do servidor conta os gols do plano ANTES das escolhas — num 1×0 o post-it dizia
                // "3 gols". Ela só vale se bater com o que aconteceu; senão o craque sai da contagem real da partida.)
                const proj0 = plan.mvp_projection;
                const golsReais = proj0 ? statsRef.current[proj0.player_id]?.goals ?? 0 : 0;
                const proj = proj0 && golsReais === proj0.goals ? proj0 : null;
                const fallback = (() => {
                  if (proj) return null;
                  const best = Object.entries(statsRef.current)
                    .filter(([, s]) => s.side === 'home')
                    .map(([id, s]) => ({ id, s, score: s.saves * 2 + s.shots + s.goals * 3 }))
                    .filter((x) => x.score > 0)
                    .sort((a, b) => b.score - a.score)[0];
                  if (!best) return proj0 ? { ...proj0, goals: golsReais } : null;
                  const card = field.find((c) => c.id === best.id);
                  if (!card) return proj0 ? { ...proj0, goals: golsReais } : null;
                  return { name: card.name, goals: best.s.goals, assists: 0, rating: matchRating(card.ovr, best.s) };
                })();
                const mvp = proj ?? fallback;
                return (
                  <ResultadoRua
                    className="-mx-5 mb-5"
                    homeName={homeName ?? plan.home_short}
                    awayName={awayName ?? plan.away_short}
                    homeScore={homeScore}
                    awayScore={awayScore}
                    resultado={res}
                    rotuloDir={L('Partida rápida', 'Quick match')}
                    detalhe={detail}
                    mvp={mvp ? { name: shortName(mvp.name), goals: mvp.goals, assists: mvp.assists, rating: mvp.rating } : null}
                    exp={resultadoExp ?? null}
                  />
                );
              })()}

              {/* Estatísticas do jogo */}
              <p className="mb-2 font-prova text-[12px] font-bold uppercase tracking-[0.22em] text-mudo">— {L('Números do jogo', 'Match numbers')}</p>
              <div className="mb-5 grid grid-cols-3 gap-px bg-linha text-center">
                {[
                  { l: L('Posse', 'Possession'), h: `${doneInfo.stats.possessionHome}%`, a: `${100 - doneInfo.stats.possessionHome}%` },
                  { l: L('Finalizações', 'Shots'), h: doneInfo.stats.homeShots, a: doneInfo.stats.awayShots },
                  { l: L('Defesas', 'Saves'), h: doneInfo.stats.homeSaves, a: doneInfo.stats.awaySaves },
                ].map((s) => (
                  <div key={s.l} className="bg-concreto px-1 py-3">
                    <p className="font-spray font-black text-[30px] leading-none tabular-nums text-rua">{s.h}</p>
                    <p className="my-1.5 font-prova text-[9.5px] font-bold uppercase tracking-[0.12em] text-mudo">{s.l}</p>
                    <p className="font-spray font-black text-[24px] leading-none tabular-nums text-suave">{s.a}</p>
                  </div>
                ))}
              </div>

              {/* Leitura de Jogo — o placar da inteligência do manager */}
              <div className="bg-concreto px-4 py-4">
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <p className="font-prova text-[12px] font-bold uppercase tracking-[0.22em] text-mudo">— {L('Leitura de jogo', 'Game reading')}</p>
                  <p className="shrink-0 font-spray font-black text-[30px] leading-none tabular-nums text-rua">
                    {doneInfo.reading.good}<span className="text-[0.6em] text-mudo">/{doneInfo.reading.total}</span>
                  </p>
                </div>
                {narration?.reading && (
                  <p className="mb-3 font-voz text-[22px] leading-[1.08] text-papel">
                    {narration.reading}
                  </p>
                )}
                {doneInfo.verdicts.length === 0 ? (
                  <p className="text-[13px] text-mudo">
                    {L('Você não decidiu nada — o Analista falou sozinho.', 'You decided nothing — the Analyst talked to himself.')}
                  </p>
                ) : (
                  <ul className="flex flex-col">
                    {doneInfo.verdicts.map((v) => (
                      <li key={v.beatId} className="flex items-start gap-2.5 border-b border-linha py-2.5 text-[13px] leading-snug last:border-b-0">
                        <span className={`shrink-0 font-impact text-[16px] leading-none ${v.kind === 'hit' ? 'text-alta' : v.kind === 'neutral' ? 'text-mudo' : 'text-baixa'}`}>
                          {v.kind === 'hit' ? '✓' : v.kind === 'neutral' ? '•' : '✗'}
                        </span>
                        <span className="text-suave">
                          <span className="font-prova text-[11px] font-bold uppercase text-mudo">{v.minute}&prime; {v.choiceLabel} — </span>
                          {richText(v.text, '13px')}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {doneInfo.skipped > 0 && (
                  <p className="mt-3 font-prova text-[11px] text-mudo">
                    {emIngles()
                      ? `You let ${doneInfo.skipped} decision${doneInfo.skipped === 1 ? '' : 's'} slip — the Analyst called and nobody answered.`
                      : <>Você deixou passar {doneInfo.skipped} {doneInfo.skipped === 1 ? 'decisão' : 'decisões'} — o Analista chamou e ninguém respondeu.</>}
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* NARRAÇÃO — linha atual em destaque cinematográfico + histórico legível. */}
      {feed.length > 0 && phase !== 'done' && (() => {
        // Narração AO VIVO: só o lance atual. O feed não arquiva o que já passou —
        // é um ticker, não um log (pedido do produto: layout menos carregado).
        const latest = feed[feed.length - 1]!;
        const portrait = portraitOf?.(latest.actorId, latest.side) ?? null;
        return (
          <div className="px-4 pb-3">
            <div className="flex items-start gap-3 border-l-[3px] border-rua py-1 pl-3">
              {portrait ? (
                <img src={portrait} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover object-top" />
              ) : (
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-concreto font-spray font-black text-[17px] text-rua" aria-hidden>{latest.minute}</span>
              )}
              <div className="min-w-0 flex-1">
                <p className="mb-1 font-prova text-[10.5px] font-bold uppercase tracking-[0.2em] text-mudo">
                  {latest.minute}&prime; · {L('Narração', 'Commentary')}
                </p>
                <p className={`text-[14px] leading-snug ${FEED_STYLE[latest.kind]}`}>
                  {richText(latest.text, '15px')}
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* CONTROLES — Formação (só o número) | Legacy. Entre a narração e os jogadores.
          Legacy ganha um contorno volt chapado quando há buff disponível pra usar. */}
      {phase !== 'done' && (() => {
        const noLegend = liveBoosters.length === 0;
        const allUsed = !noLegend && availableBoosters.length === 0;
        const canPick = !legacyActive && availableBoosters.length > 0;
        return (
          <div className="px-3 pt-1 pb-2">

            <div className="grid grid-cols-2 gap-2">
              {/* Formação — só o número, cicla ao toque */}
              <button
                type="button"
                onClick={cycleFormation}
                aria-label={L(`Formação ${formation} — tocar pra trocar`, `Formation ${formation} — tap to change`)}
                className="flex min-h-[48px] items-center justify-center gap-2 border-2 border-linha transition-colors hover:border-papel active:translate-y-px"
              >
                <span className="font-prova text-[10px] font-bold uppercase tracking-[0.14em] text-mudo">{L('Formação', 'Formation')}</span>
                <span className="font-impact text-[18px] leading-none tabular-nums text-papel">{formation}</span>
              </button>

              {/* Legacy — mostra a CONTAGEM de buffs; toque abre a lista pra escolher */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => { if (canPick) setLegacyPickerOpen((v) => !v); }}
                  disabled={!canPick}
                className={`relative flex min-h-[48px] w-full items-center justify-center gap-1.5 truncate px-2 font-impact text-[16px] uppercase leading-none transition-colors disabled:cursor-default ${
                    legacyActive
                      ? 'bg-ouro-27 text-asfalto-27'
                      : canPick
                      ? 'border-[3px] border-ouro-27 bg-asfalto-27 text-ouro-27 active:translate-y-px'
                      : 'border-2 border-dashed border-fio text-fio'
                  }`}
                >
                  {legacyActive ? L('★ Legacy ativo', '★ Legacy active') : allUsed ? L('★ Legacy usado', '★ Legacy used') : noLegend ? L('★ Sem lenda', '★ No legend') : `★ Legacy (${availableBoosters.length})`}
                </button>
              </div>
            </div>

            {/* Lista de buffs disponíveis — escolha contextual (defesa sob pressão, ataque pra pressionar) */}
            {legacyPickerOpen && canPick && (
              <div className="mt-2 flex flex-col gap-2">
                <p className="px-0.5 font-prova text-[10.5px] font-bold uppercase tracking-[0.12em] text-mudo">
                  {L('Ativar buff — defesa sob pressão · ataque pra pressionar', 'Activate buff — defence under pressure · attack to push')}
                </p>
                {availableBoosters.map((b) => {
                  const def = b.label === 'DEFESA';
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => activateLegacy(b)}
                      className="flex min-h-[50px] w-full min-w-0 items-center justify-between gap-2 border-l-[3px] border-ouro-27 bg-concreto px-3 py-2 text-left transition-colors hover:bg-linha active:translate-y-px"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="text-[14px] text-ouro-27" aria-hidden>★</span>
                        <span className="truncate font-voz text-[20px] leading-none text-papel">{b.name}</span>
                      </span>
                      <span className={`shrink-0 px-2 py-0.5 font-prova text-[10.5px] font-bold uppercase tracking-[0.08em] ${def ? 'border-2 border-papel text-papel' : 'bg-ouro-27 text-asfalto-27'}`}>
                        +{b.pct}% {legacyLabel(b.label)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* MEU ELENCO EM CAMPO — só o nosso time (o adversário não interessa ver).
          Toca num dos teus pra trocar a qualquer momento. */}
      {homeFive.length >= 5 && phase !== 'done' && (
        <div className="flex flex-col gap-1.5 border-t border-linha px-3 pb-4 pt-3">
          <div className="mb-1 flex min-w-0 items-center gap-2">
            {homeCrestUrl && <img src={homeCrestUrl} alt="" className="h-4 w-4 object-contain" referrerPolicy="no-referrer" />}
            <span className="truncate font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-mudo">
              — {homeName ?? plan.home_short} · {L('em campo', 'on the pitch')}
            </span>
            {/* Teto de substituições — toque num jogador pra trocar. */}
            <span
              className={`ml-auto flex shrink-0 items-center gap-1 font-prova text-[11px] font-bold tabular-nums ${subsUsed >= MAX_SUBS ? 'text-atencao' : 'text-mudo'}`}
              title={L('Substituições usadas (intervalo + jogo)', 'Substitutions used (half-time + match)')}
            >
              <ArrowRightLeft className="w-3 h-3" strokeWidth={2.5} aria-hidden />
              {subsUsed}/{MAX_SUBS}
            </span>
          </div>
          {homeFive.map((p) => (
            <RosterRow
              key={p.id}
              card={p}
              isTop={p.id === homeTopId}
              rating={matchRating(p.ovr, statsRef.current[p.id], ratingCtx(p, 'home'))}
              subbable={canSubNow}
              onSub={() => openSub(p.id)}
            />
          ))}
        </div>
      )}

      {/* Comemoração de gol — overlay cinematográfico, pausa o jogo */}
      <QuickGoalCelebration
        triggerKey={celebration?.key ?? null}
        scorerName={shortName(celebration?.name)}
        scorerPortrait={celebration?.portrait ?? null}
        narrative={celebration?.narrative}
        onDismiss={golEsperaCampo ? () => { /* o campo manda seguir */ } : dismissCelebration}
      />
    </div>
  );
}
