/**
 * DailyCycleHero — a porta da Coroa do Dia dentro da Liga Global.
 *
 * 31/12 (simplificação): era um painel inteiro (corrida, chave e campeão)
 * repetido aqui; a tela dele é /liga-global/hoje. Aqui fica o que interessa
 * numa linha: a sua posição e quanto falta, o mata-mata rolando ou o campeão.
 */
import { L } from '@/i18n/L';
import { useDailyCycle } from '@/hooks/useDailyCycle';
import { PortaArte } from '@/components/ui';

function falta(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000));
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${String(m % 60).padStart(2, '0')}min` : `${m}min`;
}

export function DailyCycleHero() {
  const daily = useDailyCycle();
  // Sem nada do dia ainda: esconde (evita "buraco" na página).
  if (daily.standings.length === 0 && daily.recentCrowns.length === 0 && daily.bracket.length === 0) return null;

  const linha =
    daily.phase === 'crowned' && daily.todayCrown
      ? L(`Campeão: ${daily.todayCrown.clubName}`, `Champion: ${daily.todayCrown.clubName}`)
      : daily.phase === 'knockout'
        ? L('Mata-mata rolando agora', 'Knockout happening now')
        : L(`Mata-mata em ${falta(daily.msToCut)}`, `Knockout in ${falta(daily.msToCut)}`);
  return (
    <PortaArte
      titulo={L('Coroa do Dia', 'Crown of the Day')}
      linha={linha}
      arte="copa"
      foco="50% 30%"
      to="/liga-global/hoje"
      selo={daily.phase === 'qualifying' && daily.myRank != null ? L(`${daily.myRank}º`, `#${daily.myRank}`) : undefined}
    />
  );
}
