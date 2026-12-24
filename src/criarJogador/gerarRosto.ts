// @ts-nocheck — transcrição fiel do scripts/digitalizar/e5.js (o gerador dos Genesis), sem tipos de propósito:
// mexer no algoritmo pra agradar o TypeScript mudaria o rosto. A API tipada fica em gerador.ts.
/**
 * CREATE YOUR PLAYER — o rosto do jogador sai das fotos DELE, NO APARELHO DELE (nenhuma foto sai do celular).
 * O mesmo caminho dos 39 Genesis no ar: os 468 pontos do MediaPipe deformam a cabeça do JOHN (alinhamento + RBF),
 * a pele é a do JOHN no tom medido na foto com os traços da foto por cima, o cabelo é um corte da biblioteca
 * (as receitas dos Genesis, em estilos.ts) gerado sobre a cabeça nova. Diferenças do e5:
 *  - textura de 1024 (a partida usa a de 1024; no celular a de 2048 pesava 50 MB de memória);
 *  - sem receita escrita à mão: o corte, a barba e a cor do cabelo vêm de estilos.ts (escolha da pessoa);
 *  - sem tatuagem, mecha, 2ª foto e pontos 3D (a3d) — só existiam pra jogadores específicos.
 */
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), srgb = (c) => { c = Math.max(0, Math.min(1, c)); return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; }, LUM = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const dados = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
const am = (I, x, y) => { x = Math.max(0, Math.min(I.width - 1.001, x)); y = Math.max(0, Math.min(I.height - 1.001, y)); const X = x | 0, Y = y | 0, fx = x - X, fy = y - Y, o = []; for (let k = 0; k < 3; k++) { const g = (a, b) => I.data[((Y + b) * I.width + X + a) * 4 + k] / 255; o.push(lin((g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy)); } return o; };
const solve = (A, b) => { const k = A.length, q = b[0].length; for (let c = 0; c < k; c++) { let p = c; for (let i = c + 1; i < k; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i; [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]]; const d = A[c][c]; for (let i = c + 1; i < k; i++) { const f = A[i][c] / d; if (!f) continue; for (let j = c; j < k; j++) A[i][j] -= f * A[c][j]; for (let j = 0; j < q; j++) b[i][j] -= f * b[c][j]; } }
  const x = []; for (let i = k - 1; i >= 0; i--) { x[i] = []; for (let j = 0; j < q; j++) { let v = b[i][j]; for (let l = i + 1; l < k; l++) v -= A[i][l] * x[l][j]; x[i][j] = v / A[i][i]; } } return x; };
// interpolador: núcleo r (3D) ou r²ln r (2D), com parte afim opcional
function rbf(C, D, reg, afim) { const k = C.length, d = C[0].length, a = afim ? d + 1 : 0, ph = (p, q) => { let s = 0; for (let i = 0; i < d; i++) s += (p[i] - q[i]) ** 2; return d == 2 ? (s > 1e-14 ? s * Math.log(s) : 0) : Math.sqrt(s); };
  const A = Array.from({ length: k + a }, (_, i) => { const l = new Float64Array(k + a); if (i < k) { for (let j = 0; j < k; j++) l[j] = ph(C[i], C[j]); l[i] += d == 2 ? reg : -reg; if (a) { l[k] = 1; for (let e = 0; e < d; e++) l[k + 1 + e] = C[i][e]; } } else for (let j = 0; j < k; j++) l[j] = i == k ? 1 : C[j][i - k - 1]; return l; });
  const b = Array.from({ length: k + a }, (_, i) => (i < k ? [...D[i]] : new Array(D[0].length).fill(0))), x = solve(A, b);
  return (p) => { const o = new Array(D[0].length).fill(0); for (let i = 0; i < k; i++) { const f = ph(p, C[i]); for (let j = 0; j < o.length; j++) o[j] += f * x[i][j]; } if (a) for (let j = 0; j < o.length; j++) { o[j] += x[k][j]; for (let e = 0; e < d; e++) o[j] += p[e] * x[k + 1 + e][j]; } return o; }; }
// alinhamento rígido+escala (Horn por iteração de quatérnio)
function alinhar(A, B2) { const k = A.length, ca = [0, 0, 0], cb = [0, 0, 0]; for (let i = 0; i < k; i++) for (let j = 0; j < 3; j++) { ca[j] += A[i][j] / k; cb[j] += B2[i][j] / k; }
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let va = 0, vb = 0; for (let i = 0; i < k; i++) for (let a = 0; a < 3; a++) { va += (A[i][a] - ca[a]) ** 2; vb += (B2[i][a] - cb[a]) ** 2; for (let b = 0; b < 3; b++) S[a][b] += (A[i][a] - ca[a]) * (B2[i][b] - cb[b]); }
  const K = [[S[0][0] + S[1][1] + S[2][2], S[1][2] - S[2][1], S[2][0] - S[0][2], S[0][1] - S[1][0]], [0, S[0][0] - S[1][1] - S[2][2], S[0][1] + S[1][0], S[2][0] + S[0][2]], [0, 0, -S[0][0] + S[1][1] - S[2][2], S[1][2] + S[2][1]], [0, 0, 0, -S[0][0] - S[1][1] + S[2][2]]]; for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) K[i][j] = K[j][i];
  const sh = Math.sqrt(va * vb) * 2; let q = [1, 0, 0, 0]; for (let t = 0; t < 3000; t++) { const w = q.map((_, i) => K[i].reduce((a, x, j) => a + x * q[j], 0) + sh * q[i]), l = Math.hypot(...w); q = w.map((x) => x / l); }
  const Q = new T.Quaternion(q[1], q[2], q[3], q[0]), e = Math.sqrt(vb / va); return { f: (p) => { const v = new T.Vector3(p[0] - ca[0], p[1] - ca[1], p[2] - ca[2]).applyQuaternion(Q).multiplyScalar(e); return [v.x + cb[0], v.y + cb[1], v.z + cb[2]]; }, Q }; }
const ruido = (x, y, z) => { const h = (a, b, c) => { let n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); }, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z); let s = 0; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) s += h(X + i, Y + j, Z + k) * (i ? u : 1 - u) * (j ? v : 1 - v) * (k ? w : 1 - w); return s; };
const espera = () => new Promise((r) => setTimeout(r, 0));
const imagemDe = async (u) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.src = u; await i.decode(); return i; };

/** A cabeça do JOHN no espaço das receitas (base.js `cabeca`): topo 1,791 m, nariz em z 0,118, meia largura 0,091. */
async function cabecaDoJohn(pasta) {
  const g = await new GLTFLoader().loadAsync(`${pasta}jogador01.glb`); let m;
  g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isMesh && o.material.name.startsWith('comprado_cabeca')) m = o; });
  if (!m) throw new Error('cabeça do JOHN não veio');
  const P = m.geometry.attributes.position, n = P.count; let topo = -9, larg = 0, nz = -9; for (let i = 0; i < n; i++) { topo = Math.max(topo, P.getY(i)); larg = Math.max(larg, Math.abs(P.getX(i))); } for (let i = 0; i < n; i++) if (Math.abs(P.getX(i)) < 0.02 && P.getY(i) < topo - 0.07 && P.getY(i) > topo - 0.2) nz = Math.max(nz, P.getZ(i));
  const e = 0.091 / larg, ez = e * 1.07, dy = 1.791 - topo * e, dz = 0.118 - nz * ez, q = new Float32Array(n * 3); for (let i = 0; i < n; i++) q.set([P.getX(i) * e, P.getY(i) * e + dy, P.getZ(i) * ez + dz], i * 3); m.geometry.setAttribute('position', new T.BufferAttribute(q, 3)); m.geometry.morphAttributes = {};
  return { m, volta: (a, passo = 3) => { const o = Array.from(a); for (let i = 0; i < o.length; i += passo) { o[i] /= e; o[i + 1] = (o[i + 1] - dy) / e; o[i + 2] = (o[i + 2] - dz) / ez; } return o; }, voltaN: (a) => { const o = Array.from(a); for (let i = 0; i < o.length; i += 3) { o[i + 2] *= 1.07; const l = Math.hypot(o[i], o[i + 1], o[i + 2]) || 1; for (let k = 0; k < 3; k++) o[i + k] /= l; } return o; } };
}

/**
 * Tudo que não depende da pessoa (render da base, pontos da base, mapa texel → posição, grade da pele do John).
 * ~2–6 s; uma vez por sessão. `det` = FaceLandmarker em modo IMAGE.
 */
export async function prepararBase(det, pasta, L = 1024, progresso = () => {}) {
  const { m, volta, voltaN } = await cabecaDoJohn(pasta), geo = m.geometry, P = geo.attributes.position, UV = geo.attributes.uv, N = geo.attributes.normal, n = P.count, IX = geo.index.array;
  const V = []; for (let i = 0; i < n; i++) V.push(new T.Vector3().fromBufferAttribute(P, i));
  const topo = Math.max(...V.map((v) => v.y));
  const nar = V.filter((v) => Math.abs(v.x) < 0.02 && v.y > topo - 0.2 && v.y < topo - 0.07).reduce((a, b) => (b.z > a.z ? b : a));
  const g0 = new T.BufferGeometry(); g0.setAttribute('position', P.clone()); g0.setAttribute('uv', UV); g0.setAttribute('normal', N); g0.setIndex(geo.index);
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(1024, 1024);
  const s = new T.Scene(); s.background = new T.Color('#777');
  const lisa = await new T.TextureLoader().loadAsync(`${pasta}cabeca_lisa.jpg`); lisa.flipY = false; lisa.colorSpace = 'srgb';
  const mesh = new T.Mesh(g0, new T.MeshBasicMaterial({ map: m.material.map })); s.add(mesh);
  const H = 0.44, cy = topo - 0.15, cam = new T.OrthographicCamera(-H / 2, H / 2, H / 2, -H / 2, 0.01, 10); cam.position.set(0, cy, 3); cam.lookAt(0, cy, 0); r.render(s, cam);
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; cv.getContext('2d').drawImage(r.domElement, 0, 0);
  r.dispose(); r.forceContextLoss();
  const rb = det.detect(cv); if (!rb.faceLandmarks[0]) throw new Error('base sem rosto');
  progresso(0.3);
  // marcos da base em metros (x,y exatos; z do modelo)
  const B = rb.faceLandmarks[0].slice(0, 468).map((p) => [(p.x - 0.5) * H, cy + (0.5 - p.y) * H, -p.z * H]);
  const IL = dados(lisa.image), IO = dados(m.material.map.image), kIL = IL.width / L, kIO = IO.width / L;
  // mapa texel → posição na base (rasteriza os triângulos na UV)
  const mp = new Float32Array(L * L * 3), mn = new Float32Array(L * L), ok = new Uint8Array(L * L);
  for (let t = 0; t < IX.length; t += 3) { const [a, b, c] = [IX[t], IX[t + 1], IX[t + 2]], u = [a, b, c].map((i) => [UV.getX(i) * L, UV.getY(i) * L]); const x0 = Math.max(0, Math.floor(Math.min(...u.map((q) => q[0]))) - 2), x1 = Math.min(L - 1, Math.ceil(Math.max(...u.map((q) => q[0]))) + 2), y0 = Math.max(0, Math.floor(Math.min(...u.map((q) => q[1]))) - 2), y1 = Math.min(L - 1, Math.ceil(Math.max(...u.map((q) => q[1]))) + 2);
    const D = (u[1][1] - u[2][1]) * (u[0][0] - u[2][0]) + (u[2][0] - u[1][0]) * (u[0][1] - u[2][1]); if (!D) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const w0 = ((u[1][1] - u[2][1]) * (x + 0.5 - u[2][0]) + (u[2][0] - u[1][0]) * (y + 0.5 - u[2][1])) / D, w1 = ((u[2][1] - u[0][1]) * (x + 0.5 - u[2][0]) + (u[0][0] - u[2][0]) * (y + 0.5 - u[2][1])) / D, w2 = 1 - w0 - w1; const dentro = w0 >= 0 && w1 >= 0 && w2 >= 0; if (!dentro && (Math.min(w0, w1, w2) < -0.25 || ok[y * L + x])) continue; const i = y * L + x; ok[i] = dentro ? 2 : 1;
      for (const [k, w] of [[0, w0], [1, w1], [2, w2]]) { const v = V[[a, b, c][k]], I = [a, b, c][k]; if (!k) { mp[i * 3] = mp[i * 3 + 1] = mp[i * 3 + 2] = mn[i] = 0; } mp[i * 3] += v.x * w; mp[i * 3 + 1] += v.y * w; mp[i * 3 + 2] += v.z * w; mn[i] += N.getZ(I) * w; } } }
  await espera(); progresso(0.6);
  const G = 420, GX = 0.11, GY0 = topo - 0.27, GY1 = topo + 0.01;
  // grade frontal da cabeça do John (textura lisa, sem barba): cada texel cai numa célula da grade (o mais à frente vence)
  const GJ = new Float32Array(G * G * 3), GOK = new Uint8Array(G * G);
  { const z = new Float32Array(G * G).fill(-9); for (let i = 0; i < L * L; i++) { if (ok[i] != 2 || mn[i] < 0.02) continue; const a = Math.round((mp[i * 3] + GX) / (2 * GX) * (G - 1)), b = Math.round((mp[i * 3 + 1] - GY0) / (GY1 - GY0) * (G - 1)); if (a < 0 || b < 0 || a >= G || b >= G) continue; const k = b * G + a; if (mp[i * 3 + 2] > z[k] + 0.004) { z[k] = mp[i * 3 + 2]; const c = am(IL, (i % L) * kIL, (i / L | 0) * kIL); GJ.set(c, k * 3); GOK[k] = 1; } }
    for (let p = 0; p < 4; p++) for (let k = G; k < G * G - G; k++) if (!GOK[k]) for (const d of [1, -1, G, -G]) if (GOK[k + d]) { GJ.copyWithin(k * 3, (k + d) * 3, (k + d) * 3 + 3); GOK[k] = 1; break; } }
  const chv = V.map((v) => v.toArray().map((x) => Math.round(x * 2e4)).join());
  const viz = {}; for (let t = 0; t < IX.length; t += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a != b) (viz[chv[IX[t + a]]] ??= new Set()).add(chv[IX[t + b]]);
  const LIL = new Float32Array(IL.width * IL.height); for (let i = 0; i < LIL.length; i++) LIL[i] = LUM([0, 1, 2].map((k) => lin(IL.data[i * 4 + k] / 255)));
  progresso(1);
  return { L, V, n, IX, UV, N, topo, nar, g0, B, IL, IO, kIL, kIO, mp, mn, ok, G, GX, GY0, GY1, GJ, chv, viz, LIL, volta, voltaN };
}

/**
 * O rosto de UMA pessoa. `foto`: a de frente (canvas/imagem). `cf`: a receita do estilo (estilos.ts). `cp`: cor do
 * cabelo/barba (linear). `semente`: o sorteio das mechas. Devolve no espaço do corpo, como os arquivos dos Genesis.
 */
export async function gerarRostoDaFoto(det, base, foto, cf, cp, semente, progresso = () => {}) {
  const { L, V, n, IX, UV, N, topo, nar, g0, B, IL, IO, kIL, kIO, mp, mn, ok, G, GX, GY0, GY1, GJ, chv, viz, LIL, volta, voltaN } = base;
  const gx = (i) => -GX + 2 * GX * i / (G - 1), gy = (j) => GY0 + (GY1 - GY0) * j / (G - 1);
  const ray = new T.Raycaster();
  function borra(v, w, sig) { const R = Math.ceil(sig * 2.5), K = []; for (let i = -R; i <= R; i++) K.push(Math.exp(-i * i / (2 * sig * sig))); const t = new Float32Array(G * G), tw = new Float32Array(G * G), o = new Float32Array(G * G);
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { let a = 0, b = 0; for (let i = -R; i <= R; i++) { const X = x + i; if (X < 0 || X >= G) continue; const q = y * G + X, k = K[i + R] * w[q]; a += k * v[q]; b += k; } t[y * G + x] = a; tw[y * G + x] = b; }
    for (let x = 0; x < G; x++) for (let y = 0; y < G; y++) { let a = 0, b = 0; for (let i = -R; i <= R; i++) { const Y = y + i; if (Y < 0 || Y >= G) continue; a += K[i + R] * t[Y * G + x]; b += K[i + R] * tw[Y * G + x]; } o[y * G + x] = b > 1e-6 ? a / b : 0; } return o; }
  const am2 = (A, x, y) => { const fx = Math.max(0, Math.min(G - 1.01, (x + GX) / (2 * GX) * (G - 1))), fy = Math.max(0, Math.min(G - 1.01, (y - GY0) / (GY1 - GY0) * (G - 1))), X = fx | 0, Y = fy | 0, u = fx - X, v = fy - Y, q = Y * G + X; return [0, 1, 2].map((k) => (A[q * 3 + k] * (1 - u) + A[q * 3 + 3 + k] * u) * (1 - v) + (A[(q + G) * 3 + k] * (1 - u) + A[(q + G) * 3 + 3 + k] * u) * v); };
  const normais = (pos) => { const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), nm = {}; for (let t = 0; t < IX.length; t += 3) { const I = [IX[t], IX[t + 1], IX[t + 2]]; a.fromArray(pos, I[0] * 3); b.fromArray(pos, I[1] * 3); c.fromArray(pos, I[2] * 3); b.sub(a); c.sub(a); b.cross(c); for (const i of I) (nm[chv[i]] ??= new T.Vector3()).add(b); } const o = new Float32Array(pos.length); chv.forEach((k, i) => { const q = (nm[k] ?? new T.Vector3(0, 1, 0)).clone().normalize(); o.set([q.x, q.y, q.z], i * 3); }); return o; };
  const nB = normais(Float32Array.from(V.flatMap((v) => v.toArray())));
  const suav = (val, n2) => { let nv = {}; chv.forEach((k, i) => (nv[k] = Math.max(nv[k] ?? 0, val[i]))); for (let q = 0; q < n2; q++) { const w = {}; for (const k in nv) { let s = 0, c = 0; for (const j of viz[k] ?? []) { s += nv[j]; c++; } w[k] = c ? (nv[k] + s / c) / 2 : nv[k]; } nv = w; } return chv.map((k) => nv[k]); };
  const ILw = IL.width, minL = (i) => { const x = Math.floor((i % L) * kIL), y = Math.floor((i / L | 0) * kIL); let v = 1; for (const R of [0, 5, 10, 15]) for (let a = 0; a < 8; a++) { const X = Math.round(x + R * Math.cos(a * 0.785)), Y = Math.round(y + R * Math.sin(a * 0.785)); if (X >= 0 && Y >= 0 && X < ILw && Y < IL.height) { const l = LIL[Y * ILw + X]; if (l > 0.0005) v = Math.min(v, l); } } return v; };
  const OV = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

  const F = dados(foto), W = foto.width, Hh = foto.height, c = document.createElement('canvas'); c.width = W; c.height = Hh; c.getContext('2d').drawImage(foto, 0, 0);
  const achado = det.detect(c).faceLandmarks[0]; if (!achado) throw new Error('sem rosto na foto de frente');
  const lm = achado.slice(0, 468), px = lm.map((p) => [p.x * W, p.y * Hh]);
  const AJ = globalThis.__geradorAjuste ?? {}; // só o laboratório (/dev/semelhanca) mexe aqui
  // PERSPECTIVA (24/12): a câmera da frente do celular fica a ~40 cm do rosto — o que está mais atrás (bochecha,
  // mandíbula) sai menor e o nariz maior. Desfaz pela profundidade de cada ponto (o z do MediaPipe, na escala do x):
  // escala = (f + δ)/f, com f = distância focal em pixels (campo de visão horizontal `fov`) e δ = quanto o ponto está
  // atrás dos olhos. Só a FORMA usa a correção; a textura continua lida na foto como ela é (px).
  const fov = AJ.fov ?? cf.fov ?? 0, fpx = fov > 0 ? (W / 2) / Math.tan((fov * Math.PI) / 360) : 0, zOlho = (lm[33].z + lm[263].z) / 2;
  const pxG = lm.map((p) => { if (!fpx) return [p.x * W, p.y * Hh]; const e = (fpx + (p.z - zOlho) * W) / fpx; return [W / 2 + (p.x * W - W / 2) * e, Hh / 2 + (p.y * Hh - Hh / 2) * e]; });
  const qq = lm.map((p, i) => [pxG[i][0], -pxG[i][1], -p.z * W]); const al = alinhar(qq, B), A = qq.map((p) => al.f(p));
  const larg0 = (A[454][0] - A[234][0]) / (B[454][0] - B[234][0]);
  // a cabeça mantém o tamanho da do John: a escala não vem da foto
  const NL = AJ.normLarg ?? cf.normLarg ?? 0.75, ZK = AJ.zK ?? cf.zK ?? 0.4, FD = AJ.forca ?? 1;
  const S = (1 / larg0 - 1) * NL + 1; for (const a of A) { a[0] *= S * (cf.largK ?? 1); a[1] = B[6][1] + (a[1] - B[6][1]) * (1 + (S - 1) * 0.6); }
  const larg = larg0 * S, C = [], Dd = []; for (let i = 0; i < 468; i++) { const j = B[i], q = j[1] < B[1][1] ? 0.8 : 1; C.push([j[0], j[1], nar.z + (j[2] - B[1][2])]); Dd.push([(A[i][0] - j[0]) * FD, (A[i][1] - j[1]) * q * FD, (A[i][2] - j[2]) * ZK]); }
  const QX = AJ.queixo ?? cf.queixo ?? 0; // desce as âncoras do pescoço (o queixo da pessoa pode ser mais comprido que o do John)
  for (let i = 0; i < n; i += 3) { const v = V[i]; if (v.y < topo - 0.28 - QX) { C.push(v.toArray()); Dd.push([0, 0, 0]); } else if (v.z < nar.z - 0.14 && v.y > topo - 0.2) { C.push(v.toArray()); Dd.push([v.x * (larg - 1), 0, 0]); } }
  const f = rbf(C, Dd, 0.006, false), nova = new Float32Array(n * 3);
  V.forEach((v, i) => { const d = f(v.toArray()), k = sm(topo - 0.33 - QX, topo - 0.25 - QX, v.y); for (let j = 0; j < 3; j++) nova[i * 3 + j] = v.getComponent(j) + d[j] * k; });
  if (cf.careca) { let px0 = {}; chv.forEach((k, i) => (px0[k] ??= [nova[i * 3], nova[i * 3 + 1], nova[i * 3 + 2]])); const pe = {}; chv.forEach((k, i) => { const v = V[i], u = (v.y - B[168][1]) / (B[168][1] - B[152][1]); pe[k] = sm(0.17, 0.36, u) * (Math.abs(v.x) > 0.066 && u < 0.3 ? 0 : 1); });
    for (let q = 0; q < 26; q++) { const nx = {}; for (const k in px0) { const w = pe[k], vi = viz[k]; if (!w || !vi) { nx[k] = px0[k]; continue; } const m2 = [0, 0, 0]; let cc = 0; for (const j of vi) { for (let e = 0; e < 3; e++) m2[e] += px0[j][e]; cc++; } nx[k] = px0[k].map((x, e) => x + (m2[e] / cc - x) * w * (q % 2 ? -0.53 : 0.5)); } px0 = nx; }
    chv.forEach((k, i) => nova.set(px0[k], i * 3)); }
  await espera(); progresso(0.25);
  const tps = rbf(B.map((p) => [p[0], p[1]]), px, 1e-6, true);
  const med = (ids) => { const l = ids.map((i) => am(F, ...px[i])).sort((a, b) => LUM(a) - LUM(b)); return l[l.length >> 1]; };
  const pele = med([50, 280, 101, 330, 36, 266, 205, 425, 207, 427, 187, 411, 151, 9, 108, 337]), lp = LUM(pele), corr = [1, 1, 1];
  const pelJ = (() => { const l = [50, 280, 101, 330, 36, 266, 205, 425, 207, 427, 187, 411, 151, 9].map((i) => am2(GJ, B[i][0], B[i][1])).sort((a, b) => LUM(a) - LUM(b)); return l[l.length >> 1]; })(), lj = LUM(pelJ);
  // a pele do John é a pele: só muda o tom. Cromaticidade da foto a 70% (a luz amarela da foto não é pele)
  const kr = [0, 1, 2].map((k) => (pele[k] / lp) / (pelJ[k] / lj)), lumT = lp / lj * (lp > 0.12 ? 1.12 : 1.18) * (cf.lum ?? 1), tom = kr.map((x) => (1 + (x - 1) * (cf.tomK ?? 0.7)) * lumT);
  const GF = new Float32Array(G * G * 3), lF = new Float32Array(G * G), lJ = new Float32Array(G * G), wF = new Float32Array(G * G), wJ = new Float32Array(G * G), um = new Float32Array(G * G).fill(1);
  const oval = OV.map((i) => [B[i][0], B[i][1]]), dist = (x, y) => { let d = 1e9, din = false; for (let i = 0, j = oval.length - 1; i < oval.length; j = i++) { const [x1, y1] = oval[i], [x2, y2] = oval[j]; if ((y1 > y) != (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) din = !din; const t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2))); d = Math.min(d, Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1))); } return din ? d : -d; };
  const ye = B[168][1], GD = new Float32Array(G * G);
  for (let b = 0; b < G; b++) { for (let a = 0; a < G; a++) { const q = b * G + a, x = gx(a), y = gy(b), p = am(F, ...tps([x, y])).map((v, k) => v * corr[k]); GF.set(p, q * 3); lF[q] = LUM(p); const j = [0, 1, 2].map((k) => GJ[q * 3 + k] * tom[k]); lJ[q] = LUM(j); GD[q] = dist(x, y > ye ? ye + (y - ye) * 0.72 : y); const d0 = dist(x, y); wF[q] = d0 > 0.002 && lF[q] > lp * 0.38 ? 1 : 1e-4; wJ[q] = d0 > 0.002 && lJ[q] > LUM(tom.map((t, k) => t * pelJ[k])) * 0.45 ? 1 : 1e-4; } if (b % 60 == 59) { await espera(); progresso(0.25 + 0.2 * b / G); } }
  const px1 = (G - 1) / (2 * GX) / 1000, bF = borra(lF, wF, 13 * px1), bJ = borra(lJ, wJ, 13 * px1), bC = cf.corK ? [0, 1, 2].map((k) => borra(Float32Array.from({ length: G * G }, (_, q) => GF[q * 3 + k] / Math.max(0.004, lF[q])), wF, 11 * px1)) : null, fF = borra(lF, um, 0.9 * px1), lj0 = Float32Array.from({ length: G * G }, (_, q) => LUM([GJ[q * 3], GJ[q * 3 + 1], GJ[q * 3 + 2]])), pJ = borra(lj0, um, 1.1 * px1);
  await espera(); progresso(0.5);
  // rosto = traços da foto sob a luz suave do John + nitidez + poro do John
  // BARBA DA FOTO (24/12): abaixo do nariz (e na bochecha até a linha da barba), fora da boca, o que é bem mais escuro
  // que a pele da pessoa é pelo. Antes virava mancha: a "correção de luz" (pele borrada do John ÷ foto borrada) via o
  // escuro da barba como sombra e clareava pela metade. Agora: SEM barba escolhida → ali fica a pele do John no tom da
  // pessoa (barbeado); COM barba → a barba da foto fica como é, escura em relação à pele dela (luz medida na pele, não
  // na barba borrada).
  const yN = B[2][1], mbx = (B[61][0] + B[291][0]) / 2, mby = (B[0][1] + B[17][1]) / 2, mrx = Math.abs(B[291][0] - B[61][0]) * 0.54, mry = Math.abs(B[0][1] - B[17][1]) * 0.56; // só os lábios (maior pegava o bigode)
  // lábios pelo contorno de verdade (a elipse pegava o bigode e deixava ele cinza)
  const LAB = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146].map((i) => [B[i][0], B[i][1]]);
  const labio = (x, y) => { let d = 1e9, din = false; for (let i = 0, j = LAB.length - 1; i < LAB.length; j = i++) { const [x1, y1] = LAB[i], [x2, y2] = LAB[j]; if ((y1 > y) != (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) din = !din; const t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2))); d = Math.min(d, Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1))); } return din ? 1 : 1 - sm(0, 0.0015, d); };
  const SB = new Float32Array(G * G), SBK = AJ.semBarba ?? cf.semBarba ?? 1;
  if (SBK > 0) for (let b = 0; b < G; b++) for (let a = 0; a < G; a++) { const q = b * G + a, x = gx(a), y = gy(b); const top = yN + 0.026 * sm(0.016, 0.04, Math.abs(x)), zona = 1 - sm(top - 0.01, top, y); if (zona <= 0) continue;
    const boca = labio(x, y), esc = 1 - sm(lp * 0.6, lp * 0.88, bF[q] * 0.5 + lF[q] * 0.5); SB[q] = Math.min(1, zona * (1 - boca) * esc * 1.4 * SBK); }
  // BARBA LIMPA (24/12, "o rosto ficou destruído"): copiar a barba pixel a pixel trazia as falhas, a lama da bochecha e
  // o cinza do bigode. Da foto sai só o MAPA da barba (onde e quanto é mais escuro que a pele, suavizado); a barba é
  // pintada na cor do cabelo, com fio, sobre a pele lisa do John no tom da pessoa.
  const ZB = new Float32Array(G * G), DB0 = new Float32Array(G * G), RB0 = new Float32Array(G * G);
  if (cf.barba > 0) { for (let b = 0; b < G; b++) for (let a = 0; a < G; a++) { const q = b * G + a, x = gx(a), y = gy(b); const top = yN + 0.03 * sm(0.02, 0.04, Math.abs(x)) + 0.02 * sm(0.045, 0.066, Math.abs(x)), zona = 1 - sm(top - 0.012, top, y); if (zona <= 0) continue;
      ZB[q] = zona * (1 - labio(x, y)); DB0[q] = 1 - sm(lp * 0.38, lp * 0.72, lF[q]); RB0[q] = Math.max(0.12, Math.min(1, lF[q] / lp)); }
  }
  const DB = cf.barba > 0 ? borra(DB0, um, 3 * px1) : DB0, RB = cf.barba > 0 ? borra(RB0, um, 4 * px1) : RB0, cpL = Math.max(1e-4, LUM(cp)), cpn = [0, 1, 2].map((k) => (cp[k] / cpL) * [1.3, 1, 0.72][k]), // um pouco mais quente: sob a luz neutra do jogo a barba lia oliva
    BK = AJ.barbaPintada ?? 0;
  const GR = new Float32Array(G * G * 3); for (let q = 0; q < G * G; q++) { const r = Math.max(0.55, Math.min(1.9, (bJ[q] / Math.max(0.004, bF[q])))); const rb = Math.max(0.55, Math.min(1.9, bJ[q] / Math.max(0.004, lp))), k = (cf.barba > 0 && SB[q] > 0 ? r * (1 - SB[q]) + rb * SB[q] : r) ** 0.85, nit = Math.max(0.75, Math.min(1.3, (lF[q] + 0.004) / (fF[q] + 0.004))) ** 0.9, por = Math.max(0.8, Math.min(1.2, (lj0[q] + 0.01) / (pJ[q] + 0.01))) ** 0.55;
    const l0 = lF[q], l = l0;
    for (let e = 0; e < 3; e++) { const cr = GF[q * 3 + e] / Math.max(0.002, l0), ct = (pele[e] / lp), alvo = tom[e] * pelJ[e] / LUM(tom.map((t, z) => t * pelJ[z])); const cor0 = cr * (alvo / (bC && bC[e][q] > 0.02 ? bC[e][q] * 0.8 + ct * 0.2 : ct)) ** (cf.corK ?? 0.8); GR[q * 3 + e] = l * cor0 * k * nit * (wF[q] > 0.5 ? por : 1); }
    if (ZB[q] > 0) { const a = q % G, b = q / G | 0, x = gx(a), y = gy(b), n1 = ruido(x * 2600, y * 900, 3.1), n2 = ruido(x * 1300, y * 1300, 5.7), rala = cf.barba < 0.5, d0 = sm(0.3, 0.7, DB[q]), d = rala ? 0.5 * sm(0.3, 0.75, 0.6 * n2 + 0.4 * n1) * (0.6 + 0.4 * ZB[q]) : d0 * sm(0, 0.3, d0 * 1.4 - 0.4 * n2 + 0.15), fio = 0.5 + 1.0 * n1 * (0.5 + 0.5 * ruido(x * 700, y * 700, 8)), sj = [0, 1, 2].map((e) => GJ[q * 3 + e] * tom[e]), ls = LUM(sj), lb = ls * (rala ? 0.3 : Math.max(0.09, Math.min(0.42, RB[q] * 0.6))) * fio, foto = BK || rala ? 0 : 1, lg = LUM([GR[q * 3], GR[q * 3 + 1], GR[q * 3 + 2]]) * (0.85 + 0.3 * n1);
      // rala: fio curto por igual (o mapa da foto pegava a sombra do bigode e do lábio)
      // o claro/escuro da barba vem da foto; a cor, da cor do cabelo (a cor crua da foto na sombra do nariz dava cinza-azulado)
      for (let e = 0; e < 3; e++) { const pint = cpn[e] * lb, limpo = sj[e] * (1 - d) + (cpn[e] * Math.min(lg * 0.8, ls * 0.4) * foto + pint * (1 - foto)) * d; GR[q * 3 + e] = GR[q * 3 + e] * (1 - ZB[q]) + limpo * ZB[q]; } }
    if (SB[q] > 0 && !(cf.barba > 0)) for (let e = 0; e < 3; e++) GR[q * 3 + e] = GR[q * 3 + e] * (1 - SB[q]) + GJ[q * 3 + e] * tom[e] * SB[q]; }
  const out = new ImageData(L, L), lt = LUM(tom.map((t, k) => t * pelJ[k])); const Dq = ye - B[152][1];
  const CZ = 0.012, azD = (x, z) => Math.atan2(Math.abs(x), z - CZ), uD = (y) => (y - ye) / Dq;
  const curva = (pts, x) => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const t = (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t * t * (3 - 2 * t); } return pts[pts.length - 1][1]; };
  const linha = (az) => curva(cf.linha, az);
  const borda = (x, y, z) => uD(y) - linha(azD(x, z)) - cf.irreg * (ruido(x * 340, y * 340, z * 340) - 0.5) - 0.25 * cf.irreg * (ruido(x * 1100, y * 300, z * 1100) - 0.5);
  const dens = (x, y, z) => { const az = azD(x, z), u = uD(y), ml = cf.mole * (cf.macio ? 1 + 1.6 * sm(0.75, 1.0, az) * (1 - sm(1.25, 1.5, az)) + 1.2 * sm(1.85, 2.2, az) : 1), d = sm(-ml, ml, borda(x, y, z)) * (cf.dens ?? 1); const mo = cf.moicano ? 1 - (cf.lado0 ?? 0.74) * sm(cf.moicano - 0.006, cf.moicano + 0.005, Math.abs(x) * (y > topo - 0.09 ? 1 : 1 + (topo - 0.09 - y) * 8)) : 1; return d * mo * (cf.fade ? cf.fade[0] + (1 - cf.fade[0]) * Math.max(sm(cf.fade[1], cf.fade[2], u), 0) : 1); };
  // orelha: o que no John é pele, do lado, abaixo da linha
  const naOrelha = (x, y, z, eh) => eh * sm(0.066, 0.072, Math.abs(x)) * sm(-0.066, -0.054, z) * (1 - sm(0.002, 0.010, z)) * (1 - sm(0.15, 0.21, uD(y)));
  for (let i = 0; i < L * L; i++) { out.data[i * 4 + 3] = 255; if (i % (L * 128) == 0) { await espera(); progresso(0.5 + 0.3 * i / (L * L)); } if (!ok[i]) continue; const x = mp[i * 3], y = mp[i * 3 + 1], z = mp[i * 3 + 2], b1 = am(IO, (i % L) * kIO, (i / L | 0) * kIO), b0 = am(IL, (i % L) * kIL, (i / L | 0) * kIL);
    const kb = y < nar.y + 0.02 && z > -0.05 ? cf.barba * (AJ.procBarba ?? 1) * (cf.careca ? 1 - sm(-0.42, -0.08, uD(y)) * sm(0.048, 0.060, Math.abs(x)) : 1) : 0, b = b0.map((q, k) => q * (1 - kb) + b1[k] * kb), lb = LUM(b), eh0 = sm(0.018, 0.16, LUM(b0)), barbaAqui = kb > 0 && uD(y) < -0.15 && z > 0.0;
    const por = 0.90 + 0.2 * ruido(x * 1500, y * 1500, z * 1500) - 0.06 * ruido(x * 200, y * 200, z * 200); const fill = pelJ.map((v, k) => v * tom[k] * por * 0.92);
    const ore = sm(0.066, 0.071, Math.abs(x)) * (1 - sm(0.15, 0.21, uD(y))) * sm(-0.066, -0.054, z) * (1 - sm(0.004, 0.014, z)), rk = Math.max(sm(0.025, 0.045, z) * (1 - sm(0.22, 0.46, uD(y))), 1 - sm(-0.85, -0.68, uD(y))), limpo = Math.min(eh0, sm(0.07, 0.15, minL(i))), eh1 = eh0 + (limpo - eh0) * (1 - Math.max(rk, ore)); const lfill = LUM(fill);
    let o = [0, 1, 2].map((k) => { const sk = b[k] * tom[k]; if (barbaAqui) { const e = sm(0.018, 0.11, lb); return sk * e + cp[k] * (0.4 + Math.min(2, lb * 20)) * (1 - e); } return sk * eh1 + fill[k] * (1 - eh1); }); if (!barbaAqui && rk < 0.98) { const lo = LUM(o), pi = lfill * (ore > 0.5 ? 0.42 : 0.72); if (lo < pi) { const t = Math.min(1, (pi - lo) / (pi * 0.5)) * (1 - rk); o = o.map((v, k) => v * (1 - t) + fill[k] * (pi / lfill + 0.08) * t); } }
    if (cf.careca) { const u = uD(y), t = Math.max(sm(0.14, 0.28, u), sm(0.85, 1.0, azD(x, z)) * sm(-0.2, -0.06, u)) * (1 - ore); o = o.map((v, k) => v * (1 - t) + fill[k] * t); }
    if (z > -0.02 && mn[i] > 0.03) { const yt = B[10][1] + 0.002, d = dist(x * (1 - 0.10 * sm(yt - 0.02, yt + 0.02, y)), y > ye ? ye + (y - ye) * 0.55 : y), w0 = sm(-0.003, 0.015, d) * sm(0.12, 0.45, mn[i]); let w = w0 * (1 - sm(linha(azD(x, z)) - 0.06, linha(azD(x, z)) + 0.0, uD(y))); if (cf.careca) w *= (1 - sm(0.16, 0.44, uD(y))) * (1 - sm(0.80, 1.10, azD(x, z)) * sm(-0.15, 0.05, uD(y))); if (w > 0) { let p = am2(GR, x, y > yt - 0.006 ? yt - 0.006 + (y - yt + 0.006) * 0.35 : y); { const lh = linha(azD(x, z)), e = (1 - sm(lt * 0.35, lt * 0.75, LUM(p))) * sm(0.20, 0.42, uD(y)) * sm(lh - 0.34, lh - 0.06, uD(y)); p = p.map((v, k) => v * (1 - e) + fill[k] * e); } if (cf.barbaK) { const e = cf.barbaK * (1 - sm(lt * 0.30, lt * 0.95, LUM(p))) * (1 - sm(-0.34, -0.18, uD(y))); p = p.map((v, k) => v * (1 - e) + cp[k] * (0.6 + 0.8 * ruido(x * 1700, y * 1700, z * 1700)) * e); }
      const es = 0.6 * sm(0.38, 0.52, uD(y)); p = p.map((v, k) => v * (1 - es) + fill[k] * es); o = o.map((q, k) => q * (1 - w) + p[k] * w); } }
    let h = dens(x, y, z) * (1 - naOrelha(x, y, z, eh0));
    if (h > 0.001) { const r1 = ruido(x * 1700, y * 1700, z * 1700), r2 = ruido(x * 650, y * 650, z * 650); let g;
      if (cf.tex == 'crespo') g = 0.45 + 1.0 * ruido(x * 700, y * 700, z * 700); else { const al1 = Math.atan2(x, z) * 0.085; const v = y > topo - 0.05 ? [x * 1500, z * 170, 3] : [al1 * 1500, y * 170, 7]; g = 0.35 + 1.1 * ruido(v[0], v[1], v[2]) * (0.55 + 0.45 * ruido(v[0] * 0.31, v[1] * 0.6, 5)) + 0.25 * r1; }
      // pouco cabelo = pontinhos (barbeado); muito = cobre tudo
      const hh = Math.min(1, h < 0.97 ? sm(1 - h - 0.28, 1 - h + 0.28, 0.5 * r1 + 0.5 * r2) * 0.55 + h * 0.5 : 1); o = o.map((v, k) => v * (1 - hh) + cp[k] * g * hh); }
    for (let k = 0; k < 3; k++) out.data[i * 4 + k] = srgb(o[k]) * 255; }
  const tex = document.createElement('canvas'); tex.width = tex.height = L; tex.getContext('2d').putImageData(out, 0, 0);
  await espera(); progresso(0.82);
  // ── volume do couro ──
  const n0 = normais(nova), dv = suav(V.map((v) => (v.y < topo - 0.2 ? 0 : dens(v.x, v.y, v.z) * (Math.abs(v.x) > 0.07 && uD(v.y) < 0.20 && v.z > -0.058 && v.z < 0.008 ? 0 : 1))), 1);
  V.forEach((v, i) => { const t = sm(cf.sobe[0], cf.sobe[1], uD(v.y)), h = (cf.lado + (cf.alt - cf.lado) * t) * sm(0.3, 1, dv[i]) * (1 - 0.45 * sm(0.6, 1, nB[i * 3 + 1]) * (cf.chato ?? 0)); for (let j = 0; j < 3; j++) nova[i * 3 + j] += n0[i * 3 + j] * h; });
  const nn = normais(nova);
  const sp = [], sn = [], sc = [], su = [], si = []; let sem = (semente >>> 0) || 7919; const rd = () => { sem = (sem * 1664525 + 1013904223) >>> 0; return sem / 4294967296; };
  const vv = (i) => new T.Vector3().fromArray(nova, i * 3), nvv = (i) => new T.Vector3().fromArray(nn, i * 3);
  // lâmina: polilinha com largura; a normal é a do couro (sombra macia), o tom varia por lâmina
  let vK = 1; const lamina = (pts, ns, lg, col, tomL, lado) => { const o = sp.length / 3, K = pts.length; for (let k = 0; k < K; k++) { const tg = (pts[Math.min(K - 1, k + 1)].clone().sub(pts[Math.max(0, k - 1)])).normalize(); const sd = lado ? lado.clone().addScaledVector(tg, -lado.dot(tg)).normalize() : new T.Vector3().crossVectors(tg, ns[k]).normalize(); const w = lg * (1 - 0.35 * k / (K - 1)); for (const e of [-1, 1]) { const p = pts[k].clone().addScaledVector(sd, e * w / 2), nm = ns[k].clone().addScaledVector(sd, e * 0.35).normalize(); sp.push(p.x, p.y, p.z); sn.push(nm.x, nm.y, nm.z); su.push((col + (e < 0 ? 0.02 : 0.98)) / 8, k / (K - 1) * vK); sc.push(tomL * (0.55 + 0.45 * Math.min(1, k / (K - 1) * 1.6))); } if (k) { const q = o + k * 2; si.push(q - 2, q - 1, q, q - 1, q + 1, q); } } };
  // raízes espalhadas por área no couro
  const raizes = (passo, ok2) => { const R = []; for (let t = 0; t < IX.length; t += 3) { const a = vv(IX[t]), b = vv(IX[t + 1]), c2 = vv(IX[t + 2]), ar = b.clone().sub(a).cross(c2.clone().sub(a)).length() / 2; let q = ar / (passo * passo); q = Math.floor(q) + (rd() < q % 1 ? 1 : 0); for (let k = 0; k < q; k++) { let u = rd(), w = rd(); if (u + w > 1) { u = 1 - u; w = 1 - w; } const m2 = (A2, B2, C2) => A2.clone().multiplyScalar(1 - u - w).addScaledVector(B2, u).addScaledVector(C2, w); const o = m2(V[IX[t]], V[IX[t + 1]], V[IX[t + 2]]); if (Math.abs(o.x) > 0.068 && uD(o.y) < 0.22 && o.z > -0.060 && o.z < 0.008) continue; const d = dens(o.x, o.y, o.z); if (ok2(o, d)) R.push({ o, p: m2(a, b, c2), n: m2(nvv(IX[t]), nvv(IX[t + 1]), nvv(IX[t + 2])).normalize(), d }); } } return R; };
  const c0 = new T.Vector3(0, topo - 0.085, 0.02), mg = new T.Mesh((() => { const q = g0.clone(); q.setAttribute('position', new T.BufferAttribute(nova, 3)); q.computeBoundingSphere(); return q; })(), new T.MeshBasicMaterial({ side: 2 })); mg.updateMatrixWorld();
  const raio = (az, el) => { const d = new T.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)); ray.set(c0, d); const h = ray.intersectObject(mg).filter((h2) => h2.distance < 0.2).pop(); return c0.clone().addScaledVector(d, h ? h.distance : 0.1); };
  const tang = (n2, v) => v.clone().addScaledVector(n2, -v.dot(n2)).normalize();
  if (cf.fios == 'curto') for (const r of raizes(cf.passo, (o, d) => d > 0.75 && uD(o.y) > cf.minU)) { const t = sm(cf.sobe[0], cf.sobe[1], uD(r.o.y)), fr = sm(0.02, 0.06, r.o.z) * t; const fl = cf.dir == 'frente' && !(cf.macio && r.o.z > 0.05 && borda(r.o.x, r.o.y, r.o.z) < 0.12) ? new T.Vector3(r.n.x * 0.5 + (rd() - 0.5) * 0.7, -0.5 - (1 - t) * 0.6, 0.35 + fr * 0.9 + (rd() - 0.5) * 0.5) : new T.Vector3(r.o.x * 9 + (rd() - 0.5) * 0.4, 0.1, -0.9 * t - 0.1); const tf = tang(r.n, fl), comp = (cf.cLado + (cf.cTopo - cf.cLado) * t) * (0.7 + 0.5 * rd()), lev = cf.dir == 'frente' ? (0.95 - 0.45 * fr) * (0.5 + 0.5 * t) : 0.38;
    const pts = [], ns = []; for (let k = 0; k < 4; k++) { const q = k / 3; pts.push(r.p.clone().addScaledVector(r.n, -0.001 + comp * q * lev * (1 - 0.25 * q)).addScaledVector(tf, comp * q * (1 - lev * 0.5))); ns.push(r.n.clone().addScaledVector(tf, -0.15 * q).normalize()); }
    lamina(pts, ns, cf.lg * (0.7 + 0.6 * rd()), Math.floor(rd() * 4), 0.75 + 0.5 * rd()); }
  if (cf.fios == 'cacho') for (const r of raizes(cf.passo, (o, d) => d > 0.55 && uD(o.y) > cf.minU)) { const fb = cf.macio ? sm(0.03, 0.06, r.o.z) * (1 - sm(0.0, 0.17, borda(r.o.x, r.o.y, r.o.z))) : 0, t = sm(cf.sobe[0], cf.sobe[1], uD(r.o.y)) * (1 - 0.6 * fb), tf = tang(r.n, new T.Vector3(rd() - 0.5, rd() - 0.5 + fb * 1.2, rd() - 0.5 - fb * 1.6)), comp = ((cf.cLado ?? 0.0035) + ((cf.cTopo ?? 0.014) - (cf.cLado ?? 0.0035)) * t) * (0.75 + 0.5 * rd()), pts = [], ns = []; for (let k = 0; k < 3; k++) { const q = k / 2; pts.push(r.p.clone().addScaledVector(r.n, -0.0015 + comp * q * (cf.solto ? 0.55 - 0.12 * q : 0.9)).addScaledVector(tf, comp * (cf.solto ?? 0.5) * Math.sin(q * 2))); ns.push(r.n.clone().addScaledVector(tf, 0.25).normalize()); } lamina(pts, ns, (0.005 + 0.0055 * t) * (cf.lgK ?? 1) * (0.8 + 0.5 * rd()), 4 + Math.floor(rd() * 2), 0.6 + 0.8 * rd()); }
  const elip = (az, y, k) => { const t = Math.max(0, 1 - ((y - (topo - 0.095)) / 0.115) ** 2), rx = 0.080 * Math.sqrt(Math.max(0.50, t)), rz = 0.098 * Math.sqrt(Math.max(0.50, t)); return new T.Vector3(Math.sin(az) * (rx + k), y, -0.002 + Math.cos(az) * (rz + k)); };
  if (cf.moicano) for (const r of raizes(0.0034, (o, d) => d > 0.6 && Math.abs(o.x) < cf.moicano && uD(o.y) > 0.45)) { const zz = (r.o.z - (cf.mz ?? 0.03)) / 0.075, alt = (cf.mAlt ?? 0.05) * Math.exp(-zz * zz) * (0.78 + 0.35 * rd()) + 0.006, pts = [], ns = [], up = new T.Vector3(0, 1, -(r.o.z - (cf.mz ?? 0.03)) * (cf.mConv ?? 5)).normalize(); for (let k = 0; k < 4; k++) { const q = k / 3; const pp = r.p.clone().addScaledVector(r.n, -0.001).addScaledVector(up, alt * q); pp.x *= 1 - 0.75 * q * (cf.mPonta ?? 1); pts.push(pp); ns.push(new T.Vector3(Math.sign(r.o.x) * 0.8, 0.45, 0.25).normalize()); } lamina(pts, ns, 0.0075 * (0.8 + 0.5 * rd()), Math.floor(rd() * 4), 0.7 + 0.6 * rd(), rd() < 0.6 ? new T.Vector3(0, 0, 1) : new T.Vector3(1, 0, 0)); }
  if (cf.cai) { const K = cf.cai; vK = K.vK ?? 0.66; for (let k = 0; k < K.n; k++) { const l = rd() < 0.5 ? -1 : 1, lado = rd(), az0 = (K.az0 ?? 0) + lado * (Math.PI - (K.az0 ?? 0)), e0 = K.e0[0] + (K.e0[1] - K.e0[0]) * rd(), p0 = raio(l * az0, e0); if (dens(p0.x, p0.y, p0.z) < 0.5 && !K.livre) continue; const azF = l * Math.max(az0, K.abre + (az0 - 0) * (1 - K.abre / Math.PI) * 0.96 + (rd() - 0.5) * 0.10), cam = K.vol[0] + (K.vol[1] - K.vol[0]) * rd(), fimU = K.fim(Math.abs(azF), rd()), yF = ye + fimU * Dq, fs = rd() * 6.28, pts = [], ns = [], Q = K.seg ?? 9; for (let q = 0; q <= Q; q++) { const t = q / Q, tt = sm(0, 0.55, t), az = l * az0 + (azF - l * az0) * tt + (K.onda ?? 0) * Math.sin(t * (K.voltas ?? 5) + fs) * sm(0.1, 0.4, t), eA = e0 + (-0.16 - e0) * Math.min(1, t / 0.55); const pr = raio(az, eA), el2 = elip(az, c0.y + Math.sin(eA) * 0.1, 0), dr = pr.clone().sub(c0).normalize(); const p = pr.clone().addScaledVector(dr, q ? 0.0015 + cam * sm(0, 0.3, t) : -0.001); p.lerp(el2.addScaledVector(new T.Vector3(Math.sin(az), 0, Math.cos(az)), cam), sm(K.lerp ?? 0.18, -0.12, eA)); if (p.y < yF) p.y = p.y * 0.0 + yF + (p.y - yF) * 0.06; if (t > 0.55) { const g2 = (t - 0.55) / 0.45, y2 = p.y + (yF - p.y) * g2; if (yF < p.y) p.y = y2; const r2 = 0.007 * (K.abreBaixo ?? 1) * Math.sin(g2 * 2.4); p.x += Math.sin(az) * r2; p.z += Math.cos(az) * r2; const w = (K.cacho ?? 0) * sm(0, 0.4, g2); p.x += Math.cos(t * (K.voltas ?? 5) * 3 + fs) * w; p.z += Math.sin(t * (K.voltas ?? 5) * 3 + fs) * w; } pts.push(p); ns.push(new T.Vector3(Math.sin(az), 0.25 - 0.2 * t, Math.cos(az)).normalize()); } lamina(pts, ns, (K.larg ?? 0.012) * (0.7 + 0.6 * rd()), K.col == 'c' ? 4 + Math.floor(rd() * 2) : Math.floor(rd() * 4), 0.65 + 0.65 * rd()); } }
  vK = 1; const tubos = (pts, R0, tomT, SG = 13, LD = 5) => { const cu = new T.CatmullRomCurve3(pts), tg = new T.TubeGeometry(cu, SG, 1, LD, false), o = sp.length / 3, pa = tg.attributes.position, fs = rd() * 6; for (let i = 0; i < pa.count; i++) { const an = Math.floor(i / (LD + 1)), t = an / SG, q = cu.getPointAt(t), nv = new T.Vector3().fromBufferAttribute(tg.attributes.normal, i), w = R0 * (an == SG ? 0.15 : (1 - 0.28 * t) * (1 + 0.2 * Math.sin(an * 1.9 + fs))); q.addScaledVector(nv, w); sp.push(q.x, q.y, q.z); sn.push(nv.x, nv.y, nv.z); su.push((i % (LD + 1)) / LD, t * 10); sc.push(tomT * (0.65 + 1.1 * t)); } for (const i of tg.index.array) si.push(i + o); };
  if (cf.fios == 'dread') { // raízes em fileiras dos dois lados da risca; cada dread vai pro lado e pra trás, contorna a orelha e cai
    for (let f2 = 0; f2 < 10; f2++) for (const l of [-1, 1]) for (let g = 0; g < 7; g++) { const aR = -0.72 + f2 * 0.27 + (rd() - 0.5) * 0.07;
      const lat = 0.09 + g * 0.18 + (rd() - 0.5) * 0.05; const d0 = new T.Vector3(l * Math.sin(lat), Math.cos(lat) * Math.cos(aR), -Math.cos(lat) * Math.sin(aR)); const el = Math.asin(d0.y), az = Math.atan2(d0.x, d0.z); const p0 = raio(az, el); if (el < 0.22) continue; if (dens(p0.x, p0.y, p0.z) < 0.35 && uD(p0.y) < 0.45) continue;
      const azF = l * Math.min(Math.PI + 0.1, Math.max(1.28, 1.25 + (f2 / 8) * 1.75 + (rd() - 0.5) * 0.16)), pts = [p0], cam = 0.002 + 0.011 * (1 - g / 8) + rd() * 0.004; const a1 = Math.abs(Math.atan2(Math.sin(az), Math.cos(az)));
      const az1 = l * a1; for (let q = 1; q <= 4; q++) { const t = q / 4, e = el + (-0.16 - el) * t, az2 = az1 + (azF - az1) * sm(0, 0.75, t); const p = elip(az2, c0.y + Math.sin(e) * 0.1, 0.004 + cam), pr = raio(az2, e); const dir = pr.clone().sub(c0).normalize(); pr.addScaledVector(dir, 0.003 + cam); pts.push(pr.lerp(p, sm(0.55, 0.05, e))); }
      const u = pts[pts.length - 1], dir = u.clone().sub(c0).setY(0).normalize(), fr = rd() * 6.28, comp = 0.095 + rd() * 0.075; for (let q = 1; q <= 5; q++) { const t = q / 5; pts.push(new T.Vector3(u.x + Math.sin(t * 5 + fr) * 0.007 * t, u.y - comp * t, u.z + Math.cos(t * 4.2 + fr) * 0.006 * t).addScaledVector(dir, 0.006 * Math.sin(t * 2.6))); }
      tubos(pts, 0.0038 + rd() * 0.0018, 0.7 + rd() * 0.5); }
    // nuca: fileiras que nascem atrás e caem retas
    for (let fl = 0; fl < 4; fl++) for (let k = 0; k < 13; k++) { const az = 2.15 + (2 * Math.PI - 4.3) * (k + 0.5 * (fl % 2)) / 12.5 + (rd() - 0.5) * 0.05, e0 = 1.05 - fl * 0.30, pts = [], cam = 0.002 + (3 - fl) * 0.0022 + rd() * 0.003; for (let q = 0; q <= 4; q++) { const e = e0 + (-0.16 - e0) * q / 4, p = raio(az, e), el2 = elip(az, c0.y + Math.sin(e) * 0.1, 0.004 + cam); p.addScaledVector(p.clone().sub(c0).normalize(), q ? 0.003 + cam : 0.0005); pts.push(q ? p.lerp(el2, sm(0.55, 0.05, e)) : p); } const u = pts[4], dir = u.clone().sub(c0).setY(0).normalize(), fr = rd() * 6.28, comp = 0.085 + rd() * 0.07; for (let q = 1; q <= 5; q++) { const t = q / 5; pts.push(new T.Vector3(u.x + Math.sin(t * 5 + fr) * 0.006 * t, u.y - comp * t, u.z + Math.cos(t * 4 + fr) * 0.004 * t).addScaledVector(dir, 0.006 * Math.sin(t * 2.6))); } tubos(pts, 0.0038 + rd() * 0.0016, 0.7 + rd() * 0.5, 11, 4); } }
  const faixa = { p: [], n: [], i: [] };
  const noUV = (x, y) => { let m2 = 1e9, q = 0; for (let i = 0; i < L * L; i += 1) { if (ok[i] != 2 || mp[i * 3 + 2] < 0.04) continue; const d = (mp[i * 3] - x) ** 2 + (mp[i * 3 + 1] - y) ** 2; if (d < m2) { m2 = d; q = i; } } return [(q % L + 0.5) / L, ((q / L | 0) + 0.5) / L]; };
  const olho = (i1, i2, up, dn) => { const a = noUV(B[i1][0], B[i1][1]), b = noUV(B[i2][0], B[i2][1]), t = noUV(B[up][0], B[up][1]), d = noUV(B[dn][0], B[dn][1]); return { a, b, t, d }; };
  const olhos = [olho(33, 133, 159, 145), olho(263, 362, 386, 374)].map((o) => [(o.a[0] + o.b[0]) / 2, (o.t[1] + o.d[1]) / 2, Math.abs(o.a[0] - o.b[0]) / 2, Math.abs(o.t[1] - o.d[1]) / 2]);
  const palp = pelJ.map((v, k) => v * tom[k] * 0.74);
  progresso(1);
  return {
    forma: Float32Array.from(volta(nova)), normal: Float32Array.from(voltaN(nn)), tom: { tom, olhos, palp }, tex,
    cabelo: { tipo: cf.tipo, cor: cp, p: volta(sp), n: voltaN(sn), u: su, c: sc, i: si, faixa: { p: volta(faixa.p), n: faixa.n, i: faixa.i } },
    medida: { pele: pele.map(srgb), largura: larg0 },
  };
}

export { imagemDe };
