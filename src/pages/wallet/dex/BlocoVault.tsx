import { emUnidades, emPorcento, type FundoDoVault, type MeuVault, type RegrasDeEarnings } from '@/wallet/earningsClient';
import { LinhaDeValor } from './LinhaDeValor';
import { L, LOCALE } from '@/i18n/L';

/**
 * Vault — a única posição, e a política publicada antes do primeiro depósito.
 *
 * A carteira MOSTRA, não move. Aporte e resgate são operação do admin, com o
 * comprovante na mão (ver server/src/routes/vault.ts): cota não nasce de
 * pedido, nasce de entrada verificada.
 *
 * O backtest vai ROTULADO como backtest, com a queda do mesmo tamanho do
 * ganho, e ao lado do aviso de que o fundo ainda não tem resultado realizado.
 */
const sinal = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

export function BlocoVault({
  regra, fundo, meu, verSplit,
}: {
  regra: RegrasDeEarnings['vault'];
  fundo: FundoDoVault | null;
  meu: MeuVault | null;
  verSplit: () => void;
}) {
  const b = regra.backtest;
  const anos = (b.janelaAnosDecimos / 10).toLocaleString(LOCALE, { maximumFractionDigits: 1 });

  return (
    <div className="min-w-0 space-y-3">
      {/* ── estado do fundo ── */}
      {fundo ? (
        <div className="border-[3px] border-ouro-27 bg-asfalto-27">
          <LinhaDeValor rotulo={L('Sua posição', 'Your position')}
                 valor={`${emUnidades(meu?.posicao.valorAgora ?? 0n, fundo.decimais)} ${fundo.ativo}`} forte />
          <LinhaDeValor rotulo={L('Valor da cota', 'Share value')}
                 valor={fundo.valorDaCota == null ? '—' : `${emUnidades(fundo.valorDaCota, fundo.decimais, 4)} ${fundo.ativo}`} />
          <LinhaDeValor rotulo={L('Patrimônio do fundo', 'Fund AUM')}
                 valor={`${emUnidades(fundo.patrimonio, fundo.decimais)} ${fundo.ativo}`} />
        </div>
      ) : (
        <p className="font-impact text-[22px] uppercase leading-tight text-papel">{L('O fundo ainda não abriu', 'The fund isn’t open yet')}</p>
      )}

      {/* ── a política ── */}
      <div className="bg-concreto px-4 py-4">
        <div className="flex min-w-0 items-baseline justify-between gap-3">
          <span className="min-w-0 truncate font-impact text-[22px] uppercase leading-none text-papel">{regra.par}</span>
          <span className="shrink-0 font-prova text-[14px] text-mudo">{L('faixa', 'range')} {regra.faixa}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t-2 border-linha pt-3">
          <span className="font-prova text-[14px] font-bold uppercase tracking-normal text-mudo">
            {L('Aviso', 'Warning')} {regra.canario.nome}
          </span>
          <span className="font-prova text-[14px] text-papel">{L(`piso ${emPorcento(regra.canario.pisoAprBps)} ao ano`, `floor ${emPorcento(regra.canario.pisoAprBps)} per year`)}</span>
        </div>
        <p className="mt-2 text-[14px] leading-relaxed text-suave">
          {L('Abaixo do piso acende um aviso. Quem decide sair é uma pessoa.', 'Below the floor a warning lights up. A person decides whether to leave.')}
        </p>
      </div>

      {/* Aviso de risco em placa de papel: é pra ser lido, não pra enfeitar. */}
      <div className="bg-cal px-4 py-3.5 text-asfalto-27">
        <div className="font-prova text-[14px] font-bold uppercase tracking-normal">{L('Isto é uma posição em SOL', 'This is a SOL position')}</div>
        <p className="mt-1.5 text-[14px] font-medium leading-relaxed">
          {L('O valor sobe e desce com o preço do SOL. Você pode perder dinheiro. Passado não garante futuro.', 'Value rises and falls with the SOL price. You can lose money. The past guarantees nothing.')}
        </p>
      </div>

      {/* ── backtest: leitura do passado, rotulada ── */}
      <div className="bg-concreto px-4 py-4">
        <div className="font-prova text-[14px] font-bold uppercase tracking-normal text-mudo">
          {L('Simulação do passado', 'Past simulation')} · {anos} {L('anos', 'years')}
        </div>
        {/* Uma medida por linha. Em três colunas os números não cabiam em
            320px — e o que cortava era o ganho, ficando só a queda inteira. */}
        <div className="mt-2.5">
          <Medida valor={`${sinal(b.retornoAoAnoPct.de)}–${b.retornoAoAnoPct.ate}%`} rotulo={L('ao ano', 'per year')} tom="text-alta" />
          <Medida valor={`${sinal(b.piorQuedaPct)}%`} rotulo={L('pior queda', 'max drawdown')} tom="text-baixa" />
          <Medida
            valor={`${sinal(b.segurandoSol.retornoAoAnoPct)}% / ${sinal(b.segurandoSol.piorQuedaPct)}%`}
            rotulo={L('segurando SOL', 'holding SOL')}
            tom="text-suave"
          />
        </div>
        {regra.resultadoRealizado == null && (
          <p className="mt-3 border-t-2 border-linha pt-2.5 font-prova text-[14px] leading-relaxed text-mudo">
            {L('Resultado real: nenhum. O fundo ainda não operou.', 'Real result: none. The fund hasn’t operated yet.')}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={verSplit}
        className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 border-2 border-papel px-4 font-impact text-[18px] uppercase leading-none text-papel transition-colors hover:bg-papel hover:text-asfalto-27"
      >
        <span className="min-w-0 truncate">{L('Ver divisão', 'See split')}</span> <span aria-hidden>→</span>
      </button>
    </div>
  );
}

function Medida({ valor, rotulo, tom }: { valor: string; rotulo: string; tom: string }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3 border-t-2 border-linha py-2.5 first:border-t-0">
      <span className="shrink-0 font-prova text-[14px] text-mudo">{rotulo}</span>
      <span className={`whitespace-nowrap font-impact text-[20px] leading-none tabular-nums ${tom}`}>{valor}</span>
    </div>
  );
}
