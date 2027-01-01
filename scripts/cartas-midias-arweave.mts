/**
 * Sobe imagem, vídeo e ficha das cartas do Lugano no Arweave, pelo Turbo (ArDrive), pago em SOL.
 *   npm i --no-save @ardrive/turbo-sdk@2.2.0        # só quem vai subir precisa
 *   npm run cartas:midias -- <pasta das mídias>                       # só monta e mostra as fichas
 *   npm run cartas:midias -- <pasta> <chave.json>                     # rede de TESTE (apaga em ~3 dias)
 *   npm run cartas:midias -- <pasta> <chave.json> --de-verdade        # 🔴 PARA SEMPRE, não apaga nem corrige
 * A pasta vem de `npm run gerar:midias-solana`. Guarda o que já subiu em enviados-*.json: repetir não paga de novo.
 * (O Irys, que a maioria dos tutoriais usa, parou de gravar no Arweave em 01/11/2026.)
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// A ficha é em português, seja qual for o idioma da máquina de quem sobe.
Object.defineProperty(globalThis, 'navigator', { value: { language: 'pt-BR', languages: ['pt-BR'] }, configurable: true });
const { nomeDaHabilidade, nomeDoAtributo, versoDoLugano } = await import('../src/album/lugano');
const EDICAO = { Prata: 1, Ouro: 2, Celeste: 3, Rara: 4 } as const;

const args = process.argv.slice(2), deVerdade = args.includes('--de-verdade');
const [pasta, arqChave] = args.filter((a) => !a.startsWith('--'));
if (!pasta) { console.error('falta a pasta das mídias'); process.exit(1); }

const FASES = [['revelacao', 'prata', 'Prata'], ['consolidacao', 'rara', 'Rara'], ['expansao', 'ouro', 'Ouro'], ['apice', 'celeste', 'Celeste']] as const;
const legenda = JSON.parse(readFileSync('legends/lugano/legend.json', 'utf8')).phases as {
  phase: string; title: string; initialSupply: number; entity: { name: string; pos: string; bio: string };
}[];

function ficha(fase: string, edicao: keyof typeof EDICAO, imagem: string, video: string) {
  const f = legenda.find((x) => x.phase === fase)!, v = versoDoLugano(EDICAO[edicao]);
  return {
    name: f.entity.name,
    symbol: 'OLECARTA',
    description: `${f.entity.bio} Edição numerada de ${f.initialSupply.toLocaleString('pt-BR')} cartas do Olefoot, parceria oficial com Diego Lugano.`,
    image: imagem,
    animation_url: video,
    external_url: 'https://game.olefoot.ai',
    attributes: [
      { trait_type: 'Edição', value: edicao }, { trait_type: 'Fase', value: f.title },
      { trait_type: 'Posição', value: f.entity.pos }, { trait_type: 'Total', value: String(f.initialSupply) },
      // O jogador: os mesmos números do verso da carta (npm run test:verso-lugano).
      { trait_type: 'Camisa', value: String(v.camisa) }, { trait_type: 'Estilo', value: v.tipo }, { trait_type: 'Força inicial', value: String(v.forca) },
      { trait_type: 'Bônus no time', value: `${v.time[0]} +${v.time[1]}` },
      ...v.habilidades.map((h) => ({ trait_type: 'Habilidade', value: nomeDaHabilidade(h) })),
      ...(Object.keys(v.attrs) as (keyof typeof v.attrs)[]).map((a) => ({ trait_type: nomeDoAtributo(a), value: String(v.attrs[a]) })),
    ],
    properties: { category: 'video', files: [{ uri: imagem, type: 'image/jpeg' }, { uri: video, type: 'video/mp4' }] },
  };
}

const bytes = FASES.flatMap(([, a]) => [`${pasta}/${a}.jpg`, `${pasta}/${a}.mp4`]);
for (const a of bytes) if (!existsSync(a)) { console.error('falta', a); process.exit(1); }
console.log(`${bytes.length} mídias · ${(bytes.reduce((s, a) => s + statSync(a).size, 0) / 1e6).toFixed(1)} MB`);
if (!arqChave) {
  for (const [fase, arq, ed] of FASES) console.log(JSON.stringify(ficha(fase, ed, `<${arq}.jpg>`, `<${arq}.mp4>`), null, 1));
  process.exit(0);
}

// O pacote fica fora do package.json: é grande e só este comando usa. TURBO_DIR = onde ele foi instalado.
const req = createRequire(pathToFileURL(`${process.env.TURBO_DIR ?? process.cwd()}/x.js`));
const { TurboFactory, OnDemandFunding } = await import(pathToFileURL(req.resolve('@ardrive/turbo-sdk')).href);
const { base58 } = createRequire(pathToFileURL(`${process.cwd()}/server/x.js`))('@metaplex-foundation/umi/serializers') as { base58: { deserialize(b: Uint8Array): [string, number] } };
const chave = Uint8Array.from(JSON.parse(readFileSync(arqChave, 'utf8')) as number[]);
if (chave.length !== 64) { console.error('chave malformada'); process.exit(1); }
const turbo = TurboFactory.authenticated({
  token: 'solana', privateKey: base58.deserialize(chave)[0],
  ...(deVerdade ? {} : {
    gatewayUrl: 'https://api.devnet.solana.com',
    paymentServiceConfig: { url: 'https://payment.services.ar-io.dev' }, uploadServiceConfig: { url: 'https://upload.services.ar-io.dev' },
  }),
});
const PORTAO = deVerdade ? 'https://arweave.net' : 'https://ar-io.dev';
const TETO_LAMPORTS = 20_000_000; // 0,02 SOL por arquivo: se o preço disparar, para em vez de pagar.
const livro = `${pasta}/enviados-${deVerdade ? 'arweave' : 'teste'}.json`;
const ja: Record<string, string> = existsSync(livro) ? JSON.parse(readFileSync(livro, 'utf8')) : {};

async function subir(rotulo: string, dados: Buffer, tipo: string): Promise<string> {
  const marca = createHash('sha256').update(dados).digest('hex');
  if (!ja[marca]) {
    const r = await turbo.upload({
      data: dados,
      dataItemOpts: { tags: [{ name: 'Content-Type', value: tipo }, { name: 'App-Name', value: 'Olefoot' }] },
      fundingMode: new OnDemandFunding({ maxTokenAmount: TETO_LAMPORTS }),
    });
    ja[marca] = r.id;
    writeFileSync(livro, JSON.stringify(ja, null, 1));
  }
  console.log(`${rotulo.padEnd(18)} ${PORTAO}/${ja[marca]}`);
  return `${PORTAO}/${ja[marca]}`;
}
const mapa: Record<string, string> = {};
for (const [fase, arq, ed] of FASES) {
  const img = await subir(`${arq}.jpg`, readFileSync(`${pasta}/${arq}.jpg`), 'image/jpeg');
  const vid = await subir(`${arq}.mp4`, readFileSync(`${pasta}/${arq}.mp4`), 'video/mp4');
  mapa[`legacy-lugano-${fase}`] = await subir(`${arq} ficha`, Buffer.from(JSON.stringify(ficha(fase, ed, img, vid))), 'application/json');
}
console.log(`\n${deVerdade ? 'Cole em PERMANENTE (server/src/lib/cartas/midias.ts)' : 'Teste, não vale para a rede de verdade'}:\n${JSON.stringify(mapa, null, 2)}`);
