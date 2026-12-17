/**
 * MOMENTOS 3D — Fase 4: o 3D DENTRO da Partida Viva (/match/ao-vivo).
 *
 * O palco 2D (PixiJS) continua sendo o dono da partida: tempo, câmera lenta,
 * congelamento do gol, replay, giz, respostas pelo canal. Nos MOMENTOS (os
 * lances que podem virar gol + os extras de momentos3d.ts) este controle cobre
 * o campo com o palco 3D, que desenha O MESMO quadro que o 2D desenharia — e o
 * 2D para de desenhar enquanto isso. Nada aqui decide jogo nem placar.
 *
 * Abre com o MERGULHO (de cima, como o 2D) e sai com um esmaecer quando o lance
 * termina, ou quando o 2D começa o giz da jogada (o giz é do 2D).
 */
import { SELO_DO_COMANDO, type QuadroAoVivo } from '@/partidaViva/tipos';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import { Palco3D, type CoresDoTime, type ResumoDoMomento } from './palco3d';
import { futurosDaDecisao, lerEspaco, lerLinha, type Futuro } from '@/partidaViva/leitura';
import { COR_DO_FUTURO } from './leitura3d';
import { VigiaDaCabine, chaveDoMomento } from './momentos3d';

/** Cores dos dois times no 3D: a casa veste a camisa do clube; o visitante, a cor que contrasta. */
export function coresDoConfronto(camisa?: { primaria: string; calcao: string }): { home: CoresDoTime; away: CoresDoTime } {
  const home = camisa ? { camisa: camisa.primaria, calcao: camisa.calcao } : { camisa: '#e9e4d8', calcao: '#c8102e' };
  const azul = { camisa: '#1f4fbf', calcao: '#ffffff' }, vermelho = { camisa: '#c8102e', calcao: '#111111' };
  const rgb = (h: string) => { const n = parseInt(h.replace('#', '').padEnd(6, '0').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const; };
  const dist = (a: string, b: string) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  return { home, away: dist(home.camisa, azul.camisa) < 140 ? vermelho : azul };
}

export interface EstadoDoFilme2D {
  fase: 'espera' | 'replay' | 'giz' | 'semCadeia' | 'paralelo' | 'card'; progresso: number; lado: 'home' | 'away';
  /** Onde a bola está (z, 0–68) quando o replay troca a beira do campo pela câmera de trás do gol. */
  zDaBeira?: number;
}

export interface QuadroDoMomento {
  q: QuadroDoPalco;
  /** Segundos reais desde o último quadro. */
  real: number;
  /** Segundos de JOGO andados neste quadro (velocidade × câmera lenta × congelado). */
  dtJogo: number;
  tJogo: number;
  ultimo: QuadroAoVivo | null;
  filme: EstadoDoFilme2D | null;
  /** O coreógrafo avisou que a bola entrou neste quadro. */
  golEntrou: boolean;
  /** O coreógrafo não tem nada encenando (fila vazia, bola parada no pé). */
  calmo: boolean;
  /** O duelo da partida escolhido pelo manager. */
  duelo?: { nosso: string; deles: string } | null;
  /** Minuto do caos (0–1). */
  caos?: number;
  /** Mapa de tensão da partida (0–100): o mesmo do som e da janela de ouro. */
  tensao?: number;
}

/**
 * O PALCO ADIANTADO (24/11): montar os atletas custa ~19 s de trava (ler 2 arquivos, redirecionar 30 clipes, compilar
 * os shaders, o primeiro desenho). Feito com o campo aberto, isso travava os primeiros minutos da partida. Agora o
 * palco nasce na tela de entrada (procurando adversário, plano, entrada dos times), num berço fora da tela, e o apito
 * espera por ele (`palco3dPronto`). Quando o campo abre, `Momentos3DNaPartida` só muda o palco de lugar.
 */
let adiantado: { palco: Palco3D; chave: string; berco: HTMLDivElement } | null = null;
/** O palco desta partida (adiantado ou não), pra tela de entrada saber se o apito pode sair. */
let daPartida: Palco3D | null = null;

export function prepararPalco3d(cores: { home: CoresDoTime; away: CoresDoTime }): void {
  if (adiantado || daPartida) return;
  const berco = document.createElement('div');
  Object.assign(berco.style, { position: 'fixed', left: '-10000px', top: '0', width: '960px', height: '540px', visibility: 'hidden', pointerEvents: 'none' });
  document.body.appendChild(berco);
  const palco = new Palco3D(berco, cores, 10);
  adiantado = { palco, chave: JSON.stringify(cores), berco };
  daPartida = palco;
}

/** Os atletas já carregaram e aqueceram? (Sem palco em preparo: sim — não há o que esperar.) */
export function palco3dPronto(): boolean {
  return !daPartida || daPartida.prontoPraCena;
}

/** Saiu da tela da partida sem o campo ter pego o palco adiantado: desmonta. */
export function descartarPalco3d(): void {
  if (!adiantado) return;
  if (daPartida === adiantado.palco) daPartida = null;
  adiantado.palco.destruir();
  adiantado.berco.remove();
  adiantado = null;
}

/**
 * S6 (Match Director 2.0) — O MEDIDOR: `?medir=1` na URL (fica lembrado; `?medir=0` desliga) mostra no canto do 3D
 * o nível de qualidade, o tempo de quadro (P95 do momento) e, no fim de cada momento, o resumo dele. Os últimos 20
 * resumos ficam em localStorage `olefoot:3d:medidas` (pra o fundador mandar o número do celular).
 */
function medidorLigado(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const p = new URLSearchParams(window.location.search).get('medir');
    if (p === '1' || p === '0') localStorage.setItem('olefoot:3d:medir', p);
    return (p ?? localStorage.getItem('olefoot:3d:medir')) === '1';
  } catch { return false; }
}
function guardarResumo(r: ResumoDoMomento): void {
  try {
    const k = 'olefoot:3d:medidas';
    const lista = JSON.parse(localStorage.getItem(k) ?? '[]') as unknown[];
    lista.push({ ...r, em: new Date().toISOString(), aparelho: navigator.userAgent.slice(0, 120) });
    localStorage.setItem(k, JSON.stringify(lista.slice(-20)));
  } catch { /* sem storage: fica só no console */ }
}

export class Momentos3DNaPartida {
  private palco: Palco3D;
  private camada: HTMLDivElement;
  private painel: HTMLDivElement | null = null;
  private painelDesde = 0;
  private ativo = false;
  /** A cabine no jogo corrido (o botão Cabine/Campo). */
  cabine = false;
  /** O aparelho não aguentou a cabine: quem montou volta pro campo e avisa. */
  /** Tocou na etiqueta de uma opção, no campo. */
  aoEscolher: ((id: string) => void) | null = null;
  aoNaoAguentar: (() => void) | null = null;
  private vigia = new VigiaDaCabine();
  private ultimoQuadro: QuadroDoPalco | null = null;
  private sairJa = false;
  private etiquetas: HTMLDivElement[] = [];
  private medidor: ResizeObserver | null = null;
  private calmoHa = 0;
  private sobraHa = 0;
  private decisaoVista: string | null = null;
  private golAberto = false;
  /** Lances/gols já mostrados (o quadro do 2D ainda os carrega uns instantes depois do fim). */
  private encerrados = new Set<string>();

  constructor(host: HTMLElement, cores: { home: CoresDoTime; away: CoresDoTime }, private extras: ReadonlySet<string>) {
    this.camada = document.createElement('div');
    Object.assign(this.camada.style, { position: 'absolute', inset: '0', opacity: '0', transition: 'opacity 380ms ease', pointerEvents: 'none', zIndex: '1', visibility: 'hidden' });
    host.appendChild(this.camada);
    if (adiantado && adiantado.chave === JSON.stringify(cores)) {
      // O palco já vinha carregando desde a tela de entrada: só muda de lugar.
      this.palco = adiantado.palco;
      this.palco.mudarDeCasa(this.camada);
      adiantado.berco.remove();
      adiantado = null;
    } else {
      descartarPalco3d();
      this.palco = new Palco3D(this.camada, cores, 10);
    }
    for (let i = 0; i < 5; i++) {
      const e = document.createElement('div');
      Object.assign(e.style, { position: 'absolute', left: '0', top: '0', padding: '1px 6px', font: '700 11px/1.35 Inter, system-ui, sans-serif', whiteSpace: 'nowrap', display: 'none', willChange: 'transform' });
      // na decisão a etiqueta é o botão da opção (no celular o trilho só mostra a primeira sem rolar)
      e.addEventListener('pointerdown', (ev) => { const id = e.dataset.opcao; if (id) { ev.stopPropagation(); ev.preventDefault(); this.aoEscolher?.(id); } });
      this.camada.appendChild(e);
      this.etiquetas.push(e);
    }
    // O campo muda de tamanho depois de montado (trilhos, barras do navegador): o desenho acompanha.
    if (typeof ResizeObserver !== 'undefined') { this.medidor = new ResizeObserver(() => this.palco.redimensionar()); this.medidor.observe(this.camada); }
    daPartida = this.palco;
    this.palco.diretor.externo = true;
    this.palco.diretor.cardNoGol = true;
    if (medidorLigado()) {
      this.painel = document.createElement('div');
      Object.assign(this.painel.style, {
        position: 'absolute', left: '8px', top: '8px', zIndex: '3', pointerEvents: 'none', padding: '6px 8px', borderRadius: '6px',
        background: 'rgba(0,0,0,0.62)', color: '#fff', font: '11px/1.35 ui-monospace, Menlo, monospace', whiteSpace: 'pre',
      });
      host.appendChild(this.painel);
    }
  }

  private mostrarMedida(texto: string): void { if (this.painel) this.painel.textContent = texto; }

  get emCena(): boolean { return this.ativo; }
  /** O 3D está mostrando um MOMENTO (a cabine no jogo corrido é 3D, mas não é momento). */
  get emMomento(): boolean { return this.ativo && (!this.cabine || this.golAberto); }

  /**
   * O 3D só entra com os atletas prontos: entrar antes mostrava o lance com o corpo leve (boneco de blocos).
   * A decisão do manager espera (entra no 3D assim que carregar); gol e lance já em andamento ficam no 2D.
   */
  private quer3d(f: QuadroDoMomento): boolean {
    const quer = this.pede3d(f);
    if (!quer || this.ativo || this.palco.prontoPraCena) return quer;
    const u = f.ultimo;
    if (u?.gol) this.encerrados.add(u.gol.chave);
    if (u?.lance && !u.decisao) this.encerrados.add(chaveDoMomento(u.lance));
    return false;
  }

  private pede3d(f: QuadroDoMomento): boolean {
    const u = f.ultimo;
    if (f.filme?.fase === 'giz' || f.filme?.fase === 'paralelo') return false;
    if (f.filme) return true;
    // A prancheta é desenho do campo 2D; com a cabine aberta, o resto do jogo é 3D.
    if (this.cabine) return !u?.pausado;
    if (u?.decisao?.tipo === 'decisivo' || u?.decisao?.tipo === 'penalti') return !this.encerrados.has(u.decisao.chave);
    if (u?.gol && !this.encerrados.has(u.gol.chave)) return true;
    if (u?.lance && (this.extras.has(chaveDoMomento(u.lance)) || u.lance.decisivo || u.lance.penalti)) return !this.encerrados.has(chaveDoMomento(u.lance));
    return false;
  }

  private entrar(comGol: boolean): void {
    this.ativo = true;
    this.calmoHa = 0;
    this.sobraHa = 0;
    this.palco.diretor.reiniciar(comGol);
    this.palco.redimensionar();
    this.palco.iniciarMomento();
    // 'inherit', nunca 'visible': no intervalo e nos pênaltis o palco inteiro fica escondido, e 'visible' furava isso (a
    // cabine cobria o painel do intervalo).
    this.camada.style.visibility = 'inherit';
    this.camada.style.opacity = '1';
  }

  /** Cabine: o lance acabou, mas o 3D fica — fecha só o roteiro do gol/decisão. */
  private virarPagina(u: QuadroAoVivo | null): void {
    if (u?.gol) this.encerrados.add(u.gol.chave);
    if (u?.decisao) this.encerrados.add(u.decisao.chave);
    this.golAberto = false;
    this.palco.diretor.fimDoGol();
  }

  /** Nomes por cima do campo: quem está com a bola, quem recebe e as fitas do lance (o 2D mostra isso nas fichas). */
  private etiquetar(q: QuadroDoPalco, filme: boolean): void {
    let n = 0;
    const postas: { x: number; y: number }[] = [];
    const por = (x: number, h: number, z: number, texto: string, forte: boolean, peso: string) => {
      const e = this.etiquetas[n];
      const p = e && texto ? this.palco.naTela(x, h, z) : null;
      if (!e || !p) return;
      n++;
      // duas etiquetas no mesmo lugar: a segunda sobe
      for (const o of postas) if (Math.abs(o.x - p.x) < 74 && Math.abs(o.y - p.y) < 19) p.y = o.y - 20;
      postas.push(p);
      if (e.textContent !== texto) e.textContent = texto;
      e.style.display = 'block';
      e.style.background = forte ? 'var(--color-rua, #f2e61e)' : 'rgba(8,10,14,0.78)';
      e.style.color = forte ? '#101010' : '#f4f1ea';
      e.style.fontSize = peso;
      e.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
    };
    if (!filme && !this.palco.diretor.emDecisao()) {
      const d = q.dono ? q.jogadores.find((j) => j.f.id === q.dono!.id) : null;
      if (d) por(d.x, 2.7, d.z, d.f.nome, d.f.lado === 'home', '12px');
      const r = q.recebe && q.recebe.id !== q.dono?.id ? q.jogadores.find((j) => j.f.id === q.recebe!.id) : null;
      if (r) por(r.x, 2.7, r.z, r.f.nome, false, '11px');
      // (o selo do comando não vira etiqueta: o palco o mostra grande — PartidaVivaPalco)
      for (const f of q.fitas.filter((x) => !SELO_DO_COMANDO.test(x.texto)).slice(-2)) if (f.texto !== d?.f.nome && f.texto !== r?.f.nome) por(f.x, 4.6, f.z, f.texto, f.forte, '13px');
    } else if (!filme) {
      for (const f of q.fitas.filter((x) => !SELO_DO_COMANDO.test(x.texto)).slice(0, 3)) por(f.x, 2.9, f.z, f.texto, f.forte, '12px');
    }
    for (const e of this.etiquetas) if (e.dataset.opcao) { delete e.dataset.opcao; e.removeAttribute('role'); Object.assign(e.style, { pointerEvents: 'none', cursor: '', padding: '1px 6px' }); }
    for (let i = n; i < this.etiquetas.length; i++) this.etiquetas[i]!.style.display = 'none';
  }

  /** As opções da decisão na ponta de cada caminho (a cor liga a etiqueta à fita). */
  private etiquetarFuturos(fs: Futuro[], opcoes: readonly { id: string; rotulo: string }[]): void {
    const postas: { x: number; y: number }[] = [];
    this.etiquetas.forEach((e, i) => {
      const x = fs[i], p = x ? this.palco.naTela(x.fim.x, 1.9 + x.alto, x.fim.z, true) : null;
      if (!x || !p) { e.style.display = 'none'; return; }
      // (na defesa os três caminhos terminam no mesmo rival: as etiquetas empilham em vez de se cobrir)
      p.x = Math.max(60, Math.min(this.palco.tela.w - 60, p.x));
      for (let k = 0; k < 3; k++) for (const o of postas) if (Math.abs(o.x - p.x) < 118 && Math.abs(o.y - p.y) < 44) p.y = o.y - 46;
      p.y = Math.max(this.palco.tela.h * 0.11 + 50, p.y);   // (abaixo da faixa de cinema, que cobriria o toque)
      postas.push({ x: p.x, y: p.y });
      const texto = `${i + 1} ${opcoes.find((o) => o.id === x.id)?.rotulo ?? x.id}`;
      if (e.textContent !== texto) e.textContent = texto;
      e.style.display = 'block'; e.style.background = COR_DO_FUTURO[i] ?? '#f4f1ea'; e.style.color = '#101010'; e.style.fontSize = '13px';
      e.style.pointerEvents = 'auto'; e.style.cursor = 'pointer'; e.style.padding = '14px 13px'; e.dataset.opcao = x.id; e.setAttribute('role', 'button');
      e.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
    });
  }

  /** O jogador da ponta do dedo (px da camada), com a cabine na tela. */
  jogadorEm(x: number, y: number, lado?: 'home' | 'away', raio = 26): string | null {
    let melhor: string | null = null, md = raio;
    for (const j of this.ultimoQuadro?.jogadores ?? []) {
      if (lado && j.f.lado !== lado) continue;
      const p = this.palco.naTela(j.x, 0.95, j.z);
      if (!p) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < md) { md = d; melhor = j.f.id; }
    }
    return melhor;
  }

  /** Desliga a cabine: o 3D sai na hora se nada do momento o pede. */
  definirCabine(sim: boolean): void { this.sairJa = this.cabine && !sim; this.cabine = sim; this.vigia.zerar(); }
  /** 16/12: a câmera do 3D no jogo corrido — 'cabine' (a de sempre) ou 'tv' (de longe). */
  definirCamera(v: 'cabine' | 'tv'): void { this.palco.diretor.visao = v; }

  private sair(u: QuadroAoVivo | null): void {
    if (u?.gol) this.encerrados.add(u.gol.chave);
    if (u?.lance) this.encerrados.add(chaveDoMomento(u.lance));
    if (u?.decisao) this.encerrados.add(u.decisao.chave);
    this.ativo = false;
    this.golAberto = false;
    this.decisaoVista = null;
    this.palco.diretor.fimDoGol();
    const r = this.palco.fimDoMomento();
    if (r) {
      if (import.meta.env.DEV || this.painel) console.info('[3d] momento:', JSON.stringify(r));
      guardarResumo(r);
      this.mostrarMedida(`MOMENTO 3D\nP50 ${r.p50ms} ms · P95 ${r.p95ms} ms\n${r.fps} fps · nível ${r.nivel}${r.desceu ? ` (desceu ${r.desceu}×)` : ''}\npr ${r.pixelRatio} · ${r.largura}×${r.altura}`);
    }
    this.camada.style.opacity = '0';
    window.setTimeout(() => { if (!this.ativo) this.camada.style.visibility = 'hidden'; }, 400);
  }

  /** Um quadro do laço do 2D. Devolve true se o 3D desenhou (o 2D pode pular o desenho). */
  quadro(f: QuadroDoMomento): boolean {
    if (this.palco.mixamo && f.ultimo) this.palco.mixamo.minuto = f.ultimo.minuto;   // suor e barro do corpo
    const quer = this.quer3d(f);
    if (quer && !this.ativo) this.entrar(!!f.ultimo?.gol);
    if (!this.ativo) return false;
    const d = this.palco.diretor;
    // Cabine no celular: 5 corpos completos (quem toca na bola tem prioridade), o resto é o corpo leve.
    if (this.palco.mixamo) this.palco.mixamo.limite = this.cabine && this.palco.celular ? 5 : Infinity;
    d.tensaoDeFora = f.tensao ?? null;
    d.caos = f.caos ?? 0;

    // Decisão do manager: o craque no centro, a câmera gira (as opções seguem no trilho).
    const dec = f.ultimo?.decisao;
    if (dec?.tipo === 'decisivo' && dec.duelo && this.decisaoVista !== dec.chave) { this.decisaoVista = dec.chave; d.congelar(dec.duelo.nosso.id); }
    if (d.emDecisao() && dec?.tipo !== 'decisivo') d.soltar();

    if (f.golEntrou) { this.golAberto = true; d.golEntrou(f.q, f.ultimo?.gol?.actorId); }
    d.replayExterno = f.filme?.fase === 'replay' ? { progresso: f.filme.progresso, lado: f.filme.lado, zDaBeira: f.filme.zDaBeira } : null;

    // LEITURA: espaço e linha só no jogo corrido da cabine; os futuros, em toda decisão em 3D.
    const jogando = this.cabine && !f.filme && !f.q.festa && !dec;
    if (import.meta.env.DEV && dec?.tipo === 'decisivo') { const n = f.q.jogadores.find((j) => j.f.id === dec.duelo?.nosso.id); (window as unknown as { __dec?: string }).__dec = `${dec.chave} duelo ${!!dec.duelo} achou ${!!n} dist ${n ? Math.hypot(n.x - f.q.bola.x, n.z - f.q.bola.z).toFixed(0) : '-'} filme ${f.filme?.fase ?? '-'}`; }
    const futuros: Futuro[] = dec?.tipo === 'decisivo' && dec.duelo && !f.filme && Math.hypot(...((): [number, number] => { const n = f.q.jogadores.find((j) => j.f.id === dec.duelo!.nosso.id); return n ? [n.x - f.q.bola.x, n.z - f.q.bola.z] : [0, 0]; })()) < 16
      ? futurosDaDecisao(f.q, dec.duelo, dec.opcoes.map((o) => o.id)) : [];
    this.palco.leituraDoQuadro = {
      linha: jogando && (f.tensao ?? 0) > 12 ? lerLinha(f.q) : null,
      espaco: jogando ? lerEspaco(f.q) : [],
      futuros,
      duelo: jogando && f.duelo ? f.q.jogadores.filter((j) => j.f.id === f.duelo!.nosso || j.f.id === f.duelo!.deles).map((j) => ({ x: j.x, z: j.z, nosso: j.f.id === f.duelo!.nosso })) : [],
      // INTELIGÊNCIA (16/12): as corridas sem bola, as mesmas do 2D (o 3D anda com os corpos do mesmo coreógrafo)
      corridas: this.cabine && !f.filme && !f.q.festa ? f.q.corridas ?? [] : [],
    };
    this.palco.desenhar(f.q, f.real, f.tJogo, f.dtJogo);
    this.ultimoQuadro = f.q;
    if (futuros.length) this.etiquetarFuturos(futuros, dec!.opcoes);
    else if (this.cabine) this.etiquetar(f.q, !!f.filme || !!f.q.festa); else if (this.etiquetas.some((e) => e.style.display !== 'none')) for (const e of this.etiquetas) e.style.display = 'none';
    if (this.cabine && this.vigia.quadro(f.real * 1000, this.palco.acabamento.nivel === 'baixo')) { this.vigia.zerar(); this.aoNaoAguentar?.(); }
    // Cabine: o gol terminou (o 2D já seguiu o jogo) — a câmera volta pra cabine.
    if (this.cabine && this.golAberto && !f.filme && !f.ultimo?.gol && !f.q.festa) this.virarPagina(f.ultimo);
    if (this.painel && performance.now() - this.painelDesde > 500) {
      this.painelDesde = performance.now();
      const m = this.palco.medidas();
      this.mostrarMedida(`3D AO VIVO\n${m.fps.toFixed(0)} fps · P95 ${this.palco.p95DoMomento.toFixed(1)} ms\nnível ${m.nivel} · pr ${m.pixelRatio}\n${m.drawCalls} draws · ${(m.triangulos / 1000).toFixed(0)}k tri`);
    }

    // Sai quando o lance acabou (nada pedindo 3D e o campo calmo por 1,2 s) ou o giz começou.
    if (f.filme?.fase === 'giz' || f.filme?.fase === 'paralelo') { this.sair(f.ultimo); return false; }
    // Saiu da cabine no botão (ou abriu a prancheta): na hora, sem esperar a jogada acalmar.
    if (!quer && (this.sairJa || (this.cabine && f.ultimo?.pausado))) { this.sairJa = false; this.sair(f.ultimo); return false; }
    this.sairJa = false;
    // (01/12: o "calmo" quase nunca vem no jogo corrido — sempre há passe agendado —, e o 3D ficava na tela por dezenas
    // de minutos depois do lance. Agora ele tem prazo: 1,2 s de calma ou 2,2 s do fim do lance, com a bola no pé.)
    if (!quer && f.calmo) this.calmoHa += f.real; else this.calmoHa = 0;
    this.sobraHa = quer ? 0 : this.sobraHa + f.real;
    if (this.calmoHa > 1.2 || (this.sobraHa > 2.2 && !f.q.festa && (f.q.dono || this.sobraHa > 4))) { this.sair(f.ultimo); return false; }
    return true;
  }

  /** CARD DO GOL: o manager voltou pra partida (sem replay) — o 3D sai já, o 2D mostra a bola no centro. */
  encerrarGol(u: QuadroAoVivo | null): void { if (!this.ativo) return; if (this.cabine) this.virarPagina(u); else this.sair(u); }

  /** A cabine pode abrir? (os corpos já carregaram) */
  get pronto(): boolean { return this.palco.prontoPraCena; }

  redimensionar(): void { this.palco.redimensionar(); }

  destruir(): void {
    this.medidor?.disconnect();
    this.painel?.remove();
    if (daPartida === this.palco) daPartida = null;
    this.palco.destruir();
    this.camada.remove();
  }
}
