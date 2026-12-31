import { useState, useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Shield,
  LayoutGrid,
  Check,
  AlertCircle,
  Sparkles,
  Heart,
  Info,
  Scale,
  Orbit,
  Flame,
  Zap,
  StretchHorizontal,
  ArrowUpRight,
  Target,
  Crosshair,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { jogadorCriadoDe } from '@/criarJogador/jogador';
import { caminhoAtePico, lendaPorId, nomeDaLenda } from '@/criarJogador/lendas';
import { cn } from '@/lib/utils';
import { DEGRAU_CLASSES, LinhaPorta, SecaoRua, TopoPagina } from '@/components/ui';
import { ModalTopoRua, OvrSelo, VazioRua, anelDegrau, degrauDe, ovrNumeroClasses } from '@/components/clube/escada';
import { playerPortraitSrc, playerDisplayName } from '@/lib/playerPortrait';
import { useGameDispatch, useGameStore } from '@/game/store';
import { overallFromAttributes, playerToCardView, samePersonKey } from '@/entities/player';
import { FORMATION_SCHEME_LIST, pitchUiSlots } from '@/match-engine/formations/catalog';
import {
  PRESET_LABEL_PT,
  PRESET_DESCRIPTION_PT,
  type PlayingStylePresetId,
} from '@/tactics/playingStyle';

const PRESET_IDS: readonly PlayingStylePresetId[] = [
  'balanced',
  'POSSE_CONTROLADA',
  'PRESSAO_ALTA',
  'TRANSICAO_RAPIDA',
  'BLOCO_BAIXO',
  'JOGO_PELAS_LATERAIS',
  'JOGO_DIRETO',
  'CRIATIVO_LIVRE',
];

const PRESET_ICONS: Record<PlayingStylePresetId, LucideIcon> = {
  balanced: Scale,
  POSSE_CONTROLADA: Orbit,
  PRESSAO_ALTA: Flame,
  TRANSICAO_RAPIDA: Zap,
  BLOCO_BAIXO: Shield,
  JOGO_PELAS_LATERAIS: StretchHorizontal,
  JOGO_DIRETO: ArrowUpRight,
  CRIATIVO_LIVRE: Sparkles,
};
import { suggestBestLineup } from '@/team/suggestBestLineup';
import { GachaCreatePlayerModal } from '@/components/GachaCreatePlayerModal';
import { AcademyCardDeliveryModal } from '@/components/AcademyCardDeliveryModal';
import { TeamPlayerSeasonSheet } from '@/team/TeamPlayerSeasonSheet';
import { useTrackScreen, trackMissionEvent } from '@/progression/trackEvent';
import { PlayerConsequencesBadge } from '@/components/olefoot-python-mode/PlayerConsequencesBadge';
import { PlayerStatusBadge } from '@/components/player/PlayerStatusBadge';
import { calcMarketMakerOffer, marketMakerDiscountLabel } from '@/market/marketMaker';
import {
  countActiveAcademyProspects,
  MAX_ACTIVE_ACADEMY_PROSPECTS,
} from '@/entities/managerProspect';
import { formatExp } from '@/systems/economy';
import { recordMarketActivity } from '@/supabase/marketActivities';
import { getSupabase } from '@/supabase/client';
import { L } from '@/i18n/L';
import { rotuloPosicao } from '@/transfer/marketFilters';

type CardPlayer = ReturnType<typeof playerToCardView> & { id: string };

export function Team() {
  useTrackScreen('screen_team');
  const navigate = useNavigate();
  const dispatch = useGameDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const playersById = useGameStore((s) => s.players);
  const jogadorCriado = useMemo(() => jogadorCriadoDe(playersById), [playersById]);
  const playerHealth = useGameStore((s) => s.playerHealth);
  const lineupSaved = useGameStore((s) => s.lineup);
  const formationScheme = useGameStore((s) => s.manager.formationScheme);
  const tacticalStyle = useGameStore((s) => s.manager.tacticalStyle);
  const club = useGameStore((s) => s.club);
  const currentPresetId: PlayingStylePresetId = tacticalStyle?.presetId ?? 'balanced';
  const favoriteRealTeam = useGameStore((s) => s.userSettings.favoriteRealTeam);
  const inbox = useGameStore((s) => s.inbox);

  // ?academyDelivery=<requestId> abre o modal de entrega da carta da Academia.
  // Vem do deepLink da inbox notification ACADEMY_CARD_DELIVERED.
  const deliveryRequestId = searchParams.get('academyDelivery');
  const deliveryItem = useMemo(() => {
    if (!deliveryRequestId) return null;
    const expectedId = `academy-delivery-${deliveryRequestId}`;
    return inbox.find((i) => i.id === expectedId && i.academy) ?? null;
  }, [deliveryRequestId, inbox]);
  const closeDeliveryModal = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('academyDelivery');
    setSearchParams(next, { replace: true });
  };

  const maxOvr = useMemo(() => {
    const vals = Object.values(playersById);
    if (!vals.length) return 88;
    return Math.max(...vals.map((p) => overallFromAttributes(p.attrs, p.pos)));
  }, [playersById]);

  const rosterCards: CardPlayer[] = useMemo(
    () => Object.values(playersById).map((p) => ({ ...playerToCardView(p, maxOvr), id: p.id })),
    [playersById, maxOvr],
  );

  /** Posições dos círculos no mini-campo seguem nx/nz da formação ativa. */
  const pitchSlots = useMemo(() => pitchUiSlots(formationScheme), [formationScheme]);

  const [lineup, setLineup] = useState<Record<string, CardPlayer>>({});
  /** Evita que re-sync com o store (players/maxOvr) apague edições locais (ex.: tirar 1 titular). */
  const [lineupDirty, setLineupDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [formationModalOpen, setFormationModalOpen] = useState(false);
  const [pendingFormation, setPendingFormation] = useState(formationScheme);
  const [pendingPreset, setPendingPreset] = useState<PlayingStylePresetId>(currentPresetId);
  const [presetInfoId, setPresetInfoId] = useState<PlayingStylePresetId | null>(null);
  /** `?criar=1` (vem da Academia) já abre a criação. */
  const [createProspectOpen, setCreateProspectOpen] = useState(
    () => searchParams.get('criar') === '1' && countActiveAcademyProspects(playersById) < MAX_ACTIVE_ACADEMY_PROSPECTS,
  );
  /** Feedback visível no painel (substitui alert nativo). */
  const [saveBanner, setSaveBanner] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [announcePlayer, setAnnouncePlayer] = useState<CardPlayer | null>(null);
  /** Ficha temporada / evolução (clique no token ou no cartão). */
  const [sheetPlayerId, setSheetPlayerId] = useState<string | null>(null);
  /** Sprint B-3: menu de ações ao clicar num token do campo (Substituir/Skill/Anunciar). */
  const [pitchMenu, setPitchMenu] = useState<{ slotId: string; player: CardPlayer } | null>(null);
  /** O mesmo menu pra quem está no banco (Escalar / Ficha / Vender). */
  const [bancoMenu, setBancoMenu] = useState<CardPlayer | null>(null);
  const campoRef = useRef<HTMLDivElement>(null);

  // ?player=<id> abre a ficha do jogador (deep-link das notificações de contrato).
  useEffect(() => {
    const pid = searchParams.get('player');
    if (!pid || !playersById[pid]) return;
    setSheetPlayerId(pid);
    const next = new URLSearchParams(searchParams);
    next.delete('player');
    setSearchParams(next, { replace: true });
  }, [searchParams, playersById, setSearchParams]);

  useEffect(() => {
    // GUARDA (fix mobile "slots vazios após salvar"): se o ELENCO ainda não
    // hidratou (playersById vazio — comum em celular no cold load, quando a tela
    // renderiza antes do Supabase/localStorage popular os players), NÃO zera a
    // escalação. Sem isso, cada `playersById[pid]` vira undefined e todos os
    // slots são descartados → campo vazio mesmo com lineup salvo. O effect
    // re-roda sozinho quando `players` carrega (é dependência).
    if (Object.keys(playersById).length === 0) return;
    if (lineupDirty) {
      setLineup((prev) => {
        const next: Record<string, CardPlayer> = {};
        for (const [slot, card] of Object.entries(prev) as [string, CardPlayer][]) {
          const pl = playersById[card.id];
          if (pl && !pl.listedOnMarket) next[slot] = { ...playerToCardView(pl, maxOvr), id: pl.id };
        }
        return next;
      });
      return;
    }
    const next: Record<string, CardPlayer> = {};
    for (const [slot, pid] of Object.entries(lineupSaved)) {
      const pl = playersById[pid];
      if (pl && !pl.listedOnMarket) next[slot] = { ...playerToCardView(pl, maxOvr), id: pl.id };
    }
    setLineup(next);
  }, [lineupSaved, playersById, maxOvr, lineupDirty]);

  const lineupPlayerIds = Object.values(lineup)
    .filter((p): p is CardPlayer => Boolean(p))
    .map((p) => p.id);

  /** Soma dos OVR dos titulares (força combinada do XI) + média para leitura rápida. */
  const startersStrength = useMemo(() => {
    const starters = pitchSlots
      .map((s) => lineup[s.id])
      .filter((p): p is CardPlayer => Boolean(p));
    if (!starters.length) return { sum: 0, avg: 0, count: 0, full: false };
    const sum = starters.reduce((acc, p) => acc + p.ovr, 0);
    const avg = sum / starters.length;
    return {
      sum,
      avg,
      count: starters.length,
      full: starters.length === pitchSlots.length,
    };
  }, [lineup, pitchSlots]);
  const availablePlayers = rosterCards.filter((p) => {
    const ent = playersById[p.id];
    if (!ent || lineupPlayerIds.includes(p.id) || ent.listedOnMarket) return false;
    const h = playerHealth?.[p.id];
    if (h) return h.outForMatches <= 0 && h.suspendedMatches <= 0;
    return ent.outForMatches <= 0;
  });
  
  const selectedSlot = pitchSlots.find((s) => s.id === selectedSlotId);
  const modalPlayers = selectedSlot 
    ? availablePlayers.filter(p => p.pos === selectedSlot.label)
    : [];

  // Regra: não escalar duas variações da MESMA pessoa ao mesmo tempo.
  // Retorna o slot onde a pessoa já está (ignorando `exceptSlot`), ou null.
  const personAlreadyStarting = (player: CardPlayer, exceptSlot?: string): string | null => {
    const key = samePersonKey(player);
    for (const [sid, pl] of Object.entries(lineup)) {
      if (sid === exceptSlot) continue;
      if (pl && samePersonKey(pl) === key) return sid;
    }
    return null;
  };

  const handleEscalarToSlot = (player: CardPlayer, slotId: string) => {
    if (personAlreadyStarting(player, slotId)) {
      setSaveBanner({ kind: 'error', text: L(`${player.name} já está em campo.`, `${player.name} is already on the pitch.`) });
      return;
    }
    setSaveBanner(null);
    setLineupDirty(true);
    setLineup((prev) => ({ ...prev, [slotId]: player }));
    setSelectedSlotId(null);
  };

  const handleEscalar = (player: CardPlayer) => {
    if (personAlreadyStarting(player)) {
      setSaveBanner({ kind: 'error', text: L(`${player.name} já está em campo.`, `${player.name} is already on the pitch.`) });
      return;
    }
    // Try to find an empty slot that matches the player's position
    let targetSlot = pitchSlots.find((s) => s.label === player.pos && !lineup[s.id]);

    // If no exact match, find ANY empty slot
    if (!targetSlot) {
      targetSlot = pitchSlots.find((s) => !lineup[s.id]);
    }

    if (targetSlot) {
      setSaveBanner(null);
      setLineupDirty(true);
      setLineup((prev) => ({ ...prev, [targetSlot!.id]: player }));
    } else {
      setSaveBanner({ kind: 'error', text: L('Time cheio. Toque em quem sai.', 'Team full. Tap who comes off.') });
      campoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleRemove = (slotId: string) => {
    setSaveBanner(null);
    setLineupDirty(true);
    setLineup((prev) => {
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
  };

  const handleSuggestLineup = () => {
    setSaveBanner(null);
    const squad = Object.values(playersById).map((p) => ({
      id: p.id,
      pos: p.pos,
      ovr: overallFromAttributes(p.attrs, p.pos),
      outForMatches: p.outForMatches,
    }));
    const res = suggestBestLineup(pitchSlots, squad);
    if ('error' in res) {
      setSaveBanner({ kind: 'error', text: res.error });
      return;
    }
    const next: Record<string, CardPlayer> = {};
    for (const slot of pitchSlots) {
      const pid = res.slotToPlayerId[slot.id];
      const pl = playersById[pid];
      if (pl) next[slot.id] = { ...playerToCardView(pl, maxOvr), id: pl.id };
    }
    setLineup(next);
    setLineupDirty(true);
    setSelectedSlotId(null);
    setSaveBanner({ kind: 'success', text: L('Melhor time em campo. Agora salve.', 'Best team on the pitch. Now save.') });
  };

  const handleSave = () => {
    const filledSlots = pitchSlots.filter((s) => lineup[s.id]).length;
    if (filledSlots !== pitchSlots.length) {
      setSaveBanner({ kind: 'error', text: L('Falta gente no time.', 'Your team has gaps.') });
      return;
    }
    setSaveBanner(null);
    setIsSaving(true);
    const ids = Object.fromEntries(
      Object.entries(lineup)
        .filter((entry): entry is [string, CardPlayer] => Boolean(entry[1]))
        .map(([slot, pl]) => [slot, pl.id]),
    ) as Record<string, string>;
    dispatch({ type: 'SET_LINEUP', lineup: ids, formationScheme });
    trackMissionEvent('lineup_saved');
    setLineupDirty(false);
    setTimeout(() => {
      setIsSaving(false);
      setSaveBanner({ kind: 'success', text: L('Time salvo.', 'Team saved.') });
    }, 400);
  };

  const handleMarketMakerAccept = async () => {
    if (!announcePlayer) return;
    const ent = playersById[announcePlayer.id];
    if (!ent) { setAnnouncePlayer(null); return; }
    const offerExp = calcMarketMakerOffer(ent);
    const name = announcePlayer.name;
    dispatch({ type: 'MARKET_MAKER_ACCEPT', playerId: announcePlayer.id, offerExp });
    setAnnouncePlayer(null);
    setSaveBanner({ kind: 'success', text: L(`${name} vendido por ${formatExp(offerExp)} EXP`, `${name} sold for ${formatExp(offerExp)} EXP`) });
    // Salvar no Supabase (fire-and-forget)
    const sb = getSupabase();
    if (sb) {
      const { data: { session } } = await sb.auth.getSession();
      void sb.from('market_maker_inventory').insert({
        player_snapshot: ent as unknown as Record<string, unknown>,
        player_name: ent.name,
        player_pos: ent.pos,
        player_ovr: overallFromAttributes(ent.attrs, ent.pos),
        purchase_price_exp: offerExp,
        seller_manager_id: session?.user?.id ?? null,
        seller_club_name: club.name,
      });
    }
    void recordMarketActivity({
      type: 'sale',
      managerId: null,
      managerName: club.name,
      clubName: club.name,
      playerName: name,
      playerOvr: overallFromAttributes(ent.attrs, ent.pos),
      playerPos: ent.pos,
      priceExp: offerExp,
    });
  };

  const academiaCheia = countActiveAcademyProspects(playersById) >= MAX_ACTIVE_ACADEMY_PROSPECTS;
  const lendaDoCriado = lendaPorId(jogadorCriado?.criadoPorFoto?.lenda?.id);
  const criadoValor = !jogadorCriado
    ? undefined
    : lendaDoCriado
      ? `${caminhoAtePico(lendaDoCriado, overallFromAttributes(jogadorCriado.attrs, jogadorCriado.pos))}% ${nomeDaLenda(lendaDoCriado, L('pt', 'en') === 'en')}`
      : L('Sortear', 'Draw');
  const xiDegrau = startersStrength.count === 0 ? null : degrauDe(Math.round(startersStrength.avg));

  return (
    <div className="w-full max-w-[100vw] min-w-0 mx-auto overflow-x-hidden pb-8">
      <div className="w-full max-w-6xl min-w-0 mx-auto px-3 sm:px-4 lg:px-8 space-y-4 md:space-y-6">
      <div data-tutorial-anchor="team-hero">
        <TopoPagina
          titulo={L('Elenco', 'Squad')}
          arte="elenco"
          foco="70% 22%"
          voltar="/clube"
          className="min-h-[122px] gap-0 sm:min-h-[190px]"
        />
      </div>

      {/*
        `items-stretch` (não `items-start`): em coluna, filhos ocupam 100% da largura útil — evita largura
        “auto” por conteúdo maior que o viewport e overflow cortado à direita no mobile.
      */}
      <div className="flex w-full min-w-0 max-w-full flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
        {/* Esquerda: o campo de giz — várzea riscada no concreto */}
        <div className="h-fit w-full min-w-0 max-w-full shrink-0 lg:sticky lg:top-24 lg:w-[55%]">
          <div ref={campoRef} className="relative box-border w-full min-w-0 max-w-full scroll-mt-24 overflow-x-hidden bg-asfalto-27">
            <div className="mx-auto w-full min-w-0 max-w-full sm:max-w-[28rem] md:max-w-[32rem] lg:max-w-[40rem]">
              <div className="mb-3 grid w-full min-w-0 grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingFormation(formationScheme);
                    setPendingPreset(currentPresetId);
                    setPresetInfoId(null);
                    setFormationModalOpen(true);
                  }}
                  aria-label={L(`Tática, formação ${formationScheme}`, `Tactics, formation ${formationScheme}`)}
                  className={BOTAO_CAMPO}
                >
                  <LayoutGrid className="h-5 w-5 shrink-0 text-rua" aria-hidden /> {formationScheme}
                </button>
                <button type="button" onClick={handleSuggestLineup} className={BOTAO_CAMPO}>
                  <Sparkles className="h-5 w-5 shrink-0 text-rua" aria-hidden /> {L('Melhor time', 'Best team')}
                </button>
              </div>

              {/* Pitch: `min-w-0` + `max-w-full` garantem que a caixa de aspeto nunca força overflow horizontal.
                  DS 2027: só mudou a COR — concreto com linhas de giz. Posições intactas. */}
              <div className="rua-grao relative aspect-[68/79] min-h-[410px] w-full sm:aspect-[68/100] min-w-0 max-w-full overflow-hidden border-2 border-linha bg-concreto">
              {/* Força do XI: soma dos OVR dos titulares (canto superior esquerdo) — a cor sai do degrau da média */}
              <div
                className={cn(
                  'pointer-events-none absolute left-1 top-1 z-20 px-1.5 py-1 sm:left-1.5 sm:top-1.5 sm:px-2 sm:py-1.5 md:left-2 md:top-2 md:px-3 md:py-2',
                  xiDegrau ? DEGRAU_CLASSES[xiDegrau] : 'border-2 border-dashed border-fio bg-asfalto-27 text-mudo',
                )}
                style={{ maxWidth: 'calc(100% - 0.5rem)' }}
                title={L(`Média dos titulares (soma ${startersStrength.sum})`, `Starters' average (sum ${startersStrength.sum})`)}
              >
                <p className="font-impact text-[14px] uppercase leading-none">{L('Força', 'Rating')}</p>
                <p className={cn('mt-0.5 font-impact text-[clamp(32px,9vw,48px)] leading-none tabular-nums', xiDegrau && ovrNumeroClasses(xiDegrau))}>
                  {startersStrength.count === 0 ? '—' : Math.round(startersStrength.avg)}
                </p>
              </div>
              {/* Linhas de giz */}
              <div className="absolute inset-0 pointer-events-none opacity-50">
                {/* Center Line */}
                <div className="absolute top-1/2 left-0 right-0 h-[2px] bg-papel/70 -translate-y-1/2" />
                {/* Center Circle */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[27.5%] aspect-square border-[2px] border-papel/70 rounded-full" />
                {/* Center Dot */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-papel/70 rounded-full" />

                {/* Top Penalty Box */}
                <div className="absolute top-0 left-[20.35%] right-[20.35%] h-[15.7%] border-[2px] border-t-0 border-papel/70" />
                {/* Top Goal Box */}
                <div className="absolute top-0 left-[36.5%] right-[36.5%] h-[5.2%] border-[2px] border-t-0 border-papel/70" />
                {/* Top Penalty Arc */}
                <div className="absolute top-[15.7%] left-1/2 -translate-x-1/2 w-[27.5%] aspect-square border-[2px] border-papel/70 rounded-full -translate-y-1/2" style={{ clipPath: 'inset(50% 0 0 0)' }} />
                {/* Top Penalty Dot */}
                <div className="absolute top-[10.47%] left-1/2 -translate-x-1/2 w-1 h-1 md:w-1.5 md:h-1.5 bg-papel/70 rounded-full" />

                {/* Bottom Penalty Box */}
                <div className="absolute bottom-0 left-[20.35%] right-[20.35%] h-[15.7%] border-[2px] border-b-0 border-papel/70" />
                {/* Bottom Goal Box */}
                <div className="absolute bottom-0 left-[36.5%] right-[36.5%] h-[5.2%] border-[2px] border-b-0 border-papel/70" />
                {/* Bottom Penalty Arc */}
                <div className="absolute bottom-[15.7%] left-1/2 -translate-x-1/2 w-[27.5%] aspect-square border-[2px] border-papel/70 rounded-full translate-y-1/2" style={{ clipPath: 'inset(0 0 50% 0)' }} />
                {/* Bottom Penalty Dot */}
                <div className="absolute bottom-[10.47%] left-1/2 -translate-x-1/2 w-1 h-1 md:w-1.5 md:h-1.5 bg-papel/70 rounded-full" />
              </div>

              {/* Player Slots */}
              {pitchSlots.map((slot) => (
                <div key={slot.id} className="absolute -translate-x-1/2 -translate-y-1/2 z-10" style={{ top: slot.top, left: slot.left }}>
                  {lineup[slot.id] ? (
                    <PitchPlayer
                      player={lineup[slot.id]}
                      onOpenMenu={() => setPitchMenu({ slotId: slot.id, player: lineup[slot.id]! })}
                    />
                  ) : (
                    <div
                      onClick={() => setSelectedSlotId(slot.id)}
                      className={cn(
                        'flex size-10 cursor-pointer items-center justify-center rounded-full border-2 border-dashed transition-all sm:size-12 md:size-16',
                        selectedSlotId === slot.id
                          ? 'border-rua bg-rua text-asfalto-27 sm:scale-110'
                          : 'border-fio bg-asfalto-27/70 text-mudo hover:border-papel hover:text-papel',
                      )}
                    >
                      <span className="font-impact text-[11px] sm:text-[12px] md:text-[15px]">{rotuloPosicao(slot.label)}</span>
                    </div>
                  )}
                </div>
              ))}
              </div>
            </div>

            <AnimatePresence mode="wait">
              {saveBanner && (
                <motion.div
                  key={`${saveBanner.kind}-${saveBanner.text}`}
                  role="alert"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className={cn(
                    'mt-4 flex items-start gap-3 px-3 py-2.5 md:px-4 md:py-3',
                    saveBanner.kind === 'error'
                      ? 'border-2 border-baixa bg-concreto text-papel'
                      : 'border-2 border-rua bg-concreto text-papel',
                  )}
                >
                  {saveBanner.kind === 'error' ? (
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-baixa" />
                  ) : (
                    <Check className="w-5 h-5 shrink-0 mt-0.5 text-rua" strokeWidth={2.5} />
                  )}
                  <p className="min-w-0 flex-1 break-words text-[16px] leading-snug">
                    {saveBanner.text}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSaveBanner(null)}
                    className="-my-2 flex h-11 w-11 shrink-0 items-center justify-center text-mudo hover:text-papel"
                    aria-label={L('Fechar aviso', 'Close notice')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Salvar — a ação da tela: rua + sombra dura de papel */}
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="mb-2 mr-2 mt-3 box-border inline-flex min-h-[56px] w-[calc(100%-0.5rem)] items-center justify-center gap-2 bg-rua font-impact text-[22px] uppercase leading-none text-asfalto-27 shadow-[5px_5px_0_var(--color-papel)] transition-[transform,box-shadow] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[7px_7px_0_var(--color-papel)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0_var(--color-papel)] disabled:cursor-not-allowed disabled:opacity-50 [-webkit-tap-highlight-color:transparent]"
            >
              {isSaving ? L('Salvando…', 'Saving…') : L('Salvar time', 'Save team')}
              {!isSaving && <span aria-hidden>→</span>}
            </button>
          </div>
        </div>

        {/* Direita: reservas — cartas na escada por OVR */}
        <div className="flex min-w-0 w-full max-w-full flex-col gap-4 lg:w-1/2">
          <SecaoRua label={L('Banco', 'Bench')} aside={availablePlayers.length} />

          <div className="flex min-w-0 flex-col gap-4">
            <ul className="grid min-w-0 grid-cols-4 gap-2 sm:grid-cols-5 lg:grid-cols-4 xl:grid-cols-5">
              {availablePlayers.map((player) => {
                const entity = playersById[player.id];
                return (
                  <li key={player.id} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setBancoMenu(player)}
                      aria-label={L(`${player.name}, ${rotuloPosicao(player.pos)}, força ${player.ovr}`, `${player.name}, ${rotuloPosicao(player.pos)}, rating ${player.ovr}`)}
                      className="group flex w-full min-w-0 flex-col items-stretch gap-1 bg-concreto pb-2 text-center hover:bg-linha focus-visible:outline-2 focus-visible:outline-rua"
                    >
                      <span className="relative block aspect-square w-full overflow-hidden bg-linha">
                        <img
                          src={playerPortraitSrc({ id: player.id, name: player.name, portraitUrl: player.portraitUrl }, 200, 300)}
                          alt=""
                          loading="lazy"
                          className="absolute inset-0 max-w-none object-cover object-top"
                          style={{ width: '100%', height: '100%' }}
                          referrerPolicy="no-referrer"
                        />
                        <OvrSelo ovr={player.ovr} className="absolute left-0 top-0 h-7 min-w-7 px-1 text-[17px]" />
                      </span>
                      <span className="font-impact text-[16px] uppercase leading-none text-papel">{rotuloPosicao(player.pos)}</span>
                      <span className="line-clamp-2 min-h-[30px] px-0.5 font-voz text-[15px] leading-none text-suave [overflow-wrap:anywhere]">{playerDisplayName(player)}</span>
                      {entity && (player.fatigue >= 70 || entity.contractExpired) ? (
                        <span className="px-1 font-impact text-[14px] uppercase leading-none text-baixa">{entity.contractExpired ? L('Contrato', 'Contract') : L('Cansado', 'Tired')}</span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>

            {availablePlayers.length === 0 && (
              <VazioRua
                frase={L('Banco vazio.', 'Empty bench.')}
                acao={{ label: L('Contratar', 'Sign'), to: '/mercado/transfer' }}
              />
            )}

            <nav aria-label={L('Mais do elenco', 'More squad')} className="flex min-w-0 flex-col">
              <LinhaPorta to="/clube/elenco-vivo" titulo={L('Papéis e propostas', 'Roles & offers')} />
              {/* CREATE YOUR PLAYER: o jogador com o rosto do manager (docs/CREATE-YOUR-PLAYER.md). */}
              <LinhaPorta to="/criar-jogador" titulo={jogadorCriado ? jogadorCriado.name : L('Seu craque', 'Your star')} valor={criadoValor} />
              {academiaCheia ? null : (
                <LinhaPorta onClick={() => setCreateProspectOpen(true)} titulo={L('Criar jogador', 'Create player')} />
              )}
              {favoriteRealTeam?.name ? <LinhaPorta to="/ranking?tab=nacional&heart=1" titulo={favoriteRealTeam.name} valor={L('Ranking', 'Ranking')} /> : null}
            </nav>
          </div>
        </div>

      </div>

      {/* Modal for Position Selection */}
      <AnimatePresence>
        {selectedSlotId && selectedSlot && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto overscroll-y-contain bg-black/85 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:items-center sm:p-4"
            onClick={() => setSelectedSlotId(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              onClick={e => e.stopPropagation()}
              className="my-auto flex w-full max-w-2xl flex-col overflow-hidden border-2 border-linha bg-asfalto-27 max-h-[min(85dvh,calc(100dvh-6rem))] sm:max-h-[80vh]"
            >
              <ModalTopoRua
                titulo={L(`Escalar ${rotuloPosicao(selectedSlot.label)}`, `Pick ${rotuloPosicao(selectedSlot.label)}`)}
                onClose={() => setSelectedSlotId(null)}
              />

              <div className="space-y-2 overflow-y-auto p-4">
                {modalPlayers.length > 0 ? (
                  modalPlayers.map((player) => {
                    const d = degrauDe(player.ovr);
                    return (
                    <button
                      type="button"
                      key={player.id}
                      className="group flex h-20 w-full text-left min-w-0 cursor-pointer overflow-hidden bg-concreto transition-colors hover:bg-linha md:h-24"
                      onClick={() => handleEscalarToSlot(player, selectedSlot.id)}
                    >
                      {/* Left: Image & OVR */}
                      <div className={cn('relative w-20 flex-shrink-0 overflow-hidden sm:w-24 md:w-28', DEGRAU_CLASSES[d])}>
                        <img
                          src={playerPortraitSrc({ id: player.id, name: player.name, portraitUrl: player.portraitUrl }, 200, 300)}
                          alt={player.name}
                          className="absolute inset-0 object-cover object-top grayscale transition-all duration-300 group-hover:grayscale-0"
                          style={{ width: '100%', height: '100%', maxWidth: 'none' }}
                          referrerPolicy="no-referrer"
                        />
                        <OvrSelo ovr={player.ovr} className="absolute left-1 top-1 h-7 min-w-7 px-1 text-[16px]" />
                      </div>

                      {/* Middle: Info */}
                      <div className="relative flex min-w-0 flex-1 flex-col justify-center p-2 md:p-3">
                        <div className="flex min-w-0 items-center gap-1.5">
                          {player.countryFlagEmoji ? (
                            <span className="shrink-0 text-base leading-none" title={player.country ?? undefined} aria-hidden>
                              {player.countryFlagEmoji}
                            </span>
                          ) : null}
                          <div className="min-w-0 flex-1 truncate font-voz text-[22px] leading-none text-papel md:text-[26px]">
                            {playerDisplayName(player)}
                          </div>
                        </div>

                        <span className="mt-1.5 font-impact text-[16px] leading-none text-suave">{L('Cansaço', 'Fatigue')} {Math.round(player.fatigue)}%</span>
                      </div>

                      {/* Right: CTA */}
                      <div className="flex w-16 items-center justify-center border-l-2 border-linha p-2 transition-colors group-hover:bg-rua md:w-28">
                        <span className="font-impact text-[14px] uppercase leading-none text-rua group-hover:text-asfalto-27 md:text-[17px]">
                          {L('Escalar', 'Pick')} <span aria-hidden>→</span>
                        </span>
                      </div>
                    </button>
                    );
                  })
                ) : (
                  <VazioRua
                    frase={L(`Ninguém pra ${rotuloPosicao(selectedSlot.label)} no banco.`, `Nobody for ${rotuloPosicao(selectedSlot.label)} on the bench.`)}
                    acao={{ label: L('Contratar', 'Sign'), onClick: () => navigate('/transfer') }}
                  />
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal: formações disponíveis no jogo */}
      <AnimatePresence>
        {formationModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto overscroll-y-contain bg-black/85 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:items-center sm:p-4"
            onClick={() => setFormationModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="my-auto flex w-full max-w-lg flex-col overflow-hidden border-2 border-linha bg-asfalto-27 max-h-[min(88dvh,calc(100dvh-6rem))] sm:max-h-[85vh]"
            >
              <ModalTopoRua
                titulo={L('Prancheta', 'Clipboard')}
                onClose={() => setFormationModalOpen(false)}
              />
              <div className="space-y-6 overflow-y-auto p-4">
                <section className="flex flex-col gap-3">
                  <SecaoRua label={L('Formação', 'Formation')} />
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {FORMATION_SCHEME_LIST.map((id) => {
                      const selected = pendingFormation === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setPendingFormation(id)}
                          aria-pressed={selected}
                          className={cn(
                            'relative px-3 py-3 text-left transition-colors',
                            selected
                              ? 'bg-rua text-asfalto-27'
                              : 'bg-concreto text-papel hover:bg-linha',
                          )}
                        >
                          {selected && (
                            <span className="absolute right-2 top-2">
                              <Check className="h-4 w-4" strokeWidth={3} />
                            </span>
                          )}
                          <span className="block pr-5 font-spray text-[26px] font-black leading-none">{id}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="flex flex-col gap-3">
                  <SecaoRua label={L('Tática', 'Tactics')} />
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {PRESET_IDS.map((id) => {
                      const Icon = PRESET_ICONS[id];
                      const selected = pendingPreset === id;
                      return (
                        <div
                          key={id}
                          className={cn(
                            'relative transition-colors',
                            selected ? 'bg-rua text-asfalto-27' : 'bg-concreto text-papel hover:bg-linha',
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => setPendingPreset(id)}
                            aria-pressed={selected}
                            className="flex w-full items-start gap-2 px-3 py-3 text-left"
                          >
                            <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', selected ? 'text-asfalto-27' : 'text-rua')} aria-hidden />
                            <span className="min-w-0 pr-6">
                              <span className="block font-impact text-[16px] uppercase leading-tight">
                                {PRESET_LABEL_PT[id]}
                              </span>
                            </span>
                            {selected ? (
                              <Check className="absolute bottom-2 right-2 h-3.5 w-3.5" strokeWidth={3} />
                            ) : null}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPresetInfoId((cur) => (cur === id ? null : id));
                            }}
                            aria-label={`Info ${PRESET_LABEL_PT[id]}`}
                            className={cn('absolute right-0 top-0 p-2.5 transition-colors', selected ? 'text-asfalto-27/70 hover:text-asfalto-27' : 'text-mudo hover:text-rua')}
                          >
                            <Info className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {presetInfoId ? (
                    <div className="border-l-[3px] border-rua bg-concreto p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 font-impact text-[15px] uppercase text-papel">
                          <Info className="h-3.5 w-3.5 text-rua" />
                          {PRESET_LABEL_PT[presetInfoId]}
                        </div>
                        <button
                          type="button"
                          onClick={() => setPresetInfoId(null)}
                          className="text-mudo hover:text-papel"
                          aria-label={L('Fechar info', 'Close info')}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-2 text-[15px] leading-relaxed text-suave">
                        {PRESET_DESCRIPTION_PT[presetInfoId]}
                      </p>
                    </div>
                  ) : null}
                </section>
              </div>
              <div className="flex items-center gap-3 border-t-2 border-linha p-4 pr-5">
                <button
                  type="button"
                  onClick={() => setFormationModalOpen(false)}
                  className="inline-flex min-h-[48px] items-center border-2 border-linha px-4 font-impact text-[16px] uppercase leading-none text-mudo hover:border-papel hover:text-papel"
                >
                  {L('Cancelar', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pendingFormation !== formationScheme) {
                      dispatch({
                        type: 'SET_MANAGER_SLIDERS',
                        partial: { formationScheme: pendingFormation },
                      });
                    }
                    if (pendingPreset !== currentPresetId) {
                      dispatch({ type: 'SET_PLAYING_STYLE_PRESET', presetId: pendingPreset });
                    }
                    setFormationModalOpen(false);
                  }}
                  className="inline-flex min-h-[48px] min-w-0 flex-1 items-center justify-center gap-2 bg-rua px-4 font-impact text-[16px] uppercase leading-none text-asfalto-27 shadow-[4px_4px_0_var(--color-papel)] transition-[transform,box-shadow] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--color-papel)]"
                >
                  <span className="min-w-0 truncate">{L('Aplicar', 'Apply')}</span>
                  <span aria-hidden>→</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {announcePlayer && (() => {
          const ent = playersById[announcePlayer.id];
          const offerExp = ent ? calcMarketMakerOffer(ent) : 0;
          const discountLabel = ent ? marketMakerDiscountLabel(ent.pos, overallFromAttributes(ent.attrs, ent.pos)) : '';
          return (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto overscroll-y-contain bg-black/85 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:items-center sm:p-4"
            onClick={() => setAnnouncePlayer(null)}
            role="presentation"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 16 }}
              onClick={(e) => e.stopPropagation()}
              className="my-auto w-full max-w-md overflow-hidden border-2 border-linha bg-asfalto-27"
              role="dialog"
              aria-modal="true"
              aria-labelledby="market-maker-title"
            >
              <ModalTopoRua
                titulo={announcePlayer.name}
                tituloId="market-maker-title"
                voz
                onClose={() => setAnnouncePlayer(null)}
              />

              {/* Oferta — valor que já existe: degrau RESPEITO (fio de ouro) */}
              <div className="space-y-5 p-5">
                <div className="border-[3px] border-ouro-27 bg-asfalto-27 px-4 py-4">
                  <p className="font-impact text-[18px] uppercase leading-none text-papel">{L('Oferta', 'Offer')}</p>
                  <p className="mt-1.5 font-impact text-[clamp(38px,11vw,52px)] leading-none text-ouro-27 tabular-nums">
                    {formatExp(offerExp)} EXP
                  </p>
                  <p className="mt-1.5 text-[14px] text-suave">{discountLabel}</p>
                </div>

                <div className="flex flex-col gap-3 pb-1 pr-1 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setAnnouncePlayer(null)}
                    className="inline-flex min-h-[48px] items-center justify-center border-2 border-linha px-4 font-impact text-[16px] uppercase leading-none text-mudo hover:border-papel hover:text-papel"
                  >
                    {L('Recusar', 'Decline')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleMarketMakerAccept()}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 bg-rua px-4 font-impact text-[17px] uppercase leading-none text-asfalto-27 shadow-[4px_4px_0_var(--color-papel)] transition-[transform,box-shadow] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--color-papel)]"
                  >
                    {L('Vender', 'Sell')} <span aria-hidden>→</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
          );
        })()}
      </AnimatePresence>

      <GachaCreatePlayerModal open={createProspectOpen} onClose={() => setCreateProspectOpen(false)} />
      <AcademyCardDeliveryModal
        open={!!deliveryItem?.academy}
        onClose={closeDeliveryModal}
        playerName={deliveryItem?.academy?.playerName ?? ''}
        portraitUrl={deliveryItem?.academy?.portraitUrl}
        promotionalUrl={deliveryItem?.academy?.promotionalUrl}
        shareText={deliveryItem?.academy?.shareText ?? ''}
      />

      <AnimatePresence>
        {sheetPlayerId ? (
          <TeamPlayerSeasonSheet
            playerId={sheetPlayerId}
            onClose={() => setSheetPlayerId(null)}
            onAnnounceSale={(pid) => {
              const pl = playersById[pid];
              if (!pl) return;
              const card: CardPlayer = { ...playerToCardView(pl, maxOvr), id: pl.id };
              setSheetPlayerId(null);
              setSaveBanner(null);
              setAnnouncePlayer(card);
            }}
          />
        ) : null}
      </AnimatePresence>

      {/* Sprint B-3: Menu de ações ao clicar num token do campo */}
      <AnimatePresence>
        {pitchMenu ? (
          <MenuDoJogador
            player={pitchMenu.player}
            onClose={() => setPitchMenu(null)}
            acoes={[
              { titulo: L('Trocar', 'Swap'), onClick: () => {
                const slotId = pitchMenu.slotId;
                setPitchMenu(null);
                handleRemove(slotId);
                setSelectedSlotId(slotId);
                setSaveBanner({ kind: 'success', text: L('Escolha quem entra.', 'Pick who comes in.') });
              } },
              { titulo: L('Ficha', 'Profile'), onClick: () => { setSheetPlayerId(pitchMenu.player.id); setPitchMenu(null); } },
              { titulo: L('Vender', 'Sell'), onClick: () => { setAnnouncePlayer(pitchMenu.player); setPitchMenu(null); } },
            ]}
          />
        ) : null}
        {bancoMenu ? (
          <MenuDoJogador
            player={bancoMenu}
            onClose={() => setBancoMenu(null)}
            selos={playersById[bancoMenu.id] ? (
              <>
                <PlayerStatusBadge player={playersById[bancoMenu.id]!} health={playerHealth[bancoMenu.id]} size="md" />
                <PlayerConsequencesBadge playerId={bancoMenu.id} compact={false} />
              </>
            ) : null}
            acoes={[
              { titulo: L('Escalar', 'Pick'), onClick: () => { const pl = bancoMenu; setBancoMenu(null); handleEscalar(pl); } },
              { titulo: L('Ficha', 'Profile'), onClick: () => { setSheetPlayerId(bancoMenu.id); setBancoMenu(null); } },
              { titulo: L('Vender', 'Sell'), onClick: () => { setSaveBanner(null); setAnnouncePlayer(bancoMenu); setBancoMenu(null); } },
            ]}
          />
        ) : null}
      </AnimatePresence>
      </div>
    </div>
  );
}

const BOTAO_CAMPO =
  'inline-flex min-h-[48px] min-w-0 items-center justify-center gap-2 border-2 border-papel px-2 font-impact text-[19px] uppercase leading-none text-papel hover:bg-papel hover:text-asfalto-27 focus-visible:outline-2 focus-visible:outline-rua';

/** O toque no jogador (campo ou banco): retrato, números e a lista de ações. A primeira é a principal. */
function MenuDoJogador({ player, onClose, acoes, selos }: {
  player: CardPlayer;
  onClose: () => void;
  acoes: Array<{ titulo: string; onClick: () => void }>;
  selos?: ReactNode;
}) {
  const d = degrauDe(player.ovr);
  return (
    <motion.div
      key="menu-do-jogador"
      role="presentation"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/85 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        className="relative flex w-full max-w-md flex-col gap-4 overflow-hidden border-2 border-linha bg-asfalto-27 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pitch-menu-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className={cn('relative size-16 shrink-0 overflow-hidden rounded-full bg-concreto', anelDegrau(d))}>
            <img
              src={playerPortraitSrc({ id: player.id, name: player.name, portraitUrl: player.portraitUrl }, 100, 100)}
              alt=""
              className="h-full w-full object-cover object-top"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="pitch-menu-title" className="font-voz text-[28px] leading-[0.95] text-papel [overflow-wrap:anywhere]">{playerDisplayName(player)}</h3>
            <p className="mt-1 font-impact text-[18px] uppercase leading-none text-suave">{rotuloPosicao(player.pos)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-12 shrink-0 items-center justify-center self-start text-mudo hover:text-papel"
            aria-label={L('Fechar menu', 'Close menu')}
          >
            <X className="h-6 w-6" />
          </button>
        </div>
        <dl className="grid grid-cols-5 gap-px bg-linha text-center">
          {([
            [L('Força', 'Rating'), player.ovr],
            [L('Ritmo', 'Pace'), player.pac],
            [L('Chute', 'Shot'), player.sho],
            [L('Passe', 'Pass'), player.pas],
            [L('Cansaço', 'Fatigue'), Math.round(player.fatigue)],
          ] as const).map(([rotulo, v]) => (
            <div key={rotulo} className="flex min-w-0 flex-col-reverse gap-1 bg-concreto py-2.5">
              <dt className="text-[14px] leading-none text-suave">{rotulo}</dt>
              <dd className="font-impact text-[26px] leading-none text-papel tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {selos ? <div className="flex flex-wrap gap-2 empty:hidden">{selos}</div> : null}
        <div className="flex flex-col gap-2">
          {acoes.map((a, i) => (
            <button
              key={a.titulo}
              type="button"
              onClick={a.onClick}
              className={cn(
                'inline-flex min-h-[54px] w-full items-center justify-center font-impact text-[21px] uppercase leading-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rua',
                i === 0 ? 'bg-rua text-asfalto-27' : 'border-2 border-linha text-papel hover:border-papel',
              )}
            >
              {a.titulo}
            </button>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}

function PitchPlayer({
  player,
  onOpenMenu,
}: {
  player: CardPlayer;
  /** Sprint B-3: substitui onOpenSheet/onRemove. Abre menu (Substituir/Skill/Anunciar). */
  onOpenMenu: () => void;
}) {
  const d = degrauDe(player.ovr);
  return (
    <motion.div
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0, opacity: 0 }}
      className="relative flex flex-col items-center"
    >
      <button
        type="button"
        onClick={onOpenMenu}
        className="group/token relative flex cursor-pointer flex-col items-center [-webkit-tap-highlight-color:transparent]"
        aria-label={L(`Abrir ações para ${player.name}`, `Open actions for ${player.name}`)}
      >
        {/* Token redondo (avatar pode ser rounded-full) com anel do degrau */}
        <div className={cn('relative size-12 overflow-hidden rounded-full bg-asfalto-27 sm:size-14 md:size-16', anelDegrau(d))}>
          {player.countryFlagEmoji ? (
            <span
              className="absolute bottom-0 left-0 z-[5] bg-asfalto-27/80 px-[2px] text-[9px] leading-none sm:text-[10px] md:text-[12px]"
              title={player.country ?? undefined}
              aria-hidden
            >
              {player.countryFlagEmoji}
            </span>
          ) : null}
          <img
            src={playerPortraitSrc({ id: player.id, name: player.name, portraitUrl: player.portraitUrl }, 100, 100)}
            alt=""
            className="h-full w-full object-cover object-top"
            referrerPolicy="no-referrer"
          />
        </div>

        <div className="mt-1 max-w-[min(5.5rem,24vw)] truncate bg-asfalto-27 px-1 py-0.5 font-voz text-[11px] leading-none text-papel sm:mt-1.5 sm:max-w-[6.5rem] sm:px-1.5 sm:text-[13px] md:max-w-[7.5rem] md:px-2 md:text-[15px]">
          {playerDisplayName(player)}
        </div>

        <OvrSelo
          ovr={player.ovr}
          className="pointer-events-none absolute -right-1 -top-1 h-5 min-w-5 px-0.5 text-[11px] sm:-right-1.5 sm:-top-1.5 sm:h-6 sm:min-w-6 sm:text-[12px] md:-right-2 md:-top-2 md:h-7 md:min-w-7 md:text-[14px]"
        />
      </button>
    </motion.div>
  );
}
