/** /historia — o modo história "9 de Respeito" (docs/HISTORIA.md). */
import { deitarTela } from '@/partidaViva/orientacao';
import { ligarSom } from '@/partidaViva/som';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton } from '@/components/BackButton';
import { BotaoRua, SecaoRua } from '@/components/ui';
import { overallFromAttributes } from '@/entities/player';
import { useGameDispatch, useGameStore } from '@/game/store';
import { CardDoCraque, MontarCard } from '@/historia/CardDoCraque';
import { cardDe } from '@/historia/card';
import { desenharCard, textoDoCard } from '@/historia/cardPraMandar';
import { CAPITULOS, capitulo, finaisCom, perguntaCom, type Capitulo, type Opcao } from '@/historia/capitulos';
import { TIMES, adversarioDoCapitulo } from '@/historia/chefes';
import { desenharCapa, textoDaCapa } from '@/historia/capaPraMandar';
import { LETRAS_DO_NOME, PREMIO, ajusteDoChefe, capituloAberto, limparNome, quantosVencidos, venceuCapitulo, type HistoriaState, type UltimoJogo } from '@/historia/historia';
import { Palco, arte } from '@/historia/Palco';
import { L, LOCALE } from '@/i18n/L';
import { shareImageWithText } from '@/lib/shareImage';
import { cn } from '@/lib/utils';
import { buildFatigueByIdMap } from '@/systems/fatigue';
import { medalhasPorMostrar } from '@/respeito/respeito';
import { NoveDeRespeito } from '@/respeito/NoveDeRespeito';

const nf = (n: number) => n.toLocaleString(LOCALE);
const some = (e: React.SyntheticEvent<HTMLImageElement>) => { e.currentTarget.style.visibility = 'hidden'; };

function Quadro({ src, className, children }: { src: string; className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn('relative overflow-hidden bg-concreto', className)}>
      <img src={arte(src)} alt="" onError={some} style={{ height: '100%' }} className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-asfalto-27 via-asfalto-27/30 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4">{children}</div>
    </div>
  );
}

function Escolha({ opcoes, feita, aoEscolher }: { opcoes: readonly Opcao[]; feita?: string; aoEscolher: (id: string) => void }) {
  const o = opcoes.find((x) => x.id === feita);
  if (o) {
    return (
      <div className="flex flex-col gap-1 border-l-[5px] border-rua bg-concreto px-4 py-3" aria-live="polite">
        <span className="font-impact text-[17px] uppercase text-rua">{o.rotulo}</span>
        <p className="text-[15px] leading-snug text-papel">{o.depois}</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {opcoes.map((x) => <BotaoRua key={x.id} variante="contorno" className="w-full whitespace-normal py-3 text-center" onClick={() => aoEscolher(x.id)}>{x.rotulo}</BotaoRua>)}
    </div>
  );
}

function NomeAGiz({ inicial }: { inicial: string }) {
  const dispatch = useGameDispatch();
  const [nome, setNome] = useState(inicial);
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); dispatch({ type: 'HISTORIA_NOME', nome }); }}>
      <label htmlFor="nome9" className="font-voz text-[28px] leading-none text-papel">{L('Quem te ensinou a amar o jogo?', 'Who taught you to love the game?')}</label>
      <input
        id="nome9" value={nome} onChange={(e) => setNome(limparNome(e.target.value))} maxLength={LETRAS_DO_NOME} autoComplete="off" enterKeyHint="done"
        placeholder={L('Seu Nelson, Vó Lurdes, Tia Rê', 'Grandpa Joe, Aunt Rose')}
        style={{ fontSize: 'clamp(26px, 8vw, 40px)' }}
        className="min-h-[60px] w-full border-b-4 border-cal bg-transparent font-spray uppercase text-cal outline-none placeholder:text-[17px] placeholder:text-mudo focus-visible:border-rua"
      />
      <p className="font-prova text-[12px] text-mudo">{L('Fica só no seu jogo. Ninguém mais vê.', 'It stays in your game. Nobody else sees it.')}</p>
      <BotaoRua type="submit" disabled={!nome.trim()}>{L('Escrever na parede', 'Write it on the wall')}</BotaoRua>
    </form>
  );
}

/** Cansaço médio dos titulares; a história avisa a partir de 40. */
const CANSADO = 40;
function useCansaco(): number {
  return useGameStore((s) => {
    const f = buildFatigueByIdMap(s.players, s.playerHealth);
    const xi = Object.values(s.lineup).filter((id) => s.players[id]);
    return xi.length ? Math.round(xi.reduce((a, id) => a + (f[id] ?? 0), 0) / xi.length) : 0;
  });
}
function AvisoDeCansaco({ quanto }: { quanto: number }) {
  return (
    <div className="flex flex-col gap-2 border-l-[5px] border-rua bg-concreto px-4 py-3">
      <span className="font-impact text-[17px] uppercase text-rua">{L(`Time cansado: ${quanto}%`, `Tired team: ${quanto}%`)}</span>
      <p className="text-[15px] leading-snug text-papel">{L('Assim fica bem mais difícil vencer. Dê descanso no treino, troque quem está pior ou volte amanhã.', 'Winning gets much harder like this. Rest them in training, swap the worst off or come back tomorrow.')}</p>
      <Link to="/clube/treino" className="flex min-h-[44px] items-center self-start font-impact text-[15px] uppercase text-rua">{L('Dar descanso', 'Rest the team')} →</Link>
    </div>
  );
}

function MeuCard({ h }: { h: HistoriaState | undefined }) {
  const card = useGameStore((s) => cardDe(s.players));
  const titular = useGameStore((s) => !!card && Object.values(s.lineup).includes(card.id));
  const clube = useGameStore((s) => s.club.name);
  const [montando, setMontando] = useState(false);
  const [mandando, setMandando] = useState(false);
  const [imagem, setImagem] = useState<string | null>(null);
  const feitos = quantosVencidos(h);
  if (montando) return <section className="border-2 border-rua p-4"><MontarCard atual={card} feito={() => { setMontando(false); setImagem(null); }} depois={() => setMontando(false)} /></section>;
  if (!card) {
    return (
      <section className="flex flex-col gap-3 border-2 border-dashed border-rua p-4">
        <h2 className="font-voz text-[30px] leading-none text-papel">{L('Monte o seu craque', 'Make your star')}</h2>
        <p className="text-[15px] leading-snug text-suave">{L('Escolha um rosto, um apelido e a posição. Sem foto, de graça.', 'Pick a face, a nickname and a position. No photo, free.')}</p>
        <BotaoRua className="w-full" onClick={() => setMontando(true)}>{L('Montar o card', 'Make the card')}</BotaoRua>
      </section>
    );
  }
  const mandar = async () => {
    setMandando(true);
    try {
      const url = imagem ?? await desenharCard(card, clube, feitos);
      setImagem(url);
      await shareImageWithText({ imageUrl: url, text: textoDoCard(card), fileName: 'olefoot-card.png' });
    } finally { setMandando(false); }
  };
  return (
    <section className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-4 sm:gap-6">
      <CardDoCraque p={card} feitos={feitos} />
      <div className="flex min-w-0 flex-col gap-2">
        <p className="text-[15px] leading-snug text-papel">{feitos >= 7 ? L('Dono da cidade.', 'Owner of the city.') : titular ? L('Está no time titular. Cada capítulo vencido dá mais força.', 'In the starting team. Every chapter won adds strength.') : L('Está no banco. Escale para jogar.', 'On the bench. Put them in the line-up to play.')}</p>
        {!titular ? <BotaoRua to="/clube/elenco" className="w-full">{L('Escalar', 'Line-up')}</BotaoRua> : null}
        <BotaoRua variante="contorno" className="w-full whitespace-normal" busy={mandando} onClick={() => void mandar()}>{L('Mandar o card', 'Send the card')}</BotaoRua>
        {imagem ? <a href={imagem} download="olefoot-card.png" className="flex min-h-[44px] items-center font-impact text-[15px] uppercase text-rua">{L('Baixar', 'Download')}</a> : null}
        <button type="button" onClick={() => setMontando(true)} className="min-h-[44px] self-start text-left font-impact text-[15px] uppercase text-suave">{L('Mudar o card', 'Change the card')}</button>
        <Link to="/criar-jogador" className="flex min-h-[44px] items-center font-impact text-[15px] uppercase text-suave">{L('Quero o meu rosto em 3D', 'I want my face in 3D')}</Link>
      </div>
    </section>
  );
}

function Mapa({ h, abrir }: { h: HistoriaState | undefined; abrir: (n: number) => void }) {
  const feitos = quantosVencidos(h);
  return (
    <>
      <section className="flex min-w-0 items-center gap-5 sm:gap-8">
        <NoveDeRespeito nivel={feitos === 7 ? 9 : feitos + 1} className="h-44 w-auto shrink-0 sm:h-56" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <h1 className="font-voz text-[clamp(38px,10vw,68px)] leading-[0.9] text-papel">{L('9 de Respeito', '9 of Respect')}</h1>
          <p className="text-[15px] leading-snug text-suave">{L('Sete campos, sete donos. Cada vitória pinta um traço do 9 que arrancaram da parede.', 'Seven pitches, seven owners. Each win paints one stroke of the 9 they tore off the wall.')}</p>
          <span className="font-impact text-[17px] uppercase text-rua">{L(`${feitos} de 7 capítulos · ${h?.missoes.length ?? 0} de 7 missões`, `${feitos} of 7 chapters · ${h?.missoes.length ?? 0} of 7 missions`)}</span>
        </div>
      </section>
      {h?.nome9 || feitos ? <MeuCard h={h} /> : null}
      <ol className="flex flex-col gap-3">
        {CAPITULOS.map((c) => {
          const aberto = capituloAberto(h, c.n);
          const v = h?.vencidos[c.n];
          return (
            <li key={c.n}>
              <button type="button" disabled={!aberto} onClick={() => abrir(c.n)} className={cn('relative flex min-h-[112px] w-full items-end overflow-hidden border-2 p-4 text-left', aberto ? (v ? 'border-linha' : 'border-rua') : 'border-dashed border-linha')}>
                {aberto ? <><img src={arte(`cena-${c.n}`)} alt="" loading="lazy" onError={some} style={{ height: '100%' }} className="absolute inset-0 h-full w-full object-cover" /><span className="absolute inset-0 bg-gradient-to-r from-asfalto-27 via-asfalto-27/70 to-transparent" /></> : null}
                <span className="relative flex min-w-0 flex-1 flex-col gap-1">
                  <span className={cn('font-impact text-[14px] uppercase', aberto ? 'text-rua' : 'text-mudo')}>{L(`Capítulo ${c.n}`, `Chapter ${c.n}`)}</span>
                  <span className={cn('font-voz text-[36px] leading-none', aberto ? 'text-papel' : 'text-fio')}>{c.nome}</span>
                  <span className={cn('font-prova text-[12px]', aberto ? 'text-papel' : 'text-mudo')}>
                    {v ? L(`Vencido por ${v.gf} a ${v.gc}${v.pen ? ' nos pênaltis' : ''}${h!.missoes.includes(String(c.n)) ? ' · missão feita' : ' · missão aberta'}`, `Won ${v.gf}-${v.gc}${v.pen ? ' on penalties' : ''}${h!.missoes.includes(String(c.n)) ? ' · mission done' : ' · mission open'}`)
                      : aberto ? `${c.lugar} · ${c.chefe}` : L(`Vença o capítulo ${c.n - 1} para abrir`, `Win chapter ${c.n - 1} to open`)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="grid gap-3 sm:grid-cols-2">
        <BotaoRua variante="contorno" to="/muro" className="w-full">{L('O Muro: mandar o meu 9', 'The Wall: send my 9')}</BotaoRua>
        <BotaoRua variante="contorno" to="/segura" className="w-full">{h?.segura != null ? L(`Segura a bronca: ${h.segura} de 20 min`, `Hold the line: ${h.segura} of 20 min`) : L('Segura a bronca', 'Hold the line')}</BotaoRua>
      </div>
    </>
  );
}

function TelaDoCapitulo({ c, h, voltar }: { c: Capitulo; h: HistoriaState | undefined; voltar: () => void }) {
  const dispatch = useGameDispatch();
  const navigate = useNavigate();
  const completo = useGameStore((s) => Object.values(s.lineup).filter((id) => s.players[id]).length >= 11);
  // A cerimônia da medalha passa antes: a cena espera ela fechar.
  const medalha = useGameStore((s) => medalhasPorMostrar(s.respeito).length > 0);
  const escolha = h?.escolhas[c.n];
  // Quem já escolheu volta direto para a ficha; a cena fica a um toque.
  const [cena, setCena] = useState<'abertura' | 'nome' | 'chefe' | null>(escolha ? null : 'abertura');
  const [ficha, setFicha] = useState(!!escolha);
  const time = TIMES[c.n - 1]!;
  const precisaNome = c.n === 1 && !h?.nome9;
  const card = useGameStore((s) => cardDe(s.players));
  const [semCard, setSemCard] = useState(false);
  const precisaCard = c.n === 1 && !precisaNome && !card && !escolha && !semCard;
  const cansaco = useCansaco();

  useEffect(() => { window.scrollTo(0, 0); }, [ficha]);

  // Em campo (3D) por padrão; o painel é a mesma partida, só sem o campo.
  const jogar = (onde: '/match/ao-vivo' | '/match/quick') => {
    const opponent = adversarioDoCapitulo(c.n, ajusteDoChefe(h, c.n));
    dispatch({ type: 'ADMIN_PATCH_NEXT_FIXTURE', partial: { opponent, awayName: opponent.name } });
    // O navegador só libera som e tela deitada dentro do toque.
    if (onde === '/match/ao-vivo') { void deitarTela(); ligarSom(); }
    navigate(onde);
  };

  if (cena && medalha) return null;
  if (cena) {
    const fim = () => {
      if (cena === 'abertura') setCena(c.n === 7 && h?.nome9 ? 'nome' : null);
      else { if (cena === 'chefe') setFicha(true); setCena(null); }
    };
    return <Palco key={cena} tipo={cena} cap={c} nome9={h?.nome9} aoFim={fim} />;
  }

  if (!ficha) {
    return (
      <>
        <Quadro src={`cena-${c.n}`} className="aspect-[4/3] sm:aspect-[16/8]">
          <span className="font-impact text-[15px] uppercase text-rua">{L(`Capítulo ${c.n} · ${c.lugar}`, `Chapter ${c.n} · ${c.lugar}`)}</span>
          <h1 className="font-voz text-[clamp(44px,13vw,84px)] leading-none text-papel">{c.nome}</h1>
        </Quadro>
        <div className="flex flex-col gap-4">
          {c.cena.map((p) => <p key={p} className="text-[17px] leading-relaxed text-papel">{p}</p>)}
          {c.n === 6 && h?.nome9 ? <p className="py-4 text-center font-spray text-[clamp(34px,11vw,64px)] uppercase leading-none text-cal">{h.nome9}</p> : null}
        </div>
        {precisaNome ? <NomeAGiz inicial="" /> : precisaCard ? <MontarCard depois={() => setSemCard(true)} /> : (
          <>
            {c.n === 1 ? <p className="font-spray text-[clamp(30px,9vw,48px)] uppercase leading-none text-cal" aria-live="polite">{h!.nome9}</p> : null}
            {c.n === 1 && card ? <CardDoCraque p={card} feitos={quantosVencidos(h)} className="w-56 self-center" /> : null}
            <section className="flex flex-col gap-4">
              <h2 className="font-voz text-[27px] leading-tight text-papel">{perguntaCom(c, card?.name)}</h2>
              {c.quando && !escolha ? <p className="font-prova text-[12px] text-rua">{c.quando}</p> : null}
              <Escolha opcoes={c.opcoes} feita={escolha} aoEscolher={(opcao) => dispatch({ type: 'HISTORIA_ESCOLHER', onde: String(c.n), opcao })} />
            </section>
            {escolha ? <BotaoRua onClick={() => setCena('chefe')}>{L(`Encarar ${c.chefe}`, `Face ${c.chefe}`)} →</BotaoRua> : null}
          </>
        )}
      </>
    );
  }

  return (
    <>
      <div className="grid gap-6 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Quadro src={`chefe-${c.n}`} className="aspect-[4/5]">
          <span className="font-impact text-[14px] uppercase text-rua">{time.nome} · {time.formacao}</span>
          <h1 className="font-voz text-[clamp(38px,9vw,54px)] leading-none text-papel">{c.chefe}</h1>
          <p className="mt-1 text-[14px] text-papel">{c.quem}</p>
        </Quadro>
        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex flex-col gap-2">
            <SecaoRua label={L('Como esse time joga', 'How they play')} />
            <ul className="flex flex-col text-[16px] text-papel">{c.sinais.map((s) => <li key={s} className="border-b-2 border-linha py-2">{s}</li>)}</ul>
          </section>
          <section className="flex flex-col gap-3">
            <SecaoRua label={L('Prepare o time', 'Get ready')} />
            <p className="text-[15px] leading-snug text-suave">{c.estudo}</p>
            {cansaco >= CANSADO ? <AvisoDeCansaco quanto={cansaco} /> : null}
            <div className="flex flex-col gap-2">
              <BotaoRua variante="contorno" to="/clube/elenco" className="w-full">{L('Mexer na escalação', 'Change the line-up')}</BotaoRua>
              <BotaoRua variante="contorno" to="/clube/treino" className="w-full">{L('Treinar', 'Train')}</BotaoRua>
              <BotaoRua variante="contorno" to="/clube/elenco-vivo" className="w-full">{L('Ver quem está inteiro', 'See who is fit')}</BotaoRua>
            </div>
          </section>
          <section className="flex flex-col gap-1 border-l-[5px] border-ouro-27 bg-concreto px-4 py-3">
            <span className="font-impact text-[15px] uppercase text-ouro-27">{h?.missoes.includes(String(c.n)) ? L('Missão feita', 'Mission done') : L('Missão extra', 'Extra mission')}</span>
            <p className="text-[15px] text-papel">{c.missao}</p>
            {!venceuCapitulo(h, c.n) ? <p className="font-prova text-[12px] text-mudo">{L(`Vencer o capítulo paga ${nf(PREMIO[c.n - 1]!)} EXP, uma vez.`, `Winning the chapter pays ${nf(PREMIO[c.n - 1]!)} EXP, once.`)}</p> : null}
          </section>
        </div>
      </div>
      {completo ? (
        <div className="flex flex-col gap-3">
          <BotaoRua className="w-full" onClick={() => jogar('/match/ao-vivo')}>{L('Entrar em campo', 'Take the pitch')} →</BotaoRua>
          <BotaoRua variante="contorno" className="w-full" onClick={() => jogar('/match/quick')}>{L('Jogar só no painel', 'Play on the panel only')}</BotaoRua>
        </div>
      )
        : <BotaoRua className="w-full" to="/clube/elenco">{L('Faltam titulares: escale 11', 'Line-up incomplete: pick 11')} →</BotaoRua>}
      <div className="flex justify-between gap-4 font-impact text-[15px] uppercase text-suave">
        <button type="button" className="min-h-[44px] uppercase" onClick={() => { setFicha(false); setCena('abertura'); }}>{L('Rever a cena', 'Watch the scene again')}</button>
        <button type="button" className="min-h-[44px] uppercase" onClick={voltar}>{L('Todos os capítulos', 'All chapters')}</button>
      </div>
    </>
  );
}

function Resultado({ u, h, fechar }: { u: UltimoJogo; h: HistoriaState; fechar: (cap: number | null) => void }) {
  const dispatch = useGameDispatch();
  const clube = useGameStore((s) => s.club.name);
  const card = useGameStore((s) => cardDe(s.players));
  const cansaco = useCansaco();
  const c = capitulo(u.cap)!;
  const [cena, setCena] = useState<'traco' | 'capa' | null>(u.primeira ? 'traco' : null);
  const [imagem, setImagem] = useState<string | null>(null);
  const [mandando, setMandando] = useState(false);
  if (cena) return <Palco key={cena} tipo={cena} cap={c} aoFim={() => setCena(cena === 'traco' ? 'capa' : null)} />;
  const mandar = async () => {
    setMandando(true);
    try {
      const url = imagem ?? await desenharCapa(c, clube, `${u.gf}×${u.gc}${u.pen ? L(' (PÊN.)', ' (PEN.)') : ''}`);
      setImagem(url);
      await shareImageWithText({ imageUrl: url, text: textoDaCapa(c, clube), fileName: `olefoot-capitulo-${c.n}.png` });
    } finally { setMandando(false); }
  };
  const escolheFinal = u.cap === 7 && u.venceu && !h.escolhas.final;
  return (
    <>
      <Quadro src={`cena-${c.n}`} className="aspect-[4/3] sm:aspect-[16/8]">
        <span className="font-impact text-[15px] uppercase text-rua">{L(`Capítulo ${c.n} · ${u.gf} a ${u.gc}${u.pen ? ', nos pênaltis' : ''}`, `Chapter ${c.n} · ${u.gf}-${u.gc}${u.pen ? ' on penalties' : ''}`)}</span>
        <h1 className="font-voz text-[clamp(38px,11vw,72px)] leading-none text-papel">{u.venceu ? (u.cap === 7 ? L('A 9 tem dono', 'The 9 has an owner') : L(`${c.lugar} é seu`, `${c.lugar} is yours`)) : L('Ainda não', 'Not yet')}</h1>
      </Quadro>
      <p className="text-[18px] leading-relaxed text-papel">{u.venceu ? c.venceu : c.perdeu}</p>
      {!u.venceu ? <p className="border-l-[5px] border-rua bg-concreto px-4 py-3 text-[15px] text-suave">{c.estudo}</p> : null}
      {!u.venceu && cansaco >= CANSADO ? <AvisoDeCansaco quanto={cansaco} /> : null}
      {u.venceu ? (
        <ul className="flex flex-col font-prova text-[13px] text-papel">
          {u.primeira ? <li className="flex justify-between border-b-2 border-linha py-2"><span>{L('Prêmio do capítulo', 'Chapter prize')}</span><b>+{nf(PREMIO[c.n - 1]!)} EXP</b></li> : null}
          {u.primeira && card ? <li className="flex justify-between gap-4 border-b-2 border-linha py-2"><span>{L(`${card.name} ficou mais forte`, `${card.name} got stronger`)}</span><b className="shrink-0">{L('Força', 'Strength')} {Math.round(overallFromAttributes(card.attrs, card.pos))}</b></li> : null}
          {u.primeira ? <li className="flex justify-between gap-4 border-b-2 border-linha py-2"><span>{L('O time descansou', 'The team rested')}</span><b className="shrink-0">{L('Inteiro', 'Fresh')}</b></li> : null}
          <li className="flex justify-between gap-4 border-b-2 border-linha py-2"><span>{c.missao}</span><b className="shrink-0">{h.missoes.includes(String(c.n)) ? L('Feita', 'Done') : L('Aberta', 'Open')}</b></li>
        </ul>
      ) : null}
      {u.cap === 7 && u.venceu && card ? <CardDoCraque p={card} feitos={quantosVencidos(h)} className="w-64 self-center" /> : null}
      {u.cap === 7 && u.venceu ? (
        <section className="flex flex-col gap-4">
          <h2 className="font-voz text-[32px] leading-none text-papel">{L('Quem veste a 9?', 'Who wears the 9?')}</h2>
          <Escolha opcoes={finaisCom(card?.name)} feita={h.escolhas.final} aoEscolher={(opcao) => dispatch({ type: 'HISTORIA_ESCOLHER', onde: 'final', opcao })} />
        </section>
      ) : null}
      <div className="flex flex-col gap-4">
        {u.venceu
          ? <BotaoRua disabled={escolheFinal} onClick={() => fechar(u.primeira && u.cap < 7 ? u.cap + 1 : null)}>{u.primeira && u.cap < 7 ? L(`Ir para o capítulo ${u.cap + 1}`, `Go to chapter ${u.cap + 1}`) : L('Ver os capítulos', 'See the chapters')} →</BotaoRua>
          : <BotaoRua onClick={() => fechar(u.cap)}>{L('Tentar de novo', 'Try again')} →</BotaoRua>}
        {u.primeira ? <BotaoRua variante="contorno" busy={mandando} onClick={() => void mandar()}>{L('Mandar a capa pro grupo', 'Send the cover to the group')}</BotaoRua> : null}
        {imagem ? <a href={imagem} download={`olefoot-capitulo-${c.n}.png`} className="self-center py-2 font-impact text-[15px] uppercase text-rua">{L('Baixar a capa', 'Download the cover')}</a> : null}
        {!u.venceu ? <button type="button" onClick={() => fechar(null)} className="min-h-[44px] font-impact text-[15px] uppercase text-suave">{L('Todos os capítulos', 'All chapters')}</button> : null}
      </div>
    </>
  );
}

export default function Historia() {
  const dispatch = useGameDispatch();
  const h = useGameStore((s) => s.historia);
  const [busca, setBusca] = useSearchParams();
  const pedido = Number(busca.get('capitulo'));
  const c = capitulo(pedido);
  const aberto = c && capituloAberto(h, c.n) ? c : undefined;
  const ir = (n: number | null) => { setBusca(n ? { capitulo: String(n) } : {}); window.scrollTo(0, 0); };
  useEffect(() => { dispatch({ type: 'HISTORIA_SAIR' }); }, [dispatch]);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-8 px-3 pb-28 sm:px-4 md:pb-12">
      <BackButton to="/" label={L('Início', 'Home')} />
      {h?.ultimo ? <Resultado key={`r${h.ultimo.cap}`} u={h.ultimo} h={h} fechar={(n) => { dispatch({ type: 'HISTORIA_CONTADA' }); ir(n); }} />
        : aberto ? <TelaDoCapitulo key={aberto.n} c={aberto} h={h} voltar={() => ir(null)} />
          : <Mapa h={h} abrir={ir} />}
    </div>
  );
}
