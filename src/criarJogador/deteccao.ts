/**
 * CREATE YOUR PLAYER — o detector de rosto NO APARELHO (MediaPipe Face Landmarker, Apache-2.0, servido pelo próprio
 * site em /mp). Também a conferência de cada foto (um rosto, tamanho, luz, ângulo), a prova de vida (piscar + virar)
 * e a conferência de que as fotos são da MESMA pessoa (assinatura geométrica dos 468 pontos).
 *
 * Limite honesto: a assinatura geométrica separa pessoas bem diferentes, não gêmeos nem sósias. É a primeira barreira;
 * a moderação humana dos jogadores criados é a segunda (docs/CREATE-YOUR-PLAYER.md §9).
 */
import type { FaceLandmarker, FaceLandmarkerResult, NormalizedLandmark } from '@mediapipe/tasks-vision';

const BASE = `${import.meta.env?.BASE_URL ?? '/'}mp/`;
let imagem: Promise<FaceLandmarker> | null = null;
let video: Promise<FaceLandmarker> | null = null;

async function criar(modo: 'IMAGE' | 'VIDEO'): Promise<FaceLandmarker> {
  const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const fs = await FilesetResolver.forVisionTasks(`${BASE}wasm`);
  const opcoes = (delegate: 'GPU' | 'CPU') => ({ baseOptions: { modelAssetPath: `${BASE}face_landmarker.task`, delegate }, runningMode: modo, numFaces: 2, minFaceDetectionConfidence: 0.3, outputFacialTransformationMatrixes: true, outputFaceBlendshapes: true });
  // A base do e5 roda na CPU (o resultado bate com o dos Genesis); o vídeo tenta a GPU (mais leve no celular).
  if (modo === 'VIDEO') { try { return await FaceLandmarker.createFromOptions(fs, opcoes('GPU')); } catch { /* sem GPU: CPU */ } }
  return FaceLandmarker.createFromOptions(fs, opcoes('CPU'));
}
export const detectorDeImagem = (): Promise<FaceLandmarker> => (imagem ??= criar('IMAGE').catch((e) => { imagem = null; throw e; }));
export const detectorDeVideo = (): Promise<FaceLandmarker> => (video ??= criar('VIDEO').catch((e) => { video = null; throw e; }));

/** Graus. yaw > 0 = o rosto virado pro lado esquerdo DA IMAGEM; pitch > 0 = queixo erguido. */
export function angulos(r: FaceLandmarkerResult, i = 0): { yaw: number; pitch: number } {
  const m = r.facialTransformationMatrixes?.[i]?.data;
  if (!m) return { yaw: 0, pitch: 0 };
  // matriz 4×4 em colunas: R[linha][coluna] = m[coluna*4+linha]
  return { yaw: (Math.atan2(m[8]!, m[10]!) * 180) / Math.PI, pitch: (Math.asin(Math.max(-1, Math.min(1, -m[9]!))) * 180) / Math.PI };
}

export type Pose = 'frente' | 'esquerda' | 'direita' | 'erguido';
export const POSES: { id: Pose; nome: [string, string]; dica: [string, string] }[] = [
  { id: 'frente', nome: ['De frente', 'Straight on'], dica: ['Olhe para a câmera, rosto neutro, sem óculos nem boné.', 'Look at the camera, neutral face, no glasses or cap.'] },
  { id: 'esquerda', nome: ['¾ para um lado', '¾ to one side'], dica: ['Vire o rosto um pouco para um lado (uns 30°).', 'Turn your face a little to one side (about 30°).'] },
  { id: 'direita', nome: ['¾ para o outro lado', '¾ to the other side'], dica: ['Agora um pouco para o outro lado.', 'Now a little to the other side.'] },
  { id: 'erguido', nome: ['Queixo erguido', 'Chin up'], dica: ['De frente, erga um pouco o queixo.', 'Facing the camera, lift your chin a little.'] },
];

export interface Medida {
  ok: boolean;
  /** Por que não serve (na língua da tela). */
  motivo?: [string, string];
  yaw: number; pitch: number;
  /** 468 pontos em pixels (x, y) e profundidade em pixels (z). */
  pontos?: [number, number, number][];
  /** Altura do rosto ÷ altura da foto. */
  tamanho: number;
  /** Luz média do rosto 0–1. */
  luz: number;
  /** Olhos fechados (blendshapes) 0–1. */
  piscada: number;
}

const ruim = (pt: string, en: string, base: Partial<Medida> = {}): Medida => ({ ok: false, motivo: [pt, en], yaw: 0, pitch: 0, tamanho: 0, luz: 0, piscada: 0, ...base });

function luzDoRosto(c: HTMLCanvasElement, l: NormalizedLandmark[]): number {
  const x = c.getContext('2d', { willReadFrequently: true })!, xs = l.map((p) => p.x * c.width), ys = l.map((p) => p.y * c.height);
  const x0 = Math.max(0, Math.min(...xs)), y0 = Math.max(0, Math.min(...ys)), w = Math.max(1, Math.min(c.width, Math.max(...xs)) - x0), h = Math.max(1, Math.min(c.height, Math.max(...ys)) - y0);
  const d = x.getImageData(x0 + w * 0.25, y0 + h * 0.3, Math.max(1, w * 0.5), Math.max(1, h * 0.4)).data;
  let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
  return s / (d.length / 4) / 255;
}

/** Confere uma foto pra uma pose. Não guarda nada. */
export function medirResultado(c: HTMLCanvasElement, r: FaceLandmarkerResult, pose?: Pose): Medida {
  if (!r.faceLandmarks.length) return ruim('Não achamos um rosto. Chegue mais perto e com luz no rosto.', "We couldn't find a face. Move closer, with light on your face.");
  if (r.faceLandmarks.length > 1) return ruim('Aparece mais de uma pessoa. Só você na foto.', 'More than one person shows up. Only you in the photo.');
  const l = r.faceLandmarks[0]!, { yaw, pitch } = angulos(r), ys = l.map((p) => p.y), tamanho = Math.max(...ys) - Math.min(...ys), luz = luzDoRosto(c, l);
  const bs = r.faceBlendshapes?.[0]?.categories ?? [], b = (n: string) => bs.find((k) => k.categoryName === n)?.score ?? 0, piscada = Math.max(b('eyeBlinkLeft'), b('eyeBlinkRight'));
  const base = { yaw, pitch, tamanho, luz, piscada, pontos: l.slice(0, 468).map((p) => [p.x * c.width, p.y * c.height, p.z * c.width] as [number, number, number]) };
  if (tamanho < 0.28) return ruim('O rosto está pequeno. Chegue mais perto.', 'Your face is too small. Move closer.', base);
  if (luz < 0.18) return ruim('Está escuro. Procure luz de frente (janela, lâmpada).', "It's too dark. Find light in front of you.", base);
  if (luz > 0.9) return ruim('Luz demais (estourou). Saia do sol direto.', 'Too bright. Get out of direct sun.', base);
  if (piscada > 0.55 && pose) return ruim('Olhos fechados. Tente de novo de olhos abertos.', 'Eyes closed. Try again with eyes open.', base);
  if (pose === 'frente' && (Math.abs(yaw) > 12 || Math.abs(pitch) > 15)) return ruim('Olhe reto para a câmera.', 'Look straight at the camera.', base);
  if ((pose === 'esquerda' || pose === 'direita') && (Math.abs(yaw) < 15 || Math.abs(yaw) > 55)) return ruim('Vire o rosto uns 30° (nem de frente, nem de perfil).', 'Turn your face about 30° (not straight, not full profile).', base);
  if (pose === 'erguido' && (pitch < 8 || Math.abs(yaw) > 15)) return ruim('De frente, erga um pouco mais o queixo.', 'Facing the camera, lift your chin a bit more.', base);
  return { ok: true, ...base };
}

/** Imagem (arquivo, foto da câmera) → canvas de até 1280 px no lado maior (o MediaPipe não precisa de mais). */
export function paraCanvas(fonte: CanvasImageSource & { width: number; height: number }, max = 1280, espelhar = false): HTMLCanvasElement {
  const w0 = (fonte as HTMLVideoElement).videoWidth || fonte.width, h0 = (fonte as HTMLVideoElement).videoHeight || fonte.height, k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  const x = c.getContext('2d', { willReadFrequently: true })!;
  if (espelhar) { x.translate(c.width, 0); x.scale(-1, 1); }
  x.drawImage(fonte, 0, 0, c.width, c.height);
  return c;
}

// ── a mesma pessoa? ────────────────────────────────────────────────────────────────────────────────
/** Pontos estáveis (osso: testa, nariz, maçãs, queixo, cantos dos olhos) — boca e sobrancelha mexem com a expressão. */
const ESTAVEIS = [10, 151, 9, 8, 168, 6, 197, 195, 5, 4, 1, 19, 94, 2, 33, 133, 263, 362, 234, 454, 127, 356, 93, 323, 132, 361, 58, 288, 172, 397, 136, 365, 150, 379, 149, 378, 152, 148, 377, 176, 400, 50, 280, 205, 425, 116, 345, 98, 327, 129, 358];

/** Assinatura: os pontos estáveis em 3D, centrados e na escala da distância entre os olhos. */
export function assinatura(p: [number, number, number][]): number[][] {
  const q = ESTAVEIS.map((i) => [p[i]![0], -p[i]![1], -p[i]![2]]);
  const c = [0, 1, 2].map((k) => q.reduce((s, v) => s + v[k]!, 0) / q.length);
  const olhos = Math.hypot(...[0, 1, 2].map((k) => p[33]![k]! - p[263]![k]!)) || 1;
  return q.map((v) => v.map((x, k) => (x - c[k]!) / olhos));
}

/** Distância de forma entre duas assinaturas, depois de girar uma sobre a outra (Kabsch, por iteração de quatérnio). */
export function distanciaDeForma(a: number[][], b: number[][]): number {
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < a.length; i++) for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) S[x]![y]! += a[i]![x]! * b[i]![y]!;
  const s = (x: number, y: number) => S[x]![y]!;
  const K = [[s(0, 0) + s(1, 1) + s(2, 2), s(1, 2) - s(2, 1), s(2, 0) - s(0, 2), s(0, 1) - s(1, 0)], [0, s(0, 0) - s(1, 1) - s(2, 2), s(0, 1) + s(1, 0), s(2, 0) + s(0, 2)], [0, 0, -s(0, 0) + s(1, 1) - s(2, 2), s(1, 2) + s(2, 1)], [0, 0, 0, -s(0, 0) - s(1, 1) + s(2, 2)]];
  for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) K[i]![j] = K[j]![i]!;
  let q = [1, 0, 0, 0];
  const sh = 4 * a.length;
  for (let t = 0; t < 400; t++) { const w = q.map((_, i) => K[i]!.reduce((acc, x, j) => acc + x * q[j]!, 0) + sh * q[i]!), l = Math.hypot(...w); q = w.map((x) => x / l); }
  const [w0, x0, y0, z0] = q as [number, number, number, number];
  const R = [[1 - 2 * (y0 * y0 + z0 * z0), 2 * (x0 * y0 - z0 * w0), 2 * (x0 * z0 + y0 * w0)], [2 * (x0 * y0 + z0 * w0), 1 - 2 * (x0 * x0 + z0 * z0), 2 * (y0 * z0 - x0 * w0)], [2 * (x0 * z0 - y0 * w0), 2 * (y0 * z0 + x0 * w0), 1 - 2 * (x0 * x0 + y0 * y0)]];
  let e = 0;
  for (let i = 0; i < a.length; i++) { const v = a[i]!, r = [0, 1, 2].map((k) => R[k]![0]! * v[0]! + R[k]![1]! * v[1]! + R[k]![2]! * v[2]!); e += (r[0]! - b[i]![0]!) ** 2 + (r[1]! - b[i]![1]!) ** 2 + (r[2]! - b[i]![2]!) ** 2; }
  return Math.sqrt(e / a.length);
}

/** O rosto alinhado pelos olhos e pela boca, 64×64 em cinza com média 0 e desvio 1 (a aparência, sem a luz geral). */
export function retratoNormalizado(c: HTMLCanvasElement, p: [number, number, number][]): Float32Array {
  const m = (a: number, b: number) => [(p[a]![0] + p[b]![0]) / 2, (p[a]![1] + p[b]![1]) / 2];
  const [ex, ey] = m(33, 133), [dx, dy] = m(263, 362), [bx, by] = m(13, 14);
  // afim que leva (olho esq., olho dir., boca) da foto → (20,24), (44,24), (32,50)
  const S = [[20, 24], [44, 24], [32, 50]], Dst = [[ex!, ey!], [dx!, dy!], [bx!, by!]];
  const det = (S[0]![0]! - S[2]![0]!) * (S[1]![1]! - S[2]![1]!) - (S[1]![0]! - S[2]![0]!) * (S[0]![1]! - S[2]![1]!);
  const coef = (k: number) => { const a = (Dst[0]![k]! - Dst[2]![k]!), b = (Dst[1]![k]! - Dst[2]![k]!); const ux = (a * (S[1]![1]! - S[2]![1]!) - b * (S[0]![1]! - S[2]![1]!)) / det, uy = (b * (S[0]![0]! - S[2]![0]!) - a * (S[1]![0]! - S[2]![0]!)) / det; return [ux, uy, Dst[2]![k]! - ux * S[2]![0]! - uy * S[2]![1]!] as const; };
  const [ax, ay, a0] = coef(0), [cx, cy, c0] = coef(1);
  const d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data, o = new Float32Array(64 * 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const X = Math.max(0, Math.min(c.width - 1, Math.round(ax * x + ay * y + a0))), Y = Math.max(0, Math.min(c.height - 1, Math.round(cx * x + cy * y + c0))), k = (Y * c.width + X) * 4;
    o[y * 64 + x] = 0.299 * d[k]! + 0.587 * d[k + 1]! + 0.114 * d[k + 2]!;
  }
  let me = 0; for (const v of o) me += v; me /= o.length; let dp = 0; for (const v of o) dp += (v - me) ** 2; dp = Math.sqrt(dp / o.length) || 1;
  for (let i = 0; i < o.length; i++) o[i] = (o[i]! - me) / dp;
  return o;
}
/** Correlação entre dois retratos normalizados (1 = idênticos). */
export function correlacao(a: Float32Array, b: Float32Array): number { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s / a.length; }

/**
 * A MESMA PESSOA? Só entre fotos DE FRENTE (a 1ª foto × a selfie viva): de lado, a forma da mesma pessoa muda mais
 * que a de duas pessoas diferentes (medido com as cabeças dos Genesis girando: ±28° dá 0,04–0,06; duas pessoas de
 * frente, 0,011–0,07). Duas medidas (calibração de 23/12 com os 38 cards dos Genesis e 5 cabeças girando ±6° com luz
 * diferente):
 *  - forma (distanciaDeForma) ≤ LIMITE_DE_FORMA — a mediana entre pessoas diferentes; a mesma, 0,011–0,033;
 *  - aparência (correlacao dos retratos) ≥ LIMITE_DE_APARENCIA — a mesma pessoa deu 0,70–0,84.
 * As duas juntas: 10 de 10 vistas da mesma pessoa passam; 24% dos pares de Genesis DIFERENTES também passam (eles
 * são parecidos: mesmo estilo de card). Barreira básica, não reconhecimento facial — o próximo passo é um modelo de
 * reconhecimento rodando no aparelho (docs/CREATE-YOUR-PLAYER.md).
 *
 * 24/12: o fundador foi recusado DUAS vezes no celular de verdade (a calibração era com cabeças renderizadas: câmera
 * real tem exposição automática, ruído e a selfie saía no meio do giro). Os limites abriram — recusar o dono é pior
 * que deixar passar um parecido (a selfie já é viva: piscar e virar) — e passa se UMA das medidas for muito boa.
 */
export const LIMITE_DE_FORMA = 0.05;
export const LIMITE_DE_APARENCIA = 0.5;
/**
 * Aparência muito boa compensa a forma (que estraga com expressão). A FORMA SOZINHA NÃO BASTA: em 24/12, com fotos
 * reais, três pessoas diferentes deram 0,027–0,038 entre si — a forma de osso não separa gente.
 */
const APARENCIA_FORTE = 0.72;
export interface Rosto { forma: number[][]; retrato: Float32Array }
export const rostoDe = (c: HTMLCanvasElement, p: [number, number, number][]): Rosto => ({ forma: assinatura(p), retrato: retratoNormalizado(c, p) });
export function mesmaPessoa(a: Rosto, b: Rosto): { ok: boolean; forma: number; aparencia: number } {
  const forma = distanciaDeForma(a.forma, b.forma), aparencia = correlacao(a.retrato, b.retrato);
  const ok = (forma <= LIMITE_DE_FORMA && aparencia >= LIMITE_DE_APARENCIA) || (aparencia >= APARENCIA_FORTE && forma <= 0.07);
  return { ok, forma, aparencia };
}

// ── prova de vida ──────────────────────────────────────────────────────────────────────────────────
/** Passos da selfie viva: piscar, virar pra um lado, virar pro outro, de frente (a foto da conferência sai daqui). */
export type PassoDeVida = 'piscar' | 'virar1' | 'virar2' | 'frente' | 'pronto';
export interface ProvaDeVida { passo: PassoDeVida; fechou: boolean; lado: number; firmes: number; ultimo?: { yaw: number; pitch: number } }
export const provaNova = (): ProvaDeVida => ({ passo: 'piscar', fechou: false, lado: 0, firmes: 0 });
/** Quadros seguidos de frente e PARADO antes da selfie da conferência (sem isso ela saía no meio do giro, borrada). */
export const FIRMES_DA_SELFIE = 5;
/** Avança a prova com um quadro do vídeo. Devolve true quando este quadro é a selfie de frente final. */
export function avancarProva(p: ProvaDeVida, m: Medida): boolean {
  if (!m.pontos) return false;
  if (p.passo === 'piscar') { if (m.piscada > 0.6) p.fechou = true; else if (p.fechou && m.piscada < 0.25) p.passo = 'virar1'; return false; }
  if (p.passo === 'virar1') { if (Math.abs(m.yaw) > 18) { p.lado = Math.sign(m.yaw); p.passo = 'virar2'; } return false; }
  if (p.passo === 'virar2') { if (Math.sign(m.yaw) === -p.lado && Math.abs(m.yaw) > 18) p.passo = 'frente'; return false; }
  if (p.passo === 'frente') {
    const deFrente = Math.abs(m.yaw) < 8 && Math.abs(m.pitch) < 12 && m.piscada < 0.4 && m.ok;
    const parado = !!p.ultimo && Math.abs(m.yaw - p.ultimo.yaw) < 2.5 && Math.abs(m.pitch - p.ultimo.pitch) < 2.5;
    p.firmes = deFrente && (parado || p.firmes === 0) ? p.firmes + 1 : 0;
    p.ultimo = { yaw: m.yaw, pitch: m.pitch };
    if (p.firmes >= FIRMES_DA_SELFIE) { p.passo = 'pronto'; return true; }
  }
  return false;
}
