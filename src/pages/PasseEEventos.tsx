/**
 * /eventos — Fase 4 do plano "Olefoot engajado".
 * Passe da temporada (trilha grátis + premium em breve), clássico de domingo,
 * copa de fim de semana (cargo Campeão+) e o evento da temporada.
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BackButton } from '@/components/BackButton';
import { BarraSegmentos, SecaoRua, UmaLinha } from '@/components/ui';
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
  rivalDoClube, trilhaGratis, trilhaPremium,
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
      setErro(L('Não deu pra montar a partida agora. Tente de novo.', "Couldn't set up the match right now. Try again."));
      setAbrindo(false);
    }
  };
  const resgatar = (chave: string, amount: number, origem: string) => dispatch({ type: 'CLAIM_MISSION_REWARD', chave, amount, historySource: origem });

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-8 px-3 pb-28 sm:px-4 md:pb-12">
      <BackButton to="/" label={L('Início', 'Home')} />
      {erro ? <div className="border-2 border-baixa px-3 py-2 font-prova text-[12px] text-papel">{erro}</div> : null}

      <section className="flex flex-col gap-3" aria-label={L('Clássico de domingo', 'Sunday derby')}>
        <SecaoRua label={L('Clássico de domingo', 'Sunday derby')} />
        <h2 className="font-voz text-[clamp(30px,8vw,46px)] leading-[0.9] text-papel">{club.shortName ?? club.name} × {rival.nome}</h2>
        <span className="font-prova text-[12px] text-mudo">
          {L(`Seu rival de sempre. Um clássico por domingo: vitória paga ${formatExp(premioDoClassico(cargo))} EXP, +${XP.classico} XP no passe e traz 3% de torcida. Retrospecto: ${ev.classico.v}V ${ev.classico.e}E ${ev.classico.d}D.`,
            `Your eternal rival. One derby per Sunday: a win pays ${formatExp(premioDoClassico(cargo))} EXP, +${XP.classico} pass XP and 3% more fans. Record: ${ev.classico.v}W ${ev.classico.e}D ${ev.classico.d}L.`)}
        </span>
        {podeJogarClassico(ev, hoje) ? (
          <button type="button" disabled={abrindo} onClick={() => void jogarContra(idDoClassico(hoje), rival.nome, rival.sigla, forcaDoXi + 1)} className="self-start bg-ouro-27 px-4 py-2 font-impact text-[16px] uppercase text-asfalto disabled:opacity-50">{L('Jogar o clássico', 'Play the derby')}</button>
        ) : (
          <span className="font-prova text-[12px] font-bold text-mudo">{eDomingo(hoje) ? L('Clássico de hoje já foi. Até domingo que vem.', "Today's derby is done. See you next Sunday.") : L('Abre no domingo.', 'Opens on Sunday.')}</span>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label={L('Copa de fim de semana', 'Weekend cup')}>
        <SecaoRua label={L('Copa de fim de semana', 'Weekend cup')} />
        {cargo < 5 ? (
          <span className="font-prova text-[12px] text-mudo">{L(`Abre no cargo ${CAREER_TIERS[4]!.name} (${formatExp(CAREER_TIERS[4]!.minExp)} EXP na carreira).`, `Opens at the ${CAREER_TIERS[4]!.name} rank (${formatExp(CAREER_TIERS[4]!.minExp)} career EXP).`)}</span>
        ) : (
          <>
            <span className="font-prova text-[12px] text-mudo">{L(`Sábado e domingo, 4 jogos de mata-mata. Empate ou derrota elimina. Campeão leva ${formatExp(PREMIO_DA_COPA)} EXP e o troféu. Títulos: ${ev.copa.titulos}.`, `Saturday and Sunday, 4 knockout games. A draw or loss knocks you out. The champion takes ${formatExp(PREMIO_DA_COPA)} EXP and the trophy. Titles: ${ev.copa.titulos}.`)}</span>
            <div className="flex gap-1">{RODADAS_DA_COPA.map((r, i) => <span key={r} className={cn('flex-1 border-2 px-1 py-1 text-center font-prova text-[10.5px] font-bold uppercase', i < copa.rodada ? 'border-ouro-27 bg-ouro-27 text-asfalto' : i === copa.rodada && !copa.eliminado ? 'border-ouro-27 text-ouro-27' : 'border-linha text-mudo')}>{r}</span>)}</div>
            {!eFimDeSemana(hoje) ? (
              <span className="font-prova text-[12px] font-bold text-mudo">{L('Abre no sábado.', 'Opens on Saturday.')}</span>
            ) : copa.rodada >= 4 ? (
              <span className="font-impact text-[18px] uppercase text-ouro-27">{L('Campeão deste fim de semana!', 'Champion this weekend!')}</span>
            ) : copa.eliminado ? (
              <span className="font-prova text-[12px] font-bold text-mudo">{L('Eliminado. Volta no próximo fim de semana.', 'Knocked out. Back next weekend.')}</span>
            ) : (() => {
              const a = adversarioDaCopa(semana, copa.rodada, forcaDoXi);
              return <button type="button" disabled={abrindo} onClick={() => void jogarContra(idDaCopa(semana, copa.rodada), a.nome, a.sigla, a.forca)} className="self-start bg-ouro-27 px-4 py-2 font-impact text-[16px] uppercase text-asfalto disabled:opacity-50">{L(`${RODADAS_DA_COPA[copa.rodada]} contra ${a.nome}`, `${RODADAS_DA_COPA[copa.rodada]} vs ${a.nome}`)}</button>;
            })()}
          </>
        )}
      </section>

      {evento ? (
        <section className="flex flex-col gap-3" aria-label={evento.nome}>
          <SecaoRua label={evento.nome} />
          <span className="font-prova text-[12px] text-mudo">{evento.descricao} {noEvento(evento, hoje) ? '' : hoje < evento.inicio ? L('Ainda não começou.', 'Not started yet.') : L('Já terminou.', 'Already over.')}</span>
          <ul className="flex flex-col gap-2">
            {evento.marcos.map((m) => {
              const k = chaveDoFestival(evento.id, m.vitorias);
              return (
                <li key={m.vitorias} className={cn('flex items-center justify-between gap-3 border-2 px-3 py-2', vitFest >= m.vitorias ? 'border-ouro-27' : 'border-linha')}>
                  <span className="font-impact text-[15px] uppercase text-papel">{L(`${m.vitorias} vitórias`, `${m.vitorias} wins`)} · {Math.min(vitFest, m.vitorias)}/{m.vitorias}</span>
                  {pegou(k) ? <span className="font-prova text-[11.5px] font-bold uppercase text-mudo">{L('Resgatado', 'Claimed')}</span>
                    : vitFest >= m.vitorias ? <button type="button" onClick={() => resgatar(k, m.exp, evento.nome)} className="bg-ouro-27 px-3 py-1 font-impact text-[14px] uppercase text-asfalto">+{formatExp(m.exp)}</button>
                    : <span className="font-prova text-[11.5px] text-mudo">+{formatExp(m.exp)}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-3" aria-label={L('Passe da temporada', 'Season pass')}>
        <SecaoRua label={L('Passe da temporada', 'Season pass')} />
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-voz text-[30px] leading-none text-papel">{L(`Nível ${nivel}`, `Level ${nivel}`)}<span className="font-prova text-[14px] text-mudo"> / {NIVEIS_DO_PASSE}</span></span>
          <span className="font-prova text-[12px] text-mudo">{xp % XP_POR_NIVEL}/{XP_POR_NIVEL} XP</span>
        </div>
        <BarraSegmentos valor={Math.floor((xp % XP_POR_NIVEL) / 10)} max={10} />
        <span className="font-prova text-[11.5px] text-mudo">{L(`Jogar +${XP.jogo} XP · vencer +${XP.vitoria} · desafio diário +${XP.desafio} · clássico +${XP.classico}. Recomeça a cada temporada.`, `Play +${XP.jogo} XP · win +${XP.vitoria} · daily challenge +${XP.desafio} · derby +${XP.classico}. Resets every season.`)}</span>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {trilhaGratis().map((p) => {
            const k = chaveDoPasse(TEMPORADA_ATUAL, p.nivel);
            const aberto = nivel >= p.nivel;
            return (
              <li key={p.nivel} className={cn('flex flex-col gap-1 border-2 px-2.5 py-2', aberto ? 'border-ouro-27' : 'border-linha opacity-60')}>
                <span className="font-prova text-[10.5px] font-bold uppercase text-mudo">{L(`Nível ${p.nivel}`, `Level ${p.nivel}`)}{p.titulo ? ` · ${p.titulo}` : ''}</span>
                {pegou(k) ? <span className="font-prova text-[12px] text-mudo">{L('Resgatado', 'Claimed')}</span>
                  : aberto ? <button type="button" onClick={() => resgatar(k, p.exp, L(`Passe · nível ${p.nivel}`, `Pass · level ${p.nivel}`))} className="bg-ouro-27 px-2 py-1 font-impact text-[14px] uppercase text-asfalto">+{formatExp(p.exp)}</button>
                  : <UmaLinha className="font-impact text-[14px] text-papel">+{formatExp(p.exp)} EXP</UmaLinha>}
              </li>
            );
          })}
        </ul>
        <div className="flex flex-col gap-1 border-2 border-dashed border-linha px-3 py-2.5">
          <span className="font-impact text-[15px] uppercase text-papel">{L('Trilha premium · em breve', 'Premium track · coming soon')}</span>
          <span className="font-prova text-[11.5px] text-mudo">{trilhaPremium().map((p) => `${p.nivel}: ${p.descricao}`).join(' · ')}</span>
          <span className="font-prova text-[11px] text-mudo">{L('Só visual: nada da trilha premium mexe em força ou ranking.', 'Cosmetic only: nothing in the premium track affects strength or ranking.')}</span>
        </div>
      </section>
    </div>
  );
}
