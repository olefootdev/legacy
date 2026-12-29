/** /manager/medalhas — o nível de Respeito e o álbum das 47 medalhas (docs/RESPEITO.md). */
import { useEffect, useRef, useState } from 'react';
import { BackButton } from '@/components/BackButton';
import { BarraSegmentos, BotaoRua, SecaoRua, UmaLinha } from '@/components/ui';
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

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-10 px-3 pb-28 sm:px-4 md:pb-12">
      <BackButton to="/manager" label="Manager" />

      <section className="flex min-w-0 items-center gap-5 sm:gap-8" aria-label={L('Respeito', 'Respect')}>
        <NoveDeRespeito nivel={n.nivel} className="h-44 w-auto shrink-0 sm:h-56" />
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <span className="font-impact text-[18px] uppercase text-ouro-27">{L(`Respeito · nível ${n.nivel} de 9`, `Respect · level ${n.nivel} of 9`)}</span>
          <h1 className="font-voz text-[clamp(34px,9vw,60px)] leading-[0.92] text-papel">{nomeDoNivel(n.nivel)}</h1>
          <BarraSegmentos valor={n.fracao} max={1} tom="ouro" />
          <span className="font-prova text-[12.5px] text-mudo">
            {n.proximo == null
              ? L(`${nf(n.pontos)} de respeito. O 9 está completo.`, `${nf(n.pontos)} respect. The 9 is complete.`)
              : L(`${nf(n.pontos)} de ${nf(n.proximo)}. Faltam ${nf(n.faltam)} para ${nomeDoNivel(n.nivel + 1)}.`, `${nf(n.pontos)} of ${nf(n.proximo)}. ${nf(n.faltam)} to ${nomeDoNivel(n.nivel + 1)}.`)}
          </span>
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-label={L('Como ganhar respeito', 'How to earn respect')}>
        <SecaoRua label={L('Como ganhar respeito', 'How to earn respect')} aside={L(`Hoje ${hoje}/${TETO_POR_DIA}`, `Today ${hoje}/${TETO_POR_DIA}`)} />
        <ul className="grid grid-cols-2 gap-x-6 font-prova text-[13px] text-papel">
          {[[L('Vitória na Liga Olé ou Legends Cup', 'Liga Olé or Legends Cup win'), 25], [L('Outra vitória', 'Any other win'), 10], [L('Treino concluído', 'Training done'), 8], [L('Jogar e perder', 'Play and lose'), 2],
            ...ORDEM.map((d) => [L(`Medalha ${nomeDoDegrau(d)}`, `${nomeDoDegrau(d)} medal`), PONTOS_DO_DEGRAU[d]] as const)].map(([k, v]) => (
            <li key={k} className="flex justify-between gap-3 border-b-2 border-linha py-2"><span>{k}</span><b className="tabular-nums">+{nf(Number(v))}</b></li>
          ))}
        </ul>
        <p className="font-prova text-[12px] text-mudo">{L('Respeito não se compra e não se gasta. Comprar jogador, carta ou estrutura não dá ponto. O nível nunca cai, nem na virada da temporada.', 'Respect can’t be bought or spent. Buying players, cards or facilities gives none. Your level never drops, not even when the season turns.')}</p>
      </section>

      <section className="flex flex-col gap-8" aria-label={L('Álbum', 'Album')}>
        <SecaoRua label={L('Álbum', 'Album')} aside={`${Object.keys(ganhas).length}/${MEDALHAS.length}`} />
        {ORDEM.map((d) => {
          const lista = MEDALHAS.filter((m) => m.degrau === d).sort((a, b) => Number(!!ganhas[b.id]) - Number(!!ganhas[a.id]) || Number(!!a.emBreve) - Number(!!b.emBreve));
          return (
            <div key={d} className="flex flex-col gap-4">
              <h2 className="flex items-baseline justify-between border-b-2 border-linha pb-2 font-impact text-[24px] uppercase text-papel">
                {nomeDoDegrau(d)}<span className="font-prova text-[13px] text-mudo">{lista.filter((m) => ganhas[m.id]).length}/{lista.length}</span>
              </h2>
              <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-5">
                {lista.map((m) => (
                  <li key={m.id} className="min-w-0">
                    <button type="button" onClick={() => setAberta(m)} className="flex w-full min-w-0 flex-col items-center gap-2 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rua">
                      <ArteDaMedalha medalha={m} apagada={!ganhas[m.id]} />
                      <span className={cn('font-impact text-[14px] uppercase leading-tight', ganhas[m.id] ? 'text-papel' : 'text-mudo')}>{m.nome}</span>
                      {!ganhas[m.id] ? <span className="font-prova text-[11.5px] leading-snug text-mudo">{situacao(m)}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      <section className="flex flex-col gap-2" aria-label={L('Os 9 níveis', 'The 9 levels')}>
        <SecaoRua label={L('Os 9 níveis', 'The 9 levels')} />
        <ol className="flex flex-col">
          {NIVEIS.map((p, i) => (
            <li key={p} aria-current={i + 1 === n.nivel ? 'step' : undefined} className={cn('flex min-w-0 items-baseline gap-4 border-b-2 border-linha py-2.5', i + 1 <= n.nivel ? 'text-papel' : 'text-mudo', i + 1 === n.nivel && 'text-ouro-27')}>
              <span className="w-6 shrink-0 font-impact text-[22px]">{i + 1}</span>
              <UmaLinha className="min-w-0 flex-1 font-impact text-[18px] uppercase">{nomeDoNivel(i + 1)}</UmaLinha>
              <span className="shrink-0 font-prova text-[12.5px] tabular-nums">{nf(p)}</span>
            </li>
          ))}
        </ol>
      </section>

      <dialog ref={janela} onClose={() => setAberta(null)} onClick={(e) => { if (e.target === janela.current) janela.current?.close(); }} aria-label={aberta?.nome} className="m-auto w-[min(92vw,400px)] border-2 border-ouro-27 bg-asfalto-27 p-6 text-center text-papel backdrop:bg-black/80">
        {aberta ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-60 max-w-full"><ArteDaMedalha key={aberta.id} medalha={aberta} apagada={!ganhas[aberta.id]} /></div>
            <h3 className="font-voz text-[38px] leading-none">{aberta.nome}</h3>
            <p className="font-prova text-[13px]">{aberta.como}</p>
            <p className="font-impact text-[17px] uppercase text-ouro-27">{nomeDoDegrau(aberta.degrau)} · +{nf(PONTOS_DO_DEGRAU[aberta.degrau])}</p>
            {ganhas[aberta.id] || aberta.emBreve ? <p className="font-prova text-[12.5px] text-mudo">{situacao(aberta)}</p> : null}
            <BotaoRua variante="contorno" onClick={() => janela.current?.close()}>{L('Fechar', 'Close')}</BotaoRua>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
