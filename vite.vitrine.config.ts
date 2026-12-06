/**
 * Vitrine de uniformes (src/vitrine/vitrine.ts): página solta, caminhos relativos.
 *   npm run vitrine:build   → dist-vitrine/ (com os corpos, as animações e as texturas)
 */
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  root: path.resolve(__dirname, 'vitrine'),
  base: './',
  publicDir: false,
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: { outDir: path.resolve(__dirname, 'dist-vitrine'), emptyOutDir: true, chunkSizeWarningLimit: 2000 },
});
