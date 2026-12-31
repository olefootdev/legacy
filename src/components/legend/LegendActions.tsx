/** Curtir e compartilhar uma lenda. O curtir vale só neste aparelho: por isso sem número. */
import { useState } from 'react';
import { Heart, Share2 } from 'lucide-react';
import { L } from '@/i18n/L';

interface LegendActionsProps {
  /** Endereço da página que vai no link enviado. */
  caminho: string;
  name: string;
  liked: boolean;
  onToggleLike: () => void;
}

export function LegendActions({
  caminho,
  name,
  liked,
  onToggleLike,
}: LegendActionsProps) {
  const [shareFlash, setShareFlash] = useState(false);

  const handleShare = async () => {
    const url = `${window.location.origin}${caminho}`;
    const text = L(`Conheça ${name} no Olefoot.`, `Meet ${name} on Olefoot.`);
    try {
      if ((navigator as any).share) {
        await (navigator as any).share({ title: name, text, url });
        return;
      }
    } catch {
      /* user cancelled — fallback below */
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareFlash(true);
      window.setTimeout(() => setShareFlash(false), 1600);
    } catch {
      window.prompt(L('Copie o link:', 'Copy the link:'), url);
    }
  };

  const btn = 'inline-flex min-h-[52px] items-center justify-center gap-2 border-2 border-linha px-3 font-impact text-[18px] uppercase leading-none text-papel transition-colors hover:border-papel focus-visible:outline-2 focus-visible:outline-rua';
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <button type="button" onClick={onToggleLike} aria-pressed={liked} className={btn}>
        <Heart className={liked ? 'h-5 w-5 fill-current text-rua' : 'h-5 w-5'} strokeWidth={2.5} aria-hidden />
        {liked ? L('Curtida', 'Liked') : L('Curtir', 'Like')}
      </button>
      <button type="button" onClick={() => void handleShare()} className={btn}>
        <Share2 className="h-5 w-5" strokeWidth={2.5} aria-hidden />
        {shareFlash ? L('Copiado', 'Copied') : L('Enviar', 'Share')}
      </button>
    </div>
  );
}
