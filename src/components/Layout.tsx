import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Home,
  Users,
  ArrowRightLeft,
  Wallet,
  Target,
  Trophy,
  Crown,
  User,
  Settings,
  Bell,
  GraduationCap,
  Play,
  Menu,
  X,
  Calendar,
  ShoppingBag,
  LogOut,
  Flag,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MarcaRua } from '@/components/ui/Rua';
import { cn } from '@/lib/utils';
import { L, LOCALE } from '@/i18n/L';
import { HeaderOtzStrip } from '@/components/HeaderOtzStrip';
import { TrainerAvatarHeaderControl } from '@/components/TrainerAvatarHeaderControl';
import { NotificationsDropdown } from '@/components/NotificationsDropdown';
import { getGameState, useGameStore } from '@/game/store';
import { formatExp } from '@/systems/economy';
import { quantosVencidos } from '@/historia/historia';
import { getSupabase, isSupabaseConfigured } from '@/supabase/client';
import { signOutGame } from '@/supabase/auth';
import { hydrateManagerFirstNameFromSupabase } from '@/supabase/profileDisplayName';
import { applyPendingCredits } from '@/wallet/applyPendingCredits';
import { restoreWalletIfEmpty, startWalletAutoBackup } from '@/wallet/walletDurability';
import { LegacyOlefootWelcomeToast } from '@/components/LegacyOlefootWelcomeToast';
import { CoachActionApproval } from '@/components/CoachActionApproval';
import { ManagerScoreToast } from '@/components/ManagerScoreToast';
import { useTotalManagers } from '@/hooks/useTotalManagers';
import { MatchModeBottomSheet } from '@/components/MatchModeBottomSheet';
import { OleSmartHubPanel, OleSmartHubDrawer, OleSmartHubTrigger } from '@/components/OleSmartHub';
import { Cabine, CabineProvider } from '@/components/cabine/Cabine';
import { CoachDeitado } from '@/components/cabine/CoachDeitado';
import { useLegacyLeague } from '@/legacyLeague/useLegacyLeague';
import { useMarcarPresenca } from '@/ligaGlobal/presenca';
import { useLegendDrops } from '@/components/home/rua/useLegendDrops';
import { track } from '@/analytics/track';
import { usePendencias } from '@/hooks/usePendencias';

/** Selo de pendência ao lado da porta do menu (F0 dos 3 menus): o menu diz onde tem coisa te esperando. */
/** Item do menu aceso? LIGAS (10/12) junta as páginas de todas as competições. */
const ROTAS_DAS_LIGAS = ['/competicao', '/liga-global', '/liga-ole', '/legends-cup', '/legacy-league', '/match/global', '/rewards'];
function rotaAtiva(pathname: string, path: string): boolean {
  if (pathname === path || pathname.startsWith(path + '/')) return true;
  return path === '/ligas' && ROTAS_DAS_LIGAS.some((r) => pathname === r || pathname.startsWith(r + '/'));
}

function SeloNav({ texto, ativo, calmo }: { texto: string; ativo: boolean; /** Progresso, não pendência. */ calmo?: boolean }) {
  return (
    <span
      className={cn(
        'ml-auto shrink-0 whitespace-nowrap px-1.5 py-0.5 font-prova text-[10px] font-bold leading-none tracking-[0.08em] tabular-nums',
        ativo ? 'bg-asfalto-27 text-rua' : calmo ? 'bg-linha text-papel' : 'bg-rua text-asfalto-27',
      )}
    >
      {texto}
    </span>
  );
}

type NavItem = {
  icon: typeof Home;
  label: string;
  path: string;
  /** Item editorial — usa Moret italic neon-yellow + ícone amarelo
   *  permanente (sem depender do estado active). */
  accent?: boolean;
};

const mainNavItems: NavItem[] = [
  { icon: Home, label: 'HOME', path: '/' },
  { icon: Flag, label: L('CARREIRA', 'CAREER'), path: '/historia' },
  { icon: Users, label: L('CLUBE', 'CLUB'), path: '/clube' },
  { icon: Trophy, label: L('LIGAS', 'LEAGUES'), path: '/ligas' },
  { icon: Crown, label: 'LEGENDS', path: '/legend' },
  { icon: ArrowRightLeft, label: L('MERCADO', 'MARKET'), path: '/mercado' },
  { icon: User, label: 'MANAGER', path: '/manager' },
  // A WALLET é a porta única do dinheiro: SPOT, DEX e NETWORK moram dentro dela.
  //
  // Havia um item DEX aqui, que saía do jogo pra OLEWALLET. O fundador percorreu
  // e cortou: "jogo → DEX → abrir carteira, chega em carteira e a DEX não está
  // lá. A jornada está completamente confusa". Dois itens de menu pro mesmo
  // assunto é um caminho a mais pra se perder.
  { icon: Wallet, label: 'WALLET', path: '/wallet' },
];

/** Bottom nav (mobile <lg) — 5 slots fixos.
 *  Slot central é especial: JOGAR (BOLA) abre o MatchModeBottomSheet
 *  em vez de navegar. Modelado como `kind: 'action'` (sem path).
 *  Itens normais são `kind: 'link'` com `path` obrigatório. */
type BottomNavLink = {
  kind: 'link';
  icon: typeof Home;
  label: string;
  path: string;
};
type BottomNavAction = {
  kind: 'action';
  label: string;
  /** Identificador interno — Layout decide o handler pelo id. */
  actionId: 'open-match-modes';
};
type BottomNavItem = BottomNavLink | BottomNavAction;

const bottomNavItems: BottomNavItem[] = [
  { kind: 'link', icon: Home, label: L('INÍCIO', 'HOME'), path: '/' },
  { kind: 'link', icon: Users, label: L('CLUBE', 'CLUB'), path: '/clube' },
  { kind: 'action', label: L('JOGAR', 'PLAY'), actionId: 'open-match-modes' },
  { kind: 'link', icon: ArrowRightLeft, label: L('MERCADO', 'MARKET'), path: '/mercado' },
  { kind: 'link', icon: Trophy, label: L('LIGAS', 'LEAGUES'), path: '/ligas' },
];

/** Item secundário — mora no rodapé do menu lateral, perto do SAIR.
 *  Renderizado em Inter regular (não vira item principal "perdido"). */
const secondaryNavItems: NavItem[] = [
  { icon: GraduationCap, label: L('Como jogar', 'How to play'), path: '/ajuda' },
];

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [matchModeSheetOpen, setMatchModeSheetOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  // Relógio dos selos e da cabine (dia de jogo, contagem até o kickoff).
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const iv = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(iv);
  }, []);
  const pendencias = usePendencias(nowMs);
  // F4: drop de lenda novo (últimos 14 dias) acende o selo do LEGENDS.
  const dropNovo = useLegendDrops(6).some((l) => l.isNew);
  // Olefoot engajado (fase 2): sem partida da Legacy League hoje, o LIGAS avisa.
  const liga = useLegacyLeague();
  // Fase 3: abrir o app marca presença na Liga Global (o servidor decide pausa e reativação).
  useMarcarPresenca();
  const ligaInativaHoje = typeof liga === 'object' && liga !== null && !liga.hoje.ativo;
  const oleBalance = useGameStore((s) => s.finance.ole);
  const totalManagers = useTotalManagers();
  const localManagerFirst = useGameStore((s) => s.userSettings?.managerProfile?.firstName?.trim() ?? '');
  const [remoteManagerFirst, setRemoteManagerFirst] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const readLocal = () => getGameState().userSettings?.managerProfile?.firstName?.trim() ?? '';
    const run = async () => {
      if (!isSupabaseConfigured()) {
        if (!cancelled) setRemoteManagerFirst(null);
        return;
      }
      const remote = await hydrateManagerFirstNameFromSupabase(readLocal());
      if (!cancelled) setRemoteManagerFirst(remote);
    };
    // Restaura o ledger da nuvem se o
    // localStorage estiver vazio (navegador limpo), depois liga o auto-backup.
    const syncWalletDurability = () => {
      void restoreWalletIfEmpty().finally(() => startWalletAutoBackup());
    };
    void run();
    void applyPendingCredits();
    syncWalletDurability();
    const sb = getSupabase();
    if (!sb) {
      return () => { cancelled = true; };
    }
    // (F7 ciclo 3: adiado pra fora do callback — o Supabase dentro do onAuthStateChange travava o lock da sessão em
    // produção: a 1ª entrada na partida parava em "Preparando o time")
    const { data: { subscription } } = sb.auth.onAuthStateChange(() => {
      setTimeout(() => {
        if (cancelled) return;
        void run();
        void applyPendingCredits();
        syncWalletDurability();
      }, 0);
    });
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [localManagerFirst]);

  // Close mobile menu (e a gaveta da Smart Hub) when route changes
  useEffect(() => {
    setIsMobileMenuOpen(false);
    setHubOpen(false);
  }, [location.pathname]);

  // Swipe da borda direita para abrir o Smart Hub (mobile/tablet, < xl)
  const swipeStartX = useRef<number | null>(null);
  const swipeStartY = useRef<number | null>(null);
  const EDGE_ZONE = 28;
  const SWIPE_THRESHOLD = 60;

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    const t = e.touches[0];
    if (t.clientX >= window.innerWidth - EDGE_ZONE) {
      swipeStartX.current = t.clientX;
      swipeStartY.current = t.clientY;
    } else {
      swipeStartX.current = null;
    }
  }, []);

  const onTouchEnd = useCallback((e: React.TouchEvent) => {
    if (swipeStartX.current === null || swipeStartY.current === null) return;
    const t = e.changedTouches[0];
    const dx = swipeStartX.current - t.clientX;
    const dy = Math.abs(t.clientY - swipeStartY.current);
    swipeStartX.current = null;
    if (dx > SWIPE_THRESHOLD && dy < dx * 1.2) {
      setHubOpen(true);
    }
  }, []);

  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutGame();
    } catch { /* timeout ou erro — prossegue */ }
    window.location.href = '/login';
  };

  const coachGreetingName = remoteManagerFirst ?? (localManagerFirst || null);
  const coachGreetingLine = coachGreetingName ? L(`Olá, ${coachGreetingName}`, `Hi, ${coachGreetingName}`) : L('Olá, Treinador', 'Hi, Coach');
  const isQuickMatchRoute = location.pathname === '/match/quick' || location.pathname === '/match/classic' || location.pathname === '/match/ao-vivo' || location.pathname.startsWith('/match/filme/') || location.pathname.startsWith('/match/sala/');
  const isPenaltyRoute =
    location.pathname === '/match/penalty' ||
    location.pathname === '/match/penalty-legacy';
  const isImmersiveMatchRoute =
    location.pathname === '/match' ||
    location.pathname === '/match/live' ||
    isPenaltyRoute;
  // 3 MENUS (F0, aprovado 10/12): a direita aparece em 1024 px+. Na HOME ela é a
  // Ole Smart Hub (a Smart Hub abre só na home); nas outras páginas, a Cabine.
  // Partida imersiva não tem coluna da direita: o palco tem a própria barra.
  const isHome = location.pathname === '/';
  const semColunaDireita = isQuickMatchRoute || isImmersiveMatchRoute;
  const capitulosVencidos = useGameStore((s) => quantosVencidos(s.historia));
  const seloDe = (path: string): string | null => {
    if (path === '/historia') return `${capitulosVencidos}/7`;
    if (path === '/clube' && pendencias.clube > 0) return String(pendencias.clube);
    if (path === '/mercado' && pendencias.mercado > 0) return String(pendencias.mercado);
    if (path === '/ligas' && ligaInativaHoje) return '!';
    if (path === '/ligas' && pendencias.diaDeJogo) return '●';
    if (path === '/legend' && dropNovo) return L('NOVO', 'NEW');
    return null;
  };
  const hideMobileBottomNav =
    location.pathname === '/match' ||
    location.pathname === '/match/live' ||
    isQuickMatchRoute ||
    isPenaltyRoute;

  const getPageAction = (pathname: string) => {
    switch (pathname) {
      case '/':
        return (
          <Link
            to="/match/classic"
            className="btn-primary flex shrink-0 items-center gap-1 px-3 py-2 text-[10px] sm:gap-2 sm:px-4 sm:py-2 sm:text-xs"
          >
            <span className="btn-primary-inner px-1 sm:px-2">
              <Play className="h-3 w-3 shrink-0 fill-black" />
              <span className="hidden min-[360px]:inline">CLASSIC</span>
              <span className="min-[360px]:hidden">{L('JOGO', 'MATCH')}</span>
            </span>
          </Link>
        );
      case '/match':
      case '/match/live':
        return (
          <button
            type="button"
            className="btn-primary flex shrink-0 items-center gap-1 px-3 py-2 text-[10px] sm:gap-2 sm:px-4 sm:py-2 sm:text-xs"
          >
            <span className="btn-primary-inner px-1 sm:px-2">
              <Settings className="h-3 w-3 shrink-0" /> {L('Tática', 'Tactics')}
            </span>
          </button>
        );
      default:
        return <HeaderOtzStrip />;
    }
  };

  return (
    <CabineProvider>
    <div
      className="rua-grao flex min-h-[100dvh] w-full max-w-[100vw] min-w-0 flex-col overflow-x-hidden bg-black font-sans lg:flex-row"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {signingOut && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80">
          <div className="flex flex-col items-center gap-3">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/30 border-t-neon-yellow" />
            <span className="text-sm text-white/70">{L('Salvando progresso...', 'Saving progress...')}</span>
          </div>
        </div>
      )}

      <LegacyOlefootWelcomeToast />

      {/* Desktop Sidebar — visible only at ≥1024px */}
      <aside className="rua-grao hidden lg:flex flex-col w-64 shrink-0 bg-black overflow-x-hidden overflow-y-visible border-r-2 border-linha fixed h-screen z-50 rounded-none">
        <div className="flex items-center mb-10 p-6 pb-0">
          <img
            src="/brand/olefoot-yellow-01.svg"
            alt="Olefoot"
            className="w-auto"
            style={{ height: '24px' }}
          />
        </div>

        <nav className="flex-1 overflow-y-auto space-y-1 px-4">
          {mainNavItems.map((item) => {
            const isActive =
              rotaAtiva(location.pathname, item.path);
            const isAccent = item.accent === true;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => {
                  // F5 (3 menus): o selo puxa o clique? (seção, o que o selo dizia)
                  const selo = seloDe(item.path);
                  if (selo) track('cabine_acao', { pagina: 'menu', acao: `selo:${item.path}`, selo });
                }}
                className={cn(
                  'flex items-center gap-4 px-4 py-2.5 transition-colors duration-200 group relative',
                  isAccent
                    ? 'text-neon-yellow'
                    : isActive
                      ? 'bg-neon-yellow text-black'
                      : 'text-mudo hover:text-papel',
                )}
              >
                <item.icon
                  className={cn(
                    'w-5 h-5',
                    isAccent
                      ? 'text-neon-yellow'
                      : isActive
                        ? 'text-black'
                        : 'group-hover:text-neon-yellow transition-colors',
                  )}
                  strokeWidth={2.2}
                />
                {isAccent ? (
                  <span
                    className="italic text-neon-yellow leading-none"
                    style={{
                      fontFamily: 'var(--font-serif-hero)',
                      fontWeight: 700,
                      fontSize: '24px',
                      letterSpacing: '-0.01em',
                    }}
                  >
                    {item.label.charAt(0) + item.label.slice(1).toLowerCase()}
                  </span>
                ) : (
                  <span className="font-impact text-[19px] uppercase tracking-[0.02em] leading-none">{item.label}</span>
                )}
                {seloDe(item.path) && <SeloNav texto={seloDe(item.path)!} ativo={isActive} calmo={item.path === '/historia'} />}
              </Link>
            );
          })}
        </nav>

        {/* Botão JOGAR — desktop sidebar */}
        <div className="px-4 pb-2">
          <button
            type="button"
            onClick={() => setMatchModeSheetOpen(true)}
            aria-expanded={matchModeSheetOpen}
            className="btn-primary w-full flex items-center justify-between gap-4 !px-5 !py-3.5 text-[24px] leading-none"
          >
            <span>{L('Bora jogar', 'Let\'s play')}</span>
            <span aria-hidden>→</span>
          </button>
        </div>

        {/* Bloco secundário: link "| Como jogar" em Inter regular,
            visual de footer link (não compete com nav principal) */}
        <div className="px-8 pt-1 pb-2">
          {secondaryNavItems.map((item) => {
            const isActive = rotaAtiva(location.pathname, item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  'inline-flex items-center gap-2 transition-colors',
                  isActive ? 'text-white' : 'text-white/55 hover:text-neon-yellow',
                )}
                style={{
                  fontFamily: 'var(--font-sans)',
                  fontSize: '13px',
                  fontWeight: 500,
                  letterSpacing: '0.01em',
                }}
              >
                <span aria-hidden className="text-white/35">|</span>
                {item.label}
              </Link>
            );
          })}
        </div>

        {/* Status do jogo — Fase Beta sempre visível + número real de clubes. */}
        <div className="mx-4 mb-3 mt-3 flex flex-col gap-2 border-2 border-dashed border-fio px-4 py-3 font-prova">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-mudo">
            — {L('Status do jogo', 'Game status')}
          </p>
          <p
          >
            <span className="inline-flex items-center gap-1.5 bg-rua px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.12em] text-asfalto-27">
              ● {L('Fase Beta', 'Beta')}
            </span>
          </p>
          <p className="text-[12px] uppercase tracking-[0.08em] text-suave">
            {L('Clubes criados:', 'Clubs created:')}{' '}
            <span className="font-impact text-[18px] tracking-normal text-ouro-27 tabular-nums">
              {totalManagers != null ? totalManagers.toLocaleString(LOCALE) : '—'}
            </span>
          </p>
        </div>

        <div className="p-6 border-t-2 border-linha">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex w-full items-center gap-3 px-4 py-3 text-mudo hover:text-papel transition-colors group"
          >
            <LogOut className="w-5 h-5 group-hover:text-neon-yellow transition-colors" />
            <span className="font-impact text-[16px] uppercase tracking-[0.04em]">{L('Sair', 'Log out')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main
        className={cn(
          'flex min-w-0 flex-1 flex-col overflow-x-hidden lg:ml-64',
          !semColunaDireita && 'lg:mr-80 xl:mr-[360px] deitado:mr-[280px]',
          isQuickMatchRoute
            ? 'h-[100dvh] min-h-0 lg:h-auto lg:min-h-screen'
            : isImmersiveMatchRoute
              ? 'min-h-screen'
              : 'min-h-0',
        )}
      >
        {/* Top Header — 3 zonas: [hamburger mobile] · [LOGO centro] · [ação rápida] */}
        {/* IMPORTANTE: Logo SEMPRE visível em todas as páginas e subpáginas */}
        {!isPenaltyRoute && (
        <header
          className="sticky top-0 z-40 grid grid-cols-[1fr_auto_1fr] min-h-14 shrink-0 items-center gap-3 border-b-2 border-linha bg-nav px-4 supports-[padding:max(0px)]:pt-[max(0px,env(safe-area-inset-top,0px))] sm:min-h-16 sm:px-6"
        >
          {/* Esquerda — hamburger (só abaixo de lg; desktop tem sidebar) */}
          <div className="flex justify-start">
            <button
              type="button"
              className="shrink-0 grid place-items-center text-white transition-colors hover:text-neon-yellow lg:hidden"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label={L('Abrir menu', 'Open menu')}
            >
              <Menu className="h-6 w-6" strokeWidth={2.25} />
            </button>
          </div>

          {/* Centro — Logo Olefoot SEMPRE CENTRALIZADA no topmenu */}
          {/* Apenas ícone amarelo */}
          <div className="justify-self-center flex items-center justify-center">
            <Link
              to="/"
              className="flex items-center justify-center"
              aria-label={L('Olefoot — início', 'Olefoot — home')}
            >
              <img src="/brand/olefoot-icone-yellow-01.svg" alt="Olefoot" className="h-8 w-8 sm:h-9 sm:w-9" />
            </Link>
          </div>

          {/* Direita — 3 ícones importantes: Notificações, Wallet, Config */}
          <div className="flex justify-end items-center gap-2 sm:gap-3">
            {/* Notificações com dropdown inteligente */}
            <NotificationsDropdown />

            {/* Wallet */}
            <Link
              to="/wallet"
              className="flex h-10 w-10 items-center justify-center border-2 border-linha bg-nav text-papel transition-colors hover:border-rua hover:text-rua"
              aria-label="Wallet"
            >
              <Wallet className="h-4 w-4 sm:h-[18px] sm:w-[18px]" strokeWidth={2.25} />
            </Link>

            {/* Config */}
            <Link
              to="/manager/config"
              className="flex h-10 w-10 items-center justify-center border-2 border-linha bg-nav text-papel transition-colors hover:border-rua hover:text-rua"
              aria-label={L('Configurações', 'Settings')}
            >
              <Settings className="h-4 w-4 sm:h-[18px] sm:w-[18px]" strokeWidth={2.25} />
            </Link>

            {/* Smart Hub trigger (mobile/tablet) — a Smart Hub abre só na home */}
            {isHome && (
              <OleSmartHubTrigger
                onClick={() => setHubOpen(true)}
                hasActivity={true}
              />
            )}
          </div>
        </header>
        )}

        <div
          className={cn(
            'flex w-full min-w-0 max-w-[100vw] flex-1 flex-col overflow-x-hidden',
            isQuickMatchRoute &&
              'min-h-0 overflow-y-auto [-webkit-overflow-scrolling:touch] lg:overflow-visible',
            location.pathname === '/match' || location.pathname === '/match/live' || isPenaltyRoute
              ? ''
              : isQuickMatchRoute
                ? 'lg:py-8'
                : 'pt-6 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] sm:pt-8 lg:pt-10 lg:pb-8',
            location.pathname !== '/match' &&
              location.pathname !== '/match/live' &&
              !isPenaltyRoute &&
              'xl:px-6 2xl:px-10',
          )}
        >
          {children}
        </div>
        {isHome ? (
          <OleSmartHubPanel contratosVencidos={pendencias.contratosEsgotados} propostas={pendencias.propostas} />
        ) : (
          !semColunaDireita && (
            <Cabine pendencias={pendencias} nowMs={nowMs} onJogar={() => setMatchModeSheetOpen(true)} />
          )
        )}
        {/* Celular deitado: o coach numa coluna à direita (fora da partida). */}
        {!semColunaDireita && <CoachDeitado contratosVencidos={pendencias.contratosEsgotados} propostas={pendencias.propostas} />}
      </main>
      <CoachActionApproval />
      <ManagerScoreToast />
      <OleSmartHubDrawer open={hubOpen && isHome} onClose={() => setHubOpen(false)} contratosVencidos={pendencias.contratosEsgotados} propostas={pendencias.propostas} />

      {/* Mobile / Tablet Drawer — slides in below lg */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/80 z-[60] lg:hidden"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
              className="fixed top-0 left-0 bottom-0 w-72 rua-grao bg-black border-r-2 border-linha z-[70] lg:hidden flex flex-col"
            >
              <div className="flex items-center justify-between p-5 border-b-2 border-linha">
                <img
                  src="/brand/olefoot-yellow-01.svg"
                  alt="Olefoot"
                  className="w-auto"
                  style={{ height: '22px' }}
                />
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="text-gray-400 hover:text-white p-1"
                  aria-label={L('Fechar menu', 'Close menu')}
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto py-4 space-y-1 px-4">
                {mainNavItems.map((item) => {
                  const isActive = rotaAtiva(location.pathname, item.path);
                  const isAccent = item.accent === true;
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={cn(
                        'flex items-center gap-4 px-4 py-2.5 transition-colors duration-200 group relative',
                        isAccent
                          ? 'text-neon-yellow'
                          : isActive
                            ? 'bg-neon-yellow text-black'
                            : 'text-mudo hover:text-papel',
                      )}
                    >
                      <item.icon
                        className={cn(
                          'w-5 h-5',
                          isAccent
                            ? 'text-neon-yellow'
                            : isActive
                              ? 'text-black'
                              : 'group-hover:text-neon-yellow transition-colors',
                        )}
                        strokeWidth={2.2}
                      />
                      {isAccent ? (
                        <span
                          className="italic text-neon-yellow leading-none"
                          style={{
                            fontFamily: 'var(--font-serif-hero)',
                            fontWeight: 700,
                            fontSize: '22px',
                            letterSpacing: '-0.01em',
                          }}
                        >
                          {item.label.charAt(0) + item.label.slice(1).toLowerCase()}
                        </span>
                      ) : (
                        <span className="font-impact text-[19px] uppercase tracking-[0.02em] leading-none">{item.label}</span>
                      )}
                      {seloDe(item.path) && <SeloNav texto={seloDe(item.path)!} ativo={isActive} calmo={item.path === '/historia'} />}
                    </Link>
                  );
                })}
              </nav>

              {/* Link "| Como jogar" em Inter regular */}
              <div className="px-8 pt-1 pb-2">
                {secondaryNavItems.map((item) => {
                  const isActive = rotaAtiva(location.pathname, item.path);
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={cn(
                        'inline-flex items-center gap-2 transition-colors',
                        isActive ? 'text-white' : 'text-white/55 hover:text-neon-yellow',
                      )}
                      style={{
                        fontFamily: 'var(--font-sans)',
                        fontSize: '13px',
                        fontWeight: 500,
                        letterSpacing: '0.01em',
                      }}
                    >
                      <span aria-hidden className="text-white/35">|</span>
                      {item.label}
                    </Link>
                  );
                })}
              </div>

              <div className="mx-4 mb-3 mt-3 flex flex-col gap-2 border-2 border-dashed border-fio px-4 py-3 font-prova">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-mudo">— {L('Status do jogo', 'Game status')}</p>
                <p>
                  <span className="inline-flex items-center gap-1.5 bg-rua px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.12em] text-asfalto-27">
                    ● {L('Fase Beta', 'Beta')}
                  </span>
                </p>
                <p className="text-[12px] uppercase tracking-[0.08em] text-suave">
                  {L('Clubes criados:', 'Clubs created:')}{' '}
                  <span className="font-impact text-[18px] tracking-normal text-ouro-27 tabular-nums">
                    {totalManagers != null ? totalManagers.toLocaleString(LOCALE) : '—'}
                  </span>
                </p>
              </div>

              <div className="p-5 border-t-2 border-linha">
                <button
                  type="button"
                  onClick={() => { setIsMobileMenuOpen(false); void handleSignOut(); }}
                  className="flex w-full items-center gap-3 px-4 py-3 text-mudo hover:text-papel transition-colors group"
                >
                  <LogOut className="w-5 h-5 group-hover:text-neon-yellow transition-colors" />
                  <span className="font-impact text-[16px] uppercase tracking-[0.04em]">{L('Sair', 'Log out')}</span>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Mobile Bottom Nav — VOLT2 (hidden at lg+): faixa chapada, rótulo curto,
          risco volt no ativo e o JOGAR como círculo elevado. Sem gradiente,
          sem halo, sem vidro fosco. */}
      {!hideMobileBottomNav && (
        <nav
          aria-label={L('Navegação principal', 'Main navigation')}
          className={cn("lg:hidden fixed bottom-0 left-0 right-0 z-50 grid grid-cols-5 items-start border-t-2 border-linha bg-concreto pb-safe", !semColunaDireita && "deitado:right-[280px]")}
        >
          {bottomNavItems.map((item) => {
            if (item.kind === 'action') {
              return (
                <div key={item.actionId} className="flex justify-center">
                  <button
                    type="button"
                    aria-label={item.label}
                    aria-haspopup="dialog"
                    aria-expanded={matchModeSheetOpen}
                    onClick={() => setMatchModeSheetOpen(true)}
                    className="-mt-6 flex h-[68px] w-[68px] items-center justify-center rounded-full border-[5px] border-black bg-rua transition-transform [-webkit-tap-highlight-color:transparent] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon-yellow"
                  >
                    {/* DS 2027 · nav do app: escudo preto no círculo de rua. */}
                    <MarcaRua tipo="escudo" className="h-9 bg-black" />
                  </button>
                </div>
              );
            }

            const isActive =
              rotaAtiva(location.pathname, item.path);
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-16 min-w-0 flex-col items-center gap-[5px] px-0.5 pt-3 pb-2 transition-colors [-webkit-tap-highlight-color:transparent]',
                  isActive ? 'text-rua' : 'text-mudo hover:text-papel',
                )}
              >
                {isActive ? (
                  <span aria-hidden className="absolute left-1/2 top-[-2px] h-[3px] w-8 -translate-x-1/2 bg-neon-yellow" />
                ) : null}
                <Icon className="h-[21px] w-[21px] shrink-0" strokeWidth={isActive ? 2.4 : 1.9} />
                <span className="block max-w-full truncate font-prova text-[9.5px] font-bold uppercase leading-none tracking-[0.08em]">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>
      )}

      {/* Bottom sheet de modos de partida (acionado pelo slot JOGAR) */}
      <MatchModeBottomSheet
        open={matchModeSheetOpen}
        onClose={() => setMatchModeSheetOpen(false)}
      />
    </div>
    </CabineProvider>
  );
}
