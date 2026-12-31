/**
 * O CRIADOR DE UNIFORME (14/10/2026) — camisa em peças, na Fundação e no Clube.
 *
 * Controlado: recebe a camisa e devolve a camisa nova a cada toque. Peças:
 * corpo (cor + padrão), mangas, calção e meião (cor), gola, punho, manga longa,
 * texto do peito. Paleta do jogo + cor livre. Frente e costas ao vivo.
 */
import { useState } from 'react';
import { L } from '@/i18n/L';
import { cn } from '@/lib/utils';
import { Dobra } from '@/components/ui';
import {
  CORES_DE_CAMISA, GOLAS, PADROES, corDaManga, corDoMeiao, golaDe, temPunho,
  type CamisaDoClube,
} from '@/club/camisa';
import { UniformeSVG } from './UniformeSVG';

type Peca = 'corpo' | 'mangas' | 'calcao' | 'meiao';

interface Props {
  camisa: CamisaDoClube;
  onChange: (c: CamisaDoClube) => void;
  iniciais: string;
  /** Costas: nome e número de um jogador do elenco (ausentes = a sigla e o 10). */
  nome?: string;
  numero?: string | number;
}

export function CriadorDeUniforme({ camisa, onChange, iniciais, nome, numero }: Props) {
  const [peca, setPeca] = useState<Peca>('corpo');
  const muda = (p: Partial<CamisaDoClube>) => onChange({ ...camisa, ...p });

  const corDaPeca = peca === 'corpo' ? camisa.primaria : peca === 'mangas' ? corDaManga(camisa) : peca === 'calcao' ? camisa.calcao : corDoMeiao(camisa);
  const pintar = (cor: string) => {
    if (peca === 'corpo') muda({ primaria: cor });
    else if (peca === 'mangas') muda({ manga: cor });
    else if (peca === 'calcao') muda({ calcao: cor });
    else muda({ meiao: cor });
  };
  const PECAS: { k: Peca; nome: string; cor: string }[] = [
    { k: 'corpo', nome: L('Corpo', 'Body'), cor: camisa.primaria },
    { k: 'mangas', nome: L('Mangas', 'Sleeves'), cor: corDaManga(camisa) },
    { k: 'calcao', nome: L('Calção', 'Shorts'), cor: camisa.calcao },
    { k: 'meiao', nome: L('Meião', 'Socks'), cor: corDoMeiao(camisa) },
  ];

  const Paleta = ({ atual, escolher, rotulo, id }: { atual: string; escolher: (c: string) => void; rotulo: string; id: string }) => (
    <div className="flex flex-wrap items-center gap-2">
      {CORES_DE_CAMISA.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={atual.toLowerCase() === c.toLowerCase()}
          aria-label={`${rotulo} ${c}`}
          onClick={() => escolher(c)}
          className={cn('h-11 w-11 border-2 border-linha', atual.toLowerCase() === c.toLowerCase() && 'outline outline-[3px] outline-offset-2 outline-rua')}
          style={{ background: c }}
        />
      ))}
      <label className="flex h-11 items-center gap-2 border-2 border-linha bg-concreto px-2 font-impact text-[16px] uppercase text-papel">
        <input id={id} type="color" value={atual} onChange={(e) => escolher(e.target.value.toUpperCase())} className="h-8 w-8 cursor-pointer border-0 bg-transparent p-0" aria-label={L(`${rotulo}: cor livre`, `${rotulo}: any colour`)} />
        {L('Outra', 'Other')}
      </label>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 items-end justify-items-center gap-3 bg-concreto px-3 py-3">
        <UniformeSVG camisa={camisa} iniciais={iniciais} nome={nome} numero={numero} largura={150} rotulo={L('Uniforme: frente', 'Kit: front')} />
        <UniformeSVG camisa={camisa} vista="costas" iniciais={iniciais} nome={nome} numero={numero} largura={150} rotulo={L('Uniforme: costas', 'Kit: back')} />
      </div>

      {/* Toque na peça, toque na cor. */}
      <div className="grid grid-cols-4 gap-2" role="group" aria-label={L('Peça que você está pintando', 'Piece you are painting')}>
        {PECAS.map((p) => (
          <button
            key={p.k}
            type="button"
            aria-pressed={peca === p.k}
            onClick={() => setPeca(p.k)}
            className={cn('flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-1.5 border-[3px] bg-concreto px-1 py-1.5 font-impact text-[17px] uppercase leading-none text-papel', peca === p.k ? 'border-rua' : 'border-transparent')}
          >
            <span aria-hidden className="h-4 w-full border border-asfalto-27" style={{ background: p.cor }} />
            {p.nome}
          </button>
        ))}
      </div>
      <Paleta atual={corDaPeca} escolher={pintar} rotulo={PECAS.find((p) => p.k === peca)!.nome} id={`uni-cor-${peca}`} />

      <div className="flex flex-col">
        <Dobra titulo={L('Estampa', 'Pattern')} valor={(() => { const x = PADROES.find(({ k }) => k === camisa.padrao); return x ? L(x.pt, x.en) : undefined; })()}>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {PADROES.map(({ k, pt, en }) => (
              <button
                key={k}
                type="button"
                aria-pressed={camisa.padrao === k}
                aria-label={L(pt, en)}
                onClick={() => muda({ padrao: k })}
                className={cn('flex min-h-[72px] min-w-0 items-center justify-center border-[3px] bg-concreto p-1', camisa.padrao === k ? 'border-rua' : 'border-transparent')}
              >
                <UniformeSVG camisa={{ ...camisa, padrao: k }} iniciais="" largura={58} soCamisa />
              </button>
            ))}
          </div>
        </Dobra>

        <Dobra titulo={L('Cor do detalhe', 'Detail colour')} valor={<span aria-hidden className="block h-6 w-6 border-2 border-papel" style={{ background: camisa.secundaria }} />}>
          <Paleta atual={camisa.secundaria} escolher={(c) => muda({ secundaria: c })} rotulo={L('Cor do detalhe', 'Detail colour')} id="uni-cor-detalhe" />
        </Dobra>

        <Dobra titulo={L('Gola e mangas', 'Collar & sleeves')}>
          <div className="flex flex-wrap gap-2">
            {GOLAS.map(({ k, pt, en }) => (
              <button
                key={k}
                type="button"
                aria-pressed={golaDe(camisa) === k}
                onClick={() => muda({ gola: k })}
                className={cn('min-h-[48px] border-2 px-4 font-impact text-[17px] uppercase', golaDe(camisa) === k ? 'border-rua text-rua' : 'border-linha text-papel')}
              >
                {L(pt, en)}
              </button>
            ))}
          </div>
          <div className="flex flex-col text-[16px] text-papel">
            {([
              [L('Manga longa', 'Long sleeves'), !!camisa.mangaLonga, (v: boolean) => muda({ mangaLonga: v })],
              [L('Punho colorido', 'Contrast cuffs'), temPunho(camisa), (v: boolean) => muda({ punho: v })],
              [L('Estampa nas mangas', 'Pattern on sleeves'), !!camisa.padraoNasMangas, (v: boolean) => muda({ padraoNasMangas: v })],
            ] as const).map(([rotulo, v, por]) => (
              <label key={rotulo} className="flex min-h-[48px] cursor-pointer items-center gap-3"><input type="checkbox" className="h-6 w-6 accent-[var(--color-rua)]" checked={v} onChange={(e) => por(e.target.checked)} />{rotulo}</label>
            ))}
          </div>
        </Dobra>

        <Dobra titulo={L('Texto do peito', 'Chest text')} valor={camisa.peito ?? iniciais}>
          <input
            id="uni-peito"
            aria-label={L('Texto do peito', 'Chest text')}
            value={camisa.peito ?? iniciais}
            maxLength={12}
            onChange={(e) => muda({ peito: e.target.value.toUpperCase().replace(/[^A-Z0-9À-Ú '!.-]/gi, '').slice(0, 12) })}
            placeholder={iniciais}
            className="min-h-[52px] w-full border-2 border-linha bg-concreto px-3 font-impact text-[22px] uppercase tracking-wide text-papel focus:border-rua focus:outline-none"
          />
          <p className="text-[15px] text-suave">{L('Até 12 letras. Vazio deixa limpo.', 'Up to 12 letters. Empty leaves it clean.')}</p>
        </Dobra>
      </div>
    </div>
  );
}
