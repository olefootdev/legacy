/**
 * A CABINE — o terceiro menu, à direita (F0 da home horizontal, aprovada em 10/12).
 *
 * A regra dos 3 menus: a esquerda leva (navega), o meio faz (decide), a direita
 * sopra (o que está acontecendo + o que dá pra mexer em um toque).
 *
 *   · Na HOME a direita é a Ole Smart Hub (decisão do fundador: a Smart Hub
 *     abre só na home). Nas outras páginas, esta cabine.
 *   · Aparece a partir de 1024 px (lg), 320 px; 360 px a partir de 1280 (xl).
 *   · Cada seção do menu tem a sua cabine (F3, components/cabine/CabinesDaRota.tsx);
 *     uma página ainda pode pôr o próprio assunto com <NaCabine>. Sem nada disso,
 *     entra a cabine padrão: o próximo jogo e as pendências reais do clube.
 *
 * O conteúdo da página chega por PORTAL no slot: a página continua dona do
 * próprio estado, a cabine só empresta o lugar.
 */
import { CoachRodape } from './CoachRodape';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { cabineDaRota } from '@/components/cabine/CabinesDaRota';
import { useNextGlobalFixture } from '@/hooks/useNextGlobalFixture';
import type { Pendencias } from '@/hooks/usePendencias';
import { track } from '@/analytics/track';
import { L, LOCALE } from '@/i18n/L';

type CabineCtx = {
  alvo: HTMLElement | null;
  setAlvo: (el: HTMLElement | null) => void;
  /** Quantas <NaCabine> estão montadas — com alguma, a cabine padrão sai. */
  ocupada: boolean;
  registrar: () => () => void;
};

const Ctx = createContext<CabineCtx | null>(null);

export function CabineProvider({ children }: { children: ReactNode }) {
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  const [montadas, setMontadas] = useState(0);
  const registrar = useCallback(() => {
    setMontadas((n) => n + 1);
    return () => setMontadas((n) => n - 1);
  }, []);
  const value = useMemo(() => ({ alvo, setAlvo, ocupada: montadas > 0, registrar }), [alvo, montadas, registrar]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Põe o conteúdo da página na cabine da direita (só aparece em 1024 px+). */
export function NaCabine({ children }: { children: ReactNode }) {
  const ctx = useContext(Ctx);
  const registrar = ctx?.registrar;
  useEffect(() => registrar?.(), [registrar]);
  if (!ctx?.alvo) return null;
  return createPortal(children, ctx.alvo);
}

/** Rótulo de seção da cabine: "— PRÓXIMO JOGO". */
function Secao({ label, aside }: { label: string; aside?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3">
      <h2 className="min-w-0 truncate font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-mudo">— {label}</h2>
      {aside != null && <span className="shrink-0 font-prova text-[11px] font-bold tracking-[0.14em] text-mudo">{aside}</span>}
    </div>
  );
}

function kickoffLabel(kickoffMs: number, nowMs: number): string {
  const diff = kickoffMs - nowMs;
  if (diff <= 0) return L('Ao vivo', 'Live');
  if (diff < 3_600_000) return L(`Em ${Math.ceil(diff / 60_000)} min`, `In ${Math.ceil(diff / 60_000)} min`);
  const d = new Date(kickoffMs);
  const hora = d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date(nowMs).toDateString()) return L(`Hoje, ${hora}`, `Today, ${hora}`);
  return `${d.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit' })}, ${hora}`;
}

/** A cabine padrão: o próximo jogo e a mesa de pendências. Só dado real. */
function CabinePadrao({ pendencias, nowMs, onJogar }: { pendencias: Pendencias; nowMs: number; onJogar: () => void }) {
  const next = useNextGlobalFixture();
  const p = pendencias;
  const linhas = [
    p.pedidos > 0 && { key: 'pedido', text: L('Pedido no vestiário', 'Locker-room request'), n: p.pedidos, cta: L('Responder', 'Reply'), to: '/' },
    p.suspensos > 0 && { key: 'susp', text: L('Suspensos', 'Suspended'), n: p.suspensos, cta: L('Escalar', 'Pick XI'), to: '/clube/elenco' },
    p.lesionados > 0 && { key: 'lesao', text: L('Lesionados', 'Injured'), n: p.lesionados, cta: L('Escalar', 'Pick XI'), to: '/clube/elenco' },
    p.contratosEsgotados > 0 && { key: 'contrato', text: L('Contratos vencidos', 'Expired contracts'), n: p.contratosEsgotados, cta: L('Renovar', 'Renew'), to: '/clube/elenco' },
    p.propostas > 0 && { key: 'ofertas', text: L('Propostas', 'Offers'), n: p.propostas, cta: L('Responder', 'Reply'), to: '/mercado/transfer' },
  ].filter(Boolean) as { key: string; text: string; n: number; cta: string; to: string }[];

  return (
    <div className="flex flex-col gap-5">
      <section aria-label={L('Próximo jogo', 'Next match')} className="flex flex-col gap-2.5">
        <Secao label={L('Próximo jogo', 'Next match')} aside={next ? `#${next.roundNumber}` : undefined} />
        {next ? (
          <div className="flex flex-col gap-3 bg-rua p-4 text-asfalto-27">
            <span className="font-prova text-[11px] font-bold uppercase tracking-[0.18em]">
              {L('Liga Global', 'Global League')} · {kickoffLabel(next.scheduledKickoffMs, nowMs)}
            </span>
            <span className="block font-impact text-[28px] uppercase leading-[0.9] [overflow-wrap:anywhere]">
              {L('Contra', 'Vs')} {next.opponentName}
            </span>
            <Link
              to="/clube/elenco"
              onClick={() => track('cabine_acao', { pagina: 'padrao', acao: 'escalar_proximo_jogo' })}
              className="inline-flex min-h-[44px] items-center justify-between gap-2 bg-asfalto-27 px-4 font-impact text-[18px] uppercase leading-none text-rua transition-colors hover:bg-concreto"
            >
              {L('Escalar time', 'Pick XI')} <span aria-hidden>→</span>
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-3 border-2 border-dashed border-fio p-4">
            <span className="font-prova text-[12px] text-suave">{L('Sem jogo marcado na Liga Global.', 'No Global League match scheduled.')}</span>
            <button
              type="button"
              onClick={() => {
                track('cabine_acao', { pagina: 'padrao', acao: 'bora_jogar' });
                onJogar();
              }}
              className="inline-flex min-h-[44px] items-center justify-between gap-2 bg-rua px-4 font-impact text-[18px] uppercase leading-none text-asfalto-27"
            >
              {L('Bora jogar', "Let's play")} <span aria-hidden>→</span>
            </button>
          </div>
        )}
      </section>

      <section aria-label={L('Mesa do manager', 'Manager desk')} className="flex flex-col gap-2.5">
        <Secao label={L('Mesa do manager', 'Manager desk')} aside={linhas.length || undefined} />
        {linhas.length === 0 ? (
          <p className="border-2 border-linha px-4 py-3 font-prova text-[12px] text-suave">{L('Mesa limpa. Nada esperando você.', 'Desk clear. Nothing waiting on you.')}</p>
        ) : (
          <ul className="bg-concreto">
            {linhas.map((r) => (
              <li key={r.key} className="flex min-w-0 items-center gap-3 border-b border-linha px-3.5 py-3 last:border-b-0">
                <span className="shrink-0 font-spray text-[26px] font-black leading-none text-rua tabular-nums">{r.n}</span>
                <span className="block min-w-0 grow truncate font-impact text-[17px] uppercase leading-none text-papel">{r.text}</span>
                <Link
                  to={r.to}
                  onClick={() => track('cabine_acao', { pagina: 'padrao', acao: r.key })}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1 border-2 border-rua px-2.5 font-impact text-[14px] uppercase leading-none text-rua transition-colors hover:bg-rua hover:text-asfalto-27"
                >
                  {r.cta} <span aria-hidden>→</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** A coluna da direita fora da home (lg+). */
export function Cabine({ pendencias, nowMs, onJogar }: { pendencias: Pendencias; nowMs: number; onJogar: () => void }) {
  const ctx = useContext(Ctx);
  // F3: cada seção do menu esquerdo tem a sua cabine; sem uma, a padrão.
  const { pathname } = useLocation();
  const DaRota = cabineDaRota(pathname);
  return (
    <aside
      aria-label={L('Cabine do manager', 'Manager booth')}
      className="rua-grao fixed bottom-0 right-0 top-0 z-40 hidden w-80 flex-col border-l-2 border-linha bg-asfalto-27 lg:flex xl:w-[360px]"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-3 pt-5">
        <span className="font-voz text-[30px] leading-none text-papel">{L('A cabine', 'The booth')}</span>
        {pendencias.diaDeJogo && (
          <span className="shrink-0 whitespace-nowrap bg-rua px-2 py-0.5 font-prova text-[10px] font-bold uppercase tracking-[0.16em] text-asfalto-27">
            ● {L('Dia de jogo', 'Matchday')}
          </span>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pb-5">
        <div ref={ctx?.setAlvo} className="flex flex-col gap-5" />
        {!ctx?.ocupada &&
          (DaRota ? (
            <div key={pathname.split('/')[1]} className="flex flex-col gap-5">
              <DaRota />
            </div>
          ) : (
            <CabinePadrao pendencias={pendencias} nowMs={nowMs} onJogar={onJogar} />
          ))}
      </div>
      {/* O coach mora no rodapé de toda cabine: a dica do momento + o chat com a IA. */}
      <CoachRodape contratosVencidos={pendencias.contratosEsgotados} propostas={pendencias.propostas} />
    </aside>
  );
}
