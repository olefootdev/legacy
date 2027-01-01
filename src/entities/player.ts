import { ovrWeightsForPos } from './ovrWeights';
import { withSpecialistDefaults } from './specialistAttrs';
import type {
  PlayerArchetype,
  PlayerAttributes,
  PlayerBehavior,
  PlayerEntity,
  PlayerCreatorType,
  PlayerRarity,
  PlayerStrongFoot,
  TacticalZone,
} from './types';
import { countryCodeToFlagEmoji } from '@/lib/flagEmoji';
import { seedPositionKnowledgeFromLegend } from '@/gamespirit/legacy/positionKnowledgeInit';

function clamp(n: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, n));
}

/**
 * Gera um ID único para um jogador
 */
export function generatePlayerId(): string {
  return `player_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/** Pilar 2 (impacto agregado no XI / cartões): mapa em `@/lib/veracityPillarsMap`. */
const LEGACY_PHASE_SUFFIXES = ['revelacao', 'consolidacao', 'expansao', 'apice'];

/**
 * Chave de "MESMA PESSOA" — igual entre variações do mesmo jogador, pra impedir
 * escalar dois ao mesmo tempo (pode TER duas, mas só uma titular).
 *  - Legacy (legacy-<slug>-<fase>) e Edição Fundação (fundacao-<slug>-<fase>):
 *    a pessoa é o slug (fases têm nomes diferentes).
 *  - Genesis (genesis-...): as raridades compartilham o NOME (ids GEN-xxx diferem).
 *  - Resto (criados pelo manager, etc.): cada id é único.
 */
export function samePersonKey(p: { id: string; name?: string }): string {
  // Edição Fundação (fundacao-<slug>-<fase>) é a mesma pessoa da legacy-<slug>-<fase>.
  const id = p.id.startsWith('fundacao-') ? `legacy-${p.id.slice('fundacao-'.length)}` : p.id;
  if (id.startsWith('legacy-')) {
    let base = id;
    for (const ph of LEGACY_PHASE_SUFFIXES) {
      if (base.endsWith(`-${ph}`)) {
        base = base.slice(0, -(ph.length + 1));
        break;
      }
    }
    return `legacy:${base}`;
  }
  if (id.startsWith('genesis-')) {
    return `genesis:${(p.name ?? '').trim().toLowerCase()}`;
  }
  return `id:${id}`;
}

/**
 * OVR ponderado POR POSIÇÃO (ver src/entities/ovrWeights.ts).
 *
 * `pos` é opcional só por compatibilidade: sem ela o cálculo cai no perfil
 * neutro, que é idêntico ao peso único antigo. SEMPRE passe a posição quando
 * tiver — senão um volante excelente continua penalizado por não fazer gol.
 */
export function overallFromAttributes(a: PlayerAttributes, pos?: string | null): number {
  const w = ovrWeightsForPos(pos);
  const total =
    a.passe * w.passe +
    a.marcacao * w.marcacao +
    a.velocidade * w.velocidade +
    a.drible * w.drible +
    a.finalizacao * w.finalizacao +
    a.fisico * w.fisico +
    a.tatico * w.tatico +
    a.mentalidade * w.mentalidade +
    a.confianca * w.confianca +
    a.fairPlay * w.fairPlay;
  return Math.round(clamp(total, 40, 99));
}

export function zoneFromPos(pos: string): TacticalZone {
  const p = pos.toUpperCase();
  if (p === 'GOL') return 'gol';
  if (p === 'ZAG' || p === 'LE' || p === 'LD') return 'defesa';
  if (p === 'VOL' || p === 'MC') return 'meio';
  if (p === 'PE') return 'lateral_esq';
  if (p === 'PD') return 'lateral_dir';
  if (p === 'ATA') return 'ataque';
  return 'meio';
}

/** Converte entidade → props que a UI de cards já espera (PAC/SHO/PAS + estilo visual) */
export function playerToCardView(p: PlayerEntity, highlightOvr?: number) {
  const ovr = overallFromAttributes(p.attrs, p.pos);
  const countryRaw = p.country?.trim() ?? '';
  const countryFlagEmoji = countryRaw
    ? countryCodeToFlagEmoji(countryRaw) || '🌍'
    : '';
  return {
    id: p.id,
    num: p.num,
    name: p.name,
    pos: p.pos,
    ovr,
    style: ovr >= highlightOvr! ? 'neon-yellow' : ovr >= 82 ? 'white' : 'gray-400',
    pac: p.attrs.velocidade,
    sho: p.attrs.finalizacao,
    pas: p.attrs.passe,
    fatigue: Math.round(p.fatigue),
    portraitUrl: p.portraitUrl,
    country: p.country,
    countryFlagEmoji,
    strongFoot: p.strongFoot,
    creatorType: p.creatorType,
    rarity: p.rarity,
    collectionId: p.collectionId,
    cardSupply: p.cardSupply,
    bio: p.bio,
    listedOnMarket: p.listedOnMarket,
    /** Partidas que o jogador ainda fica fora (lesão ou suspensão). 0 = disponível. */
    outForMatches: p.outForMatches ?? 0,
    /** Risco 0-100 de sofrer lesão no próximo tick extenuante. */
    injuryRisk: Math.round(p.injuryRisk ?? 0),
  };
}

export function createPlayer(partial: {
  id: string;
  num: number;
  name: string;
  pos: string;
  zone?: TacticalZone;
  archetype?: PlayerArchetype;
  behavior?: PlayerBehavior;
  attrs?: Partial<PlayerAttributes>;
  fatigue?: number;
  injuryRisk?: number;
  evolutionXp?: number;
  outForMatches?: number;
  portraitUrl?: string;
  portraitTokenUrl?: string;
  portraitFocus?: { x: number; y: number; zoom: number };
  marketValueBroCents?: number;
  marketValueExp?: number;
  country?: string;
  strongFoot?: PlayerStrongFoot;
  creatorType?: PlayerCreatorType;
  rarity?: PlayerRarity;
  collectionId?: string;
  cardSupply?: number;
  bio?: string;
  /** `false` = não listado; `true` = no mercado; omitir = legado sem flag */
  listedOnMarket?: boolean;
  /** Tag de coleção admin-market (ex.: 'welcomepack'). */
  adminMarketTag?: string;
  managerCreated?: boolean;
  age?: number;
  mintOverall?: number;
  evolutionRate?: number;
  contractMatchesRemaining?: number;
  contractMatchesIncluded?: number;
  contractIsLifetime?: boolean;
  contractExpired?: boolean;
  genesisCatalogId?: string;
  /** DNA de posição pré-carregado (Fase 4 — Legado Perpétuo). */
  positionKnowledge?: import('@/gamespirit/legacy/positionKnowledgeTypes').PositionKnowledge;
  isLegacy?: boolean;
  legacyTeamBooster?: Record<string, number>;
  legacyTaughtAttributes?: string[];
}): PlayerEntity {
  const base: PlayerAttributes = withSpecialistDefaults(
    {
      passe: 72,
      marcacao: 70,
      velocidade: 78,
      drible: 70,
      finalizacao: 72,
      fisico: 74,
      tatico: 72,
      mentalidade: 75,
      confianca: 78,
      fairPlay: 80,
      ...partial.attrs,
    },
    partial.pos,
  );
  // Sem tipo informado = profissional. Antes o tipo era sorteado pela soma das
  // letras do nome — um jogador virava "meme" ou "novo talento" por acaso. A
  // identidade de verdade agora é a classe do SMART-PROFILE (servidor).
  const archetype = partial.archetype ?? 'profissional';
  const behavior: PlayerBehavior = partial.behavior ?? 'equilibrado';
  const mintOvr = overallFromAttributes(base, partial.pos);
  const evolutionRate =
    partial.evolutionRate != null && Number.isFinite(partial.evolutionRate)
      ? Math.min(3, Math.max(0.25, partial.evolutionRate))
      : 1;
  const core: PlayerEntity = {
    id: partial.id,
    num: partial.num,
    name: partial.name,
    pos: partial.pos,
    archetype,
    zone: partial.zone ?? zoneFromPos(partial.pos),
    behavior,
    attrs: base,
    fatigue: partial.fatigue ?? 18 + (partial.num % 12),
    injuryRisk: partial.injuryRisk ?? 5,
    evolutionXp: partial.evolutionXp ?? 0,
    outForMatches: partial.outForMatches ?? 0,
    mintOverall: partial.mintOverall != null && Number.isFinite(partial.mintOverall) ? Math.round(partial.mintOverall) : mintOvr,
    evolutionRate,
  };
  return {
    ...core,
    ...(partial.portraitUrl ? { portraitUrl: partial.portraitUrl } : {}),
    ...(partial.portraitTokenUrl ? { portraitTokenUrl: partial.portraitTokenUrl } : {}),
    ...(partial.portraitFocus ? { portraitFocus: partial.portraitFocus } : {}),
    ...(partial.marketValueBroCents != null && partial.marketValueBroCents >= 0
      ? { marketValueBroCents: Math.round(partial.marketValueBroCents) }
      : {}),
    ...(partial.marketValueExp != null && Number.isFinite(partial.marketValueExp) && partial.marketValueExp > 0
      ? { marketValueExp: Math.round(partial.marketValueExp) }
      : {}),
    ...(partial.country?.trim() ? { country: partial.country.trim() } : {}),
    ...(partial.strongFoot ? { strongFoot: partial.strongFoot } : {}),
    ...(partial.creatorType ? { creatorType: partial.creatorType } : {}),
    ...(partial.rarity ? { rarity: partial.rarity } : {}),
    ...(partial.collectionId?.trim() &&
    partial.cardSupply != null &&
    Number.isFinite(partial.cardSupply) &&
    Math.floor(partial.cardSupply) >= 1
      ? {
          collectionId: partial.collectionId.trim(),
          cardSupply: Math.floor(partial.cardSupply),
        }
      : {}),
    ...(partial.bio?.trim() ? { bio: partial.bio.trim() } : {}),
    ...(partial.listedOnMarket !== undefined ? { listedOnMarket: partial.listedOnMarket } : {}),
    ...(partial.adminMarketTag?.trim() ? { adminMarketTag: partial.adminMarketTag.trim() } : {}),
    ...(partial.managerCreated ? { managerCreated: true } : {}),
    ...(partial.age != null && Number.isFinite(partial.age)
      ? { age: Math.max(16, Math.min(40, Math.round(partial.age))) }
      : {}),
    ...(partial.genesisCatalogId?.trim() ? { genesisCatalogId: partial.genesisCatalogId.trim() } : {}),
    positionKnowledge: partial.positionKnowledge ?? seedPositionKnowledgeFromLegend(core),
    ...(partial.isLegacy ? { isLegacy: true as const } : {}),
    ...(partial.legacyTeamBooster && Object.keys(partial.legacyTeamBooster).length > 0
      ? { legacyTeamBooster: partial.legacyTeamBooster }
      : {}),
    ...(partial.legacyTaughtAttributes && partial.legacyTaughtAttributes.length > 0
      ? { legacyTaughtAttributes: partial.legacyTaughtAttributes }
      : {}),
    ...(partial.contractExpired === true ? { contractExpired: true as const } : {}),
    ...(partial.contractIsLifetime === true
      ? { contractIsLifetime: true as const, contractExpired: false }
      : partial.contractMatchesRemaining != null && Number.isFinite(partial.contractMatchesRemaining)
        ? {
            contractMatchesRemaining: Math.max(0, Math.round(partial.contractMatchesRemaining)),
            contractMatchesIncluded:
              partial.contractMatchesIncluded != null && Number.isFinite(partial.contractMatchesIncluded)
                ? Math.max(0, Math.round(partial.contractMatchesIncluded))
                : Math.max(0, Math.round(partial.contractMatchesRemaining)),
          }
        : {}),
  };
}
