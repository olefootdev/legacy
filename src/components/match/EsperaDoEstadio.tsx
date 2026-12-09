import { useEffect, useState } from 'react';
import { L } from '@/i18n/L';

/**
 * LEGACY BETA · FASE 7 (09/12) — "AQUECENDO O ESTÁDIO". Até 5 s é o "Preparando o time…" de sempre; passou disso, o
 * servidor estava dormindo (Render grátis, ~50 s na 1ª partida depois de 15 min): a espera vira o estádio acordando,
 * com uma frase nova a cada 6 s e a barra andando — a pessoa sabe que está vindo, não que travou.
 */
const FRASES: [string, string][] = [
  ['Acendendo os refletores…', 'Turning on the floodlights…'],
  ['Cortando a grama…', 'Mowing the pitch…'],
  ['Pintando as linhas do campo…', 'Painting the lines…'],
  ['A torcida está chegando…', 'The fans are arriving…'],
  ['O juiz está conferindo a bola…', 'The referee is checking the ball…'],
  ['Os times estão no túnel…', 'The teams are in the tunnel…'],
  ['Quase lá — o apito já vai soar…', 'Almost there — kick-off is coming…'],
];
const ESPERA_ATE_AQUECER_MS = 5000;
const TROCA_MS = 6000;
const PREVISTO_MS = 50000;

export function EsperaDoEstadio() {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = window.setInterval(() => setMs(Date.now() - t0), 500);
    return () => window.clearInterval(id);
  }, []);
  if (ms < ESPERA_ATE_AQUECER_MS) {
    return <p className="py-20 text-center font-voz text-[30px] leading-none text-suave animate-pulse">{L('Preparando o time…', 'Preparing the team…')}</p>;
  }
  const i = Math.min(FRASES.length - 1, Math.floor((ms - ESPERA_ATE_AQUECER_MS) / TROCA_MS));
  const progresso = Math.min(0.95, ms / PREVISTO_MS);
  return (
    <div className="py-16 text-center" role="status" aria-live="polite">
      <p className="font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-rua">{L('Aquecendo o estádio', 'Warming up the stadium')}</p>
      <p key={i} className="mt-3 font-voz text-[28px] leading-none text-suave animate-pulse">{L(FRASES[i]![0], FRASES[i]![1])}</p>
      <div className="mx-auto mt-6 h-[6px] w-56 bg-concreto">
        <div className="h-full bg-rua transition-[width] duration-500" style={{ width: `${Math.round(progresso * 100)}%` }} />
      </div>
      <p className="mt-3 text-[12px] text-mudo">{L('O servidor estava descansando — a primeira partida demora um pouco mais.', 'The server was resting — the first match takes a little longer.')}</p>
    </div>
  );
}
