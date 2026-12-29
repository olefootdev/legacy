import { useMemo, useState } from 'react';
import { useGameDispatch, useGameStore } from '@/game/store';
import { shareImageWithText } from '@/lib/shareImage';
import { inviteLinkForCode } from '@/wallet/referralCode';
import { L } from '@/i18n/L';
import { marcoPendente, marcosAlcancados, textoDoConvite } from './marcos';
import { desenharCartao } from './cartao';

/**
 * Home: o marco mais novo vira um cartão pra compartilhar com o link de convite.
 * Aparece uma vez por marco (compartilhar ou fechar marca como visto).
 */
export function MarcoCard() {
  const dispatch = useGameDispatch();
  const finance = useGameStore((s) => s.finance);
  const missoes = useGameStore((s) => s.missoesResgatadas);
  const eventos = useGameStore((s) => s.eventos);
  const conselho = useGameStore((s) => s.conselho);
  const club = useGameStore((s) => s.club);
  const vistos = useGameStore((s) => s.marcosVistos);
  const marco = useMemo(() => marcoPendente(marcosAlcancados({ finance, missoesResgatadas: missoes, eventos, conselho, club }), vistos ?? []), [finance, missoes, eventos, conselho, club, vistos]);
  const [imagem, setImagem] = useState<string | null>(null);
  if (!marco) return null;
  const codigo = finance.wallet?.myReferralCode ?? '';
  const link = codigo ? inviteLinkForCode(codigo) : '';
  const visto = () => dispatch({ type: 'MARCAR_MARCO_VISTO', id: marco.id });
  const compartilhar = async () => {
    const url = imagem ?? desenharCartao(marco, club.name);
    setImagem(url);
    const r = await shareImageWithText({ imageUrl: url, text: textoDoConvite(marco, club.name, link), fileName: `olefoot-${marco.id}.png` });
    if (r !== 'cancelled') visto();
  };
  return (
    <section aria-label={L('Conquista', 'Achievement')} className="flex flex-col gap-3 border-2 border-ouro-27 bg-ouro-27/10 px-4 py-4">
      <span className="font-prova text-[11.5px] font-bold uppercase tracking-[0.2em] text-ouro-27">{L('Conquista nova', 'New achievement')}</span>
      <span className="font-voz text-[30px] leading-none text-papel">{marco.titulo}</span>
      <span className="font-prova text-[12px] text-mudo">{L('Mostre pros amigos e chame eles pro jogo. O cartão usa só a arte do jogo, nunca a sua foto.', 'Show your friends and bring them in. The card uses only game art, never your photo.')}</span>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void compartilhar()} className="bg-ouro-27 px-4 py-2 font-impact text-[16px] uppercase text-asfalto">{L('Compartilhar e convidar', 'Share and invite')}</button>
        {imagem ? <a href={imagem} download={`olefoot-${marco.id}.png`} onClick={visto} className="font-impact text-[14px] uppercase text-rua">{L('Baixar imagem', 'Download image')}</a> : null}
        <button type="button" onClick={visto} className="font-prova text-[12px] font-bold uppercase text-mudo">{L('Agora não', 'Not now')}</button>
      </div>
    </section>
  );
}
