/**
 * PLAYER FACTORY (12/12) — CLIPE ESPELHADO: o mesmo gesto com esquerda e direita trocadas. Todo clipe de batida veio de
 * um destro; com isto o canhoto bate de esquerda sem arquivo novo. Vale porque o esqueleto é simétrico no repouso (o osso
 * direito é o esquerdo espelhado): a rotação espelhada no plano do meio do corpo é (x, −y, −z, w), e a posição troca o x.
 */
import * as THREE from 'three';

const feitos = new WeakMap<THREE.AnimationClip, THREE.AnimationClip>();
const outro = (nome: string) => nome.replace(/(Left|Right)/, (m) => (m === 'Left' ? 'Right' : 'Left'));

export function espelharClipe(clip: THREE.AnimationClip): THREE.AnimationClip {
  const pronto = feitos.get(clip);
  if (pronto) return pronto;
  const trilhas = clip.tracks.map((t) => {
    const ponto = t.name.lastIndexOf('.'), osso = t.name.slice(0, ponto), prop = t.name.slice(ponto);
    const v = Float32Array.from(t.values);
    if (prop === '.quaternion') for (let i = 0; i < v.length; i += 4) { v[i + 1] = -v[i + 1]!; v[i + 2] = -v[i + 2]!; }
    else if (prop === '.position') for (let i = 0; i < v.length; i += 3) v[i] = -v[i]!;
    const C = t.constructor as new (n: string, t: ArrayLike<number>, v: ArrayLike<number>) => THREE.KeyframeTrack;
    return new C(outro(osso) + prop, t.times, v);
  });
  const novo = new THREE.AnimationClip(`${clip.name}|E`, clip.duration, trilhas);
  feitos.set(clip, novo);
  return novo;
}
