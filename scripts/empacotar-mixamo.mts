/**
 * MOMENTOS 3D — empacota o boneco + SÓ os clipes usados num GLB (o que vai pro celular).
 *
 * Entrada (fora do git — conteúdo baixado da Adobe Mixamo pelo fundador):
 *   public/partida3d/mixamo/jogador.fbx
 *   public/partida3d/mixamo/Soccer Game Pack/*.fbx
 * Saída (no git): public/partida3d/jogador.glb
 *
 * Limpa cada clipe: tira as trilhas dos dedos, as de escala e as de posição
 * (fora o quadril), e enxuga chaves redundantes. Rodar: npx tsx scripts/empacotar-mixamo.mts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLIPES } from '../src/partida3d/clipesMixamo.ts';

// O exportador binário usa FileReader (só existe no navegador).
(globalThis as unknown as { FileReader: unknown }).FileReader = class {
  result: ArrayBuffer | string | null = null;
  onloadend: (() => void) | null = null;
  readAsArrayBuffer(b: Blob) { void b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); }
  readAsDataURL(b: Blob) { void b.arrayBuffer().then((r) => { this.result = `data:${b.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend?.(); }); }
};

const raiz = 'public/partida3d/mixamo';
const ab = (p: string) => { const b = readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const ld = new FBXLoader();
const modelo = ld.parse(ab(join(raiz, 'jogador.fbx')), '');
modelo.animations = [];
// O FBXLoader entrega um vértice por canto de triângulo: indexa (÷ ~6 no tamanho),
// tira UV (o uniforme é pintado por região, sem textura) e troca o material pelo padrão do glTF.
modelo.traverse((o) => {
  const m = o as THREE.SkinnedMesh;
  if (!m.isSkinnedMesh) return;
  const g = m.geometry;
  g.deleteAttribute('uv');
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
  g.clearGroups();
  const antes = g.attributes.position!.count;
  m.geometry = mergeVertices(g, 1e-3);
  m.material = new THREE.MeshStandardMaterial({ name: m.name });
  console.log(`${m.name}: ${antes} → ${m.geometry.attributes.position!.count} vértices`);
});

const DEDOS = /(Thumb|Index|Middle|Ring|Pinky)\d/;
const clipes: THREE.AnimationClip[] = [];
for (const [nome, def] of Object.entries(CLIPES)) {
  const o = ld.parse(ab(def.foraDoPack ? join(raiz, `${def.arq}.fbx`) : join(raiz, 'Soccer Game Pack', `${def.arq}.fbx`)), '');
  // Arquivo baixado "With Skin" traz um "Take 001" vazio junto: fica o clipe mais longo.
  const c = [...o.animations].sort((a, b) => b.duration - a.duration)[0]!;
  c.name = nome;
  c.tracks = c.tracks.filter((t) => !DEDOS.test(t.name) && !t.name.endsWith('.scale') && (!t.name.endsWith('.position') || t.name.endsWith('Hips.position')));
  const hp = c.tracks.find((t) => t.name.endsWith('Hips.position'));
  if (hp) {
    const x0 = hp.values[0]!, z0 = hp.values[2]!;
    for (let i = 0; i < hp.values.length; i += 3) {
      hp.values[i] = def.manterRaiz ? hp.values[i]! - x0 : 0;
      hp.values[i + 2] = def.manterRaiz ? hp.values[i + 2]! - z0 : 0;
    }
  }
  for (const t of c.tracks) t.optimize();
  clipes.push(c);
  console.log(`${nome.padEnd(14)} ${def.arq.padEnd(28)} ${c.duration.toFixed(2)}s  ${c.tracks.length} trilhas`);
}

const glb = await new Promise<ArrayBuffer>((ok, erro) =>
  new GLTFExporter().parse(modelo, (r) => ok(r as ArrayBuffer), erro, { binary: true, animations: clipes, onlyVisible: false }),
);
writeFileSync('public/partida3d/jogador.glb', Buffer.from(glb));
console.log(`\npublic/partida3d/jogador.glb — ${(glb.byteLength / 1024 / 1024).toFixed(2)} MB, ${clipes.length} clipes`);
