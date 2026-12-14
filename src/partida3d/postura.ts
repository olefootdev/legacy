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
const poseDaAnimacao = new WeakMap<THREE.Object3D, { osso: THREE.Object3D; q: THREE.Quaternion; p?: THREE.Vector3 }[]>();
export function animarSemAcumular(raiz: THREE.Object3D, mixer: THREE.AnimationMixer, dt: number): void {
  let lista = poseDaAnimacao.get(raiz);
  // (a posição volta junto: o quadril que desce ou deita na curva não pode somar quadro a quadro)
  if (lista) for (const { osso, q, p } of lista) { osso.quaternion.copy(q); if (p) osso.position.copy(p); }
  mixer.update(dt);
  if (!lista) {
    lista = [];
    raiz.traverse((o) => { if ((o as THREE.Bone).isBone) lista!.push({ osso: o, q: new THREE.Quaternion(), p: /Hips$/.test(o.name) ? new THREE.Vector3() : undefined }); });
    poseDaAnimacao.set(raiz, lista);
  }
  for (const p of lista) { p.q.copy(p.osso.quaternion); p.p?.copy(p.osso.position); }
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

/** `rolagem` (0–1): também tira a cabeça deitada pro lado (no parado o clipe deixa a cabeça torta; na corrida, não usar). */
export function nivelarCabeca(raiz: THREE.Object3D, alvo = 0.08, forca = 1, rolagem = 0): void {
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
  if (rolagem > 0) {
    c.cabeca.updateMatrixWorld(true);
    c.cabeca.getWorldQuaternion(qOsso);
    eixoOsso.set(0, 1, 0).applyQuaternion(qOsso);
    const deitada = Math.atan2(eixoOsso.dot(esq), eixoOsso.dot(cima)); // > 0 = topo pra esquerda do jogador
    const volta = THREE.MathUtils.clamp(-deitada, -0.5, 0.5) * rolagem;
    if (c.pescoco) girarNoMundo(c.pescoco, frente, -volta * 0.4);
    girarNoMundo(c.cabeca, frente, -volta * 0.6);
  }
}

const pCab = new THREE.Vector3(), dAlvoOlhar = new THREE.Vector3(), frenteY = new THREE.Vector3(), esqY = new THREE.Vector3();

/** Pra onde a cabeça está virada agora (suavizado por corpo; o primeiro quadro já nasce olhando). */
export interface Olhar { yaw: number; pitch: number; vivo: boolean }

/**
 * CABEÇA OLHA A BOLA (Fase D). Depois do mixer, pescoço e cabeça giram na direção de `alvo` (mundo):
 * primeiro de lado (em volta da vertical, até `limite` rad — passou disso, a bola está nas costas e a
 * cabeça para no limite, como quem olha por cima do ombro), depois pra cima/baixo (a inclinação é
 * MEDIDA no plano novo, como em `nivelarCabeca`, então serve pra qualquer clipe). A direção anda
 * suave (~0,15 s) pra cabeça não estalar quando a bola troca de pé. `forca` 0–1 mistura com o clipe.
 */
export function olharPara(raiz: THREE.Object3D, alvo: THREE.Vector3, o: Olhar, dt: number, forca = 1, limite = 1.15): void {
  let c = cache.get(raiz);
  if (!c) {
    c = {};
    raiz.traverse((x) => { if (x.name.endsWith('Neck')) c!.pescoco = x; else if (x.name.endsWith('Head')) c!.cabeca = x; });
    cache.set(raiz, c);
  }
  if (!c.cabeca || forca <= 0.001) { o.vivo = false; return; }
  raiz.updateMatrixWorld(true);
  raiz.getWorldQuaternion(qRaiz);
  esq.set(1, 0, 0).applyQuaternion(qRaiz);
  frente.set(0, 0, 1).applyQuaternion(qRaiz);
  cima.set(0, 1, 0).applyQuaternion(qRaiz);
  c.cabeca.getWorldPosition(pCab);
  dAlvoOlhar.subVectors(alvo, pCab);
  const fr = dAlvoOlhar.dot(frente), lt = dAlvoOlhar.dot(esq), up = dAlvoOlhar.dot(cima);
  const yawAlvo = THREE.MathUtils.clamp(Math.atan2(lt, fr), -limite, limite);
  // > 0 = olhar pra baixo. A bola no pé de quem conduz fica no limite de baixo (o queixo não cola no peito).
  const pitchAlvo = THREE.MathUtils.clamp(Math.atan2(-up, Math.hypot(fr, lt)), -0.35, 0.62);
  if (!o.vivo) { o.yaw = yawAlvo; o.pitch = pitchAlvo; o.vivo = true; }
  const k = Math.min(1, dt * 7);
  o.yaw += (yawAlvo - o.yaw) * k;
  o.pitch += (pitchAlvo - o.pitch) * k;
  const yaw = o.yaw * forca;
  if (c.pescoco) girarNoMundo(c.pescoco, cima, yaw * 0.4);
  girarNoMundo(c.cabeca, cima, yaw * 0.6);
  // Inclinação no plano do olhar novo.
  frenteY.copy(frente).multiplyScalar(Math.cos(o.yaw)).addScaledVector(esq, Math.sin(o.yaw));
  esqY.copy(esq).multiplyScalar(Math.cos(o.yaw)).addScaledVector(frente, -Math.sin(o.yaw));
  c.cabeca.getWorldQuaternion(qOsso);
  eixoOsso.set(0, 1, 0).applyQuaternion(qOsso);
  const inclinacao = Math.atan2(eixoOsso.dot(frenteY), eixoOsso.dot(cima));
  const corrige = THREE.MathUtils.clamp(o.pitch - inclinacao, -0.9, 0.9) * forca;
  if (c.pescoco) girarNoMundo(c.pescoco, esqY, corrige * 0.4);
  girarNoMundo(c.cabeca, esqY, corrige * 0.6);
}

const cacheColuna = new WeakMap<THREE.Object3D, THREE.Object3D[]>();
/**
 * ARRANCADA (Fase D): o tronco vai pra frente na aceleração e no sprint — o clipe de corrida é um só,
 * e acelerado até 1,7× ele corria "em pé". `ang` em radianos (positivo = pra frente), dividido pela coluna.
 */
export function inclinarTronco(raiz: THREE.Object3D, ang: number): void {
  if (Math.abs(ang) < 0.003) return;
  let col = cacheColuna.get(raiz);
  if (!col) {
    col = [];
    raiz.traverse((x) => { if (/Spine[12]?$/.test(x.name)) col!.push(x); });
    cacheColuna.set(raiz, col);
  }
  if (!col.length) return;
  raiz.updateMatrixWorld(true);
  raiz.getWorldQuaternion(qRaiz);
  esq.set(1, 0, 0).applyQuaternion(qRaiz);
  // girar em +esquerda leva o topo pra frente (ver nivelarCabeca)
  for (const o of col) girarNoMundo(o, esq, ang / col.length);
}

/**
 * LEGACY 5 · F1 (10/12) — O OMBRO A OMBRO: o tronco tomba pro lado (`ang` > 0 = pra direita do corpo), dividido pela
 * coluna. Não há clipe de carga de ombro no pack: é esta camada por cima da corrida, nos dois que se encostam.
 */
export function inclinarDeLado(raiz: THREE.Object3D, ang: number): void {
  if (Math.abs(ang) < 0.003) return;
  let col = cacheColuna.get(raiz);
  if (!col) {
    col = [];
    raiz.traverse((x) => { if (/Spine[12]?$/.test(x.name)) col!.push(x); });
    cacheColuna.set(raiz, col);
  }
  if (!col.length) return;
  raiz.updateMatrixWorld(true);
  raiz.getWorldQuaternion(qRaiz);
  frente.set(0, 0, 1).applyQuaternion(qRaiz);
  for (const o of col) girarNoMundo(o, frente, ang / col.length);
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

const cacheBracosAtleta = new WeakMap<THREE.Object3D, { osso: THREE.Object3D; filho: THREE.Object3D; alvo: THREE.Vector3; antebraco?: boolean }[]>();
const alvoDobrado = new THREE.Vector3();
const dAlvo = new THREE.Vector3(), qMira = new THREE.Quaternion(), qNeutro = new THREE.Quaternion();

/**
 * BRAÇO DE JOGADOR PARADO. O clipe parado do pacote deixa o cotovelo aberto, o punho dobrado e a mão
 * na altura do quadril ("pistoleiro"); fechar só o ângulo (soltarBracos) não resolvia o punho.
 * Aqui cada osso do braço é MIRADO numa direção de repouso de atleta — braço caindo junto do corpo,
 * antebraço um pouco à frente, mão na linha do antebraço. A torção do clipe fica; `forca` mistura.
 */
/** `cotovelo` (0–1): dobra um pouco mais o antebraço (braço solto, não pendurado reto). */
export function bracosDeAtleta(raiz: THREE.Object3D, forca = 1, cotovelo = 0): void {
  let lista = cacheBracosAtleta.get(raiz);
  if (!lista) {
    lista = [];
    const achar = (fim: string) => { let r: THREE.Object3D | undefined; raiz.traverse((o) => { if (!r && o.name.endsWith(fim)) r = o; }); return r; };
    for (const [lado, sx] of [['Left', 1], ['Right', -1]] as const) {
      const b = achar(lado + 'Arm'), a = achar(lado + 'ForeArm'), m = achar(lado + 'Hand'), d = achar(lado + 'HandMiddle1');
      if (b && a) lista.push({ osso: b, filho: a, alvo: new THREE.Vector3(0.27 * sx, -1, -0.05).normalize() });
      if (a && m) lista.push({ osso: a, filho: m, alvo: new THREE.Vector3(0.1 * sx, -1, 0.2).normalize(), antebraco: true });
      if (m && d) lista.push({ osso: m, filho: d, alvo: new THREE.Vector3(0.02 * sx, -1, 0.16).normalize() });
    }
    cacheBracosAtleta.set(raiz, lista);
  }
  if (forca <= 0) return;
  raiz.getWorldQuaternion(qRaiz);
  for (const { osso, filho, alvo, antebraco } of lista) {
    raiz.updateMatrixWorld(true);
    osso.getWorldPosition(pA); filho.getWorldPosition(pB);
    dir.subVectors(pB, pA).normalize();
    if (antebraco && cotovelo > 0) alvoDobrado.set(alvo.x, alvo.y, alvo.z + 0.45 * cotovelo).normalize(); else alvoDobrado.copy(alvo);
    dAlvo.copy(alvoDobrado).applyQuaternion(qRaiz);
    qMira.setFromUnitVectors(dir, dAlvo);
    if (forca < 1) qMira.slerp(qNeutro, 1 - forca);
    if (!osso.parent) continue;
    osso.parent.getWorldQuaternion(qPai);
    qPaiInv.copy(qPai).invert();
    osso.quaternion.premultiply(qPaiInv.multiply(qMira).multiply(qPai));
    osso.updateMatrixWorld(true);
  }
}

/**
 * MATCH DIRECTOR 2.0 — S3: IK ANALÍTICO DE DUAS JUNTAS na perna (quadril → joelho → tornozelo). Leva o tornozelo
 * até `alvo` (mundo) mexendo só a coxa e a canela, no plano da própria perna (o joelho continua apontando pra onde
 * a animação mandava), e devolve o pé à orientação que ele tinha no mundo (a sola fica como o clipe deixou).
 * Roda DEPOIS do mixer, como o resto da postura (animarSemAcumular garante que não acumula).
 */
const ikA = new THREE.Vector3(), ikB = new THREE.Vector3(), ikC = new THREE.Vector3(), ikV = new THREE.Vector3(), ikEixo = new THREE.Vector3();
const ikU = new THREE.Vector3(), ikW = new THREE.Vector3(), ikQ = new THREE.Quaternion(), ikPe = new THREE.Quaternion();
const ikQa = new THREE.Quaternion(), ikQp = new THREE.Quaternion();
function girarOssoNoMundo(osso: THREE.Object3D, q: THREE.Quaternion): void {
  osso.getWorldQuaternion(ikQa);
  osso.parent!.getWorldQuaternion(ikQp);
  osso.quaternion.copy(ikQp.invert().multiply(q.clone().multiply(ikQa)));
  osso.updateMatrixWorld(true);
}
export function ikPerna(coxa: THREE.Object3D, canela: THREE.Object3D, pe: THREE.Object3D, alvo: THREE.Vector3): void {
  coxa.getWorldPosition(ikA); canela.getWorldPosition(ikB); pe.getWorldPosition(ikC);
  pe.getWorldQuaternion(ikPe);
  const la = ikA.distanceTo(ikB), lb = ikB.distanceTo(ikC);
  if (la < 1e-4 || lb < 1e-4) return;
  const quer = THREE.MathUtils.clamp(ikA.distanceTo(alvo), Math.abs(la - lb) + 1e-3, la + lb - 1e-3);
  const agora = ikA.distanceTo(ikC);
  // 1) joelho: o ângulo interno que dá a distância quadril→alvo (lei dos cossenos)
  const ang = (d: number) => Math.acos(THREE.MathUtils.clamp((la * la + lb * lb - d * d) / (2 * la * lb), -1, 1));
  const delta = ang(quer) - ang(agora);
  ikU.subVectors(ikB, ikA); ikW.subVectors(ikC, ikB);
  ikEixo.crossVectors(ikU, ikW);
  if (Math.abs(delta) > 1e-4 && ikEixo.lengthSq() > 1e-10) {
    ikEixo.normalize();
    // o sentido certo é o que leva o tornozelo pra distância querida
    const dist = (s: number) => ikV.copy(ikW).applyAxisAngle(ikEixo, s * delta).add(ikB).distanceTo(ikA);
    const s = Math.abs(dist(1) - quer) <= Math.abs(dist(-1) - quer) ? 1 : -1;
    girarOssoNoMundo(canela, ikQ.setFromAxisAngle(ikEixo, s * delta));
  }
  // 2) coxa: o quadril→tornozelo aponta pro alvo
  pe.getWorldPosition(ikC);
  ikU.subVectors(ikC, ikA).normalize(); ikW.subVectors(alvo, ikA).normalize();
  if (ikU.lengthSq() > 0.5 && ikW.lengthSq() > 0.5) girarOssoNoMundo(coxa, ikQ.setFromUnitVectors(ikU, ikW));
  // 3) o pé volta à orientação que tinha no mundo
  pe.parent!.getWorldQuaternion(ikQp);
  pe.quaternion.copy(ikQp.invert().multiply(ikPe));
  pe.updateMatrixWorld(true);
}

/**
 * NOITE DE FINAL — O HINO: a mão direita no peito (do lado do coração). IK de duas juntas no braço (o mesmo da
 * perna) até um ponto na frente do peito, e a mão gira com os dedos atravessando o peito. Chamar DEPOIS de
 * `bracosDeAtleta(…, cotovelo)` (o cotovelo dobrado dá o plano do braço). `forca` 0–1 = quanto do caminho.
 */
const cacheHino = new WeakMap<THREE.Object3D, { peito: THREE.Object3D; braco: THREE.Object3D; antebraco: THREE.Object3D; mao: THREE.Object3D; dedo: THREE.Object3D } | null>();
const hPolo = new THREE.Vector3(), pE = new THREE.Vector3(), pAT = new THREE.Vector3(), pPerp = new THREE.Vector3(), pDe = new THREE.Vector3(), pPara = new THREE.Vector3();
/**
 * IK de duas juntas com vetor POLO (direção, no mundo, pra onde o cotovelo deve apontar a partir do ombro→alvo).
 * Põe o cotovelo no lugar exato (lei dos cossenos) e gira braço e antebraço até lá; a mão chega no alvo.
 */
export function ikBracoComPolo(braco: THREE.Object3D, antebraco: THREE.Object3D, mao: THREE.Object3D, alvo: THREE.Vector3, polo: THREE.Vector3): void {
  braco.getWorldPosition(ikA); antebraco.getWorldPosition(ikB); mao.getWorldPosition(ikC);
  const la = ikA.distanceTo(ikB), lb = ikB.distanceTo(ikC);
  if (la < 1e-4 || lb < 1e-4) return;
  pAT.subVectors(alvo, ikA);
  const d = THREE.MathUtils.clamp(pAT.length(), Math.abs(la - lb) + 1e-3, la + lb - 1e-3);
  pAT.normalize();
  const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x));
  pPerp.copy(polo).addScaledVector(pAT, -polo.dot(pAT));
  if (pPerp.lengthSq() < 1e-8) return;
  pPerp.normalize();
  pE.copy(ikA).addScaledVector(pAT, x).addScaledVector(pPerp, h);     // onde o cotovelo tem que estar
  // braço: ombro→cotovelo de agora vira ombro→cotovelo querido
  pDe.subVectors(ikB, ikA).normalize(); pPara.subVectors(pE, ikA).normalize();
  girarOssoNoMundo(braco, ikQ.setFromUnitVectors(pDe, pPara));
  // antebraço: cotovelo→mão vira cotovelo→alvo
  antebraco.getWorldPosition(ikB); mao.getWorldPosition(ikC);
  pDe.subVectors(ikC, ikB).normalize(); pPara.copy(ikA).addScaledVector(pAT, d).sub(ikB).normalize();
  girarOssoNoMundo(antebraco, ikQ.setFromUnitVectors(pDe, pPara));
}
const hA = new THREE.Vector3(), hB = new THREE.Vector3(), hAlvo = new THREE.Vector3(), hOff = new THREE.Vector3(), hDir = new THREE.Vector3(), hQ = new THREE.Quaternion(), hQr = new THREE.Quaternion(), hNeutro = new THREE.Quaternion();
export function maoNoPeito(raiz: THREE.Object3D, forca = 1): void {
  let c = cacheHino.get(raiz);
  if (c === undefined) {
    const achar = (fim: string) => { let r: THREE.Object3D | undefined; raiz.traverse((o) => { if (!r && o.name.endsWith(fim)) r = o; }); return r; };
    const peito = achar('Spine1'), braco = achar('RightArm'), antebraco = achar('RightForeArm'), mao = achar('RightHand'), dedo = achar('RightHandMiddle1');
    c = peito && braco && antebraco && mao && dedo ? { peito, braco, antebraco, mao, dedo } : null;
    cacheHino.set(raiz, c);
  }
  if (!c || forca <= 0) return;
  raiz.updateMatrixWorld(true);
  raiz.getWorldQuaternion(hQr);
  c.peito.getWorldPosition(hAlvo);
  // (+X do corpo = esquerda dele, +Z = frente): o punho no meio do peito, na altura do coração, POR FORA da camisa
  // (o Spine2 do JOHN fica na altura do ombro; o coração fica ~6 cm acima do Spine1). Os dedos cobrem o lado esquerdo.
  hAlvo.add(hOff.set(-0.035, 0.07, 0.2).applyQuaternion(hQr));
  c.mao.getWorldPosition(hB);
  hB.lerp(hAlvo, forca);
  // IK com POLO: o cotovelo vai pra fora e um pouco pra trás (como quem põe a mão no peito de verdade). O IK da perna
  // mantinha o plano do braço caído, e o antebraço entrava no peito pra chegar lá.
  ikBracoComPolo(c.braco, c.antebraco, c.mao, hB, hPolo.set(-0.75, -0.55, -0.1).normalize().applyQuaternion(hQr));
  // dedos atravessando o peito (pra esquerda do jogador, um pouco pra cima)
  c.mao.getWorldPosition(hA); c.dedo.getWorldPosition(hB);
  hDir.subVectors(hB, hA).normalize();
  hOff.set(1, 0.3, 0.05).normalize().applyQuaternion(hQr);
  hQ.setFromUnitVectors(hDir, hOff);
  if (forca < 1) hQ.slerp(hNeutro, 1 - forca);
  girarOssoNoMundo(c.mao, hQ);
  // a mão ESPALMADA no peito: os dedos saem da garra do clipe e ficam quase retos, juntos
  let dedos = cacheDedos.get(raiz);
  if (!dedos) { dedos = []; c.mao.traverse((o) => { if (o !== c!.mao && /RightHand(Index|Middle|Ring|Pinky)\d/.test(o.name)) dedos!.push(o); }); cacheDedos.set(raiz, dedos); }
  for (const d of dedos) d.quaternion.slerp(hNeutro, 0.85 * forca);
  c.mao.updateMatrixWorld(true);
}
const cacheDedos = new WeakMap<THREE.Object3D, THREE.Object3D[]>();

/**
 * NOITE DE FINAL — VIVOS NA FILA: respiração (o peito sobe e desce), um balanço lento de peso entre os pés e a
 * cabeça de cada um num jeito (queixo pra cima, de lado, olhar pra torcida). `t` em segundos, `fase` = jeito do jogador.
 */
const cacheVivo = new WeakMap<THREE.Object3D, { tronco: THREE.Object3D; peito: THREE.Object3D; cabeca: THREE.Object3D } | null>();
const vQ = new THREE.Quaternion(), vEixo = new THREE.Vector3(), vQr = new THREE.Quaternion();
export function vivoNaFila(raiz: THREE.Object3D, t: number, fase: number, forca = 1): void {
  let c = cacheVivo.get(raiz);
  if (c === undefined) {
    const achar = (fim: string) => { let r: THREE.Object3D | undefined; raiz.traverse((o) => { if (!r && o.name.endsWith(fim)) r = o; }); return r; };
    const tronco = achar('Spine'), peito = achar('Spine2'), cabeca = achar('Head');
    c = tronco && peito && cabeca ? { tronco, peito, cabeca } : null;
    cacheVivo.set(raiz, c);
  }
  if (!c || forca <= 0) return;
  raiz.getWorldQuaternion(vQr);
  const gira = (osso: THREE.Object3D, x: number, y: number, z: number, ang: number) => {
    if (Math.abs(ang) < 1e-5) return;
    girarOssoNoMundo(osso, vQ.setFromAxisAngle(vEixo.set(x, y, z).normalize().applyQuaternion(vQr), ang * forca));
  };
  const resp = Math.sin(t * 1.55 + fase * 6.28);                       // ~4 s por respiração
  const peso = Math.sin(t * 0.42 + fase * 3.1);                         // o peso passa de um pé pro outro
  gira(c.tronco, 0, 0, 1, 0.022 * peso);                               // balanço de lado
  gira(c.peito, 1, 0, 0, -0.018 * resp - 0.03);                         // peito estufado e respirando
  // o jeito de cada um: queixo erguido, cabeça de lado, olhar um pouco pra um lado
  const jeitoX = -0.06 - 0.08 * ((fase * 7.13) % 1), jeitoY = 0.16 * (((fase * 3.71) % 1) - 0.5), jeitoZ = 0.07 * (((fase * 5.37) % 1) - 0.5);
  gira(c.cabeca, 1, 0, 0, jeitoX + 0.012 * resp);
  gira(c.cabeca, 0, 1, 0, jeitoY + 0.03 * Math.sin(t * 0.31 + fase * 9));
  gira(c.cabeca, 0, 0, 1, jeitoZ);
}

/**
 * LEGACY 5 · F6 — A RESPIRAÇÃO EM JOGO (camada procedural, sem clipe): quem espera parado respira — calmo, ~4 s por
 * respiração; depois do pique (`folego` 0–1) mais rápido e mais fundo, com os ombros subindo. `forca` some no movimento.
 */
const cacheResp = new WeakMap<THREE.Object3D, { peito: THREE.Object3D; ombros: THREE.Object3D[] } | null>();
export function respirar(raiz: THREE.Object3D, t: number, fase: number, folego: number, forca = 1): void {
  let c = cacheResp.get(raiz);
  if (c === undefined) {
    let peito: THREE.Object3D | undefined; const ombros: THREE.Object3D[] = [];
    raiz.traverse((o) => { if (!peito && o.name.endsWith('Spine2')) peito = o; if (/(Left|Right)Shoulder$/.test(o.name)) ombros.push(o); });
    c = peito ? { peito, ombros } : null;
    cacheResp.set(raiz, c);
  }
  if (!c || forca <= 0.01) return;
  raiz.getWorldQuaternion(vQr);
  const hz = 1.55 + 2.6 * folego;                                       // ~4 s calmo → ~1,5 s ofegante
  const r = Math.sin(t * hz + fase * 6.28);
  const fundo = (0.014 + 0.03 * folego) * forca;
  girarOssoNoMundo(c.peito, vQ.setFromAxisAngle(vEixo.set(1, 0, 0).applyQuaternion(vQr), -fundo * r));
  for (const o of c.ombros) girarOssoNoMundo(o, vQ.setFromAxisAngle(vEixo.set(0, 0, o.name.includes('Left') ? 1 : -1).applyQuaternion(vQr), 0.5 * fundo * Math.max(0, r)));
}

/**
 * NOITE DE FINAL — DE PÉ (fila do hino): o "offensive idle" é a base de quem espera a bola, pernas abertas e
 * joelho dobrado. Aqui o pé vai pra baixo do quadril (pernas fechadas, na largura do ombro), no chão onde estava.
 */
const cachePe = new WeakMap<THREE.Object3D, { coxa: THREE.Object3D; canela: THREE.Object3D; pe: THREE.Object3D }[]>();
export function pesJuntos(raiz: THREE.Object3D, forca = 1): void {
  let l = cachePe.get(raiz);
  if (!l) {
    l = [];
    const achar = (fim: string) => { let r: THREE.Object3D | undefined; raiz.traverse((o) => { if (!r && o.name.endsWith(fim)) r = o; }); return r; };
    for (const s of ['Left', 'Right']) { const coxa = achar(s + 'UpLeg'), canela = achar(s + 'Leg'), pe = achar(s + 'Foot'); if (coxa && canela && pe) l.push({ coxa, canela, pe }); }
    cachePe.set(raiz, l);
  }
  if (forca <= 0 || l.length < 2) return;
  raiz.updateMatrixWorld(true);
  raiz.getWorldQuaternion(hQr);
  raiz.getWorldPosition(hA);
  for (const p of l) {
    p.coxa.getWorldPosition(hB);
    p.pe.getWorldPosition(hAlvo);
    // no referencial do corpo: o pé fica debaixo do quadril (x 85% do quadril, z do meio), na altura de agora
    hDir.subVectors(hB, hA).applyQuaternion(hQ.copy(hQr).invert());
    const y = hAlvo.y;
    hOff.set(hDir.x * 0.85, 0, 0.02).applyQuaternion(hQr).add(hA);
    hOff.y = y;
    hAlvo.lerp(hOff, forca);
    ikPerna(p.coxa, p.canela, p.pe, hAlvo);
  }
}

/**
 * MOVIMENTO 2 · etapa 2 (12/12) — O CORPO DEITA NA CURVA: quem muda de direção correndo joga o corpo pra dentro da curva,
 * quem freia senta o quadril pra trás, quem arranca cai pra frente. Gira o corpo inteiro em torno do chão debaixo dele
 * (não a coluna) e devolve os dois pés onde estavam (IK): o peso sai de cima do pé, como no atleta.
 * `lado` > 0 = pra esquerda do corpo; `frente` > 0 = pra frente (rad); `desce` = quanto o quadril baixa (m).
 */
const dPe = [new THREE.Vector3(), new THREE.Vector3()], dH = new THREE.Vector3(), dChao = new THREE.Vector3(), dE = new THREE.Vector3(), dF = new THREE.Vector3();
const dQ = new THREE.Quaternion(), dQ2 = new THREE.Quaternion();
export type Perna = { coxa: THREE.Object3D; canela: THREE.Object3D; pe: THREE.Object3D; ponta: THREE.Object3D };
export function deitarCorpo(raiz: THREE.Object3D, quadril: THREE.Object3D | null, pernas: { Left: Perna | null; Right: Perna | null }, lado: number, frente: number, desce: number): void {
  if (!quadril?.parent || !pernas.Left || !pernas.Right || Math.abs(lado) + Math.abs(frente) + desce * 4 < 0.006) return;
  raiz.updateMatrixWorld(true);
  pernas.Left.pe.getWorldPosition(dPe[0]!); pernas.Right.pe.getWorldPosition(dPe[1]!);
  raiz.getWorldPosition(dChao); raiz.getWorldQuaternion(dQ2);
  dE.set(1, 0, 0).applyQuaternion(dQ2); dF.set(0, 0, 1).applyQuaternion(dQ2);
  dQ.setFromAxisAngle(dF, -lado).multiply(dQ2.setFromAxisAngle(dE, frente));
  quadril.getWorldPosition(dH).sub(dChao).applyQuaternion(dQ).add(dChao); dH.y -= desce;
  quadril.position.copy(quadril.parent.worldToLocal(dH));
  quadril.updateMatrixWorld(true);
  girarOssoNoMundo(quadril, dQ);
  quadril.updateMatrixWorld(true);
  ikPerna(pernas.Left.coxa, pernas.Left.canela, pernas.Left.pe, dPe[0]!);
  ikPerna(pernas.Right.coxa, pernas.Right.canela, pernas.Right.pe, dPe[1]!);
}
