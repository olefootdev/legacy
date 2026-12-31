/**
 * /eventos — Fase 4 do plano "Olefoot engajado".
 * Passe da temporada (trilha grátis), clássico de domingo,
 * copa de fim de semana (cargo Campeão+) e o evento da temporada.
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarraSegmentos, BotaoRua, Dobra, SecaoRua, TopoPagina, UmaLinha } from '@/components/ui';
import { useGameDispatch, useGameStore } from '@/game/store';
import { TEMPORADA_ATUAL } from '@/game/temporada';
import { diaDeBrasilia } from '@/game/dailyChallenges';
import { L } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { formatExp } from '@/systems/economy';
import { computeCareerTier, CAREER_TIERS } from '@/systems/careerTiers';
import type { OpponentStub } from '@/entities/types';
import { ovrDe, semanaISO } from '@/elenco/elencoVivo';
import {
  NIVEIS_DO_PASSE, PREMIO_DA_COPA, RODADAS_DA_COPA, XP, XP_POR_NIVEL, adversarioDaCopa, chaveDoFestival, chaveDoPasse, copaDaSemana,
  eDomingo, eFimDeSemana, eventoDe, eventosVazio, idDaCopa, idDoClassico, nivelDoPasse, noEvento, podeJogarClassico, premioDoClassico,
  rivalDoClube, trilhaGratis,
} from '@/eventos/eventos';

export default function PasseEEventos() {
  const dispatch = useGameDispatch();
  const navigate = useNavigate();
  const salvo = useGameStore((s) => s.eventos);
  const ev = salvo ?? eventosVazio();
  const club = useGameStore((s) => s.club);
  const players = useGameStore((s) => s.players);
  const lineup = useGameStore((s) => s.lineup);
  const resgatadas = useGameStore((s) => s.missoesResgatadas);
  const exp = useGameStore((s) => s.finance.expLifetimeEarned ?? 0);
  const cargo = computeCareerTier(exp).id;
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const hoje = diaDeBrasilia();
  const semana = semanaISO(hoje);
  const xp = ev.passe.temporada === TEMPORADA_ATUAL ? ev.passe.xp : 0;
  const nivel = nivelDoPasse(xp);
  const pegou = (k: string) => (resgatadas ?? []).includes(k);
  const forcaDoXi = useMemo(() => {
    const xi = Object.values(lineup).map((id) => players[id]).filter(Boolean);
    return xi.length ? Math.round(xi.reduce((a, p) => a + ovrDe(p!), 0) / xi.length) : 60;
  }, [lineup, players]);
  const rival = rivalDoClube(club.id);
  const copa = copaDaSemana(ev.copa, semana);
  const evento = eventoDe(TEMPORADA_ATUAL);
  const vitFest = evento && ev.festival.id === evento.id ? ev.festival.vitorias : 0;

  const jogarContra = async (id: string, nome: string, sigla: string, forca: number) => {
    setAbrindo(true);
    setErro(null);
    try {
      const { fetchOpponentRoster } = await import('@/match/opponentRosterClient');
      const roster = await fetchOpponentRoster({ clubName: nome, clubShort: sigla }).catch(() => null);
      const stub: OpponentStub = { id, name: nome, shortName: sigla, strength: forca, genesisAwayPlayers: roster?.players, formationScheme: (roster?.formationScheme as OpponentStub['formationScheme']) ?? '4-3-3' };
      dispatch({ type: 'ADMIN_PATCH_NEXT_FIXTURE', partial: { opponent: stub, awayName: stub.name } });
      navigate('/match/quick');
    } catch {
      setErro(L('Não deu agora. Tente de novo.', "Didn't work. Try again."));
      setAbrindo(false);
    }
  };
  const resgatar = (chave: string, amount: number, origem: string) => dispatch({ type: 'CLAIM_MISSION_REWARD', chave, amount, historySource: origem });

  const trilha = trilhaGratis();
  const prontos = trilha.filter((p) => nivel >= p.nivel && !pegou(chaveDoPasse(TEMPORADA_ATUAL, p.nivel)));
  const festaAberta = !!evento && noEvento(evento, hoje);
  const marcosProntos = (evento?.marcos ?? []).filter((m) => vitFest >= m.vitorias && !pegou(chaveDoFestival(evento!.id, m.vitorias)));
  const classicoAberto = podeJogarClassico(ev, hoje);
  const pegarPasse = (p: (typeof trilha)[number]) => resgatar(chaveDoPasse(TEMPORADA_ATUAL, p.nivel), p.exp, L(`Passe · nível ${p.nivel}`, `Pass · level ${p.nivel}`));
  const botaoOuro = 'min-h-[48px] shrink-0 bg-ouro-27 px-4 font-impact text-[18px] uppercase text-asfalto-27';

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6 px-3.5 pb-8">
      <TopoPagina titulo={L('Eventos', 'Events')} arte="copa" foco="50% 20%" voltar="/" />
      {erro ? <p role="alert" className="border-l-[5px] border-baixa bg-concreto px-4 py-3 text-[16px] text-papel">{erro}</p> : null}

      <section className="flex flex-col gap-3 bg-concreto p-4" aria-label={L('Clássico de domingo', 'Sunday derby')}>
        <SecaoRua label={L('Clássico de domingo', 'Sunday derby')} aside={<span className="text-ouro-27">+{formatExp(premioDoClassico(cargo))}</span>} />
        <p className="font-voz text-[clamp(28px,8vw,42px)] leading-[0.95] text-papel">{club.shortName ?? club.name} × {rival.nome}</p>
        {classicoAberto ? (
          <BotaoRua busy={abrindo} onClick={() => void jogarContra(idDoClassico(hoje), rival.nome, rival.sigla, forcaDoXi + 1)}>{L('Jogar', 'Play')}</BotaoRua>
        ) : (
          <span className="font-impact text-[18px] uppercase text-suave">{eDomingo(hoje) ? L('Já jogado. Volta domingo.', 'Played. Back next Sunday.') : L('Abre no domingo', 'Opens on Sunday')}</span>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label={L('Passe da temporada', 'Season pass')}>
        <SecaoRua label={L('Passe', 'Pass')} aside={L(`Nível ${nivel}/${NIVEIS_DO_PASSE}`, `Level ${nivel}/${NIVEIS_DO_PASSE}`)} />
        <BarraSegmentos valor={Math.floor((xp % XP_POR_NIVEL) / 10)} max={10} />
        {prontos.slice(0, 3).map((p) => (
          <div key={p.nivel} className="flex min-h-[64px] items-center justify-between gap-3 bg-concreto px-4 py-2">
            <span className="font-impact text-[20px] uppercase text-papel">{L(`Nível ${p.nivel}`, `Level ${p.nivel}`)}</span>
            <button type="button" onClick={() => pegarPasse(p)} className={botaoOuro}>+{formatExp(p.exp)}</button>
          </div>
        ))}
      </section>

      {evento && marcosProntos.length ? (
        <section className="flex flex-col gap-2" aria-label={evento.nome}>
          <SecaoRua label={evento.nome} />
          {marcosProntos.map((m) => (
            <div key={m.vitorias} className="flex min-h-[64px] items-center justify-between gap-3 bg-concreto px-4 py-2">
              <span className="font-impact text-[20px] uppercase text-papel">{L(`${m.vitorias} vitórias`, `${m.vitorias} wins`)}</span>
              <button type="button" onClick={() => resgatar(chaveDoFestival(evento.id, m.vitorias), m.exp, evento.nome)} className={botaoOuro}>+{formatExp(m.exp)}</button>
            </div>
          ))}
        </section>
      ) : null}

      <div className="flex flex-col">
        <Dobra titulo={L('Copa de fim de semana', 'Weekend cup')} aberta={cargo >= 5 && eFimDeSemana(hoje) && copa.rodada < 4 && !copa.eliminado}>
          {cargo < 5 ? (
            <p className="text-[16px] text-suave">{L(`Abre no cargo ${CAREER_TIERS[4]!.name}: ${formatExp(CAREER_TIERS[4]!.minExp)} EXP na carreira.`, `Opens at the ${CAREER_TIERS[4]!.name} rank: ${formatExp(CAREER_TIERS[4]!.minExp)} career EXP.`)}</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">{RODADAS_DA_COPA.map((r, i) => <span key={r} className={cn('border-2 px-1 py-2 text-center font-impact text-[16px] uppercase leading-none', i < copa.rodada ? 'border-ouro-27 bg-ouro-27 text-asfalto-27' : i === copa.rodada && !copa.eliminado ? 'border-ouro-27 text-ouro-27' : 'border-linha text-mudo')}>{r}</span>)}</div>
              {!eFimDeSemana(hoje) ? (
                <span className="font-impact text-[18px] uppercase text-suave">{L('Abre no sábado', 'Opens on Saturday')}</span>
              ) : copa.rodada >= 4 ? (
                <span className="font-impact text-[22px] uppercase text-ouro-27">{L('Você é o campeão!', 'You are the champion!')}</span>
              ) : copa.eliminado ? (
                <span className="font-impact text-[18px] uppercase text-suave">{L('Eliminado. Volta sábado.', 'Knocked out. Back Saturday.')}</span>
              ) : (() => {
                const a = adversarioDaCopa(semana, copa.rodada, forcaDoXi);
                return (
                  <>
                    <p className="font-voz text-[26px] leading-none text-papel">{L(`Contra ${a.nome}`, `vs ${a.nome}`)}</p>
                    <BotaoRua variante={classicoAberto ? 'contorno' : 'corre'} busy={abrindo} onClick={() => void jogarContra(idDaCopa(semana, copa.rodada), a.nome, a.sigla, a.forca)}>{L('Jogar', 'Play')}</BotaoRua>
                  </>
                );
              })()}
              <p className="text-[15px] leading-relaxed text-suave">{L(`Quatro jogos. Só a vitória passa. O campeão leva ${formatExp(PREMIO_DA_COPA)} EXP. Seus títulos: ${ev.copa.titulos}.`, `Four games. Only a win goes through. The champion takes ${formatExp(PREMIO_DA_COPA)} EXP. Your titles: ${ev.copa.titulos}.`)}</p>
            </>
          )}
        </Dobra>

        {evento ? (
          <Dobra titulo={evento.nome} valor={festaAberta ? L(`${vitFest} vitórias`, `${vitFest} wins`) : undefined}>
            <p className="text-[15px] leading-relaxed text-suave">{evento.descricao} {festaAberta ? '' : hoje < evento.inicio ? L('Ainda não começou.', 'Not started yet.') : L('Já terminou.', 'Already over.')}</p>
            <ul className="flex flex-col">
              {evento.marcos.map((m) => (
                <li key={m.vitorias} className={cn('flex min-h-[48px] items-center justify-between gap-3 border-b-2 border-linha', vitFest >= m.vitorias ? 'text-ouro-27' : 'text-papel')}>
                  <span className="font-impact text-[18px] uppercase">{L(`${m.vitorias} vitórias`, `${m.vitorias} wins`)} · {Math.min(vitFest, m.vitorias)}/{m.vitorias}</span>
                  <span className="text-[16px]">{pegou(chaveDoFestival(evento.id, m.vitorias)) ? L('Resgatado', 'Claimed') : `+${formatExp(m.exp)}`}</span>
                </li>
              ))}
            </ul>
          </Dobra>
        ) : null}

        <Dobra titulo={L('Prêmios do passe', 'Pass rewards')} valor={prontos.length > 3 ? L(`${prontos.length} prontos`, `${prontos.length} ready`) : undefined}>
          <p className="text-[15px] leading-relaxed text-suave">{L(`Jogar +${XP.jogo} XP, vencer +${XP.vitoria}, desafio +${XP.desafio}, clássico +${XP.classico}.`, `Play +${XP.jogo} XP, win +${XP.vitoria}, challenge +${XP.desafio}, derby +${XP.classico}.`)}</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {trilha.map((p) => {
              const aberto = nivel >= p.nivel;
              return (
                <li key={p.nivel} className={cn('flex min-w-0 flex-col gap-1.5 border-2 px-3 py-2.5', aberto ? 'border-ouro-27' : 'border-linha')}>
                  <span className="text-[14px] text-suave">{L(`Nível ${p.nivel}`, `Level ${p.nivel}`)}{p.titulo ? ` · ${p.titulo}` : ''}</span>
                  {pegou(chaveDoPasse(TEMPORADA_ATUAL, p.nivel)) ? <span className="text-[16px] text-mudo">{L('Resgatado', 'Claimed')}</span>
                    : aberto ? <button type="button" onClick={() => pegarPasse(p)} className={botaoOuro}>+{formatExp(p.exp)}</button>
                    : <UmaLinha className="font-impact text-[18px] text-papel">+{formatExp(p.exp)}</UmaLinha>}
                </li>
              );
            })}
          </ul>
        </Dobra>

        <Dobra titulo={L('Seu rival', 'Your rival')}>
          <p className="text-[16px] leading-relaxed text-suave">{L(`${rival.nome}: ${ev.classico.v} vitórias, ${ev.classico.e} empates, ${ev.classico.d} derrotas. Vencer traz 3% de torcida.`, `${rival.nome}: ${ev.classico.v} wins, ${ev.classico.e} draws, ${ev.classico.d} losses. A win brings 3% more fans.`)}</p>
        </Dobra>
      </div>
    </div>
  );
}
