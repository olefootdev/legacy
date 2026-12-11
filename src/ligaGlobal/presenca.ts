/**
 * LIGA GLOBAL — PRESENÇA (fase 3 do Olefoot engajado; servidor em
 * server/src/routes/ligaGlobalPresenca.ts).
 *
 * Abrir o app marca a presença do dia no servidor; a partida conferida também
 * (e a VITÓRIA reativa o time pausado). Este módulo guarda o último estado que
 * o servidor devolveu e avisa quem estiver ouvindo (o aviso da home).
 * Nada aqui lança nem decide: o servidor é quem pausa e reativa.
 */
import { useEffect, useState } from 'react';
import { olefootApiBase } from '@/gamespirit/admin/runtimeTruth';
import { getSupabase } from '@/supabase/client';

export interface EstadoDaPresenca {
  noTime: boolean;
  pausado: boolean;
  pausadoDesde: string | null;
  perdeSeNaoEntrar: number;
  perdidosPorAusencia: number;
  reativou: boolean;
}

let atual: EstadoDaPresenca | null = null;
let marcadoEm = 0;
const ouvintes = new Set<(e: EstadoDaPresenca | null) => void>();

function valido(x: unknown): x is EstadoDaPresenca {
  return !!x && typeof x === 'object' && typeof (x as EstadoDaPresenca).pausado === 'boolean' && typeof (x as EstadoDaPresenca).noTime === 'boolean';
}

/** O servidor devolveu um estado novo (abertura do app ou relato da partida). */
export function atualizarPresenca(x: unknown): void {
  if (!valido(x)) return;
  atual = x;
  ouvintes.forEach((f) => f(atual));
}

/** Marca presença (no máximo a cada 10 min por aba). */
export async function marcarPresenca(): Promise<void> {
  if (Date.now() - marcadoEm < 10 * 60_000) return;
  marcadoEm = Date.now();
  try {
    const sb = getSupabase();
    const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
    if (!token) return;
    const r = await fetch(`${olefootApiBase()}/api/liga-global/presenca`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{}',
    });
    if (r.ok) atualizarPresenca(await r.json().catch(() => null));
  } catch {
    // sem rede: a presença fica pra próxima abertura
  }
}

/** Marca presença ao montar e ao voltar pra aba (usar uma vez, no Layout). */
export function useMarcarPresenca(): void {
  useEffect(() => {
    void marcarPresenca();
    const foco = () => { if (document.visibilityState === 'visible') void marcarPresenca(); };
    document.addEventListener('visibilitychange', foco);
    return () => document.removeEventListener('visibilitychange', foco);
  }, []);
}

export function usePresencaLigaGlobal(): EstadoDaPresenca | null {
  const [e, setE] = useState<EstadoDaPresenca | null>(atual);
  useEffect(() => {
    ouvintes.add(setE);
    setE(atual);
    return () => { ouvintes.delete(setE); };
  }, []);
  return e;
}
