/**
 * LEGACY LEAGUE NA HOME — o herói (fase 2 do Olefoot engajado, docs/OLEFOOT-ENGAJADO.md).
 *
 * A liga principal vem primeiro: divisão, pontos, o DIA (ativo? quantas somaram?
 * sequência) e, quando ainda não jogou hoje, quanto perde à meia-noite. O botão
 * abre a partida da liga direto (o mesmo caminho da página da liga).
 * Sem sessão ou com a liga fora do ar, vira um convite curto pra página.
 */
import { Link } from 'react-router-dom';
import { useJogarLiga, useLegacyLeague } from '@/legacyLeague/useLegacyLeague';
import { L } from '@/i18n/L';
import { expCurto } from '@/legacyLeague/cliente';

const ROTULO = 'font-prova text-[11px] font-bold uppercase tracking-[0.18em]';

export function LegacyLeagueRua() {
  const estado = useLegacyLeague();
  const { jogar, abrindo, erro } = useJogarLiga('home');

  if (estado === null) {
    return <div aria-hidden className="h-[188px] animate-pulse bg-concreto" />;
  }
  if (estado === 'sem_sessao' || estado === 'indisponivel') {
    return (
      <Link to="/legacy-league" className="flex items-center justify-between gap-3 bg-concreto p-4 text-papel">
        <span className="min-w-0">
          <span className={`${ROTULO} block text-rua`}>— {L('A liga principal', 'The main league')}</span>
          <span className="mt-1 block font-impact text-[28px] uppercase leading-none">Legacy League</span>
          <span className="mt-1 block font-prova text-[12px] text-mudo">
            {estado === 'sem_sessao'
              ? L('Entre na sua conta pra subir na escada de 0 a 1.000.', 'Sign in to climb the 0–1,000 ladder.')
              : L('A liga está fora do ar agora.', 'The league is offline right now.')}
          </span>
        </span>
        <span aria-hidden className="font-impact text-[28px] text-rua">→</span>
      </Link>
    );
  }

  const e = estado;
  const m = e.minha;
  const divNome = e.regras.divisoes.find((d) => d.id === m.divisao)?.nome ?? m.divisao;
  const somaram = Math.min(e.hoje.validas, e.regras.pontuamPorDia);
  const semJogo = e.hoje.restantesHoje <= 0;
  // O próximo prêmio em EXP que está ao alcance (dia ativo ou dia cheio primeiro).
  const premio = e.premios?.proximos[0] ?? null;

  return (
    <section aria-label="Legacy League" className="relative flex flex-col gap-3 bg-concreto p-4 text-papel">
      <div className="flex items-start justify-between gap-3">
        <Link to="/legacy-league" className="min-w-0">
          <span className={`${ROTULO} block text-rua`}>— {L('A liga principal', 'The main league')}</span>
          <span className="mt-1 block font-impact text-[30px] uppercase leading-none">Legacy League</span>
          <span className="mt-1 block font-prova text-[12px] text-suave">
            {divNome}
            {m.ranqueado && <span className="text-mudo"> · {L(`${m.posicao}º na escada`, `#${m.posicao} on the ladder`)}</span>}
            {m.proximaDivisao && <span className="text-mudo"> · {L(`faltam ${m.proximaDivisao.faltam} pra ${m.proximaDivisao.nome}`, `${m.proximaDivisao.faltam} to ${m.proximaDivisao.nome}`)}</span>}
          </span>
        </Link>
        <span className="shrink-0 text-right">
          <span className="block font-spray text-[40px] font-black leading-none tabular-nums">{m.pontos}</span>
          <span className="block font-prova text-[10px] uppercase tracking-[0.12em] text-mudo">{L(`de ${e.regras.meta}`, `of ${e.regras.meta}`)}</span>
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5 text-center">
        <span className={`flex flex-col gap-1 p-2 ${e.hoje.ativo ? 'bg-rua text-asfalto-27' : 'border-2 border-dashed border-fio'}`}>
          <span className="font-impact text-[18px] uppercase leading-none">{e.hoje.ativo ? L('Ativo', 'Active') : L('Inativo', 'Inactive')}</span>
          <span className="font-prova text-[10px] uppercase tracking-[0.12em]">{L('hoje', 'today')}</span>
        </span>
        <span className="flex flex-col gap-1 bg-asfalto-27 p-2">
          <span className="font-impact text-[18px] leading-none tabular-nums">{somaram}/{e.regras.pontuamPorDia}</span>
          <span className="font-prova text-[10px] uppercase tracking-[0.12em] text-mudo">{L('somaram', 'counted')}</span>
        </span>
        <span className="flex flex-col gap-1 bg-asfalto-27 p-2">
          <span className="font-impact text-[18px] leading-none tabular-nums text-ouro-27">{m.sequencia}</span>
          <span className="font-prova text-[10px] uppercase tracking-[0.12em] text-mudo">{L('dias seguidos', 'day streak')}</span>
        </span>
      </div>

      {premio && (
        <p className="border-l-[3px] border-ouro-27 pl-3 font-prova text-[12px]">
          <span className="font-bold text-ouro-27">+{expCurto(premio.exp)} EXP</span> · {premio.rotulo} · <span className="text-mudo">{L(`falta ${premio.falta}`, `${premio.falta} to go`)}</span>
        </p>
      )}

      {e.hoje.perdeSeNaoJogar > 0 && (
        <p className="border-l-[3px] border-baixa pl-3 font-prova text-[12px]">
          {L(`Sem partida hoje: −${e.hoje.perdeSeNaoJogar} pontos à meia-noite.`, `No match today: −${e.hoje.perdeSeNaoJogar} points at midnight.`)}
        </p>
      )}

      <button
        type="button"
        disabled={abrindo || semJogo}
        onClick={() => { void jogar(); }}
        className="flex min-h-[56px] w-full items-center justify-between bg-rua px-4 text-left text-asfalto-27 disabled:opacity-50"
      >
        <span>
          <span className="block font-impact text-[22px] uppercase leading-none">
            {abrindo ? L('Sorteando o adversário…', 'Drawing the opponent…')
              : semJogo ? L('Volte amanhã', 'Come back tomorrow')
                : e.hoje.ativo ? L('Jogar mais uma', 'Play another') : L('Jogar e ficar ativo', 'Play and stay active')}
          </span>
          <span className="mt-1 block font-prova text-[11px]">
            {e.hoje.restamQuePontuam > 0
              ? L(`Mais ${e.hoje.restamQuePontuam} somam pontos hoje`, `${e.hoje.restamQuePontuam} more count today`)
              : L('As de hoje já não somam · jogue pela sequência', "Today's don't count anymore · play for the streak")}
          </span>
        </span>
        <span aria-hidden className="font-impact text-[28px]">▶</span>
      </button>
      {erro && <p className="font-prova text-[12px] text-baixa">{erro}</p>}
    </section>
  );
}
