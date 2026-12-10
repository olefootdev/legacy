/**
 * MOMENTOS 3D — empacota o boneco + SÓ os clipes usados num GLB (o que vai pro celular).
 *
 * Entrada (fora do git — conteúdo baixado da Adobe Mixamo pelo fundador):
 *   public/partida3d/mixamo/jogador.fbx
 *   public/partida3d/mixamo/Soccer Game Pack/*.fbx
 * Saída (no git): public/partida3d/jogador.glb
 * Saída FORA do git: public/partida3d/mixamo/epic.glb — os clipes da Epic (`unreal: true`), até a autorização dela.
 *
 * Limpa cada clipe: tira as trilhas dos dedos, as de escala e as de posição
 * (fora o quadril), e enxuga chaves redundantes. Rodar: npx tsx scripts/empacotar-mixamo.mts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as cloneEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CLIPES, TROCA_EPIC } from '../src/partida3d/clipesMixamo.ts';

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

/** Altura do quadril e do tornozelo no repouso (o esqueleto de cada FBX). */
const repouso = (o: THREE.Object3D) => {
  let h: THREE.Object3D | null = null, p: THREE.Object3D | null = null;
  o.traverse((x) => { if (!h && /Hips$/.test(x.name)) h = x; if (/LeftFoot$/.test(x.name)) p = x; });
  o.updateMatrixWorld(true);
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  (h as THREE.Object3D | null)?.getWorldPosition(a); (p as THREE.Object3D | null)?.getWorldPosition(b);
  return { quadril: a.y, pe: b.y };
};
const base = repouso(modelo);
const DEDOS = /(Thumb|Index|Middle|Ring|Pinky)\d/;

/**
 * Onda 3/5 (06/12) — ANIMAÇÃO DA EPIC: o FBX que a Unreal exporta depois do retarget Manny → X Bot
 * (OlefootUnreal/Scripts/anim/a02_retarget.py) vem com Z pra cima, ossos sem o prefixo "mixamorig" e o quadril
 * pendurado de outro jeito. Em vez de consertar eixo por eixo: retarget no MUNDO. A cada quadro, a rotação de
 * cada osso no mundo (Z→Y), relativa ao repouso dele, é aplicada ao repouso do mesmo osso no boneco; o local sai
 * dividindo pelo pai. O quadril leva junto a translação.
 */

/** `v` de um clipe no lugar: a velocidade do pé plantado pra trás, relativa ao quadril (até 2 cm acima do ponto mais baixo). */
function medirV(novo: THREE.AnimationClip, n = Math.round(novo.duration * 30) + 1): number {
  const cl = cloneEsqueleto(modelo); let pe: THREE.Object3D | null = null, qd: THREE.Object3D | null = null;
  cl.traverse((x) => { if (/LeftFoot$/.test(x.name)) pe = x; if (/Hips$/.test(x.name) && !qd) qd = x; });
  const m2 = new THREE.AnimationMixer(cl); m2.clipAction(novo).play();
  const vs: number[] = []; const amostras: { y: number; z: number; x: number }[] = [];
  for (let i = 0; i < n; i++) {
    m2.setTime(i / 30); cl.updateMatrixWorld(true);
    const p = (pe as unknown as THREE.Object3D).getWorldPosition(new THREE.Vector3()).sub((qd as unknown as THREE.Object3D).getWorldPosition(new THREE.Vector3()).setY(0));
    amostras.push({ y: (pe as unknown as THREE.Object3D).getWorldPosition(new THREE.Vector3()).y, z: p.z, x: p.x });
  }
  const yMin = Math.min(...amostras.map((a) => a.y));
  // (no plano: as diagonais e as de lado também; o sinal é o de "pra frente" — de costas sai negativo)
  for (let i = 1; i < n; i++) if (amostras[i]!.y < yMin + 2 && amostras[i - 1]!.y < yMin + 2) {
    const dz = amostras[i]!.z - amostras[i - 1]!.z, dx = amostras[i]!.x - amostras[i - 1]!.x;
    vs.push((dz > 0 && Math.abs(dz) > Math.abs(dx) ? -1 : 1) * Math.hypot(dx, dz) * 30 / 100);
  }
  vs.sort((x, y) => x - y);
  const v = vs[Math.floor(vs.length / 2)] ?? 0;
  // rumo do corpo no clipe (o contrário do pé plantado): 0° = frente (+Z), +90° = esquerda (+X)
  { let sx = 0, sz = 0; for (let i = 1; i < n; i++) if (amostras[i]!.y < yMin + 2 && amostras[i - 1]!.y < yMin + 2) { sx -= amostras[i]!.x - amostras[i - 1]!.x; sz -= amostras[i]!.z - amostras[i - 1]!.z; }
    console.log(`  ↳ rumo do corpo no clipe: ${(Math.atan2(sx, sz) * 180 / Math.PI).toFixed(0)}°`); }
  console.log(`  ↳ pé de apoio: v ≈ ${v.toFixed(2)} m/s (${vs.length} quadros com o pé baixo)`);
  return v;
}

const Z_PRA_Y = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
function daUnreal(o: THREE.Object3D, clip: THREE.AnimationClip, nome: string): THREE.AnimationClip {
  const ossosF = new Map<string, THREE.Object3D>();
  o.traverse((x) => { if ((x as THREE.Bone).isBone) ossosF.set(x.name.replace(/^mixamorig\d*:?/, ''), x); });
  const ossosA: THREE.Bone[] = [];
  // (o boneco tem os ossos repetidos, um esqueleto por malha: fica o primeiro de cada nome)
  const vistos = new Set<string>();
  modelo.traverse((x) => { if ((x as THREE.Bone).isBone && !vistos.has(x.name)) { vistos.add(x.name); ossosA.push(x as THREE.Bone); } });
  const curto = (b: THREE.Object3D) => b.name.replace(/^mixamorig\d*:?/, '');
  o.updateMatrixWorld(true); modelo.updateMatrixWorld(true);
  const qW = (x: THREE.Object3D) => x.getWorldQuaternion(new THREE.Quaternion());
  const restF = new Map([...ossosF].map(([k, b]) => [k, Z_PRA_Y.clone().multiply(qW(b))]));
  const restA = new Map(ossosA.map((b) => [curto(b), qW(b)]));
  const quadrilF = ossosF.get('Hips')!, quadrilA = ossosA.find((b) => curto(b) === 'Hips')!;
  const pRestF = quadrilF.getWorldPosition(new THREE.Vector3()).applyQuaternion(Z_PRA_Y);
  const pRestA = quadrilA.position.clone();
  const mx = new THREE.AnimationMixer(o); const ac = mx.clipAction(clip); ac.play();
  const n = Math.max(2, Math.round(clip.duration * 30) + 1);
  const tempos = new Float32Array(n);
  const valores = new Map(ossosA.map((b) => [curto(b), new Float32Array(n * 4)]));
  const posQ = new Float32Array(n * 3);
  const mundoA = new Map<string, THREE.Quaternion>();
  for (let i = 0; i < n; i++) {
    const t = Math.min(clip.duration, i / 30); tempos[i] = t;
    mx.setTime(t); o.updateMatrixWorld(true);
    mundoA.clear();
    for (const b of ossosA) {   // (o traverse dá pai antes do filho)
      const k = curto(b), f = ossosF.get(k);
      const paiW = b.parent && (b.parent as THREE.Bone).isBone ? mundoA.get(curto(b.parent))! : b.parent ? qW(b.parent) : new THREE.Quaternion();
      let w: THREE.Quaternion;
      if (f && restF.has(k)) {
        const atual = Z_PRA_Y.clone().multiply(qW(f));
        w = atual.multiply(restF.get(k)!.clone().invert()).multiply(restA.get(k)!);
      } else w = paiW.clone().multiply(b.quaternion);   // osso que a fonte não tem (dedos): fica no repouso
      mundoA.set(k, w);
      const local = paiW.clone().invert().multiply(w);
      valores.get(k)!.set([local.x, local.y, local.z, local.w], i * 4);
    }
    const p = quadrilF.getWorldPosition(new THREE.Vector3()).applyQuaternion(Z_PRA_Y).sub(pRestF).add(pRestA);
    posQ.set([p.x, p.y, p.z], i * 3);
  }
  const trilhas: THREE.KeyframeTrack[] = [new THREE.VectorKeyframeTrack('mixamorigHips.position', tempos, posQ)];
  for (const b of ossosA) trilhas.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, tempos, valores.get(curto(b))!));
  const desl = Math.hypot(posQ[(n - 1) * 3]! - posQ[0]!, posQ[(n - 1) * 3 + 2]! - posQ[2]!) / 100;
  console.log(`  ↳ da Unreal (retarget no mundo): ${n} quadros, quadril anda ${desl.toFixed(2)} m em ${clip.duration.toFixed(2)} s (${(desl / clip.duration).toFixed(2)} m/s), altura ${(posQ[1]! / 100).toFixed(2)}–${(Math.min(...Array.from({ length: n }, (_, i) => posQ[i * 3 + 1]!)) / 100).toFixed(2)} m`);
  const novo = new THREE.AnimationClip(nome, clip.duration, trilhas);
  medirV(novo, n);
  return novo;
}
const clipes: THREE.AnimationClip[] = [];
const faltando: string[] = [];
// GASP (06/12): os clipes que entram NO LUGAR dos do Mixamo quando o epic.glb existe (`epic_<papel>`, ver TROCA_EPIC).
type Def = (typeof CLIPES)[keyof typeof CLIPES];
const LISTA: [string, Def][] = [
  ...(Object.entries(CLIPES) as [string, Def][]).filter(([k]) => !process.env.SO_EPIC || CLIPES[k as keyof typeof CLIPES].unreal),
  ...Object.entries(TROCA_EPIC).map(([k, d]) => [`epic_${k}`, { ...d!, foraDoPack: true, opcional: true, unreal: true }] as [string, Def]),
];
for (const [nome, def] of LISTA) {
  const arq = def.foraDoPack ? join(raiz, `${def.arq}.fbx`) : join(raiz, 'Soccer Game Pack', `${def.arq}.fbx`);
  // Fase D: os clipes novos são opcionais — sem o arquivo, o jogo usa o substituto (ver clipesMixamo.ts).
  if (def.opcional && !existsSync(arq)) { faltando.push(`${nome} (${arq})`); continue; }
  const o = ld.parse(ab(arq), '');
  // Passado pelo Blender (novos/pack2): o esqueleto vem dentro de um nó "Armature" em escala 0,01 — neutraliza
  // (o quadril fica em cm, como no pack) e as trilhas dele saem.
  o.traverse((x) => { if (x.name === 'Armature') { x.scale.setScalar(1); x.position.set(0, 0, 0); x.quaternion.identity(); } });
  // Arquivo baixado "With Skin" traz um "Take 001" vazio junto: fica o clipe mais longo.
  let c = [...o.animations].sort((a, b) => b.duration - a.duration)[0]!;
  // Só o trecho que o jogo usa (as comemorações de 6–8 s pesam no celular).
  if (def.corte) c = THREE.AnimationUtils.subclip(c, nome, Math.round(def.corte[0] * 30), Math.round(Math.min(def.corte[1], c.duration) * 30), 30);
  c.name = nome;
  if (def.unreal) c = daUnreal(o, c, nome);
  // Baixado "Without Skin" fora do pack, o esqueleto vem com outro prefixo (mixamorig5:Hips): sem traduzir,
  // nenhuma trilha encaixa no boneco e o clipe sai vazio (o exportador só avisa).
  for (const t of c.tracks) t.name = t.name.replace(/^mixamorig\d+/, 'mixamorig');
  c.tracks = c.tracks.filter((t) => !t.name.startsWith('Armature.') && !/_end\./i.test(t.name));
  if (process.env.TRILHAS && def.arq.includes('pack2/')) console.log(c.tracks.map((t) => t.name).join(' '));
  c.tracks = c.tracks.filter((t) => !DEDOS.test(t.name) && !t.name.endsWith('.scale') && (!t.name.endsWith('.position') || t.name.endsWith('Hips.position')));
  const hp = c.tracks.find((t) => t.name.endsWith('Hips.position'));
  // Esqueleto de outro tamanho (os baixados fora do pack: perna 81 cm × 95,5 do boneco): a altura do quadril
  // é remapeada pela perna, senão o boneco anda 15 cm afundado (joelho dobrado). A `v` do clipe em
  // clipesMixamo.ts já está na escala do boneco.
  const r = repouso(o);
  const perna = (base.quadril - base.pe) / Math.max(1, r.quadril - r.pe);
  // (novos/pack2 é o próprio pack passado pelo Blender: o mesmo esqueleto — o "repouso" dele é o 1º quadro da animação)
  if (hp && Math.abs(perna - 1) > 0.02 && !def.arq.includes('pack2/') && !def.unreal) {
    for (let i = 1; i < hp.values.length; i += 3) hp.values[i] = (hp.values[i]! - r.pe) * perna + base.pe;
    console.log(`  ↳ esqueleto de outro tamanho: quadril reescalado ×${perna.toFixed(3)}`);
  }
  // (F8 onda 4, 10/12: o andar do Mixamo baixado COM deslocamento — `balanco` — também: zerado, o balanço do quadril
  // de lado a lado ia pro pé apoiado)
  if (hp && (def.unreal || def.balanco) && !def.manterRaiz && def.contato === undefined) {
    // Da Unreal (GASP, 06/12): o quadril vem RELATIVO À RAIZ (a raiz anda lisa; o quadril balança e avança/recua a
    // cada passada em volta dela). Zerar como no Mixamo jogava esse balanço no pé apoiado — ele patinava os
    // centímetros do balanço. Fica o balanço; sai só a tendência (algum deslocamento que tenha vazado pro quadril),
    // em linha reta do 1º ao último quadro — o laço continua fechado.
    // (o último quadro do FBX volta pro começo — o laço fecha com um salto: a reta sai dos quadros ANTES do salto,
    // por mínimos quadrados, e o que vem depois do salto repete o começo)
    const k = hp.values.length / 3;
    let j = k;
    for (let i = 1; i < k; i++) if (Math.hypot(hp.values[i * 3]! - hp.values[i * 3 - 3]!, hp.values[i * 3 + 2]! - hp.values[i * 3 - 1]!) > 50) { j = i; break; }
    const reta = (o: number) => {
      let st = 0, sv = 0, stt = 0, stv = 0;
      for (let i = 0; i < j; i++) { const t = hp.times[i]!, v = hp.values[i * 3 + o]!; st += t; sv += v; stt += t * t; stv += t * v; }
      const b = j > 1 ? (j * stv - st * sv) / Math.max(1e-9, j * stt - st * st) : 0;
      return { a: (sv - b * st) / j, b };
    };
    if (process.env.VER_SALTO) console.log(`  ↳ salto do quadril no quadro ${j} de ${k} (t = ${hp.times[j] ?? -1} / ${hp.times[k - 1]})`);
    const rx = reta(0), rz = reta(2);
    const res = new Float32Array(j * 2);
    for (let i = 0; i < j; i++) { const t = hp.times[i]!; res[i * 2] = hp.values[i * 3]! - rx.a - rx.b * t; res[i * 2 + 1] = hp.values[i * 3 + 2]! - rz.a - rz.b * t; }
    for (let i = 0; i < k; i++) { const r = i < j ? i : (i - j) % j; hp.values[i * 3] = res[r * 2]!; hp.values[i * 3 + 2] = res[r * 2 + 1]!; }
    { let mx = 0, salto = 0; for (let i = 0; i < k; i++) { mx = Math.max(mx, Math.hypot(hp.values[i * 3]!, hp.values[i * 3 + 2]!)); if (i) salto = Math.max(salto, Math.hypot(hp.values[i * 3]! - hp.values[i * 3 - 3]!, hp.values[i * 3 + 2]! - hp.values[i * 3 - 1]!)); }
      console.log(`  ↳ balanço do quadril em volta da raiz: até ${mx.toFixed(1)} cm (maior passo entre quadros ${salto.toFixed(1)} cm)`); }
  } else if (hp) {
    // (golpe da Unreal — viradas, frenagem —: o quadril traz o deslocamento inteiro; sai, como no Mixamo, e o jogo
    // devolve o que o clipe anda pelo pé plantado — andarDoClipe)
    const x0 = hp.values[0]!, z0 = hp.values[2]!;
    for (let i = 0; i < hp.values.length; i += 3) {
      hp.values[i] = def.manterRaiz ? hp.values[i]! - x0 : 0;
      hp.values[i + 2] = def.manterRaiz ? hp.values[i + 2]! - z0 : 0;
    }
  }
  // Laço da Unreal: o FBX traz UM QUADRO A MAIS depois do fim do laço (o GASP tem 2,0 s; o FBX 2,033 — o último
  // quadro já é o 2º do laço seguinte, com o quadril "voltando"). Tocado inteiro, a cada volta o corpo repetia um
  // quadro: na disparada o pé apoiado saltava ~30 cm uma vez por laço. Sai o último quadro.
  if (def.unreal && !def.contato) { c.duration = Math.round((c.duration - 1 / 30) * 30) / 30; c.trim(); }
  if (process.env.MEDIR_V && def.v) medirV(c);
  if (process.env.VER_YAW && def.contato !== undefined && def.unreal) {
    const tr = c.tracks.find((t) => t.name.endsWith('Hips.quaternion'))!, hpx = c.tracks.find((t) => t.name.endsWith('Hips.position'))!;
    const q = new THREE.Quaternion(), v = new THREE.Vector3(); const lin: string[] = [];
    let ant = 0, acc = 0;
    for (let i = 0; i < tr.times.length; i++) { q.fromArray(tr.values, i * 4); v.set(0, 0, 1).applyQuaternion(q); const y = Math.atan2(v.x, v.z) * 180 / Math.PI; acc = i ? acc + (((y - ant + 540) % 360) - 180) : y; ant = y;
      if (i % 6 === 0) lin.push(`${tr.times[i]!.toFixed(1)}:${acc.toFixed(0)}°/${(hpx.values[i * 3]! / 100).toFixed(2)},${(hpx.values[i * 3 + 2]! / 100).toFixed(2)}`); }
    console.log(`  ↳ YAW ${nome} ${c.duration.toFixed(2)}s  ${lin.join(' ')}`);
  }
  for (const t of c.tracks) t.optimize();
  clipes.push(c);
  console.log(`${nome.padEnd(14)} ${def.arq.padEnd(28)} ${c.duration.toFixed(2)}s  ${c.tracks.length} trilhas`);
}

const daEpic = new Set(LISTA.filter(([, d]) => d.unreal).map(([k]) => k));
const exportar = (anims: THREE.AnimationClip[]) => new Promise<ArrayBuffer>((ok, erro) =>
  new GLTFExporter().parse(modelo, (r) => ok(r as ArrayBuffer), erro, { binary: true, animations: anims, onlyVisible: false }),
);
const epic = clipes.filter((c) => daEpic.has(c.name));
const glb = await exportar(clipes.filter((c) => !daEpic.has(c.name)));
if (!process.env.SO_EPIC) writeFileSync('public/partida3d/jogador.glb', Buffer.from(glb));
if (epic.length) {
  const g2 = await exportar(epic);
  writeFileSync('public/partida3d/mixamo/epic.glb', Buffer.from(g2));
  console.log(`public/partida3d/mixamo/epic.glb (fora do git) — ${(g2.byteLength / 1024 / 1024).toFixed(2)} MB: ${epic.map((c) => c.name).join(', ')}`);
}
if (faltando.length) console.log(`\nopcionais ausentes (o jogo usa o substituto):\n  ${faltando.join('\n  ')}`);
console.log(`\npublic/partida3d/jogador.glb — ${(glb.byteLength / 1024 / 1024).toFixed(2)} MB, ${clipes.length} clipes`);
