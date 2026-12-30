/** O cartão do Muro em PNG, feito no aparelho. O nome nunca sai daqui: vai só na imagem que a pessoa manda. */
import { L } from '@/i18n/L';

/** Parede de tijolo caiada, sempre a mesma (sem sorteio). */
function parede(g: CanvasRenderingContext2D, W: number, H: number) {
  g.fillStyle = '#161613'; g.fillRect(0, 0, W, H);
  for (let y = 0, f = 0; y < H; y += 54, f++) {
    for (let x = f % 2 ? -90 : 0; x < W; x += 180) {
      const t = ((x * 7 + f * 131) % 17 + 17) % 17;
      g.fillStyle = `rgb(${27 + t},${26 + t},${23 + t})`;
      g.fillRect(x + 3, y + 3, 174, 48);
    }
  }
}
/** Falhas no giz: risca com a cor da parede, em lugares fixos. */
function gastar(g: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number) {
  g.save(); g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) {
    const a = (i * 7919) % 9973 / 9973, b = (i * 104729) % 7907 / 7907;
    g.globalAlpha = 0.25 + (i % 5) * 0.12;
    g.fillRect(x0 + a * w, y0 + b * h, 2 + (i % 7) * 2, 1 + (i % 3));
  }
  g.restore();
}

export async function desenharCartao(nome: string): Promise<string> {
  await Promise.all([document.fonts?.load('80px Anton'), document.fonts?.load('80px "Pirata One"'), document.fonts?.load('900 80px "Big Shoulders Stencil Display"')].map((p) => p?.catch(() => undefined)));
  const W = 1080, H = 1350;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  parede(g, W, H);
  const giz = document.createElement('canvas'); giz.width = W; giz.height = H;
  const k = giz.getContext('2d')!;
  k.fillStyle = '#E9E2D0'; k.textAlign = 'center'; k.textBaseline = 'alphabetic';
  k.font = '400 700px "Pirata One", serif'; k.fillText('9', W / 2, 800);
  let px = 190;
  const N = nome.toUpperCase();
  do { k.font = `900 ${px}px "Big Shoulders Stencil Display", Impact, sans-serif`; px -= 6; } while (k.measureText(N).width > W - 130 && px > 50);
  k.fillText(N, W / 2, 1030);
  k.fillRect(65, 1068, W - 130, 9);
  gastar(k, 0, 180, W, 920);
  g.drawImage(giz, 0, 0);
  g.textAlign = 'center'; g.fillStyle = '#E9E2D0';
  g.font = '400 62px Anton, Impact, sans-serif'; g.fillText(L('MEU 9 DE RESPEITO É', 'MY 9 OF RESPECT IS'), W / 2, 130);
  g.fillStyle = '#F2E61E'; g.fillRect(0, 1180, W, 170);
  g.fillStyle = '#0D0D0C'; g.textAlign = 'left'; g.font = '400 84px Anton, Impact, sans-serif'; g.fillText(L('E O TEU?', 'AND YOURS?'), 65, 1296);
  g.textAlign = 'right'; g.font = '400 36px Anton, Impact, sans-serif'; g.fillText('GAME.OLEFOOT.AI/MURO', W - 65, 1282);
  return cv.toDataURL('image/png');
}
