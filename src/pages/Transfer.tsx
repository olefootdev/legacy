import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, X, Trophy, CheckCircle2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { AuctionCurrency } from '@/economy/model';
import { formatExp } from '@/systems/economy';
import { MEMORABLE_TROPHY_SLOTS, type MemorableTrophyId } from '@/trophies/memorableCatalog';
import { getGameState, useGameDispatch, useGameStore } from '@/game/store';
import { overallFromAttributes } from '@/entities/player';
import { fetchListedGenesisEntitiesByCatalogId, fetchGenesisMarketAuctionCards } from '@/supabase/genesisMarket';
import { fetchOtherManagerListings, type OtherManagerListing } from '@/supabase/academyManagers';
import { TransferLegaciesTab } from './TransferLegaciesTab';
import { MARKET_POSITIONS, MARKET_SORTS, rotuloPosicao, type SortKey } from '@/transfer/marketFilters';
import { L, LOCALE } from '@/i18n/L';
import { usePlatformConfig } from '@/admin/platformConfigStore';
import { playerPortraitSrc } from '@/lib/playerPortrait';
import type { MockAuctionPlayer } from '@/transfer/mockAuctionPlayer';
import { type HeroTab } from '@/transfer/TransferHeroSlider';
import { isSupabaseConfigured } from '@/supabase/client';
import type { PlayerEntity } from '@/entities/types';
import { countryCodeToFlagEmoji } from '@/lib/flagEmoji';
import { trackGrowthCommerce } from '@/admin/platformStore';
import { olefootApiBase } from '@/gamespirit/admin/runtimeTruth';
import { getSupabase } from '@/supabase/client';
import { useTrackScreen } from '@/progression/trackEvent';
import { useMarketOffers } from '@/hooks/useMarketOffers';
import { MakeOfferModal } from '@/components/market/MakeOfferModal';
import { MarketOffersPanel } from '@/components/market/MarketOffersPanel';
import { BotaoRua, DEGRAU_CLASSES, Dobra, MarcaRua, TopoPagina } from '@/components/ui';
import { ACAO_CONTORNO, ACAO_RUA, AtributoRua, CAMPO_RUA, FECHAR_RUA, ctaCartaClasses, degrauDe, fotoFundo, ovrClasses } from '@/components/market/rua/escada';
import { recordMarketActivity } from '@/supabase/marketActivities';

const BIO_MAX_LEN = 250;

/** Cartões: bandeira a partir do código ISO; sem mapeamento → vazio (call sites caem no '—'). */
function natFlagDisplay(nat: string): string {
  const f = countryCodeToFlagEmoji(nat);
  if (f) return f;
  return '';
}

function memorableLabels(ids: readonly MemorableTrophyId[] | undefined): string[] {
  if (!ids?.length) return [];
  const map = new Map(MEMORABLE_TROPHY_SLOTS.map((t) => [t.id, t.name]));
  return ids.map((id) => map.get(id) ?? id);
}

function truncateBio(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

/** Calcula tempo restante de 90 dias a partir da data de listagem. */
function calcTimeLeft(listedAtIso: string): string {
  const DURATION_MS = 90 * 24 * 60 * 60 * 1000; // 90 dias
  const elapsed = Date.now() - new Date(listedAtIso).getTime();
  const remaining = Math.max(0, DURATION_MS - elapsed);
  const totalSecs = Math.floor(remaining / 1000);
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (days > 0) return `${days}d ${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function playerEntityToManagerMockAuction(
  p: PlayerEntity,
  cardId: number,
  priceExp: number,
  marketKind: 'manager_own' | 'manager_npc' | 'manager_other',
  opts: { managerListingId?: string; managerPlayerId?: string; listedAtIso?: string },
): MockAuctionPlayer {
  const ovr = overallFromAttributes(p.attrs, p.pos);
  const style = ovr >= 68 ? 'white' : 'gray-400';
  const category: MockAuctionPlayer['category'] = ovr >= 70 ? 'gold' : ovr >= 65 ? 'silver' : 'bronze';
  const ageLabel = p.age != null ? String(p.age) : '—';
  const clubLabel =
    marketKind === 'manager_own' ? 'OLE FC' : marketKind === 'manager_other' ? L('Academia OLE', 'OLE Academy') : L('Rede OLE', 'OLE Network');
  return {
    id: cardId,
    name: p.name,
    pos: p.pos,
    nat: p.country ?? '—',
    ovr,
    style,
    category,
    pac: p.attrs.velocidade,
    sho: p.attrs.finalizacao,
    pas: p.attrs.passe,
    dri: p.attrs.drible,
    def: p.attrs.marcacao,
    phy: p.attrs.fisico,
    auctionCurrency: 'EXP',
    currentBid: priceExp,
    buyNow: priceExp,
    timeLeft: calcTimeLeft(opts.listedAtIso ?? new Date().toISOString()),
    history: [
      {
        year: ageLabel,
        club: clubLabel,
        apps: 0,
        goals: 0,
      },
    ],
    bio:
      (p.bio ?? '').trim().slice(0, 250) ||
      (marketKind === 'manager_own'
        ? p.managerCreated
          ? L('Prospect da sua Academia OLE.', 'Prospect from your OLE Academy.')
          : L('Jogador do seu elenco no mercado EXP.', 'Player from your squad on the EXP market.')
        : marketKind === 'manager_other'
        ? L('Prospect de outro manager — Academia OLE.', "Another manager's prospect — OLE Academy.")
        : L('Prospect da rede de managers OLE.', 'Prospect from the OLE manager network.')),
    memorableTrophyIds: [],
    marketKind,
    managerListingId: opts.managerListingId,
    managerPlayerId: opts.managerPlayerId ?? p.id,
    portraitSrc: playerPortraitSrc({ id: p.id, name: p.name, portraitUrl: p.portraitUrl }, 400, 520),
  };
}

/** Chave estável para agrupar homônimos (mesmo nome exibido). */
function auctionNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Uma linha que diferencia anúncios com o mesmo nome: nação, posição, OVR, clube atual. */
function playerIdentityLine(p: MockAuctionPlayer): string {
  const club = p.history[0]?.club ?? '—';
  const nation = natFlagDisplay(p.nat) || '—';
  return `${nation} · ${rotuloPosicao(p.pos)} · ${p.ovr} · ${club}`;
}

// Ordem do campo (gol → ataque): é assim que o manager lê uma escalação.
const POSITIONS = MARKET_POSITIONS;

/** `card`: EXP sempre com valor integral (pt-BR), sem 680k / 2,5M — evita erro de leitura no card. */
function formatAuctionDisplay(
  currency: AuctionCurrency,
  amount: number,
  variant: 'default' | 'card' = 'default',
): string {
  if (currency === 'EXP') {
    if (variant === 'card') return `${formatExp(amount)} EXP`;
    if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)}M EXP`;
    if (amount >= 10_000) return `${(amount / 1000).toFixed(0)}k EXP`;
    return `${formatExp(amount)} EXP`;
  }
  const bro = amount / 100;
  return `${bro.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} BRO`;
}

export function Transfer() {
  useTrackScreen('screen_transfer');
  const [purchaseCompleteBanner, setPurchaseCompleteBanner] = useState(false);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [quantos, setQuantos] = useState(8);
  const purchaseBannerHideTimerRef = useRef<number | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<MockAuctionPlayer | null>(null);

  const dispatch = useGameDispatch();
  const playersById = useGameStore((s) => s.players);
  const managerProspectMarket = useGameStore((s) => s.managerProspectMarket);
  const oleBal = useGameStore((s) => s.finance.ole);
  const clubName = useGameStore((s) => s.club?.name ?? 'Manager');

  // NPC offers removidos — mercado é exclusivamente Genesis.

  const [genesisAuctionCards, setGenesisAuctionCards] = useState<MockAuctionPlayer[]>([]);
  const [genesisListedEntities, setGenesisListedEntities] = useState<Record<string, PlayerEntity>>({});
  const [otherManagerListings, setOtherManagerListings] = useState<OtherManagerListing[]>([]);
  // Negociação P2P — proposta de compra por listagem de outro manager.
  const marketOffers = useMarketOffers();
  const [offerModalListingId, setOfferModalListingId] = useState<string | null>(null);
  const { flags } = usePlatformConfig();
  const legacyMarketEnabled = flags.LEGACY_MARKET && flags.LEGACY_DNA;
  // Abre direto em LEGACIES (área premium) quando habilitada, pra não ficar escondida.
  const [marketTab, setMarketTab] = useState<HeroTab>(legacyMarketEnabled ? 'legacies' : 'genesis');
  const localClubId = useGameStore((s) => s.club?.id ?? null);

  // `?legacy=<id>` abre o card direto — é como o CTA do pós-jogo do Legends Cup
  // manda o manager pra lenda que ele acabou de enfrentar. `?from=` fica na URL
  // só como atribuição (de onde veio a visita), não muda comportamento.
  const [searchParams] = useSearchParams();
  const [pendingLegacyDetailId, setPendingLegacyDetailId] = useState<string | null>(
    () => searchParams.get('legacy'),
  );
  // Deep-link `?legacy=` só resolve dentro da aba Legacies — força a aba
  // enquanto o pedido estiver pendente (senão o param morre em outra aba).
  useEffect(() => {
    if (pendingLegacyDetailId && legacyMarketEnabled) setMarketTab('legacies');
  }, [pendingLegacyDetailId, legacyMarketEnabled]);
  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setGenesisAuctionCards([]);
      setGenesisListedEntities({});
      setOtherManagerListings([]);
      return;
    }
    let cancelled = false;
    void Promise.all([
      fetchGenesisMarketAuctionCards(),
      fetchListedGenesisEntitiesByCatalogId(),
      fetchOtherManagerListings(localClubId),
    ]).then(([cards, byCatalog, others]) => {
      if (cancelled) return;
      setGenesisAuctionCards(cards);
      setGenesisListedEntities(byCatalog);
      setOtherManagerListings(others);
    });
    return () => {
      cancelled = true;
    };
  }, [localClubId]);

  const managerAuctionCards = useMemo(() => {
    const out: MockAuctionPlayer[] = [];
    let nid = 9_000_001;
    // (a) Listagens do próprio utilizador (botão DELIST_MANAGER_PROSPECT no clique)
    for (const l of managerProspectMarket.ownListings) {
      const pl = playersById[l.playerId];
      if (!pl) continue;
      out.push(
        playerEntityToManagerMockAuction(pl, nid++, l.priceExp, 'manager_own', {
          managerListingId: l.listingId,
          managerPlayerId: l.playerId,
          listedAtIso: l.listedAtIso,
        }),
      );
    }
    // (b) Listagens de OUTROS managers (compra via /api/market/buy-prospect)
    for (const l of otherManagerListings) {
      out.push(
        playerEntityToManagerMockAuction(l.player, nid++, l.priceExp, 'manager_other', {
          managerListingId: l.listingId,
          managerPlayerId: l.gamePlayerId,
          listedAtIso: l.listedAtIso,
        }),
      );
    }
    return out;
  }, [managerProspectMarket.ownListings, playersById, otherManagerListings]);

  const ownedGenesisCatalogIds = useMemo(
    () =>
      new Set(
        Object.keys(playersById)
          .filter((id) => id.startsWith('genesis-'))
          .map((id) => id.slice('genesis-'.length)),
      ),
    [playersById],
  );

  const auctionPool = useMemo(() => {
    const genesisFiltered = genesisAuctionCards.filter(
      (c) => !c.genesisCatalogId || !ownedGenesisCatalogIds.has(c.genesisCatalogId),
    );
    return [...genesisFiltered, ...managerAuctionCards];
  }, [genesisAuctionCards, managerAuctionCards, ownedGenesisCatalogIds]);

  // Filters State
  /** Nome + posição + ordem. Nacionalidade e moeda saíram junto com o painel
      sanfonado: eram dois selects que ninguém abria (o painel vinha fechado) e
      a base não tem nacionalidade variada o bastante pra justificar o filtro. */
  const [filters, setFilters] = useState<{ pos: string; name: string; sort: SortKey }>({
    pos: '',
    name: '',
    sort: 'relevance',
  });
  const filtroAtivo = Boolean(filters.pos || filters.name.trim() || filters.sort !== 'relevance');
  const limparFiltros = () => setFilters({ pos: '', name: '', sort: 'relevance' });

  const nameQueryNorm = filters.name.trim().toLowerCase();

  const filteredPlayers = useMemo(
    () =>
      auctionPool.filter((p) => {
        if (filters.pos && p.pos !== filters.pos) return false;
        if (nameQueryNorm && !p.name.toLowerCase().includes(nameQueryNorm)) return false;
        return true;
      }),
    [auctionPool, filters.pos, nameQueryNorm],
  );

  /** Ordenação escolhida pelo manager. A busca por nome FILTRA, não reordena:
      antes ela forçava A–Z por baixo do pano e o botão "mais baratos" parava de
      valer assim que se digitava uma letra. Quem quer A–Z clica em A–Z. */
  const gridPlayers = useMemo(() => {
    const list = [...filteredPlayers];
    switch (filters.sort) {
      case 'name_asc':
        list.sort((a, b) => {
          const byName = a.name.localeCompare(b.name, 'pt', { sensitivity: 'base' });
          if (byName !== 0) return byName;
          if (b.ovr !== a.ovr) return b.ovr - a.ovr;
          return a.id - b.id;
        });
        break;
      case 'value_desc':
        list.sort((a, b) => b.buyNow - a.buyNow);
        break;
      case 'price_asc':
        list.sort((a, b) => a.buyNow - b.buyNow);
        break;
      case 'new':
        list.sort((a, b) => b.id - a.id);
        break;
      case 'relevance':
      default:
        list.sort((a, b) => b.ovr - a.ovr);
        break;
    }
    return list;
  }, [filteredPlayers, filters.sort]);

  /** Dentro do resultado atual, quantos anúncios compartilham o mesmo nome (para mostrar 1/3, 2/3…). */
  const homonymRankById = useMemo(() => {
    const groups = new Map<string, MockAuctionPlayer[]>();
    for (const p of gridPlayers) {
      const k = auctionNameKey(p.name);
      const g = groups.get(k);
      if (g) g.push(p);
      else groups.set(k, [p]);
    }
    const map = new Map<number, { index: number; total: number }>();
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      group.forEach((p, i) => map.set(p.id, { index: i + 1, total: group.length }));
    }
    return map;
  }, [gridPlayers]);

  // Limpa erro de compra quando manager muda de jogador ou fecha o modal
  useEffect(() => {
    setPurchaseError(null);
  }, [selectedPlayer]);

  useEffect(() => {
    return () => {
      if (purchaseBannerHideTimerRef.current) {
        clearTimeout(purchaseBannerHideTimerRef.current);
        purchaseBannerHideTimerRef.current = null;
      }
    };
  }, []);

  const showPurchaseCompleteBanner = useCallback(() => {
    setPurchaseCompleteBanner(true);
    if (purchaseBannerHideTimerRef.current) {
      clearTimeout(purchaseBannerHideTimerRef.current);
      purchaseBannerHideTimerRef.current = null;
    }
    purchaseBannerHideTimerRef.current = window.setTimeout(() => {
      setPurchaseCompleteBanner(false);
      purchaseBannerHideTimerRef.current = null;
    }, 6000);
  }, []);

  const handleAcademiaMarketAction = useCallback(async () => {
    if (!selectedPlayer?.marketKind || selectedPlayer.marketKind === 'mock') return;

    if (selectedPlayer.marketKind === 'genesis') {
      const cid = selectedPlayer.genesisCatalogId;
      if (!cid) return;
      const entity = genesisListedEntities[cid];
      if (!entity) return;

      const priceExp = Math.round(selectedPlayer.listingPriceExp ?? selectedPlayer.buyNow);
      const mintOverall = Math.round(
        selectedPlayer.mintOverall ?? entity.mintOverall ?? overallFromAttributes(entity.attrs, entity.pos),
      );

      // Verifica saldo antes de qualquer chamada
      if (oleBal < priceExp) {
        setPurchaseError(L('Saldo EXP insuficiente para esta compra.', 'Not enough EXP for this purchase.'));
        return;
      }

      setIsPurchasing(true);
      setPurchaseError(null);

      try {
        // Validação server-side: preço e unicidade confirmados pelo servidor
        const sb = getSupabase();
        const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
        const base = olefootApiBase();
        const serverUrl = base && base !== 'http://localhost:4000' ? base : null;

        if (serverUrl && token) {
          let serverRes: { ok: boolean; price_exp?: number; mint_overall?: number; error?: string } | null = null;
          try {
            const r = await fetch(`${serverUrl}/api/market/buy`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ genesis_catalog_id: cid }),
            });
            serverRes = await r.json() as typeof serverRes;
          } catch {
            setPurchaseError(L('Falha de rede. Verifique sua conexão e tente novamente.', 'Network error. Check your connection and try again.'));
            setIsPurchasing(false);
            return;
          }
          if (!serverRes?.ok) {
            // SELF-HEAL pra "Jogador já adquirido": o servidor confirma que
            // a compra já foi registada (market_purchases unique violation),
            // mas o jogador pode ter sumido do plantel local (filtro genesis
            // antigo, cache stale, persistManagerSquad que falhou). Em vez
            // de bloquear o usuário, traz o jogador de volta SEM cobrar
            // EXP de novo.
            const isAlreadyPurchased =
              (serverRes as unknown as { already_purchased?: boolean })?.already_purchased === true ||
              serverRes?.error === 'Jogador já adquirido.';
            if (isAlreadyPurchased) {
              const pid = entity.id; // genesis-${cid}
              const fresh = getGameState();
              if (!fresh.players[pid]) {
                dispatch({
                  type: 'MERGE_PLAYERS',
                  players: { [pid]: { ...entity, listedOnMarket: false } },
                });
                console.log('[market/buy] self-heal: jogador recuperado do servidor:', entity.name);
                showPurchaseCompleteBanner();
                setSelectedPlayer(null);
                setIsPurchasing(false);
                return;
              }
              setPurchaseError(L('Este jogador já está no seu elenco.', 'This player is already in your squad.'));
              setIsPurchasing(false);
              return;
            }

            const msg = serverRes?.error === 'Jogador não está à venda.'
              ? L('Este jogador já não está disponível.', 'This player is no longer available.')
              : serverRes?.error === 'Unauthorized'
              ? L('Sessão expirada. Faz login novamente.', 'Session expired. Please log in again.')
              : (serverRes?.error ?? L('Não foi possível concluir a compra. Tenta novamente.', "Couldn't complete the purchase. Try again."));
            setPurchaseError(msg);
            setIsPurchasing(false);
            return;
          }
        }
        // Se não há servidor configurado (dev local sem token), prossegue com validação client-side

        dispatch({
          type: 'BUY_GENESIS_MARKET_PLAYER',
          player: entity,
          priceExp,
          genesisCatalogId: cid,
          mintOverall,
        });

        // Registra atividade pública no feed do mercado
        void (async () => {
          const sbInner = getSupabase();
          const userId = sbInner ? (await sbInner.auth.getSession()).data.session?.user.id : undefined;
          void recordMarketActivity({
            type: 'purchase',
            managerId: userId ?? null,
            managerName: clubName,
            clubName,
            playerName: entity.name,
            playerOvr: mintOverall,
            playerPos: entity.pos,
            priceExp,
          });
        })();

        trackGrowthCommerce('transfer_player', 0, { grossBroCents: priceExp, label: entity.name });
        showPurchaseCompleteBanner();
        setSelectedPlayer(null);
      } finally {
        setIsPurchasing(false);
      }
      return;
    }

    if (selectedPlayer.marketKind === 'manager_own' && selectedPlayer.managerListingId) {
      dispatch({ type: 'DELIST_MANAGER_PROSPECT', listingId: selectedPlayer.managerListingId });
      setSelectedPlayer(null);
      return;
    }

    if (selectedPlayer.marketKind === 'manager_other' && selectedPlayer.managerListingId) {
      // Compra de Academia OLE de outro manager — exige server endpoint
      // pra fazer a transferência cross-user atomicamente (player_snapshot
      // vai pro plantel do comprador, credita EXP no vendedor via wallet_credits).
      const listingId = selectedPlayer.managerListingId;
      const listing = otherManagerListings.find((l) => l.listingId === listingId);
      if (!listing) {
        setPurchaseError(L('Listagem não encontrada — recarregue a página.', 'Listing not found — reload the page.'));
        return;
      }
      if (oleBal < listing.priceExp) {
        setPurchaseError(L('Saldo EXP insuficiente para esta compra.', 'Not enough EXP for this purchase.'));
        return;
      }
      setIsPurchasing(true);
      setPurchaseError(null);
      try {
        const sb = getSupabase();
        const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
        const base = olefootApiBase();
        const serverUrl = base && base !== 'http://localhost:4000' ? base : null;
        if (!serverUrl || !token) {
          setPurchaseError(L('Compra de Academia exige sessão autenticada — faça login.', 'Academy purchases require you to be logged in — please log in.'));
          return;
        }
        let serverRes: {
          ok: boolean;
          player_snapshot?: PlayerEntity;
          price_exp?: number;
          already_owned?: boolean;
          error?: string;
        } | null = null;
        try {
          const r = await fetch(`${serverUrl}/api/market/buy-prospect`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ listing_id: listingId }),
          });
          serverRes = (await r.json()) as typeof serverRes;
        } catch {
          setPurchaseError(L('Falha de rede. Verifique sua conexão e tente novamente.', 'Network error. Check your connection and try again.'));
          return;
        }
        if (!serverRes?.ok) {
          setPurchaseError(serverRes?.error ?? L('Não foi possível concluir a compra. Tenta novamente.', "Couldn't complete the purchase. Try again."));
          return;
        }

        // Self-heal: se already_owned no remoto, ainda dispatcha localmente
        // (não cobra de novo — já tem) para garantir presença no plantel.
        const snap = (serverRes.player_snapshot ?? listing.player) as PlayerEntity;
        const priceCharged = serverRes.already_owned ? 0 : Number(serverRes.price_exp ?? listing.priceExp);
        dispatch({
          type: 'BUY_MANAGER_PROSPECT',
          player: snap,
          priceExp: priceCharged,
          listingId,
        });

        // Atualiza o pool local removendo a listagem comprada
        setOtherManagerListings((prev) => prev.filter((l) => l.listingId !== listingId));

        void (async () => {
          const userId = sb ? (await sb.auth.getSession()).data.session?.user.id : undefined;
          void recordMarketActivity({
            type: 'purchase',
            managerId: userId ?? null,
            managerName: clubName,
            clubName,
            playerName: snap.name,
            playerOvr: overallFromAttributes(snap.attrs, snap.pos),
            playerPos: snap.pos,
            priceExp: priceCharged,
          });
        })();

        trackGrowthCommerce('transfer_player', 0, { grossBroCents: priceCharged, label: snap.name });
        showPurchaseCompleteBanner();
        setSelectedPlayer(null);
      } finally {
        setIsPurchasing(false);
      }
      return;
    }
  }, [selectedPlayer, genesisListedEntities, otherManagerListings, oleBal, dispatch, showPurchaseCompleteBanner, clubName]);

  const tabsList: { id: HeroTab; label: string }[] = [
    ...(legacyMarketEnabled ? [{ id: 'legacies' as const, label: L('Lendas', 'Legends') }] : []),
    { id: 'genesis', label: L('Jogadores', 'Players') },
  ];
  const meus = managerAuctionCards.filter((c) => c.marketKind === 'manager_own');
  const vitrine = gridPlayers.filter((c) => c.marketKind !== 'manager_own');

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-3.5 px-3.5 pb-8">
      <TopoPagina
        titulo={L('Comprar', 'Buy')}
        arte="contrato"
        foco="50% 50%"
        voltar="/mercado"
        className="min-h-[170px] sm:min-h-[220px]"
        aside={<span className="bg-ouro-27 px-3 py-2 font-impact text-[20px] leading-none text-asfalto-27 tabular-nums">{formatExp(oleBal)} EXP</span>}
      />
      <MarketOffersPanel />

      {tabsList.length > 1 ? (
        <div className="grid grid-cols-2 gap-2">
          {tabsList.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMarketTab(t.id)}
              aria-pressed={marketTab === t.id}
              className={cn(
                'min-h-[52px] font-impact text-[22px] uppercase leading-none transition-colors',
                marketTab === t.id ? 'bg-papel text-asfalto-27' : 'border-2 border-linha text-suave hover:border-papel hover:text-papel',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      ) : null}

            <div className="flex min-w-0 items-center gap-2">
              <label className="sr-only" htmlFor="mercado-busca">
                {L('Buscar jogador pelo nome', 'Search player by name')}
              </label>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-rua" aria-hidden />
                <input
                  id="mercado-busca"
                  type="search"
                  inputMode="search"
                  placeholder={L('Quem você procura?', 'Who are you looking for?')}
                  value={filters.name}
                  onChange={(e) => setFilters({ ...filters, name: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setFilters({ ...filters, name: '' });
                  }}
                  autoComplete="off"
                  className={cn(CAMPO_RUA, 'h-[52px] py-0 pl-10 pr-10 text-[16px]')}
                />
                {filters.name.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => setFilters({ ...filters, name: '' })}
                    aria-label={L('Limpar busca', 'Clear search')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 text-mudo hover:text-papel"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {filtroAtivo && (
                <button
                  type="button"
                  onClick={limparFiltros}
                  className="h-[52px] shrink-0 whitespace-nowrap border-2 border-linha px-4 font-impact text-[18px] uppercase leading-none text-suave transition-colors hover:border-papel hover:text-papel"
                >
                  {L('Limpar', 'Clear')}
                </button>
              )}
            </div>

            <Dobra titulo={L('Filtrar', 'Filter')}>
            {/* Posição — rolagem horizontal no celular, tudo à vista no desktop. */}
            <div className="min-w-0">
              <p className="mb-2 font-impact text-[18px] uppercase text-suave">{L('Posição', 'Position')}</p>
              <div className="hide-scrollbar -mx-1 flex max-w-none gap-1.5 overflow-x-auto px-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
                {['', ...POSITIONS].map((p) => (
                  <button
                    key={p || 'todas'}
                    type="button"
                    onClick={() => setFilters({ ...filters, pos: p })}
                    aria-pressed={filters.pos === p}
                    className={cn(
                      'h-12 shrink-0 whitespace-nowrap px-4 font-impact text-[17px] uppercase leading-none transition-colors',
                      filters.pos === p
                        ? 'bg-papel text-asfalto-27'
                        : 'border-2 border-linha text-suave hover:border-papel hover:text-papel',
                    )}
                  >
                    {p ? rotuloPosicao(p) : L('Todas', 'All')}
                  </button>
                ))}
              </div>
            </div>

            {/* Ordenar — mesmo vocabulário nas duas abas. */}
            <div className="min-w-0">
              <p className="mb-2 font-impact text-[18px] uppercase text-suave">{L('Ordenar', 'Sort')}</p>
              <div className="hide-scrollbar -mx-1 flex max-w-none gap-1.5 overflow-x-auto px-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
                {MARKET_SORTS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setFilters({ ...filters, sort: s.id })}
                    aria-pressed={filters.sort === s.id}
                    className={cn(
                      'h-12 shrink-0 whitespace-nowrap px-4 font-impact text-[17px] uppercase leading-none transition-colors',
                      filters.sort === s.id
                        ? 'bg-papel text-asfalto-27'
                        : 'border-2 border-linha text-suave hover:border-papel hover:text-papel',
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            </Dobra>

      {legacyMarketEnabled && marketTab === 'legacies' ? (
        <TransferLegaciesTab
          openDetailId={pendingLegacyDetailId}
          onDetailConsumed={() => setPendingLegacyDetailId(null)}
          busca={filters.name}
          pos={filters.pos}
          sort={filters.sort}
        />
      ) : null}
      <div className={marketTab !== 'legacies' ? 'contents' : 'hidden'}>
      <AnimatePresence>
        {purchaseCompleteBanner && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -8, rotate: 0 }}
            animate={{ opacity: 1, y: 0, rotate: -1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="flex items-center justify-between gap-3 bg-cal px-4 py-3 text-asfalto-27 shadow-[5px_5px_0_rgba(0,0,0,0.55)] sm:px-5"
          >
            {/* Recibo de papel colado torto: a compra fechou. */}
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center bg-asfalto-27 text-rua">
                <CheckCircle2 className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-voz text-[26px] leading-none">{L('Fechou negócio.', 'Deal closed.')}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (purchaseBannerHideTimerRef.current) {
                  clearTimeout(purchaseBannerHideTimerRef.current);
                  purchaseBannerHideTimerRef.current = null;
                }
                setPurchaseCompleteBanner(false);
              }}
              className="grid h-9 w-9 shrink-0 place-items-center border-2 border-asfalto-27 transition-colors hover:bg-asfalto-27 hover:text-cal"
              aria-label={L('Fechar aviso de compra', 'Close purchase notice')}
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {meus.length > 0 ? (
        <Dobra titulo={L('Meus anúncios', 'My listings')} valor={meus.length}>
          <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {meus.map((p) => (
              <div key={p.managerListingId ?? p.id} className="min-w-0" onClick={() => setSelectedPlayer(p)}><PlayerCard player={p} /></div>
            ))}
          </div>
        </Dobra>
      ) : null}

      {vitrine.length === 0 ? (
        <div className="flex flex-col gap-3 py-4">
          <p className="font-voz text-[32px] leading-none text-papel">{filtroAtivo ? L('Ninguém com esse filtro.', 'No one with that filter.') : L('Ninguém à venda agora.', 'No one for sale now.')}</p>
          {filtroAtivo
            ? <BotaoRua variante="contorno" onClick={limparFiltros}>{L('Limpar', 'Clear')}</BotaoRua>
            : <BotaoRua to="/clube/valores">{L('Vender jogador', 'Sell a player')}</BotaoRua>}
        </div>
      ) : (
        <>
          <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {vitrine.slice(0, quantos).map((player) => (
              <div key={player.managerListingId ?? player.id} className="min-w-0" onClick={() => setSelectedPlayer(player)}>
                <PlayerCard player={player} listHomonym={homonymRankById.get(player.id)} />
              </div>
            ))}
          </div>
          {vitrine.length > quantos ? <BotaoRua variante="contorno" onClick={() => setQuantos((q) => q + 8)} className="w-full">{L('Ver mais', 'See more')}</BotaoRua> : null}
        </>
      )}

      {/* Ficha da carta — overlay com scroll; painel limitado à viewport menos safe areas e barra inferior */}
      <AnimatePresence>
        {selectedPlayer && (() => {
          const dSel = degrauDe(selectedPlayer.ovr);
          return (
          <div className="fixed inset-0 z-50 flex min-h-0 flex-col overflow-y-auto overscroll-y-contain bg-asfalto-27/95 px-2 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(1.25rem,calc(env(safe-area-inset-bottom,0px)+5.5rem))] sm:items-center sm:justify-center sm:px-4 sm:pb-[max(1.5rem,calc(env(safe-area-inset-bottom,0px)+2rem))] sm:pt-[max(1rem,env(safe-area-inset-top,0px))] md:px-6">
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 20 }}
              className={cn(
                'my-2 flex w-full min-h-0 max-w-[min(100%,64rem)] flex-col overflow-hidden bg-asfalto-27 p-0 sm:my-4',
                // Não usar h=100dvh no painel: soma com padding do overlay cortava o fundo; max-h deixa o scroll interior funcionar.
                'max-h-[min(920px,calc(100dvh-7.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)))] sm:max-h-[min(920px,calc(100dvh-4.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)))]',
                dSel === 'respeito' || dSel === 'lenda' ? 'border-[3px] border-ouro-27' : 'border-2 border-linha',
              )}
            >
              <div className="z-[60] flex shrink-0 items-center justify-between gap-3 border-b-2 border-linha px-4 py-3">
                <h2 className="min-w-0 truncate font-voz text-[34px] leading-none text-papel">{selectedPlayer.name}</h2>
                <button
                  type="button"
                  onClick={() => setSelectedPlayer(null)}
                  className={FECHAR_RUA}
                  aria-label={L('Fechar', 'Close')}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Corpo com scroll até ao fim (leilão, histórico, bio) */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain scroll-pb-4 [-webkit-overflow-scrolling:touch]">
                <div className="flex flex-col pb-[max(2.5rem,env(safe-area-inset-bottom,0px))] md:flex-row md:pb-10">
                  {/* Esquerda: a carta, colada no muro */}
                  <div className="rua-grao flex w-full shrink-0 items-start justify-center border-b-2 border-linha bg-concreto px-6 py-5 md:w-2/5 md:py-8 md:border-b-0 md:border-r-2 md:px-8">
                    <div className="w-full max-w-[190px] -rotate-[1.5deg] md:max-w-[280px]">
                      <PlayerCard player={selectedPlayer} isModal />
                    </div>
                  </div>

                  {/* Direita: ficha + compra */}
                  <div className="min-w-0 flex-1 p-4 sm:p-6 md:px-8 md:pb-8 md:pt-6">
                    <div className="flex flex-col gap-7">
                    {/* ── Balcão de compra ── */}
                    <div className="rua-grao relative overflow-hidden border-2 border-linha bg-concreto p-4 sm:p-6">
                          <p className="mb-4 font-impact text-[clamp(34px,10vw,52px)] leading-none text-papel tabular-nums [overflow-wrap:anywhere]">
                            {formatAuctionDisplay(selectedPlayer.auctionCurrency, selectedPlayer.buyNow, 'card')}
                          </p>
                          {selectedPlayer.marketKind === 'manager_other' &&
                          selectedPlayer.managerListingId ? (
                            <div className="space-y-3">
                              {(() => {
                                const pending = marketOffers.pendingForListing(selectedPlayer.managerListingId!);
                                return pending ? (
                                  <p className="border-l-[3px] border-rua pl-3 text-[14px] text-papel">
                                    {pending.status === 'countered' && pending.counterExp != null
                                      ? L(
                                          `Contraproposta do vendedor: ${formatExp(pending.counterExp)}.`,
                                          `Seller's counteroffer: ${formatExp(pending.counterExp)}.`,
                                        )
                                      : L(
                                          `Proposta enviada: ${formatExp(pending.offerExp)} (pendente).`,
                                          `Offer sent: ${formatExp(pending.offerExp)} (pending).`,
                                        )}
                                  </p>
                                ) : null;
                              })()}
                              {purchaseError && (
                                <p className="text-[14px] font-medium text-baixa">{purchaseError}</p>
                              )}
                              <button
                                type="button"
                                onClick={handleAcademiaMarketAction}
                                disabled={isPurchasing || oleBal < selectedPlayer.buyNow}
                                className={ACAO_RUA}
                              >
                                {isPurchasing
                                  ? L('Processando…', 'Processing…')
                                  : <>{L('Comprar', 'Buy')} <span aria-hidden>→</span></>}
                              </button>
                              <button
                                type="button"
                                onClick={() => setOfferModalListingId(selectedPlayer.managerListingId!)}
                                className={cn(ACAO_CONTORNO, 'mt-2')}
                              >
                                {marketOffers.pendingForListing(selectedPlayer.managerListingId)
                                  ? L('Atualizar proposta', 'Update offer')
                                  : L('Fazer proposta', 'Make offer')}
                              </button>
                            </div>
                          ) : selectedPlayer.marketKind === 'manager_own' ||
                          selectedPlayer.marketKind === 'genesis' ? (
                            <div className="space-y-3">
                              {selectedPlayer.marketKind === 'manager_own' ? (
                                <p className="text-[16px] text-papel">{L('Seu anúncio', 'Your listing')}</p>
                              ) : (
                                <>
                                  {oleBal < selectedPlayer.buyNow ? (
                                    <p className="text-[16px] font-semibold text-baixa">{L('Falta EXP.', 'Not enough EXP.')}</p>
                                  ) : null}
                                  {selectedPlayer.marketKind === 'genesis' && selectedPlayer.genesisCatalogId ? (
                                    <p className="font-prova text-[14px] uppercase tracking-normal text-mudo">
                                      {genesisListedEntities[selectedPlayer.genesisCatalogId] == null
                                        ? L('Carregando…', 'Loading…')
                                        : genesisListedEntities[selectedPlayer.genesisCatalogId]!.contractIsLifetime
                                          ? L('Contrato vitalício', 'Lifetime contract')
                                          : L(
                                              `Contrato: ${
                                                genesisListedEntities[selectedPlayer.genesisCatalogId]!
                                                  .contractMatchesIncluded ?? 70
                                              } jogos`,
                                              `Contract: ${
                                                genesisListedEntities[selectedPlayer.genesisCatalogId]!
                                                  .contractMatchesIncluded ?? 70
                                              } matches`,
                                            )}
                                    </p>
                                  ) : null}
                                </>
                              )}
                              {purchaseError && (
                                <p className="text-[14px] font-medium text-baixa">{purchaseError}</p>
                              )}
                              <button
                                type="button"
                                onClick={handleAcademiaMarketAction}
                                disabled={
                                  isPurchasing ||
                                  (selectedPlayer.marketKind === 'genesis' &&
                                    (oleBal < selectedPlayer.buyNow ||
                                      (!!selectedPlayer.genesisCatalogId &&
                                        genesisListedEntities[selectedPlayer.genesisCatalogId] == null)))
                                }
                                className={selectedPlayer.marketKind === 'manager_own' ? ACAO_CONTORNO : ACAO_RUA}
                              >
                                {isPurchasing
                                  ? L('Processando…', 'Processing…')
                                  : selectedPlayer.marketKind === 'manager_own'
                                  ? L('Retirar', 'Remove')
                                  : <>{L('Comprar', 'Buy')} <span aria-hidden>→</span></>}
                              </button>
                            </div>
                          ) : null}
                    </div>
                    {/* Atributos */}
                    <div className="flex flex-col gap-3">
                      <div className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
                        <StatBar label="PAC" value={selectedPlayer.pac} />
                        <StatBar label="DRI" value={selectedPlayer.dri} />
                        <StatBar label="SHO" value={selectedPlayer.sho} />
                        <StatBar label="DEF" value={selectedPlayer.def} />
                        <StatBar label="PAS" value={selectedPlayer.pas} />
                        <StatBar label="PHY" value={selectedPlayer.phy} />
                      </div>
                    </div>

                    {selectedPlayer.memorableTrophyIds?.length ? <TransferMemorablesInfoBox ids={selectedPlayer.memorableTrophyIds} /> : null}
                    <Dobra titulo={L('História', 'Story')}>
                      <p className="text-[16px] text-papel">{playerIdentityLine(selectedPlayer)}</p>
                      {(selectedPlayer.bio ?? '').trim() ? <p className="whitespace-pre-wrap text-[16px] leading-snug text-suave">{selectedPlayer.bio}</p> : null}
                    {/* Histórico */}
                    <div className="flex flex-col gap-2">
                      <div className="border-2 border-linha">
                        {selectedPlayer.history.map((h: any, idx: number) => (
                          <div
                            key={idx}
                            className="flex flex-col gap-1 border-b-2 border-linha px-3 py-2.5 last:border-0 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                              <span className="font-spray text-[20px] font-black leading-none text-mudo">{h.year}</span>
                              <span className="font-impact text-[17px] uppercase leading-none text-papel">{h.club}</span>
                            </div>
                            <div className="flex shrink-0 gap-4 font-prova text-[14px] uppercase tracking-normal text-mudo">
                              <span>{h.apps} {L('Jogos', 'Apps')}</span>
                              <span className="text-papel">{h.goals} {L('Gols', 'Goals')}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    </Dobra>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
          );
        })()}
      </AnimatePresence>

      {/* Modal de PROPOSTA (negociação P2P) por listagem de outro manager */}
      {(() => {
        if (!offerModalListingId) return null;
        const listing = otherManagerListings.find((l) => l.listingId === offerModalListingId);
        if (!listing) return null;
        return (
          <MakeOfferModal
            open
            onClose={() => setOfferModalListingId(null)}
            playerName={listing.player.name}
            playerOverall={overallFromAttributes(listing.player.attrs, listing.player.pos)}
            listPriceExp={listing.priceExp}
            balanceExp={oleBal}
            existingOffer={marketOffers.pendingForListing(offerModalListingId)}
            onSubmit={(offerExp) => marketOffers.propose(offerModalListingId, offerExp)}
          />
        );
      })()}
      </div>
    </div>
  );
}

/** Títulos memoráveis da carta. */
function TransferMemorablesInfoBox({ ids }: { ids?: MemorableTrophyId[] }) {
  const labels = memorableLabels(ids);
  return (
    <div className="border-[3px] border-ouro-27 bg-asfalto-27 p-4 md:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 bg-ouro-27 px-2.5 py-1 font-impact text-[16px] uppercase leading-none text-asfalto-27">
          <Trophy className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden />
          {L('Títulos', 'Titles')}
        </span>
      </div>
      <ul className="space-y-2">
        {labels.map((label) => (
          <li key={label} className="flex min-w-0 items-center gap-3 border-2 border-linha px-3 py-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ouro-27 text-asfalto-27">
              <Trophy className="h-4 w-4" strokeWidth={2.2} aria-hidden />
            </span>
            <span className="min-w-0 flex-1 break-words font-impact text-[17px] uppercase leading-tight text-papel [overflow-wrap:anywhere]">
              {label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StatBar({ label, value }: { label: string; value: number }) {
  // Barra em 10 segmentos de rua (DS 2027) — mesma régua em Genesis e Legacy.
  return <AtributoRua label={label} value={value} />;
}

/**
 * A ESCADA DA CARTA — fonte única (DS 2027 · docs/DS-2027.md §1).
 *
 * O OVR decide o degrau e o degrau decide a pele inteira da carta:
 *   <70 CHÃO (cal tracejado, OVR vazado) · 70–79 CORRE (rua chapada)
 *   80–89 RESPEITO (asfalto + fio de ouro) · 90+ LENDA (ouro chapado).
 * Antes eram duas escalas (style/category) discordando sobre a mesma carta;
 * agora é uma régua só, a mesma da Home (`DropLenda`).
 */
export function PlayerCard({
  player,
  isModal = false,
  listHomonym,
}: {
  player: MockAuctionPlayer;
  isModal?: boolean;
  /** Só na grelha: quando há mais de um anúncio com o mesmo nome no resultado atual. */
  listHomonym?: { index: number; total: number };
}) {
  const d = degrauDe(player.ovr);
  const showHomonymStrip = !isModal && listHomonym && listHomonym.total > 1;
  const preco = formatAuctionDisplay(player.auctionCurrency, player.buyNow, 'card');
  return (
    <div
      className={cn(
        'group relative flex h-full min-w-0 cursor-pointer flex-col gap-2.5 p-2.5 sm:p-3',
        DEGRAU_CLASSES[d],
        !isModal && 'shadow-[5px_6px_0_rgba(0,0,0,0.55)]',
        isModal && 'shadow-[8px_10px_0_rgba(0,0,0,0.6)]',
        !isModal && 'w-full',
      )}
    >
      {/* ── Topo: OVR + posição | escudo + bandeira ── */}
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex flex-col">
          <span
            className={cn('font-impact leading-[0.85] tabular-nums', ovrClasses(d))}
            style={{ fontSize: isModal ? '64px' : 'clamp(40px, 11vw, 54px)' }}
          >
            {player.ovr}
          </span>
          <span className={cn('mt-1 font-impact text-[14px] uppercase leading-none', d === 'respeito' && 'text-ouro-27')}>
            {rotuloPosicao(player.pos)}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <MarcaRua tipo="escudo" className={cn('h-7', d === 'respeito' ? 'bg-ouro-27' : 'bg-asfalto-27')} />
          <span
            className="text-lg leading-none"
            title={player.nat?.trim() && player.nat !== '—' ? player.nat : undefined}
          >
            {natFlagDisplay(player.nat) || '—'}
          </span>
        </div>
      </div>

      {/* ── Janela da foto ── */}
      <div className={cn('relative aspect-square w-full overflow-hidden', fotoFundo(d))}>
        <img
          src={player.portraitSrc?.trim() || `https://picsum.photos/seed/transfer-${player.id}/300/400`}
          alt={player.name}
          className={cn(
            'absolute inset-0 h-full w-full object-cover object-top transition-[filter] duration-500',
            'grayscale group-hover:grayscale-0',
          )}
          referrerPolicy="no-referrer"
          style={{ maxWidth: 'none' }}
        />
      </div>

      {/* ── Nome na VOZ ── */}
      <div className="min-w-0">
        <div
          className={cn(
            'min-w-0 font-voz leading-[0.95]',
            isModal ? 'break-words text-[32px] [overflow-wrap:anywhere]' : 'truncate text-[24px] sm:text-[26px]',
          )}
        >
          {player.name}
        </div>
        {showHomonymStrip && listHomonym ? (
          <p
            className="mt-1 line-clamp-2 font-prova text-[14px] leading-tight [overflow-wrap:anywhere]"
            title={`${L('Anúncio', 'Listing')} #${player.id} · ${playerIdentityLine(player)}`}
          >
            {listHomonym.index}/{listHomonym.total} · {playerIdentityLine(player)}
          </p>
        ) : null}
      </div>

      {/* ── Preço + ação ── */}
      {!isModal && (
        <div className="mt-auto flex min-w-0 flex-col gap-2">
          <span
            className={cn('min-w-0 truncate font-spray font-black leading-none tabular-nums', d === 'respeito' && 'text-ouro-27')}
            style={{ fontSize: 'clamp(20px, 5.6vw, 28px)' }}
            title={preco}
          >
            {preco}
          </span>
          <button type="button" className={ctaCartaClasses(d)}>
            {player.marketKind === 'manager_own' ? L('Ver', 'View') : L('Comprar', 'Buy')}
          </button>
        </div>
      )}
    </div>
  );
}
