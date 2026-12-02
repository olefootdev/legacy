/**
 * CORPO LEVE — quem está longe do lance, no lugar do boneco de blocos (30/11).
 *
 * É o JOHN simplificado (~3,7 mil triângulos, scripts/atleta3d/corpo-leve.mts) com os MESMOS clipes do corpo animado,
 * já assados em matrizes: a cada quadro a CPU só mistura 22 matrizes por jogador e sobe uma textura pequena. Os de
 * linha saem num desenho e os goleiros em outro, não importa quantos sejam. Uniforme, pele, cabelo, altura e passada
 * são os do corpo animado — a troca de um pro outro não muda o jogador.
 *
 * Nada aqui decide jogo — só desenha o `QuadroDoPalco`.
 */
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import type { Ficha } from '@/partidaViva/tipos';
import { ombroNatural, repouso } from '@/player-lab/digital/corpoDigital';
import { provedorDigital, type LeveDigital } from '@/player-lab/digital/registro';
import { CLIPES, type Golpe, type Loco } from './clipesMixamo';
import { bracosDeAtleta, nivelarCabeca, posturaDeAtleta } from './postura';
import { PASTA_CORPO, SOLA, ehPeca } from '@/player-lab/character/corpoBase';
import { marcosDe, numeroCom, texturaLisaDoJohn, type Marcos, type Uniforme } from './uniforme3d';

type Jogador = QuadroDoPalco['jogadores'][number];
type Clipe = Loco | Golpe;
export interface FonteLeve {
  cena: THREE.Object3D;
  clipes: Record<Clipe, THREE.AnimationClip>;
  marcha(k: Loco): { inicio: number; ciclo: number } | null;
}
/** Jogadores que cabem (22 + os que entram); passou disso, sai quem não está mais em campo. */
const LINHAS = 36;
const GRADE = 6;
const OSSOS = 22;
const LARGURA = OSSOS * 3 + 11;
const QPS = 30;
const C = 105, L = 68;
const LOCOS: Loco[] = ['parado', 'goleiroParado', 'frente', 'corrida', 'sprint', 'trote', 'costas', 'esquerda', 'direita', 'gkLadoE', 'gkLadoD', 'comemora', 'comemora2', 'lamenta', 'aplaude'];
const GOLPES: Golpe[] = ['passe', 'chute'];
const OLHA_PRA_FRENTE = new Set<Clipe>(['parado', 'goleiroParado', 'frente', 'corrida', 'sprint', 'trote', 'costas', 'esquerda', 'direita', 'gkLadoE', 'gkLadoD']);
/** Volume da casca de cabelo por corte (m). */
const VOLUME: Record<string, number> = { careca: 0, short04: 0.004, short01: 0.009, short02: 0.008, culturalibre_hair_02: 0.015, afro01: 0.03 };

interface Assado { n: number; dur: number; m: Float32Array; marcha: { inicio: number; ciclo: number } | null }
/** A caixa do refletor tem ±16 m (palco3d); a folga cobre o canto dela e a diferença entre o foco e a câmera. */
const ALCANCE_DA_SOMBRA = 28;
interface Tipo { malha: THREE.Mesh; geo: THREE.InstancedBufferGeometry; linhas: THREE.InstancedBufferAttribute; clipes: Partial<Record<Clipe, Assado>>; n: number; nSombra: number }
interface Atleta { linha: number; goleiro: boolean; fase: number; tempo: number; golpe: { k: Golpe; t: number; fim: number; entrou: number } | null; visto: number; sorte: number; w: Map<Clipe, number> }

const VERT_DECL = `
attribute vec4 aOsso, aPeso, aCor, aNor;
attribute vec2 aUv;
attribute float aLinha;
uniform sampler2D uPoses;
vec4 tex(int i) { return texelFetch(uPoses, ivec2(i, int(aLinha + 0.5)), 0); }
mat4 ossoDe(float o) { int k = int(o + 0.5) * 3; vec4 a = tex(k), b = tex(k + 1), c = tex(k + 2); return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0); }
`;
const POSE = `
  mat4 mPose = ossoDe(aOsso.x) * aPeso.x + ossoDe(aOsso.y) * aPeso.y + ossoDe(aOsso.z) * aPeso.z + ossoDe(aOsso.w) * aPeso.w;
  int parteL = int(aCor.a * 255.0 + 0.5);
  vec4 ondeL = tex(${OSSOS * 3});
  mat3 giroL = mat3(cos(ondeL.z), 0.0, -sin(ondeL.z), 0.0, 1.0, 0.0, sin(ondeL.z), 0.0, cos(ondeL.z));
`;
const POSICAO = (barra: number) => `
  vec3 pL = position;
  if (parteL == 7) pL += normalize(aNor.xyz) * (smoothstep(0.0, 1.0, aNor.w) * tex(${OSSOS * 3 + 3}).w + min(aNor.w, 0.0) * 0.02 + 0.0012);
  // a barra da camisa cobre o cós: simplificadas, as duas cascas se cruzariam
  if (parteL == 3) pL -= normalize(aNor.xyz) * 0.02 * smoothstep(${(barra - 0.03).toFixed(4)}, ${(barra + 0.02).toFixed(4)}, pL.y);
  if (parteL == 2) pL += normalize(aNor.xyz) * 0.009 * smoothstep(${(barra + 0.12).toFixed(4)}, ${(barra + 0.02).toFixed(4)}, pL.y);
  vec3 transformed = giroL * (mPose * vec4(pL, 1.0)).xyz * ondeL.w + vec3(ondeL.x, ${SOLA.toFixed(3)} * ondeL.w, ondeL.y);
`;

export class CorpoLeve3D {
  private atletas = new Map<string, Atleta>();
  private dados = new Float32Array(LARGURA * (LINHAS + 1) * 4);
  private poses = new THREE.DataTexture(this.dados, LARGURA, LINHAS + 1, THREE.RGBAFormat, THREE.FloatType);
  private cv = document.createElement('canvas');
  private costas: THREE.CanvasTexture;
  private tipos = {} as Record<'linha' | 'goleiro', Tipo>;
  /** Quem tem cabeça própria (rosto digital): um desenho por jogador, só enquanto está longe do lance. */
  private proprios = new Map<string, { malha: THREE.Mesh; linha: THREE.InstancedBufferAttribute }>();
  private quadro = 0;
  private toqueVisto = -1;
  private usados = new Set<string>();

  private constructor(private visual: (f: Ficha) => { u: Uniforme; escala: number }) {
    this.poses.needsUpdate = true;
    this.cv.width = this.cv.height = 1024;
    this.costas = new THREE.CanvasTexture(this.cv);
    this.costas.colorSpace = THREE.SRGBColorSpace;
    this.costas.anisotropy = 4;
  }

  static async carregar(scene: THREE.Scene, fontes: { linha: FonteLeve; goleiro: FonteLeve }, visual: (f: Ficha) => { u: Uniforme; escala: number }): Promise<CorpoLeve3D> {
    const eu = new CorpoLeve3D(visual);
    for (const t of ['linha', 'goleiro'] as const) {
      const r = await fetch(`${PASTA_CORPO}leve_${t}.bin`);
      const b = r.ok ? await r.arrayBuffer() : new ArrayBuffer(0);
      const n = b.byteLength > 8 ? new DataView(b).getUint32(0, true) : 0;
      // (sem o arquivo, o servidor devolve a página do jogo com 200)
      if (!n || n > 4096 || new Uint8Array(b, 4, 1)[0] !== 123) throw new Error(`leve_${t}.bin não veio`);
      const h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as { ossos: string[]; blocos: Record<string, [number, number]> };
      const bloco = (k: string) => b.slice(4 + n + h.blocos[k]![0], 4 + n + h.blocos[k]![0] + h.blocos[k]![1]);
      eu.tipos[t] = await eu.montar(t, h.ossos, bloco, fontes[t]);
      const dig = provedorDigital();
      for (const id of dig?.ids ?? []) {
        const l = await dig!.leve(id);
        if (!l || l.gol !== (t === 'goleiro')) continue;
        try { eu.montarProprio(id, l, t, h.ossos, bloco, fontes[t]); } catch (e) { console.warn('[corpo leve] cabeça própria', id, e); }
        await new Promise<void>((ok) => setTimeout(ok, 0));
      }
    }
    // só entra na cena com os dois prontos
    for (const t of Object.values(eu.tipos)) scene.add(t.malha);
    for (const p of eu.proprios.values()) scene.add(p.malha);
    return eu;
  }

  private async montar(t: 'linha' | 'goleiro', ossos: string[], bloco: (k: string) => ArrayBuffer, f: FonteLeve): Promise<Tipo> {
    if (ossos.length !== OSSOS) throw new Error(`corpo leve: ${ossos.length} ossos`);
    const geo = new THREE.InstancedBufferGeometry();
    const at = (n: string, a: THREE.TypedArray, i: number, norm = false) => geo.setAttribute(n, new THREE.BufferAttribute(a, i, norm));
    at('position', new Float32Array(bloco('pos')), 3);
    at('aNor', new Int8Array(bloco('nor')), 4, true);
    at('aUv', new Uint16Array(bloco('uv')), 2, true);
    at('aOsso', new Uint8Array(bloco('osso')), 4);
    at('aPeso', new Uint8Array(bloco('peso')), 4, true);
    at('aCor', new Uint8Array(bloco('cor')).map((v, i) => (i % 4 === 3 && v === 11 ? 2 : v)), 4, true);   // (11 = manga longa: camisa)
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bloco('idx')), 1));
    const linhas = new THREE.InstancedBufferAttribute(new Float32Array(LINHAS + 1), 1);
    linhas.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aLinha', linhas);
    geo.instanceCount = 1;   // (1 no aquecimento, pro shader compilar; depois, quantos houver)
    let mapa: THREE.Texture | null = null;
    f.cena.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; const nome = (o.userData.matOriginal as string | undefined) ?? m?.name ?? ''; if (m && ehPeca(nome, 'cabeca')) mapa = ((o.userData.matBase ?? m) as THREE.MeshStandardMaterial).map; });
    if (!mapa) throw new Error('corpo leve: sem textura da cabeça');
    const malha = new THREE.Mesh(geo, this.material(mapa, marcosDe(f.cena), t));
    malha.customDepthMaterial = this.profundidade(marcosDe(f.cena));
    malha.castShadow = true;
    malha.receiveShadow = true;
    malha.frustumCulled = false;
    const clipes: Tipo['clipes'] = {};
    for (const k of [...LOCOS, ...GOLPES]) if (f.clipes[k]) clipes[k] = await this.assar(k, ossos, f);
    if (!clipes.parado || !clipes.goleiroParado) throw new Error('corpo leve: sem clipe parado');
    const tipo: Tipo = { malha, geo, linhas, clipes, n: 0, nSombra: 0 };
    let cor = 1;
    malha.onBeforeShadow = () => { cor = geo.instanceCount; if (this.quadro > 60) geo.instanceCount = tipo.nSombra; };
    malha.onAfterShadow = () => { geo.instanceCount = cor; };
    return tipo;
  }

  /**
   * O corpo leve deste jogador: a malha comum com o porte dele, a cabeça na forma e na textura dele (os pontos da cabeça
   * leve são um subconjunto dos da cheia) e o cabelo simplificado. Sem arquivo de corpo por jogador.
   */
  private montarProprio(id: string, l: LeveDigital, t: 'linha' | 'goleiro', ossos: string[], bloco: (k: string) => ArrayBuffer, f: FonteLeve): void {
    const pos = new Float32Array(bloco('pos')), nor = new Int8Array(bloco('nor')), uv = new Uint16Array(bloco('uv')), os = new Uint8Array(bloco('osso')), pe = new Uint8Array(bloco('peso')), cor = new Uint8Array(bloco('cor')), de = new Uint16Array(bloco('de')), idx = new Uint16Array(bloco('idx'));
    const c = l.cabelo, n0 = pos.length / 3, n = n0 + c.p.length / 3 + c.faixa.p.length / 3, v = new THREE.Vector3();
    let sk: THREE.Skeleton | undefined;
    f.cena.traverse((o) => { if (!sk && (o as THREE.SkinnedMesh).isSkinnedMesh) sk = (o as THREE.SkinnedMesh).skeleton; });
    const mover = l.mover(repouso(sk!)), cabeca = ossos.indexOf('Head');
    const P = new Float32Array(n * 3), N = new Int8Array(n * 4), T = new Float32Array(n * 2), O = new Uint8Array(n * 4), W = new Uint8Array(n * 4), K = new Uint8Array(n * 4);
    P.set(pos); N.set(nor); O.set(os); W.set(pe); K.set(cor);
    for (let i = 0; i < uv.length; i++) T[i] = uv[i]! / 65535;
    for (let i = 0; i < n0; i++) {
      const parte = cor[i * 4 + 3]!, d = de[i]!;
      if (parte === 11) K[i * 4 + 3] = 10;   // goleiro digital: a manga longa é segunda pele preta, como no corpo completo
      if (d !== 65535) for (let a = 0; a < 3; a++) { P[i * 3 + a] = l.forma[d * 3 + a]!; N[i * 4 + a] = Math.round(l.normal[d * 3 + a]! * 127); }
      else if (parte !== 5 && parte !== 7) { mover(v.fromArray(pos, i * 3)); v.toArray(P, i * 3); }
    }
    const I: number[] = [];
    for (let i = 0; i < idx.length; i += 3) if (cor[idx[i]! * 4 + 3] !== 7) I.push(idx[i]!, idx[i + 1]!, idx[i + 2]!);   // (sem a casca de cabelo)
    let b = n0;
    const junta = (p: number[], nn: number[], i: number[], parte: number, u?: number[], tom?: number[]) => {
      for (let k = 0; k < p.length / 3; k++) {
        for (let a = 0; a < 3; a++) { P[(b + k) * 3 + a] = p[k * 3 + a]!; N[(b + k) * 4 + a] = Math.round(nn[k * 3 + a]! * 127); }
        if (u) { T[(b + k) * 2] = u[k * 2]!; T[(b + k) * 2 + 1] = u[k * 2 + 1]!; }
        O[(b + k) * 4] = cabeca; W[(b + k) * 4] = 255;
        K.set([Math.min(255, Math.round((tom?.[k] ?? 1) * 100)), 255, 255, parte], (b + k) * 4);
      }
      for (const x of i) I.push(b + x);
      b += p.length / 3;
    };
    junta(c.p, c.n, c.i, c.tipo === 'lamina' ? 8 : 9, c.u, c.c);
    junta(c.faixa.p, c.faixa.n, c.faixa.i, 10);
    const geo = new THREE.InstancedBufferGeometry(), at = (k: string, a: THREE.TypedArray, i: number, norm = false) => geo.setAttribute(k, new THREE.BufferAttribute(a, i, norm));
    at('position', P, 3); at('aNor', N, 4, true); at('aUv', T, 2); at('aOsso', O, 4); at('aPeso', W, 4, true); at('aCor', K, 4, true);
    geo.setIndex(I);
    const linha = new THREE.InstancedBufferAttribute(new Float32Array([LINHAS]), 1);
    linha.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aLinha', linha);
    geo.instanceCount = 1;
    const mc = marcosDe(f.cena), malha = new THREE.Mesh(geo, this.material(l.rosto, mc, t, l));
    malha.customDepthMaterial = this.profundidade(mc);
    malha.castShadow = malha.receiveShadow = true;
    malha.frustumCulled = false;
    this.proprios.set(id, { malha, linha });
  }

  /** O clipe vira matrizes de osso prontas (30 por segundo), aos poucos pra não travar a partida 2D. */
  private async assar(k: Clipe, ossos: string[], f: FonteLeve): Promise<Assado> {
    const clip = f.clipes[k], n = Math.max(2, Math.round(clip.duration * QPS) + 1);
    const raiz = new THREE.Group(), boneco = clone(f.cena);
    raiz.add(boneco);
    const ac = new Map<string, THREE.Object3D>(), inv = new Map<string, THREE.Matrix4>();
    boneco.traverse((o) => {
      if ((o as THREE.Bone).isBone) ac.set(o.name.replace(/^mixamorig:?/, ''), o);
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh) sm.skeleton.bones.forEach((b, i) => { const no = b.name.replace(/^mixamorig:?/, ''); if (!inv.has(no)) inv.set(no, sm.skeleton.boneInverses[i]!.clone().multiply(sm.bindMatrix)); });
    });
    const mixer = new THREE.AnimationMixer(boneco);
    mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1).play().clampWhenFinished = true;
    const m = new Float32Array(n * OSSOS * 12), M = new THREE.Matrix4();
    // as posturas mexem no osso por cima do clipe: cada amostra parte da pose de repouso
    const rep = [...ac.values()].map((o) => [o, o.quaternion.clone()] as const);
    let t0 = performance.now();
    for (let i = 0; i < n; i++) {
      for (const [o, q] of rep) o.quaternion.copy(q);
      mixer.setTime(0);
      mixer.setTime(Math.min((clip.duration * i) / (n - 1), clip.duration - 1e-3));
      raiz.updateMatrixWorld(true);
      if (k === 'parado') { posturaDeAtleta(boneco, 1); bracosDeAtleta(boneco, 0.9); }
      if (provedorDigital()) ombroNatural(boneco);
      // o corpo animado olha pra bola; aqui a cabeça fica no nível do horizonte (o clipe de corrida olha pro chão)
      if (OLHA_PRA_FRENTE.has(k)) nivelarCabeca(boneco, 0.06, 0.85);
      raiz.updateMatrixWorld(true);
      ossos.forEach((o, b) => {
        M.multiplyMatrices(ac.get(o)!.matrixWorld, inv.get(o)!);
        const e = M.elements, p = (i * OSSOS + b) * 12;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) m[p + r * 4 + c] = e[c * 4 + r]!;
      });
      if (performance.now() - t0 > 8) { await new Promise<void>((ok) => setTimeout(ok, 0)); t0 = performance.now(); }
    }
    mixer.stopAllAction();
    return { n, dur: clip.duration, m, marcha: CLIPES[k].v ? f.marcha(k as Loco) : null };
  }

  private profundidade(mc: Marcos): THREE.MeshDepthMaterial {
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    d.customProgramCacheKey = () => 'corpo-leve-sombra';
    d.onBeforeCompile = (sh) => {
      sh.uniforms.uPoses = { value: this.poses };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_DECL}`).replace('#include <begin_vertex>', `${POSE}\n${POSICAO(mc.barraY)}`);
    };
    return d;
  }

  private material(cabeca: THREE.Texture, mc: Marcos, t: string, dig?: LeveDigital): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
    m.customProgramCacheKey = () => `corpo-leve-${t}${dig ? '-digital' : ''}`;
    const K = OSSOS * 3;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uPoses: { value: this.poses }, uCabeca: { value: cabeca }, uLisa: { value: texturaLisaDoJohn() }, uCostas: { value: this.costas }, ...(dig ? { uFio: { value: dig.fio }, uCabelo: { value: new THREE.Color(...dig.corCabelo) }, uMecha: { value: new THREE.Color(...(dig.mecha ?? [0, 0, 0])) } } : {}) });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${VERT_DECL}
varying vec3 vRepL, vNorL, vCorL, vCor2L, vDetL; varying vec2 vUvL; varying float vLuzL, vBarbaL; flat varying int vParteL; flat varying float vCelaL;${dig ? ' varying float vTomL;' : ''}`)
        .replace('#include <beginnormal_vertex>', `${POSE}
  vec3 objectNormal = normalize(giroL * mat3(mPose) * aNor.xyz);
  vec4 camL = tex(${K + 1}), calL = tex(${K + 2}), meiL = tex(${K + 3}), tomL = tex(${K + 4}), pelL = tex(${K + 5});
  vParteL = parteL; vRepL = position; vNorL = aNor.xyz; vUvL = aUv; vCelaL = camL.w; vLuzL = calL.w; vBarbaL = tomL.w; vDetL = tex(${K + 7}).rgb;
  ${dig ? 'vTomL = aCor.r * 2.55;' : ''}
  vec3 pinta = pow(aCor.rgb, vec3(2.2));
  vCorL = parteL == 0 ? pinta * tomL.rgb : parteL == 1 ? tomL.rgb : parteL == 2 ? camL.rgb : parteL == 3 ? calL.rgb : parteL == 4 ? meiL.rgb : parteL == 5 ? tex(${K + 6}).rgb * min(vec3(1.0), pinta * 1.4 + 0.1) : parteL == 6 ? tex(${K + 8}).rgb : pelL.rgb;
  vCor2L = parteL == 1 ? pelL.rgb : parteL == 3 ? tex(${K + 9}).rgb : tex(${K + 10}).rgb;`)
        .replace('#include <begin_vertex>', POSICAO(mc.barraY));
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vRepL, vNorL, vCorL, vCor2L, vDetL; varying vec2 vUvL; varying float vLuzL, vBarbaL; flat varying int vParteL; flat varying float vCelaL;${dig ? '\nuniform sampler2D uFio; uniform vec3 uCabelo, uMecha; varying float vTomL;' : ''}
uniform sampler2D uCabeca, uCostas, uLisa;
float faixaL(float d, float a, float b) { float w = fwidth(d); return smoothstep(a - w, a + w, d) * (1.0 - smoothstep(b - w, b + w, d)); }`)
        .replace('#include <color_fragment>', `
  vec3 cL = vCorL;
  // as derivadas saem fora dos desvios (dentro deles o resultado é indefinido na placa)
  vec4 rostoL = texture2D(uCabeca, vUvL), lisaL = texture2D(uLisa, vUvL);
  bool costasL = vNorL.z < -0.2, frenteL = vNorL.z > 0.2;
  float axL = abs(vRepL.x), topoL = ${(mc.pescocoY - 0.115).toFixed(4)}, meioF = ${(mc.vFundo - 0.105).toFixed(4)};
  vec2 celaL = vec2(mod(vCelaL, ${GRADE}.0), floor(vCelaL / ${GRADE}.0));
  // costas: nome + número; frente: só o número, menor
  vec2 nCostas = vec2((0.15 - vRepL.x) / 0.30, (vRepL.y - (topoL - 0.30)) / 0.30);
  vec2 nFrente = vec2(0.5 + vRepL.x / 0.135, (vRepL.y - meioF) / 0.135 + 0.414);
  vec2 nL = costasL ? nCostas : nFrente;
  vec2 uvN = (celaL + clamp(nL, 0.02, 0.98)) / ${GRADE}.0;
  vec4 numL = textureGrad(uCostas, vec2(uvN.x, uvN.y), dFdx(costasL ? nCostas : nFrente) / ${GRADE}.0, dFdy(costasL ? nCostas : nFrente) / ${GRADE}.0);
  float dMeia = ${mc.meiaoTopoY.toFixed(4)} - vRepL.y, listras = faixaL(dMeia, 0.022, 0.052);
  float painel = faixaL(axL, 0.13, 9.0) * faixaL(abs(vRepL.z), -1.0, 0.045), barra = faixaL(${mc.barraCalcaoY.toFixed(4)} + 0.012 - vRepL.y, 0.0, 9.0);
  float golaF = vRepL.y - (${mc.vFundo.toFixed(4)} + ${mc.vIncl.toFixed(4)} * axL), golaC = vRepL.y - (${(mc.pescocoY - 0.03).toFixed(4)});
  float gola = smoothstep(-0.026, -0.022, vRepL.z > ${mc.frentePescocoZ.toFixed(4)} ? golaF : golaC) * step(axL, 0.16);
  float punho = smoothstep(${(mc.punhoX - 0.018).toFixed(4)}, ${(mc.punhoX - 0.014).toFixed(4)}, axL);
  ${dig ? `vec4 fioL = texture2D(uFio, vUvL);
  if (vParteL == 1) cL = rostoL.rgb;
  else if (vParteL == 8) { if (fioL.a < 0.22) discard; cL = vTomL > 2.3 ? uMecha * 1.5 * fioL.rgb : uCabelo * fioL.rgb * vTomL; }
  else if (vParteL == 9) cL = uCabelo * fioL.rgb * vTomL * mix(vec3(1.0), vec3(2.3, 1.45, 0.85), smoothstep(0.85, 1.7, vTomL));
  else if (vParteL == 10) cL = vec3(0.007);
  else ` : ''}if (vParteL == 1) {
    // acima da costeleta (y < 545 na pintura) a barba não manda
    vec3 r = vUvL.y * 1024.0 < 545.0 ? rostoL.rgb : mix(lisaL.rgb, rostoL.rgb, vBarbaL);
    float mx = max(r.r, max(r.g, r.b)), mn = min(r.r, min(r.g, r.b)), lum = dot(r, vec3(0.299, 0.587, 0.114));
    r = mix(r, r * vCorL, smoothstep(0.10, 0.28, mx > 0.0 ? (mx - mn) / mx : 0.0) * smoothstep(0.02, 0.10, lum));
    cL = mix(r, vCor2L * (0.5 + 9.0 * lum), 1.0 - smoothstep(0.035, 0.11, lum));
  } else if (vParteL == 2) {
    cL = mix(cL, vDetL, max(gola, punho));
    if ((costasL || frenteL) && nL.x > 0.02 && nL.x < 0.98 && nL.y > 0.02 && nL.y < (costasL ? 0.98 : 0.74)) cL = mix(cL, numL.rgb, numL.a);
  } else if (vParteL == 3) cL = mix(cL, vCor2L, max(painel, barra));
  else if (vParteL == 4) cL = mix(cL, vCor2L, listras);
  else if (vParteL == 5) cL = mix(cL, vDetL, 1.0 - smoothstep(0.014, 0.02, vRepL.y));
  else if (vParteL == 7) {
    // a casca só existe em cima do cabelo pintado: a linha da testa e a orelha saem da própria pintura
    if (dot(rostoL.rgb, vec3(0.299, 0.587, 0.114)) > 0.07) discard;
    float a = sin(vRepL.x * 420.0 + 5.0 * sin(vRepL.z * 60.0)) * 0.5 + 0.5; cL *= 0.9 + 0.5 * a; }
  diffuseColor.rgb = cL * vLuzL;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = ${dig ? 'vParteL <= 1 || vParteL >= 8 ? 0.9 : ' : ''}vParteL <= 1 ? 0.6 : vParteL == 5 ? 0.45 : vParteL == 7 ? 0.9 : 0.64;`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>${dig ? '\n  if (vParteL == 8 || vParteL == 9) normal = normalize(vNormal);   // a mecha não inverte a luz no verso' : ''}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if (vParteL >= 2 && vParteL <= 4) totalEmissiveRadiance += diffuseColor.rgb * 0.22 * pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);`);
    };
    return m;
  }

  private atleta(j: Jogador): Atleta {
    let a = this.atletas.get(j.f.id);
    if (a) return a;
    let linha = this.atletas.size;
    if (linha >= LINHAS) {
      const sai = [...this.atletas].sort((x, y) => x[1].visto - y[1].visto)[0]!;
      linha = sai[1].linha;
      this.atletas.delete(sai[0]);
    }
    let sorte = 2166136261;
    for (const ch of j.f.id) sorte = Math.imul(sorte ^ ch.charCodeAt(0), 16777619) >>> 0;
    a = { linha, goleiro: j.f.slot === 'gol', fase: (sorte % 100) / 100, tempo: (sorte % 997) / 100, golpe: null, visto: this.quadro, sorte, w: new Map() };
    this.atletas.set(j.f.id, a);
    const { u, escala } = this.visual(j.f), o = (linha * LARGURA + OSSOS * 3) * 4, cor = new THREE.Color();
    const por = (k: number, hex: string, w = 0) => { cor.set(hex); this.dados.set([cor.r, cor.g, cor.b, w], o + k * 4); };
    const dig = provedorDigital()?.cores(j.f.id), corte = u.cabelo ?? 'careca';
    this.dados[o + 3] = escala;
    por(1, u.camisa, linha); por(2, u.calcao, 1);
    por(3, u.meiao ?? u.camisa, dig ? 0.012 : VOLUME[corte] ?? 0.014);
    por(4, u.tomPele ?? '#ffffff', u.barba === undefined ? 1 : u.barba <= 0 ? 0 : u.estiloBarba === 'cheia' ? 0.55 + 0.45 * u.barba : u.estiloBarba === 'cavanhaque' || u.estiloBarba === 'bigode' ? 0.35 : 0.42 + 0.4 * u.barba); por(5, (dig ? undefined : u.corCabelo) ?? '#15100c');
    por(6, u.chuteira ?? '#121316'); por(7, u.detalhe ?? '#f4f1ea'); por(8, u.luva ?? '#f2f2f2');
    por(9, u.calcao2 ?? u.calcao); por(10, u.listrasMeiao?.[0] ?? u.calcao);
    // a célula deste jogador na folha de números (a folha sobe inteira: só quando alguém novo aparece)
    const g = this.cv.getContext('2d')!, t = this.cv.width / GRADE, cx = (linha % GRADE) * t, cy = this.cv.height - (Math.floor(linha / GRADE) + 1) * t;
    const det = u.detalhe ?? '#d4b06a';
    g.save(); g.translate(cx, cy); g.scale(t / 256, t / 256);
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = det; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 30px "Oswald", "Archivo Narrow", Inter, system-ui, sans-serif';
    g.fillText((u.nome ?? '').slice(0, 12), 128, 26);
    numeroCom(g, String(u.numero ?? 10), 128, 150, 178, det, u.contorno ?? '#1a1d24');
    g.restore();
    this.costas.needsUpdate = true;
    return a;
  }

  /** A passada deste jogador (0–1): o corpo animado continua dela, e ela continua a dele. */
  fase(id: string): number | undefined { return this.atletas.get(id)?.fase; }
  guardarFase(id: string, fase: number): void { const a = this.atletas.get(id); if (a) a.fase = fase; }

  /** `foco` = o ponto que a câmera olha (centro do campo na origem): só quem está perto dele cabe no mapa de sombra. */
  atualizar(q: QuadroDoPalco, dt: number, animados: ReadonlySet<string>, ang: (j: Jogador) => number, foco?: { x: number; z: number }): void {
    this.quadro++;
    const novoToque = q.toque && q.toque.seq !== this.toqueVisto ? q.toque : null;
    if (novoToque) this.toqueVisto = novoToque.seq;
    this.tipos.linha.n = this.tipos.goleiro.n = this.tipos.linha.nSombra = this.tipos.goleiro.nSombra = 0;
    const usados = this.usados;
    usados.clear();
    // os de perto primeiro: a sombra desenha só o começo da lista (ver onBeforeShadow)
    const perto = (j: Jogador) => (foco ? Math.hypot(j.x - C / 2 - foco.x, j.z - L / 2 - foco.z) : 0);
    for (const j of foco ? [...q.jogadores].sort((a, b) => perto(a) - perto(b)) : q.jogadores) {
      const a = this.atleta(j);
      const naSombra = perto(j) < ALCANCE_DA_SOMBRA;
      a.visto = this.quadro;
      a.tempo += dt;
      if (animados.has(j.f.id)) { a.golpe = null; continue; }
      const t = a.goleiro ? this.tipos.goleiro : this.tipos.linha;
      const pr = this.proprios.get(j.f.id);
      if (pr) { pr.linha.array[0] = a.linha; pr.linha.needsUpdate = true; pr.malha.castShadow = naSombra; usados.add(j.f.id); }
      else { t.linhas.array[t.n++] = a.linha; if (naSombra) t.nSombra = t.n; }
      const o = (a.linha * LARGURA + OSSOS * 3) * 4, an = ang(j);
      this.dados[o] = j.x - C / 2; this.dados[o + 1] = j.z - L / 2; this.dados[o + 2] = an;
      this.dados[o + 11] = j.apagado ? 0.38 : 1;
      if (novoToque?.id === j.f.id) {
        const k: Golpe = Math.abs((j.f.lado === 'home' ? C : 0) - j.x) < 30 ? 'chute' : 'passe', ini = CLIPES[k].contato ?? 0;
        if (t.clipes[k]) a.golpe = { k, t: ini, fim: Math.min(t.clipes[k]!.dur, ini + 0.75), entrou: 0 };
      }
      this.pesos(a, t, j, q, an, dt);
      this.posar(a, t);
    }
    for (const t of Object.values(this.tipos)) {
      // ninguém deste tipo agora: desenha a linha vazia (escala 0) — o primeiro desenho de um material engasga, e assim
      // ele acontece no aquecimento, não no meio do lance
      if (!t.n) t.linhas.array[0] = LINHAS;
      t.malha.visible = t.n > 0 || this.quadro < 120;
      t.geo.instanceCount = Math.max(1, t.n);
      t.linhas.needsUpdate = true;
    }
    for (const [id, p] of this.proprios) {
      const sim = usados.has(id);
      // (nos primeiros quadros desenha a linha vazia, escala 0: o primeiro desenho fica no aquecimento)
      if (!sim && p.linha.array[0] !== LINHAS) { p.linha.array[0] = LINHAS; p.linha.needsUpdate = true; }
      p.malha.visible = sim || this.quadro < 120;
    }
    this.poses.needsUpdate = true;
  }

  /** A mesma mistura de locomoção do corpo animado (mixamo3d), sem condução, golpes de bola parada e meio corpo. */
  private pesos(a: Atleta, t: Tipo, j: Jogador, q: QuadroDoPalco, ang: number, dt: number): void {
    const w = a.w; w.clear();
    const vel = Math.hypot(j.vx, j.vz), fx = Math.sin(ang), fz = Math.cos(ang);
    const frente = j.vx * fx + j.vz * fz, esq = j.vx * fz - j.vz * fx;
    const mov = Math.min(1, vel / 0.9), soma = Math.abs(frente) + Math.abs(esq) || 1;
    const poe = (k: Clipe, v: number, senao?: Clipe) => { if (v > 1e-3) { const c = t.clipes[k] ? k : senao && t.clipes[senao] ? senao : 'parado'; w.set(c, (w.get(c) ?? 0) + v); } };
    const ss = THREE.MathUtils.smoothstep;
    const festa = q.festa ?? null;
    poe(festa ? (festa.lado === j.f.lado ? (a.sorte % 3 === 0 && t.clipes.aplaude ? 'aplaude' : a.sorte % 2 && t.clipes.comemora2 ? 'comemora2' : 'comemora') : 'lamenta') : a.goleiro ? 'goleiroParado' : 'parado', 1 - mov);
    const pf = (mov * Math.max(0, frente)) / soma, s1 = ss(vel, 3.6, 5.4), s2 = ss(vel, 6.6, 8.2), t2 = 1 - ss(vel, 1.6, 2.5);
    poe('sprint', pf * s1 * s2, 'corrida'); poe('corrida', pf * s1 * (1 - s2));
    poe('trote', pf * (1 - s1) * t2, 'frente'); poe('frente', pf * (1 - s1) * (1 - t2));
    poe('costas', (mov * Math.max(0, -frente)) / soma);
    poe(a.goleiro ? 'gkLadoE' : 'esquerda', (mov * Math.max(0, esq)) / soma, 'esquerda');
    poe(a.goleiro ? 'gkLadoD' : 'direita', (mov * Math.max(0, -esq)) / soma, 'direita');
    let sw = 0, sf = 0;
    for (const [k, v] of w) { const c = t.clipes[k]!; if (c.marcha) { sw += v; sf += v * (THREE.MathUtils.clamp(vel / CLIPES[k].v!, 0.55, 2.6) / c.marcha.ciclo); } }
    if (sw > 1e-3) a.fase = (a.fase + (dt * sf) / sw) % 1;
    if (a.golpe) {
      const g = a.golpe;
      g.t += dt; g.entrou += dt;
      if (g.t >= g.fim) a.golpe = null;
      else {
        const p = Math.min(1, g.entrou / 0.06, (g.fim - g.t) / 0.15);
        for (const [k, v] of w) w.set(k, v * (1 - p));
        w.set(g.k, p);
      }
    }
  }

  /** Soma as matrizes assadas de cada clipe, interpolando entre os dois quadros vizinhos. */
  private posar(a: Atleta, t: Tipo): void {
    const base = a.linha * LARGURA * 4, N = OSSOS * 12, d = this.dados;
    d.fill(0, base, base + N);
    let total = 0;
    for (const v of a.w.values()) total += v;
    for (const [k, v] of a.w) {
      const c = t.clipes[k]!;
      const s = a.golpe?.k === k ? a.golpe.t : c.marcha ? (c.marcha.inicio + a.fase * c.marcha.ciclo) % c.dur : a.tempo % c.dur;
      const x = Math.min(c.n - 1.001, (s / c.dur) * (c.n - 1)), i = Math.floor(x), f = x - i, w1 = ((1 - f) * v) / total, w2 = (f * v) / total;
      const p = i * N, m = c.m;
      for (let e = 0; e < N; e++) d[base + e]! += m[p + e]! * w1 + m[p + N + e]! * w2;
    }
  }
}
