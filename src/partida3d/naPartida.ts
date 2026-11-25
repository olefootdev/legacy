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
import type { QuadroAoVivo } from '@/partidaViva/tipos';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import { Palco3D, type CoresDoTime } from './palco3d';
import { chaveDoMomento } from './momentos3d';

/** Cores dos dois times no 3D: a casa veste a camisa do clube; o visitante, a cor que contrasta. */
export function coresDoConfronto(camisa?: { primaria: string; calcao: string }): { home: CoresDoTime; away: CoresDoTime } {
  const home = camisa ? { camisa: camisa.primaria, calcao: camisa.calcao } : { camisa: '#e9e4d8', calcao: '#c8102e' };
  const azul = { camisa: '#1f4fbf', calcao: '#ffffff' }, vermelho = { camisa: '#c8102e', calcao: '#111111' };
  const rgb = (h: string) => { const n = parseInt(h.replace('#', '').padEnd(6, '0').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const; };
  const dist = (a: string, b: string) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  return { home, away: dist(home.camisa, azul.camisa) < 140 ? vermelho : azul };
}

export interface EstadoDoFilme2D {
  fase: 'espera' | 'replay' | 'giz' | 'semCadeia' | 'paralelo'; progresso: number; lado: 'home' | 'away';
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

export class Momentos3DNaPartida {
  private palco: Palco3D;
  private camada: HTMLDivElement;
  private ativo = false;
  private calmoHa = 0;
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
    daPartida = this.palco;
    this.palco.diretor.externo = true;
  }

  get emCena(): boolean { return this.ativo; }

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
    if (u?.decisao?.tipo === 'decisivo' || u?.decisao?.tipo === 'penalti') return !this.encerrados.has(u.decisao.chave);
    if (u?.gol && !this.encerrados.has(u.gol.chave)) return true;
    if (u?.lance && (this.extras.has(chaveDoMomento(u.lance)) || u.lance.decisivo || u.lance.penalti)) return !this.encerrados.has(chaveDoMomento(u.lance));
    return false;
  }

  private entrar(comGol: boolean): void {
    this.ativo = true;
    this.calmoHa = 0;
    this.palco.diretor.reiniciar(comGol);
    this.palco.redimensionar();
    this.camada.style.visibility = 'visible';
    this.camada.style.opacity = '1';
  }

  private sair(u: QuadroAoVivo | null): void {
    if (u?.gol) this.encerrados.add(u.gol.chave);
    if (u?.lance) this.encerrados.add(chaveDoMomento(u.lance));
    if (u?.decisao) this.encerrados.add(u.decisao.chave);
    this.ativo = false;
    this.golAberto = false;
    this.decisaoVista = null;
    this.palco.diretor.fimDoGol();
    this.camada.style.opacity = '0';
    window.setTimeout(() => { if (!this.ativo) this.camada.style.visibility = 'hidden'; }, 400);
  }

  /** Um quadro do laço do 2D. Devolve true se o 3D desenhou (o 2D pode pular o desenho). */
  quadro(f: QuadroDoMomento): boolean {
    const quer = this.quer3d(f);
    if (quer && !this.ativo) this.entrar(!!f.ultimo?.gol);
    if (!this.ativo) return false;
    const d = this.palco.diretor;

    // Decisão do manager: o craque no centro, a câmera gira (as opções seguem no trilho).
    const dec = f.ultimo?.decisao;
    if (dec?.tipo === 'decisivo' && dec.duelo && this.decisaoVista !== dec.chave) { this.decisaoVista = dec.chave; d.congelar(dec.duelo.nosso.id); }
    if (d.emDecisao() && dec?.tipo !== 'decisivo') d.soltar();

    if (f.golEntrou) { this.golAberto = true; d.golEntrou(f.q, f.ultimo?.gol?.actorId); }
    d.replayExterno = f.filme?.fase === 'replay' ? { progresso: f.filme.progresso, lado: f.filme.lado, zDaBeira: f.filme.zDaBeira } : null;

    this.palco.desenhar(f.q, f.real, f.tJogo, f.dtJogo);

    // Sai quando o lance acabou (nada pedindo 3D e o campo calmo por 1,2 s) ou o giz começou.
    if (f.filme?.fase === 'giz' || f.filme?.fase === 'paralelo') { this.sair(f.ultimo); return false; }
    if (!quer && f.calmo) this.calmoHa += f.real; else this.calmoHa = 0;
    if (this.calmoHa > 1.2) { this.sair(f.ultimo); return false; }
    return true;
  }

  redimensionar(): void { this.palco.redimensionar(); }

  destruir(): void {
    if (daPartida === this.palco) daPartida = null;
    this.palco.destruir();
    this.camada.remove();
  }
}
