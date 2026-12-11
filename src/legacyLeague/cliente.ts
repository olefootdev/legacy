/**
 * LEGACY LEAGUE — o celular falando com a liga (server/src/routes/legacyLeague.ts).
 *
 * A liga só se joga na Partida Viva (modo LEGACY). O servidor abre a partida e
 * sorteia o adversário (o time de outro manager real); no fim, ela só vale com
 * custódia válida + o filme da partida. Tudo aqui nunca lança.
 */
import { olefootApiBase } from '@/gamespirit/admin/runtimeTruth';
import { getSupabase } from '@/supabase/client';
import { CABECALHO_IDIOMA } from '@/i18n/cabecalho';
import { stubDoElenco, type LinhaDeElenco } from '@/match/friendlyMatchmaking';
import type { OpponentStub } from '@/entities/types';

export interface Clube { nome: string; sigla: string }
/** Uma linha da ESCADA (0–1.000; docs/OLEFOOT-ENGAJADO.md). */
export interface LinhaDaTabela {
  posicao: number; voce: boolean; clube: Clube | null;
  pontos: number; divisao: string; nivel: number; diasAtivos: number; sequencia: number;
  jogos: number; v: number; e: number; d: number; gp: number; gc: number; saldo: number;
}
export interface PartidaDaLiga {
  id: string; status: 'aberta' | 'valida' | 'invalida' | 'expirada'; motivo: string | null;
  golsPro: number | null; golsContra: number | null; pontos: number | null; quando: string; adversario: Clube | null;
}
export interface Divisao { id: string; nome: string; min: number }
/** Prêmio em EXP da escada (docs/OLEFOOT-ENGAJADO.md §7). Creditado pelo servidor em wallet_credits. */
export interface PremioDaLiga { chave: string; tipo: 'dia_ativo' | 'dia_cheio' | 'sequencia' | 'subiu' | 'campeao'; exp: number; rotulo: string; quando: string }
export interface ProximoPremio { tipo: PremioDaLiga['tipo']; rotulo: string; exp: number; falta: string }
export interface EstadoDaLiga {
  escada: string;
  regras: { pontuamPorDia: number; limiteDuroPorDia: number; meta: number; perdaPorDiaFora: number; divisoes: Divisao[] };
  hoje: { jogadas: number; validas: number; restamQuePontuam: number; restantesHoje: number; ativo: boolean; perdeSeNaoJogar: number };
  tabela: LinhaDaTabela[];
  minha: LinhaDaTabela & { ranqueado: boolean; diasFora: number; perdidosPorAusencia: number; proximaDivisao: { nome: string; faltam: number } | null };
  /** Número da escada aberta (1, 2, …). Ausente no motor antigo. */
  numero?: number;
  /** O campeão da última escada que fechou (quem chegou primeiro a 1.000). */
  campeao: { escada?: string; numero?: number; clube: Clube | null; quando: string | null; voce: boolean } | null;
  /** Troféus da Lenda: as escadas que você ganhou. */
  titulos?: { escada: string; numero: number; quando: string | null }[];
  partidas: PartidaDaLiga[];
  /** Ausente no motor antigo. */
  premios?: { total: number; ganhos: PremioDaLiga[]; novos: PremioDaLiga[]; proximos: ProximoPremio[] };
}

async function cabecalhos(): Promise<Record<string, string> | null> {
  try {
    const sb = getSupabase();
    const t = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
    return t ? { 'Content-Type': 'application/json', Authorization: `Bearer ${t}`, ...CABECALHO_IDIOMA } : null;
  } catch {
    return null;
  }
}

export async function lerLiga(): Promise<EstadoDaLiga | 'sem_sessao' | 'indisponivel'> {
  const h = await cabecalhos();
  if (!h) return 'sem_sessao';
  try {
    const r = await fetch(`${olefootApiBase()}/api/legacy-league`, { headers: h });
    const corpo = (await r.json().catch(() => null)) as (EstadoDaLiga & { ok?: boolean }) | null;
    // Motor antigo (o site sai antes do deploy manual do motor): sem a escada,
    // a liga conta como fora do ar — nunca derruba a tela.
    const escada = !!corpo && typeof corpo.hoje === 'object' && corpo.hoje !== null && typeof corpo.regras === 'object' && corpo.regras !== null && typeof corpo.minha === 'object' && corpo.minha !== null;
    if (!(r.ok && corpo?.ok && escada)) return 'indisponivel';
    // O servidor acabou de creditar prêmio em EXP: puxa pro saldo agora.
    if (corpo.premios?.novos?.length) void import('@/wallet/applyPendingCredits').then((m) => m.applyPendingCredits());
    return corpo;
  } catch {
    return 'indisponivel';
  }
}

export type PartidaAberta = { partida: string; adversario: OpponentStub };

/** Abre (ou retoma) a partida da liga. */
export async function abrirPartida(): Promise<PartidaAberta | { erro: string }> {
  const h = await cabecalhos();
  if (!h) return { erro: 'sem_sessao' };
  try {
    const r = await fetch(`${olefootApiBase()}/api/legacy-league/partida`, { method: 'POST', headers: h, body: '{}' });
    const corpo = (await r.json().catch(() => null)) as { ok?: boolean; erro?: string; partida?: string; adversario?: LinhaDeElenco } | null;
    if (!r.ok || !corpo?.ok || !corpo.partida || !corpo.adversario) return { erro: corpo?.erro ?? 'indisponivel' };
    const stub = stubDoElenco(corpo.adversario);
    return stub ? { partida: corpo.partida, adversario: stub } : { erro: 'o adversário ficou sem elenco' };
  } catch {
    return { erro: 'indisponivel' };
  }
}

export interface FechamentoDaLiga {
  status: 'valida' | 'invalida' | 'expirada' | 'aberta' | 'aguardando' | 'erro'; pontos?: number | null; motivo?: string | null;
  /** Prêmios em EXP que esta partida destravou (já creditados no servidor). */
  premios?: PremioDaLiga[];
  /** Esta partida te levou a 1.000 primeiro: campeão, a escada fechou e outra começou. */
  campeao?: boolean;
}

/** 5000 → '5 mil', 5000000 → '5 milhões'. */
export function expCurto(exp: number): string {
  if (exp >= 1_000_000) {
    const m = exp / 1_000_000;
    return `${m.toLocaleString('pt-BR')} ${m === 1 ? 'milhão' : 'milhões'}`;
  }
  return exp >= 1000 ? `${(exp / 1000).toLocaleString('pt-BR')} mil` : exp.toLocaleString('pt-BR');
}

/**
 * Fecha a partida. O servidor responde `aguardando` enquanto a custódia e o
 * filme (enviados no fim da partida) não chegaram — tenta de novo algumas vezes.
 */
export async function fecharPartida(partida: string, seed: string, tentativas = 8): Promise<FechamentoDaLiga> {
  const h = await cabecalhos();
  if (!h) return { status: 'erro' };
  for (let i = 0; i < tentativas; i++) {
    try {
      const r = await fetch(`${olefootApiBase()}/api/legacy-league/resultado`, { method: 'POST', headers: h, body: JSON.stringify({ partida, seed }) });
      const corpo = (await r.json().catch(() => null)) as (FechamentoDaLiga & { ok?: boolean }) | null;
      if (corpo?.ok && corpo.status !== 'aguardando') return corpo;
    } catch {
      /* rede: tenta de novo */
    }
    await new Promise((ok) => setTimeout(ok, 1500 + i * 1000));
  }
  return { status: 'aguardando' };
}
