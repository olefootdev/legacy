/**
 * CREATE YOUR PLAYER — API do gerador (a conta está em gerarRosto.ts, transcrição do e5 dos Genesis).
 * Tudo roda no aparelho: a foto entra como canvas e sai como forma + textura + cabelo. Nada vai pra rede.
 */
import { PASTA_CORPO } from '@/player-lab/character/corpoBase';
import { simplificarCabelo, type CabeloGerado } from './cabeloLeve';
import { detectorDeImagem } from './deteccao';
import { corPorId, receitaDoEstilo } from './estilos';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { gerarRostoDaFoto as gerarSemTipo, prepararBase as prepararSemTipo } from './gerarRosto';
import type { Receita } from './estilos';

// gerarRosto.ts é a transcrição sem tipos do e5: aqui ganha a assinatura.
type Progresso = (f: number) => void;
interface Saida { forma: Float32Array; normal: Float32Array; tom: { tom: number[]; olhos: number[][]; palp: number[] }; tex: HTMLCanvasElement; cabelo: CabeloGerado; medida: { pele: [number, number, number]; largura: number } }
const prepararBase = prepararSemTipo as unknown as (det: FaceLandmarker, pasta: string, L: number, p?: Progresso) => Promise<unknown>;
const gerarRostoDaFoto = gerarSemTipo as unknown as (det: FaceLandmarker, base: unknown, foto: HTMLCanvasElement, cf: Receita, cp: number[], semente: number, p?: Progresso) => Promise<Saida>;

export interface RostoGerado {
  forma: Float32Array; normal: Float32Array;
  tom: { tom: number[]; olhos: number[][]; palp: number[] };
  textura: HTMLCanvasElement;
  cabelo: CabeloGerado; cabeloMeio: CabeloGerado; cabeloLeve: CabeloGerado;
  /** Pele medida na foto (sRGB 0–1). */
  pele: [number, number, number];
}
export interface Escolhas { estilo: string; barba: string; cor: string; /** 1 = o tom medido; 0,8–1,2 */ pele: number }

let base: Promise<unknown> | null = null;
/** A cabeça do JOHN preparada (uma vez por sessão; ~2–6 s). Pode começar enquanto a pessoa tira as fotos. */
export function prepararGerador(progresso?: (f: number) => void): Promise<unknown> {
  return (base ??= detectorDeImagem().then((det) => prepararBase(det, PASTA_CORPO, 1024, progresso)).catch((e) => { base = null; throw e; }));
}

/** Semente das mechas a partir do id do jogador (o mesmo jogador sai igual se gerar de novo). */
export const sementeDe = (id: string): number => { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export async function gerarRosto(frente: HTMLCanvasElement, e: Escolhas, semente: number, progresso: (f: number, etapa: [string, string]) => void = () => {}): Promise<RostoGerado> {
  progresso(0.02, ['Preparando o corpo', 'Preparing the body']);
  const b = await prepararGerador((f) => progresso(0.02 + f * 0.18, ['Preparando o corpo', 'Preparing the body']));
  const det = await detectorDeImagem();
  const cor = corPorId(e.cor).cor;
  const r = await gerarRostoDaFoto(det, b, frente, receitaDoEstilo(e.estilo, e.barba, e.pele), cor, semente, (f: number) =>
    progresso(0.2 + f * 0.7, f < 0.25 ? ['Moldando o rosto', 'Shaping the face'] : f < 0.82 ? ['Pintando a pele', 'Painting the skin'] : ['Fazendo o cabelo', 'Making the hair']));
  progresso(0.92, ['Ajustando pra partida', 'Fitting for the match']);
  const [cabeloMeio, cabeloLeve] = await Promise.all([simplificarCabelo(r.cabelo, 4200), simplificarCabelo(r.cabelo, 2200)]);
  progresso(1, ['Pronto', 'Done']);
  return { forma: r.forma, normal: r.normal, tom: r.tom, textura: r.tex, cabelo: r.cabelo, cabeloMeio, cabeloLeve, pele: r.medida.pele };
}

/**
 * A cor do cabelo na foto: a faixa logo acima da testa (ponto 10), mediana, sRGB 0–1. `null` quando a amostra é pele
 * (careca, entradas, testa alta): aí a tela começa no preto e a pessoa escolhe.
 */
export function corDoCabeloNaFoto(c: HTMLCanvasElement, p: [number, number, number][]): [number, number, number] | null {
  const x = c.getContext('2d', { willReadFrequently: true })!;
  const mediana = (cx: number, cy: number, w: number, h: number): [number, number, number] => {
    const x0 = Math.max(0, Math.round(cx - w / 2)), y0 = Math.max(0, Math.round(cy - h / 2));
    const d = x.getImageData(x0, y0, Math.max(1, Math.min(Math.round(w), c.width - x0)), Math.max(1, Math.min(Math.round(h), c.height - y0))).data;
    const l: [number, number, number][] = [];
    for (let i = 0; i < d.length; i += 4) l.push([d[i]! / 255, d[i + 1]! / 255, d[i + 2]! / 255]);
    l.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
    return l[l.length >> 1] ?? [0.1, 0.08, 0.07];
  };
  const topo = p[10]!, queixo = p[152]!, h = Math.hypot(topo[0] - queixo[0], topo[1] - queixo[1]);
  const cabelo = mediana(topo[0], topo[1] - h * 0.16, h * 0.3, h * 0.08);
  const pele = mediana((p[50]![0] + p[280]![0]) / 2, (p[50]![1] + p[280]![1]) / 2, h * 0.06, h * 0.06);
  const pareceComPele = Math.hypot(cabelo[0] - pele[0], cabelo[1] - pele[1], cabelo[2] - pele[2]) < 0.16;
  return pareceComPele ? null : cabelo;
}

/** O canvas da textura → JPEG (o que vai pro armazém do aparelho). */
export const texturaEmJpeg = (c: HTMLCanvasElement): Promise<Blob> => new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('textura não virou JPEG'))), 'image/jpeg', 0.88));
