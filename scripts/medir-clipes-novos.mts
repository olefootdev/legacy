/**
 * Mede os clipes baixados (public/partida3d/mixamo/novos/, fora do git) direto das trilhas do quadril e dos pés:
 * duração, giro do quadril (yaw) e quando ele acontece, deslocamento da raiz, velocidade média, pico do pé e da cabeça.
 * Rodar: npx tsx scripts/medir-clipes-novos.mts [nome ...]
 */
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
const dir = process.env.PASTA ?? 'public/partida3d/mixamo/novos';
const ab = (p: string) => { const b = readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const so = process.argv.slice(2);
const yawDe = (q: THREE.Quaternion) => { const v = new THREE.Vector3(0, 0, 1).applyQuaternion(q); return Math.atan2(v.x, v.z) * 180 / Math.PI; };
for (const f of readdirSync(dir).filter((x) => x.endsWith('.fbx'))) {
  const nome = f.replace('.fbx', '');
  if (so.length && !so.includes(nome)) continue;
  const o = new FBXLoader().parse(ab(`${dir}/${f}`), '');
  const c = [...o.animations].sort((a, b) => b.duration - a.duration)[0]!;
  const tr = (s: string) => c.tracks.find((t) => t.name.endsWith(s));
  const hp = tr('Hips.position'), hq = tr('Hips.quaternion');
  if (!hp || !hq) { console.log(nome, 'sem trilha do quadril', c.tracks.slice(0, 3).map((t) => t.name)); continue; }
  const ip = hp.createInterpolant(), iq = hq.createInterpolant();
  const n = Math.round(c.duration * 30);
  const yaw: number[] = [], px: number[] = [], pz: number[] = [], py: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = Math.min(c.duration, (c.duration * i) / n);
    const p = ip.evaluate(t); px.push(p[0]! / 100); py.push(p[1]! / 100); pz.push(p[2]! / 100);
    const q = iq.evaluate(t); yaw.push(yawDe(new THREE.Quaternion(q[0], q[1], q[2], q[3])));
  }
  let acc = 0; const accs = [0];
  for (let i = 1; i < yaw.length; i++) { let d = yaw[i]! - yaw[i - 1]!; while (d > 180) d -= 360; while (d < -180) d += 360; acc += d; accs.push(acc); }
  const quando = (fr: number) => accs.findIndex((a) => Math.abs(a) >= Math.abs(acc) * fr) / 30;
  const dx = px[n]! - px[0]!, dz = pz[n]! - pz[0]!, d = Math.hypot(dx, dz);
  // velocidade do quadril por trecho de 0,2 s (frenagem: começa rápido, acaba parado)
  const v = (a: number, b: number) => Math.hypot(px[b]! - px[a]!, pz[b]! - pz[a]!) / ((b - a) / 30);
  const k = Math.min(6, n);
  console.log(`${nome.padEnd(15)} ${c.duration.toFixed(2)}s  giro ${acc.toFixed(0).padStart(5)}° (10% ${quando(0.1).toFixed(2)}s, 90% ${quando(0.9).toFixed(2)}s)  desl ${d.toFixed(2)} m (x ${dx.toFixed(2)} z ${dz.toFixed(2)})  v ${(d / c.duration).toFixed(2)} m/s  v início ${v(0, k).toFixed(2)} fim ${v(n - k, n).toFixed(2)}  quadril y ${Math.min(...py).toFixed(2)}@${(py.indexOf(Math.min(...py)) / 30).toFixed(2)}s–${Math.max(...py).toFixed(2)}@${(py.indexOf(Math.max(...py)) / 30).toFixed(2)}s  yaw0 ${yaw[0]!.toFixed(0)}`);
}
