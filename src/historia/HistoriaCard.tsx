/** Home: a entrada da história, com o capítulo da vez. */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useGameDispatch, useGameStore } from '@/game/store';
import { L } from '@/i18n/L';
import { NoveDeRespeito } from '@/respeito/NoveDeRespeito';
import { TOTAL, capituloAtual, quantosVencidos } from './historia';
import { TIMES } from './chefes';

export function HistoriaCard() {
  const dispatch = useGameDispatch();
  const h = useGameStore((s) => s.historia);
  // Saiu da história no meio: o chefe não fica preso no próximo jogo.
  const preso = useGameStore((s) => s.nextFixture?.opponent?.id?.startsWith('historia-c') ?? false);
  useEffect(() => { if (preso) dispatch({ type: 'HISTORIA_SAIR' }); }, [preso, dispatch]);
  const feitos = quantosVencidos(h);
  const n = capituloAtual(h);
  return (
    <Link to="/historia" className="flex min-w-0 items-center gap-4 border-2 border-rua bg-concreto px-4 py-3">
      <NoveDeRespeito nivel={feitos === TOTAL ? 9 : feitos + 1} className="h-16 w-auto shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-voz text-[27px] leading-none text-papel">{L('9 de Respeito', '9 of Respect')}</span>
        <span className="mt-1 font-prova text-[12px] text-suave">
          {feitos === TOTAL ? L('A 9 tem dono. Faltam missões?', 'The 9 has an owner. Any missions left?') : L(`Capítulo ${n} de 7 · ${TIMES[n - 1]!.nome}`, `Chapter ${n} of 7 · ${TIMES[n - 1]!.nome}`)}
        </span>
      </span>
      <span className="shrink-0 font-impact text-[15px] uppercase text-rua">{feitos || h?.nome9 ? L('Continuar', 'Continue') : L('Começar', 'Start')} →</span>
    </Link>
  );
}
