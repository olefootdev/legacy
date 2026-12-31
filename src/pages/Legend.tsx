/**
 * A página de uma lenda: foto, nome, a frase dela e a porta pra carta (quem já partiu não tem porta). Carreira,
 * atributos, o que dizem dela e os recados ficam em dobras (31/12).
 * Dados em src/data/legends.ts, indexados por slug. Rota: /legend/{slug}.
 */
import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BarraSegmentos, BotaoRua, Dobra, LinhaPorta, TopoPagina } from '@/components/ui';
import { ALL_LEGEND_SLUGS, findLegend } from '@/data/legends';
import { useLegendSocial } from '@/hooks/useLegendSocial';
import { useLegendMeta } from '@/hooks/useLegendMeta';
import { LegendActions } from '@/components/legend/LegendActions';
import { LegendMessages } from '@/components/legend/LegendMessages';
import { LegendSearchModal } from '@/components/legend/LegendSearchModal';
import { L } from '@/i18n/L';

export function Legend({ slug }: { slug?: string } = {}) {
  const rota = useParams<{ id: string }>();
  const id = slug ?? rota.id;
  const legend = useMemo(() => findLegend(id), [id]);
  const social = useLegendSocial(legend.slug);
  const [searchOpen, setSearchOpen] = useState(false);

  // SEO + Open Graph (para divulgação social)
  useLegendMeta(legend);

  const nome = legend.name.charAt(0) + legend.name.slice(1).toLowerCase();

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3.5 px-3.5 pb-8 text-papel">
      <TopoPagina
        titulo={nome}
        linha={legend.epithet}
        arte="copa"
        voltar="/mercado"
        className="min-h-[190px] sm:min-h-[230px]"
        aside={<span className="bg-ouro-27 px-3 py-2 font-impact text-[26px] leading-none text-asfalto-27 tabular-nums">{legend.ovr}</span>}
      />

      {/* A carta: degrau LENDA, ouro chapado. */}
      <section className="flex min-w-0 flex-col gap-4 bg-ouro-27 p-4 text-asfalto-27 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-asfalto-27 sm:aspect-square sm:w-[46%]">
          {legend.photoUrl ? (
            <img src={legend.photoUrl} alt={legend.fullName} className="ole-player-photo-bw h-full w-full object-cover object-top" draggable={false} />
          ) : (
            <span aria-hidden className="grid h-full w-full place-items-center font-voz text-[160px] leading-none text-ouro-27">{legend.name.charAt(0)}</span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          {legend.eterno ? (
            <p className="flex flex-col gap-1.5">
              <span className="font-impact text-[22px] uppercase leading-none">{L('Eterno', 'Forever')}</span>
              <span className="font-impact text-[clamp(38px,11vw,54px)] leading-none tabular-nums">{legend.eterno.nasceu} – {legend.eterno.partiu}</span>
            </p>
          ) : null}
          <blockquote className="font-voz text-[clamp(26px,7.4vw,36px)] leading-[1.05]">{legend.eterno ? legend.quote : `“${legend.quote}”`}</blockquote>
          <p className="text-[15px] font-bold leading-snug">{legend.signature}</p>
        </div>
      </section>

      {/* Quem já partiu fica em Lendas e sai do mercado: a página é homenagem. */}
      {legend.eterno ? null : (
        <BotaoRua to="/mercado/transfer" className="min-h-[58px] w-full text-[24px]">{L('Comprar lenda', 'Buy a legend')} <span aria-hidden>→</span></BotaoRua>
      )}
      <LegendActions caminho={legend.eterno ? `/playervip/${legend.slug}` : `/legend/${legend.slug}`} name={legend.name} liked={social.liked} onToggleLike={social.toggleLike} />

      <div className="flex min-w-0 flex-col">
        <Dobra titulo={L('Carreira', 'Career')} valor={legend.trajectory.length}>
          <ol className="flex flex-col" aria-label={L(`Marcos da carreira de ${legend.name}`, `${legend.name} career milestones`)}>
            {legend.trajectory.map((ev) => (
              <li key={ev.year} className="flex min-w-0 items-baseline gap-4 border-b border-linha py-3 last:border-b-0">
                <span className="shrink-0 font-impact text-[26px] leading-none text-ouro-27 tabular-nums">{ev.year}</span>
                <span className="min-w-0 text-[16px] leading-snug text-papel">{ev.text}</span>
              </li>
            ))}
          </ol>
        </Dobra>

        <Dobra titulo={L('Atributos', 'Attributes')} valor={legend.ovr}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {legend.dna.map((attr) => {
              const v = Math.max(0, Math.min(100, attr.value));
              return (
                <div key={attr.label} className="flex flex-col gap-2 bg-concreto px-4 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 font-impact text-[18px] uppercase leading-tight">{attr.label}</span>
                    <span className="shrink-0 font-impact text-[28px] leading-none text-ouro-27 tabular-nums">{v}</span>
                  </div>
                  <BarraSegmentos valor={v} max={100} tom="ouro" />
                </div>
              );
            })}
          </div>
        </Dobra>

        {legend.tributes && legend.tributes.length > 0 ? (
          <Dobra titulo={L('O que dizem dele', 'What they say')} valor={legend.tributes.length}>
            {legend.tributes.map((t, i) => (
              <blockquote key={i} className="bg-cal px-5 py-5 text-asfalto-27">
                <p className="font-voz text-[26px] leading-[1.1]">“{t.text}”</p>
                <footer className="mt-3 text-[15px] font-bold">{t.author}{t.context ? <span className="font-normal"> ({t.context})</span> : null}</footer>
              </blockquote>
            ))}
          </Dobra>
        ) : null}

        <Dobra titulo={L('Seus recados', 'Your notes')} valor={social.messages.length || undefined}>
          <LegendMessages legendName={legend.name} messages={social.messages} onPost={social.postMessage} onRemove={social.removeMessage} />
        </Dobra>
        <LinhaPorta titulo={L('Outras lendas', 'Other legends')} valor={ALL_LEGEND_SLUGS.length} onClick={() => setSearchOpen(true)} />
      </div>

      <LegendSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} currentSlug={legend.slug} />
    </div>
  );
}

export default Legend;
