/**
 * /manager/carreira — a carreira do manager (Fase 1 do plano "Olefoot engajado").
 * Cargo, reputação, vantagens de cada cargo, primeira semana, premiação
 * (Manager do Mês e Best Manager of the Year) e o histórico das temporadas.
 */
import { useMemo } from 'react';
import { BarraSegmentos, Dobra, TopoPagina, UmaLinha } from '@/components/ui';
import { useGameStore } from '@/game/store';
import { CAREER_TIERS, computeCareerTier } from '@/systems/careerTiers';
import { formatExp } from '@/systems/economy';
import { L, LOCALE } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { reputacao, resumoDaTemporada, rotuloDaReputacao, vantagens, vantagemNoAr } from '@/carreira/carreira';
import { BotaoDeAvisos } from '@/carreira/BotaoDeAvisos';
import { PrimeiraSemanaCard } from '@/carreira/PrimeiraSemanaCard';
import { usePremiosDoManager, type LinhaPublica } from '@/carreira/premiosCliente';
import { useLegacyLeague } from '@/legacyLeague/useLegacyLeague';
import { TEMPORADA_ATUAL } from '@/game/temporada';

function nomeDoMes(periodo: string): string {
  const [a, m] = periodo.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function Linha({ l }: { l: LinhaPublica }) {
  return (
    <li className={cn('flex min-w-0 items-center gap-3 border-b-2 border-linha py-2', l.voce && 'text-ouro-27')}>
      <span className="w-7 shrink-0 font-impact text-[16px] text-mudo">{l.posicao ?? '–'}</span>
      <UmaLinha className="min-w-0 flex-1 font-impact text-[16px] uppercase">{l.clube?.nome ?? L('Clube', 'Club')}{l.voce ? L(' (você)', ' (you)') : ''}</UmaLinha>
      {l.lendas > 0 ? <span className="shrink-0 text-[14px] text-mudo">{l.lendas}× {L('Lenda', 'Legend')}</span> : null}
      <span className="shrink-0 font-spray text-[18px] font-black tabular-nums">{l.total}</span>
    </li>
  );
}

export default function Carreira() {
  const s = useGameStore((x) => x);
  const exp = s.finance?.expLifetimeEarned ?? 0;
  const cargo = computeCareerTier(exp);
  const liga = useLegacyLeague();
  const titulosDaLenda = liga && typeof liga === 'object' ? (liga.titulos?.length ?? 0) : 0;
  const rep = reputacao(s, { titulosDaLenda });
  const premios = usePremiosDoManager();
  const atual = useMemo(() => ({ ...resumoDaTemporada({ ...s, temporada: TEMPORADA_ATUAL }) }), [s]);
  const historico = [...(s.carreiraHistorico ?? [])].reverse();

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6 px-3.5 pb-8">
      <TopoPagina titulo={cargo.name} linha={L(`${formatExp(exp)} EXP na carreira`, `${formatExp(exp)} career EXP`)} arte="manager" foco="78% 50%" voltar="/manager" />

      <section className="flex flex-col gap-2 bg-concreto p-4" aria-label={L('Reputação', 'Reputation')}>
        <div className="flex items-end justify-between gap-3">
          <span className="min-w-0 font-impact text-[24px] uppercase leading-none text-papel">{rotuloDaReputacao(rep.total)}</span>
          <span className="font-impact text-[44px] leading-[0.85] text-papel tabular-nums">{rep.total}</span>
        </div>
        <BarraSegmentos valor={rep.total} max={100} />
      </section>

      <PrimeiraSemanaCard />

      <BotaoDeAvisos />

      <div className="flex flex-col">
      <Dobra titulo={L('O que cada cargo dá', 'Rank perks')}>
        <ul className="flex flex-col gap-2">
          {vantagens().filter((v) => vantagemNoAr(v.id)).map((v) => {
            const tier = CAREER_TIERS.find((t) => t.id === v.cargo)!;
            const tem = cargo.id >= v.cargo;
            return (
              <li key={v.id} className={cn('flex min-w-0 flex-col gap-1 border-2 px-3 py-2.5', tem ? 'border-ouro-27' : 'border-linha opacity-70')}>
                <div className="flex min-w-0 items-baseline justify-between gap-3">
                  <span className="min-w-0 font-impact text-[17px] uppercase leading-tight text-papel">{v.titulo}</span>
                  <span className="shrink-0 text-[14px] text-mudo">
                    {tem ? L('Seu', 'Yours') : `${tier.name} · ${formatExp(tier.minExp)} EXP`}
                  </span>
                </div>
                <span className="text-[15px] text-suave">{v.descricao}</span>
              </li>
            );
          })}
        </ul>
      </Dobra>

      <Dobra titulo={L('Prêmios', 'Awards')}>
        {premios === null ? (
          <span className="text-[15px] text-suave">{L('Carregando a corrida…', 'Loading the race…')}</span>
        ) : typeof premios === 'string' ? (
          <span className="text-[15px] text-suave">{premios === 'sem_sessao' ? L('Entre na sua conta para ver a corrida.', 'Sign in to see the race.') : L('A premiação está fora do ar agora. Tente mais tarde.', 'Awards are offline right now. Try later.')}</span>
        ) : (
          <>
            {premios.anoPassado?.vencedor ? (
              <div className="border-2 border-ouro-27 px-4 py-3">
                <span className="font-impact text-[17px] uppercase text-ouro-27">Best Manager of the Year {premios.anoPassado.periodo}</span>
                <UmaLinha className="font-voz text-[28px] leading-none text-papel">{premios.anoPassado.vencedor.clube?.nome ?? '—'}</UmaLinha>
              </div>
            ) : null}
            <div className="flex flex-col gap-1">
              <UmaLinha className="font-impact text-[20px] uppercase text-papel">{`Best Manager of the Year ${premios.ano.periodo}`}</UmaLinha>
              <span className="text-[15px] leading-relaxed text-suave">
                {L(`Pontos da Legacy League no ano (até ${premios.regra.pontosPorDiaNoMaximo} por dia) + ${premios.regra.bonusPorLenda} por troféu da Lenda. O campeão leva ${formatExp(premios.regra.premioBestManager)} EXP e o troféu.`,
                  `Legacy League points this year (up to ${premios.regra.pontosPorDiaNoMaximo} a day) + ${premios.regra.bonusPorLenda} per Legend trophy. The winner takes ${formatExp(premios.regra.premioBestManager)} EXP and the trophy.`)}
              </span>
              <ul className="flex flex-col">
                {premios.ano.corrida.map((l) => <Linha key={`a${l.posicao}`} l={l} />)}
                {premios.ano.minha && !premios.ano.corrida.some((l) => l.voce) ? <Linha l={premios.ano.minha} /> : null}
              </ul>
              {!premios.ano.corrida.length ? <span className="text-[15px] text-suave">{L('Ninguém pontuou ainda neste ano.', 'Nobody has scored this year yet.')}</span> : null}
            </div>
            <div className="flex flex-col gap-1">
              <UmaLinha className="font-impact text-[20px] uppercase text-papel">{L(`Manager do Mês · ${nomeDoMes(premios.mes.periodo)}`, `Manager of the Month · ${nomeDoMes(premios.mes.periodo)}`)}</UmaLinha>
              <span className="text-[15px] leading-relaxed text-suave">{L('Um por divisão da escada. Prêmio de 100 mil (Várzea) a 700 mil EXP (Lenda) quando o mês fecha.', 'One per ladder division. 100k (Várzea) to 700k EXP (Legend) when the month closes.')}</span>
              <ul className="flex flex-col">
                {premios.mes.porDivisao.map((d) => (
                  <li key={d.divisao} className={cn('flex min-w-0 items-center gap-3 border-b-2 border-linha py-2', d.vencedor.voce && 'text-ouro-27')}>
                    <span className="w-24 shrink-0 text-[14px] text-mudo">{d.nome}</span>
                    <UmaLinha className="min-w-0 flex-1 font-impact text-[16px] uppercase">{d.vencedor.clube?.nome ?? '—'}{d.vencedor.voce ? L(' (você)', ' (you)') : ''}</UmaLinha>
                    <span className="shrink-0 font-spray text-[18px] font-black tabular-nums">{d.vencedor.total}</span>
                  </li>
                ))}
              </ul>
              {premios.mesPassado.porDivisao.length ? (
                <span className="text-[15px] leading-relaxed text-suave">
                  {L(`Vencedores de ${nomeDoMes(premios.mesPassado.periodo)}: `, `Winners of ${nomeDoMes(premios.mesPassado.periodo)}: `)}
                  {premios.mesPassado.porDivisao.map((d) => `${d.nome} — ${d.vencedor.clube?.nome ?? '—'}`).join(' · ')}
                </span>
              ) : null}
            </div>
          </>
        )}
      </Dobra>

      <Dobra titulo={L('Histórico', 'History')}>
        <p className="text-[15px] leading-relaxed text-suave">{L(`Reputação: forma ${rep.forma}/35, renome ${rep.renome}/25, conquistas ${rep.conquistas}/25, metas ${rep.metas}/15.`, `Reputation: form ${rep.forma}/35, renown ${rep.renome}/25, titles ${rep.conquistas}/25, goals ${rep.metas}/15.`)}</p>
        <table className="w-full text-left text-[14px] text-papel">
          <thead className="text-mudo">
            <tr><th className="py-1">{L('Temporada', 'Season')}</th><th>{L('Cargo', 'Rank')}</th><th>V-E-D</th><th>{L('Títulos', 'Titles')}</th><th>{L('Rep.', 'Rep.')}</th></tr>
          </thead>
          <tbody>
            {[{ ...atual, temporada: L('2027 (agora)', '2027 (now)') }, ...historico].map((t) => (
              <tr key={t.temporada} className="border-t-2 border-linha">
                <td className="py-2">{t.temporada.replace(/^(\d{4})-\d{2}-\d{2}$/, '$1')}</td>
                <td>{CAREER_TIERS.find((c) => c.id === t.cargo)?.name ?? t.cargo}</td>
                <td className="tabular-nums">{t.vitorias}-{t.empates}-{t.derrotas}</td>
                <td className="tabular-nums">{t.titulos}</td>
                <td className="tabular-nums">{t.reputacao}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Dobra>
      </div>
    </div>
  );
}
