/**
 * OLEFOOT PLAYER LAB — a fábrica de atletas 3D.
 * Biblioteca (esquerda) · estúdio 3D (centro) · propriedades (direita) · poses e câmeras (embaixo).
 * No celular: estúdio em cima, e embaixo alterna Biblioteca / Atleta.
 *
 * Fluxo de dados: todo controle muda o DNA (`mudar`); um efeito compara o DNA novo com o que
 * está aplicado no boneco e reaplica só a parte que mudou (rosto = morphs, corpo = esqueleto,
 * aparência/uniforme = materiais). Autosave em 2,5 s; "Salvar" grava versão no histórico.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Check, Copy, Download, History, Pause, Play, Plus, Save, Shuffle, StepForward, Trash2, Upload, X } from 'lucide-react';
import { Palco, type Camera, type NomeClipe } from './viewer/Palco';
import { aplicarDna, montarAtleta, temposDeCarga, vestir } from './character/atleta';
import { aplicarRosto } from './face-engine/aplicar';
import { aplicarCorpo } from './body-engine/corpo';
import { dnaDoArquivo, exportarGlb, validarGlb, type RelatorioDeArquivo } from './export-engine/exportar';
import { avaliar, podeAprovar, type RelatorioQc } from './quality-control/qc';
import { gerarLote, randomizar, type OpcoesDoLote } from './player-factory/fabrica';
import { repositorio, type VersaoSalva } from './player-library/banco';
import { carregarVinculos } from './player-dna/vinculos';
import { dnaPadrao, migrarDna, validarDna, PORTES, STATUS, type PlayerDNA, type Porte } from './types/dna';
import { baixar, montarZip, type ArquivoZip } from './utils/zip';
import { Botao, Chip, Selo, cx, rotuloDoStatus } from './components/ui';
import { PainelCabelo, PainelCorpo, PainelFabrica, PainelPele, PainelQualidade, PainelReferencias, PainelRosto, PainelUniforme, type EstadoDaFabrica, type Mudar } from './components/paineis';
import type { Emocao } from '@/partida3d/vida';

type Aba = 'rosto' | 'corpo' | 'cabelo' | 'pele' | 'uniforme' | 'refs' | 'qualidade' | 'fabrica';
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'rosto', rotulo: 'Rosto' }, { id: 'corpo', rotulo: 'Corpo' }, { id: 'cabelo', rotulo: 'Cabelo e barba' }, { id: 'pele', rotulo: 'Pele' },
  { id: 'uniforme', rotulo: 'Uniforme' }, { id: 'refs', rotulo: 'Referências' }, { id: 'qualidade', rotulo: 'Qualidade' }, { id: 'fabrica', rotulo: 'Fábrica' },
];
const CLIPES_LAB: { id: NomeClipe; rotulo: string }[] = [
  { id: 'repouso', rotulo: 'Pose T' }, { id: 'parado', rotulo: 'Parado' }, { id: 'frente', rotulo: 'Caminhada' }, { id: 'corrida', rotulo: 'Corrida' }, { id: 'passe', rotulo: 'Passe' },
  { id: 'chute', rotulo: 'Chute' }, { id: 'cabeceio', rotulo: 'Cabeceio' }, { id: 'comemora', rotulo: 'Comemoração' }, { id: 'lamenta', rotulo: 'Lamento' },
  { id: 'goleiroParado', rotulo: 'Goleiro' }, { id: 'defesaEsq', rotulo: 'Defesa' }, { id: 'pega', rotulo: 'Encaixe' },
];
const CAMERAS: { id: Camera; rotulo: string }[] = [
  { id: 'tres_quartos', rotulo: '¾' }, { id: 'frente', rotulo: 'Frente' }, { id: 'lado', rotulo: 'Lado' }, { id: 'costas', rotulo: 'Costas' }, { id: 'rosto', rotulo: 'Rosto' }, { id: 'pernas', rotulo: 'Pernas' },
  { id: 'tecido', rotulo: 'Tecido' }, { id: 'jogo', rotulo: 'Jogo' },
];
const EMOCOES: { id: Emocao | 'auto'; rotulo: string }[] = [
  { id: 'auto', rotulo: 'Auto' }, { id: 'neutro', rotulo: 'Neutro' }, { id: 'foco', rotulo: 'Foco' }, { id: 'esforco', rotulo: 'Esforço' }, { id: 'grito', rotulo: 'Grito' }, { id: 'alegre', rotulo: 'Alegre' }, { id: 'triste', rotulo: 'Triste' },
];
const CHAVE_SESSAO = 'olefoot.playerLab.ultimo';
const texto = (o: unknown) => new TextEncoder().encode(JSON.stringify(o, null, 2));
const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** As texturas do atleta já subiram? (o exportador embute a pele; a miniatura precisa dela.) */
async function esperarTexturas(obj: THREE.Object3D, limiteMs = 5000): Promise<boolean> {
  const t0 = performance.now();
  for (;;) {
    let faltam = 0;
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.visible) return;
      const mp = (m.material as THREE.MeshStandardMaterial | undefined)?.map;
      const img = mp?.image as { width?: number; complete?: boolean } | undefined;
      if (mp && (!img || img.complete === false || !img.width)) faltam++;
    });
    if (!faltam) return true;
    if (performance.now() - t0 > limiteMs) return false;
    await espera(60);
  }
}

export default function PlayerLab() {
  const host = useRef<HTMLDivElement>(null);
  const palco = useRef<Palco | null>(null);
  const montado = useRef<{ boneco: THREE.Object3D; id: string; porte: Porte | null; aplicado: PlayerDNA } | null>(null);
  const vez = useRef(0);
  const [lista, setLista] = useState<PlayerDNA[]>([]);
  const [dna, setDna] = useState<PlayerDNA | null>(null);
  const dnaRef = useRef(dna); dnaRef.current = dna;
  const [sujo, setSujo] = useState(false);
  const [aba, setAba] = useState<Aba>('rosto');
  const [visao, setVisao] = useState<'biblioteca' | 'atleta'>('atleta');
  const [qc, setQc] = useState<RelatorioQc | null>(null);
  const [aviso, setAviso] = useState<{ t: string; erro?: boolean } | null>(null);
  const [carregando, setCarregando] = useState<string | null>('Abrindo a biblioteca…');
  const [clipe, setClipe] = useState<NomeClipe>('parado');
  const [pausado, setPausado] = useState(false);
  const [emocao, setEmocao] = useState<Emocao | 'auto'>('auto');
  const [luz, setLuz] = useState(1);
  const [giroLuz, setGiroLuz] = useState(0);
  const [grade, setGrade] = useState(false);
  const [regua, setRegua] = useState(false);
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<string>('todos');
  const [filtroPorte, setFiltroPorte] = useState<string>('todos');
  const [historico, setHistorico] = useState<VersaoSalva[] | null>(null);
  const [menuExportar, setMenuExportar] = useState(false);
  const [relatorioImportado, setRelatorioImportado] = useState<RelatorioDeArquivo | null>(null);
  const [comparar, setComparar] = useState<string | null>(null);
  const [opacidadeRef, setOpacidadeRef] = useState(0.85);
  const [fabrica, setFabrica] = useState<EstadoDaFabrica>({ rodando: false, feitos: 0, total: 0, fase: '', falhas: [] });
  const abortar = useRef<AbortController | null>(null);

  const avisar = useCallback((t: string, erro = false) => { setAviso({ t, erro }); if (erro) console.error('[player-lab]', t); }, []);
  useEffect(() => { if (!aviso) return; const id = setTimeout(() => setAviso(null), aviso.erro ? 7000 : 2600); return () => clearTimeout(id); }, [aviso]);

  // ── estúdio ──
  useEffect(() => {
    const p = new Palco(host.current!);
    palco.current = p;
    if (import.meta.env.DEV) (window as unknown as { __playerLab?: unknown }).__playerLab = { palco: p, montado, repositorio, exportarGlb, validarGlb, montarAtleta, dnaDoArquivo };   // só no dev: testes sem baixar arquivo
    return () => { p.destruir(); palco.current = null; montado.current = null; };
  }, []);
  useEffect(() => { palco.current?.luz(luz, giroLuz); }, [luz, giroLuz]);
  useEffect(() => { palco.current?.referencias(grade, regua); }, [grade, regua]);
  useEffect(() => { if (palco.current) palco.current.emocao = emocao; }, [emocao]);

  // ── biblioteca + recuperação de sessão ──
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const todos = await repositorio.listar();
        if (!vivo) return;
        setLista(todos);
        let ultimo: string | null = null;
        try { ultimo = localStorage.getItem(CHAVE_SESSAO); } catch { /* sem armazenamento: abre o primeiro */ }
        // ?jogador=john — o JOHN de vitrine: camisa amarela e preta com OLEFOOT no peito (criado na 1ª visita, depois é da biblioteca).
        if (new URLSearchParams(window.location.search).get('jogador') === 'john') {
          let john = todos.find((d) => d.playerId === 'ole_john');
          if (!john || john.body.base !== 'comprado') {   // (o JOHN de vitrine é de linha)
            const base = dnaPadrao('ole_john', 1010);
            john = await repositorio.salvar(validarDna({
              ...base, name: 'JOHN', body: { ...base.body, base: 'comprado', altura: 1.79 },
              uniform: { ...base.uniform, camisa: '#f2e61e', camisa2: '#0d0d0c', padrao: 'listras', calcao: '#0d0d0c', calcao2: '#f2e61e', meiao: '#f2e61e', detalhe: '#0d0d0c', numero: 10, nome: 'JOHN', sigla: 'OLE', patrocinador: 'OLEFOOT', tecido: 'dryfit' },
            }).dna, 'criado');
            if (!vivo) return;
            setLista([john, ...todos.filter((d) => d.playerId !== 'ole_john')]);
          }
          setDna(john);
          return;
        }
        const abrir = todos.find((d) => d.playerId === ultimo) ?? todos[0];
        if (abrir) setDna(abrir);
        else {
          const novo = dnaPadrao('ole_0001', Date.now() & 0xffffff);
          setDna(await repositorio.salvar(novo, 'criado'));
          setLista([novo]);
        }
      } catch (e) {
        avisar(`A biblioteca não abriu (${e instanceof Error ? e.message : e}). Dá pra editar, mas nada será salvo neste navegador.`, true);
        setDna(dnaPadrao('ole_0001', 1));
      } finally { if (vivo) setCarregando(null); }
    })();
    return () => { vivo = false; };
  }, [avisar]);
  useEffect(() => { if (dna) { try { localStorage.setItem(CHAVE_SESSAO, dna.playerId); } catch { /* conveniência só */ } } }, [dna?.playerId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── DNA → cena (só a parte que mudou) ──
  useEffect(() => {
    const p = palco.current;
    if (!p || !dna) return;
    const m = montado.current;
    const precisaMontar = !m || m.id !== dna.playerId || (dna.origem !== 'importado' && m.porte !== dna.body.base) || (dna.origem === 'importado') !== (m.porte === null);
    if (precisaMontar) {
      const minha = ++vez.current;
      setCarregando(dna.origem === 'importado' ? 'Abrindo o arquivo importado…' : 'Montando o atleta…');
      setQc(null);
      (async () => {
        try {
          if (dna.origem === 'importado') {
            const arq = dna.arquivoImportado ? await repositorio.arquivo(dna.arquivoImportado) : undefined;
            if (!arq) throw new Error('o arquivo importado não está mais na biblioteca');
            const buf = await arq.dados.arrayBuffer();
            const g = await new GLTFLoader().parseAsync(buf, '');
            if (minha !== vez.current) return;
            setRelatorioImportado(await validarGlb(buf));
            montado.current = { boneco: g.scene, id: dna.playerId, porte: null, aplicado: dna };
            await p.mostrar(g.scene, null, 1.8);
          } else {
            const a = await montarAtleta(dna);
            if (minha !== vez.current) return;
            setRelatorioImportado(null);
            montado.current = { boneco: a.boneco, id: dna.playerId, porte: a.porte, aplicado: dna };
            await p.mostrar(a.boneco, a.porte, dna.body.altura);
            // o clipe que já está tocando quando o atleta abre conta como visto
            const tocando = p.clipe;
            if (tocando !== 'repouso' && minha === vez.current) setDna((d) => (d && d.playerId === dna.playerId && !d.qc.animTestadas.includes(tocando) ? { ...d, qc: { ...d.qc, animTestadas: [...d.qc.animTestadas, tocando] } } : d));
          }
        } catch (e) { avisar(`Não deu pra montar o atleta: ${e instanceof Error ? e.message : e}`, true); }
        finally { if (minha === vez.current) setCarregando(null); }
      })();
      return;
    }
    if (m.porte === null) { m.aplicado = dna; return; }
    const antes = m.aplicado;
    if (antes === dna) return;
    if (JSON.stringify(antes.face.morphs) !== JSON.stringify(dna.face.morphs)) aplicarRosto(m.boneco, dna.face.morphs);
    if (JSON.stringify(antes.body) !== JSON.stringify(dna.body)) aplicarCorpo(m.boneco, dna.body, 1);
    m.aplicado = dna;
    if (JSON.stringify(antes.appearance) !== JSON.stringify(dna.appearance) || JSON.stringify(antes.uniform) !== JSON.stringify(dna.uniform)) {
      // cor arrastada no seletor dispara dezenas de mudanças: veste uma vez, no fim
      const id = setTimeout(() => { if (montado.current === m && dnaRef.current) vestir(m.boneco, dnaRef.current); }, 90);
      return () => clearTimeout(id);
    }
  }, [dna, avisar]);

  // ── autosave controlado ──
  useEffect(() => {
    if (!sujo || !dna) return;
    const id = setTimeout(async () => {
      try {
        const salvo = await repositorio.salvar(dna, 'autosave');
        setLista((l) => l.map((x) => (x.playerId === salvo.playerId ? salvo : x)));
        if (dnaRef.current === dna) { setSujo(false); setDna((d) => (d === dna ? { ...d, versao: salvo.versao, atualizadoEm: salvo.atualizadoEm } : d)); }
      } catch (e) { avisar(`O autosave falhou: ${e instanceof Error ? e.message : e}`, true); }
    }, 2500);
    return () => clearTimeout(id);
  }, [dna, sujo, avisar]);
  useEffect(() => {
    const sair = (e: BeforeUnloadEvent) => { if (sujo) e.preventDefault(); };
    window.addEventListener('beforeunload', sair);
    return () => window.removeEventListener('beforeunload', sair);
  }, [sujo]);

  // ── qualidade (medida ao vivo) ──
  useEffect(() => {
    const id = setInterval(() => {
      const p = palco.current, m = montado.current, d = dnaRef.current;
      if (!p || !m || !d || m.porte === null || m.id !== d.playerId) return;
      const md = p.medidas();
      setQc(avaliar(m.boneco, d, { desenhos: md.desenhos, triangulosDesenhados: md.triangulosDesenhados, fps: md.fps, clipesProntos: p.clipesProntos() }));
    }, 1500);
    return () => clearInterval(id);
  }, []);

  const mudar: Mudar = useCallback((f) => {
    setDna((d) => {
      if (!d) return d;
      const n = f(d);
      if (n === d) return d;
      // mexeu em quem já tinha decisão: volta pra revisão (a aprovação vale pro que foi visto)
      const status = (d.status === 'approved' || d.status === 'exported' || d.status === 'rejected') && n.status === d.status
        && (n.face !== d.face || n.body !== d.body || n.appearance !== d.appearance) ? 'needs_review' : n.status;
      return { ...n, status };
    });
    setSujo(true);
  }, []);

  const salvar = useCallback(async (motivo = 'salvo', base?: PlayerDNA): Promise<PlayerDNA | null> => {
    const d = base ?? dnaRef.current;
    if (!d) return null;
    try {
      const m = montado.current, p = palco.current;
      const mini = p && m && m.id === d.playerId ? p.miniatura() : d.miniatura;
      const salvo = await repositorio.salvar({ ...d, miniatura: mini }, motivo);
      setLista((l) => (l.some((x) => x.playerId === salvo.playerId) ? l.map((x) => (x.playerId === salvo.playerId ? salvo : x)) : [...l, salvo]));
      if (dnaRef.current?.playerId === salvo.playerId) { setDna(salvo); if (m && m.id === salvo.playerId) m.aplicado = salvo; setSujo(false); }
      void carregarVinculos(true);
      return salvo;
    } catch (e) { avisar(`Não salvou: ${e instanceof Error ? e.message : e}`, true); return null; }
  }, [avisar]);

  const abrir = useCallback(async (d: PlayerDNA) => {
    if (sujo && dnaRef.current) await salvar('autosave');
    setDna(d); setSujo(false); setVisao('atleta'); setComparar(null);
  }, [sujo, salvar]);

  const novo = useCallback(async () => {
    const n = await repositorio.proximoNumero('ole_').catch(() => lista.length + 1);
    const d = dnaPadrao(`ole_${String(n).padStart(4, '0')}`, (Date.now() ^ (n * 2654435761)) >>> 0);
    const s = await salvar('criado', d);
    if (s) { await abrir(s); avisar(`${s.playerId} criado`); }
  }, [lista.length, salvar, abrir, avisar]);

  const duplicar = useCallback(async () => {
    const d = dnaRef.current;
    if (!d) return;
    const n = await repositorio.proximoNumero('ole_').catch(() => lista.length + 1);
    const copia = validarDna({ ...d, playerId: `ole_${String(n).padStart(4, '0')}`, name: `${d.name} (cópia)`, status: 'draft', vinculo: undefined, qc: { animTestadas: [] }, versao: 0, criadoEm: new Date().toISOString() }).dna;
    const s = await salvar('duplicado', copia);
    if (s) { await abrir(s); avisar(`Duplicado como ${s.playerId}`); }
  }, [lista.length, salvar, abrir, avisar]);

  const remover = useCallback(async () => {
    const d = dnaRef.current;
    if (!d || !window.confirm(`Apagar ${d.name} (${d.playerId}) da biblioteca deste aparelho? O histórico e as referências dele vão junto e não dá pra desfazer.`)) return;
    try {
      await repositorio.remover(d.playerId);
      const resto = lista.filter((x) => x.playerId !== d.playerId);
      setLista(resto); setSujo(false);
      if (resto[0]) setDna(resto[0]); else await novo();
      avisar(`${d.playerId} apagado`);
    } catch (e) { avisar(`Não apagou: ${e instanceof Error ? e.message : e}`, true); }
  }, [lista, novo, avisar]);

  const tocar = useCallback(async (c: NomeClipe) => {
    setClipe(c); setPausado(false);
    const p = palco.current;
    if (!p) return;
    p.pausar(false);
    const ok = await p.tocar(c);
    if (ok && c !== 'repouso' && montado.current?.porte) mudar((d) => (d.qc.animTestadas.includes(c) ? d : { ...d, qc: { ...d.qc, animTestadas: [...d.qc.animTestadas, c] } }));
  }, [mudar]);

  const decidir = useCallback(async (status: 'approved' | 'rejected') => {
    const d = dnaRef.current;
    if (!d) return;
    if (status === 'approved' && qc && !podeAprovar(qc).pode) { avisar('Ainda há pendências na aba Qualidade.', true); setAba('qualidade'); return; }
    const s = await salvar(status === 'approved' ? 'aprovado' : 'reprovado', { ...d, status, qc: { ...d.qc, decisao: { status, em: new Date().toISOString(), nota: d.notas } } });
    if (s) avisar(status === 'approved' ? `${s.playerId} aprovado` : `${s.playerId} reprovado`);
  }, [qc, salvar, avisar]);

  // ── exportação ──
  const exportarAtual = useCallback(async (formato: 'glb' | 'dna' | 'zip') => {
    setMenuExportar(false);
    const d = dnaRef.current, m = montado.current, p = palco.current;
    if (!d || !m || !p) return;
    if (formato === 'dna') { const { miniatura: _m, ...limpo } = d; baixar(`${d.playerId}.dna.json`, JSON.stringify(limpo, null, 2), 'application/json'); return; }
    if (m.porte === null) { avisar('Atleta importado: o arquivo original já é o GLB. Exporte o DNA ou edite um atleta do Lab.', true); return; }
    setCarregando('Exportando e reabrindo o arquivo…');
    try {
      await p.tocar('repouso'); setClipe('repouso');
      await esperarTexturas(m.boneco);
      const clipes = await p.clipesDoPorte(m.porte);
      const anim = ['parado', 'corrida', 'chute'].map((k) => clipes.get(k)).filter((c): c is THREE.AnimationClip => !!c);
      const ex = await exportarGlb(m.boneco, d, anim);
      const exportacao = { em: new Date().toISOString(), bytes: ex.relatorio.bytes, triangulos: ex.relatorio.triangulos, ossos: ex.relatorio.ossos, ok: ex.relatorio.ok, avisos: [...ex.relatorio.erros, ...ex.relatorio.avisos] };
      const salvo = await salvar('exportado', { ...d, status: ex.relatorio.ok && d.status === 'approved' ? 'exported' : d.status, qc: { ...d.qc, exportacao } });
      if (!ex.relatorio.ok) { avisar(`A exportação não passou na reimportação: ${ex.relatorio.erros[0]}`, true); return; }
      const { miniatura: _m, ...limpo } = salvo ?? d;
      if (formato === 'glb') baixar(`${d.playerId}.glb`, new Uint8Array(ex.glb), 'model/gltf-binary');
      else baixar(`${d.playerId}.zip`, montarZip([{ nome: `${d.playerId}.glb`, dados: new Uint8Array(ex.glb) }, { nome: `${d.playerId}.dna.json`, dados: texto(limpo) }, { nome: `${d.playerId}.relatorio.json`, dados: texto(ex.relatorio) }]), 'application/zip');
      avisar(`Exportado e reaberto com sucesso: ${(ex.glb.byteLength / 1e6).toFixed(2)} MB em ${ex.ms} ms${d.status !== 'approved' ? ' (sem aprovação: o status não mudou)' : ''}`);
      void tocar('parado');
    } catch (e) { avisar(`A exportação falhou: ${e instanceof Error ? e.message : e}`, true); }
    finally { setCarregando(null); }
  }, [salvar, avisar, tocar]);

  /** Passa uma fila de atletas pelo estúdio (miniatura e/ou exportação), sem travar e com cancelamento. */
  const processarFila = useCallback(async (fila: PlayerDNA[], fase: string, cadaUm: (d: PlayerDNA, boneco: THREE.Object3D, porte: Porte) => Promise<void>) => {
    const p = palco.current;
    if (!p || !fila.length) return;
    const c = new AbortController(); abortar.current = c;
    const voltar = dnaRef.current;
    const falhas: EstadoDaFabrica['falhas'] = [];
    setFabrica({ rodando: true, feitos: 0, total: fila.length, fase, falhas });
    vez.current++;
    await p.tocar('parado'); setClipe('parado');
    for (let i = 0; i < fila.length && !c.signal.aborted; i++) {
      const d = fila[i]!;
      try {
        if (d.origem === 'importado') continue;
        const a = await montarAtleta(d);
        await p.mostrar(a.boneco, a.porte, d.body.altura);
        montado.current = { boneco: a.boneco, id: d.playerId, porte: a.porte, aplicado: d };
        await esperarTexturas(a.boneco);
        await espera(50);
        await cadaUm(d, a.boneco, a.porte);
      } catch (e) { falhas.push({ indice: i, erro: `${d.playerId}: ${e instanceof Error ? e.message : e}` }); }
      setFabrica({ rodando: true, feitos: i + 1, total: fila.length, fase, falhas: [...falhas] });
    }
    setFabrica((f) => ({ ...f, rodando: false, fase: c.signal.aborted ? 'cancelado' : 'pronto' }));
    abortar.current = null;
    montado.current = null;
    setLista(await repositorio.listar());
    if (voltar) setDna((await repositorio.obter(voltar.playerId)) ?? voltar);
  }, []);

  const fazerMiniaturas = useCallback((fila: PlayerDNA[]) => processarFila(fila, 'Fotografando os atletas', async (d) => {
    await repositorio.salvar({ ...d, miniatura: palco.current!.miniatura() }, 'autosave');
  }), [processarFila]);

  const gerar = useCallback(async (o: OpcoesDoLote) => {
    if (sujo) await salvar('autosave');
    const c = new AbortController(); abortar.current = c;
    try {
      const primeiro = await repositorio.proximoNumero(o.prefixoId);
      setFabrica({ rodando: true, feitos: 0, total: o.quantidade, fase: 'Gerando identidades', falhas: [] });
      const r = await gerarLote({ ...o, primeiroNumero: primeiro }, (pr) => setFabrica({ rodando: true, feitos: pr.feitos, total: pr.total, fase: 'Gerando identidades', falhas: pr.falhas }), c.signal, lista);
      await repositorio.salvarVarios(r.jogadores, 'fábrica');
      setLista(await repositorio.listar());
      if (r.cancelado) { setFabrica((f) => ({ ...f, rodando: false, fase: 'cancelado' })); avisar(`Cancelado: ${r.jogadores.length} atletas ficaram na biblioteca.`); return; }
      avisar(`${r.jogadores.length} atletas gerados${r.falhas.length ? `, ${r.falhas.length} falharam` : ''}. Fotografando…`);
      await fazerMiniaturas(r.jogadores);
      setVisao('biblioteca');
    } catch (e) { setFabrica((f) => ({ ...f, rodando: false })); avisar(`A fábrica parou: ${e instanceof Error ? e.message : e}`, true); }
  }, [sujo, salvar, lista, fazerMiniaturas, avisar]);

  const exportarAprovados = useCallback(async () => {
    const fila = lista.filter((d) => (d.status === 'approved' || d.status === 'exported') && d.origem !== 'importado');
    const arquivos: ArquivoZip[] = [];
    const manifesto: { playerId: string; nome: string; bytes: number; triangulos: number; ok: boolean; avisos: string[] }[] = [];
    await processarFila(fila, 'Exportando os aprovados', async (d, boneco, porte) => {
      const p = palco.current!;
      await p.tocar('repouso');
      const clipes = await p.clipesDoPorte(porte);
      const anim = ['parado', 'corrida', 'chute'].map((k) => clipes.get(k)).filter((c): c is THREE.AnimationClip => !!c);
      const ex = await exportarGlb(boneco, d, anim);
      const exportacao = { em: new Date().toISOString(), bytes: ex.relatorio.bytes, triangulos: ex.relatorio.triangulos, ossos: ex.relatorio.ossos, ok: ex.relatorio.ok, avisos: [...ex.relatorio.erros, ...ex.relatorio.avisos] };
      const salvo = await repositorio.salvar({ ...d, status: ex.relatorio.ok ? 'exported' : d.status, qc: { ...d.qc, exportacao } }, 'exportado');
      if (!ex.relatorio.ok) throw new Error(ex.relatorio.erros[0] ?? 'não passou na reimportação');
      const { miniatura: _m, ...limpo } = salvo;
      arquivos.push({ nome: `${d.playerId}/${d.playerId}.glb`, dados: new Uint8Array(ex.glb) }, { nome: `${d.playerId}/${d.playerId}.dna.json`, dados: texto(limpo) }, { nome: `${d.playerId}/${d.playerId}.relatorio.json`, dados: texto(ex.relatorio) });
      manifesto.push({ playerId: d.playerId, nome: d.name, bytes: ex.glb.byteLength, triangulos: ex.relatorio.triangulos, ok: true, avisos: ex.relatorio.avisos });
      await p.tocar('parado');
    });
    if (!arquivos.length) { avisar('Nenhum atleta foi exportado.', true); return; }
    arquivos.unshift({ nome: 'manifesto.json', dados: texto({ perfil: 'olefoot-atleta-v1', geradoEm: new Date().toISOString(), atletas: manifesto }) });
    baixar(`olefoot-atletas-${new Date().toISOString().slice(0, 10)}.zip`, montarZip(arquivos), 'application/zip');
    avisar(`${manifesto.length} atletas exportados num .zip`);
    void carregarVinculos(true);
  }, [lista, processarFila, avisar]);

  // ── importação ──
  const importar = useCallback(async (arq: File | undefined) => {
    if (!arq) return;
    setCarregando('Lendo o arquivo…');
    try {
      const buf = await arq.arrayBuffer();
      const rel = await validarGlb(buf);
      if (!rel.malhas) throw new Error(rel.erros[0] ?? 'o arquivo não tem malha');
      const g = await new GLTFLoader().parseAsync(buf, '');
      const n = await repositorio.proximoNumero('ole_');
      const id = `ole_${String(n).padStart(4, '0')}`;
      const embutido = dnaDoArquivo(g.scene);
      if (embutido) {
        // GLB exportado pelo Lab: volta como atleta EDITÁVEL (o DNA veio dentro do arquivo)
        const r = migrarDna({ ...(embutido as object), playerId: id, status: 'needs_review', vinculo: undefined, versao: 0, qc: { animTestadas: [] } });
        const s = await salvar('importado (com DNA)', { ...r.dna, name: `${r.dna.name} (reimportado)` });
        if (s) { await abrir(s); avisar(`Reimportado como ${id}: o DNA estava no arquivo, o atleta voltou editável.`); }
        return;
      }
      const arquivoId = `arq_${id}_${Date.now()}`;
      await repositorio.guardarArquivo({ id: arquivoId, playerId: id, nome: arq.name, tipo: 'importado', bytes: buf.byteLength, em: new Date().toISOString(), dados: new Blob([buf], { type: 'model/gltf-binary' }) });
      const d = validarDna({ ...dnaPadrao(id, 1), name: arq.name.replace(/\.(glb|gltf)$/i, ''), origem: 'importado', arquivoImportado: arquivoId, status: rel.ok ? 'needs_review' : 'draft' }).dna;
      const s = await salvar('importado', d);
      if (s) { await abrir(s); setAba('qualidade'); avisar(rel.ok ? `${arq.name} importado: compatível com o motor.` : `${arq.name} importado com ${rel.erros.length} problema(s) — veja a aba Qualidade.`, !rel.ok); }
    } catch (e) { avisar(`Não importou: ${e instanceof Error ? e.message : e}`, true); }
    finally { setCarregando(null); }
  }, [salvar, abrir, avisar]);

  const filtrada = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return lista.filter((d) => (filtroStatus === 'todos' || d.status === filtroStatus) && (filtroPorte === 'todos' || (filtroPorte === 'importado' ? d.origem === 'importado' : d.origem !== 'importado' && d.body.base === filtroPorte))
      && (!b || d.name.toLowerCase().includes(b) || d.playerId.toLowerCase().includes(b) || d.uniform.nome.toLowerCase().includes(b)));
  }, [lista, busca, filtroStatus, filtroPorte]);
  const contagem = useMemo(() => Object.fromEntries(STATUS.map((s) => [s, lista.filter((d) => d.status === s).length])), [lista]);
  const aprovados = (contagem.approved ?? 0) + (contagem.exported ?? 0);
  const importado = dna?.origem === 'importado';

  return (
    <div className="pl-raiz fixed inset-0 z-50 flex flex-col bg-asfalto-27 font-sans text-papel">
      <style>{`.pl-range{accent-color:#F2E61E}.pl-raiz *{scrollbar-width:thin;scrollbar-color:#2E2C28 transparent}.pl-raiz .overflow-x-auto{scrollbar-width:none}.pl-raiz ::-webkit-scrollbar{width:6px;height:0}.pl-raiz ::-webkit-scrollbar-thumb{background:#2E2C28;border-radius:4px}`}</style>

      {/* barra superior */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-linha px-3">
        <div className="mr-1 shrink-0 leading-none">
          <div className="font-display text-[17px] uppercase tracking-wide text-papel">Player Lab</div>
        </div>
        <div className="pl-rolagem flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          <Botao onClick={() => void novo()} title="Novo atleta"><Plus size={15} /> Novo</Botao>
          <Botao tom={sujo ? 'acao' : 'neutro'} onClick={() => void salvar().then((s) => s && avisar(`Salvo (versão ${s.versao})`))} title="Salvar versão"><Save size={15} /> Salvar</Botao>
          <Botao onClick={() => void duplicar()} disabled={!dna}><Copy size={15} /> Duplicar</Botao>
          <Botao onClick={() => dna && !importado && mudar((d) => randomizar(d, (Math.random() * 2 ** 32) >>> 0))} disabled={!dna || importado} title="Novo rosto, corpo, cabelo e pele coerentes"><Shuffle size={15} /> Randomizar</Botao>
          <Botao onClick={() => void decidir('approved')} disabled={!dna || dna.status === 'approved'}><Check size={15} /> Aprovar</Botao>
          <div className="relative shrink-0">
            <Botao onClick={() => setMenuExportar((v) => !v)} disabled={!dna}><Download size={15} /> Exportar</Botao>
          </div>
          <Botao onClick={async () => dna && setHistorico(await repositorio.historico(dna.playerId))} disabled={!dna}><History size={15} /> Histórico</Botao>
          <Botao tom="fantasma" onClick={() => void remover()} disabled={!dna} title="Apagar da biblioteca"><Trash2 size={15} /></Botao>
        </div>
      </header>
      {menuExportar && dna && (
        <div className="absolute right-3 top-12 z-30 w-64 rounded-md border border-linha bg-concreto p-1.5 shadow-xl">
          {([['glb', 'GLB', 'modelo com esqueleto, morphs e 3 clipes'], ['zip', 'Pacote (.zip)', 'GLB + DNA + relatório de validação'], ['dna', 'DNA (JSON)', 'a identidade — é o que o jogo consome']] as const).map(([f, t, s]) => (
            <button key={f} type="button" onClick={() => void exportarAtual(f)} className="block w-full rounded px-3 py-2 text-left hover:bg-linha">
              <span className="block text-[13px] font-semibold text-papel">{t}</span><span className="block text-[11px] text-mudo">{s}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[272px_minmax(0,1fr)_360px]">
        {/* biblioteca */}
        <aside className={cx('pl-rolagem order-3 min-h-0 overflow-y-auto border-linha lg:order-1 lg:block lg:border-r', visao === 'biblioteca' ? 'flex-1' : 'hidden')}>
          <div className="z-10 space-y-2 border-b border-linha bg-asfalto-27 p-3 lg:sticky lg:top-0">
            <div className="flex gap-2">
              <Botao tom="acao" onClick={() => void novo()} className="flex-1"><Plus size={15} /> Criar atleta</Botao>
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-concreto px-3 text-[13px] font-semibold text-papel hover:bg-linha" title="Importar GLB / glTF binário">
                <Upload size={15} /> GLB
                <input type="file" accept=".glb,model/gltf-binary" className="hidden" onChange={(e) => { void importar(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            </div>
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou id" aria-label="Buscar atleta"
              className="h-9 w-full rounded-md border border-linha bg-black/40 px-3 text-[13px] text-papel outline-none placeholder:text-fio focus:border-rua" />
            <div className="pl-rolagem flex gap-1.5 overflow-x-auto">
              <Chip ativo={filtroStatus === 'todos'} onClick={() => setFiltroStatus('todos')}>Todos {lista.length}</Chip>
              {STATUS.filter((s) => contagem[s]).map((s) => <Chip key={s} ativo={filtroStatus === s} onClick={() => setFiltroStatus(s)}>{rotuloDoStatus(s)} {contagem[s]}</Chip>)}
            </div>
            <div className="pl-rolagem flex gap-1.5 overflow-x-auto">
              {['todos', ...PORTES, 'importado'].map((p) => <Chip key={p} ativo={filtroPorte === p} onClick={() => setFiltroPorte(p)}>{p === 'todos' ? 'Todo porte' : p === 'medio' ? 'médio' : p}</Chip>)}
            </div>
          </div>
          <ul className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-5 lg:grid-cols-2">
            {filtrada.map((d) => (
              <li key={d.playerId}>
                <button type="button" onClick={() => void abrir(d)} className={cx('block w-full overflow-hidden rounded-md border text-left transition-colors', dna?.playerId === d.playerId ? 'border-rua' : 'border-linha hover:border-fio')}>
                  <div className="aspect-[3/4] bg-concreto">
                    {d.miniatura ? <img src={d.miniatura} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-[10px] text-fio">{d.origem === 'importado' ? 'GLB' : 'sem foto'}</div>}
                  </div>
                  <div className="p-1.5">
                    <div className="truncate text-[12px] font-semibold text-papel">{d.name}</div>
                    <div className="mb-1 font-mono text-[10px] text-fio">{d.playerId}</div>
                    <Selo status={d.status} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {!filtrada.length && <p className="px-3 pb-6 text-[12px] text-fio">Nenhum atleta com esse filtro.</p>}
        </aside>

        {/* estúdio */}
        <main className="order-1 flex min-h-0 shrink-0 flex-col lg:order-2 lg:shrink">
          <div className="relative h-[42svh] min-h-[250px] lg:h-auto lg:flex-1">
            <div ref={host} className="absolute inset-0" />
            {dna && (
              <div className="pointer-events-none absolute left-3 top-3 max-w-[60%]">
                <input value={dna.name} onChange={(e) => mudar((d) => ({ ...d, name: e.target.value.slice(0, 60) }))} aria-label="Nome do atleta"
                  className="pointer-events-auto w-full bg-transparent font-display text-[22px] uppercase leading-none tracking-wide text-papel outline-none focus:text-rua" />
                <div className="mt-1 flex items-center gap-2"><span className="font-mono text-[11px] text-mudo">{dna.playerId} · v{dna.versao}{sujo ? ' · editando' : ''}</span><Selo status={dna.status} /></div>
              </div>
            )}
            <div className="absolute right-2 top-2 flex flex-col gap-1">
              {CAMERAS.map((c) => <button key={c.id} type="button" onClick={() => palco.current?.mirar(c.id)} className="h-7 rounded bg-black/55 px-2 text-[11px] font-medium text-suave backdrop-blur hover:text-papel">{c.rotulo}</button>)}
            </div>
            {comparar && (
              <div className="absolute bottom-2 left-2 w-[34%] max-w-[240px] overflow-hidden rounded-md border border-linha bg-black/70">
                <img src={comparar} alt="Foto de referência" className="w-full" style={{ opacity: opacidadeRef }} />
                <div className="flex items-center gap-2 p-1.5">
                  <input type="range" min={0.2} max={1} step={0.05} value={opacidadeRef} onChange={(e) => setOpacidadeRef(Number(e.target.value))} className="pl-range h-4 flex-1" aria-label="Opacidade da referência" />
                  <button type="button" onClick={() => setComparar(null)} aria-label="Fechar referência" className="text-fio hover:text-papel"><X size={14} /></button>
                </div>
              </div>
            )}
            {carregando && <div className="absolute inset-x-0 bottom-3 flex justify-center"><span className="rounded-full bg-black/75 px-3 py-1.5 text-[12px] text-suave">{carregando}</span></div>}
            {fabrica.rodando && <div className="absolute inset-x-0 top-14 flex justify-center"><span className="rounded-full bg-rua px-3 py-1.5 text-[12px] font-semibold text-black">{fabrica.fase} · {fabrica.feitos}/{fabrica.total}</span></div>}
          </div>
          {/* barra inferior: poses, animações, expressões, luz */}
          <div className="shrink-0 space-y-1.5 border-y border-linha px-3 py-2">
            <div className="pl-rolagem flex items-center gap-1.5 overflow-x-auto">
              <button type="button" onClick={() => { const v = !pausado; setPausado(v); palco.current?.pausar(v); }} aria-label={pausado ? 'Continuar' : 'Pausar'} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-concreto text-papel">{pausado ? <Play size={14} /> : <Pause size={14} />}</button>
              <button type="button" onClick={() => { setPausado(true); palco.current?.pausar(true); palco.current?.avancar(1 / 30); }} aria-label="Avançar um quadro" title="Avançar um quadro" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-concreto text-papel"><StepForward size={14} /></button>
              {CLIPES_LAB.map((c) => <Chip key={c.id} ativo={clipe === c.id} onClick={() => void tocar(c.id)}>{c.rotulo}{dna?.qc.animTestadas.includes(c.id) ? ' ✓' : ''}</Chip>)}
            </div>
            <div className="pl-rolagem flex items-center gap-1.5 overflow-x-auto">
              {EMOCOES.map((e) => <Chip key={e.id} ativo={emocao === e.id} onClick={() => setEmocao(e.id)}>{e.rotulo}</Chip>)}
              <span className="mx-1 h-5 w-px shrink-0 bg-linha" />
              <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-mudo">Luz<input type="range" min={0.3} max={2} step={0.05} value={luz} onChange={(e) => setLuz(Number(e.target.value))} className="pl-range h-4 w-20" /></label>
              <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-mudo">Giro<input type="range" min={-3.14} max={3.14} step={0.05} value={giroLuz} onChange={(e) => setGiroLuz(Number(e.target.value))} className="pl-range h-4 w-20" /></label>
              <Chip ativo={grade} onClick={() => setGrade((v) => !v)}>Grade</Chip>
              <Chip ativo={regua} onClick={() => setRegua((v) => !v)}>Régua</Chip>
            </div>
          </div>
          <nav className="flex shrink-0 border-b border-linha lg:hidden" aria-label="Painel">
            {(['biblioteca', 'atleta'] as const).map((v) => (
              <button key={v} type="button" onClick={() => setVisao(v)} className={cx('h-10 flex-1 text-[13px] font-semibold', visao === v ? 'border-b-2 border-rua text-papel' : 'text-mudo')}>{v === 'biblioteca' ? `Biblioteca (${lista.length})` : 'Atleta'}</button>
            ))}
          </nav>
        </main>

        {/* propriedades */}
        <aside className={cx('order-4 min-h-0 flex-col border-linha lg:order-3 lg:flex lg:border-l', visao === 'atleta' ? 'flex flex-1' : 'hidden')}>
          <div className="pl-rolagem flex shrink-0 gap-1.5 overflow-x-auto border-b border-linha px-3 py-2">
            {ABAS.map((a) => <Chip key={a.id} ativo={aba === a.id} onClick={() => setAba(a.id)}>{a.rotulo}</Chip>)}
          </div>
          <div className="pl-rolagem min-h-0 flex-1 overflow-y-auto p-3 pb-10">
            {!dna ? <p className="text-[13px] text-fio">Abrindo…</p>
              : aba === 'fabrica' ? <PainelFabrica estado={fabrica} aoGerar={(o) => void gerar(o)} aoCancelar={() => abortar.current?.abort()} aoRefazerMiniaturas={() => void fazerMiniaturas(lista.filter((d) => d.origem !== 'importado'))} aoExportarAprovados={() => void exportarAprovados()} aprovados={aprovados} uniformeAtual={importado ? undefined : dna.uniform} />
              : aba === 'refs' ? <PainelReferencias playerId={dna.playerId} aoComparar={setComparar} />
              : importado ? <ArquivoImportado rel={relatorioImportado} />
              : aba === 'rosto' ? <PainelRosto dna={dna} mudar={mudar} />
              : aba === 'corpo' ? <PainelCorpo dna={dna} mudar={mudar} />
              : aba === 'cabelo' ? <PainelCabelo dna={dna} mudar={mudar} />
              : aba === 'pele' ? <PainelPele dna={dna} mudar={mudar} />
              : aba === 'uniforme' ? <PainelUniforme dna={dna} mudar={mudar} />
              : <PainelQualidade dna={dna} mudar={mudar} qc={qc} aoAprovar={() => void decidir('approved')} aoReprovar={() => void decidir('rejected')} />}
            {dna && !importado && aba === 'qualidade' && <p className="mt-2 font-mono text-[10px] text-fio">carga do corpo: {temposDeCarga[dna.body.base] ?? '—'} ms</p>}
          </div>
        </aside>
      </div>

      {historico && dna && (
        <div className="absolute inset-0 z-40 flex items-end justify-center bg-black/70 lg:items-center" role="dialog" aria-label="Histórico de alterações">
          <div className="max-h-[80svh] w-full max-w-md overflow-y-auto rounded-t-xl border border-linha bg-concreto p-4 lg:rounded-xl">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-[18px] uppercase tracking-wide">Histórico · {dna.playerId}</h2><button type="button" onClick={() => setHistorico(null)} aria-label="Fechar"><X size={18} /></button></div>
            {!historico.length && <p className="text-[13px] text-fio">Nenhuma versão salva ainda.</p>}
            {historico.map((v) => (
              <div key={v.versao} className="flex items-center justify-between border-b border-linha py-2 last:border-0">
                <div><div className="text-[13px] text-papel">Versão {v.versao} · {v.motivo}</div><div className="font-mono text-[11px] text-fio">{new Date(v.em).toLocaleString('pt-BR')}</div></div>
                <Botao disabled={v.versao === dna.versao} onClick={() => { setDna({ ...migrarDna(v.dna).dna, miniatura: dna.miniatura }); setSujo(true); setHistorico(null); avisar(`Versão ${v.versao} restaurada (salve pra manter)`); }}>Restaurar</Botao>
              </div>
            ))}
          </div>
        </div>
      )}
      {aviso && <div role="status" className={cx('absolute bottom-4 left-1/2 z-50 max-w-[92%] -translate-x-1/2 rounded-md px-4 py-2.5 text-[13px] shadow-xl', aviso.erro ? 'bg-[#3a1712] text-[#ffb3a3]' : 'bg-papel text-black')}>{aviso.t}</div>}
    </div>
  );
}

function ArquivoImportado({ rel }: { rel: RelatorioDeArquivo | null }) {
  if (!rel) return <p className="text-[13px] text-fio">Lendo o arquivo…</p>;
  const linha = (r: string, v: string) => <div className="flex justify-between border-b border-linha py-1.5 text-[13px]"><span className="text-suave">{r}</span><span className="font-mono text-papel">{v}</span></div>;
  return (
    <div>
      <p className={cx('mb-3 rounded-md border p-2.5 text-[12px] leading-snug', rel.ok ? 'border-[#2f5a33] text-[#8fd694]' : 'border-[#6a2e25] text-[#ff8f7a]')}>
        {rel.ok ? 'Compatível com o motor do Olefoot (esqueleto Mixamo completo, em metros).' : 'Não é compatível com o motor do Olefoot do jeito que está.'}
      </p>
      {linha('Tamanho', `${(rel.bytes / 1e6).toFixed(2)} MB`)}{linha('Malhas', `${rel.malhas} (${rel.malhasComPele} com esqueleto)`)}{linha('Triângulos', rel.triangulos.toLocaleString('pt-BR'))}
      {linha('Ossos', String(rel.ossos))}{linha('Morph targets', String(rel.morphs))}{linha('Texturas', String(rel.texturas))}{linha('Animações', String(rel.animacoes.length))}{linha('Altura', `${rel.alturaM} m`)}
      {[...rel.erros.map((e) => ['erro', e] as const), ...rel.avisos.map((e) => ['aviso', e] as const)].map(([t, e]) => <p key={e} className={cx('mt-2 text-[12px] leading-snug', t === 'erro' ? 'text-[#ff8f7a]' : 'text-[#e8c66a]')}>{t === 'erro' ? 'Erro' : 'Aviso'}: {e}</p>)}
      <p className="mt-4 text-[11px] leading-snug text-fio">Modelo de fora entra como arquivo: dá pra ver, medir e guardar. Rosto, corpo, cabelo e uniforme editáveis só existem nos atletas montados no Lab (ou num GLB exportado por ele, que volta editável).</p>
    </div>
  );
}
