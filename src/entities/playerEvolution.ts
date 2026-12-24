import type { PlayerAttributes, PlayerEntity } from './types';
import { overallFromAttributes } from './player';
import { withSpecialistDefaults } from './specialistAttrs';
import { MANAGER_PROSPECT_EVOLVED_MAX_OVR, scaleAttrsToMaxOvr } from './managerProspect';
import { evolvePositionKnowledgePostMatch } from '@/gamespirit/legacy/positionKnowledgeTypes';
import type { PositionActionKey, KnowledgeZoneKey } from '@/gamespirit/legacy/positionKnowledgeTypes';
import { recomputeMarketValue } from '@/economy/marketValue';
import { lendaPorId } from '@/criarJogador/lendas';

/** Pilar 3 (evolução pós-jogo / tectos): mapa de rastreio em `@/lib/veracityPillarsMap`. */

/** Jogadores Admin / campeões: crescimento máximo de OVR acima do valor na criação (mint). */
export const ADMIN_OVR_GROWTH_MAX = 15;

const ATTR_KEYS = [
  'passe',
  'marcacao',
  'velocidade',
  'drible',
  'finalizacao',
  'fisico',
  'tatico',
  'mentalidade',
  'confianca',
  'fairPlay',
] as const satisfies readonly (keyof PlayerAttributes)[];

function clampEvolutionAttr(n: number): number {
  return Math.min(99, Math.max(35, Math.round(n)));
}

export type MatchOutcomeLetter = 'win' | 'draw' | 'loss';

export type HomePlayerStatRow = {
  passesOk: number;
  passesAttempt: number;
  tackles: number;
  km: number;
  rating: number;
};

/** Tecto de OVR após treinos / jogos / evolução. */
export function getEvolvedOverallCap(player: PlayerEntity): number {
  if (player.managerCreated) return MANAGER_PROSPECT_EVOLVED_MAX_OVR;
  const mint = player.mintOverall;
  if (mint != null && Number.isFinite(mint)) {
    return Math.min(99, Math.round(mint) + ADMIN_OVR_GROWTH_MAX);
  }
  return 99;
}

function clampEvolutionRate(n: number): number {
  return Math.min(3, Math.max(0.25, n));
}

/** Garante `mintOverall` e `evolutionRate` coerentes (save legado / migração). */
export function ensureMintOverall(player: PlayerEntity): PlayerEntity {
  // Backfill dos atributos especialistas: TODO jogador hidratado (save legado do
  // localStorage) passa por aqui, então é o ponto único que garante cabeceio/
  // bolaParada/penalti preenchidos em quem foi salvo antes deles existirem.
  const attrs = withSpecialistDefaults(player.attrs as unknown as Record<string, number>, player.pos);
  const ovr = overallFromAttributes(attrs, player.pos);
  const mint =
    player.mintOverall != null && Number.isFinite(player.mintOverall)
      ? Math.round(player.mintOverall)
      : ovr;
  const rate =
    player.evolutionRate != null && Number.isFinite(player.evolutionRate)
      ? clampEvolutionRate(player.evolutionRate)
      : 1;
  return { ...player, attrs, mintOverall: mint, evolutionRate: rate };
}

/** Reduz atributos se OVR atual exceder o tecto de evolução. */
export function clampPlayerToEvolutionCap(player: PlayerEntity): PlayerEntity {
  const p = ensureMintOverall(player);
  const cap = getEvolvedOverallCap(p);
  const ovr = overallFromAttributes(p.attrs, p.pos);
  if (ovr <= cap) return p;
  return { ...p, attrs: scaleAttrsToMaxOvr(p.attrs, cap, p.pos) };
}

/**
 * Sobe/desce atributos conforme o swing da partida.
 *
 * SEM estilo: nivela — sobe os atributos mais baixos (comportamento histórico).
 * COM `styleWeights`: o ganho respeita a IDENTIDADE do time — prioriza atributos
 * alinhados ao estilo que ainda têm margem (score = peso do estilo − nível atual),
 * então um time de pressão evolui físico/marcação, um de posse evolui passe/tático.
 * A queda (swing negativo) segue tirando do atributo mais alto (perder é perder
 * forma no que tu tem de melhor), independente do estilo.
 */
function bumpAttrsBySwing(
  attrs: PlayerAttributes,
  swing: number,
  styleWeights?: Partial<Record<keyof PlayerAttributes, number>>,
  /** Perfil lendário (Create Your Player): o ganho vai pro atributo mais longe do pico do craque, no formato dele. */
  alvo?: PlayerAttributes,
): PlayerAttributes {
  if (swing === 0) return { ...attrs };
  const out = { ...attrs };
  const keys = [...ATTR_KEYS];
  const steps = Math.abs(swing);
  const up = swing > 0;
  const hasStyle = !!styleWeights && ATTR_KEYS.some((k) => (styleWeights[k] ?? 0) > 0);
  for (let i = 0; i < steps; i++) {
    if (up) {
      let k: keyof PlayerAttributes;
      if (alvo) {
        // Rumo ao pico do craque: sobe quem está mais longe dele em proporção (pico/atual). Passado o pico, cada
        // atributo vai no máximo 8 além do dele — o forte chega a 99, o fraco não vira forte (atacante não vira zagueiro).
        const livres = keys.filter((c) => out[c] < Math.min(99, alvo[c] + 8));
        if (!livres.length) break;
        k = livres.reduce((best, cur) => (alvo[cur] / out[cur] > alvo[best] / out[best] ? cur : best), livres[0]!);
      } else if (hasStyle) {
        // Maior (peso de estilo − nível normalizado): on-style e com margem primeiro.
        k = keys.reduce((best, cur) => {
          const sc = (attrs2score(styleWeights![cur] ?? 0)) - out[cur] / 99;
          const bestSc = (attrs2score(styleWeights![best] ?? 0)) - out[best] / 99;
          return sc > bestSc ? cur : best;
        }, keys[0]!);
      } else {
        keys.sort((a, b) => out[a] - out[b]);
        k = keys[0]!;
      }
      out[k] = clampEvolutionAttr(out[k] + 1);
    } else {
      keys.sort((a, b) => out[b] - out[a]);
      const k = keys[0]!;
      out[k] = clampEvolutionAttr(out[k] - 1);
    }
  }
  return out;
}

/** Realça a diferença entre pesos de estilo (peso alto puxa bem mais que a média). */
function attrs2score(weight: number): number {
  return weight * 3;
}

/**
 * Ajusta atributos e EXP de evolução com base na linha de estatísticas da partida (casa).
 * `evolutionRate` amplifica ganhos/perdas de swing e de XP.
 * `legacyModeWasActive`: se true, dobra o delta de evolução do positionKnowledge —
 * a lenda "ensinou mais" nesta partida.
 */
export function applyMatchPerformanceEvolution(
  player: PlayerEntity,
  stat: HomePlayerStatRow | undefined,
  outcome: MatchOutcomeLetter,
  legacyModeWasActive = false,
  styleWeights?: Partial<Record<keyof PlayerAttributes, number>>,
): PlayerEntity {
  const rate =
    player.evolutionRate != null && Number.isFinite(player.evolutionRate)
      ? clampEvolutionRate(player.evolutionRate)
      : 1;
  let swing = 0;
  if (stat) {
    const rating = stat.rating ?? 6.5;
    swing += Math.round((rating - 6.5) * rate * 2);
    const attempt = stat.passesAttempt ?? 0;
    if (attempt > 4) {
      const acc = stat.passesOk / attempt;
      if (acc >= 0.78) swing += 1;
      if (acc <= 0.45) swing -= 1;
    }
    if ((stat.tackles ?? 0) >= 5) swing += 1;
    if ((stat.km ?? 0) >= 10) swing += 1;
  }
  if (outcome === 'win') swing += 1;
  if (outcome === 'loss') swing -= 1;
  swing = Math.max(-5, Math.min(6, swing));
  const xpGain = Math.max(0, Math.round((4 + Math.max(0, swing)) * rate));

  // Evolui positionKnowledge pós-partida de forma determinística (zero tokens)
  let updatedKnowledge = player.positionKnowledge;
  if (updatedKnowledge && updatedKnowledge.sessionsCompleted > 0 && stat) {
    // Inferir a ação dominante pelo perfil de stats do jogador nesta partida
    const zone = playerDominantZoneFromStat(player.pos, stat);
    const action = playerDominantActionFromStat(stat, swing);
    if (zone && action) {
      updatedKnowledge = evolvePositionKnowledgePostMatch(updatedKnowledge, outcome, action, zone);
      // Legacy Mode ativo: aplica uma segunda evolução com peso reduzido (sessão extra)
      if (legacyModeWasActive) {
        updatedKnowledge = evolvePositionKnowledgePostMatch(updatedKnowledge, outcome, action, zone);
      }
    }
  }

  const lenda = lendaPorId(player.criadoPorFoto?.lenda?.id);
  const nextAttrs = bumpAttrsBySwing(player.attrs, swing, styleWeights, lenda?.pico);
  const playerAfterAttrs: PlayerEntity = {
    ...player,
    attrs: nextAttrs,
    evolutionXp: Math.max(0, (player.evolutionXp ?? 0) + xpGain),
    ...(updatedKnowledge ? { positionKnowledge: updatedKnowledge } : {}),
  };

  // Preço dinâmico: recalcula marketValueBroCents pós-jogo.
  // Mantém `marketValueExp` (catálogo Genesis) intacto. Apenas BRO responde
  // a performance/forma/idade/raridade — mata o "mock" de preço estático.
  const recentRating = stat?.rating ?? 6.5;
  const nextMarketValue = recomputeMarketValue(playerAfterAttrs, {
    recentRatings: [recentRating],
    outForMatches: player.outForMatches ?? 0,
  });

  return {
    ...playerAfterAttrs,
    marketValueBroCents: nextMarketValue,
  };
}

/** Deriva zona dominante a partir da posição do jogador (sem tokens). */
function playerDominantZoneFromStat(pos: string, _stat: HomePlayerStatRow): KnowledgeZoneKey | undefined {
  const p = pos.toUpperCase();
  if (p === 'GOL' || p === 'ZAG' || p === 'LE' || p === 'LD') return 'def';
  if (p === 'VOL' || p === 'MC' || p === 'MEI') return 'mid';
  if (p === 'PE' || p === 'PD' || p === 'ATA') return 'att';
  return 'mid';
}

/** Deriva ação dominante a partir das estatísticas (sem tokens). */
function playerDominantActionFromStat(stat: HomePlayerStatRow, swing: number): PositionActionKey | undefined {
  if (!stat) return undefined;
  // Rating alto + tackles = press
  if (stat.tackles >= 4 && stat.rating >= 7.0) return 'press';
  // Alta taxa de passe = recycle/progress
  if (stat.passesAttempt > 8) {
    const acc = stat.passesOk / stat.passesAttempt;
    return acc >= 0.75 ? 'progress' : 'recycle';
  }
  // Swing positivo em vitória = shot (atacante/meia)
  if (swing >= 2 && stat.rating >= 7.5) return 'shot';
  // Default: progress
  return 'progress';
}
