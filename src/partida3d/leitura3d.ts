/** LEITURA no gramado da cabine: espaço livre, linha defensiva, os dois do duelo e os futuros da decisão (leitura.ts). */
import * as THREE from 'three';
import type { EspacoLivre, Futuro, LinhaViva } from '@/partidaViva/leitura';

const C = 105, L = 68;
// (azul tracejado: branco liso se confundia com as marcas do campo)
const COR_LINHA = [new THREE.Color('#58c8ff'), new THREE.Color('#ffb020'), new THREE.Color('#ff1f12')];
/** Uma cor por opção, na ordem da tela (a mesma da etiqueta). */
export const COR_DO_FUTURO = ['#f2e61e', '#4fd8ff', '#ff8ad1'];

const plano = (frag: string, u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vUv; uniform vec3 uCor; uniform float uForca, uT; void main() { ${frag} \n#include <colorspace_fragment>\n }`,
});
const unif = (cor: THREE.ColorRepresentation) => ({ uCor: { value: new THREE.Color(cor) }, uForca: { value: 0 }, uT: { value: 0 } });

/** Fita no chão (ou no ar) ao longo de uma curva; a largura e o comprimento são em metros. */
class Fita {
  readonly malha: THREE.Mesh;
  readonly u: ReturnType<typeof unif>;
  private pos: Float32Array;
  constructor(cena: THREE.Scene, private n: number, frag: string, cor: THREE.ColorRepresentation) {
    const g = new THREE.BufferGeometry(), uv = new Float32Array((n + 1) * 4), idx: number[] = [];
    this.pos = new Float32Array((n + 1) * 6);
    for (let i = 0; i <= n; i++) { uv.set([i / n, 0, i / n, 1], i * 4); if (i) { const o = i * 2; idx.push(o - 2, o - 1, o, o - 1, o + 1, o); } }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.u = unif(cor);
    this.malha = new THREE.Mesh(g, plano(frag, this.u));
    this.malha.frustumCulled = false; this.malha.renderOrder = 2; this.malha.visible = false;
    cena.add(this.malha);
  }
  por(pontos: { x: number; z: number }[], larg: number, alto = 0): void {
    const m = pontos.length - 1;
    for (let i = 0; i <= this.n; i++) {
      const f = (i / this.n) * m, k = Math.min(m - 1, Math.floor(f)), t = f - k, a = pontos[k]!, b = pontos[k + 1]!;
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
      const nx = (-dz / d) * (larg / 2), nz = (dx / d) * (larg / 2), y = 0.05 + alto * 4 * (i / this.n) * (1 - i / this.n);
      this.pos.set([x - C / 2 + nx, y, z - L / 2 + nz, x - C / 2 - nx, y, z - L / 2 - nz], i * 6);
    }
    this.malha.geometry.attributes.position!.needsUpdate = true;
  }
}

export interface LeituraNoQuadro {
  linha: LinhaViva | null; espaco: EspacoLivre[]; futuros: Futuro[]; duelo: { x: number; z: number; nosso: boolean }[];
  /** INTELIGÊNCIA (16/12, corridas.ts): o giz das corridas sem bola — o mesmo do campo 2D, no gramado da cabine. */
  corridas?: { x0: number; z0: number; x1: number; z1: number; isca: boolean }[];
}

export class Leitura3D {
  private t = 0;
  private manchas: { m: THREE.Mesh; u: ReturnType<typeof unif>; id: string | null }[] = [];
  private trechos: Fita[] = [];
  private forcaTrecho: number[] = [0, 0, 0, 0];
  private fut: Fita[] = [];
  private aneis: { m: THREE.Mesh; u: ReturnType<typeof unif> }[] = [];
  private corr: Fita[] = [];

  constructor(cena: THREE.Scene) {
    const disco = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < 2; i++) {
      const u = unif('#8dff5a');
      const m = new THREE.Mesh(disco, plano('float r = length(vUv - 0.5) * 2.0; float borda = smoothstep(1.0, 0.94, r) * smoothstep(0.80, 0.9, r); float onda = smoothstep(0.1, 0.0, abs(r - fract(uT * 0.8))) * (1.0 - r); gl_FragColor = vec4(uCor, uForca * (0.75 * borda + 0.22 * smoothstep(1.0, 0.2, r) + 0.45 * onda));', u));
      m.scale.set(8.4, 1, 8.4); m.frustumCulled = false; m.renderOrder = 2; m.visible = false;
      cena.add(m);
      this.manchas.push({ m, u, id: null });
    }
    const anel = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < 2; i++) {
      const u = unif(i ? '#f4f1ea' : '#f2e61e');
      const m = new THREE.Mesh(anel, plano('vec2 p = vUv - 0.5; float r = length(p) * 2.0; float seg = step(0.35, fract((atan(p.y, p.x) / 6.2832) * 8.0 + uT * 0.35)); gl_FragColor = vec4(uCor, uForca * seg * smoothstep(1.0, 0.94, r) * smoothstep(0.74, 0.82, r));', u));
      m.scale.set(3, 1, 3); m.frustumCulled = false; m.renderOrder = 2; m.visible = false;
      cena.add(m);
      this.aneis.push({ m, u });
    }
    for (let i = 0; i < 4; i++) this.trechos.push(new Fita(cena, 1, 'float l = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y); float traco = mix(step(0.42, fract(vUv.x * 11.0)), 1.0, smoothstep(0.55, 0.85, uForca)); float pulsa = 1.0 + 0.35 * sin(uT * 13.0) * smoothstep(0.85, 0.95, uForca); gl_FragColor = vec4(uCor * (1.0 + 0.8 * smoothstep(0.85, 0.95, uForca)), min(1.0, uForca * l * traco * pulsa));', '#58c8ff'));
    // a corrida sem bola: tracejado que anda rumo a onde ele ataca, com a ponta mais forte (a seta)
    for (let i = 0; i < 3; i++) this.corr.push(new Fita(cena, 8, 'float l = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y); float traco = step(0.45, fract(vUv.x * 7.0 - uT * 2.2)); float ponta = 0.55 + 0.45 * smoothstep(0.6, 1.0, vUv.x); gl_FragColor = vec4(uCor, uForca * l * traco * ponta * 0.95);', '#f2e61e'));
    for (let i = 0; i < 3; i++) this.fut.push(new Fita(cena, 32, 'float l = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.75, vUv.y); float passo = 0.45 + 0.55 * step(0.38, fract(vUv.x * 9.0 - uT * 1.6)); float entra = smoothstep(uForca * 1.15, uForca * 1.15 - 0.15, vUv.x); gl_FragColor = vec4(uCor, l * passo * entra * 0.95);', COR_DO_FUTURO[i]!));
  }

  atualizar(l: LeituraNoQuadro | null, dt: number): void {
    this.t += dt;
    const vai = (u: { value: number }, alvo: number, vel: number) => { u.value += (alvo - u.value) * Math.min(1, dt * vel); return u.value > 0.01; };
    // Espaço: cada mancha segue um receptor (não pula de um pro outro acesa).
    const livres = [...(l?.espaco ?? [])];
    for (const s of this.manchas) {
      const k = livres.findIndex((e) => e.id === s.id);
      let e = k >= 0 ? livres.splice(k, 1)[0] : undefined;
      if (!e && s.u.uForca.value < 0.06) { e = livres.find((x) => !this.manchas.some((o) => o !== s && o.id === x.id)); if (e) { livres.splice(livres.indexOf(e), 1); s.id = e.id; s.m.position.set(e.x - C / 2, 0.04, e.z - L / 2); } }
      if (e) { s.m.position.x += (e.x - C / 2 - s.m.position.x) * Math.min(1, dt * 7); s.m.position.z += (e.z - L / 2 - s.m.position.z) * Math.min(1, dt * 7); } else if (s.u.uForca.value < 0.06) s.id = null;
      s.u.uT.value = this.t;
      s.m.visible = vai(s.u.uForca, e ? 1 : 0, e ? 9 : 5);
    }
    const tr = l?.linha?.trechos ?? [];
    this.trechos.forEach((f, i) => {
      const t = tr[i];
      if (t) { f.por([t.a, t.b], t.estado === 2 ? 0.8 : t.estado === 1 ? 0.6 : 0.42); f.u.uCor.value.lerp(COR_LINHA[t.estado]!, Math.min(1, dt * 16)); }
      f.u.uT.value = this.t;
      f.malha.visible = vai(f.u.uForca, t ? (t.estado === 2 ? 1 : t.estado === 1 ? 0.8 : 0.5) : 0, t?.estado === 2 ? 14 : 6);
    });
    const fu = l?.futuros ?? [];
    this.fut.forEach((f, i) => {
      const x = fu[i];
      f.u.uT.value = this.t;
      if (x) f.por(x.pontos, 0.75, x.alto);
      f.malha.visible = vai(f.u.uForca, x ? 1 : 0, x ? 3.2 : 12);
    });
    const cr = l?.corridas ?? [];
    this.corr.forEach((f, i) => {
      const x = cr[i];
      f.u.uT.value = this.t;
      if (x) { f.por([{ x: x.x0, z: x.z0 }, { x: x.x1, z: x.z1 }], 0.7); f.u.uCor.value.set(x.isca ? '#f4f1ea' : '#f2e61e'); }
      f.malha.visible = vai(f.u.uForca, x ? 1 : 0, x ? 8 : 6);
    });
    this.aneis.forEach((a, i) => {
      const d = l?.duelo.find((x) => x.nosso === (i === 0));
      if (d) a.m.position.set(d.x - C / 2, 0.035, d.z - L / 2);
      a.u.uT.value = this.t;
      a.m.visible = vai(a.u.uForca, d ? 0.95 : 0, 6);
    });
  }
}
