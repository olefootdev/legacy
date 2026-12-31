import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Camera, ChevronRight, Crown, Lock, Trophy, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CartaoDoRespeito } from '@/respeito/CartaoDoRespeito';
import { MarcoCard } from '@/social/MarcoCard';
import { PortaDoAlbum } from '@/album/PortaDoAlbum';
import { arteDaCara, cardDe } from '@/historia/card';
import { signOutGame } from '@/supabase/auth';
import { useTrainerAvatarUpload } from '@/hooks/useTrainerAvatarUpload';
import { cn } from '@/lib/utils';
import { L } from '@/i18n/L';
import { useGameStore } from '@/game/store';
import { formatExp } from '@/systems/economy';
import { useProgressionStore } from '@/progression/progressionStore';
import { MISSION_CATALOG } from '@/progression/missions/catalog';
import { chaveDoResgate } from '@/progression/missions/chaveDoResgate';
import { COMPETITION_TROPHY_CATALOG } from '@/trophies/competitionCatalog';
import { MEMORABLE_TROPHY_SLOTS } from '@/trophies/memorableCatalog';
import { useManagerCrowns } from '@/hooks/useManagerCrowns';
import { computeCareerTier, nextCareerTier, tierProgress01 } from '@/systems/careerTiers';
import { createInitialRenown, renownNextTier, renownTitle } from '@/systems/renown';
import { useFriendships } from '@/social/useFriendships';
import { BarraSegmentos, BotaoRua, Dobra, LinhaPorta, PortaArte, SecaoRua } from '@/components/ui';

const MISSION_TROPHY_KINDS = new Set(['onboarding', 'achievement', 'special']);

type DrawerKind = 'network' | null;

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'M';
  const first = parts[0]![0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1]![0] ?? '' : '';
  return (first + last).toUpperCase();
}

/**
 * Perfil (31/12, simplificado): quem é você, o Respeito e as portas do que é seu
 * (missões, carteira, amigos, eventos, ajustes, ajuda). Troféus ficam dobrados.
 */
export function Manager() {
  const club = useGameStore((s) => s.club);
  const finance = useGameStore((s) => s.finance);
  const form = useGameStore((s) => s.form);
  const results = useGameStore((s) => s.results);
  const players = useGameStore((s) => s.players);
  const leagueSeason = useGameStore((s) => s.leagueSeason);
  const memorableTrophyUnlockedIds = useGameStore((s) => s.memorableTrophyUnlockedIds);
  const { crowns: dailyCrowns } = useManagerCrowns();
  const userSettings = useGameStore((s) => s.userSettings);
  const social = useFriendships().data;

  const ensureResets = useProgressionStore((s) => s.ensureResets);
  const missionRuntime = useProgressionStore((s) => s.missions);

  const [drawer, setDrawer] = useState<DrawerKind>(null);
  const [avatarOk, setAvatarOk] = useState(true);
  const fotoRef = useRef<HTMLInputElement>(null);
  const { onFileChange: trocarFoto, error: erroDaFoto } = useTrainerAvatarUpload();

  useEffect(() => {
    ensureResets();
  }, [ensureResets]);

  const expLifetime = finance.expLifetimeEarned ?? 0;
  const currentTier = useMemo(() => computeCareerTier(expLifetime), [expLifetime]);
  const nextTier = useMemo(() => nextCareerTier(currentTier.id), [currentTier.id]);
  const tierFrac = useMemo(() => tierProgress01(expLifetime), [expLifetime]);
  const renome = useGameStore((s) => s.clubRenown) ?? createInitialRenown();
  const renomeProximo = renownNextTier(renome.total);

  const managerName = useMemo(() => {
    const mp = userSettings.managerProfile;
    if (!mp) return 'Manager';
    const n = `${mp.firstName ?? ''} ${mp.lastName ?? ''}`.trim();
    return n || 'Manager';
  }, [userSettings.managerProfile]);

  const avatarSrc = userSettings.trainerAvatarDataUrl;

  const resgatadas = useGameStore((s) => s.missoesResgatadas);
  const missionsReady = useMemo(() => {
    let count = 0;
    let expTotal = 0;
    for (const def of MISSION_CATALOG) {
      const st = missionRuntime[def.id];
      if (!st || st.claimed || (def.minTier ?? 1) > currentTier.id || (resgatadas ?? []).includes(chaveDoResgate(def))) continue;
      if (st.progress >= def.targetCount) {
        count += 1;
        expTotal += def.rewardExp;
      }
    }
    return { count, expTotal };
  }, [missionRuntime, currentTier.id, resgatadas]);

  const competitionTrophies = useMemo(() => {
    const ctx = { leagueSeason, results, form };
    return COMPETITION_TROPHY_CATALOG.map((t) => ({ ...t, earned: t.unlocked(ctx) }));
  }, [leagueSeason, results, form]);

  const missionTrophies = useMemo(() => {
    return MISSION_CATALOG.filter((m) => m.trophy && MISSION_TROPHY_KINDS.has(m.kind)).map((def) => ({
      def,
      trophy: def.trophy!,
      earned: Boolean(missionRuntime[def.id]?.claimed),
    }));
  }, [missionRuntime]);

  const trophiesEarned =
    memorableTrophyUnlockedIds.length +
    dailyCrowns.length +
    competitionTrophies.filter((t) => t.earned).length +
    missionTrophies.filter((t) => t.earned).length;

  const temFoto = Boolean(avatarSrc && avatarOk);
  const rosto = cardDe(players)?.cardDaHistoria?.rosto ?? 0;
  const imagem = temFoto ? avatarSrc! : rosto ? arteDaCara(rosto) : null;
  const [saindo, setSaindo] = useState(false);
  const sair = async () => {
    setSaindo(true);
    try { await signOutGame(); } catch { /* sem rede: sai do mesmo jeito */ }
    window.location.href = '/login';
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3.5 px-3.5 pb-8">
      {/* Quem é você: foto (toca e troca), nome e cargo. */}
      <section aria-label={L('Seu perfil', 'Your profile')} className="flex min-w-0 items-center gap-4 bg-concreto p-4">
        <button type="button" onClick={() => fotoRef.current?.click()} aria-label={L('Trocar sua foto', 'Change your photo')} className="relative h-[104px] w-[88px] shrink-0 overflow-hidden border-[3px] border-rua bg-asfalto-27 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rua">
          {imagem
            ? <img src={imagem} alt="" onError={() => setAvatarOk(false)} className="absolute inset-0 w-full max-w-none object-cover" style={{ height: '100%' }} />
            : <span className="absolute inset-0 flex items-center justify-center font-impact text-[34px] text-papel">{initialsOf(managerName)}</span>}
          <span aria-hidden className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center bg-rua text-asfalto-27"><Camera className="h-5 w-5" /></span>
        </button>
        <input ref={fotoRef} type="file" accept="image/*" className="hidden" onChange={trocarFoto} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h1 className="font-voz text-[clamp(34px,10vw,50px)] leading-[0.92] text-papel [overflow-wrap:anywhere]">{managerName}</h1>
          <span className="font-impact text-[18px] uppercase leading-tight text-suave">{club.name}</span>
          <Link to="/manager/carreira" className="flex min-w-0 flex-col gap-1.5 text-rua hover:text-papel">
            <span className="flex items-baseline justify-between gap-2 font-impact text-[18px] uppercase leading-tight"><span>{currentTier.name}</span>{nextTier ? <span className="text-suave">{Math.round(tierFrac * 100)}%</span> : null}</span>
            {nextTier ? <BarraSegmentos valor={tierFrac} max={1} /> : null}
          </Link>
        </div>
      </section>
      {erroDaFoto ? <p role="alert" className="text-[15px] text-baixa">{erroDaFoto}</p> : null}

      <MarcoCard />
      <CartaoDoRespeito />
      <PortaDoAlbum />

      {social.incoming.length > 0 ? (
        <button type="button" onClick={() => setDrawer('network')} className="flex min-h-[64px] items-center justify-between gap-3 border-l-[5px] border-rua bg-concreto px-4 text-left font-impact text-[20px] uppercase text-papel">
          {L(`${social.incoming.length} querem ser seus amigos`, `${social.incoming.length} want to be friends`)}<span aria-hidden className="text-rua">→</span>
        </button>
      ) : null}

      <nav aria-label={L('Seu perfil', 'Your profile')} className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <PortaArte titulo={L('Missões', 'Missions')} arte="missoes" to="/manager/missoes" selo={missionsReady.count || undefined} />
        <PortaArte titulo={L('Carteira', 'Wallet')} arte="carteira" to="/wallet" />
        <PortaArte titulo={L('Amigos', 'Friends')} arte="amigo" foco="50% 50%" to="/manager/amigos" />
        <PortaArte titulo={L('Eventos', 'Events')} arte="copa" to="/eventos" />
      </nav>

      <div className="flex min-w-0 flex-col">
        <Dobra titulo={L('Troféus', 'Trophies')} valor={trophiesEarned}>
        <TrophyGroup
          title={L('Memoráveis', 'Memorable')}
          count={memorableTrophyUnlockedIds.length}
          total={MEMORABLE_TROPHY_SLOTS.length}
          defaultOpen
        >
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {MEMORABLE_TROPHY_SLOTS.map((slot) => (
              <TrophySlot key={slot.id} name={slot.name} earned={memorableTrophyUnlockedIds.includes(slot.id)} />
            ))}
          </div>
        </TrophyGroup>

        <TrophyGroup
          title={L('Coroas do Dia', 'Daily Crowns')}
          count={dailyCrowns.length}
          defaultOpen={dailyCrowns.length > 0}
        >
          {dailyCrowns.length === 0 ? (
            // Vazio com saída: tracejado + frase na voz + o caminho.
            <div className="flex min-w-0 flex-col items-start gap-3 border-2 border-dashed border-fio px-4 py-4">
              <span className="font-voz text-[22px] leading-[1.05] text-papel">
                {L('Coroa se ganha no mata-mata das 19h.', 'Crowns are won in the 7pm knockout.')}
              </span>
              <BotaoRua variante="contorno" to="/liga-global/hoje" className="min-h-[44px] px-4 text-[17px]">
                {L('Ver a chave', 'See the bracket')} <span aria-hidden>→</span>
              </BotaoRua>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
              {dailyCrowns.map((c) => {
                const [y, m, d] = c.dailyDate.split('-');
                return (
                  <div key={c.id} className="flex min-w-0 items-center gap-3 border-[3px] border-ouro-27 bg-asfalto-27 p-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-ouro-27 text-asfalto-27">
                      <Crown aria-hidden className="h-5 w-5" strokeWidth={2.4} />
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-spray text-[18px] font-black leading-none text-papel">{L(`${d}/${m}/${y.slice(2)}`, `${m}/${d}/${y.slice(2)}`)}</span>
                      <span className="block truncate font-prova text-[11px] text-mudo">{L('#chave', '#bracket')}{c.bracketSize}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </TrophyGroup>

        <TrophyGroup
          title={L('Competição', 'Competition')}
          count={competitionTrophies.filter((t) => t.earned).length}
          total={competitionTrophies.length}
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
            {competitionTrophies.map((t) => (
              <TrophySlot key={t.id} name={t.name} earned={t.earned} />
            ))}
          </div>
        </TrophyGroup>

        <TrophyGroup
          title={L('Missões', 'Missions')}
          count={missionTrophies.filter((t) => t.earned).length}
          total={missionTrophies.length}
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
            {missionTrophies.map((t) => (
              <TrophySlot key={t.def.id} name={t.trophy.name} earned={t.earned} />
            ))}
          </div>
        </TrophyGroup>
        </Dobra>
        <Dobra titulo={L('Fama do clube', 'Club fame')} valor={renome.total}>
          <span className="font-impact text-[24px] uppercase leading-tight text-papel">{renownTitle(renome.total)}</span>
          {renomeProximo ? <><BarraSegmentos valor={renomeProximo.pct / 100} max={1} /><span className="text-[15px] text-suave">{L(`Faltam ${renomeProximo.min - renome.total} para ${renomeProximo.title}.`, `${renomeProximo.min - renome.total} to ${renomeProximo.title}.`)}</span></> : null}
        </Dobra>
        <LinhaPorta titulo={L('Mensagens', 'Messages')} to="/manager/mensagens" />
        <LinhaPorta titulo={L('Olheiros', 'Scouts')} to="/manager/scouts" />
        <LinhaPorta titulo={L('Manager PRO', 'Manager PRO')} to="/manager/pro" />
        <LinhaPorta titulo={L('Convidar amigos', 'Invite friends')} to="/wallet/network" />
        <LinhaPorta titulo={L('Ajustes', 'Settings')} to="/manager/config" />
        <LinhaPorta titulo={L('Ajuda', 'Help')} to="/ajuda" />
        <button type="button" disabled={saindo} onClick={() => void sair()} className="min-h-[58px] px-1 text-left font-impact text-[21px] uppercase text-suave hover:text-papel disabled:opacity-50">{saindo ? L('Saindo…', 'Signing out…') : L('Sair', 'Sign out')}</button>
      </div>

      <AnimatePresence>{drawer === 'network' ? <NetworkDrawer onClose={() => setDrawer(null)} /> : null}</AnimatePresence>
    </div>
  );
}

/**
 * Um troféu da galeria na escada do DS: conquistado = RESPEITO (asfalto + fio
 * de ouro); bloqueado = CHÃO (tracejado, cadeado apagado).
 */
function TrophySlot({ name, earned }: { name: string; earned: boolean }) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col items-center gap-2 p-3',
        earned ? 'border-[3px] border-ouro-27 bg-asfalto-27' : 'border-2 border-dashed border-linha',
      )}
    >
      <span
        className={cn(
          'flex h-10 w-10 items-center justify-center',
          earned ? 'bg-ouro-27 text-asfalto-27' : 'text-fio',
        )}
      >
        {earned ? <Trophy aria-hidden className="h-5 w-5" strokeWidth={2.4} /> : <Lock aria-hidden className="h-4 w-4" />}
      </span>
      <span
        title={name}
        // Nome de troféu é conteúdo, não rótulo: até 2 linhas pra não virar "Campeão da…".
        className={cn(
          'line-clamp-2 block w-full min-w-0 text-center text-[14px] font-semibold leading-[1.2]',
          earned ? 'text-papel' : 'text-mudo',
        )}
      >
        {name}
      </span>
    </div>
  );
}

/* ── Sub-components ───────────────────────────────────────────── */

/** Grupo de troféus colapsável — mostra a contagem no relance, abre a galeria sob demanda. */
function TrophyGroup({
  title,
  icon,
  count,
  total,
  accentClass = '',
  countClass = 'text-ouro-27',
  defaultOpen = false,
  children,
}: {
  title: string;
  icon?: ReactNode;
  count: number;
  total?: number;
  accentClass?: string;
  countClass?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={cn('overflow-hidden bg-concreto', accentClass)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 text-left transition-colors hover:bg-linha sm:px-5"
      >
        {/* leading 1.3: com truncate, leading curto corta o til (MISSÕES). */}
        <h3 className="flex min-w-0 items-center gap-2 font-impact text-[20px] uppercase leading-[1.3] text-papel">
          {icon}
          <span className="truncate">{title}</span>
        </h3>
        <div className="flex shrink-0 items-center gap-2.5">
          <span className={cn('font-spray text-[18px] font-black', count > 0 ? countClass : 'text-mudo')}>
            {total != null ? `${count}/${total}` : count > 0 ? `${count}` : '—'}
          </span>
          <ChevronRight className={cn('h-4 w-4 text-mudo transition-transform', open && 'rotate-90')} strokeWidth={2.5} aria-hidden />
        </div>
      </button>
      {open && <div className="px-4 pb-4 sm:px-5 sm:pb-5">{children}</div>}
    </div>
  );
}

function DrawerShell({
  title,
  onClose,
  children,
  accent = 'bg-rua',
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  accent?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto overscroll-y-contain bg-asfalto-27/90 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <motion.div
        initial={{ scale: 0.96, y: 12, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.96, y: 12, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="my-auto flex max-h-[min(90dvh,calc(100dvh-3rem))] w-full max-w-lg flex-col overflow-hidden border-t-[5px] border-rua bg-concreto"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-linha px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className={cn('h-1 w-[18px] shrink-0', accent)} aria-hidden />
            <h3 className="truncate font-impact text-[24px] uppercase leading-[1.1] text-papel">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center text-mudo transition-colors hover:bg-linha hover:text-papel"
            aria-label={L('Fechar', 'Close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </motion.div>
    </motion.div>
  );
}

function NetworkDrawer({ onClose }: { onClose: () => void }) {
  const club = useGameStore((s) => s.club);
  const social = useFriendships();
  return (
    <DrawerShell title={L('Amigos', 'Friends')} onClose={onClose}>
      <div className="space-y-5">
        {social.data.incoming.length > 0 ? (
          <section>
            <SecaoRua label={L('Solicitações', 'Requests')} className="mb-2" />
            <ul className="space-y-2">
              {social.data.incoming.map((req) => (
                <li
                  key={req.id}
                  className="flex items-center justify-between gap-2 border-l-[5px] border-rua bg-asfalto-27 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-voz text-[21px] leading-none text-papel">{req.clubName}</p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void social.accept(req.id)}
                      className="min-h-[40px] bg-rua px-3 font-impact text-[15px] uppercase text-asfalto-27 hover:bg-papel"
                    >
                      {L('Aceitar', 'Accept')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void social.decline(req.id)}
                      className="min-h-[40px] border-2 border-papel px-3 font-impact text-[15px] uppercase text-papel hover:bg-papel hover:text-asfalto-27"
                    >
                      {L('Recusar', 'Decline')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section>
          <SecaoRua label={L('Amigos', 'Friends')} aside={social.data.friends.length} className="mb-2" />
          {social.data.friends.length === 0 ? (
            <p className="border-2 border-dashed border-fio px-4 py-4 font-voz text-[21px] leading-[1.1] text-papel">
              {L('Quem entra pelo seu link vira amigo.', 'Anyone who joins via your link becomes a friend.')}
            </p>
          ) : (
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {social.data.friends.map((f) => (
                <li
                  key={f.managerId}
                  className="flex min-w-0 items-center justify-between gap-2 border-b border-linha px-1 py-2.5"
                >
                  <span className="min-w-0 truncate font-voz text-[21px] leading-none text-papel">{f.clubName}</span>
                  <button
                    type="button"
                    onClick={() => void social.remove(f.id)}
                    className="min-h-[36px] shrink-0 font-prova text-[11px] font-bold uppercase tracking-[0.12em] text-mudo hover:text-baixa"
                  >
                    {L('Remover', 'Remove')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {social.data.outgoing.length > 0 ? (
          <section>
            <SecaoRua label={L('Convites enviados', 'Invites sent')} className="mb-2" />
            <ul className="space-y-1.5">
              {social.data.outgoing.map((o) => (
                <li key={o.id} className="flex min-w-0 items-center justify-between gap-2 border-2 border-dashed border-linha px-3 py-2.5">
                  <span className="min-w-0 truncate font-voz text-[20px] leading-none text-suave">{o.clubName}</span>
                  <button
                    type="button"
                    onClick={() => void social.remove(o.id)}
                    className="min-h-[36px] shrink-0 font-prova text-[11px] font-bold uppercase tracking-[0.12em] text-mudo hover:text-papel"
                  >
                    {L('Cancelar', 'Cancel')}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

      </div>

    </DrawerShell>
  );
}

