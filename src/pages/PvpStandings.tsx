/**
 * PvpStandings — Liga Rápida e Liga Clássica.
 *
 * Tabela agregada de todos os managers que jogaram Quick/Classic. Pontos
 * conta 3 por vitória, 1 por empate. Desempate: saldo de gols,
 * depois gols pró.
 */
import { useEffect, useState } from 'react';
import { fetchPvpStandings, type PvpStandingRow, type PvpMatchMode } from '@/supabase/pvpMatches';
import { localCrestUrl } from '@/settings/crestUrl';
import { BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { AbasRua, COLUNA_DA_LIGA, LinhaRua, RegrasRua } from '@/components/leagues/RuaTabela';
import { useGameStore } from '@/game/store';
import { L, LOCALE } from '@/i18n/L';

const MODE_LABEL: Record<PvpMatchMode, string> = {
  quick: L('Liga Rápida', 'Quick League'),
  classic: L('Liga Clássica', 'Classic League'),
};

/** Linhas que aparecem sem tocar (mais a sua). */
const TOPO = 15;

export function PvpStandings() {
  const [mode, setMode] = useState<PvpMatchMode>('quick');
  const myClubName = useGameStore((s) => s.club?.name);
  const [rows, setRows] = useState<PvpStandingRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void (async () => {
      const data = await fetchPvpStandings(mode, 100);
      if (cancelled) return;
      setRows(data);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const myIdx = rows.findIndex((r) => !!r.clubName && r.clubName === myClubName);
  const me = myIdx >= 0 ? rows[myIdx] : null;
  const above = myIdx > 0 ? rows[myIdx - 1] : null;
  const gapAbove = me && above ? Math.max(0, above.points - me.points) : null;

  const linha = (row: PvpStandingRow, idx: number) => (
    <LinhaRua
      key={row.userId}
      pos={row.rank}
      tom={idx === myIdx ? 'eu' : row.rank === 1 ? 'lider' : 'normal'}
      nome={row.clubName ?? row.displayName ?? 'Manager'}
      sub={L(`${row.wins} vitórias em ${row.played}`, `${row.wins} wins in ${row.played}`)}
      avatar={row.favoriteTeamId ? <img src={localCrestUrl(row.favoriteTeamId)} alt="" className="h-8 w-8 shrink-0 object-contain" loading="lazy" /> : undefined}
      valor={row.points.toLocaleString(LOCALE)}
    />
  );

  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo={MODE_LABEL[mode]}
        linha={
          loading ? L('Carregando…', 'Loading…')
            : rows.length === 0 ? L('Ninguém jogou ainda. Seja o primeiro.', 'Nobody has played yet. Be the first.')
              : gapAbove != null ? L(`Faltam ${gapAbove} pontos para o ${above!.rank}º.`, `${gapAbove} points to #${above!.rank}.`)
                : me ? L('Ninguém na sua frente.', 'Nobody ahead of you.')
                  : L('Jogue para entrar na tabela.', 'Play to join the table.')
        }
        arte="amigo"
        foco="50% 30%"
        voltar="/ligas"
        aside={me ? <span className="bg-asfalto-27 px-3 py-2.5 font-impact text-[24px] leading-none text-rua">{L(`${me.rank}º`, `#${me.rank}`)}</span> : undefined}
      />
      <BotaoRua to="/match/quick" className="min-h-[60px] w-full text-[24px]">{L('Jogar', 'Play')}</BotaoRua>
      <AbasRua ariaLabel={L('Modo', 'Mode')} ativa={mode} onChange={setMode} abas={(['quick', 'classic'] as PvpMatchMode[]).map((m) => ({ id: m, label: MODE_LABEL[m] }))} />

      {rows.length > 0 && (
        <section aria-label={L('Classificação', 'Standings')} className="flex min-w-0 flex-col gap-1.5">
          {rows.slice(0, TOPO).map(linha)}
          {myIdx >= TOPO && linha(rows[myIdx], myIdx)}
        </section>
      )}
      <div className="flex min-w-0 flex-col">
        {rows.length > TOPO && <Dobra titulo={L('Tabela completa', 'Full table')} valor={rows.length}>{rows.map(linha)}</Dobra>}
        <Dobra titulo={L('Como funciona', 'How it works')}>
          <RegrasRua itens={[L('Vitória vale 3 pontos. Empate vale 1.', 'A win is worth 3 points. A draw is worth 1.'), L('No empate, vale o saldo de gols e depois os gols feitos.', 'Ties go to goal difference, then goals scored.')]} />
        </Dobra>
      </div>
    </div>
  );
}
