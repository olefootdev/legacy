/** Aba ELENCO dos olheiros: busca, filtro por setor e uma linha por jogador. */
import { L } from '@/i18n/L';
import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useGameStore } from '@/game/store';
import { overallFromAttributes } from '@/entities/player';
import type { PlayerEntity } from '@/entities/types';
import { useClubConsequences } from '@/hooks/useConsequences';
import { buildSquadOverview } from '@/systems/consequenceViews';
import { cn } from '@/lib/utils';
import { BotaoRua } from '@/components/ui';
import { ScoutPlayerCard } from './ScoutPlayerCard';

const NA_ABERTURA = 8;

type PosFilter = 'all' | 'GK' | 'DEF' | 'MID' | 'ATK';

const POS_GROUPS: Record<Exclude<PosFilter, 'all'>, Set<string>> = {
  GK: new Set(['GK', 'GOL']),
  DEF: new Set(['RB', 'CB', 'LB', 'RWB', 'LWB', 'SW', 'ZAG', 'LD', 'LE']),
  MID: new Set(['CDM', 'CM', 'CAM', 'RM', 'LM', 'MC', 'MD', 'ME', 'MO', 'VOL']),
  ATK: new Set(['RW', 'LW', 'CF', 'ST', 'SS', 'ATA', 'PD', 'PE']),
};

function posInGroup(pos: string, group: Exclude<PosFilter, 'all'>): boolean {
  return POS_GROUPS[group].has(pos);
}

function FilterChip({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn('inline-flex min-h-[48px] shrink-0 items-center gap-2 border-2 px-3.5 font-impact text-[17px] uppercase whitespace-nowrap', active ? 'border-papel text-papel' : 'border-linha text-mudo hover:text-papel')}
    >
      {children}
      {count !== undefined && (
        <span className="text-suave tabular-nums">{count}</span>
      )}
    </button>
  );
}

export function ScoutsPlantelTab() {
  // Visão por jogador calculada LOCALMENTE das consequências ativas do clube.
  const local = useClubConsequences();
  const overview = useMemo(() => buildSquadOverview(local), [local]);
  const players = useGameStore((s) => s.players);
  const playerHealth = useGameStore((s) => s.playerHealth);
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<PosFilter>('all');
  const [todos, setTodos] = useState(false);
  const [hideHealthy, setHideHealthy] = useState(false);

  const entriesById = useMemo(() => {
    const map = new Map<string, (typeof overview.players)[number]>();
    for (const e of overview.players) map.set(e.player_id, e);
    return map;
  }, [overview]);

  const sortedIds = useMemo(() => {
    if (!players) return [] as string[];
    const allPlayers = Object.values(players) as PlayerEntity[];

    const filtered = allPlayers.filter((p) => {
      if (!p) return false;
      if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (posFilter !== 'all' && !posInGroup(p.pos, posFilter)) return false;
      if (hideHealthy) {
        const entry = entriesById.get(p.id);
        const out = playerHealth?.[p.id]?.outForMatches ?? 0;
        if (!entry?.is_unavailable && out === 0 && (entry?.active_count ?? 0) === 0) {
          return false;
        }
      }
      return true;
    });

    filtered.sort((a, b) => {
      const ea = entriesById.get(a.id);
      const eb = entriesById.get(b.id);
      const ua = (ea?.is_unavailable ?? (playerHealth?.[a.id]?.outForMatches ?? 0) > 0) ? 1 : 0;
      const ub = (eb?.is_unavailable ?? (playerHealth?.[b.id]?.outForMatches ?? 0) > 0) ? 1 : 0;
      if (ua !== ub) return ub - ua;
      const aa = ea?.alerts ?? 0;
      const ab = eb?.alerts ?? 0;
      if (aa !== ab) return ab - aa;
      return overallFromAttributes(b.attrs, b.pos) - overallFromAttributes(a.attrs, a.pos);
    });

    return filtered.map((p) => p.id);
  }, [players, search, posFilter, hideHealthy, entriesById, playerHealth]);

  const totalCount = players ? Object.keys(players).length : 0;

  // Counters por grupo
  const groupCounts = useMemo(() => {
    if (!players) return { GK: 0, DEF: 0, MID: 0, ATK: 0 };
    const arr = Object.values(players) as PlayerEntity[];
    return {
      GK: arr.filter((p) => p && posInGroup(p.pos, 'GK')).length,
      DEF: arr.filter((p) => p && posInGroup(p.pos, 'DEF')).length,
      MID: arr.filter((p) => p && posInGroup(p.pos, 'MID')).length,
      ATK: arr.filter((p) => p && posInGroup(p.pos, 'ATK')).length,
    };
  }, [players]);

  if (totalCount === 0) {
    return (
      <div className="flex flex-col items-start gap-4 py-2">
        <p className="font-voz text-[26px] leading-none text-papel">{L('Elenco vazio.', 'Empty squad.')}</p>
        <BotaoRua to="/mercado">{L('Contratar', 'Sign players')}</BotaoRua>
      </div>
    );
  }

  return (
    <section aria-label={L('Elenco completo', 'Full squad')} className="space-y-4">
      {/* ── Busca ─────────────────────────────────────────────── */}
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-mudo" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={L('Buscar jogador', 'Search player')}
          aria-label={L('Buscar jogador', 'Search player')}
          className="min-h-[52px] w-full border-2 border-linha bg-concreto pl-11 pr-3 text-[17px] text-papel outline-none placeholder:text-mudo focus:border-rua"
        />
      </div>

      {/* ── Filtros pílula ────────────────────────────────────── */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        <FilterChip active={posFilter === 'all'} onClick={() => setPosFilter('all')} count={totalCount}>
          {L('Todos', 'All')}
        </FilterChip>
        <FilterChip active={posFilter === 'GK'} onClick={() => setPosFilter('GK')} count={groupCounts.GK}>
          {L('Gol', 'GK')}
        </FilterChip>
        <FilterChip active={posFilter === 'DEF'} onClick={() => setPosFilter('DEF')} count={groupCounts.DEF}>
          {L('Defesa', 'Defence')}
        </FilterChip>
        <FilterChip active={posFilter === 'MID'} onClick={() => setPosFilter('MID')} count={groupCounts.MID}>
          {L('Meio', 'Midfield')}
        </FilterChip>
        <FilterChip active={posFilter === 'ATK'} onClick={() => setPosFilter('ATK')} count={groupCounts.ATK}>
          {L('Ataque', 'Attack')}
        </FilterChip>
        <FilterChip active={hideHealthy} onClick={() => setHideHealthy(!hideHealthy)}>
          {L('Com efeito', 'Affected')}
        </FilterChip>
      </div>

      {/* ── Lista ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {sortedIds.slice(0, todos ? undefined : NA_ABERTURA).map((id) => (
          <ScoutPlayerCard key={id} playerId={id} squadEntry={entriesById.get(id)} />
        ))}
      </div>
      {!todos && sortedIds.length > NA_ABERTURA ? (
        <BotaoRua variante="contorno" className="w-full" onClick={() => setTodos(true)}>{L(`Ver todos (${sortedIds.length})`, `See all (${sortedIds.length})`)}</BotaoRua>
      ) : null}
      {sortedIds.length === 0 ? <p className="py-3 text-[16px] text-suave">{L('Ninguém nesse filtro.', 'Nobody in this filter.')}</p> : null}
    </section>
  );
}
