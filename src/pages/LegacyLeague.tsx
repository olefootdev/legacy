/**
 * LEGACY LEAGUE — a liga da Partida Viva (só se joga no modo LEGACY, em campo).
 *
 * A ESCADA (fundador, 10/12 — docs/OLEFOOT-ENGAJADO.md): pontos acumulam de 0 a
 * 1.000, a divisão é a faixa de pontos, até 10 partidas por dia somam, 1 partida
 * deixa o dia ativo e cada dia fora custa 3 × dias seguidos. Sempre contra o time
 * de outro manager real, sorteado pelo servidor; só vale com custódia + filme.
 * Liga Global e Liga Ole seguem no motor delas — esta é outra liga.
 */
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { L, LOCALE } from '@/i18n/L';
import { useGameDispatch } from '@/game/store';
import { abrirPartida, expCurto, lerLiga, type EstadoDaLiga, type PartidaDaLiga } from '@/legacyLeague/cliente';
import { deitarTela } from '@/partidaViva/orientacao';
import { ligarSom } from '@/partidaViva/som';

const ROTULO = 'font-prova text-[11px] font-bold uppercase tracking-[0.18em]';


function SeloDaPartida({ p }: { p: PartidaDaLiga }) {
  const [texto, tom] = p.status === 'valida'
    ? [`${p.golsPro}×${p.golsContra} · +${p.pontos}`, 'bg-rua text-asfalto-27']
    : p.status === 'aberta' ? [L('em aberto', 'open'), 'border border-linha text-suave']
      : p.status === 'invalida' ? [L('não validada', 'not validated'), 'border border-linha text-baixa']
        : [L('expirou', 'expired'), 'border border-linha text-mudo'];
  return <span className={`shrink-0 px-1.5 py-0.5 font-prova text-[11px] ${tom}`}>{texto}</span>;
}

export default function LegacyLeague() {
  const navigate = useNavigate();
  const dispatch = useGameDispatch();
  const [estado, setEstado] = useState<EstadoDaLiga | 'sem_sessao' | 'indisponivel' | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => { void lerLiga().then(setEstado); }, []);
  useEffect(carregar, [carregar]);

  const jogar = async () => {
    // O toque libera som e tela deitada (o navegador só deixa dentro de um gesto).
    void deitarTela();
    ligarSom();
    setAbrindo(true);
    setErro(null);
    const r = await abrirPartida();
    setAbrindo(false);
    if ('erro' in r) {
      setErro(r.erro === 'limite do dia' ? L('Chega por hoje: o limite diário da liga acabou.', "That's it for today: the league's daily limit is reached.") : L('A liga não abriu a partida agora. Tente de novo.', "The league couldn't open a match right now. Try again."));
      return;
    }
    dispatch({ type: 'ADMIN_PATCH_NEXT_FIXTURE', partial: { opponent: r.adversario, awayName: r.adversario.name } });
    navigate(`/match/ao-vivo?liga=${encodeURIComponent(r.partida)}`);
  };

  if (estado === null) return <div className="mx-auto max-w-xl px-4 py-8 font-prova text-[12px] text-mudo">{L('Carregando a liga…', 'Loading the league…')}</div>;
  if (estado === 'sem_sessao' || estado === 'indisponivel') {
    return (
      <div className="mx-auto max-w-xl px-4 py-8 text-papel">
        <h1 className="font-impact text-[40px] uppercase leading-none">Legacy League</h1>
        <p className="mt-3 font-prova text-[12px] text-mudo">
          {estado === 'sem_sessao' ? L('Entre na sua conta pra jogar a liga.', 'Sign in to play the league.') : L('A liga está fora do ar agora.', 'The league is offline right now.')}
        </p>
      </div>
    );
  }

  const e = estado;
  const semJogo = e.hoje.restantesHoje <= 0;
  const m = e.minha;
  const divNome = (id: string) => e.regras.divisoes.find((d) => d.id === id)?.nome ?? id;
  const proxima = m.proximaDivisao;
  const faixaAtual = e.regras.divisoes.find((d) => d.id === m.divisao)?.min ?? 0;
  const pctFaixa = proxima ? Math.max(0, Math.min(100, ((m.pontos - faixaAtual) / Math.max(1, proxima.faltam + m.pontos - faixaAtual)) * 100)) : 100;
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6 text-papel xl:max-w-3xl">
      <header>
        <p className={`${ROTULO} text-rua`}>— {L('A liga principal · quem entra todo dia sobe', 'The main league · show up daily, climb')}</p>
        <h1 className="mt-1 font-impact text-[44px] uppercase leading-none">Legacy League</h1>
        <p className="mt-1 font-prova text-[12px] text-mudo">
          {e.numero ? L(`Escada ${e.numero} · `, `Ladder ${e.numero} · `) : ''}
          {L(`de 0 a ${e.regras.meta} pontos · até ${e.regras.pontuamPorDia} partidas por dia somam · o primeiro a chegar a ${e.regras.meta} é campeão e a escada zera`, `0–${e.regras.meta} points · up to ${e.regras.pontuamPorDia} matches a day count · first to ${e.regras.meta} wins and the ladder resets`)}
        </p>
      </header>

      {e.campeao?.clube && (
        <div className="-rotate-1 self-start bg-ouro-27 px-3 py-2 text-asfalto-27">
          <p className="font-prova text-[10px] font-bold uppercase tracking-[0.18em]">
            {e.campeao.numero ? L(`♛ Campeão da escada ${e.campeao.numero}`, `♛ Ladder ${e.campeao.numero} champion`) : L(`Primeiro a chegar a ${e.regras.meta}`, `First to reach ${e.regras.meta}`)}
          </p>
          <p className="font-impact text-[22px] uppercase leading-none">{e.campeao.voce ? L('Você!', 'You!') : e.campeao.clube.nome}</p>
        </div>
      )}

      {/* Minha escada + o dia + jogar */}
      <section className="flex flex-col gap-4 bg-concreto p-4">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className={`${ROTULO} text-mudo`}>{L('Sua divisão', 'Your division')}</p>
            <p className="font-impact text-[38px] uppercase leading-none text-rua">{divNome(m.divisao)}</p>
            <p className="mt-1 font-prova text-[12px] text-suave">{m.ranqueado ? L(`${m.posicao}º na escada`, `#${m.posicao} on the ladder`) : L('Ainda fora da escada', 'Not on the ladder yet')}</p>
          </div>
          <div className="text-right">
            <p className="font-spray text-[48px] font-black leading-none tabular-nums">{m.pontos}</p>
            <p className="font-prova text-[11px] text-mudo">{L('pontos', 'points')}</p>
          </div>
        </div>
        {proxima && (
          <div className="flex flex-col gap-1">
            <span aria-hidden className="block h-2 bg-linha"><span className="block h-full bg-rua" style={{ width: `${pctFaixa}%` }} /></span>
            <span className="font-prova text-[11px] text-suave">{L(`Faltam ${proxima.faltam} pontos pra ${proxima.nome}`, `${proxima.faltam} points to ${proxima.nome}`)}</span>
          </div>
        )}

        {/* O DIA: o que faz o manager voltar */}
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className={`flex flex-col gap-1 p-2.5 ${e.hoje.ativo ? 'bg-rua text-asfalto-27' : 'border-2 border-dashed border-fio'}`}>
            <span className="font-impact text-[20px] uppercase leading-none">{e.hoje.ativo ? L('Ativo', 'Active') : L('Inativo', 'Inactive')}</span>
            <span className="font-prova text-[10px] uppercase tracking-[0.12em]">{L('hoje', 'today')}</span>
          </div>
          <div className="flex flex-col gap-1 bg-asfalto-27 p-2.5">
            <span className="font-impact text-[20px] leading-none tabular-nums">{Math.min(e.hoje.validas, e.regras.pontuamPorDia)}/{e.regras.pontuamPorDia}</span>
            <span className="font-prova text-[10px] uppercase tracking-[0.12em] text-mudo">{L('somaram hoje', 'counted today')}</span>
          </div>
          <div className="flex flex-col gap-1 bg-asfalto-27 p-2.5">
            <span className="font-impact text-[20px] leading-none tabular-nums text-ouro-27">{m.sequencia}</span>
            <span className="font-prova text-[10px] uppercase tracking-[0.12em] text-mudo">{L('dias seguidos', 'day streak')}</span>
          </div>
        </div>
        {e.hoje.perdeSeNaoJogar > 0 && (
          <p className="border-l-[3px] border-baixa pl-3 font-prova text-[12px] text-papel">
            {L(`Sem partida hoje você perde ${e.hoje.perdeSeNaoJogar} pontos à meia-noite.`, `No match today and you lose ${e.hoje.perdeSeNaoJogar} points at midnight.`)}
            {m.diasFora > 0 && L(` Já são ${m.diasFora} dia(s) fora.`, ` ${m.diasFora} day(s) away already.`)}
          </p>
        )}

        <button
          type="button"
          disabled={abrindo || semJogo}
          onClick={() => { void jogar(); }}
          className="flex min-h-[64px] w-full items-center justify-between bg-rua px-4 text-left text-asfalto-27 disabled:opacity-50"
        >
          <span>
            <span className="block font-impact text-[24px] uppercase leading-none">
              {abrindo ? L('Sorteando o adversário…', 'Drawing the opponent…') : semJogo ? L('Volte amanhã', 'Come back tomorrow') : L('Jogar partida da liga', 'Play a league match')}
            </span>
            <span className="mt-1 block font-prova text-[11px]">
              {e.hoje.restamQuePontuam > 0
                ? L(`Mais ${e.hoje.restamQuePontuam} somam pontos hoje · em campo, no Partida 3D`, `${e.hoje.restamQuePontuam} more count today · on the pitch, in Partida 3D`)
                : L('As de hoje já não somam pontos · jogue pela sequência', "Today's don't count anymore · play for the streak")}
            </span>
          </span>
          <span aria-hidden className="font-impact text-[30px]">▶</span>
        </button>
        {erro && <p className="font-prova text-[12px] text-baixa">{erro}</p>}
        <p className="font-prova text-[11px] leading-snug text-mudo">
          {L(`1 partida já deixa o dia ativo. Cada dia sem jogar custa ${e.regras.perdaPorDiaFora} pontos × os dias seguidos fora. O adversário é o time de outro manager; só vale a partida vista em campo e conferida pelo servidor.`,
            `1 match makes the day active. Each day without playing costs ${e.regras.perdaPorDiaFora} points × consecutive days away. Your opponent is another manager's team; only matches watched on the pitch and verified count.`)}
        </p>
      </section>

      {/* Prêmios em EXP (docs/OLEFOOT-ENGAJADO.md §7) */}
      {e.premios && (
        <section className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <p className={`${ROTULO} text-mudo`}>— {L('Prêmios em EXP', 'EXP rewards')}</p>
            {e.premios.total > 0 && (
              <p className="font-prova text-[11px] text-suave">{L('ganhos na escada:', 'earned on the ladder:')} <span className="font-bold text-ouro-27">{expCurto(e.premios.total)} EXP</span></p>
            )}
          </div>
          <ol className="flex flex-col gap-1">
            {e.premios.proximos.map((pr) => (
              <li key={pr.tipo} className="flex items-center gap-3 bg-concreto px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-sans text-[14px] font-bold">{pr.rotulo}</span>
                  <span className="block font-prova text-[11px] text-mudo">{L(`falta ${pr.falta}`, `${pr.falta} to go`)}</span>
                </span>
                <span className="shrink-0 font-impact text-[18px] leading-none text-ouro-27">+{expCurto(pr.exp)}</span>
              </li>
            ))}
          </ol>
          {e.premios.ganhos.length > 0 && (
            <ol className="flex flex-col">
              {e.premios.ganhos.slice(0, 5).map((pr) => (
                <li key={pr.chave} className="flex items-center gap-2 border-b border-linha px-2 py-1.5 font-prova text-[11px]">
                  <span className="text-rua">✓</span>
                  <span className="min-w-0 flex-1 truncate text-suave">
                    {pr.rotulo} · {new Date(pr.quando).toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit' })}
                  </span>
                  <span className="shrink-0 tabular-nums text-papel">+{expCurto(pr.exp)}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="font-prova text-[11px] leading-snug text-mudo">
            {L('O EXP cai na sua carteira na hora. Dia ativo paga mais quanto mais alta a divisão; subir de divisão paga na primeira vez.',
              'EXP lands in your wallet right away. Active days pay more in higher divisions; each promotion pays the first time.')}
          </p>
        </section>
      )}

      {/* Tabela */}
      <section>
        <p className={`${ROTULO} mb-2 text-mudo`}>— {L('A escada', 'The ladder')}</p>
        {e.tabela.length === 0 ? (
          <p className="border border-linha px-3 py-4 font-prova text-[12px] text-mudo">{L('Ninguém pontuou ainda. A primeira vitória lidera.', 'Nobody has scored yet. The first win takes the lead.')}</p>
        ) : (
          <ol className="flex flex-col">
            {e.tabela.map((l) => (
              <li key={l.posicao} className={`flex items-center gap-2 border-b border-linha px-2 py-2 font-prova text-[12px] ${l.voce ? 'bg-rua text-asfalto-27' : ''}`}>
                <span className="w-7 shrink-0 font-impact text-[16px] tabular-nums">{l.posicao}</span>
                <span className="min-w-0 flex-1 truncate font-sans text-[14px] font-bold">{l.voce ? L('Você', 'You') : l.clube?.nome ?? '—'}</span>
                <span className="hidden w-20 shrink-0 truncate text-right sm:block">{divNome(l.divisao)}</span>
                <span className="w-12 shrink-0 text-right tabular-nums" title={L('dias ativos', 'active days')}>{l.diasAtivos}d</span>
                <span className="w-9 shrink-0 text-right tabular-nums">{l.saldo > 0 ? `+${l.saldo}` : l.saldo}</span>
                <span className="w-9 shrink-0 text-right font-impact text-[16px] tabular-nums">{l.pontos}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Minhas partidas */}
      {e.partidas.length > 0 && (
        <section>
          <p className={`${ROTULO} mb-2 text-mudo`}>— {L('Suas partidas', 'Your matches')}</p>
          <ol className="flex flex-col gap-1">
            {e.partidas.map((p) => (
              <li key={p.id} className="flex items-center gap-2 bg-concreto px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-sans text-[14px] font-bold">{p.adversario?.nome ?? '—'}</span>
                  <span className="block font-prova text-[11px] text-mudo">
                    {new Date(p.quando).toLocaleString(LOCALE, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    {p.status === 'invalida' && p.motivo ? ` · ${p.motivo}` : ''}
                  </span>
                </span>
                <SeloDaPartida p={p} />
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
