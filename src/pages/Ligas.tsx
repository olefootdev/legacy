/**
 * LIGAS — o menu que junta tudo o que se disputa (fundador, 10/12: "nem eu sei onde
 * ficam as ligas"). Substitui o antigo COMPETIÇÃO no menu esquerdo.
 *
 * Quatro abas, só com dado real do save:
 *   · LIGAS            — cada competição viva, dividida entre as que VOCÊ JOGA e a que
 *                        RODA SOZINHA; como funciona, quando, quanto paga, onde você está.
 *   · SALA DE TROFÉUS  — os títulos de verdade (Liga Olé, Legends Cup, coroas do dia).
 *   · CONQUISTAS       — os marcos da Liga Global (10/50/100/300/1000) e os recordes.
 *   · BADGES           — selos de quem é o manager (dinastia, rei da coroa, sequência…).
 *
 * Ligas mortas no código (ligas locais Classic, ranking competitivo) ficam de fora.
 */
import { titulosDosPremios, usePremiosDoManager } from '@/carreira/premiosCliente';
import { semanaCompleta } from '@/carreira/carreira';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useGameStore } from '@/game/store';
import { FitaRua, SecaoRua } from '@/components/ui/Rua';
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

type Aba = 'ligas' | 'trofeus' | 'conquistas' | 'badges';
const ABAS: { id: Aba; label: string }[] = [
  { id: 'ligas', label: L('Ligas', 'Leagues') },
  { id: 'trofeus', label: L('Sala de troféus', 'Trophy room') },
  { id: 'conquistas', label: L('Conquistas', 'Achievements') },
  { id: 'badges', label: 'Badges' },
];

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

// ─── Aba LIGAS ───────────────────────────────────────────────────────────────
interface LigaCard {
  id: string;
  nome: string;
  tipo: 'joga' | 'sozinha';
  como: string;
  quando: string;
  premio: string;
  status: string | null;
  cta: { to: string; label: string };
  destaque?: boolean;
}

function CartaLiga({ c }: { c: LigaCard }) {
  return (
    <li className={cn('flex min-w-0 flex-col gap-3 p-4', c.destaque ? 'bg-rua text-asfalto-27' : 'border-2 border-linha bg-concreto text-papel')}>
      <div className="flex min-w-0 items-start justify-between gap-3">
        <span className="min-w-0 font-impact text-[28px] uppercase leading-[0.9] [overflow-wrap:anywhere]">{c.nome}</span>
        <span
          className={cn(
            'shrink-0 whitespace-nowrap px-1.5 py-0.5 font-prova text-[10px] font-bold uppercase tracking-[0.14em]',
            c.tipo === 'joga' ? (c.destaque ? 'bg-asfalto-27 text-rua' : 'bg-rua text-asfalto-27') : 'border border-current',
          )}
        >
          {c.tipo === 'joga' ? L('Você joga', 'You play') : L('Roda sozinha', 'Runs itself')}
        </span>
      </div>
      <p className={cn('text-[14px] leading-snug', c.destaque ? '' : 'text-suave')}>{c.como}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-prova text-[11px]">
        <dt className={c.destaque ? 'font-bold' : 'text-mudo'}>{L('QUANDO', 'WHEN')}</dt>
        <dd>{c.quando}</dd>
        <dt className={c.destaque ? 'font-bold' : 'text-mudo'}>{L('PAGA', 'PAYS')}</dt>
        <dd>{c.premio}</dd>
        {c.status && (
          <>
            <dt className={c.destaque ? 'font-bold' : 'text-mudo'}>{L('VOCÊ', 'YOU')}</dt>
            <dd className="font-bold">{c.status}</dd>
          </>
        )}
      </dl>
      <Link
        to={c.cta.to}
        className={cn(
          'mt-auto inline-flex min-h-[46px] items-center justify-between gap-2 px-4 font-impact text-[18px] uppercase leading-none transition-colors',
          c.destaque ? 'bg-asfalto-27 text-rua hover:bg-concreto' : 'border-2 border-rua text-rua hover:bg-rua hover:text-asfalto-27',
        )}
      >
        {c.cta.label} <span aria-hidden>→</span>
      </Link>
    </li>
  );
}

function AbaLigas({ meuTime }: { meuTime: GlobalTeam | null }) {
  const ligaOle = useGameStore((s) => s.ligaOle);
  const legendsCup = useGameStore((s) => s.legendsCup);

  const cards: LigaCard[] = [
    {
      id: 'legacy_league',
      nome: 'Legacy League',
      tipo: 'joga',
      destaque: true,
      como: L('Você entra e joga no Partida 3D contra o clube de outro manager de verdade. Só vale partida jogada.', 'You enter and play in Partida 3D against another real manager’s club. Only played matches count.'),
      quando: L('Todo dia · até 10 partidas somam · 1 já deixa o dia ativo', 'Every day · up to 10 matches count · 1 makes the day active'),
      premio: L('Escada de 0 a 1.000 em 7 divisões · o primeiro a 1.000 leva a Lenda e a escada zera', '0–1,000 ladder in 7 divisions · first to 1,000 takes the Legend and the ladder resets'),
      status: null,
      cta: { to: '/legacy-league', label: L('Entrar na liga', 'Enter league') },
    },
    {
      id: 'liga_ole',
      nome: 'Liga Olé',
      tipo: 'joga',
      como: L('Mata-mata de 32 clubes montados com elencos de managers reais. Você joga cada fase no Partida rápida.', 'A 32-club knockout built from real managers’ squads. You play each round in Partida rápida.'),
      quando: L('Quando quiser · 5 fases até a final', 'Whenever you want · 5 rounds to the final'),
      premio: L('50 mil a 1 milhão de EXP por fase · +12% por título já ganho', '50k to 1M EXP per round · +12% per title already won'),
      status: ligaOle?.status === 'active' ? L(`Na ${LIGA_OLE_ROUNDS[ligaOle.roundIndex] ?? ''}`, `In the ${LIGA_OLE_ROUNDS[ligaOle.roundIndex] ?? ''}`) : null,
      cta: { to: '/liga-ole', label: ligaOle?.status === 'active' ? L('Continuar campanha', 'Continue run') : L('Começar campanha', 'Start run') },
    },
    {
      id: 'legends_cup',
      nome: 'Legends Cup',
      tipo: 'joga',
      como: L('Grupo contra 3 clubes reais e depois mata-mata contra times de lendas.', 'Group vs 3 real clubs, then a knockout vs legend teams.'),
      quando: L('Quando quiser · grupo + 5 fases', 'Whenever you want · group + 5 rounds'),
      premio: L('100 mil a 1,5 milhão de EXP por fase · o título dobra as próximas campanhas', '100k to 1.5M EXP per round · a title doubles the next runs'),
      status: legendsCup?.status === 'active' ? L(`Na ${roundOf(legendsCup.roundIndex)}`, `In the ${roundOf(legendsCup.roundIndex)}`) : null,
      cta: { to: '/legends-cup', label: legendsCup?.status === 'active' ? L('Continuar campanha', 'Continue run') : L('Começar campanha', 'Start run') },
    },
    {
      id: 'liga_global',
      nome: 'Liga Global',
      tipo: 'sozinha',
      como: L('A liga de todos os managers, em 4 divisões. O servidor joga as rodadas com a sua escalação salva.', 'Every manager’s league, in 4 divisions. The server plays the rounds with your saved lineup.'),
      quando: L('Rodada a cada 5 min (pausa 21h30–5h30) · temporada de 7 dias', 'A round every 5 min (break 9:30pm–5:30am) · 7-day season'),
      premio: L('Campeão da D1: 500 mil OLE + 250 mil EXP · sobe e desce de divisão', 'D1 champion: 500k OLE + 250k EXP · promotion and relegation'),
      status: meuTime
        ? L(`${meuTime.division ?? '—'}ª divisão · ${meuTime.points} pts${meuTime.position ? ` · ${meuTime.position}º` : ''}`, `Division ${meuTime.division ?? '—'} · ${meuTime.points} pts${meuTime.position ? ` · #${meuTime.position}` : ''}`)
        : L('Clube ainda não inscrito', 'Club not registered yet'),
      cta: { to: meuTime ? '/match/global' : '/liga-global/registro', label: meuTime ? L('Ver a liga', 'See league') : L('Inscrever o clube', 'Register club') },
    },
    {
      id: 'mata_mata',
      nome: L('Coroa do Dia', 'Crown of the Day'),
      tipo: 'sozinha',
      como: L('Os melhores da corrida do dia na Liga Global entram num mata-mata às 19h. Um campeão por dia.', 'The day’s best in the Global League go into a 7pm knockout. One champion a day.'),
      quando: L('Todo dia · corte às 19h', 'Every day · 7pm cutoff'),
      premio: L('100 mil EXP por classificar · até 2,5 milhões de EXP pelo título', '100k EXP for qualifying · up to 2.5M EXP for the title'),
      status: meuTime ? L(`${meuTime.dailyPoints ?? 0} pts hoje`, `${meuTime.dailyPoints ?? 0} pts today`) : null,
      cta: { to: '/liga-global/hoje', label: L('Ver a corrida do dia', 'See today’s race') },
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <SecaoRua label={L('Você entra e joga', 'You enter and play')} aside={cards.filter((c) => c.tipo === 'joga').length} />
        <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {cards.filter((c) => c.tipo === 'joga').map((c) => <CartaLiga key={c.id} c={c} />)}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <SecaoRua label={L('Roda sozinha', 'Runs by itself')} aside={cards.filter((c) => c.tipo === 'sozinha').length} />
        <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {cards.filter((c) => c.tipo === 'sozinha').map((c) => <CartaLiga key={c.id} c={c} />)}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <SecaoRua label={L('Tabelas e agenda', 'Tables and schedule')} />
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {[
            { to: '/competicao/calendario', label: L('Calendário', 'Calendar') },
            { to: '/competicao/ranking', label: 'Ranking' },
            { to: '/competicao/standings', label: L('Tabela PvP', 'PvP table') },
            { to: '/match/global/history', label: L('Histórico', 'History') },
          ].map((i) => (
            <Link key={i.to} to={i.to} className="flex min-h-[48px] items-center justify-between gap-2 border border-linha bg-concreto px-3 font-impact text-[16px] uppercase leading-none text-papel transition-colors hover:border-rua hover:text-rua">
              <span className="min-w-0 truncate">{i.label}</span>
              <span aria-hidden>→</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

// ─── Aba SALA DE TROFÉUS ─────────────────────────────────────────────────────
function Prateleira({ nome, qtd, como, ouro, detalhe }: { nome: string; qtd: number; como: string; ouro?: boolean; detalhe?: string }) {
  const tem = qtd > 0;
  return (
    <li className={cn('flex min-w-0 flex-col items-center gap-2 p-5 text-center', tem ? (ouro ? 'border-[3px] border-ouro-27' : 'border-2 border-rua') : 'border-2 border-dashed border-fio')}>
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
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-voz text-[clamp(30px,6vw,44px)] leading-none text-papel">{total ? L('A estante do clube', 'The club’s shelf') : L('A estante está vazia.', 'The shelf is empty.')}</span>
        <span className="font-prova text-[12px] font-bold uppercase tracking-[0.2em] text-mudo">{total} {L('títulos', 'titles')}</span>
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
      <p className="font-prova text-[11px] leading-[1.5] text-mudo">
        {L('Os títulos de temporada da Liga Global entram aqui quando o servidor passar a guardá-los por clube.', 'Global League season titles land here once the server stores them per club.')}
      </p>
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
  const [aba, setAba] = useState<Aba>(() => {
    const h = typeof window !== 'undefined' ? window.location.hash.slice(1) : '';
    return (ABAS.some((a) => a.id === h) ? h : 'ligas') as Aba;
  });
  const meuTime = useMeuTimeGlobal();
  const trocar = (id: Aba) => {
    setAba(id);
    window.history.replaceState(null, '', `#${id}`);
  };
  const corpo: Record<Aba, ReactNode> = {
    ligas: <AbaLigas meuTime={meuTime} />,
    trofeus: <AbaTrofeus meuTime={meuTime} />,
    conquistas: <AbaConquistas meuTime={meuTime} />,
    badges: <AbaBadges meuTime={meuTime} />,
  };
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-2xl flex-col gap-6 px-3 pb-10 sm:px-4 xl:max-w-4xl">
      <FitaRua className="-mx-3 -mt-3 py-2 sm:-mx-4" />
      <header className="flex flex-col gap-1.5">
        <span className="font-prova text-[12px] font-bold uppercase tracking-[0.2em] text-mudo">{L('Onde se disputa', 'Where it’s contested')}</span>
        <h1 className="font-impact text-[clamp(52px,13vw,96px)] uppercase leading-[0.85] text-papel">{L('Ligas', 'Leagues')}</h1>
      </header>
      <div role="tablist" aria-label={L('Seções das ligas', 'League sections')} className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {ABAS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            onClick={() => trocar(a.id)}
            className={cn(
              'min-h-[48px] min-w-0 truncate px-2 font-impact text-[17px] uppercase leading-none transition-colors',
              aba === a.id ? 'bg-rua text-asfalto-27' : 'border-2 border-linha bg-concreto text-mudo hover:text-papel',
            )}
          >
            {a.label}
          </button>
        ))}
      </div>
      {corpo[aba]}
    </div>
  );
}
