/** Hora do contato de um clipe baixado: o pico de velocidade da ponta do pé (ou da cabeça), por FK. npx tsx scripts/contato-clipe.mts <arquivo.fbx> [Head] */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
const b = readFileSync(process.argv[2]!);
const o = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
const c = [...o.animations].sort((x, y) => y.duration - x.duration)[0]!;
const m = new THREE.AnimationMixer(o); const a = m.clipAction(c); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play();
const ossos = (process.argv[3] ? [process.argv[3]] : ['LeftToeBase', 'RightToeBase']).map((n) => { let r: THREE.Object3D | null = null; o.traverse((x) => { if (!r && x.name.endsWith(n)) r = x; }); return r! as THREE.Object3D; });
const n = Math.floor(c.duration * 30) - 1; let antes: THREE.Vector3[] = []; const picos: [number, number, string][] = [];
for (let i = 0; i <= n; i++) {
  m.setTime(i / 30); o.updateMatrixWorld(true);
  const ps = ossos.map((x) => x.getWorldPosition(new THREE.Vector3()));
  if (i) ps.forEach((p, k) => picos.push([p.distanceTo(antes[k]!) * 30 / 100, i / 30, `${ossos[k]!.name.split(':').pop()} y=${(p.y / 100).toFixed(2)}`]));
  antes = ps;
}
picos.sort((x, y) => y[0] - x[0]);
console.log(picos.slice(0, 5).map(([v, t, s]) => `${v.toFixed(1)} m/s @${t.toFixed(2)}s ${s}`).join('\n'));
