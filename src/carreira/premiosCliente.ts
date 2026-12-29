/**
 * PRÊMIOS DO MANAGER — o celular lendo GET /api/premios-do-manager (Fase 1).
 * Manager do Mês por divisão e Best Manager of the Year: corrida ao vivo e vencedores.
 * Nunca lança: sem sessão ou com o motor antigo, devolve o motivo.
 */
import { useEffect, useState } from 'react';
import { olefootApiBase } from '@/gamespirit/admin/runtimeTruth';
import { getSupabase } from '@/supabase/client';
import { CABECALHO_IDIOMA } from '@/i18n/cabecalho';

export interface ClubeDoPremio { nome: string; sigla: string }
export interface LinhaPublica { posicao?: number; clube: ClubeDoPremio | null; pontos: number; lendas: number; total: number; voce: boolean }
export interface VencedorDaDivisao { divisao: string; nome: string; premio: number; vencedor: LinhaPublica }
export interface PremiosDoManager {
  regra: { bonusPorLenda: number; pontosPorDiaNoMaximo: number; premioBestManager: number };
  ano: { periodo: string; corrida: LinhaPublica[]; minha: LinhaPublica | null };
  anoPassado: { periodo: string; vencedor: LinhaPublica | null } | null;
  mes: { periodo: string; porDivisao: VencedorDaDivisao[]; minha: LinhaPublica | null };
  mesPassado: { periodo: string; porDivisao: VencedorDaDivisao[] };
  pagosAgora: { motivo: string; exp: number; rotulo: string }[];
  meusPremios: { motivo: string; exp: number; quando: string }[];
}

export type LeituraDosPremios = PremiosDoManager | 'sem_sessao' | 'indisponivel' | null;

export async function lerPremios(): Promise<Exclude<LeituraDosPremios, null>> {
  try {
    const sb = getSupabase();
    const t = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
    if (!t) return 'sem_sessao';
    const r = await fetch(`${olefootApiBase()}/api/premios-do-manager`, { headers: { Authorization: `Bearer ${t}`, ...CABECALHO_IDIOMA } });
    const corpo = (await r.json().catch(() => null)) as (PremiosDoManager & { ok?: boolean }) | null;
    if (!r.ok || !corpo?.ok || !corpo.ano || !corpo.mes) return 'indisponivel';
    if (corpo.pagosAgora?.length) void import('@/wallet/applyPendingCredits').then((m) => m.applyPendingCredits());
    return corpo;
  } catch {
    return 'indisponivel';
  }
}

let cache: { em: number; v: Exclude<LeituraDosPremios, null> } | null = null;

export function usePremiosDoManager(): LeituraDosPremios {
  const [v, setV] = useState<LeituraDosPremios>(cache?.v ?? null);
  useEffect(() => {
    let vivo = true;
    if (cache && Date.now() - cache.em < 60_000) return;
    void lerPremios().then((x) => { cache = { em: Date.now(), v: x }; if (vivo) setV(x); });
    return () => { vivo = false; };
  }, []);
  return v;
}

/** Os títulos que viram troféu: "Manager do Mês 2026-12", "Best Manager of the Year 2026". */
export function titulosDosPremios(meus: PremiosDoManager['meusPremios']): { tipo: 'mes' | 'ano'; periodo: string }[] {
  return meus.map((p) => {
    const ano = p.motivo.match(/best_manager:(\d{4})$/);
    if (ano) return { tipo: 'ano' as const, periodo: ano[1]! };
    const mes = p.motivo.match(/manager_do_mes:(\d{4}-\d{2})$/);
    return mes ? { tipo: 'mes' as const, periodo: mes[1]! } : null;
  }).filter((x): x is { tipo: 'mes' | 'ano'; periodo: string } => !!x);
}
