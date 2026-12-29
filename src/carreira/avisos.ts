/**
 * AVISOS NO CELULAR (Fase 1) — o lado do aparelho.
 * O manager liga num botão (o navegador só pede permissão dentro de um toque).
 * Sem chaves no servidor ou sem suporte no navegador, o botão nem aparece.
 */
import { olefootApiBase } from '@/gamespirit/admin/runtimeTruth';
import { getSupabase } from '@/supabase/client';

export type EstadoDosAvisos = 'sem_suporte' | 'negado' | 'ligado' | 'desligado' | 'indisponivel';

function suporta(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function token(): Promise<string | null> {
  try { return (await getSupabase()?.auth.getSession())?.data.session?.access_token ?? null; } catch { return null; }
}

function chaveEmBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function estadoDosAvisos(): Promise<EstadoDosAvisos> {
  if (!suporta()) return 'sem_suporte';
  try {
    const r = await fetch(`${olefootApiBase()}/api/push/chave`);
    if (!r.ok) return 'indisponivel';
    if (Notification.permission === 'denied') return 'negado';
    const reg = await navigator.serviceWorker.getRegistration('/sw-avisos.js');
    return (await reg?.pushManager.getSubscription()) ? 'ligado' : 'desligado';
  } catch {
    return 'indisponivel';
  }
}

export async function ligarAvisos(): Promise<EstadoDosAvisos> {
  if (!suporta()) return 'sem_suporte';
  const t = await token();
  if (!t) return 'indisponivel';
  try {
    const r = await fetch(`${olefootApiBase()}/api/push/chave`);
    const corpo = (await r.json().catch(() => null)) as { chave?: string } | null;
    if (!r.ok || !corpo?.chave) return 'indisponivel';
    const permissao = await Notification.requestPermission();
    if (permissao !== 'granted') return permissao === 'denied' ? 'negado' : 'desligado';
    const reg = await navigator.serviceWorker.register('/sw-avisos.js');
    await navigator.serviceWorker.ready;
    const insc = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveEmBytes(corpo.chave) }));
    const ok = await fetch(`${olefootApiBase()}/api/push/inscrever`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify(insc.toJSON()),
    });
    return ok.ok ? 'ligado' : 'indisponivel';
  } catch {
    return 'indisponivel';
  }
}

export async function desligarAvisos(): Promise<EstadoDosAvisos> {
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw-avisos.js');
    const insc = await reg?.pushManager.getSubscription();
    if (insc) {
      const t = await token();
      if (t) await fetch(`${olefootApiBase()}/api/push/sair`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ endpoint: insc.endpoint }) });
      await insc.unsubscribe();
    }
    return 'desligado';
  } catch {
    return 'indisponivel';
  }
}
