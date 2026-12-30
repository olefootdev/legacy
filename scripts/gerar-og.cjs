/** Imagens de preview dos links (docs/HISTORIA.md), 1200×630: só letra e parede, nada de arte privada. npm run gerar:og */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..'), destino = path.join(raiz, 'public/og');
const fonte = (nome, arq, peso = 400) => `@font-face{font-family:"${nome}";font-weight:${peso};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(raiz, arq)).toString('base64')})}`;
const css = `${fonte('Pirata', 'node_modules/@fontsource/pirata-one/files/pirata-one-latin-400-normal.woff2')}${fonte('Anton', 'public/fonts/anton-latin.woff2')}${fonte('Spray', 'node_modules/@fontsource/big-shoulders-stencil-display/files/big-shoulders-stencil-display-latin-900-normal.woff2', 900)}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;color:#E9E2D0;background:#161613;position:relative}
svg{position:absolute;inset:0}.f{position:absolute;left:0;right:0;bottom:0;height:104px;background:#F2E61E;color:#0D0D0C;font:58px/104px Anton;padding:0 56px;display:flex;justify-content:space-between}.f small{font-size:32px}
.v{font-family:Pirata}.s{font-family:Spray;font-weight:900}.p{position:absolute}`;
let tijolos = ''; for (let y = 0, f = 0; y < 630; y += 48, f++) for (let x = f % 2 ? -80 : 0; x < 1200; x += 160) { const t = ((x * 7 + f * 131) % 17 + 17) % 17; tijolos += `<rect x="${x + 3}" y="${y + 3}" width="154" height="42" fill="rgb(${27 + t},${26 + t},${23 + t})"/>`; }
const pagina = (miolo, pe) => `<!doctype html><meta charset="utf8"><style>${css}</style><body><svg width="1200" height="630">${tijolos}</svg>${miolo}<div class="f"><span>${pe}</span><small>GAME.OLEFOOT.AI</small></div>`;
const paginas = {
  muro: pagina('<div class="p v" style="left:70px;top:-18px;font-size:560px;line-height:1">9</div><div class="p v" style="left:440px;top:92px;width:720px;font-size:116px;line-height:.95">Quem te ensinou a amar o jogo?</div>', 'E O TEU?'),
  segura: pagina('<div class="p s" style="left:56px;top:40px;font-size:340px;line-height:1">1×0</div><div class="p v" style="left:660px;top:92px;width:520px;font-size:130px;line-height:.92">70 minutos. Segura a bronca?</div>', 'JOGUE AGORA, SEM CONTA'),
};
for (let m = 0; m <= 20; m++) paginas[`segura-${m}`] = pagina(`<div class="p v" style="left:60px;top:40px;font-size:104px;line-height:1">Eu segurei</div><div class="p" style="left:56px;bottom:112px;display:flex;align-items:flex-end;gap:36px"><span style="font:400 340px/.98 Anton">${m}</span><span class="v" style="font-size:190px;line-height:1.12">${m === 1 ? 'minuto' : 'minutos'}</span></div>`, 'E VOCÊ?');
(async () => {
  fs.mkdirSync(destino, { recursive: true });
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  for (const [n, h] of Object.entries(paginas)) { await p.setContent(h); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(destino, `${n}.jpg`), type: 'jpeg', quality: 78 }); }
  await b.close(); console.log(Object.keys(paginas).length, 'imagens em public/og');
})();
