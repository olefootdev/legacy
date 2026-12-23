/**
 * CREATE YOUR PLAYER — o que o jogo usa do jogador criado, guardado NO APARELHO (IndexedDB). Nunca as fotos: só a
 * forma da cabeça, a textura do rosto (já misturada com a pele do JOHN), o tom e o cabelo gerado. Apagar o jogador
 * apaga isto. (Outro aparelho vê o jogador com o rosto padrão do elenco até a nuvem guardar o rosto — fase seguinte.)
 */
import type { CabeloGerado } from './cabeloLeve';

export interface RostoGuardado {
  id: string;
  forma: Float32Array; normal: Float32Array;
  /** A textura do rosto (JPEG, 1024). */
  textura: Blob;
  tom: { tom: number[]; olhos: number[][]; palp: number[] };
  cabelo: CabeloGerado; cabeloMeio: CabeloGerado; cabeloLeve: CabeloGerado;
  escolhas: { estilo: string; barba: string; cor: string; pele: number; porte: string; altura: number };
  criadoEm: string;
}

const BANCO = 'olefoot-criar-jogador', LOJA = 'rostos';
function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(LOJA)) r.result.createObjectStore(LOJA, { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
  });
}
async function feito<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir();
  try {
    return await new Promise<T>((ok, erro) => { const t = db.transaction(LOJA, modo), q = f(t.objectStore(LOJA)); q.onsuccess = () => ok(q.result); q.onerror = () => erro(q.error); });
  } finally { db.close(); }
}
const cache = new Map<string, RostoGuardado | null>();
export async function guardarRosto(r: RostoGuardado): Promise<void> { await feito('readwrite', (s) => s.put(r)); cache.set(r.id, r); }
export async function lerRosto(id: string): Promise<RostoGuardado | null> {
  if (cache.has(id)) return cache.get(id)!;
  try { const r = (await feito('readonly', (s) => s.get(id))) as RostoGuardado | undefined; cache.set(id, r ?? null); return r ?? null; } catch { return null; }
}
export async function apagarRosto(id: string): Promise<void> { await feito('readwrite', (s) => s.delete(id)); cache.delete(id); }
