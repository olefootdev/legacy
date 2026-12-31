import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getGameState, useGameDispatch, useGameStore } from '@/game/store';
import { ManagerOutcomePanel } from '@/components/manager/ManagerOutcomePanel';
import { cn } from '@/lib/utils';
import { shopItemIcon } from '@/game/shopCatalog';
import type { ShopCatalogItem, ShopRarity, ShopTabId } from '@/game/shopCatalog';
import { trackGrowthCommerce } from '@/admin/platformStore';
import { trackMissionEvent } from '@/progression/trackEvent';
import { BotaoRua, TopoPagina } from '@/components/ui';
import { L, LOCALE } from '@/i18n/L';
import { candidatosDoPacote, regraDoPacote, sortearPacote } from '@/game/pacotesDaLoja';
import { fetchGenesisMarketPlayerRowsOrdered, genesisRowToPlayerEntity } from '@/supabase/genesisMarket';

type ShopTab = 'todos' | ShopTabId;

type StorePurchaseOutcome =
  | { kind: 'success'; item: ShopCatalogItem }
  | { kind: 'error'; title: string; message: string };

/**
 * Estilo por raridade do pack — a ESCADA do DS 2027 ("Respeito é ouro").
 *
 * Antes (VOLT2) a raridade se lia pelo grau de amarelo. No DS 2027 o amarelo
 * é só de AÇÃO (o botão de comprar), então a raridade sobe a escada:
 *   comum  → 01 CHÃO     (contorno tracejado: a carta base)
 *   raro   → concreto chapado (superfície, ainda sem fio)
 *   épico  → 03 RESPEITO (asfalto + fio de ouro)
 *   mítico → 04 LENDA    (ouro chapado — raro de propósito)
 */
const CARTA: Record<ShopRarity, string> = {
  comum: 'border-2 border-dashed border-fio bg-asfalto-27 text-papel',
  raro: 'bg-concreto text-papel',
  epico: 'border-[3px] border-ouro-27 bg-asfalto-27 text-papel',
  mitico: 'bg-ouro-27 text-asfalto-27',
};

function formatBro(cents: number): string {
  return (cents / 100).toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function priceLines(item: ShopCatalogItem): { bro: string | null; exp: string | null } {
  return {
    bro: item.priceBroCents != null && item.priceBroCents > 0 ? `${formatBro(item.priceBroCents)} BRO` : null,
    exp: item.priceExp != null && item.priceExp > 0 ? `${item.priceExp.toLocaleString(LOCALE)} EXP` : null,
  };
}

/** O catálogo mora no save, no idioma em que o clube nasceu: o texto de tela vem
 *  do efeito, no idioma de agora. Item sem efeito conhecido usa o texto salvo. */
function textoDoItem(item: ShopCatalogItem): { titulo: string; linha: string } {
  switch (item.effect?.kind) {
    case 'reset_squad_fatigue': return { titulo: L('Fadiga zero', 'Zero fatigue'), linha: L('Descansa o time inteiro.', 'Rests the whole team.') };
    case 'reduce_player_injury': return { titulo: L('Kit médico', 'Medical kit'), linha: L('Lesionado volta mais cedo.', 'Injured player returns sooner.') };
    case 'refresh_npc_market': return { titulo: L('Olheiro PRO', 'PRO scout'), linha: L('Traz novas ofertas agora.', 'Brings new offers now.') };
    default: return { titulo: item.title, linha: item.blurb };
  }
}

export function Store() {
  const dispatch = useGameDispatch();
  const navigate = useNavigate();
  const finance = useGameStore((s) => s.finance);
  const catalogoSalvo = useGameStore((s) => s.shopCatalog);
  const elenco = useGameStore((s) => s.players);
  // Pacote só aparece se o catálogo Genesis consegue cumprir o que ele promete
  // (Fase 0: nada de vender promessa que não chega). null = ainda conferindo.
  const [pacotesPossiveis, setPacotesPossiveis] = useState<Set<string> | null>(null);
  useEffect(() => {
    let vivo = true;
    void fetchGenesisMarketPlayerRowsOrdered().then((rows) => {
      if (!vivo) return;
      const ents = rows.map(genesisRowToPlayerEntity);
      const ok = new Set<string>();
      for (const it of catalogoSalvo) {
        const r = it.consumable ? null : regraDoPacote(it.id);
        if (r && candidatosDoPacote(ents, elenco, r).length >= r.quantidade) ok.add(it.id);
      }
      setPacotesPossiveis(ok);
    });
    return () => { vivo = false; };
  }, [catalogoSalvo, elenco]);
  const catalog = useMemo(
    () => catalogoSalvo.filter((it) => it.consumable || !regraDoPacote(it.id) || (pacotesPossiveis?.has(it.id) ?? false)),
    [catalogoSalvo, pacotesPossiveis],
  );
  const inventory = useGameStore((s) => s.shopInventory);

  const [tab, setTab] = useState<ShopTab>('todos');
  const [confirmItem, setConfirmItem] = useState<ShopCatalogItem | null>(null);
  const [purchaseOutcome, setPurchaseOutcome] = useState<StorePurchaseOutcome | null>(null);
  const [purchaseErr, setPurchaseErr] = useState<string | null>(null);

  const broDisplay = useMemo(() => formatBro(finance.broCents ?? 0), [finance.broCents]);
  const expDisplay = useMemo(() => Math.floor(finance.ole ?? 0).toLocaleString(LOCALE), [finance.ole]);

  const filtered = useMemo(
    () => (tab === 'todos' ? catalog : catalog.filter((i) => i.tab === tab)),
    [tab, catalog],
  );

  const tryPurchase = async (item: ShopCatalogItem, currency: 'exp' | 'bro') => {
    setPurchaseErr(null);
    const canExp = item.priceExp != null && item.priceExp > 0;
    const canBro = item.priceBroCents != null && item.priceBroCents > 0;
    if (currency === 'exp' && (!canExp || finance.ole < item.priceExp!)) {
      setPurchaseErr(
        L(
          `Faltam ${Math.max(0, Math.ceil((item.priceExp ?? 0) - (finance.ole ?? 0))).toLocaleString(LOCALE)} EXP.`,
          `You need ${Math.max(0, Math.ceil((item.priceExp ?? 0) - (finance.ole ?? 0))).toLocaleString(LOCALE)} more EXP.`,
        ),
      );
      return;
    }
    if (currency === 'bro' && (!canBro || finance.broCents < item.priceBroCents!)) {
      const need = (item.priceBroCents ?? 0) - (finance.broCents ?? 0);
      setPurchaseErr(
        L(`Faltam ${formatBro(Math.max(0, need))} BRO.`, `You need ${formatBro(Math.max(0, need))} more BRO.`),
      );
      return;
    }

    // Pacote: sorteia do catálogo Genesis antes de cobrar; sem jogadores, não cobra.
    let packPlayers: import('@/entities/types').PlayerEntity[] | undefined;
    const regra = item.consumable ? null : regraDoPacote(item.id);
    if (regra) {
      const rows = await fetchGenesisMarketPlayerRowsOrdered();
      const sorteio = sortearPacote(rows.map(genesisRowToPlayerEntity), getGameState().players, regra);
      if (!sorteio) {
        setConfirmItem(null);
        setPurchaseOutcome({
          kind: 'error',
          title: L('Pacote esgotado para o seu clube', 'Pack sold out for your club'),
          message: L(
            `Não há ${regra.quantidade} jogador(es) ${regra.ovrMinimo}+ do catálogo que você ainda não tenha. Nada foi cobrado.`,
            `There aren't ${regra.quantidade} ${regra.ovrMinimo}+ catalog player(s) you don't already own. Nothing was charged.`,
          ),
        });
        return;
      }
      packPlayers = sorteio;
    }

    const before = getGameState();
    const ole0 = Math.floor(Number(before.finance.ole ?? 0));
    const bro0 = Math.floor(Number(before.finance.broCents ?? 0));

    dispatch({ type: 'SHOP_PURCHASE_ITEM', itemId: item.id, currency, packPlayers });
    trackMissionEvent('store_purchase');

    const after = getGameState();
    const ole1 = Math.floor(Number(after.finance.ole ?? 0));
    const bro1 = Math.floor(Number(after.finance.broCents ?? 0));

    const priceExp = item.priceExp ?? 0;
    const priceBro = item.priceBroCents ?? 0;
    const expPaid = currency === 'exp' && priceExp > 0 && ole0 - ole1 >= priceExp;
    const broPaid = currency === 'bro' && priceBro > 0 && bro0 - bro1 >= priceBro;
    const paid = expPaid || broPaid;

    if (!paid) {
      setConfirmItem(null);
      setPurchaseOutcome({
        kind: 'error',
        title: L('Não deu certo', 'It didn’t work'),
        message:
          L(
            'Nada foi cobrado. Confira o saldo e tente de novo.',
            'Nothing was charged. Check your balance and try again.',
          ),
      });
      return;
    }

    trackGrowthCommerce('store_item', broPaid ? priceBro : 0, {
      grossBroCents: broPaid ? priceBro : undefined,
      label: item.title,
    });
    setPurchaseOutcome({ kind: 'success', item });
    setConfirmItem(null);
  };

  const checkoutPrices = confirmItem ? priceLines(confirmItem) : null;
  const canExpBuy =
    confirmItem && confirmItem.priceExp != null && confirmItem.priceExp > 0 && finance.ole >= confirmItem.priceExp;
  const canBroBuy =
    confirmItem &&
    confirmItem.priceBroCents != null &&
    confirmItem.priceBroCents > 0 &&
    finance.broCents >= confirmItem.priceBroCents;

  const nomeDaAba: Record<ShopTab, string> = { todos: L('Todos', 'All'), packs: L('Pacotes', 'Packs'), boosters: L('Reforços', 'Boosters'), extra: L('Extras', 'Extras') };
  const abas = (['packs', 'boosters', 'extra'] as const).filter((t) => catalog.some((i) => i.tab === t));

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-3.5 px-3.5 pb-8">
      <TopoPagina titulo={L('Loja', 'Store')} arte="loja" foco="40% 50%" voltar="/mercado" className="min-h-[180px] sm:min-h-[230px]" />

      <Link to="/wallet" aria-label={L('Abrir carteira', 'Open wallet')} className="grid min-w-0 grid-cols-2 gap-2.5 text-papel hover:text-rua">
        {[[expDisplay, 'EXP'], [broDisplay, 'BRO']].map(([v, n]) => (
          <span key={n} className="flex min-w-0 flex-wrap items-baseline gap-x-2 bg-concreto px-4 py-3">
            <span className="font-impact text-[clamp(22px,6.5vw,34px)] leading-none text-ouro-27 tabular-nums [overflow-wrap:anywhere]">{v}</span>
            <span className="font-impact text-[17px] leading-none">{n}</span>
          </span>
        ))}
      </Link>

      {abas.length > 1 ? (
        <div role="tablist" aria-label={L('Categorias', 'Categories')} className="-mx-3.5 flex max-w-none gap-2 overflow-x-auto px-3.5 [scrollbar-width:none]">
          {(['todos', ...abas] as ShopTab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                'inline-flex min-h-[48px] shrink-0 items-center px-4 font-impact text-[18px] uppercase leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rua',
                tab === t ? 'bg-papel text-asfalto-27' : 'border-2 border-linha text-suave hover:border-papel hover:text-papel',
              )}
            >
              {nomeDaAba[t]}
            </button>
          ))}
        </div>
      ) : null}

      {/* Um toque na peça abre o recibo, com o que ela faz e o preço. */}
      <div className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-3">
        {filtered.map((item) => {
          const Icone = shopItemIcon(item.iconKey);
          const inv = inventory[item.id] ?? 0;
          const { bro, exp } = priceLines(item);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => { setPurchaseErr(null); setConfirmItem(item); }}
              className={cn('relative flex min-w-0 flex-col gap-3 p-4 text-left transition-transform active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rua', CARTA[item.rarity])}
            >
              {item.labelImageUrl
                ? <img src={item.labelImageUrl} alt="" loading="lazy" className="h-24 w-full object-contain" />
                : <Icone aria-hidden className={cn('my-2 h-16 w-16', item.rarity === 'mitico' ? 'text-asfalto-27' : item.rarity === 'epico' ? 'text-ouro-27' : 'text-papel')} strokeWidth={1.6} />}
              {inv > 0 ? <span className="absolute right-0 top-0 bg-papel px-2.5 py-1.5 font-impact text-[16px] leading-none text-asfalto-27">{L(`Você tem ${inv}`, `You have ${inv}`)}</span> : null}
              <span className="font-impact text-[clamp(20px,5.8vw,30px)] uppercase leading-[1.05] [overflow-wrap:anywhere]">{textoDoItem(item).titulo}</span>
              <span className="mt-auto flex min-h-[48px] items-center justify-center bg-asfalto-27 px-2 text-center font-impact text-[18px] leading-none text-papel tabular-nums ring-2 ring-inset ring-papel">{exp ?? bro}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence>
        {confirmItem ? (
          <motion.div
            key="store-checkout-overlay"
            role="presentation"
            className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setConfirmItem(null)}
          >
            {/* O RECIBO: corpo de concreto, picote e o canhoto com o preço em spray. */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className={cn(
                'relative flex max-h-[92vh] w-full max-w-md min-w-0 flex-col overflow-hidden bg-concreto text-papel',
                confirmItem.rarity === 'mitico' ? 'border-[3px] border-ouro-27' : 'border-2 border-linha',
              )}
              role="dialog"
              aria-modal="true"
              aria-labelledby="store-checkout-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="rua-grao flex min-w-0 items-start justify-between gap-3 px-5 pb-4 pt-5">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <h2
                    id="store-checkout-title"
                    className={cn(
                      'font-impact text-[clamp(28px,8vw,38px)] uppercase leading-[0.92] [overflow-wrap:anywhere]',
                      confirmItem.rarity === 'mitico' || confirmItem.rarity === 'epico' ? 'text-ouro-27' : 'text-papel',
                    )}
                  >
                    {textoDoItem(confirmItem).titulo}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmItem(null)}
                  className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center text-mudo transition-colors hover:text-papel"
                  aria-label={L('Fechar', 'Close')}
                >
                  <X className="h-6 w-6" />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain px-5 pb-5">
                <p className="text-[17px] leading-snug text-papel">{textoDoItem(confirmItem).linha}</p>
              </div>

              {/* Picote */}
              <div aria-hidden className="relative h-3 shrink-0">
                <span className="rua-picote-h absolute inset-x-0 top-1/2 h-2 -translate-y-1/2" />
              </div>

              {/* Canhoto */}
              <div className="flex min-w-0 flex-col gap-4 bg-asfalto-27 px-5 pb-5 pt-4">
                {!checkoutPrices?.bro && !checkoutPrices?.exp ? <span className="text-[16px] text-mudo">{L('Sem preço', 'No price')}</span> : null}
                {(checkoutPrices?.exp && !canExpBuy) || (checkoutPrices?.bro && !canBroBuy) ? (
                  <Link to="/wallet" className="flex min-h-[48px] items-center justify-between gap-3 text-[16px] text-papel hover:text-rua">
                    {L('Você tem', 'You have')} {expDisplay} EXP · {broDisplay} BRO <span aria-hidden className="font-impact text-rua">+</span>
                  </Link>
                ) : null}

                {purchaseErr ? (
                  <div className="flex min-w-0 flex-col gap-2 border-l-4 border-baixa bg-concreto px-4 py-3">
                    <p className="font-sans text-[13px] font-semibold leading-snug text-papel">{purchaseErr}</p>
                    <Link
                      to="/wallet"
                      className="inline-flex min-h-[44px] items-center gap-2 self-start font-impact text-[17px] uppercase text-rua hover:text-papel"
                    >
                      {L('Ver saldo', 'See balance')} <span aria-hidden>→</span>
                    </Link>
                  </div>
                ) : null}

                <div className="flex min-w-0 flex-col gap-3">
                  {confirmItem.priceExp != null && confirmItem.priceExp > 0 ? (
                    <BotaoRua
                      disabled={!canExpBuy}
                      onClick={() => tryPurchase(confirmItem, 'exp')}
                      className="w-full px-4 text-[19px]"
                    >
                      {L('Pagar', 'Pay')} {checkoutPrices?.exp ?? 'EXP'} <span aria-hidden>→</span>
                    </BotaoRua>
                  ) : null}
                  {confirmItem.priceBroCents != null && confirmItem.priceBroCents > 0 ? (
                    <BotaoRua
                      variante="contorno"
                      disabled={!canBroBuy}
                      onClick={() => tryPurchase(confirmItem, 'bro')}
                      className="w-full px-4 text-[19px]"
                    >
                      {L('Pagar', 'Pay')} {checkoutPrices?.bro ?? 'BRO'}
                    </BotaoRua>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setConfirmItem(null)}
                    className="inline-flex min-h-[48px] items-center justify-center font-impact text-[18px] uppercase text-mudo transition-colors hover:text-papel"
                  >
                    {L('Cancelar', 'Cancel')}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <ManagerOutcomePanel
        open={purchaseOutcome != null}
        variant={purchaseOutcome?.kind === 'error' ? 'error' : 'success'}
        title={
          purchaseOutcome?.kind === 'success'
            ? L('Comprado', 'Bought')
            : purchaseOutcome?.kind === 'error'
              ? purchaseOutcome.title
              : ''
        }
        message={
          purchaseOutcome?.kind === 'success'
            ? purchaseOutcome.item.consumable
              ? L('Use na ficha do jogador, no elenco.', 'Use it from the player sheet, in your squad.')
              : L('Já está no seu clube.', 'Already at your club.')
            : purchaseOutcome?.kind === 'error'
              ? purchaseOutcome.message
              : ''
        }
        actions={
          purchaseOutcome?.kind === 'success'
            ? [
                ...(purchaseOutcome.item.consumable
                  ? [
                      {
                        label: L('Usar agora', 'Use now'),
                        variant: 'primary' as const,
                        onClick: () => {
                          setPurchaseOutcome(null);
                          navigate('/team');
                        },
                      },
                    ]
                  : []),
                {
                  label: purchaseOutcome.item.consumable ? L('Fechar', 'Close') : 'OK',
                  variant: purchaseOutcome.item.consumable ? ('secondary' as const) : ('primary' as const),
                  onClick: () => setPurchaseOutcome(null),
                },
                {
                  label: L('Carteira', 'Wallet'),
                  variant: 'ghost' as const,
                  onClick: () => {
                    setPurchaseOutcome(null);
                    navigate('/wallet');
                  },
                },
              ]
            : purchaseOutcome?.kind === 'error'
              ? [
                  {
                    label: L('Carteira', 'Wallet'),
                    variant: 'primary' as const,
                    onClick: () => {
                      setPurchaseOutcome(null);
                      navigate('/wallet');
                    },
                  },
                  {
                    label: L('Fechar', 'Close'),
                    variant: 'ghost' as const,
                    onClick: () => setPurchaseOutcome(null),
                  },
                ]
              : []
        }
        onDismiss={() => setPurchaseOutcome(null)}
      />
    </div>
  );
}
