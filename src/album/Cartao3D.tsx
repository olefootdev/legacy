/** O card na mão: arrasta para girar, solta e ele volta a balançar; no celular, inclinar também mexe. */
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { CAPITULOS } from '@/historia/capitulos';
import { arte } from '@/historia/Palco';
import { L } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { criarMotor, type CardPraPintar, type Motor } from './cartao3d';

/** Com `fechado`, começa de costas e chama `aoVirar` quando a frente aparece. `virar` muda → meia-volta. */
export function Cartao3D({ card, virar, aoVirar, className }: { card: CardPraPintar; virar: number; aoVirar?: () => void; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const motor = useRef<Motor | null>(null);
  const calmo = useReducedMotion() ?? false;
  const [estado, setEstado] = useState<'abrindo' | 'pronto' | 'parado'>('abrindo');
  const giro = useRef({ alvo: 0, y: 0, rx: 0.05, x: 0.05, volta: 0, v: 0, brilho: 0, fechado: false, ultimo: -9 });
  const avisar = useRef(aoVirar);
  avisar.current = aoVirar;
  const { n, nivel, missao, fechado } = card;

  useEffect(() => {
    const cv = ref.current!, g = giro.current;
    const m = criarMotor(cv);
    if (!m) { setEstado('parado'); return; }
    motor.current = m;
    let quadro = 0, pega: { x: number; y: number; ry: number; rx: number } | null = null, zero: { b: number; g: number } | null = null;
    const agora = () => performance.now() / 1000;
    const desenhar = (ms: number) => {
      quadro = requestAnimationFrame(desenhar);
      const t = calmo ? 0 : ms / 1000, d = Math.min(devicePixelRatio || 1, 2);
      if (!calmo && !pega && ms / 1000 - g.ultimo > 2.5) {
        const lado = Math.round(g.alvo / Math.PI) * Math.PI;
        g.alvo += (lado + Math.sin(t * 0.8) * 0.42 - g.alvo) * 0.03; g.rx += (Math.sin(t * 0.57) * 0.12 - g.rx) * 0.03;
      }
      const passo = calmo ? 1 : 0.16;
      g.y += (g.alvo - g.y) * passo; g.x += (g.rx - g.x) * passo; g.v += (g.volta - g.v) * (calmo ? 1 : 0.09); g.brilho *= 0.95;
      // Estava de costas e a frente apareceu: é a virada.
      if (g.fechado && Math.cos(g.y + g.v) > 0.25) { g.fechado = false; if (!calmo) g.brilho = 1; avisar.current?.(); }
      m.pintar({ ry: g.y + g.v, rx: g.x, t, brilho: g.brilho }, Math.round(cv.clientWidth * d), Math.round(cv.clientHeight * d));
    };
    quadro = requestAnimationFrame(desenhar);
    const desce = (e: PointerEvent) => { pega = { x: e.clientX, y: e.clientY, ry: g.alvo, rx: g.rx }; cv.setPointerCapture(e.pointerId); };
    const mexe = (e: PointerEvent) => { if (!pega) return; g.ultimo = agora(); g.alvo = pega.ry + (e.clientX - pega.x) * 0.009; g.rx = Math.max(-0.7, Math.min(0.7, pega.rx + (e.clientY - pega.y) * 0.006)); };
    const solta = () => { pega = null; g.ultimo = agora(); };
    const inclina = (e: DeviceOrientationEvent) => {
      if (calmo || pega || e.gamma == null || e.beta == null || Math.abs(e.gamma) > 60) return;
      zero ??= { b: e.beta, g: e.gamma };
      const dy = (e.gamma - zero.g) / 45, dx = (e.beta - zero.b) / 60;
      // A mão descansa em outra posição: o centro vai junto, devagar.
      zero.g += (e.gamma - zero.g) * 0.01; zero.b += (e.beta - zero.b) * 0.01;
      if (Math.abs(dy) + Math.abs(dx) < 0.05) return;
      g.ultimo = agora(); g.alvo = Math.round(g.alvo / Math.PI) * Math.PI + Math.max(-0.6, Math.min(0.6, dy)); g.rx = Math.max(-0.45, Math.min(0.45, dx));
    };
    const perdeu = (e: Event) => { e.preventDefault(); cancelAnimationFrame(quadro); setEstado('parado'); };
    cv.addEventListener('pointerdown', desce); cv.addEventListener('pointermove', mexe); cv.addEventListener('pointerup', solta); cv.addEventListener('pointercancel', solta);
    cv.addEventListener('webglcontextlost', perdeu); window.addEventListener('deviceorientation', inclina);
    return () => {
      cancelAnimationFrame(quadro); window.removeEventListener('deviceorientation', inclina);
      cv.removeEventListener('pointerdown', desce); cv.removeEventListener('pointermove', mexe); cv.removeEventListener('pointerup', solta); cv.removeEventListener('pointercancel', solta); cv.removeEventListener('webglcontextlost', perdeu);
      motor.current = null; m.destruir();
    };
  }, [calmo]);

  // Só troca de card (ou de nível) recomeça a pose; virar não: as costas ganham a história com o card já de frente.
  useEffect(() => {
    let vale = true;
    const g = giro.current;
    void motor.current?.mostrar(card).then((ok) => { if (ok && vale) setEstado('pronto'); }).catch(() => { if (vale) setEstado('parado'); });
    if (fechado) Object.assign(g, { alvo: 0, y: 0, volta: Math.PI, v: Math.PI, fechado: true });
    return () => { vale = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, nivel, missao, fechado, calmo]);

  const antes = useRef(virar);
  useEffect(() => { if (virar !== antes.current) { antes.current = virar; giro.current.volta += Math.PI; } }, [virar]);

  const c = CAPITULOS[n - 1]!;
  if (estado === 'parado') return <img src={arte(`chefe-${n}`)} alt={c.chefe} className={cn('object-contain', className)} />;
  return (
    <canvas
      ref={ref} role="img" data-estado={estado}
      aria-label={fechado ? L('Card de costas', 'Card face down') : L(`Card de ${c.chefe}`, `${c.chefe} card`)}
      className={cn('block touch-none cursor-grab transition-opacity duration-300 active:cursor-grabbing', estado === 'pronto' ? 'opacity-100' : 'opacity-0', className)}
    />
  );
}
