/**
 * /clube/conselho — Fase 3 do plano "Olefoot engajado".
 * Metas da temporada, confiança do conselho, torcedores e o caixa semanal do clube.
 * O dono nunca é demitido: a confiança mexe no patrocínio e na torcida.
 */
import { BackButton } from '@/components/BackButton';
import { BarraSegmentos, SecaoRua, UmaLinha } from '@/components/ui';
import { useGameStore } from '@/game/store';
import { L } from '@/i18n/L';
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
  if (!c) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-3 pb-28 sm:px-4">
        <BackButton to="/clube" label={L('Clube', 'Club')} />
        <span className="font-prova text-[12px] text-mudo">{L('O conselho se reúne quando o elenco estiver completo (11 jogadores).', 'The board meets once the squad is complete (11 players).')}</span>
      </div>
    );
  }
  const conf = confiancaDoConselho(c.metas, c.contadores, torcida, form);
  const elenco = Object.values(players);
  const previsao = fecharSemana(c.semana ?? '', c.daSemana, c.torcedores, computeCareerTier(exp).id, conf, elenco);
  const ultimo = c.fechamentos[c.fechamentos.length - 1];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-8 px-3 pb-28 sm:px-4 md:pb-12">
      <BackButton to="/clube" label={L('Clube', 'Club')} />
      <section className="flex flex-col gap-3">
        <SecaoRua label={L('Conselho', 'Board')} />
        <h1 className="font-voz text-[clamp(36px,9vw,56px)] leading-[0.9] text-papel">{humorDoConselho(conf)}</h1>
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-prova text-[11.5px] font-bold uppercase tracking-[0.2em] text-mudo">{L('Confiança', 'Confidence')}</span>
          <span className="font-spray text-[28px] font-black leading-none tabular-nums text-papel">{conf}</span>
        </div>
        <BarraSegmentos valor={conf} max={100} />
        <span className="font-prova text-[12px] text-mudo">{L('O dono nunca é demitido. A confiança mexe no patrocínio e no crescimento da torcida.', 'The owner is never fired. Confidence moves sponsorship and fan growth.')}</span>
      </section>

      <section className="flex flex-col gap-3" aria-label={L('Metas', 'Goals')}>
        <SecaoRua label={L(`Metas da temporada · ${c.metasBatidas}/${c.metas.length}`, `Season goals · ${c.metasBatidas}/${c.metas.length}`)} />
        <ul className="flex flex-col gap-2">
          {c.metas.map((m) => {
            const p = progressoDaMeta(m, c.contadores, torcida);
            return (
              <li key={m.tipo} className={cn('flex flex-col gap-1.5 border-2 px-3 py-2.5', p >= 1 ? 'border-ouro-27' : 'border-linha')}>
                <div className="flex min-w-0 items-baseline justify-between gap-3">
                  <UmaLinha className="font-impact text-[16px] uppercase text-papel">{tituloDaMeta(m)}</UmaLinha>
                  <span className="shrink-0 font-prova text-[12px] font-bold tabular-nums text-mudo">{valorDaMeta(m, c.contadores, torcida)}/{m.alvo}{m.tipo === 'torcida' ? '%' : ''}</span>
                </div>
                <BarraSegmentos valor={Math.round(p * 10)} max={10} />
              </li>
            );
          })}
        </ul>
        <span className="font-prova text-[11.5px] text-mudo">{L('Cada meta batida soma na sua reputação de manager.', 'Every goal met adds to your manager reputation.')}</span>
      </section>

      <section className="flex flex-col gap-3" aria-label={L('Torcida', 'Fans')}>
        <SecaoRua label={L('Torcida', 'Fans')} />
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-voz text-[32px] leading-none text-papel tabular-nums">{c.torcedores.toLocaleString()}</span>
          <span className="font-prova text-[12px] text-mudo">{L(`torcedores · apoio ${Math.round(torcida)}%`, `fans · support ${Math.round(torcida)}%`)}</span>
        </div>
        <span className="font-prova text-[11.5px] text-mudo">{L('Vitória traz torcedor (+1,5%), derrota afasta (−1%). Mais torcida = mais bilheteria e loja.', 'Wins bring fans (+1.5%), losses drive them off (−1%). More fans = more gate and store income.')}</span>
      </section>

      <section className="flex flex-col gap-3" aria-label={L('Caixa', 'Cash')}>
        <SecaoRua label={L('Caixa do clube', 'Club cash')} />
        <table className="w-full font-prova text-[13px] text-papel">
          <tbody>
            <tr><td className="py-1 text-mudo">{L(`Esta semana (${c.daSemana.partidas} jogos)`, `This week (${c.daSemana.partidas} games)`)}</td><td className="text-right text-mudo">{L('previsão', 'forecast')}</td></tr>
            <tr><td className="py-1">{L('Bilheteria', 'Gate')}</td><td className="text-right tabular-nums">+{formatExp(previsao.bilheteria)}</td></tr>
            <tr><td className="py-1">{L('Loja', 'Store')}</td><td className="text-right tabular-nums">+{formatExp(previsao.loja)}</td></tr>
            <tr><td className="py-1">{L('Patrocínio', 'Sponsorship')}</td><td className="text-right tabular-nums">+{formatExp(previsao.patrocinio)}</td></tr>
            <tr><td className="py-1">{L('Folha salarial', 'Wages')}</td><td className="text-right tabular-nums">−{formatExp(folhaSalarial(elenco))}</td></tr>
            <tr className="border-t-2 border-linha"><td className="py-1.5 font-bold">{L('Lucro que entra na virada da semana', 'Profit paid when the week turns')}</td><td className="text-right font-bold tabular-nums text-ouro-27">+{formatExp(previsao.lucro)} EXP</td></tr>
          </tbody>
        </table>
        <span className="font-prova text-[11.5px] text-mudo">{L('Bilheteria, loja e patrocínio só rendem em semana com jogo. A folha nunca deixa o clube devendo.', 'Gate, store and sponsorship only pay in weeks with games. Wages never put the club in debt.')}</span>
        {ultimo ? <span className="font-prova text-[12px] text-mudo">{L(`Semana passada (${ultimo.semana}): +${formatExp(ultimo.lucro)} EXP`, `Last week (${ultimo.semana}): +${formatExp(ultimo.lucro)} EXP`)}</span> : null}
      </section>

      {c.historico.length ? (
        <section className="flex flex-col gap-2" aria-label={L('Temporadas', 'Seasons')}>
          <SecaoRua label={L('Temporadas anteriores', 'Past seasons')} />
          {c.historico.slice().reverse().map((h) => (
            <span key={h.temporada} className="font-prova text-[12px] text-mudo">{h.temporada} · {L('metas', 'goals')} {h.metasBatidas}/{h.metasTotal} · {L('confiança', 'confidence')} {h.confianca}</span>
          ))}
        </section>
      ) : null}
    </div>
  );
}
