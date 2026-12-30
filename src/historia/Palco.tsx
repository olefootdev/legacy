/**
 * O PALCO das animações aprovadas (docs/reset-2027/palco.js): abertura, chefe, traço, capa e nome.
 * Cada cena toca uma vez; um toque pula. Com "menos movimento" vira quadro parado, no fim da cena.
 */
import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import { L } from '@/i18n/L';
import { TRACOS } from '@/respeito/NoveDeRespeito';
import type { Capitulo } from './capitulos';

export type TipoDeCena = 'abertura' | 'chefe' | 'traco' | 'capa' | 'nome';
export const arte = (nome: string) => `/historia-arte/${nome}.webp`;

const DE = [0.4, 0.15, 0.1, 0.05, 0.15, 0.35, 0.3];
const ATE = [0.02, 0.86, 0.58, 0.42, 0.42, 0.5, 0.46];
const RUA = '#F2E61E', CAL = '#E9E2D0', OURO = '#C9A13B', PRETO = '#0D0D0C';
const G = 'Anton,Impact,sans-serif', VOZ = '"Pirata One",Georgia,serif', CORPO = '"Inter Tight Variable",sans-serif';

function montar(P: HTMLElement, tipo: TipoDeCena, c: Capitulo, nome9: string, calmo: boolean): { dura: number; parar: () => void } {
  const fila: Animation[] = [];
  const espera: ReturnType<typeof setTimeout>[] = [];
  let vivo = true;
  const el = <K extends keyof HTMLElementTagNameMap>(t: K, st: string, dentro: HTMLElement = P): HTMLElementTagNameMap[K] => {
    const x = document.createElement(t);
    x.style.cssText = `position:absolute;max-width:none;${st}`;
    dentro.append(x);
    return x;
  };
  const an = (x: Element, k: Keyframe[], o: KeyframeAnimationOptions) => { fila.push(x.animate(k, { fill: 'both', easing: 'cubic-bezier(.2,.8,.2,1)', ...o, ...(calmo ? { delay: 0, duration: 1 } : {}) })); };
  const foto = (n: string, st = '', dentro = P) => { const i = el('img', `inset:0;width:100%;height:100%;object-fit:cover;${st}`, dentro); i.alt = ''; i.onerror = () => { i.style.visibility = 'hidden'; }; i.src = arte(n); return i; };
  const txt = (st: string, s: string, f = G) => { const x = el('div', `left:7cqw;right:7cqw;z-index:5;color:#EEE9DF;font-family:${f};${f === G ? 'text-transform:uppercase;line-height:1.1;' : ''}${st}`); x.textContent = s; return x; };
  const some = (x: Element, delay: number, duration = 400) => an(x, [{ opacity: 0, transform: 'translateY(5cqw)' }, { opacity: 1, transform: 'none' }], { delay, duration });
  const pinta = (x: Element, delay: number, duration = 700) => an(x, [{ clipPath: 'inset(-10% 100% -20% -5%)' }, { clipPath: 'inset(-10% -5% -20% -5%)' }], { delay, duration, easing: 'cubic-bezier(.6,0,.2,1)' });
  const treme = (delay: number, f = 1) => an(P, [0, -7, 6, -4, 3, 0].map((v) => ({ transform: `translate(${v * f}px,${-v * f * 0.7}px)` })), { delay, duration: 320, easing: 'linear', fill: 'none' });
  const flash = (cor: string, delay: number, duration: number, pico: number) => an(el('div', `inset:0;background:${cor};z-index:4`), [{ opacity: 0 }, { opacity: pico, offset: 0.18 }, { opacity: 0 }], { delay, duration });
  const preto = (duration: number) => an(el('div', `inset:0;background:${PRETO};z-index:6`), [{ opacity: 1 }, { opacity: 0 }], { duration });

  const po = (quando: number, { n = 90, x = 0.5, y = 0.6, f = 1, cor = [RUA, CAL, OURO], sobe = false, dur = 2400 } = {}) => {
    if (calmo) return;
    espera.push(setTimeout(() => {
      if (!vivo) return;
      const cv = el('canvas', 'inset:0;width:100%;height:100%;z-index:9;pointer-events:none');
      const g = cv.getContext('2d');
      const W = (cv.width = P.clientWidth), H = (cv.height = P.clientHeight);
      if (!g) return;
      const p = Array.from({ length: n }, (_, i) => {
        const a = Math.random() * 6.283, v = Math.random() * 4.5 * f;
        const base = { r: Math.random() * 3 + 1, c: cor[i % cor.length]! };
        return sobe ? { ...base, x: Math.random() * W, y: H * (0.5 + Math.random() * 0.6), vx: Math.random() * 0.8 - 0.2, vy: -Math.random() * 1.3 - 0.2, q: 0 }
          : { ...base, x: x * W, y: y * H, vx: Math.cos(a) * v * 2.2, vy: Math.sin(a) * v - 1, q: 0.08 };
      });
      let t0: number | null = null;
      const k = (t: number) => {
        t0 ??= t;
        const s = (t - t0) / dur;
        if (!vivo || s >= 1) { cv.remove(); return; }
        g.clearRect(0, 0, W, H);
        g.globalAlpha = Math.min(1, (1 - s) * 1.6);
        for (const o of p) { o.x += o.vx; o.y += o.vy; o.vy += o.q; if (!sobe) o.vx *= 0.97; g.fillStyle = o.c; g.fillRect(o.x, o.y, o.r, o.r * 0.7); }
        requestAnimationFrame(k);
      };
      requestAnimationFrame(k);
    }, quando));
  };

  const corpo = 'font-weight:400;font-size:max(4.4cqw,14px);line-height:1.35;';
  const cenas: Record<TipoDeCena, () => number> = {
    abertura() {
      const i = c.n - 1;
      const larga = P.clientHeight * 1.12 * 16 / 9 - P.clientWidth;
      const f = foto(`cena-${c.n}`, 'inset:auto;width:auto;height:112%;max-width:none;top:-6%;left:0;object-fit:fill;aspect-ratio:16/9');
      an(f, [{ transform: `translateX(${-larga * DE[i]!}px) scale(1.06)` }, { transform: `translateX(${-larga * ATE[i]!}px)` }], { duration: 5000, easing: 'cubic-bezier(.3,0,.3,1)' });
      el('div', 'inset:0;z-index:2;background:linear-gradient(#0D0D0C99,transparent 25%,transparent 45%,#0D0D0Cf2 82%)');
      preto(900);
      const base = el('div', 'left:7cqw;right:7cqw;bottom:14cqw;z-index:5;display:flex;flex-direction:column;gap:3cqw;color:#EEE9DF');
      const linha = (st: string, s: string) => { const x = document.createElement('div'); x.style.cssText = st; x.textContent = s; base.append(x); return x; };
      some(linha(`font-family:${G};text-transform:uppercase;font-size:6.5cqw;color:${RUA}`, L(`Capítulo ${c.n} · ${c.lugar}`, `Chapter ${c.n} · ${c.lugar}`)), 1000);
      pinta(linha(`font-family:${VOZ};font-size:${c.nome.length > 7 ? 24 : 30}cqw;line-height:.95;white-space:nowrap`, c.nome), 1300, 900);
      some(linha(`font-family:${CORPO};${corpo}`, `“${c.frase}”`), 2600, 700);
      po(600, { sobe: true, n: 70, dur: 5000 });
      return 5200;
    },
    chefe() {
      ([[0, 34, -110], [33, 67, 110], [66, 100, -110]] as const).forEach(([a, b, x], i) => {
        an(foto(`chefe-${c.n}`, `clip-path:inset(${a}% 0 ${100 - b}% 0);object-position:50% 20%`), [{ transform: `translateX(${x}%) scale(1.3)` }, { transform: `translateX(${x * -0.05}%) scale(1.3)`, offset: 0.55 }, { transform: 'translateX(0) scale(1)' }], { delay: 260 + i * 130, duration: 900 });
      });
      flash(RUA, 0, 480, 1); flash('#EEE9DF', 1080, 380, 0.9);
      el('div', 'inset:0;z-index:2;background:linear-gradient(transparent 55%,#0D0D0Cf0 88%)');
      treme(1080, 1.6); po(1080, { y: 0.7, f: 1.3 });
      const n = txt(`bottom:32cqw;right:auto;background:${RUA};color:${PRETO};padding:1cqw 4cqw;font-size:${Math.min(15, 150 / c.chefe.length)}cqw;white-space:nowrap`, c.chefe);
      an(n, [{ transform: 'scale(2.6) rotate(-9deg)', opacity: 0 }, { transform: 'scale(1) rotate(-3deg)', opacity: 1 }], { delay: 1600, duration: 300, easing: 'cubic-bezier(.6,0,1,.6)' });
      treme(1890);
      some(txt(`top:calc(100% - 28cqw);${corpo}`, c.quem, CORPO), 2200);
      return 3200;
    },
    traco() {
      an(foto('cena-1', 'inset:auto;width:auto;height:190%;max-width:none;object-fit:fill;aspect-ratio:16/9;top:-10%;left:-4%;filter:brightness(.42) grayscale(.6)'), [{ transform: 'scale(1.08)' }, { transform: 'none' }], { duration: 3200 });
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '-4 -4 201 430');
      svg.style.cssText = 'position:absolute;left:21%;width:58%;top:12%;z-index:3;overflow:visible';
      P.append(svg);
      const tracos = TRACOS.map((p, i) => {
        const x = document.createElementNS(ns, 'polygon');
        x.setAttribute('points', p);
        x.setAttribute('style', i < c.n ? `fill:${c.n === 7 ? OURO : RUA}` : 'fill:none;stroke:#EEE9DF55;stroke-width:1.5;stroke-dasharray:5 5');
        svg.append(x);
        return x;
      });
      const t = tracos[c.n - 1]!;
      an(t, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { delay: 700, duration: 900, easing: 'cubic-bezier(.6,0,.2,1)' });
      const b = t.getBBox();
      [0.25, 0.55, 0.8].forEach((k, i) => {
        const r = document.createElementNS(ns, 'rect');
        for (const [a, v] of Object.entries({ x: b.x + b.width * k, y: b.y + b.height * 0.55, width: 3 + i, height: b.height * 0.45 + 22 + i * 13, fill: c.n === 7 ? OURO : RUA, rx: 2 })) r.setAttribute(a, String(v));
        r.style.transformBox = 'fill-box'; r.style.transformOrigin = 'top';
        svg.append(r);
        an(r, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { delay: 1500 + i * 160, duration: 1300 });
      });
      po(800, { y: 0.45, n: 110, f: 0.8, cor: [RUA] }); treme(700, 0.5);
      some(txt('bottom:30cqw;font-size:9cqw;text-align:center', c.n < 7 ? L(`${c.n} de 7`, `${c.n} of 7`) : L('O 9 está inteiro', 'The 9 is whole')), 1900);
      some(txt(`bottom:18cqw;text-align:center;${corpo}`, L(`${c.lugar} agora é seu.`, `${c.lugar} is yours now.`), CORPO), 2200);
      return 3400;
    },
    capa() {
      foto('cena-5', 'filter:brightness(.3);object-position:24% 50%');
      const j = el('div', `left:7%;width:86%;top:9%;z-index:3;background:${CAL};color:${PRETO};padding:4cqw`);
      const p = (st: string, s: string) => { const x = document.createElement('p'); x.style.cssText = st; x.textContent = s; j.append(x); return x; };
      const topo = p(`font-family:${G};text-transform:uppercase;font-size:10.5cqw;line-height:1.1;border-bottom:.8cqw solid;padding-bottom:1cqw;display:flex;justify-content:space-between;align-items:end`, 'Resenha');
      const cap = document.createElement('small'); cap.style.fontSize = 'max(3.6cqw,13px)'; cap.textContent = `Cap. ${c.n}`; topo.append(cap);
      p(`font-family:${G};text-transform:uppercase;font-size:${c.capa.length > 24 ? 10.5 : 13}cqw;line-height:1.02;margin:3cqw 0`, c.capa);
      foto(`cena-${c.n}`, 'position:static;height:auto;aspect-ratio:4/3;filter:grayscale(1) contrast(1.25);mix-blend-mode:multiply', j);
      p(`font-family:${CORPO};font-size:max(3.9cqw,13px);line-height:1.35;margin-top:2.5cqw`, L('O bairro ainda não foi dormir.', 'The neighborhood is still awake.'));
      an(j, [{ transform: 'rotate(-740deg) scale(.05)' }, { transform: 'rotate(5deg) scale(1.08)', offset: 0.82 }, { transform: 'rotate(-2.5deg) scale(1)' }], { delay: 150, duration: 1250, easing: 'cubic-bezier(.3,.6,.4,1)' });
      treme(1250, 0.8);
      return 2400;
    },
    nome() {
      const H = P.clientHeight, W = P.clientWidth, w = H * 16 / 9;
      const cx = el('div', `top:0;left:${W / 2 - w * 0.4835}px;width:${w}px;height:${H}px;transform-origin:48.35% 44%`);
      foto('cena-7', 'object-fit:fill', cx);
      const nas = (st: string, s: string) => { const x = el('b', `font-family:${G};font-weight:400;text-transform:uppercase;left:47.9%;transform:translateX(-50%);color:${RUA};white-space:nowrap;${st}`, cx); x.textContent = s; return x; };
      const a = nas(`top:37%;font-size:${H * 0.019 * Math.min(1, 11 / Math.max(1, nome9.length))}px`, nome9);
      const b = nas(`top:39.5%;font-size:${H * 0.115}px;line-height:1`, '9');
      an(cx, [{ transform: 'scale(1)' }, { transform: 'scale(2.3)', offset: 0.5 }, { transform: 'scale(2.3)', offset: 0.72 }, { transform: 'scale(1.05)' }], { duration: 5000, easing: 'ease-in-out' });
      pinta(a, 1900, 800);
      an(b, [{ opacity: 0, scale: 2 }, { opacity: 1, scale: 1 }], { delay: 2700, duration: 260 });
      treme(2950, 1.2);
      el('div', 'inset:0;z-index:2;background:linear-gradient(transparent 70%,#0D0D0Cf0 95%)');
      preto(800);
      some(txt('bottom:18cqw;text-align:center;font-size:12cqw;line-height:1', L(`Hoje ${nome9} joga com você.`, `Today ${nome9} plays with you.`), VOZ), 4100, 700);
      po(3900, { sobe: true, n: 120, dur: 5000 });
      return 5600;
    },
  };
  const dura = cenas[tipo]();
  return { dura, parar: () => { vivo = false; espera.forEach(clearTimeout); fila.forEach((a) => a.cancel()); P.replaceChildren(); } };
}

/** Tela cheia. `aoFim` roda no toque ou quando a cena termina. */
export function Palco({ tipo, cap, nome9 = '', aoFim }: { tipo: TipoDeCena; cap: Capitulo; nome9?: string; aoFim: () => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const calmo = useReducedMotion() ?? false;
  const fim = useRef(aoFim);
  fim.current = aoFim;
  useEffect(() => {
    botao.current?.focus({ preventScroll: true });
    const { dura, parar } = montar(caixa.current!, tipo, cap, nome9, calmo);
    // Quadro parado (menos movimento) e a capa esperam o toque.
    const t = calmo || tipo === 'capa' ? undefined : setTimeout(() => fim.current(), dura + 900);
    return () => { clearTimeout(t); parar(); };
  }, [tipo, cap, nome9, calmo]);
  const texto = { abertura: `${cap.nome}. ${cap.lugar}. ${cap.frase}`, chefe: `${cap.chefe}. ${cap.quem}`, traco: L(`Traço ${cap.n} do 9 pintado`, `Stroke ${cap.n} of the 9 painted`), capa: cap.capa, nome: `${nome9}, 9` }[tipo];
  return (
    <div role="dialog" aria-modal="true" aria-label={texto} className="fixed inset-0 z-[80] flex justify-center overflow-hidden bg-asfalto-27">
      <div ref={caixa} aria-hidden className="relative isolate h-full w-[min(100vw,68dvh)] overflow-hidden" style={{ containerType: 'inline-size' }} />
      <button ref={botao} type="button" onClick={() => aoFim()} onKeyDown={(e) => { if (e.key === 'Escape') aoFim(); }} className="absolute inset-0 z-[10] flex items-end justify-end p-4 outline-none">
        <span className="bg-asfalto-27/80 px-3 py-2 font-impact text-[14px] uppercase text-papel">{L('Toque para seguir', 'Tap to continue')} →</span>
      </button>
    </div>
  );
}
