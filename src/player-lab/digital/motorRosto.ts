/**
 * MOTOR DO ROSTO (11/12/2026) — camadas por cima do rosto digital de um jogador (rostoDigital.ts), sem refazer arquivo:
 *
 *   forma final = forma do jogador
 *               + DNA      (genes do nosso modelo de rosto: scripts/digitalizar/dna_facial.py)
 *               + idade    (ajuste f_idade da cabeça do JOHN + rugas/grisalho no shader)
 *               + expressão(sobrancelha, pálpebra, boca, maçãs: ajustes da cabeça do JOHN)
 *   pele final  = textura + rugas da idade + suor + barro + corte no supercílio (uniformes do shader do rosto)
 *
 * Tudo roda no aparelho, em milissegundos (2114 pontos). Os arquivos do modelo ficam na pasta do corpo (fora do git).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ARQUIVO_CORPO, PASTA_CORPO } from '../character/corpoBase';
import type { RostoDigital } from './rostoDigital';

// ───────────────────────── DNA (o nosso modelo de rosto) ─────────────────────────
export interface ModeloDNA { k: number; n: number; media: Float32Array; comp: Float32Array[]; desvio: number[]; variancia: number[]; elenco: Record<string, number[]>; /** O ajuste do JOHN mais parecido com cada gene ('misto' quando nenhum explica). */ nomes: string[] }
let modelo: Promise<ModeloDNA> | undefined;
export function carregarDNA(pasta = `${PASTA_CORPO}digital/`): Promise<ModeloDNA> {
  return (modelo ??= (async () => {
    const [b, e] = await Promise.all([fetch(`${pasta}dna_modelo.bin`).then((r) => r.arrayBuffer()), fetch(`${pasta}dna_elenco.json`).then((r) => r.json())]);
    const n0 = new Uint32Array(b, 0, 1)[0]!, cab = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n0))) as { n: number; k: number };
    const f = new Float32Array(b.slice(4 + n0)), N = cab.n * 3;
    return { k: cab.k, n: cab.n, media: f.subarray(0, N), comp: Array.from({ length: cab.k }, (_, i) => f.subarray(N * (i + 1), N * (i + 2))), desvio: e.desvio, variancia: e.variancia, elenco: e.dna, nomes: e.nomes ?? [] };
  })());
}
/** Genes de uma forma qualquer (em desvios-padrão). Serve para quem não está no modelo (ex.: jogador real). */
export function genesDe(m: ModeloDNA, forma: ArrayLike<number>): number[] {
  return m.comp.map((c, i) => { let s = 0; for (let j = 0; j < c.length; j++) s += (forma[j]! - m.media[j]!) * c[j]!; return s / m.desvio[i]!; });
}
/** Forma pronta a partir de genes (rosto novo, sem base). */
export function formaDosGenes(m: ModeloDNA, genes: number[]): Float32Array {
  const o = new Float32Array(m.media);
  genes.forEach((g, i) => { if (g) { const c = m.comp[i]!, k = g * m.desvio[i]!; for (let j = 0; j < o.length; j++) o[j]! += k * c[j]!; } });
  return o;
}

// ───────────────────────── ajustes da cabeça do JOHN (idade e expressão) ─────────────────────────
let ajustes: Promise<Record<string, Float32Array>> | undefined;
/** Os 64 ajustes (f_*) da cabeça do JOHN como deslocamentos por ponto (mesma malha do rosto digital). */
export function carregarAjustes(): Promise<Record<string, Float32Array>> {
  return (ajustes ??= (async () => {
    const g = await new GLTFLoader().loadAsync(ARQUIVO_CORPO.linha);
    let o: Record<string, Float32Array> = {};
    g.scene.traverse((x) => {
      const m = x as THREE.Mesh;
      if (!m.isMesh || !m.morphTargetDictionary || !('f_idade_p' in m.morphTargetDictionary)) return;
      const alvos = m.geometry.morphAttributes.position!, rel = m.geometry.morphTargetsRelative, base = m.geometry.attributes.position!.array as Float32Array;
      o = Object.fromEntries(Object.entries(m.morphTargetDictionary).map(([nome, i]) => {
        const a = alvos[i]!.array as Float32Array;
        return [nome, rel ? new Float32Array(a) : a.map((v, j) => v - base[j]!)];
      }));
    });
    return o;
  })());
}

// ───────────────────────── expressões ─────────────────────────
export type Expressao = 'neutra' | 'alegria' | 'confiante' | 'nervoso' | 'raiva' | 'tristeza' | 'concentrado';
/** Cada expressão = pesos dos ajustes do JOHN (o sufixo _p/_n diz o lado). Calibrado no /dev/digital?motor=1. */
/** Gestos procedurais (gestos(), abaixo): sorriso (+ sobe os cantos da boca, − desce), franze (sobrancelha de dentro
 *  desce e junta), ergue (sobrancelha de dentro sobe: medo/tristeza), maca (bochecha sobe junto do sorriso). */
export type Gesto = 'g_sorriso' | 'g_franze' | 'g_ergue' | 'g_maca';
export const EXPRESSOES: Record<Expressao, Record<string, number>> = {
  neutra: {},
  alegria: { g_sorriso: 1, g_maca: 1, f_boca_largura_p: 0.6, f_palpebras_n: 0.25 },
  confiante: { g_sorriso: 0.45, g_maca: 0.4, f_palpebras_n: 0.25, f_queixo_frente_p: 0.2 },
  nervoso: { g_ergue: 0.9, g_sorriso: -0.3, f_sobrancelha_altura_p: 0.5, f_boca_largura_n: 0.4 },
  raiva: { g_franze: 1, g_sorriso: -0.45, f_sobrancelha_angulo_n: 0.8, f_palpebras_n: 0.45, f_nariz_narinas_p: 0.6, f_boca_largura_n: 0.3 },
  tristeza: { g_ergue: 1, g_sorriso: -0.8, f_palpebras_p: 0.3, f_boca_largura_n: 0.3 },
  concentrado: { g_franze: 0.45, f_palpebras_n: 0.25, f_labio_superior_n: 0.2 },
};

/**
 * Gestos procedurais: os ajustes do JOHN dizem ONDE ficam os cantos da boca (os pontos que o f_boca_largura mais
 * mexe) e a ponta de dentro da sobrancelha (o f_sobrancelha_angulo); o gesto move a região em volta, com queda suave.
 */
function gestos(base: Float32Array, aj: Record<string, Float32Array>): Record<Gesto, Float32Array> {
  const n = base.length / 3, P = (i: number) => new THREE.Vector3(base[i * 3]!, base[i * 3 + 1]!, base[i * 3 + 2]!);
  const maior = (d: Float32Array | undefined, lado: number, eixo = 0) => {
    let melhor = -1, v = 0;
    if (d) for (let i = 0; i < n; i++) { const x = base[i * 3]!; if (Math.sign(x) !== lado) continue; const m = Math.abs(d[i * 3 + eixo]!) + 0.3 * Math.hypot(d[i * 3]!, d[i * 3 + 1]!, d[i * 3 + 2]!); if (m > v) { v = m; melhor = i; } }
    return melhor < 0 ? undefined : P(melhor);
  };
  const cantos = [maior(aj.f_boca_largura_p, -1), maior(aj.f_boca_largura_p, 1)];
  const sobr = [maior(aj.f_sobrancelha_angulo_p, -1, 1), maior(aj.f_sobrancelha_angulo_p, 1, 1)];
  const mov = (centros: (THREE.Vector3 | undefined)[], raio: number, desl: (c: THREE.Vector3, lado: number) => THREE.Vector3) => {
    const o = new Float32Array(base.length), p = new THREE.Vector3();
    centros.forEach((c, k) => {
      if (!c) return; const lado = k === 0 ? -1 : 1, d = desl(c, lado);
      for (let i = 0; i < n; i++) {
        p.fromArray(base, i * 3); if (p.z < c.z - 0.03) continue;           // só a frente do rosto
        const t = 1 - p.distanceTo(c) / raio; if (t <= 0) continue;
        const w = t * t * (3 - 2 * t); o[i * 3]! += d.x * w; o[i * 3 + 1]! += d.y * w; o[i * 3 + 2]! += d.z * w;
      }
    });
    return o;
  };
  return {
    g_sorriso: mov(cantos, 0.026, (_, l) => new THREE.Vector3(0.0035 * l, 0.0055, -0.0025)),
    g_maca: mov(cantos.map((c, k) => c && c.clone().add(new THREE.Vector3(k === 0 ? -0.012 : 0.012, 0.026, -0.004))), 0.022, () => new THREE.Vector3(0, 0.0025, 0.0012)),
    g_franze: mov(sobr, 0.02, (_, l) => new THREE.Vector3(-0.0025 * l, -0.0035, 0.0008)),
    g_ergue: mov(sobr, 0.02, (_, l) => new THREE.Vector3(-0.001 * l, 0.004, 0)),
  };
}

// ───────────────────────── a pele (uniformes do shader do rosto) ─────────────────────────
export interface Pele { idade: number; suor: number; barro: number; corte: number; grisalho: number }
export const PELE_ZERO: Pele = { idade: 0, suor: 0, barro: 0, corte: 0, grisalho: 0 };

/** Idade (anos) → peso do ajuste de idade na forma, rugas na pele e grisalho no cabelo. Até 26 anos nada muda. */
export function efeitoDaIdade(anos: number): { forma: number; rugas: number; grisalho: number } {
  const t = Math.max(0, anos - 26);
  return { forma: Math.min(1, t / 16), rugas: Math.min(1, t / 14), grisalho: Math.min(1, Math.max(0, anos - 33) / 12) };
}

// ───────────────────────── aplicar ─────────────────────────
export interface Camadas {
  /** Genes absolutos (desvios-padrão). Só os genes informados mudam; o resto do rosto (o que o DNA não descreve) fica. */
  genes?: (number | undefined)[];
  /** Forma inteira de outro DNA (jovem gerado): substitui a forma do jogador. */
  forma?: Float32Array;
  idade?: number;
  expressao?: Expressao | Record<string, number>;
  /** 0–1 cada. */
  suor?: number; barro?: number; corte?: number;
  /** Camada de detalhes (rugas/poros da foto): 1 = como veio, 0 = lisa, 2 = marcada. A idade soma por cima. */
  detalhe?: number;
}

interface Estado { base: Float32Array; normalBase: Float32Array; grupos?: Int32Array; genes0?: number[]; gestos?: Record<Gesto, Float32Array> }
const estados = new WeakMap<RostoDigital, Estado>();

/** Aplica as camadas no rosto (vale para todos os corpos que usam este RostoDigital). Chamar depois de aplicarRostoDigital. */
export async function aplicarCamadas(boneco: THREE.Object3D, r: RostoDigital, c: Camadas): Promise<void> {
  let e = estados.get(r);
  if (!e) { e = { base: new Float32Array(r.forma), normalBase: new Float32Array(r.normal) }; estados.set(r, e); }
  const precisaDNA = c.genes?.some((g) => g !== undefined), [m, aj] = await Promise.all([precisaDNA ? carregarDNA() : undefined, carregarAjustes()]);
  const out = new Float32Array(c.forma ?? e.base);
  if (m && c.genes) {
    e.genes0 ??= genesDe(m, e.base);
    c.genes.forEach((g, i) => {
      if (g === undefined || i >= m.k) return;
      const k = (g - e!.genes0![i]!) * m.desvio[i]!, cc = m.comp[i]!;
      for (let j = 0; j < out.length; j++) out[j]! += k * cc[j]!;
    });
  }
  const pesos: Record<string, number> = { ...(typeof c.expressao === 'string' ? EXPRESSOES[c.expressao] : c.expressao ?? {}) };
  const id = efeitoDaIdade(c.idade ?? 0);
  if (id.forma) pesos.f_idade_p = (pesos.f_idade_p ?? 0) + id.forma;
  e.gestos ??= gestos(e.base, aj);
  for (const [nome, w] of Object.entries(pesos)) { const d = aj[nome] ?? e.gestos[nome as Gesto]; if (d && w) for (let j = 0; j < out.length; j++) out[j]! += w * d[j]!; }
  r.forma.set(out);
  // normais: se a forma mudou muito (DNA/jovem), recalcula soldando os pontos repetidos das costuras da UV
  const geo = acharGeometria(boneco, r);
  if (geo) {
    if (c.forma || precisaDNA || Object.keys(pesos).length) { e.grupos ??= gruposDeCostura(e.base); r.normal.set(normais(out, geo.index!, e.grupos)); } else r.normal.set(e.normalBase);
    geo.attributes.position!.needsUpdate = true; geo.attributes.normal!.needsUpdate = true; geo.computeBoundingSphere();
  }
  const u = boneco.userData.uPele as { value: THREE.Vector4 } | undefined, uc = boneco.userData.uCorte as { value: number } | undefined;
  if (u) u.value.set(id.rugas, c.suor ?? 0, c.barro ?? 0, id.grisalho);
  if (uc) uc.value = c.corte ?? 0;
  const ud = boneco.userData.uDetalhe as { value: number } | undefined;
  if (ud) ud.value = (c.detalhe ?? 1) + 0.6 * id.rugas;
  const ug = boneco.userData.uGrisalho as { value: number } | undefined;
  if (ug) ug.value = id.grisalho;
}

function acharGeometria(boneco: THREE.Object3D, r: RostoDigital): THREE.BufferGeometry | undefined {
  let g: THREE.BufferGeometry | undefined;
  boneco.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry?.attributes.position?.array === r.forma) g = m.geometry; });
  return g;
}

/** Pontos na mesma posição (costura da UV) → mesmo grupo, para a normal sair contínua. */
function gruposDeCostura(p: Float32Array): Int32Array {
  const g = new Int32Array(p.length / 3), visto = new Map<string, number>();
  for (let i = 0; i < g.length; i++) {
    const k = `${Math.round(p[i * 3]! * 1e5)},${Math.round(p[i * 3 + 1]! * 1e5)},${Math.round(p[i * 3 + 2]! * 1e5)}`;
    const j = visto.get(k); if (j === undefined) { visto.set(k, i); g[i] = i; } else g[i] = j;
  }
  return g;
}
function normais(p: Float32Array, index: THREE.BufferAttribute, grupos: Int32Array): Float32Array {
  const n = new Float32Array(p.length), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const I = index.array;
  for (let t = 0; t < I.length; t += 3) {
    const i0 = I[t]!, i1 = I[t + 1]!, i2 = I[t + 2]!;
    a.fromArray(p, i0 * 3); b.fromArray(p, i1 * 3); c.fromArray(p, i2 * 3);
    b.sub(a); c.sub(a); b.cross(c);
    for (const i of [i0, i1, i2]) { const g = grupos[i]!; n[g * 3]! += b.x; n[g * 3 + 1]! += b.y; n[g * 3 + 2]! += b.z; }
  }
  for (let i = 0; i < grupos.length; i++) {
    const g = grupos[i]!, x = n[g * 3]!, y = n[g * 3 + 1]!, z = n[g * 3 + 2]!, l = Math.hypot(x, y, z) || 1;
    n[i * 3] = x / l; n[i * 3 + 1] = y / l; n[i * 3 + 2] = z / l;
  }
  return n;
}
