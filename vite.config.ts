import {cloudflare} from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

/** Raiz do projeto (vite.config na raiz) — evita `loadEnv(mode, '.')` quando o cwd não é a raiz. */
const rootDir = path.resolve(__dirname);

/**
 * Preload de env para quem lê `process.env` (plugins, wrangler) — SEM as chaves
 * `VITE_*`, de propósito.
 *
 * O Vite PRIORIZA `VITE_*` que já esteja em `process.env` sobre os arquivos
 * `.env`, porque assume que veio inline do deploy. Então injetar o `.env` aqui
 * fazia o `.env` cru vencer o `.env.development`: no dev local a Partida Rápida
 * chamava o backend de PRODUÇÃO (Railway) e dava "motor offline", sem jeito de
 * resolver reiniciando nem limpando cache. Quem manda nas `VITE_*` é o
 * `loadEnv` do Vite, com a ordem dele: `.env.[mode].local` > `.env.[mode]` >
 * `.env.local` > `.env` — e env inline de verdade continua vencendo todas.
 */
function preloadSemVite(arquivo: string, override: boolean): void {
  if (!fs.existsSync(arquivo)) return;
  for (const [chave, valor] of Object.entries(dotenv.parse(fs.readFileSync(arquivo)))) {
    if (chave.startsWith('VITE_')) continue;
    if (override || process.env[chave] === undefined) process.env[chave] = valor;
  }
}

/**
 * O que NÃO pode ir pro ar, mesmo estando em public/ nesta máquina: o corpo comprado (licença de terceiros), os FBX crus do
 * Mixamo (proibido redistribuir) e os corpos antigos, que trazem um corte marcado AGPL3. Vale pra qualquer build e confere.
 */
// VITE_CORPO=john (publicar.yml, com a arte do repositório privado olefootdev/olefoot-arte): o JOHN vai pro ar — licença
// conferida pelo fundador em 11/12; o arquivo publicado já vem sem o corte culturalibre. Fora isso, o corpo comprado fica.
const NAO_PUBLICA = process.env.VITE_CORPO === 'john'
  ? /^partida3d\/mixamo(\/|$)|^partida3d\/comprado\/digital\/forma_img_|_900\.|^partida3d\/atletas\/[^/]+\.(gltf|bin)$|culturalibre_hair_02|(^|\/)\.DS_Store$/
  : /^partida3d\/(comprado|mixamo)(\/|$)|^partida3d\/atletas\/[^/]+\.(gltf|bin)$|culturalibre_hair_02|(^|\/)\.DS_Store$/;
function soOQuePodePublicar() {
  let saida = '';
  return {
    name: 'so-o-que-pode-publicar',
    apply: 'build' as const,
    configResolved(c: { root: string; build: { outDir: string } }) { saida = path.resolve(c.root, c.build.outDir); },
    closeBundle() {
      const limpa = (dir: string): void => {
        if (!fs.existsSync(dir)) return;
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          const f = path.join(dir, e.name), rel = path.relative(saida, f).split(path.sep).join('/');
          if (NAO_PUBLICA.test(rel)) { fs.rmSync(f, { recursive: true }); continue; }
          if (e.isDirectory()) limpa(f);
        }
      };
      limpa(saida);
    },
  };
}

export default defineConfig(() => {
  preloadSemVite(path.join(rootDir, '.env'), false);
  preloadSemVite(path.join(rootDir, '.env.local'), true);
  return {
    plugins: [cloudflare(), react(), tailwindcss(), soOQuePodePublicar()],
    root: rootDir,
    envDir: rootDir,
    resolve: {
      alias: {
        '@': path.join(rootDir, 'src'),
      },
      // Resolver .tsx/.ts antes de .js. Evita que artefatos compilados
      // (src/**/*.js não-rastreados gerados por tsc) sejam servidos no
      // lugar do source TS — produzia "Failed to parse source for import".
      extensions: ['.mjs', '.mts', '.ts', '.tsx', '.jsx', '.js', '.json'],
    },
    server: {
      // Porta padrão Vite (evita confusão com 5173 vs 3000). strictPort: false tenta a seguinte se ocupada.
      port: 5173,
      strictPort: false,
      // localhost evita falhas em ambientes onde listar interfaces (0.0.0.0) rebenta; para LAN: `npm run dev -- --host 0.0.0.0`
      host: 'localhost',
      watch: {
        ignored: [
          '**/.wrangler/**',
          '**/dist/**',
          '**/coverage/**',
          '**/playwright-report/**',
          // O motor Python, a bancada, os documentos e os scripts não entram no navegador: sem isto, salvar um .py
          // recarregava a página e jogava fora a partida em andamento (06/12, Etapa 0). `server/src` segue observado
          // (o placar é compartilhado com o cliente).
          '**/*.py',
          '**/*.md',
          '**/server/smartfield/**',
          '**/scripts/**',
        ],
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
    preview: {
      port: 4173,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('yuka')) return 'yuka';
            if (id.includes('motion')) return 'motion';
            if (id.includes('lucide-react')) return 'lucide';
            if (id.includes('@supabase')) return 'supabase';
            if (id.includes('react-router')) return 'router';
            if (id.includes('react-dom')) return 'react-dom';
            if (id.includes('/react/')) return 'react';
          },
        },
      },
      chunkSizeWarningLimit: 5500,
    },
  };
});
