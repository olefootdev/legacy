/**
 * CRIAR CARTAS — o caminho único de qualquer jogador (docs/CARTAS-NA-SOLANA.md):
 * arquivo → prévia de frente e verso → criar → o que falta → pôr à venda.
 * A edição fechada, o slug, a divisão e o desenho vêm do arquivo; quem impede vender carta incompleta é o banco.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Check, Download, FileUp, ImageUp, Loader2, X } from 'lucide-react';
import { cartaNumerada, problemasDoArquivo, type ArquivoDoJogador } from '@/album/cartaNumerada';
import { fotoDoCard, nomeDaEdicao } from '@/album/cartao3d';
import { uploadImageToPinataViaServer } from '@/media/pinataUploadClient';
import {
  adminExportLegend, adminFindUserByEmail, adminGenerateAccessLink, adminImportLegend, adminJogadoresComCartas, adminMudarCartas, adminSaveLegendLinks,
  adminSituacaoDasCartas, isSplitValid, slugify, type LegendImportPayload, type LegendPhase, type LegendPhasePayload, type SituacaoDaCarta,
} from '../legendCreatorClient';

const QUEM: Record<string, string> = { player: 'Jogador', olefoot: 'Olefoot', community: 'Comunidade', facilitator: 'Facilitador' };
const dolar = (centavos = 0) => `US$ ${(centavos / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`;
const caixa = 'rounded-lg border border-white/10 bg-dark-gray/40 p-4';
const botao = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-bold disabled:opacity-40';
const cheio = `${botao} bg-neon-yellow text-deep-black`, vazado = `${botao} border border-white/20 text-white`;

function Passo({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return <section className={caixa}><h3 className="mb-3 font-display text-base font-black text-white"><span className="text-neon-yellow">{n}.</span> {titulo}</h3>{children}</section>;
}

/** Frente e verso, pintados pelo mesmo motor do Álbum e das mídias da Solana. */
function Previa({ arquivo, fase, travada, aoTrocar }: { arquivo: LegendImportPayload; fase: LegendPhasePayload; travada: boolean; aoTrocar: (campo: 'retrato' | 'pessoa' | 'cena', url: string) => void }) {
  const c = cartaNumerada(arquivo as ArquivoDoJogador, fase as ArquivoDoJogador['phases'][number]);
  const chave = JSON.stringify(c);
  const [fotos, setFotos] = useState<(string | null)[] | null>(null);
  const [erro, setErro] = useState('');
  const [subindo, setSubindo] = useState('');
  useEffect(() => {
    let vale = true; setFotos(null);
    const card = { n: 0, nivel: 1 as const, missao: false, carta: JSON.parse(chave) as typeof c };
    void Promise.all([fotoDoCard(card), fotoDoCard(card, 480, 680, true)]).then((f) => { if (vale) setFotos(f); });
    return () => { vale = false; };
  }, [chave]);
  const subir = async (campo: 'retrato' | 'pessoa' | 'cena', arq: File | undefined) => {
    if (!arq) return;
    setErro(''); setSubindo(campo);
    const r = await uploadImageToPinataViaServer(arq, { entityType: 'legacy-player', originalName: `${arquivo.slug ?? 'carta'}-${fase.phase}-${campo}` }).catch((e: unknown) => ({ ok: false as const, error: String(e) }));
    setSubindo('');
    if (r.ok) aoTrocar(campo, r.media.publicUrl); else setErro('error' in r ? r.error : 'Não enviou.');
  };
  return (
    <div className="min-w-0 border-t border-white/10 pt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <b className="text-sm text-white">{fase.entity.name} · {nomeDaEdicao(c.ed)}</b>
        <span className="text-sm text-white/70">{c.total.toLocaleString('pt-BR')} cartas · {dolar(fase.priceUnitCents)} · força {c.verso.forca}</span>
      </div>
      <div className="mt-2 grid max-w-md grid-cols-2 gap-2">
        {[0, 1].map((i) => (
          <div key={i} className="flex aspect-[12/17] items-center justify-center bg-black/40">
            {fotos?.[i] ? <img src={fotos[i]!} alt={i ? 'Verso da carta' : 'Frente da carta'} className="h-full w-full object-contain" /> : <span className="p-2 text-center text-xs text-white/60">{fotos ? 'A arte não abriu neste endereço.' : 'Pintando…'}</span>}
          </div>
        ))}
      </div>
      {!travada && (
        <div className="mt-2 flex flex-wrap gap-2">
          {([['retrato', 'Retrato do mercado'], ['pessoa', 'Recorte sem fundo'], ['cena', 'Cenário']] as const).map(([campo, nome]) => (
            <label key={campo} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-white/20 px-3 text-xs text-white/80">
              {subindo === campo ? <Loader2 size={14} className="animate-spin" /> : fase.carta?.[campo] ? <Check size={14} className="text-neon-yellow" /> : <ImageUp size={14} />}
              {nome}{fase.carta?.[campo] ? '' : ' (falta)'}
              <input type="file" accept="image/png,image/webp,image/jpeg" className="sr-only" disabled={!!subindo} onChange={(e) => { void subir(campo, e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          ))}
        </div>
      )}
      {erro && <p className="mt-1 text-xs text-red-300">{erro}</p>}
    </div>
  );
}

export function AdminCriarCartasPanel() {
  const [lista, setLista] = useState<Awaited<ReturnType<typeof adminJogadoresComCartas>>>([]);
  const [arq, setArq] = useState<LegendImportPayload | null>(null);
  const [slug, setSlug] = useState('');
  const [cartas, setCartas] = useState<SituacaoDaCarta[]>([]);
  const [fazendo, setFazendo] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [email, setEmail] = useState('');
  const [semConta, setSemConta] = useState(false);
  const [link, setLink] = useState('');
  const [fichas, setFichas] = useState('');
  const [confirmar, setConfirmar] = useState(false);

  const fazer = useCallback(async (nome: string, f: () => Promise<void>) => {
    setErro(''); setAviso(''); setFazendo(nome);
    try { await f(); } catch (e) { setErro(e instanceof Error ? e.message : String(e)); } finally { setFazendo(''); }
  }, []);
  const recarregar = useCallback(() => fazer('lista', async () => setLista(await adminJogadoresComCartas())), [fazer]);
  useEffect(() => { void recarregar(); }, [recarregar]);
  const limpar = () => { setCartas([]); setEmail(''); setSemConta(false); setLink(''); setFichas(''); setConfirmar(false); };

  const abrirArquivo = (f: File | undefined) => f && fazer('arquivo', async () => {
    const p = JSON.parse(await f.text()) as LegendImportPayload;
    if (!Array.isArray(p.phases) || !p.phases.length || !p.collectionId) throw new Error('Este não é um arquivo de jogador (legend.json).');
    const s = p.slug ?? slugify(p.shortName ?? p.playerName ?? '');
    if (!s) throw new Error('O arquivo não diz o nome do jogador.');
    limpar(); setArq({ ...p, slug: s, edicaoFechada: true }); setSlug(s);
    setCartas(await adminSituacaoDasCartas(s));
  });
  const abrirDoBanco = (s: string) => fazer('abrir', async () => {
    const [e, c] = await Promise.all([adminExportLegend(s), adminSituacaoDasCartas(s)]);
    limpar(); setArq({ ...e.payload, slug: s }); setSlug(s); setCartas(c);
  });
  const criar = () => arq && fazer('criar', async () => {
    await adminImportLegend(slug, arq);
    setCartas(await adminSituacaoDasCartas(slug)); setAviso('Cartas criadas. Nenhuma está à venda.'); setConfirmar(false);
    setLista(await adminJogadoresComCartas());
  });
  const vincular = (criarAcesso: boolean) => fazer('conta', async () => {
    const quem = criarAcesso ? await adminGenerateAccessLink(email.trim()).then((r) => { setLink(r.link); return { id: r.userId }; }) : await adminFindUserByEmail(email.trim());
    if (!quem.id) { setSemConta(true); return; }
    setSemConta(false);
    const split = (await adminExportLegend(slug)).payload.phases[0]?.paymentSplit ?? [];
    await adminSaveLegendLinks(slug, split.map((e) => (e.kind === 'player' ? { ...e, user_id: quem.id! } : e)), quem.id);
    setCartas(await adminSituacaoDasCartas(slug)); setAviso('Conta do jogador vinculada.');
  });
  const mudar = (nome: string, acao: Parameters<typeof adminMudarCartas>[1], corpo: Parameters<typeof adminMudarCartas>[2], dito: string) =>
    fazer(nome, async () => { setCartas(await adminMudarCartas(slug, acao, corpo)); setAviso(dito); setConfirmar(false); setLista(await adminJogadoresComCartas()); });
  const trocarArte = (phase: LegendPhase, campo: 'retrato' | 'pessoa' | 'cena', url: string) =>
    setArq((a) => a && { ...a, phases: a.phases.map((f) => (f.phase === phase ? { ...f, carta: { ...f.carta, [campo]: url } } : f)) });
  const baixar = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(arq, null, 2)], { type: 'application/json' }));
    a.download = `${slug}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const divisao = arq?.phases[0]?.paymentSplit ?? [];
  const problemas = arq ? [...problemasDoArquivo(arq as ArquivoDoJogador), ...(arq.phases.every((f) => isSplitValid(f.paymentSplit ?? [])) ? [] : ['A divisão do pagamento não soma 100%.'])] : [];
  const criadas = cartas.length > 0, vendidas = cartas.reduce((s, c) => s + (c.vendidas ?? 0), 0), aVenda = criadas && cartas.every((c) => c.a_venda);
  const falta = (k: string) => cartas.some((c) => c.falta.includes(k));
  const pronto = criadas && cartas.every((c) => c.falta.length === 0), comFicha = cartas.filter((c) => c.ficha).length;
  const ocupado = !!fazendo;
  const linha = (ok: boolean, texto: string, extra?: ReactNode) => (
    <li className="border-t border-white/10 py-3 first:border-t-0">
      <div className="flex items-start gap-2 text-sm text-white">{ok ? <Check size={18} className="shrink-0 text-neon-yellow" aria-label="Feito" /> : <X size={18} className="shrink-0 text-red-300" aria-label="Falta" />}{texto}</div>
      {extra && <div className="mt-2 pl-7">{extra}</div>}
    </li>
  );

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <header>
        <h2 className="font-display text-xl font-black text-white">Criar cartas</h2>
        <p className="text-sm text-white/70">Um arquivo por jogador. Cartas numeradas, com total que nunca cresce.</p>
      </header>

      <Passo n={1} titulo="O jogador">
        <div className="flex flex-wrap gap-2">
          <label className={`${cheio} cursor-pointer`}><FileUp size={18} />Abrir arquivo do jogador<input type="file" accept="application/json,.json" className="sr-only" disabled={ocupado} onChange={(e) => { void abrirArquivo(e.target.files?.[0]); e.target.value = ''; }} /></label>
          {lista.map((j) => <button key={j.slug} type="button" disabled={ocupado} onClick={() => void abrirDoBanco(j.slug)} className={vazado}>{j.nome}<span className="font-normal text-white/60">{j.a_venda ? 'à venda' : 'fora da venda'}</span></button>)}
        </div>
      </Passo>

      {(erro || aviso) && <p role="status" className={`rounded-lg border p-3 text-sm ${erro ? 'border-red-400/40 text-red-200' : 'border-neon-yellow/40 text-neon-yellow'}`}>{erro || aviso}</p>}

      {arq && (
        <Passo n={2} titulo={`Conferir: ${arq.shortName ?? arq.phases[0]?.carta?.nome ?? slug}`}>
          <p className="mb-3 text-sm text-white/70">{divisao.map((e) => `${QUEM[e.kind]} ${e.percent}%`).join(' · ')}</p>
          <div className="grid gap-4 md:grid-cols-2">{arq.phases.map((f) => <Previa key={f.phase} arquivo={arq} fase={f} travada={vendidas > 0} aoTrocar={(campo, url) => trocarArte(f.phase, campo, url)} />)}</div>
          {problemas.length > 0 && <ul className="mt-3 list-disc pl-5 text-sm text-red-200">{problemas.map((p) => <li key={p}>{p}</li>)}</ul>}
          <div className="mt-4 flex flex-wrap gap-2">
            {vendidas > 0 ? <p className="text-sm text-white/70">Já vendeu {vendidas}. Esta edição não muda mais.</p>
              : <button type="button" className={cheio} disabled={ocupado || problemas.length > 0} onClick={() => void criar()}>{fazendo === 'criar' && <Loader2 size={16} className="animate-spin" />}{criadas ? 'Salvar mudanças' : `Criar ${arq.phases.length === 1 ? 'a carta' : `as ${arq.phases.length} cartas`}`}</button>}
            <button type="button" className={vazado} onClick={baixar}><Download size={16} />Baixar arquivo</button>
          </div>
          {criadas && vendidas === 0 && <p className="mt-2 text-xs text-white/60">Salvar tira as cartas da venda e pede a aprovação do jogador de novo.</p>}
        </Passo>
      )}

      {criadas && (
        <Passo n={3} titulo="O que falta">
          <ul>
            {linha(!falta('conta'), falta('conta') ? 'Vincular a conta do jogador, que recebe a parte dele' : 'Conta do jogador vinculada', falta('conta') && (
              <div className="flex flex-wrap gap-2">
                <input type="email" aria-label="E-mail do jogador" placeholder="e-mail do jogador" value={email} onChange={(e) => { setEmail(e.target.value); setSemConta(false); }} className="min-h-11 min-w-0 flex-1 rounded-md border border-white/20 bg-black/40 px-3 text-sm text-white" />
                <button type="button" className={vazado} disabled={ocupado || !email.includes('@')} onClick={() => void vincular(false)}>Vincular</button>
                {semConta && <p className="w-full text-sm text-white/70">Ninguém com esse e-mail. <button type="button" className="min-h-11 font-bold text-neon-yellow underline" disabled={ocupado} onClick={() => void vincular(true)}>Criar a conta e vincular</button></p>}
                {divisao.some((e) => e.kind === 'facilitator') && <p className="w-full text-xs text-white/60">O facilitador se vincula em Legend Creator.</p>}
              </div>
            ))}
            {link && <li className="pb-3 pl-7 text-xs text-white/70">Link de entrada do jogador (mande só para ele):<input readOnly aria-label="Link de entrada do jogador" value={link} onFocus={(e) => e.currentTarget.select()} className="mt-1 min-h-11 w-full rounded-md border border-white/20 bg-black/40 px-3 text-white" /></li>}
            {linha(!falta('aprovacao'), falta('aprovacao') ? 'Aprovação do jogador, por escrito: arte, textos, números, quantidades e preços' : `Jogador aprovou em ${new Date(cartas[0]!.aprovada_em!).toLocaleDateString('pt-BR')}`,
              falta('aprovacao') ? <button type="button" className={vazado} disabled={ocupado} onClick={() => void mudar('aprovacao', 'aprovacao', { aprovada: true }, 'Aprovação registrada.')}>Tenho a aprovação por escrito</button>
                : vendidas === 0 && <button type="button" className="min-h-11 text-sm text-white/60 underline" disabled={ocupado} onClick={() => void mudar('aprovacao', 'aprovacao', { aprovada: false }, 'Aprovação retirada. As cartas saíram da venda.')}>Retirar</button>)}
            {linha(!falta('retrato'), falta('retrato') ? 'Retrato do mercado: envie no passo 2 e salve' : 'Retrato do mercado')}
            {linha(!falta('preco') && !falta('unidades') && !falta('divisao'), falta('unidades') ? 'Não há cartas livres' : falta('preco') || falta('divisao') ? 'Preço ou divisão do pagamento' : 'Preço, quantidade e divisão')}
            {linha(comFicha === cartas.length, comFicha === cartas.length ? 'Imagem e vídeo gravados para sempre no Arweave' : 'Arweave: não impede a venda, mas sem isso a carta não vai para a Solana', comFicha < cartas.length && (
              <details><summary className="min-h-11 cursor-pointer py-3 text-sm text-white/70">Colar o resultado do comando</summary>
                <textarea aria-label="Resultado do comando do Arweave" rows={5} value={fichas} onChange={(e) => setFichas(e.target.value)} placeholder='{ "legacy-…": "https://arweave.net/…" }' className="w-full rounded-md border border-white/20 bg-black/40 p-3 font-mono text-xs text-white" />
                <button type="button" className={vazado} disabled={ocupado || !fichas.trim()} onClick={() => {
                  let f: Record<string, string>;
                  try { f = JSON.parse(fichas.slice(fichas.indexOf('{'), fichas.lastIndexOf('}') + 1)) as Record<string, string>; } catch { setErro('Não entendi: cole o trecho inteiro, de { até }.'); return; }
                  void mudar('fichas', 'fichas', { fichas: f }, 'Fichas guardadas.');
                }}>Guardar</button>
              </details>
            ))}
          </ul>
        </Passo>
      )}

      {criadas && (
        <Passo n={4} titulo={aVenda ? 'À venda' : 'Pôr à venda'}>
          <ul className="mb-3 text-sm text-white/80">{cartas.map((c) => <li key={c.id}>{c.nome}: {(c.vendidas ?? 0).toLocaleString('pt-BR')} de {(c.unidades ?? 0).toLocaleString('pt-BR')} vendidas · {dolar(c.centavos)}</li>)}</ul>
          {aVenda ? <button type="button" className={vazado} disabled={ocupado} onClick={() => void mudar('venda', 'venda', { a_venda: false }, 'Fora da venda.')}>Tirar da venda</button>
            : !confirmar ? <button type="button" className={cheio} disabled={ocupado || !pronto} onClick={() => setConfirmar(true)}>{pronto ? 'Pôr à venda' : 'Falta completar o passo 3'}</button>
              : <div className="flex flex-wrap items-center gap-2"><span className="w-full text-sm text-white">As {cartas.length} cartas passam a ser vendidas por Pix agora. Depois da primeira venda, nada nelas muda.</span><button type="button" className={cheio} disabled={ocupado} onClick={() => void mudar('venda', 'venda', { a_venda: true }, 'À venda.')}>Confirmar a venda</button><button type="button" className={vazado} onClick={() => setConfirmar(false)}>Voltar</button></div>}
        </Passo>
      )}
    </div>
  );
}
