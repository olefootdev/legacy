/**
 * MOMENTOS 3D — Fase 3: o diretor de TV.
 *
 * Decide O QUE o palco mostra e DE ONDE. O jogo continua sendo o coreógrafo;
 * o diretor só (1) escolhe o plano de câmera, (2) grava os últimos segundos pra
 * reprisar, (3) segura o tempo do jogo (câmera lenta, congelamento na decisão,
 * pausa durante o replay) — pela `escala()`, que quem roda o coreógrafo multiplica.
 *
 * Roteiro automático de um gol:
 *   abertura → MERGULHO (de cima, como o 2D) até a transmissão
 *   jogada no último terço → ATRÁS DO GOL; bola voando pro gol → câmera lenta
 *   bola entra → imagem congela 0,6 s → CLOSE no autor → ÓRBITA na comemoração
 *   → REPLAY em câmera lenta de outro ângulo (beira do campo, depois atrás do gol)
 *   → volta pra transmissão.
 * Decisão do manager (Fase 4): `congelar(id)` para o jogo e gira devagar em volta do craque.
 */
import * as THREE from 'three';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import { MapaDeTensao, movimentoReduzido } from '@/partidaViva/tensao';
import { CHUTE_FORTE_2D } from '@/partidaViva/forca';

const C = 105;
const L = 68;
const mx = (x: number) => x - C / 2;
/** Etapa 6 — a câmera do gol: quanto fica na rede, quanto leva o giro até a festa e o raio da roda (companheiros). */
const NA_REDE_S = 1.6;
const GIRO_DA_FESTA_S = 1.2;
const RODA_DA_FESTA_M = 5;
const mz = (z: number) => z - L / 2;

/** Botões do /dev/3d: 'auto' = o diretor manda. */
export type ModoCamera = 'auto' | 'tv' | 'gol' | 'segue' | 'close' | 'orbita';
export type Plano = 'mergulho' | 'transmissao' | 'atrasDoGol' | 'acompanha' | 'close' | 'orbita' | 'replayLateral' | 'replayGol' | 'decisao' | 'golCongelado' | 'faltaDireta' | 'aranha' | 'golSequencia' | 'torcida';

/** Rodada 4: o menor tempo num plano antes de outro corte automático (s). */
const PLANO_MIN = 1.5;

/** Mola criticamente amortecida (o "SmoothDamp" dos motores de jogo): leva `atual` a `alvo` sem tranco. */
function mola(atual: THREE.Vector3, alvo: THREE.Vector3, vel: THREE.Vector3, omega: number, dt: number): void {
  const x = omega * dt, ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  for (const k of ['x', 'y', 'z'] as const) {
    const ch = atual[k] - alvo[k];
    const tmp = (vel[k] + omega * ch) * dt;
    vel[k] = (vel[k] - omega * tmp) * ex;
    atual[k] = alvo[k] + (ch + tmp) * ex;
  }
}

export interface Pose { pos: THREE.Vector3; olhar: THREE.Vector3; fov: number; /** Inclinação da imagem (rad), por cima do lookAt. */ rolo?: number; /** Distância de foco (m): liga o desfoque de cinema (null/ausente = tudo nítido). */ foco?: number | null; /** 0–1: liga a luz de retrato (close de rosto). */ retrato?: number }

/**
 * A TRAVA DA DISTÂNCIA (fundador 30/11): nenhum plano mostra uma cabeça maior que 12 px numa tela de 720. O alvo da câmera
 * já fica abaixo (10,5); o resto é garantido no último passo, abrindo o ângulo.
 */
export const CABECA_MAX = 12 / 720;
/** ETAPA 6 — até onde o ângulo abre, só no quadro em que alguém passa rente à câmera (fora da festa). */
const FOV_DA_TRAVA = 80;
const CABECA_M = 0.26;
/** A maior cabeça no quadro (fração da altura da tela). */
export function maiorCabeca(pose: Pick<Pose, 'pos' | 'olhar' | 'fov'>, q: QuadroDoPalco): number {
  const dx = pose.olhar.x - pose.pos.x, dy = pose.olhar.y - pose.pos.y, dz = pose.olhar.z - pose.pos.z, n = Math.hypot(dx, dy, dz) || 1;
  const t = Math.tan((pose.fov * Math.PI) / 360);
  // (cone folgado em volta do quadro de até 2,2:1)
  const coneMax = t * 2.45;
  let m = 0;
  for (const j of q.jogadores) {
    const vx = mx(j.x) - pose.pos.x, vy = 1.75 - pose.pos.y, vz = mz(j.z) - pose.pos.z;
    const frente = (vx * dx + vy * dy + vz * dz) / n;
    if (frente < 0.5) continue;
    const lado = Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - frente * frente));
    if (lado / frente > coneMax) continue;
    m = Math.max(m, CABECA_M / (2 * frente * t));
  }
  return m;
}

/**
 * CORTE DE TV (16/12): a câmera da torcida — de dentro do campo, 10 m antes da linha de fundo e perto da lateral,
 * virada pra arquibancada atrás do gol (a placa no canto, a cobertura em cima). De perto (atrás da linha) a torcida
 * — feita pra ser vista de longe — ficava simples demais; daqui ela é gente. Fecha devagar enquanto dura.
 */
function poseDaTorcida(lado: 'home' | 'away', s: number, noPlano: number, out: Pick<Pose, 'pos' | 'olhar' | 'fov'>): Pick<Pose, 'pos' | 'olhar' | 'fov'> {
  const sg = lado === 'home' ? 1 : -1;
  out.pos.set(sg * (C / 2 - 10), 10, s * 26);
  out.olhar.set(sg * (C / 2 + 30), 11, s * 6);
  out.fov = 48 - 3 * Math.min(1, noPlano / 1.5);
  return out;
}

interface Gravado { t: number; q: QuadroDoPalco }
interface Replay { de: number; ate: number; t: number; ladoDoGol: 'home' | 'away'; autor: string | null }

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Cópia rasa do quadro (posições mudam a cada quadro; fichas são estáveis). */
function copiar(q: QuadroDoPalco): QuadroDoPalco {
  return { ...q, jogadores: q.jogadores.map((j) => ({ ...j })), bola: { ...q.bola }, fitas: [], arcos: [], rastro: [], trilhaDoMatador: [] };
}

export class Diretor3D {
  modo: ModoCamera = 'auto';
  /** DE LONGE (30/11): todos os planos altos e afastados, com a trava da cabeça. false = os planos de antes (laboratório/régua). */
  deLonge = true;
  /**
   * 16/12 (fundador: "no modo 3D quero visualização CABINE e TV (mais longe)"): 'cabine' = o plano de sempre, que fecha
   * com a tensão; 'tv' = a transmissão de longe — mais alta e mais afastada, o quadro aberto (vê as corridas e a linha),
   * sem a aranha. Gol, replay e decisão são os mesmos nas duas.
   */
  visao: 'cabine' | 'tv' = 'cabine';
  /** Tensão do lance (0–100). Quem tem o mapa (a partida) escreve aqui; sem ninguém escrevendo, o diretor usa o dele. */
  tensaoDeFora: number | null = null;
  readonly mapa = new MapaDeTensao();
  /** MINUTO DO CAOS (0–1): fim de jogo com o placar em aberto — a câmera chega mais perto (a trava da cabeça continua). */
  caos = 0;
  /** CÂMERA ARANHA: desde quando está nela, quando pode voltar, há quanto tempo a corrida morreu. */
  private aranha = { desde: -99, livre: -99, fria: 0, s: 1 };
  private falta = { x: 0, z: 0, s: 1, ok: false };
  private seq = { t: 0, x0: 0, z0: 0, ok: false };
  /** Etapa 6: o giro da rede até a festa (de onde a câmera estava quando o gol virou sequência). */
  private giro: { t: number; pos: THREE.Vector3; olhar: THREE.Vector3; fov: number } | null = null;
  get tensao(): number { return this.tensaoDeFora ?? this.mapa.valor; }
  /** Régua: desliga a adrenalina (zoom, elástico, inclinação, impacto). */
  semAdrenalina = false;
  private reduzido = movimentoReduzido();
  private rolo = 0;
  private impacto = 0;
  private relogioReal = 0;
  private velBola = { x: 0, z: 0, h: 0 };
  private bolaDoImpacto: { x: number; z: number; h: number; t: number } | null = null;
  private seqDoImpacto = 0;
  private seqDoChute = -1;
  private saida: Pose = { pos: new THREE.Vector3(), olhar: new THREE.Vector3(), fov: 45, rolo: 0 };
  plano: Plano = 'mergulho';
  /**
   * Na partida (Fase 4) o TEMPO é do palco 2D: ele congela, toca o replay e
   * segue o roteiro do gol. Externo = o diretor não grava, não reprisa sozinho e
   * não segura o jogo; só escolhe a câmera (o replay chega por `replayExterno`).
   */
  externo = false;
  /** Replay tocado pelo 2D: progresso 0–1 e o lado que marcou. */
  replayExterno: { progresso: number; lado: 'home' | 'away'; zDaBeira?: number } | null = null;
  /** Mudou de plano neste quadro → corte seco (não desliza). */
  private corte = true;
  private noPlano = 0;
  private gravacao: Gravado[] = [];
  private replay: Replay | null = null;
  private roteiroGol: { fase: 'congela' | 'close' | 'orbita'; ate: number; autor: string | null; lado: 'home' | 'away' } | null = null;
  private decisao: { id: string; ang: number } | null = null;
  private lentoAte = 0;
  private tJogo = 0;
  private orbitaAng = 0;
  private ladoDoAtaque: 'home' | 'away' = 'home';
  /** Quanto dura o mergulho desta entrada (curto quando o 3D entra com o gol já correndo). */
  private mergulhoS = 2.2;
  /** A bola do quadro anterior (pra saber se ela está VOANDO PRO GOL: chute). */
  private bolaAntes: { x: number; z: number; t: number } | null = null;
  /** Chute no ar: a câmera fica atrás do gol até aqui (tempo de jogo). */
  private chuteAte = -1;
  /**
   * CORTE DE TV (16/12): o chute que não entra e deixa a bola MORTA (fora do campo, ou presa na mão do goleiro) ganha
   * ~1,5 s de torcida atrás daquele gol, como a transmissão de verdade (as partidas épicas cortam a cada ~4 s; a nossa
   * cabine filmava 40 s sem um corte). Só de longe (Cabine/TV); um a cada 16 s; a câmera fica atrás da linha de fundo,
   * virada pra arquibancada — nenhum jogador no quadro. Qualquer toque novo na bola volta na hora. `?reacao=0` /
   * `SEM_REACAO=1` = antes.
   */
  semReacao = typeof location !== 'undefined' ? /[?&]reacao=0/.test(location.search) : !!globalThis.process?.env?.SEM_REACAO;
  private chuteEm = -99;
  private chuteLado: 'home' | 'away' = 'home';
  private reacao: { ate: number; lado: 'home' | 'away'; s: number; seq: number } | null = null;
  private reacaoEm = -99;
  /** Régua: quantos cortes pra torcida até agora. */
  reacoes = 0;
  /**
   * O gol que a câmera de trás do gol está filmando ('home' = o gol que o time da casa ataca). Separado de
   * `ladoDoAtaque`: esse muda a cada toque de um rival, e a câmera atravessava o campo voando (110 m) no meio
   * da jogada.
   */
  /** De trás de qual gol a câmera filma (lido pelo test:camera-3d). */
  ladoDoGol: 'home' | 'away' = 'home';
  /** Este quadro a câmera PULA pro alvo (não desliza): a cena foi remontada ou a câmera mudou de gol. */
  private pular = false;
  private bolaDoQuadro: { x: number; z: number } | null = null;
  /** Na decisão: a bola ainda está longe do craque — a câmera segue a bola até ela chegar nele. */
  private decisaoNaBola = false;
  /** Lado da beira do campo do replay (escolhido uma vez: trocar no meio atravessava o campo). */
  private beira: 1 | -1 = 1;
  /** Quem a câmera está mostrando agora (o palco dá corpo animado a ele e aos vizinhos do enquadramento). */
  get emFoco(): { id: string | null; x: number; z: number } {
    return { id: this.decisao?.id ?? null, x: this.atual.olhar.x, z: this.atual.olhar.z };
  }

  private atual: Pose = { pos: new THREE.Vector3(0, 95, -1), olhar: new THREE.Vector3(), fov: 45 };
  private tmp: Pose = { pos: new THREE.Vector3(), olhar: new THREE.Vector3(), fov: 40 };
  private tmp2: Pose = { pos: new THREE.Vector3(), olhar: new THREE.Vector3(), fov: 40 };

  /** Velocidade da IMAGEM (animação dos corpos): parada no congelamento, lenta no replay. */
  escalaDaImagem(): number {
    if (this.decisao || this.roteiroGol?.fase === 'congela') return 0;
    if (this.replay) return 0.42;
    return this.tJogo < this.lentoAte ? 0.4 : 1;
  }

  /**
   * Recomeço (lance novo do zero): esquece a gravação e abre com o mergulho.
   * `curto`: o 3D entrou com a jogada do gol já correndo — o mergulho dura 0,9 s (com 2,2 s o chute saía
   * visto de cima em 6% dos gols: `estudo:camera-3d`).
   */
  reiniciar(curto = false): void {
    this.chutePendente = null; this.toqueT = -9; this.mapa.reiniciar(); this.bolaDoImpacto = null; this.impacto = 0; this.rolo = 0; this.reduzido = movimentoReduzido();
    this.gravacao = []; this.replay = null; this.roteiroGol = null; this.decisao = null; this.lentoAte = 0; this.replayExterno = null;
    this.mergulhoS = curto ? 0.9 : 2.2;
    this.bolaAntes = null; this.chuteAte = -1; this.bolaDoQuadro = null; this.reacao = null; this.chuteEm = -99; this.reacaoEm = -99;
    this.plano = 'transmissao'; // força o corte mesmo se já estava no mergulho
    this.trocar('mergulho');
  }

  /**
   * A bola está voando pro gol? (sem dono, rápida, e a reta dela cruza a linha de fundo perto das traves.)
   * Devolve o time que ataca esse gol. É o chute de qualquer distância — o de fora da área saía filmado
   * da transmissão, a 50 m da bola.
   */
  /** CORTE DE TV: entra/segura o plano da torcida (ver `semReacao`). */
  private querReacao(q: QuadroDoPalco, t: number): boolean {
    if (this.semReacao || !this.deLonge) return false;
    const seq = q.toque?.seq ?? -1;
    const r = this.reacao;
    if (r) {
      // (acaba no tempo, ou antes: um toque novo na bola, a festa, a falta armada)
      if (t < r.ate && seq === r.seq && !q.festa && !q.cobranca && maiorCabeca(poseDaTorcida(r.lado, r.s, this.noPlano, this.tmp2), q) * 720 <= 12) return true;
      this.reacao = null; this.pular = true;
      return false;
    }
    if (t - this.chuteEm < 0.45 || t - this.chuteEm > 3 || t - this.reacaoEm < 16 || q.festa || q.chuteEntra || q.cobranca) return false;
    const fora = q.bola.x < -0.3 || q.bola.x > C + 0.3 || q.bola.z < -0.3 || q.bola.z > L + 0.3;
    const dono = q.dono;
    const naMao = !!dono && dono.slot === 'gol' && (q.jeitos ?? []).some((j) => j.id === dono.id && j.g === 'mao');
    if (!fora && !naMao) return false;
    // (a regra da câmera de longe vale aqui também: jogador grande no quadro = não corta)
    const s = q.bola.z > L / 2 ? 1 : -1;
    if (maiorCabeca(poseDaTorcida(this.chuteLado, s, 0, this.tmp2), q) * 720 > 12) return false;
    this.reacao = { ate: t + 1.5, lado: this.chuteLado, s, seq };
    this.reacaoEm = t; this.pular = true; this.reacoes++;
    return true;
  }
  private chuteNoAr(q: QuadroDoPalco, tJogo: number): 'home' | 'away' | null {
    const a = this.bolaAntes;
    // O relógio do jogo anda em passos (10 por segundo) e a tela desenha vários quadros por passo: só mede
    // quando o relógio andou (senão a velocidade saía pela metade e o chute passava despercebido).
    if (a && tJogo - a.t < 1e-3) return null;
    this.bolaAntes = { x: q.bola.x, z: q.bola.z, t: tJogo };
    if (!a || q.dono || q.festa) return null;
    const dt = tJogo - a.t;
    if (dt > 0.5) return null;
    const vx = (q.bola.x - a.x) / dt, vz = (q.bola.z - a.z) / dt;
    if (Math.abs(vx) < 12) return null;
    const linha = vx > 0 ? C : 0;
    const falta = Math.abs(linha - q.bola.x);
    if (falta > 40) return null;
    const zNaLinha = q.bola.z + vz * (falta / Math.abs(vx));
    // Só vale no gol que o último dono ATACA: um recuo forte pro próprio goleiro não é chute.
    const lado = vx > 0 ? 'home' : 'away';
    // Quem ataca: o time com a posse no campo (o lance diz, mesmo com a bola no ar) ou o último dono.
    // Ciclo 2 (09/12): quem TOCOU por último manda — no desarme seguido de chute (2 ações) a posse do quadro ainda era de
    // quem perdeu a bola e o chute passava despercebido (câmera de transmissão a 68 m no gol; test:camera-3d).
    const tocou = q.toque?.id ? q.jogadores.find((j) => j.f.id === q.toque!.id)?.f.lado : undefined;
    return Math.abs(zNaLinha - L / 2) < 9 && lado === (tocou ?? q.posse ?? this.ladoDoAtaque) ? lado : null;
  }

  /** Multiplicador do tempo do jogo (0 = parado: decisão, replay, imagem congelada). */
  escala(): number {
    if (this.decisao || this.replay || this.roteiroGol?.fase === 'congela') return 0;
    return this.tJogo < this.lentoAte ? 0.4 : 1;
  }

  emReplay(): boolean { return this.replay !== null; }
  emDecisao(): boolean { return this.decisao !== null; }

  /** Fase 4: a bola chegou no craque e o manager decide. O jogo para; a câmera gira em volta dele. */
  congelar(id: string): void { if (!this.decisao) { this.decisao = { id, ang: 0 }; this.decisaoNaBola = false; this.trocar('decisao'); } }
  /** Escolheu: o jogo volta em câmera lenta por 1,2 s de jogo. */
  soltar(): void { this.decisao = null; this.decisaoNaBola = false; this.lentoAte = this.tJogo + 1.2; }

  /** O coreógrafo avisou que a bola entrou (consumirCongelamento). */
  golEntrou(q: QuadroDoPalco, autorId?: string | null): void {
    // O gol filmado é o gol ONDE A BOLA ESTÁ (não o do último dono: um desvio do zagueiro trocava o lado).
    const lado: 'home' | 'away' = q.bola.x > C / 2 ? 'home' : 'away';
    this.ladoDoGol = lado;
    // Autor = o último a tocar antes da bola entrar (a `festa` do coreógrafo só chega 0,7 s depois).
    // No gol de primeira (cruzamento → cabeceio) quem marcou nunca "teve" a bola: o último dono é quem
    // cruzou, e o close ia nele. A partida sabe quem fez o gol e avisa.
    // ETAPA 6 — A CÂMERA DO GOL: 1,6 s na rede (com o card do gol, o caminho do jogo); depois gira em 1,2 s, sem corte,
    // pro centro da comemoração (golSequencia). Sem o card (laboratório), o congelado de 0,6 s e o close de antes.
    this.roteiroGol = { fase: 'congela', ate: this.cardNoGol ? NA_REDE_S : 0.6, autor: autorId ?? this.ultimoDono, lado };
    this.gravar(q, true);
    this.tGol = this.tJogo;
    this.trocar('golCongelado');
  }
  private tGol = 0;
  private ultimoDono: string | null = null;

  /** O gol vira o CARD do jogador (2D, por cima): sem close no rosto. */
  cardNoGol = false;

  /** O 2D terminou o roteiro do gol (giz/seguir): solta a câmera. */
  fimDoGol(): void { this.roteiroGol = null; this.replayExterno = null; this.trocar('transmissao'); }

  /** Botão "Repetir" do lab: reprisa os últimos 7 s. */
  repetir(): void {
    const ult = this.gravacao[this.gravacao.length - 1];
    if (!ult) return;
    this.replay = { de: Math.max(this.gravacao[0]!.t, ult.t - 7), ate: ult.t, t: Math.max(this.gravacao[0]!.t, ult.t - 7), ladoDoGol: this.ladoDoAtaque, autor: null };
    this.irPraBeira(ult.q);
  }

  private toqueSeq = -1;
  private toqueT = -9;
  private chutePendente: 'home' | 'away' | null = null;
  private trocar(p: Plano): void { if (this.plano !== p) { this.veioDe = this.plano; this.plano = p; this.corte = true; this.noPlano = 0; } }
  private veioDe: Plano = 'mergulho';
  /** Entra no replay pela beira do campo, do lado em que a bola está AGORA (e fica nele). */
  private irPraBeira(q: QuadroDoPalco): void {
    // Do lado em que a jogada TERMINA esse trecho (o 2D sabe e avisa); sem aviso, onde a bola está.
    if (this.plano !== 'replayLateral') this.beira = (this.replayExterno?.zDaBeira ?? q.bola.z) > L / 2 ? 1 : -1;
    this.trocar('replayLateral');
  }

  private gravar(q: QuadroDoPalco, forca = false): void {
    const ult = this.gravacao[this.gravacao.length - 1];
    if (!forca && ult && this.tJogo - ult.t < 1 / 30) return;
    this.gravacao.push({ t: this.tJogo, q: copiar(q) });
    while (this.gravacao.length && this.tJogo - this.gravacao[0]!.t > 14) this.gravacao.shift();
  }

  /** Quadro gravado no instante t (o mais próximo antes). */
  private gravadoEm(t: number): QuadroDoPalco | null {
    const g = this.gravacao;
    let lo = 0, hi = g.length - 1;
    if (hi < 0) return null;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (g[m]!.t <= t) lo = m; else hi = m - 1; }
    return g[lo]!.q;
  }

  /**
   * Recebe o quadro AO VIVO; devolve o quadro a DESENHAR (ao vivo ou do replay)
   * e já deixa a pose da câmera em `pose()`.
   */
  quadro(vivo: QuadroDoPalco, tJogo: number, dt: number): QuadroDoPalco {
    const ult = this.gravacao[this.gravacao.length - 1];
    if (ult && tJogo + 0.5 < ult.t) this.reiniciar(); // o relógio do jogo voltou: é outro lance
    const dtJogo = Math.min(0.25, Math.max(0, tJogo - this.tJogo));
    this.tJogo = tJogo;
    this.noPlano += dt;
    if (!this.replay && !this.replayExterno) { this.mapa.atualizar(vivo, dtJogo); this.sentirImpacto(vivo, tJogo); }
    let q = vivo;

    // ── Replay do 2D (externo) ────────────────────────────────────────────
    if (this.externo && this.replayExterno) {
      if (this.replayExterno.progresso < 0.62) this.irPraBeira(q); else this.trocar('replayGol');
      this.ladoDoAtaque = this.replayExterno.lado;
      this.bolaAntes = null;
      return q;
    }
    if (this.externo && (this.plano === 'replayLateral' || this.plano === 'replayGol')) this.trocar('transmissao');

    // ── Replay ────────────────────────────────────────────────────────────
    if (this.replay) {
      const r = this.replay;
      r.t += dt * 0.42;
      const g = this.gravadoEm(r.t);
      if (g) q = g;
      // Primeira metade pela beira do campo; o fim (o chute) de trás do gol.
      if (r.ate - r.t < 2.2) this.trocar('replayGol');
      if (r.t >= r.ate) { this.replay = null; this.trocar('transmissao'); q = vivo; }
    } else if (!this.externo && !this.decisao && this.roteiroGol?.fase !== 'congela') {
      this.gravar(vivo);
    }

    if (q.dono) this.ladoDoAtaque = q.dono.lado;
    if (vivo.dono && !this.replay) this.ultimoDono = vivo.dono.id;

    // ── Roteiro do gol (tempo real) ───────────────────────────────────────
    const rg = this.roteiroGol;
    if (rg && !this.replay) {
      rg.ate -= dt;
      if (vivo.festa) rg.autor = vivo.festa.id;
      if (rg.ate <= 0) {
        // CARD DO GOL (29/11, fundador): sem o close no rosto — a câmera fica atrás do gol, vendo a rede e a corrida da
        // comemoração, até o 2D mandar o replay (o card do jogador cobre a tela no lugar do close).
        if (this.cardNoGol && this.externo && rg.fase !== 'orbita') {
          rg.fase = 'orbita'; rg.ate = 0.5; this.seq = { t: 0, x0: 0, z0: 0, ok: false };
          const seq = this.deLonge && !this.reduzido;
          this.trocar(seq ? 'golSequencia' : 'atrasDoGol');
          // (sem corte: a câmera sai da rede e gira até a festa — `giro`)
          if (seq) { this.corte = false; this.giro = { t: 0, pos: this.atual.pos.clone(), olhar: this.atual.olhar.clone(), fov: this.atual.fov }; }
        }
        else if (rg.fase === 'congela') { rg.fase = 'close'; rg.ate = 1.8; this.trocar('close'); }
        else if (rg.fase === 'close') { rg.fase = 'orbita'; rg.ate = 3.6; this.trocar('orbita'); }
        else if (this.externo) { rg.ate = 0.5; /* órbita até o 2D mandar o replay */ }
        else {
          // Replay: dos ~6 s antes do gol até 1 s depois.
          this.roteiroGol = null;
          const ini = Math.max(this.gravacao[0]?.t ?? 0, this.tGol - 6);
          this.replay = { de: ini, ate: this.tGol + 0.9, t: ini, ladoDoGol: rg.lado, autor: rg.autor };
          this.irPraBeira(this.gravadoEm(ini) ?? vivo);
        }
      }
    }

    // ── Plano automático ao vivo ──────────────────────────────────────────
    // A cena foi remontada (jogada nova começa em outro ponto: a bola "salta" mais de 12 m num quadro):
    // corte seco. Deslizando, a câmera varria o campo inteiro em meio segundo.
    const bq = this.bolaDoQuadro;
    if (bq && Math.hypot(q.bola.x - bq.x, q.bola.z - bq.z) > 12) { this.pular = true; this.chuteAte = -1; this.bolaAntes = null; this.reacao = null; this.chuteEm = -99; }
    this.bolaDoQuadro = { x: q.bola.x, z: q.bola.z };
    const golAntes = this.ladoDoGol;
    // S5 (Match Director 2.0) — NÃO CORTA NO CONTATO: perto de um toque na bola (até 0,22 s depois dele, ou o próximo
    // da agenda a menos de 0,22 s) o plano não troca; o corte do chute sai logo DEPOIS do contato (antes cortava no
    // mesmo quadro: o olho perdia o pé na bola). Medido no test:camera-3d.
    if (vivo.toque && vivo.toque.seq !== this.toqueSeq) { this.toqueSeq = vivo.toque.seq; this.toqueT = tJogo; }
    const proximo = vivo.agenda && vivo.t !== undefined ? Math.min(...vivo.agenda.map((a) => a.em - vivo.t!)) : Infinity;
    const segura = !this.replay && (tJogo - this.toqueT < 0.22 || (proximo > -0.05 && proximo < 0.22));
    const chuteVisto = !this.replay ? this.chuteNoAr(q, tJogo) : null;
    if (chuteVisto) this.chutePendente = chuteVisto;
    const chute = !segura ? this.chutePendente : null;
    if (chute) this.chutePendente = null;
    const trocarAntes = this.plano;
    const noPlanoAntes = this.noPlano;
    // Decisão do manager: o craque só é o centro quando a bola está com ele. Enquanto a jogada ainda vem
    // (a bola a mais de 14 m), a câmera segue a BOLA — antes girava em volta do craque com o jogo a 60 m dali.
    if (this.decisao && !this.replay) {
      const j = this.jogador(q, this.decisao.id);
      const longe = j ? Math.hypot(j.x - q.bola.x, j.z - q.bola.z) : 0;
      if (this.decisaoNaBola ? longe < 10 : longe > 14) this.decisaoNaBola = !this.decisaoNaBola;
      if (!this.decisaoNaBola) this.trocar('decisao');
    }
    if (!this.replay && !this.roteiroGol && (!this.decisao || this.decisaoNaBola)) {
      // Distância da bola até o gol que o time com a bola ataca.
      const ate = this.ladoDoAtaque === 'home' ? C - q.bola.x : q.bola.x;
      // O chute manda em tudo: corta pra trás do gol na hora, até do meio do mergulho.
      if (chute) { this.ladoDoAtaque = chute; this.ladoDoGol = chute; this.chuteAte = tJogo + 1.2; this.chuteEm = tJogo; this.chuteLado = chute; this.reacao = null; this.trocar('atrasDoGol'); if (chute !== golAntes) this.pular = true; }
      // CORTE DE TV: a bola morreu depois do chute → a torcida atrás do gol (ver `semReacao`)
      else if (this.querReacao(q, tJogo)) this.trocar('torcida');
      // A bola ainda está chegando no gol: fica atrás dele (se ela foi pro outro lado do campo, não fica).
      else if (tJogo < this.chuteAte && (this.ladoDoGol === 'home' ? C - q.bola.x : q.bola.x) < 46) { /* fica */ }
      // FALTA DIRETA armada: atrás da bola, a barreira e o gol ao fundo (como a TV) — até a bola sair.
      else if (q.cobranca?.direta && Math.hypot(q.bola.x - q.cobranca.x, q.bola.z - q.cobranca.z) < 1.5) {
        if (this.plano !== 'faltaDireta') this.pular = true;
        this.trocar('faltaDireta');
      }
      // Jogada já dentro da área: o mergulho não espera acabar.
      else if (this.plano === 'mergulho' && this.noPlano < this.mergulhoS && !(q.cinema && this.noPlano > 0.45 && ate < 20)) { /* segue mergulhando */ }
      else {
        const terco = q.bola.x > C * 0.7 ? 'home' : q.bola.x < C * 0.3 ? 'away' : null;
        // Atrás do gol só no ATAQUE (último terço de quem tem a bola) — a saída de bola no próprio campo
        // ficava filmada de trás do gol errado. Uma vez lá, fica até a jogada voltar pro meio-campo.
        // (26/11: a bola agora VIAJA — sem o salto que cortava a câmera —, então quem decide é a distância da
        // bola até o gol de onde a câmera filma: voltou pro outro campo, a câmera sai de trás do gol.)
        const ateDoGol = this.ladoDoGol === 'home' ? C - q.bola.x : q.bola.x;
        // (P1 27/11: atrás do gol só com a bola a menos de 35 m dele — a 46 m a TV já mostrava o meio-campo de trás do gol)
        const jaLa = this.plano === 'atrasDoGol' && this.ladoDoGol === this.ladoDoAtaque && ate < 35 && ateDoGol < 35;
        if (q.cinema && (ate < C * 0.3 || jaLa)) {
          if (this.plano !== 'atrasDoGol') this.ladoDoGol = this.ladoDoAtaque;
          this.trocar('atrasDoGol');
        } else if (this.deLonge && this.visao !== 'tv' && this.querAranha(q, ate, tJogo, dtJogo)) this.trocar('aranha');
        else this.trocar('transmissao');
        // (perto do contato: o corte espera — o plano volta ao que era)
        // (ANIMAÇÕES · onda 1, 10/12: a bola que foi pro escanteio do OUTRO lado — a 50 m+ do gol filmado — não segura o
        //  atrás do gol: a cobrança ia sair e a câmera ficava 0,4 s filmando o gol vazio)
        if (segura && this.plano !== trocarAntes && trocarAntes !== 'mergulho' && trocarAntes !== 'torcida' && this.plano !== 'faltaDireta' && !(trocarAntes === 'atrasDoGol' && (golAntes === 'home' ? C - q.bola.x : q.bola.x) > 50)) { this.plano = trocarAntes; this.corte = false; this.ladoDoGol = golAntes; this.noPlano = noPlanoAntes; }
        // RODADA 4 — TEMPO MÍNIMO DE PLANO (§9 do PDF): entre a transmissão e o atrás do gol, ninguém corta antes de
        // PLANO_MIN s no plano (a bola cruzando a linha dos 35 m ia e voltava e a TV cortava duas vezes em meio segundo).
        // O chute, a falta direta, a cena nova e a decisão não esperam.
        // (com a bola já a 50 m do gol filmado não há o que segurar)
        else if (!this.semPlanoMin && !(trocarAntes === 'atrasDoGol' && (golAntes === 'home' ? C - q.bola.x : q.bola.x) > 50) && this.plano !== trocarAntes && noPlanoAntes < PLANO_MIN && (trocarAntes === 'transmissao' || trocarAntes === 'atrasDoGol' || trocarAntes === 'aranha') && (this.plano === 'aranha' || this.plano === 'transmissao' || this.plano === 'atrasDoGol') && !this.pular) {
          this.plano = trocarAntes; this.corte = false; this.ladoDoGol = golAntes; this.noPlano = noPlanoAntes;
        }
        if (this.plano === 'atrasDoGol' && this.ladoDoGol !== golAntes) this.pular = true;
        // Bola voando pro gol na área: câmera lenta até ela chegar.
        const naArea = (terco === 'home' && q.bola.x > C - 18) || (terco === 'away' && q.bola.x < 18);
        if (!this.externo && q.cinema && naArea && !q.dono && this.lentoAte < tJogo) this.lentoAte = tJogo + 0.9;
      }
    }
    return q;
  }

  /** Pose final da câmera (já suavizada). */
  pose(q: QuadroDoPalco, dt: number): Pose {
    const manual = this.modo !== 'auto' && !this.replay && !this.replayExterno && !this.decisao && !this.roteiroGol;
    const plano: Plano = manual
      ? ({ tv: 'transmissao', gol: 'atrasDoGol', segue: 'acompanha', close: 'close', orbita: 'orbita' } as const)[this.modo as Exclude<ModoCamera, 'auto'>]
      : this.plano;
    const alvo = this.calcular(plano, q, dt, this.tmp);
    if (this.deLonge && !manual && plano !== 'mergulho') this.afastar(alvo, q);
    const seco = (this.pular && !manual) || (this.corte && !manual && plano !== 'mergulho' && (plano !== 'transmissao' || this.veioDe !== 'mergulho'));
    // (Do mergulho pra transmissão a câmera continua descendo; de qualquer outro plano é corte — deslizando,
    // ela saía de trás do gol e voava 70 m até o pórtico por cima da jogada.)
    this.corte = false; this.pular = false;
    const rate = plano === 'golSequencia' ? 9 : plano === 'aranha' ? 3.2 : plano === 'transmissao' ? 2.2 * this.elastico(q) : plano === 'orbita' || plano === 'decisao' ? 6 : plano === 'mergulho' ? 50 : 3.6;
    const k = seco ? 1 : 1 - Math.exp(-dt * rate);
    // RODADA 4 — CÂMERA COM MOLA (§9): a posição e o olhar seguem o alvo por uma mola criticamente amortecida (sem
    // tranco quando o alvo muda de repente — o lerp exponencial saía com velocidade cheia no 1º quadro). Mesmo tempo de
    // assentamento do lerp de antes (ω ≈ 1,6 × a taxa). Corte seco: pula pro alvo e zera a velocidade.
    // O OLHAR segue a bola mais rápido que o corpo da câmera: de perto (atrás do gol, beira do campo) um
    // cruzamento ou um chute saía do quadro enquanto a câmera ainda virava.
    const perto = plano === 'atrasDoGol' || plano === 'golCongelado' || plano === 'replayGol' || plano === 'replayLateral' || plano === 'acompanha';
    const kOlhar = seco ? 1 : perto ? 1 - Math.exp(-dt * 14) : plano === 'transmissao' ? 1 - Math.exp(-dt * 4.5 * this.elastico(q)) : k;
    if (this.semMola || seco) {
      this.atual.pos.lerp(alvo.pos, k);
      this.atual.olhar.lerp(alvo.olhar, kOlhar);
      this.velPos.set(0, 0, 0); this.velOlhar.set(0, 0, 0);
    } else {
      mola(this.atual.pos, alvo.pos, this.velPos, rate * 1.6, dt);
      const rOlhar = perto ? 14 : plano === 'transmissao' ? 4.5 * this.elastico(q) : rate;
      mola(this.atual.olhar, alvo.olhar, this.velOlhar, rOlhar * 1.6, dt);
    }
    this.atual.fov += (alvo.fov - this.atual.fov) * (seco || plano === 'mergulho' ? k : 1 - Math.exp(-dt * 2.6));
    return this.acabar(q, plano, dt, manual);
  }

  /**
   * CÂMERA ARANHA: o contra-ataque visto das costas, descendo pelo cabo. Entra quando a roubada vira corrida pra frente com
   * campo aberto; fica no mínimo 2,2 s; sai quando a corrida morre ou a bola chega na área. Uma a cada 18 s.
   */
  private querAranha(q: QuadroDoPalco, ate: number, t: number, dt: number): boolean {
    if (this.semAdrenalina || this.reduzido || q.cobranca) return false;
    const s = this.mapa.lado === 'home' ? 1 : -1, pra = s * this.velBola.x;
    if (this.plano === 'aranha') {
      this.aranha.fria = pra < 1 ? this.aranha.fria + dt : 0;
      const fica = this.mapa.lado === this.ladoDoAtaque && ate > 24 && (t - this.aranha.desde < 2.2 || (this.aranha.fria < 0.9 && t - this.aranha.desde < 7));
      if (!fica) this.aranha.livre = t + 18;
      return fica;
    }
    const h = this.mapa.desdeAVirada;
    if (t < this.aranha.livre || h < 0.5 || h > 4.5 || ate < 38 || ate > 82 || pra < 3.5 || q.cinema) return false;
    this.aranha.desde = t; this.aranha.fria = 0; this.aranha.s = s;
    return true;
  }

  /**
   * CÂMERA ELÁSTICA: na roubada a câmera fica pra trás por 0,3 s (o contra-ataque "escapa") e depois dispara atrás da bola.
   * Só com a bola andando pra frente: roubada que vira toque de lado não merece chicote.
   */
  private elastico(q: QuadroDoPalco): number {
    if (this.semAdrenalina || this.reduzido || q.cobranca) return 1;
    const h = this.mapa.desdeAVirada, pra = (this.mapa.lado === 'home' ? 1 : -1) * this.velBola.x;
    if (h < 0.3) return pra > 2 ? 0.3 : 1;
    if (h < 1.8) return 1 + Math.min(1, Math.max(0, pra - 2) / 7) * 1.1 * (1 - (h - 0.3) / 1.5);
    return 1;
  }

  /** IMPACTO: a bola que muda de velocidade de repente (chute forte, trave) e a dividida dão um tranco curto, pela força. */
  private sentirImpacto(q: QuadroDoPalco, t: number): void {
    const a = this.bolaDoImpacto;
    if (a && t - a.t > 1e-3) {
      const dt = t - a.t, vx = (q.bola.x - a.x) / dt, vz = (q.bola.z - a.z) / dt, vh = (q.bola.h - a.h) / dt;
      if (Math.hypot(q.bola.x - a.x, q.bola.z - a.z) < 6 && dt < 0.3) {
        const salto = Math.hypot(vx - this.velBola.x, vz - this.velBola.z);
        if (salto > 13 && !q.cobranca) this.impacto = Math.max(this.impacto, Math.min(1, (salto - 11) / 16));
        this.velBola = { x: vx, z: vz, h: vh };
      } else this.velBola = { x: 0, z: 0, h: 0 };
    }
    if (!a || t - a.t > 0.03) this.bolaDoImpacto = { ...q.bola, t };
    // LEGACY 5 · F4: o chute forte dá o tranco pela força (não só pelo salto de velocidade da bola, que no 2D sobe aos poucos)
    if (q.toque && q.toque.seq !== this.seqDoChute) { this.seqDoChute = q.toque.seq; const f = q.toque.forca ?? 0; if (q.toque.chute && f >= CHUTE_FORTE_2D && !q.cobranca) this.impacto = Math.max(this.impacto, 0.35 + (0.4 * (f - CHUTE_FORTE_2D)) / (1 - CHUTE_FORTE_2D)); }
    for (const g of q.gestos ?? []) if (g.seq > this.seqDoImpacto) { this.seqDoImpacto = g.seq; if (g.g === 'desarme' || g.g === 'falta') this.impacto = Math.max(this.impacto, 0.4); }
  }

  /** DE LONGE: empurra o alvo pra trás (e um pouco pra cima) até ninguém passar do tamanho. */
  private afastar(p: Pose, q: QuadroDoPalco): void {
    for (let i = 0; i < 16 && maiorCabeca(p, q) > CABECA_MAX * 0.875; i++) {
      p.pos.sub(p.olhar).multiplyScalar(1.07).add(p.olhar);
      p.pos.y += 0.45;
      // não entra na arquibancada (anel de baixo até 14 m de altura) nem passa da cobertura (27,8 m)
      const folga = 8 + Math.max(0, Math.min(1, (p.pos.y - 8) / 12)) * 11;
      p.pos.x = THREE.MathUtils.clamp(p.pos.x, -C / 2 - folga, C / 2 + folga);
      p.pos.z = THREE.MathUtils.clamp(p.pos.z, -L / 2 - folga - 8, L / 2 + folga + 8);
      p.pos.y = Math.min(p.pos.y, 25.5);
    }
  }

  /** O último passo: inclinação, impacto e a trava da cabeça (por cima da pose suavizada, sem mexer nela). */
  private acabar(q: QuadroDoPalco, plano: Plano, dt: number, manual: boolean): Pose {
    const o = this.saida;
    o.pos.copy(this.atual.pos); o.olhar.copy(this.atual.olhar); o.fov = this.atual.fov;
    this.relogioReal += dt;
    const viva = !this.semAdrenalina && !this.reduzido && !manual && !this.replay && !this.replayExterno && !this.decisao && plano !== 'mergulho';
    // INCLINAÇÃO: até 2,6° pro lado da corrida, só na cabine (atrás do gol o horizonte torto enjoa) e com a jogada quente.
    const pra = this.velBola.x;
    const alvo = viva && plano === 'transmissao' && Math.abs(pra) > 3 ? -Math.sign(pra) * 0.046 * Math.min(1, (Math.abs(pra) - 3) / 9) * Math.min(1, Math.max(0, this.tensao - 22) / 45) : 0;
    this.rolo += (alvo - this.rolo) * (1 - Math.exp(-dt * (alvo ? 2.4 : 1.5)));
    o.rolo = this.rolo;
    if (viva && this.impacto > 0.01) {
      // deslocamento em ângulo (o mesmo tranco em qualquer distância): até 0,55°, 0,35 s
      const d = o.pos.distanceTo(o.olhar), a = this.impacto * this.impacto * 0.0096 * d, t = this.relogioReal;
      o.olhar.x += a * Math.sin(t * 71) * 0.7; o.olhar.y += a * Math.sin(t * 93 + 1.3); o.olhar.z += a * Math.sin(t * 59 + 0.6) * 0.5;
    }
    this.impacto *= Math.exp(-dt * 8.5);
    if (this.deLonge && !manual) {
      // (a bola é o limite de quanto abrir: nunca passa de 64°)
      for (let i = 0; i < 24 && o.fov < 64 && maiorCabeca(o, q) > CABECA_MAX; i++) o.fov = Math.min(64, o.fov * 1.04);
      // (ainda não coube — alguém passou correndo rente à câmera: recua e sobe só neste quadro)
      if (plano === 'golSequencia') for (let i = 0; i < 20 && maiorCabeca(o, q) > CABECA_MAX; i++) { o.pos.sub(o.olhar).multiplyScalar(1.05).add(o.olhar); o.pos.y += 0.5; }
      // ETAPA 6: nos outros planos (a falta direta e a aranha passavam de 12 px com o ângulo no teto), em vez de mover a
      // câmera — recuar a cada quadro era um salto de 5 m (`test:camera-3d`) e recuar devagar não pegava quem corria —
      // o ângulo abre mais, só neste quadro, até `FOV_DA_TRAVA`.
      else for (let i = 0; i < 12 && o.fov < FOV_DA_TRAVA && maiorCabeca(o, q) > CABECA_MAX; i++) o.fov = Math.min(FOV_DA_TRAVA, o.fov * 1.04);
    }
    return o;
  }

  /** ZOOM QUE RESPIRA: o ângulo fecha com a tensão (a curva é quase parada até 25 — calma é calma). */
  private respira(aberto: number, fechado: number): number {
    if (this.semAdrenalina || !this.deLonge) return aberto;
    const t = Math.max(0, Math.min(1, (this.tensao - 20) / 65)), k = t * t * (3 - 2 * t) * (this.reduzido ? 0.5 : 1);
    return aberto + (fechado - aberto) * k;
  }

  /** Régua: sem a mola (o lerp de antes) e sem o tempo mínimo de plano. */
  semMola = false;
  semPlanoMin = false;
  private velPos = new THREE.Vector3();
  private velOlhar = new THREE.Vector3();

  /**
   * ETAPA 6 — O CENTRO DA COMEMORAÇÃO: o autor e os companheiros a menos de 5 m dele (a roda), cada um com peso 1 — a
   * câmera enquadra a festa, não só o autor correndo sozinho. Em metros do palco (centro do campo = 0).
   */
  private centroDaFesta(q: QuadroDoPalco, autorId: string | null): { x: number; z: number } | null {
    const a = this.jogador(q, autorId);
    if (!a) return null;
    let sx = a.x, sz = a.z, n = 1;
    for (const p of q.jogadores) {
      if (p === a || p.f.lado !== a.f.lado) continue;
      if (Math.hypot(p.x - a.x, p.z - a.z) < RODA_DA_FESTA_M) { sx += p.x; sz += p.z; n++; }
    }
    return { x: mx(sx / n), z: mz(sz / n) };
  }

  private jogador(q: QuadroDoPalco, id: string | null | undefined) {
    return id ? q.jogadores.find((j) => j.f.id === id) ?? null : null;
  }

  /**
   * §9 do PDF — ENQUADRAMENTO PREDITIVO: pra onde a bola VAI (quem recebe a bola no ar, o alvo do próximo chute, o
   * próximo toque da agenda), limitado a `raio` metros da bola. A câmera abre o quadro pro lance antes dele acontecer.
   */
  semPreditivo = false;
  private futuro = { x: 0, z: 0, ok: false };
  private bolaFutura(q: QuadroDoPalco, raio: number): { x: number; z: number } | null {
    const prox = q.agenda?.length && q.t !== undefined ? q.agenda.reduce((a, b) => (b.em >= q.t! - 0.05 && (!a || b.em < a.em) ? b : a), null as (typeof q.agenda)[number] | null) : null;
    const f = q.recebe ?? q.mira ?? (prox && prox.em - (q.t ?? 0) < 1.5 ? prox : null);
    if (this.semPreditivo || !f) return null;
    let dx = f.x - q.bola.x, dz = f.z - q.bola.z;
    const d = Math.hypot(dx, dz);
    if (d > raio) { dx *= raio / d; dz *= raio / d; }
    return { x: mx(q.bola.x + dx), z: mz(q.bola.z + dz) };
  }
  /** Suaviza a bola futura (ela muda a cada passe: sem isso o olhar daria tranco). */
  private suavizarFuturo(f: { x: number; z: number } | null, bx: number, bz: number, dt: number): { x: number; z: number } {
    const ax = f?.x ?? bx, az = f?.z ?? bz;
    if (!this.futuro.ok) { this.futuro.x = ax; this.futuro.z = az; this.futuro.ok = true; }
    const k = 1 - Math.exp(-dt * 3);
    this.futuro.x += (ax - this.futuro.x) * k; this.futuro.z += (az - this.futuro.z) * k;
    return this.futuro;
  }

  /**
   * Os planos DE LONGE: a mesma gramática de TV (cabine, atrás do gol, replay, decisão, festa), do alto e afastada.
   * Devolve false nos que não mudam (o mergulho).
   */
  private calcularDeLonge(plano: Plano, q: QuadroDoPalco, dt: number, out: Pose): boolean {
    const bx = mx(q.bola.x), bz = mz(q.bola.z);
    const s = (plano === 'atrasDoGol' || plano === 'golCongelado' ? this.ladoDoGol : this.ladoDoAtaque) === 'home' ? 1 : -1;
    const j = (id: string | null | undefined) => { const p = this.jogador(q, id); return p ? { x: mx(p.x), z: mz(p.z) } : { x: bx, z: bz }; };
    switch (plano) {
      case 'torcida': {
        const r = this.reacao;
        poseDaTorcida(r?.lado ?? this.ladoDoGol, r?.s ?? 1, this.noPlano, out);
        return true;
      }
      case 'transmissao': {
        const fu = this.suavizarFuturo(this.bolaFutura(q, 18), bx, bz, dt);
        if (this.visao === 'tv') {
          // TV: a câmera principal da transmissão, no alto da arquibancada — anda com a bola no comprimento, mal respira
          const ox = bx * 0.75 + fu.x * 0.25, oz = bz * 0.75 + fu.z * 0.25;
          // (no fundo do anel de cima, sob a cobertura: a arquibancada tem 28 m de fundo e o teto está a 27,8 m —
          // mais atrás a câmera entrava na parede)
          out.pos.set(ox * 0.72, 26.8, -L / 2 - 33);
          out.olhar.set(ox * 0.86, 0, oz * 0.2 + 4);
          out.fov = this.respira(44, 37);
          return true;
        }
        // quente: o olhar vai mais pra bola (o quadro está fechado); frio: abre pra onde ela vai
        const t = Math.max(0, Math.min(1, (this.tensao - 20) / 65)), w = 0.3 - 0.12 * t;
        const ox = bx * (1 - w) + fu.x * w, oz = bz * (1 - w) + fu.z * w;
        out.pos.set(ox * (0.8 + 0.06 * t), 25 - 2.5 * t, -L / 2 - 26 + 4 * t);
        out.olhar.set(ox * (0.9 + 0.08 * t), 0.4 * t, oz * (0.3 + 0.5 * t) + 3 * (1 - t));
        out.fov = this.respira(39 - 4 * this.caos, 21 - 1.5 * this.caos);
        return true;
      }
      case 'atrasDoGol':
      case 'golCongelado': {
        // O PLANO DO GOLEIRO, ALTO: debaixo da cobertura, vendo a onda de ataque chegar.
        const fu = plano === 'atrasDoGol' ? this.suavizarFuturo(this.bolaFutura(q, 9), bx, bz, dt) : { x: bx, z: bz };
        out.pos.set(s * (C / 2 + 18), 19.5, bz * 0.35);
        out.olhar.set(bx * 0.7 + fu.x * 0.18 + s * (C / 2) * 0.12, 0.8, bz * 0.78 + fu.z * 0.18);
        out.fov = plano === 'golCongelado' ? 34 : this.respira(44, 33);
        return true;
      }
      case 'aranha': {
        // Nas costas do ataque, presa no cabo: entra alta (27 m) e desce até 17 m enquanto a corrida anda.
        const s = this.aranha.s;   // (o lado fica o da entrada: um toque do rival não vira a câmera de ponta-cabeça)
        const k = Math.min(1, this.noPlano / 2.6), e = k * k * (3 - 2 * k), fu = this.suavizarFuturo(this.bolaFutura(q, 16), bx, bz, dt);
        out.pos.set(bx - s * (33 - 4 * e), 27 - 10 * e, bz * 0.72);
        out.olhar.set(bx + s * (9 + 3 * e) + (fu.x - bx) * 0.25, 0.6, bz * 0.9 + (fu.z - bz) * 0.25);
        out.fov = 41 - 4 * e;
        return true;
      }
      case 'golSequencia': {
        // O GOL EM PLANO-SEQUÊNCIA: começa rente à festa e puxa pra trás e pra cima, sem corte, até o estádio inteiro explodir.
        const a = this.centroDaFesta(q, this.roteiroGol?.autor ?? q.festa?.id ?? null) ?? j(this.roteiroGol?.autor ?? q.festa?.id);
        if (!this.seq.ok) this.seq = { t: 0, x0: a.x, z0: a.z, ok: true };
        // A grua espera a FESTA: o campo congela no gol e o autor só arranca ~1,8 s depois. Sem isto ela subia com todo mundo
        // parado (trava: 3 s no plano, sobe de qualquer jeito).
        if (q.festa || this.noPlano > 3) this.seq.t += dt;
        this.seq.x0 += (a.x - this.seq.x0) * Math.min(1, dt * 5); this.seq.z0 += (a.z - this.seq.z0) * Math.min(1, dt * 5);
        const k = Math.min(1, Math.max(0, (this.seq.t - 0.35) / 2.9)), e = k * k * (3 - 2 * k);
        const lz = this.seq.z0 < 0 ? 1 : -1, x0 = this.seq.x0, z0 = this.seq.z0;
        const de = { x: x0 - s * 23, y: 11, z: z0 + lz * 17 }, pra = { x: x0 * 0.12 - s * 8, y: 46, z: z0 * 0.1 + lz * 6 };
        // (o caminho é um arco: sobe antes de recuar, como uma grua)
        out.pos.set(de.x + (pra.x - de.x) * e, de.y + (pra.y - de.y) * Math.pow(e, 0.8), de.z + (pra.z - de.z) * e);
        out.olhar.set(x0 + s * 6 * e, 1.6 + 5 * e, z0 - lz * 4 * e);
        out.fov = 36 + 18 * e;
        // O GIRO (Etapa 6): nos primeiros 1,2 s, a câmera sai de onde estava (a rede) e chega ao enquadramento da festa.
        const gi = this.giro;
        if (gi) {
          gi.t += dt;
          const u = Math.min(1, gi.t / GIRO_DA_FESTA_S), w = u * u * (3 - 2 * u);
          out.pos.lerpVectors(gi.pos, out.pos, w);
          out.olhar.lerpVectors(gi.olhar, out.olhar, w);
          out.fov = gi.fov + (out.fov - gi.fov) * w;
          if (u >= 1) this.giro = null;
        }
        return true;
      }
      case 'close':
      case 'orbita': {
        // A FESTA: a câmera sobe e gira devagar em volta do autor, com o estádio atrás.
        const a = j(this.roteiroGol?.autor ?? q.festa?.id ?? q.dono?.id);
        this.orbitaAng += dt * 0.16;
        const r = 30, ang = (s > 0 ? Math.PI : 0) + 0.8 * Math.sin(this.orbitaAng);
        out.pos.set(a.x + Math.cos(ang) * r, 13, a.z + Math.sin(ang) * r);
        out.olhar.set(a.x, 2.2, a.z);
        out.fov = 38;
        return true;
      }
      case 'decisao': {
        // A DECISÃO: do alto, atrás do craque, o gol e as opções no quadro.
        const a = j(this.decisao?.id);
        if (this.decisao) this.decisao.ang += dt * 0.18;
        const ang = (s > 0 ? Math.PI : 0) + 0.42 * Math.sin((this.decisao?.ang ?? 0) * 2 - 0.8);
        out.pos.set(a.x + Math.cos(ang) * 25, 12, a.z + Math.sin(ang) * 25);
        out.olhar.set(a.x + s * 7, 0.8, a.z * 0.8);
        out.fov = 33;
        return true;
      }
      case 'faltaDireta': {
        // A câmera fica onde a falta foi armada (o olhar segue a bola): quando ela sai, a cobrança some do quadro, e recalcular
        // o lugar pela bola em voo jogava a câmera pro lado.
        const f = this.falta;
        // (a bola foi rearmada perto — a jogada encadeada da Etapa 6 ajeita o lugar da falta: a câmera DESLIZA até lá; só
        // corta quando é outra falta, longe. Cortar sempre era um salto de 5 m no mesmo plano, `test:camera-3d`)
        const mudou = q.cobranca?.direta ? Math.hypot(f.x - mx(q.cobranca.x), f.z - mz(q.cobranca.z)) : 0;
        if (q.cobranca?.direta && (!f.ok || mudou > 1.5)) { if (!f.ok || mudou > 8) this.pular = true; f.ok = true; f.x = mx(q.cobranca.x); f.z = mz(q.cobranca.z); f.s = q.cobranca.lado === 'away' ? -1 : 1; }
        const gx = f.s * (C / 2), dx = gx - f.x, dz = -f.z, d = Math.hypot(dx, dz) || 1;
        out.pos.set(f.x - (dx / d) * 24, 10.5, f.z - (dz / d) * 24);
        out.olhar.set(bx + (dx / d) * 13, 1.1, bz + (dz / d) * 13);
        out.fov = 34;
        return true;
      }
      case 'acompanha': {
        const a = j(q.dono?.id);
        out.pos.set(a.x - s * 30, 17, a.z * 0.9);
        out.olhar.set(a.x + s * 10, 1, a.z);
        out.fov = 42;
        return true;
      }
      case 'replayLateral': {
        // A cabine do outro lado, na altura dos camarotes.
        out.pos.set(bx - s * 8, 17, this.beira * (L / 2 + 16));
        out.olhar.set(bx + s * 2, 0.8, bz);
        out.fov = 33;
        return true;
      }
      case 'replayGol': {
        const sg = (this.replay?.ladoDoGol ?? this.replayExterno?.lado) === 'away' ? -1 : 1;
        out.pos.set(sg * (C / 2 + 17), 17, bz * 0.3);
        out.olhar.set(sg * Math.min(sg * bx, C / 2 + 1), 0.8, bz * 0.85);
        out.fov = 34;
        return true;
      }
      default: return false;
    }
  }

  private calcular(plano: Plano, q: QuadroDoPalco, dt: number, out: Pose): Pose {
    const bx = mx(q.bola.x), bz = mz(q.bola.z);
    if (this.deLonge && this.calcularDeLonge(plano, q, dt, out)) return out;
    const s = (plano === 'atrasDoGol' || plano === 'golCongelado' ? this.ladoDoGol : this.ladoDoAtaque) === 'home' ? 1 : -1;
    switch (plano) {
      case 'mergulho': {
        // De cima (enquadramento do campo 2D) até a transmissão.
        const tv = this.calcular('transmissao', q, dt, this.tmp2);
        const k = ease(Math.min(1, this.noPlano / this.mergulhoS));
        // Começa em cima de onde a bola está (como o 2D, que puxa pra bola): em tela em pé, partindo do
        // centro do campo, a jogada na área ficava fora do quadro no começo do mergulho.
        // (em curva, pela frente da cobertura: em linha reta a câmera atravessava a laje e a tela ficava escura por um instante)
        const u = 1 - k, p0 = { x: bx * 0.7, y: 95, z: bz * 0.5 - 1 };
        out.pos.set(u * u * p0.x + 2 * u * k * tv.pos.x + k * k * tv.pos.x, u * u * p0.y + 2 * u * k * 20 + k * k * tv.pos.y, u * u * p0.z + 2 * u * k * -20 + k * k * tv.pos.z);
        out.olhar.set(bx * 0.7, 0, bz * 0.5).lerp(tv.olhar, k);
        out.fov = 52 + (tv.fov - 52) * k;
        return out;
      }
      case 'transmissao':
        // Pórtico pendurado na cobertura da arquibancada sul. 26/11 (fundador): um pouco mais de longe — mais
        // campo no quadro, menos detalhe por jogador (o jogo lê melhor e o 3D parece mais bem acabado).
        // (fica sob a laje da cobertura, que está a 27,8 m, e 8 m acima das cadeiras do anel de cima)
        {
          // (§9: 70% a bola, 30% pra onde ela vai — até 18 m à frente)
          const fu = this.suavizarFuturo(this.bolaFutura(q, 18), bx, bz, dt);
          const ox = bx * 0.7 + fu.x * 0.3, oz = bz * 0.7 + fu.z * 0.3;
          out.pos.set(ox * 0.8, 25, -L / 2 - 26);
          out.olhar.set(ox * 0.9, 0, oz * 0.3 + 3);
        }
        out.fov = 41;
        return out;
      case 'atrasDoGol':
      case 'golCongelado': {
        // No fosso entre as placas e a arquibancada, atrás do gol atacado.
        // (§9: o olhar leva um quarto pra onde a bola vai — o cruzamento abre o quadro pra quem cabeceia; até 9 m)
        const fu = plano === 'atrasDoGol' ? this.suavizarFuturo(this.bolaFutura(q, 9), bx, bz, dt) : { x: bx, z: bz };
        out.pos.set(s * (C / 2 + 9), 7, bz * 0.3);
        out.olhar.set(bx * 0.75 + fu.x * 0.25, 1.2, bz * 0.75 + fu.z * 0.25);
        out.fov = 44;
        return out;
      }
      case 'acompanha': {
        const d = this.jogador(q, q.dono?.id);
        const ax = d ? mx(d.x) : bx, az = d ? mz(d.z) : bz;
        out.pos.set(ax - s * 14, 7, az * 0.9);
        out.olhar.set(ax + s * 10, 1, az);
        out.fov = 55;
        return out;
      }
      case 'close': {
        // De frente pro protagonista (autor do gol, ou quem tem a bola), na altura do peito.
        const id = this.roteiroGol?.autor ?? q.festa?.id ?? q.dono?.id;
        const j = this.jogador(q, id) ?? this.jogador(q, q.dono?.id);
        const px = j ? mx(j.x) : bx, pz = j ? mz(j.z) : bz;
        const vel = j ? Math.hypot(j.vx, j.vz) : 0;
        // Frente = pra onde corre; parado, de frente pro centro do campo.
        const fx = vel > 0.6 ? j!.vx / vel : -Math.sign(px || 1), fz = vel > 0.6 ? j!.vz / vel : 0;
        out.pos.set(px + fx * 5 - fz * 1.6, 1.7, pz + fz * 5 + fx * 1.6);
        out.olhar.set(px, 1.25, pz);
        out.fov = 30;
        return out;
      }
      case 'orbita': {
        const id = this.roteiroGol?.autor ?? q.festa?.id ?? q.dono?.id;
        const j = this.jogador(q, id);
        const px = j ? mx(j.x) : bx, pz = j ? mz(j.z) : bz;
        this.orbitaAng += dt * 0.45;
        out.pos.set(px + Math.cos(this.orbitaAng) * 7, 2.6, pz + Math.sin(this.orbitaAng) * 7);
        out.olhar.set(px, 1.1, pz);
        out.fov = 38;
        return out;
      }
      case 'decisao': {
        // Congelado: balança devagar num arco ATRÁS do craque, com o gol ao fundo. (A volta
        // inteira passava pelo lado do gol e o craque saía do quadro — o atleta é maior que o boneco leve.)
        const j = this.jogador(q, this.decisao?.id);
        const px = j ? mx(j.x) : bx, pz = j ? mz(j.z) : bz;
        if (this.decisao) this.decisao.ang += dt * 0.18;
        const a = (s > 0 ? Math.PI : 0) + 0.65 * Math.sin((this.decisao?.ang ?? 0) * 2 - 0.8);
        out.pos.set(px + Math.cos(a) * 6.5, 2.3, pz + Math.sin(a) * 6.5);
        out.olhar.set(px + s * 3, 1.1, pz);
        out.fov = 36;
        return out;
      }
      case 'faltaDireta': {
        // Atrás da bola, na reta do gol, um pouco acima da cabeça do cobrador: a barreira e o gol no quadro.
        const gx = q.cobranca?.lado === 'away' ? -C / 2 : C / 2;
        const dx = gx - bx, dz = -bz, d = Math.hypot(dx, dz) || 1;
        out.pos.set(bx - (dx / d) * 9, 2.8, bz - (dz / d) * 9 + 1.2);
        out.olhar.set(bx + (dx / d) * 14, 1.1, bz + (dz / d) * 14);
        out.fov = 40;
        return out;
      }
      case 'replayLateral': {
        // Beira do campo, na altura do bandeirinha, do lado da bola.
        out.pos.set(bx - s * 9, 2.4, this.beira * (L / 2 + 2.6));
        out.olhar.set(bx + s * 2, 1, bz);
        out.fov = 36;
        return out;
      }
      case 'replayGol': {
        // Atrás da rede, baixa, olhando pro campo ATRAVÉS do gol. O olhar nunca passa da linha: a 2,5 m da
        // linha e mirando a bola, a câmera ficava DENTRO do gol com a bola a 1 m, embaixo do quadro — o último
        // terço do replay de todo gol era a rede vazia (`estudo:camera-3d`).
        const sg = (this.replay?.ladoDoGol ?? this.replayExterno?.lado) === 'away' ? -1 : 1;
        const naFrente = sg * Math.min(sg * bx, C / 2 - 4);
        out.pos.set(sg * (C / 2 + 5.2), 1.25, bz * 0.3);
        out.olhar.set(naFrente, 0.9, bz * 0.8);
        out.fov = 46;
        return out;
      }
    }
  }
}
