/**
 * NOITE DE FINAL (docs/PLANO-OLEFOOT-UNREAL.md, Fase 1): a grama de estádio.
 *
 * Antes: uma textura listrada com luz Lambert (as faixas eram tinta, iguais de qualquer ângulo).
 * Agora (MeshStandard + 1 trecho de shader, ainda 1 draw call):
 *  - FAIXAS DE CORTE de verdade: a grama cortada deita pro lado que o cortador andou; uma faixa fica clara e a
 *    vizinha escura conforme a câmera olha a favor ou contra o deitado — da câmera de TV elas saltam, de trás do
 *    gol quase somem (como na transmissão). Mais o corte cruzado fraquinho (o "xadrez" das finais).
 *  - VIDA NA COR: manchas grandes (6 m) e miúdas (0,7 m), e um granulado fino que só aparece de perto.
 *  - DESGASTE: pequena área, marca do pênalti, boca do gol e o círculo central mais gastos (menos verde, mais terra).
 *  - BRILHO DO REFLETOR: aspereza alta (grama não é plástico), com o brilho rasante que a luz do estádio faz.
 *  - CHUVA (`uChuva` 0–1): grama mais escura e lisa — o refletor espelha nela.
 *
 * As linhas do campo continuam no canvas (mapa). Medidas em metros, centro do campo na origem.
 */
import * as THREE from 'three';

const C = 105;
const L = 68;
/** `?faixas=0`: as faixas de antes (fracas do lado das câmeras). */
const SEM_FAIXA_NOVA = typeof location !== 'undefined' && /[?&]faixas=0/.test(location.search);
/** Largura de cada faixa de corte (m): 14 faixas no comprimento. */
const FAIXA = C / 14;

export interface Grama {
  material: THREE.MeshStandardMaterial;
  /** 0 = seca · 1 = encharcada. */
  chuva: { value: number };
}

/** Canvas do campo SEM as faixas pintadas (o shader faz as faixas): verde base + linhas brancas. */
export function texturaDasLinhas(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  const esc = 10; // px por metro
  cv.width = (C + 10) * esc;
  cv.height = (L + 10) * esc;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#327f38';
  g.fillRect(0, 0, cv.width, cv.height);
  const P = (x: number, z: number): [number, number] => [(x + 5) * esc, (z + 5) * esc];
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 0.12 * esc;
  const ret = (x0: number, z0: number, x1: number, z1: number) => { const [a, b] = P(x0, z0); const [c, d] = P(x1, z1); g.strokeRect(a, b, c - a, d - b); };
  ret(0, 0, C, L);
  g.beginPath(); g.moveTo(...P(C / 2, 0)); g.lineTo(...P(C / 2, L)); g.stroke();
  g.beginPath(); g.arc(...P(C / 2, L / 2), 9.15 * esc, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(...P(C / 2, L / 2), 0.25 * esc, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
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
  // Arcos de escanteio.
  for (const [cx, cz, a0] of [[0, 0, 0], [C, 0, Math.PI / 2], [C, L, Math.PI], [0, L, -Math.PI / 2]] as const) {
    g.beginPath(); g.arc(...P(cx, cz), 1 * esc, a0, a0 + Math.PI / 2); g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function criarGrama(mapa: THREE.Texture): Grama {
  const chuva = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ map: mapa, roughness: 0.9, metalness: 0 });
  material.onBeforeCompile = (s) => {
    s.uniforms.uChuva = chuva;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGramaPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGramaPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vGramaPos;
uniform float uChuva;
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gRuido(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/* quanto gasto (0–1) num ponto do campo (metros, centro na origem) */
float gGasto(vec2 p) {
  float g = 0.0;
  for (int k = 0; k < 2; k++) {
    float sx = k == 0 ? -1.0 : 1.0;
    vec2 gol = vec2(sx * ${(C / 2).toFixed(1)}, 0.0);
    // boca do gol e pequena área (o goleiro pisa ali o jogo inteiro)
    vec2 d = (p - gol - vec2(-sx * 2.5, 0.0)) / vec2(4.5, 6.0);
    g = max(g, 1.0 - smoothstep(0.35, 1.0, length(d)));
    // marca do pênalti
    g = max(g, 0.7 * (1.0 - smoothstep(0.2, 1.4, length(p - gol + vec2(sx * 11.0, 0.0)))));
  }
  // círculo central (pontapé inicial)
  g = max(g, 0.45 * (1.0 - smoothstep(0.5, 3.2, length(p))));
  // corredor do meio-campo (onde mais se corre)
  g = max(g, 0.12 * (1.0 - smoothstep(4.0, 18.0, abs(p.y))) * (1.0 - smoothstep(10.0, 40.0, abs(p.x))));
  return g * (0.65 + 0.7 * gRuido(p * 1.3));
}`)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
{
  vec2 p = vGramaPos.xz;
  // faixas de corte: o cortador anda ao longo de z, uma faixa vai e a outra volta
  float faixa = floor((p.x + ${(C / 2).toFixed(1)}) / ${FAIXA.toFixed(4)});
  float sentido = mod(faixa, 2.0) < 0.5 ? 1.0 : -1.0;
  vec3 V = cameraPosition - vGramaPos;
  vec2 vh = normalize(V.xz + vec2(1e-4));
  float rasante = 1.0 - clamp(V.y / length(V), 0.0, 1.0);      // quanto mais deitado o olhar, mais a faixa aparece
  float aFavor = sentido * vh.y;                                    // olhando a favor (+) ou contra (−) o deitado
  // (16/12, a comparação com as partidas épicas: a TV mostra as faixas fortes. A parte "tinta" tinha o sinal contra o
  // lado das câmeras — z negativo: de lá ela anulava o deitado e sobravam ±3%; agora as duas somam, ±12% na transmissão)
  float faixaLuz = ${SEM_FAIXA_NOVA ? '0.055' : '-0.04'} * sentido + ${SEM_FAIXA_NOVA ? '0.11' : '0.10'} * aFavor * (0.35 + 0.65 * rasante);
  // corte cruzado (xadrez fraco)
  float cruz = mod(floor((p.y + ${(L / 2).toFixed(1)}) / ${(L / 10).toFixed(3)}), 2.0) < 0.5 ? 1.0 : -1.0;
  faixaLuz += 0.022 * cruz * sentido;
  // dentro do campo só (fora das linhas a grama é a do entorno)
  float dentro = step(abs(p.x), ${(C / 2 + 0.3).toFixed(2)}) * step(abs(p.y), ${(L / 2 + 0.3).toFixed(2)});
  // manchas grandes e miúdas + granulado de perto
  float mancha = (gRuido(p / 6.0) - 0.5) * 0.12 + (gRuido(p / 0.7) - 0.5) * 0.07;
  float fino = gRuido(p * 9.0) - 0.5;
  float pxPorM = 1.0 / max(1e-4, length(fwidth(p)));
  fino *= 0.09 * smoothstep(8.0, 40.0, pxPorM);
  float gasto = gGasto(p) * dentro;
  vec3 terra = vec3(0.26, 0.21, 0.13);
  float linha = smoothstep(0.55, 0.85, min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b)); // branco da linha
  vec3 g0 = diffuseColor.rgb * (1.0 + (faixaLuz * dentro + mancha + fino) * (1.0 - linha));
  g0 = mix(g0, mix(g0 * vec3(0.92, 0.88, 0.7), terra, 0.55), gasto * 0.55 * (1.0 - linha * 0.5));
  // molhada: escurece e satura um pouco
  g0 *= 1.0 - 0.22 * uChuva * (1.0 - linha);
  diffuseColor.rgb = g0;
}`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.32, uChuva) - 0.05 * (1.0 - uChuva) * clamp(gRuido(vGramaPos.xz / 2.0), 0.0, 1.0);`);
  };
  material.customProgramCacheKey = () => (SEM_FAIXA_NOVA ? 'grama-olefoot-1' : 'grama-olefoot-2');
  return { material, chuva };
}
