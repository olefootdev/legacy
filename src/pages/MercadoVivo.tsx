/**
 * MERCADO AO VIVO — a bolsa do Olefoot (RPG-PRICE-LIVE nº 1 e nº 5).
 *
 * O preço de cada jogador muda a cada partida e treino; esta tela transforma
 * isso em espetáculo: o TICKER (últimas variações, com quem e por quê), o
 * OLE-100 (os 100 mais valiosos do mundo, com Δ24h), o ÍNDICE (a soma do
 * top-100, de hora em hora) e o LEILÃO-RELÂMPAGO DO MVP — o artilheiro real
 * das últimas 24h, cópia única, 15 minutos, lance em OLEFOOT com escrow no
 * banco. Tudo lido do servidor; nada aqui decide preço.
 *
 * O leilão do MVP é ouro chapado com contagem; do OLE-100 aparecem os cinco
 * primeiros. Ticker e índice ficam em dobras (31/12).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { useGameDispatch } from '@/game/store';
import { useTrackScreen } from '@/progression/trackEvent';
import {
  darLanceMvp,
  lerIndiceHistorico,
  lerLeilaoMvp,
  lerOle100,
  lerTicker,
  type MvpAuction,
  type Ole100Item,
  type TickerItem,
} from '@/market/marketLiveClient';
import { retirarMvp } from '@/market/squadMarketClient';
import { BotaoRua, Dobra, LinhaPorta, MarcaRua, SecaoRua, SeloRua, TopoPagina } from '@/components/ui';
import { abrirJogar } from '@/components/abrirJogar';
import { AvisoRua, ContagemSpray, OvrSelo, useRestante } from '@/components/bolsa/Bolsa';
import { L, LOCALE, emIngles } from '@/i18n/L';

const TOKENS_POR_CENTAVO = 80;
const tok = (n: number) => Math.round(n).toLocaleString(LOCALE);
const olefootDeCents = (cents: number) => tok(cents * TOKENS_POR_CENTAVO);

const FONTE: Record<string, string> = {
  match: L('partida', 'match'),
  training: L('treino', 'training'),
  checkpoint: 'checkpoint',
  sale: L('venda', 'sale'),
};

/** Sparkline inline do índice — sem lib, só polyline. Cor = delta (alta/baixa). */
function IndiceSparkline({ pontos }: { pontos: { indiceBroCents: number }[] }) {
  if (pontos.length < 2) return null;
  const vals = pontos.map((p) => p.indiceBroCents);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const range = max - min || 1;
  const pts = vals
    .map((v, i) => `${(i / (vals.length - 1)) * 300},${34 - ((v - min) / range) * 30}`)
    .join(' ');
  const subiu = vals[vals.length - 1]! >= vals[0]!;
  return (
    <svg viewBox="0 0 300 36" className="h-12 w-full" preserveAspectRatio="none" aria-hidden>
      <polyline
        points={pts}
        fill="none"
        stroke={subiu ? 'var(--color-alta)' : 'var(--color-baixa)'}
        strokeWidth="2.5"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

function Delta({ positivo, children, className }: { positivo: boolean; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 tabular-nums', positivo ? 'text-alta' : 'text-baixa', className)}>
      <span aria-hidden className="text-[0.7em]">{positivo ? '▲' : '▼'}</span>
      {children}
    </span>
  );
}

export function MercadoVivo() {
  useTrackScreen('screen_mercado_vivo');
  const dispatch = useGameDispatch();

  const [ticker, setTicker] = useState<TickerItem[]>([]);
  const [top, setTop] = useState<Ole100Item[]>([]);
  const [indice, setIndice] = useState<{ at: string; indiceBroCents: number }[]>([]);
  const [mvp, setMvp] = useState<MvpAuction | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [lance, setLance] = useState('');
  const [agindo, setAgindo] = useState(false);
  const [todos, setTodos] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const [t, o, h, m] = await Promise.all([lerTicker(), lerOle100(), lerIndiceHistorico(), lerLeilaoMvp()]);
      setTicker(t);
      setTop(o);
      setIndice(h);
      setMvp(m);
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => {
    void carregar();
    // Bolsa é bolsa: atualiza sozinha a cada 30s enquanto a tela está aberta.
    const id = setInterval(() => void carregar(), 30_000);
    return () => clearInterval(id);
  }, [carregar]);

  const darLance = async () => {
    if (!mvp || agindo) return;
    setAgindo(true);
    setErro(null);
    try {
      const r = await darLanceMvp(mvp.id, Number(lance.replace(/\./g, '')));
      if (!r.ok) {
        const mapa: Record<string, string> = {
          lance_baixo: L(`Lance mínimo agora: ${r.minimo != null ? tok(r.minimo) : '—'} OLEFOOT.`, `Minimum bid now: ${r.minimo != null ? tok(r.minimo) : '—'} OLEFOOT.`),
          saldo_insuficiente: L('Falta OLEFOOT para esse lance.', 'Not enough OLEFOOT for this bid.'),
          encerrado: L('O martelo já bateu.', 'The hammer has already fallen.'),
          ja_es_o_maior: L('Seu lance já é o maior.', 'Your bid is already the highest.'),
          indisponivel: L('Leilão indisponível.', 'Auction unavailable.'),
        };
        setErro(mapa[r.motivo ?? ''] ?? L('Falha no lance.', 'Bid failed.'));
      } else {
        setAviso(L('Lance feito. Se alguém cobrir, o valor volta.', 'Bid placed. If outbid, you get it back.'));
        setLance('');
      }
      await carregar();
    } finally {
      setAgindo(false);
    }
  };

  const retirar = async () => {
    if (!mvp || agindo) return;
    setAgindo(true);
    setErro(null);
    try {
      const r = await retirarMvp(mvp.id);
      dispatch({ type: 'MERGE_PLAYERS', players: { [r.player.id]: r.player } });
      setAviso(L(`${r.player.name} entrou no seu elenco!`, `${r.player.name} joined your squad!`));
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : L('Falha ao retirar.', 'Failed to claim.'));
    } finally {
      setAgindo(false);
    }
  };

  const indiceAtual = indice.length > 0 ? indice[indice.length - 1]!.indiceBroCents : null;
  const indiceDelta = useMemo(() => {
    if (indice.length < 2) return null;
    const a = indice[0]!.indiceBroCents;
    const b = indice[indice.length - 1]!.indiceBroCents;
    return a > 0 ? ((b - a) / a) * 100 : null;
  }, [indice]);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3.5 px-3.5 pb-8">
      <TopoPagina titulo={L('Bolsa', 'Exchange')} linha={L('Jogou bem, valeu mais.', 'Play well, worth more.')} arte="painel" foco="60% 60%" voltar="/mercado" className="min-h-[180px] sm:min-h-[230px]" />

      {erro ? <AvisoRua tipo="erro">{erro}</AvisoRua> : null}
      {aviso ? <AvisoRua tipo="ok">{aviso}</AvisoRua> : null}

      {/* ── LEILÃO DO MVP — o drop ──────────────────────────────────────── */}
      <section aria-label={L('Leilão-relâmpago do MVP', 'MVP flash auction')} className="flex min-w-0 flex-col gap-3">
        {mvp == null ? (
          <div className="flex min-w-0 items-center justify-between gap-3 border-[3px] border-ouro-27 bg-asfalto-27 p-4">
            <span className="flex min-w-0 flex-col gap-1">
              <span className="font-impact text-[26px] uppercase leading-none text-papel">{L('Leilão do craque', 'Star auction')}</span>
              <span className="text-[15px] leading-snug text-suave">{L('O artilheiro do dia, só um.', 'Top scorer of the day, one copy.')}</span>
            </span>
            <span className="shrink-0 font-impact text-[44px] leading-none text-ouro-27">{L('20h', '8 PM')}</span>
          </div>
        ) : (
          <LeilaoMvp mvp={mvp} lance={lance} setLance={setLance} agindo={agindo} onLance={() => void darLance()} onRetirar={() => void retirar()} />
        )}
      </section>

      {/* ── OLE-100: os cinco primeiros; o resto num toque ─────────────── */}
      {top.length > 0 ? (
        <section className="flex min-w-0 flex-col gap-3 pt-2">
          <SecaoRua label={L('Mais valiosos', 'Most valuable')} aside="OLEFOOT" />
          <ol className="flex min-w-0 flex-col gap-1.5">
            {(todos ? top : top.slice(0, 5)).map((o, i) => {
              const lider = i === 0;
              return (
                <li
                  key={o.gamePlayerId}
                  className={cn(
                    'flex min-h-[60px] min-w-0 items-center gap-3 px-3 py-2',
                    lider ? 'border-[3px] border-ouro-27 bg-asfalto-27' : 'bg-concreto',
                  )}
                >
                  <span className={cn('w-11 shrink-0 font-impact text-[20px] leading-none tabular-nums', lider ? 'text-ouro-27' : 'text-mudo')}>
                    #{String(i + 1).padStart(2, '0')}
                  </span>
                  <div className="flex min-w-0 grow flex-col gap-0.5">
                    <span className={cn('block min-w-0 truncate font-voz text-[21px] leading-none', lider ? 'text-ouro-27' : 'text-papel')}>{o.name}</span>
                    <span className="block min-w-0 truncate font-prova text-[14px] font-bold uppercase tracking-normal text-mudo">
                      {o.pos} · OVR {o.ovr} · {o.dono ?? '—'}
                    </span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-0.5">
                    <span className={cn('font-impact text-[17px] leading-none tabular-nums', lider ? 'text-ouro-27' : 'text-papel')}>
                      {olefootDeCents(o.marketBroCents)}
                    </span>
                    {o.delta24hCents === 0 ? (
                      <span className="font-prova text-[14px] font-bold text-mudo">Δ —</span>
                    ) : (
                      <Delta positivo={o.delta24hCents > 0} className="font-impact text-[14px] leading-none">
                        {o.delta24hCents > 0 ? '+' : ''}
                        {olefootDeCents(o.delta24hCents)}
                      </Delta>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          {top.length > 5 ? <BotaoRua variante="contorno" onClick={() => setTodos((v) => !v)} className="w-full">{todos ? L('Ver menos', 'See less') : L(`Ver os ${top.length}`, `See all ${top.length}`)}</BotaoRua> : null}
        </section>
      ) : carregando ? null : (
        <div className="flex flex-col gap-3 pt-2">
          <p className="font-voz text-[32px] leading-none text-papel">{L('Jogue e mova os preços.', 'Play and move prices.')}</p>
          <BotaoRua onClick={abrirJogar} className="min-h-[58px] w-full text-[24px]">{L('Jogar', 'Play')} <span aria-hidden>→</span></BotaoRua>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <LinhaPorta titulo={L('Valor do seu elenco', 'Your squad value')} to="/clube/valores" />
        {ticker.length > 0 ? (
          <Dobra titulo={L('Quem subiu e caiu', 'Up and down')} valor={ticker.length}>
          <ul className="flex max-h-[420px] min-w-0 flex-col gap-1.5 overflow-y-auto">
            {ticker.map((t, i) => (
              <li key={`${t.gamePlayerId}-${t.at}-${i}`} className="flex min-h-[60px] min-w-0 items-center gap-3 bg-concreto px-3 py-2">
                <OvrSelo ovr={t.ovr} />
                <div className="flex min-w-0 grow flex-col gap-0.5">
                  <span className="block min-w-0 truncate font-voz text-[21px] leading-none text-papel">{t.name}</span>
                  <span className="block min-w-0 truncate font-prova text-[14px] font-bold uppercase tracking-normal text-mudo">
                    {t.pos}
                    {t.dono ? ` · ${t.dono}` : ''} · {FONTE[t.source] ?? t.source}
                  </span>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="font-impact text-[17px] leading-none tabular-nums text-papel">{olefootDeCents(t.marketBroCents)}</span>
                  {t.deltaPct != null ? (
                    <Delta positivo={t.deltaCents >= 0} className="font-impact text-[15px] leading-none">
                      {t.deltaPct > 0 ? '+' : ''}
                      {t.deltaPct.toFixed(1)}%
                    </Delta>
                  ) : (
                    <span className="font-impact text-[15px] leading-none text-mudo">—</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
          </Dobra>
        ) : null}
        {indiceAtual != null ? (
          <Dobra titulo={L('Índice OLE-100', 'OLE-100 index')} valor={indiceDelta != null ? `${indiceDelta >= 0 ? '+' : ''}${indiceDelta.toFixed(1)}%` : undefined}>
            <p className="font-impact text-[clamp(40px,12vw,64px)] leading-none text-papel tabular-nums [overflow-wrap:anywhere]">{olefootDeCents(indiceAtual)}</p>
            <IndiceSparkline pontos={indice} />
            <p className="text-[15px] text-suave">{L('Soma dos 100 mais valiosos, em OLEFOOT.', 'Sum of the top 100, in OLEFOOT.')}</p>
          </Dobra>
        ) : null}
      </div>
    </div>
  );
}

/**
 * O DROP do dia: ouro chapado (degrau LENDA — cópia única), retícula no canto,
 * nome na voz e a contagem em blocos de spray.
 */
function LeilaoMvp({
  mvp,
  lance,
  setLance,
  agindo,
  onLance,
  onRetirar,
}: {
  mvp: MvpAuction;
  lance: string;
  setLance: (v: string) => void;
  agindo: boolean;
  onLance: () => void;
  onRetirar: () => void;
}) {
  const resta = useRestante(mvp.endsAt);
  const encerrado = resta <= 0;
  const aberto = mvp.status === 'open' && !encerrado;
  const lanceAtual = mvp.bidOlefoot ? tok(Number(mvp.bidOlefoot)) : null;

  return (
    <div className="relative flex min-w-0 flex-col gap-5 overflow-hidden bg-ouro-27 p-5 text-asfalto-27 sm:p-7">
      <span
        aria-hidden
        className="rua-reticula absolute -right-4 -top-4 h-48 w-56 [--reticula:rgba(13,13,12,0.45)]"
        style={{
          WebkitMaskImage: 'radial-gradient(circle at 100% 0%, #000 0%, transparent 70%)',
          maskImage: 'radial-gradient(circle at 100% 0%, #000 0%, transparent 70%)',
        }}
      />

      <div className="relative flex min-w-0 items-center justify-between gap-3 border-b-2 border-asfalto-27 pb-2 font-prova text-[14px] font-bold uppercase tracking-normal">
        <span className="min-w-0 truncate">{L('Artilheiro do dia', 'Top scorer of the day')}</span>
        <span className="shrink-0">{L('Cópia única', 'Unique copy')}</span>
      </div>

      <div className="relative flex min-w-0 items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-2">
          <span className="font-impact text-[clamp(30px,8.5vw,52px)] uppercase leading-[0.88]">{L('Leilão do craque', 'Star auction')}</span>
          <span className="block min-w-0 font-voz text-[clamp(38px,11vw,68px)] leading-[0.95] [overflow-wrap:anywhere]">{mvp.playerName}</span>
        </div>
        <MarcaRua tipo="nove" className="hidden h-24 bg-asfalto-27 sm:block" />
      </div>

      {aberto ? (
        <>
          <div className="relative flex min-w-0 flex-col gap-1.5">
            <span className="font-prova text-[14px] font-bold uppercase tracking-normal">{L('Fecha em', 'Closes in')}</span>
            <ContagemSpray ms={resta} bloco="bg-asfalto-27 text-ouro-27" />
          </div>

          <div className="relative flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-1 border-t-2 border-asfalto-27 pt-3">
            <div className="flex min-w-0 flex-col">
              <span className="font-prova text-[14px] font-bold uppercase tracking-normal">
                {lanceAtual ? L('Lance atual', 'Current bid') : L('Lance mínimo', 'Minimum bid')}
              </span>
              <span className="font-impact text-[clamp(30px,9vw,44px)] leading-none tabular-nums [overflow-wrap:anywhere]">
                {lanceAtual ?? tok(Number(mvp.minBidOlefoot))} <span className="font-prova text-[14px] font-bold tracking-normal">OLEFOOT</span>
              </span>
            </div>
            {mvp.souOMaior && (
              <SeloRua tom="corre" className="bg-asfalto-27 text-ouro-27">
                {L('Você lidera', 'You lead')}
              </SeloRua>
            )}
          </div>

          <div className="relative flex min-w-0 gap-2">
            <input
              className="h-[52px] w-full min-w-0 grow border-2 border-asfalto-27 bg-cal px-3 font-impact text-[20px] tabular-nums text-asfalto-27 outline-none placeholder:text-asfalto-27/40 focus:bg-papel"
              value={lance}
              inputMode="numeric"
              aria-label={L('Valor do lance em OLEFOOT', 'Bid amount in OLEFOOT')}
              onChange={(e) => setLance(e.target.value.replace(/[^\d]/g, ''))}
              placeholder={tok(mvp.bidOlefoot ? Math.ceil(Number(mvp.bidOlefoot) * 1.05) : Number(mvp.minBidOlefoot))}
            />
            <BotaoRua variante="asfalto" onClick={onLance} disabled={agindo || !lance} className="shrink-0 px-4 text-[18px] text-ouro-27">
              {L('Dar lance', 'Bid')} <span aria-hidden>→</span>
            </BotaoRua>
          </div>
        </>
      ) : (
        <div className="relative flex min-w-0 flex-col gap-3 border-t-2 border-asfalto-27 pt-3">
          <span className="font-spray text-[clamp(40px,12vw,64px)] font-black uppercase leading-[0.85]">
            {mvp.status === 'settled' ? L('Retirado', 'Claimed') : L('Martelo batido', 'Hammer down')}
          </span>
          <p className="font-sans text-[14px] font-medium leading-snug">
            {mvp.status === 'settled' ? (
              <>{L(`Encerrado e retirado — por ${tok(Number(mvp.bidOlefoot ?? 0))} OLEFOOT.`, `Ended and claimed — for ${tok(Number(mvp.bidOlefoot ?? 0))} OLEFOOT.`)}</>
            ) : encerrado && mvp.souOMaior ? (
              emIngles() ? (
                <>
                  <strong>You won for {tok(Number(mvp.bidOlefoot ?? 0))} OLEFOOT</strong>. Claim the card.
                </>
              ) : (
                <>
                  <strong>Você venceu por {tok(Number(mvp.bidOlefoot ?? 0))} OLEFOOT</strong>. Retire a carta.
                </>
              )
            ) : (
              <>
                {L('Encerrado', 'Ended')}
                {mvp.bidOlefoot ? L(` — maior lance ${tok(Number(mvp.bidOlefoot))} OLEFOOT`, ` — top bid ${tok(Number(mvp.bidOlefoot))} OLEFOOT`) : L(' sem lances', ' with no bids')}.
              </>
            )}
          </p>
          {encerrado && mvp.status === 'open' && mvp.souOMaior ? (
            <BotaoRua variante="asfalto" onClick={onRetirar} disabled={agindo} className="self-start text-ouro-27">
              {L('Retirar', 'Claim')} <span aria-hidden>→</span>
            </BotaoRua>
          ) : null}
        </div>
      )}

      <span className="relative font-prova text-[14px] font-bold uppercase tracking-normal">
        {L('Metade vai para o dono do craque', 'Half goes to the star’s owner')}
      </span>
    </div>
  );
}
