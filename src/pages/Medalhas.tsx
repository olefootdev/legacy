/** /manager/medalhas — o nível de Respeito e o álbum das 47 medalhas (docs/RESPEITO.md). */
import { useEffect, useRef, useState } from 'react';
import { BarraSegmentos, BotaoRua, Dobra, TopoPagina, UmaLinha } from '@/components/ui';
import { useGameStore } from '@/game/store';
import { diaDeBrasilia } from '@/game/dailyChallenges';
import { L, LOCALE } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { ArteDaMedalha } from '@/respeito/ArteDaMedalha';
import { MEDALHAS, PONTOS_DO_DEGRAU, nomeDoDegrau, type DegrauDaMedalha, type Medalha } from '@/respeito/medalhas';
import { NoveDeRespeito } from '@/respeito/NoveDeRespeito';
import { NIVEIS, TETO_POR_DIA, nivelDeRespeito, nomeDoNivel } from '@/respeito/respeito';

const ORDEM: DegrauDaMedalha[] = ['lenda', 'respeito', 'corre', 'chao'];
const nf = (n: number) => n.toLocaleString(LOCALE);

export default function Medalhas() {
  const r = useGameStore((s) => s.respeito);
  const [aberta, setAberta] = useState<Medalha | null>(null);
  const janela = useRef<HTMLDialogElement>(null);
  const n = nivelDeRespeito(r);
  const ganhas = r?.medalhas ?? {};
  const hoje = r?.dia === diaDeBrasilia() ? r.hoje : 0;

  useEffect(() => { if (aberta) janela.current?.showModal(); }, [aberta]);

  const situacao = (m: Medalha) => ganhas[m.id]
    ? L(`Conquistada em ${ganhas[m.id]!.dia.split('-').reverse().join('/')}`, `Earned on ${ganhas[m.id]!.dia}`)
    : m.emBreve ? L('Em breve', 'Coming soon') : m.como;

  // O que ainda não existe fica fora do álbum (volta sozinho se já foi ganho).
  const visiveis = MEDALHAS.filter((m) => !m.emBreve || ganhas[m.id]);
  const recentes = MEDALHAS.filter((m) => ganhas[m.id]).sort((a, b) => ganhas[b.id]!.dia.localeCompare(ganhas[a.id]!.dia)).slice(0, 6);
  const peca = (m: Medalha) => (
    <li key={m.id} className="min-w-0">
      <button type="button" onClick={() => setAberta(m)} className="flex w-full min-w-0 flex-col items-center gap-2 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rua">
        <ArteDaMedalha medalha={m} apagada={!ganhas[m.id]} />
        <span className={cn('font-impact text-[15px] uppercase leading-tight', ganhas[m.id] ? 'text-papel' : 'text-mudo')}>{m.nome}</span>
      </button>
    </li>
  );

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6 px-3.5 pb-8">
      <TopoPagina titulo={L('Medalhas', 'Medals')} arte="copa" foco="50% 20%" voltar="/manager" className="min-h-[170px]" aside={<span className="bg-ouro-27 px-3 py-2 font-impact text-[18px] leading-none text-asfalto-27">{Object.keys(ganhas).length}/{MEDALHAS.length}</span>} />

      <section className="flex min-w-0 items-center gap-5 sm:gap-8" aria-label={L('Respeito', 'Respect')}>
        <NoveDeRespeito nivel={n.nivel} className="h-44 w-auto shrink-0 sm:h-56" />
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <span className="font-impact text-[18px] uppercase text-ouro-27">{L(`Nível ${n.nivel} de 9`, `Level ${n.nivel} of 9`)}</span>
          <h2 className="font-voz text-[clamp(34px,9vw,60px)] leading-[0.92] text-papel">{nomeDoNivel(n.nivel)}</h2>
          <BarraSegmentos valor={n.fracao} max={1} tom="ouro" />
          <span className="text-[16px] text-suave">
            {n.proximo == null
              ? L('O 9 está completo.', 'The 9 is complete.')
              : L(`Faltam ${nf(n.faltam)} pra subir.`, `${nf(n.faltam)} to level up.`)}
          </span>
        </div>
      </section>

      <section className="flex flex-col" aria-label={L('Álbum', 'Album')}>
        {recentes.length ? <ul className="grid grid-cols-3 gap-x-3 gap-y-5 pb-3 sm:grid-cols-6">{recentes.map(peca)}</ul> : <p className="pb-3 font-voz text-[26px] leading-none text-papel">{L('Jogue. A primeira vem logo.', 'Play. The first comes soon.')}</p>}
        {ORDEM.map((d) => {
          const lista = visiveis.filter((m) => m.degrau === d).sort((a, b) => Number(!!ganhas[b.id]) - Number(!!ganhas[a.id]));
          return (
            <Dobra key={d} titulo={nomeDoDegrau(d)} valor={`${lista.filter((m) => ganhas[m.id]).length}/${lista.length}`}>
              <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-5">{lista.map(peca)}</ul>
            </Dobra>
          );
        })}
      </section>

      <div className="flex flex-col">
        <Dobra titulo={L('Como ganhar', 'How to earn')} valor={L(`Hoje ${hoje}/${TETO_POR_DIA}`, `Today ${hoje}/${TETO_POR_DIA}`)}>
        <ul className="grid gap-x-6 text-[16px] sm:grid-cols-2 text-papel">
          {[[L('Vitória na Liga Olé ou Legends Cup', 'Liga Olé or Legends Cup win'), 25], [L('Outra vitória', 'Any other win'), 10], [L('Treino concluído', 'Training done'), 8], [L('Jogar e perder', 'Play and lose'), 2],
            ...ORDEM.map((d) => [L(`Medalha ${nomeDoDegrau(d)}`, `${nomeDoDegrau(d)} medal`), PONTOS_DO_DEGRAU[d]] as const)].map(([k, v]) => (
            <li key={k} className="flex justify-between gap-3 border-b-2 border-linha py-2"><span>{k}</span><b className="tabular-nums">+{nf(Number(v))}</b></li>
          ))}
        </ul>
        <p className="text-[15px] leading-relaxed text-suave">{L('Respeito não se compra. O nível nunca cai.', 'Respect can’t be bought. Your level never drops.')}</p>
        </Dobra>
        <Dobra titulo={L('Os 9 níveis', 'The 9 levels')}>
        <ol className="flex flex-col">
          {NIVEIS.map((p, i) => (
            <li key={p} aria-current={i + 1 === n.nivel ? 'step' : undefined} className={cn('flex min-w-0 items-baseline gap-4 border-b-2 border-linha py-2.5', i + 1 <= n.nivel ? 'text-papel' : 'text-mudo', i + 1 === n.nivel && 'text-ouro-27')}>
              <span className="w-6 shrink-0 font-impact text-[22px]">{i + 1}</span>
              <UmaLinha className="min-w-0 flex-1 font-impact text-[18px] uppercase">{nomeDoNivel(i + 1)}</UmaLinha>
              <span className="shrink-0 text-[15px] tabular-nums">{nf(p)}</span>
            </li>
          ))}
        </ol>
        </Dobra>
      </div>

      <dialog ref={janela} onClose={() => setAberta(null)} onClick={(e) => { if (e.target === janela.current) janela.current?.close(); }} aria-label={aberta?.nome} className="m-auto w-[min(92vw,400px)] border-2 border-ouro-27 bg-asfalto-27 p-6 text-center text-papel backdrop:bg-black/80">
        {aberta ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-60 max-w-full"><ArteDaMedalha key={aberta.id} medalha={aberta} apagada={!ganhas[aberta.id]} /></div>
            <h3 className="font-voz text-[38px] leading-none">{aberta.nome}</h3>
            <p className="text-[16px]">{aberta.como}</p>
            <p className="font-impact text-[17px] uppercase text-ouro-27">{nomeDoDegrau(aberta.degrau)} · +{nf(PONTOS_DO_DEGRAU[aberta.degrau])}</p>
            {ganhas[aberta.id] || aberta.emBreve ? <p className="text-[15px] text-mudo">{situacao(aberta)}</p> : null}
            <BotaoRua variante="contorno" onClick={() => janela.current?.close()}>{L('Fechar', 'Close')}</BotaoRua>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
