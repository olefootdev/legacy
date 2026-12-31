/**
 * ABERTURA DE 2027 — o jogo fica fechado até 3 de janeiro, 10:10 de Brasília.
 *
 * Antes da hora só entram as contas liberadas no banco (`lancamento.liberados`,
 * supabase/manual-patches/20261231_fechar_ate_3_de_janeiro.sql). A lista nunca
 * fica aqui: o repositório é público. Na hora marcada tudo abre sozinho.
 * Quem segura de verdade é o banco e o servidor; esta tela é o rosto disso.
 */
import { getSupabase } from '@/supabase/client';

export const ABRE_EM_MS = Date.parse('2027-01-03T10:10:00-03:00');

export const jaAbriu = (agora: number): boolean => agora >= ABRE_EM_MS;

/** Quanto falta, em pedaços. Nunca negativo. */
export function quantoFalta(agora: number): { dias: number; horas: number; minutos: number; segundos: number } {
  const s = Math.max(0, Math.ceil((ABRE_EM_MS - agora) / 1000));
  return { dias: Math.floor(s / 86400), horas: Math.floor((s % 86400) / 3600), minutos: Math.floor((s % 3600) / 60), segundos: s % 60 };
}

/** Rotas que funcionam com o jogo fechado: trocar a senha pelo link do e-mail. */
export const abertaSempre = (caminho: string): boolean => caminho === '/reset-password';

export type Acesso = 'liberado' | 'sem_sessao' | 'so_na_abertura' | 'sem_resposta';

/** Pergunta ao banco se esta conta já pode entrar. Sem resposta, fica fechado. */
export async function conferirAcesso(): Promise<Acesso> {
  const sb = getSupabase();
  if (!sb) return 'sem_resposta';
  try {
    const { data: s } = await sb.auth.getSession();
    if (!s.session) return 'sem_sessao';
    const { data, error } = await sb.rpc('acesso_do_lancamento');
    if (error) return 'sem_resposta';
    return (data as { liberado?: boolean } | null)?.liberado === true ? 'liberado' : 'so_na_abertura';
  } catch {
    return 'sem_resposta';
  }
}
