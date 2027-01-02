/**
 * Card Creator: o desenho da carta numerada de uma fase. Frente e verso saem do mesmo motor do Álbum e das
 * mídias da Solana; campo vazio usa o que já está nos dados do jogador (aparece em cinza).
 */
import { useEffect, useState } from 'react';
import { Check, ImageUp, Loader2 } from 'lucide-react';
import { EDICOES, ESTAMPAS, cartaNumerada, edicaoDaFase, type ArquivoDoJogador, type CartaDoArquivo, type FaseDoArquivo } from '@/album/cartaNumerada';
import { fotoDoCard } from '@/album/cartao3d';
import { uploadImageToPinataViaServer } from '@/media/pinataUploadClient';
import type { LegendImportPayload, LegendPhasePayload } from '../legendCreatorClient';

export const ATTR_PT: Record<string, string> = {
  passe: 'Passe', marcacao: 'Marcação', velocidade: 'Velocidade', drible: 'Drible', finalizacao: 'Finalização', fisico: 'Físico',
  tatico: 'Tático', mentalidade: 'Mentalidade', confianca: 'Confiança', fairPlay: 'Fair Play', cabeceio: 'Cabeceio', bolaParada: 'Bola parada', penalti: 'Pênalti',
};
const EDICAO_PT: Record<string, string> = { prata: 'Prata', rara: 'Rara', ouro: 'Ouro', celeste: 'Celeste' };
const ESTAMPA_PT: Record<string, string> = { diagonais: 'Diagonais', faixas: 'Faixas', listras: 'Listras', raio: 'Raio', sol: 'Sol' };
const entrada = 'min-h-11 w-full min-w-0 rounded border border-white/25 bg-deep-black px-2 text-sm text-white placeholder-white/40 focus:border-neon-yellow focus:outline-none';
const rotulo = 'text-xs font-semibold uppercase tracking-wider text-white/60';

export function CartaDaFase({ arquivo, fase, slug, travada, aoMudar }: {
  arquivo: LegendImportPayload; fase: LegendPhasePayload; slug: string; travada: boolean; aoMudar: (c: CartaDoArquivo) => void;
}) {
  const c = fase.carta ?? {};
  const f = fase as FaseDoArquivo;
  const pintada = cartaNumerada(arquivo as ArquivoDoJogador, f);
  // Sem os campos do bloco `carta`: é o que vale quando a pessoa deixa em branco.
  const padrao = cartaNumerada(arquivo as ArquivoDoJogador, { ...f, carta: { edicao: c.edicao } });
  const chave = JSON.stringify(pintada);
  const [fotos, setFotos] = useState<(string | null)[] | null>(null);
  const [subindo, setSubindo] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    let vale = true;
    // Espera parar de digitar: pintar a cada letra trava o campo.
    const t = setTimeout(() => {
      const card = { n: 0, nivel: 1 as const, missao: false, carta: JSON.parse(chave) as typeof pintada };
      void Promise.all([fotoDoCard(card), fotoDoCard(card, 480, 680, true)]).then((r) => { if (vale) setFotos(r); });
    }, 400);
    return () => { vale = false; clearTimeout(t); };
  }, [chave]);

  const mudar = (campo: keyof CartaDoArquivo, v: unknown) => {
    const novo: Record<string, unknown> = { ...c };
    if (v === '' || v === undefined) delete novo[campo]; else novo[campo] = v;
    aoMudar(novo as CartaDoArquivo);
  };
  const subir = async (campo: 'pessoa' | 'cena', arq: File | undefined) => {
    if (!arq) return;
    if (arq.size > 10 * 1024 * 1024) { setErro('Imagem maior que 10 MB.'); return; }
    setErro(''); setSubindo(campo);
    const id = `legacy-${slug}-${fase.phase}`, ext = arq.name.match(/\.[a-zA-Z0-9]+$/)?.[0].toLowerCase() ?? '.png';
    try {
      const r = await uploadImageToPinataViaServer(arq, { entityType: 'legacy_player_card', entityId: id, originalName: `${id}-${campo}${ext}`, mimeType: arq.type || undefined });
      if (r.ok) mudar(campo, r.media.publicUrl); else setErro((r as { error?: string }).error || 'A imagem não subiu.');
    } catch (e) { setErro(e instanceof Error ? e.message : String(e)); } finally { setSubindo(''); }
  };
  const texto = (campo: 'nome' | 'linha' | 'letra' | 'onde' | 'tipo' | 'feito', nome: string, vazio: string, max = 40) => (
    <label className="flex min-w-0 flex-col gap-1"><span className={rotulo}>{nome}</span>
      <input className={entrada} disabled={travada} maxLength={max} value={c[campo] ?? ''} placeholder={vazio} onChange={(e) => mudar(campo, e.target.value)} />
    </label>
  );
  const marca = pintada.verso.marca as string[];

  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className={rotulo}>A carta</legend>
      <div className="grid max-w-md grid-cols-2 gap-2">
        {[0, 1].map((i) => (
          <div key={i} className="flex aspect-[12/17] items-center justify-center bg-black/40">
            {fotos?.[i] ? <img src={fotos[i]!} alt={i ? 'Verso da carta' : 'Frente da carta'} className="h-full w-full object-contain" />
              : <span className="p-2 text-center text-xs text-white/60">{!fotos ? 'Pintando…' : 'A arte não abriu neste endereço.'}</span>}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {([['pessoa', 'Jogador sem fundo'], ['cena', 'Cenário']] as const).map(([campo, nome]) => (
          <label key={campo} className={`inline-flex min-h-11 items-center gap-2 rounded border border-white/20 px-3 text-sm text-white ${travada || !slug ? 'opacity-40' : 'cursor-pointer'}`}>
            {subindo === campo ? <Loader2 size={16} className="animate-spin" /> : c[campo] ? <Check size={16} className="text-neon-yellow" /> : <ImageUp size={16} />}
            {nome}{c[campo] ? '' : ' (falta)'}
            <input type="file" accept="image/png,image/webp,image/jpeg" className="sr-only" disabled={travada || !slug || !!subindo} onChange={(e) => { void subir(campo, e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        ))}
      </div>
      {erro && <p className="text-sm text-red-300">{erro}</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {texto('nome', 'Nome na frente', padrao.nome)}
        {texto('linha', 'Título da carta', padrao.linha)}
        {texto('letra', 'Selo (letra ou número)', padrao.letra, 2)}
        {texto('tipo', 'Estilo de jogo', padrao.verso.tipo)}
        {texto('onde', 'Clube e anos no verso', padrao.verso.onde, 80)}
        {texto('feito', 'O feito', padrao.verso.feito, 80)}
        <label className="flex min-w-0 flex-col gap-1"><span className={rotulo}>Edição</span>
          <select className={entrada} disabled={travada} value={edicaoDaFase(f)} onChange={(e) => mudar('edicao', e.target.value)}>{EDICOES.map((e) => <option key={e} value={e}>{EDICAO_PT[e]}</option>)}</select>
        </label>
        <label className="flex min-w-0 flex-col gap-1"><span className={rotulo}>Estampa do verso</span>
          <select className={entrada} disabled={travada} value={pintada.estampa} onChange={(e) => mudar('estampa', e.target.value)}>{ESTAMPAS.map((e) => <option key={e} value={e}>{ESTAMPA_PT[e]}</option>)}</select>
        </label>
      </div>
      <div>
        <span className={rotulo}>Os três atributos em destaque</span>
        <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <select key={i} aria-label={`Destaque ${i + 1}`} className={entrada} disabled={travada} value={marca[i]} onChange={(e) => {
              // Escolheu um que já está noutra vaga: os dois trocam de lugar.
              const m = [...marca], j = m.indexOf(e.target.value); if (j >= 0) m[j] = m[i]!; m[i] = e.target.value; mudar('marca', m);
            }}>{Object.keys(pintada.verso.attrs).map((k) => <option key={k} value={k}>{ATTR_PT[k] ?? k} {pintada.verso.attrs[k as keyof typeof pintada.verso.attrs]}</option>)}</select>
          ))}
        </div>
      </div>
      <p className="text-xs text-white/60">As habilidades do verso saem dos atributos, pela mesma regra da partida. A frase do verso é a tagline.</p>
    </fieldset>
  );
}
