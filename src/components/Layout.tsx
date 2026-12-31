import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRightLeft, Flag, GalleryHorizontalEnd, Home, LogOut, Shield, Trophy, User } from 'lucide-react';
import { MarcaRua } from '@/components/ui/Rua';
import { cn } from '@/lib/utils';
import { L } from '@/i18n/L';
import { ouvirJogar } from '@/components/abrirJogar';
import { arteDaCara, cardDe } from '@/historia/card';
import { NotificationsDropdown } from '@/components/NotificationsDropdown';
import { getGameState, useGameStore } from '@/game/store';
import { quantosVencidos } from '@/historia/historia';
import { cardsFechados } from '@/album/album';
import { getSupabase, isSupabaseConfigured } from '@/supabase/client';
import { signOutGame } from '@/supabase/auth';
import { hydrateManagerFirstNameFromSupabase } from '@/supabase/profileDisplayName';
import { applyPendingCredits } from '@/wallet/applyPendingCredits';
import { restoreWalletIfEmpty, startWalletAutoBackup } from '@/wallet/walletDurability';
import { LegacyOlefootWelcomeToast } from '@/components/LegacyOlefootWelcomeToast';
import { CoachActionApproval } from '@/components/CoachActionApproval';
import { ManagerScoreToast } from '@/components/ManagerScoreToast';
import { MatchModeBottomSheet } from '@/components/MatchModeBottomSheet';
import { OleSmartHubDrawer } from '@/components/OleSmartHub';
import { Cabine, CabineProvider } from '@/components/cabine/Cabine';
import { CoachDeitado } from '@/components/cabine/CoachDeitado';
import { useLegacyLeague } from '@/legacyLeague/useLegacyLeague';
import { useMarcarPresenca } from '@/ligaGlobal/presenca';
import { useLegendDrops } from '@/components/home/rua/useLegendDrops';
import { track } from '@/analytics/track';
import { usePendencias } from '@/hooks/usePendencias';

/** Item do menu aceso? LIGAS (10/12) junta as páginas de todas as competições. */
const ROTAS_DAS_LIGAS = ['/competicao', '/liga-global', '/liga-ole', '/legends-cup', '/legacy-league', '/match/global', '/rewards'];
function rotaAtiva(pathname: string, path: string): boolean {
  if (pathname === path || pathname.startsWith(path + '/')) return true;
  const dentro = (rotas: string[]) => rotas.some((r) => pathname === r || pathname.startsWith(r + '/'));
  if (path === '/ligas') return dentro(ROTAS_DAS_LIGAS);
  if (path === '/mercado') return dentro(['/legend']);
  return path === '/manager' && dentro(['/wallet', '/ajuda', '/eventos']);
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

type NavItem = { icon: typeof Home; label: string; path: string };

/** Menu do computador (31/12): sete portas. Carteira, ajuda e ajustes moram no PERFIL; lendas, no MERCADO. */
const mainNavItems: NavItem[] = [
  { icon: Home, label: L('INÍCIO', 'HOME'), path: '/' },
  { icon: Flag, label: L('CARREIRA', 'CAREER'), path: '/historia' },
  { icon: Shield, label: L('CLUBE', 'CLUB'), path: '/clube' },
  { icon: Trophy, label: L('LIGAS', 'LEAGUES'), path: '/ligas' },
  { icon: ArrowRightLeft, label: L('MERCADO', 'MARKET'), path: '/mercado' },
  { icon: GalleryHorizontalEnd, label: L('COLECIONÁVEIS', 'COLLECTIBLES'), path: '/album' },
  { icon: User, label: L('PERFIL', 'PROFILE'), path: '/manager' },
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
  { kind: 'link', icon: Shield, label: L('CLUBE', 'CLUB'), path: '/clube' },
  { kind: 'action', label: L('JOGAR', 'PLAY'), actionId: 'open-match-modes' },
  { kind: 'link', icon: Trophy, label: L('LIGAS', 'LEAGUES'), path: '/ligas' },
  { kind: 'link', icon: ArrowRightLeft, label: L('MERCADO', 'MARKET'), path: '/mercado' },
];

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [matchModeSheetOpen, setMatchModeSheetOpen] = useState(false);
  useEffect(() => ouvirJogar(() => setMatchModeSheetOpen(true)), []);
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

  // Trocou de página: fecha a gaveta da Smart Hub
  useEffect(() => {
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

  const nomeDoManager = remoteManagerFirst ?? (localManagerFirst || null);
  const clube = useGameStore((s) => s.club.name);
  const rostoDoCard = useGameStore((s) => cardDe(s.players)?.cardDaHistoria?.rosto ?? 0);
  const fotoDoManager = useGameStore((s) => s.userSettings?.trainerAvatarDataUrl);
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
  const semColunaDireita = isHome || isQuickMatchRoute || isImmersiveMatchRoute;
  const capitulosVencidos = useGameStore((s) => quantosVencidos(s.historia));
  const cardsNovos = useGameStore((s) => cardsFechados(s.historia).length);
  const seloDe = (path: string): string | null => {
    if (path === '/historia') return `${capitulosVencidos}/7`;
    if (path === '/album' && cardsNovos > 0) return String(cardsNovos);
    if (path === '/clube' && pendencias.clube > 0) return String(pendencias.clube);
    if (path === '/mercado' && pendencias.mercado > 0) return String(pendencias.mercado);
    if (path === '/mercado' && dropNovo) return L('NOVO', 'NEW');
    if (path === '/ligas' && ligaInativaHoje) return '!';
    if (path === '/ligas' && pendencias.diaDeJogo) return '●';
    return null;
  };
  const hideMobileBottomNav =
    location.pathname === '/match' ||
    location.pathname === '/match/live' ||
    isQuickMatchRoute ||
    isPenaltyRoute;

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
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  // F5 (3 menus): o selo puxa o clique? (seção, o que o selo dizia)
                  const selo = seloDe(item.path);
                  if (selo) track('cabine_acao', { pagina: 'menu', acao: `selo:${item.path}`, selo });
                }}
                className={cn(
                  'group flex min-h-[54px] items-center gap-3 px-4 transition-colors focus-visible:outline-2 focus-visible:outline-rua',
                  isActive ? 'bg-rua text-asfalto-27' : 'text-suave hover:text-papel',
                )}
              >
                <item.icon className="h-6 w-6 shrink-0" strokeWidth={2.2} />
                <span className="font-impact text-[22px] uppercase leading-none">{item.label}</span>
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
            <span>{L('Jogar', 'Play')}</span>
            <span aria-hidden>→</span>
          </button>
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
          !semColunaDireita && '2xl:mr-[340px] deitado:mr-[280px]',
          isQuickMatchRoute
            ? 'h-[100dvh] min-h-0 lg:h-auto lg:min-h-screen'
            : isImmersiveMatchRoute
              ? 'min-h-screen'
              : 'min-h-0',
        )}
      >
        {/* Topo (31/12): escudo, quem é você, avisos e o seu rosto, que abre o PERFIL. */}
        {!isPenaltyRoute && (
        <header className="sticky top-0 z-40 flex min-h-[64px] shrink-0 items-center gap-3 border-b-2 border-linha bg-asfalto-27 px-3.5 supports-[padding:max(0px)]:pt-[max(0px,env(safe-area-inset-top,0px))] sm:px-6">
          <Link to="/" aria-label={L('Olefoot — início', 'Olefoot — home')} className="shrink-0 focus-visible:outline-2 focus-visible:outline-rua lg:hidden">
            <img src="/brand/olefoot-icone-yellow-01.svg" alt="" className="h-[42px] w-[42px]" />
          </Link>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate font-voz text-[27px] leading-none text-papel">{nomeDoManager ? L(`E aí, ${nomeDoManager}`, `Yo, ${nomeDoManager}`) : L('E aí, manager', 'Yo, manager')}</span>
            <span className="truncate font-prova text-[13px] uppercase leading-none text-mudo">{clube}</span>
          </div>
          <NotificationsDropdown />
          <Link to="/manager" aria-label={L('Seu perfil', 'Your profile')} className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden border-2 border-rua bg-concreto text-papel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rua">
            {fotoDoManager || rostoDoCard ? <img src={fotoDoManager || arteDaCara(rostoDoCard)} alt="" style={{ height: '100%' }} className="w-full object-cover" /> : <User className="h-6 w-6" aria-hidden />}
          </Link>
        </header>
        )}

        <div
          className={cn(
            'flex w-full min-w-0 max-w-[100vw] flex-1 flex-col overflow-x-hidden',
            !isQuickMatchRoute && !isImmersiveMatchRoute && 'pagina-legivel',
            isQuickMatchRoute &&
              'min-h-0 overflow-y-auto [-webkit-overflow-scrolling:touch] lg:overflow-visible',
            location.pathname === '/match' || location.pathname === '/match/live' || isPenaltyRoute
              ? ''
              : isQuickMatchRoute
                ? 'lg:py-8'
                : 'pt-3.5 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] lg:pt-6 lg:pb-8',
            location.pathname !== '/match' &&
              location.pathname !== '/match/live' &&
              !isPenaltyRoute &&
              'xl:px-6 2xl:px-10',
          )}
        >
          {children}
        </div>
        {!semColunaDireita && <Cabine pendencias={pendencias} nowMs={nowMs} onJogar={() => setMatchModeSheetOpen(true)} />}
        {/* Celular deitado: o coach numa coluna à direita (fora da partida). */}
        {!semColunaDireita && <CoachDeitado contratosVencidos={pendencias.contratosEsgotados} propostas={pendencias.propostas} />}
      </main>
      <CoachActionApproval />
      <ManagerScoreToast />
      <OleSmartHubDrawer open={hubOpen && isHome} onClose={() => setHubOpen(false)} contratosVencidos={pendencias.contratosEsgotados} propostas={pendencias.propostas} />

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
                <Icon className="h-6 w-6 shrink-0" strokeWidth={isActive ? 2.4 : 1.9} />
                <span className="block max-w-full truncate font-impact text-[14px] uppercase leading-[1.25]">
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
