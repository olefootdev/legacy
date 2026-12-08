import type { AdminLeagueConfig, LeagueStandingRow } from '@/match/adminLeagues';
import { sortStandings } from '@/match/adminLeagues';
import { placarSoPlacar } from '../../server/src/lib/partida/soPlacar';

export function patchStandingsAfterResult(
  leagues: AdminLeagueConfig[],
  leagueId: string,
  homeTeamId: string,
  awayTeamId: string,
  scoreHome: number,
  scoreAway: number,
): AdminLeagueConfig[] {
  return leagues.map((lg) => {
    if (lg.id !== leagueId) return lg;
    const standings = lg.standings.map((r) => ({ ...r }));
    const hi = standings.findIndex((r) => r.teamId === homeTeamId);
    const ai = standings.findIndex((r) => r.teamId === awayTeamId);
    if (hi < 0 || ai < 0) return lg;
    const h = standings[hi]!;
    const a = standings[ai]!;
    let hp = h.points;
    let ap = a.points;
    if (scoreHome > scoreAway) hp += 3;
    else if (scoreHome < scoreAway) ap += 3;
    else {
      hp += 1;
      ap += 1;
    }
    standings[hi] = {
      ...h,
      played: h.played + 1,
      points: hp,
      goalsFor: h.goalsFor + scoreHome,
      goalsAgainst: h.goalsAgainst + scoreAway,
    };
    standings[ai] = {
      ...a,
      played: a.played + 1,
      points: ap,
      goalsFor: a.goalsFor + scoreAway,
      goalsAgainst: a.goalsAgainst + scoreHome,
    };
    return { ...lg, standings: sortStandings(standings) };
  });
}

export function standingRowByTeamId(league: AdminLeagueConfig, teamId: string): LeagueStandingRow | undefined {
  return league.standings.find((r) => r.teamId === teamId);
}

/**
 * Jogo sem o manager (IA × IA): SÓ PLACAR (Etapa 8 — server/src/lib/partida/soPlacar.ts), o Poisson pela força com a
 * curva do motor de posses e o fio de sorteio da partida (competição|casa|fora|data).
 *
 * Antes (até 07/12): a "força" era a tabela (pontos e gols) mais `Math.random`, e todo empate saía de um mesmo galho
 * (0–0, 1–1 ou 2–2). O mesmo jogo dava placares diferentes em cada abertura do app, e o líder ganhava por ser líder.
 */
export function simAiVersusAi(
  home: LeagueStandingRow,
  away: LeagueStandingRow,
  fio: { competicao: string; data: string | number },
): { scoreHome: number; scoreAway: number } {
  const { casa, fora } = placarSoPlacar({
    competicao: fio.competicao,
    casa: home.teamId,
    fora: away.teamId,
    data: fio.data,
    forcaCasa: syntheticOpponentStrength(home.teamId),
    forcaFora: syntheticOpponentStrength(away.teamId),
  });
  return { scoreHome: casa, scoreAway: fora };
}

export function syntheticOpponentStrength(teamId: string): number {
  let h = 0;
  for (let i = 0; i < teamId.length; i++) {
    h = (h + teamId.charCodeAt(i) * (i + 3)) % 151;
  }
  return 68 + (h % 18);
}
