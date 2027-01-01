import { useCallback, useEffect, useState } from 'react';
import { BotaoRua, LinhaPorta } from '@/components/ui';
import { L } from '@/i18n/L';
import { levarParaCarteira, linkNaSolana, minhasCartasNumeradas, type CartaNumerada } from '@/supabase/cartasNumeradas';
import { SolanaWalletCard } from './SolanaWalletCard';

/** As cartas numeradas da pessoa (17 de 95) e a porta para a Solana. Sem carta, não aparece. */
export function CartasNumeradas() {
  const [cartas, setCartas] = useState<CartaNumerada[]>([]);
  const [ligado, setLigado] = useState(false);
  const [indo, setIndo] = useState<string | null>(null);
  const [erro, setErro] = useState<{ carta: string; texto: string } | null>(null);
  const [pedirCarteira, setPedirCarteira] = useState(false);

  const ler = useCallback(async () => {
    const r = await minhasCartasNumeradas();
    setCartas(r.cartas); setLigado(r.ligado);
  }, []);
  useEffect(() => { void ler(); }, [ler]);

  const levar = async (carta: string) => {
    if (indo) return;
    setIndo(carta); setErro(null);
    const r = await levarParaCarteira(carta);
    if (r.ok === false) { setErro({ carta, texto: r.erro }); setPedirCarteira(r.semCarteira); }
    else setPedirCarteira(false);
    await ler();
    setIndo(null);
  };

  if (!cartas.length) return null;
  return (
    <section aria-label={L('Cartas numeradas', 'Numbered cards')} className="flex min-w-0 flex-col gap-3">
      <h2 className="font-impact text-[24px] uppercase leading-none text-papel">{L('Cartas numeradas', 'Numbered cards')}</h2>
      {cartas.map((c) => (
        <article key={c.carta} className="flex min-w-0 gap-4 border-[3px] border-ouro-27 bg-asfalto-27 p-3.5">
          {c.retrato ? <img src={c.retrato} alt="" className="h-[132px] w-[94px] shrink-0 self-start max-[359px]:h-[101px] max-[359px]:w-[72px] object-cover object-top" /> : null}
          <div className="flex min-w-0 grow flex-col gap-2">
            <h3 className="min-w-0 font-impact text-[21px] uppercase leading-tight text-papel">{c.nome}</h3>
            <p className="font-impact text-[clamp(28px,9vw,40px)] leading-none text-ouro-27 tabular-nums">
              {c.total ? L(`${c.numero} de ${c.total}`, `${c.numero} of ${c.total}`) : c.numero}
            </p>
            {c.situacao === 'na_carteira' ? (
              <LinhaPorta titulo={L('Ver na Solana', 'View on Solana')} href={linkNaSolana(c)} />
            ) : ligado ? (
              <>
                <BotaoRua onClick={() => void levar(c.carta)} disabled={indo != null} busy={indo === c.carta} className="mt-1 w-full !px-2 max-[359px]:!text-[16px]">
                  {c.situacao === 'emitindo' ? L('Terminar de levar', 'Finish moving') : L('Levar para a carteira', 'Move to wallet')}
                </BotaoRua>
                <p className="text-[15px] leading-snug text-suave">
                  {L('De graça. Ela continua jogando no seu time e ainda não dá para revender.', 'Free. It keeps playing for your team and can’t be resold yet.')}
                </p>
              </>
            ) : null}
            {c.rede === 'devnet' ? <p className="text-[15px] leading-snug text-suave">{L('Rede de teste.', 'Test network.')}</p> : null}
            {erro?.carta === c.carta ? <p role="alert" className="text-[16px] leading-snug text-rua">{erro.texto}</p> : null}
          </div>
        </article>
      ))}
      {pedirCarteira ? <SolanaWalletCard /> : null}
    </section>
  );
}
