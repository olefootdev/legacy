/** /ajuda/como-jogar — o jogo em quatro quadros: uma arte, uma frase e o botão de cada passo. */
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useGameDispatch, useGameStore } from '@/game/store';
import { Arte, BotaoRua, Dobra, TopoPagina, arteDaPagina, type ArteDaPagina } from '@/components/ui';
import { L } from '@/i18n/L';

const QUADROS: { titulo: string; linha: string; arte: ArteDaPagina; foco: string; botao: string; to: string }[] = [
  { titulo: L('Monte', 'Build'), linha: L('Escolha seus onze e a formação.', 'Pick your eleven and formation.'), arte: 'elenco', foco: '80% 40%', botao: L('Escalar', 'Line up'), to: '/team' },
  { titulo: L('Jogue', 'Play'), linha: L('Decida os lances. Vença.', 'Decide the big moments. Win.'), arte: 'partida', foco: '40% 50%', botao: L('Jogar', 'Play'), to: '/match/quick' },
  { titulo: L('Treine', 'Train'), linha: L('Cada treino deixa o time mais forte.', 'Every session makes you stronger.'), arte: 'treino', foco: '55% 10%', botao: L('Treinar', 'Train'), to: '/team/treino' },
  { titulo: L('Cresça', 'Grow'), linha: L('Ganhe EXP e contrate craques.', 'Earn EXP and sign stars.'), arte: 'contrato', foco: '50% 50%', botao: L('Contratar', 'Sign'), to: '/transfer' },
];

export function HowToPlay() {
  const dispatch = useGameDispatch();
  const assistantEnabled = useGameStore(
    (s) => s.userSettings.assistantEnabled ?? true,
  );

  const toggleAssistant = () => {
    dispatch({
      type: 'SET_USER_SETTINGS',
      partial: { assistantEnabled: !assistantEnabled },
    });
  };

  const restartTutorial = () => {
    if (!window.confirm(L('Reiniciar o tutorial inicial?', 'Restart the intro tutorial?'))) return;
    dispatch({ type: 'SET_USER_SETTINGS', partial: { tutorialStep: 0 } });
    window.location.href = '/';
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-3.5 px-3.5 pb-8">
      <TopoPagina titulo={L('Como jogar', 'How to play')} arte="ajuda" voltar="/ajuda" className="min-h-[170px]" />

      <ol className="grid gap-3.5 sm:grid-cols-2">
        {QUADROS.map((q, i) => (
          <li key={q.titulo} className="relative flex min-h-[250px] min-w-0 flex-col justify-end overflow-hidden bg-concreto">
            <Arte src={arteDaPagina(q.arte)} foco={q.foco} />
            <span aria-hidden className="absolute inset-0 bg-linear-to-t from-asfalto-27 from-22% via-asfalto-27/60 via-52% to-transparent to-90%" />
            <span className="absolute left-0 top-0 bg-asfalto-27 px-4 py-2 font-impact text-[30px] leading-none text-rua">{i + 1}</span>
            <div className="relative flex items-end justify-between gap-3 p-4">
              <div className="flex min-w-0 flex-col gap-1">
                <h2 className="font-impact text-[40px] uppercase leading-none text-papel">{q.titulo}</h2>
                <p className="text-[16px] leading-snug text-papel">{q.linha}</p>
              </div>
              <Link to={q.to} className={cn('flex min-h-[52px] shrink-0 items-center px-5 font-impact text-[20px] uppercase focus-visible:outline-2 focus-visible:outline-papel', i === 1 ? 'bg-rua text-asfalto-27' : 'border-2 border-papel bg-asfalto-27 text-papel hover:bg-papel hover:text-asfalto-27')}>{q.botao}</Link>
            </div>
          </li>
        ))}
      </ol>

      <Dobra titulo={L('Opções', 'Options')}>
        <button type="button" onClick={toggleAssistant} aria-pressed={assistantEnabled} className="flex min-h-[56px] items-center justify-between gap-3 bg-concreto px-4 text-left font-impact text-[19px] uppercase text-papel">
          {L('Dicas na tela', 'On-screen tips')}<span className={assistantEnabled ? 'text-rua' : 'text-mudo'}>{assistantEnabled ? L('Ligadas', 'On') : L('Desligadas', 'Off')}</span>
        </button>
        <BotaoRua variante="contorno" onClick={restartTutorial}>{L('Refazer tutorial', 'Redo tutorial')}</BotaoRua>
      </Dobra>
    </div>
  );
}
