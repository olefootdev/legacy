/**
 * MOMENTOS 3D — Fase 0: o palco 3D (prova no celular).
 *
 * Desenha o MESMO `QuadroDoPalco` que o palco 2D (PixiJS) desenha: 22 posições
 * + bola, em metros (x 0–105, z 0–68). Nunca decide nada — só troca o desenho.
 * Ver docs/PARTIDA-3D-PLANO.md.
 *
 * Fase 1A: os jogadores são corpos articulados instanciados (atletas3d.ts);
 * estádio de verdade em estadio3d.ts (Fase 2).
 */
import * as THREE from 'three';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import { Atletas3D, type CoresDoTime } from './atletas3d';
import { Mixamo3D } from './mixamo3d';
import { Estadio3D } from './estadio3d';
import { Diretor3D, type ModoCamera } from './diretor3d';

export type { ModoCamera };

const C = 105;
const L = 68;
/** Metros do campo → mundo 3D (centro do campo na origem, y pra cima). */
const mx = (x: number) => x - C / 2;
const mz = (z: number) => z - L / 2;

export type { CoresDoTime };

export interface Medidas { fps: number; p10: number; drawCalls: number; triangulos: number; pixelRatio: number }

export class Palco3D {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.5, 600);
  private atletas: Atletas3D;
  readonly estadio: Estadio3D;
  /** Corpos com movimento captado pros mais perto da bola (null = desligado). */
  readonly mixamo: Mixamo3D | null;
  private bola: THREE.Mesh;
  private sombraBola: THREE.Mesh;
  /** O diretor de TV: plano de câmera, replay, câmera lenta, congelamento (diretor3d.ts). */
  readonly diretor = new Diretor3D();
  get modo(): ModoCamera { return this.diretor.modo; }
  set modo(m: ModoCamera) { this.diretor.modo = m; }
  private quadros: number[] = [];
  private ultimo = performance.now();
  private matSombra = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });

  constructor(private host: HTMLElement, private cores: { home: CoresDoTime; away: CoresDoTime }, animados = 10) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';

    this.scene.background = new THREE.Color(0x0a0d14);
    this.scene.fog = new THREE.Fog(0x0a0d14, 160, 420);
    this.scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x3a4a30, 1.25));
    const sol = new THREE.DirectionalLight(0xfff4e0, 1.6);
    sol.position.set(-40, 90, -30);
    this.scene.add(sol);

    this.montarCampo();
    this.montarGols();
    this.estadio = new Estadio3D(this.scene, { cores });
    this.atletas = new Atletas3D(this.scene, cores);
    this.mixamo = animados > 0 ? new Mixamo3D(this.scene, cores, animados) : null;
    this.mixamo?.carregar().catch((e) => console.warn('[palco3d] mixamo não carregou — segue com o corpo leve', e));

    this.bola = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
    this.scene.add(this.bola);
    this.sombraBola = new THREE.Mesh(new THREE.CircleGeometry(0.3, 12), this.matSombra);
    this.sombraBola.rotation.x = -Math.PI / 2;
    this.sombraBola.position.y = 0.02;
    this.scene.add(this.sombraBola);

    this.redimensionar();
    if (import.meta.env.DEV) (window as unknown as { __palco3d?: unknown }).__palco3d = { THREE, scene: this.scene, camera: this.camera, palco: this };
  }

  /** Grama listrada + linhas do campo numa textura só (1 draw call). */
  private montarCampo(): void {
    const cv = document.createElement('canvas');
    const esc = 10; // px por metro
    cv.width = (C + 10) * esc;
    cv.height = (L + 10) * esc;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#2f7a35';
    g.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 14; i++) {
      if (i % 2) continue;
      g.fillStyle = '#358a3c';
      g.fillRect(5 * esc + (i * C * esc) / 14, 0, (C * esc) / 14, cv.height);
    }
    const P = (x: number, z: number): [number, number] => [(x + 5) * esc, (z + 5) * esc];
    g.strokeStyle = 'rgba(255,255,255,0.92)';
    g.lineWidth = 0.12 * esc;
    const ret = (x0: number, z0: number, x1: number, z1: number) => { const [a, b] = P(x0, z0); const [c, d] = P(x1, z1); g.strokeRect(a, b, c - a, d - b); };
    ret(0, 0, C, L);
    g.beginPath(); g.moveTo(...P(C / 2, 0)); g.lineTo(...P(C / 2, L)); g.stroke();
    g.beginPath(); g.arc(...P(C / 2, L / 2), 9.15 * esc, 0, Math.PI * 2); g.stroke();
    for (const lado of [0, 1]) {
      const x0 = lado ? C - 16.5 : 0, x1 = lado ? C : 16.5;
      ret(x0, L / 2 - 20.16, x1, L / 2 + 20.16);
      ret(lado ? C - 5.5 : 0, L / 2 - 9.16, lado ? C : 5.5, L / 2 + 9.16);
      const px = lado ? C - 11 : 11;
      g.beginPath(); g.arc(...P(px, L / 2), 0.3 * esc, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
      g.beginPath();
      const ini = lado ? Math.PI - 0.93 : -0.93;
      g.arc(...P(px, L / 2), 9.15 * esc, ini, ini + 1.86);
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const campo = new THREE.Mesh(new THREE.PlaneGeometry(C + 10, L + 10), new THREE.MeshLambertMaterial({ map: tex }));
    campo.rotation.x = -Math.PI / 2;
    this.scene.add(campo);
    // Entorno (pista escura até a arquibancada).
    const pista = new THREE.Mesh(new THREE.PlaneGeometry(C + 60, L + 60), new THREE.MeshLambertMaterial({ color: 0x1d2a1c }));
    pista.rotation.x = -Math.PI / 2;
    pista.position.y = -0.02;
    this.scene.add(pista);
  }

  private montarGols(): void {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const rede = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.25 });
    for (const lado of [0, 1]) {
      const g = new THREE.Group();
      const poste = new THREE.CylinderGeometry(0.07, 0.07, 2.44, 8);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(poste, mat); p.position.set(0, 1.22, s * 3.66); g.add(p); }
      const trave = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 7.32, 8), mat);
      trave.rotation.x = Math.PI / 2;
      trave.position.set(0, 2.44, 0);
      g.add(trave);
      const fundo = new THREE.Mesh(new THREE.BoxGeometry(2, 2.44, 7.32, 4, 4, 12), rede);
      fundo.position.set(lado ? 1 : -1, 1.22, 0);
      g.add(fundo);
      g.position.set(lado ? mx(C) : mx(0), 0, 0);
      this.scene.add(g);
    }
  }

  /**
   * Um quadro do coreógrafo → cena 3D. `dt` em segundos reais; `tJogo` = relógio do
   * coreógrafo (o diretor grava por ele pra reprisar). Quem roda o coreógrafo
   * multiplica o tempo do jogo por `diretor.escala()`.
   */
  desenhar(vivo: QuadroDoPalco, dt: number, tJogo = 0, dtImagem?: number): void {
    const q = this.diretor.quadro(vivo, tJogo, dt);
    // Na partida o 2D manda no tempo: a animação anda no passo do jogo (câmera lenta, congelado).
    const dtImg = dtImagem ?? dt * this.diretor.escalaDaImagem();
    this.estadio.atualizar(dt, vivo.festa?.lado ?? null);
    this.mixamo?.atualizar(q, dtImg);
    this.atletas.atualizar(q, dtImg, this.mixamo?.animados);
    this.bola.position.set(mx(q.bola.x), 0.22 + q.bola.h, mz(q.bola.z));
    this.bola.rotation.x += dtImg * 6;
    this.sombraBola.position.set(mx(q.bola.x), 0.02, mz(q.bola.z));
    const p = this.diretor.pose(q, dt);
    this.camera.position.copy(p.pos);
    this.camera.fov = p.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(p.olhar);
    this.renderer.render(this.scene, this.camera);
    this.medir();
  }

  private medir(): void {
    const agora = performance.now();
    this.quadros.push(agora - this.ultimo);
    this.ultimo = agora;
    if (this.quadros.length > 600) this.quadros.shift();
  }

  medidas(): Medidas {
    if (this.quadros.length < 10) return { fps: 0, p10: 0, drawCalls: 0, triangulos: 0, pixelRatio: this.renderer.getPixelRatio() };
    const ult = this.quadros.slice(-60);
    const media = ult.reduce((s, v) => s + v, 0) / Math.max(1, ult.length);
    const ord = [...this.quadros].sort((a, b) => b - a);
    const p10ms = ord[Math.floor(ord.length * 0.1)] ?? media;
    const info = this.renderer.info.render;
    return { fps: 1000 / media, p10: 1000 / p10ms, drawCalls: info.calls, triangulos: info.triangles, pixelRatio: this.renderer.getPixelRatio() };
  }

  definirPixelRatio(pr: number): void {
    this.renderer.setPixelRatio(pr);
    this.redimensionar();
  }

  redimensionar(): void {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  destruir(): void {
    this.renderer.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose?.();
    });
    this.renderer.domElement.remove();
  }
}
