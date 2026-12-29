import type { ClubStructureId } from './types';

/**
 * EXP costs for levels 1→2 and 2→3.
 * Levels 3→4 and 4→5 are BRO-only (see broDefaults.ts).
 * Tudo até o nível 3 = 1,2 milhão (29/12, docs/RESPEITO.md): cada obra é uma escolha.
 */
export const EXP_UPGRADE_COSTS: Record<ClubStructureId, { level1to2: number; level2to3: number }> = {
  stadium:         { level1to2: 80_000, level2to3: 250_000 },
  training_center: { level1to2: 65_000, level2to3: 200_000 },
  youth_academy:   { level1to2: 60_000, level2to3: 175_000 },
  medical_dept:    { level1to2: 50_000, level2to3: 155_000 },
  megastore:       { level1to2: 40_000, level2to3: 125_000 },
};

export function getExpCost(id: ClubStructureId, currentLevel: number): number | null {
  const row = EXP_UPGRADE_COSTS[id];
  if (currentLevel === 1) return row.level1to2;
  if (currentLevel === 2) return row.level2to3;
  return null;
}
