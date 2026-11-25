/**
 * ATLETA 3D — redireciona um clipe do X Bot (Mixamo) pro esqueleto do atleta (MPFB "mixamo").
 *
 * Os dois esqueletos têm os mesmos nomes de osso e estão em pose T no repouso,
 * mas os eixos locais de cada osso diferem. Então o redirecionamento é pela
 * rotação NO MUNDO: para cada quadro,
 *     mundoDestino = mundoOrigem(t) · mundoOrigemRepouso⁻¹ · mundoDestinoRepouso
 * e o local sai dividindo pelo pai já redirecionado. O quadril anda o que o
 * quadril da origem andou, na escala da altura do quadril de cada um.
 */
import * as THREE from 'three';

const ehOsso = (o: THREE.Object3D): o is THREE.Bone => (o as THREE.Bone).isBone === true;

function ossos(raiz: THREE.Object3D): Map<string, THREE.Bone> {
  const m = new Map<string, THREE.Bone>();
  raiz.traverse((o) => { if (ehOsso(o)) m.set(o.name, o); });
  return m;
}

const _p = new THREE.Vector3(), _s = new THREE.Vector3();
const qMundo = (o: THREE.Object3D, q = new THREE.Quaternion()) => { o.matrixWorld.decompose(_p, q, _s); return q; };

/**
 * Uma cópia da origem por cena (clonar o X Bot a cada clipe custava mais que redirecionar),
 * com o repouso local de cada osso guardado pra voltar a ele antes de cada clipe.
 */
const copias = new WeakMap<THREE.Object3D, { raiz: THREE.Object3D; repouso: [THREE.Object3D, THREE.Vector3, THREE.Quaternion, THREE.Vector3][] }>();
function copiaDaOrigem(origemCena: THREE.Object3D): THREE.Object3D {
  let c = copias.get(origemCena);
  if (!c) {
    const raiz = origemCena.clone(true);
    const repouso: [THREE.Object3D, THREE.Vector3, THREE.Quaternion, THREE.Vector3][] = [];
    raiz.traverse((o) => repouso.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
    c = { raiz, repouso };
    copias.set(origemCena, c);
  }
  for (const [o, p, q, e] of c.repouso) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(e); }
  return c.raiz;
}
const pMundo = (o: THREE.Object3D, p = new THREE.Vector3()) => p.setFromMatrixPosition(o.matrixWorld);

export interface Esqueleto { raiz: THREE.Object3D }

/**
 * `origem`/`destino`: as cenas (em repouso) do X Bot e do atleta. A origem é
 * clonada pra amostrar o clipe; o destino só é lido.
 */
export function redirecionarClipe(clip: THREE.AnimationClip, origemCena: THREE.Object3D, destinoCena: THREE.Object3D): THREE.AnimationClip {
  const it = redirecionar(clip, origemCena, destinoCena);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}

/**
 * O mesmo, aos poucos: devolve o controle ao navegador a cada `fatiaMs` (a partida 2D
 * continua lisa enquanto o 3D se prepara — um clipe inteiro de uma vez travava até 180 ms).
 */
export async function redirecionarClipeAosPoucos(clip: THREE.AnimationClip, origemCena: THREE.Object3D, destinoCena: THREE.Object3D, fatiaMs = 8): Promise<THREE.AnimationClip> {
  const it = redirecionar(clip, origemCena, destinoCena);
  let t = performance.now();
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
    if (performance.now() - t > fatiaMs) { await new Promise<void>((ok) => setTimeout(ok, 0)); t = performance.now(); }
  }
}

function* redirecionar(clip: THREE.AnimationClip, origemCena: THREE.Object3D, destinoCena: THREE.Object3D): Generator<void, THREE.AnimationClip, void> {
  const origem = copiaDaOrigem(origemCena);
  origem.updateMatrixWorld(true);
  destinoCena.updateMatrixWorld(true);
  const oss = ossos(origem), dst = ossos(destinoCena);

  // Repouso no mundo.
  const repO = new Map<string, THREE.Quaternion>(), repD = new Map<string, THREE.Quaternion>();
  for (const [n, b] of oss) repO.set(n, qMundo(b));
  for (const [n, b] of dst) repD.set(n, qMundo(b));
  const quadrilO = [...oss.keys()].find((n) => n.endsWith('Hips'));
  const quadrilD = [...dst.keys()].find((n) => n.endsWith('Hips'));
  const pRepO = quadrilO ? pMundo(oss.get(quadrilO)!) : new THREE.Vector3();
  const pRepD = quadrilD ? pMundo(dst.get(quadrilD)!) : new THREE.Vector3();
  // Escala: altura do quadril (o chão é y = 0 nas duas cenas).
  const escala = pRepO.y > 1e-6 ? pRepD.y / pRepO.y : 1;

  // Ordem do destino: pais antes dos filhos.
  const ordem: THREE.Bone[] = [];
  destinoCena.traverse((o) => { if (ehOsso(o)) ordem.push(o); });

  // Tempos: os do clipe (Mixamo é uniforme).
  const tempos = clip.tracks.reduce<Float32Array | null>((m, t) => (!m || t.times.length > m.length ? t.times : m), null) ?? new Float32Array([0]);
  const mixer = new THREE.AnimationMixer(origem);
  const acao = mixer.clipAction(clip);
  acao.play();

  const qs = new Map<string, number[]>();
  const pos: number[] = [];
  const mundoD = new Map<string, THREE.Quaternion>();
  const tmp = new THREE.Quaternion(), inv = new THREE.Quaternion(), pai = new THREE.Quaternion(), wo = new THREE.Quaternion();
  const vp = new THREE.Vector3();
  const paiInv = new THREE.Matrix4();

  for (const t of tempos) {
    mixer.setTime(t);
    origem.updateMatrixWorld(true);
    mundoD.clear();
    for (const b of ordem) {
      const n = b.name;
      const o = oss.get(n);
      // Pai no mundo: osso pai já redirecionado, ou o ancestral fixo (armature).
      if (b.parent && ehOsso(b.parent) && mundoD.has(b.parent.name)) pai.copy(mundoD.get(b.parent.name)!);
      else if (b.parent) qMundo(b.parent, pai); else pai.identity();
      let w: THREE.Quaternion;
      if (o) {
        qMundo(o, wo);
        inv.copy(repO.get(n)!).invert();
        w = wo.clone().multiply(inv).multiply(repD.get(n)!);
      } else {
        w = pai.clone().multiply(b.quaternion); // sem par na origem: fica no repouso, relativo ao pai
      }
      mundoD.set(n, w);
      const local = tmp.copy(pai).invert().multiply(w);
      (qs.get(n) ?? qs.set(n, []).get(n)!).push(local.x, local.y, local.z, local.w);
      if (n === quadrilD && quadrilO) {
        // Quadril: o deslocamento da origem desde o repouso, na escala do atleta, no espaço do pai.
        const d = pMundo(oss.get(quadrilO)!, vp).sub(pRepO).multiplyScalar(escala).add(pRepD);
        if (b.parent) { paiInv.copy(b.parent.matrixWorld).invert(); d.applyMatrix4(paiInv); }
        pos.push(d.x, d.y, d.z);
      }
    }
    yield;
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(origem);
  // Volta a cópia pro repouso (o próximo clipe parte dele).
  copiaDaOrigem(origemCena);

  const trilhas: THREE.KeyframeTrack[] = [];
  for (const [n, v] of qs) trilhas.push(new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, Array.from(tempos), v));
  if (quadrilD && pos.length) trilhas.push(new THREE.VectorKeyframeTrack(`${quadrilD}.position`, Array.from(tempos), pos));
  return new THREE.AnimationClip(clip.name, clip.duration, trilhas);
}
