/**
 * PLAYER LIBRARY — biblioteca permanente no aparelho (IndexedDB), atrás de uma interface
 * (`Repositorio`) pra trocar por um servidor depois sem mexer no editor.
 *
 * Lojas: `jogadores` (o DNA atual de cada atleta), `historico` (cada versão salva),
 * `arquivos` (GLB importado/exportado) e `referencias` (fotos de referência com origem e direito de uso).
 */
import { migrarDna, type PlayerDNA } from '../types/dna';

export interface VersaoSalva { playerId: string; versao: number; em: string; motivo: string; dna: PlayerDNA }
export interface ArquivoGuardado { id: string; playerId?: string; nome: string; tipo: 'importado' | 'exportado'; bytes: number; em: string; dados: Blob }
export type AnguloRef = 'frente' | 'perfil' | 'tres_quartos';
export interface Referencia {
  id: string; playerId: string; angulo: AnguloRef; em: string; dados: Blob;
  /** De onde veio o arquivo (fotógrafo, agência, link do contrato). */
  origem: string;
  /** Há autorização de imagem / licença pra usar esta foto como referência? */
  direitoDeUso: boolean;
  aprovada: boolean;
}

export interface Repositorio {
  listar(): Promise<PlayerDNA[]>;
  obter(id: string): Promise<PlayerDNA | undefined>;
  salvar(dna: PlayerDNA, motivo?: string): Promise<PlayerDNA>;
  salvarVarios(dnas: PlayerDNA[], motivo?: string): Promise<void>;
  remover(id: string): Promise<void>;
  historico(id: string): Promise<VersaoSalva[]>;
  proximoNumero(prefixo: string): Promise<number>;
  guardarArquivo(a: ArquivoGuardado): Promise<void>;
  arquivo(id: string): Promise<ArquivoGuardado | undefined>;
  referencias(playerId: string): Promise<Referencia[]>;
  salvarReferencia(r: Referencia): Promise<void>;
  removerReferencia(id: string): Promise<void>;
}

const BANCO = 'olefoot-player-lab', VERSAO_BANCO = 1, MAX_HISTORICO = 30;

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(BANCO, VERSAO_BANCO);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('jogadores')) db.createObjectStore('jogadores', { keyPath: 'playerId' });
      if (!db.objectStoreNames.contains('historico')) db.createObjectStore('historico', { keyPath: ['playerId', 'versao'] }).createIndex('porJogador', 'playerId');
      if (!db.objectStoreNames.contains('arquivos')) db.createObjectStore('arquivos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('referencias')) db.createObjectStore('referencias', { keyPath: 'id' }).createIndex('porJogador', 'playerId');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error ?? new Error('IndexedDB indisponível'));
  });
}
const pedido = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
const fim = (t: IDBTransaction) => new Promise<void>((ok, erro) => { t.oncomplete = () => ok(); t.onerror = () => erro(t.error); t.onabort = () => erro(t.error ?? new Error('transação abortada')); });

export class RepositorioLocal implements Repositorio {
  private db: Promise<IDBDatabase> | null = null;
  private banco(): Promise<IDBDatabase> { return (this.db ??= abrir()); }

  async listar(): Promise<PlayerDNA[]> {
    const db = await this.banco();
    const brutos = await pedido(db.transaction('jogadores').objectStore('jogadores').getAll());
    // o que foi salvo por uma versão antiga do app é migrado na leitura
    return brutos.map((b) => migrarDna(b).dna).sort((a, b) => a.playerId.localeCompare(b.playerId, 'pt', { numeric: true }));
  }

  async obter(id: string): Promise<PlayerDNA | undefined> {
    const db = await this.banco();
    const b = await pedido(db.transaction('jogadores').objectStore('jogadores').get(id));
    return b ? migrarDna(b).dna : undefined;
  }

  private gravar(t: IDBTransaction, dna: PlayerDNA, motivo: string): PlayerDNA {
    const agora = new Date().toISOString();
    const novo: PlayerDNA = { ...dna, atualizadoEm: agora };
    t.objectStore('jogadores').put(novo);
    // a miniatura não entra no histórico (é o que mais pesa e se refaz)
    const { miniatura: _m, ...semMini } = novo;
    t.objectStore('historico').put({ playerId: novo.playerId, versao: novo.versao, em: agora, motivo, dna: semMini } satisfies VersaoSalva);
    return novo;
  }

  async salvar(dna: PlayerDNA, motivo = 'salvo'): Promise<PlayerDNA> {
    const db = await this.banco();
    const t = db.transaction(['jogadores', 'historico'], 'readwrite');
    const atual = await pedido(t.objectStore('jogadores').get(dna.playerId)) as PlayerDNA | undefined;
    // Autosave em cima de autosave não empilha versão: regrava a mesma (o histórico fica com o que o usuário salvou).
    let versao = (atual?.versao ?? 0) + 1;
    if (motivo === 'autosave' && atual) {
      const ultima = await pedido(t.objectStore('historico').get([dna.playerId, atual.versao])) as VersaoSalva | undefined;
      if (ultima?.motivo === 'autosave') versao = atual.versao;
    }
    const novo = this.gravar(t, { ...dna, versao, criadoEm: atual?.criadoEm ?? dna.criadoEm }, motivo);
    // corta o histórico antigo
    const chaves = await pedido(t.objectStore('historico').index('porJogador').getAllKeys(dna.playerId));
    for (const k of chaves.slice(0, Math.max(0, chaves.length - MAX_HISTORICO))) t.objectStore('historico').delete(k);
    await fim(t);
    return novo;
  }

  async salvarVarios(dnas: PlayerDNA[], motivo = 'lote'): Promise<void> {
    const db = await this.banco();
    const t = db.transaction(['jogadores', 'historico'], 'readwrite');
    for (const d of dnas) this.gravar(t, d, motivo);
    await fim(t);
  }

  async remover(id: string): Promise<void> {
    const db = await this.banco();
    const t = db.transaction(['jogadores', 'historico', 'referencias'], 'readwrite');
    t.objectStore('jogadores').delete(id);
    for (const loja of ['historico', 'referencias'] as const) {
      const chaves = await pedido(t.objectStore(loja).index('porJogador').getAllKeys(id));
      for (const k of chaves) t.objectStore(loja).delete(k);
    }
    await fim(t);
  }

  async historico(id: string): Promise<VersaoSalva[]> {
    const db = await this.banco();
    const v = await pedido(db.transaction('historico').objectStore('historico').index('porJogador').getAll(id)) as VersaoSalva[];
    return v.sort((a, b) => b.versao - a.versao);
  }

  async proximoNumero(prefixo: string): Promise<number> {
    const db = await this.banco();
    const chaves = await pedido(db.transaction('jogadores').objectStore('jogadores').getAllKeys()) as string[];
    let maior = 0;
    for (const k of chaves) { if (k.startsWith(prefixo)) { const n = parseInt(k.slice(prefixo.length), 10); if (Number.isFinite(n)) maior = Math.max(maior, n); } }
    return maior + 1;
  }

  async guardarArquivo(a: ArquivoGuardado): Promise<void> {
    const db = await this.banco();
    const t = db.transaction('arquivos', 'readwrite');
    t.objectStore('arquivos').put(a);
    await fim(t);
  }
  async arquivo(id: string): Promise<ArquivoGuardado | undefined> {
    const db = await this.banco();
    return pedido(db.transaction('arquivos').objectStore('arquivos').get(id)) as Promise<ArquivoGuardado | undefined>;
  }
  async referencias(playerId: string): Promise<Referencia[]> {
    const db = await this.banco();
    return pedido(db.transaction('referencias').objectStore('referencias').index('porJogador').getAll(playerId)) as Promise<Referencia[]>;
  }
  async salvarReferencia(r: Referencia): Promise<void> {
    const db = await this.banco();
    const t = db.transaction('referencias', 'readwrite');
    t.objectStore('referencias').put(r);
    await fim(t);
  }
  async removerReferencia(id: string): Promise<void> {
    const db = await this.banco();
    const t = db.transaction('referencias', 'readwrite');
    t.objectStore('referencias').delete(id);
    await fim(t);
  }
}

export const repositorio: Repositorio = new RepositorioLocal();
