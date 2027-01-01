/**
 * A FRENTE da carta quando o atleta tem busto desenhado: figurinha em pé, arte na carta toda,
 * moldura lapidada e a cabeça saindo por cima. Basta o retrato ser `/historia-arte/busto-<nome>-<n>.webp`
 * (1 Prata, 2 Ouro, 3 Celeste, 4 Rara): a arte vem de `figurinha-<nome>-<n>` e `figurinha-fundo-<n>`.
 */
import { L } from '@/i18n/L';
import { posLabel } from '@/components/matchquick/posLabel';

const COR = { 1: '#d9dce2', 2: '#e8b93c', 3: '#8fcbf7', 4: '#f2cf2c' } as const;
const CORTE = 'polygon(10px 0,calc(100% - 10px) 0,100% 10px,100% calc(100% - 10px),calc(100% - 10px) 100%,10px 100%,0 calc(100% - 10px),0 10px)';

export interface FiguraDesenhada { nome: string; nivel: 1 | 2 | 3 | 4; cor: string; }
export function figuraDe(retrato: string | null | undefined): FiguraDesenhada | null {
  const m = /\/historia-arte\/busto-([a-z0-9-]+)-([1234])\.webp/.exec(retrato ?? '');
  if (!m) return null;
  const nivel = Number(m[2]) as 1 | 2 | 3 | 4;
  return { nome: m[1]!, nivel, cor: COR[nivel] };
}

export function Figurinha({ figura, nome, ovr, pos, linha, aviso, parada, aoVirar }: {
  figura: FiguraDesenhada; nome: string; ovr: number; pos: string; linha: string; aviso?: string | null;
  /** Virada para o verso: sai do foco do teclado. */
  parada: boolean; aoVirar: () => void;
}) {
  // Na Rara ele ergue a taça: a força desce para não cobrir as mãos, e o aviso sai (o estoque já aparece embaixo).
  const taca = figura.nivel === 4;
  const fonte = (s: string) => `/historia-arte/figurinha-${s}-${figura.nivel}.webp`;
  const forca = (
    <span className="flex shrink-0 flex-col items-center bg-asfalto-27 px-[3cqw] py-[2.6cqw]" style={{ clipPath: 'polygon(0 0,100% 0,100% calc(100% - 9px),calc(100% - 9px) 100%,0 100%)' }}>
      <span className="font-impact leading-[0.9] tabular-nums" style={{ fontSize: 'clamp(32px,20cqw,60px)', color: figura.cor }}>{ovr}</span>
      <span className="mt-1 font-impact text-[14px] uppercase leading-none">{posLabel(pos)}</span>
    </span>
  );
  return (
    <button
      type="button" onClick={aoVirar} tabIndex={parada ? -1 : 0} aria-label={L(`Ver ficha de ${nome}`, `View ${nome}'s profile`)}
      className="relative mt-[7%] block aspect-[5/7] w-full text-left text-papel drop-shadow-[4px_6px_0_rgba(0,0,0,0.55)] [container-type:inline-size] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rua"
    >
      <img src={fonte('fundo')} alt="" draggable={false} className="absolute inset-0 h-full w-full max-w-none" />
      <img src={fonte(figura.nome)} alt={nome} draggable={false} className="absolute bottom-0 left-0 w-full max-w-none origin-bottom transition-transform duration-300 motion-safe:group-hover:scale-[1.03]" />
      {taca ? null : <span className="absolute left-[3.5%] top-[9%]">{forca}</span>}
      <span className="absolute inset-x-[3.5%] bottom-[5.5%] flex flex-col items-start">
        {taca ? <span className="mb-1.5">{forca}</span>
          : aviso ? <span className="ml-3 bg-rua px-1.5 py-1 font-impact text-[14px] uppercase leading-none text-asfalto-27">{aviso}</span> : null}
        <span className="block w-full p-[3px]" style={{ background: figura.cor, clipPath: CORTE }}>
          <span className="block bg-asfalto-27 px-[4cqw] py-[3cqw]" style={{ clipPath: CORTE }}>
            <span className="block truncate font-voz leading-[1.05]" style={{ fontSize: 'clamp(22px,13.5cqw,42px)' }}>{nome}</span>
            <span className="block truncate font-impact text-[14px] uppercase leading-tight" style={{ color: figura.cor }}>{linha}</span>
          </span>
        </span>
      </span>
    </button>
  );
}

/** O botão e o preço usam a cor da edição. */
export const botaoDaFigurinha = 'flex min-h-11 w-full min-w-0 items-center justify-center gap-2 px-3 font-impact text-[16px] uppercase leading-none text-asfalto-27 transition-transform hover:-translate-y-0.5 active:translate-y-px';
