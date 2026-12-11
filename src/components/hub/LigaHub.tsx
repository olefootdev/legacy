/**
 * LEGACY LEAGUE na Ole Smart Hub (fase 2 do Olefoot engajado): o aviso do DIA no
 * topo da aba AGORA — inativo e quanto perde à meia-noite, ou ativo e a sequência.
 * Mesma leitura (com cache) da home e do selo do menu.
 */
import { Link } from 'react-router-dom';
import { useLegacyLeague } from '@/legacyLeague/useLegacyLeague';
import { track } from '@/analytics/track';
import { L } from '@/i18n/L';

export function LigaHub() {
  const e = useLegacyLeague();
  if (!e || typeof e !== 'object') return null;
  const ativo = e.hoje.ativo;
  return (
    <Link
      to="/legacy-league"
      onClick={() => track('cabine_acao', { pagina: 'home_hub', acao: 'legacy_league' })}
      className={`flex min-w-0 items-center justify-between gap-3 p-3 transition-colors ${ativo ? 'border-2 border-rua bg-asfalto-27 hover:bg-concreto' : 'bg-rua text-asfalto-27'}`}
    >
      <span className="min-w-0">
        <span className="block font-prova text-[9px] font-bold uppercase tracking-[0.22em]">Legacy League · {e.minha.pontos} pts</span>
        <span className="mt-0.5 block font-impact text-[18px] uppercase leading-tight">
          {ativo
            ? L(`Ativo hoje · ${e.minha.sequencia} dia(s) seguidos`, `Active today · ${e.minha.sequencia}-day streak`)
            : L(`Jogue 1 partida: −${e.hoje.perdeSeNaoJogar} pts à meia-noite`, `Play 1 match: −${e.hoje.perdeSeNaoJogar} pts at midnight`)}
        </span>
      </span>
      <span aria-hidden className="shrink-0 font-impact text-[22px]">→</span>
    </Link>
  );
}
