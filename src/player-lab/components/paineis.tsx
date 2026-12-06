/** Painéis de propriedades do Player Lab. Todo controle aqui muda o DNA — e o DNA muda a geometria. */
import { ESTAMPAS, TECIDOS } from '@/partida3d/tecidoCatalogo';
import { useEffect, useState } from 'react';
import { CONTROLES_ROSTO, GRUPOS_ROSTO, energiaDoRosto, ENERGIA_MAX, rostoPlausivel } from '../face-engine/controles';
import { PRESETS_ROSTO, type CategoriaRosto } from '../face-engine/presets';
import { PRESETS_CORPO, PORTES_JOHN } from '../body-engine/corpo';
import { ALTURA_MAX, ALTURA_MIN, CORES_OLHOS, CORTES, ESTILOS_BARBA, PELES, PORTES, ehPadraoJohn, type MedidaCorpo, type PlayerDNA } from '../types/dna';
import { repositorio, type AnguloRef, type Referencia } from '../player-library/banco';
import { AREAS_QC, podeAprovar, type RelatorioQc } from '../quality-control/qc';
import { CORTES_DO_JOHN, LOTE_JOHN, type OpcoesDoLote } from '../player-factory/fabrica';
import { Botao, Campo, Chip, Cor, Deslizador, Grade, Opcao, Secao, cx } from './ui';

export type Mudar = (f: (d: PlayerDNA) => PlayerDNA) => void;

const CATEGORIAS: CategoriaRosto[] = ['Estrutura óssea', 'Estreitos', 'Largos', 'Alongados', 'Arredondados', 'Mandíbula forte', 'Mandíbula suave', 'Nariz largo', 'Nariz estreito', 'Idades'];

export function PainelRosto({ dna, mudar }: { dna: PlayerDNA; mudar: Mudar }) {
  const [cat, setCat] = useState<CategoriaRosto>('Estrutura óssea');
  const energia = energiaDoRosto(dna.face.morphs);
  const por = (id: string, v: number) => mudar((d) => ({ ...d, face: { ...d.face, morphs: rostoPlausivel({ ...d.face.morphs, [id]: v }) } }));
  return (
    <div>
      <Secao titulo="Base de rosto" acao={<button type="button" className="text-[11px] text-fio hover:text-papel" onClick={() => mudar((d) => ({ ...d, face: { preset: 'base', morphs: {} } }))}>zerar</button>}>
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">{CATEGORIAS.map((c) => <Chip key={c} ativo={c === cat} onClick={() => setCat(c)}>{c}</Chip>)}</div>
        <Grade colunas={2}>
          {PRESETS_ROSTO.filter((p) => p.categoria === cat).map((p) => (
            <Opcao key={p.id} ativo={dna.face.preset === p.id} sub={p.id} onClick={() => mudar((d) => ({ ...d, face: { preset: p.id, morphs: { ...p.morphs } } }))}>{p.nome}</Opcao>
          ))}
        </Grade>
        <div className="mt-3">
          <div className="flex justify-between text-[11px] text-mudo"><span>Plausibilidade</span><span className={energia > ENERGIA_MAX * 0.85 ? 'text-[#e8c66a]' : ''}>{Math.round((energia / ENERGIA_MAX) * 100)}% do limite</span></div>
          <div className="mt-1 h-1 rounded bg-linha"><div className={cx('h-1 rounded', energia > ENERGIA_MAX * 0.85 ? 'bg-[#e8c66a]' : 'bg-rua')} style={{ width: `${Math.min(100, (energia / ENERGIA_MAX) * 100)}%` }} /></div>
        </div>
      </Secao>
      {GRUPOS_ROSTO.map((g) => (
        <Secao key={g} titulo={g}>
          {Object.entries(CONTROLES_ROSTO).filter(([, c]) => c.grupo === g).map(([id, c]) => (
            <Deslizador key={id} rotulo={c.rotulo} esq={c.menos} dir={c.mais} valor={dna.face.morphs[id] ?? 0} onChange={(v) => por(id, v)} />
          ))}
        </Secao>
      ))}
    </div>
  );
}

const MEDIDAS: { id: MedidaCorpo; rotulo: string; esq: string; dir: string; grupo: string }[] = [
  { id: 'musculo', rotulo: 'Volume muscular', esq: 'seco', dir: 'forte', grupo: 'Geral' },
  { id: 'ombros', rotulo: 'Largura dos ombros', esq: 'estreitos', dir: 'largos', grupo: 'Tronco' },
  { id: 'torax', rotulo: 'Volume do tórax', esq: 'fino', dir: 'largo', grupo: 'Tronco' },
  { id: 'cintura', rotulo: 'Cintura', esq: 'fina', dir: 'larga', grupo: 'Tronco' },
  { id: 'quadril', rotulo: 'Quadril', esq: 'estreito', dir: 'largo', grupo: 'Tronco' },
  { id: 'bracosComprimento', rotulo: 'Comprimento dos braços', esq: 'curtos', dir: 'longos', grupo: 'Braços' },
  { id: 'bracosEspessura', rotulo: 'Espessura dos braços', esq: 'finos', dir: 'grossos', grupo: 'Braços' },
  { id: 'pernasComprimento', rotulo: 'Comprimento das pernas', esq: 'curtas', dir: 'longas', grupo: 'Pernas' },
  { id: 'coxas', rotulo: 'Coxas', esq: 'finas', dir: 'grossas', grupo: 'Pernas' },
  { id: 'panturrilhas', rotulo: 'Panturrilhas', esq: 'finas', dir: 'grossas', grupo: 'Pernas' },
];
const NOME_PORTE: Record<string, string> = { forte: 'Forte', medio: 'Médio', magro: 'Magro', goleiro: 'Goleiro', comprado: 'JOHN', comprado_gol: 'JOHN goleiro' };

export function PainelCorpo({ dna, mudar }: { dna: PlayerDNA; mudar: Mudar }) {
  const zero = { ombros: 0, torax: 0, cintura: 0, quadril: 0, bracosComprimento: 0, bracosEspessura: 0, pernasComprimento: 0, coxas: 0, panturrilhas: 0, musculo: 0 };
  return (
    <div>
      <Secao titulo="Tipo físico">
        <Grade colunas={2}>
          {/* padrão JOHN: os três portes dele (as medidas saem do corpo comprado) */}
          {ehPadraoJohn(dna.body.base) && PORTES_JOHN.map((p) => (
            <Opcao key={p.id} ativo={dna.body.preset === p.id} sub="corpo do JOHN" onClick={() => mudar((d) => ({ ...d, body: { ...d.body, ...zero, ...p.medidas, preset: p.id } }))}>{p.nome}</Opcao>
          ))}
          {!ehPadraoJohn(dna.body.base) && PRESETS_CORPO.map((p) => (
            <Opcao key={p.id} ativo={dna.body.preset === p.id} sub={`corpo ${NOME_PORTE[p.base]!.toLowerCase()}`} onClick={() => mudar((d) => ({ ...d, body: { ...d.body, ...zero, ...p.medidas, base: p.base, preset: p.id } }))}>{p.nome}</Opcao>
          ))}
        </Grade>
      </Secao>
      <Secao titulo="Corpo-base (malha)">
        <Grade colunas={4}>{PORTES.map((p) => <Opcao key={p} ativo={dna.body.base === p} onClick={() => mudar((d) => ({ ...d, body: { ...d.body, base: p } }))}>{NOME_PORTE[p]}</Opcao>)}</Grade>
        <p className="mt-2 text-[11px] leading-snug text-fio">A malha define a musculatura de partida e a manga (goleiro: manga longa e luvas). As medidas abaixo valem pra qualquer malha.</p>
      </Secao>
      <Secao titulo="Geral">
        <Deslizador rotulo="Altura" valor={dna.body.altura} min={ALTURA_MIN} max={ALTURA_MAX} passo={0.01} neutro={1.8} formato={(v) => `${v.toFixed(2)} m`} onChange={(v) => mudar((d) => ({ ...d, body: { ...d.body, altura: v } }))} />
        {MEDIDAS.filter((m) => m.grupo === 'Geral').map((m) => <Deslizador key={m.id} rotulo={m.rotulo} esq={m.esq} dir={m.dir} valor={dna.body[m.id]} onChange={(v) => mudar((d) => ({ ...d, body: { ...d.body, [m.id]: v } }))} />)}
      </Secao>
      {['Tronco', 'Braços', 'Pernas'].map((g) => (
        <Secao key={g} titulo={g}>
          {MEDIDAS.filter((m) => m.grupo === g).map((m) => <Deslizador key={m.id} rotulo={m.rotulo} esq={m.esq} dir={m.dir} valor={dna.body[m.id]} onChange={(v) => mudar((d) => ({ ...d, body: { ...d.body, [m.id]: v } }))} />)}
        </Secao>
      ))}
    </div>
  );
}

const NOME_CORTE: Record<string, [string, string]> = {
  culturalibre_hair_02: ['Curto texturizado', 'desfiado'],
  short01: ['Curto repartido', 'liso'], short02: ['Curto baixo', 'máquina'], short03: ['Curto com volume', 'ondulado'], short04: ['Curto social', 'liso'],
  afro01: ['Afro', 'crespo'], long01: ['Comprido', 'liso'], ponytail01: ['Preso atrás', 'rabo'], careca: ['Careca', 'sem cabelo'],
};
const CORES_CABELO = ['#0f0c0a', '#1a130e', '#2a1c12', '#3a2818', '#5a3e26', '#7a5a38', '#b8925a', '#d8c08a', '#8a8a86', '#c9c9c4'];
const NOME_OLHOS: Record<string, string> = { castanho: 'Castanho', castanho_claro: 'Castanho-claro', mel: 'Mel', verde: 'Verde', azul: 'Azul', cinza: 'Cinza' };
const NOME_BARBA: Record<string, string> = { sem: 'Sem barba', rala: 'Rala', cheia: 'Cheia', cavanhaque: 'Cavanhaque', bigode: 'Bigode' };

export function PainelCabelo({ dna, mudar }: { dna: PlayerDNA; mudar: Mudar }) {
  const a = dna.appearance;
  const ap = (p: Partial<PlayerDNA['appearance']>) => mudar((d) => ({ ...d, appearance: { ...d.appearance, ...p } }));
  return (
    <div>
      <Secao titulo="Corte">
        {/* padrão JOHN: só os cortes que o arquivo dele traz; "careca" ali é o raspado pintado na cabeça */}
        <Grade colunas={2}>{(ehPadraoJohn(dna.body.base) ? CORTES_DO_JOHN : CORTES).map((c) => {
          const [nome, sub] = ehPadraoJohn(dna.body.base) && c === 'careca' ? ['Raspado', 'o dele, pintado'] : NOME_CORTE[c]!;
          return <Opcao key={c} ativo={a.cabelo === c} sub={sub} onClick={() => ap({ cabelo: c })}>{nome}</Opcao>;
        })}</Grade>
      </Secao>
      <Secao titulo="Cor do cabelo e da barba">
        <div className="mb-2 flex flex-wrap gap-2">
          {CORES_CABELO.map((c) => <button key={c} type="button" aria-label={c} onClick={() => ap({ corCabelo: c })} className={cx('h-8 w-8 rounded-full border-2', a.corCabelo === c ? 'border-rua' : 'border-linha')} style={{ background: c }} />)}
        </div>
        <Cor rotulo="Outra cor" valor={a.corCabelo} onChange={(v) => v && ap({ corCabelo: v })} />
      </Secao>
      <Secao titulo="Olhos">
        <Grade colunas={3}>{CORES_OLHOS.map((c) => <Opcao key={c} ativo={(a.olhos ?? 'castanho') === c} onClick={() => ap({ olhos: c })}>{NOME_OLHOS[c]}</Opcao>)}</Grade>
      </Secao>
      {/* padrão JOHN: a sobrancelha é pintura da cabeça dele — fina, a dele ou grossa */}
      {ehPadraoJohn(dna.body.base) && (
        <Secao titulo="Sobrancelha">
          <Grade colunas={3}>{([['fina', 'Fina'], [undefined, 'A dele'], ['grossa', 'Grossa']] as const).map(([v, n]) => <Opcao key={n} ativo={a.sobrancelha === v} onClick={() => ap({ sobrancelha: v })}>{n}</Opcao>)}</Grade>
        </Secao>
      )}
      <Secao titulo="Barba">
        <Grade colunas={3}>{ESTILOS_BARBA.map((e) => <Opcao key={e} ativo={a.estiloBarba === e} onClick={() => ap({ estiloBarba: e, barba: e === 'sem' ? 0 : a.barba || 0.5 })}>{NOME_BARBA[e]}</Opcao>)}</Grade>
        {a.estiloBarba !== 'sem' && <div className="mt-3"><Deslizador rotulo="Densidade" valor={a.barba} min={0.1} max={1} neutro={0.5} formato={(v) => `${Math.round(v * 100)}%`} onChange={(v) => ap({ barba: v })} /></div>}
      </Secao>
    </div>
  );
}

const NOME_PELE: Record<string, string> = { young_caucasian_male: 'Clara A', young_caucasian_male2: 'Clara B', young_african_male: 'Negra', young_asian_male: 'Asiática', toigo_light_skin_male_bronze: 'Morena', mindfront_skin_male_african_middleage: 'Negra B' };
const TONS = ['#fff4ea', '#e9dcd2', '#e0bba1', '#d2a98c', '#c99a7c', '#b98a6c', '#a87a5e', '#cdbdb0'];

export function PainelPele({ dna, mudar }: { dna: PlayerDNA; mudar: Mudar }) {
  const a = dna.appearance;
  const ap = (p: Partial<PlayerDNA['appearance']>) => mudar((d) => ({ ...d, appearance: { ...d.appearance, ...p } }));
  return (
    <div>
      <Secao titulo="Textura de pele">
        <Grade colunas={2}>{PELES.map((p) => <Opcao key={p} ativo={a.pele === p} onClick={() => ap({ pele: p })}>{NOME_PELE[p]}</Opcao>)}</Grade>
      </Secao>
      <Secao titulo="Tom (multiplica a textura)" acao={a.tomPele ? <button type="button" className="text-[11px] text-fio hover:text-papel" onClick={() => ap({ tomPele: undefined })}>textura pura</button> : undefined}>
        <div className="mb-2 flex flex-wrap gap-2">
          {TONS.map((c) => <button key={c} type="button" aria-label={c} onClick={() => ap({ tomPele: c })} className={cx('h-8 w-8 rounded-full border-2', a.tomPele === c ? 'border-rua' : 'border-linha')} style={{ background: c }} />)}
        </div>
        <Cor rotulo="Outro tom" valor={a.tomPele} opcional onChange={(v) => ap({ tomPele: v })} />
        <p className="mt-2 text-[11px] leading-snug text-fio">Pardo, moreno e retinto saem da textura + tom. A pele tem textura de cor; relevo de poro e cor dos olhos por jogador ainda não existem.</p>
      </Secao>
    </div>
  );
}

const NOME_PADRAO: Record<string, string> = { liso: 'Liso', listras: 'Listras', faixa: 'Faixa', paineis: 'Painéis' };

export function PainelUniforme({ dna, mudar }: { dna: PlayerDNA; mudar: Mudar }) {
  const u = dna.uniform;
  const un = (p: Partial<PlayerDNA['uniform']>) => mudar((d) => ({ ...d, uniform: { ...d.uniform, ...p } }));
  return (
    <div>
      <Secao titulo="Camisa">
        <Grade colunas={4}>{(['liso', 'listras', 'faixa', 'paineis'] as const).map((p) => <Opcao key={p} ativo={u.padrao === p} onClick={() => un({ padrao: p })}>{NOME_PADRAO[p]}</Opcao>)}</Grade>
        <div className="mt-2">
          <Grade colunas={2}>
            <Opcao ativo={u.gola !== 'redonda'} sub="aberta" onClick={() => un({ gola: undefined })}>Gola V</Opcao>
            <Opcao ativo={u.gola === 'redonda'} sub="ribana" onClick={() => un({ gola: 'redonda' })}>Gola redonda</Opcao>
          </Grade>
          <div className="mt-2" />
          <Cor rotulo="Cor principal" valor={u.camisa} onChange={(v) => v && un({ camisa: v })} />
          <Cor rotulo="Segunda cor" valor={u.camisa2} opcional onChange={(v) => un({ camisa2: v })} />
          <Cor rotulo="Terceira cor (painéis)" valor={u.camisa3} opcional onChange={(v) => un({ camisa3: v })} />
          <Cor rotulo="Número, frisos e gola" valor={u.detalhe} opcional onChange={(v) => un({ detalhe: v })} />
          <Cor rotulo="Contorno do número" valor={u.contorno} opcional onChange={(v) => un({ contorno: v })} />
        </div>
      </Secao>
      <Secao titulo="Tecido">
        <Grade colunas={2}>
          <Opcao ativo={!u.tecido} sub="trama calculada" onClick={() => un({ tecido: undefined })}>Clássico</Opcao>
          {TECIDOS.map((t) => <Opcao key={t.id} ativo={u.tecido === t.id} sub={t.sub} onClick={() => un({ tecido: t.id })}>{t.nome}</Opcao>)}
        </Grade>
        <p className="mt-2 text-[11px] leading-snug text-fio">O tecido aparece de perto (câmera “Tecido”). Na distância de jogo (câmera “Jogo”) a camisa fica igual, sem custo. Com tecido, o calção vai de microfibra.</p>
      </Secao>
      <Secao titulo="Estampa">
        <Grade colunas={3}>
          <Opcao ativo={!u.estampa} onClick={() => un({ estampa: undefined })}>Sem estampa</Opcao>
          {ESTAMPAS.map((e) => <Opcao key={e.id} ativo={u.estampa === e.id} onClick={() => un({ estampa: e.id })}>{e.nome}</Opcao>)}
        </Grade>
        {u.estampa && (
          <div className="mt-2">
            <Cor rotulo="Cor da estampa (vazio = tom da camisa)" valor={u.corEstampa} opcional onChange={(v) => un({ corEstampa: v })} />
            <Deslizador rotulo="Força" valor={u.estampaForca ?? 1} min={0} max={1} neutro={1} onChange={(v) => un({ estampaForca: Math.round(v * 100) / 100 })} formato={(v) => `${Math.round(v * 100)}%`} />
            <div className="mt-2"><Grade colunas={2}>
              <Opcao ativo={u.estampaCalcao !== false} onClick={() => un({ estampaCalcao: undefined })}>Camisa e calção</Opcao>
              <Opcao ativo={u.estampaCalcao === false} onClick={() => un({ estampaCalcao: false })}>Só camisa</Opcao>
            </Grade></div>
          </div>
        )}
      </Secao>
      <Secao titulo="Identificação">
        <div className="grid grid-cols-2 gap-2">
          <Campo rotulo="Número" tipo="number" valor={String(u.numero)} onChange={(v) => un({ numero: Math.max(1, Math.min(99, parseInt(v, 10) || 1)) })} />
          <Campo rotulo="Sigla do escudo" valor={u.sigla ?? ''} max={4} onChange={(v) => un({ sigla: v.toUpperCase() || undefined })} />
        </div>
        <Campo rotulo="Nome nas costas" valor={u.nome} max={11} onChange={(v) => un({ nome: v.toUpperCase() })} />
        <Campo rotulo="Patrocinador (texto)" valor={u.patrocinador ?? ''} max={10} onChange={(v) => un({ patrocinador: v || undefined })} />
        <div className="mt-2"><Grade colunas={2}>
          <Opcao ativo={!u.capitao} onClick={() => un({ capitao: undefined })}>Sem braçadeira</Opcao>
          <Opcao ativo={!!u.capitao} sub="braço esquerdo" onClick={() => un({ capitao: true })}>Capitão</Opcao>
        </Grade></div>
      </Secao>
      <Secao titulo="Calção, meião e chuteira">
        <Cor rotulo="Calção" valor={u.calcao} onChange={(v) => v && un({ calcao: v })} />
        <Cor rotulo="Faixa do calção" valor={u.calcao2} opcional onChange={(v) => un({ calcao2: v })} />
        <Cor rotulo="Meião" valor={u.meiao} opcional onChange={(v) => un({ meiao: v })} />
        <Cor rotulo="Chuteira" valor={u.chuteira} opcional onChange={(v) => un({ chuteira: v })} />
        <Cor rotulo="Sola da chuteira" valor={u.chuteira2} opcional onChange={(v) => un({ chuteira2: v })} />
        {dna.body.base === 'goleiro' && <Cor rotulo="Luvas" valor={u.luva} opcional onChange={(v) => un({ luva: v })} />}
      </Secao>
    </div>
  );
}

const NOME_ANGULO: Record<AnguloRef, string> = { frente: 'Frente', perfil: 'Perfil', tres_quartos: 'Três quartos' };

export function PainelReferencias({ playerId, aoComparar }: { playerId: string; aoComparar: (url: string | null) => void }) {
  const [refs, setRefs] = useState<(Referencia & { url: string })[]>([]);
  const [angulo, setAngulo] = useState<AnguloRef>('frente');
  const [origem, setOrigem] = useState('');
  const [direito, setDireito] = useState(false);
  const recarregar = async () => {
    const r = await repositorio.referencias(playerId);
    setRefs((antes) => { antes.forEach((x) => URL.revokeObjectURL(x.url)); return r.map((x) => ({ ...x, url: URL.createObjectURL(x.dados) })); });
  };
  useEffect(() => { void recarregar(); return () => aoComparar(null); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [playerId]);
  const adicionar = async (arq: File | undefined) => {
    if (!arq) return;
    await repositorio.salvarReferencia({ id: `${playerId}_${Date.now()}`, playerId, angulo, em: new Date().toISOString(), dados: arq, origem: origem.trim(), direitoDeUso: direito, aprovada: false });
    setOrigem(''); setDireito(false);
    await recarregar();
  };
  return (
    <div>
      <Secao titulo="Adicionar referência">
        <div className="mb-2 flex gap-1.5">{(['frente', 'perfil', 'tres_quartos'] as const).map((a) => <Chip key={a} ativo={angulo === a} onClick={() => setAngulo(a)}>{NOME_ANGULO[a]}</Chip>)}</div>
        <Campo rotulo="Origem do arquivo (fotógrafo, agência, contrato)" valor={origem} onChange={setOrigem} max={160} />
        <label className="mb-3 flex items-start gap-2 text-[12px] leading-snug text-suave">
          <input type="checkbox" checked={direito} onChange={(e) => setDireito(e.target.checked)} className="mt-0.5 accent-[#F2E61E]" />
          Tenho autorização de imagem ou licença pra usar esta foto como referência.
        </label>
        <label className={cx('inline-flex h-9 cursor-pointer items-center rounded-md px-3 text-[13px] font-semibold', origem.trim() && direito ? 'bg-rua text-black' : 'pointer-events-none bg-concreto text-fio')}>
          Escolher foto
          <input type="file" accept="image/*" className="hidden" onChange={(e) => { void adicionar(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <p className="mt-2 text-[11px] leading-snug text-fio">A foto fica só neste aparelho e serve pra comparar com o modelo — não é projetada no rosto nem passa por reconhecimento facial. Sem origem e sem direito de uso ela não entra.</p>
      </Secao>
      <Secao titulo={`Referências (${refs.length})`}>
        {!refs.length && <p className="text-[12px] text-fio">Nenhuma foto. O ideal são três: frente, perfil e três quartos.</p>}
        <div className="grid grid-cols-2 gap-2">
          {refs.map((r) => (
            <div key={r.id} className="overflow-hidden rounded-md border border-linha bg-black/30">
              <button type="button" onClick={() => aoComparar(r.url)} className="block w-full"><img src={r.url} alt={`Referência ${NOME_ANGULO[r.angulo]}`} className="aspect-[3/4] w-full object-cover" /></button>
              <div className="p-2 text-[11px] text-suave">
                <div className="font-semibold text-papel">{NOME_ANGULO[r.angulo]} {r.aprovada && <span className="text-[#8fd694]">· aprovada</span>}</div>
                <div className="truncate text-fio" title={r.origem}>{r.origem}</div>
                <div className="mt-1.5 flex gap-2">
                  <button type="button" className="text-rua" onClick={async () => { await repositorio.salvarReferencia({ id: r.id, playerId: r.playerId, angulo: r.angulo, em: r.em, dados: r.dados, origem: r.origem, direitoDeUso: r.direitoDeUso, aprovada: !r.aprovada }); await recarregar(); }}>{r.aprovada ? 'desaprovar' : 'aprovar'}</button>
                  <button type="button" className="text-fio hover:text-[#ff8f7a]" onClick={async () => { await repositorio.removerReferencia(r.id); aoComparar(null); await recarregar(); }}>remover</button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {refs.length > 0 && <div className="mt-3"><Botao tom="fantasma" onClick={() => aoComparar(null)}>Fechar comparação</Botao></div>}
      </Secao>
    </div>
  );
}

const COR_ESTADO: Record<string, string> = { ok: 'bg-[#8fd694]', atencao: 'bg-[#e8c66a]', falha: 'bg-[#ff8f7a]', pendente: 'bg-fio' };
const NOME_ESTADO: Record<string, string> = { ok: 'ok', atencao: 'atenção', falha: 'falha', pendente: 'pendente' };

export function PainelQualidade({ dna, mudar, qc, aoAprovar, aoReprovar }: { dna: PlayerDNA; mudar: Mudar; qc: RelatorioQc | null; aoAprovar: () => void; aoReprovar: () => void }) {
  const ap = qc ? podeAprovar(qc) : { pode: false, motivos: ['aguardando a medição'] };
  return (
    <div>
      <Secao titulo="Indicadores">
        {!qc && <p className="text-[12px] text-fio">Medindo…</p>}
        {qc && AREAS_QC.map((a) => {
          const i = qc[a.id];
          return (
            <div key={a.id} className="mb-2.5 border-b border-linha pb-2.5 last:border-0">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[13px] text-papel"><span className={cx('h-2 w-2 rounded-full', COR_ESTADO[i.estado])} />{a.rotulo}</span>
                <span className="font-mono text-[11px] text-mudo">{NOME_ESTADO[i.estado]} · {i.nota}</span>
              </div>
              {i.detalhes.map((t, k) => <p key={k} className="ml-4 mt-0.5 text-[11px] leading-snug text-suave">{t}</p>)}
            </div>
          );
        })}
      </Secao>
      <Secao titulo="Decisão">
        <p className="mb-2 text-[12px] leading-snug text-suave">Os indicadores informam. Quem aprova é você.</p>
        {!ap.pode && <ul className="mb-2 list-disc pl-4 text-[11px] text-[#e8c66a]">{ap.motivos.map((m) => <li key={m}>{m}</li>)}</ul>}
        <div className="flex gap-2">
          <Botao tom="acao" disabled={!ap.pode || dna.status === 'approved'} onClick={aoAprovar}>Aprovar</Botao>
          <Botao tom="perigo" disabled={dna.status === 'rejected'} onClick={aoReprovar}>Reprovar</Botao>
        </div>
        {dna.qc.decisao && <p className="mt-2 text-[11px] text-fio">Última decisão: {dna.qc.decisao.status === 'approved' ? 'aprovado' : 'reprovado'} em {new Date(dna.qc.decisao.em).toLocaleString('pt-BR')}</p>}
      </Secao>
      <Secao titulo="No jogo">
        <Campo rotulo="Id do jogador no jogo (vínculo)" valor={dna.vinculo?.jogadorId ?? ''} max={120} placeholder="ex.: id da ficha do elenco" onChange={(v) => mudar((d) => ({ ...d, vinculo: v.trim() ? { jogadorId: v.trim() } : undefined }))} />
        <p className="-mt-1 text-[11px] leading-snug text-fio">Com vínculo e aprovado, a partida 3D usa este rosto, corpo, cabelo e pele no jogador (o uniforme continua sendo o do time).</p>
      </Secao>
      <Secao titulo="Anotações">
        <textarea value={dna.notas ?? ''} onChange={(e) => mudar((d) => ({ ...d, notas: e.target.value || undefined }))} rows={3} placeholder="O que revisar, o que falta…"
          className="w-full rounded-md border border-linha bg-black/40 p-3 text-[13px] text-papel outline-none placeholder:text-fio focus:border-rua" />
      </Secao>
    </div>
  );
}

export interface EstadoDaFabrica { rodando: boolean; feitos: number; total: number; fase: string; falhas: { indice: number; erro: string }[] }

export function PainelFabrica({ estado, aoGerar, aoCancelar, aoRefazerMiniaturas, aoExportarAprovados, aprovados, uniformeAtual }: {
  estado: EstadoDaFabrica; aoGerar: (o: OpcoesDoLote) => void; aoCancelar: () => void; aoRefazerMiniaturas: () => void; aoExportarAprovados: () => void; aprovados: number; uniformeAtual?: PlayerDNA['uniform'];
}) {
  const [o, setO] = useState<OpcoesDoLote>(LOTE_JOHN);   // a fábrica abre no padrão JOHN; os outros portes seguem nos pesos
  const peso = (k: string, grupo: 'peles' | 'portes', v: number) => setO((x) => ({ ...x, [grupo]: { ...x[grupo], [k]: v } }));
  return (
    <div>
      <Secao titulo="Lote">
        <Deslizador rotulo="Quantidade" valor={o.quantidade} min={1} max={200} passo={1} neutro={50} formato={(v) => `${v} atletas`} onChange={(v) => setO((x) => ({ ...x, quantidade: v }))} />
        <Deslizador rotulo="Variação" valor={o.variacao} min={0} max={1} neutro={0.6} esq="parecidos com o preset" dir="bem diferentes" formato={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setO((x) => ({ ...x, variacao: v }))} />
        <Campo rotulo="Semente (a mesma semente refaz o mesmo elenco)" tipo="number" valor={String(o.semente)} onChange={(v) => setO((x) => ({ ...x, semente: parseInt(v, 10) || 1 }))} />
      </Secao>
      <Secao titulo="Peles (peso no lote)">
        {PELES.map((p) => <Deslizador key={p} rotulo={NOME_PELE[p]!} valor={o.peles[p] ?? 0} min={0} max={6} passo={1} neutro={-1} formato={(v) => String(v)} onChange={(v) => peso(p, 'peles', v)} />)}
      </Secao>
      <Secao titulo="Portes (peso no lote)">
        {PORTES.map((p) => <Deslizador key={p} rotulo={NOME_PORTE[p]!} valor={o.portes[p] ?? 0} min={0} max={6} passo={1} neutro={-1} formato={(v) => String(v)} onChange={(v) => peso(p, 'portes', v)} />)}
      </Secao>
      <Secao titulo="Gerar">
        <p className="mb-2 text-[12px] leading-snug text-suave">Os atletas entram na biblioteca como “Em revisão”, com o uniforme {uniformeAtual ? 'do atleta aberto' : 'padrão'}. Nenhum rosto se repete, nem com quem já está na biblioteca.</p>
        {estado.rodando ? (
          <div>
            <div className="mb-1 flex justify-between text-[12px] text-suave"><span>{estado.fase}</span><span className="font-mono">{estado.feitos}/{estado.total}</span></div>
            <div className="mb-3 h-1.5 rounded bg-linha"><div className="h-1.5 rounded bg-rua transition-all" style={{ width: `${estado.total ? (estado.feitos / estado.total) * 100 : 0}%` }} /></div>
            <Botao tom="perigo" onClick={aoCancelar}>Cancelar</Botao>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Botao tom="acao" onClick={() => aoGerar({ ...o, uniforme: uniformeAtual ?? o.uniforme })}>Gerar {o.quantidade} atletas</Botao>
            <Botao onClick={aoRefazerMiniaturas}>Refazer miniaturas</Botao>
          </div>
        )}
        {estado.falhas.length > 0 && <div className="mt-3 rounded-md border border-[#6a2e25] p-2 text-[11px] text-[#ff8f7a]">{estado.falhas.length} falha(s): {estado.falhas.slice(0, 3).map((f) => `#${f.indice + 1} ${f.erro}`).join(' · ')}</div>}
      </Secao>
      <Secao titulo="Exportar em lote">
        <p className="mb-2 text-[12px] leading-snug text-suave">Um .zip com o GLB, o DNA e o relatório de validação de cada atleta aprovado ({aprovados}).</p>
        <Botao disabled={!aprovados || estado.rodando} onClick={aoExportarAprovados}>Exportar {aprovados} aprovado(s)</Botao>
      </Secao>
    </div>
  );
}
