/**
 * LIGA DOS AMIGOS (Fase 5 do plano "Olefoot engajado"). PURO.
 * Uma liga privada: você e os amigos aceitos, na mesma escada aberta da Legacy League.
 * Quem ainda não jogou entra com 0 pontos (a liga mostra todo mundo).
 */
import type { LinhaDaEscada } from './legacyLeague.js';

export interface FriendshipRow { requester_id: string; addressee_id: string; status: string }

/** Os amigos aceitos de `eu` (sem repetir, sem ele mesmo). Máximo 50. */
export function amigosDe(eu: string, linhas: readonly FriendshipRow[]): string[] {
  const out = new Set<string>();
  for (const f of linhas) {
    if (f.status !== 'accepted') continue;
    if (f.requester_id === eu && f.addressee_id !== eu) out.add(f.addressee_id);
    else if (f.addressee_id === eu && f.requester_id !== eu) out.add(f.requester_id);
  }
  return [...out].slice(0, 50);
}

export interface LinhaDosAmigos { dono: string; posicao: number; pontos: number; divisao: string; nivel: number; jogos: number; v: number; sequencia: number }

/** A tabela da liga: todos os membros, ordenados por pontos, vitórias e jogos (menos jogos à frente). */
export function tabelaDosAmigos(membros: readonly string[], escada: readonly LinhaDaEscada[]): LinhaDosAmigos[] {
  const por = new Map(escada.map((l) => [l.dono, l]));
  return membros
    .map((dono) => {
      const l = por.get(dono);
      return { dono, posicao: 0, pontos: l?.pontos ?? 0, divisao: l?.divisao ?? 'varzea', nivel: l?.nivel ?? 1, jogos: l?.jogos ?? 0, v: l?.v ?? 0, sequencia: l?.sequencia ?? 0 };
    })
    .sort((a, b) => b.pontos - a.pontos || b.v - a.v || a.jogos - b.jogos || a.dono.localeCompare(b.dono))
    .map((l, i) => ({ ...l, posicao: i + 1 }));
}
