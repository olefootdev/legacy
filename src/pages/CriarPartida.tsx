/**
 * CRIAR PARTIDA (14/12, docs/CRIAR-PARTIDA.md) — o duelo ao vivo entre dois managers.
 *
 * /match/criar          → escolher a postura e a provocação, criar a sala (vira um código + link).
 * /match/sala/:codigo   → o convite (quem chega pelo link), o vestiário (os dois "prontos"), a partida
 *                         (a mesma Partida 3D da Partida Rápida, com a sala no lugar do motor) e o placar final.
 *
 * Quem ataca decide o lance; o lance do rival segura o jogo até a escolha dele chegar. Quem não estava no
 * apito toma W.O.; quem cai depois não (vai na escolha automática). Tudo o que decide está no servidor (server/src/lib/sala.ts).
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { L } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { BotaoRua, Dobra, LinhaPorta, SecaoRua, TopoPagina } from '@/components/ui';
import { useGameStore } from '@/game/store';
import { track } from '@/analytics/track';
import { guardarSalaPendente } from '@/supabase/expansaoConvite';
import {
  criarSala, entrarNaSala, fecharSala, ficarPronto, lerProvocacoes, pontedoDuelo, verSala,
  type Postura, type VistaDaSala, type TimeNaSala,
} from '@/match/salaClient';
import type { SalaNoJogo } from '@/pages/MatchQuickEngaged';

import { lazyRetry } from '@/lib/lazyRetry';
const MatchQuickEngaged = lazyRetry(() => import('@/pages/MatchQuickEngaged'));

const POSTURAS: { id: Postura; rotulo: string }[] = [
  { id: 'defensive', rotulo: L('Defender', 'Defend') },
  { id: 'balanced', rotulo: L('Equilibrar', 'Balance') },
  { id: 'offensive', rotulo: L('Atacar', 'Attack') },
];
const CONTORNO = 'flex min-h-[52px] w-full items-center justify-center border-2 border-papel font-impact text-[20px] uppercase text-papel hover:bg-papel hover:text-asfalto-27';
const PRINCIPAL = 'min-h-[58px] w-full text-[24px]';

function Escolha({ ativo, onClick, children, className }: { ativo: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" aria-pressed={ativo} onClick={onClick} className={cn('min-h-[52px] px-3 py-2 text-left text-[16px] leading-snug', ativo ? 'bg-papel text-asfalto-27' : 'border-2 border-linha text-suave hover:border-papel', className)}>
      {children}
    </button>
  );
}

function EscolherPostura({ postura, setPostura }: { postura: Postura; setPostura: (p: Postura) => void }) {
  return (
    <section className="flex flex-col gap-2">
      <SecaoRua label={L('Seu time vai', 'Your team will')} />
      <div className="grid grid-cols-3 gap-2">
        {POSTURAS.map((p) => (
          <Escolha key={p.id} ativo={postura === p.id} onClick={() => setPostura(p.id)} className="px-1 text-center font-impact text-[clamp(16px,4.8vw,21px)] uppercase leading-none">{p.rotulo}</Escolha>
        ))}
      </div>
    </section>
  );
}

const Erro = ({ texto }: { texto: string }) => <p role="alert" className="border-l-[4px] border-baixa bg-concreto px-4 py-3 text-[16px]">{texto}</p>;

function erroDaSala(e: string): string {
  if (/não encontrada/.test(e)) return L('Essa sala não existe mais.', 'This room no longer exists.');
  if (/já tem os dois/.test(e)) return L('Essa sala já tem os dois times.', 'This room already has both teams.');
  if (/contra você mesmo/.test(e)) return L('Essa sala é sua. Mande o link.', 'This is your room. Send the link.');
  if (/time inválido/.test(e)) return L('Escale pelo menos 7 titulares.', 'Pick at least 7 starters.');
  if (/motor/.test(e)) return L('Não carregou. Toquem em Pronto de novo.', 'It didn’t load. Hit Ready again.');
  return e || L('Algo deu errado. Tente de novo.', 'Something went wrong. Try again.');
}

function CartaoDoTime({ t, rotulo }: { t: TimeNaSala | null; rotulo: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5 bg-concreto p-4">
      <p className="font-impact text-[34px] uppercase leading-none" style={t?.cores?.primaria ? { color: t.cores.primaria } : undefined}>{t ? t.short : '?'}</p>
      <p className="truncate text-[15px] text-suave">{t ? t.nome : rotulo}</p>
      <p className={cn('font-impact text-[18px] uppercase leading-none', t?.pronto ? 'text-alta' : t?.online ? 'text-papel' : 'text-mudo')}>
        {!t ? L('Esperando', 'Waiting') : t.pronto ? L('Pronto', 'Ready') : t.online ? L('Na sala', 'In room') : L('Fora', 'Away')}
      </p>
    </div>
  );
}

// ── /match/criar ─────────────────────────────────────────────────────────────

function Criar() {
  const navigate = useNavigate();
  const [postura, setPostura] = useState<Postura>('balanced');
  const [provocacoes, setProvocacoes] = useState<string[]>([]);
  const [provocacao, setProvocacao] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => { void lerProvocacoes().then((p) => { setProvocacoes(p); setProvocacao(p[0] ?? null); }); }, []);

  const criar = async () => {
    setCriando(true);
    setErro(null);
    const r = await criarSala(postura, provocacao);
    setCriando(false);
    if ('erro' in r) { setErro(erroDaSala(r.erro)); return; }
    track('sala_criada', { postura });
    navigate(`/match/sala/${r.codigo}`, { replace: true });
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3.5 px-3.5 pb-8 text-papel">
      <TopoPagina titulo={L('Desafiar', 'Challenge')} linha={L('Você e um amigo, ao vivo.', 'You and a friend, live.')} arte="amigo" foco="50% 30%" voltar="/" />
      <EscolherPostura postura={postura} setPostura={setPostura} />
      {erro && <Erro texto={erro} />}
      <BotaoRua disabled={criando} onClick={() => void criar()} className={PRINCIPAL}>{criando ? L('Criando…', 'Creating…') : L('Criar sala', 'Create room')} <span aria-hidden>→</span></BotaoRua>
      {provocacoes.length > 0 && (
        <Dobra titulo={L('Provocação', 'Trash talk')}>
          <div className="flex flex-col gap-2">
            {provocacoes.map((p) => (
              <Escolha key={p} ativo={provocacao === p} onClick={() => setProvocacao(p)}>“{p}”</Escolha>
            ))}
          </div>
        </Dobra>
      )}
      <Dobra titulo={L('Como funciona', 'How it works')}>
        <p className="text-[16px] leading-snug text-suave">{L('Você recebe um link para o seu amigo. Quem ataca decide o lance. Quem não estiver no apito perde.', 'You get a link for your friend. Whoever attacks makes the call. Miss kick-off and you lose.')}</p>
      </Dobra>
    </div>
  );
}

// ── /match/sala/:codigo ──────────────────────────────────────────────────────

function Sala({ codigo }: { codigo: string }) {
  const navigate = useNavigate();
  const [sala, setSala] = useState<VistaDaSala | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [postura, setPostura] = useState<Postura>('balanced');
  const [copiado, setCopiado] = useState(false);
  /** Diferença entre o relógio do servidor e o daqui (o apito é no relógio dele). */
  const desvioRef = useRef(0);
  const [agora, setAgora] = useState(Date.now());
  const [emCampo, setEmCampo] = useState(false);
  const [placarLocal, setPlacarLocal] = useState<{ home: number; away: number } | null>(null);
  const temTime = useGameStore((s) => Object.keys(s.players ?? {}).length >= 7);

  const aplicar = useCallback((s: VistaDaSala) => {
    desvioRef.current = s.agora - Date.now();
    setSala(s);
  }, []);

  // Consulta a sala: 1,5 s fora de campo; em campo, 3 s (a ponte das escolhas consulta mais quando precisa).
  useEffect(() => {
    let vivo = true;
    let t = 0;
    const olhar = async () => {
      const r = await verSala(codigo);
      if (!vivo) return;
      if ('sala' in r) { aplicar(r.sala); setErro(null); } else setErro(erroDaSala(r.erro));
      const fim = 'sala' in r && r.sala.fase === 'fim';
      if (!fim) t = window.setTimeout(() => void olhar(), emCampo ? 3000 : 1500);
    };
    void olhar();
    return () => { vivo = false; window.clearTimeout(t); };
  }, [codigo, emCampo, aplicar]);

  // A contagem do apito.
  useEffect(() => {
    if (sala?.fase !== 'jogando' || emCampo) return undefined;
    const iv = window.setInterval(() => setAgora(Date.now()), 250);
    return () => window.clearInterval(iv);
  }, [sala?.fase, emCampo]);
  const faltaMs = sala?.inicioEm ? sala.inicioEm - (agora + desvioRef.current) : Infinity;
  useEffect(() => {
    if (sala?.fase === 'jogando' && sala.plano && faltaMs <= 0 && !emCampo) setEmCampo(true);
  }, [sala?.fase, sala?.plano, faltaMs, emCampo]);
  // O fim (ou o W.O.) tira do campo.
  useEffect(() => { if (sala?.fase === 'fim') setEmCampo(false); }, [sala?.fase]);

  const ponte = useMemo(
    () => (sala?.plano && sala.rival ? pontedoDuelo(codigo, sala.rival.nome, aplicar) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [codigo, !!sala?.plano, sala?.rival?.nome, aplicar],
  );
  useEffect(() => () => ponte?.parar(), [ponte]);

  const aoTerminar = useCallback((placar: { home: number; away: number }) => {
    setPlacarLocal(placar);
    void fecharSala(codigo).then((r) => {
      if ('sala' in r) {
        aplicar(r.sala);
        const p = r.sala.resultado?.placar;
        if (p && (p[0] !== placar.home || p[1] !== placar.away)) console.warn('[sala] placar do aparelho ≠ placar oficial', placar, p);
        track('sala_fim', { codigo, placar: p?.join('x') });
      }
    });
  }, [codigo, aplicar]);

  const salaNoJogo = useMemo<SalaNoJogo | null>(() => {
    if (!sala?.plano || !sala.rival || !sala.elencoRival || !ponte) return null;
    return {
      codigo, plano: sala.plano, duelo: ponte, aoTerminar,
      rival: { nome: sala.rival.nome, short: sala.rival.short, strength: sala.rival.strength, lineup: sala.elencoRival.lineup },
    };
    // O plano não muda depois do apito: a partida monta uma vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigo, !!sala?.plano, ponte, aoTerminar]);

  const link = typeof window !== 'undefined' ? `${window.location.origin}/match/sala/${codigo}` : `/match/sala/${codigo}`;
  const textoDoConvite = sala?.eu
    ? L(`${sala.eu.nome} desafiou você no Olefoot${sala.provocacao ? `: “${sala.provocacao}”` : '!'} Entre aqui: ${link}`, `${sala.eu.nome} challenged you on Olefoot${sala.provocacao ? `: “${sala.provocacao}”` : '!'} Join here: ${link}`)
    : link;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(textoDoConvite); setCopiado(true); window.setTimeout(() => setCopiado(false), 1800); } catch { /* sem clipboard */ }
  };

  const entrar = async () => {
    setOcupado(true);
    const r = await entrarNaSala(codigo, postura);
    setOcupado(false);
    if ('erro' in r) { setErro(erroDaSala(r.erro)); return; }
    track('sala_aceita', { postura });
    const v = await verSala(codigo);
    if ('sala' in v) aplicar(v.sala);
  };
  const pronto = async () => {
    setOcupado(true);
    const r = await ficarPronto(codigo);
    setOcupado(false);
    if ('erro' in r) { setErro(erroDaSala(r.erro)); return; }
    aplicar(r.sala);
  };

  // ── Em campo: a Partida 3D com a sala no lugar do motor ──
  if (emCampo && salaNoJogo) {
    return (
      <Suspense fallback={null}>
        <MatchQuickEngaged aoVivoInicial sala={salaNoJogo} />
      </Suspense>
    );
  }

  const casca = (titulo: string, filhos: React.ReactNode, linha?: string) => (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3.5 px-3.5 pb-8 pt-3.5 text-papel">
      <TopoPagina titulo={titulo} linha={linha} arte="amigo" foco="50% 30%" voltar="/match/criar" className="min-h-[170px] sm:min-h-[220px]" />
      {filhos}
      {erro && <Erro texto={erro} />}
    </div>
  );
  const provocacao = sala?.provocacao ? <p className="font-voz text-[28px] leading-[1.05]">“{sala.provocacao}”</p> : null;

  if (!sala) {
    return casca(L('Sala', 'Room'), erro
      ? <BotaoRua to="/match/criar" className={PRINCIPAL}>{L('Criar sala', 'Create room')}</BotaoRua>
      : <p className="text-[16px] text-suave">{L('Abrindo a sala…', 'Opening the room…')}</p>);
  }

  // ── O placar final ──
  if (sala.fase === 'fim' && sala.resultado) {
    const [eu, rival] = sala.resultado.placar;
    const venceu = eu > rival, empate = eu === rival;
    const titulo = sala.resultado.wo === 'rival' ? L('Vitória', 'Win')
      : sala.resultado.wo === 'eu' ? L('Você faltou', 'You missed it')
        : venceu ? L('Vitória', 'Win') : empate ? L('Empate', 'Draw') : L('Derrota', 'Defeat');
    const resenha = L(
      `${sala.eu?.nome ?? ''} ${eu} × ${rival} ${sala.rival?.nome ?? ''} no Olefoot.${venceu ? ' Freguês 😂' : empate ? ' Ninguém leva essa.' : ' Quero revanche.'}`,
      `${sala.eu?.nome ?? ''} ${eu} × ${rival} ${sala.rival?.nome ?? ''} on Olefoot.${venceu ? ' Too easy 😂' : empate ? ' Nobody takes this one.' : ' I want a rematch.'}`,
    );
    return casca(titulo,
      <>
        <div className="flex min-w-0 flex-col items-center gap-3 bg-concreto px-4 py-6">
          <p className="font-spray text-[clamp(72px,24vw,130px)] font-black leading-none text-rua tabular-nums">{eu}×{rival}</p>
          <p className="flex w-full min-w-0 justify-between gap-3 font-impact text-[22px] uppercase leading-none">
            <span>{sala.eu?.short}</span><span className="text-mudo">{sala.rival?.short}</span>
          </p>
        </div>
        <BotaoRua onClick={() => navigate('/match/criar')} className={PRINCIPAL}>{L('Revanche', 'Rematch')} <span aria-hidden>→</span></BotaoRua>
        <a href={`https://wa.me/?text=${encodeURIComponent(resenha)}`} target="_blank" rel="noreferrer" className={CONTORNO}>{L('Enviar', 'Share')}</a>
        <LinhaPorta titulo={L('Início', 'Home')} to="/" />
      </>,
      sala.resultado.wo === 'rival' ? L('O rival não apareceu.', 'Your rival didn’t show.') : sala.resultado.wo === 'eu' ? L('Você não estava no apito.', 'You weren’t there at kick-off.') : undefined,
    );
  }

  // ── Quem chegou pelo link e ainda não está na sala: o convite ──
  if (!sala.lado) {
    const dono = sala.convite.dono;
    if (!temTime) {
      return casca(L('Desafio', 'Challenge'),
        <>
          <p className="font-impact text-[clamp(34px,10vw,52px)] uppercase leading-none [overflow-wrap:anywhere]">{dono.nome}</p>
          {provocacao}
          <BotaoRua onClick={() => { guardarSalaPendente(`/match/sala/${codigo}`); navigate('/fundacao'); }} className={PRINCIPAL}>{L('Montar time', 'Build team')} <span aria-hidden>→</span></BotaoRua>
          <p className="text-[16px] text-suave">{L('Leva 2 minutos. Depois volte por este link.', 'Takes 2 minutes. Then come back to this link.')}</p>
        </>,
        L('Você foi desafiado.', 'You’ve been challenged.'),
      );
    }
    return casca(L('Desafio', 'Challenge'),
      <>
        <p className="font-impact text-[clamp(34px,10vw,52px)] uppercase leading-none [overflow-wrap:anywhere]">{dono.nome}</p>
        {provocacao}
        {sala.convite.temVaga ? (
          <>
            <EscolherPostura postura={postura} setPostura={setPostura} />
            <BotaoRua disabled={ocupado} onClick={() => void entrar()} className={PRINCIPAL}>{ocupado ? L('Entrando…', 'Joining…') : L('Aceitar', 'Accept')} <span aria-hidden>→</span></BotaoRua>
            <p className="text-[16px] text-suave">{L('Ao vivo. Quem faltar no apito perde.', 'Live. Miss kick-off and you lose.')}</p>
          </>
        ) : (
          <>
            <p className="text-[16px] text-suave">{L('A sala já está cheia.', 'The room is already full.')}</p>
            <BotaoRua to="/match/criar" className={PRINCIPAL}>{L('Criar sala', 'Create room')}</BotaoRua>
          </>
        )}
      </>,
      L('Você foi desafiado.', 'You’ve been challenged.'),
    );
  }

  // ── O dono esperando o amigo: o link ──
  if (sala.fase === 'esperando') {
    return casca(L('Convide', 'Invite'),
      <>
        <p className="bg-ouro-27 px-4 py-5 text-center font-impact text-[clamp(56px,18vw,96px)] leading-none text-asfalto-27">{codigo}</p>
        <a href={`https://wa.me/?text=${encodeURIComponent(textoDoConvite)}`} target="_blank" rel="noreferrer" className="flex min-h-[58px] items-center justify-center bg-rua font-impact text-[24px] uppercase text-asfalto-27 shadow-[5px_5px_0_var(--color-papel)]">
          WhatsApp <span aria-hidden className="ml-2">→</span>
        </a>
        <button type="button" onClick={() => void copiar()} className={CONTORNO}>{copiado ? L('Copiado', 'Copied') : L('Copiar link', 'Copy link')}</button>
        <div className="flex gap-2.5">
          <CartaoDoTime t={sala.eu} rotulo={L('Você', 'You')} />
          <CartaoDoTime t={null} rotulo={L('Seu amigo', 'Your friend')} />
        </div>
      </>,
      L('Fique aqui até ele entrar.', 'Stay here until they join.'),
    );
  }

  // ── O vestiário: os dois na sala ──
  if (sala.fase === 'pronta' || (sala.fase === 'jogando' && !emCampo)) {
    const contando = sala.fase === 'jogando';
    return casca(L('Vestiário', 'Locker room'),
      <>
        <div className="flex gap-2.5">
          <CartaoDoTime t={sala.eu} rotulo={L('Você', 'You')} />
          <CartaoDoTime t={sala.rival} rotulo={L('Rival', 'Rival')} />
        </div>
        {provocacao}
        {contando ? (
          <p aria-live="polite" className="py-4 text-center font-spray font-black leading-none text-rua" style={{ fontSize: 'clamp(5rem, 28vw, 9rem)' }}>
            {Number.isFinite(faltaMs) ? Math.max(0, Math.ceil(faltaMs / 1000)) : '…'}
          </p>
        ) : (
          <BotaoRua disabled={ocupado || !!sala.eu?.pronto} onClick={() => void pronto()} className={PRINCIPAL}>
            {sala.eu?.pronto ? L('Esperando o rival…', 'Waiting for rival…') : ocupado ? L('Carregando…', 'Loading…') : L('Pronto', 'Ready')}
          </BotaoRua>
        )}
      </>,
      L('Você decide cada ataque do seu time.', 'You call every attack for your team.'),
    );
  }

  return casca(L('Sala', 'Room'), <p className="text-[16px] text-suave">{L('Carregando a partida…', 'Loading the match…')}</p>);
}

export default function CriarPartida() {
  const { codigo } = useParams<{ codigo?: string }>();
  if (!codigo) return <Criar />;
  return <Sala key={codigo} codigo={codigo.toUpperCase()} />;
}

