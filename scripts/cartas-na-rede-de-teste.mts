/**
 * Emite de verdade na REDE DE TESTE da Solana (sem valor) uma Celeste nº 1, para ver no explorador.
 * Uso: npm run cartas:rede-de-teste -- <arquivo-da-chave-de-teste.json> [carteira-destino]
 * Com `--ficha=<link>`, troca a ficha da coleção e das nº 1 e 2 (provar as mídias de teste).
 * Só devnet. A conta precisa de ~0,05 SOL de teste (https://faucet.solana.com).
 */
import { readFileSync } from 'node:fs';
import { conferirRede, emissorDoAmbiente, emitirCarta, enderecoDaColecao, trocarFicha } from '../server/src/lib/cartas/naRede.js';

const link = process.argv.find((a) => a.startsWith('--ficha='))?.slice(8);
const [arq, destino] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!arq) { console.error('falta o arquivo da chave de teste'); process.exit(1); }
const e = emissorDoAmbiente({ SOLANA_CARTAS_REDE: 'devnet', SOLANA_CARTAS_CHAVE: readFileSync(arq, 'utf8') });
if (!e) { console.error('chave malformada'); process.exit(1); }
await conferirRede(e);
const quem = String(e.umi.identity.publicKey);
const saldo = Number((await e.umi.rpc.getBalance(e.umi.identity.publicKey)).basisPoints) / 1e9;
console.log(`emissor ${quem} · ${saldo} SOL de teste`);
if (saldo < 0.02) { console.log('sem saldo: peça em https://faucet.solana.com para o endereço acima'); process.exit(1); }
const ed = { carta: 'legacy-lugano-apice', nome: 'Lugano CELESTE', total: 95 };
const r = await emitirCarta(e, ed, 1, destino ?? quem);
const ver = (x: string) => `https://explorer.solana.com/address/${x}?cluster=devnet`;
console.log(`coleção ${ver(enderecoDaColecao(e, ed.carta).publicKey)}\ncarta   ${ver(r.endereco)}\n${r.assinatura ?? 'já existia'}`);

if (link) console.log('ficha trocada:', (await trocarFicha(e, ed.carta, [1, 2], link)).length, 'transações');
