/**
 * Quais cartas são de edição numerada. Elas não saem de graça no pacote de boas-vindas nem se revendem:
 * o dono do número é quem comprou (docs/CARTAS-NA-SOLANA.md). Lido do banco, guardado por um minuto.
 */
import { getSupabaseAdmin } from '../supabaseAdmin.js';

let ids = new Set<string>(), lidoEm = 0;
export async function lerNumeradas(): Promise<void> {
  if (Date.now() - lidoEm < 60_000) return;
  const { data, error } = (await getSupabaseAdmin()?.from('legacy_players').select('id').eq('edicao_fechada', true)) ?? { data: null, error: null };
  if (error || !data) return; // sem resposta: fica o que já se sabia
  ids = new Set(data.map((l) => String(l.id))); lidoEm = Date.now();
}
/** O Lugano também pelo nome: foi a primeira, e vale mesmo com o banco fora do ar. */
export const ehNumerada = (id: unknown): boolean => typeof id === 'string' && (ids.has(id) || id.startsWith('legacy-lugano-'));
