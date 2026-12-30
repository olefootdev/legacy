/** O card ilustrado da história (docs/HISTORIA.md): o desenho dele e a tela de montar. */
import { useId, useState } from 'react';
import { BotaoRua } from '@/components/ui';
import { NOME_DA_POSICAO, POSICOES_DO_CRIADO, type PosicaoDoCriado } from '@/criarJogador/jogador';
import { overallFromAttributes } from '@/entities/player';
import type { PlayerEntity } from '@/entities/types';
import { useGameDispatch } from '@/game/store';
import { L } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { LETRAS_DO_APELIDO, ROSTOS, apelidoValido, arteDaCara, arteDoRosto, novoIdDeCard } from './card';
import { TOTAL } from './historia';

const nomeDaPos = (p: string) => { const n = NOME_DA_POSICAO[p as PosicaoDoCriado]; return n ? L(n[0], n[1]) : p; };

export function CardDoCraque({ p, feitos, className }: { p: PlayerEntity; feitos: number; className?: string }) {
  const ouro = feitos >= TOTAL;
  return (
    <figure className={cn('relative aspect-[3/4] min-w-0 overflow-hidden border-[3px] bg-concreto', ouro ? 'border-ouro-27' : 'border-rua', className)} style={{ containerType: 'inline-size' }}>
      <img src={arteDoRosto(p.cardDaHistoria!.rosto)} alt="" style={{ height: '100%' }} className="absolute inset-0 w-full max-w-none object-cover" />
      <span aria-hidden className="absolute inset-0 bg-linear-to-t from-asfalto-27 from-18% via-asfalto-27/60 via-38% to-transparent to-60%" />
      <span className={cn('absolute left-[5cqw] top-[4cqw] flex flex-col font-impact leading-none', ouro ? 'text-ouro-27' : 'text-rua')}>
        <span className="text-[19cqw]">{Math.round(overallFromAttributes(p.attrs, p.pos))}</span>
        <span className="text-[8cqw] text-papel">{p.pos}</span>
      </span>
      <figcaption className="absolute inset-x-[5cqw] bottom-[5cqw] flex flex-col gap-[2.5cqw]">
        <span className="font-voz leading-[0.95] text-papel" style={{ fontSize: `${Math.min(19, 170 / Math.max(8, p.name.length))}cqw` }}>{p.name}</span>
        <span aria-hidden className="grid grid-cols-7 gap-[1.5cqw]">{Array.from({ length: TOTAL }, (_, i) => <span key={i} className={cn('h-[3cqw]', i < feitos ? (ouro ? 'bg-ouro-27' : 'bg-rua') : 'bg-linha')} />)}</span>
        <span className="sr-only">{L(`${feitos} de 7 capítulos`, `${feitos} of 7 chapters`)}</span>
      </figcaption>
    </figure>
  );
}

export function MontarCard({ atual, feito, depois }: { atual?: PlayerEntity; feito?: () => void; depois?: () => void }) {
  const dispatch = useGameDispatch();
  const id = useId();
  const [rosto, setRosto] = useState(atual?.cardDaHistoria?.rosto ?? 0);
  const [apelido, setApelido] = useState(atual?.name ?? '');
  const [pos, setPos] = useState<PosicaoDoCriado>((atual?.pos as PosicaoDoCriado) ?? 'ATA');
  const nome = apelidoValido(apelido);
  const ruim = apelido.trim().length >= 2 && !nome;
  const falta = !rosto ? L('Escolha um rosto.', 'Pick a face.') : !nome && !ruim ? L('Falta o apelido.', 'Add a nickname.') : null;
  const criar = () => {
    if (!rosto || !nome) return;
    dispatch({ type: 'HISTORIA_CARD', id: atual?.id ?? novoIdDeCard(), rosto, apelido: nome, pos });
    feito?.();
  };
  return (
    <form className="flex min-w-0 flex-col gap-5" onSubmit={(e) => { e.preventDefault(); criar(); }}>
      <div className="flex flex-col gap-1">
        <h2 className="font-voz text-[30px] leading-none text-papel">{atual ? L('Mudar o card', 'Change the card') : L('Quem é o seu craque?', 'Who is your star?')}</h2>
        <p className="text-[15px] leading-snug text-suave">{L('Desenhado, sem foto e de graça. Ele joga no seu time e fica mais forte a cada capítulo vencido.', 'Drawn, no photo, free. They play on your team and get stronger with every chapter won.')}</p>
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-2 font-impact text-[15px] uppercase text-rua">{L('Rosto', 'Face')}</legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {Array.from({ length: ROSTOS }, (_, i) => i + 1).map((r) => (
            <label key={r} className={cn('relative aspect-square cursor-pointer overflow-hidden border-[3px] bg-concreto has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-papel', rosto === r ? 'border-rua' : 'border-linha')}>
              <input type="radio" name={`${id}r`} value={r} checked={rosto === r} onChange={() => setRosto(r)} aria-label={L(`Rosto ${r}`, `Face ${r}`)} className="sr-only" />
              <img src={arteDaCara(r)} alt="" style={{ height: '100%' }} className={cn('w-full max-w-none object-cover', rosto && rosto !== r && 'opacity-55')} />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex min-w-0 flex-col gap-2">
        <label htmlFor={`${id}n`} className="font-impact text-[15px] uppercase text-rua">{L('Apelido na camisa', 'Nickname on the shirt')}</label>
        <input id={`${id}n`} value={apelido} onChange={(e) => setApelido(e.target.value)} maxLength={LETRAS_DO_APELIDO} autoComplete="off" enterKeyHint="done" aria-invalid={ruim} aria-describedby={`${id}a`}
          placeholder={L('Faísca, Beto, Lurdinha', 'Sparky, Beto, Lou')}
          className="min-h-[52px] w-full border-b-4 border-cal bg-transparent font-voz text-[30px] text-papel outline-none placeholder:text-[17px] placeholder:text-mudo focus-visible:border-rua" />
        <p id={`${id}a`} role="status" className={cn('font-prova text-[12px]', ruim ? 'text-rua' : 'text-mudo')}>{ruim ? L('Esse apelido não entra em campo. Use só letras e outro nome.', 'That nickname can’t take the pitch. Letters only, try another.') : L('Aparece na partida. Só letras, até 18.', 'Shows in the match. Letters only, up to 18.')}</p>
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-2 font-impact text-[15px] uppercase text-rua">{L('Posição', 'Position')}: <span className="text-papel">{nomeDaPos(pos)}</span></legend>
        <div className="grid grid-cols-5 gap-2">
          {POSICOES_DO_CRIADO.map((x) => (
            <label key={x} className={cn('flex min-h-[46px] cursor-pointer items-center justify-center border-2 font-impact text-[17px] has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-papel', pos === x ? 'border-rua bg-rua text-asfalto-27' : 'border-linha text-papel')}>
              <input type="radio" name={`${id}p`} value={x} checked={pos === x} onChange={() => setPos(x)} aria-label={nomeDaPos(x)} className="sr-only" />{x}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <BotaoRua type="submit" disabled={!rosto || !nome} className="w-full">{atual ? L('Salvar o card', 'Save the card') : L('Entrar no time', 'Join the team')}</BotaoRua>
        {falta ? <p className="text-center font-prova text-[12px] text-mudo">{falta}</p> : null}
        {depois ? <button type="button" onClick={depois} className="min-h-[44px] font-impact text-[15px] uppercase text-suave">{atual ? L('Voltar', 'Back') : L('Agora não', 'Not now')}</button> : null}
      </div>
    </form>
  );
}
