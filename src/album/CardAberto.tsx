/** O card em tela cheia. Se é novo, chega de costas e a pessoa vira. */
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { BotaoRua } from '@/components/ui';
import { useGameDispatch, useGameStore } from '@/game/store';
import { L } from '@/i18n/L';
import { shareImageWithText } from '@/lib/shareImage';
import { cardFechado, nivelDoCard, ultimoNivel } from './album';
import { fichaDoCard } from './ficha';
import { Cartao3D } from './Cartao3D';
import { imagemDoCard, nomeDoNivelDoCard } from './cartao3d';

export function CardAberto({ n, aoFechar }: { n: number; aoFechar: () => void }) {
  const dispatch = useGameDispatch();
  const h = useGameStore((s) => s.historia);
  const janela = useRef<HTMLDialogElement>(null);
  const [giros, setGiros] = useState(0);
  const [mandando, setMandando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => { janela.current?.showModal(); }, []);
  const nivel = nivelDoCard(h, n);
  if (!nivel) return null;
  const c = fichaDoCard(n, nivel);
  const fechado = cardFechado(h, n), proximo = nivel < ultimoNivel(n) ? nomeDoNivelDoCard(n, (nivel + 1) as 2 | 3 | 4) : '';
  const card = { n, nivel, vitoria: h!.vencidos[n], missao: nivel === 2 };
  const mandar = async () => {
    setMandando(true); setFalhou(false);
    try {
      const url = await imagemDoCard(card);
      await shareImageWithText({ imageUrl: url, fileName: `olefoot-card-${n}.jpg`, text: L(`Ganhei o card de ${c.nome} no 9 de Respeito: https://game.olefoot.ai`, `I won the ${c.nome} card in 9 of Respect: https://game.olefoot.ai`) });
    } catch { setFalhou(true); } finally { setMandando(false); }
  };
  return (
    <dialog
      ref={janela} onClose={aoFechar} aria-label={fechado ? L('Card novo', 'New card') : c.nome}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-asfalto-27 bg-[radial-gradient(circle_at_50%_40%,#2b2822,#0d0d0c_70%)] text-papel"
    >
      <div className="mx-auto flex h-full w-full max-w-lg flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button type="button" onClick={() => janela.current?.close()} aria-label={L('Fechar', 'Close')} className="flex h-12 w-12 shrink-0 items-center justify-center self-end text-papel hover:text-rua focus-visible:outline-2 focus-visible:outline-rua"><X className="h-7 w-7" aria-hidden /></button>
        <Cartao3D card={{ ...card, fechado }} virar={giros} aoVirar={() => dispatch({ type: 'ALBUM_VIRAR', n })} className="min-h-0 w-full flex-1" />
        <p aria-live="polite" className="min-h-[34px] shrink-0 text-center font-voz text-[28px] leading-tight">
          {fechado ? (nivel > 1 && h?.cards?.[n] ? L(`Seu card virou ${nomeDoNivelDoCard(n, nivel)}`, `Your card turned ${nomeDoNivelDoCard(n, nivel)}`) : L('Card novo', 'New card')) : `${c.nome} · ${nomeDoNivelDoCard(n, nivel)}`}
        </p>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:[&>*]:flex-1">
          <BotaoRua variante={fechado ? undefined : 'contorno'} className="w-full" onClick={() => setGiros((v) => v + 1)}>{L('Virar', 'Flip')}</BotaoRua>
          {fechado ? null : <BotaoRua className="w-full" busy={mandando} onClick={() => void mandar()}>{L('Mandar', 'Send')}</BotaoRua>}
        </div>
        {!fechado && proximo ? <p className="shrink-0 text-center text-[15px] text-suave">{L(`Para virar ${proximo}: ${c.paraSubir}.`, `To turn it ${proximo}: ${c.paraSubir}.`)}</p> : null}
        {falhou ? <p role="alert" className="shrink-0 text-center text-[15px] text-baixa">{L('Não deu para montar a imagem. Tente de novo.', 'Could not make the image. Try again.')}</p> : null}
      </div>
    </dialog>
  );
}
