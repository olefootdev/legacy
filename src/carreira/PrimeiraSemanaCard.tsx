/**
 * PRIMEIRA SEMANA GUIADA (Fase 1) — 7 dias, uma tarefa por dia, troféu no fim.
 * Aparece na Home e na Carreira até a semana fechar. O pagamento é por chave
 * (`semana1:dN`) no save: recarregar ou trocar de aparelho não paga de novo.
 */
import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useGameDispatch, useGameStore } from '@/game/store';
import { useProgressionStore } from '@/progression/progressionStore';
import { diaDeBrasilia } from '@/game/dailyChallenges';
import { chaveDaSemana, estadoDaSemana, semanaCompleta, type TarefaDaSemana } from './carreira';
import { BarraSegmentos, SecaoRua, UmaLinha } from '@/components/ui';
import { formatExp } from '@/systems/economy';
import { L } from '@/i18n/L';
import { cn } from '@/lib/utils';

export function PrimeiraSemanaCard({ className }: { className?: string }) {
  const dispatch = useGameDispatch();
  const inicio = useGameStore((s) => s.primeiraSemanaInicio);
  const resgatadasSalvas = useGameStore((s) => s.missoesResgatadas);
  const resgatadas = useMemo(() => resgatadasSalvas ?? [], [resgatadasSalvas]);
  const contadores = useProgressionStore((s) => s.contadores);
  const marcas = useProgressionStore((s) => s.marcasDaSemana);
  const marcar = useProgressionStore((s) => s.marcarTarefaDaSemana);
  const hoje = diaDeBrasilia();

  useEffect(() => {
    if (!inicio) dispatch({ type: 'INICIAR_PRIMEIRA_SEMANA', dia: hoje });
  }, [inicio, hoje, dispatch]);

  const feito = (t: TarefaDaSemana) => {
    if (!t.evento) return true;
    const marca = marcas[t.dia];
    return marca != null && (contadores[t.evento] ?? 0) > marca;
  };
  const tarefas = useMemo(
    () => (inicio ? estadoDaSemana(inicio, hoje, resgatadas, feito) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inicio, hoje, resgatadas, contadores, marcas],
  );

  // A tarefa aberta grava a marca do evento: só conta o que acontecer depois.
  useEffect(() => {
    for (const { tarefa, estado } of tarefas) {
      if (estado !== 'amanha' && estado !== 'feita' && tarefa.evento && marcas[tarefa.dia] == null) marcar(tarefa.dia, tarefa.evento);
    }
  }, [tarefas, marcas, marcar]);

  if (!inicio || semanaCompleta(resgatadas)) return null;
  const feitas = tarefas.filter((t) => t.estado === 'feita').length;

  const resgatar = (t: TarefaDaSemana) => {
    dispatch({ type: 'CLAIM_MISSION_REWARD', chave: chaveDaSemana(t.dia), amount: t.exp, historySource: L(`Primeira semana · dia ${t.dia}`, `First week · day ${t.dia}`) });
  };

  return (
    <section aria-label={L('Primeira semana', 'First week')} className={cn('flex flex-col gap-3', className)}>
      <SecaoRua label={L('Primeira semana', 'First week')} />
      <div className="flex min-w-0 items-baseline justify-between gap-3">
        <UmaLinha className="font-voz text-[22px] leading-none text-papel">{L('Uma tarefa por dia. No fim, o troféu.', 'One task a day. A trophy at the end.')}</UmaLinha>
        <span className="shrink-0 font-prova text-[12px] font-bold text-ouro-27">{feitas}/7</span>
      </div>
      <BarraSegmentos valor={feitas} max={7} />
      <ul className="flex flex-col gap-2">
        {tarefas.map(({ tarefa: t, estado }) => (
          <li key={t.dia} className={cn('flex min-w-0 items-center gap-3 border-2 px-3 py-2.5', estado === 'pronta' ? 'border-ouro-27' : 'border-linha', estado === 'amanha' && 'opacity-50')}>
            <span className="w-8 shrink-0 font-impact text-[18px] text-mudo">D{t.dia}</span>
            <div className="flex min-w-0 flex-1 flex-col">
              <UmaLinha className="font-impact text-[16px] uppercase leading-[1.2] text-papel">{t.titulo}</UmaLinha>
              <UmaLinha className="font-prova text-[11.5px] text-mudo">{estado === 'amanha' ? L('Abre num dos próximos dias.', 'Opens in the coming days.') : t.como}</UmaLinha>
            </div>
            {estado === 'feita' ? (
              <span className="shrink-0 font-prova text-[11.5px] font-bold uppercase text-mudo">{L('Feito', 'Done')}</span>
            ) : estado === 'pronta' ? (
              <button type="button" onClick={() => resgatar(t)} className="shrink-0 bg-ouro-27 px-3 py-1.5 font-impact text-[14px] uppercase text-asfalto">
                +{formatExp(t.exp)}
              </button>
            ) : estado === 'fazendo' ? (
              <Link to={t.link} className="shrink-0 font-impact text-[14px] uppercase text-rua">{L('Fazer', 'Go')} →</Link>
            ) : (
              <span className="shrink-0 font-prova text-[11.5px] text-mudo">+{formatExp(t.exp)}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
