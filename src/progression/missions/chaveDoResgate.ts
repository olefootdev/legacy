import type { MissionDef } from '../types';
import { getDailyResetKey, getWeeklyResetKey } from './resetKeys';

/**
 * Chave única de um resgate de missão (Fase 0): o reducer só paga uma vez por chave.
 * Diárias valem por dia, semanais por semana; as demais valem para sempre.
 */
export function chaveDoResgate(def: Pick<MissionDef, 'id' | 'kind'>, agora = new Date()): string {
  if (def.kind === 'daily') return `${def.id}@${getDailyResetKey(agora)}`;
  if (def.kind === 'weekly') return `${def.id}@${getWeeklyResetKey(agora)}`;
  return def.id;
}

/** Guarda as chaves para sempre (sem @) e só as 120 mais novas de diárias/semanais. */
export function comResgate(lista: string[] | undefined, chave: string): string[] {
  const base = (lista ?? []).filter((c) => c !== chave);
  const permanentes = base.filter((c) => !c.includes('@'));
  const periodicas = base.filter((c) => c.includes('@')).slice(-119);
  return [...permanentes, ...periodicas, chave];
}
