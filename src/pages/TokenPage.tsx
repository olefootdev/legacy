/**
 * $OLEFOOT — a página PÚBLICA do token (game.olefoot.ai/token).
 *
 * "Quero que suba site, logo, tudo bonito e correto" (fundador, 2026-10-01).
 * Correto = os números são os do docs/TOKENOMICS.md Rev 6 e NADA aqui promete
 * o que não existe: antes do TGE o endereço diz "em criação"; antes da
 * liquidez a página diz com todas as letras que o token ainda não tem preço
 * de mercado — a pool entra quando a pré-venda cruzar $10k (decisão do
 * fundador). Honestidade É o marketing aqui.
 */
import { useEffect, useState } from 'react';
import { BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { Check, Copy } from 'lucide-react';
import { olefootMintAddress } from '@/token/olefootMint';
import { L, emIngles } from '@/i18n/L';

const BALDES: { nome: string; pct: string; tokens: string; liberacao: string }[] = [
  { nome: L('Expansão (bônus de equiparação)', 'Expansion (matching bonus)'), pct: L('25,00%', '25.00%'), tokens: L('1.250.000.000', '1,250,000,000'), liberacao: L('tranche limitada pela receita · teto de 1%/dia no claim', 'revenue-capped tranche · 1%/day claim cap') },
  { nome: L('Ecossistema / recompensas in-game', 'Ecosystem / in-game rewards'), pct: L('20,00%', '20.00%'), tokens: L('1.000.000.000', '1,000,000,000'), liberacao: L('emissão por jogo, 5 anos, atrelada a sink', 'per-match emission, 5 years, tied to sinks') },
  { nome: 'Claim holders v1', pct: L('12,78%', '12.78%'), tokens: L('639.037.272', '639,037,272'), liberacao: L('razão 1:1 com o snapshot, em degraus', '1:1 with the snapshot, in steps') },
  { nome: L('Tesouraria / reserva', 'Treasury / reserve'), pct: L('12,00%', '12.00%'), tokens: L('600.000.000', '600,000,000'), liberacao: L('travado · governança · 6 meses de aviso', 'locked · governance · 6 months notice') },
  { nome: L('Equipe / fundadores', 'Team / founders'), pct: L('12,00%', '12.00%'), tokens: L('600.000.000', '600,000,000'), liberacao: L('12 meses de carência · linear 36 meses', '12-month cliff · 36-month linear') },
  { nome: L('Liquidez DEX', 'DEX liquidity'), pct: L('11,22%', '11.22%'), tokens: L('560.962.728', '560,962,728'), liberacao: L('250M na pool no esgotamento da pré-venda', '250M into the pool when the presale sells out') },
  { nome: L('Pré-venda', 'Presale'), pct: L('5,00%', '5.00%'), tokens: L('250.000.000', '250,000,000'), liberacao: L('10% no lançamento · linear 12 meses', '10% at launch · 12-month linear') },
  { nome: L('Marketing / parcerias', 'Marketing / partnerships'), pct: L('2,00%', '2.00%'), tokens: L('100.000.000', '100,000,000'), liberacao: L('5% no lançamento · linear 24 meses', '5% at launch · 24-month linear') },
];

export function TokenPage() {
  const mint = olefootMintAddress();
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    document.title = L('$OLEFOOT — o token do jogo', '$OLEFOOT — the game token');
  }, []);

  const copiar = async () => {
    if (!mint) return;
    try {
      await navigator.clipboard.writeText(mint);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1600);
    } catch { /* o endereço continua selecionável */ }
  };

  return (
    <div className="rua-grao min-h-screen w-full bg-asfalto-27 text-papel">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-3.5 pb-12 pt-4">
        <TopoPagina titulo="$OLEFOOT" linha={L('O token do jogo.', 'The game token.')} arte="carteira" voltar="/" />

        <section className="flex items-center gap-5">
          <img src="/token/olefoot-token.svg" alt={L('Logo do token OLEFOOT', 'OLEFOOT token logo')} className="h-24 w-24 shrink-0" />
          <div className="min-w-0">
            <p className="font-spray text-[clamp(38px,11vw,56px)] font-black leading-none text-papel">{L('$0,000125', '$0.000125')}</p>
            <p className="mt-1 text-[16px] text-suave">{L('Preço da pré-venda', 'Presale price')}</p>
          </div>
        </section>

        <BotaoRua to="/wallet?adicionar=olefoot&pack=1000">{L('Comprar', 'Buy')}</BotaoRua>
        <BotaoRua variante="contorno" to="/mercado/vivo">{L('Ver mercado', 'See market')}</BotaoRua>

        <div className="flex flex-col">
        <Dobra titulo={L('Números', 'Numbers')} valor={L('5 bilhões', '5 billion')}>
          {[
            { k: L('Total fixo', 'Fixed total'), v: L('5 bilhões', '5 billion') },
            { k: L('Decimais', 'Decimals'), v: '9' },
            { k: L('Taxa por envio', 'Transfer fee'), v: '5%' },
            { k: L('Rede', 'Network'), v: 'Solana · Token-2022' },
          ].map((x) => (
            <p key={x.k} className="flex justify-between gap-3 text-[16px]"><span className="text-suave">{x.k}</span><b className="text-right text-papel">{x.v}</b></p>
          ))}
        </Dobra>

        <Dobra titulo={L('Contrato', 'Contract')}>
          {mint ? (
            <button type="button" onClick={() => void copiar()} aria-label={L('Copiar endereço', 'Copy address')} className="flex min-h-[48px] min-w-0 max-w-full items-center gap-2 text-[16px] text-papel hover:text-rua">
              <span className="truncate">{mint}</span>
              {copiado ? <Check className="h-5 w-5 shrink-0 text-rua" /> : <Copy className="h-5 w-5 shrink-0" />}
            </button>
          ) : (
            <p className="text-[16px] text-suave">{L('O endereço sai no dia do lançamento.', 'The address comes out on launch day.')}</p>
          )}
          <p className="text-[15px] leading-relaxed text-suave">
            {emIngles() ? <>
            Supply minted once and <strong className="text-papel">mint authority revoked</strong> (no one
            can mint more, ever). Freeze authority <strong className="text-papel">null</strong> (no one can freeze
            your wallet). The 5% fee is native Token-2022, verifiable on the explorer.
            </> : <>
            Supply cunhado de uma vez e <strong className="text-papel">mint authority revogada</strong> (ninguém
            cria mais token, nunca). Freeze authority <strong className="text-papel">nula</strong> (ninguém congela
            a sua carteira). A taxa de 5% é do próprio Token-2022, verificável no explorer.
            </>}
          </p>
        </Dobra>

        <Dobra titulo={L('Quanto vale', 'What it is worth')}>
          <p className="text-[15px] leading-relaxed text-suave">
            {emIngles() ? <>
            OLEFOOT already circulates inside the game and wallets <strong className="text-papel">receive the token
            from day one</strong>. The DEX liquidity pool goes live when the presale crosses
            <strong className="text-papel"> $10,000</strong> — at that moment, whatever is already in wallets gets
            a market price automatically. Before that, there is no market price, and we don&apos;t pretend
            there is.
            </> : <>
            O OLEFOOT já circula dentro do jogo e as carteiras <strong className="text-papel">recebem o token
            desde o primeiro dia</strong>. A pool de liquidez no DEX entra quando a pré-venda cruzar
            <strong className="text-papel"> $10.000</strong> — nesse momento, o que já estiver nas carteiras passa a
            ter preço de mercado automaticamente. Antes disso, não existe preço de mercado, e não fingimos
            que existe.
            </>}
          </p>
        </Dobra>

        <Dobra titulo={L('Quem recebe', 'Who gets it')}>
          <ul className="flex flex-col">
            {BALDES.map((b) => (
              <li key={b.nome} className="flex flex-col gap-1 border-b-2 border-linha py-3">
                <span className="flex items-baseline justify-between gap-3 text-[17px] text-papel"><b>{b.nome}</b><b className="shrink-0 text-rua">{b.pct}</b></span>
                <span className="text-[14px] text-suave">{b.tokens} · {b.liberacao}</span>
              </li>
            ))}
          </ul>
        </Dobra>
        </div>
        <p className="text-[14px] leading-relaxed text-mudo">
          {L('OLEFOOT é um token de utilidade do ecossistema Olefoot. Nada nesta página é recomendação de investimento. A pré-venda entrega posições com liberação programada (10% no TGE, linear em 12 meses), ao preço fixo de $0,000125 por token.', 'OLEFOOT is a utility token of the Olefoot ecosystem. Nothing on this page is investment advice. The presale delivers positions with scheduled vesting (10% at TGE, linear over 12 months), at a fixed price of $0.000125 per token.')}
        </p>
      </div>
    </div>
  );
}
