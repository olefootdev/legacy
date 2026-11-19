/**
 * MOMENTOS 3D — Fase 1B: jogadores com movimento captado (Mixamo, "Soccer Game Pack").
 *
 * O X Bot (um corpo só, 49k triângulos) é pesado demais pra 22 no celular, então
 * há um POOL de `n` corpos animados que vão pros jogadores mais perto da bola;
 * o resto continua com o corpo leve instanciado (atletas3d.ts). A câmera de TV
 * mal distingue os de longe; os de perto — os que fazem o lance — são os animados.
 *
 * Movimento:
 *  - Locomoção em 4 direções (frente, costas, lado esq/dir) misturada pelo vetor
 *    de velocidade NO REFERENCIAL DO CORPO; quem está devagar olha pra bola
 *    (zagueiro recuando de frente pro lance, lateral andando de lado).
 *    Velocidade do clipe = velocidade real ÷ velocidade natural do clipe (o pé não patina).
 *  - Raiz "in place": o deslocamento do quadril (x/z) do clipe é zerado — quem
 *    anda é o coreógrafo. Exceção: o voo do goleiro.
 *  - Quando a bola sai do pé: um quadro depois lê a direção dela → chute (rumo ao
 *    gol), cabeceio (bola alta) ou passe. Chute rumo ao gol → o goleiro voa pro lado da bola.
 *
 * Arquivo: public/partida3d/jogador.glb (1,9 MB) — gerado por scripts/empacotar-mixamo.mts
 * a partir do pack (fora do git). Raiz "in place" e dedos já tirados lá.
 *
 * Uniforme: um shader pinta o corpo por região do corpo em pose de T (camisa,
 * manga, calção, pele, meião, chuteira, cabelo) — sem textura, cores do time.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as clonarEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import type { CoresDoTime } from './atletas3d';

const C = 105;
const L = 68;
const ESCALA = 0.01 * 1.1; // cm → m, um pouco maior pra ler na TV

import { CLIPES, type Golpe, type Loco } from './clipesMixamo';

const LOCOS: Loco[] = ['parado', 'frente', 'corrida', 'costas', 'esquerda', 'direita', 'goleiroParado', 'comemora', 'lamenta'];

interface Corpo {
  raiz: THREE.Group;
  mixer: THREE.AnimationMixer;
  loco: Record<Loco, THREE.AnimationAction>;
  golpe: THREE.AnimationAction | null;
  golpeAte: number;
  tempo: number;
  mats: THREE.MeshStandardMaterial[];
  dono: string | null;
}

interface Estado { ang: number; lado: 'home' | 'away'; goleiro: boolean; sorte: number }

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const PELES = ['#f1c9a8', '#e2b08a', '#c98d66', '#a06c48', '#7a4f33', '#4f3322'];
const CABELOS = ['#16110d', '#22170f', '#3d2717', '#6b4a2c', '#b8925a', '#0b0b0b'];

/** Pinta por região do corpo em pose de T (cm do X Bot: quadril 104, joelho 53, tornozelo 9, ombro x 15, cotovelo x 43). */
function materialDeUniforme(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68, metalness: 0 });
  const u = {
    uCamisa: { value: new THREE.Color() },
    uCalcao: { value: new THREE.Color() },
    uMeiao: { value: new THREE.Color() },
    uPele: { value: new THREE.Color() },
    uCabelo: { value: new THREE.Color() },
    uChuteira: { value: new THREE.Color(0x141414) },
    uLuz: { value: 1 },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vBind;
uniform vec3 uCamisa, uCalcao, uMeiao, uPele, uCabelo, uChuteira;
uniform float uLuz;
vec3 regiao(vec3 p) {
  float ax = abs(p.x);
  if (p.y > 149.0) return (p.y > 171.0 || (p.y > 163.0 && p.z < -5.0)) ? uCabelo : uPele;
  if (ax > 13.0 && p.y > 126.0) return ax < 31.0 ? uCamisa : uPele;
  if (p.y > 99.0) return uCamisa;
  if (p.y > 71.0) return uCalcao;
  if (p.y > 52.0) return uPele;
  if (p.y > 11.0) return uMeiao;
  return uChuteira;
}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= regiao(vBind) * uLuz;');
  };
  return m;
}

export class Mixamo3D {
  pronto = false;
  private corpos: Corpo[] = [];
  private clipes = {} as Record<Loco | Golpe, THREE.AnimationClip>;
  private estados = new Map<string, Estado>();
  private donoAntes: { id: string; lado: 'home' | 'away'; x: number; z: number; h: number } | null = null;
  private soltura: { id: string; lado: 'home' | 'away'; x: number; z: number; h: number; espera: number } | null = null;
  /** Quem está com corpo animado agora (o palco esconde o corpo leve deles). */
  readonly animados = new Set<string>();

  constructor(private scene: THREE.Scene, private cores: { home: CoresDoTime; away: CoresDoTime }, private n = 10) {}

  /** Um arquivo só: boneco + clipes já limpos (scripts/empacotar-mixamo.mts). */
  async carregar(url = '/partida3d/jogador.glb'): Promise<void> {
    const gltf = await new GLTFLoader().loadAsync(url);
    const modelo = gltf.scene;
    for (const k of Object.keys(CLIPES) as (Loco | Golpe)[]) {
      const clip = gltf.animations.find((a) => a.name === k);
      if (!clip) throw new Error(`clipe ${k} faltando em ${url}`);
      this.clipes[k] = clip;
    }
    for (let i = 0; i < this.n; i++) {
      const raiz = new THREE.Group();
      const boneco = clonarEsqueleto(modelo) as THREE.Group;
      boneco.scale.setScalar(ESCALA);
      const mats: THREE.MeshStandardMaterial[] = [];
      boneco.traverse((o) => {
        const sm = o as THREE.SkinnedMesh;
        if (!sm.isSkinnedMesh) return;
        const m = materialDeUniforme();
        sm.material = m;
        sm.frustumCulled = false;
        mats.push(m);
      });
      raiz.add(boneco);
      raiz.visible = false;
      this.scene.add(raiz);
      const mixer = new THREE.AnimationMixer(boneco);
      const loco = {} as Record<Loco, THREE.AnimationAction>;
      for (const k of LOCOS) {
        const a = mixer.clipAction(this.clipes[k]);
        a.setEffectiveWeight(0);
        a.play();
        // Cada corpo começa os laços num ponto diferente (comemoração não sai em coro).
        a.time = ((i * 0.37) % 1) * this.clipes[k].duration;
        loco[k] = a;
      }
      this.corpos.push({ raiz, mixer, loco, golpe: null, golpeAte: 0, tempo: 0, mats, dono: null });
    }
    this.pronto = true;
  }

  private estado(id: string, lado: 'home' | 'away', goleiro: boolean): Estado {
    let e = this.estados.get(id);
    if (!e) { e = { ang: lado === 'home' ? Math.PI / 2 : -Math.PI / 2, lado, goleiro, sorte: hash(id) }; this.estados.set(id, e); }
    return e;
  }

  private vestir(c: Corpo, id: string, e: Estado, apagado: boolean): void {
    const t = this.cores[e.lado];
    const camisa = e.goleiro ? (e.lado === 'home' ? '#f2c230' : '#3fbf6a') : t.camisa;
    const pele = PELES[e.sorte % PELES.length]!;
    const careca = e.sorte % 9 === 0;
    for (const m of c.mats) {
      const u = m.userData.u;
      u.uCamisa.value.set(camisa);
      u.uCalcao.value.set(e.goleiro ? '#1b1b1b' : t.calcao);
      u.uMeiao.value.set(camisa);
      u.uPele.value.set(pele);
      u.uCabelo.value.set(careca ? pele : CABELOS[(e.sorte >>> 4) % CABELOS.length]!);
      u.uLuz.value = apagado ? 0.38 : 1;
    }
    c.dono = id;
  }

  private golpe(c: Corpo, g: Golpe): void {
    const clip = this.clipes[g];
    if (c.golpe) c.golpe.fadeOut(0.08);
    const a = c.mixer.clipAction(clip);
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.time = CLIPES[g].contato ?? 0;
    a.setEffectiveWeight(1);
    a.fadeIn(0.06);
    a.play();
    c.golpe = a;
    c.golpeAte = c.tempo + (clip.duration - a.time);
  }

  atualizar(q: QuadroDoPalco, dt: number): void {
    if (!this.pronto) return;
    const bola = q.bola;

    // 1) Quem recebe corpo animado: os n mais perto da bola (com folga pra não trocar à toa).
    const dist = q.jogadores.map((j) => ({ j, d: Math.hypot(j.x - bola.x, j.z - bola.z) })).sort((a, b) => a.d - b.d);
    const rank = new Map(dist.map((v, i) => [v.j.f.id, i]));
    for (const c of this.corpos) {
      if (c.dono && (rank.get(c.dono) ?? 99) >= this.n + 3) { c.dono = null; c.raiz.visible = false; }
    }
    const comCorpo = new Set(this.corpos.map((c) => c.dono).filter(Boolean) as string[]);
    for (const { j } of dist.slice(0, this.n)) {
      if (comCorpo.has(j.f.id)) continue;
      const livre = this.corpos.find((c) => !c.dono);
      if (!livre) break;
      livre.golpe?.stop(); livre.golpe = null;
      this.vestir(livre, j.f.id, this.estado(j.f.id, j.f.lado, j.f.slot === 'gol'), j.apagado);
      comCorpo.add(j.f.id);
    }

    // 2) A bola saiu do pé de alguém? Um quadro depois, a direção dela diz o que foi.
    const donoAgora = q.dono ? q.jogadores.find((j) => j.f.id === q.dono!.id) : null;
    if (this.donoAntes && this.donoAntes.id !== donoAgora?.f.id) this.soltura = { ...this.donoAntes, espera: 0 };
    this.donoAntes = donoAgora ? { id: donoAgora.f.id, lado: donoAgora.f.lado, x: bola.x, z: bola.z, h: bola.h } : null;
    let gatilho: { id: string; g: Golpe } | null = null;
    let goleiroVoa: { lado: 'home' | 'away'; zAlvo: number; xAlvo: number } | null = null;
    if (this.soltura) {
      const s = this.soltura;
      const dx = bola.x - s.x, dz = bola.z - s.z;
      if (Math.hypot(dx, dz) > 0.15 || ++s.espera > 4) {
        const gx = s.lado === 'home' ? C : 0;
        const rumo = (gx - s.x) * dx > 0;
        const zNoGol = Math.abs(dx) > 0.01 ? s.z + (dz * (gx - s.x)) / dx : s.z;
        const chute = rumo && Math.abs(gx - s.x) < 34 && Math.abs(zNoGol - L / 2) < 6;
        const g: Golpe = s.h > 1.1 ? 'cabeceio' : chute ? 'chute' : 'passe';
        gatilho = { id: s.id, g };
        if (chute) goleiroVoa = { lado: s.lado === 'home' ? 'away' : 'home', zAlvo: zNoGol, xAlvo: gx };
        this.soltura = null;
      }
    }

    // 3) Cada corpo: orientação, mistura de locomoção, golpes.
    for (const c of this.corpos) {
      if (!c.dono) continue;
      const j = q.jogadores.find((p) => p.f.id === c.dono);
      if (!j) { c.dono = null; c.raiz.visible = false; continue; }
      const e = this.estado(j.f.id, j.f.lado, j.f.slot === 'gol');
      const u = c.mats[0]?.userData.u;
      if (u && (u.uLuz.value < 1) !== j.apagado) for (const m of c.mats) m.userData.u.uLuz.value = j.apagado ? 0.38 : 1;
      c.tempo += dt;
      const vel = Math.hypot(j.vx, j.vz);
      const comBola = q.dono?.id === j.f.id;
      // Rápido ou com a bola: olha pra onde corre. Devagar: olha pra bola.
      let alvo = e.ang;
      if (comBola || vel > 3.4) { if (vel > 0.3) alvo = Math.atan2(j.vx, j.vz); }
      else if (Math.hypot(bola.x - j.x, bola.z - j.z) > 0.8) alvo = Math.atan2(bola.x - j.x, bola.z - j.z);
      let d = alvo - e.ang;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      e.ang += d * Math.min(1, dt * 7);

      if (gatilho && gatilho.id === j.f.id) this.golpe(c, gatilho.g);
      if (goleiroVoa && e.goleiro && e.lado === goleiroVoa.lado) {
        // Voo pro lado da bola, no referencial do goleiro (+X do corpo = esquerda dele).
        const lx = (goleiroVoa.xAlvo - j.x) * Math.cos(e.ang) - (goleiroVoa.zAlvo - j.z) * Math.sin(e.ang);
        this.golpe(c, Math.abs(goleiroVoa.zAlvo - j.z) < 1.2 ? 'pega' : lx > 0 ? 'defesaEsq' : 'defesaDir');
      }
      if (c.golpe && c.tempo > c.golpeAte - 0.15) { c.golpe.fadeOut(0.15); c.golpe = null; }

      // Mistura de locomoção no referencial do corpo.
      const fx = Math.sin(e.ang), fz = Math.cos(e.ang);
      const frente = j.vx * fx + j.vz * fz;
      const esquerda = j.vx * fz - j.vz * fx;
      const mov = Math.min(1, vel / 0.9);
      const soma = Math.abs(frente) + Math.abs(esquerda) || 1;
      // Parado: postura normal, de goleiro, ou — com gol em festa — comemora (time do autor) / lamenta (o outro).
      const quieto = 1 - mov;
      const festa = q.festa ?? null;
      const humor: Loco = festa ? (festa.lado === e.lado ? 'comemora' : 'lamenta') : e.goleiro ? 'goleiroParado' : 'parado';
      // Para a frente: trote até ~3,6 m/s, arrancada a partir de ~5,4 m/s.
      const sprint = THREE.MathUtils.smoothstep(vel, 3.6, 5.4);
      const praFrente = (mov * Math.max(0, frente)) / soma;
      const w: Record<Loco, number> = {
        parado: humor === 'parado' ? quieto : 0,
        goleiroParado: humor === 'goleiroParado' ? quieto : 0,
        comemora: humor === 'comemora' ? quieto : 0,
        lamenta: humor === 'lamenta' ? quieto : 0,
        corrida: praFrente * sprint,
        frente: praFrente * (1 - sprint),
        costas: (mov * Math.max(0, -frente)) / soma,
        esquerda: (mov * Math.max(0, esquerda)) / soma,
        direita: (mov * Math.max(0, -esquerda)) / soma,
      };
      const emGolpe = c.golpe ? 1 - Math.min(1, Math.max(0, (c.tempo - (c.golpeAte - 0.15)) / 0.15)) : 0;
      for (const k of LOCOS) {
        const a = c.loco[k];
        a.setEffectiveWeight(w[k] * (1 - emGolpe));
        const v = CLIPES[k].v;
        if (v) a.setEffectiveTimeScale(THREE.MathUtils.clamp(vel / v, 0.55, 2.6));
      }
      c.mixer.update(dt);
      c.raiz.position.set(j.x - C / 2, 0, j.z - L / 2);
      c.raiz.rotation.y = e.ang;
      c.raiz.visible = true;
    }

    this.animados.clear();
    for (const c of this.corpos) if (c.dono) this.animados.add(c.dono);
  }
}
