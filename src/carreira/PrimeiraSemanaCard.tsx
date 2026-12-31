/**
 * PRIMEIRA SEMANA GUIADA (Fase 1) — 7 dias, uma tarefa por dia, troféu no fim.
 * Aparece em Missões até a semana fechar (a Home mostra só a tarefa da vez). O pagamento é por chave
 * (`semana1:dN`) no save: recarregar ou trocar de aparelho não paga de novo.
 */
import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useGameDispatch, useGameStore } from '@/game/store';
import { useProgressionStore } from '@/progression/progressionStore';
import { diaDeBrasilia } from '@/game/dailyChallenges';
import { chaveDaSemana, estadoDaSemana, semanaCompleta, type TarefaDaSemana } from './carreira';
import { BarraSegmentos, SecaoRua } from '@/components/ui';
import { formatExp } from '@/systems/economy';
import { L } from '@/i18n/L';
import { cn } from '@/lib/utils';

/** Estado da semana + resgate. `null` quando não começou ou já fechou. */
export function usePrimeiraSemana() {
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

  // A da vez: primeiro o prêmio pronto, depois a tarefa em aberto.
  const daVez = tarefas.find((t) => t.estado === 'pronta') ?? tarefas.find((t) => t.estado === 'fazendo') ?? null;
  return { feitas, daVez, resgatar };
}

export function PrimeiraSemanaCard({ className }: { className?: string }) {
  const semana = usePrimeiraSemana();
  if (!semana) return null;
  const { feitas, daVez, resgatar } = semana;
  return (
    <section aria-label={L('Primeira semana', 'First week')} className={cn('flex flex-col gap-3', className)}>
      <SecaoRua label={L('Primeira semana', 'First week')} aside={`${feitas}/7`} />
      <BarraSegmentos valor={feitas} max={7} segmentos={7} />
      {daVez ? (
        <div className="flex min-h-[72px] min-w-0 items-center gap-3 bg-concreto p-3">
          <span className="min-w-0 flex-1 font-impact text-[21px] uppercase leading-tight text-papel">{daVez.tarefa.titulo}</span>
          {daVez.estado === 'pronta' ? (
            <button type="button" onClick={() => resgatar(daVez.tarefa)} className="min-h-[48px] shrink-0 bg-ouro-27 px-4 font-impact text-[18px] uppercase text-asfalto-27">+{formatExp(daVez.tarefa.exp)}</button>
          ) : (
            <Link to={daVez.tarefa.link} className="flex min-h-[48px] shrink-0 items-center bg-rua px-4 font-impact text-[18px] uppercase text-asfalto-27">{L('Fazer', 'Go')}</Link>
          )}
        </div>
      ) : <p className="text-[15px] text-suave">{L('A próxima abre amanhã.', 'The next one opens tomorrow.')}</p>}
    </section>
  );
}
