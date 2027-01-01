/**
 * As mídias das cartas do Lugano para a Solana (docs/CARTAS-NA-SOLANA.md): imagem e vídeo de cada fase.
 * Uso: npm run gerar:midias-solana -- <pasta-de-saida> [celeste prata rara ouro] [--so-imagem]
 * Quadradas, porque a grade das carteiras é quadrada. O número NÃO aparece: a imagem serve a edição inteira.
 * A saída é arte: vai para o repositório privado, nunca para este.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2), soImagem = args.includes('--so-imagem');
const [saida, ...quais] = args.filter((a) => !a.startsWith('--'));
if (!saida) { console.error('falta a pasta de saída'); process.exit(1); }
const fases = JSON.parse(readFileSync('legends/lugano/legend.json', 'utf8')).phases;
// nivel = o nível do Álbum que dá aquela edição (album.ts); fundo = o tom atrás da carta.
const CARTAS = {
  prata: { fase: 'revelacao', fundo: '#3a3b3e' }, rara: { fase: 'consolidacao', fundo: '#232a5c' },
  ouro: { fase: 'expansao', fundo: '#4a3a12' }, celeste: { fase: 'apice', fundo: '#1f4a68' },
};
const ED = { prata: 1, ouro: 2, celeste: 3, rara: 4 };
const LINHA = { prata: 'O Capitão', rara: 'O Campeão', ouro: 'O Xerife', celeste: 'La Celeste' };
const QUADROS = 180, FPS = 30, LADO_V = 1080, LADO_I = 1600, PORTA = 5198;

const vite = spawn('npx', ['vite', '--port', String(PORTA), '--strictPort'], { stdio: 'ignore', detached: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
mkdirSync(saida, { recursive: true });
const t0 = Date.now();

async function pagina(nome) {
  const c = CARTAS[nome], total = fases.find((f) => f.phase === c.fase).initialSupply;
  const p = await b.newPage({ locale: 'pt-BR' });
  await p.routeWebSocket('**', () => {}); // arquivo editado durante a gravação não recarrega a página
  for (let i = 0; ; i++) { try { await p.goto(`http://localhost:${PORTA}/favicon`, { waitUntil: 'domcontentloaded' }); break; } catch (e) { if (i > 40) throw e; await p.waitForTimeout(500); } }
  await p.setContent('<link rel="stylesheet" href="/src/index.css"><body></body>');
  await p.evaluate(async ([ed, total, linha, fundo]) => {
    await import('/src/index.css');
    document.fonts.add(await new FontFace('Pirata One', 'url(/node_modules/@fontsource/pirata-one/files/pirata-one-latin-400-normal.woff2)').load());
    await Promise.all(['Anton', 'Pirata One'].map((f) => document.fonts.load(`80px "${f}"`)));
    // Sem a fonte da marca a carta sai com letra genérica: melhor não sair.
    for (const f of ['Anton', 'Pirata One']) if (![...document.fonts].some((x) => x.family.replace(/"/g, '') === f && x.status === 'loaded')) throw new Error(`fonte ${f} não carregou`);
    const { criarMotor } = await import('/src/album/cartao3d.ts');
    const { edicaoDe, LUGANO } = await import('/src/album/album.ts');
    const nivel = [1, 2, 3, 4].find((k) => edicaoDe(LUGANO, k) === ed);
    const cv = document.createElement('canvas'), m = criarMotor(cv, true);
    await m.mostrar({ n: LUGANO, nivel, missao: false, edicao: { total, linha } });
    const q = document.createElement('canvas'), x = q.getContext('2d');
    window.quadro = async (pose, lado, tipo) => {
      q.width = q.height = lado;
      const g = x.createRadialGradient(lado / 2, lado * 0.46, lado * 0.05, lado / 2, lado / 2, lado * 0.75);
      g.addColorStop(0, fundo); g.addColorStop(1, '#0d0d0c'); x.fillStyle = g; x.fillRect(0, 0, lado, lado);
      m.pintar(pose, lado, lado); x.drawImage(cv, 0, 0);
      const bl = await new Promise((r) => q.toBlob(r, tipo, 0.95));
      return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(bl); });
    };
  }, [ED[nome], total, LINHA[nome], c.fundo]);
  return p;
}
const grava = async (p, pose, lado, tipo, arq) => writeFileSync(arq, Buffer.from(await p.evaluate(([a, l, t]) => window.quadro(a, l, t), [pose, lado, tipo]), 'base64'));

/** 6 s em volta: balança de frente, dá a volta inteira mostrando o verso, e o último quadro emenda no primeiro. */
function pose(i) {
  const p = i / QUADROS, suave = (v) => v * v * (3 - 2 * v), entre = (a, z) => Math.min(1, Math.max(0, (p - a) / (z - a)));
  const volta = Math.PI * (suave(entre(0.3, 0.45)) + suave(entre(0.65, 0.8)));
  return { ry: volta + Math.sin(p * 4 * Math.PI) * 0.3, rx: Math.sin(p * 2 * Math.PI) * 0.1, t: 1.2 + Math.sin(p * 2 * Math.PI) * 1.5 };
}
try {
  await Promise.all((quais.length ? quais : Object.keys(CARTAS)).map(async (nome) => {
    const p = await pagina(nome);
    await grava(p, { ry: -0.14, rx: 0.04, t: 1.2 }, LADO_I, 'image/jpeg', `${saida}/${nome}.jpg`);
    if (args.includes('--prova')) await grava(p, pose(99), 1080, 'image/jpeg', `${saida}/${nome}-verso.jpg`);
    if (!soImagem) {
      const tmp = `${saida}/.q-${nome}`; mkdirSync(tmp, { recursive: true });
      for (let i = 0; i < QUADROS; i++) await grava(p, pose(i), LADO_V, 'image/jpeg', `${tmp}/${String(i).padStart(3, '0')}.jpg`);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${tmp}/%03d.jpg`, '-c:v', 'libx264', '-crf', '20', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${saida}/${nome}.mp4`]);
      rmSync(tmp, { recursive: true });
    }
    console.log(nome, 'pronta', Math.round((Date.now() - t0) / 1000), 's');
  }));
} finally { await b.close(); process.kill(-vite.pid); }
