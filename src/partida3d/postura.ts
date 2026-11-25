/**
 * ATLETA 3D — postura por cima da animação (roda DEPOIS do mixer).
 *
 * A pose "parado" do Mixamo olha pro chão; jogador parado em campo olha o jogo.
 * `nivelarCabeca` mede, neste quadro, quanto a cabeça está inclinada pra frente
 * (o eixo do osso da cabeça contra a vertical, no plano frente-cima do jogador)
 * e devolve ela até `alvo` (radianos; positivo = um pouco pra baixo), dividindo
 * entre pescoço e cabeça. Funciona com qualquer clipe e qualquer porte.
 */
import * as THREE from 'three';

const qPai = new THREE.Quaternion(), qPaiInv = new THREE.Quaternion(), qGiro = new THREE.Quaternion(), qRaiz = new THREE.Quaternion(), qOsso = new THREE.Quaternion();
const esq = new THREE.Vector3(), frente = new THREE.Vector3(), cima = new THREE.Vector3(), eixoOsso = new THREE.Vector3();

/**
 * 🔴 OS AJUSTES DE POSTURA NÃO PODEM ACUMULAR. Eles giram os ossos por cima do que o mixer escreveu —
 * mas o mixer do three só reescreve um osso quando o valor da animação MUDA. Com o tempo parado (a hora
 * da escolha, pausa, clipe num quadro só) ele não reescreve, e o ajuste do quadro anterior virava a base
 * do próximo: ombro subindo e coluna entortando um pouco a cada quadro, até deformar o jogador.
 * `animarSemAcumular` devolve os ossos ao que a animação deixou ANTES de atualizar o mixer, e guarda de
 * novo depois. Toda tela que aplica postura atualiza o mixer por aqui.
 */
const poseDaAnimacao = new WeakMap<THREE.Object3D, { osso: THREE.Object3D; q: THREE.Quaternion }[]>();
export function animarSemAcumular(raiz: THREE.Object3D, mixer: THREE.AnimationMixer, dt: number): void {
  let lista = poseDaAnimacao.get(raiz);
  if (lista) for (const { osso, q } of lista) osso.quaternion.copy(q);
  mixer.update(dt);
  if (!lista) {
    lista = [];
    raiz.traverse((o) => { if ((o as THREE.Bone).isBone) lista!.push({ osso: o, q: new THREE.Quaternion() }); });
    poseDaAnimacao.set(raiz, lista);
  }
  for (const p of lista) p.q.copy(p.osso.quaternion);
}
/** Esquece a pose guardada (quando alguém põe o esqueleto em repouso por fora do mixer). */
export function esquecerPose(raiz: THREE.Object3D): void { poseDaAnimacao.delete(raiz); }

function girarNoMundo(osso: THREE.Object3D, eixoMundo: THREE.Vector3, angulo: number): void {
  if (!osso.parent) return;
  osso.parent.getWorldQuaternion(qPai);
  qPaiInv.copy(qPai).invert();
  qGiro.setFromAxisAngle(eixoMundo, angulo);
  osso.quaternion.premultiply(qPaiInv.multiply(qGiro).multiply(qPai));
  osso.updateMatrixWorld(true);
}

const cache = new WeakMap<THREE.Object3D, { pescoco?: THREE.Object3D; cabeca?: THREE.Object3D }>();

export function nivelarCabeca(raiz: THREE.Object3D, alvo = 0.08, forca = 1): void {
  let c = cache.get(raiz);
  if (!c) {
    c = {};
    raiz.traverse((o) => { if (o.name.endsWith('Neck')) c!.pescoco = o; else if (o.name.endsWith('Head')) c!.cabeca = o; });
    cache.set(raiz, c);
  }
  if (!c.cabeca) return;
  raiz.updateMatrixWorld(true);
  raiz.getWorldQuaternion(qRaiz);
  esq.set(1, 0, 0).applyQuaternion(qRaiz);
  frente.set(0, 0, 1).applyQuaternion(qRaiz);
  cima.set(0, 1, 0).applyQuaternion(qRaiz);
  // Eixo do osso da cabeça (Y do osso = ao longo dele, do pescoço pro topo).
  c.cabeca.getWorldQuaternion(qOsso);
  eixoOsso.set(0, 1, 0).applyQuaternion(qOsso);
  const inclinacao = Math.atan2(eixoOsso.dot(frente), eixoOsso.dot(cima)); // > 0 = olhando pra baixo
  const corrige = THREE.MathUtils.clamp(alvo - inclinacao, -0.9, 0.9) * forca;
  // Girar em +esquerda leva o topo da cabeça pra frente; corrigir = girar −(inclinação − alvo).
  if (c.pescoco) girarNoMundo(c.pescoco, esq, corrige * 0.4);
  girarNoMundo(c.cabeca, esq, corrige * 0.6);
}

const pA = new THREE.Vector3(), pB = new THREE.Vector3(), dir = new THREE.Vector3();
const cacheBracos = new WeakMap<THREE.Object3D, [THREE.Object3D, THREE.Object3D][]>();

/**
 * Parado, o clipe deixa os braços abertos uns 30° (pose de "pistoleiro"): jogador de verdade deixa
 * o braço cair junto do corpo. Mede a abertura de cada braço no plano de frente e fecha até `alvo`
 * (radianos). Braço levantado de propósito (acima de ~55°) não é tocado.
 */
// alvo 0,3 (17°): com 0,2 o ombro, que nasce em T, afundava e o trapézio lia como cabide
export function soltarBracos(raiz: THREE.Object3D, alvo = 0.3, forca = 1): void {
  let pares = cacheBracos.get(raiz);
  if (!pares) {
    const achar = (fim: string) => { let r: THREE.Object3D | undefined; raiz.traverse((o) => { if (!r && o.name.endsWith(fim)) r = o; }); return r; };
    pares = [];
    for (const lado of ['Left', 'Right']) {
      const b = achar(lado + 'Arm'), a = achar(lado + 'ForeArm'), m = achar(lado + 'Hand');
      if (b && a) pares.push([b, a]);
      // o antebraço também: com o braço fechado, o cotovelo dobrado deixava a mão espetada pra fora
      if (a && m) pares.push([a, m]);
    }
    cacheBracos.set(raiz, pares);
  }
  raiz.updateMatrixWorld(true);
  raiz.getWorldQuaternion(qRaiz);
  esq.set(1, 0, 0).applyQuaternion(qRaiz);
  frente.set(0, 0, 1).applyQuaternion(qRaiz);
  cima.set(0, 1, 0).applyQuaternion(qRaiz);
  for (const [braco, ante] of pares) {
    raiz.updateMatrixWorld(true);
    braco.getWorldPosition(pA); ante.getWorldPosition(pB);
    dir.subVectors(pB, pA).normalize();
    const lat = dir.dot(esq), baixo = -dir.dot(cima);
    const abertura = Math.atan2(Math.abs(lat), baixo);
    if (abertura <= alvo || abertura > 0.95) continue;
    girarNoMundo(braco, frente, -Math.sign(lat) * (abertura - alvo) * forca);
  }
}

const cacheMaos = new WeakMap<THREE.Object3D, { osso: THREE.Object3D; q: THREE.Quaternion }[]>();

/**
 * Mão relaxada. Os clipes deixam os dedos abertos e duros ("garra"); jogador de verdade corre e
 * fica parado com a mão meio fechada. Cada falange volta pra pose de repouso do esqueleto e dobra
 * um pouco pra palma (mais no mindinho, menos no indicador); o polegar só volta pro repouso.
 * Calculado uma vez por boneco — por quadro é só copiar 30 quatérnios.
 */
// fecha 0,45: o repouso do gerador já traz os dedos meio fechados; somando 1,0 a mão virava garra
export function relaxarMaos(raiz: THREE.Object3D, fecha = 0.6): void {
  let lista = cacheMaos.get(raiz);
  if (!lista) {
    lista = [];
    let esqueleto: THREE.Skeleton | undefined;
    raiz.traverse((o) => { const sm = o as THREE.SkinnedMesh; if (!esqueleto && sm.isSkinnedMesh && sm.skeleton.bones.some((b) => b.name.endsWith('LeftHand'))) esqueleto = sm.skeleton; });
    if (esqueleto) {
      const sk = esqueleto;
      const mundo = (b: THREE.Object3D) => new THREE.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(b as THREE.Bone)]).invert();
      const pos = (b: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(mundo(b));
      const giro = (m: THREE.Matrix4) => { const q = new THREE.Quaternion(); m.decompose(new THREE.Vector3(), q, new THREE.Vector3()); return q; };
      const achar = (fim: string) => sk.bones.find((b) => b.name.endsWith(fim));
      for (const lado of ['Left', 'Right']) {
        const mao = achar(lado + 'Hand'), i1 = achar(lado + 'HandIndex1'), p1 = achar(lado + 'HandPinky1');
        if (!mao || !i1 || !p1) continue;
        // normal da palma (o produto dá o dorso na mão esquerda e a palma na direita)
        const palma = new THREE.Vector3().crossVectors(pos(i1).sub(pos(mao)), pos(p1).sub(pos(mao))).normalize().multiplyScalar(lado === 'Left' ? -1 : 1);
        const m1 = achar(lado + 'HandMiddle1'), m2 = achar(lado + 'HandMiddle2');
        const meio = m1 && m2 ? pos(m2).sub(pos(m1)).normalize() : undefined;
        const dedos: [string, number][] = [['Index', 0.75], ['Middle', 1], ['Ring', 1.1], ['Pinky', 1.2], ['Thumb', 0]];
        for (const [nome, quanto] of dedos) {
          const cadeia = [1, 2, 3].map((n) => achar(`${lado}Hand${nome}${n}`)).filter((b): b is THREE.Bone => !!b);
          cadeia.forEach((b, k) => {
            if (!b.parent || sk.bones.indexOf(b.parent as THREE.Bone) < 0) return;
            const local = giro(mundo(b.parent).invert().multiply(mundo(b)));
            const dir = k + 1 < cadeia.length ? pos(cadeia[k + 1]).sub(pos(b)) : pos(b).sub(pos(cadeia[k - 1] ?? mao));
            const eixo = new THREE.Vector3().crossVectors(dir.normalize(), palma).normalize().applyQuaternion(giro(mundo(b)).invert());
            const ang = [0.32, 0.5, 0.32][k] * quanto * fecha;
            // Dedos JUNTOS: na pose de origem eles saem em leque (mão espalmada, dura). A base de cada
            // dedo gira em direção ao dedo médio; o polegar encosta no indicador.
            if (k === 0 && nome !== 'Middle' && meio) {
              const d0 = k + 1 < cadeia.length ? pos(cadeia[1]).sub(pos(b)).normalize() : dir.clone();
              const alvo = nome === 'Thumb' ? (pos(achar(`${lado}HandIndex2`) ?? i1).sub(pos(i1)).normalize()) : meio;
              const eixoJ = new THREE.Vector3().crossVectors(d0, alvo);
              if (eixoJ.lengthSq() > 1e-8) {
                const angJ = d0.angleTo(alvo) * (nome === 'Thumb' ? 0.3 : 0.6) * Math.min(1, fecha / 0.45);
                local.multiply(new THREE.Quaternion().setFromAxisAngle(eixoJ.normalize().applyQuaternion(giro(mundo(b)).invert()), angJ));
              }
            }
            lista!.push({ osso: b, q: local.multiply(new THREE.Quaternion().setFromAxisAngle(eixo, ang)) });
          });
        }
      }
    }
    cacheMaos.set(raiz, lista);
  }
  for (const { osso, q } of lista) osso.quaternion.copy(q);
}

const cachePostura = new WeakMap<THREE.Object3D, { coluna?: THREE.Object3D; ombros: THREE.Object3D[] }>();

/**
 * Postura de atleta parado: peito aberto e ombros no lugar. O clipe parado deixa a coluna caída
 * pra frente e, com o braço descendo de uma pose em T, o ombro afunda (trapézio de "cabide").
 * Aqui a coluna alta estende um pouco e cada clavícula sobe e vai pra trás.
 */
export function posturaDeAtleta(raiz: THREE.Object3D, forca = 1): void {
  let c = cachePostura.get(raiz);
  if (!c) {
    c = { ombros: [] };
    raiz.traverse((o) => {
      if (o.name.endsWith('Spine2')) c!.coluna = o;
      else if (o.name.endsWith('LeftShoulder') || o.name.endsWith('RightShoulder')) c!.ombros.push(o);
    });
    cachePostura.set(raiz, c);
  }
  raiz.updateMatrixWorld(true);
  raiz.getWorldQuaternion(qRaiz);
  esq.set(1, 0, 0).applyQuaternion(qRaiz);
  frente.set(0, 0, 1).applyQuaternion(qRaiz);
  cima.set(0, 1, 0).applyQuaternion(qRaiz);
  if (c.coluna) girarNoMundo(c.coluna, esq, -0.035 * forca);          // peito pra cima
  for (const o of c.ombros) {
    const lado = o.name.endsWith('LeftShoulder') ? 1 : -1;
    girarNoMundo(o, frente, 0.07 * lado * forca);                     // clavícula sobe (0,14 fazia o ombro virar bola no corpo enxuto)
    girarNoMundo(o, cima, -0.06 * lado * forca);                      // e vai pra trás
  }
}

const cacheBracosAtleta = new WeakMap<THREE.Object3D, { osso: THREE.Object3D; filho: THREE.Object3D; alvo: THREE.Vector3 }[]>();
const dAlvo = new THREE.Vector3(), qMira = new THREE.Quaternion(), qNeutro = new THREE.Quaternion();

/**
 * BRAÇO DE JOGADOR PARADO. O clipe parado do pacote deixa o cotovelo aberto, o punho dobrado e a mão
 * na altura do quadril ("pistoleiro"); fechar só o ângulo (soltarBracos) não resolvia o punho.
 * Aqui cada osso do braço é MIRADO numa direção de repouso de atleta — braço caindo junto do corpo,
 * antebraço um pouco à frente, mão na linha do antebraço. A torção do clipe fica; `forca` mistura.
 */
export function bracosDeAtleta(raiz: THREE.Object3D, forca = 1): void {
  let lista = cacheBracosAtleta.get(raiz);
  if (!lista) {
    lista = [];
    const achar = (fim: string) => { let r: THREE.Object3D | undefined; raiz.traverse((o) => { if (!r && o.name.endsWith(fim)) r = o; }); return r; };
    for (const [lado, sx] of [['Left', 1], ['Right', -1]] as const) {
      const b = achar(lado + 'Arm'), a = achar(lado + 'ForeArm'), m = achar(lado + 'Hand'), d = achar(lado + 'HandMiddle1');
      if (b && a) lista.push({ osso: b, filho: a, alvo: new THREE.Vector3(0.27 * sx, -1, -0.05).normalize() });
      if (a && m) lista.push({ osso: a, filho: m, alvo: new THREE.Vector3(0.1 * sx, -1, 0.2).normalize() });
      if (m && d) lista.push({ osso: m, filho: d, alvo: new THREE.Vector3(0.02 * sx, -1, 0.16).normalize() });
    }
    cacheBracosAtleta.set(raiz, lista);
  }
  if (forca <= 0) return;
  raiz.getWorldQuaternion(qRaiz);
  for (const { osso, filho, alvo } of lista) {
    raiz.updateMatrixWorld(true);
    osso.getWorldPosition(pA); filho.getWorldPosition(pB);
    dir.subVectors(pB, pA).normalize();
    dAlvo.copy(alvo).applyQuaternion(qRaiz);
    qMira.setFromUnitVectors(dir, dAlvo);
    if (forca < 1) qMira.slerp(qNeutro, 1 - forca);
    if (!osso.parent) continue;
    osso.parent.getWorldQuaternion(qPai);
    qPaiInv.copy(qPai).invert();
    osso.quaternion.premultiply(qPaiInv.multiply(qMira).multiply(qPai));
    osso.updateMatrixWorld(true);
  }
}
