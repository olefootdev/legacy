/**
 * VIEWER — o estúdio do Player Lab: câmera de órbita (toque e mouse), luz de três pontos
 * ajustável, chão com sombra, grade opcional, animação (clipes do jogo redirecionados pro corpo),
 * rosto vivo, miniatura e medidas de desempenho. Um atleta por vez.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CLIPES, type Golpe, type Loco } from '@/partida3d/clipesMixamo';
import { redirecionarClipeAosPoucos } from '@/partida3d/redirecionar';
import { RostoVivo, type Emocao } from '@/partida3d/vida';
import { materialDeGrama } from '@/partida3d/cenario3d';
import { animarSemAcumular, bracosDeAtleta, esquecerPose, nivelarCabeca, posturaDeAtleta, relaxarMaos } from '@/partida3d/postura';
import { carregarBase } from '../character/atleta';
import type { Porte } from '../types/dna';

export type NomeClipe = Loco | Golpe | 'repouso';
export type Camera = 'frente' | 'tres_quartos' | 'lado' | 'costas' | 'rosto' | 'pernas' | 'tecido' | 'jogo';
const CAMERAS: Record<Camera, { ang: number; dist: number; alvoY: number; alt: number }> = {
  frente: { ang: 0, dist: 4.3, alvoY: 0.95, alt: 1.15 }, tres_quartos: { ang: 0.6, dist: 4.3, alvoY: 0.95, alt: 1.25 },
  lado: { ang: Math.PI / 2, dist: 4.3, alvoY: 0.95, alt: 1.15 }, costas: { ang: Math.PI, dist: 4.3, alvoY: 0.95, alt: 1.15 },
  rosto: { ang: 0.25, dist: 0.95, alvoY: 1.66, alt: 1.68 }, pernas: { ang: 0.3, dist: 2.2, alvoY: 0.55, alt: 0.7 },
  // tecido: close no peito (o pano de perto); jogo: a distância da câmera da partida (~20 m), pra conferir que não cintila
  tecido: { ang: 0.35, dist: 0.62, alvoY: 1.28, alt: 1.34 }, jogo: { ang: 0.5, dist: 20, alvoY: 0.95, alt: 7 },
};

let origemDosClipes: Promise<{ cena: THREE.Object3D; clipes: Map<string, THREE.AnimationClip> }> | null = null;
const clipesPorPorte = new Map<Porte, Map<string, THREE.AnimationClip>>();

export class Palco {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  readonly controles: OrbitControls;
  private chave: THREE.DirectionalLight;
  private preenche: THREE.DirectionalLight;
  private contra: THREE.DirectionalLight;
  private ceu: THREE.HemisphereLight;
  private grade: THREE.GridHelper;
  private regua: THREE.Group;
  private atual: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private acao: THREE.AnimationAction | null = null;
  private rosto: RostoVivo | null = null;
  private relogio = new THREE.Clock();
  private raf = 0;
  private porte: Porte | null = null;
  private quadros: number[] = [];
  private alturaAlvo = 1.8;
  clipe: NomeClipe = 'parado';
  emocao: Emocao | 'auto' = 'auto';
  aoQuadro?: () => void;

  constructor(private host: HTMLElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
    host.appendChild(r.domElement);
    this.scene.background = new THREE.Color('#161614');
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    pm.dispose();
    this.ceu = new THREE.HemisphereLight(0xdfe6f5, 0x2a2824, 0.55);
    this.chave = new THREE.DirectionalLight(0xfff3e2, 2.2);
    this.chave.position.set(2.2, 4.2, 3.2);
    this.chave.castShadow = true;
    this.chave.shadow.mapSize.set(1024, 1024);
    Object.assign(this.chave.shadow.camera, { left: -1.6, right: 1.6, top: 2.4, bottom: -0.4, near: 0.5, far: 12 });
    this.chave.shadow.bias = -0.0006; this.chave.shadow.normalBias = 0.02;
    this.preenche = new THREE.DirectionalLight(0xcfdcff, 0.7);
    this.preenche.position.set(-3.2, 2.2, 2.4);
    this.contra = new THREE.DirectionalLight(0xffffff, 1.3);
    this.contra.position.set(-1.2, 3.4, -3.6);
    this.scene.add(this.ceu, this.chave, this.preenche, this.contra);
    // gramado: o atleta se julga em cima de grama (no piso escuro a chuteira preta sumia)
    const chao = new THREE.Mesh(new THREE.CircleGeometry(4, 64), materialDeGrama(8, 2.5));
    chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true;
    this.scene.add(chao);
    this.grade = new THREE.GridHelper(4, 16, 0x6b6860, 0x2e2c28);
    this.grade.position.y = 0.002; this.grade.visible = false;
    this.scene.add(this.grade);
    // régua de altura: marcas a cada 10 cm, de 1,5 a 2,0 m
    this.regua = new THREE.Group();
    for (let cm = 150; cm <= 200; cm += 10) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(cm % 50 === 0 ? 0.5 : 0.28, 0.006), new THREE.MeshBasicMaterial({ color: cm % 50 === 0 ? 0xf2e61e : 0x9a958a }));
      l.position.set(-0.75, cm / 100, -0.2);
      this.regua.add(l);
    }
    this.regua.visible = false;
    this.scene.add(this.regua);
    this.controles = new OrbitControls(this.camera, r.domElement);
    this.controles.enableDamping = true;
    this.controles.minDistance = 0.45; this.controles.maxDistance = 9;
    this.controles.maxPolarAngle = Math.PI * 0.56;
    this.mirar('tres_quartos', true);
    const laco = () => {
      this.raf = requestAnimationFrame(laco);
      const dt = Math.min(0.05, this.relogio.getDelta());
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      const pr = r.getPixelRatio();
      if (r.domElement.width !== Math.floor(w * pr) || r.domElement.height !== Math.floor(h * pr)) { r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
      if (this.mixer && this.atual) animarSemAcumular(this.atual, this.mixer, dt); else this.mixer?.update(dt);
      if (this.atual && this.mixer) relaxarMaos(this.atual);
      if (this.atual && this.clipe === 'parado') { posturaDeAtleta(this.atual); bracosDeAtleta(this.atual, 0.9); nivelarCabeca(this.atual, 0.06); }
      if (this.rosto) { this.rosto.emocao = this.emocao === 'auto' ? EMOCAO_DO_CLIPE[this.clipe] ?? 'neutro' : this.emocao; this.rosto.atualizar(dt); }
      this.controles.update();
      r.render(this.scene, this.camera);
      this.quadros.push(dt); if (this.quadros.length > 90) this.quadros.shift();
      this.aoQuadro?.();
    };
    laco();
  }

  mirar(c: Camera, jaVai = false): void {
    const p = CAMERAS[c];
    const k = this.alturaAlvo / 1.8;
    this.controles.target.set(0, p.alvoY * k, 0);
    this.camera.position.set(Math.sin(p.ang) * p.dist, p.alt * k, Math.cos(p.ang) * p.dist);
    if (jaVai) this.controles.update();
  }

  /** 0–2: 1 = luz padrão do estúdio. `giro` roda a luz principal em volta do atleta. */
  luz(forca: number, giro = 0): void {
    this.chave.intensity = 2.2 * forca; this.preenche.intensity = 0.7 * forca; this.contra.intensity = 1.3 * forca; this.ceu.intensity = 0.55 * (0.5 + forca * 0.5);
    this.chave.position.set(Math.sin(0.6 + giro) * 3.9, 4.2, Math.cos(0.6 + giro) * 3.9);
  }
  fundo(cor: string): void { (this.scene.background as THREE.Color).set(cor); }
  referencias(grade: boolean, regua: boolean): void { this.grade.visible = grade; this.regua.visible = regua; }

  /** Troca o atleta em cena. `porte` = corpo do jogo (com clipes); `null` = GLB importado. */
  async mostrar(obj: THREE.Object3D, porte: Porte | null, alturaM = 1.8): Promise<void> {
    if (this.atual) this.scene.remove(this.atual);
    this.mixer?.stopAllAction();
    this.atual = obj; this.porte = porte; this.alturaAlvo = alturaM;
    this.mixer = new THREE.AnimationMixer(obj);
    this.acao = null;
    this.rosto = new RostoVivo(obj);
    if (!this.rosto.temRosto) this.rosto = null;
    obj.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
    if (!porte) {
      // Arquivo de fora pode vir em outra unidade (centímetros…): só pra CABER no estúdio ele é
      // mostrado com ~1,8 m e os pés no chão. O relatório continua acusando a escala real.
      obj.updateMatrixWorld(true);
      const caixa = new THREE.Box3().setFromObject(obj);
      const h = caixa.max.y - caixa.min.y;
      if (Number.isFinite(h) && h > 0 && (h > 2.6 || h < 1)) obj.scale.multiplyScalar(1.8 / h);
      obj.updateMatrixWorld(true);
      obj.position.y -= new THREE.Box3().setFromObject(obj).min.y;
    }
    this.scene.add(obj);
    await this.tocar(this.clipe);
  }
  get atleta(): THREE.Object3D | null { return this.atual; }

  /** Clipes do jogo redirecionados pro esqueleto do porte (uma vez por porte). */
  async clipesDoPorte(porte: Porte): Promise<Map<string, THREE.AnimationClip>> {
    const ja = clipesPorPorte.get(porte);
    if (ja) return ja;
    origemDosClipes ??= new GLTFLoader().loadAsync('/partida3d/jogador.glb').then((g) => ({ cena: g.scene, clipes: new Map(g.animations.map((a) => [a.name, a])) }));
    const origem = await origemDosClipes;
    const base = await carregarBase(porte);
    const m = new Map<string, THREE.AnimationClip>();
    for (const k of Object.keys(CLIPES)) {
      const c = origem.clipes.get(k);
      if (c) m.set(k, await redirecionarClipeAosPoucos(c, origem.cena, base.scene));
    }
    clipesPorPorte.set(porte, m);
    return m;
  }
  clipesProntos(): string[] { return this.porte ? [...(clipesPorPorte.get(this.porte)?.keys() ?? [])] : []; }

  async tocar(nome: NomeClipe): Promise<boolean> {
    this.clipe = nome;
    if (!this.mixer || !this.atual) return false;
    const alvo = this.atual;
    this.acao?.fadeOut(0.18);
    this.acao = null;
    if (nome === 'repouso' || !this.porte) { this.mixer.stopAllAction(); alvo.traverse((o) => { const b = o as THREE.Bone; if (b.isBone) b.quaternion.copy((b.userData.q0 ??= b.quaternion.clone()) as THREE.Quaternion); }); esquecerPose(alvo); return true; }
    const clipes = await this.clipesDoPorte(this.porte);
    if (this.atual !== alvo || this.clipe !== nome) return false;   // trocou enquanto carregava
    const clip = clipes.get(nome);
    if (!clip) return false;
    const a = this.mixer.clipAction(clip);
    a.reset();
    const golpe = !['parado', 'frente', 'corrida', 'costas', 'esquerda', 'direita', 'goleiroParado', 'comemora', 'lamenta'].includes(nome);
    a.setLoop(golpe ? THREE.LoopRepeat : THREE.LoopRepeat, Infinity);
    a.fadeIn(0.18).play();
    this.acao = a;
    return true;
  }
  /** Pausa/retoma e anda quadro a quadro (pra olhar a deformação num instante). */
  pausar(p: boolean): void { if (this.mixer) this.mixer.timeScale = p ? 0 : 1; }
  velocidade(v: number): void { if (this.mixer) this.mixer.timeScale = v; }
  avancar(seg: number): void { if (this.mixer && this.acao) { const ts = this.mixer.timeScale; this.mixer.timeScale = 1; if (this.atual) animarSemAcumular(this.atual, this.mixer, seg); else this.mixer.update(seg); this.mixer.timeScale = ts; } }

  medidas(): { desenhos: number; triangulosDesenhados: number; fps: number; texturas: number; geometrias: number } {
    const i = this.renderer.info;
    const media = this.quadros.length ? this.quadros.reduce((s, x) => s + x, 0) / this.quadros.length : 0;
    return { desenhos: i.render.calls, triangulosDesenhados: i.render.triangles, fps: media ? 1 / media : 0, texturas: i.memory.textures, geometrias: i.memory.geometries };
  }

  /** Miniatura 3:4 do atleta em cena (data URL JPEG pequena). */
  miniatura(largura = 180, altura = 240): string {
    // assenta a pose (a troca de clipe leva 0,18 s): toda foto sai na mesma postura
    if (this.mixer && this.mixer.timeScale > 0) { if (this.atual) animarSemAcumular(this.atual, this.mixer, 0.25); else this.mixer.update(0.25); }
    const r = this.renderer;
    const tam = new THREE.Vector2(); r.getSize(tam);
    const pr = r.getPixelRatio();
    const cam = this.camera.clone();
    const k = this.alturaAlvo / 1.8;
    cam.aspect = largura / altura; cam.fov = 26;
    cam.position.set(0.55 * k, 1.5 * k, 2.35 * k); cam.lookAt(0, 1.34 * k, 0); cam.updateProjectionMatrix();
    r.setPixelRatio(1); r.setSize(largura, altura, false);
    r.render(this.scene, cam);
    const url = r.domElement.toDataURL('image/jpeg', 0.78);
    r.setPixelRatio(pr); r.setSize(tam.x, tam.y, false);
    return url;
  }

  destruir(): void {
    cancelAnimationFrame(this.raf);
    this.controles.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

const EMOCAO_DO_CLIPE: Partial<Record<NomeClipe, Emocao>> = { comemora: 'grito', lamenta: 'triste', corrida: 'esforco', chute: 'esforco', cabeceio: 'esforco', frente: 'foco', parado: 'foco', defesaEsq: 'esforco', defesaDir: 'esforco', passe: 'foco' };
