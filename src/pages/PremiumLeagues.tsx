import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { Trophy, Check, Share2, Star, Medal, X } from 'lucide-react';
import { useGameStore } from '@/game/store';
import { overallFromAttributes } from '@/entities/player';
import { BarraSegmentos, BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { AbasRua, COLUNA_DA_LIGA, NumeroRua, PremioRua, RegrasRua } from '@/components/leagues/RuaTabela';
import { cn } from '@/lib/utils';
import { L, LOCALE } from '@/i18n/L';
import {
  fetchOpenLeagues,
  fetchMyLeagues,
  fetchLeagueDetail,
  createLeague,
  joinLeague,
  findLeagueBySlug,
  inviteLinkForLeague,
  type PremiumLeague,
  type PremiumLeagueEntry,
  type PremiumLeagueFixture,
  type PremiumLeagueChampion,
} from '@/supabase/premiumLeagues';

function formatPool(n: number): string {
  const curto = (v: number) => v.toLocaleString(LOCALE, { maximumFractionDigits: 1 });
  if (n >= 1e6) return `${curto(n / 1e6)} ${L('mi', 'M')}`;
  if (n >= 1e3) return `${curto(n / 1e3)} ${L('mil', 'K')}`;
  return n.toLocaleString(LOCALE);
}

const SIZE_OPTIONS = [16, 32, 64] as const;
const RANK_COLORS = ['text-ouro-27', 'text-papel', 'text-suave', 'text-mudo'];

/** Ícone do posto: 1º troféu, 2º/3º medalha, 4º texto. `rank` é 1-indexado. */
function RankIcon({ rank, className }: { rank: number; className?: string }) {
  if (rank === 1) return <Trophy className={className} strokeWidth={2.2} />;
  if (rank === 2 || rank === 3) return <Medal className={className} strokeWidth={2.2} />;
  return <span className="font-impact text-sm">{L('4º', '4th')}</span>;
}

const STATUS: Record<string, string> = {
  open: L('Aberta', 'Open'),
  live: L('Ao vivo', 'Live'),
  finished: L('Encerrada', 'Finished'),
  cancelled: L('Cancelada', 'Cancelled'),
};

function ShareButton({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);
  const onShare = async () => {
    const url = inviteLinkForLeague(slug);
    const text = L(`Entre na minha Liga Premiada no Olefoot! Mata-mata com pote em EXP. ${url}`, `Join my Prize League on Olefoot! Knockout with an EXP pot. ${url}`);
    if (navigator.share) {
      try { await navigator.share({ title: L('Liga Premiada Olefoot', 'Olefoot Prize League'), text, url }); return; } catch {}
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };
  return (
    <BotaoRua variante="contorno" onClick={() => void onShare()} className="w-full">
      {copied ? <Check className="h-5 w-5" aria-hidden /> : <Share2 className="h-5 w-5" aria-hidden />}
      {copied ? L('Link copiado', 'Link copied') : L('Convidar', 'Invite')}
    </BotaoRua>
  );
}

function LeagueCard({ league, onClick }: { league: PremiumLeague; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full min-w-0 flex-col gap-3 border-2 border-linha bg-concreto p-4 text-left hover:border-papel focus-visible:outline-2 focus-visible:outline-rua">
      <span className="flex min-w-0 items-start justify-between gap-3">
        <span className="min-w-0 font-impact text-[24px] uppercase leading-[1.05] text-papel [overflow-wrap:anywhere]">{league.name}</span>
        <span className="shrink-0 whitespace-nowrap font-impact text-[clamp(24px,7vw,32px)] leading-none text-ouro-27 tabular-nums">{formatPool(league.total_pool)}</span>
      </span>
      <BarraSegmentos valor={league.current_teams} max={league.max_teams} tom="ouro" className="h-2.5" />
      <span className="flex min-w-0 items-center justify-between gap-3 text-[15px] leading-tight text-suave">
        <span>{league.status === 'open' ? L(`Entrada ${formatPool(league.entry_fee)}`, `Entry ${formatPool(league.entry_fee)}`) : STATUS[league.status] ?? STATUS.cancelled}</span>
        <span className="tabular-nums">{league.current_teams}/{league.max_teams} {L('times', 'teams')}</span>
      </span>
    </button>
  );
}

function CreateLeagueModal({ open, onClose, onCreated, clubOverall }: {
  open: boolean;
  onClose: () => void;
  onCreated: (leagueId: string) => void;
  clubOverall: number;
}) {
  const club = useGameStore((s) => s.club);
  const [name, setName] = useState('');
  const [maxTeams, setMaxTeams] = useState<16 | 32 | 64>(16);
  const [entryFee, setEntryFee] = useState('10000');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const estimatedPool = Number(entryFee) * maxTeams;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const r = await createLeague({
      name: name.trim(), maxTeams, entryFee: Number(entryFee),
      clubName: club?.name ?? 'Clube', clubShort: club?.shortName,
      overall: clubOverall,
    });
    setBusy(false);
    if (!r.ok) { setError('error' in r ? r.error : L('Erro', 'Error')); return; }
    onCreated(r.data?.id ?? '');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/85 p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto bg-concreto"
      >
        <div className="flex items-center justify-between border-b-2 border-linha px-5 py-3">
          <h2 className="font-impact text-[30px] uppercase leading-none text-papel">{L('Criar Liga', 'Create League')}</h2>
          <button onClick={onClose} aria-label={L('Fechar', 'Close')} className="grid h-12 w-12 place-items-center text-papel hover:text-rua">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={(e) => void onSubmit(e)} className="space-y-5 p-5">
          <label className="block">
            <span className="text-[16px] text-papel">{L('Nome', 'Name')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} required minLength={3} maxLength={40}
              placeholder={L('Ex: Copa dos Campeões', 'e.g. Champions Cup')}
              className="mt-1.5 w-full border-2 border-linha bg-asfalto-27 px-4 py-3 text-[17px] text-papel placeholder:text-mudo focus:border-rua focus:outline-none" />
          </label>
          <div>
            <span className="text-[16px] text-papel">{L('Times', 'Teams')}</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {SIZE_OPTIONS.map((n) => (
                <button key={n} type="button" onClick={() => setMaxTeams(n)}
                  className={`py-3 font-spray text-[26px] font-black leading-none transition-colors ${
                    maxTeams === n
                      ? 'bg-papel text-asfalto-27'
                      : 'border-2 border-linha text-suave hover:border-papel hover:text-papel'
                  }`}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="text-[16px] text-papel">{L('Entrada em EXP', 'Entry fee in EXP')}</span>
            <input type="number" value={entryFee} onChange={(e) => setEntryFee(e.target.value)} required min={100} max={10000000}
              className="mt-1.5 w-full border-2 border-linha bg-asfalto-27 px-4 py-3 font-impact text-[20px] text-papel tabular-nums focus:border-rua focus:outline-none" />
          </label>

          <div className="flex flex-col gap-2">
            <PremioRua rotulo={L('Pote cheio', 'Full pot')} valor={formatPool(estimatedPool)} />
            <p className="text-[15px] leading-snug text-suave">{L(`Você ganha 10% por criar: ${formatPool(estimatedPool * 0.1)}.`, `You earn 10% for creating it: ${formatPool(estimatedPool * 0.1)}.`)}</p>
          </div>

          {error && <p role="alert" className="border-l-[5px] border-baixa bg-asfalto-27 px-4 py-3 text-[15px] text-papel">{error}</p>}
          <button type="submit" disabled={busy || name.trim().length < 3 || !entryFee || Number(entryFee) < 100}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 bg-rua px-6 font-impact text-[20px] uppercase leading-none text-asfalto-27 shadow-[5px_5px_0_var(--color-papel)] transition-[transform,box-shadow] hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-40">
            {busy ? L('Criando…', 'Creating…') : L('Criar', 'Create')}
          </button>
        </form>
      </motion.div>
    </div>
  );
}

function LeagueDetailView({ leagueId, clubOverall, justCreated }: { leagueId: string; clubOverall: number; justCreated?: boolean }) {
  const club = useGameStore((s) => s.club);
  const [league, setLeague] = useState<PremiumLeague | null>(null);
  const [entries, setEntries] = useState<PremiumLeagueEntry[]>([]);
  const [fixtures, setFixtures] = useState<PremiumLeagueFixture[]>([]);
  const [champions, setChampions] = useState<PremiumLeagueChampion[]>([]);
  const [myEntry, setMyEntry] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreatedBanner, setShowCreatedBanner] = useState(!!justCreated);

  const load = useCallback(async () => {
    const d = await fetchLeagueDetail(leagueId);
    if (!d) return;
    setLeague(d.league);
    setEntries(d.entries);
    setFixtures(d.fixtures);
    setChampions(d.champions);
    const sb = (await import('@/supabase/client')).getSupabase();
    const { data: { user } } = await sb!.auth.getUser();
    setMyEntry(d.entries.some((e) => e.user_id === user?.id));
  }, [leagueId]);

  useEffect(() => {
    void load();
    if (!league || league.status !== 'live') return;
    const t = setInterval(() => void load(), 8000);
    return () => clearInterval(t);
  }, [load, league?.status]);

  useEffect(() => {
    if (!showCreatedBanner) return;
    const t = setTimeout(() => setShowCreatedBanner(false), 5000);
    return () => clearTimeout(t);
  }, [showCreatedBanner]);

  if (!league) return <TopoPagina titulo={L('Liga premiada', 'Prize league')} linha={L('Carregando…', 'Loading…')} arte="carteira" foco="60% 50%" voltar="/rewards" />;

  const onJoin = async () => {
    setJoining(true); setError(null);
    const r = await joinLeague({ leagueId, clubName: club?.name ?? 'Clube', clubShort: club?.shortName, overall: clubOverall });
    setJoining(false);
    if (!r.ok) { setError('error' in r ? r.error : L('Erro', 'Error')); return; }
    void load();
  };

  const roundLabel = (r: number) => {
    if (!league.total_rounds) return L(`Rodada ${r}`, `Round ${r}`);
    const remaining = league.total_rounds - r + 1;
    if (remaining === 1) return L('Final', 'Final');
    if (remaining === 2) return L('Semifinal', 'Semi-final');
    if (remaining === 3) return L('Quartas de Final', 'Quarter-finals');
    if (remaining === 4) return L('Oitavas de Final', 'Round of 16');
    return L(`Rodada ${r}`, `Round ${r}`);
  };

  const rounds = [...new Set(fixtures.map((f) => f.round))].sort((a, b) => a - b);

  const faltam = league.max_teams - league.current_teams;
  return (
    <>
      <TopoPagina
        titulo={league.name}
        linha={
          showCreatedBanner ? L('Liga criada. Chame os amigos.', 'League created. Call your friends.')
            : league.status === 'open' ? (myEntry ? L(`Você está dentro. Faltam ${faltam} times.`, `You're in. ${faltam} teams to go.`) : L(`Faltam ${faltam} times.`, `${faltam} teams to go.`))
              : league.status === 'live' && league.current_round ? roundLabel(league.current_round)
                : STATUS[league.status] ?? STATUS.cancelled
        }
        arte="carteira"
        foco="60% 50%"
        voltar="/rewards"
        aside={<span className="bg-asfalto-27 px-3 py-2.5 font-impact text-[24px] leading-none text-papel tabular-nums">{league.current_teams}/{league.max_teams}</span>}
      />
      <PremioRua rotulo={L('Pote', 'Pot')} valor={`${formatPool(league.total_pool)} ${league.currency}`} />
      {league.status === 'open' && !myEntry && (
        <>
          <BotaoRua onClick={() => void onJoin()} busy={joining} className="min-h-[60px] w-full text-[24px]">{joining ? L('Entrando…', 'Joining…') : L('Entrar', 'Join')}</BotaoRua>
          <p className="text-center text-[16px] text-suave">{L(`Custa ${formatPool(league.entry_fee)} ${league.currency}`, `Costs ${formatPool(league.entry_fee)} ${league.currency}`)}</p>
        </>
      )}
      <ShareButton slug={league.slug} />
      {error && <p role="alert" className="border-l-[5px] border-baixa bg-concreto px-4 py-3 text-[15px] text-papel">{error}</p>}

      {champions.length > 0 && (
        <section aria-label={L('Quem ganhou', 'Who won')} className="flex flex-col gap-1.5">
          {champions.map((c) => (
            <div key={c.rank} className={cn('flex min-w-0 items-center gap-3 px-4', c.rank === 1 ? 'min-h-[72px] bg-ouro-27 text-asfalto-27' : 'min-h-[54px] bg-concreto text-papel')}>
              <span className={cn('inline-flex shrink-0 items-center', c.rank !== 1 && RANK_COLORS[c.rank - 1])}><RankIcon rank={c.rank} className="h-6 w-6" /></span>
              <span className={cn('min-w-0 grow truncate font-impact uppercase leading-tight', c.rank === 1 ? 'text-[28px]' : 'text-[20px]')}>{c.club_name}</span>
              <span className="shrink-0 font-impact text-[22px] leading-none tabular-nums">{formatPool(c.prize_amount)}</span>
            </div>
          ))}
        </section>
      )}

      <div className="flex min-w-0 flex-col">
        {rounds.map((r) => (
          <Dobra key={r} titulo={roundLabel(r)} aberta={r === (league.current_round ?? rounds[rounds.length - 1])}>
            {fixtures.filter((f) => f.round === r).map((fx) => (
              <div key={fx.id} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 bg-concreto px-3 py-3">
                <span className={cn('truncate font-impact text-[18px] uppercase leading-tight', fx.winner_entry_id === fx.home_entry_id ? 'text-papel' : 'text-mudo')}>{fx.home_club_name ?? L('A definir', 'TBD')}</span>
                <span className="flex flex-col items-center gap-1 px-1">
                  {fx.status === 'finished'
                    ? <span className="font-spray text-[26px] font-black leading-none text-papel tabular-nums">{fx.score_home}×{fx.score_away}</span>
                    : <span className="font-voz text-[24px] leading-none text-suave">x</span>}
                  {fx.went_to_penalties && <span className="text-[14px] leading-none text-suave">{L('pên.', 'pens')} {fx.penalty_home}-{fx.penalty_away}</span>}
                </span>
                <span className={cn('truncate text-right font-impact text-[18px] uppercase leading-tight', fx.winner_entry_id === fx.away_entry_id ? 'text-papel' : 'text-mudo')}>{fx.away_club_name ?? L('A definir', 'TBD')}</span>
              </div>
            ))}
          </Dobra>
        ))}
        {league.status === 'open' && entries.length > 0 && (
          <Dobra titulo={L('Quem entrou', "Who's in")} valor={entries.length}>
            {entries.map((e) => (
              <div key={e.id} className="flex min-h-[52px] min-w-0 items-center gap-2 bg-concreto px-4 py-2">
                <span className="min-w-0 flex-1 truncate font-impact text-[19px] uppercase leading-tight text-papel">{e.club_name}</span>
                {e.user_id === league.creator_id && <Star aria-label={L('Criador', 'Creator')} className="h-5 w-5 shrink-0 fill-ouro-27 text-ouro-27" />}
                <span className="shrink-0 font-impact text-[20px] text-papel tabular-nums">{e.overall}</span>
              </div>
            ))}
          </Dobra>
        )}
        <Dobra titulo={L('Divisão do pote', 'Pot split')}>
          <div className="grid grid-cols-3 gap-1.5">
            <NumeroRua ouro rotulo={L('campeão', 'champion')} valor={`${league.pct_champion}%`} />
            <NumeroRua rotulo={L('vice', 'runner-up')} valor={`${league.pct_vice}%`} />
            <NumeroRua rotulo={L('3º lugar', '3rd place')} valor={`${league.pct_third}%`} />
            <NumeroRua rotulo={L('4º lugar', '4th place')} valor={`${league.pct_fourth}%`} />
            <NumeroRua rotulo={L('criador', 'creator')} valor={`${league.pct_creator}%`} />
            <NumeroRua rotulo={L('casa', 'house')} valor={`${league.pct_house}%`} />
          </div>
          <p className="text-[15px] text-suave">{L(`Criada por ${league.creator_club_name}.`, `Created by ${league.creator_club_name}.`)}</p>
        </Dobra>
      </div>
    </>
  );
}

function useClubOverall(): number {
  const players = useGameStore((s) => s.players);
  return useMemo(() => {
    const all = Object.values(players ?? {});
    if (all.length === 0) return 50;
    return Math.round(all.reduce((sum, p) => sum + overallFromAttributes(p.attrs, p.pos), 0) / all.length);
  }, [players]);
}

export function PremiumLeagues() {
  const { leagueSlug } = useParams<{ leagueSlug?: string }>();
  const [tab, setTab] = useState<'open' | 'mine'>('open');
  const [leagues, setLeagues] = useState<PremiumLeague[]>([]);
  const [myLeagues, setMyLeagues] = useState<PremiumLeague[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [slugNotFound, setSlugNotFound] = useState(false);
  const [justCreated, setJustCreated] = useState(false);
  const clubOverall = useClubOverall();

  const load = useCallback(async () => {
    const [open, mine] = await Promise.all([fetchOpenLeagues(), fetchMyLeagues()]);
    setLeagues(open);
    setMyLeagues(mine);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!leagueSlug) return;
    void findLeagueBySlug(leagueSlug).then((l) => {
      if (l) { setSelectedId(l.id); setSlugNotFound(false); }
      else setSlugNotFound(true);
    });
  }, [leagueSlug]);

  // O "voltar" do topo leva pra /rewards: se a pessoa já estava lá (liga aberta por
  // toque), a rota não muda, mas a navegação sim — e é ela que fecha a liga.
  const { key: navegacao } = useLocation();
  const navegacaoInicial = useRef(navegacao);
  useEffect(() => {
    if (navegacao === navegacaoInicial.current) return;
    navegacaoInicial.current = navegacao;
    if (leagueSlug) return;
    setSelectedId(null);
    setSlugNotFound(false);
    setJustCreated(false);
    void load();
  }, [navegacao, leagueSlug, load]);

  if (selectedId) {
    return (
      <div className={COLUNA_DA_LIGA}>
        <LeagueDetailView leagueId={selectedId} clubOverall={clubOverall} justCreated={justCreated} />
      </div>
    );
  }

  const displayLeagues = tab === 'open' ? leagues : myLeagues;
  const temAlguma = leagues.length + myLeagues.length > 0;

  return (
    <div className={COLUNA_DA_LIGA}>
      <TopoPagina
        titulo={L('Ligas premiadas', 'Prize leagues')}
        linha={slugNotFound ? L('Não achamos essa liga.', "We couldn't find that league.") : loading ? L('Carregando…', 'Loading…') : L('Quatro times dividem o pote.', 'Four teams split the pot.')}
        arte="carteira"
        foco="60% 50%"
        voltar="/ligas"
      />
      <BotaoRua onClick={() => setCreateOpen(true)} className="min-h-[60px] w-full text-[24px]">{L('Criar liga', 'Create league')}</BotaoRua>

      {temAlguma && (
        <AbasRua
          ariaLabel={L('Ligas premiadas', 'Prize leagues')}
          ativa={tab}
          onChange={setTab}
          abas={[
            { id: 'open', label: L(`Abertas ${leagues.length}`, `Open ${leagues.length}`) },
            { id: 'mine', label: L(`Minhas ${myLeagues.length}`, `Mine ${myLeagues.length}`) },
          ]}
        />
      )}
      {!loading && displayLeagues.length === 0 && (
        <p className="py-2 text-[16px] text-suave">{tab === 'open' ? L('Nenhuma aberta agora. Crie a primeira.', 'None open right now. Create the first.') : L('Você ainda não entrou em nenhuma.', "You haven't joined any yet.")}</p>
      )}
      {displayLeagues.map((l) => <LeagueCard key={l.id} league={l} onClick={() => setSelectedId(l.id)} />)}

      <Dobra titulo={L('Como funciona', 'How it works')}>
        <RegrasRua
          itens={[
            L('Cada time paga a entrada em EXP e o pote junta tudo.', 'Each team pays an EXP entry and it all goes into the pot.'),
            L('É mata-mata. Começa quando a liga enche.', "It's a knockout. It starts when the league is full."),
            L('Os quatro primeiros levam prêmio. Quem cria leva 10%.', 'The top four get paid. The creator takes 10%.'),
          ]}
        />
      </Dobra>

      <CreateLeagueModal open={createOpen} onClose={() => setCreateOpen(false)} clubOverall={clubOverall} onCreated={(id) => { setJustCreated(true); void load(); if (id) setSelectedId(id); }} />
    </div>
  );
}
