/** O card do craque em PNG (1080×1350), feito no aparelho: desenho, apelido e clube. */
import { overallFromAttributes } from '@/entities/player';
import type { PlayerEntity } from '@/entities/types';
import { L } from '@/i18n/L';
import { arteDoRosto } from './card';
import { TOTAL } from './historia';

const carregar = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

export async function desenharCard(p: PlayerEntity, clube: string, feitos: number): Promise<string> {
  const [img] = await Promise.all([carregar(arteDoRosto(p.cardDaHistoria!.rosto)), document.fonts?.load('80px Anton').catch(() => undefined), document.fonts?.load('80px "Pirata One"').catch(() => undefined)]);
  const W = 1080, H = 1350, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!, cor = feitos >= TOTAL ? '#C9A13B' : '#F2E61E';
  const caber = (t: string, fonte: string, max: number, larg: number) => { let px = max; do { g.font = `400 ${px}px ${fonte}`; px -= 4; } while (g.measureText(t).width > larg && px > 24); };
  g.fillStyle = '#141413'; g.fillRect(0, 0, W, H);
  if (img) g.drawImage(img, 0, 0, img.width, img.width * H / W * 0.92, 0, 0, W, H * 0.92);
  const d = g.createLinearGradient(0, 640, 0, 1080);
  d.addColorStop(0, '#0D0D0C00'); d.addColorStop(0.6, '#0D0D0CD9'); d.addColorStop(1, '#0D0D0C');
  g.fillStyle = d; g.fillRect(0, 640, W, H - 640);
  g.textBaseline = 'alphabetic';
  g.fillStyle = cor; g.font = '400 210px Anton, Impact, sans-serif'; g.fillText(String(Math.round(overallFromAttributes(p.attrs, p.pos))), 64, 254);
  g.fillStyle = '#EEE9DF'; g.font = '400 84px Anton, Impact, sans-serif'; g.fillText(p.pos, 68, 354);
  caber(p.name, '"Pirata One", serif', 200, W - 128); g.fillText(p.name, 64, 1052);
  for (let i = 0; i < TOTAL; i++) { g.fillStyle = i < feitos ? cor : '#34332F'; g.fillRect(64 + i * 137, 1094, 124, 24); }
  const linha = `${clube.toUpperCase()} · ${feitos >= TOTAL ? L('DONO DA CIDADE', 'OWNER OF THE CITY') : L(`${feitos} DE 7 CAPÍTULOS`, `${feitos} OF 7 CHAPTERS`)}`;
  g.fillStyle = '#EEE9DF'; caber(linha, 'Anton, Impact, sans-serif', 50, W - 128); g.fillText(linha, 64, 1192);
  g.fillStyle = cor; g.fillRect(0, 1236, W, H - 1236);
  g.fillStyle = '#0D0D0C'; g.font = '400 46px Anton, Impact, sans-serif'; g.fillText(L('9 DE RESPEITO', '9 OF RESPECT'), 64, 1312);
  g.textAlign = 'right'; g.fillText('GAME.OLEFOOT.AI', W - 64, 1312); g.textAlign = 'left';
  g.strokeStyle = cor; g.lineWidth = 16; g.strokeRect(8, 8, W - 16, H - 16);
  return cv.toDataURL('image/png');
}
export const textoDoCard = (p: PlayerEntity) => L(`${p.name} entrou no 9 de Respeito. Monta o seu card: https://game.olefoot.ai`, `${p.name} joined 9 of Respect. Make your card: https://game.olefoot.ai`);
