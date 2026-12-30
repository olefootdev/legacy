/** A capa do "Resenha" em PNG, feita no aparelho: só arte do jogo, sem foto e sem o nome a giz. */
import { L } from '@/i18n/L';
import type { Capitulo } from './capitulos';
import { arte } from './Palco';

const carregar = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

export async function desenharCapa(c: Capitulo, clube: string, placar: string): Promise<string> {
  const [img] = await Promise.all([carregar(arte(`cena-${c.n}`)), document.fonts?.load('80px Anton').catch(() => undefined)]);
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1350;
  const g = cv.getContext('2d')!;
  const fonte = (px: number) => { g.font = `400 ${px}px Anton, Impact, sans-serif`; };
  g.fillStyle = '#E9E2D0'; g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = '#0D0D0C'; g.textBaseline = 'top';
  fonte(118); g.fillText('RESENHA', 60, 44);
  fonte(38); g.textAlign = 'right'; g.fillText(`CAP. ${c.n} · ${c.lugar.toUpperCase()}`, 1020, 122); g.textAlign = 'left';
  g.fillRect(60, 192, 960, 8);
  fonte(96);
  const linhas: string[] = [];
  for (const p of c.capa.split(' ')) { const t = linhas.length ? `${linhas[linhas.length - 1]} ${p}` : p; if (linhas.length && g.measureText(t).width <= 960) linhas[linhas.length - 1] = t; else linhas.push(p); }
  let y = 226;
  for (const l of linhas) { g.fillText(l, 60, y); y += 108; }
  y += 14;
  const alto = 1130 - y;
  if (img) {
    const larg = (img.height * 960) / alto;
    const sx = Math.max(0, Math.min(img.width - larg, img.width * 0.5 - larg / 2));
    g.filter = 'grayscale(1) contrast(1.25)';
    g.globalCompositeOperation = 'multiply';
    g.drawImage(img, sx, 0, Math.min(larg, img.width), img.height, 60, y, 960, alto);
    g.filter = 'none'; g.globalCompositeOperation = 'source-over';
  } else g.fillRect(60, y, 960, alto);
  g.fillStyle = '#F2E61E'; g.fillRect(60, 1160, 960, 130);
  g.fillStyle = '#0D0D0C';
  // Nome comprido perde a última palavra, nunca meia palavra.
  let nome = clube.toUpperCase().trim();
  while (nome.length > 22 && nome.includes(' ')) nome = nome.replace(/ \S+$/, '').replace(/ (DE|DO|DA|DOS|DAS|E)$/, '');
  const pe = `${nome.slice(0, 22)}  ${placar}`;
  let px = 56; fonte(px);
  while (g.measureText(pe).width > 680 && px > 34) fonte(px -= 2);
  g.fillText(pe, 90, 1190 + (56 - px) / 2);
  fonte(30); g.textAlign = 'right'; g.fillText('GAME.OLEFOOT.AI', 990, 1212); g.textAlign = 'left';
  return cv.toDataURL('image/png');
}
export const textoDaCapa = (c: Capitulo, clube: string) => L(`${c.capa} O ${clube} passou por ${c.chefe} no 9 de Respeito. https://game.olefoot.ai`, `${c.capa} ${clube} got past ${c.chefe} in 9 of Respect. https://game.olefoot.ai`);
