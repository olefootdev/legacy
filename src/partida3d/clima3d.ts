/**
 * NOITE DE FINAL (Fase 1): o céu e o tempo.
 *
 *  - CÉU: uma cúpula com degradê (horizonte → alto), o clarão do estádio subindo no horizonte e estrelas à noite.
 *  - TRÊS CLIMAS: `noite` (o de sempre, com céu), `entardecer` (sol baixo e quente, sombra comprida, céu laranja e
 *    roxo, os refletores ainda acesos) e `chuva` (gotas riscando em volta da câmera, grama encharcada que espelha o
 *    refletor, céu fechado).
 *  - A CHUVA é 1 draw call: ~5 mil riscos num cubo que segue a câmera; o vértice cai sozinho no shader (nada na CPU).
 *
 * Tudo aqui só muda o desenho — nada volta pro jogo.
 */
import * as THREE from 'three';

export type Clima = 'noite' | 'entardecer' | 'chuva';
export const CLIMAS: Clima[] = ['noite', 'entardecer', 'chuva'];

interface Preset {
  alto: number; horizonte: number; clarao: number; estrelas: number;
  sol: { cor: number; forca: number; dir: [number, number, number] };
  contra: { cor: number; forca: number };
  hemi: { ceu: number; chao: number; forca: number };
  nevoa: { cor: number; perto: number; longe: number };
  exposicao: number; chuva: number; ambiente: number;
}

const PRESETS: Record<Clima, Preset> = {
  noite: {
    alto: 0x03050b, horizonte: 0x101a2e, clarao: 0x6a6040, estrelas: 1,
    sol: { cor: 0xfff1dc, forca: 1.95, dir: [-0.42, 1, -0.3] },
    contra: { cor: 0xc9d8ff, forca: 0.75 },
    hemi: { ceu: 0xb9ccf0, chao: 0x2c3a24, forca: 0.55 },
    nevoa: { cor: 0x070a12, perto: 170, longe: 420 },
    exposicao: 1.05, chuva: 0, ambiente: 0.32,
  },
  entardecer: {
    alto: 0x2a2a5c, horizonte: 0xf08a4b, clarao: 0xffb070, estrelas: 0.15,
    sol: { cor: 0xffc48a, forca: 2.3, dir: [-0.85, 0.32, -0.42] },
    contra: { cor: 0x8fa8ff, forca: 0.6 },
    hemi: { ceu: 0xffc9a0, chao: 0x3a3a22, forca: 0.7 },
    nevoa: { cor: 0x6b4a52, perto: 160, longe: 460 },
    exposicao: 1.0, chuva: 0, ambiente: 0.45,
  },
  chuva: {
    alto: 0x0a0d14, horizonte: 0x26303d, clarao: 0x55606a, estrelas: 0,
    sol: { cor: 0xe8efff, forca: 1.75, dir: [-0.42, 1, -0.3] },
    contra: { cor: 0xc9d8ff, forca: 0.9 },
    hemi: { ceu: 0x8a9ab0, chao: 0x1c2620, forca: 0.6 },
    nevoa: { cor: 0x141a22, perto: 90, longe: 300 },
    exposicao: 1.0, chuva: 1, ambiente: 0.45,
  },
};

export interface LuzesDoPalco {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  refletor: THREE.DirectionalLight;
  dirRefletor: THREE.Vector3;
  contra: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  grama: { value: number };
}

export class Clima3D {
  atual: Clima = 'noite';
  private ceu: THREE.Mesh;
  private uCeu = { uAlto: { value: new THREE.Color() }, uHorizonte: { value: new THREE.Color() }, uClarao: { value: new THREE.Color() }, uEstrelas: { value: 1 }, uSol: { value: new THREE.Vector3() }, uSolCor: { value: new THREE.Color() } };
  private gotas: THREE.LineSegments;
  private uGotas = { uTempo: { value: 0 }, uCentro: { value: new THREE.Vector3() }, uForca: { value: 0 } };
  /** Exposição base do clima (o palco soma a respiração da tensão por cima). */
  exposicao = 1.05;

  constructor(private l: LuzesDoPalco) {
    // ── Céu ──
    const geo = new THREE.SphereGeometry(520, 32, 16);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uCeu, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
      fragmentShader: /* glsl */ `
uniform vec3 uAlto, uHorizonte, uClarao, uSol, uSolCor; uniform float uEstrelas; varying vec3 vDir;
float h1(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  float y = vDir.y;
  vec3 c = mix(uHorizonte, uAlto, smoothstep(-0.02, 0.55, y));
  // o clarão do estádio / da cidade subindo do horizonte
  c += uClarao * 0.35 * (1.0 - smoothstep(0.0, 0.22, abs(y)));
  // o sol (entardecer) e o halo dele
  float s = max(0.0, dot(normalize(vDir), normalize(uSol)));
  c += uSolCor * (pow(s, 600.0) * 4.0 + pow(s, 12.0) * 0.35);
  // estrelas: uma por célula, piscando pouco
  vec3 cel = floor(vDir * 220.0);
  float e = step(0.9965, h1(cel)) * smoothstep(0.08, 0.4, y);
  c += vec3(0.9, 0.95, 1.0) * e * uEstrelas * (0.6 + 0.4 * h1(cel + 3.1));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`,
    });
    this.ceu = new THREE.Mesh(geo, mat);
    this.ceu.renderOrder = -10;
    this.ceu.frustumCulled = false;
    l.scene.add(this.ceu);

    // ── Chuva: riscos num cubo de 60 × 40 × 60 m em volta da câmera ──
    const N = 5200, pos = new Float32Array(N * 6), sem = new Float32Array(N);
    let r = 1234567;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (let i = 0; i < N; i++) {
      const x = (rnd() - 0.5) * 60, y = rnd() * 40, z = (rnd() - 0.5) * 60, s = rnd();
      pos.set([x, y, z, x, y, z], i * 6);
      sem[i] = s;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // (ponta: 0 = cabeça do risco, 1 = cauda; s = semente)
    const ponta = new Float32Array(N * 2), semente = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { ponta[i * 2] = 0; ponta[i * 2 + 1] = 1; semente[i * 2] = semente[i * 2 + 1] = sem[i]!; }
    g.setAttribute('aPonta', new THREE.BufferAttribute(ponta, 1));
    g.setAttribute('aSemente', new THREE.BufferAttribute(semente, 1));
    const mg = new THREE.ShaderMaterial({
      uniforms: this.uGotas, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
attribute float aPonta; attribute float aSemente; uniform float uTempo; uniform vec3 uCentro; varying float vA;
void main() {
  vec3 p = position;
  float v = 15.0 + 7.0 * aSemente;                                  // m/s
  p.y = mod(p.y - uTempo * v + aSemente * 40.0, 40.0);
  // o cubo acompanha a câmera, mas a gota fica no lugar do mundo (o mod amarra na grade de 60 m)
  p.x = uCentro.x + mod(p.x - uCentro.x + 30.0, 60.0) - 30.0;
  p.z = uCentro.z + mod(p.z - uCentro.z + 30.0, 60.0) - 30.0;
  p += vec3(0.9, 1.0, 0.25) * aPonta * 0.55;                          // o risco (vento leve)
  vA = 1.0 - aPonta * 0.8;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: /* glsl */ `uniform float uForca; varying float vA; void main() { gl_FragColor = vec4(vec3(0.55, 0.6, 0.68) * vA * uForca * 0.55, 1.0); }`,
    });
    this.gotas = new THREE.LineSegments(g, mg);
    this.gotas.frustumCulled = false;
    this.gotas.visible = false;
    l.scene.add(this.gotas);
    this.aplicar('noite');
  }

  aplicar(c: Clima): void {
    this.atual = c;
    const p = PRESETS[c], l = this.l;
    this.uCeu.uAlto.value.set(p.alto);
    this.uCeu.uHorizonte.value.set(p.horizonte);
    this.uCeu.uClarao.value.set(p.clarao);
    this.uCeu.uEstrelas.value = p.estrelas;
    this.uCeu.uSol.value.set(...p.sol.dir).normalize();
    this.uCeu.uSolCor.value.set(c === 'entardecer' ? 0xffb060 : 0x000000);
    l.refletor.color.set(p.sol.cor);
    l.refletor.intensity = p.sol.forca;
    l.dirRefletor.set(...p.sol.dir).normalize();
    l.contra.color.set(p.contra.cor);
    l.contra.intensity = p.contra.forca;
    l.hemi.color.set(p.hemi.ceu);
    l.hemi.groundColor.set(p.hemi.chao);
    l.hemi.intensity = p.hemi.forca;
    l.scene.environmentIntensity = p.ambiente;
    l.scene.background = new THREE.Color(p.alto);
    if (l.scene.fog instanceof THREE.Fog) { l.scene.fog.color.set(p.nevoa.cor); l.scene.fog.near = p.nevoa.perto; l.scene.fog.far = p.nevoa.longe; }
    l.grama.value = p.chuva;
    this.uGotas.uForca.value = p.chuva;
    this.gotas.visible = p.chuva > 0;
    this.exposicao = p.exposicao;
    l.refletor.shadow.needsUpdate = true;
  }

  /** Abre a névoa (a câmera de fora do estádio precisa ver longe) — 0 = do clima, 1 = aberta. */
  abrir(k: number): void {
    const p = PRESETS[this.atual], f = this.l.scene.fog;
    if (!(f instanceof THREE.Fog)) return;
    f.near = p.nevoa.perto + k * 300;
    f.far = p.nevoa.longe + k * 700;
  }

  atualizar(dt: number, camera: THREE.Camera): void {
    this.ceu.position.copy(camera.position);
    if (this.gotas.visible) {
      this.uGotas.uTempo.value += dt;
      this.uGotas.uCentro.value.copy(camera.position);
      this.gotas.position.set(0, camera.position.y - 20, 0);
    }
  }
}
