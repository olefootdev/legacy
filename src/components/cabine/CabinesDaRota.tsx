/**
 * AS CABINES DE CADA PÁGINA (F3 dos 3 menus).
 *
 * A cabine da direita muda de assunto conforme a seção do menu da esquerda:
 *   · CLUBE       — o XI pronto pra jogar? + contratos a renovar (renova ali mesmo).
 *   · COMPETIÇÃO  — o plano do próximo jogo (o MESMO da home, muda o motor) + o decreto.
 *   · MERCADO     — propostas recebidas: aceitar (2 toques) / recusar ali mesmo.
 *   · WALLET      — a cabine da Wallet (pedido do fundador): de onde veio cada EXP,
 *                   o que rende, e o convite.
 *   · MANAGER     — a pontuação de carreira e o extrato de onde ela veio.
 *
 * Só dado e ação que já existem no jogo: nenhuma regra nova mora aqui. Toda ação
 * passa pelo mesmo reducer/endpoint da página de origem.
 */
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useGameStore } from '@/game/store';
import { useMarketOffers } from '@/hooks/useMarketOffers';
import { PlanoDeJogo } from '@/components/home/rua/PlanoDeJogo';
import { DecretoHub } from '@/components/hub/DecretoHub';
import { RenewContractModal } from '@/components/RenewContractModal';
import { useNextGlobalFixture } from '@/hooks/useNextGlobalFixture';
import { fetchMyReferralCode } from '@/supabase/referrals';
import { inviteLinkForCode } from '@/wallet/referralCode';
import type { PlayerEntity } from '@/entities/types';
import { track } from '@/analytics/track';
import { L, LOCALE } from '@/i18n/L';

const nf = (n: number) => Math.round(n).toLocaleString(LOCALE);

function Secao({ label, aside }: { label: string; aside?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3">
      <h2 className="min-w-0 truncate font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-mudo">— {label}</h2>
      {aside != null && <span className="shrink-0 font-prova text-[11px] font-bold tracking-[0.14em] text-mudo">{aside}</span>}
    </div>
  );
}

const BTN_LINHA =
  'inline-flex min-h-[40px] shrink-0 items-center gap-1 border-2 border-rua px-2.5 font-impact text-[14px] uppercase leading-none text-rua transition-colors hover:bg-rua hover:text-asfalto-27 disabled:opacity-40';

function Atalhos({ itens, pagina }: { itens: { to: string; label: string }[]; pagina: string }) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {itens.map((i) => (
        <Link
          key={i.to}
          to={i.to}
          onClick={() => track('cabine_acao', { pagina, acao: `atalho:${i.to}` })}
          className="flex min-h-[44px] items-center justify-between gap-2 border border-linha bg-concreto px-3 font-impact text-[15px] uppercase leading-none text-papel transition-colors hover:border-rua hover:text-rua"
        >
          <span className="min-w-0 truncate">{i.label}</span>
          <span aria-hidden>→</span>
        </Link>
      ))}
    </div>
  );
}

function mediaAttrs(p: PlayerEntity): number {
  const a = p.attrs as unknown as Record<string, number> | undefined;
  if (!a) return 0;
  const v = Object.values(a).filter((x) => typeof x === 'number');
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0;
}

// ─── CLUBE ──────────────────────────────────────────────────────────────────
function CabineClube() {
  const players = useGameStore((s) => s.players);
  const lineup = useGameStore((s) => s.lineup);
  const playerHealth = useGameStore((s) => s.playerHealth);
  const [renovando, setRenovando] = useState<PlayerEntity | null>(null);

  const xi = useMemo(() => {
    const ids = Object.values(lineup ?? {}).filter((id) => !!players[id]);
    const fora = ids.filter((id) => (playerHealth?.[id]?.suspendedMatches ?? 0) > 0 || (playerHealth?.[id]?.outForMatches ?? 0) > 0);
    const ovr = ids.length ? ids.reduce((s, id) => s + mediaAttrs(players[id]!), 0) / ids.length : 0;
    return { escalados: ids.length, fora: fora.map((id) => players[id]!.name), ovr: Math.round(ovr) };
  }, [players, lineup, playerHealth]);

  const vencidos = useMemo(() => Object.values(players).filter((p) => p.contractExpired === true), [players]);
  const pronto = xi.escalados >= 11 && xi.fora.length === 0 && vencidos.length === 0;

  return (
    <>
      <section className="flex flex-col gap-2.5" aria-label={L('O XI', 'The XI')}>
        <Secao label={L('O XI', 'The XI')} aside={xi.ovr ? `OVR ${xi.ovr}` : undefined} />
        <div className={cn('flex flex-col gap-2 p-4', pronto ? 'bg-rua text-asfalto-27' : 'border-2 border-fio')}>
          <span className={cn('font-impact text-[26px] uppercase leading-[0.9]', pronto ? '' : 'text-papel')}>
            {pronto ? L('Pronto pra jogar', 'Ready to play') : L(`${xi.escalados}/11 escalados`, `${xi.escalados}/11 picked`)}
          </span>
          {xi.fora.length > 0 && (
            <span className="font-prova text-[12px] text-baixa">
              {L('Fora do jogo:', 'Unavailable:')} {xi.fora.join(', ')}
            </span>
          )}
          {!pronto && (
            <Link to="/clube/elenco" className={cn(BTN_LINHA, 'self-start')} onClick={() => track('cabine_acao', { pagina: 'clube', acao: 'escalar' })}>
              {L('Acertar o XI', 'Fix the XI')} <span aria-hidden>→</span>
            </Link>
          )}
        </div>
      </section>

      {vencidos.length > 0 && (
        <section className="flex flex-col gap-2.5" aria-label={L('Contratos vencidos', 'Expired contracts')}>
          <Secao label={L('Contratos vencidos', 'Expired contracts')} aside={vencidos.length} />
          <ul className="bg-concreto">
            {vencidos.slice(0, 6).map((p) => (
              <li key={p.id} className="flex min-w-0 items-center gap-3 border-b border-linha px-3.5 py-2.5 last:border-b-0">
                <span className="block min-w-0 grow truncate font-impact text-[16px] uppercase leading-none text-papel">{p.name}</span>
                <button
                  type="button"
                  className={BTN_LINHA}
                  onClick={() => {
                    track('cabine_acao', { pagina: 'clube', acao: 'renovar' });
                    setRenovando(p);
                  }}
                >
                  {L('Renovar', 'Renew')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2.5" aria-label={L('Atalhos do clube', 'Club shortcuts')}>
        <Secao label={L('Mexer no clube', 'Run the club')} />
        <Atalhos
          pagina="clube"
          itens={[
            { to: '/clube/elenco', label: L('Elenco', 'Squad') },
            { to: '/clube/treino', label: L('Treino', 'Training') },
            { to: '/clube/academia', label: L('Academia', 'Academy') },
            { to: '/clube/staff', label: 'Staff' },
          ]}
        />
      </section>
      {renovando && <RenewContractModal open onClose={() => setRenovando(null)} player={renovando} />}
    </>
  );
}

// ─── COMPETIÇÃO ─────────────────────────────────────────────────────────────
function CabineCompeticao() {
  const next = useNextGlobalFixture();
  return (
    <>
      <PlanoDeJogo compacto opponentName={next?.opponentName ?? null} />
      <section className="flex flex-col gap-2.5 border-t-2 border-linha pt-4">
        <DecretoHub />
      </section>
      <section className="flex flex-col gap-2.5">
        <Secao label={L('Tabelas', 'Tables')} />
        <Atalhos
          pagina="competicao"
          itens={[
            { to: '/competicao/ligas', label: L('Ligas', 'Leagues') },
            { to: '/competicao/calendario', label: L('Calendário', 'Calendar') },
            { to: '/competicao/ranking', label: 'Ranking' },
            { to: '/liga-global/hoje', label: L('Liga diária', 'Daily') },
          ]}
        />
      </section>
    </>
  );
}

// ─── MERCADO ────────────────────────────────────────────────────────────────
function CabineMercado() {
  const ole = useGameStore((s) => s.finance.ole);
  const { incoming, respond } = useMarketOffers();
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const abertas = incoming.filter((o) => o.status === 'pending' || o.status === 'countered');

  const agir = async (o: (typeof abertas)[number], acao: 'accept' | 'reject') => {
    setErro(null);
    setOcupado(o.offerId);
    track('cabine_acao', { pagina: 'mercado', acao: acao === 'accept' ? 'aceitar_proposta' : 'recusar_proposta' });
    try {
      await respond(o, acao);
      setConfirmando(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : L('Não deu certo. Tenta de novo.', 'That failed. Try again.'));
    } finally {
      setOcupado(null);
    }
  };

  return (
    <>
      <section className="flex flex-col gap-2.5" aria-label={L('Saldo', 'Balance')}>
        <Secao label={L('No bolso', 'In the pocket')} />
        <div className="flex items-baseline gap-2 bg-concreto px-4 py-3">
          <span className="font-spray text-[34px] font-black leading-none text-rua tabular-nums">{nf(ole)}</span>
          <span className="font-prova text-[12px] font-bold text-mudo">EXP</span>
        </div>
      </section>

      <section className="flex flex-col gap-2.5" aria-label={L('Propostas recebidas', 'Offers received')}>
        <Secao label={L('Propostas na mesa', 'Offers on the table')} aside={abertas.length || undefined} />
        {abertas.length === 0 ? (
          <p className="border-2 border-linha px-4 py-3 font-prova text-[12px] text-suave">
            {L('Nenhuma proposta pelos seus jogadores agora.', 'No offers for your players right now.')}
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {abertas.slice(0, 5).map((o) => {
              const valor = o.status === 'countered' && o.counterExp ? o.counterExp : o.offerExp;
              const conf = confirmando === o.offerId;
              return (
                <li key={o.offerId} className="flex flex-col gap-2 bg-concreto p-3">
                  <span className="flex min-w-0 items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate font-impact text-[17px] uppercase leading-none text-papel">{o.playerName}</span>
                    <span className="shrink-0 font-prova text-[13px] font-bold text-rua tabular-nums">{nf(valor)} EXP</span>
                  </span>
                  <span className="font-prova text-[11px] text-mudo">
                    {o.buyerClubName} · OVR {o.playerOverall}
                    {o.status === 'countered' ? L(' · contraproposta sua', ' · your counter') : ''}
                  </span>
                  {o.status === 'pending' && (
                    <div className="flex gap-1.5">
                      {conf ? (
                        <button type="button" disabled={ocupado === o.offerId} onClick={() => void agir(o, 'accept')} className={cn(BTN_LINHA, 'grow justify-center bg-rua text-asfalto-27')}>
                          {L(`Confirmar venda de ${o.playerName.split(' ')[0]}`, `Confirm selling ${o.playerName.split(' ')[0]}`)}
                        </button>
                      ) : (
                        <button type="button" disabled={!!ocupado} onClick={() => setConfirmando(o.offerId)} className={cn(BTN_LINHA, 'grow justify-center')}>
                          {L('Aceitar', 'Accept')}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!!ocupado}
                        onClick={() => (conf ? setConfirmando(null) : void agir(o, 'reject'))}
                        className="inline-flex min-h-[40px] items-center border-2 border-linha px-2.5 font-impact text-[14px] uppercase leading-none text-mudo transition-colors hover:text-papel disabled:opacity-40"
                      >
                        {conf ? L('Voltar', 'Back') : L('Recusar', 'Decline')}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {erro && <p className="font-prova text-[11px] text-baixa">{erro}</p>}
        <Link to="/mercado/transfer" className="font-prova text-[11px] text-rua hover:text-papel">
          {L('Contrapropor e ver enviadas →', 'Counter and see sent offers →')}
        </Link>
      </section>

      <section className="flex flex-col gap-2.5">
        <Secao label={L('Onde comprar', 'Where to buy')} />
        <Atalhos
          pagina="mercado"
          itens={[
            { to: '/mercado/transfer', label: L('Transferências', 'Transfers') },
            { to: '/mercado/leiloes', label: L('Leilões', 'Auctions') },
            { to: '/mercado/vivo', label: L('Ao vivo', 'Live') },
            { to: '/mercado/loja', label: L('Loja', 'Store') },
          ]}
        />
      </section>
    </>
  );
}

// ─── WALLET ─────────────────────────────────────────────────────────────────
type AbaWallet = 'veio' | 'rende' | 'convite';

function CabineWallet() {
  const finance = useGameStore((s) => s.finance);
  const players = useGameStore((s) => s.players);
  const [aba, setAba] = useState<AbaWallet>('veio');
  const [code, setCode] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    let vivo = true;
    void fetchMyReferralCode().then((c) => vivo && setCode(c)).catch(() => undefined);
    return () => { vivo = false; };
  }, []);

  const historico = finance.expHistory ?? [];
  const entrou = historico.filter((h) => h.amount > 0).reduce((s, h) => s + h.amount, 0);
  const saiu = historico.filter((h) => h.amount < 0).reduce((s, h) => s - h.amount, 0);
  const listados = useMemo(() => Object.values(players).filter((p) => p.listedOnMarket).length, [players]);

  const abas: { id: AbaWallet; label: string }[] = [
    { id: 'veio', label: L('De onde veio', 'Where from') },
    { id: 'rende', label: L('Rende', 'Earns') },
    { id: 'convite', label: L('Convite', 'Invite') },
  ];

  const copiar = async () => {
    if (!code) return;
    track('cabine_acao', { pagina: 'wallet', acao: 'copiar_convite' });
    try {
      await navigator.clipboard.writeText(inviteLinkForCode(code));
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch { /* sem clipboard: o link fica visível pra copiar na mão */ }
  };

  return (
    <>
      <section className="flex flex-col gap-2.5" aria-label={L('Saldo', 'Balance')}>
        <Secao label={L('Carteira', 'Wallet')} />
        <div className="flex flex-col gap-1 bg-concreto px-4 py-3">
          <span className="flex items-baseline gap-2">
            <span className="font-spray text-[34px] font-black leading-none text-rua tabular-nums">{nf(finance.ole)}</span>
            <span className="font-prova text-[12px] font-bold text-mudo">EXP</span>
          </span>
          {finance.broCents > 0 && <span className="font-prova text-[12px] text-suave">{(finance.broCents / 100).toLocaleString(LOCALE, { minimumFractionDigits: 2 })} BRO</span>}
        </div>
      </section>

      <div role="tablist" className="grid grid-cols-3 gap-1">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            onClick={() => { setAba(a.id); track('cabine_acao', { pagina: 'wallet', acao: `aba:${a.id}` }); }}
            className={cn('min-w-0 truncate px-1 py-2 font-impact text-[13px] uppercase leading-none', aba === a.id ? 'bg-rua text-asfalto-27' : 'border border-linha bg-concreto text-mudo hover:text-papel')}
          >
            {a.label}
          </button>
        ))}
      </div>

      {aba === 'veio' && (
        <section className="flex flex-col gap-2" aria-label={L('De onde veio', 'Where it came from')}>
          {historico.length > 0 && <div className="grid grid-cols-2 gap-1.5 font-prova text-[11px]">
            <span className="bg-concreto px-3 py-2 text-alta">+{nf(entrou)} {L('entrou', 'in')}</span>
            <span className="bg-concreto px-3 py-2 text-baixa">−{nf(saiu)} {L('saiu', 'out')}</span>
          </div>}
          {historico.length === 0 ? (
            <p className="border-2 border-linha px-4 py-3 font-prova text-[12px] text-suave">{L('Nada movimentado ainda. Jogue e o extrato aparece aqui.', 'Nothing moved yet. Play and it shows up here.')}</p>
          ) : (
            <ul className="bg-concreto">
              {historico.slice(0, 8).map((h) => (
                <li key={h.id} className="flex min-w-0 items-center gap-3 border-b border-linha px-3 py-2 last:border-b-0">
                  <span className="block min-w-0 grow truncate text-[12px] text-suave">{h.source}</span>
                  <span className={cn('shrink-0 font-prova text-[12px] font-bold tabular-nums', h.amount >= 0 ? 'text-alta' : 'text-baixa')}>
                    {h.amount >= 0 ? '+' : '−'}{nf(Math.abs(h.amount))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {aba === 'rende' && (
        <section className="flex flex-col gap-2" aria-label={L('O que rende', 'What earns')}>
          <ul className="bg-concreto font-prova text-[12px]">
            <li className="flex items-center justify-between gap-2 border-b border-linha px-3 py-2.5">
              <span className="text-suave">{L('Ganho na carreira', 'Lifetime earned')}</span>
              <span className="font-bold text-papel tabular-nums">{nf(finance.expLifetimeEarned ?? entrou)} EXP</span>
            </li>
            <li className="flex items-center justify-between gap-2 px-3 py-2.5">
              <span className="text-suave">{L('Jogadores à venda', 'Players listed')}</span>
              <span className="font-bold text-papel tabular-nums">{listados}</span>
            </li>
          </ul>
          <p className="font-prova text-[11px] leading-[1.5] text-mudo">
            {L('EXP entra jogando (vitória, missão, lance decisivo) e vendendo no mercado.', 'EXP comes in by playing (wins, missions, decisive moments) and by selling on the market.')}
          </p>
          <Atalhos
            pagina="wallet"
            itens={[
              { to: '/manager/missoes', label: L('Missões', 'Missions') },
              { to: '/mercado/transfer', label: L('Vender', 'Sell') },
            ]}
          />
        </section>
      )}

      {aba === 'convite' && (
        <section className="flex flex-col gap-2" aria-label={L('Convite', 'Invite')}>
          {code ? (
            <>
              <p className="font-voz text-[24px] leading-[1] text-papel">{L('Traz a rua pro seu time.', 'Bring the street to your team.')}</p>
              <span className="break-all border-2 border-dashed border-fio px-3 py-2 font-prova text-[11px] text-suave">{inviteLinkForCode(code)}</span>
              <button type="button" onClick={() => void copiar()} className="inline-flex min-h-[44px] items-center justify-between bg-rua px-4 font-impact text-[17px] uppercase leading-none text-asfalto-27">
                {copiado ? L('Copiado!', 'Copied!') : L('Copiar meu convite', 'Copy my invite')} <span aria-hidden>→</span>
              </button>
            </>
          ) : (
            <p className="border-2 border-linha px-4 py-3 font-prova text-[12px] text-suave">{L('O convite aparece quando a sua conta estiver conectada.', 'Your invite shows once your account is connected.')}</p>
          )}
        </section>
      )}
    </>
  );
}

// ─── MANAGER ────────────────────────────────────────────────────────────────
function CabineManager() {
  const score = useGameStore((s) => s.managerScore);
  const log = score?.log ?? [];
  return (
    <>
      <section className="flex flex-col gap-2.5" aria-label={L('Pontuação', 'Score')}>
        <Secao label={L('Respeito na carreira', 'Career respect')} />
        <div className="flex items-baseline justify-between gap-2 bg-concreto px-4 py-3">
          <span className="font-spray text-[34px] font-black leading-none text-ouro-27 tabular-nums">{nf(score?.total ?? 0)}</span>
          {(score?.today ?? 0) > 0 && <span className="font-prova text-[12px] font-bold text-alta">+{nf(score!.today)} {L('hoje', 'today')}</span>}
        </div>
      </section>
      <section className="flex flex-col gap-2.5" aria-label={L('De onde veio', 'Where it came from')}>
        <Secao label={L('De onde veio', 'Where it came from')} />
        {log.length === 0 ? (
          <p className="border-2 border-linha px-4 py-3 font-prova text-[12px] text-suave">{L('Cada decisão boa vira ponto aqui.', 'Every good call turns into points here.')}</p>
        ) : (
          <ul className="bg-concreto">
            {log.slice(0, 8).map((e, i) => (
              <li key={`${e.atMs}-${i}`} className="flex min-w-0 items-center gap-3 border-b border-linha px-3 py-2 last:border-b-0">
                <span className="block min-w-0 grow truncate text-[12px] text-suave">{e.label}</span>
                <span className="shrink-0 font-prova text-[12px] font-bold text-ouro-27 tabular-nums">+{nf(e.points)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-2.5">
        <Secao label={L('Escritório', 'Office')} />
        <Atalhos
          pagina="manager"
          itens={[
            { to: '/manager/missoes', label: L('Missões', 'Missions') },
            { to: '/manager/scouts', label: 'Scouts' },
            { to: '/manager/mensagens', label: L('Mensagens', 'Messages') },
            { to: '/manager/amigos', label: L('Amigos', 'Friends') },
          ]}
        />
      </section>
    </>
  );
}

/** Qual cabine a rota pede (null = a cabine padrão). */
export function cabineDaRota(pathname: string): ComponentType | null {
  if (pathname.startsWith('/clube')) return CabineClube;
  if (['/ligas', '/competicao', '/liga-global', '/liga-ole', '/legends-cup', '/legacy-league'].some((r) => pathname.startsWith(r))) return CabineCompeticao;
  if (pathname.startsWith('/mercado')) return CabineMercado;
  if (pathname.startsWith('/wallet')) return CabineWallet;
  if (pathname.startsWith('/manager')) return CabineManager;
  return null;
}
