import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { WalletShell } from './WalletShell';
import { WalletAtalhos } from './WalletAtalhos';
import { SolanaWalletCard } from './SolanaWalletCard';
import { GateDePin, PinCard } from './PinDaCarteira';
import { Earnings } from './dex/Earnings';
import { LinhaDeValor } from './dex/LinhaDeValor';
import { BotaoRua, Dobra, LinhaPorta } from '@/components/ui';
import { ORIGEM_DA_CARTEIRA } from '@/wallet/seed/conexao';
import { lerMinhaPosicao, POSICAO_VAZIA, type PosicaoOlefoot } from '@/supabase/presalePosicao';
import { aoMudarAPosicao } from '@/wallet/eventosDaCarteira';
import { useTrackScreen } from '@/progression/trackEvent';
import { L, LOCALE } from '@/i18n/L';

/**
 * Wallet → DEX. O lado que vive (ou vai viver) na Solana.
 *
 * 🔑 A DEX mora DENTRO da carteira do jogo, e a chave mora FORA. Esta tela
 * mostra posição e endereço, que dependem da sessão da conta; criar carteira,
 * assinar e ver a frase continuam em `dex.olefoot.ai`, que é outra origem de
 * propósito — o jogo não consegue ler o cofre de lá (ver conexao.ts).
 *
 * Desde o lançamento (31/12) nenhuma tela da carteira aponta pra cá: a rota
 * segue viva pra quem comprou e pro link da OLEWALLET.
 */

const br = (v: bigint) => v.toLocaleString(LOCALE);

// Dólar escrito como o resto da tela: ponto no milhar, vírgula no centavo.
function dolar(cents: number): string {
  return `$${(cents / 100).toLocaleString(LOCALE, {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2, maximumFractionDigits: 2,
  })}`;
}

export function DexTab() {
  useTrackScreen('screen_wallet');
  // O gate vem antes do conteúdo de propósito: trancada, a aba nem busca a
  // posição — número protegido não viaja pra uma tela que não abriu.
  return (
    <GateDePin>
      <DexConteudo />
    </GateDePin>
  );
}

function DexConteudo() {
  const navigate = useNavigate();
  const [posicao, setPosicao] = useState<PosicaoOlefoot | null>(null);

  useEffect(() => {
    let vivo = true;
    const ler = () => { void lerMinhaPosicao().then((p) => { if (vivo) setPosicao(p); }); };
    ler();
    // Quem compra sem sair desta tela vê a posição nova na hora.
    const parar = aoMudarAPosicao(ler);
    return () => { vivo = false; parar(); };
  }, []);

  const p = posicao ?? POSICAO_VAZIA;
  const carregando = posicao === null;

  return (
    <WalletShell title="OLEFOOT">
      <div className="border-[3px] border-ouro-27 bg-asfalto-27">
        <LinhaDeValor rotulo={L('Comprado', 'Bought')} valor={carregando ? '…' : `${br(p.tokens)} OLEFOOT`} forte />
        <LinhaDeValor rotulo={L('Travado', 'Locked')} valor={carregando ? '…' : `${br(p.travado)} OLEFOOT`} />
        <LinhaDeValor rotulo={L('Liberado', 'Unlocked')} valor={carregando ? '…' : `${br(p.liberado)} OLEFOOT`} />
        <LinhaDeValor rotulo={L('Pago', 'Paid')} valor={carregando ? '…' : dolar(p.compradoUsdCents)} />
      </div>
      <BotaoRua onClick={() => navigate('/wallet/dex?adicionar=olefoot')} className="min-h-[58px] w-full">
        {L('Comprar no Pix', 'Buy with Pix')} <span aria-hidden>→</span>
      </BotaoRua>
      {/* Custódia: a pessoa precisa saber disto antes de achar que tem token na
          carteira. Fica à vista, curto. */}
      <p className="text-[16px] leading-snug text-papel">
        {L('Registrado na sua posição. Entra travado; o que libera vai para a sua carteira Solana.', 'Recorded in your position. It starts locked; what unlocks goes to your Solana wallet.')}
      </p>
      <div className="flex flex-col">
        <Dobra titulo={L('Carteira Solana', 'Solana wallet')}>
          <SolanaWalletCard />
          <LinhaPorta titulo={L('Abrir OLEWALLET', 'Open OLEWALLET')} href={ORIGEM_DA_CARTEIRA} />
          <PinCard />
        </Dobra>
        <Dobra titulo={L('Fundo e regras', 'Fund and rules')}>
          <Earnings />
        </Dobra>
      </div>
      <WalletAtalhos somenteGaveta />
    </WalletShell>
  );
}
