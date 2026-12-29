/**
 * MARCOS QUE VIRAM CONVITE (Fase 5 do plano "Olefoot engajado"). PURO.
 * Cada conquista grande vira um cartão pra compartilhar com o link de convite.
 * O cartão é desenhado só com dados do jogo (nome do clube, cargo, números):
 * NUNCA usa foto do manager nem retrato de jogador.
 */
import type { OlefootGameState } from '@/game/types';
import { CAREER_TIERS, computeCareerTier } from '@/systems/careerTiers';
import { semanaCompleta } from '@/carreira/carreira';
import { L } from '@/i18n/L';

export interface Marco { id: string; titulo: string; linha: string; numero: string }

/** Todos os marcos que o save já alcançou (do mais antigo pro mais novo). */
export function marcosAlcancados(s: Pick<OlefootGameState, 'finance' | 'missoesResgatadas' | 'eventos' | 'conselho' | 'club'>): Marco[] {
  const out: Marco[] = [];
  const cargo = computeCareerTier(s.finance?.expLifetimeEarned ?? 0).id;
  if (semanaCompleta(s.missoesResgatadas ?? [])) out.push({ id: 'primeira-semana', titulo: L('Primeira semana completa', 'First week complete'), linha: L('7 dias, 7 tarefas', '7 days, 7 tasks'), numero: '7/7' });
  for (const t of CAREER_TIERS) {
    if (t.id >= 2 && cargo >= t.id) out.push({ id: `cargo-${t.id}`, titulo: L(`Agora sou ${t.name}`, `Now I'm ${t.name}`), linha: L('Novo cargo na carreira de manager', 'New manager career rank'), numero: t.name.toUpperCase() });
  }
  const v = s.eventos?.classico.v ?? 0;
  if (v >= 1) out.push({ id: 'classico-1', titulo: L('Ganhei o clássico', 'Won the derby'), linha: L('O domingo é nosso', 'Sunday belongs to us'), numero: `${v}V` });
  const copas = s.eventos?.copa.titulos ?? 0;
  for (let i = 1; i <= copas; i++) out.push({ id: `copa-${i}`, titulo: L('Campeão da copa de fim de semana', 'Weekend cup champion'), linha: L('4 jogos, 4 vitórias', '4 games, 4 wins'), numero: `${i}×` });
  for (const h of s.conselho?.historico ?? []) {
    if (h.metasTotal > 0 && h.metasBatidas === h.metasTotal) out.push({ id: `conselho-${h.temporada}`, titulo: L('Todas as metas do conselho', 'Every board goal met'), linha: L(`Temporada ${h.temporada}`, `Season ${h.temporada}`), numero: `${h.metasBatidas}/${h.metasTotal}` });
  }
  return out;
}

/** O marco mais novo que ainda não foi mostrado. */
export function marcoPendente(alcancados: readonly Marco[], vistos: readonly string[]): Marco | null {
  for (let i = alcancados.length - 1; i >= 0; i--) if (!vistos.includes(alcancados[i]!.id)) return alcancados[i]!;
  return null;
}

/** Texto que vai junto do cartão (com o link de convite, se houver). */
export function textoDoConvite(m: Marco, clube: string, link: string): string {
  const base = L(`${m.titulo} no Olefoot com o ${clube}.`, `${m.titulo} on Olefoot with ${clube}.`);
  return link ? `${base} ${L('Monta o teu time e vem me enfrentar:', 'Build your team and come face me:')} ${link}` : base;
}
