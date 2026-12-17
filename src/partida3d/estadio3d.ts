/**
 * MOMENTOS 3D — Fase 2: o estádio.
 *
 * Tudo estático é fundido por material (poucas draw calls):
 *  - 4 arquibancadas com perfil de verdade (anel inferior, faixa de camarotes
 *    acesa, anel superior), extrudadas de um único perfil 2D;
 *  - cobertura sobre as 4, com a faixa de refletores na borda (1 Points pra
 *    todos os brilhos);
 *  - placas de LED em volta do campo (textura rolando; no gol, "GOL" piscando);
 *  - faixas com o nome do clube no parapeito, bandeirinhas de escanteio, bancos.
 *
 * Torcida viva (torcida3d.ts): ~9 mil torcedores em quadrados virados pra câmera, com
 * poses de um atlas e humor dirigido pela partida; flashes e bandeiras.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CoresDoTime } from './atletas3d';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import { Torcida3D, type LugarDaBandeira, type LugarDoTorcedor } from './torcida3d';
import { montarEntorno, type Entorno } from './entorno3d';

const C = 105;
const L = 68;
/** Distância da linha do campo até o pé da arquibancada / até as placas. */
const RECUO = 8;
const PLACAS = 4.2;

/** Perfil da arquibancada (u = pra fora do campo, v = altura) e as fileiras onde senta gente. */
interface Fileira { u: number; v: number }
function perfil(): { shape: THREE.Shape; pts: THREE.Vector2[]; fileiras: Fileira[]; camarote: { u: number; v0: number; v1: number }; fundo: number; topo: number } {
  const pts: [number, number][] = [[0, 0], [0, 1.3]];
  const fileiras: Fileira[] = [];
  // Anel inferior: 18 fileiras.
  let u = 0, v = 1.3;
  for (let i = 0; i < 18; i++) { u += 0.8; pts.push([u, v]); fileiras.push({ u: u - 0.4, v }); v += 0.46; pts.push([u, v]); }
  // Camarotes: parede de vidro aceso entre os anéis.
  const camarote = { u: u + 0.6, v0: v, v1: v + 3.2 };
  pts.push([u + 0.6, v], [u + 0.6, v + 3.4], [u - 0.4, v + 3.4], [u - 0.4, v + 4.4]);
  // Anel superior: 16 fileiras mais íngremes, avançando por cima dos camarotes.
  u -= 0.4; v += 4.4;
  for (let i = 0; i < 16; i++) { u += 0.82; pts.push([u, v]); fileiras.push({ u: u - 0.41, v }); v += 0.58; pts.push([u, v]); }
  pts.push([u + 0.5, v], [u + 0.5, 0]);
  const vs = pts.map(([a, b]) => new THREE.Vector2(a, b));
  const shape = new THREE.Shape(vs);
  return { shape, pts: vs, fileiras, camarote, fundo: u + 0.5, topo: v };
}

/** Os 4 lados: rotação + recuo; `comp` é o comprimento extrudado. */
interface Lado { nome: 'sul' | 'norte' | 'leste' | 'oeste'; rot: number; d: number; comp: number }
const LADOS: Lado[] = [
  { nome: 'sul', rot: Math.PI / 2, d: L / 2 + RECUO, comp: C + 2 * RECUO },
  { nome: 'norte', rot: -Math.PI / 2, d: L / 2 + RECUO, comp: C + 2 * RECUO },
  { nome: 'leste', rot: 0, d: C / 2 + RECUO, comp: L + 2 * RECUO },
  { nome: 'oeste', rot: Math.PI, d: C / 2 + RECUO, comp: L + 2 * RECUO },
];
/** (u, v, w) do lado → mundo. w ∈ [−comp/2, comp/2] corre ao longo do lado. */
function noMundo(l: Lado, u: number, v: number, w: number, out = new THREE.Vector3()): THREE.Vector3 {
  const x = u + l.d, z = w;
  const c = Math.cos(l.rot), s = Math.sin(l.rot);
  return out.set(x * c + z * s, v, -x * s + z * c);
}
/**
 * Os 4 CANTOS (16/12): a arquibancada faz a curva — o mesmo perfil girado um quarto de volta em volta do canto do
 * campo (onde as frentes de dois lados se encontram). Antes era um bloco de concreto escuro: na transmissão de noite
 * os 4 cantos viravam buracos pretos (a comparação com as partidas épicas: a TV de verdade nunca mostra um vão).
 * `phi` segue a convenção do LatheGeometry (x = r·sen φ, z = r·cos φ). `?cantos=0` = o bloco antigo.
 */
const X0 = C / 2 + RECUO, Z0 = L / 2 + RECUO;
const CANTOS = ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([sx, sz]) => ({
  x: sx * X0, z: sz * Z0, phi: sx > 0 ? (sz > 0 ? 0 : Math.PI / 2) : (sz < 0 ? Math.PI : Math.PI * 1.5),
}));
const SEM_CANTOS = typeof location !== 'undefined' && /[?&]cantos=0/.test(location.search);
function matrizDoLado(l: Lado): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationY(l.rot).multiply(new THREE.Matrix4().makeTranslation(l.d, 0, 0));
}

function textura(w: number, h: number, pinta: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  pinta(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export interface OpcoesDoEstadio {
  cores: { home: CoresDoTime; away: CoresDoTime };
  nomes?: { home: string; away: string };
  /** Lotação 0–1 (afeta quantos torcedores existem). */
  lotacao?: number;
}

export class Estadio3D {
  private torcida!: Torcida3D;
  private placasNormais: THREE.CanvasTexture;
  private placasGol: THREE.CanvasTexture;
  private matPlacas: THREE.MeshBasicMaterial;
  private tempo = 0;
  readonly torcedores: number;
  /** Fachada, cantos, cidade, túnel e a fita de LED (entorno3d.ts). */
  readonly entorno: Entorno;
  /** A fita de LED entre os anéis (rola "OLEFOOT"; no gol, "GOOOL"). */
  private matFita!: THREE.MeshBasicMaterial;
  private fitaNormal!: THREE.CanvasTexture;

  constructor(private scene: THREE.Scene, private o: OpcoesDoEstadio) {
    const p = perfil();
    const { home, away } = o.cores;
    const nomes = o.nomes ?? { home: 'OLEFOOT', away: 'VISITANTE' };

    // ── Céu de noite + luz ────────────────────────────────────────────────
    scene.background = new THREE.Color(0x070a12);
    scene.fog = new THREE.Fog(0x070a12, 170, 360);

    // ── Concreto das arquibancadas (as 4 numa geometria só) ──────────────
    const extr = (comp: number) => new THREE.ExtrudeGeometry(p.shape, { depth: comp, bevelEnabled: false }).translate(0, 0, -comp / 2);
    const concreto = mergeGeometries(LADOS.map((l) => extr(l.comp).applyMatrix4(matrizDoLado(l))));
    scene.add(new THREE.Mesh(concreto, new THREE.MeshLambertMaterial({ color: 0x343b4a })));
    if (!SEM_CANTOS) {
      const curvas = mergeGeometries(CANTOS.map((k) => new THREE.LatheGeometry(p.pts, 12, k.phi, Math.PI / 2).translate(k.x, 0, k.z)));
      scene.add(new THREE.Mesh(curvas, new THREE.MeshLambertMaterial({ color: 0x343b4a, side: THREE.DoubleSide })));
    }

    // Camarotes: faixa de vidro aceso entre os anéis.
    const vidros = mergeGeometries(LADOS.map((l) =>
      new THREE.PlaneGeometry(l.comp - 2, p.camarote.v1 - p.camarote.v0 - 0.6)
        .rotateY(-Math.PI / 2)
        .translate(p.camarote.u - 0.01, (p.camarote.v0 + p.camarote.v1) / 2, 0)
        .applyMatrix4(matrizDoLado(l)),
    ));
    const texVidro = textura(256, 16, (g) => {
      g.fillStyle = '#1a1f2a'; g.fillRect(0, 0, 256, 16);
      for (let i = 0; i < 32; i++) { g.fillStyle = i % 5 === 0 ? '#3a3020' : '#e9d9a8'; g.fillRect(i * 8 + 1, 3, 6, 10); }
    });
    texVidro.wrapS = THREE.RepeatWrapping;
    texVidro.repeat.set(14, 1);
    scene.add(new THREE.Mesh(vidros, new THREE.MeshBasicMaterial({ map: texVidro, side: THREE.DoubleSide, color: 0xbbbbbb })));
    if (!SEM_CANTOS) {
      // (os camarotes acesos seguem a curva: a faixa de luz contorna o estádio inteiro)
      const r = p.camarote.u - 0.01, alt = p.camarote.v1 - p.camarote.v0 - 0.6;
      const texCanto = texVidro.clone(); texCanto.repeat.set(Math.max(1, Math.round((14 * (Math.PI / 2) * r) / (C + 2 * RECUO))), 1); texCanto.needsUpdate = true;
      const curvos = mergeGeometries(CANTOS.map((k) => new THREE.CylinderGeometry(r, r, alt, 12, 1, true, k.phi, Math.PI / 2).translate(k.x, (p.camarote.v0 + p.camarote.v1) / 2, k.z)));
      scene.add(new THREE.Mesh(curvos, new THREE.MeshBasicMaterial({ map: texCanto, side: THREE.DoubleSide, color: 0xbbbbbb })));
    }

    // ── Cobertura: laje fina sobre cada lado + faixa de refletores na borda ─
    const alturaTeto = p.topo + 4.5;
    const frenteTeto = 3;
    const lajes = mergeGeometries(LADOS.map((l) =>
      new THREE.BoxGeometry(p.fundo - frenteTeto + 1, 0.6, l.comp + 4)
        .translate((p.fundo + frenteTeto) / 2, alturaTeto, 0)
        .applyMatrix4(matrizDoLado(l)),
    ));
    // (Onda 3: chapa clara — de cima, na chegada, a laje escura parecia um buraco preto tapando a tela)
    scene.add(new THREE.Mesh(lajes, new THREE.MeshLambertMaterial({ color: 0x6b7484, emissive: 0x161b24 })));
    // Pilares de trás (sustentam a laje).
    const pilares: THREE.BufferGeometry[] = [];
    for (const l of LADOS) for (let w = -l.comp / 2; w <= l.comp / 2; w += 12) {
      pilares.push(new THREE.BoxGeometry(0.6, alturaTeto, 0.6).translate(p.fundo + 0.3, alturaTeto / 2, w).applyMatrix4(matrizDoLado(l)));
    }
    scene.add(new THREE.Mesh(mergeGeometries(pilares), new THREE.MeshLambertMaterial({ color: 0x2a303c })));
    // Faixa de luz + brilhos (Points: 1 draw call pra todos).
    const faixas = mergeGeometries(LADOS.map((l) =>
      new THREE.BoxGeometry(0.5, 0.35, l.comp).translate(frenteTeto - 0.2, alturaTeto - 0.45, 0).applyMatrix4(matrizDoLado(l)),
    ));
    // Fase D: a faixa é luz (acima de 1,0 em linear) — é o que o bloom faz brilhar; sem pós, o ACES segura no branco.
    scene.add(new THREE.Mesh(faixas, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff6dc).multiplyScalar(2.4) })));
    const brilhos: number[] = [];
    const v = new THREE.Vector3();
    for (const l of LADOS) for (let w = -l.comp / 2 + 3; w <= l.comp / 2 - 3; w += 6) {
      noMundo(l, frenteTeto - 0.3, alturaTeto - 0.7, w, v);
      brilhos.push(v.x, v.y, v.z);
    }
    const geoBrilho = new THREE.BufferGeometry();
    geoBrilho.setAttribute('position', new THREE.Float32BufferAttribute(brilhos, 3));
    const texBrilho = textura(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(0.2, 'rgba(255,246,215,0.55)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    scene.add(new THREE.Points(geoBrilho, new THREE.PointsMaterial({ map: texBrilho, color: new THREE.Color(1, 1, 1).multiplyScalar(2.2), size: 7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true })));

    // ── Faixas com o nome do clube no parapeito do anel inferior ──────────
    const faixaClube = (nome: string, fundo: string, letra: string) => textura(1024, 96, (g) => {
      g.fillStyle = fundo; g.fillRect(0, 0, 1024, 96);
      g.fillStyle = letra; g.font = '900 64px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(nome.toUpperCase(), 512, 50);
    });
    const mFaixaCasa = new THREE.MeshBasicMaterial({ map: faixaClube(nomes.home, home.camisa, home.calcao), color: 0xcccccc });
    const mFaixaFora = new THREE.MeshBasicMaterial({ map: faixaClube(nomes.away, away.camisa, away.calcao), color: 0xcccccc });
    for (const [l, w, mat] of [[LADOS[1]!, -30, mFaixaCasa], [LADOS[1]!, 30, mFaixaCasa], [LADOS[2]!, 0, mFaixaCasa], [LADOS[3]!, 0, mFaixaFora]] as const) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(22, 1.15), mat);
      noMundo(l, -0.03, 0.66, w, m.position);
      m.rotation.y = l.rot - Math.PI / 2;
      scene.add(m);
    }

    // ── Placas de LED em volta do campo ───────────────────────────────────
    const anuncios = ['OLEFOOT', '$OLEFOOT', 'RESPEITO É OURO', 'LEGACY LEAGUE', 'GAME.OLEFOOT.AI', nomes.home];
    this.placasNormais = textura(2048, 64, (g) => {
      const larg = 2048 / anuncios.length;
      anuncios.forEach((a, i) => {
        g.fillStyle = i % 2 ? '#0d1220' : home.camisa; g.fillRect(i * larg, 0, larg, 64);
        g.fillStyle = i % 2 ? '#d8b25a' : home.calcao;
        g.font = '900 38px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(a, i * larg + larg / 2, 34);
      });
    });
    this.placasGol = textura(2048, 64, (g) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? home.camisa : '#d8b25a'; g.fillRect(i * 256, 0, 256, 64);
        g.fillStyle = i % 2 ? home.calcao : '#111'; g.font = '900 44px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('GOOOL', i * 256 + 128, 34);
      }
    });
    for (const t of [this.placasNormais, this.placasGol]) { t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1); }
    // LED é luz: 1,35× (o branco das letras passa de 1,0 e o bloom acende a placa; o fundo escuro não).
    this.matPlacas = new THREE.MeshBasicMaterial({ map: this.placasNormais, color: new THREE.Color(1.35, 1.35, 1.35) });
    const placas: THREE.BufferGeometry[] = [];
    for (const [cx, cz, comp, rot] of [
      // (a placa do lado das câmeras abre no meio: é por ali que os times saem do túnel)
      [-(C + 6) / 4 - 1.75, -(L / 2 + PLACAS), (C + 6) / 2 - 3.5, 0], [(C + 6) / 4 + 1.75, -(L / 2 + PLACAS), (C + 6) / 2 - 3.5, 0], [0, L / 2 + PLACAS, C + 6, Math.PI],
      [C / 2 + PLACAS, -20, 24, -Math.PI / 2], [C / 2 + PLACAS, 20, 24, -Math.PI / 2],
      [-(C / 2 + PLACAS), -20, 24, Math.PI / 2], [-(C / 2 + PLACAS), 20, 24, Math.PI / 2],
    ] as const) {
      placas.push(new THREE.BoxGeometry(comp, 0.95, 0.15).rotateY(rot).translate(cx, 0.48, cz));
    }
    scene.add(new THREE.Mesh(mergeGeometries(placas), this.matPlacas));

    // ── Bandeirinhas e bancos ─────────────────────────────────────────────
    const hastes: THREE.BufferGeometry[] = [], panos: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      hastes.push(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 6).translate(sx * C / 2, 0.8, sz * L / 2));
      panos.push(new THREE.PlaneGeometry(0.45, 0.32).translate(sx * C / 2 + 0.23, 1.42, sz * L / 2));
    }
    scene.add(new THREE.Mesh(mergeGeometries(hastes), new THREE.MeshLambertMaterial({ color: 0xffffff })));
    scene.add(new THREE.Mesh(mergeGeometries(panos), new THREE.MeshBasicMaterial({ color: 0xffd23a, side: THREE.DoubleSide })));
    const bancos: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      const cx = sx * 9;
      bancos.push(new THREE.BoxGeometry(7, 0.1, 1.6).translate(cx, 2, -(L / 2 + 2.6))); // teto curvo simplificado
      bancos.push(new THREE.BoxGeometry(7, 2, 0.1).translate(cx, 1, -(L / 2 + 3.4)));
      for (const lx of [-3.5, 3.5]) bancos.push(new THREE.BoxGeometry(0.1, 2, 1.6).translate(cx + lx, 1, -(L / 2 + 2.6)));
      bancos.push(new THREE.BoxGeometry(6.6, 0.5, 0.6).translate(cx, 0.25, -(L / 2 + 3)));
    }
    scene.add(new THREE.Mesh(mergeGeometries(bancos), new THREE.MeshLambertMaterial({ color: 0x8da0b8, transparent: true, opacity: 0.85 })));

    // ── Fita de LED entre os anéis (parapeito do anel de cima, virada pro campo) ──
    this.fitaNormal = textura(2048, 64, (g) => {
      g.fillStyle = '#0b0c10'; g.fillRect(0, 0, 2048, 64);
      g.font = '900 40px Inter, system-ui, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
      for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? home.camisa : '#d8b25a'; g.fillText(i % 2 ? nomes.home.toUpperCase() : 'OLEFOOT', i * 2048 / 6 + 2048 / 12, 34); }
    });
    this.fitaNormal.wrapS = THREE.RepeatWrapping;
    this.fitaNormal.repeat.set(2, 1);
    this.matFita = new THREE.MeshBasicMaterial({ map: this.fitaNormal, color: new THREE.Color(1.5, 1.5, 1.5) });
    const vFita = p.camarote.v0 + 3.4 + 0.45;
    const fitas = mergeGeometries(LADOS.map((l) =>
      new THREE.PlaneGeometry(l.comp - 2, 0.85).rotateY(-Math.PI / 2).translate(p.camarote.u - 1.02, vFita, 0).applyMatrix4(matrizDoLado(l)),
    ));
    scene.add(new THREE.Mesh(fitas, this.matFita));

    // ── Fachada, cantos, cobertura dos cantos, cidade e túnel ─────────────
    this.entorno = montarEntorno(scene, { fundo: p.fundo, topo: p.topo, alturaTeto, frenteTeto, recuo: RECUO, cores: o.cores, cantosCurvos: !SEM_CANTOS });

    // ── Torcida ───────────────────────────────────────────────────────────
    this.torcedores = this.montarTorcida(p.fileiras, o.lotacao ?? 0.72);
  }

  /** Cerimônia: o mosaico da norte sobe/desce. */
  tifo(on: boolean): void { this.torcida.tifo(on); }
  /** Cerimônia: a torcida de pé cantando, cachecóis esticados. */
  hino(on: boolean): void { this.torcida.hino(on); }

  private montarTorcida(fileiras: Fileira[], lotacao: number): number {
    const { home, away } = this.o.cores;
    let r = 9876543;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    // Visitante: um gomo atrás do gol oeste. Resto: casa (cores do clube + neutros).
    const casa = [home.camisa, home.camisa, home.camisa, home.calcao, '#e8e2d4', '#22252c'];
    const fora = [away.camisa, away.camisa, away.calcao];
    const PELES = ['#f1c9a8', '#d9a47e', '#b07850', '#7a4f33', '#4f3322'];
    const lugares: LugarDoTorcedor[] = [];
    const v = new THREE.Vector3();
    for (const l of LADOS) {
      const n = Math.floor(l.comp / 0.9);
      fileiras.forEach((f, fi) => { for (let i = 0; i < n; i++) {
        // (no mosaico da norte a arquibancada está cheia: o desenho não pode ter buraco)
        const noTifoAntes = l.nome === 'norte' && fi < 18 && Math.abs(-l.comp / 2 + 0.6 + i * 0.9) < 46;   // (o anel de baixo inteiro)
        if (rnd() > (noTifoAntes ? 0.97 : lotacao)) continue;
        const w = -l.comp / 2 + 0.6 + i * 0.9 + (rnd() - 0.5) * 0.2;
        noMundo(l, f.u + (rnd() - 0.5) * 0.15, f.v, w, v);
        const visitante = l.nome === 'oeste' && Math.abs(w) < 16;
        const cor = new THREE.Color(visitante ? fora[Math.floor(rnd() * fora.length)]! : casa[Math.floor(rnd() * casa.length)]!).multiplyScalar(0.75 + rnd() * 0.3);
        const pele = new THREE.Color(PELES[Math.floor(rnd() * PELES.length)]!);
        const tifo: [number, number] | undefined = noTifoAntes ? [(w + 46) / 92, 1 - fi / 17] : undefined;
        lugares.push({ x: v.x, y: v.y, z: v.z, torce: visitante ? -1 : 1, cor, pele, fase: rnd(), escala: 0.88 + rnd() * 0.2, tifo });
      } });
    }
    // Os cantos curvos também enchem (da casa): cada fileira vira um arco em volta do canto, um lugar a cada 0,9 m.
    if (!SEM_CANTOS) for (const k of CANTOS) fileiras.forEach((f) => {
      const n = Math.floor(((Math.PI / 2) * f.u) / 0.9);
      for (let i = 0; i < n; i++) {
        if (rnd() > lotacao) continue;
        const phi = k.phi + ((i + 0.5 + (rnd() - 0.5) * 0.2) / n) * (Math.PI / 2), u = f.u + (rnd() - 0.5) * 0.15;
        const cor = new THREE.Color(casa[Math.floor(rnd() * casa.length)]!).multiplyScalar(0.75 + rnd() * 0.3);
        const pele = new THREE.Color(PELES[Math.floor(rnd() * PELES.length)]!);
        lugares.push({ x: k.x + u * Math.sin(phi), y: f.v, z: k.z + u * Math.cos(phi), torce: 1, cor, pele, fase: rnd(), escala: 0.88 + rnd() * 0.2 });
      }
    });
    // Bandeiras na frente do anel de baixo: 7 da casa espalhadas, 2 no gomo visitante.
    // O BANCO (reservas e comissão): reage com a torcida do time dele — levanta no perigo, pula no gol.
    for (const sx of [-1, 1] as const) for (let k = 0; k < 8; k++) {
      const mais = { x: sx * 9 - 2.9 + k * 0.83, y: 0.02, z: -(L / 2 + 2.75) };
      const modelo = lugares[0]!;
      lugares.push({ ...modelo, ...mais, fase: (k * 0.137 + (sx > 0 ? 0.4 : 0)) % 1, torce: sx < 0 ? 1 : -1, cor: new THREE.Color(sx < 0 ? home.camisa : away.camisa).multiplyScalar(0.85), pele: new THREE.Color(PELES[k % PELES.length]!) } as LugarDoTorcedor);
    }
    const bandeiras: LugarDaBandeira[] = [];
    const fil = fileiras[2]!;
    const poe = (l: Lado, w: number, torce: 1 | -1) => { noMundo(l, fil.u, fil.v + 2.4, w, v); bandeiras.push({ x: v.x, y: v.y, z: v.z, rot: l.rot - Math.PI / 2, torce }); };
    for (const w of [-36, -12, 12, 36]) poe(LADOS[1]!, w, 1);
    for (const w of [-28, 20]) poe(LADOS[0]!, w, 1);
    poe(LADOS[2]!, -6, 1);
    poe(LADOS[3]!, -8, -1); poe(LADOS[3]!, 6, -1);
    this.torcida = new Torcida3D(this.scene, lugares, bandeiras, { home, away });
    return lugares.length;
  }

  /** `vivo`: o quadro da partida (a torcida lê o humor dele). */
  atualizar(dt: number, vivo: QuadroDoPalco | null, tensao = 0): void {
    this.tempo += dt;
    const festa = vivo?.festa?.lado ?? null;
    this.torcida.atualizar(dt, vivo, tensao);
    this.entorno.atualizar(dt, festa);
    // a fita de LED: rola; no gol vira "GOOOL" piscando
    const texFita = festa !== null && Math.floor(this.tempo * 3) % 2 === 0 ? this.placasGol : this.fitaNormal;
    if (this.matFita.map !== texFita) { this.matFita.map = texFita; this.matFita.needsUpdate = true; }
    this.fitaNormal.offset.x = (this.fitaNormal.offset.x + dt * 0.03) % 1;
    // Placas: rolam devagar; no gol, "GOOOL" piscando e correndo rápido.
    const gol = festa !== null;
    const tex = gol && Math.floor(this.tempo * 3) % 2 === 0 ? this.placasGol : gol ? this.placasNormais : this.placasNormais;
    if (this.matPlacas.map !== tex) { this.matPlacas.map = tex; this.matPlacas.needsUpdate = true; }
    tex.offset.x = (tex.offset.x + dt * (gol ? 0.35 : 0.02 + 0.06 * (tensao / 100))) % 1;
  }
}
