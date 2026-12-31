import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search, Star, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGameStore } from '@/game/store';
import type { LeagueScopeRankingEntry } from '@/ranking/leagueScopeRanking';
import { getLeagueScopeRankingEntries } from '@/ranking/leagueScopeRanking';
import { getGlobalLeagueRankingEntries } from '@/ranking/globalLeagueRanking';
import { useRankingFavorites } from '@/ranking/useRankingFavorites';
import { LEAGUE_SCOPE_LABELS } from '@/match/adminLeagues';
import { BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { AbasRua, COLUNA_DA_LIGA, LinhaRua, NumeroRua, RegrasRua } from '@/components/leagues/RuaTabela';
import { L, LOCALE } from '@/i18n/L';

const PER_PAGE = 15;

type RankingTabId = 'mundial' | 'nacional' | 'estadual';

/** Linha da aba Mundial (times reais da Liga Global). Mesma forma da
 *  LeagueScopeRankingEntry + a divisão pra badge. */
type MundialEntry = {
  team: string;
  /** = índice composto (reusa o render da coluna existente). */
  points: number;
  isMe: boolean;
  entryId: string;
  division?: number;
  /** Componentes do índice (pontos + força + engajamento) pro detalhe. */
  breakdown?: { points: number; overall: number; engagement: number };
};
type AnyRankRow = MundialEntry | LeagueScopeRankingEntry;

const TAB_OPTIONS: { id: RankingTabId; label: string }[] = [
  { id: 'mundial', label: L('Mundial', 'World') },
  { id: 'nacional', label: L(LEAGUE_SCOPE_LABELS.national, 'National') },
  { id: 'estadual', label: L(LEAGUE_SCOPE_LABELS.state, 'State') },
];

/**
 * Formata números grandes de forma inteligente:
 * - 1.000.000+ → "10M", "1.5M"
 * - 100.000+ → "100K", "250K"
 * - < 100.000 → "99.999", "1.234"
 */
function formatExpSmart(n: number): string {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return m >= 10 ? `${Math.floor(m)}M` : `${L(m.toFixed(1).replace('.', ','), m.toFixed(1))}M`;
  }
  if (n >= 100_000) {
    return `${Math.floor(n / 1000)}K`;
  }
  return n.toLocaleString(LOCALE, { maximumFractionDigits: 0 });
}

function parseTab(raw: string | null): RankingTabId {
  if (raw === 'estadual' || raw === 'nacional' || raw === 'mundial') return raw;
  return 'mundial';
}

export function RankingFull() {
  const club = useGameStore((s) => s.club);
  const adminLeagues = useGameStore((s) => s.adminLeagues);
  const leagueSeason = useGameStore((s) => s.leagueSeason);
  const favoriteRealTeam = useGameStore((s) => s.userSettings.favoriteRealTeam);
  const globalLeagueMVP = useGameStore((s) => s.globalLeagueMVP);
  const managerProfile = useGameStore((s) => s.userSettings?.managerProfile);
  const { favorites, toggleFavorite } = useRankingFavorites();

  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseTab(searchParams.get('tab'));

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedTeam, setSelectedTeam] = useState<(AnyRankRow & { globalRank: number }) | null>(null);

  useEffect(() => {
    const heart = searchParams.get('heart');
    if (heart !== '1') return;
    const name = favoriteRealTeam?.name?.trim();
    if (name) setSearch(name);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('heart');
        return next;
      },
      { replace: true },
    );
  }, [searchParams, favoriteRealTeam?.name, setSearchParams]);

  // Aba Mundial = times REAIS da Liga Global, ordenados pelo ÍNDICE COMPOSTO
  // (média de pontos da temporada + força + engajamento). O "meu time" casa
  // pelo mesmo critério do resto do app (email do manager).
  const managerId = managerProfile?.email ?? club.id;
  const mundialEntries = useMemo<MundialEntry[]>(() => {
    const real = getGlobalLeagueRankingEntries(globalLeagueMVP?.teams, managerId, club.id);
    if (real.length > 0) {
      return real.map((r) => ({
        team: r.team,
        points: r.score,
        isMe: r.isMe,
        entryId: r.entryId,
        division: r.division,
        breakdown: { points: r.points, overall: r.overall, engagement: r.engagement },
      }));
    }
    // Fallback: liga ainda não carregou → mostra ao menos o próprio clube.
    return [{ team: club.name, points: 0, isMe: true, entryId: club.id }];
  }, [globalLeagueMVP, managerId, club.name, club.id]);

  const nacionalEntries = useMemo(
    () => getLeagueScopeRankingEntries(adminLeagues, 'national', club.name, club.shortName, leagueSeason),
    [adminLeagues, club.name, club.shortName, leagueSeason],
  );

  const estadualEntries = useMemo(
    () => getLeagueScopeRankingEntries(adminLeagues, 'state', club.name, club.shortName, leagueSeason),
    [adminLeagues, club.name, club.shortName, leagueSeason],
  );

  const activeList =
    tab === 'mundial' ? mundialEntries : tab === 'nacional' ? nacionalEntries : estadualEntries;

  type RowWithRank = AnyRankRow & { globalRank: number };

  const withGlobalRank = useMemo<RowWithRank[]>(
    () => activeList.map((row, i) => ({ ...row, globalRank: i + 1 })),
    [activeList],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return withGlobalRank;
    return withGlobalRank.filter((r) => r.team.toLowerCase().includes(q));
  }, [withGlobalRank, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));

  useEffect(() => {
    setPage((p) => Math.min(p, totalPages));
  }, [totalPages]);

  const safePage = Math.min(page, totalPages);
  const pageSlice = useMemo(() => {
    const p = Math.min(page, totalPages);
    const start = (p - 1) * PER_PAGE;
    return filtered.slice(start, start + PER_PAGE);
  }, [filtered, page, totalPages]);

  const setSearchAndResetPage = (v: string) => {
    setSearch(v);
    setPage(1);
  };

  const setTab = (id: RankingTabId) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id === 'mundial') next.delete('tab');
        else next.set('tab', id);
        return next;
      },
      { replace: true },
    );
    setPage(1);
  };

  const fmtValor = (n: number) =>
    tab === 'mundial' ? n.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : formatExpSmart(n);

  // DS 2027: "quanto falta" — distância real do meu time pra linha de cima.
  const meIdx = withGlobalRank.findIndex((r) => r.isMe);
  const meRow = meIdx >= 0 ? withGlobalRank[meIdx] : null;
  const aboveRow = meIdx > 0 ? withGlobalRank[meIdx - 1] : null;
  const gap = meRow && aboveRow ? Math.max(0, Math.round((aboveRow.points - meRow.points) * 10) / 10) : null;

  const paginar = 'grid h-12 w-12 place-items-center border-2 border-papel text-papel hover:bg-papel hover:text-asfalto-27 disabled:pointer-events-none disabled:border-linha disabled:text-fio';

  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo="Ranking"
        linha={
          gap != null && aboveRow ? L(`Faltam ${fmtValor(gap)} para o ${aboveRow.globalRank}º.`, `${fmtValor(gap)} to reach #${aboveRow.globalRank}.`)
            : meIdx === 0 && withGlobalRank.length > 1 ? L('Ninguém na sua frente.', 'Nobody ahead of you.')
              : L('Os melhores times do jogo.', 'The best teams in the game.')
        }
        arte="manager"
        foco="70% 40%"
        voltar="/ligas"
        aside={meRow && withGlobalRank.length > 1 ? <span className="bg-asfalto-27 px-3 py-2.5 font-impact text-[24px] leading-none text-rua">{L(`${meRow.globalRank}º`, `#${meRow.globalRank}`)}</span> : undefined}
      />
      <BotaoRua to="/match/quick" className="min-h-[60px] w-full text-[24px]">{L('Jogar', 'Play')}</BotaoRua>
      <AbasRua ariaLabel="Ranking" ativa={tab} onChange={setTab} abas={TAB_OPTIONS} />

      {(activeList.length > 5 || search) && (
        <div className="relative">
          <Search aria-hidden className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-suave" />
          <input
            value={search}
            onChange={(e) => setSearchAndResetPage(e.target.value)}
            placeholder={L('Buscar time', 'Search team')}
            className="h-12 w-full border-2 border-linha bg-concreto pl-11 pr-3 text-[16px] text-papel placeholder:text-suave focus:border-papel focus:outline-none"
            aria-label={L('Buscar time no ranking', 'Search team in ranking')}
          />
        </div>
      )}

      {pageSlice.length === 0 ? (
        <p className="py-4 text-[16px] text-suave">{search ? L('Nenhum time com esse nome.', 'No team with that name.') : L('Nenhuma liga por aqui ainda.', 'No leagues here yet.')}</p>
      ) : (
        <div className="flex min-w-0 flex-col gap-1.5">
          {pageSlice.map((row) => (
            <LinhaRua
              key={`${row.team}-${row.globalRank}`}
              pos={row.globalRank}
              tom={row.isMe ? 'eu' : row.globalRank === 1 ? 'lider' : 'normal'}
              nome={row.team}
              onClick={() => setSelectedTeam(row)}
              ariaLabel={L(`Detalhes de ${row.team}`, `Details for ${row.team}`)}
              chip={favorites.has(row.team) ? <Star aria-label={L('Favorito', 'Favorite')} className={cn('h-5 w-5 shrink-0', row.isMe ? 'fill-asfalto-27' : 'fill-ouro-27 text-ouro-27')} /> : null}
              valor={fmtValor(row.points)}
            />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3">
          <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label={L('Anterior', 'Previous')} className={paginar}>
            <ChevronLeft aria-hidden className="h-6 w-6" />
          </button>
          <span className="font-impact text-[24px] leading-none text-papel tabular-nums">{safePage}/{totalPages}</span>
          <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} aria-label={L('Próxima página', 'Next page')} className={paginar}>
            <ChevronRight aria-hidden className="h-6 w-6" />
          </button>
        </div>
      )}

      <Dobra titulo={L('Como funciona', 'How it works')}>
        <RegrasRua
          itens={[
            tab === 'mundial'
              ? L('O número vai de 0 a 100: média de pontos, força e quanto você joga.', 'The number runs from 0 to 100: the average of points, strength and how much you play.')
              : tab === 'nacional'
                ? L('Soma dos pontos nas ligas nacionais.', 'Total points in national leagues.')
                : L('Soma dos pontos nas ligas estaduais.', 'Total points in state leagues.'),
            L('Toque num time para ver os números e favoritar.', 'Tap a team to see its numbers and favorite it.'),
          ]}
        />
      </Dobra>

      {/* Ficha do time */}
      {selectedTeam && (
        <div role="dialog" aria-modal="true" aria-label={selectedTeam.team} className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3.5" onClick={() => setSelectedTeam(null)}>
          <div onClick={(e) => e.stopPropagation()} className="flex w-full max-w-md flex-col gap-4 bg-concreto p-4">
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0 font-impact text-[clamp(30px,9vw,44px)] uppercase leading-none text-papel [overflow-wrap:anywhere]">{selectedTeam.team}</span>
              <button type="button" onClick={() => setSelectedTeam(null)} className="grid h-12 w-12 shrink-0 place-items-center text-papel hover:text-rua" aria-label={L('Fechar', 'Close')}>
                <X className="h-6 w-6" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 [&>div]:bg-asfalto-27">
              <NumeroRua rotulo={L('posição', 'position')} valor={L(`${selectedTeam.globalRank}º`, `#${selectedTeam.globalRank}`)} />
              <NumeroRua ouro rotulo={tab === 'mundial' ? L('de 100', 'out of 100') : L('pontos', 'points')} valor={tab === 'mundial' ? fmtValor(selectedTeam.points) : selectedTeam.points.toLocaleString(LOCALE)} />
            </div>
            {'breakdown' in selectedTeam && selectedTeam.breakdown && (
              <div className="grid grid-cols-3 gap-1.5 [&>div]:bg-asfalto-27">
                <NumeroRua rotulo={L('pontos', 'points')} valor={Math.round(selectedTeam.breakdown.points)} />
                <NumeroRua rotulo={L('força', 'strength')} valor={Math.round(selectedTeam.breakdown.overall)} />
                <NumeroRua rotulo={L('presença', 'activity')} valor={Math.round(selectedTeam.breakdown.engagement)} />
              </div>
            )}
            {selectedTeam.globalRank > 1 && withGlobalRank[0] && (
              <p className="text-[16px] text-papel">{L(`Faltam ${fmtValor(withGlobalRank[0].points - selectedTeam.points)} para o líder.`, `${fmtValor(withGlobalRank[0].points - selectedTeam.points)} behind the leader.`)}</p>
            )}
            <BotaoRua variante={favorites.has(selectedTeam.team) ? 'ouro' : 'contorno'} onClick={() => toggleFavorite(selectedTeam.team)} className="w-full">
              <Star aria-hidden className={cn('h-5 w-5', favorites.has(selectedTeam.team) && 'fill-asfalto-27')} />
              {favorites.has(selectedTeam.team) ? L('Favorito', 'Favorite') : L('Favoritar', 'Favorite')}
            </BotaoRua>
          </div>
        </div>
      )}
    </div>
  );
}
