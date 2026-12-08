/**
 * NOITE DE FINAL (Fase 1): a festa — partículas do estádio.
 *
 *  - PAPEL PICADO (confete): ~2.400 papeizinhos instanciados (1 draw call), nas cores do clube + o dourado Olefoot.
 *    Caem girando e balançando (arrasto de papel), com canhões na linha de fundo no gol.
 *  - FUMAÇA COLORIDA: ~180 nuvens viradas pra câmera (1 draw call), sobem, crescem e somem — na arquibancada
 *    atrás do gol (no gol) e em volta do campo (na entrada dos times).
 *  - SINALIZADORES: pontos de luz vermelha tremendo na torcida (1 draw call), soltando fumaça.
 *  - FOGOS: estouros dourados por cima da cobertura (1 draw call), na entrada e no gol.
 *
 * Nada aqui mexe no jogo: o palco chama `gol()` quando o quadro chega em festa e `abertura()` na cerimônia.
 */
import * as THREE from 'three';
import { EFEITOS } from './efeitos';

const C = 105;
const L = 68;
const OURO = '#d8b25a';

let semente = 424242;
const rnd = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; };
const entre = (a: number, b: number) => a + (b - a) * rnd();

function texturaRedonda(nucleo: string, borda: string, ruido = false): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, nucleo); gr.addColorStop(0.45, borda); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  if (ruido) {
    // fumaça: bolinhas mais claras e mais escuras por cima (não fica um disco liso)
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2, r = rnd() * 40, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = 8 + rnd() * 18;
      const b = g.createRadialGradient(x, y, 0, x, y, s);
      const v = rnd() > 0.5 ? 255 : 120;
      b.addColorStop(0, `rgba(${v},${v},${v},${0.18 + rnd() * 0.12})`); b.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalCompositeOperation = v > 200 ? 'lighter' : 'source-atop';
      g.fillStyle = b; g.fillRect(x - s, y - s, s * 2, s * 2);
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Papel { p: THREE.Vector3; v: THREE.Vector3; eixo: THREE.Vector3; ang: number; giro: number; vida: number; fase: number; cor: THREE.Color }
interface Nuvem { p: THREE.Vector3; v: THREE.Vector3; tam: number; cresce: number; vida: number; dura: number; cor: THREE.Color; rot: number; alfa: number }
interface Faisca { p: THREE.Vector3; v: THREE.Vector3; vida: number; dura: number; cor: THREE.Color }
interface Facho { p: THREE.Vector3; ate: number; fumaca: number; cor: THREE.Color }

export class Festa3D {
  private papeis: Papel[] = [];
  private confete: THREE.InstancedMesh;
  private readonly MAX_PAPEL = 2400;
  private nuvens: Nuvem[] = [];
  private fumaca: THREE.InstancedMesh;
  private aFum: { pos: THREE.InstancedBufferAttribute; info: THREE.InstancedBufferAttribute; cor: THREE.InstancedBufferAttribute };
  private readonly MAX_NUVEM = 180;
  private faiscas: Faisca[] = [];
  private fogos: THREE.Points;
  private readonly MAX_FAISCA = 1800;
  private fachos: Facho[] = [];
  private luzes: THREE.Points;
  private readonly MAX_FACHO = 60;
  private o = new THREE.Object3D();
  private tempo = 0;
  private agenda: { em: number; f: () => void }[] = [];
  private coresDe: Record<'home' | 'away', THREE.Color[]>;

  constructor(private scene: THREE.Scene, cores: { home: { camisa: string; calcao: string }; away: { camisa: string; calcao: string } }) {
    this.coresDe = {
      home: [new THREE.Color(cores.home.camisa), new THREE.Color(cores.home.calcao), new THREE.Color(OURO), new THREE.Color('#ffffff')],
      away: [new THREE.Color(cores.away.camisa), new THREE.Color(cores.away.calcao), new THREE.Color(OURO), new THREE.Color('#ffffff')],
    };
    // ── papel picado ──
    // (maior que o papel de verdade: a 60 m da câmera de TV, papel de 7 cm some — 16 cm lê como chuva de papel)
    const pg = new THREE.PlaneGeometry(0.16, 0.11);
    this.confete = new THREE.InstancedMesh(pg, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: 0x3a3a3a }), this.MAX_PAPEL);
    this.confete.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.confete.setColorAt(0, new THREE.Color());
    this.confete.count = 0;
    this.confete.frustumCulled = false;
    scene.add(this.confete);

    // ── fumaça (quadrado virado pra câmera no shader) ──
    const fg = new THREE.InstancedBufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    fg.setIndex([0, 1, 2, 0, 2, 3]);
    this.aFum = {
      pos: new THREE.InstancedBufferAttribute(new Float32Array(this.MAX_NUVEM * 3), 3),
      info: new THREE.InstancedBufferAttribute(new Float32Array(this.MAX_NUVEM * 3), 3),
      cor: new THREE.InstancedBufferAttribute(new Float32Array(this.MAX_NUVEM * 3), 3),
    };
    for (const a of Object.values(this.aFum)) a.setUsage(THREE.DynamicDrawUsage);
    fg.setAttribute('aPos', this.aFum.pos);
    fg.setAttribute('aInfo', this.aFum.info);
    fg.setAttribute('aCor', this.aFum.cor);
    fg.instanceCount = 0;
    const mf = new THREE.ShaderMaterial({
      uniforms: { uMapa: { value: texturaRedonda('rgba(255,255,255,0.9)', 'rgba(255,255,255,0.45)', true) } },
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
attribute vec3 aPos; attribute vec3 aInfo; attribute vec3 aCor; varying vec2 vUv; varying vec3 vCor; varying float vA;
void main() {
  vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
  float c = cos(aInfo.z), s = sin(aInfo.z);
  mv.xy += mat2(c, s, -s, c) * position.xy * aInfo.x;
  vUv = uv; vCor = aCor; vA = aInfo.y;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */ `
uniform sampler2D uMapa; varying vec2 vUv; varying vec3 vCor; varying float vA;
void main() {
  vec4 t = texture2D(uMapa, vUv);
  gl_FragColor = vec4(vCor * (0.55 + 0.6 * t.r), t.a * vA);
  #include <colorspace_fragment>
}`,
    });
    this.fumaca = new THREE.InstancedMesh(fg, mf, this.MAX_NUVEM);
    this.fumaca.frustumCulled = false;
    this.fumaca.renderOrder = 5;
    scene.add(this.fumaca);

    // ── fogos e sinalizadores: pontos de luz (acima de 1,0 → o bloom acende) ──
    const pontos = (max: number, tam: number, tex: THREE.Texture) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setDrawRange(0, 0);
      const p = new THREE.Points(g, new THREE.PointsMaterial({ size: tam, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
      p.frustumCulled = false;
      scene.add(p);
      return p;
    };
    const brilho = texturaRedonda('rgba(255,255,255,1)', 'rgba(255,240,210,0.35)');
    this.fogos = pontos(this.MAX_FAISCA, 1.1, brilho);
    this.luzes = pontos(this.MAX_FACHO, 2.6, brilho);
  }

  // ───────────────────────── emissores ─────────────────────────

  private papel(p: THREE.Vector3, v: THREE.Vector3, cor: THREE.Color): void {
    if (this.papeis.length >= this.MAX_PAPEL) this.papeis.shift();
    this.papeis.push({ p: p.clone(), v: v.clone(), eixo: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), ang: rnd() * 6.28, giro: entre(5, 14), vida: entre(7, 11), fase: rnd() * 6.28, cor });
  }

  /** Chuva de papel caindo de cima (cobertura ou ar) num retângulo do mundo. */
  chuvaDePapel(x0: number, x1: number, z0: number, z1: number, altura: number, n: number, paleta: THREE.Color[]): void {
    for (let i = 0; i < n; i++) {
      const cor = paleta[Math.floor(rnd() * paleta.length)]!;
      this.papel(new THREE.Vector3(entre(x0, x1), altura + entre(0, 6), entre(z0, z1)), new THREE.Vector3(entre(-0.5, 0.5), entre(-1, 0), entre(-0.5, 0.5)), cor);
    }
  }

  /** Canhão de papel: um jato pra cima que abre e cai devagar. */
  canhao(x: number, z: number, n: number, paleta: THREE.Color[], mira = new THREE.Vector3(0, 1, 0)): void {
    for (let i = 0; i < n; i++) {
      const cor = paleta[Math.floor(rnd() * paleta.length)]!;
      const v = mira.clone().multiplyScalar(entre(11, 17)).add(new THREE.Vector3(entre(-2.2, 2.2), 0, entre(-2.2, 2.2)));
      this.papel(new THREE.Vector3(x, 0.6, z), v, cor);
    }
  }

  fumacaEm(x: number, y: number, z: number, cor: THREE.Color, n = 6, espalha = 2): void {
    if (!EFEITOS) return;
    for (let i = 0; i < n; i++) {
      if (this.nuvens.length >= this.MAX_NUVEM) this.nuvens.shift();
      this.nuvens.push({
        p: new THREE.Vector3(x + entre(-espalha, espalha), y + entre(0, 1.2), z + entre(-espalha, espalha)),
        v: new THREE.Vector3(entre(-0.4, 0.4), entre(0.9, 2.0), entre(-0.4, 0.4)),
        tam: entre(2.2, 3.6), cresce: entre(0.8, 1.6), vida: 0, dura: entre(5, 8), cor: cor.clone().multiplyScalar(entre(0.85, 1.1)), rot: rnd() * 6.28, alfa: entre(0.3, 0.55),
      });
    }
  }

  estouro(x: number, y: number, z: number, cor: THREE.Color, n = 150): void {
    for (let i = 0; i < n; i++) {
      if (this.faiscas.length >= this.MAX_FAISCA) this.faiscas.shift();
      const d = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(entre(9, 15));
      this.faiscas.push({ p: new THREE.Vector3(x, y, z), v: d, vida: 0, dura: entre(1.2, 2.0), cor: (rnd() < 0.2 ? new THREE.Color(1, 1, 1) : cor).clone().multiplyScalar(3) });
    }
  }

  sinalizador(x: number, y: number, z: number, dura: number, cor = new THREE.Color(1, 0.18, 0.12)): void {
    if (!EFEITOS) return;
    if (this.fachos.length >= this.MAX_FACHO) this.fachos.shift();
    this.fachos.push({ p: new THREE.Vector3(x, y, z), ate: this.tempo + dura, fumaca: 0, cor: cor.multiplyScalar(4) });
  }

  private depois(s: number, f: () => void): void { this.agenda.push({ em: this.tempo + s, f }); }

  // ───────────────────────── roteiros ─────────────────────────

  /** O GOL: canhões de papel na linha de fundo, fumaça e sinalizador atrás do gol, fogos por cima, papel da cobertura. */
  gol(lado: 'home' | 'away'): void {
    if (!EFEITOS) return;
    // a casa ataca pro +X (o gol de quem marcou fica do lado do rival)
    const sx = lado === 'home' ? 1 : -1, xg = sx * (C / 2 + 2.2), pal = this.coresDe[lado];
    for (const z of [-11, 11]) this.canhao(xg, z, 380, pal, new THREE.Vector3(-sx * 0.25, 1, 0).normalize());
    const xa = sx * (C / 2 + 9.5);
    for (let k = 0; k < 7; k++) this.depois(0.15 * k, () => this.fumacaEm(xa + sx * entre(0, 6), entre(1.5, 5), entre(-22, 22), pal[k % 2]!, 4));
    for (let k = 0; k < 6; k++) this.sinalizador(xa + sx * entre(1, 10), entre(2, 7), entre(-24, 24), entre(5, 8));
    for (let k = 0; k < 5; k++) this.depois(0.3 + 0.35 * k, () => this.estouro(sx * (C / 2 + entre(14, 30)), entre(40, 52), entre(-30, 30), pal[k % 3]!));
    this.depois(0.4, () => this.chuvaDePapel(sx * (C / 2 - 12), sx * (C / 2 + 4), -30, 30, 26, 500, pal));
  }

  /** A ENTRADA DOS TIMES: fogos em volta da cobertura, fumaça das duas cores em volta do campo, papel caindo do alto. */
  abertura(): void {
    if (!EFEITOS) return;
    const casa = this.coresDe.home, fora = this.coresDe.away;
    const cantos: [number, number][] = [[-70, -48], [70, -48], [70, 48], [-70, 48], [0, 58], [0, -58]];
    for (let k = 0; k < 14; k++) this.depois(0.25 * k, () => { const [x, z] = cantos[k % cantos.length]!; this.estouro(x + entre(-10, 10), entre(38, 55), z + entre(-6, 6), k % 3 === 2 ? new THREE.Color(OURO) : (k % 2 ? fora : casa)[0]!); });
    // fumaça na frente do anel de baixo, alternando as cores (o visitante no gomo dele)
    for (let w = -50; w <= 50; w += 10) { this.fumacaEm(w, 1.5, -(L / 2 + 9), casa[(w / 10) & 1]!, 3); this.fumacaEm(w, 1.5, L / 2 + 9, casa[((w / 10) + 1) & 1]!, 3); }
    for (let w = -28; w <= 28; w += 9) { this.fumacaEm(C / 2 + 9, 1.5, w, casa[0]!, 3); this.fumacaEm(-(C / 2 + 9), 1.5, w, Math.abs(w) < 16 ? fora[0]! : casa[1]!, 3); }
    for (let k = 0; k < 16; k++) this.sinalizador(entre(-55, 55), entre(2, 9), (k % 2 ? 1 : -1) * (L / 2 + entre(9, 18)), entre(7, 11));
    this.chuvaDePapel(-30, 30, -20, 20, 30, 900, [...casa, new THREE.Color(OURO)]);
  }

  /** O hino: só fumaça dourada baixa e alguns sinalizadores (sem barulho visual em cima dos rostos). */
  hino(): void {
    if (!EFEITOS) return;
    for (let w = -40; w <= 40; w += 8) this.fumacaEm(w, 1.2, L / 2 + 9, new THREE.Color(OURO), 2, 1.5);
  }

  // ───────────────────────── quadro ─────────────────────────

  atualizar(dt: number): void {
    if (dt <= 0) return;
    this.tempo += dt;
    if (this.agenda.length) {
      const prontos = this.agenda.filter((a) => a.em <= this.tempo);
      if (prontos.length) { this.agenda = this.agenda.filter((a) => a.em > this.tempo); for (const a of prontos) a.f(); }
    }
    // papel: gravidade + arrasto forte (papel plana) + balanço
    this.papeis = this.papeis.filter((p) => {
      p.vida -= dt;
      p.v.y -= 9.8 * dt;
      const arrasto = p.v.y < 0 ? 3.2 : 0.9;
      p.v.multiplyScalar(Math.exp(-arrasto * dt));
      p.p.addScaledVector(p.v, dt);
      p.p.x += Math.sin(this.tempo * 2.1 + p.fase) * 0.45 * dt;
      p.p.z += Math.cos(this.tempo * 1.7 + p.fase) * 0.45 * dt;
      if (p.p.y < 0.02) { p.p.y = 0.02; p.v.set(0, 0, 0); p.giro = 0; }
      p.ang += p.giro * dt;
      return p.vida > 0;
    });
    for (let i = 0; i < this.papeis.length; i++) {
      const p = this.papeis[i]!;
      this.o.position.copy(p.p);
      this.o.quaternion.setFromAxisAngle(p.eixo, p.ang);
      if (p.p.y <= 0.021) this.o.rotation.set(-Math.PI / 2, 0, p.fase);
      const s = p.vida < 1 ? p.vida : 1;
      this.o.scale.setScalar(s);
      this.o.updateMatrix();
      this.confete.setMatrixAt(i, this.o.matrix);
      this.confete.setColorAt(i, p.cor);
    }
    this.confete.count = this.papeis.length;
    this.confete.instanceMatrix.needsUpdate = true;
    if (this.confete.instanceColor) this.confete.instanceColor.needsUpdate = true;

    // sinalizadores: tremem e soltam fumaça vermelha
    this.fachos = this.fachos.filter((f) => f.ate > this.tempo);
    const lp = this.luzes.geometry.getAttribute('position') as THREE.BufferAttribute, lc = this.luzes.geometry.getAttribute('color') as THREE.BufferAttribute;
    this.fachos.forEach((f, i) => {
      const tremor = 0.7 + 0.3 * Math.sin(this.tempo * 31 + i * 7) * Math.sin(this.tempo * 17 + i);
      lp.setXYZ(i, f.p.x, f.p.y + 0.9, f.p.z);
      lc.setXYZ(i, f.cor.r * tremor, f.cor.g * tremor, f.cor.b * tremor);
      f.fumaca -= dt;
      if (f.fumaca <= 0) { f.fumaca = 0.6; this.fumacaEm(f.p.x, f.p.y + 1, f.p.z, new THREE.Color(0.62, 0.42, 0.4), 1, 0.4); }
    });
    lp.needsUpdate = true; lc.needsUpdate = true;
    this.luzes.geometry.setDrawRange(0, this.fachos.length);

    // fumaça
    this.nuvens = this.nuvens.filter((n) => (n.vida += dt) < n.dura);
    this.nuvens.forEach((n, i) => {
      n.p.addScaledVector(n.v, dt);
      n.v.multiplyScalar(Math.exp(-0.25 * dt));
      n.tam += n.cresce * dt;
      n.rot += 0.08 * dt;
      const k = n.vida / n.dura;
      const a = n.alfa * Math.min(1, n.vida / 0.6) * (1 - k) * (1 - k);
      this.aFum.pos.setXYZ(i, n.p.x, n.p.y, n.p.z);
      this.aFum.info.setXYZ(i, n.tam, a, n.rot);
      this.aFum.cor.setXYZ(i, n.cor.r, n.cor.g, n.cor.b);
    });
    for (const a of Object.values(this.aFum)) a.needsUpdate = true;
    (this.fumaca.geometry as THREE.InstancedBufferGeometry).instanceCount = this.nuvens.length;
    this.fumaca.count = this.nuvens.length;

    // fogos
    this.faiscas = this.faiscas.filter((f) => (f.vida += dt) < f.dura);
    const fp = this.fogos.geometry.getAttribute('position') as THREE.BufferAttribute, fc = this.fogos.geometry.getAttribute('color') as THREE.BufferAttribute;
    this.faiscas.forEach((f, i) => {
      f.v.y -= 4.5 * dt;
      f.v.multiplyScalar(Math.exp(-1.6 * dt));
      f.p.addScaledVector(f.v, dt);
      const k = 1 - f.vida / f.dura, pisca = f.vida > f.dura * 0.6 ? (Math.sin(f.vida * 40 + i) > 0 ? 1 : 0.3) : 1;
      fp.setXYZ(i, f.p.x, f.p.y, f.p.z);
      fc.setXYZ(i, f.cor.r * k * pisca, f.cor.g * k * pisca, f.cor.b * k * pisca);
    });
    fp.needsUpdate = true; fc.needsUpdate = true;
    this.fogos.geometry.setDrawRange(0, this.faiscas.length);
  }
}
