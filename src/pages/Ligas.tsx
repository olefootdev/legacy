/**
 * LIGAS (31/12, simplificado) — uma porta ilustrada por competição e uma frase.
 * Regra e prêmio moram na página de cada liga. Troféus, conquistas e selos ficam
 * dobrados embaixo (os links antigos com #trofeus, #conquistas, #badges abrem direto).
 */
import { titulosDosPremios, usePremiosDoManager } from '@/carreira/premiosCliente';
import { semanaCompleta } from '@/carreira/carreira';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { useGameStore } from '@/game/store';
import { DecretoHub } from '@/components/hub/DecretoHub';
import { Dobra, LinhaPorta, PortaArte, SecaoRua } from '@/components/ui';
import {
  MILESTONE_CATEGORIES,
  MILESTONE_THRESHOLDS,
  milestoneId,
  milestoneLabel,
  milestonesReachedByTeam,
} from '@/match/globalLeagueMilestones';
import { roundOf } from '@/match/legendsCup/legendsCupModel';
import { LIGA_OLE_ROUNDS } from '@/match/ligaOle/ligaOleModel';
import type { GlobalTeam } from '@/match/globalLeagueMVP';
import { L, LOCALE } from '@/i18n/L';
import { useLegacyLeague } from '@/legacyLeague/useLegacyLeague';

const nf = (n: number) => Math.round(n).toLocaleString(LOCALE);

/** O time do manager na Liga Global (mesma regra do useNextGlobalFixture). */
function useMeuTimeGlobal(): GlobalTeam | null {
  const gl = useGameStore((s) => s.globalLeagueMVP);
  const email = useGameStore((s) => s.userSettings?.managerProfile?.email);
  const clubId = useGameStore((s) => s.club?.id);
  return useMemo(() => {
    const id = email ?? clubId;
    if (!gl || !id) return null;
    return gl.teams.find((t) => t.managerId === id) ?? null;
  }, [gl, email, clubId]);
}

// ─── Aba SALA DE TROFÉUS ─────────────────────────────────────────────────────
function Prateleira({ nome, qtd, como, ouro, detalhe }: { nome: string; qtd: number; como: string; ouro?: boolean; detalhe?: string }) {
  const tem = qtd > 0;
  return (
    <li className={cn('flex min-w-0 flex-col items-center gap-2 p-3 text-center', tem ? (ouro ? 'border-[3px] border-ouro-27' : 'border-2 border-rua') : 'border-2 border-dashed border-fio')}>
      <span aria-hidden className={cn('font-voz text-[54px] leading-none', tem ? (ouro ? 'text-ouro-27' : 'text-rua') : 'text-fio')}>
        {tem ? '♛' : '♔'}
      </span>
      <span className={cn('font-impact text-[22px] uppercase leading-[0.95]', tem ? 'text-papel' : 'text-mudo')}>{nome}</span>
      <span className={cn('font-spray text-[40px] font-black leading-none tabular-nums', tem ? (ouro ? 'text-ouro-27' : 'text-rua') : 'text-fio')}>×{qtd}</span>
      <span className="font-prova text-[11px] leading-snug text-mudo">{tem ? detalhe ?? L('Na estante.', 'On the shelf.') : como}</span>
    </li>
  );
}

function AbaTrofeus({ meuTime }: { meuTime: GlobalTeam | null }) {
  const ligaOleTitles = useGameStore((s) => s.ligaOleTitles ?? 0);
  const legendsCupTitles = useGameStore((s) => s.legendsCupTitles ?? 0);
  const coroas = meuTime?.allTimeCrowns ?? 0;
  // Troféu da Lenda: chegou primeiro a 1.000 numa escada da Legacy League (guardado no servidor).
  const liga = useLegacyLeague();
  const lendas = liga && typeof liga === 'object' ? liga.titulos ?? [] : [];
  // Fase 1: prêmios do manager (servidor) e o troféu da primeira semana (save).
  const premios = usePremiosDoManager();
  const titulosManager = premios && typeof premios === 'object' ? titulosDosPremios(premios.meusPremios) : [];
  const meses = titulosManager.filter((t) => t.tipo === 'mes');
  const anos = titulosManager.filter((t) => t.tipo === 'ano');
  const semana = useGameStore((s) => semanaCompleta(s.missoesResgatadas ?? [])) ? 1 : 0;
  const copasFds = useGameStore((s) => s.eventos?.copa.titulos ?? 0);
  const total = ligaOleTitles + legendsCupTitles + coroas + lendas.length + meses.length + anos.length + semana + copasFds;
  return (
    <div className="flex flex-col gap-5">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Prateleira
          nome={L('A Lenda', 'The Legend')}
          qtd={lendas.length}
          ouro
          como={L('Chegue primeiro a 1.000 na escada da Legacy League.', 'Be first to 1,000 on the Legacy League ladder.')}
          detalhe={lendas.length ? lendas.map((t) => L(`Escada ${t.numero}`, `Ladder ${t.numero}`)).join(' · ') : undefined}
        />
        <Prateleira nome="Best Manager of the Year" qtd={anos.length} ouro como={L('Termine o ano com mais pontos na Legacy League.', 'Finish the year with the most Legacy League points.')} detalhe={anos.length ? anos.map((t) => t.periodo).join(' · ') : undefined} />
        <Prateleira nome={L('Manager do Mês', 'Manager of the Month')} qtd={meses.length} como={L('Feche o mês em 1º na sua divisão.', 'Finish the month 1st in your division.')} detalhe={meses.length ? meses.map((t) => t.periodo).join(' · ') : undefined} />
        <Prateleira nome={L('Copa de fim de semana', 'Weekend cup')} qtd={copasFds} como={L('Vença os 4 jogos da copa num fim de semana (cargo Campeão+).', 'Win all 4 cup games in one weekend (Champion rank+).')} />
        <Prateleira nome={L('Primeira semana', 'First week')} qtd={semana} como={L('Cumpra as 7 tarefas da primeira semana.', 'Complete the 7 first-week tasks.')} />
        <Prateleira nome="Legends Cup" qtd={legendsCupTitles} ouro como={L('Vença as 5 fases contra as lendas.', 'Beat the 5 rounds against the legends.')} />
        <Prateleira nome="Liga Olé" qtd={ligaOleTitles} como={L('Ganhe a final do mata-mata de 32.', 'Win the 32-club knockout final.')} />
        <Prateleira nome={L('Coroa do Dia', 'Crown of the Day')} qtd={coroas} como={L('Vença o mata-mata das 19h da Liga Global.', 'Win the Global League 7pm knockout.')} />
      </ul>
    </div>
  );
}

// ─── Aba CONQUISTAS ──────────────────────────────────────────────────────────
const CAT_LABEL = { matches: L('Jogos', 'Matches'), goals: L('Gols', 'Goals'), points: L('Pontos', 'Points'), wins: L('Vitórias', 'Wins') } as const;

function AbaConquistas({ meuTime }: { meuTime: GlobalTeam | null }) {
  const streak = useGameStore((s) => s.quickMatchStreak);
  const desafios = useGameStore((s) => s.dailyChallenges);
  const alcancados = useMemo(() => new Set(meuTime ? milestonesReachedByTeam(meuTime) : []), [meuTime]);
  const valor = { matches: meuTime?.allTimeMatchesPlayed ?? 0, goals: meuTime?.allTimeGoalsFor ?? 0, points: meuTime?.allTimePoints ?? 0, wins: meuTime?.allTimeWins ?? 0 };
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <SecaoRua label={L('Marcos da Liga Global', 'Global League milestones')} aside={`${alcancados.size}/${MILESTONE_CATEGORIES.length * MILESTONE_THRESHOLDS.length}`} />
        {!meuTime && <p className="border-2 border-linha px-4 py-3 font-prova text-[12px] text-suave">{L('Inscreva o clube na Liga Global pra começar a contar.', 'Register your club in the Global League to start counting.')}</p>}
        <div className="flex flex-col gap-2">
          {MILESTONE_CATEGORIES.map((cat) => (
            <div key={cat} className="flex min-w-0 flex-col gap-1.5 bg-concreto p-3">
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-impact text-[18px] uppercase leading-none text-papel">{CAT_LABEL[cat]}</span>
                <span className="font-prova text-[12px] font-bold text-mudo tabular-nums">{nf(valor[cat])}</span>
              </span>
              <div className="grid grid-cols-5 gap-1">
                {MILESTONE_THRESHOLDS.map((t) => {
                  const ok = alcancados.has(milestoneId(cat, t));
                  return (
                    <span
                      key={t}
                      title={milestoneLabel(cat, t)}
                      className={cn('py-1.5 text-center font-prova text-[11px] font-bold tabular-nums', ok ? 'bg-rua text-asfalto-27' : 'border border-linha text-fio')}
                    >
                      {nf(t)}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <SecaoRua label={L('Recordes', 'Records')} />
        <ul className="grid grid-cols-2 gap-1.5">
          <li className="flex flex-col gap-1 bg-concreto p-3">
            <span className="font-spray text-[32px] font-black leading-none text-rua tabular-nums">{streak?.best ?? 0}</span>
            <span className="font-prova text-[11px] uppercase tracking-[0.14em] text-mudo">{L('Maior sequência de vitórias', 'Longest win streak')}</span>
          </li>
          <li className="flex flex-col gap-1 bg-concreto p-3">
            <span className="font-spray text-[32px] font-black leading-none text-rua tabular-nums">{desafios?.streak ?? 0}</span>
            <span className="font-prova text-[11px] uppercase tracking-[0.14em] text-mudo">{L('Dias seguidos de desafios', 'Daily challenge streak')}</span>
          </li>
        </ul>
      </section>
    </div>
  );
}

// ─── Aba BADGES ──────────────────────────────────────────────────────────────
interface Badge { id: string; nome: string; criterio: string; tem: boolean; progresso?: string; marca: string }

function AbaBadges({ meuTime }: { meuTime: GlobalTeam | null }) {
  const ligaOleTitles = useGameStore((s) => s.ligaOleTitles ?? 0);
  const legendsCupTitles = useGameStore((s) => s.legendsCupTitles ?? 0);
  const streak = useGameStore((s) => s.quickMatchStreak?.best ?? 0);
  const desafios = useGameStore((s) => s.dailyChallenges?.streak ?? 0);
  const coroas = meuTime?.allTimeCrowns ?? 0;
  const jogos = meuTime?.allTimeMatchesPlayed ?? 0;
  const badges: Badge[] = [
    { id: 'estreante', marca: '01', nome: L('Estreante', 'Debutant'), criterio: L('Inscrever o clube na Liga Global.', 'Register the club in the Global League.'), tem: !!meuTime },
    { id: 'centenario', marca: '100', nome: L('Centenário', 'Centurion'), criterio: L('100 jogos na Liga Global.', '100 Global League matches.'), tem: jogos >= 100, progresso: `${Math.min(jogos, 100)}/100` },
    { id: 'embalado', marca: '×5', nome: L('Embalado', 'On a roll'), criterio: L('5 vitórias seguidas.', '5 wins in a row.'), tem: streak >= 5, progresso: `${Math.min(streak, 5)}/5` },
    { id: 'imparavel', marca: '×10', nome: L('Imparável', 'Unstoppable'), criterio: L('10 vitórias seguidas.', '10 wins in a row.'), tem: streak >= 10, progresso: `${Math.min(streak, 10)}/10` },
    { id: 'presenca', marca: '7d', nome: L('Presença', 'Regular'), criterio: L('7 dias seguidos de desafios do dia.', '7 days in a row of daily challenges.'), tem: desafios >= 7, progresso: `${Math.min(desafios, 7)}/7` },
    { id: 'rei', marca: '♛', nome: L('Rei da Coroa', 'Crown King'), criterio: L('Ganhar uma Coroa do Dia.', 'Win a Crown of the Day.'), tem: coroas >= 1 },
    { id: 'dinastia', marca: '×3', nome: L('Dinastia', 'Dynasty'), criterio: L('3 títulos da Liga Olé.', '3 Liga Olé titles.'), tem: ligaOleTitles >= 3, progresso: `${Math.min(ligaOleTitles, 3)}/3` },
    { id: 'lenda', marca: '★', nome: L('Entre lendas', 'Among legends'), criterio: L('Ganhar a Legends Cup.', 'Win the Legends Cup.'), tem: legendsCupTitles >= 1 },
  ];
  const tem = badges.filter((b) => b.tem).length;
  return (
    <div className="flex flex-col gap-4">
      <SecaoRua label={L('Seus badges', 'Your badges')} aside={`${tem}/${badges.length}`} />
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {badges.map((b) => (
          <li key={b.id} className={cn('flex min-w-0 flex-col items-center gap-2 p-4 text-center', b.tem ? 'bg-concreto' : 'border-2 border-dashed border-linha')}>
            <span
              aria-hidden
              className={cn(
                'flex h-16 w-16 items-center justify-center rounded-full font-impact text-[22px] leading-none',
                b.tem ? 'border-[3px] border-rua text-rua' : 'border-2 border-fio text-fio',
              )}
            >
              {b.marca}
            </span>
            <span className={cn('font-impact text-[17px] uppercase leading-none', b.tem ? 'text-papel' : 'text-mudo')}>{b.nome}</span>
            <span className="font-prova text-[10.5px] leading-snug text-mudo">{b.criterio}</span>
            {!b.tem && b.progresso && <span className="font-prova text-[11px] font-bold text-suave tabular-nums">{b.progresso}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Página ──────────────────────────────────────────────────────────────────
export default function Ligas() {
  const [aba] = useState(() => (typeof window !== 'undefined' ? window.location.hash.slice(1) : ''));
  const meuTime = useMeuTimeGlobal();
  const ligaOle = useGameStore((s) => s.ligaOle);
  const legendsCup = useGameStore((s) => s.legendsCup);
  const fase = (nome?: string) => (nome ? L(`Você está: ${nome}`, `You're in: ${nome}`) : undefined);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-3.5 px-3.5 pb-8">
      <h1 className="font-impact text-[52px] uppercase leading-none text-papel">{L('Ligas', 'Leagues')}</h1>
      <nav aria-label={L('Ligas', 'Leagues')} className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <PortaArte destaque alta className="col-span-2 lg:min-h-[320px]" titulo="Legacy League" linha={L('Jogue todo dia. Chegue a 1.000.', 'Play every day. Reach 1,000.')} arte="ligas" foco="80% 50%" to="/legacy-league" />
        <PortaArte alta titulo="Liga Olé" linha={ligaOle?.status === 'active' ? fase(LIGA_OLE_ROUNDS[ligaOle.roundIndex]) : L('Mata-mata de 32', '32-club knockout')} arte="copa" to="/liga-ole" />
        <PortaArte alta titulo="Legends Cup" linha={legendsCup?.status === 'active' ? fase(roundOf(legendsCup.roundIndex)) : L('Vença as lendas', 'Beat the legends')} arte="craque" foco="50% 12%" to="/legends-cup" />
        <PortaArte alta className="lg:col-span-2" titulo="Liga Global" linha={meuTime ? L(`${meuTime.points} pontos${meuTime.position ? ` · ${meuTime.position}º` : ''}`, `${meuTime.points} points${meuTime.position ? ` · #${meuTime.position}` : ''}`) : L('Roda sozinha. Entre.', 'Runs itself. Join in.')} arte="estadio" foco="50% 50%" to={meuTime ? '/match/global' : '/liga-global/registro'} />
        <PortaArte alta className="lg:col-span-2" titulo={L('Coroa do Dia', 'Daily Crown')} linha={L('Todo dia, às 19h', 'Every day, 7pm')} arte="partida" foco="40% 50%" to="/liga-global/hoje" />
      </nav>
      <div className="flex min-w-0 flex-col">
        <LinhaPorta titulo={L('Ranking', 'Ranking')} to="/competicao/ranking" />
        <LinhaPorta titulo={L('Calendário', 'Calendar')} to="/competicao/calendario" />
        <LinhaPorta titulo={L('Contra amigos', 'Against friends')} to="/competicao/standings" />
        <Dobra titulo={L('Voto da semana', 'Weekly vote')}><DecretoHub /></Dobra>
        <Dobra titulo={L('Troféus', 'Trophies')} aberta={aba === 'trofeus'}><AbaTrofeus meuTime={meuTime} /></Dobra>
        <Dobra titulo={L('Conquistas', 'Achievements')} aberta={aba === 'conquistas'}><AbaConquistas meuTime={meuTime} /></Dobra>
        <Dobra titulo={L('Selos', 'Badges')} aberta={aba === 'badges'}><AbaBadges meuTime={meuTime} /></Dobra>
      </div>
    </div>
  );
}
