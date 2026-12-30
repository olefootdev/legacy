/** O Muro no aparelho: o que fica guardado aqui e a conversa com o servidor (docs/HISTORIA.md). */
import { filtrarNome, type MotivoDaRecusa } from '../../server/src/lib/muro';
import { L } from '@/i18n/L';
import { limparMinutos, limparNome } from './historia';

const API = (import.meta.env?.VITE_OLEFOOT_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';
// Sem o prefixo "olefoot": o SessionGuard apaga tudo que começa assim quando não há conta, e aqui é justamente gente sem conta.
const GAVETA = 'nove-muro';
export interface Guardado { nome?: string; publico?: { id: string; nome: string; chave: string }; segura?: number }

export function lerGuardado(): Guardado {
  try {
    const r = JSON.parse(localStorage.getItem(GAVETA) ?? '{}') as Guardado;
    const p = r.publico;
    return {
      ...(limparNome(r.nome).trim() ? { nome: limparNome(r.nome).trim() } : {}),
      ...(p && [p.id, p.nome, p.chave].every((x) => typeof x === 'string') ? { publico: p } : {}),
      ...(limparMinutos(r.segura) >= 0 ? { segura: limparMinutos(r.segura) } : {}),
    };
  } catch { return {}; }
}
export function guardar(patch: Partial<Guardado>): Guardado {
  const novo = { ...lerGuardado(), ...patch };
  try { localStorage.setItem(GAVETA, JSON.stringify(novo)); } catch { /* sem espaço: vale só nesta visita */ }
  return novo;
}

async function pedir<T>(caminho: string, method = 'GET', corpo?: unknown): Promise<{ status: number; r: T | null }> {
  try {
    const res = await fetch(`${API}/api/muro${caminho}`, { method, ...(corpo ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {}) });
    return { status: res.status, r: await res.json().catch(() => null) as T | null };
  } catch { return { status: 0, r: null }; }
}
export type Conta = 'muro_abriu' | 'muro_escreveu' | 'muro_mandou' | 'muro_publicou' | 'segura_abriu' | 'segura_jogou' | 'segura_fim' | 'segura_mandou';
export const contar = (o: Conta): void => { void pedir('/conta', 'POST', { o }); };

export interface NomeNoMuro { id: string; nome: string }
/** `null` = o muro público está fora do ar (a página segue inteira sem ele). */
export const listarMuro = async (): Promise<NomeNoMuro[] | null> => { const { status, r } = await pedir<{ nomes: NomeNoMuro[] }>(''); return status === 200 && Array.isArray(r?.nomes) ? r.nomes : null; };
export const denunciar = async (id: string): Promise<boolean> => (await pedir(`/${encodeURIComponent(id)}/denunciar`, 'POST', {})).status === 200;
export const apagarDoMuro = async (id: string, chave: string): Promise<boolean> => (await pedir(`/${encodeURIComponent(id)}`, 'DELETE', { chave })).status === 200;

const MOTIVO: Record<MotivoDaRecusa, string> = {
  vazio: L('Escreva um nome antes.', 'Write a name first.'),
  simbolo: L('No muro público entram só letras.', 'Only letters go on the public wall.'),
  sobrenome: L('No muro público entra só o primeiro nome ou o apelido. No seu cartão o nome fica como você escreveu.', 'Only a first name or nickname goes on the public wall. Your card keeps the name as you wrote it.'),
  palavra: L('Essa palavra não entra no muro público.', 'That word can’t go on the public wall.'),
};
export async function publicar(nome: string): Promise<{ ok: true; publico: NonNullable<Guardado['publico']> } | { ok: false; aviso: string }> {
  const f = filtrarNome(nome);
  if (f.ok === false) return { ok: false, aviso: MOTIVO[f.motivo] };
  const { status, r } = await pedir<{ id: string; nome: string; chave: string; motivo?: MotivoDaRecusa }>('', 'POST', { nome: f.nome });
  if (status === 201 && r) return { ok: true, publico: { id: r.id, nome: r.nome, chave: r.chave } };
  if (r?.motivo && MOTIVO[r.motivo]) return { ok: false, aviso: MOTIVO[r.motivo] };
  return { ok: false, aviso: status === 429 ? L('Você já escreveu muitos nomes hoje. Volte amanhã.', 'You’ve written many names today. Come back tomorrow.') : L('O muro público não respondeu. Seu cartão está pronto; tente publicar mais tarde.', 'The public wall didn’t answer. Your card is ready; try publishing later.') };
}
