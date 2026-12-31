/**
 * SOCIEDADE — cotas de clube (RPG-PRICE-LIVE nº 6).
 *
 * O dono vende até 49% do clube em OLEFOOT; os cotistas recebem a fração de
 * TODA venda do clube no mercado, paga pelo banco dentro da liquidação. Aqui:
 * ofertar/cancelar as minhas cotas, comprar cotas de outros clubes, e o
 * extrato de dividendos.
 */
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  cancelarOfertaDeCotas,
  comprarCotas,
  lerDividendos,
  lerMinhasCotas,
  lerOfertasDeCotas,
  ofertarCotas,
  type OfertaDeCota,
} from '@/market/marketLiveClient';
import { L, LOCALE } from '@/i18n/L';

const tok = (v: string | number) => Math.round(Number(v)).toLocaleString(LOCALE);
const pct = (bps: number) => `${(bps / 100).toLocaleString(LOCALE, { maximumFractionDigits: 2 })}%`;

const MOTIVO: Record<string, string> = {
  passa_de_49: L('Passa de 49%. A maioria é sempre sua.', 'Over 49%. The majority is always yours.'),
  bps_invalido: L('A fatia vai de 1% a 49%.', 'The stake goes from 1% to 49%.'),
  preco_invalido: L('Preço em OLEFOOT inteiro.', 'Price in whole OLEFOOT.'),
  indisponivel: L('Esta oferta não está mais disponível.', 'This offer is no longer available.'),
  propria_oferta: L('Não dá pra comprar a própria cota.', "You can't buy your own share."),
  saldo_insuficiente: L('Falta saldo OLEFOOT.', 'Not enough OLEFOOT.'),
  erro: L('Não foi possível concluir.', 'Could not complete.'),
};

export function SociedadeSection() {
  const [ofertas, setOfertas] = useState<OfertaDeCota[]>([]);
  const [minhas, setMinhas] = useState<{ comoDono: { holder: string; bps: number }[]; comoCotista: { owner: string; bps: number }[] }>({ comoDono: [], comoCotista: [] });
  const [dividendos, setDividendos] = useState<{ olefoot: string; at: string; souHolder: boolean }[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const [abrirOferta, setAbrirOferta] = useState(false);
  const [pctCampo, setPctCampo] = useState('10');
  const [precoCampo, setPrecoCampo] = useState('');
  const [comprarAlvo, setComprarAlvo] = useState<OfertaDeCota | null>(null);
  const [agindo, setAgindo] = useState(false);

  const carregar = useCallback(async () => {
    {
      const [o, m, d] = await Promise.all([lerOfertasDeCotas(), lerMinhasCotas(), lerDividendos()]);
      setOfertas(o);
      setMinhas(m);
      setDividendos(d.filter((x) => x.souHolder));
    }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const ofertar = async () => {
    if (agindo) return;
    setAgindo(true);
    setErro(null);
    try {
      const r = await ofertarCotas(Math.round(Number(pctCampo) * 100), Number(precoCampo.replace(/\./g, '')));
      if (!r.ok) { setErro(MOTIVO[r.motivo ?? 'erro'] ?? r.motivo ?? L('Falha.', 'Failed.')); return; }
      setAbrirOferta(false);
      setAviso(L(`${pctCampo}% do clube à venda por ${tok(precoCampo.replace(/\./g, ''))} OLEFOOT.`, `${pctCampo}% of the club for sale at ${tok(precoCampo.replace(/\./g, ''))} OLEFOOT.`));
      await carregar();
    } finally {
      setAgindo(false);
    }
  };

  const comprar = async () => {
    if (!comprarAlvo || agindo) return;
    setAgindo(true);
    setErro(null);
    try {
      const r = await comprarCotas(comprarAlvo.id);
      if (!r.ok) { setErro(MOTIVO[r.motivo ?? 'erro'] ?? r.motivo ?? L('Falha.', 'Failed.')); return; }
      setComprarAlvo(null);
      setAviso(L(`Você é sócio: ${pct(r.percentBps ?? 0)} do clube.`, `You're a partner: ${pct(r.percentBps ?? 0)} of the club.`));
      await carregar();
    } finally {
      setAgindo(false);
    }
  };

  const vendidoBps = minhas.comoDono.reduce((s, x) => s + x.bps, 0);
  const campo = 'w-full border-2 border-linha bg-concreto px-3 py-3 text-[17px] text-papel placeholder:text-mudo focus:border-rua focus:outline-none';
  const rotuloCampo = 'text-[15px] text-suave';

  // DS 2027: a fatia do clube é valor que já existe — o "meu clube" mora no
  // degrau RESPEITO (fio de ouro); ofertas e extrato em concreto.
  return (
    <section className="flex min-w-0 flex-col gap-4">
      {erro ? <p role="alert" className="border-l-[4px] border-baixa bg-concreto px-3 py-3 text-[16px] text-papel">{erro}</p> : null}
      {aviso ? <p role="status" className="border-l-[4px] border-rua bg-concreto px-3 py-3 text-[16px] text-papel">{aviso}</p> : null}

      <div className="flex min-w-0 items-center justify-between gap-3 border-[3px] border-ouro-27 p-3">
        <p className="min-w-0 font-impact text-[40px] leading-none text-ouro-27">
          {pct(10000 - vendidoBps)} <span className="text-[20px] uppercase text-papel">{vendidoBps > 0 ? L(`seu · ${minhas.comoDono.length} sócio${minhas.comoDono.length === 1 ? '' : 's'}`, `yours · ${minhas.comoDono.length} partner${minhas.comoDono.length === 1 ? '' : 's'}`) : L('seu', 'yours')}</span>
        </p>
        <button type="button" onClick={() => setAbrirOferta(true)}
          className="min-h-[48px] shrink-0 border-2 border-papel px-4 font-impact text-[18px] uppercase leading-none text-papel hover:bg-papel hover:text-asfalto-27">
          {L('Vender', 'Sell')}
        </button>
      </div>
      <p className="text-[15px] text-suave">{L('O sócio ganha uma parte de cada venda sua.', 'Partners get a cut of each sale you make.')}</p>

      {minhas.comoCotista.length ? (
        <div className="flex flex-col">
          <h3 className="font-impact text-[18px] uppercase text-papel">{L('Você é sócio', 'You are a partner')}</h3>
          <ul className="flex flex-col">
            {minhas.comoCotista.map((c, i) => (
              <li key={c.owner} className="flex min-h-[40px] items-center justify-between border-b border-linha text-[16px] text-suave">
                <span>{L(`Clube ${i + 1}`, `Club ${i + 1}`)}</span>
                <span className="font-impact text-[18px] text-papel">{pct(c.bps)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {dividendos.length ? (
        <div className="flex flex-col">
          <h3 className="font-impact text-[18px] uppercase text-papel">{L('Você recebeu', 'You received')}</h3>
          <ul className="flex flex-col">
            {dividendos.slice(0, 5).map((d, i) => (
              <li key={i} className="flex min-h-[40px] items-center justify-between border-b border-linha text-[16px] text-suave">
                <span>{new Date(d.at).toLocaleDateString(LOCALE)}</span>
                <span className="font-impact text-[18px] text-alta">+{tok(d.olefoot)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {ofertas.length > 0 ? (
        <ul className="flex min-w-0 flex-col gap-2" aria-label={L('Cotas à venda', 'Shares for sale')}>
          {ofertas.map((o) => (
            <li key={o.id} className="flex min-w-0 items-center justify-between gap-3 bg-concreto p-3">
              <span className="font-impact text-[22px] leading-none text-papel">{pct(o.percentBps)} <span className="text-[18px] text-ouro-27 tabular-nums">{tok(o.priceOlefoot)}</span></span>
              <button type="button" onClick={() => (o.mine ? void cancelarOfertaDeCotas(o.id).then(() => carregar()) : setComprarAlvo(o))}
                className={`min-h-[48px] shrink-0 border-2 px-4 font-impact text-[18px] uppercase leading-none text-papel ${o.mine ? 'border-baixa' : 'border-papel hover:bg-papel hover:text-asfalto-27'}`}>
                {o.mine ? L('Tirar', 'Remove') : L('Comprar', 'Buy')}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <ConfirmDialog
        open={abrirOferta}
        onClose={() => (agindo ? null : setAbrirOferta(false))}
        onConfirm={() => void ofertar()}
        eyebrow={L('Cotas', 'Shares')}
        title={L('Vender cotas?', 'Sell shares?')}
        confirmLabel={agindo ? L('Anunciando…', 'Listing…') : L('Anunciar', 'List')}
        confirmDisabled={agindo || !Number(pctCampo) || !Number(precoCampo.replace(/\./g, ''))}
        accent="var(--color-rua)"
      >
        <div className="mt-3 space-y-3 text-[16px] leading-relaxed text-suave">
          <p>{L('Quem compra ganha uma parte de cada venda sua. No máximo 49%.', 'The buyer gets a cut of each sale you make. 49% max.')}</p>
          <label className="flex flex-col gap-1">
            <span className={rotuloCampo}>{L('Fatia (%)', 'Stake (%)')}</span>
            <input className={campo} value={pctCampo} inputMode="decimal"
              onChange={(e) => setPctCampo(e.target.value.replace(/[^\d.,]/g, '').replace(',', '.'))} placeholder="10" />
          </label>
          <label className="flex flex-col gap-1">
            <span className={rotuloCampo}>{L('Preço (OLEFOOT)', 'Price (OLEFOOT)')}</span>
            <input className={campo} value={precoCampo} inputMode="numeric"
              onChange={(e) => setPrecoCampo(e.target.value.replace(/[^\d]/g, ''))} placeholder={L('ex.: 50000', 'e.g. 50000')} />
          </label>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={comprarAlvo != null}
        onClose={() => (agindo ? null : setComprarAlvo(null))}
        onConfirm={() => void comprar()}
        eyebrow={L('Cotas', 'Shares')}
        title={L(`Comprar ${comprarAlvo ? pct(comprarAlvo.percentBps) : ''} do clube?`, `Buy ${comprarAlvo ? pct(comprarAlvo.percentBps) : ''} of the club?`)}
        confirmLabel={agindo ? L('Comprando…', 'Buying…') : L(`Pagar ${tok(comprarAlvo?.priceOlefoot ?? 0)}`, `Pay ${tok(comprarAlvo?.priceOlefoot ?? 0)}`)}
        confirmDisabled={agindo}
        accent="var(--color-rua)"
      >
        <p className="mt-3 text-[16px] leading-relaxed text-suave">
          {L('Você ganha essa parte de cada venda dele.', 'You get that cut of each of its sales.')}
        </p>
      </ConfirmDialog>
    </section>
  );
}
