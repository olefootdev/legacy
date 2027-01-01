/** As cartas numeradas do jogador e o "levar para a carteira" (docs/CARTAS-NA-SOLANA.md). */
import { getSupabase } from '@/supabase/client';
import { L } from '@/i18n/L';

const API_BASE =
  (import.meta.env.VITE_OLEFOOT_API_URL as string) || (import.meta.env.VITE_API_URL as string) || 'http://localhost:4000';

export interface CartaNumerada {
  carta: string; nome: string; numero: number; total: number | null; retrato: string | null;
  situacao: 'no_jogo' | 'emitindo' | 'na_carteira'; rede: string | null; endereco: string | null;
}

async function pedir(caminho: string, init: RequestInit = {}): Promise<Record<string, unknown> | null> {
  const token = (await getSupabase()?.auth.getSession())?.data.session?.access_token;
  if (!token) return null;
  try {
    const r = await fetch(`${API_BASE}${caminho}`, {
      ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    });
    return (await r.json()) as Record<string, unknown>;
  } catch { return null; }
}

export async function minhasCartasNumeradas(): Promise<{ ligado: boolean; cartas: CartaNumerada[] }> {
  const j = await pedir('/api/cartas/minhas');
  return j?.ok ? { ligado: !!j.ligado, cartas: (j.cartas as CartaNumerada[]) ?? [] } : { ligado: false, cartas: [] };
}

export async function levarParaCarteira(carta: string): Promise<{ ok: true } | { ok: false; erro: string; semCarteira: boolean }> {
  const j = await pedir('/api/cartas/levar', { method: 'POST', body: JSON.stringify({ carta }) });
  if (j?.ok) return { ok: true };
  const semCarteira = j?.motivo === 'sem_carteira';
  return {
    ok: false, semCarteira,
    erro: semCarteira
      ? L('Conecte sua carteira Solana aqui embaixo e toque de novo.', 'Connect your Solana wallet below and tap again.')
      : L(typeof j?.error === 'string' ? j.error : 'Sem conexão. Tente de novo.', "Couldn't do it now. Your card is safe: try again in a minute."),
  };
}

export const linkNaSolana = (c: CartaNumerada): string =>
  `https://explorer.solana.com/address/${c.endereco}${c.rede === 'devnet' ? '?cluster=devnet' : ''}`;
