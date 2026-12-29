{
const $ = (i) => document.getElementById(i), P = $('palco'), calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
let cap = 0, qual = 'abertura', vez = 0, fila = [], pos = [];
const h = (t, st, html = '', at = {}) => { const x = document.createElement(t); x.style.cssText = st; if (html) x.innerHTML = html; Object.assign(x, at); P.append(x); return x; };
const an = (x, k, o) => { const a = x.animate(k, { fill: 'both', easing: 'cubic-bezier(.2,.8,.2,1)', ...o, ...(calmo ? { delay: 0, duration: 1 } : {}) }); fila.push(a); return a; };
const foto = (src, st = '') => h('img', st, '', { src: 'img/' + src + '.webp', className: 'full', alt: '' });
const txt = (st, s, f = 'g') => h('div', st, s, { className: 'txt ' + f });
const some = (x, d, t = 400) => an(x, [{ opacity: 0, transform: 'translateY(5cqw)' }, { opacity: 1, transform: 'none' }], { delay: d, duration: t });
const pinta = (x, d, t = 700) => an(x, [{ clipPath: 'inset(-10% 100% -20% -5%)' }, { clipPath: 'inset(-10% -5% -20% -5%)' }], { delay: d, duration: t, easing: 'cubic-bezier(.6,0,.2,1)' });
const treme = (d, f = 1) => an(P, [0, -7, 6, -4, 3, 0].map((v) => ({ transform: `translate(${v * f}px,${-v * f * .7}px)` })), { delay: d, duration: 320, easing: 'linear', fill: 'none' });
const escuro = (st) => h('div', 'inset:0;z-index:2;' + st);
// Pó: some sozinho e para quando a animação troca.
const po = (d, { n = 90, x = .5, y = .6, f = 1, cor = ['#F2E61E', '#E9E2D0', '#C9A13B'], sobe = 0, dur = 2400 } = {}) => {
  if (calmo) return; const eu = vez;
  setTimeout(() => { if (eu !== vez) return; const c = h('canvas', ''), g = c.getContext('2d'), W = c.width = P.clientWidth * 2, H = c.height = P.clientHeight * 2;
    const p = Array.from({ length: n }, (_, i) => { const a = Math.random() * 6.283, v = Math.random() * 9 * f; return sobe ? { x: Math.random() * W, y: H * (.5 + Math.random() * .6), vx: Math.random() * 1.6 - .4, vy: -Math.random() * 2.6 - .4, r: Math.random() * 5 + 1, c: cor[i % cor.length], q: 0 } : { x: x * W, y: y * H, vx: Math.cos(a) * v * 2.2, vy: Math.sin(a) * v - 2, r: Math.random() * 7 + 2, c: cor[i % cor.length], q: .16 }; });
    let t0; const k = (t) => { if (eu !== vez) return c.remove(); t0 ??= t; const s = (t - t0) / dur; if (s >= 1) return c.remove(); g.clearRect(0, 0, W, H); g.globalAlpha = Math.min(1, (1 - s) * 1.6); for (const o of p) { o.x += o.vx; o.y += o.vy; o.vy += o.q; if (!sobe) o.vx *= .97; g.fillStyle = o.c; g.fillRect(o.x, o.y, o.r, o.r * .7); } requestAnimationFrame(k); }; requestAnimationFrame(k); }, d);
};
const nove = (ate, st) => { const s = h('div', st, `<svg viewBox="-4 -4 201 430" style="width:100%;display:block;overflow:visible" class="nove">${D.T.map((p, i) => `<polygon points="${p}" class="${i < ate ? 'on' : 'off'}"/>`).join('')}</svg>`); return [...s.querySelectorAll('polygon')]; };

const A = {
  abertura(c) {
    const f = foto('cena-' + c.n, 'width:auto;height:112%;max-width:none;top:-6%;left:0;object-fit:fill;aspect-ratio:16/9'), W = P.clientHeight * 1.12 * 16 / 9 - P.clientWidth;
    const de = [.4, .15, .1, .05, .15, .35, .3][cap], ate = [.02, .86, .58, .42, .42, .5, .46][cap];
    an(f, [{ transform: `translateX(${-W * de}px) scale(1.06)` }, { transform: `translateX(${-W * ate}px)` }], { duration: 5000, easing: 'cubic-bezier(.3,0,.3,1)' });
    escuro('background:linear-gradient(#0D0D0C99,transparent 25%,transparent 45%,#0D0D0Cf2 82%)');
    an(h('div', 'inset:0;background:#0D0D0C;z-index:6'), [{ opacity: 1 }, { opacity: 0 }], { duration: 900 });
    some(txt('bottom:51cqw;font-size:6.500cqw;color:#F2E61E', `Capítulo ${c.n} · ${c.lugar}`), 1000);
    pinta(txt('bottom:24cqw;font-size:' + (c.nome.length > 7 ? 24 : 31) + 'cqw;line-height:.95;white-space:nowrap', c.nome, 'voz'), 1300, 900);
    some(txt('bottom:9cqw;font:400 max(4.600cqw,14px)/1.35 Inter Tight,sans-serif;color:#EEE9DF', '"' + c.frase + '"', ''), 2600, 700); po(600, { sobe: 1, n: 70, dur: 5000 }); return 5200;
  },
  chefe(c) {
    [[0, 34, -110], [33, 67, 110], [66, 100, -110]].forEach(([a, b, x], i) => { const f = foto('chefe-' + c.n, `clip-path:inset(${a}% 0 ${100 - b}% 0);object-position:50% 20%`); an(f, [{ transform: `translateX(${x}%) scale(1.3)` }, { transform: `translateX(${x * -.05}%) scale(1.3)`, offset: .55 }, { transform: 'translateX(0) scale(1)' }], { delay: 260 + i * 130, duration: 900 }); });
    an(h('div', 'inset:0;background:#F2E61E;z-index:4'), [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 0 }], { duration: 480, fill: 'both' });
    an(h('div', 'inset:0;background:#EEE9DF;z-index:4'), [{ opacity: 0 }, { opacity: .9, offset: .2 }, { opacity: 0 }], { delay: 1080, duration: 380 });
    escuro('background:linear-gradient(transparent 55%,#0D0D0Cf0 88%)'); treme(1080, 1.6); po(1080, { y: .7, f: 1.3 });
    const n = txt('bottom:20cqw;right:auto;background:#F2E61E;color:#0D0D0C;padding:1cqw 4cqw;font-size:' + Math.min(15, 150 / c.chefe.length) + 'cqw;white-space:nowrap', c.chefe);
    an(n, [{ transform: 'scale(2.6) rotate(-9deg)', opacity: 0 }, { transform: 'scale(1) rotate(-3deg)', opacity: 1 }], { delay: 1600, duration: 300, easing: 'cubic-bezier(.6,0,1,.6)' }); treme(1890);
    some(txt('bottom:8cqw;font:400 max(4.400cqw,14px)/1.3 Inter Tight,sans-serif', c.quem, ''), 2200); return 3200;
  },
  traco(c) {
    const f = foto('cena-1', 'width:auto;height:190%;max-width:none;object-fit:fill;aspect-ratio:16/9;top:-10%;left:-4%;filter:brightness(.42) grayscale(.6)'); an(f, [{ transform: 'scale(1.08)' }, { transform: 'none' }], { duration: 3200 });
    const p = nove(c.n, 'left:21%;width:58%;top:12%;z-index:3'), t = p[c.n - 1]; const ns = 'http://www.w3.org/2000/svg';
    an(t, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { delay: 700, duration: 900, easing: 'cubic-bezier(.6,0,.2,1)' });
    const b = t.getBBox(); [.25, .55, .8].forEach((k, i) => { const r = document.createElementNS(ns, 'rect'); for (const [a, v] of Object.entries({ x: b.x + b.width * k, y: b.y + b.height * .55, width: 3 + i, height: b.height * .45 + 22 + i * 13, fill: '#F2E61E', rx: 2 })) r.setAttribute(a, v); r.style.transformBox = 'fill-box'; r.style.transformOrigin = 'top'; t.parentNode.append(r); an(r, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { delay: 1500 + i * 160, duration: 1300 }); });
    po(800, { y: .45, n: 110, f: .8, cor: ['#F2E61E'] }); treme(700, .5);
    some(txt('bottom:20cqw;font-size:9cqw;text-align:center', c.n < 7 ? `${c.n} de 7` : 'O 9 está inteiro'), 1900); some(txt('bottom:9cqw;text-align:center;font:400 max(4.400cqw,14px)/1.3 Inter Tight,sans-serif', c.lugar + ' agora é seu.', ''), 2200); return 3400;
  },
  medalha(c) {
    foto('cena-' + c.n, 'filter:brightness(.22);object-position:50% 50%'); const ouro = c.n > 4;
    an(h('div', `left:-60%;top:-14%;width:220%;aspect-ratio:1;z-index:1;background:repeating-conic-gradient(${ouro ? '#C9A13B' : '#F2E61E'}2e 0 7deg,transparent 7deg 18deg);-webkit-mask:radial-gradient(#000 20%,transparent 60%);mask:radial-gradient(#000 20%,transparent 60%)`), [{ opacity: 0, transform: 'rotate(0) scale(.4)' }, { opacity: 1, transform: 'rotate(40deg) scale(1)' }], { delay: 1150, duration: 2600 });
    const m = h('img', 'left:11%;width:78%;top:15%;z-index:3', '', { src: 'img/' + c.img + '.webp', alt: '' });
    an(m, [{ transform: 'perspective(900px) translateY(-150%) rotateY(0) scale(1.5)' }, { transform: 'perspective(900px) translateY(0) rotateY(1080deg) scale(1)' }], { duration: 1200, easing: 'cubic-bezier(.5,0,.75,.6)' });
    treme(1200, 2); po(1200, { y: .52, n: 130, f: 1.5 });
    const u = `url(img/${c.img}.webp) center/100% 100% no-repeat`; const l = h('div', `left:11%;width:78%;top:15%;aspect-ratio:1;z-index:4;overflow:hidden;-webkit-mask:${u};mask:${u}`, '<i style="position:absolute;inset:-20%;background:linear-gradient(105deg,transparent 42%,#fff9 50%,transparent 58%)"></i>');
    an(l.firstChild, [{ transform: 'translateX(-80%)' }, { transform: 'translateX(80%)' }], { delay: 1600, duration: 900, easing: 'ease-in-out' });
    some(txt('bottom:35cqw;text-align:center;font-size:4.800cqw;color:' + (ouro ? '#C9A13B' : '#F2E61E'), 'Medalha conquistada'), 1700); some(txt('bottom:20cqw;text-align:center;font-size:' + Math.min(13, 190 / c.med.length) + 'cqw', c.med), 1850); some(txt('bottom:10cqw;text-align:center;font:400 max(4.400cqw,14px)/1.3 Inter Tight,sans-serif;color:#BDB8AD', c.como, ''), 2050); return 3400;
  },
  capa(c) {
    foto('cena-5', 'filter:brightness(.3);object-position:24% 50%');
    const j = h('div', 'left:7%;width:86%;top:9%;z-index:3;background:#E9E2D0;color:#0D0D0C;padding:4cqw', `<p class="g" style="font-size:10.500cqw;border-bottom:.8cqw solid;padding-bottom:1cqw;display:flex;justify-content:space-between;align-items:end">Resenha<small style="font-size:max(3.600cqw,13px)">Cap. ${c.n}</small></p><p class="g" style="font-size:${c.capa.length > 24 ? 10.5 : 13}cqw;line-height:1.02;margin:3cqw 0">${c.capa}</p><img src="img/cena-${c.n}.webp" alt="" style="width:100%;aspect-ratio:4/3;object-fit:cover;filter:grayscale(1) contrast(1.25);mix-blend-mode:multiply"><p style="font-size:max(3.900cqw,13px);line-height:1.35;margin-top:2.500cqw">${c.chefe} ${c.n === 4 ? 'saíram' : 'saiu'} de campo sem reclamar. O bairro ainda não foi dormir.</p>`);
    an(j, [{ transform: 'rotate(-740deg) scale(.05)' }, { transform: 'rotate(5deg) scale(1.08)', offset: .82 }, { transform: 'rotate(-2.500deg) scale(1)' }], { delay: 150, duration: 1250, easing: 'cubic-bezier(.3,.6,.4,1)' }); treme(1250, .8);
    some(txt('bottom:8cqw;background:#F2E61E;color:#0D0D0C;text-align:center;padding:3cqw;font-size:6.500cqw', 'Mandar pro grupo'), 1900); return 3200;
  },
  nome() {
    const H = P.clientHeight, W = P.clientWidth, w = H * 16 / 9; const cx = h('div', `top:0;left:${W / 2 - w * .4835}px;width:${w}px;height:${H}px;transform-origin:48.350% 44%`, `<img src="img/cena-7.webp" alt="" style="width:100%;height:100%"><b class="g" style="position:absolute;left:47.900%;top:37%;transform:translateX(-50%);color:#F2E61E;font-size:${H * .019}px;white-space:nowrap">Seu Nelson</b><b class="g" style="position:absolute;left:47.900%;top:39.500%;transform:translateX(-50%);color:#F2E61E;font-size:${H * .115}px;line-height:1">9</b>`);
    const [, a, b] = cx.children; an(cx, [{ transform: 'scale(1)' }, { transform: 'scale(2.300)', offset: .5 }, { transform: 'scale(2.300)', offset: .72 }, { transform: 'scale(1.050)' }], { duration: 5000, easing: 'ease-in-out' });
    pinta(a, 1900, 800); an(b, [{ opacity: 0, scale: 2 }, { opacity: 1, scale: 1 }], { delay: 2700, duration: 260 }); treme(2950, 1.2);
    escuro('background:linear-gradient(transparent 70%,#0D0D0Cf0 95%)'); an(h('div', 'inset:0;background:#0D0D0C;z-index:6'), [{ opacity: 1 }, { opacity: 0 }], { duration: 800 });
    some(txt('bottom:9cqw;text-align:center;font-size:12cqw', 'Hoje ele joga com você.', 'voz'), 4100, 700); po(3900, { sobe: 1, n: 120, dur: 5000 }); return 5600;
  },
};
const toca = (id, seq) => { vez++; const eu = vez; fila.forEach((a) => a.cancel()); fila = []; P.replaceChildren(); P.style.background = '#0D0D0C'; qual = id; if (id === 'nome') { cap = 6; }
  document.querySelectorAll('#lista button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.a === id)); document.querySelectorAll('#qual button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.c === cap));
  const c = D.caps[cap]; P.setAttribute('aria-label', document.querySelector(`[data-a=${id}] b`).textContent + ', capítulo ' + c.n + ', ' + c.nome); const t = A[id](c);
  if (seq?.length) setTimeout(() => eu === vez && toca(seq[0], seq.slice(1)), t + 700); };
$('lista').onclick = (v) => { const b = v.target.closest('button'); if (b) toca(b.dataset.a); };
$('qual').onclick = (v) => { const b = v.target.closest('button'); if (!b) return; cap = +b.dataset.c; toca(qual === 'nome' ? 'abertura' : qual); };
$('toca').onclick = () => toca(qual); $('tudo').onclick = () => toca('abertura', ['chefe', 'traco', 'medalha', 'capa', ...(cap === 6 ? ['nome'] : [])]);
new IntersectionObserver((x, o) => { if (x[0].isIntersecting) { o.disconnect(); toca('abertura'); } }, { threshold: .4 }).observe(P);
const dl = $('dlg'), di = $('di'); let g0 = null;
document.querySelector('.alb').onclick = (v) => { const b = v.target.closest('[data-m]'); if (!b) return; const m = D.meds[b.dataset.m]; di.src = 'img/' + m.i + '.webp'; di.style.transform = ''; $('dn').textContent = m.n; $('dc').textContent = m.c; $('dd').textContent = m.d + ' · para quem já joga: ' + m.s.toLowerCase(); dl.showModal(); if (!calmo) di.animate([{ transform: 'perspective(900px) rotateY(-540deg) scale(.4)' }, { transform: 'perspective(900px) rotateY(0) scale(1)' }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' }); };
di.onpointerdown = (v) => { g0 = v.clientX; di.setPointerCapture(v.pointerId); v.preventDefault(); }; di.onpointermove = (v) => { if (g0 !== null) di.style.transform = `perspective(900px) rotateY(${(v.clientX - g0) * .8}deg)`; }; di.onpointerup = di.onpointercancel = () => { g0 = null; di.style.transform = ''; };
$('df').onclick = () => dl.close(); dl.onclick = (v) => { if (v.target === dl) dl.close(); };
}
