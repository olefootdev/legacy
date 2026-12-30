/** Home: o banner do Modo Carreira (9 de Respeito), com a cena do capítulo da vez. */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useGameDispatch, useGameStore } from '@/game/store';
import { L } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { CAPITULOS } from './capitulos';
import { TOTAL, capituloAtual, quantosVencidos } from './historia';

export function HistoriaCard() {
  const dispatch = useGameDispatch();
  const h = useGameStore((s) => s.historia);
  // Saiu da história no meio: o chefe não fica preso no próximo jogo.
  const preso = useGameStore((s) => s.nextFixture?.opponent?.id?.startsWith('historia-c') ?? false);
  useEffect(() => { if (preso) dispatch({ type: 'HISTORIA_SAIR' }); }, [preso, dispatch]);
  const feitos = quantosVencidos(h);
  const fim = feitos === TOTAL;
  const novo = !feitos && !h?.nome9;
  const c = CAPITULOS[capituloAtual(h) - 1]!;
  const missoes = TOTAL - (h?.missoes.length ?? 0);

  const titulo = novo ? L('9 de Respeito', '9 of Respect') : fim ? L('A cidade é sua', 'The city is yours') : c.nome;
  const linha = novo ? L('Sete campos, sete donos. Vença um por um e conquiste a camisa 9.', 'Seven pitches, seven owners. Beat them one by one and win the number 9 shirt.')
    : fim ? (missoes ? L(`Falta${missoes > 1 ? 'm' : ''} ${missoes} ${missoes > 1 ? 'missões extras' : 'missão extra'}.`, `${missoes} extra mission${missoes > 1 ? 's' : ''} left.`) : L('Todas as missões feitas.', 'Every mission done.'))
      : c.n === 4 ? L('Os Gêmeos Faísca esperam o seu time.', 'The Spark Twins are waiting for your team.') : L(`${c.chefe} espera o seu time.`, `${c.chefe} is waiting for your team.`);
  const acao = novo ? L('Começar a carreira', 'Start your career') : fim ? L('Rever a carreira', 'See your career') : L('Continuar a carreira', 'Continue your career');

  return (
    <Link to="/historia" className="group relative flex min-h-[340px] min-w-0 flex-col justify-end overflow-hidden border-2 border-rua bg-concreto outline-none focus-visible:ring-4 focus-visible:ring-papel sm:min-h-[320px]">
      <img src={`/historia-arte/cena-${c.n}.webp`} alt="" fetchPriority="high" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
        style={{ height: '100%' }} className="absolute inset-0 w-full max-w-none object-cover object-top" />
      <span aria-hidden className="absolute inset-0 bg-linear-to-t from-asfalto-27 from-25% via-asfalto-27/75 via-55% to-transparent to-90%" />
      <span className="absolute left-0 top-0 bg-rua px-3 py-1.5 font-impact text-[15px] uppercase leading-none text-asfalto-27">{L('Modo Carreira', 'Career Mode')}</span>
      <span className="relative flex flex-col gap-3 p-4 sm:p-5">
        <span className="flex flex-col gap-1.5">
          {!novo && !fim ? <span className="font-impact text-[15px] uppercase leading-none text-rua">{L(`Capítulo ${c.n} · ${c.lugar}`, `Chapter ${c.n} · ${c.lugar}`)}</span> : null}
          <span className="font-voz text-[clamp(42px,12vw,60px)] leading-[0.95] text-papel">{titulo}</span>
          <span className="max-w-[38ch] text-[16px] leading-snug text-papel">{linha}</span>
        </span>
        <span className="flex items-center gap-3">
          <span aria-hidden className="grid flex-1 grid-cols-7 gap-1">
            {CAPITULOS.map((x) => <span key={x.n} className={cn('h-2', x.n <= feitos ? (fim ? 'bg-ouro-27' : 'bg-rua') : x.n === feitos + 1 ? 'border-2 border-rua' : 'bg-linha')} />)}
          </span>
          <span className="shrink-0 font-prova text-[12px] font-bold text-suave">{L(`${feitos} de 7`, `${feitos} of 7`)}</span>
        </span>
        <span className="flex min-h-[52px] items-center justify-center bg-rua px-5 font-impact text-[20px] uppercase leading-none text-asfalto-27 group-active:translate-y-px sm:self-start">{acao}&nbsp;→</span>
      </span>
    </Link>
  );
}
