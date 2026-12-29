/**
 * CARTÃO PRA COMPARTILHAR (Fase 5). Desenhado no próprio aparelho, num canvas,
 * só com texto e cores do jogo: nada de foto do manager nem retrato de jogador.
 */
import type { Marco } from './marcos';

const ASFALTO = '#0d0d0d';
const OURO = '#f5d400';
const PAPEL = '#f3efe6';
const MUDO = '#8a867d';

function quebrar(ctx: CanvasRenderingContext2D, texto: string, largura: number): string[] {
  const palavras = texto.split(' ');
  const linhas: string[] = [];
  let atual = '';
  for (const p of palavras) {
    const t = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(t).width > largura && atual) { linhas.push(atual); atual = p; } else atual = t;
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/** PNG (data URL) 1080×1350 do marco. */
export function desenharCartao(m: Marco, clube: string): string {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = ASFALTO;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = OURO;
  ctx.fillRect(0, 0, c.width, 18);
  ctx.fillRect(0, c.height - 18, c.width, 18);
  ctx.textBaseline = 'top';
  ctx.fillStyle = OURO;
  ctx.font = '900 64px Impact, "Arial Black", sans-serif';
  ctx.fillText('OLEFOOT', 80, 90);
  ctx.fillStyle = MUDO;
  ctx.font = '700 34px "Courier New", monospace';
  ctx.fillText(clube.toUpperCase().slice(0, 32), 80, 180);
  ctx.fillStyle = OURO;
  ctx.font = '900 220px Impact, "Arial Black", sans-serif';
  const num = m.numero.slice(0, 12);
  let tam = 220;
  while (ctx.measureText(num).width > c.width - 160 && tam > 80) { tam -= 10; ctx.font = `900 ${tam}px Impact, "Arial Black", sans-serif`; }
  ctx.fillText(num, 80, 420);
  ctx.fillStyle = PAPEL;
  ctx.font = '900 92px Impact, "Arial Black", sans-serif';
  let y = 460 + tam;
  for (const l of quebrar(ctx, m.titulo.toUpperCase(), c.width - 160).slice(0, 3)) { ctx.fillText(l, 80, y); y += 104; }
  ctx.fillStyle = MUDO;
  ctx.font = '700 40px "Courier New", monospace';
  ctx.fillText(m.linha.slice(0, 48), 80, y + 30);
  ctx.fillStyle = PAPEL;
  ctx.font = '700 36px "Courier New", monospace';
  ctx.fillText('game.olefoot.ai', 80, c.height - 120);
  return c.toDataURL('image/png');
}
