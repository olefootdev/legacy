/**
 * /manager/carreira — a carreira do manager (Fase 1 do plano "Olefoot engajado").
 * Cargo, reputação, vantagens de cada cargo, primeira semana, premiação
 * (Manager do Mês e Best Manager of the Year) e o histórico das temporadas.
 */
import { useMemo } from 'react';
import { BackButton } from '@/components/BackButton';
import { BarraSegmentos, SecaoRua, UmaLinha } from '@/components/ui';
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
      {l.lendas > 0 ? <span className="shrink-0 font-prova text-[11px] text-mudo">{l.lendas}× {L('Lenda', 'Legend')}</span> : null}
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
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-8 px-3 pb-28 sm:px-4 md:pb-12">
      <BackButton to="/manager" label="Manager" />

      <section className="flex flex-col gap-3" aria-label={L('Carreira', 'Career')}>
        <SecaoRua label={L('Carreira', 'Career')} />
        <h1 className="font-voz text-[clamp(40px,10vw,64px)] leading-[0.9] text-papel">{cargo.name}</h1>
        <UmaLinha className="font-prova text-[12px] text-mudo">{L(`${formatExp(exp)} EXP na carreira · o cargo nunca cai`, `${formatExp(exp)} career EXP · your rank never drops`)}</UmaLinha>
        <div className="flex flex-col gap-2 border-2 border-linha px-4 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-prova text-[11.5px] font-bold uppercase tracking-[0.2em] text-mudo">{L('Reputação', 'Reputation')}</span>
            <span className="font-spray text-[28px] font-black leading-none text-papel tabular-nums">{rep.total}</span>
          </div>
          <UmaLinha className="font-impact text-[20px] uppercase text-papel">{rotuloDaReputacao(rep.total)}</UmaLinha>
          <BarraSegmentos valor={rep.total} max={100} />
          <span className="font-prova text-[11.5px] text-mudo">
            {L(`Forma ${rep.forma}/35 · renome ${rep.renome}/25 · conquistas ${rep.conquistas}/25 · metas ${rep.metas}/15`, `Form ${rep.forma}/35 · renown ${rep.renome}/25 · titles ${rep.conquistas}/25 · goals ${rep.metas}/15`)}
          </span>
        </div>
      </section>

      <BotaoDeAvisos />

      <PrimeiraSemanaCard />

      <section className="flex flex-col gap-3" aria-label={L('Vantagens', 'Perks')}>
        <SecaoRua label={L('O que cada cargo dá', 'What each rank gives')} />
        <ul className="flex flex-col gap-2">
          {vantagens().map((v) => {
            const tier = CAREER_TIERS.find((t) => t.id === v.cargo)!;
            const tem = cargo.id >= v.cargo;
            const noAr = vantagemNoAr(v.id);
            return (
              <li key={v.id} className={cn('flex min-w-0 flex-col gap-1 border-2 px-3 py-2.5', tem ? 'border-ouro-27' : 'border-linha opacity-70')}>
                <div className="flex min-w-0 items-baseline justify-between gap-3">
                  <UmaLinha className="font-impact text-[16px] uppercase text-papel">{v.titulo}</UmaLinha>
                  <span className="shrink-0 font-prova text-[11px] font-bold uppercase text-mudo">
                    {tem ? (noAr ? L('Seu', 'Yours') : L('Em breve', 'Coming soon')) : `${tier.name} · ${formatExp(tier.minExp)} EXP`}
                  </span>
                </div>
                <span className="font-prova text-[12px] text-mudo">{v.descricao}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-3" aria-label={L('Premiação', 'Awards')}>
        <SecaoRua label={L('Premiação', 'Awards')} />
        {premios === null ? (
          <span className="font-prova text-[12px] text-mudo">{L('Carregando a corrida…', 'Loading the race…')}</span>
        ) : typeof premios === 'string' ? (
          <span className="font-prova text-[12px] text-mudo">{premios === 'sem_sessao' ? L('Entre na sua conta para ver a corrida.', 'Sign in to see the race.') : L('A premiação está fora do ar agora. Tente mais tarde.', 'Awards are offline right now. Try later.')}</span>
        ) : (
          <>
            {premios.anoPassado?.vencedor ? (
              <div className="border-2 border-ouro-27 px-4 py-3">
                <span className="font-prova text-[11.5px] font-bold uppercase tracking-[0.2em] text-ouro-27">Best Manager of the Year {premios.anoPassado.periodo}</span>
                <UmaLinha className="font-voz text-[28px] leading-none text-papel">{premios.anoPassado.vencedor.clube?.nome ?? '—'}</UmaLinha>
              </div>
            ) : null}
            <div className="flex flex-col gap-1">
              <UmaLinha className="font-impact text-[20px] uppercase text-papel">{`Best Manager of the Year ${premios.ano.periodo}`}</UmaLinha>
              <span className="font-prova text-[11.5px] text-mudo">
                {L(`Pontos da Legacy League no ano (até ${premios.regra.pontosPorDiaNoMaximo} por dia) + ${premios.regra.bonusPorLenda} por troféu da Lenda. O campeão leva ${formatExp(premios.regra.premioBestManager)} EXP e o troféu.`,
                  `Legacy League points this year (up to ${premios.regra.pontosPorDiaNoMaximo} a day) + ${premios.regra.bonusPorLenda} per Legend trophy. The winner takes ${formatExp(premios.regra.premioBestManager)} EXP and the trophy.`)}
              </span>
              <ul className="flex flex-col">
                {premios.ano.corrida.map((l) => <Linha key={`a${l.posicao}`} l={l} />)}
                {premios.ano.minha && !premios.ano.corrida.some((l) => l.voce) ? <Linha l={premios.ano.minha} /> : null}
              </ul>
              {!premios.ano.corrida.length ? <span className="font-prova text-[12px] text-mudo">{L('Ninguém pontuou ainda neste ano.', 'Nobody has scored this year yet.')}</span> : null}
            </div>
            <div className="flex flex-col gap-1">
              <UmaLinha className="font-impact text-[20px] uppercase text-papel">{L(`Manager do Mês · ${nomeDoMes(premios.mes.periodo)}`, `Manager of the Month · ${nomeDoMes(premios.mes.periodo)}`)}</UmaLinha>
              <span className="font-prova text-[11.5px] text-mudo">{L('Um por divisão da escada. Prêmio de 100 mil (Várzea) a 700 mil EXP (Lenda) quando o mês fecha.', 'One per ladder division. 100k (Várzea) to 700k EXP (Legend) when the month closes.')}</span>
              <ul className="flex flex-col">
                {premios.mes.porDivisao.map((d) => (
                  <li key={d.divisao} className={cn('flex min-w-0 items-center gap-3 border-b-2 border-linha py-2', d.vencedor.voce && 'text-ouro-27')}>
                    <span className="w-20 shrink-0 font-prova text-[11.5px] font-bold uppercase text-mudo">{d.nome}</span>
                    <UmaLinha className="min-w-0 flex-1 font-impact text-[16px] uppercase">{d.vencedor.clube?.nome ?? '—'}{d.vencedor.voce ? L(' (você)', ' (you)') : ''}</UmaLinha>
                    <span className="shrink-0 font-spray text-[18px] font-black tabular-nums">{d.vencedor.total}</span>
                  </li>
                ))}
              </ul>
              {premios.mesPassado.porDivisao.length ? (
                <span className="font-prova text-[11.5px] text-mudo">
                  {L(`Vencedores de ${nomeDoMes(premios.mesPassado.periodo)}: `, `Winners of ${nomeDoMes(premios.mesPassado.periodo)}: `)}
                  {premios.mesPassado.porDivisao.map((d) => `${d.nome} — ${d.vencedor.clube?.nome ?? '—'}`).join(' · ')}
                </span>
              ) : null}
            </div>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label={L('Histórico', 'History')}>
        <SecaoRua label={L('Histórico da carreira', 'Career history')} />
        <table className="w-full text-left font-prova text-[12px] text-papel">
          <thead className="text-mudo">
            <tr><th className="py-1">{L('Temporada', 'Season')}</th><th>{L('Cargo', 'Rank')}</th><th>V-E-D</th><th>{L('Títulos', 'Titles')}</th><th>{L('Reputação', 'Rep.')}</th></tr>
          </thead>
          <tbody>
            {[{ ...atual, temporada: `${TEMPORADA_ATUAL} ${L('(agora)', '(now)')}` }, ...historico].map((t) => (
              <tr key={t.temporada} className="border-t-2 border-linha">
                <td className="py-1.5">{t.temporada}</td>
                <td>{CAREER_TIERS.find((c) => c.id === t.cargo)?.name ?? t.cargo}</td>
                <td className="tabular-nums">{t.vitorias}-{t.empates}-{t.derrotas}</td>
                <td className="tabular-nums">{t.titulos}</td>
                <td className="tabular-nums">{t.reputacao}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <span className="font-prova text-[11px] text-mudo">{L('Cada virada de temporada guarda uma linha aqui; a carreira nunca zera.', 'Every season turnover keeps a row here; the career never resets.')}</span>
      </section>
    </div>
  );
}
