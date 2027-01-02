/**
 * Card Creator: o que falta em cada carta numerada, e a venda. Quem recusa carta incompleta é o banco
 * (CARTA_INCOMPLETA); a conta do facilitador é conferida aqui.
 */
import { useState, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { adminMudarCartas, type LegendSplitEntry, type SituacaoDaCarta } from '../legendCreatorClient';

const botao = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-bold disabled:opacity-40';
const cheio = `${botao} bg-neon-yellow text-deep-black`, vazado = `${botao} border border-white/20 text-white`;
const n = (v: number | null) => (v ?? 0).toLocaleString('pt-BR');

export function CartasAVenda({ slug, cartas, split, mudancas, aoMudar }: {
  slug: string; cartas: SituacaoDaCarta[]; split: LegendSplitEntry[]; /** Há edição que ainda não foi salva. */ mudancas: boolean; aoMudar: (c: SituacaoDaCarta[]) => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [recado, setRecado] = useState<{ erro: boolean; texto: string } | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [fichas, setFichas] = useState('');
  const mudar = async (acao: Parameters<typeof adminMudarCartas>[1], corpo: Parameters<typeof adminMudarCartas>[2], dito: string) => {
    setOcupado(true); setRecado(null);
    try { aoMudar(await adminMudarCartas(slug, acao, corpo)); setRecado({ erro: false, texto: dito }); setConfirmar(false); }
    catch (e) { setRecado({ erro: true, texto: e instanceof Error ? e.message : String(e) }); } finally { setOcupado(false); }
  };
  const falta = (k: string) => cartas.some((c) => c.falta.includes(k));
  const vendidas = cartas.reduce((s, c) => s + (c.vendidas ?? 0), 0), aVenda = cartas.every((c) => c.a_venda);
  const facilitadores = split.filter((e) => e.kind === 'facilitator' && e.percent > 0), semConta = facilitadores.some((e) => !e.user_id);
  // O banco diz só 'conta', do jogador ou do facilitador: a divisão diz de quem.
  const semJogador = falta('conta') && (!semConta || !split.some((e) => e.kind === 'player' && e.user_id));
  const pronto = cartas.every((c) => c.falta.length === 0) && !semConta && !mudancas, comFicha = cartas.filter((c) => c.ficha).length;
  const linha = (ok: boolean, texto: string, extra?: ReactNode) => (
    <li className="border-t border-white/10 py-3 first:border-t-0">
      <div className="flex items-start gap-2 text-sm text-white">{ok ? <Check size={18} className="shrink-0 text-neon-yellow" aria-label="Feito" /> : <X size={18} className="shrink-0 text-red-300" aria-label="Falta" />}{texto}</div>
      {extra && <div className="mt-2 pl-7">{extra}</div>}
    </li>
  );
  return (
    <section className="rounded-lg border border-white/20 bg-deep-black/60 p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-white">{aVenda ? 'À venda' : 'O que falta para vender'}</h3>
      <ul className="mt-2">
        {linha(!semJogador, semJogador ? 'Conta do jogador: vincule o e-mail na divisão do pagamento e toque em Salvar vínculo' : 'Conta do jogador vinculada')}
        {facilitadores.length > 0 && linha(!semConta, semConta ? 'Conta do facilitador: vincule o e-mail na divisão do pagamento e toque em Salvar vínculo' : 'Conta do facilitador vinculada')}
        {linha(!falta('aprovacao'), falta('aprovacao') ? 'Aprovação do jogador, por escrito: arte, textos, números, quantidades e preços' : `Jogador aprovou em ${new Date(cartas[0]!.aprovada_em!).toLocaleDateString('pt-BR')}`,
          falta('aprovacao') ? <button type="button" className={vazado} disabled={ocupado || mudancas} onClick={() => void mudar('aprovacao', { aprovada: true }, 'Aprovação registrada.')}>Tenho a aprovação por escrito</button>
            : vendidas === 0 && <button type="button" className="min-h-11 text-sm text-white/60 underline" disabled={ocupado} onClick={() => void mudar('aprovacao', { aprovada: false }, 'Aprovação retirada. As cartas saíram da venda.')}>Retirar</button>)}
        {linha(!falta('retrato'), falta('retrato') ? 'Imagem do card: envie em cada fase e salve' : 'Imagem do card')}
        {linha(!falta('preco') && !falta('unidades') && !falta('divisao'), falta('unidades') ? 'Não há cartas livres' : falta('preco') || falta('divisao') ? 'Preço ou divisão do pagamento' : 'Preço, quantidade e divisão')}
        {linha(comFicha === cartas.length, comFicha === cartas.length ? 'Imagem e vídeo gravados para sempre no Arweave' : 'Arweave: não impede a venda, mas sem isso a carta não vai para a Solana', comFicha < cartas.length && (
          <details><summary className="min-h-11 cursor-pointer py-3 text-sm text-white/70">Colar o resultado do comando</summary>
            <textarea aria-label="Resultado do comando do Arweave" rows={5} value={fichas} onChange={(e) => setFichas(e.target.value)} placeholder='{ "legacy-…": "https://arweave.net/…" }' className="w-full rounded-md border border-white/20 bg-black/40 p-3 font-mono text-xs text-white" />
            <button type="button" className={vazado} disabled={ocupado || !fichas.trim()} onClick={() => {
              let f: Record<string, string>;
              try { f = JSON.parse(fichas.slice(fichas.indexOf('{'), fichas.lastIndexOf('}') + 1)) as Record<string, string>; } catch { setRecado({ erro: true, texto: 'Não entendi: cole o trecho inteiro, de { até }.' }); return; }
              void mudar('fichas', { fichas: f }, 'Fichas guardadas.');
            }}>Guardar</button>
          </details>
        ))}
      </ul>
      <ul className="my-3 text-sm text-white/80">{cartas.map((c) => <li key={c.id}>{c.nome}: {n(c.vendidas)} de {n(c.unidades)} vendidas · US$ {(c.centavos / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</li>)}</ul>
      {recado && <p role="status" className={`mb-3 text-sm ${recado.erro ? 'text-red-200' : 'text-neon-yellow'}`}>{recado.texto}</p>}
      {aVenda ? <button type="button" className={vazado} disabled={ocupado} onClick={() => void mudar('venda', { a_venda: false }, 'Fora da venda.')}>Tirar da venda</button>
        : !confirmar ? <button type="button" className={cheio} disabled={ocupado || !pronto} onClick={() => setConfirmar(true)}>{pronto ? 'Pôr à venda' : mudancas ? 'Salve as mudanças primeiro' : 'Falta completar a lista'}</button>
          : <div className="flex flex-wrap items-center gap-2"><span className="w-full text-sm text-white">As {cartas.length} cartas passam a ser vendidas por Pix agora. Depois da primeira venda, nada nelas muda.</span><button type="button" className={cheio} disabled={ocupado} onClick={() => void mudar('venda', { a_venda: true }, 'À venda.')}>Confirmar a venda</button><button type="button" className={vazado} onClick={() => setConfirmar(false)}>Voltar</button></div>}
    </section>
  );
}
