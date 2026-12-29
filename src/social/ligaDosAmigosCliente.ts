import { olefootApiBase } from '@/gamespirit/admin/runtimeTruth';
import { getSupabase } from '@/supabase/client';
import { CABECALHO_IDIOMA } from '@/i18n/cabecalho';

export interface LinhaDosAmigos { posicao: number; voce: boolean; clube: { nome: string; sigla: string } | null; pontos: number; divisao: string; nivel: number; jogos: number; v: number; sequencia: number }
export interface CampeaoDaEscada { escada: number; quando: string; voce: boolean; clube: { nome: string; sigla: string } | null }
export interface LigaDosAmigos { escada: number; tabela: LinhaDosAmigos[]; campeoes: CampeaoDaEscada[] }

/** GET /api/liga-dos-amigos. Nunca lança. */
export async function lerLigaDosAmigos(): Promise<LigaDosAmigos | 'sem_sessao' | 'indisponivel'> {
  try {
    const sb = getSupabase();
    const t = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
    if (!t) return 'sem_sessao';
    const r = await fetch(`${olefootApiBase()}/api/liga-dos-amigos`, { headers: { Authorization: `Bearer ${t}`, ...CABECALHO_IDIOMA } });
    const corpo = (await r.json().catch(() => null)) as (LigaDosAmigos & { ok?: boolean }) | null;
    return r.ok && corpo?.ok && Array.isArray(corpo.tabela) ? corpo : 'indisponivel';
  } catch {
    return 'indisponivel';
  }
}
