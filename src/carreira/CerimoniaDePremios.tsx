/**
 * CERIMÔNIA (Fase 1): quando um mês ou um ano fecha, a Home mostra uma vez quem
 * levou o Manager do Mês (por divisão) e o Best Manager of the Year — e, se foi
 * você, o prêmio que acabou de entrar. Vista guardada no aparelho por período.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePremiosDoManager } from './premiosCliente';
import { formatExp } from '@/systems/economy';
import { L } from '@/i18n/L';

const CHAVE = 'olefoot-cerimonia-vista';

export function CerimoniaDePremios() {
  const p = usePremiosDoManager();
  const [aberta, setAberta] = useState(false);
  const periodo = p && typeof p === 'object' ? (p.anoPassado?.vencedor ? `ano:${p.anoPassado.periodo}` : p.mesPassado.porDivisao.length ? `mes:${p.mesPassado.periodo}` : null) : null;

  useEffect(() => {
    if (!periodo) return;
    try {
      const vistas = JSON.parse(localStorage.getItem(CHAVE) ?? '[]') as string[];
      if (!vistas.includes(periodo)) setAberta(true);
    } catch { setAberta(true); }
  }, [periodo]);

  if (!aberta || !p || typeof p !== 'object' || !periodo) return null;
  const fechar = () => {
    try {
      const vistas = JSON.parse(localStorage.getItem(CHAVE) ?? '[]') as string[];
      localStorage.setItem(CHAVE, JSON.stringify([...vistas, periodo].slice(-24)));
    } catch { /* noop */ }
    setAberta(false);
  };
  const ano = p.anoPassado?.vencedor;

  return (
    <div role="dialog" aria-modal="true" aria-label={L('Cerimônia de prêmios', 'Awards ceremony')} className="fixed inset-0 z-[80] flex items-center justify-center bg-asfalto/90 p-4">
      <div className="flex w-full max-w-md flex-col gap-4 border-2 border-ouro-27 bg-asfalto p-5">
        <span className="font-prova text-[11.5px] font-bold uppercase tracking-[0.2em] text-ouro-27">{L('Cerimônia', 'Ceremony')}</span>
        {ano ? (
          <div className="flex flex-col gap-1">
            <span className="font-impact text-[18px] uppercase text-papel">Best Manager of the Year {p.anoPassado!.periodo}</span>
            <span className="font-voz text-[34px] leading-none text-ouro-27">{ano.clube?.nome ?? '—'}{ano.voce ? L(' — você!', ' — you!') : ''}</span>
            <span className="font-prova text-[12px] text-mudo">{L(`${ano.total} pontos no ano`, `${ano.total} points this year`)}</span>
          </div>
        ) : null}
        {p.mesPassado.porDivisao.length ? (
          <div className="flex flex-col gap-1">
            <span className="font-impact text-[18px] uppercase text-papel">{L(`Manager do Mês · ${p.mesPassado.periodo}`, `Manager of the Month · ${p.mesPassado.periodo}`)}</span>
            <ul className="flex flex-col gap-1">
              {p.mesPassado.porDivisao.map((d) => (
                <li key={d.divisao} className="flex justify-between gap-3 font-prova text-[13px] text-papel">
                  <span className="text-mudo">{d.nome}</span>
                  <span className={d.vencedor.voce ? 'text-ouro-27' : ''}>{d.vencedor.clube?.nome ?? '—'}{d.vencedor.voce ? L(' (você)', ' (you)') : ''}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {p.pagosAgora.length ? (
          <div className="border-2 border-ouro-27 px-3 py-2 font-prova text-[13px] text-papel">
            {p.pagosAgora.map((x) => <div key={x.motivo}>{x.rotulo}: +{formatExp(x.exp)} EXP</div>)}
          </div>
        ) : null}
        <div className="flex gap-3">
          <Link to="/manager/carreira" onClick={fechar} className="flex-1 bg-ouro-27 px-3 py-2 text-center font-impact text-[15px] uppercase text-asfalto">{L('Ver a corrida', 'See the race')}</Link>
          <button type="button" onClick={fechar} className="flex-1 border-2 border-linha px-3 py-2 font-impact text-[15px] uppercase text-papel">{L('Fechar', 'Close')}</button>
        </div>
      </div>
    </div>
  );
}
