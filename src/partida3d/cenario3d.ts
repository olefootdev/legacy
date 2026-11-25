/**
 * CENÁRIO DE CONFERÊNCIA — gramado e fundo de estádio à noite, desenhados em canvas (sem arquivo).
 * Serve pro laboratório do atleta: jogador se julga em cima de grama e contra refletor, não em
 * estúdio cinza (no cinza a chuteira branca e a pele clara perdem contraste e o boneco lê pior do que é).
 */
import * as THREE from 'three';

/** Fundo: arquibancada escura com refletores desfocados no alto. */
export function fundoDeEstadio(): THREE.Texture {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
  const g = cv.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#05070b'); gr.addColorStop(0.45, '#0d131c'); gr.addColorStop(0.62, '#131c22'); gr.addColorStop(1, '#0c1a10');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // público: grão fino na faixa do meio
  for (let i = 0; i < 2600; i++) {
    const y = 200 + rnd() * 110;
    g.fillStyle = `rgba(${150 + rnd() * 90 | 0},${150 + rnd() * 80 | 0},${160 + rnd() * 80 | 0},${0.03 + rnd() * 0.05})`;
    g.fillRect(rnd() * 512, y, 2, 2);
  }
  // refletores: manchas de luz desfocadas
  for (const [x, y, r, a] of [[70, 60, 90, 0.5], [200, 40, 70, 0.35], [330, 46, 80, 0.4], [455, 64, 95, 0.5], [130, 120, 40, 0.18], [395, 118, 44, 0.18]] as const) {
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(235,242,255,${a})`); rg.addColorStop(0.25, `rgba(190,210,255,${a * 0.45})`); rg.addColorStop(1, 'rgba(120,150,220,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Grama: faixas do corte + grão; repete a cada `faixa` metros. */
export function materialDeGrama(tamanho: number, faixa = 5): THREE.MeshStandardMaterial {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#2f7d32'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#286f2c'; g.fillRect(0, 256, 512, 256);
  let s = 11;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 26000; i++) {
    const c = rnd();
    g.fillStyle = c > 0.5 ? `rgba(120,190,90,${0.05 + rnd() * 0.1})` : `rgba(10,40,12,${0.05 + rnd() * 0.12})`;
    g.fillRect(rnd() * 512, rnd() * 512, 1, 2 + rnd() * 3);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(tamanho / (faixa * 2), tamanho / (faixa * 2)); t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
}
