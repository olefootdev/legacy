/**
 * TESTE (só DEV): cabeça UIKA (Gaussian splats) no three 0.170, sem dependência nova.
 * Lê o binário de olefoot/para_web.py (fora do repo): u32 N; f32 centro[3N]; f32 cov[6N]; u8 rgba[4N].
 * Renderização 3DGS padrão: covariância 3D -> 2D na tela (EWA), quad por splat, ordenado de trás para frente.
 * A cor vem da foto (luz "gravada"); `grade` ajusta exposição/temperatura/contraste para casar com o estádio.
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
precision highp float;
precision highp int;
uniform highp sampler2D uCentro; uniform highp sampler2D uCov; uniform highp sampler2D uCor;
uniform vec2 uTela; uniform float uEscalaSplat;
uniform vec3 uCentroCab, uLuzDir, uRimDir1, uRimDir2, uRimCor; uniform float uRelight, uRim;
attribute float aIndice;
varying vec4 vCor; varying vec2 vP; varying vec3 vMul; varying vec3 vAdd;
ivec2 px(int i, int w) { return ivec2(i % w, i / w); }
void main() {
  int i = int(aIndice);
  int w = textureSize(uCentro, 0).x;
  vec3 c = texelFetch(uCentro, px(i, w), 0).xyz;
  vec4 c0 = texelFetch(uCov, px(2 * i, w * 2), 0), c1 = texelFetch(uCov, px(2 * i + 1, w * 2), 0);
  mat3 S = mat3(c0.x, c0.y, c0.z, c0.y, c0.w, c1.x, c0.z, c1.x, c1.y) * (uEscalaSplat * uEscalaSplat);
  vec4 cam = modelViewMatrix * vec4(c, 1.0);
  vec4 clip = projectionMatrix * cam;
  float lim = 1.2 * clip.w;
  if (cam.z > -0.01 || clip.x < -lim || clip.x > lim || clip.y < -lim || clip.y > lim) { gl_Position = vec4(0, 0, 2, 1); return; }
  vec2 f = vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * uTela * 0.5;
  float z = -cam.z;
  mat3 J = transpose(mat3(f.x / z, 0.0, f.x * cam.x / (z * z), 0.0, f.y / z, f.y * cam.y / (z * z), 0.0, 0.0, 0.0));
  mat3 T = J * mat3(modelViewMatrix);
  mat3 c2 = T * S * transpose(T);
  float a = c2[0][0] + 0.3, b = c2[0][1], d = c2[1][1] + 0.3;
  float mid = 0.5 * (a + d), rad = length(vec2(0.5 * (a - d), b));
  float l1 = mid + rad, l2 = max(mid - rad, 0.1);
  vec2 dir = normalize(abs(b) < 1e-9 && a >= d ? vec2(1, 0) : vec2(b, l1 - a));
  vec2 eixo1 = 3.0 * min(sqrt(l1), 512.0) * dir, eixo2 = 3.0 * min(sqrt(l2), 512.0) * vec2(-dir.y, dir.x);
  vP = position.xy;
  vec4 cor = texelFetch(uCor, px(i, w), 0);
  vCor = cor;
  // reluz: normal aproximada pela forma da cabeça (elipsoide), luz-chave do estádio + contraluz azul nas bordas
  vec3 n = normalize(normalMatrix * normalize((c - uCentroCab) * vec3(1.0, 0.85, 1.0)));
  vec3 L = normalize((viewMatrix * vec4(uLuzDir, 0.0)).xyz);
  vec3 V = normalize(-cam.xyz);
  float lam = max(dot(n, L), 0.0);
  vMul = vec3(mix(1.0, 0.55 + 0.75 * lam, uRelight));
  float fres = pow(1.0 - max(dot(n, V), 0.0), 2.5);
  float r1 = max(dot(n, normalize((viewMatrix * vec4(uRimDir1, 0.0)).xyz)), 0.0);
  float r2 = max(dot(n, normalize((viewMatrix * vec4(uRimDir2, 0.0)).xyz)), 0.0);
  vAdd = uRimCor * fres * (r1 + r2) * uRim;
  vec2 ndc = clip.xy / clip.w + (vP.x * eixo1 + vP.y * eixo2) * 2.0 / uTela;
  gl_Position = vec4(ndc, clip.z / clip.w, 1.0);
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uGanho; uniform float uContraste; uniform float uSat; uniform float uAlfa;
varying vec4 vCor; varying vec2 vP; varying vec3 vMul; varying vec3 vAdd;

void main() {
  float r2 = dot(vP, vP);
  if (r2 > 1.0) discard;
  float al = vCor.a * exp(-4.5 * r2) * uAlfa;
  if (al < 1.0 / 255.0) discard;
  vec3 c = vCor.rgb * vMul * uGanho + vAdd;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uContraste + 0.5;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), min(al, 0.99));
}`;

export interface Grade { exposicao: number; temperatura: number; contraste: number; saturacao: number; reluz: number; contraluz: number }
export const GRADE_NEUTRA: Grade = { exposicao: 1, temperatura: 0, contraste: 1, saturacao: 1, reluz: 0, contraluz: 0 };

export interface CabecaSplat {
  malha: THREE.Mesh;
  n: number;
  /** reordena de trás para frente para a câmera (chamar antes de cada render) */
  ordenar(camera: THREE.Camera): void;
  grade(g: Partial<Grade>): void;
  tela(w: number, h: number): void;
}

function texturaF(dados: Float32Array, w: number, h: number) {
  const t = new THREE.DataTexture(dados, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true; return t;
}

export async function carregarCabecaSplat(url: string): Promise<CabecaSplat> {
  const buf = await (await fetch(url)).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true);
  const centro = new Float32Array(buf, 4, n * 3);
  const cov = new Float32Array(buf, 4 + n * 12, n * 6);
  const rgba = new Uint8Array(buf, 4 + n * 36, n * 4);
  const w = 1024, h = Math.ceil(n / w);
  const tc = new Float32Array(w * h * 4), tv = new Float32Array(w * 2 * h * 4), tr = new Uint8Array(w * h * 4);
  for (let i = 0; i < n; i++) {
    tc.set([centro[3 * i]!, centro[3 * i + 1]!, centro[3 * i + 2]!, 1], 4 * i);
    tv.set([cov[6 * i]!, cov[6 * i + 1]!, cov[6 * i + 2]!, cov[6 * i + 3]!, cov[6 * i + 4]!, cov[6 * i + 5]!, 0, 0], 8 * i);
  }
  tr.set(rgba);
  const tCor = new THREE.DataTexture(tr, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); tCor.needsUpdate = true;

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const indices = new Float32Array(n);
  const aIndice = new THREE.InstancedBufferAttribute(indices, 1); aIndice.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aIndice', aIndice);
  geo.instanceCount = n;

  const u = {
    uCentro: { value: texturaF(tc, w, h) }, uCov: { value: texturaF(tv, w * 2, h) }, uCor: { value: tCor },
    uTela: { value: new THREE.Vector2(1, 1) }, uEscalaSplat: { value: 1 },
    uGanho: { value: new THREE.Vector3(1, 1, 1) }, uContraste: { value: 1 }, uSat: { value: 1 }, uAlfa: { value: 1 },
    // espaço do FLAME; luzes em coordenadas do mundo (as do /dev/digital)
    uCentroCab: { value: new THREE.Vector3(0, 0, -0.025) }, uLuzDir: { value: new THREE.Vector3(3.5, 7, 6).normalize() },
    uRimDir1: { value: new THREE.Vector3(-6, 5, -5).normalize() }, uRimDir2: { value: new THREE.Vector3(6, 5, -6).normalize() },
    uRimCor: { value: new THREE.Color('#bcd3ff') }, uRelight: { value: 0 }, uRim: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending, toneMapped: false });
  const malha = new THREE.Mesh(geo, mat);
  malha.frustumCulled = false; malha.renderOrder = 10; malha.name = 'cabeca-uika';

  // ordenação por contagem (16 bits) na profundidade ao longo da câmera, em espaço do objeto
  const prof = new Int32Array(n), cont = new Uint32Array(65536), ordem = new Uint32Array(n);
  const mv = new THREE.Matrix4(); let ultima = '';
  const ordenar = (camera: THREE.Camera) => {
    malha.updateWorldMatrix(true, false);
    mv.multiplyMatrices(camera.matrixWorldInverse, malha.matrixWorld);
    const e = mv.elements, chave = [e[2], e[6], e[10], e[14]].map((x) => x!.toFixed(3)).join();
    if (chave === ultima) return; ultima = chave;
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < n; i++) {
      const z = e[2]! * centro[3 * i]! + e[6]! * centro[3 * i + 1]! + e[10]! * centro[3 * i + 2]!;
      const zi = (z * 4096 * 16) | 0; prof[i] = zi; if (zi < mn) mn = zi; if (zi > mx) mx = zi;
    }
    const k = 65535 / Math.max(1, mx - mn); cont.fill(0);
    for (let i = 0; i < n; i++) { const b = ((prof[i]! - mn) * k) | 0; prof[i] = b; cont[b]!++; }
    for (let i = 1; i < 65536; i++) cont[i]! += cont[i - 1]!;
    // z de vista mais negativo = mais longe: desenha primeiro (bucket baixo primeiro)
    for (let i = n - 1; i >= 0; i--) ordem[--cont[prof[i]!]!] = i;
    for (let i = 0; i < n; i++) indices[i] = ordem[i]!;
    aIndice.needsUpdate = true;
  };
  const grade = (g: Partial<Grade>) => {
    const x = { ...GRADE_NEUTRA, ...g };
    u.uGanho.value.set(x.exposicao * (1 + 0.08 * x.temperatura), x.exposicao, x.exposicao * (1 - 0.1 * x.temperatura));
    u.uContraste.value = x.contraste; u.uSat.value = x.saturacao; u.uRelight.value = x.reluz; u.uRim.value = x.contraluz;
  };
  return { malha, n, ordenar, grade, tela: (wd, ht) => u.uTela.value.set(wd, ht) };
}
