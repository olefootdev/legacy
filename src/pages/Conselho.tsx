/**
 * /clube/conselho — Fase 3 do plano "Olefoot engajado".
 * Confiança do conselho e metas da temporada à vista; torcida, caixa da semana e
 * temporadas passadas em dobras. O dono nunca é demitido: a confiança mexe no
 * patrocínio e na torcida.
 */
import { BarraSegmentos, BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { useGameStore } from '@/game/store';
import { L, LOCALE } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { formatExp } from '@/systems/economy';
import { confiancaDoConselho, fecharSemana, folhaSalarial, humorDoConselho, progressoDaMeta, tituloDaMeta, valorDaMeta } from '@/clube/conselho';
import { useElencoVivo } from '@/elenco/useElencoVivo';
import { computeCareerTier } from '@/systems/careerTiers';

export default function Conselho() {
  useElencoVivo();
  const c = useGameStore((s) => s.conselho);
  const torcida = useGameStore((s) => s.crowd.supportPercent);
  const form = useGameStore((s) => s.form);
  const players = useGameStore((s) => s.players);
  const exp = useGameStore((s) => s.finance.expLifetimeEarned ?? 0);
  const casca = 'mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 px-3 pb-28 sm:px-4 md:pb-12';
  if (!c) {
    return (
      <div className={casca}>
        <TopoPagina titulo={L('Conselho', 'Board')} linha={L('Complete 11 jogadores para reunir.', 'Get 11 players to meet.')} arte="contrato" voltar="/clube">
          <BotaoRua to="/clube/elenco" className="mr-1 mt-1 self-start">{L('Ver elenco', 'See squad')}</BotaoRua>
        </TopoPagina>
      </div>
    );
  }
  const conf = confiancaDoConselho(c.metas, c.contadores, torcida, form);
  const elenco = Object.values(players);
  const previsao = fecharSemana(c.semana ?? '', c.daSemana, c.torcedores, computeCareerTier(exp).id, conf, elenco);
  const ultimo = c.fechamentos[c.fechamentos.length - 1];
  const caixa: Array<[string, string]> = [
    [L('Bilheteria', 'Gate'), `+${formatExp(previsao.bilheteria)}`],
    [L('Loja', 'Store'), `+${formatExp(previsao.loja)}`],
    [L('Patrocínio', 'Sponsorship'), `+${formatExp(previsao.patrocinio)}`],
    [L('Salários', 'Wages'), `−${formatExp(folhaSalarial(elenco))}`],
  ];
  if (ultimo) caixa.push([L('Semana passada', 'Last week'), `+${formatExp(ultimo.lucro)}`]);

  return (
    <div className={casca}>
      <TopoPagina titulo={L('Conselho', 'Board')} linha={`${humorDoConselho(conf)}.`} arte="contrato" foco="50% 30%" voltar="/clube">
        <div className="flex items-center gap-3">
          <BarraSegmentos valor={conf} max={100} className="flex-1" />
          <span className="font-impact text-[34px] leading-none tabular-nums text-papel" aria-label={L(`Confiança ${conf} de 100`, `Confidence ${conf} of 100`)}>{conf}</span>
        </div>
      </TopoPagina>

      <ul className="flex flex-col gap-2" aria-label={L('Metas da temporada', 'Season goals')}>
        {c.metas.map((m) => {
          const p = progressoDaMeta(m, c.contadores, torcida);
          return (
            <li key={m.tipo} className={cn('flex flex-col gap-2.5 border-2 bg-concreto px-3 py-3', p >= 1 ? 'border-ouro-27' : 'border-concreto')}>
              <div className="flex min-w-0 items-end justify-between gap-3">
                <span className="min-w-0 font-impact text-[19px] uppercase leading-[1.05] text-papel">{tituloDaMeta(m)}</span>
                <span className={cn('shrink-0 font-impact text-[24px] leading-none tabular-nums', p >= 1 ? 'text-ouro-27' : 'text-papel')}>
                  {valorDaMeta(m, c.contadores, torcida)}<span className="text-[17px] text-suave">/{m.alvo}{m.tipo === 'torcida' ? '%' : ''}</span>
                </span>
              </div>
              <BarraSegmentos valor={Math.round(p * 10)} max={10} tom={p >= 1 ? 'ouro' : 'rua'} />
            </li>
          );
        })}
      </ul>

      <BotaoRua to="/match/quick" className="mr-1 min-h-[58px] text-[24px]">{L('Jogar', 'Play')}</BotaoRua>

      <div className="flex flex-col">
        <Dobra titulo={L('Caixa da semana', 'This week’s cash')} valor={`+${formatExp(previsao.lucro)} EXP`}>
          <dl className="flex flex-col">
            {caixa.map(([rotulo, v]) => (
              <div key={rotulo} className="flex min-h-[40px] items-center justify-between gap-3 border-b border-linha">
                <dt className="text-[16px] text-suave">{rotulo}</dt>
                <dd className="font-impact text-[19px] text-papel tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="text-[15px] text-suave">{L('Só rende em semana com jogo. O clube nunca fica devendo.', 'Only pays in weeks with games. The club never owes.')}</p>
        </Dobra>
        <Dobra titulo={L('Torcida', 'Fans')} valor={c.torcedores.toLocaleString(LOCALE)}>
          <p className="text-[16px] text-papel">{L(`Apoio ${Math.round(torcida)}%. Vitória traz gente (+1,5%), derrota afasta (−1%).`, `Support ${Math.round(torcida)}%. Wins bring fans (+1.5%), losses drive them off (−1%).`)}</p>
        </Dobra>
        <Dobra titulo={L('Confiança', 'Confidence')} valor={conf}>
          <p className="text-[16px] text-papel">{L('Mexe no patrocínio e na torcida. Meta batida soma na sua reputação. Você nunca é demitido.', 'Moves sponsorship and fans. Goals met add to your reputation. You are never fired.')}</p>
        </Dobra>
        {c.historico.length ? (
          <Dobra titulo={L('Temporadas', 'Seasons')} valor={c.historico.length}>
            <ul className="flex flex-col">
              {c.historico.slice().reverse().map((h, i) => (
                <li key={h.temporada} className="flex min-h-[40px] items-center justify-between gap-3 border-b border-linha text-[16px] text-suave">
                  <span>{i === 0 ? L('Passada', 'Last') : L(`Há ${i + 1}`, `${i + 1} ago`)} · {L('metas', 'goals')} {h.metasBatidas}/{h.metasTotal}</span>
                  <span className="font-impact text-[19px] text-papel tabular-nums">{h.confianca}</span>
                </li>
              ))}
            </ul>
          </Dobra>
        ) : null}
      </div>
    </div>
  );
}
