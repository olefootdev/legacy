import { PortaoDoLancamento } from '@/lancamento/PortaoDoLancamento';
import { Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { L } from '@/i18n/L';
import { ErrorBoundary } from 'react-error-boundary';
import { lazyRetry, isChunkLoadError, recarregarPorVersaoNova } from '@/lib/lazyRetry';
import { loadAdminPanelSession, isGameSessionAdmin } from '@/supabase/adminPanelAuth';
const lazy = lazyRetry; // Bug fix: tela preta na 1ª carga (chunk failure após deploy)
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';

/** Sobe ao topo a cada troca de rota — a página abre sempre no hero, nunca no meio.
 *  useLayoutEffect = reset antes do paint (sem flash). Só observa o pathname, então
 *  mudanças de query/hash não resetam. */
function ScrollToTop() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    // Desliga a restauração automática do navegador (senão reload abre no meio).
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    document.scrollingElement?.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
import { Layout } from './components/Layout';
import { GameProvider } from './game/GameProvider';
import { useGameStore, useGameDispatch } from './game/store';
import { loadGlobalLeagueFromSupabase } from './supabase/globalLeague';
import { subscribeGlobalLeagueChanges } from './supabase/globalLeagueRealtime';
import { GenesisCatalogPortraitsHydrate } from './game/GenesisCatalogPortraitsHydrate';
import { GenesisTestSquadsHydrate } from './game/GenesisTestSquadsHydrate';
import { LevaDoMuro } from './historia/LevaDoMuro';
import { CerimoniaDaMedalha } from './respeito/CerimoniaDaMedalha';
import { OnboardingCeremony } from './onboarding/OnboardingCeremony';
import { FundacaoGate } from './onboarding/FundacaoGate';
import { ManagerSquadHydrator } from './game/ManagerSquadHydrator';
import { ManagerGameStateHydrator } from './game/ManagerGameStateHydrator';
import { OlefootPythonModeHydrator } from './game/OlefootPythonModeHydrator';
import { PersistenceGuard } from './game/PersistenceGuard';
import { ReferralExpSync } from './game/ReferralExpSync';
import { PlatformDataHydrator } from './game/PlatformDataHydrator';
import { WorldClock } from './game/WorldClock';
import { UserSettingsEffects } from './components/UserSettingsEffects';
import { FriendlyChallengeLayer } from './components/FriendlyChallengeLayer';
import { isDevRegistrationBypassed } from './lib/devRegistrationBypass';
import { useGlobalRoundScheduler } from './hooks/useGlobalRoundScheduler';
import { useGlobalPlayoffScheduler } from './hooks/useGlobalPlayoffScheduler';
import { useAutoRegisterGlobalLeague } from './hooks/useAutoRegisterGlobalLeague';
import { useGlobalLeagueMilestoneRewards } from './hooks/useGlobalLeagueMilestoneRewards';
import { useGlobalLeagueCrowdSync } from './hooks/useGlobalLeagueCrowdSync';
import { useGlobalConsequencesSync } from './hooks/useGlobalConsequencesSync';
import { EmergencyTransferWindow } from './components/EmergencyTransferWindow';
import { useRecoverOrphanManager } from './onboarding/recoverOrphanManager';
import { getSupabase, isSupabaseConfigured } from './supabase/client';
import { destinoAposEntrar, guardarSalaPendente } from '@/supabase/expansaoConvite';
import { despertarServidor } from '@/match/quickPlanClient';

/**
 * SessionGuard — verifica no boot se há sessão válida no Supabase atual.
 * Se o manager tem save local mas não tem sessão no banco atual (ex: migração
 * de banco), limpa o save local e redireciona para /login.
 * Não age em rotas públicas (/login, /cadastro) para evitar loops.
 */
// DEV: `?semsessao=1&elenco=teste` — elenco inventado no save local, pra ver a partida completa sem login.
if (import.meta.env.DEV) {
  try {
    if (new URLSearchParams(window.location.search).get('elenco') === 'teste') {
      void import('@/dev/elencoDeTeste').then((m) => m.semearElencoDeTeste());
    }
  } catch { /* sem window/storage: ignora */ }
}

function SessionGuard() {
  useEffect(() => {
    // DEV: `?semsessao=1` desliga o guard nesta aba — pra olhar telas internas
    // sem login (o bypass de cadastro não basta: o save nasce no 1º render e o
    // guard manda pro /login). Só existe em `vite dev`.
    if (import.meta.env.DEV) {
      try {
        if (new URLSearchParams(window.location.search).get('semsessao') === '1') {
          sessionStorage.setItem('dev-semsessao', '1');
        }
        if (sessionStorage.getItem('dev-semsessao') === '1') return;
      } catch { /* storage bloqueado: segue o fluxo normal */ }
    }

    // Não age em rotas públicas
    const path = window.location.pathname;
    if (
      path === '/login' ||
      path === '/register' ||
      path.startsWith('/register/') ||
      // Endereços antigos (PT) — só redirecionam, mas já foram enviados.
      path === '/cadastro' ||
      path.startsWith('/cadastro/') ||
      path.startsWith('/admin') ||
      path === '/reset-password' ||
      // O convite de expansão é público: quem clica pode nem ter sessão, e o
      // guard apagaria o save e mandaria pro /login — perdendo o convite no
      // caminho. A própria tela trata o "precisa entrar".
      path.startsWith('/invite/') ||
      path.startsWith('/convite-expansao/') ||
      path.startsWith('/playervip') ||
      // O Muro e o desafio por link abrem para quem nunca teve conta.
      path === '/muro' || path.startsWith('/segura') ||
      // Prévias de desenvolvimento (rotas que só existem em DEV).
      (import.meta.env.DEV && path.startsWith('/dev/'))
    )
      return;

    // Só age se houver save local — sem save não há nada a limpar
    const hasSave = Object.keys(localStorage).some(k => k.startsWith('olefoot'));
    if (!hasSave) return;

    if (!isSupabaseConfigured()) return;
    const sb = getSupabase();
    if (!sb) return;

    void sb.auth.getSession().then(({ data }) => {
      if (!data.session) {
        // Sem sessão válida — limpa save e vai para login
        try {
          Object.keys(localStorage)
            .filter(k => k.startsWith('olefoot'))
            .forEach(k => localStorage.removeItem(k));
        } catch { /* noop */ }
        guardarSalaPendente(window.location.pathname);
        window.location.href = '/login';
      }
    });
  }, []);
  return null;
}

const Home = lazy(() => import('./pages/Home').then((m) => ({ default: m.Home })));
const Fundacao = lazy(() => import('./pages/Fundacao'));
const FundacaoElenco = lazy(() => import('./pages/FundacaoElenco'));
const FundacaoEstreia = lazy(() => import('./pages/FundacaoEstreia'));
const ClubHub = lazy(() => import('./pages/ClubHub').then((m) => ({ default: m.ClubHub })));
const ClubeUniforme = lazy(() => import('./pages/ClubeUniforme'));
const Ligas = lazy(() => import('./pages/Ligas'));
const MarketHub = lazy(() => import('./pages/MarketHub').then((m) => ({ default: m.MarketHub })));
const HelpHub = lazy(() => import('./pages/HelpHub').then((m) => ({ default: m.HelpHub })));
const Legend = lazy(() => import('./pages/Legend').then((m) => ({ default: m.Legend })));
const DesignSystemShowcase = lazy(() =>
  import('./pages/DesignSystemShowcase').then((m) => ({ default: m.DesignSystemShowcase })),
);
const MatchdayPreview = lazy(() => import('./pages/MatchdayPreview').then((m) => ({ default: m.MatchdayPreview })));
const DisputaPreview = lazy(() => import('./pages/dev/DisputaPreview'));
const CriarJogadorTeste = lazy(() => import('./pages/dev/CriarJogadorTeste'));
const Semelhanca = lazy(() => import('./pages/dev/Semelhanca'));
const PenaltyPreview = lazy(() => import('./pages/PenaltyPreview').then((m) => ({ default: m.PenaltyPreview })));
const SetPiecePreview = lazy(() => import('./pages/SetPiecePreview').then((m) => ({ default: m.SetPiecePreview })));
const LegacyCardPreview = lazy(() => import('./pages/LegacyCardPreview').then((m) => ({ default: m.LegacyCardPreview })));
const CeremonyPreview = lazy(() => import('./pages/CeremonyPreview').then((m) => ({ default: m.CeremonyPreview })));
// Prévia com dados de exemplo: o import só existe em DEV, pra o chunk não ir pro build.
const HomeVolt2Preview = import.meta.env.DEV ? lazy(() => import('./pages/dev/HomeVolt2Preview')) : () => null;
const NetworkPreview = import.meta.env.DEV ? lazy(() => import('./pages/dev/NetworkPreview')) : () => null;
const EarningsPreview = import.meta.env.DEV ? lazy(() => import('./pages/dev/EarningsPreview')) : () => null;
// MOMENTOS 3D — Fase 0 (docs/PARTIDA-3D-PLANO.md): prova do palco 3D no celular.
const Lab3d = import.meta.env.DEV ? lazy(() => import('./pages/dev/Lab3d')) : () => null;
const Lab3dPartida = import.meta.env.DEV ? lazy(() => import('./pages/dev/Lab3dPartida')) : () => null;
const PartidaInteira = import.meta.env.DEV ? lazy(() => import('./pages/dev/PartidaInteira')) : () => null;
const NoiteDeFinal = import.meta.env.DEV ? lazy(() => import('./pages/dev/NoiteDeFinal')) : () => null;
const CorpoAntesDepois = import.meta.env.DEV ? lazy(() => import('./pages/dev/CorpoAntesDepois')) : () => null;
import { ALTURA_DO_MENU, MenuDosLabs } from './pages/dev/MenuDosLabs';
const MovimentoLab = import.meta.env.DEV ? lazy(() => import('./pages/dev/MovimentoLab')) : () => null;
const Lab3dDigital = import.meta.env.DEV ? lazy(() => import('./pages/dev/Lab3dDigital')) : () => null;
const LabUika = import.meta.env.DEV ? lazy(() => import('./pages/dev/LabUika')) : () => null;
// Player Lab: fábrica de atletas 3D (ferramenta interna — painel admin; no dev abre direto em /dev/player-lab).
const PlayerLab = lazy(() => import('./player-lab/PlayerLab'));
const Team = lazy(() => import('./pages/Team').then((m) => ({ default: m.Team })));
const CriarJogador = lazy(() => import('./pages/CriarJogador'));
const TeamTraining = lazy(() => import('./pages/TeamTraining').then((m) => ({ default: m.TeamTraining })));
const TeamValores = lazy(() => import('./pages/TeamValores').then((m) => ({ default: m.TeamValores })));
const MercadoVivo = lazy(() => import('./pages/MercadoVivo').then((m) => ({ default: m.MercadoVivo })));
const TokenPage = lazy(() => import('./pages/TokenPage').then((m) => ({ default: m.TokenPage })));
const TeamStaff = lazy(() => import('./pages/TeamStaff').then((m) => ({ default: m.TeamStaff })));
const CoachChat = lazy(() => import('./pages/CoachChat').then((m) => ({ default: m.CoachChat })));
const YouthProspects = lazy(() => import('./pages/YouthProspects').then((m) => ({ default: m.YouthProspects })));
const City = lazy(() => import('./pages/City').then((m) => ({ default: m.City })));
const Transfer = lazy(() => import('./pages/Transfer').then((m) => ({ default: m.Transfer })));
const LiveAuctionsPage = lazy(() =>
  import('./pages/LiveAuctionsPage').then((m) => ({ default: m.LiveAuctionsPage })),
);
const Store = lazy(() => import('./pages/Store').then((m) => ({ default: m.Store })));
const Wallet = lazy(() => import('./pages/Wallet').then((m) => ({ default: m.Wallet })));
const DexTab = lazy(() => import('./pages/wallet/DexTab').then((m) => ({ default: m.DexTab })));
const NetworkTab = lazy(() => import('./pages/wallet/NetworkTab').then((m) => ({ default: m.NetworkTab })));
const CollectionTab = lazy(() => import('./pages/wallet/CollectionTab').then((m) => ({ default: m.CollectionTab })));
const ExtractTab = lazy(() => import('./pages/wallet/ExtractTab').then((m) => ({ default: m.ExtractTab })));
const LiveMatch = lazy(() => import('./pages/LiveMatch').then((m) => ({ default: m.LiveMatch })));
const MatchQuick = lazy(() => import('./pages/MatchQuick').then((m) => ({ default: m.MatchQuick })));
const FilmeDaPartida = lazy(() => import('./pages/FilmeDaPartida'));
const ArenaDoLance = lazy(() => import('./pages/ArenaDoLance'));
const CriarPartida = lazy(() => import('./pages/CriarPartida'));
const LegacyLeague = lazy(() => import('./pages/LegacyLeague'));
const FilmeDaLenda = lazy(() => import('./pages/FilmeDaPartida').then((m) => ({ default: m.FilmeDaLenda })));
const MatchAoVivo = lazy(() => import('./pages/MatchQuick').then((m) => ({ default: m.MatchAoVivo })));
const MatchClassic = lazy(() => import('./pages/MatchQuick').then((m) => ({ default: m.MatchClassic })));
const LegendsCup = lazy(() => import('./pages/LegendsCup').then((m) => ({ default: m.LegendsCup })));
const QuickPlanPreview = lazy(() => import('./pages/QuickPlanPreview').then((m) => ({ default: m.default })));
const MatchPenaltyV2 = lazy(() => import('./pages/MatchPenaltyV2').then((m) => ({ default: m.MatchPenaltyV2 })));
const LigaOle = lazy(() => import('./pages/LigaOle').then((m) => ({ default: m.LigaOle })));
const MatchGlobal = lazy(() => import('./pages/MatchGlobal').then((m) => ({ default: m.default })));
const GlobalLeagueHistory = lazy(() => import('./pages/GlobalLeagueHistory').then((m) => ({ default: m.default })));
const GlobalLeagueClubProfile = lazy(() => import('./pages/GlobalLeagueClubProfile').then((m) => ({ default: m.default })));
const GlobalLeagueAllTime = lazy(() => import('./pages/GlobalLeagueAllTime').then((m) => ({ default: m.default })));
const GlobalLeagueRegistration = lazy(() => import('./pages/GlobalLeagueRegistration').then((m) => ({ default: m.default })));
const GlobalLeaguePlayoffs = lazy(() => import('./pages/GlobalLeaguePlayoffs').then((m) => ({ default: m.default })));
const GlobalLeagueDaily = lazy(() => import('./pages/GlobalLeagueDaily').then((m) => ({ default: m.default })));
const Postgame = lazy(() => import('./pages/Postgame').then((m) => ({ default: m.default })));
const LigaDosAmigos = lazy(() => import('./pages/LigaDosAmigos'));
const PasseEEventos = lazy(() => import('./pages/PasseEEventos'));
const Conselho = lazy(() => import('./pages/Conselho'));
const ElencoVivo = lazy(() => import('./pages/ElencoVivo'));
const Carreira = lazy(() => import('./pages/Carreira'));
const Medalhas = lazy(() => import('./pages/Medalhas'));
const Historia = lazy(() => import('./pages/Historia'));
const Album = lazy(() => import('./pages/Album'));
const Missions = lazy(() => import('./pages/Missions').then((m) => ({ default: m.Missions })));
const CalendarPage = lazy(() => import('./pages/Calendar').then((m) => ({ default: m.Calendar })));
const Leagues = lazy(() => import('./pages/Leagues').then((m) => ({ default: m.Leagues })));
const PremiumLeagues = lazy(() => import('./pages/PremiumLeagues').then((m) => ({ default: m.PremiumLeagues })));
const Manager = lazy(() => import('./pages/Manager').then((m) => ({ default: m.Manager })));
const ManagerPro = lazy(() => import('./pages/ManagerPro').then((m) => ({ default: m.ManagerPro })));
const PlayerVip = lazy(() => import('./pages/PlayerVip').then((m) => ({ default: m.PlayerVip })));
const PlayerVipLanding = lazy(() =>
  import('./pages/PlayerVipLanding').then((m) => ({ default: m.PlayerVipLanding })),
);
const PlayerVipVerify = lazy(() =>
  import('./pages/PlayerVipVerify').then((m) => ({ default: m.PlayerVipVerify })),
);
const ManagerMessages = lazy(() => import('./pages/ManagerMessages').then((m) => ({ default: m.ManagerMessages })));
const ManagerAmigos = lazy(() => import('./pages/ManagerAmigos').then((m) => ({ default: m.ManagerAmigos })));
const ManagerScouts = lazy(() => import('./pages/ManagerScouts').then((m) => ({ default: m.ManagerScouts })));
const ManagerScoutsPlayer = lazy(() => import('./pages/ManagerScoutsPlayer').then((m) => ({ default: m.ManagerScoutsPlayer })));
const Config = lazy(() => import('./pages/Config').then((m) => ({ default: m.Config })));
const HowToPlay = lazy(() => import('./pages/HowToPlay').then((m) => ({ default: m.HowToPlay })));
const RankingFull = lazy(() => import('./pages/RankingFull').then((m) => ({ default: m.RankingFull })));
const PvpStandings = lazy(() => import('./pages/PvpStandings').then((m) => ({ default: m.PvpStandings })));
const AdminDashboard = lazy(() =>
  import('./admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);
const AdminTestesHub = lazy(() =>
  import('./admin/AdminTestesHub').then((m) => ({ default: m.AdminTestesHub })),
);
const AdminBetaTesters = lazy(() =>
  import('./admin/AdminBetaTesters').then((m) => ({ default: m.AdminBetaTesters })),
);
const RedeemInvite = lazy(() =>
  import('./pages/RedeemInvite').then((m) => ({ default: m.RedeemInvite })),
);
const Login = lazy(() => import('./pages/Login').then((m) => ({ default: m.Login })));
const Cadastro = lazy(() => import('./pages/Cadastro').then((m) => ({ default: m.Cadastro })));

/** Endereço antigo em PT → o novo em EN, levando o código/@ e a query junto. */
function EnderecoAntigo({ para }: { para: string }) {
  const { param } = useParams<{ param?: string }>();
  const { search } = useLocation();
  return <Navigate to={`${para}${param ? `/${encodeURIComponent(param)}` : ''}${search}`} replace />;
}
const ResetPassword = lazy(() => import('./pages/ResetPassword').then((m) => ({ default: m.ResetPassword })));
const AdminLogin = lazy(() => import('./pages/AdminLogin').then((m) => ({ default: m.AdminLogin })));
const Muro = lazy(() => import('./pages/Muro'));
const Segura = lazy(() => import('./pages/Segura'));
const ReferralLanding = lazy(() => import('./pages/ReferralLanding').then((m) => ({ default: m.ReferralLanding })));
const ConviteExpansao = lazy(() => import('./pages/ConviteExpansao'));

function RequireAdmin() {
  const [isValid, setIsValid] = useState<boolean | null>(null);

  useEffect(() => {
    const checkSession = async () => {
      // 1) Sessão do painel (login /admin/login via admin_panel_users).
      const session = await loadAdminPanelSession();
      if (session !== null) { setIsValid(true); return; }
      // 2) OU já logado no JOGO com um e-mail admin — abre o painel sem exigir
      //    a senha separada do painel. A segurança real das ações continua
      //    server-side (requireAdminToken) e no DB (is_admin/RLS).
      const gameAdmin = await isGameSessionAdmin();
      setIsValid(gameAdmin);
    };
    void checkSession();
  }, []);

  if (isValid === null) {
    return <RouteFallback />;
  }

  if (!isValid) {
    return <Navigate to="/admin/login" replace />;
  }

  return <Outlet />;
}

function RequireRegistration() {
  const hasProfile = useGameStore((s) => !!s.userSettings?.managerProfile);
  const hasSquad = useGameStore((s) => Object.keys(s.players ?? {}).length > 0);
  const managerEmail = useGameStore((s) => s.userSettings?.managerProfile?.email);
  const dispatch = useGameDispatch();

  // OLEFOOT PYTHON MODE — registra presença + tick de consequências expiradas
  useEffect(() => {
    if (!managerEmail) return;
    dispatch({ type: 'RECORD_CHECK_IN', managerId: managerEmail });
    dispatch({ type: 'TICK_CONSEQUENCES' });
  }, [managerEmail, dispatch]);

  const registered = isDevRegistrationBypassed() || hasProfile;
  if (!registered) {
    guardarSalaPendente(window.location.pathname);
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

/**
 * [2026-05-18] Guard relaxado.
 *
 * Antes redirecionava TODA rota interna pra `/` quando `players === {}`.
 * Problema: enquanto a hidratação do Supabase manager_squad ainda não
 * chegou, o user clicava em qualquer botão do menu e VOLTAVA pra Home
 * silenciosamente — parecia que "nada funcionava".
 *
 * Agora só bloqueia se o manager NÃO TIVER perfil (ou seja, usuário
 * realmente não-logado). Páginas internas já tratam empty squad
 * defensivamente (mostram estado vazio + CTA pra completar cerimônia).
 */
function RequireSquad() {
  const hasProfile = useGameStore((s) => !!s.userSettings?.managerProfile);
  if (!hasProfile && !isDevRegistrationBypassed()) return <Navigate to="/" replace />;
  return <Outlet />;
}

function RedirectIfRegistered() {
  /** Só perfil real — em dev o bypass atua só em `RequireRegistration`, para `/login` e `/cadastro` continuarem testáveis. */
  const registered = useGameStore((s) => !!s.userSettings?.managerProfile);
  // Quem chegou por um convite de expansão volta PRO CONVITE depois de entrar,
  // não pro jogo — senão o convite se perde no login e ninguém descobre.
  if (registered) return <Navigate to={destinoAposEntrar()} replace />;
  return (
    <Suspense fallback={<RouteFallback />}>
      <Outlet />
    </Suspense>
  );
}

function GameShell() {
  return (
    <Layout>
      <Suspense fallback={<RouteFallback />}>
        <Outlet />
      </Suspense>
      <CerimoniaDaMedalha />
      <LevaDoMuro />
    </Layout>
  );
}

function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-white/60">
      {L('Carregando…', 'Loading…')}
    </div>
  );
}

function MatchQuickErrorFallback({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
  console.error('MatchQuick Error:', error);
  // VERSÃO NOVA NO AR (14/12): a aba aberta antes do deploy pede um arquivo que não existe mais. Não é erro da partida:
  // recarrega sozinho (uma vez por minuto) e, se não der, pede pra recarregar — sem a pilha técnica na cara do manager.
  const versaoNova = isChunkLoadError(error);
  useEffect(() => { if (versaoNova) recarregarPorVersaoNova(error); }, [versaoNova, error]);
  if (versaoNova) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 py-16 text-center">
        <p className="font-display text-sm font-bold uppercase tracking-wider text-neon-yellow">{L('Saiu uma versão nova do jogo', 'A new version of the game is out')}</p>
        <p className="max-w-md text-sm text-white/70">{L('Recarregue a página pra entrar na partida.', 'Reload the page to join the match.')}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-2 rounded bg-neon-yellow px-6 py-2 font-display text-xs font-bold uppercase tracking-wider text-black hover:bg-white transition-colors"
        >
          {L('Recarregar', 'Reload')}
        </button>
      </div>
    );
  }
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <p className="font-display text-sm font-bold uppercase tracking-wider text-red-500">{L('Erro na Partida Rápida', 'Quick Match error')}</p>
      <pre className="max-w-2xl overflow-auto rounded bg-black/50 p-4 text-left text-xs text-white/80">
        {error.message}
        {'\n\n'}
        {error.stack}
      </pre>
      <button
        onClick={resetErrorBoundary}
        className="mt-4 rounded bg-neon-yellow px-6 py-2 font-display text-xs font-bold uppercase tracking-wider text-black hover:bg-white transition-colors"
      >
        {L('Tentar novamente', 'Try again')}
      </button>
      <a
        href="/"
        className="text-sm text-white/60 hover:text-neon-yellow transition-colors"
      >
        {L('← Voltar para Home', '← Back to Home')}
      </a>
    </div>
  );
}

function GlobalSchedulerMount() {
  useGlobalRoundScheduler();
  useGlobalPlayoffScheduler();
  useAutoRegisterGlobalLeague();
  useGlobalLeagueMilestoneRewards();
  useGlobalLeagueCrowdSync();
  useGlobalConsequencesSync();
  useRecoverOrphanManager();
  return null;
}

/**
 * Bug fix: tela preta na 1ª carga.
 * Boundary raiz pra capturar qualquer erro não tratado (ChunkLoadError,
 * ReferenceError em hot path, etc.). Mostra mensagem visível com botão
 * "Recarregar" — substitui o branco/preto que o React produz quando a
 * árvore desmonta sem fallback.
 */
function RootErrorFallback({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
  console.error('[RootErrorBoundary]', error);
  const isChunkErr =
    /Failed to fetch dynamically imported module/i.test(error.message)
    || /Loading chunk/i.test(error.message)
    || /ChunkLoadError/i.test(error.message)
    || error.name === 'ChunkLoadError';
  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-5 px-6 text-center"
      style={{ background: 'var(--color-deep-black, #0D0D0D)' }}
    >
      <div
        className="font-display font-black uppercase"
        style={{ color: 'var(--color-neon-yellow, #FDE100)', fontSize: 'clamp(24px, 5vw, 36px)', letterSpacing: '0.04em' }}
      >
        {isChunkErr ? L('Atualizando o jogo', 'Updating the game') : L('Algo deu errado', 'Something went wrong')}
      </div>
      <p
        className="max-w-md leading-relaxed"
        style={{ color: 'rgba(255,255,255,0.72)', fontFamily: 'var(--font-ui)', fontSize: '14px' }}
      >
        {isChunkErr
          ? L('Estamos a carregar a versão mais recente. Recarrega a página pra continuar.', 'Loading the latest version. Reload the page to continue.')
          : L('Recarrega a página. Se persistir, contacta o suporte.', 'Reload the page. If it persists, contact support.')}
      </p>
      <button
        type="button"
        onClick={() => {
          resetErrorBoundary();
          if (typeof window !== 'undefined') window.location.reload();
        }}
        className="btn-primary"
      >
        <span className="btn-primary-inner">{L('Recarregar', 'Reload')}</span>
      </button>
      {!isChunkErr && (
        <details className="mt-3 max-w-md text-left" style={{ color: 'rgba(255,255,255,0.45)', fontSize: '11px' }}>
          <summary className="cursor-pointer">{L('Detalhes técnicos', 'Technical details')}</summary>
          <pre className="mt-2 overflow-auto rounded bg-black/40 p-3 text-[10px]">{error.message}</pre>
        </details>
      )}
    </div>
  );
}

function GlobalLeagueHydrator() {
  const dispatch = useGameDispatch();
  useEffect(() => {
    let cancelled = false;

    const rehydrate = async () => {
      const remote = await loadGlobalLeagueFromSupabase();
      if (cancelled || !remote) return;
      dispatch({ type: 'HYDRATE_GLOBAL_LEAGUE_MVP', payload: remote });
    };

    void rehydrate();
    const unsubscribe = subscribeGlobalLeagueChanges(() => {
      void rehydrate();
    });

    // A liga agora exige sessão (migration 20260717170000). Sem isto, quem
    // abrisse o app deslogado e entrasse depois ficaria com a liga vazia até
    // dar F5 — o rehydrate só rodava no mount.
    const sb = getSupabase();
    // (F7 ciclo 3: fora do callback — chamar o Supabase DENTRO do onAuthStateChange segura o lock da sessão e trava a
    // próxima chamada; em produção a 1ª entrada parava em "Preparando o time". A doc do Supabase manda adiar.)
    const authSub = sb?.auth.onAuthStateChange((_e, session) => {
      if (session?.user) setTimeout(() => { if (!cancelled) void rehydrate(); }, 0);
    });

    return () => {
      cancelled = true;
      unsubscribe();
      authSub?.data.subscription.unsubscribe();
    };
  }, [dispatch]);
  return null;
}

export default function App() {
  // FASE 7 (09/12): acorda o servidor da partida (Render grátis) assim que o app abre.
  useEffect(() => { despertarServidor(); }, []);
  useEffect(() => {
    console.log(`
%c🚀 Hey Hacker 👋
%c
I know you understand much more than me about game development.
If you find this message, it's because I'm not an expert — just one
football lover trying to launch a game to back us to the best
moment of our lives.

Please, contact me to share vulnerabilities.
We are open and truly believe in the power of community.

I created this game by myself using AI tools just to share my IDEA
as a nice MVP. Let's Play Together! ⚽

📧 Contact: contact@olefoot.ai
    `, 'font-size: 16px; font-weight: bold; color: #00ff00;', 'color: #00ff00;');
  }, []);

  return (
    <ErrorBoundary FallbackComponent={RootErrorFallback}>
      <PortaoDoLancamento>
      <GameProvider>
        <Router>
        <SessionGuard />
        <FriendlyChallengeLayer />
        <UserSettingsEffects />
        <WorldClock />
        <GlobalLeagueHydrator />
        <GlobalSchedulerMount />
        <OnboardingCeremony />
        <FundacaoGate />
        <ManagerSquadHydrator />
        <ManagerGameStateHydrator />
        <OlefootPythonModeHydrator />
        <PersistenceGuard />
        <ReferralExpSync />
        <PlatformDataHydrator />
        <GenesisCatalogPortraitsHydrate />
        <GenesisTestSquadsHydrate />
        <EmergencyTransferWindow />
        <ScrollToTop />
        <Routes>
          <Route
            path="/admin/login"
            element={
              <Suspense fallback={<RouteFallback />}>
                <AdminLogin />
              </Suspense>
            }
          />
          <Route
            path="/design-system"
            element={
              <Suspense fallback={<RouteFallback />}>
                <DesignSystemShowcase />
              </Suspense>
            }
          />
          <Route element={<RequireAdmin />}>
            <Route
              path="/admin/player-lab"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <PlayerLab />
                </Suspense>
              }
            />
            <Route
              path="/admin"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <AdminDashboard />
                </Suspense>
              }
            />
            <Route
              path="/admin/testes"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <AdminTestesHub />
                </Suspense>
              }
            />
            <Route
              path="/admin/beta-testers"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <AdminBetaTesters />
                </Suspense>
              }
            />
          </Route>
          <Route
            path="/redeem"
            element={
              <Suspense fallback={<RouteFallback />}>
                <RedeemInvite />
              </Suspense>
            }
          />
          <Route element={<RedirectIfRegistered />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Cadastro />} />
            {/* Página PÚBLICA do $OLEFOOT — contrato, baldes, pré-venda. */}
            <Route path="/token" element={<TokenPage />} />
            <Route path="/register/:inviteCode" element={<Cadastro />} />
          </Route>
          {/* Endereços antigos em PT: links já enviados continuam valendo. */}
          <Route path="/cadastro" element={<EnderecoAntigo para="/register" />} />
          <Route path="/cadastro/:param" element={<EnderecoAntigo para="/register" />} />
          <Route path="/convite-expansao/:param" element={<EnderecoAntigo para="/invite" />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          {/* CONVITE DE EXPANSÃO — público de propósito: quem clica ainda não
              logou e precisa ver de quem é o convite ANTES de criar conta.
              Fora do RedirectIfRegistered, porque quem JÁ tem conta é
              justamente o caso principal: o login é o mesmo de sempre. */}
          <Route
            path="/invite/:username"
            element={
              <Suspense fallback={<RouteFallback />}>
                <ConviteExpansao />
              </Suspense>
            }
          />
          {/* /carteira mandava pra FORA do jogo, pra OLEWALLET. A porta agora é a
              aba DEX da carteira; link salvo cai nela, não em 404. */}
          <Route path="/carteira" element={<Navigate to="/wallet/dex" replace />} />
          {/* PLAYERVIP — cockpit standalone da lenda (auth própria por link mágico, sem GameShell). */}
          <Route
            path="/playervip"
            element={
              <Suspense fallback={<RouteFallback />}>
                <PlayerVip />
              </Suspense>
            }
          />
          {/* PLAYERVIP — o filme da lenda (Partida Viva, Fase 8): o atleta pode não ter
              clube no jogo, então fica fora do RequireRegistration. Antes da vitrine
              (/playervip/filme não pode ser lido como handle). */}
          <Route
            path="/playervip/filme/:idNuvem"
            element={
              <Suspense fallback={<RouteFallback />}>
                <FilmeDaLenda />
              </Suspense>
            }
          />
          {/* Motor de Posses, Fase 4 — LENDA COMO AGENTE: o atleta assume os lances da lenda
              (as escolhas dele viram as da lenda). Fora do RequireRegistration, como o filme. */}
          <Route
            path="/playervip/arena/:idNuvem"
            element={
              <Suspense fallback={<RouteFallback />}>
                <ArenaDoLance />
              </Suspense>
            }
          />
          {/* PLAYERVIP VERIFY — link mágico no NOSSO domínio (antes da vitrine:
              /playervip/verify não pode ser lido como handle). Pessoal e uso único. */}
          <Route
            path="/playervip/verify"
            element={
              <Suspense fallback={<RouteFallback />}>
                <PlayerVipVerify />
              </Suspense>
            }
          />
          <Route
            path="/playervip/verify/:handle"
            element={
              <Suspense fallback={<RouteFallback />}>
                <PlayerVipVerify />
              </Suspense>
            }
          />
          {/* PLAYERVIP LANDING — vitrine pública por handle (link de convite viral). */}
          {/* O link público do Palhinha é a homenagem dele: abre sem conta e não vende nada. */}
          <Route path="/playervip/palhinha" element={<Suspense fallback={<RouteFallback />}><div className="rua-grao min-h-dvh bg-asfalto-27 pt-3.5"><Legend slug="palhinha" /></div></Suspense>} />
          <Route
            path="/playervip/:handle"
            element={
              <Suspense fallback={<RouteFallback />}>
                <PlayerVipLanding />
              </Suspense>
            }
          />
          {/* 9 DE RESPEITO — o Muro e o desafio por link: funcionam sem conta (docs/HISTORIA.md). */}
          <Route path="/muro" element={<Suspense fallback={<RouteFallback />}><Muro /></Suspense>} />
          <Route path="/segura" element={<Suspense fallback={<RouteFallback />}><Segura /></Suspense>} />
          <Route path="/segura/:minutos" element={<Suspense fallback={<RouteFallback />}><Segura /></Suspense>} />
          <Route element={<RequireRegistration />}>
            {/* O painel de expansão entrou na carteira (NETWORK). O convite que
                já circula e a OLEWALLET ainda apontam pra cá. */}
            <Route path="/expansao" element={<Navigate to="/wallet/network" replace />} />
            {/* Fundação do Clube: tela cheia, fora do shell (sem nav). */}
            <Route path="/fundacao" element={<Suspense fallback={<RouteFallback />}><Fundacao /></Suspense>} />
            <Route path="/fundacao/elenco" element={<Suspense fallback={<RouteFallback />}><FundacaoElenco /></Suspense>} />
            <Route path="/fundacao/estreia" element={<Suspense fallback={<RouteFallback />}><FundacaoEstreia /></Suspense>} />
            <Route element={<GameShell />}>
              <Route path="/" element={<Home />} />

            <Route element={<RequireSquad />}>
            {/* Hub pages */}
            <Route path="/clube" element={<ClubHub />} />
            {/* LIGAS (fundador, 10/12): o menu que junta todas as competições + troféus, conquistas e badges. */}
            <Route path="/ligas" element={<Ligas />} />
            <Route path="/competicao" element={<Navigate to="/ligas" replace />} />
            <Route path="/mercado" element={<MarketHub />} />
            <Route path="/ajuda" element={<HelpHub />} />

            {/* Clube subpages */}
            <Route path="/clube/elenco" element={<Team />} />
            {/* CREATE YOUR PLAYER (docs/CREATE-YOUR-PLAYER.md): o jogador com o rosto do manager, gerado no aparelho. */}
            <Route path="/criar-jogador" element={<CriarJogador />} />
            <Route path="/clube/uniforme" element={<ClubeUniforme />} />
            <Route path="/clube/valores" element={<TeamValores />} />
            <Route path="/clube/treino" element={<TeamTraining />} />
            <Route path="/clube/staff" element={<TeamStaff />} />
            <Route path="/coach/chat" element={<CoachChat />} />
            <Route path="/clube/academia" element={<YouthProspects />} />
            <Route path="/clube/estruturas" element={<City />} />

            {/* Competição subpages */}
            <Route path="/competicao/ligas" element={<Leagues />} />
            <Route path="/rewards" element={<PremiumLeagues />} />
            <Route path="/rewards/:leagueSlug" element={<PremiumLeagues />} />
            <Route path="/premiadas" element={<Navigate to="/rewards" replace />} />
            <Route path="/competicao/calendario" element={<CalendarPage />} />
            <Route path="/competicao/ranking" element={<RankingFull />} />
            <Route path="/competicao/standings" element={<PvpStandings />} />

            {/* Mercado subpages */}
            <Route path="/legends-cup" element={<LegendsCup />} />
            <Route path="/mercado/transfer" element={<Transfer />} />
            {/* Exchange (câmbio EXP↔BRO) removido em 2026-08-01 — link salvo cai no Mercado. */}
            <Route path="/mercado/exchange" element={<Navigate to="/mercado" replace />} />
            <Route path="/mercado/leiloes" element={<LiveAuctionsPage />} />
            <Route path="/mercado/vivo" element={<MercadoVivo />} />
            <Route path="/mercado/loja" element={<Store />} />

            {/* Manager subpages */}
            <Route path="/manager" element={<Manager />} />
            <Route path="/manager/mensagens" element={<ManagerMessages />} />
            {/* O plano de marketing antigo (ativação R$ 125, carreira com bônus em
                dólar, comissão 5% em 3 níveis, marcos em EXP) foi cancelado pelo
                fundador em 2026-09-30. Do /manager/network ficou só a amizade. */}
            <Route path="/manager/amigos" element={<ManagerAmigos />} />
            <Route path="/manager/network" element={<Navigate to="/manager/amigos" replace />} />
            <Route path="/manager/career" element={<Navigate to="/wallet/network" replace />} />
            <Route path="/manager/scouts" element={<ManagerScouts />} />
            <Route path="/manager/scouts/player/:playerId" element={<ManagerScoutsPlayer />} />
            <Route path="/manager/pro" element={<ManagerPro />} />
            <Route path="/manager/missoes" element={<Missions />} />
            <Route path="/manager/carreira" element={<Carreira />} />
            <Route path="/manager/medalhas" element={<Medalhas />} />
            <Route path="/historia" element={<Historia />} />
            <Route path="/album" element={<Album />} />
            <Route path="/clube/elenco-vivo" element={<ElencoVivo />} />
            <Route path="/clube/conselho" element={<Conselho />} />
            <Route path="/eventos" element={<PasseEEventos />} />
            <Route path="/manager/liga-dos-amigos" element={<LigaDosAmigos />} />
            <Route path="/manager/config" element={<Config />} />

            {/* Ajuda subpages */}
            <Route path="/ajuda/como-jogar" element={<HowToPlay />} />

            {/* Wallet — a porta única do dinheiro.
                  /wallet          SPOT: BRO, EXP e VERBA
                  /wallet/dex      DEX: OLEWALLET e posição de OLEFOOT
                  /wallet/network  expansão, equiparação e indicação */}
            <Route path="/wallet" element={<Wallet />} />
            <Route path="/wallet/dex" element={<DexTab />} />
            <Route path="/wallet/network" element={<NetworkTab />} />
            <Route path="/wallet/colecao" element={<CollectionTab />} />
            <Route path="/wallet/extract" element={<ExtractTab />} />
            <Route path="/wallet/referrals" element={<Navigate to="/wallet/network" replace />} />

            {/* Redirects - URLs antigas → novas */}
            {/* OLEXP e GAT removidos (2026-07-16) — link salvo cai na Wallet, não em 404. */}
            <Route path="/wallet/olexp" element={<Navigate to="/wallet" replace />} />
            <Route path="/wallet/gat" element={<Navigate to="/wallet" replace />} />
            <Route path="/team" element={<Navigate to="/clube/elenco" replace />} />
            <Route path="/team/tatica" element={<Navigate to="/clube/elenco" replace />} />
            <Route path="/team/treino" element={<Navigate to="/clube/treino" replace />} />
            <Route path="/team/staff" element={<Navigate to="/clube/staff" replace />} />
            <Route path="/city" element={<Navigate to="/clube/estruturas" replace />} />
            <Route path="/city/youth-prospects" element={<Navigate to="/clube/academia" replace />} />
            <Route path="/transfer" element={<Navigate to="/mercado/transfer" replace />} />
            <Route path="/transfer/exchange" element={<Navigate to="/mercado" replace />} />
            <Route path="/store" element={<Navigate to="/mercado/loja" replace />} />
            <Route path="/leagues" element={<Navigate to="/competicao/ligas" replace />} />
            <Route path="/calendar" element={<Navigate to="/competicao/calendario" replace />} />
            <Route path="/ranking" element={<Navigate to="/competicao/ranking" replace />} />
            <Route path="/missions" element={<Navigate to="/manager/missoes" replace />} />
            <Route path="/config" element={<Navigate to="/manager/config" replace />} />
            <Route path="/how-to-play" element={<Navigate to="/ajuda/como-jogar" replace />} />
            <Route path="/profile" element={<Navigate to="/manager" replace />} />

            {/* Match pages (mantém estrutura atual) */}
            <Route path="/legend/:id" element={<Legend />} />
            <Route path="/legend" element={<Legend />} />
            <Route path="/matchday/preview" element={<MatchdayPreview />} />
            {/* Laboratórios internos — SÓ em dev. Iam pra produção navegáveis
                por qualquer jogador logado (10 rotas). `false` é ignorado pelo
                createRoutesFromChildren do react-router, então o gate é seguro. */}
            {import.meta.env.DEV && (
              <>
                <Route path="/dev/penalty-preview" element={<PenaltyPreview />} />
                <Route path="/dev/disputa" element={<DisputaPreview />} />
                <Route path="/dev/criar-jogador-teste" element={<CriarJogadorTeste />} />
                <Route path="/dev/semelhanca" element={<Semelhanca />} />
                <Route path="/dev/criar-jogador" element={<CriarJogador />} />
                <Route path="/dev/setpiece-preview" element={<SetPiecePreview />} />
                <Route path="/dev/legacy-card" element={<LegacyCardPreview />} />
                <Route path="/dev/ceremony-preview" element={<CeremonyPreview />} />
              </>
            )}
            {/* Motores antigos e laboratórios aposentados (SMART-PROFILE, Fase 0, 05/10/2026). */}
            <Route path="/match/legacy" element={<Navigate to="/match/quick" replace />} />
            <Route path="/match" element={<LiveMatch />} />
            <Route path="/match/auto" element={<Navigate to="/match/quick" replace />} />
            <Route
              path="/match/quick"
              element={
                <ErrorBoundary
                  FallbackComponent={MatchQuickErrorFallback}
                  onReset={() => window.location.href = '/match/quick'}
                >
                  <MatchQuick />
                </ErrorBoundary>
              }
            />
            {/* LEGACY CLASSIC: a partida só no painel (docs/match-engine/LEGACY-BETA-PLANO.md §3) */}
            <Route
              path="/match/classic"
              element={
                <ErrorBoundary
                  FallbackComponent={MatchQuickErrorFallback}
                  onReset={() => window.location.href = '/match/classic'}
                >
                  <MatchClassic />
                </ErrorBoundary>
              }
            />
            {/* PARTIDA VIVA (beta): a Partida Rápida vista em campo — docs/PARTIDA-VIVA-PLANO.md */}
            <Route
              path="/match/ao-vivo"
              element={
                <ErrorBoundary
                  FallbackComponent={MatchQuickErrorFallback}
                  onReset={() => window.location.href = '/match/quick'}
                >
                  <MatchAoVivo />
                </ErrorBoundary>
              }
            />
            {/* PARTIDA VIVA — Fase 6: o filme da partida (reassistir + Câmera do Craque) */}
            {/* LEGACY LEAGUE — a liga da Partida Viva (só no modo LEGACY) */}
            <Route path="/legacy-league" element={<LegacyLeague />} />
            <Route path="/match/filme" element={<FilmeDaPartida />} />
            <Route path="/match/filme/:id" element={<FilmeDaPartida />} />
            <Route path="/match/filme/s/:idNuvem" element={<FilmeDaPartida />} />
            {/* Motor de Posses, Fase 4 — o filme como arena: assumir o lance */}
            <Route path="/match/arena" element={<ArenaDoLance />} />
            <Route path="/match/arena/:idNuvem" element={<ArenaDoLance />} />
            {/* CRIAR PARTIDA (14/12): o duelo ao vivo entre dois managers (docs/CRIAR-PARTIDA.md) */}
            <Route path="/match/criar" element={<CriarPartida />} />
            <Route path="/match/sala/:codigo" element={<CriarPartida />} />
            <Route path="/match/quick-plan-preview" element={<QuickPlanPreview />} />
            <Route path="/liga-ole" element={<LigaOle />} />
            {/* PÊNALTI bloqueado — "em breve" (fundador, 10/12: vai mudar). Volta trocando por <MatchPenaltyV2 />. */}
            <Route path="/match/penalty" element={<Navigate to="/" replace />} />
            {/* Pênalti V1 aposentado — redireciona pra versão atual. */}
            <Route path="/match/penalty-legacy" element={<Navigate to="/match/penalty" replace />} />
            <Route path="/match/penalty-v2" element={<Navigate to="/match/penalty" replace />} />
            <Route path="/match/global" element={<MatchGlobal />} />
            <Route path="/match/global/history" element={<GlobalLeagueHistory />} />
            <Route path="/match/global/all-time" element={<GlobalLeagueAllTime />} />
            <Route path="/ligas-locais" element={<Navigate to="/ligas" replace />} />
            <Route path="/match/global/club/:teamId" element={<GlobalLeagueClubProfile />} />
            {/* OLEFOOT LIGA mockada (Flamengo/Palmeiras/...) deletada em 2026-05-18 — manter apenas Liga Global com managers reais. Redireciona pra /match/global. */}
            <Route path="/match/olefoot-liga" element={<Navigate to="/match/global" replace />} />
            <Route path="/liga-global/registro" element={<GlobalLeagueRegistration />} />
            <Route path="/liga-global/playoffs" element={<GlobalLeaguePlayoffs />} />
            <Route path="/liga-global/hoje" element={<GlobalLeagueDaily />} />
            <Route path="/postgame" element={<Postgame />} />
            </Route>{/* /RequireSquad */}
            </Route>{/* /GameShell */}
            {/* Fullscreen match modes — sem GameShell (sem nav global) */}
          </Route>
          {import.meta.env.DEV && (
            <>
              <Route
                path="/dev/3d"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <Lab3d />
                  </Suspense>
                }
              />
              <Route
                path="/dev/partida-inteira"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <PartidaInteira />
                  </Suspense>
                }
              />
              <Route
                path="/dev/noite"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <NoiteDeFinal />
                  </Suspense>
                }
              />
              <Route
                path="/dev/3d-partida"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <Lab3dPartida />
                  </Suspense>
                }
              />
              <Route
                path="/dev/player-lab"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <MenuDosLabs /><div style={{ paddingTop: ALTURA_DO_MENU }}><PlayerLab /></div>
                  </Suspense>
                }
              />
              <Route
                path="/dev/corpo"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <MenuDosLabs /><div style={{ paddingTop: ALTURA_DO_MENU }}><CorpoAntesDepois /></div>
                  </Suspense>
                }
              />
              <Route
                path="/dev/movimento"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <MenuDosLabs /><div style={{ paddingTop: ALTURA_DO_MENU }}><MovimentoLab /></div>
                  </Suspense>
                }
              />
              <Route
                path="/dev/digital"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <MenuDosLabs /><div style={{ paddingTop: ALTURA_DO_MENU }}><Lab3dDigital /></div>
                  </Suspense>
                }
              />
              <Route
                path="/dev/uika"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <LabUika />
                  </Suspense>
                }
              />
              <Route
                path="/dev/earnings"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <Layout>
                      <EarningsPreview />
                    </Layout>
                  </Suspense>
                }
              />
              <Route
                path="/dev/network"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <Layout>
                      <NetworkPreview />
                    </Layout>
                  </Suspense>
                }
              />
              <Route
                path="/dev/home-volt2"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <HomeVolt2Preview />
                  </Suspense>
                }
              />
            </>
          )}
          <Route
            path="/:inviteCode"
            element={
              <Suspense fallback={<RouteFallback />}>
                <ReferralLanding />
              </Suspense>
            }
          />
          {/* Endereço que não existe volta para o início: sem isto a tela ficava preta. */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Router>
      </GameProvider>
      </PortaoDoLancamento>
    </ErrorBoundary>
  );
}
