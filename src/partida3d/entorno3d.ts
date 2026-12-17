/**
 * NOITE DE FINAL (Fase 1): o estádio visto DE FORA — pra câmera entrar de fora pra dentro.
 *
 *  - FACHADA OLEFOOT: uma pele de almofadas em losango em volta do estádio inteiro, acesa em dourado (luz acima de
 *    1,0 → o bloom faz brilhar), com uma onda de luz correndo em volta; no gol, pisca na cor de quem marcou.
 *    O nome OLEFOOT em letras de luz no alto das duas fachadas compridas.
 *  - CANTOS: os 4 vãos entre as arquibancadas fechados (bloco + cobertura) — de dentro e de cima o anel é inteiro.
 *  - CIDADE: chão escuro, postes de luz no estacionamento e ~220 prédios com janelas acesas (1 draw call).
 *  - TÚNEL: o túnel inflável dos times na arquibancada das câmeras, dourado e preto, com a boca escura.
 *
 * Tudo estático é fundido (poucas draw calls); só a fachada tem shader (tempo, pulso, cor).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const C = 105;
const L = 68;
const OURO = new THREE.Color('#d8b25a');

export interface MedidasDoAnel { fundo: number; topo: number; alturaTeto: number; frenteTeto: number; recuo: number; /** Os cantos são arquibancada curva (estadio3d.ts): sem o bloco de concreto. */ cantosCurvos?: boolean; cores: { home: { camisa: string; calcao: string }; away: { camisa: string; calcao: string } } }

export interface Entorno {
  /** Onde fica a boca do túnel (mundo): os times saem dali. */
  tunel: { x: number; z: number };
  atualizar(dt: number, festa: 'home' | 'away' | null): void;
  /** Liga a festa da fachada (a cerimônia acende mais forte). */
  realce: number;
  /** Onda 3: a boca do túnel acesa (0–1) — o contraluz da saída dos times. */
  tunelLuz: number;
}

let s0 = 777;
const rnd = () => { s0 = (s0 * 16807) % 2147483647; return s0 / 2147483647; };

function textura(w: number, h: number, pinta: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  pinta(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function montarEntorno(scene: THREE.Scene, m: MedidasDoAnel): Entorno {
  const F = m.fundo + 0.5;
  const X0 = C / 2 + m.recuo, Z0 = L / 2 + m.recuo;          // pé das arquibancadas
  const X1 = X0 + F, Z1 = Z0 + F;                              // fundo delas
  const H = m.alturaTeto + 0.6;

  // ── Cantos: bloco de concreto + laje (fecham o anel) ──
  const blocos: THREE.BufferGeometry[] = [], lajes: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    blocos.push(new THREE.BoxGeometry(F, m.topo, F).translate(sx * (X0 + F / 2), m.topo / 2, sz * (Z0 + F / 2)));
    lajes.push(new THREE.BoxGeometry(F - m.frenteTeto + 1, 0.6, F - m.frenteTeto + 1).translate(sx * (X0 + (F + m.frenteTeto) / 2), m.alturaTeto, sz * (Z0 + (F + m.frenteTeto) / 2)));
  }
  // (com os cantos curvos — estadio3d.ts — o bloco sai: as faces dele de frente pro campo tapavam a curva)
  if (!m.cantosCurvos) scene.add(new THREE.Mesh(mergeGeometries(blocos), new THREE.MeshLambertMaterial({ color: 0x2b313d })));
  scene.add(new THREE.Mesh(mergeGeometries(lajes), new THREE.MeshLambertMaterial({ color: 0x6b7484, emissive: 0x161b24 })));

  // ── Fachada: octógono (retângulo com os cantos chanfrados) 1,5 m pra fora do fundo ──
  const R = 1.5, ch = 10;
  const ax = X1 + R, az = Z1 + R;
  const contorno: [number, number][] = [
    [-ax + ch, -az], [ax - ch, -az], [ax, -az + ch], [ax, az - ch], [ax - ch, az], [-ax + ch, az], [-ax, az - ch], [-ax, -az + ch], [-ax + ch, -az],
  ];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let arco = 0;
  for (let i = 0; i < contorno.length - 1; i++) {
    const [xa, za] = contorno[i]!, [xb, zb] = contorno[i + 1]!;
    const comp = Math.hypot(xb - xa, zb - za), passos = Math.max(1, Math.round(comp / 6));
    for (let k = 0; k < passos; k++) {
      const t0 = k / passos, t1 = (k + 1) / passos;
      const p0 = [xa + (xb - xa) * t0, za + (zb - za) * t0], p1 = [xa + (xb - xa) * t1, za + (zb - za) * t1];
      const u0 = arco + comp * t0, u1 = arco + comp * t1;
      // a pele abre um pouco pra fora no alto (o "bojo" das fachadas de almofada)
      const b = pos.length / 3;
      const fora = (x: number, z: number, y: number) => { const n = Math.hypot(x, z); const e = 1 + (Math.sin((y / H) * Math.PI) * 2.2) / n; return [x * e, y, z * e]; };
      for (const y of [0, H * 0.5, H]) { pos.push(...fora(p0[0]!, p0[1]!, y)); uv.push(u0, y); }
      for (const y of [0, H * 0.5, H]) { pos.push(...fora(p1[0]!, p1[1]!, y)); uv.push(u1, y); }
      idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5);
    }
    arco += comp;
  }
  const gf = new THREE.BufferGeometry();
  gf.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  gf.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  gf.setIndex(idx);
  gf.computeVertexNormals();
  const uF = { uTempo: { value: 0 }, uCor: { value: OURO.clone() }, uPulso: { value: 0 }, uPerim: { value: arco }, uAltura: { value: H }, uRealce: { value: 0 } };
  const mf = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, uF]), fog: true, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
uniform float uTempo, uPulso, uPerim, uAltura, uRealce; uniform vec3 uCor; varying vec2 vUv;
#include <fog_pars_fragment>
float hh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  // losangos de 4,2 m × 3,2 m (as almofadas)
  vec2 p = vec2(vUv.x / 4.2, vUv.y / 3.2);
  vec2 r = vec2(p.x + p.y, p.x - p.y);
  vec2 cel = floor(r), f = fract(r) - 0.5;
  float almofada = 1.0 - smoothstep(0.3, 0.5, max(abs(f.x), abs(f.y)));   // a costura escura entre elas
  float bojo = 1.0 - dot(f, f) * 1.6;                                        // o centro inflado brilha mais
  // a onda de luz que corre em volta do estádio + cada almofada respirando no seu tempo
  float onda = 0.5 + 0.5 * sin((vUv.x / uPerim) * 6.2832 * 3.0 - uTempo * 1.4);
  float resp = 0.75 + 0.25 * sin(uTempo * 0.9 + hh(cel) * 6.28);
  float luz = almofada * bojo * resp * (0.55 + 0.6 * onda) * (1.0 + uRealce * 0.8);
  // faixa escura na base (a entrada) e no topo (a borda da cobertura)
  luz *= smoothstep(0.0, 4.0, vUv.y) * (1.0 - smoothstep(uAltura - 1.2, uAltura, vUv.y));
  vec3 cor = mix(uCor, vec3(1.0, 0.97, 0.9), 0.15 * bojo) * luz * 1.9 + vec3(0.02, 0.022, 0.03);
  // gol: a fachada pisca (pulso 0–1)
  cor *= 1.0 + uPulso * 1.2 * step(0.5, fract(uTempo * 3.0));
  gl_FragColor = vec4(cor, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
  Object.assign(mf.uniforms, uF);
  scene.add(new THREE.Mesh(gf, mf));

  // Nome em luz no alto das fachadas compridas (dos dois lados, por fora).
  const nome = textura(1024, 160, (g) => {
    g.clearRect(0, 0, 1024, 160);
    g.fillStyle = '#ffffff'; g.font = '900 132px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('OLEFOOT', 512, 86);
  });
  const mNome = new THREE.MeshBasicMaterial({ map: nome, transparent: true, color: new THREE.Color(2.6, 2.3, 1.6), depthWrite: false });
  for (const sz of [-1, 1]) {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(48, 7.5), mNome);
    pl.position.set(0, H + 4.2, sz * (az + 0.6));
    pl.rotation.y = sz > 0 ? 0 : Math.PI;
    scene.add(pl);
  }

  // ── Chão de fora, estacionamento com postes, e a cidade ──
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshLambertMaterial({ color: 0x15171c }));
  chao.rotation.x = -Math.PI / 2;
  chao.position.y = -0.06;
  scene.add(chao);
  const postes: number[] = [];
  for (let k = 0; k < 140; k++) {
    const a = rnd() * Math.PI * 2, r = 120 + rnd() * 150;
    postes.push(Math.cos(a) * r * 1.2, 9, Math.sin(a) * r);
  }
  const gp = new THREE.BufferGeometry();
  gp.setAttribute('position', new THREE.Float32BufferAttribute(postes, 3));
  const brilho = textura(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,240,210,1)'); gr.addColorStop(0.25, 'rgba(255,200,140,0.4)'); gr.addColorStop(1, 'rgba(255,200,140,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
  scene.add(new THREE.Points(gp, new THREE.PointsMaterial({ map: brilho, color: new THREE.Color(2, 1.7, 1.2), size: 5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  // poça de luz no chão debaixo de cada poste
  const pocas = new THREE.InstancedMesh(new THREE.CircleGeometry(9, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: brilho, color: 0x6a5238, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), postes.length / 3);
  const o = new THREE.Object3D();
  for (let k = 0; k < postes.length / 3; k++) { o.position.set(postes[k * 3]!, -0.03, postes[k * 3 + 2]!); o.updateMatrix(); pocas.setMatrixAt(k, o.matrix); }
  scene.add(pocas);

  const janelas = textura(64, 128, (g) => {
    g.fillStyle = '#0c0e13'; g.fillRect(0, 0, 64, 128);
    for (let y = 4; y < 128; y += 8) for (let x = 4; x < 64; x += 8) {
      const v = rnd();
      g.fillStyle = v < 0.45 ? (v < 0.15 ? '#ffd9a0' : '#f3e6c4') : v < 0.52 ? '#9ec4ff' : '#141821';
      g.fillRect(x, y, 4, 5);
    }
  });
  janelas.wrapS = janelas.wrapT = THREE.RepeatWrapping;
  const N = 220;
  const predios = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ map: janelas, color: new THREE.Color(1.25, 1.2, 1.15) }), N);
  for (let k = 0; k < N; k++) {
    const a = rnd() * Math.PI * 2, r = 270 + rnd() * 230;
    const w = 14 + rnd() * 24, h = 12 + Math.pow(rnd(), 2) * 70;
    o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    o.rotation.set(0, rnd() * Math.PI, 0);
    o.scale.set(w, h, 14 + rnd() * 20);
    o.updateMatrix();
    predios.setMatrixAt(k, o.matrix);
  }
  scene.add(predios);

  // ── Túnel inflável (lado das câmeras, no meio) ──
  const zBoca = -(L / 2 + m.recuo);             // a parede do pé da arquibancada sul
  const comp = 4.2, raio = 1.65;
  // (meio cilindro deitado ao longo de z, a metade de cima)
  const tubo = new THREE.CylinderGeometry(raio, raio, comp, 20, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(0, 0, zBoca + comp / 2);
  const listras = textura(512, 128, (g) => {
    for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#15161a' : '#d8b25a'; g.fillRect(k * 64, 0, 64, 128); }
    g.fillStyle = '#15161a'; g.fillRect(150, 34, 212, 60);
    g.fillStyle = '#d8b25a'; g.font = '900 44px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('OLEFOOT', 256, 66);
  });
  // (as listras viram anéis em volta do túnel e o nome corre no comprimento, por cima)
  listras.center.set(0.5, 0.5);
  listras.rotation = Math.PI / 2;
  const tunel = new THREE.Mesh(tubo, new THREE.MeshStandardMaterial({ map: listras, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x2a2210 }));
  scene.add(tunel);
  // boca escura na parede da arquibancada
  const boca = new THREE.Mesh(new THREE.PlaneGeometry(raio * 2 - 0.1, raio + 0.4), new THREE.MeshBasicMaterial({ color: 0x020203 }));
  boca.position.set(0, (raio + 0.4) / 2, zBoca + 0.03);
  scene.add(boca);
  // Onda 3 — O MOMENTO DE TV: a boca acende (luz quente lá dentro, em brilho aditivo) e uma luz na saída desenha o
  // contorno de quem sai (contraluz). Apagada fora da entrada dos times.
  const brilhoTex = textura(128, 128, (g) => {
    const r = g.createRadialGradient(64, 96, 4, 64, 80, 78);
    r.addColorStop(0, 'rgba(255,244,220,1)'); r.addColorStop(0.35, 'rgba(255,214,150,0.75)'); r.addColorStop(1, 'rgba(255,190,110,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const brilhoMat = new THREE.MeshBasicMaterial({ map: brilhoTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const brilhoBoca = new THREE.Mesh(new THREE.PlaneGeometry(raio * 2.6, raio * 1.9), brilhoMat);
  brilhoBoca.position.set(0, raio * 0.85, zBoca + 0.06);
  scene.add(brilhoBoca);
  const luzTunel = new THREE.PointLight(0xffe2b8, 0, 16, 1.6);
  luzTunel.position.set(0, 1.7, zBoca + 0.9);
  scene.add(luzTunel);
  let luzAgora = 0;

  let tempo = 0, pulso = 0;
  const entorno: Entorno = {
    tunel: { x: 0, z: zBoca },
    realce: 0,
    tunelLuz: 0,
    atualizar(dt, festa) {
      tempo += dt;
      luzAgora += (entorno.tunelLuz - luzAgora) * Math.min(1, dt * 2);
      brilhoMat.opacity = luzAgora * (0.92 + 0.08 * Math.sin(tempo * 7.3));
      luzTunel.intensity = luzAgora * 60;
      // PERFORMANCE (14/12): a luz fica SEMPRE na cena (apagada = intensidade 0). Ligar e desligar o `visible` mudava a
      // contagem de luzes e o three.js recompilava o shader de TODO material iluminado (corpos, cabelo, estádio) — trava.
      brilhoBoca.visible = luzAgora > 0.01;
      uF.uTempo.value = tempo;
      pulso += ((festa ? 1 : 0) - pulso) * Math.min(1, dt * 2.5);
      uF.uPulso.value = pulso;
      uF.uRealce.value += (entorno.realce - uF.uRealce.value) * Math.min(1, dt * 1.5);
      const alvo = festa ? new THREE.Color(festa === 'home' ? m.cores.home.camisa : m.cores.away.camisa) : OURO;
      uF.uCor.value.lerp(alvo, Math.min(1, dt * 3));
    },
  };
  return entorno;
}
