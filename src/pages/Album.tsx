/** /album — os cards holográficos que a pessoa ganhou jogando (docs/HISTORIA.md, "O Álbum"). */
import { useEffect, useState } from 'react';
import { cardFechado, cardsFechados, CARDS, nivelDoCard, quantosCards } from '@/album/album';
import { CardAberto } from '@/album/CardAberto';
import { fotoDoCard, nomeDoNivelDoCard, type CardPraPintar } from '@/album/cartao3d';
import { BotaoRua, TopoPagina } from '@/components/ui';
import { useGameStore } from '@/game/store';
import { CAPITULOS } from '@/historia/capitulos';
import { capituloAtual } from '@/historia/historia';
import { arte } from '@/historia/Palco';
import { L } from '@/i18n/L';

/** O sétimo fecha o álbum sozinho, no meio. */
const ULTIMO = 'last:col-span-2 last:w-[calc(50%-6px)] last:justify-self-center sm:last:col-span-3 sm:last:w-[calc(33.333%-11px)]';

function Foto({ card }: { card: CardPraPintar }) {
  const [src, setSrc] = useState<string | null | undefined>();
  const chave = JSON.stringify(card);
  useEffect(() => { let vale = true; void fotoDoCard(JSON.parse(chave) as CardPraPintar).then((v) => { if (vale) setSrc(v); }); return () => { vale = false; }; }, [chave]);
  // Sem WebGL a pessoa ainda vê o card dela, só que parado.
  if (src === null) return card.fechado ? <span className="absolute inset-3 bg-ouro-27" /> : <img src={arte(`chefe-${card.n}`)} alt="" className="absolute inset-3 h-[calc(100%-24px)] w-[calc(100%-24px)] border-[3px] border-ouro-27 object-cover" />;
  return src ? <img src={src} alt="" className="absolute inset-0 h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]" /> : <span className="absolute inset-3 animate-pulse bg-concreto" />;
}

export default function Album() {
  const h = useGameStore((s) => s.historia);
  const [aberto, setAberto] = useState<number | null>(null);
  const tem = quantosCards(h);
  const novos = cardsFechados(h);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6 px-3.5 pb-8">
      <TopoPagina titulo={L('Álbum', 'Album')} linha={L('Seus colecionáveis. Venceu o chefe, ganhou o card.', 'Your collectibles. Beat the boss, win the card.')} arte="craque" voltar="/manager" className="min-h-[190px]" aside={<span className="bg-ouro-27 px-3 py-2 font-impact text-[18px] leading-none text-asfalto-27">{tem}/{CARDS.length}</span>} />
      {novos.length ? <BotaoRua className="w-full" onClick={() => setAberto(novos[0]!)}>{novos.length === 1 ? L('Virar card novo', 'Flip new card') : L(`Virar ${novos.length} cards novos`, `Flip ${novos.length} new cards`)}</BotaoRua>
        : tem < CARDS.length ? <BotaoRua className="w-full" to={`/historia?capitulo=${capituloAtual(h)}`}>{tem ? L('Ganhar o próximo', 'Win the next one') : L('Ganhar o primeiro', 'Win the first one')} →</BotaoRua> : null}
      <ul className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4">
        {CARDS.map((n) => {
          const nivel = nivelDoCard(h, n), c = CAPITULOS[n - 1]!, fechado = cardFechado(h, n);
          if (!nivel) {
            return (
              <li key={n} className={`flex min-w-0 flex-col items-center gap-2 ${ULTIMO}`}>
                <span className="relative block aspect-[12/17] w-full">
                  <span className="absolute inset-3 overflow-hidden border-2 border-dashed border-linha bg-concreto">
                    <img src={arte(`card-${n}`)} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} className="absolute inset-x-0 bottom-[-18%] w-full max-w-none brightness-0" />
                    <span className="absolute bottom-3 left-0 right-0 text-center font-impact text-[44px] leading-none text-mudo">{n}</span>
                  </span>
                </span>
                <span className="text-center font-impact text-[16px] uppercase leading-tight text-mudo">{L(`Capítulo ${n}`, `Chapter ${n}`)}</span>
              </li>
            );
          }
          return (
            <li key={n} className={`min-w-0 ${ULTIMO}`}>
              <button type="button" onClick={() => setAberto(n)} className="group flex w-full min-w-0 flex-col items-center gap-2 focus-visible:outline-2 focus-visible:outline-rua">
                <span className="relative block aspect-[12/17] w-full"><Foto card={{ n, nivel, vitoria: h!.vencidos[n], missao: nivel === 2, ...(fechado ? { fechado } : {}) }} /></span>
                <span className="flex flex-col text-center font-impact text-[16px] uppercase leading-tight text-papel">{fechado ? L('Card novo', 'New card') : c.chefe}<span className={fechado ? 'text-rua' : nivel === 2 ? 'text-ouro-27' : 'text-suave'}>{fechado ? L('Toque para virar', 'Tap to flip') : nomeDoNivelDoCard(nivel)}</span></span>
              </button>
            </li>
          );
        })}
      </ul>
      {aberto ? <CardAberto key={aberto} n={aberto} aoFechar={() => setAberto(null)} /> : null}
    </div>
  );
}
