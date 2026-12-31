/** Home: o banner do Modo Carreira (9 de Respeito), com a cena do capítulo da vez. */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useGameDispatch, useGameStore } from '@/game/store';
import { L } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { Arte } from '@/components/ui/Porta';
import { CAPITULOS } from './capitulos';
import { TOTAL, capituloAtual, quantosVencidos } from './historia';

/** Onde está o personagem em cada cena, pro corte em pé do celular. */
const FOCO = ['22% 50%', '72% 50%', '36% 50%', '50% 50%', '46% 50%', '52% 50%', '50% 50%'];

export function HistoriaCard({ className }: { className?: string }) {
  const dispatch = useGameDispatch();
  const h = useGameStore((s) => s.historia);
  // Saiu da história no meio: o chefe não fica preso no próximo jogo.
  const preso = useGameStore((s) => s.nextFixture?.opponent?.id?.startsWith('historia-c') ?? false);
  useEffect(() => { if (preso) dispatch({ type: 'HISTORIA_SAIR' }); }, [preso, dispatch]);
  const feitos = quantosVencidos(h);
  const fim = feitos === TOTAL;
  const novo = !feitos && !h?.nome9;
  const c = CAPITULOS[capituloAtual(h) - 1]!;

  const titulo = novo ? L('9 de Respeito', '9 of Respect') : fim ? L('A cidade é sua', 'The city is yours') : c.nome;
  const linha = novo ? L('Sete donos. Uma camisa.', 'Seven owners. One shirt.')
    : fim ? L('Faltam as missões extras.', 'Only extra missions left.')
      : c.n === 4 ? L('Os Gêmeos Faísca te esperam.', 'The Spark Twins await you.') : L(`${c.chefe} te espera.`, `${c.chefe} awaits you.`);
  const acao = novo ? L('Começar', 'Start') : fim ? L('Ver', 'See') : L('Continuar', 'Continue');

  return (
    <Link to="/historia" className={cn('group relative flex min-h-[320px] min-w-0 flex-col justify-end overflow-hidden border-[3px] border-rua bg-concreto outline-none focus-visible:ring-4 focus-visible:ring-papel', className)}>
      <Arte src={`/historia-arte/cena-${c.n}.webp`} foco={FOCO[c.n - 1]} prioridade />
      <span aria-hidden className="absolute inset-0 bg-linear-to-t from-asfalto-27 from-12% via-asfalto-27/70 via-42% to-transparent to-78%" />
      <span className="relative flex min-w-0 flex-col gap-2 p-4 lg:p-7">
        <span className="font-impact text-[17px] uppercase leading-none text-rua lg:text-[22px]">{novo || fim ? L('Modo Carreira', 'Career Mode') : L(`Capítulo ${c.n} · ${c.lugar}`, `Chapter ${c.n} · ${c.lugar}`)}</span>
        <span className="font-voz text-[clamp(44px,15.5vw,64px)] leading-[0.88] text-papel lg:text-[92px]">{titulo}</span>
        <span className="font-impact text-[18px] leading-tight text-papel lg:text-[23px]">{fim && (h?.missoes.length ?? 0) >= TOTAL ? L('Tudo vencido.', 'All beaten.') : linha}</span>
        <span role="img" aria-label={L(`${feitos} de 7 capítulos vencidos`, `${feitos} of 7 chapters won`)} className="my-1 grid grid-cols-7 gap-1.5 lg:max-w-[340px]">
          {CAPITULOS.map((x) => <span key={x.n} className={cn('h-2.5', x.n <= feitos ? (fim ? 'bg-ouro-27' : 'bg-rua') : x.n === feitos + 1 ? 'border-2 border-rua' : 'bg-fio')} />)}
        </span>
        <span className="flex min-h-[58px] items-center justify-center gap-3 bg-rua px-5 font-impact text-[27px] uppercase leading-none text-asfalto-27 group-active:translate-y-px lg:max-w-[340px]">{acao}<span aria-hidden>→</span></span>
      </span>
    </Link>
  );
}
