/**
 * ETAPA 5 — A PONTE ENTRE LANCES (docs/match-engine/ROADMAP.md, o diretor). Nos modos Relâmpago e Estendido, o trecho
 * sem lance não é cortado: o relógio corre aqui, sob o cartão, com o placar, a estatística que mudou e a última fala.
 * A imagem volta pela vinheta (a saída deste cartão, `VINHETA_MS`): nunca um corte seco. Só desenho.
 */
import { useRef } from 'react';
import { L } from '@/i18n/L';
import { VINHETA_MS } from './diretor';
import type { NumerosAoVivo } from './tipos';

interface Props {
  ativa: boolean;
  minuto: number;
  acrescimo?: number;
  siglaCasa: string;
  siglaFora: string;
  placarCasa: number;
  placarFora: number;
  numeros?: NumerosAoVivo;
  /** A última fala do feed (o lance que não entrou em cena, o analista, o GameSpirit). */
  fala?: string;
}

type Chave = 'chutes' | 'noGol' | 'escanteios' | 'faltas';
const ROTULO: Record<Chave, () => string> = {
  chutes: () => L('Finalizações', 'Shots'),
  noGol: () => L('No gol', 'On target'),
  escanteios: () => L('Escanteios', 'Corners'),
  faltas: () => L('Faltas', 'Fouls'),
};

/** A estatística que mais mudou desde que a ponte começou (sem mudança: a posse). */
function oQueMudou(antes: NumerosAoVivo | undefined, agora: NumerosAoVivo | undefined): { rotulo: string; casa: string; fora: string } | null {
  if (!agora) return null;
  let melhor: { k: Chave; d: number } | null = null;
  for (const k of ['noGol', 'chutes', 'escanteios', 'faltas'] as Chave[]) {
    const d = (agora[k][0] + agora[k][1]) - (antes ? antes[k][0] + antes[k][1] : 0);
    if (d > 0 && (!melhor || d > melhor.d)) melhor = { k, d };
  }
  if (melhor) return { rotulo: ROTULO[melhor.k](), casa: String(agora[melhor.k][0]), fora: String(agora[melhor.k][1]) };
  return { rotulo: L('Posse', 'Possession'), casa: `${Math.round(agora.posse)}%`, fora: `${100 - Math.round(agora.posse)}%` };
}

export function PonteNoCampo(p: Props) {
  // Os números de quando a ponte começou: a estatística "que mudou" é contada a partir deles.
  const inicio = useRef<NumerosAoVivo | undefined>(undefined);
  const estava = useRef(false);
  if (p.ativa && !estava.current) inicio.current = p.numeros;
  estava.current = p.ativa;
  const mudou = oQueMudou(inicio.current, p.numeros);
  return (
    <div
      aria-hidden={!p.ativa}
      role="status"
      className="pointer-events-none absolute inset-0 z-[5] flex flex-col items-center justify-center gap-2 bg-asfalto-27/95 px-4 text-center"
      style={{ opacity: p.ativa ? 1 : 0, transition: `opacity ${p.ativa ? 250 : VINHETA_MS}ms ease-out` }}
    >
      <span className="-rotate-2 bg-cal px-2 font-prova text-[10px] uppercase tracking-[0.2em] text-asfalto-27">{L('Enquanto isso', 'Meanwhile')}</span>
      <span className="font-spray text-[clamp(44px,11vh,96px)] font-black leading-none text-rua tabular-nums">
        {p.minuto}{p.acrescimo ? `+${p.acrescimo}` : ''}&prime;
      </span>
      <span className="flex items-baseline gap-2">
        <span className="font-impact text-[18px] tracking-wide text-papel">{p.siglaCasa}</span>
        <span className="font-spray text-[30px] font-black leading-none text-papel tabular-nums">{p.placarCasa} × {p.placarFora}</span>
        <span className="font-impact text-[18px] tracking-wide text-suave">{p.siglaFora}</span>
      </span>
      {mudou && (
        <span className="font-prova text-[12px] text-cal tabular-nums">
          {mudou.rotulo} <span className="text-papel">{mudou.casa} × {mudou.fora}</span>
        </span>
      )}
      {p.fala && <span className="max-w-[46ch] font-prova text-[12px] leading-snug text-suave">{p.fala}</span>}
    </div>
  );
}
