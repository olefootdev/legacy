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
import { Link, useNavigate, useParams } from 'react-router-dom';
import { L } from '@/i18n/L';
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

const ROTULO = 'font-prova text-[11px] font-bold uppercase tracking-[0.18em]';
const POSTURAS: { id: Postura; rotulo: string; sub: string }[] = [
  { id: 'defensive', rotulo: L('Fechadinho', 'Locked down'), sub: L('Defende e sai no contra-ataque', 'Defend and counter') },
  { id: 'balanced', rotulo: L('Equilibrado', 'Balanced'), sub: L('O jogo do seu time', 'Your team’s game') },
  { id: 'offensive', rotulo: L('Pra cima', 'All in'), sub: L('Ataca mais, se expõe mais', 'Attack more, risk more') },
];

function Escolha({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`min-h-[44px] px-3 py-2 text-left font-sans text-[14px] font-bold ${ativo ? 'bg-rua text-asfalto-27' : 'border border-linha bg-concreto text-papel'}`}>
      {children}
    </button>
  );
}

function erroDaSala(e: string): string {
  if (/não encontrada/.test(e)) return L('Essa sala não existe mais (ou o código está errado).', 'This room no longer exists (or the code is wrong).');
  if (/já tem os dois/.test(e)) return L('Essa sala já tem os dois times.', 'This room already has both teams.');
  if (/contra você mesmo/.test(e)) return L('Você não pode jogar contra você mesmo — mande o link pro seu amigo.', 'You can’t play yourself — send the link to your friend.');
  if (/time inválido/.test(e)) return L('Seu time precisa de pelo menos 7 titulares escalados.', 'Your team needs at least 7 starters.');
  if (/motor/.test(e)) return L('O motor não respondeu. Tentem o “pronto” de novo.', 'The engine didn’t answer. Hit “ready” again.');
  return e || L('Algo deu errado. Tente de novo.', 'Something went wrong. Try again.');
}

function CartaoDoTime({ t, rotulo }: { t: TimeNaSala | null; rotulo: string }) {
  return (
    <div className="flex-1 border border-linha bg-concreto px-3 py-3">
      <p className={`${ROTULO} text-mudo`}>{rotulo}</p>
      {t ? (
        <>
          <p className="mt-1 font-impact text-[26px] uppercase leading-none" style={t.cores?.primaria ? { color: t.cores.primaria } : undefined}>{t.short}</p>
          <p className="mt-0.5 truncate font-sans text-[13px] font-bold">{t.nome}</p>
          <p className="mt-1 font-prova text-[11px] text-mudo">{L('Força', 'Strength')} {t.strength}</p>
          <p className={`mt-2 font-prova text-[11px] font-bold uppercase ${t.pronto ? 'text-rua' : t.online ? 'text-papel' : 'text-baixa'}`}>
            {t.pronto ? L('✓ Pronto', '✓ Ready') : t.online ? L('● Online', '● Online') : L('○ Fora', '○ Away')}
          </p>
        </>
      ) : (
        <p className="mt-2 font-prova text-[12px] text-mudo">{L('Esperando entrar…', 'Waiting to join…')}</p>
      )}
    </div>
  );
}

// ── /match/criar ─────────────────────────────────────────────────────────────

function Criar() {
  const navigate = useNavigate();
  const clubName = useGameStore((s) => s.club.name);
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
    <div className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6 text-papel">
      <header>
        <p className={`${ROTULO} text-rua`}>— {L('Criar partida', 'Create match')}</p>
        <h1 className="mt-1 font-impact text-[44px] uppercase leading-none">{L('Desafie um amigo', 'Challenge a friend')}</h1>
        <p className="mt-1 font-prova text-[12px] text-mudo">
          {L(`O ${clubName} contra o time dele, ao vivo, os dois ao mesmo tempo. Quem ataca decide o lance.`, `${clubName} against their team, live, both at once. Whoever attacks makes the call.`)}
        </p>
      </header>

      <section>
        <p className={`${ROTULO} mb-2 text-mudo`}>— {L('Como seu time entra', 'How your team plays')}</p>
        <div className="grid grid-cols-3 gap-2">
          {POSTURAS.map((p) => (
            <Escolha key={p.id} ativo={postura === p.id} onClick={() => setPostura(p.id)}>
              <span className="block">{p.rotulo}</span>
              <span className="block font-prova text-[10px] font-normal opacity-80">{p.sub}</span>
            </Escolha>
          ))}
        </div>
      </section>

      {provocacoes.length > 0 && (
        <section>
          <p className={`${ROTULO} mb-2 text-mudo`}>— {L('A provocação vai no convite', 'The trash talk goes in the invite')}</p>
          <div className="flex flex-col gap-1.5">
            {provocacoes.map((p) => (
              <Escolha key={p} ativo={provocacao === p} onClick={() => setProvocacao(p)}>“{p}”</Escolha>
            ))}
          </div>
        </section>
      )}

      {erro && <p className="border-l-[3px] border-baixa bg-concreto px-3 py-2 font-prova text-[12px]">{erro}</p>}
      <button type="button" disabled={criando} onClick={() => void criar()} className="min-h-[52px] bg-rua font-impact text-[22px] uppercase text-asfalto-27 disabled:opacity-60">
        {criando ? L('Criando…', 'Creating…') : L('Criar a sala', 'Create the room')}
      </button>
      <Link to="/" className="font-prova text-[12px] text-mudo underline">{L('Voltar', 'Back')}</Link>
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
    ? L(`${sala.eu.nome} te desafiou no Olefoot${sala.provocacao ? `: “${sala.provocacao}”` : '!'} Entra aqui: ${link}`, `${sala.eu.nome} challenged you on Olefoot${sala.provocacao ? `: “${sala.provocacao}”` : '!'} Join here: ${link}`)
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

  const casca = (filhos: React.ReactNode) => (
    <div className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6 text-papel">
      <header>
        <p className={`${ROTULO} text-rua`}>— {L('Criar partida', 'Create match')} · {codigo}</p>
      </header>
      {filhos}
      {erro && <p className="border-l-[3px] border-baixa bg-concreto px-3 py-2 font-prova text-[12px]">{erro}</p>}
    </div>
  );

  if (!sala) return casca(<p className="font-prova text-[12px] text-mudo">{erro ? '' : L('Abrindo a sala…', 'Opening the room…')}</p>);

  // ── O placar final ──
  if (sala.fase === 'fim' && sala.resultado) {
    const [eu, rival] = sala.resultado.placar;
    const venceu = eu > rival, empate = eu === rival;
    const titulo = sala.resultado.wo === 'rival' ? L('Vitória por W.O.', 'Win by walkover')
      : sala.resultado.wo === 'eu' ? L('Você tomou W.O.', 'You were walked over')
        : venceu ? L('Vitória!', 'You won!') : empate ? L('Empate', 'Draw') : L('Derrota', 'Defeat');
    const resenha = L(
      `${sala.eu?.nome ?? ''} ${eu} × ${rival} ${sala.rival?.nome ?? ''} no Olefoot.${venceu ? ' Freguês 😂' : empate ? ' Ninguém leva essa.' : ' Quero revanche.'}`,
      `${sala.eu?.nome ?? ''} ${eu} × ${rival} ${sala.rival?.nome ?? ''} on Olefoot.${venceu ? ' Too easy 😂' : empate ? ' Nobody takes this one.' : ' I want a rematch.'}`,
    );
    return casca(
      <>
        <div className={`border-l-[4px] ${venceu || sala.resultado.wo === 'rival' ? 'border-rua' : empate ? 'border-linha' : 'border-baixa'} bg-concreto px-4 py-5`}>
          <p className={`${ROTULO} text-mudo`}>{titulo}</p>
          <p className="mt-2 font-impact text-[56px] leading-none">
            {sala.eu?.short} {eu} <span className="text-mudo">×</span> {rival} {sala.rival?.short}
          </p>
          {placarLocal && sala.resultado.wo === null && (
            <p className="mt-2 font-prova text-[11px] text-mudo">{L('Placar conferido no servidor.', 'Score checked on the server.')}</p>
          )}
        </div>
        <a href={`https://wa.me/?text=${encodeURIComponent(resenha)}`} target="_blank" rel="noreferrer" className="flex min-h-[48px] items-center justify-center bg-rua font-impact text-[20px] uppercase text-asfalto-27">
          {L('Mandar no grupo', 'Share it')}
        </a>
        <button type="button" onClick={() => navigate('/match/criar')} className="min-h-[48px] border border-linha bg-concreto font-impact text-[20px] uppercase">
          {L('Revanche', 'Rematch')}
        </button>
        <Link to="/" className="font-prova text-[12px] text-mudo underline">{L('Voltar pra home', 'Back home')}</Link>
      </>,
    );
  }

  // ── Quem chegou pelo link e ainda não está na sala: o convite ──
  if (!sala.lado) {
    const dono = sala.convite.dono;
    if (!temTime) {
      return casca(
        <>
          <div className="border-l-[4px] border-rua bg-concreto px-4 py-5">
            <p className={`${ROTULO} text-mudo`}>{L('Você foi desafiado', 'You’ve been challenged')}</p>
            <p className="mt-1 font-impact text-[34px] uppercase leading-none">{dono.nome}</p>
            {sala.provocacao && <p className="mt-2 font-display text-[18px] font-black">“{sala.provocacao}”</p>}
          </div>
          <p className="font-prova text-[12px] text-mudo">{L('Pra aceitar, você precisa de um time. Monte o seu (leva 2 minutos) e volte pelo mesmo link.', 'To accept, you need a team. Build yours (takes 2 minutes) and come back through the same link.')}</p>
          <button type="button" onClick={() => { guardarSalaPendente(`/match/sala/${codigo}`); navigate('/fundacao'); }} className="min-h-[52px] bg-rua font-impact text-[22px] uppercase text-asfalto-27">
            {L('Montar meu time', 'Build my team')}
          </button>
        </>,
      );
    }
    return casca(
      <>
        <div className="border-l-[4px] border-rua bg-concreto px-4 py-5">
          <p className={`${ROTULO} text-mudo`}>{L('Você foi desafiado', 'You’ve been challenged')}</p>
          <p className="mt-1 font-impact text-[34px] uppercase leading-none">{dono.nome}</p>
          {sala.provocacao && <p className="mt-2 font-display text-[18px] font-black">“{sala.provocacao}”</p>}
          <p className="mt-2 font-prova text-[11px] text-mudo">{L('Ao vivo, os dois ao mesmo tempo. Quem ataca decide o lance. Quem não estiver na hora do apito toma W.O.', 'Live, both at once. Whoever attacks makes the call. Not here at kickoff? You lose by walkover.')}</p>
        </div>
        {sala.convite.temVaga ? (
          <>
            <section>
              <p className={`${ROTULO} mb-2 text-mudo`}>— {L('Como seu time entra', 'How your team plays')}</p>
              <div className="grid grid-cols-3 gap-2">
                {POSTURAS.map((p) => (
                  <Escolha key={p.id} ativo={postura === p.id} onClick={() => setPostura(p.id)}>
                    <span className="block">{p.rotulo}</span>
                    <span className="block font-prova text-[10px] font-normal opacity-80">{p.sub}</span>
                  </Escolha>
                ))}
              </div>
            </section>
            <button type="button" disabled={ocupado} onClick={() => void entrar()} className="min-h-[52px] bg-rua font-impact text-[22px] uppercase text-asfalto-27 disabled:opacity-60">
              {ocupado ? L('Entrando…', 'Joining…') : L('Aceitar o desafio', 'Accept the challenge')}
            </button>
          </>
        ) : (
          <p className="font-prova text-[12px] text-mudo">{L('Essa sala já tem os dois times.', 'This room already has both teams.')}</p>
        )}
      </>,
    );
  }

  // ── O dono esperando o amigo: o link ──
  if (sala.fase === 'esperando') {
    return casca(
      <>
        <div className="border-l-[4px] border-rua bg-concreto px-4 py-5">
          <p className={`${ROTULO} text-mudo`}>{L('Mande pro seu amigo', 'Send it to your friend')}</p>
          <p className="mt-1 font-impact text-[64px] leading-none tracking-[0.12em]">{codigo}</p>
          <p className="mt-2 break-all font-prova text-[11px] text-mudo">{link}</p>
        </div>
        <a href={`https://wa.me/?text=${encodeURIComponent(textoDoConvite)}`} target="_blank" rel="noreferrer" className="flex min-h-[52px] items-center justify-center bg-rua font-impact text-[22px] uppercase text-asfalto-27">
          {L('Mandar no WhatsApp', 'Send on WhatsApp')}
        </a>
        <button type="button" onClick={() => void copiar()} className="min-h-[44px] border border-linha bg-concreto font-sans text-[14px] font-bold">
          {copiado ? L('Copiado!', 'Copied!') : L('Copiar o convite', 'Copy the invite')}
        </button>
        <div className="flex gap-2">
          <CartaoDoTime t={sala.eu} rotulo={L('Você', 'You')} />
          <CartaoDoTime t={null} rotulo={L('Rival', 'Rival')} />
        </div>
        <p className="font-prova text-[12px] text-mudo">{L('A sala fica aberta enquanto esta tela estiver aqui. Quando ele entrar, vocês dois dão “pronto”.', 'The room stays open while this screen is up. When they join, you both hit “ready”.')}</p>
      </>,
    );
  }

  // ── O vestiário: os dois na sala ──
  if (sala.fase === 'pronta' || (sala.fase === 'jogando' && !emCampo)) {
    const contando = sala.fase === 'jogando';
    return casca(
      <>
        {sala.provocacao && <p className="font-display text-[18px] font-black">“{sala.provocacao}”</p>}
        <div className="flex gap-2">
          <CartaoDoTime t={sala.eu} rotulo={L('Você', 'You')} />
          <CartaoDoTime t={sala.rival} rotulo={L('Rival', 'Rival')} />
        </div>
        {contando ? (
          <div className="py-4 text-center">
            <p className={`${ROTULO} text-mudo`}>{L('A bola vai rolar', 'Kick-off in')}</p>
            <p className="font-spray font-black leading-none text-rua" style={{ fontSize: 'clamp(5rem, 28vw, 9rem)' }}>
              {Number.isFinite(faltaMs) ? Math.max(0, Math.ceil(faltaMs / 1000)) : '…'}
            </p>
          </div>
        ) : (
          <button type="button" disabled={ocupado || !!sala.eu?.pronto} onClick={() => void pronto()} className="min-h-[52px] bg-rua font-impact text-[22px] uppercase text-asfalto-27 disabled:opacity-60">
            {sala.eu?.pronto ? L('Esperando o rival ficar pronto…', 'Waiting for the rival…') : ocupado ? L('Chamando o motor…', 'Calling the engine…') : L('Estou pronto', 'I’m ready')}
          </button>
        )}
        <p className="font-prova text-[11px] text-mudo">{L('Durante o jogo não há troca de estilo nem replanejamento: vale o time que entrou. Cada lance do seu time é decisão sua.', 'During the match there are no style changes or replans: the team that started plays. Every play of your team is your call.')}</p>
      </>,
    );
  }

  return casca(<p className="font-prova text-[12px] text-mudo">{L('Carregando a partida…', 'Loading the match…')}</p>);
}

export default function CriarPartida() {
  const { codigo } = useParams<{ codigo?: string }>();
  if (!codigo) return <Criar />;
  return <Sala key={codigo} codigo={codigo.toUpperCase()} />;
}

