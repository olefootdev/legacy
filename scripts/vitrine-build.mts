/** Monta a vitrine de uniformes em dist-vitrine/: o build da página + só os arquivos 3D que ela lê. */
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..');
execSync('npx vite build --config vite.vitrine.config.ts', { cwd: raiz, stdio: 'inherit' });
const de = path.join(raiz, 'public/partida3d'), para = path.join(raiz, 'dist-vitrine/partida3d');
mkdirSync(path.join(para, 'atletas'), { recursive: true });
cpSync(path.join(de, 'jogador.glb'), path.join(para, 'jogador.glb'));
for (const f of ['medio', 'forte', 'magro', 'goleiro']) for (const ext of ['gltf', 'bin']) cpSync(path.join(de, `atletas/${f}.${ext}`), path.join(para, `atletas/${f}.${ext}`));
// texturas: as que o corpo referencia e as que o uniforme pede (pele 1k, olhos, relevo, tecidos); sem as de 2k
mkdirSync(path.join(para, 'atletas/texturas'), { recursive: true });
for (const f of readdirSync(path.join(de, 'atletas/texturas'))) {
  if (/_2k\.|_1k\./.test(f)) continue;
  cpSync(path.join(de, 'atletas/texturas', f), path.join(para, 'atletas/texturas', f));
}
let total = 0, n = 0;
const somar = (d: string) => { for (const f of readdirSync(d)) { const p = path.join(d, f); const s = statSync(p); if (s.isDirectory()) somar(p); else { total += s.size; n++; } } };
somar(path.join(raiz, 'dist-vitrine'));
console.log(`vitrine: ${n} arquivos, ${(total / 1048576).toFixed(1)} MB em dist-vitrine/`);
