/**
 * A CARTA NA SOLANA (docs/CARTAS-NA-SOLANA.md) — Metaplex Core.
 *
 * Uma coleção por edição (Lugano CELESTE, 95) e um ativo por carta vendida (nº 17).
 *
 * 🔑 O endereço da carta não é sorteado: sai da chave do emissor + carta + número. A rede recusa
 * criar duas vezes o mesmo endereço, então repetir um pedido que caiu no meio NUNCA gera a segunda
 * nº 17. Consequência: trocar a chave muda os endereços. Não trocar com a venda em andamento.
 *
 * A coleção nasce com duas travas, as duas na mão do emissor:
 *   · congelada  — ninguém transfere nem vende fora do jogo (1ª versão). Abrir é UMA transação.
 *   · cancelável — só para Pix devolvido depois de a carta ter saído do jogo.
 */
import { createHmac } from 'node:crypto';
import { create, createCollection, fetchAsset, fetchCollection, mplCore, update, updateCollection } from '@metaplex-foundation/mpl-core';
import {
  createSignerFromKeypair, publicKey, signerIdentity, type KeypairSigner, type TransactionBuilder, type Umi,
} from '@metaplex-foundation/umi';
import { base58 } from '@metaplex-foundation/umi/serializers';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import { uriDaFicha } from './midias.js';

export type RedeSolana = 'devnet' | 'mainnet-beta';

/** A "certidão" de cada rede. Confere que o RPC é mesmo da rede que o servidor pensa. */
const GENESE: Record<RedeSolana, string> = {
  devnet: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
  'mainnet-beta': '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
};

export interface Emissor { umi: Umi; rede: RedeSolana; chave: Uint8Array }
export interface Edicao { carta: string; nome: string; total: number; /** O endereço no Arweave, de `legacy_players.ficha_uri`. */ ficha?: string | null }

/** Monta o emissor em cima de um Umi pronto (o teste passa o dele). */
export function montarEmissor(umi: Umi, rede: RedeSolana, chave: Uint8Array): Emissor {
  umi.use(mplCore());
  umi.use(signerIdentity(createSignerFromKeypair(umi, umi.eddsa.createKeypairFromSecretKey(chave))));
  return { umi, rede, chave };
}

/**
 * O emissor do servidor, a partir do ambiente. Sem as duas variáveis, null: tudo desligado.
 *   SOLANA_CARTAS_REDE   devnet | mainnet-beta
 *   SOLANA_CARTAS_CHAVE  o conteúdo do arquivo de chave (lista de 64 números). NUNCA a da tesouraria.
 */
export function emissorDoAmbiente(env: NodeJS.ProcessEnv = process.env): Emissor | null {
  const rede = env.SOLANA_CARTAS_REDE?.trim();
  const bruta = env.SOLANA_CARTAS_CHAVE?.trim();
  if (!bruta || (rede !== 'devnet' && rede !== 'mainnet-beta')) return null;
  let chave: Uint8Array;
  try {
    const n = JSON.parse(bruta) as unknown;
    if (!Array.isArray(n) || n.length !== 64 || n.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return null;
    chave = Uint8Array.from(n as number[]);
  } catch { return null; }
  const rpc = env.SOLANA_CARTAS_RPC?.trim() || `https://api.${rede}.solana.com`;
  return montarEmissor(createUmi(rpc, 'confirmed'), rede, chave);
}

export async function conferirRede(e: Emissor): Promise<void> {
  const [genese] = await e.umi.rpc.call<[string] | string>('getGenesisHash', []).then((r) => (Array.isArray(r) ? r : [r]));
  if (genese !== GENESE[e.rede]) throw new Error(`o RPC não é da rede ${e.rede}`);
}

function enderecoDe(e: Emissor, rotulo: string): KeypairSigner {
  const semente = createHmac('sha256', e.chave).update(`olefoot:${rotulo}`).digest();
  return createSignerFromKeypair(e.umi, e.umi.eddsa.createKeypairFromSeed(new Uint8Array(semente)));
}
export const enderecoDaColecao = (e: Emissor, carta: string) => enderecoDe(e, `colecao:${carta}`);
export const enderecoDaCarta = (e: Emissor, carta: string, numero: number) => enderecoDe(e, `carta:${carta}:${numero}`);

/**
 * Manda e espera PERGUNTANDO pela assinatura, não pelo websocket: na rede de teste (01/01/2027) a
 * transação entrou e o websocket caído fez a espera estourar como se tivesse falhado.
 */
async function enviar(e: Emissor, tx: TransactionBuilder, limiteMs = 40_000): Promise<string> {
  const assinatura = await tx.send(e.umi);
  const fim = Date.now() + limiteMs;
  while (Date.now() < fim) {
    const [st] = await e.umi.rpc.getSignatureStatuses([assinatura]).catch(() => [null]);
    if (st?.error) throw new Error(`a rede recusou: ${JSON.stringify(st.error)}`);
    if (st?.commitment === 'confirmed' || st?.commitment === 'finalized') return base58.deserialize(assinatura)[0];
    await new Promise((r) => setTimeout(r, 700));
  }
  throw new Error('a rede não confirmou a tempo');
}

function uriDe(e: Emissor, ed: Edicao): string {
  const uri = uriDaFicha(e.rede, ed.carta, ed.ficha);
  if (!uri) throw new Error(`a ficha de ${ed.carta} ainda não está no Arweave`);
  return uri;
}

/** Troca o link da ficha da coleção e das cartas já emitidas (o que a rede de teste usa para provar as mídias). */
export async function trocarFicha(e: Emissor, carta: string, numeros: number[], uri: string): Promise<string[]> {
  const colecao = await fetchCollection(e.umi, enderecoDaColecao(e, carta).publicKey);
  const feitas = [await enviar(e, updateCollection(e.umi, { collection: colecao.publicKey, uri }))];
  for (const n of numeros) {
    const asset = await fetchAsset(e.umi, enderecoDaCarta(e, carta, n).publicKey);
    feitas.push(await enviar(e, update(e.umi, { asset, collection: colecao, uri })));
  }
  return feitas;
}

/** Cria a coleção da edição, uma vez. Devolve o endereço. */
export async function garantirColecao(e: Emissor, ed: Edicao): Promise<string> {
  const colecao = enderecoDaColecao(e, ed.carta);
  if (!(await e.umi.rpc.accountExists(colecao.publicKey))) {
    const dono = { type: 'Address' as const, address: e.umi.identity.publicKey };
    await enviar(e, createCollection(e.umi, {
      collection: colecao,
      name: ed.nome,
      uri: uriDe(e, ed),
      plugins: [
        { type: 'MasterEdition', maxSupply: ed.total, name: ed.nome, uri: uriDe(e, ed) },
        { type: 'PermanentFreezeDelegate', frozen: true, authority: dono },
        { type: 'PermanentBurnDelegate', authority: dono },
      ],
    }));
  }
  return colecao.publicKey;
}

/** Emite a carta nº `numero` direto na carteira da pessoa. Já emitida = devolve o endereço, sem gastar. */
export async function emitirCarta(
  e: Emissor, ed: Edicao, numero: number, carteira: string,
): Promise<{ endereco: string; assinatura: string | null }> {
  if (!Number.isInteger(numero) || numero < 1 || numero > ed.total) throw new RangeError(`número ${numero} fora de 1..${ed.total}`);
  const carta = enderecoDaCarta(e, ed.carta, numero);
  const ja = await e.umi.rpc.getAccount(carta.publicKey);
  if (ja.exists) {
    // Carta cancelada deixa 1 byte no endereço: o lugar fica ocupado para sempre.
    if (ja.data.length <= 1) throw new Error(`a nº ${numero} foi cancelada na rede`);
    return { endereco: carta.publicKey, assinatura: null };
  }

  const colecao = await fetchCollection(e.umi, await garantirColecao(e, ed));
  const assinatura = await enviar(e, create(e.umi, {
    asset: carta,
    collection: colecao,
    owner: publicKey(carteira),
    name: `${ed.nome} nº ${numero} de ${ed.total}`,
    uri: uriDe(e, ed),
    plugins: [
      { type: 'Edition', number: numero },
      { type: 'Attributes', attributeList: [{ key: 'numero', value: String(numero) }, { key: 'total', value: String(ed.total) }] },
    ],
  }));
  return { endereco: carta.publicKey, assinatura };
}
