/**
 * VALORES & MERCADO DO ELENCO — o conceito RPG-PRICE-LIVE do fundador.
 *
 * "Compra um zagueiro por $1, treina, melhora os atributos e oferece por $3 —
 * quem compra leva um jogador MELHORADO." Esta tela fecha o ciclo: mostra o
 * valor de mercado VIVO de cada jogador (o preço dinâmico já responde a
 * performance/forma/idade — marketValue.ts), quanto ele cresceu desde a
 * criação, quanto treinou — e o botão de VENDER pelo preço que você escolher,
 * em OLEFOOT. No topo, o TIME inteiro como ativo: valor total em OLEFOOT e a
 * opção de vender o clube pronto, de uma vez.
 *
 * Dinheiro liquida no servidor (squad_market_liquidar, atômico); o estado
 * local só APLICA o que o servidor decidiu — compra entra via MERGE_PLAYERS,
 * venda sai via APPLY_SQUAD_SALE_AS_SELLER + ack (o plantel local é snapshot
 * e, sem o ack, o próximo persist ressuscitaria o vendido).
 */
import { ehEdicaoFundacao, naoSaiDoClube } from '@/onboarding/sorteioFundacao';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGameDispatch, useGameStore } from '@/game/store';
import { useTrackScreen } from '@/progression/trackEvent';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { BotaoRua, Dobra, LinhaPorta, SecaoRua, SeloRua, TopoPagina } from '@/components/ui';
import { OvrSelo, VazioRua } from '@/components/clube/escada';
import { overallFromAttributes } from '@/entities/player';
import { previewMarketValue } from '@/economy/marketValue';
import type { PlayerEntity } from '@/entities/types';
import { fetchMyOlefootBalance } from '@/wallet/olefoot';
import {
  alugarAnuncio,
  anunciarEmprestimo,
  anunciarJogador,
  anunciarTime,
  cancelarAnuncio,
  comprarAnuncio,
  confirmarDevolucoesAplicadas,
  confirmarVendasAplicadas,
  fetchMeusAnuncios,
  fetchVitrine,
  type MeuAnuncio,
  type MeuEmprestimo,
  type SquadListing,
} from '@/market/squadMarketClient';
import { exercerOpcaoDeCompra, pushValueSnapshots, reivindicarSalario } from '@/market/marketLiveClient';
import { SociedadeSection } from '@/market/SociedadeSection';
import { L, LOCALE } from '@/i18n/L';
import { rotuloPosicao } from '@/transfer/marketFilters';

/**
 * OLEFOOT por centavo de BRO (≈USD): $0,000125/token ⇒ 80 tokens/centavo.
 * Espelho de TOKENS_POR_CENTAVO_USD (server/src/lib/presale/packs.ts) — o
 * preço REAL da pré-venda, não um número de fantasia.
 */
const TOKENS_POR_CENTAVO = 80;

const tok = (n: number) => Math.round(n).toLocaleString(LOCALE);
const dolar = (cents: number) => {
  const d = cents / 100;
  return `$${d.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/** Valor vivo do jogador em centavos de BRO (persistido ou preview determinístico). */
function valorCents(p: PlayerEntity): number {
  return p.marketValueBroCents != null && Number.isFinite(p.marketValueBroCents) && p.marketValueBroCents > 0
    ? p.marketValueBroCents
    : previewMarketValue(p);
}

export function TeamValores() {
  useTrackScreen('screen_team_valores');
  const players = useGameStore((s) => s.players);
  const ledger = useGameStore((s) => s.playerSeasonLedger);
  const dispatch = useGameDispatch();
  // Ids vivos pro sync de venda de TIME (a callback não pode depender de
  // `players`, senão cada dispatch re-dispara o carregar).
  const playersRef = useRef(players);
  useEffect(() => { playersRef.current = players; }, [players]);

  const [saldoOlefoot, setSaldoOlefoot] = useState<number | null>(null);
  const [vitrine, setVitrine] = useState<SquadListing[]>([]);
  const [meusAnuncios, setMeusAnuncios] = useState<MeuAnuncio[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const [vender, setVender] = useState<PlayerEntity | null>(null);
  const [venderTime, setVenderTime] = useState(false);
  const [preco, setPreco] = useState('');
  const [comprar, setComprar] = useState<SquadListing | null>(null);
  const [agindo, setAgindo] = useState(false);

  const [emprestimos, setEmprestimos] = useState<MeuEmprestimo[]>([]);
  const [emprestar, setEmprestar] = useState<PlayerEntity | null>(null);
  const [dias, setDias] = useState('7');
  const [buyout, setBuyout] = useState('');
  const [salario, setSalario] = useState<{ pago: number; atuacoes: number } | null>(null);
  const [coletando, setColetando] = useState(false);

  const lista = useMemo(() => {
    return Object.values(players)
      .map((p) => {
        const cents = valorCents(p);
        const ovr = overallFromAttributes(p.attrs, p.pos);
        const l = ledger[p.id];
        const baseline = l?.seasonBaselineMarketBroCents;
        return {
          p,
          ovr,
          cents,
          olefoot: cents * TOKENS_POR_CENTAVO,
          crescimento: p.mintOverall != null ? ovr - Math.round(p.mintOverall) : null,
          treinos: (l?.trainingPlansCompleted ?? 0) + (l?.trainingLightSessions ?? 0),
          jogos: l?.matchesPlayed ?? 0,
          valorizacao:
            baseline != null && baseline > 0 ? ((cents - baseline) / baseline) * 100 : null,
        };
      })
      .sort((a, b) => b.cents - a.cents);
  }, [players, ledger]);

  const totalCents = useMemo(() => lista.reduce((s, r) => s + r.cents, 0), [lista]);
  const anuncioPorJogador = useMemo(() => {
    const m = new Map<string, MeuAnuncio>();
    for (const a of meusAnuncios) {
      if ((a.kind === 'player' || a.kind === 'loan') && a.gamePlayerId) m.set(a.gamePlayerId, a);
    }
    return m;
  }, [meusAnuncios]);
  const anuncioDoTime = useMemo(() => meusAnuncios.find((a) => a.kind === 'team') ?? null, [meusAnuncios]);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [v, meus, saldo] = await Promise.all([
        fetchVitrine(),
        fetchMeusAnuncios(),
        fetchMyOlefootBalance().catch(() => null),
      ]);
      setVitrine(v.filter((l) => !l.mine));
      setMeusAnuncios(meus.ativos);
      setEmprestimos(meus.emprestimos);
      setSaldoOlefoot(saldo);

      // Fim de empréstimo (sou locatário): tira o devolvido do estado local e
      // dá o ack — sem isso o persist ressuscitaria o jogador no plantel errado.
      if (meus.devolucoesNaoAplicadas.length > 0) {
        for (const dev of meus.devolucoesNaoAplicadas) {
          const nome = playersRef.current[dev.gamePlayerId]?.name ?? L('um jogador emprestado', 'a loaned player');
          dispatch({ type: 'APPLY_LOAN_RETURNED_AS_BORROWER', playerIds: [dev.gamePlayerId], titulo: nome });
        }
        await confirmarDevolucoesAplicadas(meus.devolucoesNaoAplicadas.map((x) => x.id));
      }

      // Checkpoint do preço no servidor (ticker/OLE-100), no máximo 1×/hora.
      try {
        const marca = localStorage.getItem('olefoot-pvs-checkpoint');
        if (!marca || Date.now() - Number(marca) > 3_600_000) {
          const atuais = Object.values(playersRef.current)
            .filter((p) => p.marketValueBroCents != null && p.marketValueBroCents > 0)
            .slice(0, 40)
            .map((p) => ({
              gamePlayerId: p.id,
              name: p.name,
              pos: p.pos,
              ovr: overallFromAttributes(p.attrs, p.pos),
              marketBroCents: p.marketValueBroCents!,
              rating: null,
              source: 'checkpoint' as const,
            }));
          if (atuais.length > 0) {
            void pushValueSnapshots(atuais);
            localStorage.setItem('olefoot-pvs-checkpoint', String(Date.now()));
          }
        }
      } catch { /* localStorage indisponível — sem checkpoint */ }

      // ── O CONTRATO DO VENDEDOR: aplica vendas liquidadas e dá o ack. ─────
      if (meus.vendidosNaoAplicados.length > 0) {
        for (const venda of meus.vendidosNaoAplicados) {
          const ids = venda.kind === 'player' && venda.gamePlayerId
            ? [venda.gamePlayerId]
            : Object.keys(playersRef.current);
          dispatch({
            type: 'APPLY_SQUAD_SALE_AS_SELLER',
            playerIds: ids,
            titulo: venda.kind === 'team' ? L('o time inteiro', 'the whole team') : (venda.player?.name ?? L('um jogador', 'a player')),
            priceOlefoot: Number(venda.priceOlefoot),
            buyerClubName: venda.buyerClub,
          });
        }
        await confirmarVendasAplicadas(meus.vendidosNaoAplicados.map((x) => x.id));
        setAviso(
          meus.vendidosNaoAplicados.length === 1
            ? L('Você vendeu 1. O dinheiro já caiu.', 'You sold 1. The money is in.')
            : L(`Você vendeu ${meus.vendidosNaoAplicados.length}. O dinheiro já caiu.`, `You sold ${meus.vendidosNaoAplicados.length}. The money is in.`),
        );
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : L('Falha ao carregar o mercado.', 'Failed to load the market.'));
    } finally {
      setCarregando(false);
    }
  }, [dispatch]);
  useEffect(() => { void carregar(); }, [carregar]);

  const confirmarVenda = async () => {
    if (agindo) return;
    const valor = Number(preco.replace(/\./g, ''));
    setAgindo(true);
    setErro(null);
    try {
      if (venderTime) await anunciarTime(valor);
      else if (vender) await anunciarJogador(vender.id, valor);
      setVender(null);
      setVenderTime(false);
      setPreco('');
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : L('Falha ao anunciar.', 'Failed to list.'));
    } finally {
      setAgindo(false);
    }
  };

  const cancelar = async (listingId: string) => {
    if (agindo) return;
    setAgindo(true);
    setErro(null);
    try { await cancelarAnuncio(listingId); await carregar(); }
    catch (e) { setErro(e instanceof Error ? e.message : L('Falha ao cancelar.', 'Failed to cancel.')); }
    finally { setAgindo(false); }
  };

  const confirmarCompra = async () => {
    if (!comprar || agindo) return;
    setAgindo(true);
    setErro(null);
    try {
      const r = await comprarAnuncio(comprar.id);
      const novos: Record<string, PlayerEntity> = {};
      for (const p of r.players) novos[p.id] = { ...p, listedOnMarket: false };
      dispatch({ type: 'MERGE_PLAYERS', players: novos });
      setAviso(
        r.kind === 'team'
          ? L(`${r.players.length} jogadores no seu elenco.`, `${r.players.length} players joined your squad.`)
          : L(`${r.players[0]?.name ?? 'Jogador'} é seu.`, `${r.players[0]?.name ?? 'Player'} is yours.`),
      );
      setComprar(null);
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : L('Falha na compra.', 'Purchase failed.'));
    } finally {
      setAgindo(false);
    }
  };

  const coletarSalario = async () => {
    if (coletando) return;
    setColetando(true);
    setErro(null);
    try {
      const r = await reivindicarSalario();
      setSalario({ pago: r.pago, atuacoes: r.atuacoesHoje });
      if (r.pago > 0) {
        setAviso(L(`+${r.pago} OLEFOOT de salário.`, `+${r.pago} OLEFOOT in wages.`));
        setSaldoOlefoot(await fetchMyOlefootBalance().catch(() => saldoOlefoot));
      }
    } finally {
      setColetando(false);
    }
  };

  const confirmarEmprestimo = async () => {
    if (!emprestar || agindo) return;
    setAgindo(true);
    setErro(null);
    try {
      await anunciarEmprestimo(
        emprestar.id,
        Number(preco.replace(/\./g, '')),
        Number(dias),
        buyout.trim() ? Number(buyout.replace(/\./g, '')) : null,
      );
      setEmprestar(null);
      setPreco('');
      setBuyout('');
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : L('Falha ao anunciar o empréstimo.', 'Failed to list the loan.'));
    } finally {
      setAgindo(false);
    }
  };

  const alugar = async (l: SquadListing) => {
    if (agindo) return;
    setAgindo(true);
    setErro(null);
    try {
      const r = await alugarAnuncio(l.id);
      dispatch({ type: 'MERGE_PLAYERS', players: { [r.player.id]: r.player } });
      setAviso(L(`${r.player.name} é seu até ${new Date(r.endsAt).toLocaleDateString(LOCALE)}.`, `${r.player.name} is yours until ${new Date(r.endsAt).toLocaleDateString(LOCALE)}.`));
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : L('Falha no aluguel.', 'Loan failed.'));
    } finally {
      setAgindo(false);
    }
  };

  const comprarAlugado = async (loan: MeuEmprestimo) => {
    if (agindo) return;
    setAgindo(true);
    setErro(null);
    try {
      const r = await exercerOpcaoDeCompra(loan.id);
      if (!r.ok) {
        const mapa: Record<string, string> = {
          saldo_insuficiente: L('Falta saldo OLEFOOT.', 'Not enough OLEFOOT.'),
          emprestimo_vencido: L('O empréstimo venceu — o jogador já voltou.', 'The loan expired — the player is already back.'),
          sem_opcao_de_compra: L('Este contrato não tem opção de compra.', 'This contract has no buy option.'),
        };
        setErro(mapa[r.motivo ?? ''] ?? L('Falha na opção de compra.', 'Buy option failed.'));
        return;
      }
      setAviso(L(`Agora ele é seu. Custou ${tok(r.price ?? 0)} OLEFOOT.`, `He is yours now, for ${tok(r.price ?? 0)} OLEFOOT.`));
      await carregar();
    } finally {
      setAgindo(false);
    }
  };

  const alugadoPorMim = useMemo(() => {
    const m = new Map<string, MeuEmprestimo>();
    for (const e of emprestimos) if (e.papel === 'locatario') m.set(e.gamePlayerId, e);
    return m;
  }, [emprestimos]);
  const emprestadosFora = useMemo(
    () => emprestimos.filter((e) => e.papel === 'dono'),
    [emprestimos],
  );

  const precoNum = Number(preco.replace(/\./g, ''));
  const campo = 'w-full border-2 border-linha bg-concreto px-3 py-3 text-[17px] text-papel placeholder:text-mudo focus:border-rua focus:outline-none';
  const rotuloCampo = 'text-[15px] text-suave';
  const botaoLinha = 'inline-flex min-h-[48px] min-w-0 flex-1 items-center justify-center border-2 px-3 font-impact text-[18px] uppercase leading-none disabled:opacity-50';

  const NO_TOPO = 8;
  const linha = ({ p, ovr, cents, olefoot, crescimento, treinos, jogos, valorizacao }: (typeof lista)[number]) => {
    const anuncio = anuncioPorJogador.get(p.id);
    const alugado = alugadoPorMim.get(p.id);
    const numeros: Array<[string, string, string]> = [
      [L('Evoluiu', 'Growth'), crescimento == null ? '—' : crescimento > 0 ? `+${crescimento}` : String(crescimento), crescimento != null && crescimento > 0 ? 'text-alta' : 'text-papel'],
      [L('Treinos', 'Training'), String(treinos), 'text-papel'],
      [L('Jogos', 'Matches'), String(jogos), 'text-papel'],
      [L('Valor', 'Value'), valorizacao == null ? '—' : `${valorizacao >= 0 ? '+' : ''}${valorizacao.toFixed(0)}%`, valorizacao == null ? 'text-papel' : valorizacao >= 0 ? 'text-alta' : 'text-baixa'],
    ];
    return (
      <li key={p.id} className="min-w-0 bg-asfalto-27">
        <details className="group/valor">
          <summary className="flex min-h-[62px] cursor-pointer list-none items-center gap-3 hover:bg-concreto focus-visible:outline-2 focus-visible:outline-rua [&::-webkit-details-marker]:hidden">
            <OvrSelo ovr={ovr} className="h-11 w-11 text-[22px]" />
            <span className="flex min-w-0 grow flex-col gap-1">
              <span className="truncate font-voz text-[21px] leading-none text-papel">{p.name}</span>
              <span className={cn('truncate text-[14px] leading-none', anuncio || alugado ? 'text-ouro-27' : 'text-suave')}>
                {alugado ? L('Alugado', 'On loan') : anuncio ? (anuncio.kind === 'loan' ? L('Pra alugar', 'For loan') : L('À venda', 'For sale')) : rotuloPosicao(p.pos)}
              </span>
            </span>
            <span className="shrink-0 font-impact text-[21px] leading-none text-ouro-27 tabular-nums">{tok(olefoot)}</span>
            <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-rua group-open/valor:rotate-180" />
          </summary>
          <div className="flex min-w-0 flex-col gap-3 bg-concreto p-3">
            <dl className="grid grid-cols-4 gap-2 text-center">
              {numeros.map(([rotulo, v, cor]) => (
                <div key={rotulo} className="flex flex-col-reverse gap-1">
                  <dt className="text-[14px] leading-none text-suave">{rotulo}</dt>
                  <dd className={cn('font-impact text-[22px] leading-none tabular-nums', cor)}>{v}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[14px] text-suave">≈ {dolar(cents)}{alugado ? L(` · até ${new Date(alugado.endsAt).toLocaleDateString(LOCALE)}`, ` · until ${new Date(alugado.endsAt).toLocaleDateString(LOCALE)}`) : ''}</p>
            <div className="flex min-w-0 gap-2">
              {alugado ? (
                alugado.buyoutOlefoot ? (
                  <button type="button" onClick={() => void comprarAlugado(alugado)} disabled={agindo} className={cn(botaoLinha, 'border-papel text-papel')}>
                    {L('Comprar', 'Buy')} · {tok(Number(alugado.buyoutOlefoot))}
                  </button>
                ) : null
              ) : anuncio ? (
                <button type="button" onClick={() => void cancelar(anuncio.id)} disabled={agindo} className={cn(botaoLinha, 'border-baixa text-papel')}>
                  {L('Tirar do mercado', 'Remove listing')} · {tok(Number(anuncio.priceOlefoot))}
                </button>
              ) : naoSaiDoClube(p) ? (
                // Lenda do sorteio da Fundação: joga, mas não sai do clube (o servidor também recusa).
                <SeloRua tom="ouro-contorno" className="text-[14px] tracking-normal">{ehEdicaoFundacao(p) ? L('Edição Fundação', 'Founding Edition') : L('Fica no clube', 'Stays at the club')}</SeloRua>
              ) : (
                <>
                  <button type="button" onClick={() => { setVender(p); setPreco(String(olefoot)); }} className={cn(botaoLinha, 'border-papel text-papel hover:bg-papel hover:text-asfalto-27')}>
                    {L('Vender', 'Sell')}
                  </button>
                  <button type="button" onClick={() => { setEmprestar(p); setPreco(String(Math.max(1, Math.round(olefoot / 20)))); setBuyout(String(olefoot)); }} className={cn(botaoLinha, 'border-linha text-papel hover:border-papel')}>
                    {L('Emprestar', 'Loan')}
                  </button>
                </>
              )}
            </div>
          </div>
        </details>
      </li>
    );
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 px-3 pb-10 sm:px-4">
      <TopoPagina
        titulo={L('Valores', 'Values')}
        arte="carteira"
        foco="50% 60%"
        voltar="/clube"
        aside={saldoOlefoot == null ? undefined : <span className="bg-asfalto-27 px-3 py-2 font-impact text-[18px] text-papel tabular-nums">{L('Saldo', 'Balance')} {tok(saldoOlefoot)}</span>}
      >
        <p className="font-impact text-[clamp(40px,12vw,64px)] leading-none text-ouro-27 tabular-nums" aria-label={L(`Seu time vale ${tok(totalCents * TOKENS_POR_CENTAVO)} OLEFOOT`, `Your team is worth ${tok(totalCents * TOKENS_POR_CENTAVO)} OLEFOOT`)}>
          {tok(totalCents * TOKENS_POR_CENTAVO)}
        </p>
        <p className="text-[16px] text-papel">OLEFOOT · ≈ {dolar(totalCents)}</p>
        <BotaoRua onClick={() => void coletarSalario()} busy={coletando} className="mr-1 mt-1">
          {coletando ? L('Coletando…', 'Collecting…') : L('Coletar salário', 'Collect wages')}
        </BotaoRua>
        {salario && salario.pago === 0 ? <p role="status" className="text-[15px] text-papel">{L('Nada hoje. Jogue com nota 7 ou mais.', 'Nothing today. Play for a 7+ rating.')}</p> : null}
      </TopoPagina>

      {erro ? (
        <div role="alert" className="flex min-w-0 items-center justify-between gap-3 border-l-[4px] border-baixa bg-concreto py-2 pl-3 pr-2">
          <p className="min-w-0 text-[15px] text-papel">{erro}</p>
          <button type="button" onClick={() => void carregar()} disabled={carregando} className="min-h-[48px] shrink-0 border-2 border-papel px-3 font-impact text-[17px] uppercase text-papel disabled:opacity-50">{L('Tentar', 'Retry')}</button>
        </div>
      ) : null}
      {aviso ? <p role="status" className="border-l-[4px] border-rua bg-concreto px-3 py-3 text-[16px] text-papel">{aviso}</p> : null}
      {anuncioDoTime ? (
        <button type="button" onClick={() => void cancelar(anuncioDoTime.id)} disabled={agindo} className="min-h-[52px] border-2 border-baixa px-4 font-impact text-[18px] uppercase leading-none text-papel disabled:opacity-50">
          {L('Time à venda', 'Team for sale')} · {tok(Number(anuncioDoTime.priceOlefoot))} · {L('Tirar', 'Remove')}
        </button>
      ) : null}

      {/* ── MEU ELENCO: valor à vista; números e ações no toque ── */}
      <section className="flex min-w-0 flex-col gap-2">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <SecaoRua label={L('Meu elenco', 'My squad')} />
          <button type="button" onClick={() => void carregar()} disabled={carregando} aria-label={L('Atualizar', 'Refresh')} className="flex h-12 w-12 shrink-0 items-center justify-center text-papel hover:text-rua disabled:opacity-50">
            <RotateCcw className={cn('h-5 w-5', carregando && 'animate-spin')} aria-hidden />
          </button>
        </div>
        {lista.length === 0 ? (
          <VazioRua frase={L('Elenco vazio.', 'Empty squad.')} acao={{ label: L('Contratar', 'Sign'), to: '/mercado' }} />
        ) : (
          <ul className="flex min-w-0 flex-col gap-px bg-linha">{lista.slice(0, NO_TOPO).map(linha)}</ul>
        )}
      </section>

      <div className="flex min-w-0 flex-col">
        {lista.length > NO_TOPO ? (
          <Dobra titulo={L('Ver todos', 'See all')} valor={`+${lista.length - NO_TOPO}`}>
            <ul className="flex min-w-0 flex-col gap-px bg-linha">{lista.slice(NO_TOPO).map(linha)}</ul>
          </Dobra>
        ) : null}

        {emprestadosFora.length > 0 ? (
          <Dobra titulo={L('Emprestados', 'Loaned out')} valor={emprestadosFora.length}>
            <ul className="flex flex-col">
              {emprestadosFora.map((e) => (
                <li key={e.id} className="flex min-h-[44px] items-center justify-between gap-3 border-b border-linha text-[16px] text-papel">
                  <span>{L(`Volta ${new Date(e.endsAt).toLocaleDateString(LOCALE)}`, `Back ${new Date(e.endsAt).toLocaleDateString(LOCALE)}`)}</span>
                  <span className="font-impact text-[18px] text-ouro-27">+{tok(Number(e.rentOlefoot))}</span>
                </li>
              ))}
            </ul>
          </Dobra>
        ) : null}

        {vitrine.length > 0 ? (
          <Dobra titulo={L('Comprar de outros', 'Buy from others')} valor={vitrine.length}>
            <ul className="flex min-w-0 flex-col gap-2">
              {vitrine.map((l) => {
                const precoL = Number(l.priceOlefoot);
                const ref = l.refOlefoot != null ? Number(l.refOlefoot) : null;
                const agio = ref != null && ref > 0 ? ((precoL - ref) / ref) * 100 : null;
                const ovrSnap = l.player
                  ? overallFromAttributes(l.player.attrs as unknown as PlayerEntity['attrs'], l.player.pos)
                  : null;
                const cresceu = l.player?.mintOverall != null && ovrSnap != null ? ovrSnap - Math.round(l.player.mintOverall) : 0;
                const deQuem = l.seller.club ?? (l.seller.username ? `@${l.seller.username}` : L('outro clube', 'another club'));
                const avulso = (l.kind === 'player' || l.kind === 'loan') && l.player;
                return (
                  <li key={l.id} className="flex min-w-0 flex-col gap-3 bg-concreto p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {avulso && ovrSnap != null ? <OvrSelo ovr={ovrSnap} className="h-12 w-12 text-[26px]" /> : null}
                      <span className="flex min-w-0 grow flex-col gap-1">
                        <span className="truncate font-voz text-[23px] leading-none text-papel">{avulso ? l.player!.name : L(`Time · ${l.team?.jogadores ?? '?'} jogadores`, `Team · ${l.team?.jogadores ?? '?'} players`)}</span>
                        <span className="truncate text-[14px] leading-tight text-suave">
                          {avulso ? `${rotuloPosicao(l.player!.pos)}${l.player!.age ? L(` · ${l.player!.age} anos`, ` · ${l.player!.age} yrs`) : ''} · ` : ''}{deQuem}
                        </span>
                        {!avulso && l.team?.destaques?.length ? <span className="truncate text-[14px] leading-tight text-suave">{l.team.destaques.map((d) => d.name).filter(Boolean).slice(0, 3).join(', ')}</span> : null}
                      </span>
                      {cresceu > 0 ? <span className="shrink-0 font-impact text-[20px] text-alta">+{cresceu}</span> : null}
                    </div>
                    <div className="flex min-w-0 items-center justify-between gap-3">
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="font-impact text-[24px] leading-none text-ouro-27 tabular-nums">{tok(precoL)}{l.kind === 'loan' ? <span className="text-[16px] text-papel"> · {l.loanDays}d</span> : null}</span>
                        <span className="text-[14px] text-suave">
                          {l.kind === 'loan'
                            ? (l.buyoutOlefoot ? L(`Fica por ${tok(Number(l.buyoutOlefoot))}`, `Keep for ${tok(Number(l.buyoutOlefoot))}`) : L('Só aluguel', 'Loan only'))
                            : <>≈ {dolar(precoL / TOKENS_POR_CENTAVO)}{agio != null ? <span className={agio > 0 ? 'text-baixa' : 'text-alta'}> · {agio > 0 ? '+' : ''}{agio.toFixed(0)}%</span> : null}</>}
                        </span>
                      </span>
                      <button type="button" onClick={() => (l.kind === 'loan' ? void alugar(l) : setComprar(l))} disabled={agindo} className="min-h-[48px] shrink-0 border-2 border-papel px-4 font-impact text-[18px] uppercase leading-none text-papel hover:bg-papel hover:text-asfalto-27 disabled:opacity-50">
                        {l.kind === 'loan' ? L('Alugar', 'Loan') : L('Comprar', 'Buy')}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Dobra>
        ) : null}

        {/* ── SOCIEDADE: cotas do clube ── */}
        <Dobra titulo={L('Cotas do clube', 'Club shares')}>
          <SociedadeSection />
        </Dobra>

        {!anuncioDoTime && lista.length >= 11 ? (
          <LinhaPorta onClick={() => { setVenderTime(true); setPreco(String(totalCents * TOKENS_POR_CENTAVO)); }} titulo={L('Vender o time', 'Sell the team')} />
        ) : null}

        <Dobra titulo={L('Como o valor sobe', 'How value grows')}>
          <p className="text-[16px] text-papel">{L('Jogo, treino, força e idade mexem no preço.', 'Matches, training, rating and age move the price.')}</p>
          <p className="text-[16px] text-papel">{L('Salário: 1 OLEFOOT por atuação nota 7 ou mais, até 30 por dia.', 'Wages: 1 OLEFOOT per 7+ performance, up to 30 a day.')}</p>
          <p className="text-[16px] text-papel">{L('1 OLEFOOT = US$ 0,000125, preço da pré-venda.', '1 OLEFOOT = US$ 0.000125, presale price.')}</p>
        </Dobra>
      </div>

      {/* ── EMPRESTAR ────────────────────────────────────────────────────── */}
      <ConfirmDialog
        open={emprestar != null}
        onClose={() => (agindo ? null : setEmprestar(null))}
        onConfirm={() => void confirmarEmprestimo()}
        eyebrow={L('Empréstimo', 'Loan')}
        title={L(`Emprestar ${emprestar?.name ?? ''}?`, `Loan out ${emprestar?.name ?? ''}?`)}
        confirmLabel={agindo ? L('Anunciando…', 'Listing…') : L('Anunciar', 'List')}
        confirmDisabled={agindo || !Number.isInteger(precoNum) || precoNum < 1 || !Number(dias)}
        accent="var(--color-rua)"
      >
        <div className="mt-3 space-y-3 text-[16px] leading-snug text-suave">
          <p>{L('Ele volta sozinho no fim, com tudo que evoluir lá.', 'He comes back on his own, with all he gains there.')}</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className={rotuloCampo}>{L('Aluguel', 'Loan fee')}</span>
              <input className={campo} value={preco} inputMode="numeric"
                onChange={(e) => setPreco(e.target.value.replace(/[^\d]/g, ''))} />
            </label>
            <label className="flex flex-col gap-1">
              <span className={rotuloCampo}>{L('Dias (até 30)', 'Days (max 30)')}</span>
              <input className={campo} value={dias} inputMode="numeric"
                onChange={(e) => setDias(e.target.value.replace(/[^\d]/g, ''))} />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className={rotuloCampo}>{L('Preço pra ficar com ele (opcional)', 'Price to keep him (optional)')}</span>
            <input className={campo} value={buyout} inputMode="numeric"
              onChange={(e) => setBuyout(e.target.value.replace(/[^\d]/g, ''))} placeholder="OLEFOOT" />
          </label>
        </div>
      </ConfirmDialog>

      {/* ── VENDER (jogador ou time) ─────────────────────────────────────── */}
      <ConfirmDialog
        open={vender != null || venderTime}
        onClose={() => (agindo ? null : (setVender(null), setVenderTime(false)))}
        onConfirm={() => void confirmarVenda()}
        eyebrow={L('Mercado', 'Market')}
        title={venderTime ? L('Vender o time?', 'Sell the team?') : L(`Vender ${vender?.name ?? ''}?`, `Sell ${vender?.name ?? ''}?`)}
        confirmLabel={agindo ? L('Anunciando…', 'Listing…') : L('Anunciar', 'List')}
        confirmDisabled={agindo || !Number.isInteger(precoNum) || precoNum < 1}
        accent="var(--color-rua)"
      >
        <div className="mt-3 space-y-3 text-[16px] leading-snug text-suave">
          {venderTime ? (
            <p>{L(`Saem os ${lista.length} jogadores. O clube e as estruturas ficam com você.`, `All ${lista.length} players leave. You keep the club and facilities.`)}</p>
          ) : vender ? (
            <p>
              {L('Hoje ele vale', 'Today he is worth')} <strong className="text-ouro-27">{tok(valorCents(vender) * TOKENS_POR_CENTAVO)}</strong>. {L('Você escolhe o preço.', 'You set the price.')}
            </p>
          ) : null}
          <label className="flex flex-col gap-1">
            <span className={rotuloCampo}>{L('Preço em OLEFOOT', 'Price in OLEFOOT')}</span>
            <input className={campo} value={preco} inputMode="numeric"
              onChange={(e) => setPreco(e.target.value.replace(/[^\d]/g, ''))} placeholder={L('ex.: 24000', 'e.g. 24000')} />
          </label>
          {Number.isInteger(precoNum) && precoNum >= 1 ? (
            <p className="text-[16px] text-papel">≈ {dolar(precoNum / TOKENS_POR_CENTAVO)}</p>
          ) : null}
        </div>
      </ConfirmDialog>

      {/* ── COMPRAR ──────────────────────────────────────────────────────── */}
      <ConfirmDialog
        open={comprar != null}
        onClose={() => (agindo ? null : setComprar(null))}
        onConfirm={() => void confirmarCompra()}
        eyebrow={L('Mercado', 'Market')}
        title={comprar?.kind === 'team' ? L('Comprar o time?', 'Buy the team?') : L(`Comprar ${comprar?.player?.name ?? ''}?`, `Buy ${comprar?.player?.name ?? ''}?`)}
        confirmLabel={agindo ? L('Comprando…', 'Buying…') : L(`Pagar ${tok(Number(comprar?.priceOlefoot ?? 0))}`, `Pay ${tok(Number(comprar?.priceOlefoot ?? 0))}`)}
        confirmDisabled={agindo || (saldoOlefoot != null && comprar != null && saldoOlefoot < Number(comprar.priceOlefoot))}
        accent="var(--color-rua)"
      >
        {comprar ? (
          <div className="mt-3 space-y-2 text-[16px] leading-snug text-suave">
            <p>
              {comprar.kind === 'team'
                ? L(`${comprar.team?.jogadores ?? ''} jogadores entram no seu elenco.`, `${comprar.team?.jogadores ?? ''} players join your squad.`)
                : L('Ele entra no seu elenco agora.', 'He joins your squad now.')}
            </p>
            <p>
              {tok(Number(comprar.priceOlefoot))} OLEFOOT{saldoOlefoot != null ? L(` · saldo ${tok(saldoOlefoot)}`, ` · balance ${tok(saldoOlefoot)}`) : ''}. {L('Sem estorno.', 'No refunds.')}
            </p>
            {saldoOlefoot != null && saldoOlefoot < Number(comprar.priceOlefoot) ? (
              <p className="font-impact text-[17px] uppercase text-baixa">{L('Falta saldo OLEFOOT.', 'Not enough OLEFOOT.')}</p>
            ) : null}
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
