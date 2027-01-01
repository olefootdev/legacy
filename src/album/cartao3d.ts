/** O motor do card holográfico (WebGL2): monta as texturas de um card e pinta um quadro. Sem estado de tela. */
import { L, LOCALE } from '@/i18n/L';
import { TOTAL, type VitoriaDoCapitulo } from '@/historia/historia';
import { arte } from '@/historia/Palco';
import { edicaoDe, LUGANO, type Edicao } from './album';
import type { CartaNumerada, Estampa } from './cartaNumerada';
import { fichaDoCard } from './ficha';
import { nomeDaHabilidade, nomeDoAtributo, versoDoLugano, type Atributo } from './lugano';
import { CARD, VERTICE } from './shader';

export interface CardPraPintar { n: number; nivel: 1 | 2 | 3 | 4; vitoria?: VitoriaDoCapitulo; missao: boolean; /** Costas lisas: ainda não foi virado. */ fechado?: boolean; /** Carta VENDIDA, numerada (docs/CARTAS-NA-SOLANA.md): ela joga, então o verso não diz que é lembrança. */ edicao?: { total: number; linha: string }; /** Carta numerada de qualquer jogador, lida do arquivo dele: manda no lugar de `n` e `nivel`. */ carta?: CartaNumerada; }
export interface Pose { ry: number; rx: number; t: number; brilho?: number; }
export interface Motor { mostrar(c: CardPraPintar): Promise<boolean>; pintar(p: Pose, larg: number, alt: number): void; destruir(): void; }

export const nomeDaEdicao = (ed: Edicao) => [L('Prata', 'Silver'), L('Ouro', 'Gold'), 'Celeste', L('Rara', 'Rare')][ed - 1]!;
export const nomeDoNivelDoCard = (n: number, nivel: 1 | 2 | 3 | 4) => nomeDaEdicao(edicaoDe(n, nivel));
const edDe = (c: CardPraPintar): Edicao => c.carta?.ed ?? edicaoDe(c.n, c.nivel);
const ESTAMPA_DO_LUGANO: Record<Edicao, Estampa> = { 1: 'faixas', 2: 'raio', 3: 'sol', 4: 'listras' };

const PALETA = {
  1: { base: '#c9cbd0', risco: '#f4f5f7', faceta: '255,255,255', placa: '#eee9df', topo: '#eee9df', costas: '#d5d7dc' },
  2: { base: '#c9a13b', risco: '#f7dc8c', faceta: '0,0,0', placa: '#e0b440', topo: '#f2d27a', costas: '#d8ad3f' },
  3: { base: '#4f9edb', risco: '#dff1ff', faceta: '255,255,255', placa: '#8fcbf7', topo: '#eaf6ff', costas: '#86c3ee' },
  4: { base: '#2b357f', risco: '#8896ec', faceta: '255,255,255', placa: '#f2cf2c', topo: '#f2cf2c', costas: '#f1d848' },
} as const;
const PRETO = '#0d0d0c', PAPEL = '#eee9df', W = 1050, H = 1500;
type P2 = readonly [number, number];
type Ctx = CanvasRenderingContext2D;

const tela = (w = W, h = H): Ctx => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d')!; };
const caminho = (x: Ctx, pts: readonly P2[]) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); };
const poli = (x: Ctx, pts: readonly P2[], cor: string) => { x.fillStyle = cor; caminho(x, pts); x.fill(); };
const chanfro = (x: number, y: number, w: number, h: number, c: number): P2[] => [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]];
const caber = (x: Ctx, s: string, fonte: string, px: number, max: number) => { do { x.font = `400 ${px}px ${fonte}`; px -= 3; } while (x.measureText(s).width > max && px > 20); };
const VOZ = '"Pirata One", serif', IMPACTO = 'Anton, Impact, sans-serif';

const imagens = new Map<string, Promise<HTMLImageElement>>();
function carregar(src: string): Promise<HTMLImageElement> {
  let p = imagens.get(src);
  if (!p) {
    p = new Promise((ok, erro) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => { imagens.delete(src); erro(new Error(src)); }; i.src = src; });
    imagens.set(src, p);
  }
  return p;
}
/** O desenho numa cor só (o 9 e o nome da marca são máscaras). */
function tinta(img: CanvasImageSource, w: number, h: number, cor: string, corte?: [number, number, number, number]): HTMLCanvasElement {
  const x = tela(w, h);
  if (corte) x.drawImage(img, ...corte, 0, 0, w, h); else x.drawImage(img, 0, 0, w, h);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = cor; x.fillRect(0, 0, w, h);
  return x.canvas;
}
/** Só o número, sem o resto do selo. */
const nove = (img: HTMLImageElement, cor: string) => tinta(img, 386, 577, cor, [193, 206, 195, 417]);
const marcaDe = (img: HTMLImageElement, cor: string, h: number) => tinta(img, Math.round(h * 947.9 / 178.6), h, cor);

/** Devolve a moldura e o mapa de metal dela (r = brilha, g = ângulo da faceta, b = inclinação). */
function moldura(nivel: Edicao, marca: HTMLImageElement): [HTMLCanvasElement, HTMLCanvasElement] {
  const cor = PALETA[nivel], x = tela(), y = tela();
  x.fillStyle = cor.base; x.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
  const J: P2[] = [[109, 190], [109, 330], [109, 640], [109, 950], [109, 1090], [230, 1190], [525, 1190], [820, 1190], [941, 1090], [941, 950], [941, 640], [941, 330], [941, 190], [820, 112], [525, 112], [230, 112]];
  const X: P2[] = [[0, 0], [0, 260], [0, 560], [0, 1010], [0, 1240], [120, 1500], [525, 1500], [930, 1500], [1050, 1240], [1050, 1010], [1050, 560], [1050, 260], [1050, 0], [790, 0], [430, 0], [180, 0]];
  const mapa = (v: number) => `rgb(255,${Math.round(v * 255)},${Math.round(((v * 7.3) % 1) * 255)})`;
  const luz = (v: number) => `rgba(${cor.faceta},${v})`;
  J.forEach((j, k) => {
    const q = (k + 1) % J.length, a = (k * 0.381) % 1, b = (k * 0.618) % 1, j2 = J[q]!, x1 = X[k]!, x2 = X[q]!;
    const m: P2 = [(j[0] + x2[0]) / 2, (j[1] + x2[1]) / 2];
    poli(y, [j, j2, m], mapa(a)); poli(y, [j2, x2, m], mapa((a + 0.27) % 1)); poli(y, [x2, x1, m], mapa((a + 0.52) % 1)); poli(y, [x1, j, m], mapa((a + 0.75) % 1));
    poli(x, [j, j2, m], luz(b * 0.22)); poli(x, [x2, x1, m], luz(0.1 + b * 0.16));
    // A linha da lapidação cobre a emenda das facetas (lá o ângulo se mistura e pontilha).
    for (const [p, r] of [[x1, m], [m, j2], [j, m], [m, x2], [j, x1]] as const) {
      x.strokeStyle = cor.risco; x.lineWidth = 3; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(r[0], r[1]); x.stroke();
      y.globalCompositeOperation = 'multiply'; y.strokeStyle = '#40ffff'; y.lineWidth = 5; y.beginPath(); y.moveTo(p[0], p[1]); y.lineTo(r[0], r[1]); y.stroke(); y.globalCompositeOperation = 'source-over';
    }
  });
  for (const [c, m, l] of [[22, 78, 5], [40, 86, 2]] as const) { x.strokeStyle = PRETO; x.lineWidth = l; caminho(x, chanfro(c, c, W - 2 * c, H - 2 * c, m)); x.stroke(); }
  for (const z of [x, y]) {
    const c = z === x ? PRETO : '#000';
    poli(z, [[70, 104], [104, 70], [330, 70], [296, 118], [70, 118]], c); poli(z, [[980, 104], [946, 70], [800, 70], [834, 118], [980, 118]], c);
  }
  x.drawImage(marcaDe(marca, cor.topo, 32), 112, 78);
  x.fillStyle = cor.topo; x.font = `400 34px ${IMPACTO}`; x.textAlign = 'right'; x.fillText('2027', W - 116, 109);
  return [x.canvas, y.canvas];
}

function placa(card: CardPraPintar): HTMLCanvasElement {
  const { n, nivel, carta } = card, edicao = carta ?? card.edicao;
  const x = tela(), am = PALETA[edDe(card)].placa, c = carta ? { ...carta, selo: '' } : fichaDoCard(n, nivel);
  poli(x, chanfro(70, 1158, 910, 226, 44), am); poli(x, chanfro(78, 1166, 894, 210, 40), PRETO);
  poli(x, [[122, 1166], [286, 1166], [286, 1376], [118, 1376], [78, 1336], [78, 1206]], am);
  x.textAlign = 'center'; x.fillStyle = PRETO; x.font = `400 160px ${IMPACTO}`; x.fillText(c.letra, 184, 1336);
  x.textAlign = 'left'; x.fillStyle = PAPEL; caber(x, c.nome, VOZ, 122, 630); x.fillText(c.nome, 318, 1276);
  const linha = (edicao?.linha ?? c.linha).toUpperCase(), selo = edicao ? L(`EDIÇÃO DE ${edicao.total.toLocaleString(LOCALE)}`, `EDITION OF ${edicao.total.toLocaleString(LOCALE)}`) : c.selo;
  x.fillStyle = am; caber(x, linha, IMPACTO, 42, 630); x.fillText(linha, 320, 1352);
  x.font = `400 40px ${IMPACTO}`; x.textAlign = 'center';
  const l = x.measureText(selo).width + 70;
  poli(x, chanfro(525 - l / 2, 1394, l, 62, 16), PRETO); x.fillStyle = am; x.fillText(selo, 525, 1441);
  return x.canvas;
}

function quebrar(x: Ctx, texto: string, max: number): string[] {
  const linhas: string[] = []; let atual = '';
  for (const p of texto.split(' ')) { const t = atual ? `${atual} ${p}` : p; if (atual && x.measureText(t).width > max) { linhas.push(atual); atual = p; } else atual = t; }
  return [...linhas, atual];
}

/** O desenho do fundo do verso. No Lugano: a faixa do São Paulo, as listras do Fenerbahçe, o raio do Xerife, o sol do Uruguai. */
function estampa(x: Ctx, qual: Estampa) {
  x.save(); caminho(x, chanfro(40, 40, W - 80, H - 80, 80)); x.clip(); x.fillStyle = PRETO; x.globalAlpha = 0.09;
  if (qual === 'faixas') { x.fillRect(0, 196, W, 70); x.fillRect(0, 292, W, 130); }
  else if (qual === 'listras') for (let i = 0; i < 5; i++) x.fillRect(40 + i * 216, 0, 108, H);
  else if (qual === 'raio') for (const d of [0, 420, 840]) poli(x, [[620, d - 120], [1000, d - 120], [760, d + 190], [980, d + 190], [430, d + 700], [610, d + 290], [420, d + 290]], PRETO);
  else if (qual === 'diagonais') for (let i = -4; i < 6; i++) poli(x, [[i * 260, H], [i * 260 + 110, H], [i * 260 + 760, 0], [i * 260 + 650, 0]], PRETO);
  else for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, b = a + Math.PI / 16; poli(x, [[790, 250], [790 + 2000 * Math.cos(a), 250 + 2000 * Math.sin(a)], [790 + 2000 * Math.cos(b), 250 + 2000 * Math.sin(b)]], PRETO); }
  x.restore();
}

/** O verso da carta que joga: o que aquela fase É no jogo. Na carta vendida e na lembrança do Álbum, só muda o rodapé. */
function costasDaCarta(card: CardPraPintar, marca: HTMLImageElement): HTMLCanvasElement {
  const { n, nivel, carta } = card, edicao = carta ?? card.edicao;
  const x = tela(), ed = edDe(card), v = carta?.verso ?? versoDoLugano(ed), cor = PALETA[ed].costas;
  const escreve = (s: string, px: number, max: number, a: number, b: number, c = PRETO, fonte = IMPACTO, lado: CanvasTextAlign = 'left') => { x.fillStyle = c; x.textAlign = lado; caber(x, s, fonte, px, max); x.fillText(s, a, b); };
  x.fillStyle = cor; x.fillRect(0, 0, W, H); estampa(x, carta?.estampa ?? ESTAMPA_DO_LUGANO[ed]);
  x.strokeStyle = PRETO; x.lineWidth = 8; caminho(x, chanfro(40, 40, W - 80, H - 80, 80)); x.stroke();
  x.drawImage(marcaDe(marca, PRETO, 52), 110, 104);
  escreve(nomeDaEdicao(ed).toUpperCase(), 52, 300, W - 110, 152, PRETO, IMPACTO, 'right');
  // Quem ele é nesta fase, com a camisa dela.
  escreve(carta?.linha ?? fichaDoCard(n, nivel).linha, 168, 620, 106, 322, PRETO, VOZ);
  escreve(v.onde.toUpperCase(), 50, 620, 110, 396);
  escreve(String(v.camisa), 250, 200, W - 110, 396, PRETO, IMPACTO, 'right');
  // Força e estilo.
  poli(x, chanfro(100, 436, 850, 186, 30), PRETO); poli(x, [[130, 446], [330, 446], [330, 612], [130, 612], [110, 592], [110, 466]], cor);
  escreve(String(v.forca), 128, 200, 220, 568, PRETO, IMPACTO, 'center'); escreve(L('FORÇA INICIAL', 'STARTING RATING'), 28, 184, 220, 602, PRETO, IMPACTO, 'center');
  escreve(v.tipo, 92, 570, 358, 530, cor, VOZ); escreve(v.feito.toUpperCase(), 40, 570, 360, 590, PAPEL);
  // Os três atributos que definem a fase.
  v.marca.forEach((a, i) => {
    const q = 100 + i * 290; x.strokeStyle = PRETO; x.lineWidth = 6; caminho(x, chanfro(q + 3, 651, 264, 164, 24)); x.stroke();
    escreve(String(v.attrs[a]), 108, 240, q + 135, 758, PRETO, IMPACTO, 'center'); escreve(nomeDoAtributo(a).toUpperCase(), 38, 240, q + 135, 802, PRETO, IMPACTO, 'center');
  });
  // Os outros dez, em barras.
  (Object.keys(v.attrs) as Atributo[]).filter((a) => !v.marca.includes(a)).forEach((a, i) => {
    const q = i % 2 ? 545 : 110, y = 876 + Math.floor(i / 2) * 62;
    escreve(nomeDoAtributo(a).toUpperCase(), 40, 300, q, y); escreve(String(v.attrs[a]), 46, 80, q + 395, y, PRETO, IMPACTO, 'right');
    x.globalAlpha = 0.2; x.fillRect(q, y + 9, 395, 8); x.globalAlpha = 1; x.fillRect(q, y + 9, 395 * (v.attrs[a] / 100), 8);
  });
  // Habilidades que disparam na partida, e o que ele dá ao time.
  escreve(L('HABILIDADES', 'SKILLS'), 30, 300, 110, 1196);
  const bonus = `${v.time[0]} +${v.time[1]}`.toUpperCase();
  x.font = `400 42px ${IMPACTO}`;
  const lb = x.measureText(bonus).width + 44, nomes = v.habilidades.map((h) => nomeDaHabilidade(h).toUpperCase());
  let px = 46; do { px -= 2; x.font = `400 ${px}px ${IMPACTO}`; } while (nomes.reduce((t, s) => t + x.measureText(s).width + 44, 0) > 830 - lb - 24 && px > 20);
  let q = 110;
  for (const s of nomes) { x.font = `400 ${px}px ${IMPACTO}`; const l = x.measureText(s).width + 32; poli(x, chanfro(q, 1208, l, 66, 14), PRETO); x.fillStyle = cor; x.textAlign = 'center'; x.fillText(s, q + l / 2, 1241 + px * 0.37); q += l + 12; }
  escreve(L('NO TIME', 'FOR THE TEAM'), 30, lb, 940 - lb, 1196);
  x.strokeStyle = PRETO; x.lineWidth = 5; caminho(x, chanfro(940 - lb, 1210, lb, 62, 14)); x.stroke(); escreve(bonus, 42, lb, 940 - lb / 2, 1257, PRETO, IMPACTO, 'center');
  escreve(v.frase, 64, 830, 110, 1352, PRETO, VOZ);
  const total = edicao?.total.toLocaleString(LOCALE);
  escreve(edicao ? L(`${total} CARTAS NUMERADAS. NUNCA MAIS QUE ISSO.`, `${total} NUMBERED CARDS. NEVER MORE.`) : L('LEMBRANÇA DO ÁLBUM. ESTA NÃO ENTRA EM CAMPO.', 'ALBUM KEEPSAKE. THIS ONE DOES NOT PLAY.'), 34, 800, 525, 1420, PRETO, IMPACTO, 'center');
  return x.canvas;
}

function costas({ n, nivel, vitoria, missao, fechado }: CardPraPintar, marca: HTMLImageElement, img9: HTMLImageElement): HTMLCanvasElement {
  const x = tela(), c = fichaDoCard(n, nivel);
  x.fillStyle = PALETA[edicaoDe(n, nivel)].costas; x.fillRect(0, 0, W, H);
  x.strokeStyle = PRETO; x.lineWidth = 8; caminho(x, chanfro(40, 40, W - 80, H - 80, 80)); x.stroke();
  if (fechado) {
    x.drawImage(tinta(img9, 596, 842, PRETO), 90, 135, 870, 1229);
    return x.canvas;
  }
  x.globalAlpha = 0.1; x.drawImage(nove(img9, PRETO), 215, 250, 620, 926); x.globalAlpha = 1;
  x.fillStyle = PRETO; x.drawImage(marcaDe(marca, PRETO, 64), 110, 120);
  x.font = `400 56px ${IMPACTO}`; x.textAlign = 'right'; x.fillText(nomeDoNivelDoCard(n, nivel).toUpperCase(), W - 110, 178); x.textAlign = 'left';
  caber(x, c.nome, VOZ, 190, 830); x.fillText(c.nome, 110, 430);
  x.font = `400 50px ${IMPACTO}`;
  let y = 520;
  for (const l of quebrar(x, c.quem.toUpperCase(), 830)) { x.fillText(l, 112, y); y += 64; }
  const fim = L('LEMBRANÇA. NÃO MUDA A FORÇA DO TIME.', 'A KEEPSAKE. IT DOES NOT CHANGE TEAM STRENGTH.');
  x.font = `400 86px ${VOZ}`; y = Math.max(y + 90, 760);
  for (const l of quebrar(x, c.capa.charAt(0) + c.capa.slice(1).toLocaleLowerCase(LOCALE), 830)) { x.fillText(l, 110, y); y += 88; }
  x.fillRect(110, 1050, 830, 6);
  if (vitoria) {
    const dia = vitoria.dia.slice(0, 10).split('-'), quando = L(`${dia[2]}/${dia[1]}/${dia[0]}`, `${dia[1]}/${dia[2]}/${dia[0]}`);
    x.font = `400 64px ${IMPACTO}`; x.fillText(L('VENCIDO', 'BEATEN'), 110, 1140); x.textAlign = 'right';
    x.fillText(`${vitoria.gf} × ${vitoria.gc}${vitoria.pen ? L(' PÊN.', ' PEN.') : ''}`, W - 110, 1140);
    x.font = `400 44px ${IMPACTO}`; x.fillText(quando, W - 110, 1210); x.textAlign = 'left'; x.fillText(missao ? L('MISSÃO FEITA', 'MISSION DONE') : L('MISSÃO ABERTA', 'MISSION OPEN'), 110, 1210);
  }
  caber(x, fim, IMPACTO, 40, 680); x.fillText(fim, 110, 1370); x.textAlign = 'right'; x.font = `400 40px ${IMPACTO}`; x.fillText(`${n} / ${TOTAL}`, W - 110, 1370);
  return x.canvas;
}

function cenario(img: HTMLImageElement | HTMLCanvasElement, foco: number): HTMLCanvasElement {
  const x = tela(720, 900), lado = Math.min(img.width, img.height * 0.8);
  x.drawImage(img, (img.width - lado) * foco, 0, lado, img.height, 0, 0, 720, 900);
  return x.canvas;
}

/** `null` quando o aparelho não tem WebGL2: a tela mostra a ilustração parada. */
export function criarMotor(canvas: HTMLCanvasElement, guardarQuadro = false): Motor | null {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: guardarQuadro });
  if (!gl) return null;
  const prog = gl.createProgram()!;
  for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, CARD]] as const) {
    const s = gl.createShader(tipo)!; gl.shaderSource(s, fonte); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('[album] shader', gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const u = { R: U('R'), T: U('T'), tier: U('tier'), M: U('M'), base: U('base'), brilho: U('brilho'), solto: U('solto') };
  ['bg', 'pl', 'nv', 'fr', 'fo', 'pt', 'bk'].forEach((n, i) => gl.uniform1i(U(n), i));
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  let texturas: WebGLTexture[] = [], pedido = 0, pronto = false, morto = false;

  const textura = (img: TexImageSource, vez: number) => {
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + vez); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, vez === 5);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  };

  return {
    async mostrar(c) {
      const vez = ++pedido, ed = edDe(c), f = c.carta ? { pessoa: c.carta.pessoa, cena: c.carta.cena, foco: 0.5, solto: true } : fichaDoCard(c.n, c.nivel);
      // No arquivo do jogador a arte é um endereço; nos cards do Álbum, um nome em /historia-arte. Sem arte ainda, sai só a moldura.
      const imagem = (s?: string) => (!s ? Promise.resolve(tela(8, 8).canvas) : carregar(c.carta ? s : arte(s)));
      const [cena, pessoa, img9, marca] = await Promise.all([
        imagem(f.cena), imagem(f.pessoa), carregar('/brand/2027/nove-de-respeito.png'), carregar('/brand/olefoot-yellow-01.svg'),
        document.fonts?.load('80px Anton').catch(() => undefined), document.fonts?.load('80px "Pirata One"').catch(() => undefined),
      ]);
      if (morto || vez !== pedido) return false;
      texturas.forEach((t) => gl.deleteTexture(t));
      const [fr, fo] = moldura(ed, marca);
      texturas = [cenario(cena, f.foco), pessoa, nove(img9, '#fff'), fr, fo, placa(c), c.carta || (c.n === LUGANO && !c.fechado) ? costasDaCarta(c, marca) : costas(c, marca, img9)].map(textura);
      const b = PALETA[ed].base;
      gl.uniform1f(u.tier, ed); gl.uniform1f(u.solto, f.solto ? 1 : 0); gl.uniform3f(u.base, ...([1, 3, 5].map((k) => parseInt(b.slice(k, k + 2), 16) / 255) as [number, number, number]));
      pronto = true;
      return true;
    },
    pintar({ ry, rx, t, brilho = 0 }, larg, alt) {
      if (!pronto || morto) return;
      if (canvas.width !== larg || canvas.height !== alt) { canvas.width = larg; canvas.height = alt; }
      const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
      gl.uniformMatrix3fv(u.M, false, [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]);
      gl.viewport(0, 0, larg, alt); gl.uniform2f(u.R, larg, alt); gl.uniform1f(u.T, t); gl.uniform1f(u.brilho, brilho);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destruir() { morto = true; texturas.forEach((t) => gl.deleteTexture(t)); texturas = []; },
  };
}

/** Fotos dos cards (grade do Álbum e WhatsApp): uma tela só para todas, um card por vez. */
let estudio: { cv: HTMLCanvasElement; m: Motor } | null = null;
let fila: Promise<unknown> = Promise.resolve();
const fotos = new Map<string, Promise<string | null>>();
export function fotoDoCard(c: CardPraPintar, larg = 480, alt = 680, verso = false): Promise<string | null> {
  const chave = JSON.stringify([c, larg, alt, verso, LOCALE]);
  let p = fotos.get(chave);
  if (!p) {
    p = fila.then(async () => {
      if (!estudio) {
        const cv = document.createElement('canvas'), m = criarMotor(cv, true);
        if (!m) return null;
        cv.addEventListener('webglcontextlost', () => { estudio = null; });
        estudio = { cv, m };
      }
      const { cv, m } = estudio;
      await m.mostrar(c);
      m.pintar(verso ? { ry: Math.PI, rx: 0, t: 1.2 } : { ry: c.fechado ? Math.PI - 0.2 : -0.24, rx: 0.05, t: 1.2 }, larg, alt);
      return estudio ? cv.toDataURL('image/webp', 0.9) : null;
    }).catch(() => null);
    fila = p; fotos.set(chave, p);
    void p.then((v) => { if (!v) fotos.delete(chave); });
  }
  return p;
}

/** A imagem para mandar no WhatsApp (1080×1350): o card sobre o asfalto, com a chamada embaixo. */
export async function imagemDoCard(c: CardPraPintar): Promise<string> {
  const foto = await fotoDoCard({ ...c, fechado: false }, 840, 1150);
  if (!foto) throw new Error('sem card');
  const x = tela(1080, 1350), img = await carregar(foto);
  const g = x.createRadialGradient(540, 560, 60, 540, 560, 760); g.addColorStop(0, '#34312a'); g.addColorStop(1, PRETO);
  x.fillStyle = g; x.fillRect(0, 0, 1080, 1350); x.drawImage(img, 120, 24);
  x.fillStyle = '#f2e61e'; x.fillRect(0, 1210, 1080, 140); x.fillStyle = PRETO; x.font = `400 54px ${IMPACTO}`;
  x.fillText(L('9 DE RESPEITO', '9 OF RESPECT'), 60, 1300); x.textAlign = 'right'; x.fillText('GAME.OLEFOOT.AI', 1020, 1300);
  imagens.delete(foto);
  return x.canvas.toDataURL('image/jpeg', 0.92);
}
