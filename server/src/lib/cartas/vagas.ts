/**
 * A vaga da carta numerada no Pix. A regra mora no banco (`carta_reservar`, SQL
 * 20270103_cartas_numeradas): aqui só se pede, e se traduz a resposta.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export interface PixVivo {
  intent_id: string; external_id: string; abacate_id: string | null; amount_cents: number;
  br_code: string; br_code_base64: string | null; expires_at: string | null; status: string; dev_mode: boolean;
}
export type Vaga =
  | { ok: true; numerada: boolean }
  | { ok: false; status: 409 | 503; erro: string; pixVivo?: PixVivo };

export async function cancelarIntent(sb: SupabaseClient, id: string): Promise<void> {
  await sb.from('payment_intents')
    .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
    .eq('id', id).eq('status', 'pending');
}

export async function reservarCarta(sb: SupabaseClient, intentId: string, denovo = true): Promise<Vaga> {
  const { data, error } = await sb.rpc('carta_reservar', { p_intent: intentId });
  // O SQL das cartas numeradas ainda não foi colado: nenhuma carta é numerada, vende como sempre.
  if (error?.code === 'PGRST202' || error?.code === '42883') return { ok: true, numerada: false };
  const r = (Array.isArray(data) ? data[0] : data) as { ok: boolean; motivo: string; outro_intent: string | null } | null;
  if (error || !r) {
    console.error('[cartas] reservar falhou:', error?.message);
    return { ok: false, status: 503, erro: 'Não consegui reservar a carta. Tente de novo.' };
  }
  if (r.ok) return { ok: true, numerada: r.motivo === 'reservada' };
  if (r.motivo === 'ja_reservada' && r.outro_intent) {
    const { data: p } = await sb.from('payment_intents')
      .select('id, external_id, abacate_id, amount_cents, br_code, br_code_base64, expires_at, status, dev_mode')
      .eq('id', r.outro_intent).maybeSingle();
    const vivo = p && p.status === 'pending' && p.br_code && (!p.expires_at || Date.parse(p.expires_at) > Date.now() + 60_000);
    if (vivo) {
      const { id, ...resto } = p;
      return { ok: false, status: 409, erro: 'Você já tem um Pix aberto desta carta.', pixVivo: { intent_id: id, ...resto } as PixVivo };
    }
    // O Pix anterior nasceu sem código ou está vencendo: solta e tenta uma vez mais.
    if (denovo) {
      await cancelarIntent(sb, r.outro_intent);
      return reservarCarta(sb, intentId, false);
    }
  }
  return {
    ok: false, status: 409,
    erro: r.motivo === 'ja_tem' ? 'Você já tem esta carta. É uma por pessoa.'
      : r.motivo === 'esgotada' ? 'Carta esgotada. Todas as vagas estão vendidas ou reservadas.'
      : 'Não consegui reservar a carta. Tente de novo.',
  };
}
