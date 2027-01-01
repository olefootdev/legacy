/**
 * A carta na Solana, numa Solana LOCAL com o programa oficial da Metaplex (o mesmo binário da rede
 * principal, baixado na hora; só leitura). Sem dinheiro, sem chave de ninguém. `npm run test:carta-na-rede`
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { burn, fetchAsset, fetchCollection, transfer, updateCollectionPlugin, MPL_CORE_PROGRAM_ID } from '@metaplex-foundation/mpl-core';
import { generateSigner, type Umi } from '@metaplex-foundation/umi';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import { Keypair, PublicKey } from '@solana/web3.js';
import * as lite from 'litesvm';
import { conferirRede, emissorDoAmbiente, emitirCarta, garantirColecao, montarEmissor, trocarFicha } from './naRede.js';

async function programaOficial(): Promise<Uint8Array> {
  const arq = join(tmpdir(), 'olefoot-solana', 'mpl_core.so');
  if (existsSync(arq)) return readFileSync(arq);
  const conta = async (k: string) => {
    const r = await fetch('https://api.mainnet-beta.solana.com', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [k, { encoding: 'base64' }] }),
    });
    return Buffer.from(((await r.json()) as { result: { value: { data: [string] } } }).result.value.data[0], 'base64');
  };
  const dados = new PublicKey((await conta(MPL_CORE_PROGRAM_ID)).subarray(4, 36)).toBase58();
  const so = (await conta(dados)).subarray(45);
  mkdirSync(join(tmpdir(), 'olefoot-solana'), { recursive: true });
  writeFileSync(arq, so);
  return so;
}

let falhas = 0;
const ok = (n: string, c: boolean, x: unknown = '') => { console.log(`${c ? '✅' : '❌'} ${n}`, c ? '' : x); if (!c) falhas++; };
const recusa = async (f: () => Promise<unknown>) => { try { await f(); return false; } catch { return true; } };

const svm = new lite.LiteSVM();
svm.addProgram(MPL_CORE_PROGRAM_ID as never, await programaOficial());

/** Um Umi que fala com a Solana local em vez do RPC. */
function umiLocal(): Umi {
  const umi = createUmi('http://127.0.0.1:1');
  const naoTem = () => { throw new Error('fora do teste'); };
  const falhou = new Map<string, unknown>();
  const ler = (k: string) => {
    const c = svm.getAccount(k as never) as { exists: boolean; data: Uint8Array; lamports: bigint; programAddress: string; executable: boolean };
    return c.exists
      ? { exists: true, publicKey: k, data: new Uint8Array(c.data), lamports: { basisPoints: c.lamports, identifier: 'SOL', decimals: 9 }, owner: c.programAddress, executable: c.executable }
      : { exists: false, publicKey: k };
  };
  umi.rpc = {
    ...umi.rpc,
    getLatestBlockhash: async () => ({ blockhash: svm.latestBlockhash() as string, lastValidBlockHeight: 1e9 }),
    accountExists: async (k: string) => ler(k).exists,
    getAccount: async (k: string) => ler(k),
    getAccounts: async (ks: string[]) => ks.map(ler),
    sendTransaction: async (tx: { serializedMessage: Uint8Array; signatures: Uint8Array[]; message: { accounts: string[] } }) => {
      const signatures = Object.fromEntries(tx.signatures.map((s, i) => [tx.message.accounts[i], s]));
      const r = svm.sendTransaction({ messageBytes: tx.serializedMessage, signatures } as never);
      if (r instanceof lite.FailedTransactionMetadata) throw new Error(`${r.err()} ${r.meta().logs().slice(-3).join(' | ')}`);
      svm.expireBlockhash();
      return tx.signatures[0];
    },
    confirmTransaction: async (s: Uint8Array) => ({ context: { slot: 1 }, value: { err: falhou.get(String(s)) ?? null } }),
    getSignatureStatuses: async (ss: Uint8Array[]) => ss.map(() => ({ commitment: 'confirmed', error: null })),
    airdrop: naoTem,
  } as unknown as Umi['rpc'];
  return umi;
}

const chave = Keypair.generate();
const e = montarEmissor(umiLocal(), 'devnet', chave.secretKey);
const saldo = () => Number(svm.getBalance(chave.publicKey.toBase58() as never)) / 1e9;
svm.airdrop(chave.publicKey.toBase58() as never, 1_000_000_000n as never);

const ed = { carta: 'legacy-lugano-apice', nome: 'Lugano CELESTE', total: 95 };
const torcedor = generateSigner(e.umi), outro = generateSigner(e.umi);

const s0 = saldo();
const col = await garantirColecao(e, ed);
const c = await fetchCollection(e.umi, col);
ok('coleção criada: 95 no máximo, congelada e cancelável', c.masterEdition?.maxSupply === 95 && c.permanentFreezeDelegate?.frozen === true && !!c.permanentBurnDelegate);
ok('pedir a coleção de novo não cria outra', (await garantirColecao(e, ed)) === col);

const s1 = saldo();
const r = await emitirCarta(e, ed, 17, torcedor.publicKey);
const s2 = saldo();
const a = await fetchAsset(e.umi, r.endereco as never);
ok('a nº 17 nasceu na carteira do torcedor', a.owner === torcedor.publicKey && a.edition?.number === 17 && a.name === 'Lugano CELESTE nº 17 de 95', a);
ok('com a assinatura da transação', !!r.assinatura && r.assinatura.length > 60);
const r2 = await emitirCarta(e, ed, 17, outro.publicKey);
ok('pedir de novo: a MESMA carta, sem gastar e sem mudar de dono', r2.endereco === r.endereco && r2.assinatura === null && saldo() === s2 && (await fetchAsset(e.umi, r.endereco as never)).owner === torcedor.publicKey);
ok('não existe nº 96', await recusa(() => emitirCarta(e, ed, 96, torcedor.publicKey)));
ok('não existe nº 0', await recusa(() => emitirCarta(e, ed, 0, torcedor.publicKey)));

// a ficha (imagem e vídeo) pode mudar de endereço; quem é dono da carta não mexe nela
await trocarFicha(e, ed.carta, [17], 'https://arweave.net/prova');
const a2 = await fetchAsset(e.umi, r.endereco as never);
ok('a ficha troca na coleção e na carta já emitida', a2.uri === 'https://arweave.net/prova' && (await fetchCollection(e.umi, col)).uri === a2.uri && a2.owner === torcedor.publicKey && a2.edition?.number === 17);
ok('na rede de verdade, sem ficha no Arweave não emite', await recusa(() => emitirCarta({ ...e, rede: 'mainnet-beta' }, { ...ed, carta: 'carta-sem-ficha' }, 1, torcedor.publicKey)));

// o torcedor (com SOL pra taxa) tenta mandar a carta pra fora
svm.airdrop(torcedor.publicKey as never, 100_000_000n as never);
const dele = { ...e.umi, identity: torcedor, payer: torcedor } as Umi;
ok('travada: o dono não consegue transferir', await recusa(() => transfer(dele, { asset: a, collection: c, newOwner: outro.publicKey }).sendAndConfirm(dele)));
ok('ninguém de fora cancela', await recusa(() => { const x = { ...e.umi, identity: outro, payer: torcedor } as Umi; return burn(x, { asset: a, collection: c }).sendAndConfirm(x); }));

// um dia a revenda abre: uma transação solta a edição inteira
const r18 = await emitirCarta(e, ed, 18, torcedor.publicKey);
await updateCollectionPlugin(e.umi, { collection: c.publicKey, plugin: { type: 'PermanentFreezeDelegate', frozen: false } }).sendAndConfirm(e.umi);
await transfer(dele, { asset: await fetchAsset(e.umi, r18.endereco as never), collection: await fetchCollection(e.umi, col), newOwner: outro.publicKey }).sendAndConfirm(dele);
ok('destravando a coleção, a revenda funciona', (await fetchAsset(e.umi, r18.endereco as never)).owner === outro.publicKey);

// Pix devolvido: o emissor cancela, e o número não renasce
await burn(e.umi, { asset: await fetchAsset(e.umi, r.endereco as never), collection: await fetchCollection(e.umi, col) }).sendAndConfirm(e.umi);
ok('Pix devolvido: o emissor cancela a carta', await recusa(() => fetchAsset(e.umi, r.endereco as never)));
ok('a cancelada não renasce com o mesmo número', await recusa(() => emitirCarta(e, ed, 17, outro.publicKey)));

ok('sem configuração, desligado', emissorDoAmbiente({}) === null && emissorDoAmbiente({ SOLANA_CARTAS_REDE: 'devnet' }) === null);
ok('chave malformada, desligado', emissorDoAmbiente({ SOLANA_CARTAS_REDE: 'devnet', SOLANA_CARTAS_CHAVE: '[1,2]' }) === null);

// A certidão da rede, na rede de verdade (só leitura).
const real = emissorDoAmbiente({ SOLANA_CARTAS_REDE: 'devnet', SOLANA_CARTAS_CHAVE: JSON.stringify([...chave.secretKey]) })!;
ok('confere a rede de teste', !(await recusa(() => conferirRede(real))));
ok('recusa achar que a rede de teste é a principal', await recusa(() => conferirRede({ ...real, rede: 'mainnet-beta' })));

console.log(`\ncusto: coleção ${(s0 - s1).toFixed(6)} SOL · carta ${(s1 - s2).toFixed(6)} SOL · 3.600 cartas ${((s1 - s2) * 3600 + (s0 - s1) * 4).toFixed(2)} SOL`);
console.log(falhas ? `❌ ${falhas} falharam` : '✅ tudo certo');
process.exit(falhas ? 1 : 0);
