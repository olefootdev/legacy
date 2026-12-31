/**
 * /liga-global/hoje — Coroa do Dia (ciclo diário).
 *
 * 31/12 (simplificação): arte, contagem, prêmio e botão; embaixo a corrida (o topo
 * e você) ou a chave. Corrida completa, decreto da semana, coroas e regra abrem no toque.
 */

import { useCallback, useEffect, useState } from 'react';
import { Check, Crown } from 'lucide-react';
import { useDailyCycle } from '@/hooks/useDailyCycle';
import { DailyBracket } from '@/components/matchglobal/DailyBracket';
import { CrownsGallery } from '@/components/matchglobal/CrownsGallery';
import { useGameStore, useGameDispatch } from '@/game/store';
import { resolveManagerName } from '@/lib/championManager';
import { GlobalChampionHonor } from '@/components/matchglobal/GlobalChampionHonor';
import { decreeForWeek, isoWeekKey, type DecreeOption } from '@/systems/weeklyDecree';
import { submitDecreeVote, fetchDecreeTally, type DecreeTally } from '@/supabase/weeklyDecree';
import { BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { COLUNA_DA_LIGA, LinhaRua, PremioRua, RegrasRua, ZonaRua } from '@/components/leagues/RuaTabela';
import { cn } from '@/lib/utils';
import { L } from '@/i18n/L';

function fmtCountdown(ms: number): string {
  if (ms <= 0) return L('agora', 'now');
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}min`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function phaseSizeLabel(size: number): string {
  switch (size) {
    case 2: return 'Final';
    case 4: return L('Semifinal', 'Semi-final');
    case 8: return L('Quartas', 'Quarter-finals');
    case 16: return L('Oitavas', 'Round of 16');
    case 32: return L('Fase de 32', 'Round of 32');
    default: return L(`Fase de ${size}`, `Round of ${size}`);
  }
}

/** Linhas da corrida que aparecem sem tocar. */
const TOPO_DA_CORRIDA = 5;

export default function GlobalLeagueDaily() {
  const daily = useDailyCycle();
  const dispatch = useGameDispatch();
  // FABLE — Decreto da Semana (decisão de reinado): voto vale a semana ISO.
  const weeklyDecree = useGameStore((s) => s.weeklyDecree);
  const [now, setNow] = useState(() => Date.now());
  const [tally, setTally] = useState<DecreeTally | null>(null);
  const weekKey = isoWeekKey(now);
  const decree = decreeForWeek(weekKey);
  const activeVote = weeklyDecree?.weekKey === weekKey ? weeklyDecree.vote ?? null : null;
  const globalWinner = weeklyDecree?.weekKey === weekKey ? weeklyDecree.globalOption ?? null : null;

  // V2 (cross-user): lê o tally da semana e aplica o decreto VENCEDOR no save
  // (o reino decidiu — vale mesmo pra quem votou na opção derrotada).
  const refreshTally = useCallback(async () => {
    const t = await fetchDecreeTally(weekKey);
    if (!t) return;
    setTally(t);
    if (t.winner) dispatch({ type: 'SET_WEEKLY_DECREE_GLOBAL', weekKey, option: t.winner });
  }, [weekKey, dispatch]);
  useEffect(() => { void refreshTally(); }, [refreshTally]);

  const voteDecree = (option: DecreeOption) => {
    dispatch({ type: 'VOTE_WEEKLY_DECREE', option });
    // Fire-and-forget: grava o voto no Supabase e re-lê o placar do reino.
    void submitDecreeVote(weekKey, option).then((ok) => { if (ok) void refreshTally(); });
  };

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const myTeamId = daily.myTeam?.id ?? null;
  const liveRound = daily.bracket.find((r) => r.status === 'live');
  const nextRound = daily.bracket.find((r) => r.status !== 'finished');

  const meRow = daily.standings.find((r) => r.isMe);

  // Nome público do manager campeão. Se o campeão sou EU, uso meu próprio nome
  // (confiável); senão resolvo via RPC social (handles públicos, sem PII).
  const managerProfile = useGameStore((s) => s.userSettings?.managerProfile);
  const [championManager, setChampionManager] = useState<string | null>(null);
  const crown = daily.phase === 'crowned' ? daily.todayCrown : null;
  const crownClub = crown?.clubName;
  const crownShort = crown?.clubShort;
  const crownManagerId = crown?.managerId;
  useEffect(() => {
    if (!crownClub) { setChampionManager(null); return; }
    if (managerProfile?.email && crownManagerId === managerProfile.email) {
      setChampionManager(`${managerProfile.firstName ?? ''} ${managerProfile.lastName ?? ''}`.trim() || null);
      return;
    }
    let alive = true;
    void resolveManagerName(crownClub, crownShort).then((n) => { if (alive) setChampionManager(n); });
    return () => { alive = false; };
  }, [crownClub, crownShort, crownManagerId, managerProfile]);

  const contagem = daily.phase === 'qualifying'
    ? { rotulo: L('Mata-mata em', 'Knockout in'), valor: fmtCountdown(daily.msToCut) }
    : daily.phase === 'knockout' && nextRound
      ? liveRound
        ? { rotulo: phaseSizeLabel(liveRound.size), valor: L('Ao vivo', 'Live') }
        : { rotulo: phaseSizeLabel(nextRound.size), valor: fmtCountdown(Math.max(0, nextRound.scheduledKickoffMs - now)) }
      : null;

  const linhaDaCorrida = (row: (typeof daily.standings)[number]) => {
    const inZone = daily.cutSize >= 2 && row.rank <= daily.cutSize;
    const coroas = row.team.seasonCrowns ?? 0;
    return (
      <div key={row.team.id} className="flex flex-col gap-1.5">
        <LinhaRua
          pos={row.rank}
          tom={row.isMe ? 'eu' : row.rank === 1 ? 'lider' : inZone ? 'zona' : 'normal'}
          nome={row.team.clubName}
          sub={L(`${row.team.dailyWins ?? 0} vitórias em ${row.team.dailyMatchesPlayed ?? 0}`, `${row.team.dailyWins ?? 0} wins in ${row.team.dailyMatchesPlayed ?? 0}`)}
          chip={coroas > 0 ? (
            <span className={cn('flex shrink-0 items-center gap-1 font-impact text-[16px]', row.isMe ? 'text-asfalto-27' : 'text-ouro-27')}>
              <Crown aria-label={L('Coroas', 'Crowns')} className="h-4 w-4" />{coroas}
            </span>
          ) : null}
          valor={row.team.dailyPoints ?? 0}
        />
        {daily.cutSize >= 2 && row.rank === daily.cutSize && <ZonaRua label={L('Vão ao mata-mata', 'Into the knockout')} />}
      </div>
    );
  };

  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo={L('Coroa do Dia', 'Crown of the Day')}
        linha={
          daily.phase === 'qualifying' ? L('Todo dia, um campeão.', 'A champion every day.')
            : daily.phase === 'knockout' ? L('Mata-mata rolando.', 'Knockout under way.')
              : L('Já tem campeão hoje.', "Today's champion is crowned.")
        }
        arte="copa"
        foco="50% 30%"
        voltar="/match/global"
        aside={meRow ? <span className="bg-asfalto-27 px-3 py-2.5 font-impact text-[24px] leading-none text-rua">{L(`${meRow.rank}º`, `#${meRow.rank}`)}</span> : undefined}
      />

      {contagem && (
        <div className="flex min-w-0 items-center justify-between gap-3 bg-concreto px-4 py-3">
          <span className="font-impact text-[20px] uppercase leading-tight text-papel">{contagem.rotulo}</span>
          <span className="shrink-0 font-impact text-[clamp(30px,9vw,44px)] uppercase leading-none text-papel tabular-nums">{contagem.valor}</span>
        </div>
      )}

      {crown && (
        <GlobalChampionHonor
          variant="hero"
          clubName={crown.clubName}
          clubShort={crown.clubShort}
          managerName={championManager}
          dailyDate={crown.dailyDate}
          runnerUpClubName={crown.runnerUpClubName}
          finalScoreHome={crown.finalScoreHome}
          finalScoreAway={crown.finalScoreAway}
          finalWentToPens={crown.finalWentToPens}
        />
      )}

      <PremioRua rotulo={L('Título', 'Title')} valor={L('2,5 mi EXP', '2.5M EXP')} />
      <BotaoRua to="/clube/elenco" className="min-h-[60px] w-full text-[24px]">{L('Escalar time', 'Set lineup')}</BotaoRua>

      {daily.phase === 'qualifying' && daily.standings.length > 0 && (
        <section aria-label={L('Corrida do dia', 'Race of the day')} className="flex min-w-0 flex-col gap-1.5">
          {daily.standings.filter((r, i) => i < TOPO_DA_CORRIDA || r.isMe).map(linhaDaCorrida)}
        </section>
      )}
      {(daily.phase === 'knockout' || daily.phase === 'crowned') && (
        <DailyBracket bracket={daily.bracket} myTeamId={myTeamId} championName={crown?.clubName} />
      )}

      <div className="flex min-w-0 flex-col">
        {daily.phase === 'qualifying' && daily.standings.length > TOPO_DA_CORRIDA && (
          <Dobra titulo={L('Corrida completa', 'Full race')} valor={daily.standings.length}>
            {daily.standings.map(linhaDaCorrida)}
          </Dobra>
        )}

        {/* DECRETO DA SEMANA: o voto muda como o SEU mundo joga a semana. */}
        <Dobra titulo={decree.title} valor={activeVote ? L('Votou', 'Voted') : L('Vote', 'Vote')}>
          <p className="px-1 font-voz text-[26px] leading-[1.05] text-papel">{decree.question}</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(Object.entries(decree.options) as [DecreeOption, { label: string; effectText: string }][]).map(([key, opt]) => {
              const chosen = activeVote === key;
              const reigning = globalWinner === key;
              const votes = tally ? tally[key] : null;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => voteDecree(key)}
                  disabled={!!activeVote}
                  className={cn(
                    'flex min-h-[64px] flex-col gap-1 border-2 bg-concreto p-4 text-left',
                    reigning ? 'border-ouro-27' : chosen ? 'border-papel' : activeVote ? 'border-linha opacity-50' : 'border-linha hover:border-papel',
                  )}
                >
                  <span className="flex min-w-0 items-center justify-between gap-2">
                    <span className={cn('min-w-0 font-impact text-[21px] uppercase leading-tight', reigning ? 'text-ouro-27' : 'text-papel')}>{opt.label}</span>
                    {votes != null && <span className="shrink-0 font-impact text-[20px] text-papel tabular-nums">{votes}</span>}
                  </span>
                  <span className="text-[15px] leading-snug text-suave">{opt.effectText}</span>
                  {reigning && <span className="flex items-center gap-1.5 text-[15px] text-ouro-27"><Crown className="h-4 w-4" aria-hidden />{L('Venceu. Vale para todos.', 'It won. Applies to everyone.')}</span>}
                  {chosen && !reigning && <span className="flex items-center gap-1.5 text-[15px] text-papel"><Check className="h-4 w-4" aria-hidden />{L('Seu voto', 'Your vote')}</span>}
                </button>
              );
            })}
          </div>
        </Dobra>

        <CrownsGallery limit={12} />

        <Dobra titulo={L('Como funciona', 'How it works')}>
          <RegrasRua
            itens={[
              L('As partidas do dia na Liga Global somam pontos.', "The day's Global League matches earn points."),
              L(`Às ${daily.qualifyHour}h, no horário de Brasília, os melhores vão ao mata-mata.`, `At ${daily.qualifyHour}:00 Brasília time, the best go into the knockout.`),
              L('O servidor joga com a sua escalação salva.', 'The server plays with your saved lineup.'),
            ]}
          />
        </Dobra>
      </div>
    </div>
  );
}
