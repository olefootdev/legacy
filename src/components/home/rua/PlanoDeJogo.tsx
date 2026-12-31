/**
 * PLANO DE JOGO — a decisão do próximo jogo, tomada na home (F1 dos 3 menus).
 *
 * Decisão do fundador (10/12): o plano escolhido aqui MUDA O JOGO DE VERDADE.
 * Não há atalho: a escolha vai pro mesmo `quickMatchIntensity` que o pré-jogo
 * e as partidas automáticas já leem, e na partida rápida/ao vivo o
 * QuickPlanPlayer dá o comando de estilo no minuto 1 — o mesmo comando do
 * botão ao vivo, que o servidor refaz (replan) e guarda na custódia. Da
 * custódia sai o plano salvo que o seu time joga quando você não está.
 *
 * Os rótulos são os do dock da partida (Retranca · Contra · Posse · Pressão ·
 * Ataque): o manager reconhece o botão quando o jogo começa.
 */
import { cn } from '@/lib/utils';
import { useGameDispatch, useGameStore } from '@/game/store';
import { TACTICAL_INTENSITY_PRESETS, type TacticalIntensityLevel } from '@/match/quickTacticalIntensity';
import { SecaoRua } from '@/components/ui/Rua';
import { track } from '@/analytics/track';
import { L } from '@/i18n/L';

export const ESTILOS_DO_PLANO: { id: TacticalIntensityLevel; label: string }[] = [
  { id: 'defend', label: L('Retranca', 'Park the bus') },
  { id: 'counter', label: L('Contra', 'Counter') },
  { id: 'possession', label: L('Posse', 'Possession') },
  { id: 'press', label: L('Pressão', 'Press') },
  { id: 'attack', label: L('Ataque', 'Attack') },
];

const VALIDOS = new Set<TacticalIntensityLevel>(ESTILOS_DO_PLANO.map((e) => e.id));

/** O estilo valendo (o store pode guardar o antigo 'balanced' de saves velhos → Posse). */
export function estiloDoPlano(current: string | undefined | null): TacticalIntensityLevel {
  return current && VALIDOS.has(current as TacticalIntensityLevel) ? (current as TacticalIntensityLevel) : 'possession';
}

/** `compacto`: na cabine da direita (320–360 px) os rótulos encolhem pra caber os 5. */
export function PlanoDeJogo({ opponentName, compacto = false }: { opponentName: string | null; compacto?: boolean }) {
  const dispatch = useGameDispatch();
  const current = useGameStore((s) => s.quickMatchIntensity?.current);
  const estilo = estiloDoPlano(current);

  const escolher = (level: TacticalIntensityLevel) => {
    if (level === estilo) return;
    track('plano_escolhido', { estilo: level, de: estilo, origem: 'home' });
    dispatch({ type: 'SET_TACTICAL_INTENSITY', level });
  };

  return (
    <section aria-label={L('Plano de jogo', 'Game plan')} className="flex flex-col gap-3" data-decisao="plano">
      <SecaoRua
        label={L('Plano de jogo', 'Game plan')}
        aside={opponentName ? L(`contra ${opponentName}`, `vs ${opponentName}`) : L('próximo jogo', 'next match')}
      />
      <div role="group" aria-label={L('Estilo do próximo jogo', 'Next match style')} className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' }}>
        {ESTILOS_DO_PLANO.map((e, i) => {
          const ativo = e.id === estilo;
          return (
            <button
              key={e.id}
              type="button"
              aria-pressed={ativo}
              onClick={() => escolher(e.id)}
              // Três em cima, dois embaixo. No estilo inline porque o CSS do celular anula col-span.
              style={{ gridColumn: i < 3 ? 'span 2' : 'span 3' }}
              className={cn(
                'min-w-0 truncate px-1 font-impact uppercase leading-none',
                compacto ? 'min-h-[48px] text-[15px]' : 'min-h-[50px] text-[18px]',
                ' transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rua',
                ativo ? 'bg-rua text-asfalto-27' : 'border-2 border-linha bg-concreto text-papel hover:border-papel',
              )}
            >
              {e.label}
            </button>
          );
        })}
      </div>
      <p className="text-[15px] leading-snug text-papel">{TACTICAL_INTENSITY_PRESETS[estilo].description}.</p>
    </section>
  );
}
