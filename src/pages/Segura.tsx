/** /segura/:minutos?j=n — "Eu segurei 14 minutos. E você?" (docs/HISTORIA.md). Joga sem conta; o placar é do motor. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { BotaoRua, TopoPagina } from '@/components/ui';
import { useGameDispatch, useGameStore } from '@/game/store';
import { L } from '@/i18n/L';
import { shareImageWithText } from '@/lib/shareImage';
import { limparMinutos } from '@/historia/historia';
import { contar, guardar, lerGuardado } from '@/historia/muroClient';
import { FIM, INICIO, PARADAS, escolhasVazias, eventosAte, lerTrecho, pedido, segurou, sementeDe, situacao, type Jeito, type Trecho } from '@/historia/segura';
import { SEMENTES } from '@/historia/seguraSementes';
import { fetchQuickPlan } from '@/match/quickPlanClient';
import { dueloDoDecisivo, montarDecisivo, textoDoDesfecho, type ClutchKey } from '@/match/quickClutch';
import type { MatchPlanEvent } from '@/match/quickPlanTypes';
import { escolhaAutomatica, type Escolhas } from '../../server/src/lib/partida/placar';

const JEITO: Record<Jeito, { nome: string; paga: string }> = {
  defend: { nome: L('Fechar tudo', 'Shut the door'), paga: L('Protege a área, entrega a bola.', 'Guards the box, gives up the ball.') },
  possession: { nome: L('Segurar a bola', 'Keep the ball'), paga: L('Esfria o jogo. Erro sai caro.', 'Slows the game. Mistakes cost.') },
  counter: { nome: L('Sair no contra-ataque', 'Hit on the break'), paga: L('Pode matar o jogo. Abre atrás.', 'Can kill the game. Opens the back.') },
};
const SEGUNDOS = 10;
const decisivoDe = (e: MatchPlanEvent) => (/^goal_/.test(e.kind) ? montarDecisivo(e, '') : null);
const mmss = (m: number) => `${m}’`;

function Decisao({ ev, aoEscolher }: { ev: MatchPlanEvent; aoEscolher: (k: string) => void }) {
  const m = montarDecisivo(ev, '')!;
  const duelo = dueloDoDecisivo(ev, m);
  const [resta, setResta] = useState(SEGUNDOS);
  const fim = useRef(aoEscolher); fim.current = aoEscolher;
  useEffect(() => { const t = setInterval(() => setResta((r) => r - 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (resta <= 0) fim.current(escolhaAutomatica(ev.decisivo!)); }, [resta, ev]);
  return (
    <section className="flex flex-col gap-4 border-l-[5px] border-rua bg-concreto px-4 py-4" aria-label={m.context}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-voz text-[30px] leading-none">{m.context}</h2>
        <span className="font-impact text-[24px] tabular-nums text-rua">{Math.max(0, resta)}</span>
      </div>
      <p className="text-[15px] text-suave">{m.intent === 'defend' ? L('Se passar, é gol.', 'If he gets through, it’s a goal.') : L('Dá para matar o jogo.', 'You can kill the game.')}</p>
      <div className="flex flex-col gap-2">
        {m.options.map((o) => {
          const d = duelo?.porOpcao[o.key];
          return (
            <button key={o.key} type="button" onClick={() => aoEscolher(o.key)} className="flex min-h-[56px] items-center justify-between gap-3 border-2 border-cal px-4 py-2 text-left hover:border-rua focus-visible:border-rua">
              <span className="font-impact text-[19px] uppercase">{o.label}</span>
              {d ? <span className="text-right text-[14px] text-suave">{d.rotuloNosso} {d.nosso}<br />{L('contra', 'against')} {d.deles}</span> : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}

type Fase = 'convite' | 'jeito' | 'motor' | 'erro' | 'jogo' | 'lance' | 'fim';

export default function Segura() {
  const { minutos } = useParams();
  const [q] = useSearchParams();
  const dispatch = useGameDispatch();
  const temClube = useGameStore((s) => !!s.userSettings?.managerProfile);
  const desafio = minutos && /^\d{1,2}$/.test(minutos) ? limparMinutos(Number(minutos)) : -1;
  const doLink = /^\d{1,3}$/.test(q.get('j') ?? '') ? Number(q.get('j')) % SEMENTES.length : null;
  const [jogo, setJogo] = useState(() => doLink ?? Math.floor(Math.random() * SEMENTES.length));
  const [fase, setFase] = useState<Fase>('convite');
  const [jeitos, setJeitos] = useState<Jeito[]>([]);
  const [trechos, setTrechos] = useState<Trecho[]>([]);
  const [escolhas, setEscolhas] = useState<Escolhas>(escolhasVazias);
  const [min, setMin] = useState<number>(INICIO);
  const [falas, setFalas] = useState<{ m: number; t: string; forte?: boolean }[]>([]);
  const eventos = useMemo(() => eventosAte(trechos), [trechos]);
  // No minuto de um lance em aberto o placar ainda é o de antes.
  const pendente = eventos.find((e) => e.minute === min && decisivoDe(e) && !escolhas.decisivos[String(min)]);
  const s = situacao(trechos, escolhas, pendente ? min - 1 : min);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; contar('segura_abriu'); return () => { vivo.current = false; }; }, []);

  const comecar = (outra = false) => {
    if (outra) setJogo((j) => (j + 1 + Math.floor(Math.random() * (SEMENTES.length - 1))) % SEMENTES.length);
    setJeitos([]); setTrechos([]); setEscolhas(escolhasVazias()); setMin(INICIO); setFalas([]); setFase('jeito');
    window.scrollTo(0, 0);
  };

  const pedirTrecho = useCallback(async (js: Jeito[]) => {
    setFase('motor');
    const plano = await fetchQuickPlan(pedido(sementeDe(jogo), trechos, js, escolhas), true);
    if (!vivo.current) return;
    if (!plano) { setFase('erro'); return; }
    if (js.length === 1) contar('segura_jogou');
    setTrechos([...trechos, lerTrecho(PARADAS[js.length - 1]!, plano)]);
    setFase('jogo');
  }, [jogo, trechos, escolhas]);
  const escolherJeito = (j: Jeito) => { const js = [...jeitos, j]; setJeitos(js); setFalas((f) => [{ m: PARADAS[js.length - 1]!, t: JEITO[j].nome, forte: true }, ...f]); void pedirTrecho(js); };

  // O relógio: um minuto por vez. Lance em aberto, parada e fim seguram.
  useEffect(() => {
    if (fase !== 'jogo') return;
    const doMinuto = eventos.filter((e) => e.minute === min);
    if (pendente) { const t = setTimeout(() => setFase('lance'), 700); return () => clearTimeout(t); }
    const t = setTimeout(() => {
      if (s.caiu != null || min >= FIM) { setFase('fim'); return; }
      const prox = min + 1;
      if (PARADAS[jeitos.length] === prox) { setMin(prox); setFase('jeito'); return; }
      setMin(prox);
    }, s.caiu != null ? 1800 : doMinuto.length ? 1700 : 650);
    return () => clearTimeout(t);
  }, [fase, min, pendente, s.caiu, jeitos.length, eventos]);

  // A fala do minuto. Gol com lance decisivo não se conta antes da escolha.
  const falado = useRef('');
  useEffect(() => {
    const marca = `${trechos.length}:${min}`;
    if (fase !== 'jogo' || falado.current === marca) return;
    falado.current = marca;
    // Uma conversa de banco por minuto, e nenhuma frase repetida.
    const doMinuto = eventos.filter((e) => e.minute === min && e.text && !decisivoDe(e));
    const novas = doMinuto.filter((e, i) => doMinuto.findIndex((x) => x.text === e.text || (x.kind === 'narrative' && e.kind === 'narrative')) === i).map((e) => ({ m: min, t: e.text, forte: /^(goal|penalty|red)_/.test(e.kind) }));
    if (novas.length) setFalas((f) => [...novas.reverse(), ...f]);
  }, [fase, min, eventos, trechos.length]);

  const decidir = (k: string) => {
    if (!pendente) return;
    const m = montarDecisivo(pendente, '')!;
    const r = textoDoDesfecho(m, k as ClutchKey, pendente.decisivo!.opcoes[k] === true);
    setEscolhas((e) => ({ ...e, decisivos: { ...e.decisivos, [String(min)]: k } }));
    setFalas((f) => [{ m: min, t: `${r.headline} ${r.feedback}`, forte: true }, ...f]);
    setFase('jogo');
  };

  const seg = segurou(s.caiu);
  useEffect(() => {
    if (fase !== 'fim') return;
    contar('segura_fim');
    if (seg > (lerGuardado().segura ?? -1)) guardar({ segura: seg });
    if (temClube) dispatch({ type: 'HISTORIA_SEGUROU', minutos: seg });
  }, [fase, seg, temClube, dispatch]);
  const mandar = async () => {
    const link = `https://game.olefoot.ai/segura/${seg}?j=${jogo}`;
    const r = await shareImageWithText({ imageUrl: `/og/segura-${seg}.jpg`, fileName: 'segura.jpg', title: L('Segura a bronca', 'Hold the line'), text: L(`Eu segurei ${seg} minutos. E você? ${link}`, `I held on for ${seg} minutes. Can you? ${link}`) });
    if (r !== 'cancelled') contar('segura_mandou');
  };

  const placar = fase === 'convite' ? null : (
    <header className="sticky top-0 z-10 -mx-3.5 flex w-[calc(100%+1.75rem)] max-w-none items-center justify-between gap-3 border-b-2 border-linha bg-asfalto-27 px-5 pb-3 pt-[max(12px,env(safe-area-inset-top))]">
      <span className="min-w-0 flex-1 font-impact text-[17px] uppercase leading-tight">{L('Terrão', 'Terrão')}</span>
      <span className="font-spray text-[48px] leading-none tabular-nums text-cal" aria-label={L(`Placar ${s.nos} a ${s.eles}`, `Score ${s.nos}-${s.eles}`)}>{s.nos} × {s.eles}</span>
      <span className="min-w-0 flex-1 text-right font-impact text-[17px] uppercase leading-tight">{L('Morro', 'Morro')}</span>
      <span className="absolute inset-x-0 bottom-[-2px] h-[4px] origin-left bg-rua transition-transform duration-500" style={{ transform: `scaleX(${(Math.min(min, FIM) - INICIO) / (FIM - INICIO)})` }} />
    </header>
  );

  return (
    <main className="min-h-svh bg-asfalto-27 text-papel">
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6 px-3.5 pb-16">
        {placar}
        {fase === 'convite' ? (
          <section className="flex flex-col gap-6 pt-3.5">
            <TopoPagina titulo={L('Segura', 'Hold on')} arte="partida" voltar="/" className="min-h-[300px]" />
            <h1 className="font-voz text-[clamp(38px,11vw,60px)] leading-[0.95]">{desafio >= 0 ? L(`Seguraram ${desafio} ${desafio === 1 ? 'minuto' : 'minutos'}. E você?`, `They held on for ${desafio} ${desafio === 1 ? 'minute' : 'minutes'}. Can you?`) : L('Você ganha por 1 a 0. Faltam 20 minutos.', 'You lead 1-0. Twenty minutes to go.')}</h1>
            {desafio >= 0 ? <p className="text-[17px] text-suave">{L('Você ganha por 1 a 0. Faltam 20 minutos.', 'You lead 1-0. Twenty minutes to go.')}</p> : null}
            <BotaoRua className="w-full" onClick={() => comecar()}>{L('Assumir', 'Take over')}</BotaoRua>
          </section>
        ) : null}
        {fase !== 'convite' && fase !== 'fim' ? <p className="font-spray text-[84px] leading-none tabular-nums text-rua" aria-live="off">{mmss(min)}</p> : null}
        {fase === 'jeito' ? (
          <section className="flex flex-col gap-3">
            <h2 className="font-voz text-[32px] leading-none">{jeitos.length === 2 ? L('Últimos sete minutos.', 'Last seven minutes.') : L('Como segurar?', 'How to hold on?')}</h2>
            {(Object.keys(JEITO) as Jeito[]).map((j) => (
              <button key={j} type="button" onClick={() => escolherJeito(j)} className="flex min-h-[72px] flex-col justify-center border-2 border-cal px-4 py-3 text-left hover:border-rua focus-visible:border-rua">
                <span className="font-impact text-[20px] uppercase">{JEITO[j].nome}{jeitos[jeitos.length - 1] === j ? L(' · agora', ' · now') : ''}</span>
                <span className="text-[14px] text-suave">{JEITO[j].paga}</span>
              </button>
            ))}
          </section>
        ) : null}
        {fase === 'motor' ? <p className="text-[16px] text-suave" aria-live="polite">{jeitos.length === 1 ? L('Entrando em campo. Pode levar um minuto.', 'Taking the pitch. It can take a minute.') : L('O time se ajeita…', 'The team shuffles…')}</p> : null}
        {fase === 'erro' ? (
          <section className="flex flex-col gap-3" role="alert">
            <p className="text-[16px]">{L('Sem conexão. A partida está parada.', 'No connection. The match is paused.')}</p>
            <BotaoRua className="w-full" onClick={() => void pedirTrecho(jeitos)}>{L('Tentar de novo', 'Try again')}</BotaoRua>
          </section>
        ) : null}
        {fase === 'lance' && pendente ? <Decisao key={min} ev={pendente} aoEscolher={decidir} /> : null}
        {fase === 'fim' ? (
          <section className="flex flex-col gap-5">
            <h1 className="font-voz text-[clamp(52px,15vw,80px)] leading-[0.9]">{seg === FIM - INICIO ? L('Segurou até o fim', 'Held to the end') : L(`Caiu aos ${s.caiu}. Segurou ${seg} ${seg === 1 ? 'minuto' : 'minutos'}`, `Fell in the ${s.caiu}th. Held on for ${seg} ${seg === 1 ? 'minute' : 'minutes'}`)}</h1>
            {desafio >= 0 ? <p className="text-[18px] text-rua">{seg > desafio ? L(`Passou os ${desafio} de quem mandou.`, `You beat the ${desafio} you were sent.`) : seg === desafio ? L('Empatou com quem mandou.', 'Level with whoever sent it.') : L(`Quem mandou segurou ${desafio}.`, `Whoever sent it held ${desafio}.`)}</p> : null}
            <BotaoRua className="w-full" onClick={() => void mandar()}>{L('Desafiar', 'Challenge')}</BotaoRua>
            <BotaoRua variante="contorno" className="w-full" onClick={() => comecar()}>{L('Tentar de novo', 'Try again')}</BotaoRua>
            <BotaoRua variante="contorno" className="w-full" onClick={() => comecar(true)}>{L('Outra partida', 'Another match')}</BotaoRua>
            {temClube ? <BotaoRua variante="contorno" to="/historia" className="w-full">{L('Ver história', 'See story')}</BotaoRua> : (
              <div className="flex flex-col gap-3 border-l-[5px] border-rua bg-concreto px-4 py-4">
                <h2 className="font-voz text-[28px] leading-none">{L('Agora com o seu time', 'Now with your own team')}</h2>
                <BotaoRua variante="contorno" to="/register" className="w-full">{L('Criar clube', 'Create club')}</BotaoRua>
              </div>
            )}
          </section>
        ) : null}
        {falas.length ? (
          <ol className="flex flex-col" aria-live="polite">
            {falas.map((f, i) => <li key={`${falas.length - i}`} className={`flex gap-4 border-b border-linha py-3 text-[15px] leading-snug ${f.forte ? 'text-papel' : 'text-suave'}`}><span className="w-8 shrink-0 font-impact text-rua">{mmss(f.m)}</span><span className={f.forte ? 'font-bold' : ''}>{f.t}</span></li>)}
          </ol>
        ) : null}
      </div>
    </main>
  );
}
