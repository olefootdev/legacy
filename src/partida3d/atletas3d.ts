/**
 * MOMENTOS 3D — Fase 1 (parte A): o jogador articulado, sem comprar arte.
 *
 * 22 corpos com quadril, tronco, coxa, canela, chuteira, braço, antebraço,
 * cabeça e cabelo. Cada PARTE é um InstancedMesh (22 ou 44 instâncias), então
 * o time inteiro custa ~12 draw calls — o mesmo que 1 boneco feito do jeito
 * ingênuo. A pose é calculada aqui, a cada quadro, a partir da posição e da
 * velocidade que o coreógrafo já entrega: passada pela DISTÂNCIA percorrida
 * (fica certa no câmera lenta), chute no instante em que a bola sai do pé.
 *
 * Nada aqui decide jogo — só desenha o `QuadroDoPalco`.
 */
import * as THREE from 'three';
import { provedorDigital } from '@/player-lab/digital/registro';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import { virarCorpo } from '@/partidaViva/corpo';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** `padrao`/`camisa2`: a camisa listrada (Noite de Final: o amarelo e preto da Olefoot). Sem nada = lisa. */
export interface CoresDoTime { camisa: string; calcao: string; camisa2?: string; padrao?: 'liso' | 'listras' }

const C = 105;
const L = 68;
const MAX = 26;
/** Jogador um pouco maior que o real (1,8 m × 1,12) pra ler na câmera de TV. */
const ESCALA = 1.12;
const COXA = 0.44;
const CANELA = 0.43;

const PELES = ['#f1c9a8', '#e2b08a', '#c98d66', '#a06c48', '#7a4f33', '#4f3322'];
const CABELOS = ['#16110d', '#22170f', '#3d2717', '#6b4a2c', '#b8925a', '#0b0b0b'];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

interface Atleta {
  i: number;
  fase: number;
  ang: number;
  amp: number;
  /** Segundos desde o chute (−1 = sem chute em curso). */
  chute: number;
  apagado: boolean | null;
  cores: { camisa: THREE.Color; calcao: THREE.Color; meiao: THREE.Color; pele: THREE.Color; cabelo: THREE.Color };
  px: number;
  pz: number;
}

type Parte = 'tronco' | 'calcao' | 'cabeca' | 'cabelo' | 'sombra' | 'pernaCalcao' | 'coxa' | 'canela' | 'chuteira' | 'braco' | 'antebraco';
const PARES: Parte[] = ['pernaCalcao', 'coxa', 'canela', 'chuteira', 'braco', 'antebraco'];

/**
 * Sombra de estádio: 4 torres nos cantos = 4 sombras fracas em X saindo do pé + o núcleo
 * escuro de contato (a "oclusão" no gramado). Fixas no mundo (não giram com o jogador).
 */
function geometriaDaSombra(): THREE.BufferGeometry {
  const pecas: THREE.BufferGeometry[] = [new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2)];
  const ang = Math.atan2(L / 2, C / 2);
  for (const a of [ang, Math.PI - ang, Math.PI + ang, -ang]) {
    pecas.push(new THREE.PlaneGeometry(1.9, 0.62).rotateX(-Math.PI / 2).translate(0.78, 0, 0).rotateY(a));
  }
  return mergeGeometries(pecas);
}

function texturaDaSombra(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

export class Atletas3D {
  private partes = {} as Record<Parte, THREE.InstancedMesh>;
  private atletas = new Map<string, Atleta>();
  private anel: THREE.Mesh;
  private donoAntes: string | null = null;
  // Temporários reaproveitados (nada de alocação por quadro).
  private base = new THREE.Matrix4();
  private chao = new THREE.Matrix4();
  private pelve = new THREE.Matrix4();
  private tronco = new THREE.Matrix4();
  private j1 = new THREE.Matrix4();
  private j2 = new THREE.Matrix4();
  private j3 = new THREE.Matrix4();
  private tmp = new THREE.Matrix4();
  private eul = new THREE.Euler();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3(ESCALA, ESCALA, ESCALA);
  private cor = new THREE.Color();

  constructor(private scene: THREE.Scene, private coresTimes: { home: CoresDoTime; away: CoresDoTime }) {
    const g = {
      tronco: new THREE.CapsuleGeometry(0.17, 0.3, 4, 10).scale(1.3, 1, 0.78).translate(0, 0.33, 0),
      calcao: new THREE.CylinderGeometry(0.2, 0.19, 0.22, 10).scale(1, 1, 0.78).translate(0, -0.05, 0),
      cabeca: new THREE.SphereGeometry(0.115, 14, 10).scale(0.92, 1.08, 1).translate(0, 0.14, 0.01),
      cabelo: new THREE.SphereGeometry(0.123, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(0.94, 1.08, 1.02).translate(0, 0.155, -0.005),
      sombra: geometriaDaSombra(),
      pernaCalcao: new THREE.CylinderGeometry(0.098, 0.088, 0.2, 8).translate(0, -0.08, 0),
      coxa: new THREE.CylinderGeometry(0.075, 0.058, COXA, 8).translate(0, -COXA / 2, 0),
      canela: new THREE.CylinderGeometry(0.06, 0.042, CANELA, 8).translate(0, -CANELA / 2, 0),
      chuteira: new THREE.BoxGeometry(0.1, 0.07, 0.26).translate(0, -0.035, 0.06),
      braco: new THREE.CylinderGeometry(0.062, 0.05, 0.28, 8).translate(0, -0.14, 0),
      antebraco: new THREE.CylinderGeometry(0.047, 0.038, 0.27, 8).translate(0, -0.135, 0),
    } satisfies Record<Parte, THREE.BufferGeometry>;
    for (const nome of Object.keys(g) as Parte[]) {
      const sombra = nome === 'sombra';
      const mat = sombra
        ? new THREE.MeshBasicMaterial({ color: 0xffffff, map: texturaDaSombra(), transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
        : new THREE.MeshStandardMaterial({ roughness: nome === 'cabelo' ? 0.9 : 0.72 });
      const n = PARES.includes(nome) ? MAX * 2 : MAX;
      const m = new THREE.InstancedMesh(g[nome], mat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      if (!sombra) for (let k = 0; k < n; k++) m.setColorAt(k, this.cor.set(0xffffff));
      if (sombra) m.renderOrder = -1;
      this.partes[nome] = m;
      scene.add(m);
    }
    this.anel = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.7, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffd65a, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.anel.visible = false;
    scene.add(this.anel);
  }

  private atleta(id: string, lado: 'home' | 'away', goleiro: boolean): Atleta {
    const ex = this.atletas.get(id);
    if (ex) return ex;
    const h = hash(id);
    const t = this.coresTimes[lado];
    const camisa = goleiro ? (lado === 'home' ? '#f2c230' : '#3fbf6a') : t.camisa;
    const careca = h % 9 === 0;
    const dig = provedorDigital()?.cores(id);
    const pele = dig?.pele ?? PELES[h % PELES.length]!;
    const a: Atleta = {
      i: this.atletas.size,
      fase: (h % 628) / 100,
      ang: lado === 'home' ? Math.PI / 2 : -Math.PI / 2,
      amp: 0,
      chute: -1,
      apagado: null,
      cores: {
        camisa: new THREE.Color(camisa),
        calcao: new THREE.Color(goleiro ? '#1b1b1b' : t.calcao),
        meiao: new THREE.Color(camisa),
        pele: new THREE.Color(pele),
        cabelo: new THREE.Color(dig ? dig.cabelo : careca ? pele : CABELOS[(h >>> 4) % CABELOS.length]!),
      },
      px: NaN,
      pz: NaN,
    };
    this.atletas.set(id, a);
    for (const p of Object.values(this.partes)) p.count = Math.max(p.count, PARES.some((n) => this.partes[n] === p) ? (a.i + 1) * 2 : a.i + 1);
    return a;
  }

  /** Pinta as partes do atleta; apagado (fora do lance) = escurecido, sem transparência. */
  private pintar(a: Atleta, apagado: boolean): void {
    a.apagado = apagado;
    const f = apagado ? 0.38 : 1;
    const set = (p: Parte, k: number, c: THREE.Color) => this.partes[p].setColorAt(k, this.cor.copy(c).multiplyScalar(f));
    set('tronco', a.i, a.cores.camisa);
    set('calcao', a.i, a.cores.calcao);
    set('cabeca', a.i, a.cores.pele);
    set('cabelo', a.i, a.cores.cabelo);
    for (const s of [0, 1]) {
      const k = a.i * 2 + s;
      set('pernaCalcao', k, a.cores.calcao);
      set('coxa', k, a.cores.pele);
      set('canela', k, a.cores.meiao);
      set('chuteira', k, this.cor.set(0x151515));
      set('braco', k, a.cores.camisa);
      set('antebraco', k, a.cores.pele);
    }
    for (const p of Object.values(this.partes)) if (p.instanceColor) p.instanceColor.needsUpdate = true;
  }

  /** out = pai · T(x,y,z) · Rz(rz) · Rx(rx) */
  private junta(out: THREE.Matrix4, pai: THREE.Matrix4, x: number, y: number, z: number, rx: number, rz = 0): THREE.Matrix4 {
    this.tmp.makeRotationFromEuler(this.eul.set(rx, 0, rz, 'ZXY'));
    this.tmp.setPosition(x, y, z);
    return out.multiplyMatrices(pai, this.tmp);
  }

  /** `ocultos`: quem já está com corpo animado (mixamo3d) — aqui só fica a sombra. */
  atualizar(q: QuadroDoPalco, dt: number, ocultos?: ReadonlySet<string>): void {
    // Quem soltou a bola chuta/passa — no exato instante em que ela sai do pé.
    const donoAgora = q.dono?.id ?? null;
    if (this.donoAntes && this.donoAntes !== donoAgora) {
      const quem = this.atletas.get(this.donoAntes);
      if (quem) quem.chute = 0;
    }
    this.donoAntes = donoAgora;

    for (const j of q.jogadores) {
      const a = this.atleta(j.f.id, j.f.lado, j.f.slot === 'gol');
      if (a.apagado !== j.apagado) this.pintar(a, j.apagado);
      const x = j.x - C / 2, z = j.z - L / 2;
      const vel = Math.hypot(j.vx, j.vz);
      // Passada pela distância andada (certo em câmera lenta e no 2×).
      const dist = Number.isFinite(a.px) ? Math.min(2, Math.hypot(x - a.px, z - a.pz)) : 0;
      a.px = x; a.pz = z;
      a.fase += (dist / (1.6 + 0.3 * vel)) * Math.PI * 2;
      const alvoAmp = vel < 0.35 ? 0 : Math.min(1, vel / 7.5);
      a.amp += (alvoAmp - a.amp) * Math.min(1, dt * 6);
      // O mesmo ímã dos corpos animados (corpo.ts): o goleiro de frente pra bola, quem chuta pro alvo.
      a.ang = virarCorpo(a.ang, j, q, dt);
      if (a.chute >= 0) { a.chute += dt; if (a.chute > 0.5) a.chute = -1; }
      this.posar(a, x, z, ocultos?.has(j.f.id) ?? false);
    }
    for (const p of Object.values(this.partes)) if (p.visible) p.instanceMatrix.needsUpdate = true;

    const dono = q.dono ? q.jogadores.find((j) => j.f.id === q.dono!.id) : null;
    this.anel.visible = !!dono;
    if (dono) this.anel.position.set(dono.x - C / 2, 0.03, dono.z - L / 2);
  }

  /** O corpo leve de verdade (corpoLeve3d.ts) carregou: daqui só saem a sombra de contato e o anel. */
  set soSombra(sim: boolean) {
    if (sim === !this.partes.tronco.visible) return;
    for (const nome of Object.keys(this.partes) as Parte[]) if (nome !== 'sombra') this.partes[nome].visible = !sim;
  }

  private zero = new THREE.Matrix4().makeScale(0, 0, 0);

  private posar(a: Atleta, x: number, z: number, oculto: boolean): void {
    const P = this.partes;
    const amp = a.amp;
    const parado = amp < 0.02;
    const A = parado ? 0 : 0.18 + 0.72 * amp;

    // Chute: perna direita arma e chicoteia; braço esquerdo abre pro equilíbrio.
    let wChute = 0, coxaChute = 0, joelhoChute = 0;
    if (a.chute >= 0) {
      const t = a.chute;
      wChute = t < 0.38 ? 1 : Math.max(0, (0.5 - t) / 0.12);
      if (t < 0.09) { const k = t / 0.09; coxaChute = -0.55 + 1.75 * k; joelhoChute = 1.3 * (1 - k) + 0.1 * k; }
      else { const k = Math.min(1, (t - 0.09) / 0.3); coxaChute = 1.2 * (1 - k) * (1 - k) + 0.2 * k; joelhoChute = 0.1 + 0.35 * k; }
    }

    const quica = parado ? 0 : 0.055 * amp * Math.abs(Math.cos(a.fase));
    const altura = 0.95 - 0.05 * amp + quica - (parado ? 0.02 : 0);
    const inclina = (parado ? 0.04 : 0.05 + 0.22 * amp) - 0.12 * wChute;
    const respira = parado ? Math.sin(a.fase * 0 + performance.now() / 700 + a.i) * 0.012 : 0;

    this.q.setFromAxisAngle(this.v.set(0, 1, 0), a.ang);
    this.base.compose(this.v.set(x, 0, z), this.q, this.s);
    P.sombra.setMatrixAt(a.i, this.chao.makeTranslation(x, 0.015, z));
    if (!P.tronco.visible) return;
    if (oculto) {
      for (const nome of Object.keys(P) as Parte[]) {
        if (nome === 'sombra') continue;
        if (PARES.includes(nome)) { P[nome].setMatrixAt(a.i * 2, this.zero); P[nome].setMatrixAt(a.i * 2 + 1, this.zero); }
        else P[nome].setMatrixAt(a.i, this.zero);
      }
      return;
    }

    this.junta(this.pelve, this.base, 0, altura, 0, inclina * 0.5);
    P.calcao.setMatrixAt(a.i, this.pelve);
    this.junta(this.tronco, this.pelve, 0, 0.02, 0, inclina * 0.6 + respira);
    P.tronco.setMatrixAt(a.i, this.tronco);
    this.junta(this.j1, this.tronco, 0, 0.64, 0, -inclina * 0.7);
    P.cabeca.setMatrixAt(a.i, this.j1);
    P.cabelo.setMatrixAt(a.i, this.j1);

    for (const lado of [0, 1]) {
      const sx = lado ? 1 : -1; // 1 = direita (perna do chute)
      const fl = a.fase + (lado ? 0 : Math.PI);
      let coxa = A * Math.sin(fl);
      let joelho = parado ? 0.12 : 0.1 + (0.25 + 1.05 * amp) * Math.max(0, Math.cos(fl));
      let braco = -0.85 * A * Math.sin(fl);
      let cotovelo = parado ? 0.25 : 0.35 + 0.95 * amp;
      let abre = 0.1;
      if (wChute > 0) {
        if (lado === 1) { coxa += (coxaChute - coxa) * wChute; joelho += (joelhoChute - joelho) * wChute; }
        else { coxa += (-0.15 - coxa) * wChute; joelho += (0.35 - joelho) * wChute; braco += (0.5 - braco) * wChute; abre += 0.55 * wChute; }
        if (lado === 1) braco += (-0.4 - braco) * wChute;
      }
      const k = a.i * 2 + lado;
      // Perna: quadril → coxa (com a barra do calção) → joelho → canela/meião → chuteira.
      this.junta(this.j1, this.pelve, sx * 0.1, -0.03, 0, -coxa);
      P.pernaCalcao.setMatrixAt(k, this.j1);
      P.coxa.setMatrixAt(k, this.j1);
      this.junta(this.j2, this.j1, 0, -COXA, 0, joelho);
      P.canela.setMatrixAt(k, this.j2);
      this.junta(this.j3, this.j2, 0, -CANELA, 0, -Math.max(0, joelho - coxa) * 0.4 + 0.1);
      P.chuteira.setMatrixAt(k, this.j3);
      // Braço oposto à perna.
      this.junta(this.j1, this.tronco, sx * 0.215, 0.56, 0, -braco, sx * abre);
      P.braco.setMatrixAt(k, this.j1);
      this.junta(this.j2, this.j1, 0, -0.28, 0, -cotovelo);
      P.antebraco.setMatrixAt(k, this.j2);
    }
  }
}
