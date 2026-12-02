/**
 * EXPORT ENGINE — GLB de verdade (GLTFExporter) + validação por REIMPORTAÇÃO.
 *
 * Perfil "olefoot-atleta-v1": o GLB sai com o esqueleto Mixamo, as medidas do corpo (posições e
 * inversas dos ossos), o rosto do DNA embutido na malha + os morphs de expressão e olhar, só o corte de
 * cabelo escolhido, a textura de pele embutida, os MARCOS do corpo nos extras e o próprio DNA
 * (`extras.olefootDna`). As peças do uniforme saem com NOME de material (camisa, calcao, meiao…)
 * e a cor principal: o desenho do uniforme é pintado pelo shader do jogo (não há UV nas peças),
 * então reimportar no Olefoot devolve o uniforme inteiro; fora do Olefoot ele aparece liso.
 * O jogo em si não consome GLB por jogador: consome o DNA (JSON) em cima dos corpos do pool.
 */
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PlayerDNA } from '../types/dna';

export const OSSOS_OBRIGATORIOS = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];

export interface RelatorioDeArquivo {
  ok: boolean;
  bytes: number;
  malhas: number;
  malhasComPele: number;
  triangulos: number;
  vertices: number;
  ossos: number;
  ossosFaltando: string[];
  materiais: string[];
  texturas: number;
  morphs: number;
  animacoes: string[];
  alturaM: number;
  /** Frente = +Z e pés no chão (y≈0)? */
  orientacaoOk: boolean;
  temDna: boolean;
  erros: string[];
  avisos: string[];
}

/** Lê uma cena (carregada ou reimportada) e mede o que o motor do Olefoot exige. */
export function inspecionar(cena: THREE.Object3D, bytes: number, animacoes: THREE.AnimationClip[] = []): RelatorioDeArquivo {
  const r: RelatorioDeArquivo = { ok: false, bytes, malhas: 0, malhasComPele: 0, triangulos: 0, vertices: 0, ossos: 0, ossosFaltando: [], materiais: [], texturas: 0, morphs: 0,
    animacoes: animacoes.map((a) => a.name), alturaM: 0, orientacaoOk: true, temDna: false, erros: [], avisos: [] };
  const ossos = new Set<string>(), texturas = new Set<THREE.Texture>(), mats = new Set<string>();
  const caixa = new THREE.Box3();
  cena.updateMatrixWorld(true);
  cena.traverse((o) => {
    if ((o as THREE.Bone).isBone) ossos.add(o.name.replace(/^mixamorig:?/, ''));
    if ((o.userData as { olefootDna?: unknown }).olefootDna) r.temDna = true;
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh || !m.visible) return;
    r.malhas++;
    const g = m.geometry;
    const pos = g.getAttribute('position');
    if (!pos) { r.erros.push(`${m.name}: sem posições`); return; }
    r.vertices += pos.count;
    r.triangulos += Math.floor((g.index ? g.index.count : pos.count) / 3);
    if (!g.getAttribute('normal')) r.erros.push(`${m.name}: sem normais`);
    for (let i = 0; i < Math.min(pos.count, 2000); i++) if (!Number.isFinite(pos.getX(i))) { r.erros.push(`${m.name}: posição inválida (NaN)`); break; }
    if (m.isSkinnedMesh) {
      r.malhasComPele++;
      if (!g.getAttribute('skinIndex') || !g.getAttribute('skinWeight')) r.erros.push(`${m.name}: sem pesos de pele`);
    }
    r.morphs = Math.max(r.morphs, Object.keys(m.morphTargetDictionary ?? {}).length);
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (!mat) { r.erros.push(`${m.name}: sem material`); continue; }
      mats.add(mat.name || '(sem nome)');
      const mp = (mat as THREE.MeshStandardMaterial).map;
      if (mp) texturas.add(mp);
    }
    if (!g.boundingBox) g.computeBoundingBox();
    caixa.union(g.boundingBox!.clone().applyMatrix4(m.isSkinnedMesh ? new THREE.Matrix4() : m.matrixWorld));
  });
  r.ossos = ossos.size;
  r.materiais = [...mats].sort();
  r.texturas = texturas.size;
  r.ossosFaltando = OSSOS_OBRIGATORIOS.filter((n) => !ossos.has(n));
  if (!caixa.isEmpty()) {
    r.alturaM = Math.round((caixa.max.y - caixa.min.y) * 100) / 100;
    // repouso do gerador: pés em y≈0, corpo mais alto que largo/profundo, em metros
    r.orientacaoOk = Math.abs(caixa.min.y) < 0.12 && caixa.max.y - caixa.min.y > caixa.max.z - caixa.min.z;
  }
  if (!r.malhas) r.erros.push('arquivo sem malha');
  if (r.ossosFaltando.length) r.erros.push(`esqueleto incompleto: faltam ${r.ossosFaltando.length} ossos (${r.ossosFaltando.slice(0, 4).join(', ')}…)`);
  if (r.alturaM && (r.alturaM < 1.4 || r.alturaM > 2.3)) r.erros.push(`escala fora do esperado: ${r.alturaM} m de altura (o jogo espera metros)`);
  if (!r.orientacaoOk) r.avisos.push('orientação diferente do padrão (Y pra cima, pés em y=0)');
  if (r.malhas && !r.malhasComPele) r.avisos.push('nenhuma malha presa ao esqueleto (não vai animar)');
  if (!r.morphs) r.avisos.push('sem morph targets (rosto não editável nem expressivo)');
  r.ok = r.erros.length === 0;
  return r;
}

export interface Exportado { glb: ArrayBuffer; relatorio: RelatorioDeArquivo; ms: number }

const COR_PRINCIPAL: [string, (d: PlayerDNA) => string][] = [
  ['camisa', (d) => d.uniform.camisa], ['calcao', (d) => d.uniform.calcao], ['meiao', (d) => d.uniform.meiao ?? d.uniform.camisa],
  ['chuteira', (d) => d.uniform.chuteira ?? '#16181d'], ['luva', (d) => d.uniform.luva ?? '#f2f2f2'],
];

/**
 * Exporta o boneco como está (com o DNA aplicado) e VALIDA reimportando o próprio arquivo:
 * só volta `relatorio.ok` se o GLB abriu de novo com esqueleto, malhas e morphs no lugar.
 */
export async function exportarGlb(boneco: THREE.Object3D, dna: PlayerDNA, animacoes: THREE.AnimationClip[] = []): Promise<Exportado> {
  const t0 = performance.now();
  // materiais do jogo têm shader injetado: pro arquivo vão materiais padrão com o MESMO nome
  const trocados: { m: THREE.Mesh; mat: THREE.Material | THREE.Material[] }[] = [];
  boneco.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const original = m.material as THREE.MeshStandardMaterial;
    const nome = ((m.userData.matOriginal as string | undefined) ?? original.name ?? '').toLowerCase();
    const limpo = new THREE.MeshStandardMaterial({ name: nome, color: original.color.clone(), roughness: original.roughness, metalness: 0, map: original.map ?? null,
      alphaTest: original.alphaTest, side: original.side, transparent: false });
    const principal = COR_PRINCIPAL.find(([p]) => nome.startsWith(p));
    if (principal) limpo.color.set(principal[1](dna));
    trocados.push({ m, mat: m.material });
    m.material = limpo;
  });
  // ROSTO EMBUTIDO: os 64 morphs de rosto por extenso pesavam ~9 MB no arquivo. O rosto do DNA
  // entra na geometria e só ficam os morphs de EXPRESSÃO e de olhar (o DNA vai nos extras: ao
  // reimportar no Lab o atleta é remontado e volta editável).
  const geometrias: { m: THREE.Mesh; geo: THREE.BufferGeometry; dic?: Record<string, number>; inf?: number[] }[] = [];
  boneco.traverse((o) => {
    const m = o as THREE.Mesh;
    const dic = m.morphTargetDictionary, inf = m.morphTargetInfluences, alvos = m.geometry?.morphAttributes?.position;
    if (!m.isMesh || !dic || !inf || !alvos || !Object.keys(dic).some((k) => k.startsWith('f_'))) return;
    const geo = m.geometry.clone();
    const pos = (geo.getAttribute('position') as THREE.BufferAttribute).clone();
    const rel = m.geometry.morphTargetsRelative;
    const ficam: string[] = [];
    for (const [nome, i] of Object.entries(dic)) {
      if (!nome.startsWith('f_')) { ficam.push(nome); continue; }
      const w = inf[i] ?? 0, a = alvos[i];
      if (!w || !a) continue;
      for (let v = 0; v < pos.count; v++) {
        pos.setXYZ(v, pos.getX(v) + w * (a.getX(v) - (rel ? 0 : pos.getX(v))), pos.getY(v) + w * (a.getY(v) - (rel ? 0 : pos.getY(v))), pos.getZ(v) + w * (a.getZ(v) - (rel ? 0 : pos.getZ(v))));
      }
    }
    geo.setAttribute('position', pos);
    geo.morphAttributes = { position: ficam.map((n) => alvos[dic[n]!]!) };
    geo.computeVertexNormals();
    geometrias.push({ m, geo: m.geometry, dic, inf });
    m.geometry = geo;
    m.morphTargetDictionary = Object.fromEntries(ficam.map((n, k) => [n, k]));
    m.morphTargetInfluences = ficam.map(() => 0);
  });
  const anterior = boneco.userData.olefootDna;
  const { miniatura: _mini, ...semMiniatura } = dna;
  boneco.userData.olefootDna = JSON.stringify(semMiniatura);
  boneco.userData.olefootPerfil = 'olefoot-atleta-v1';
  try {
    const glb = (await new GLTFExporter().parseAsync(boneco, { binary: true, onlyVisible: true, animations: animacoes, maxTextureSize: 1024 })) as ArrayBuffer;
    const relatorio = await validarGlb(glb);
    if (!relatorio.temDna) relatorio.avisos.push('o DNA não voltou nos extras do arquivo');
    return { glb, relatorio, ms: Math.round(performance.now() - t0) };
  } finally {
    for (const t of trocados) t.m.material = t.mat;
    for (const g of geometrias) { g.m.geometry.dispose(); g.m.geometry = g.geo; g.m.morphTargetDictionary = g.dic; g.m.morphTargetInfluences = g.inf; }
    boneco.userData.olefootDna = anterior;
  }
}

/** Abre o GLB (de qualquer origem) e devolve o relatório — é o teste de reimportação. */
export async function validarGlb(glb: ArrayBuffer): Promise<RelatorioDeArquivo> {
  try {
    const g = await new GLTFLoader().parseAsync(glb, '');
    return inspecionar(g.scene, glb.byteLength, g.animations);
  } catch (e) {
    const r = inspecionar(new THREE.Group(), glb.byteLength);
    r.erros = [`o arquivo não abre: ${e instanceof Error ? e.message : String(e)}`];
    r.ok = false;
    return r;
  }
}

/** Lê o DNA gravado num GLB exportado pelo Lab (se houver). */
export function dnaDoArquivo(cena: THREE.Object3D): unknown {
  let achado: unknown;
  cena.traverse((o) => { const v = (o.userData as { olefootDna?: string }).olefootDna; if (v && !achado) { try { achado = JSON.parse(v); } catch { /* ignora */ } } });
  return achado;
}
