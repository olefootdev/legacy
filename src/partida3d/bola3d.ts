/**
 * BOLA 3D (Fase B do relatório "Partida 3D Vendável").
 *
 * Só desenho: a posição (x, z, h) é a do coreógrafo, e nada daqui volta pra ele.
 *  - Gomos de verdade: icosaedro truncado (12 pentágonos, 20 hexágonos) calculado no shader
 *    a partir da normal do objeto — sem textura, sem arquivo, sem costura de UV.
 *  - Verniz do PU (clearcoat) e costura mais fosca e funda.
 *  - Giro físico: eixo perpendicular ao caminho, ângulo = distância ÷ raio; no alto o passe
 *    longo gira pra trás (backspin) e a bola que faz curva gira de lado.
 *  - Sombra de contato que encolhe e esmaece com a altura (o olho lê o cruzamento pelo chão).
 *  - Quique: um ou dois pulos baixos no pouso — SÓ na altura desenhada; x/z continuam os do quadro.
 *  - Rastro: 4 cópias translúcidas atrás da bola no chute forte (>25 m/s).
 *
 * REDES: malha de linhas (fundo inclinado, teto e laterais, sem a boca) que estufa e balança
 * onde a bola bate quando entra no gol.
 */
import * as THREE from 'three';
import { EFEITOS } from './efeitos';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';

const C = 105;
const L = 68;
const mx = (x: number) => x - C / 2;
const mz = (z: number) => z - L / 2;

/** Raio desenhado: ~1,5× o real (11 cm). Com 22 cm virava bola de praia no close; com 11 some na câmera da TV. */
export const RAIO_BOLA = 0.16;
/** Giro máximo desenhado (rad/s): acima disso o olho vê a bola girar ao contrário (efeito roda de carroça). */
const GIRO_MAX = 24;

/** Centros das faces do icosaedro truncado: 12 pentágonos (vértices do icosaedro) e 20 hexágonos (centros das faces). */
function centrosDosGomos(): { pent: THREE.Vector3[]; hexa: THREE.Vector3[] } {
  const p = (1 + Math.sqrt(5)) / 2;
  const ico: THREE.Vector3[] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    ico.push(new THREE.Vector3(0, a, b * p), new THREE.Vector3(a, b * p, 0), new THREE.Vector3(b * p, 0, a));
  }
  const hexa: THREE.Vector3[] = [];
  const perto = (u: THREE.Vector3, v: THREE.Vector3) => Math.abs(u.distanceTo(v) - 2) < 1e-6;
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    if (perto(ico[i]!, ico[j]!) && perto(ico[j]!, ico[k]!) && perto(ico[i]!, ico[k]!)) {
      hexa.push(ico[i]!.clone().add(ico[j]!).add(ico[k]!).normalize());
    }
  }
  return { pent: ico.map((v) => v.clone().normalize()), hexa };
}

function materialDaBola(): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, clearcoat: 0.85, clearcoatRoughness: 0.22, envMapIntensity: 1.2 });
  const { pent, hexa } = centrosDosGomos();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPent = { value: pent };
    sh.uniforms.uHexa = { value: hexa };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBolaN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBolaN = normalize(position);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vBolaN;
uniform vec3 uPent[12];
uniform vec3 uHexa[20];
float bolaSeam = 0.0;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 n = normalize(vBolaN);
  // Pentágono "pesa" menos: a borda dele fica a 16,5° do centro e a do hexágono a 20,9° (o icosaedro truncado de verdade).
  float p1 = -2.0, h1 = -2.0, h2 = -2.0;
  for (int i = 0; i < 12; i++) p1 = max(p1, dot(n, uPent[i]) - 0.0249);
  for (int i = 0; i < 20; i++) { float d = dot(n, uHexa[i]); if (d > h1) { h2 = h1; h1 = d; } else if (d > h2) h2 = d; }
  float pent = step(h1, p1);
  float melhor = max(p1, h1);
  float segundo = pent > 0.5 ? h1 : max(h2, p1);
  float dif = melhor - segundo;
  float w = fwidth(dif);
  bolaSeam = 1.0 - smoothstep(0.003, 0.003 + max(w * 1.5, 0.006), dif);
  vec3 base = mix(vec3(0.97, 0.96, 0.93), vec3(0.07, 0.07, 0.08), pent);
  diffuseColor.rgb = mix(base, vec3(0.32, 0.32, 0.33), bolaSeam * 0.8);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, bolaSeam);');
  };
  return mat;
}

function texturaDaSombra(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.45, 'rgba(0,0,0,0.75)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

export class Bola3D {
  readonly malha: THREE.Mesh;
  private sombra: THREE.Mesh;
  private matSombra: THREE.MeshBasicMaterial;
  private fantasmas: THREE.Mesh[] = [];
  private historico: { x: number; y: number; z: number }[] = [];
  private antes: { x: number; z: number; h: number } | null = null;
  private vh = 0;
  private rumo: number | null = null;
  /** Quique: velocidade vertical do pulo atual e a altura desenhada por cima do quadro. */
  private quique = { v: 0, h: 0, ativo: false };
  private eixo = new THREE.Vector3();
  private qGiro = new THREE.Quaternion();
  /** Velocidade (m/s) da bola no último quadro — o palco usa pro tranco de câmera, a rede pra força. */
  velocidade = 0;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.SphereGeometry(RAIO_BOLA, 40, 28);
    this.malha = new THREE.Mesh(geo, materialDaBola());
    this.malha.castShadow = true;
    scene.add(this.malha);
    this.matSombra = new THREE.MeshBasicMaterial({ map: texturaDaSombra(), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.sombra = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), this.matSombra);
    this.sombra.rotation.x = -Math.PI / 2;
    this.sombra.renderOrder = -1;
    scene.add(this.sombra);
    const matF = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(RAIO_BOLA * (0.95 - i * 0.1), 12, 8), matF.clone());
      (f.material as THREE.MeshBasicMaterial).opacity = 0.32 - i * 0.07;
      f.visible = false;
      scene.add(f);
      this.fantasmas.push(f);
    }
  }

  /** A bola presa nas mãos do goleiro (mixamo3d `bolaPresa`): vai até as mãos, na medida em que ele já a segura. */
  segurar(p: { x: number; y: number; z: number; peso: number } | null): void {
    if (!p) return;
    this.malha.position.lerp(this.vPresa.set(p.x, p.y, p.z), p.peso);
    this.sombra.position.x = this.malha.position.x; this.sombra.position.z = this.malha.position.z;
  }
  private vPresa = new THREE.Vector3();

  /** NOITE DE FINAL: a cerimônia esconde a bola (ela fica longe, só pra os jogadores olharem pra lá). */
  mostrar(sim: boolean): void {
    this.malha.visible = sim;
    this.sombra.visible = sim;
    if (!sim) for (const f of this.fantasmas) f.visible = false;
  }

  atualizar(q: QuadroDoPalco, dt: number): void {
    const b = q.bola;
    const a = this.antes;
    const dx = a ? b.x - a.x : 0, dz = a ? b.z - a.z : 0;
    const passo = Math.hypot(dx, dz);
    // Salto (corte, replay, reinício): começa de novo, sem girar nem quicar o salto.
    const salto = !a || passo > 6;
    if (dt > 0 && !salto) {
      this.velocidade = passo / dt;
      const vhAgora = (b.h - a!.h) / dt;
      // Pousou: vinha descendo rápido e o quadro pôs no chão. Quica se ninguém está ali pra matar.
      if (a!.h > 0.25 && b.h <= 0.02 && this.vh < -3 && !this.alguemNaBola(q, 1.3)) {
        this.quique = { v: Math.min(4.5, -this.vh * 0.42), h: 0, ativo: true };
      }
      this.vh = vhAgora;
    } else if (salto) {
      this.velocidade = 0; this.vh = 0; this.quique.ativo = false; this.quique.h = 0; this.rumo = null; this.historico.length = 0;
    }
    this.antes = { ...b };

    // Quique por cima do quadro (só a altura).
    if (this.quique.ativo && dt > 0) {
      const qq = this.quique;
      if (b.h > 0.02 || this.alguemNaBola(q, 1.0)) { qq.ativo = false; qq.h = 0; }
      else {
        qq.h += qq.v * dt; qq.v -= 9.8 * dt;
        if (qq.h <= 0) { qq.h = 0; qq.v = -qq.v * 0.45; if (qq.v < 0.9) qq.ativo = false; }
      }
    }
    const hDesenho = b.h + (this.quique.ativo ? this.quique.h : 0);
    const x = mx(b.x), z = mz(b.z), y = RAIO_BOLA + hDesenho;
    this.malha.position.set(x, y, z);

    // Giro.
    if (dt > 0 && !salto && passo > 1e-4) {
      const noAlto = hDesenho > 1.2;
      let ang = passo / RAIO_BOLA;
      // Passe longo/cruzamento no alto (não o chute forte): gira pra trás.
      if (noAlto && this.velocidade < 24) ang = -ang * 0.7;
      ang = Math.sign(ang) * Math.min(Math.abs(ang), GIRO_MAX * dt);
      this.eixo.set(dz / passo, 0, -dx / passo);
      this.qGiro.setFromAxisAngle(this.eixo, ang);
      this.malha.quaternion.premultiply(this.qGiro);
      // Curva no ar (falta direta, cruzamento de efeito): o rumo muda → gira de lado.
      const rumo = Math.atan2(dz, dx);
      if (this.rumo !== null && hDesenho > 0.4) {
        let dr = rumo - this.rumo;
        if (dr > Math.PI) dr -= 2 * Math.PI; else if (dr < -Math.PI) dr += 2 * Math.PI;
        const lado = THREE.MathUtils.clamp(dr * 40, -GIRO_MAX * dt, GIRO_MAX * dt);
        if (Math.abs(lado) > 1e-4) { this.eixo.set(0, 1, 0); this.qGiro.setFromAxisAngle(this.eixo, lado); this.malha.quaternion.premultiply(this.qGiro); }
      }
      this.rumo = rumo;
    }

    // Sombra: no chão embaixo da bola; menor e mais clara quanto mais alta.
    const k = 1 / (1 + hDesenho * 0.45);
    this.sombra.position.set(x, 0.018, z);
    this.sombra.scale.setScalar(0.55 + 0.45 * k);
    this.matSombra.opacity = 0.6 * k * k;

    // Rastro do chute forte.
    if (dt > 0) {
      this.historico.unshift({ x, y, z });
      if (this.historico.length > 12) this.historico.length = 12;
    }
    const forte = EFEITOS && this.velocidade > 25 && hDesenho < 6;
    this.fantasmas.forEach((f, i) => {
      const p = this.historico[(i + 1) * 2];
      f.visible = forte && !!p;
      if (p) f.position.set(p.x, p.y, p.z);
    });
  }

  private alguemNaBola(q: QuadroDoPalco, r: number): boolean {
    for (const j of q.jogadores) if (!j.apagado && Math.hypot(j.x - q.bola.x, j.z - q.bola.z) < r) return true;
    return false;
  }
}

/** Uma rede de linhas com os pontos de repouso guardados (a deformação parte deles a cada quadro). */
interface Rede { linhas: THREE.LineSegments; base: Float32Array; pos: THREE.BufferAttribute; lado: 0 | 1; golpe: { y: number; z: number; t: number; forca: number } | null }

const PROF_BAIXO = 2.0, PROF_ALTO = 1.0, ALT = 2.44, MEIA = 3.66, MALHA = 0.2;

export class Redes3D {
  private redes: Rede[] = [];
  private dentroAntes: (0 | 1)[] = [];

  constructor(scene: THREE.Scene) {
    const mat = new THREE.LineBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.42, depthWrite: false });
    for (const lado of [0, 1] as const) {
      const pts: number[] = [];
      const seg: number[] = [];
      const sgn = lado ? 1 : -1;
      const gx = lado ? mx(C) : mx(0);
      // Grade (nu × nv) numa superfície f(u, v) → [profundidade, y, z]; liga vizinhos.
      const grade = (nu: number, nv: number, f: (u: number, v: number) => [number, number, number]) => {
        const ini = pts.length / 3;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          const [d, y, z] = f(i / nu, j / nv);
          pts.push(gx + sgn * d, y, z);
        }
        const id = (i: number, j: number) => ini + j * (nu + 1) + i;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          if (i < nu) seg.push(id(i, j), id(i + 1, j));
          if (j < nv) seg.push(id(i, j), id(i, j + 1));
        }
      };
      const nz = Math.round((2 * MEIA) / MALHA), ny = Math.round(ALT / MALHA);
      // Fundo inclinado (2 m embaixo, 1 m em cima).
      grade(nz, ny, (u, v) => [PROF_BAIXO + (PROF_ALTO - PROF_BAIXO) * v, ALT * v, -MEIA + 2 * MEIA * u]);
      // Teto.
      grade(nz, Math.round(PROF_ALTO / MALHA), (u, v) => [PROF_ALTO * v, ALT, -MEIA + 2 * MEIA * u]);
      // Laterais (trapézio: a profundidade acompanha o fundo).
      for (const s of [-1, 1]) grade(Math.round(PROF_BAIXO / MALHA), ny, (u, v) => [(PROF_BAIXO + (PROF_ALTO - PROF_BAIXO) * v) * u, ALT * v, s * MEIA]);
      const geo = new THREE.BufferGeometry();
      const base = new Float32Array(pts);
      const pos = new THREE.BufferAttribute(new Float32Array(pts), 3);
      pos.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', pos);
      geo.setIndex(seg);
      const linhas = new THREE.LineSegments(geo, mat);
      linhas.frustumCulled = false;
      scene.add(linhas);
      this.redes.push({ linhas, base, pos, lado, golpe: null });
      this.dentroAntes.push(0);
    }
  }

  /** `dt` = tempo da imagem (câmera lenta e replay já vêm nele). */
  atualizar(q: QuadroDoPalco, dt: number, velocidade: number): void {
    const b = q.bola;
    for (const r of this.redes) {
      const passou = r.lado ? b.x - C : -b.x;
      const dentro = passou > 0.25 && Math.abs(b.z - L / 2) < MEIA && b.h < ALT ? 1 : 0;
      if (dentro && !this.dentroAntes[r.lado]) {
        r.golpe = { y: Math.min(ALT - 0.2, b.h + RAIO_BOLA), z: mz(b.z), t: 0, forca: THREE.MathUtils.clamp(velocidade / 30, 0.45, 1.1) };
      }
      this.dentroAntes[r.lado] = dentro as 0 | 1;
      this.deformar(r, dt);
    }
  }

  private deformar(r: Rede, dt: number): void {
    const g = r.golpe;
    if (!g) return;
    g.t += dt;
    // Estufa rápido (pico em ~0,15 s) e balança até parar.
    const k = 6.5, t = g.t;
    const amp = 0.6 * g.forca * (t * k * Math.exp(1 - t * k) + 0.18 * Math.exp(-t * 2.2) * Math.sin(t * 17));
    const arr = r.pos.array as Float32Array, base = r.base;
    const sgn = r.lado ? 1 : -1;
    const fim = t > 2.2;
    for (let i = 0; i < arr.length; i += 3) {
      if (fim) { arr[i] = base[i]!; arr[i + 1] = base[i + 1]!; arr[i + 2] = base[i + 2]!; continue; }
      const dy = base[i + 1]! - g.y, dz = base[i + 2]! - g.z;
      const peso = Math.exp(-(dy * dy + dz * dz) / (2 * 1.1 * 1.1));
      // Só o que está atrás da linha estica (a trave e o pé da rede ficam presos).
      const prof = Math.abs(base[i]! - (r.lado ? mx(C) : mx(0)));
      const preso = Math.min(1, prof / 0.6) * Math.min(1, base[i + 1]! / 0.35) * Math.min(1, (ALT - base[i + 1]! + 0.05) / 0.4 + 0.25);
      arr[i] = base[i]! + sgn * amp * peso * preso;
      arr[i + 1] = base[i + 1]!;
      arr[i + 2] = base[i + 2]! + Math.sign(dz) * amp * peso * preso * 0.15;
    }
    r.pos.needsUpdate = true;
    if (fim) r.golpe = null;
  }
}
