/**
 * PARTIDA VIVA — a tela deitada.
 *
 * Layout em trilhos (docs/PARTIDA-VIVA-PLANO.md §4.3.1): o campo NÃO divide
 * espaço com nada.
 *   trilho esquerdo → placar, minuto, momento e narração (ou o lambe do gol)
 *   centro          → só o campo (PixiJS) + faixas de cinema nos lances grandes
 *   trilho direito  → modo (Lances/Completa), velocidade, pular, sair
 *
 * Fase 4: Analista, reação, momento decisivo e lesão são decididos NOS
 * TRILHOS (o campo fica à vista; no momento decisivo, congela). O estilo de
 * jogo é comandado daqui (o time muda de forma na hora). Tocar numa ficha abre
 * o cartão dela. Só as telas grandes da Rápida (intervalo, batedor de pênalti,
 * disputa, fim) ainda tiram o palco da frente.
 *
 * Fase 4c: Banco (arrastar o reserva até quem sai), Prancheta (pausa: o campo
 * escurece e mostra a leitura) e o Analista desenhado no campo (corredores).
 *
 * Fase 6: o FILME. Ao vivo, cada quadro entregue ao coreógrafo é gravado com o
 * passo em que chegou (`gravar`). Com `roteiro`, o palco toca o filme: entrega
 * os mesmos quadros nos mesmos passos — a partida volta idêntica. Câmera do
 * Craque: a câmera segue um jogador (só o desenho; o jogo não muda).
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { L } from '@/i18n/L';
import { track } from '@/analytics/track';
import { definirProvedorDigital, provedorDigital } from '@/player-lab/digital/registro';
import { BotaoDeVoz } from './voz/BotaoDeVoz';
import { camisaDoGoleiro, type CamisaDoClube } from '@/club/camisa';
import { chaveDoLance, Coreografo, DT } from './coreografo';
import { PalcoPixi } from './palco';
import { useViewport } from './TelaDeitada';
import { VOZ_LIBERADA } from './voz/BotaoDeVoz';
import { deitarTela, ehIOS, ladoDoEntalhe, levantarTela, podeTelaCheia, pontoLocal, semBarras } from './orientacao';
import { duelosPossiveis, pontosDoDuelo, sussurroDaDecisao, type Duelo, type FatoDaDecisao } from './leitura';

/** F7 inovar 5: o fato de cada opção, numa frase curta (só posições — nunca o desfecho). */
function frasesDoSussurro(fatos: FatoDaDecisao[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const x of fatos) {
    const f = ((): string | null => {
    if (x.tipo === 'chute') return x.aberto ? L(`chute de ${x.m} m · goleiro ${x.extra} m fora do gol`, `${x.m} m shot · keeper ${x.extra} m off his line`) : L(`chute de ${x.m} m`, `${x.m} m shot`);
    if (x.tipo === 'drible') return L(`${x.m} m livres por fora`, `${x.m} m of space outside`);
    if (x.tipo === 'toque') return x.aberto ? L(`${x.extra} solto a ${x.m} m`, `${x.extra} free ${x.m} m away`) : L(`${x.extra} marcado a ${x.m} m`, `${x.extra} marked ${x.m} m away`);
    return null;
    })();
    if (f) out[x.id] = f;
  }
  return out;
}
import { CartaoFicha, EscolhaDoDuelo, PlacarDoDuelo, JanelaDeOuro, OURO_EM, OURO_MS, LambeDoGol, Narracao, PainelCamera, PainelSubstituicao, NumerosNoTrilho, PainelDecisao, PainelPrancheta, PainelTatica, SkillNoTrilho } from './trilhos';
import type { SkillEmCampo } from './skills';
import { corredorEmMetros, lerPrancheta } from './prancheta';
import { iniciais } from './escalacao';
import { entregarQuadro, type Entrega } from './gravacao';
import { acelerarAte, FATOR_PULANDO, velocidadeDaHora, type RelogioDaPartida, type Velocidade } from './relogio';
import type { CanalAoVivo } from './canal';
import { FASES_FORA_DO_CAMPO, type Ficha, type QuadroAoVivo, SELO_DO_COMANDO } from './tipos';
import { cameraLembrada, lembrarCamera, lembrarVisao, visaoLembrada, type CameraDoTresD, type Visao } from '@/partida3d/momentos3d';
import { MapaDeTensao, movimentoReduzido } from './tensao';
import { desligarSom, ligarSom, pararSom, SOM_LIBERADO, somLigado, tiqueDoSom, tocar } from './som';
import { ESPERA_ANTES_MS, ESPERA_CARD_3D_MS, ESPERA_CARD_MS, GIZ_MS, pontosDoGiz, quadroDoReplay, REPLAY_MS, type PontoDoGiz } from './filme';
import type { QuadroDoFilme } from './coreografo';
import { CardDoGol } from './CardDoGol';
import { CARD_DO_GOL_MS, TIME_LAPSE, type ModoDeAssistir } from './diretor';
import { PonteNoCampo } from './PonteNoCampo';
import { encenarParalelo, quadroDoParalelo, type Paralelo } from './mundoParalelo';


interface Props {
  canal: CanalAoVivo;
  fichas: Ficha[];
  formacaoCasa: string;
  formacaoFora: string;
  seed: string;
  siglaCasa: string;
  siglaFora: string;
  modo: ModoDeAssistir;
  velocidade: 1 | 2 | 4;
  pulando: boolean;
  onModo: (m: ModoDeAssistir) => void;
  onVelocidade: (v: 1 | 2 | 4) => void;
  onPular: () => void;
  onSair: () => void;
  /** Abriu antes do apito: os times entram em campo (Fase 5). */
  comEntrada?: boolean;
  /** Fase 4c: fichas dos reservas (rosto) — quem entra assume o slot de quem sai. */
  banco?: Ficha[];
  /** Fase 6: grava cada entrega (montagem do palco, passo, quadro) pro filme. */
  gravar?: (montagem: { id: number; comEntrada: boolean }, passo: number, q: QuadroAoVivo) => void;
  /** Uniforme do time da casa (14/10): as fichas vestem a camisa do clube. */
  camisaCasa?: CamisaDoClube;
  /** Fase 6: toca um filme — entrega estes quadros nos passos gravados. */
  roteiro?: Entrega[];
  onFimDoFilme?: () => void;
  /** Fase 7: de que lado está quem assiste (o adversário vê o time DELE em amarelo). */
  ladoDeQuemAssiste?: 'home' | 'away';
  /** LEGACY LIVE (09/12): a visão de quem nunca escolheu — o LIVE abre na cabine 3D. */
  visaoInicial?: Visao;
  /** O apito inicial soou no campo (todos na posição de saída): a Rápida pode começar. */
  onApito?: () => void;
  /** Fase 8: a Câmera do Craque já abre seguindo este jogador (a lenda do atleta). */
  seguirAoAbrir?: string;
  /**
   * MOMENTOS 3D (docs/PARTIDA-3D-PLANO.md, Fase 4): com isto, os lances que podem
   * virar gol + estes extras (chaveDoMomento) cobrem o campo com o palco 3D. Ele
   * desenha o MESMO quadro; tempo, replay e respostas continuam aqui.
   */
  momentos3d?: { extras: ReadonlySet<string> };
  /** O relógio único da partida: o laço do campo move o minuto com o mesmo tempo de jogo. */
  relogio?: RelogioDaPartida;
}

let montagens = 0;

const CONGELA_MS = 1100;
/** `?cardgol=0` volta ao roteiro antigo (close → replay → giz), pra comparar. */
const CARD_DO_GOL = typeof window === 'undefined' || new URLSearchParams(window.location.search).get('cardgol') !== '0';

/** MINUTO DO CAOS: fim de jogo com o placar em aberto. */
const emCaos = (q: QuadroAoVivo | null | undefined) => !!q && q.minuto >= 85 && Math.abs(q.placarCasa - q.placarFora) <= 1 && !FASES_FORA_DO_CAMPO.has(q.fase);


const chance = (xg: number) =>
  xg >= 0.35 ? L('chance clara', 'big chance') : xg >= 0.15 ? L('meia chance', 'half chance') : L('chute difícil', 'tough shot');

function Botao({ ativo, onClick, children, rotulo, travado }: { ativo?: boolean; onClick: () => void; children: React.ReactNode; rotulo?: string; travado?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={travado}
      aria-pressed={ativo}
      aria-label={rotulo}
      className={`flex min-h-[44px] min-w-0 shrink-0 flex-col items-center justify-center overflow-hidden border px-0.5 py-1 font-prova text-[11px] leading-tight whitespace-nowrap ${travado ? 'cursor-not-allowed border-linha bg-concreto text-papel opacity-45' : ativo ? 'border-papel bg-rua text-asfalto-27' : 'border-linha bg-concreto text-papel'}`}
    >
      {children}
    </button>
  );
}

export function PartidaVivaPalco(p: Props) {
  const { canal, fichas, formacaoCasa, formacaoFora, seed, siglaCasa, siglaFora, modo, velocidade, pulando } = p;
  const quadro = useSyncExternalStore(canal.assinar, canal.ultimo);
  const campoRef = useRef<HTMLDivElement>(null);
  const faixaCimaRef = useRef<HTMLDivElement>(null);
  const faixaBaixoRef = useRef<HTMLDivElement>(null);
  /** Corte de transmissão na bola parada (coreografo.cortar): a tela escurece por um instante. */
  const corteRef = useRef<HTMLDivElement>(null);
  const velRef = useRef(velocidade);
  const modoRef = useRef(modo);
  modoRef.current = modo;
  velRef.current = velocidade;
  /** A velocidade valendo neste instante (em rampa) e a que o botão mostra: 1× no lance 3D e nas decisões. */
  const ritmoRef = useRef<number>(velocidade);
  const [velNaHora, setVelNaHora] = useState<Velocidade>(velocidade);
  const velNaHoraRef = useRef<Velocidade>(velocidade);
  const pulandoRef = useRef(pulando);
  pulandoRef.current = pulando;
  const palcoRef = useRef<PalcoPixi | null>(null);
  const m3dRef = useRef<import('@/partida3d/naPartida').Momentos3DNaPartida | null>(null);
  /** MAPA DE TENSÃO (30/11): um número só pra câmera, som, luz, torcida e janela de ouro. */
  const mapaRef = useRef(new MapaDeTensao());
  const [ouro, setOuro] = useState<{ chave: number; comBola: boolean } | null>(null);
  const ouroRef = useRef<{ ate: number; livreEm: number }>({ ate: 0, livreEm: 0 });
  /** Comando dado dentro da janela: o estádio responde (imagem e som; o jogo recebe o comando de sempre). */
  const respostaRef = useRef(0);
  const clarao = useRef<HTMLDivElement>(null);
  /** CABINE (30/11): o 3D de longe no jogo corrido, ou o campo 2D (lembrado no aparelho). */
  const [visao, setVisao] = useState<Visao>(() => visaoLembrada(p.visaoInicial));
  const visaoRef = useRef(visao);
  visaoRef.current = visao;
  const [avisoDaCabine, setAvisoDaCabine] = useState<string | null>(null);
  /** O 3D não abriu ou caiu (sem WebGL, erro na carga, contexto gráfico perdido — comum no iPhone ao voltar de
   *  outro app): o jogo segue no campo 2D, com aviso, e os botões do 3D somem. (23/12, revisão) */
  const [sem3d, setSem3d] = useState(false);
  const cairPro2dRef = useRef<(motivo: string) => void>(() => {});
  cairPro2dRef.current = (motivo: string) => {
    setSem3d(true);
    setVisao('campo');
    setAvisoDaCabine(L('O 3D não abriu neste aparelho: o jogo segue no campo.', "3D couldn't start on this device: the match goes on in 2D."));
    track('cabine_caiu', { minuto: canal.ultimo()?.minuto ?? 0, motivo });
  };
  useEffect(() => {
    if (!avisoDaCabine) return undefined;
    const t = window.setTimeout(() => setAvisoDaCabine(null), 5000);
    return () => window.clearTimeout(t);
  }, [avisoDaCabine]);
  useEffect(() => { m3dRef.current?.definirCabine(visao === 'cabine'); }, [visao]);
  // 16/12: a câmera do 3D no jogo corrido — Cabine (a de sempre) ou TV (de longe)
  const [camera3d, setCamera3d] = useState<CameraDoTresD>(cameraLembrada);
  const camera3dRef = useRef(camera3d);
  camera3dRef.current = camera3d;
  useEffect(() => { m3dRef.current?.definirCamera(camera3d); }, [camera3d]);
  const trocarCamera = () => { const v: CameraDoTresD = camera3d === 'tv' ? 'cabine' : 'tv'; lembrarCamera(v); setCamera3d(v); };
  // CABINE CARREGANDO (14/12, fundador em produção: "não tem o botão de ver a partida só com o 3D"): o 3D leva de
  // segundos a ~1 min pra abrir e, até lá, o campo 2D aparecia sem aviso nenhum — parecia que a cabine não existia.
  const [cabinePronta, setCabinePronta] = useState(false);
  useEffect(() => {
    if (visao !== 'cabine' || cabinePronta || !p.momentos3d || sem3d) return undefined;
    const t = window.setInterval(() => { if (m3dRef.current?.pronto) setCabinePronta(true); }, 400);
    return () => window.clearInterval(t);
  }, [visao, cabinePronta, p.momentos3d, sem3d]);
  const trocarVisao = () => { const v: Visao = visao === 'cabine' ? 'campo' : 'cabine'; lembrarVisao(v); setVisao(v); if (v === 'cabine' && m3dRef.current && !m3dRef.current.pronto) setAvisoDaCabine(L('A cabine está carregando…', 'The booth is loading…')); };
  /** UM botão de câmera (revisão 23/12): 2D → 3D (cabine) → 3D TV (de longe) → 2D. */
  const com3d = !!p.momentos3d && !sem3d;
  const nomeDaCamera = visao !== 'cabine' ? '2D' : camera3d === 'tv' ? 'TV' : '3D';
  const proximaCamera = () => {
    if (visao !== 'cabine') { if (camera3d !== 'cabine') { lembrarCamera('cabine'); setCamera3d('cabine'); } trocarVisao(); }
    else if (camera3d !== 'tv') trocarCamera();
    else { lembrarCamera('cabine'); setCamera3d('cabine'); trocarVisao(); }
  };
  const [maisAberto, setMaisAberto] = useState(false);
  /** DUELO DA PARTIDA: oferecido nos primeiros minutos; contado nas ações do plano, um minuto depois de jogadas no campo. */
  const [duelo, setDuelo] = useState<Duelo | null>(null);
  const [placarDuelo, setPlacarDuelo] = useState<[number, number]>([0, 0]);
  const [dueloDispensado, setDueloDispensado] = useState(false);
  const dueloRef = useRef<Duelo | null>(null);
  dueloRef.current = duelo;
  const jogadaDoDuelo = useRef<QuadroAoVivo['jogada']>(null);
  const [painel, setPainel] = useState<'tatica' | 'banco' | 'camera' | 'telaCheia' | null>(null);
  // TELA CHEIA (pedido do fundador 10/10: deitado, as barras do navegador achatavam o campo).
  const [telaCheia, setTelaCheia] = useState(semBarras);
  useEffect(() => {
    const on = () => setTelaCheia(semBarras());
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const ofereceTelaCheia = !telaCheia && (podeTelaCheia() || ehIOS());
  const pedirTelaCheia = () => {
    if (podeTelaCheia()) { void deitarTela(); return; }
    setPainel(painel === 'telaCheia' ? null : 'telaCheia'); // iPhone: só instalando na tela de início
  };
  const caosRef = useRef(0);
  const noFilme = !!p.roteiro;
  const noFilmeRef = useRef(noFilme);
  noFilmeRef.current = noFilme;
  const respiroRef = useRef(1);
  const montagemRef = useRef<{ id: number; comEntrada: boolean } | null>(null);
  const apitoRef = useRef(p.onApito);
  apitoRef.current = p.onApito;
  if (!montagemRef.current) montagemRef.current = { id: ++montagens, comEntrada: !!p.comEntrada };
  /** Câmera do Craque: quem a câmera segue (null = câmera do jogo). */
  const [seguindo, setSeguindo] = useState<string | null>(p.seguirAoAbrir ?? null);
  const seguindoRef = useRef<string | null>(null);
  seguindoRef.current = seguindo;
  /** Banco: reserva escolhido (toque) e quem sai (escolhido no cartão). */
  const [entraEscolhido, setEntraEscolhido] = useState<string | null>(null);
  const [saiEscolhido, setSaiEscolhido] = useState<string | null>(null);
  const raizRef = useRef<HTMLDivElement>(null);
  const [, setVersao] = useState(0);
  const [leitura, setLeitura] = useState<ReturnType<typeof lerPrancheta> | null>(null);
  /**
   * CRONOLOGIA (feedback 10/10): o placar, o lambe do gol e a narração só
   * aparecem quando o CAMPO mostra o lance — nada de "GOL" antes da bola entrar.
   * `pendente` guarda o quadro mais novo; o laço libera quando a encenação acaba
   * (ou, no gol, quando a bola entra).
   */
  type Mostrado = { placarCasa: number; placarFora: number; narracao: QuadroAoVivo['narracao']; golVisto: string | null; numeros?: QuadroAoVivo['numeros'] };
  const [mostrado, setMostrado] = useState<Mostrado>({ placarCasa: 0, placarFora: 0, narracao: [], golVisto: null });
  const pendenteRef = useRef<{ q: QuadroAoVivo; desde: number } | null>(null);
  const golVistoRef = useRef<string | null>(null);
  /** Fase 10: a última skill com nome (some sozinha depois de ~3 s). */
  const [skill, setSkill] = useState<SkillEmCampo | null>(null);
  useEffect(() => {
    if (!skill) return undefined;
    const t = window.setTimeout(() => setSkill(null), 3200);
    return () => window.clearTimeout(t);
  }, [skill]);
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const coreoRef = useRef<Coreografo | null>(null);
  if (!coreoRef.current) coreoRef.current = new Coreografo(fichas, formacaoCasa, formacaoFora, seed, p.comEntrada);
  const replayRef = useRef<HTMLSpanElement>(null);
  /** Fase 3 — Mundo Paralelo pedido no trilho (o laço toca quando o campo estiver livre). */
  const paraleloPedidoRef = useRef<Paralelo | null>(null);
  const [paralelosVistos, setParalelosVistos] = useState<ReadonlySet<string>>(() => new Set());
  const [paraleloNaTela, setParaleloNaTela] = useState<string | null>(null);
  /** CARD DO GOL: a chave do gol cujo card está na tela, e o que os botões dele fazem (o laço do campo é quem sabe). */
  const [cardDoGol, setCardDoGol] = useState<{ chave: string; comReplay: boolean } | null>(null);
  const acoesDoCardRef = useRef<{ voltar: () => void; replay: () => void } | null>(null);
  /** Contagem antes do apito (3, 2, 1) — os times já estão na posição. */
  const [contagem, setContagem] = useState<number | null>(null);
  /** O selo do comando (coreografo.ts, "EFEITO DO SEU COMANDO") quando o lance está no 3D: o 2D, que cola a fita, descansa. */
  const [seloNo3d, setSeloNo3d] = useState<string | null>(null);
  const pularFilmeRef = useRef(false);
  const [som, setSom] = useState(somLigado());
  const { w, h } = useViewport();
  const retrato = h > w;
  useEffect(() => { m3dRef.current?.redimensionar(); }, [w, h]);
  // Margem do entalhe SÓ do lado da câmera (o iPhone reserva dos dois): o outro lado vira campo.
  const entalhe = useMemo(() => ladoDoEntalhe(), [w, h]); // eslint-disable-line react-hooks/exhaustive-deps
  const margemEsq = entalhe === 'dir' ? 'min(env(safe-area-inset-left, 0px), 8px)' : 'env(safe-area-inset-left, 0px)';
  const margemDir = entalhe === 'esq' ? 'min(env(safe-area-inset-right, 0px), 8px)' : 'env(safe-area-inset-right, 0px)';

  /** Entrega um quadro (ao vivo ou do filme) e troca o desenho de quem entrou. */
  const aplicarRef = useRef<(q: QuadroAoVivo) => void>(() => {});
  aplicarRef.current = (q: QuadroAoVivo) => {
    const co = coreoRef.current;
    if (!co) return;
    const feitas = entregarQuadro(co, q, p.banco ?? []);
    for (const t of feitas) {
      palcoRef.current?.trocarFicha(t.sai, t.nova);
      if (selecionada === t.sai) setSelecionada(null);
      if (seguindoRef.current === t.sai) setSeguindo(t.nova.id);
    }
    if (feitas.length) setVersao((v) => v + 1);
  };

  /**
   * Um quadro novo na espera. O minuto virou = o campo já teve o tempo inteiro do minuto anterior (relógio único): o que
   * ele contava aparece AGORA. Sem isto, com passe no ar o tempo todo, a narração ficava 12 minutos atrás (01/12).
   */
  const porPendente = (q: QuadroAoVivo) => {
    const a = pendenteRef.current;
    if (a && a.q.minuto < q.minuto && !(a.q.gol && a.q.gol.chave !== golVistoRef.current)) {
      setMostrado({ placarCasa: a.q.placarCasa, placarFora: a.q.placarFora, narracao: a.q.narracao, golVisto: golVistoRef.current, numeros: a.q.numeros });
    }
    // (no mesmo minuto a espera não recomeça a contar: cada comando dado zerava o prazo)
    pendenteRef.current = { q, desde: a && a.q.minuto === q.minuto && !q.gol ? a.desde : performance.now() };
  };

  // PixiJS + laço: passo fixo de 10 Hz, desenho interpolado a cada quadro.
  // O tempo real é multiplicado pela velocidade escolhida e pela câmera lenta;
  // quando o gol entra, a imagem congela em P&B por um instante.
  useEffect(() => {
    const onde = campoRef.current;
    if (!onde) return undefined;
    const palco = new PalcoPixi();
    palcoRef.current = palco;
    // MOMENTOS 3D: o three.js só carrega com o 3D ligado (chunk à parte).
    let m3d: import('@/partida3d/naPartida').Momentos3DNaPartida | null = null;
    let tirarEscuta3d = () => {};
    // ROSTOS NA PARTIDA (Create Your Player, Fase 0): os Genesis digitalizados e o jogador criado pelas fotos entram
    // com o rosto deles. Antes só os laboratórios ligavam o provedor. Sem rosto em ninguém, nada muda.
    let rostosProprios = false;
    const ligarRostos = async (): Promise<void> => {
      if (provedorDigital()) return;   // o laboratório já ligou os dele
      const mapa = Object.fromEntries([...fichas, ...(p.banco ?? [])].filter((f) => f.visual3d).map((f) => [f.id, f.visual3d!]));
      if (!Object.keys(mapa).length) return;
      try {
        const { criarProvedorDigital } = await import('@/player-lab/digital/elencoDigital');
        // rede ruim: o 3D não espera os rostos pra sempre (quem não veio fica com o rosto do elenco)
        const prov = await Promise.race([criarProvedorDigital(mapa), new Promise<null>((r) => setTimeout(() => r(null), 15000))]);
        if (prov && !parado) { definirProvedorDigital(prov); rostosProprios = true; }
      } catch (e) { console.warn('[partida viva] rostos não carregaram — segue com o elenco padrão', e); }
    };
    if (p.momentos3d && onde.parentElement) {
      const extras = p.momentos3d.extras;
      void Promise.all([import('@/partida3d/naPartida'), ligarRostos()]).then(([{ Momentos3DNaPartida, coresDoConfronto }]) => {
        if (parado || !onde.parentElement) return;
        m3d = new Momentos3DNaPartida(onde.parentElement, coresDoConfronto(p.camisaCasa), extras);
        m3dRef.current = m3d;
        m3d.definirCabine(visaoRef.current === 'cabine');
        m3d.definirCamera(camera3dRef.current);
        // (não grava a escolha: no próximo jogo o aparelho tem outra chance)
        // (só responde a decisão que está aberta agora)
        m3d.aoEscolher = (id) => { const d = canal.ultimo()?.decisao; if (d?.tipo === 'decisivo' && d.opcoes.some((o) => o.id === id)) canal.responder(id); };
        m3d.aoNaoAguentar = () => { setVisao('campo'); setAvisoDaCabine(L('Seu aparelho ficou pesado: voltamos pro campo.', 'Your device slowed down: back to the pitch.')); track('cabine_caiu', { minuto: canal.ultimo()?.minuto ?? 0 }); };
      }).catch((e) => { console.warn('[partida viva] 3D não carregou — segue no 2D', e); if (!parado) cairPro2dRef.current('carga'); });
      // Contexto gráfico perdido (o evento não sobe: escuta na captura). Só o do 3D — o 2D é outro canvas, dentro de `onde`.
      const raiz3d = onde.parentElement;
      const perdeu = (ev: Event) => {
        if (onde.contains(ev.target as Node)) return;
        ev.preventDefault();
        m3d?.destruir(); m3d = null; m3dRef.current = null;
        cairPro2dRef.current('contexto');
      };
      raiz3d.addEventListener('webglcontextlost', perdeu, true);
      tirarEscuta3d = () => raiz3d.removeEventListener('webglcontextlost', perdeu, true);
    }
    // Prancheta: lida UMA vez quando o jogo para — o desenho e o painel mostram a mesma leitura.
    let lida: ReturnType<typeof lerPrancheta> | null = null;
    const lerAPrancheta = (pausadoAgora: boolean, q: { jogadores: Parameters<typeof lerPrancheta>[0]; dono: { id: string } | null }) => {
      if (!pausadoAgora) { if (lida) { lida = null; setLeitura(null); } return undefined; }
      if (!lida) { lida = lerPrancheta(q.jogadores, q.dono?.id ?? null); setLeitura(lida); }
      return lida;
    };
    let cam = { x: 52.5, z: 34, zoom: 1 };
    let raf = 0, acumulado = 0, antes = performance.now(), parado = false, congeladoAte = 0, cinemaAntes = false, ultimoCorte = -1;
    void palco.iniciar(onde).then(() => {
      // Desmontou antes do PixiJS terminar (StrictMode monta duas vezes):
      // destrói aqui, senão sobra um canvas morto por cima do certo.
      if (parado) { palco.destruir(); return; }
      const co = coreoRef.current!;
      // Quem está em campo AGORA (alguém pode ter entrado antes do PixiJS ficar pronto).
      palco.destaque = p.ladoDeQuemAssiste ?? 'home';
      // Uniforme do clube (14/10): as fichas da casa vestem a camisa.
      if (p.camisaCasa) palco.kitCasa = { primaria: p.camisaCasa.primaria, secundaria: p.camisaCasa.secundaria, goleiro: camisaDoGoleiro(p.camisaCasa) };
      palco.montarFichas(co.corpos.map((c) => c.f));
      // FILME: entrega o roteiro nos passos gravados; trechos parados (intervalo,
      // pênaltis) passam direto; "Pular" vai ao próximo lance.
      const roteiro = p.roteiro;
      let proxima = 0, fimAvisado = false;
      const entregarPendentes = () => {
        while (roteiro && proxima < roteiro.length && roteiro[proxima]!.p <= co.passos) {
          const e = roteiro[proxima++]!;
          aplicarRef.current(e.q);
          canal.publicar(e.q);
          porPendente(e.q);
        }
      };
      const passosAte = (achar: (e: Entrega) => boolean) => {
        if (!roteiro) return 0;
        const alvo = roteiro.slice(proxima).find(achar);
        return alvo ? Math.max(0, alvo.p - co.passos) : 0;
      };
      // Roteiro do gol (Fase 5): comemoração → REPLAY → jogada a giz → a Rápida segue.
      type Filme = { fase: 'espera' | 'replay' | 'giz' | 'semCadeia' | 'paralelo' | 'card'; ini: number; frames: QuadroDoFilme[]; autorId?: string; pontos: PontoDoGiz[]; par?: Paralelo };
      let filme: Filme | null = null;
      let golAtendido: unknown = null;
      const terminarFilme = () => {
        const eraParalelo = filme?.fase === 'paralelo';
        filme = null;
        setCardDoGol(null);
        if (replayRef.current) { replayRef.current.style.opacity = '0'; replayRef.current.textContent = 'REPLAY'; }
        if (eraParalelo) {
          // Fim do Mundo Paralelo: o jogo de verdade volta de onde parou.
          onde.style.filter = '';
          setParaleloNaTela(null);
          canal.responder('retomar');
          return;
        }
        co.golGravado = null;
        canal.responder('seguir');
      };
      // O laço NUNCA morre (bug do fundador 10/10: o campo travou no 16' e o
      // relógio seguiu): o próximo quadro é pedido antes, e um erro vira registro.
      // CARD DO GOL: "Voltar para a partida" encerra o roteiro (a Rápida segue e o campo recomeça do meio); "Ver o
      // replay" toca o replay + o giz e depois segue (o roteiro de antes).
      acoesDoCardRef.current = {
        voltar: () => {
          if (filme?.fase !== 'card') return;
          m3d?.encerrarGol(canal.ultimo() ?? null);
          terminarFilme();
        },
        replay: () => {
          if (filme?.fase !== 'card' || !filme.frames.length) return;
          setCardDoGol(null);
          filme = { ...filme, fase: 'replay', ini: performance.now() };
          if (replayRef.current) replayRef.current.style.opacity = '1';
        },
      };
      let errosNoLaco = 0;
      let contagemVista: number | null = null;
      let seloVisto: string | null = null;
      const laco = (agora: number) => {
        raf = requestAnimationFrame(laco);
        try { umQuadro(agora); } catch (e) {
          if (errosNoLaco++ < 3) {
            console.error('[partida viva] erro no quadro', e);
            track('partida_viva_erro', { msg: String((e as Error)?.message ?? e).slice(0, 120), passo: co.passos });
          }
          acumulado = 0;
        }
      };
      const umQuadro = (agora: number) => {
        const real = Math.min(0.25, Math.max(0, (agora - antes) / 1000));
        let dtJogoAgora = 0, golEntrouAgora = false;
        antes = agora;
        if (import.meta.env.DEV) (window as unknown as { __partida?: unknown }).__partida = { co, canal, em3d: () => !!m3d?.emCena, vel: () => velNaHoraRef.current, extras3d: p.momentos3d?.extras ?? null };
        p.relogio?.bater(agora);
        // Etapa 5: no pré-roll o minuto espera a posse que leva ao lance chegar ao fim (a bola não corta no meio do voo).
        if (p.relogio && !p.relogio.segurar) p.relogio.segurar = () => { const d = canal.ultimo()?.diretor?.tipo; return (d === 'preRoll' || d === 'lance') && co.posseNoAr; };
        // C3 (estudo da cronologia): o minuto não vira no meio de um lance em cena (`?relogio=antigo` = antes)
        if (p.relogio && !p.relogio.segurarCena && !/[?&]relogio=antigo\b/.test(globalThis.location?.search ?? '')) p.relogio.segurarCena = () => !!canal.ultimo()?.diretor && co.lanceEmCena;
        const hora = velocidadeDaHora({
          escolhida: velRef.current, quadro: canal.ultimo(), momentos: p.momentos3d?.extras ?? null,
          momentoNaTela: !!m3d?.emMomento || (!!filme && filme.fase !== 'paralelo'), noFilme: noFilmeRef.current,
          // Etapa 5: na Completa, o trecho sem perigo anda em time-lapse.
          timeLapse: modoRef.current === 'completa' && canal.ultimo()?.diretor?.perigo === false ? TIME_LAPSE : undefined,
        });
        ritmoRef.current = acelerarAte(ritmoRef.current, hora, real);
        if (hora !== velNaHoraRef.current) { velNaHoraRef.current = hora; setVelNaHora(hora); }
        // Fase 3 — o MUNDO PARALELO pedido no trilho: o jogo está pausado; tocam os quadros sem o comando.
        if (paraleloPedidoRef.current && !filme && !co.festa) {
          const par = paraleloPedidoRef.current;
          paraleloPedidoRef.current = null;
          filme = { fase: 'paralelo', ini: agora, frames: par.frames, pontos: [], par };
          if (replayRef.current) { replayRef.current.textContent = L('MUNDO PARALELO', 'PARALLEL WORLD'); replayRef.current.style.opacity = '1'; }
          onde.style.filter = 'grayscale(0.75) sepia(0.3)';
        }
        if (co.festa && co.festa !== golAtendido && !filme) {
          golAtendido = co.festa;
          filme = co.golGravado && co.filme.length
            ? { fase: 'espera', ini: agora, frames: [...co.filme], autorId: co.golGravado.autorId, pontos: pontosDoGiz(co.golGravado.cadeia, fichas) }
            : { fase: 'semCadeia', ini: agora, frames: [], pontos: [] };
        }
        if (!co.festa) golAtendido = null;
        if (roteiro) {
          entregarPendentes();
          const ult = canal.ultimo();
          // Telas fora do campo (intervalo, pênaltis) não têm o que ver: passa direto.
          if (ult && FASES_FORA_DO_CAMPO.has(ult.fase)) acumulado += passosAte(() => true) * DT;
          if (pularFilmeRef.current && !filme) {
            const atual = ult?.lance ? chaveDoLance(ult.lance) : null;
            acumulado += Math.max(0, passosAte((e) => (!!e.q.lance && chaveDoLance(e.q.lance) !== atual) || !!e.q.gol) - 8) * DT;
          }
          if (!fimAvisado && proxima >= roteiro.length && co.passos > (roteiro[roteiro.length - 1]?.p ?? 0) + 40 && !filme) {
            fimAvisado = true;
            p.onFimDoFilme?.();
          }
        }
        if (filme && pularFilmeRef.current) terminarFilme();
        pularFilmeRef.current = false;
        // CARD DO GOL (29/11): depois da rede e da corrida (ESPERA_CARD_MS), o card do jogador cobre a tela — no lugar do
        // close no rosto. O replay virou opção do card. `ESPERA_ANTES_MS` segue sendo o tempo do roteiro antigo.
        if ((filme?.fase === 'espera' || filme?.fase === 'semCadeia') && agora - filme.ini > (CARD_DO_GOL ? (m3d?.emCena && !movimentoReduzido() ? ESPERA_CARD_3D_MS : ESPERA_CARD_MS) : ESPERA_ANTES_MS) && (CARD_DO_GOL || filme.fase === 'espera')) {
          if (CARD_DO_GOL) {
            const chave = canal.ultimo()?.gol?.chave ?? String(agora);
            setCardDoGol({ chave, comReplay: filme.fase === 'espera' && filme.frames.length > 0 });
            filme = { ...filme, fase: 'card', ini: agora };
          } else { filme = { ...filme, fase: 'replay', ini: agora }; if (replayRef.current) replayRef.current.style.opacity = '1'; }
        }
        // (trava: o card nunca segura o jogo mais que 25 s — ele mesmo volta sozinho em ~13 s)
        else if (filme?.fase === 'card' && agora - filme.ini > 25000) { m3d?.encerrarGol(canal.ultimo() ?? null); terminarFilme(); }
        else if (filme?.fase === 'replay' && agora - filme.ini > REPLAY_MS) { filme = { ...filme, fase: 'giz', ini: agora }; if (replayRef.current) replayRef.current.style.opacity = '0'; }
        else if ((filme?.fase === 'giz' && agora - filme.ini > GIZ_MS) || (filme?.fase === 'semCadeia' && agora - filme.ini > 2600)) terminarFilme();
        else if (filme?.fase === 'paralelo' && agora - filme.ini > (filme.par?.duracao ?? 0) * 1000 + 600) terminarFilme();
        const rodando = !filme || filme.fase === 'espera' || filme.fase === 'semCadeia' || filme.fase === 'card';
        if (rodando && agora >= congeladoAte) {
          if (onde.style.filter) onde.style.filter = '';
          // No momento decisivo o campo congela até o manager escolher.
          // Contínuo (feedback 10/10): o momento decisivo é CÂMERA LENTA, não congelado;
          // só a prancheta (pausa pedida pelo manager) para o quadro.
          const ult0 = canal.ultimo();
          const fator = ult0?.pausado ? 0 : ult0?.decisao?.tipo === 'decisivo' ? 0.18 : 1;
          dtJogoAgora = real * ritmoRef.current * co.escalaDoTempo() * fator;
          acumulado += dtJogoAgora;
          // O MINUTO anda com o campo (pulando: corre até o próximo lance, que nunca é pulado no meio).
          p.relogio?.andar(1000 * (pulandoRef.current && !ult0?.lance && !ult0?.pausado && hora === velRef.current ? real * FATOR_PULANDO : dtJogoAgora));
          if (!Number.isFinite(acumulado)) acumulado = 0; // NaN aqui parava o campo pra sempre
          let guarda = 0;
          while (acumulado >= DT && guarda++ < 4000) {
            entregarPendentes();
            co.passo();
            acumulado -= DT;
            if (co.consumirCongelamento()) { congeladoAte = agora + CONGELA_MS; onde.style.filter = 'grayscale(1) contrast(1.15)'; acumulado = 0; golEntrouAgora = true; break; }
          }
        }
        const replay = filme?.fase === 'replay' ? quadroDoReplay(filme.frames, fichas, filme.autorId, (agora - filme.ini) / REPLAY_MS)
          : filme?.fase === 'paralelo' && filme.par ? quadroDoParalelo(filme.par, co.corpos.map((c) => c.f), (agora - filme.ini) / 1000) : null;
        let q = replay ?? co.quadro(acumulado / DT);
        // Câmera do Craque: só o enquadramento muda (o jogo não sabe que é seguido).
        const alvo = !replay && seguindoRef.current ? q.jogadores.find((j) => j.f.id === seguindoRef.current) : undefined;
        // Fase 9 — o duelo do momento decisivo: a câmera enquadra os dois, o resto apaga.
        const duelo = canal.ultimo()?.decisao?.tipo === 'decisivo' ? canal.ultimo()?.decisao?.duelo : undefined;
        const nosso = duelo ? q.jogadores.find((j) => j.f.id === duelo.nosso.id) : undefined;
        const deles = duelo ? q.jogadores.find((j) => j.f.id === duelo.deles.id) : undefined;
        if (!replay && nosso && deles) {
          const mx = (nosso.x + deles.x) / 2, mz = (nosso.z + deles.z) / 2;
          const zoom = Math.max(1.2, Math.min(2.3, 62 / Math.max(12, Math.hypot(nosso.x - deles.x, nosso.z - deles.z))));
          cam.x += (mx - cam.x) * 0.15; cam.z += (mz - cam.z) * 0.15; cam.zoom += (zoom - cam.zoom) * 0.1;
          q = {
            ...q,
            camera: { ...cam },
            jogadores: q.jogadores.map((j) => ({ ...j, apagado: j !== nosso && j !== deles })),
            fitas: [
              ...q.fitas,
              { x: nosso.x, z: nosso.z, texto: duelo!.nosso.nome, forte: true },
              { x: deles.x, z: deles.z, texto: duelo!.deles.nome, forte: false },
              { x: mx, z: mz - 3, texto: '×', forte: true },
            ],
          };
        } else if (alvo) {
          cam.x += (alvo.x - cam.x) * 0.12; cam.z += (alvo.z - cam.z) * 0.12; cam.zoom += (1.75 - cam.zoom) * 0.08;
          q = { ...q, camera: { ...cam } };
        } else cam = { ...q.camera };
        const ult = canal.ultimo();
        // TENSÃO: no replay e no mundo paralelo não anda (o que está na tela já passou).
        const mapa = mapaRef.current;
        if (import.meta.env.DEV) (window as unknown as { __mapa?: unknown }).__mapa = mapa;
        if (!filme && !ult?.pausado) mapa.atualizar(q, dtJogoAgora, { minuto: ult?.minuto, placarCasa: ult?.placarCasa, placarFora: ult?.placarFora });
        // A resposta do estádio ao comando dado na hora: 3 s de calor por cima do lance.
        const resposta = Math.max(0, 1 - (agora - respostaRef.current) / 3000);
        // MINUTO DO CAOS: dos 85' em diante com o placar em aberto (empate ou um gol). Só apresentação.
        const caosAgora = emCaos(ult) ? 1 : 0;
        caosRef.current += (caosAgora - caosRef.current) * Math.min(1, real * 0.8);
        const tensao = Math.min(100, Math.max(mapa.valor, 46 * caosRef.current) + 22 * resposta);
        // JANELA DE OURO: passou de OURO_EM com o jogo rolando — uma a cada 14 s, nunca por cima de decisão, gol ou filme.
        const pode = !noFilmeRef.current && !filme && !co.festa && !!ult && !ult.pausado && !ult.decisao && !ult.gol && ult.fase === 'playing' && ult.estilo !== undefined && !q.cobranca;
        if (pode && mapa.valor >= OURO_EM && agora > ouroRef.current.livreEm) {
          ouroRef.current = { ate: agora + OURO_MS, livreEm: agora + 14000 };
          setOuro({ chave: agora, comBola: mapa.lado === 'home' });
        } else if (ouroRef.current.ate && (agora > ouroRef.current.ate || !pode)) { ouroRef.current.ate = 0; setOuro(null); }
        // 2D: o enquadramento também respira (até 14% mais perto).
        if (!seguindoRef.current && !replay && !filme) {
          const alvoZoom = 1 + (movimentoReduzido() ? 0.05 : 0.14) * Math.max(0, Math.min(1, (tensao - 25) / 60));
          respiroRef.current += (alvoZoom - respiroRef.current) * Math.min(1, real * 2.4);
          if (respiroRef.current > 1.002) q = { ...q, camera: { ...q.camera, zoom: q.camera.zoom * respiroRef.current } };
        }
        // (com o 3D em cena, o toque fora da hora espera um décimo: o corpo prepara o gesto — Match Director 2.0)
        co.preparoDoCorpo = !!m3d?.emCena;
        // MOMENTOS 3D: no momento, o 3D desenha este mesmo quadro e o 2D descansa.
        const no3d = m3d?.quadro({
          q, real, dtJogo: dtJogoAgora, tJogo: co.t, ultimo: ult ?? null, golEntrou: golEntrouAgora,
          filme: filme ? {
            fase: filme.fase, progresso: Math.min(1, (agora - filme.ini) / REPLAY_MS), lado: ult?.gol?.lado ?? 'home',
            zDaBeira: m3d && filme.fase === 'replay' ? quadroDoReplay(filme.frames, fichas, filme.autorId, 0.5)?.bola.z : undefined,
          } : null,
          calmo: co.fila.length === 0 && !co.voo,
          tensao,
          caos: caosRef.current,
          duelo: dueloRef.current ? { nosso: dueloRef.current.nosso.id, deles: dueloRef.current.deles.id } : null,
        }) ?? false;
        // O selo do comando no 3D: o mesmo texto da fita do coreógrafo, por cima da imagem, enquanto a fita vive.
        const selo = no3d ? q.fitas.find((f) => SELO_DO_COMANDO.test(f.texto))?.texto ?? null : null;
        if (selo !== seloVisto) { seloVisto = selo; setSeloNo3d(selo); }
        const corr = ult?.decisao?.tipo === 'analista' ? ult.decisao.corredores : undefined;
        if (no3d) palco.descansar(true);
        else palco.desenhar(
          q,
          filme?.fase === 'giz' ? { pontos: filme.pontos, progresso: Math.min(1, (agora - filme.ini) / (GIZ_MS * 0.7)) } : undefined,
          {
            prancheta: lerAPrancheta(!!ult?.pausado && !replay, q),
            corredores: corr ? { nosso: corredorEmMetros(corr.nosso, 'nosso'), perigo: corredorEmMetros(corr.perigo, 'perigo') } : undefined,
          },
        );
        const cont = co.contagem();
        if (cont !== contagemVista) { contagemVista = cont; setContagem(cont); if (cont != null) tocar('passe'); }
        if (co.consumirApito()) apitoRef.current?.();
        // Cronologia: libera placar/narração/lambe quando o campo mostrou o lance.
        const pend = pendenteRef.current;
        if (pend) {
          const q = pend.q;
          const golAinda = q.gol && q.gol.chave !== golVistoRef.current;
          const pronto = golAinda ? !!co.festa : (co.fila.length === 0 && !co.voo);
          if (pronto || agora - pend.desde > 9000) {
            if (golAinda) golVistoRef.current = q.gol!.chave;
            pendenteRef.current = null;
            setMostrado({ placarCasa: q.placarCasa, placarFora: q.placarFora, narracao: q.narracao, golVisto: golVistoRef.current, numeros: q.numeros });
          }
        }
        const skills = co.consumirSkills();
        if (skills.length) setSkill(skills[skills.length - 1]!);
        // Som: torcida sobe com o perigo, cala na câmera lenta; eventos viram som/vibração.
        for (const e of co.consumirSons()) tocar(e);
        const perto = Math.min(q.bola.x, 105 - q.bola.x);
        // Telas da Rápida (intervalo, pênaltis, fim) por cima: a torcida cala.
        const fora = FASES_FORA_DO_CAMPO.has(canal.ultimo()?.fase ?? 'playing');
        tiqueDoSom(Math.max(tensao / 100, q.cinema ? 0.8 : 0.7 * (1 - Math.min(perto, 40) / 40)), co.escalaDoTempo() < 0.9, real, fora);
        if (co.corteEm !== ultimoCorte) {
          ultimoCorte = co.corteEm;
          const el = corteRef.current;
          if (el && ultimoCorte >= 0) {
            el.style.transition = 'none';
            el.style.opacity = '0.92';
            requestAnimationFrame(() => { el.style.transition = 'opacity 420ms ease-out'; el.style.opacity = '0'; });
          }
        }
        const cinema = !!filme && filme.fase !== 'semCadeia' || q.cinema || ['decisivo', 'lesao', 'expulsao', 'penalti'].includes(canal.ultimo()?.decisao?.tipo ?? '');
        if (cinema !== cinemaAntes) {
          cinemaAntes = cinema;
          const alt = cinema ? '11%' : '0';
          if (faixaCimaRef.current) faixaCimaRef.current.style.height = alt;
          if (faixaBaixoRef.current) faixaBaixoRef.current.style.height = alt;
        }
      };
      raf = requestAnimationFrame(laco);
    });
    // Saiu do campo (fim de jogo, "Sair", troca de página): o som PARA junto.
    return () => { parado = true; tirarEscuta3d(); cancelAnimationFrame(raf); palco.destruir(); m3d?.destruir(); m3dRef.current = null; if (rostosProprios) definirProvedorDigital(null); pararSom(); };
    // fichas/seed fixos durante a partida (o palco remonta numa partida nova)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ao vivo: cada quadro novo é gravado (com o passo em que chegou) e entregue.
  // No filme quem entrega é o laço, no passo gravado.
  useEffect(() => {
    if (!quadro || noFilme) return;
    const co = coreoRef.current;
    if (co) p.gravar?.(montagemRef.current!, co.passos, quadro);
    aplicarRef.current(quadro);
    porPendente(quadro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quadro]);

  const pausado = !!quadro?.pausado;
  const rostosDoBanco = useMemo(() => new Map((p.banco ?? []).map((f) => [f.id, f])), [p.banco]);
  const trocar = (sai: string, entra: string) => {
    canal.responder(`sub:${sai}|${entra}`);
    setEntraEscolhido(null); setSaiEscolhido(null); setSelecionada(null); setPainel(null);
  };
  const fichaDaCasaEm = (clientX: number, clientY: number): string | null => {
    const campo = campoRef.current;
    if (!campo) return null;
    const caixa = campo.getBoundingClientRect();
    const { x, y } = pontoLocal(clientX, clientY, caixa, retrato);
    if (x < 0 || y < 0 || x > (retrato ? caixa.height : caixa.width) || y > (retrato ? caixa.width : caixa.height)) return null;
    // As fichas se mexem: o alvo é o da casa mais perto do dedo (até ~44 px).
    return (m3dRef.current?.emCena ? m3dRef.current.jogadorEm(x, y, 'home', 44) : palcoRef.current?.fichaDoLadoEm(x, y, 'home', 44)) ?? null;
  };
  const foraDoCampo = !noFilme && !!quadro && FASES_FORA_DO_CAMPO.has(quadro.fase);
  const decisao = quadro?.decisao ?? null;
  const gol = quadro?.gol ?? null;
  // As fichas vivas vêm do coreógrafo (quem entrou do banco já está lá).
  const fichaSel = selecionada ? coreoRef.current?.corpos.find((c) => c.f.id === selecionada)?.f : undefined;
  const protagonista = decisao?.protagonista ? coreoRef.current?.corpos.map((c) => c.f).find((f) => f.nome === decisao.protagonista || decisao.protagonista!.startsWith(f.nome)) : undefined;
  useEffect(() => { palcoRef.current?.selecionar(selecionada); }, [selecionada]);
  // Quem vai sair fica marcado no campo enquanto a substituição está aberta.
  useEffect(() => { palcoRef.current?.marcarAlvoDaTroca(painel === 'banco' ? saiEscolhido : null); }, [painel, saiEscolhido]);

  /** Toque no campo → ficha (o palco pode estar girado 90° por CSS). */
  const tocarNoCampo = (e: React.PointerEvent<HTMLDivElement>) => {
    const { x, y } = pontoLocal(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), retrato);
    const id = m3dRef.current?.emCena ? m3dRef.current.jogadorEm(x, y) : palcoRef.current?.fichaEm(x, y) ?? null;
    // Substituição aberta: tocar em alguém da casa no campo = escolher quem SAI.
    if (painel === 'banco') {
      const sai = fichaDaCasaEm(e.clientX, e.clientY);
      if (sai) { setSaiEscolhido(saiEscolhido === sai ? null : sai); return; }
    }
    setSelecionada(id && id !== selecionada ? id : null);
    if (id) setPainel(null);
  };
  const autorDoGol = gol ? coreoRef.current?.corpos.find((c) => c.f.id === gol.actorId)?.f ?? fichas.find((f) => f.id === gol.actorId) : undefined;
  const segmentos = Math.round(((quadro?.momento ?? 50) / 100) * 10);
  const xgDoLance = quadro?.lance?.xg ?? gol?.xg;
  // F7 inovar 5 — O ASSISTENTE ANTES DA DECISÃO: o sussurro (o que se vê no campo, opção por opção) lido UMA vez, quando
  // a decisão chega, das posições do coreógrafo.
  const chaveDoSussurro = decisao?.tipo === 'decisivo' && decisao.duelo ? decisao.chave : null;
  const sussurro = useMemo(() => {
    const co = coreoRef.current;
    if (!chaveDoSussurro || !co || decisao?.tipo !== 'decisivo' || !decisao.duelo) return null;
    const f = frasesDoSussurro(sussurroDaDecisao(co.quadro(1), decisao.duelo, decisao.opcoes.map((o) => o.id)));
    return Object.keys(f).length ? f : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveDoSussurro]);
  // Momento decisivo: a faixa de baixo chama a decisão (o campo congelado não é trava).
  const narracaoMostrada = mostrado.narracao;
  const golNaTela = !!gol && mostrado.golVisto === gol.chave && !(decisao && !noFilme);
  const legenda = decisao?.tipo === 'decisivo' && !noFilme
    ? (sussurro ? `${L('SUA DECISÃO', 'YOUR CALL')} · ${Object.values(sussurro).slice(0, 3).join(' · ')}` : L('SUA DECISÃO ← escolha no painel', 'YOUR CALL ← choose on the left'))
    : narracaoMostrada[0]?.texto.replace(/^\d+'\s*—\s*/, '') ?? '';
  // Toque + vibração quando a decisão chega.
  const decisivoChave = decisao?.tipo === 'decisivo' ? decisao.chave : null;
  useEffect(() => { if (decisivoChave && !noFilme) tocar('alerta'); }, [decisivoChave, noFilme]);
  // Telemetria (Fase 3): a oferta do Mundo Paralelo, uma vez por prova — a base pra comparar quem viu com quem não viu.
  const paraleloOferecido = !noFilme ? quadro?.paralelo?.chave ?? null : null;
  useEffect(() => {
    if (paraleloOferecido) track('mundo_paralelo_oferecido', { minuto: quadro?.minuto ?? 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paraleloOferecido]);

  const jogadaAgora = quadro?.jogada ?? null;
  useEffect(() => {
    const antes = jogadaDoDuelo.current;
    // a posse só conta quando a seguinte começa (o campo já mostrou)
    if (duelo && antes && antes.m !== jogadaAgora?.m) {
      const [n, t] = pontosDoDuelo(antes, duelo);
      if (n || t) setPlacarDuelo((p0) => [p0[0] + n, p0[1] + t]);
    }
    if (jogadaAgora) jogadaDoDuelo.current = jogadaAgora;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jogadaAgora?.m, duelo]);
  const duelos = useMemo(() => duelosPossiveis(fichas, p.ladoDeQuemAssiste ?? 'home'), [fichas, p.ladoDeQuemAssiste]);
  // Oferecido na partida ao vivo, do 1' ao 12', sem nada aberto; some sozinho em 14 s.
  const ofereceDuelo = !noFilme && !duelo && !dueloDispensado && duelos.length > 1 && (quadro?.minuto ?? 0) >= 1 && (quadro?.minuto ?? 0) <= 12 && quadro?.fase === 'playing' && !decisao && !gol && !painel && !fichaSel && !ouro && quadro?.estilo !== undefined;
  useEffect(() => {
    if (!ofereceDuelo) return undefined;
    const t = window.setTimeout(() => setDueloDispensado(true), 14000);
    return () => window.clearTimeout(t);
  }, [ofereceDuelo]);

  /** Todo comando passa por aqui: dado dentro da janela de ouro, o estádio responde. */
  const canalDosComandos = useMemo(() => ({
    ...canal,
    responder: (id: string) => {
      if (/^(estilo|grito|ordem):/.test(id) && ouroRef.current.ate > performance.now()) {
        ouroRef.current.ate = 0;
        setOuro(null);
        respostaRef.current = performance.now();
        tocar('resposta');
        track('janela_de_ouro', { comando: id.split(':')[0]!, minuto: canal.ultimo()?.minuto ?? 0 });
        const el = clarao.current;
        if (el) { el.style.transition = 'none'; el.style.opacity = movimentoReduzido() ? '0.5' : '1'; void el.offsetWidth; /* (sem isto o navegador junta os dois e nada aparece) */ el.style.transition = 'opacity 1600ms ease-out 250ms'; el.style.opacity = '0'; }
      }
      canal.responder(id);
    },
  }), [canal]);

  // Celular em retrato: o palco é sempre horizontal e gira 90° por CSS.
  const larg = retrato ? h : w;
  const alt = retrato ? w : h;
  // maxWidth/maxHeight: o CSS global limita blocos a 100% da tela, o que cortaria o palco girado.
  const estiloPalco: React.CSSProperties = retrato
    ? { width: larg, height: alt, maxWidth: 'none', maxHeight: 'none', transform: `rotate(90deg) translateY(-100%)`, transformOrigin: 'top left' }
    : { width: larg, height: alt, maxWidth: 'none', maxHeight: 'none' };

  const sair = () => { void levantarTela(); p.onSair(); };
  const faixa = 'absolute left-0 right-0 z-[2] flex h-0 items-center justify-center overflow-hidden bg-black transition-[height] duration-500';

  // z-[10000]: acima da comemoração da Rápida (z-[9999]) — no gol o palco mostra o próprio lambe.
  // Portal no <body>: o layout da página anima com transform, e `fixed` dentro
  // de ancestral transformado deixa de ocupar a tela inteira.
  return createPortal(
    <div
      role="dialog"
      aria-label={L('Partida ao vivo em campo', 'Live match on the pitch')}
      ref={raizRef}
      className="fixed left-0 top-0 z-[10000] overflow-hidden bg-asfalto-27 text-papel"
      style={{ ...estiloPalco, visibility: foraDoCampo ? 'hidden' : 'visible' }}
    >

      <div
        className="grid h-full w-full"
        style={{ gridTemplateColumns: `calc(clamp(100px, 18%, 156px) + ${margemEsq}) minmax(0, 1fr) calc(clamp(66px, 8.5%, 92px) + ${margemDir})` }}
      >
        {/* TRILHO ESQUERDO */}
        <aside className="flex min-h-0 flex-col gap-2 overflow-hidden border-r border-linha p-2 font-prova text-[11px]" style={{ paddingLeft: `max(0.5rem, ${margemEsq})` }}>
          <div>
            {/* O RELÓGIO grande (feedback 10/10: tempo no futebol é muito importante). */}
            <div className="flex items-end justify-between gap-1">
              <span className={`font-spray font-black leading-[0.85] text-rua tabular-nums ${emCaos(quadro) ? 'pv-caos ' : ''}${quadro?.acrescimo ? 'text-[32px]' : 'text-[40px]'}`} aria-label={L(`Minuto ${quadro?.minuto ?? 0}`, `Minute ${quadro?.minuto ?? 0}`)}>
                {quadro?.minuto ?? 0}{quadro?.acrescimo ? `+${quadro.acrescimo}` : ''}&prime;
              </span>
              <span className="pb-0.5 font-prova text-[10px] uppercase text-mudo">
                {(quadro?.minuto ?? 0) <= 45 ? L('1º tempo', '1st half') : L('2º tempo', '2nd half')}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
              <span className="font-impact text-[15px] tracking-wide">{siglaCasa}</span>
              <span className="font-spray text-[22px] font-black leading-none text-papel tabular-nums">
                {mostrado.placarCasa} × {mostrado.placarFora}
              </span>
              <span className="font-impact text-[15px] tracking-wide text-suave">{siglaFora}</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <div className="flex gap-[2px]" aria-label={L('Momento da partida', 'Match momentum')}>
                {Array.from({ length: 10 }, (_, i) => (
                  <span key={i} className={`h-1 w-[5px] ${i < segmentos ? 'bg-rua' : 'bg-cal'}`} />
                ))}
              </div>
            </div>
            {duelo && !golNaTela && <PlacarDoDuelo nosso={duelo.nosso.nome} deles={duelo.deles.nome} placar={placarDuelo} />}
            {/* Fase 12 — os números ao vivo (dos lances mostrados + posse do fluxo). */}
            {/* No gol o cabeçalho recolhe: o lambe ocupa o trilho. */}
            {mostrado.numeros && !golNaTela && !painel && <NumerosNoTrilho n={mostrado.numeros} />}
          </div>

          {noFilme && <span className="self-start bg-cal px-1.5 py-0.5 font-prova text-[11px] text-asfalto-27">{L('Filme', 'Film')}</span>}
          {!golNaTela && !painel && <SkillNoTrilho skill={skill} />}
          {decisao && !noFilme ? (
            <PainelDecisao decisao={decisao} protagonista={protagonista} onResponder={canal.responder} sussurro={sussurro ?? undefined} />
          ) : ofereceDuelo ? (
            <EscolhaDoDuelo duelos={duelos} onDispensar={() => setDueloDispensado(true)} onEscolher={(id) => { const d = duelos.find((x) => x.id === id); if (d) { setDuelo(d); jogadaDoDuelo.current = jogadaAgora; track('duelo_escolhido', { qual: id }); } }} />
          ) : ouro && !painel && !gol && !fichaSel ? (
            <JanelaDeOuro key={ouro.chave} comBola={ouro.comBola} atual={quadro?.estilo} onMandar={(id) => canalDosComandos.responder(`estilo:${id}`)} />
          ) : gol && mostrado.golVisto === gol.chave ? (
            <LambeDoGol quadro={quadro ? { ...quadro, placarCasa: mostrado.placarCasa, placarFora: mostrado.placarFora } : quadro} autor={autorDoGol} nome={gol.nome} />
          ) : painel === 'telaCheia' ? (
            <div className="flex min-h-0 flex-col gap-2 overflow-y-auto border-t border-linha pt-2 font-prova text-[11px] leading-snug text-papel">
              <span className="self-start -rotate-2 bg-rua px-1.5 font-impact text-[14px] text-asfalto-27">{L('Tela cheia', 'Full screen')}</span>
              <p>{L('No iPhone, o Safari não deixa site nenhum esconder as barras. O jogo instalado abre sem elas:', 'On iPhone, Safari never hides its bars for websites. The installed game opens without them:')}</p>
              <ol className="flex flex-col gap-1">
                <li><b className="text-rua">1</b> {L('Toque em Compartilhar', 'Tap Share')} <span aria-hidden>⎙</span></li>
                <li><b className="text-rua">2</b> {L('Adicionar à Tela de Início', 'Add to Home Screen')}</li>
                <li><b className="text-rua">3</b> {L('Abra o OLEFOOT pelo ícone', 'Open OLEFOOT from the icon')}</li>
              </ol>
              <button type="button" onClick={() => setPainel(null)} className="self-start border border-linha bg-concreto px-2 py-1 text-papel">{L('Entendi', 'Got it')}</button>
            </div>
          ) : painel === 'camera' ? (
            <PainelCamera
              fichas={coreoRef.current?.corpos.map((c) => c.f) ?? fichas}
              seguindo={seguindo}
              onSeguir={(id) => { setSeguindo(id); setPainel(null); }}
              onFechar={() => setPainel(null)}
            />
          ) : painel === 'tatica' && !noFilme ? (
            <PainelTatica
              atual={quadro?.estilo}
              onEscolher={(id) => canalDosComandos.responder(`estilo:${id}`)}
              onFechar={() => setPainel(null)}
              minuto={quadro?.minuto}
              grito={quadro?.grito}
              gritoLivreEm={quadro?.gritoLivreEm}
              onGritar={quadro?.gritoLivreEm !== undefined ? (id) => canalDosComandos.responder(`grito:${id}`) : undefined}
            />
          ) : painel === 'banco' && quadro?.banco ? (
            <PainelSubstituicao
              emCampo={coreoRef.current?.corpos.filter((c) => c.f.lado === 'home').map((c) => c.f) ?? []}
              banco={quadro.banco}
              rostos={rostosDoBanco}
              restantes={quadro.subsRestantes ?? 0}
              sai={saiEscolhido}
              entra={entraEscolhido}
              onSai={(id) => setSaiEscolhido(saiEscolhido === id ? null : id)}
              onEntra={(id) => setEntraEscolhido(entraEscolhido === id ? null : id)}
              onTrocar={() => { if (saiEscolhido && entraEscolhido) trocar(saiEscolhido, entraEscolhido); }}
              onFechar={() => { setPainel(null); setEntraEscolhido(null); setSaiEscolhido(null); }}
            />
          ) : fichaSel ? (
            <CartaoFicha
              f={fichaSel}
              onFechar={() => setSelecionada(null)}
              ordem={noFilme ? undefined : quadro?.ordens?.[fichaSel.id]}
              onOrdem={quadro?.ordens && !noFilme ? (id) => canalDosComandos.responder(`ordem:${fichaSel.id}:${id}`) : undefined}
              seguindo={seguindo === fichaSel.id}
              onSeguir={() => { setSeguindo(seguindo === fichaSel.id ? null : fichaSel.id); setSelecionada(null); }}
              onSubstituir={!noFilme && quadro?.banco?.length && (quadro.subsRestantes ?? 0) > 0
                ? () => { setSaiEscolhido(fichaSel.id); setEntraEscolhido(null); setPainel('banco'); }
                : undefined}
            />
          ) : pausado && !noFilme && !paraleloNaTela ? (
            <PainelPrancheta leitura={leitura} onVoltar={() => canal.responder('retomar')} />
          ) : (
            <>
              {quadro?.paralelo && !noFilme && !paralelosVistos.has(quadro.paralelo.chave) && !paraleloNaTela && (
                <button
                  type="button"
                  onClick={() => {
                    const co = coreoRef.current;
                    const pedido = quadro.paralelo;
                    if (!co || !pedido) return;
                    setParalelosVistos((v) => new Set(v).add(pedido.chave));
                    track('mundo_paralelo_visto', { minuto: quadro.minuto, causa: pedido.prova.causa.tipo });
                    const par = encenarParalelo(co.corpos.map((c) => c.f), formacaoCasa, formacaoFora, seed, pedido.prova);
                    if (!par) return;
                    canal.responder('pausar');
                    paraleloPedidoRef.current = par;
                    setParaleloNaTela(pedido.chave);
                  }}
                  className="self-stretch border-l-[3px] border-rua bg-concreto px-2 py-1.5 text-left font-prova text-[11px] leading-snug text-papel"
                >
                  <span className="block font-impact text-[14px] uppercase leading-tight text-rua">{L('E se eu não tivesse mandado?', 'What if I hadn’t called it?')}</span>
                  <span className="block text-mudo">{L(`Mundo paralelo · sem ${quadro.paralelo.rotulo}`, `Parallel world · without ${quadro.paralelo.rotulo}`)}</span>
                </button>
              )}
              {paraleloNaTela && (
                <p className="font-prova text-[11px] leading-snug text-cal">
                  {L('O mesmo jogo, os mesmos dados — sem o seu comando. O jogo de verdade espera.', 'Same match, same dice — without your call. The real match is waiting.')}
                </p>
              )}
              <Narracao quadro={quadro ? { ...quadro, narracao: mostrado.narracao } : quadro} />
            </>
          )}
        </aside>

        {/* CENTRO — só o campo (+ faixas de cinema nos lances grandes) */}
        <div className="relative min-w-0 overflow-hidden">
          <div ref={campoRef} onPointerDown={tocarNoCampo} className="absolute inset-0 cursor-pointer transition-[filter] duration-200" />
          {seloNo3d && !noFilme && (
            <div role="status" className="pointer-events-none absolute left-1/2 top-[18%] z-[5] -translate-x-1/2 -rotate-2 bg-rua px-3 py-1 font-impact text-[clamp(16px,2.6vh,24px)] leading-tight text-asfalto-27 shadow-[4px_4px_0_var(--color-asfalto-27)]">{seloNo3d}</div>
          )}
          {!avisoDaCabine && visao === 'cabine' && !cabinePronta && p.momentos3d && !sem3d && (
            <div role="status" className="pointer-events-none absolute left-1/2 top-2 z-[5] -translate-x-1/2 bg-rua px-2 py-1 font-prova text-[11px] text-asfalto-27">{L('Cabine 3D carregando… o jogo segue no campo até ela abrir', '3D booth loading… the match goes on in 2D until it opens')}</div>
          )}
          {avisoDaCabine && (
            <div role="status" className="pointer-events-none absolute left-1/2 top-2 z-[5] -translate-x-1/2 bg-asfalto-27 px-2 py-1 font-prova text-[11px] text-papel">{avisoDaCabine}</div>
          )}
          <div ref={corteRef} className="pointer-events-none absolute inset-0 z-[4] bg-black opacity-0" />
          {/* ETAPA 5 — a PONTE entre os lances (Relâmpago/Estendido): o relógio corre sob o cartão; a imagem volta pela vinheta. */}
          {!noFilme && (
            <PonteNoCampo
              ativa={quadro?.diretor?.tipo === 'ponte' && quadro.fase === 'playing' && !quadro.gol && !golNaTela}
              minuto={quadro?.minuto ?? 0}
              acrescimo={quadro?.acrescimo}
              siglaCasa={siglaCasa}
              siglaFora={siglaFora}
              placarCasa={mostrado.placarCasa}
              placarFora={mostrado.placarFora}
              numeros={mostrado.numeros}
              fala={narracaoMostrada[0]?.texto}
            />
          )}
          {/* A resposta do estádio: moldura acesa em volta do campo (não cobre o jogo). */}
          <div ref={clarao} aria-hidden className="pointer-events-none absolute inset-0 z-[3] opacity-0" style={{ boxShadow: 'inset 0 0 0 4px var(--color-rua), inset 0 0 70px 10px color-mix(in srgb, var(--color-rua) 55%, transparent)' }} />
          {contagem != null && !noFilme && (
            <div className="pointer-events-none absolute inset-0 z-[3] flex flex-col items-center justify-center gap-2">
              <span
                key={contagem}
                className="bg-rua px-6 font-impact text-[clamp(72px,18vh,160px)] leading-none text-asfalto-27 shadow-[6px_6px_0_var(--color-asfalto-27)]"
                style={{ animation: 'pv-contagem 1s ease-out forwards' }}
              >
                {contagem}
              </span>
              <span className="-rotate-2 bg-asfalto-27 px-2 font-prova text-[11px] uppercase tracking-[0.2em] text-cal">{L('Bola no centro', 'Kick-off')}</span>
            </div>
          )}
          {seguindo && (
            <button
              type="button"
              onClick={() => setSeguindo(null)}
              className="absolute left-2 top-2 z-[3] -rotate-2 bg-rua px-2 py-0.5 font-prova text-[11px] text-asfalto-27"
            >
              {L('Câmera do Craque', 'Star Cam')} · {coreoRef.current?.corpos.find((c) => c.f.id === seguindo)?.f.nome ?? ''} ✕
            </button>
          )}
          <div ref={faixaCimaRef} className={`${faixa} top-0`}>
            <span ref={replayRef} className="absolute left-3 -rotate-3 bg-rua px-2 font-impact text-[16px] leading-tight text-asfalto-27 opacity-0 transition-opacity">REPLAY</span>
            {xgDoLance != null && xgDoLance > 0 && (
              <span className="font-prova text-[11px] text-cal">{chance(xgDoLance)} · xG {xgDoLance.toFixed(2).replace('.', ',')}</span>
            )}
          </div>
          <div ref={faixaBaixoRef} className={`${faixa} bottom-0`}>
            <span className="truncate px-3 font-prova text-[12px] text-cal">{legenda}</span>
          </div>
        </div>

        {/* TRILHO DIREITO — comandos de assistir.
            REVISÃO 23/12 (fundador: revisão dos botões): eram até 12 botões de 34 px numa tela de 390 — Pular e Sair só
            rolando. Agora 7 fixos de 44 px (tamanho de dedo) e o resto no "Mais". Câmera virou UM botão (2D → 3D → TV);
            "Sair" (que levava ao Classic com o jogo correndo) foi pro Mais, longe do Pular, com o nome do que faz.
            Voz e Som travados ("em breve") não ocupam lugar. */}
        <aside className="flex min-h-0 flex-col items-stretch gap-1 overflow-y-auto border-l border-linha p-1 [justify-content:safe_center]" style={{ paddingRight: `max(0.25rem, ${margemDir})` }}>
          {!maisAberto ? (
            <>
              {noFilme ? (
                <Botao ativo={painel === 'camera' || !!seguindo} onClick={() => { setPainel(painel === 'camera' ? null : 'camera'); setSelecionada(null); }}>{L('Câmera', 'Camera')}</Botao>
              ) : com3d ? (
                <Botao ativo={visao === 'cabine'} onClick={proximaCamera} rotulo={L(`Câmera: ${nomeDaCamera}. Tocar troca`, `Camera: ${nomeDaCamera}. Tap to switch`)}>
                  <span className="text-[8px] uppercase leading-none tracking-[0.1em] opacity-70">{L('Câmera', 'Camera')}</span>
                  <span className="font-impact text-[14px] leading-none">{nomeDaCamera}</span>
                </Botao>
              ) : null}
              {!noFilme && (
                <Botao ativo={painel === 'tatica'} onClick={() => { setPainel(painel === 'tatica' ? null : 'tatica'); setSelecionada(null); }}>{L('Tática', 'Tactics')}</Botao>
              )}
              {quadro?.banco && !noFilme && (
                <Botao ativo={painel === 'banco'} onClick={() => { setPainel(painel === 'banco' ? null : 'banco'); setSelecionada(null); setSaiEscolhido(null); setEntraEscolhido(null); }}>
                  {L('Trocas', 'Subs')} {quadro.subsRestantes ?? 0}
                </Botao>
              )}
              {quadro?.pausado !== undefined && !noFilme && (
                <Botao ativo={pausado} onClick={() => canal.responder(pausado ? 'retomar' : 'pausar')} rotulo={pausado ? L('Voltar ao jogo', 'Back to the match') : L('Pausar na prancheta', 'Pause on the tactics board')}>
                  {pausado ? L('▶ Jogo', '▶ Play') : L('⏸ Prancheta', '⏸ Board')}
                </Botao>
              )}
              <Botao
                onClick={() => p.onVelocidade(velocidade === 1 ? 2 : velocidade === 2 ? 4 : 1)}
                rotulo={L(`Velocidade ${velocidade}×`, `Speed ${velocidade}×`)}
              >
                <span className="font-impact text-[15px] leading-none">{velocidade}×</span>
                {velNaHora < velocidade && <span className="leading-none text-rua">{L('lance 1×', 'play 1×')}</span>}
                {velNaHora > velocidade && <span className="leading-none text-rua">{L(`acelerado ${velNaHora}×`, `fast ${velNaHora}×`)}</span>}
              </Botao>
              <Botao ativo={pulando} onClick={() => { pularFilmeRef.current = true; p.onPular(); }}>{pulando ? L('Pulando…', 'Skipping…') : L('Pular ▸', 'Skip ▸')}</Botao>
              {noFilme && (
                <Botao onClick={sair}>
                  <span aria-hidden className="text-[13px] leading-none">✕</span>
                  {L('Sair', 'Leave')}
                </Botao>
              )}
              <Botao onClick={() => setMaisAberto(true)} rotulo={L('Mais opções', 'More options')}>
                <span aria-hidden className="text-[15px] leading-none">⋯</span>
                {L('Mais', 'More')}
              </Botao>
            </>
          ) : (
            <>
              <Botao onClick={() => setMaisAberto(false)} rotulo={L('Voltar aos comandos', 'Back to the controls')}>
                <span aria-hidden className="text-[13px] leading-none">←</span>
                {L('Voltar', 'Back')}
              </Botao>
              {!noFilme && (
                <Botao onClick={() => p.onModo(modo === 'relampago' ? 'estendido' : modo === 'estendido' ? 'completa' : 'relampago')} rotulo={L('Modo de assistir', 'Viewing mode')}>
                  <span className="text-[8px] uppercase leading-none tracking-[0.1em] opacity-70">{L('Ritmo', 'Pace')}</span>
                  {modo === 'relampago' ? L('Relâmpago', 'Flash') : modo === 'estendido' ? L('Estendido', 'Extended') : L('Completa', 'Full')}
                </Botao>
              )}
              {/* SAIR DA TELA CHEIA (10/12, pedido do fundador): na tela cheia o botão "Tela" sumia e não havia como voltar. */}
              {telaCheia && podeTelaCheia() && (
                <Botao onClick={() => { void levantarTela(); setMaisAberto(false); }} rotulo={L('Sair da tela cheia', 'Exit full screen')}>
                  <span aria-hidden className="text-[14px] leading-none">⤡</span>
                  {L('Janela', 'Window')}
                </Botao>
              )}
              {ofereceTelaCheia && (
                <Botao ativo={painel === 'telaCheia'} onClick={() => { pedirTelaCheia(); setMaisAberto(false); }} rotulo={L('Tela cheia', 'Full screen')}>
                  <span aria-hidden className="text-[14px] leading-none">⛶</span>
                  {L('Tela', 'Full')}
                </Botao>
              )}
              {/* COMANDO DE VOZ (protótipo 14/10) e SOM: só aparecem quando liberados (VOZ_LIBERADA / SOM_LIBERADO). */}
              {VOZ_LIBERADA && !noFilme && quadro?.subsRestantes !== undefined && (
                <BotaoDeVoz canal={canalDosComandos} quadro={quadro} corpos={() => coreoRef.current?.corpos.map((c) => c.f) ?? fichas} som={som} />
              )}
              {SOM_LIBERADO && (
                <Botao ativo={som} onClick={() => { if (som) { desligarSom(); setSom(false); } else setSom(ligarSom()); }} rotulo={L('Som', 'Sound')}>
                  {som ? L('Som ●', 'Sound ●') : L('Som ○', 'Sound ○')}
                </Botao>
              )}
              {!noFilme && (
                <Botao onClick={sair} rotulo={L('Ver a partida no painel Classic (o jogo continua)', 'Watch in the Classic panel (the match goes on)')}>
                  <span aria-hidden className="text-[13px] leading-none">▤</span>
                  {L('Classic', 'Classic')}
                </Botao>
              )}
            </>
          )}
        </aside>
      </div>

      {/* CARD DO GOL (29/11): cobre o palco todo (trilhos + campo), no lugar do close no rosto. */}
      {cardDoGol && gol && (
        <CardDoGol
          key={cardDoGol.chave}
          nosso={p.ladoDeQuemAssiste ?? 'home'}
          dados={{
            chave: cardDoGol.chave,
            autor: autorDoGol,
            nome: gol.nome,
            lado: gol.lado,
            minuto: quadro?.minuto ?? 0,
            placarCasa: mostrado.placarCasa,
            placarFora: mostrado.placarFora,
            siglaCasa,
            siglaFora,
            xg: gol.xg,
          }}
          autoMs={noFilme ? 5000 : CARD_DO_GOL_MS[modo]}
          onVoltar={() => acoesDoCardRef.current?.voltar()}
          onReplay={cardDoGol.comReplay ? () => acoesDoCardRef.current?.replay() : undefined}
        />
      )}
    </div>,
    document.body,
  );
}
