/**
 * O time PAUSADO na Liga Global (fase 3 do Olefoot engajado): o manager ficou um
 * dia inteiro fora, o time não joga (W.O. pro adversário) e perdeu pontos. Pra
 * reativar: ganhar 1 partida. Some sozinho quando o servidor diz que reativou.
 */
import { Link } from 'react-router-dom';
import { usePresencaLigaGlobal } from '@/ligaGlobal/presenca';
import { L } from '@/i18n/L';

export function PausaLigaGlobal() {
  const p = usePresencaLigaGlobal();
  if (!p?.noTime) return null;
  if (p.reativou && !p.pausado) {
    return (
      <p className="bg-alta px-3 py-2 font-prova text-[12px] font-bold text-asfalto-27">
        {L('Time reativado na Liga Global: ele volta a jogar na próxima rodada.', 'Team reactivated in the Global League: it plays again next round.')}
      </p>
    );
  }
  if (!p.pausado) return null;
  return (
    <section aria-label={L('Time pausado na Liga Global', 'Team paused in the Global League')} className="flex flex-col gap-3 border-2 border-baixa bg-asfalto-27 p-4 text-papel">
      <div>
        <p className="font-prova text-[11px] font-bold uppercase tracking-[0.18em] text-baixa">— {L('Liga Global · time pausado', 'Global League · team paused')}</p>
        <p className="mt-1 font-impact text-[24px] uppercase leading-none">{L('Ganhe 1 partida pra reativar', 'Win 1 match to reactivate')}</p>
        <p className="mt-1 font-prova text-[12px] text-suave">
          {L('Enquanto estiver pausado, seu time perde as rodadas por W.O.', 'While paused, your team forfeits its rounds.')}
          {p.perdidosPorAusencia > 0 && L(` Já foram ${p.perdidosPorAusencia} pontos perdidos por ausência.`, ` ${p.perdidosPorAusencia} points lost to absence so far.`)}
        </p>
      </div>
      <Link to="/match/classic" className="flex min-h-[48px] items-center justify-between bg-baixa px-4 text-papel">
        <span className="font-impact text-[20px] uppercase leading-none">{L('Jogar pra reativar', 'Play to reactivate')}</span>
        <span aria-hidden className="font-impact text-[24px]">▶</span>
      </Link>
    </section>
  );
}
