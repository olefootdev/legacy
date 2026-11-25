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

const C = 105;
const L = 68;
const mx = (x: number) => x - C / 2;
const mz = (z: number) => z - L / 2;

/** Botões do /dev/3d: 'auto' = o diretor manda. */
export type ModoCamera = 'auto' | 'tv' | 'gol' | 'segue' | 'close' | 'orbita';
export type Plano = 'mergulho' | 'transmissao' | 'atrasDoGol' | 'acompanha' | 'close' | 'orbita' | 'replayLateral' | 'replayGol' | 'decisao' | 'golCongelado';

export interface Pose { pos: THREE.Vector3; olhar: THREE.Vector3; fov: number }

interface Gravado { t: number; q: QuadroDoPalco }
interface Replay { de: number; ate: number; t: number; ladoDoGol: 'home' | 'away'; autor: string | null }

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Cópia rasa do quadro (posições mudam a cada quadro; fichas são estáveis). */
function copiar(q: QuadroDoPalco): QuadroDoPalco {
  return { ...q, jogadores: q.jogadores.map((j) => ({ ...j })), bola: { ...q.bola }, fitas: [], arcos: [], rastro: [], trilhaDoMatador: [] };
}

export class Diretor3D {
  modo: ModoCamera = 'auto';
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
   * O gol que a câmera de trás do gol está filmando ('home' = o gol que o time da casa ataca). Separado de
   * `ladoDoAtaque`: esse muda a cada toque de um rival, e a câmera atravessava o campo voando (110 m) no meio
   * da jogada.
   */
  private ladoDoGol: 'home' | 'away' = 'home';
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
    this.gravacao = []; this.replay = null; this.roteiroGol = null; this.decisao = null; this.lentoAte = 0; this.replayExterno = null;
    this.mergulhoS = curto ? 0.9 : 2.2;
    this.bolaAntes = null; this.chuteAte = -1; this.bolaDoQuadro = null;
    this.plano = 'transmissao'; // força o corte mesmo se já estava no mergulho
    this.trocar('mergulho');
  }

  /**
   * A bola está voando pro gol? (sem dono, rápida, e a reta dela cruza a linha de fundo perto das traves.)
   * Devolve o time que ataca esse gol. É o chute de qualquer distância — o de fora da área saía filmado
   * da transmissão, a 50 m da bola.
   */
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
    return Math.abs(zNaLinha - L / 2) < 9 && lado === this.ladoDoAtaque ? lado : null;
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
    this.roteiroGol = { fase: 'congela', ate: 0.6, autor: autorId ?? this.ultimoDono, lado };
    this.gravar(q, true);
    this.tGol = this.tJogo;
    this.trocar('golCongelado');
  }
  private tGol = 0;
  private ultimoDono: string | null = null;

  /** O 2D terminou o roteiro do gol (giz/seguir): solta a câmera. */
  fimDoGol(): void { this.roteiroGol = null; this.replayExterno = null; this.trocar('transmissao'); }

  /** Botão "Repetir" do lab: reprisa os últimos 7 s. */
  repetir(): void {
    const ult = this.gravacao[this.gravacao.length - 1];
    if (!ult) return;
    this.replay = { de: Math.max(this.gravacao[0]!.t, ult.t - 7), ate: ult.t, t: Math.max(this.gravacao[0]!.t, ult.t - 7), ladoDoGol: this.ladoDoAtaque, autor: null };
    this.irPraBeira(ult.q);
  }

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
    this.tJogo = tJogo;
    this.noPlano += dt;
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
        if (rg.fase === 'congela') { rg.fase = 'close'; rg.ate = 1.8; this.trocar('close'); }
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
    if (bq && Math.hypot(q.bola.x - bq.x, q.bola.z - bq.z) > 12) { this.pular = true; this.chuteAte = -1; this.bolaAntes = null; }
    this.bolaDoQuadro = { x: q.bola.x, z: q.bola.z };
    const golAntes = this.ladoDoGol;
    const chute = !this.replay ? this.chuteNoAr(q, tJogo) : null;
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
      if (chute) { this.ladoDoAtaque = chute; this.ladoDoGol = chute; this.chuteAte = tJogo + 1.2; this.trocar('atrasDoGol'); if (chute !== golAntes) this.pular = true; }
      else if (tJogo < this.chuteAte) { /* a bola ainda está chegando: fica atrás do gol */ }
      // Jogada já dentro da área: o mergulho não espera acabar.
      else if (this.plano === 'mergulho' && this.noPlano < this.mergulhoS && !(q.cinema && this.noPlano > 0.45 && ate < 20)) { /* segue mergulhando */ }
      else {
        const terco = q.bola.x > C * 0.7 ? 'home' : q.bola.x < C * 0.3 ? 'away' : null;
        // Atrás do gol só no ATAQUE (último terço de quem tem a bola) — a saída de bola no próprio campo
        // ficava filmada de trás do gol errado. Uma vez lá, fica até a jogada voltar pro meio-campo.
        const jaLa = this.plano === 'atrasDoGol' && this.ladoDoGol === this.ladoDoAtaque && ate < 46;
        if (q.cinema && (ate < C * 0.3 || jaLa)) {
          if (this.plano !== 'atrasDoGol') this.ladoDoGol = this.ladoDoAtaque;
          this.trocar('atrasDoGol');
        } else this.trocar('transmissao');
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
    const seco = (this.pular && !manual) || (this.corte && !manual && plano !== 'mergulho' && (plano !== 'transmissao' || this.veioDe !== 'mergulho'));
    // (Do mergulho pra transmissão a câmera continua descendo; de qualquer outro plano é corte — deslizando,
    // ela saía de trás do gol e voava 70 m até o pórtico por cima da jogada.)
    this.corte = false; this.pular = false;
    const rate = plano === 'transmissao' ? 2.2 : plano === 'orbita' || plano === 'decisao' ? 6 : plano === 'mergulho' ? 50 : 3.6;
    const k = seco ? 1 : 1 - Math.exp(-dt * rate);
    // O OLHAR segue a bola mais rápido que o corpo da câmera: de perto (atrás do gol, beira do campo) um
    // cruzamento ou um chute saía do quadro enquanto a câmera ainda virava.
    const perto = plano === 'atrasDoGol' || plano === 'golCongelado' || plano === 'replayGol' || plano === 'replayLateral' || plano === 'acompanha';
    const kOlhar = seco ? 1 : perto ? 1 - Math.exp(-dt * 14) : plano === 'transmissao' ? 1 - Math.exp(-dt * 4.5) : k;
    this.atual.pos.lerp(alvo.pos, k);
    this.atual.olhar.lerp(alvo.olhar, kOlhar);
    this.atual.fov += (alvo.fov - this.atual.fov) * k;
    return this.atual;
  }

  private jogador(q: QuadroDoPalco, id: string | null | undefined) {
    return id ? q.jogadores.find((j) => j.f.id === id) ?? null : null;
  }

  private calcular(plano: Plano, q: QuadroDoPalco, dt: number, out: Pose): Pose {
    const bx = mx(q.bola.x), bz = mz(q.bola.z);
    const s = (plano === 'atrasDoGol' || plano === 'golCongelado' ? this.ladoDoGol : this.ladoDoAtaque) === 'home' ? 1 : -1;
    switch (plano) {
      case 'mergulho': {
        // De cima (enquadramento do campo 2D) até a transmissão.
        const tv = this.calcular('transmissao', q, dt, this.tmp2);
        const k = ease(Math.min(1, this.noPlano / this.mergulhoS));
        // Começa em cima de onde a bola está (como o 2D, que puxa pra bola): em tela em pé, partindo do
        // centro do campo, a jogada na área ficava fora do quadro no começo do mergulho.
        out.pos.set(bx * 0.7, 95, bz * 0.5 - 1).lerp(tv.pos, k);
        out.olhar.set(bx * 0.7, 0, bz * 0.5).lerp(tv.olhar, k);
        out.fov = 52 + (tv.fov - 52) * k;
        return out;
      }
      case 'transmissao':
        // Pórtico pendurado na cobertura da arquibancada sul.
        out.pos.set(bx * 0.8, 21, -L / 2 - 20);
        out.olhar.set(bx * 0.9, 0, bz * 0.3 + 3);
        out.fov = 40;
        return out;
      case 'atrasDoGol':
      case 'golCongelado': {
        // No fosso entre as placas e a arquibancada, atrás do gol atacado.
        out.pos.set(s * (C / 2 + 6.5), 5.5, bz * 0.3);
        out.olhar.set(bx, 1.2, bz);
        out.fov = 42;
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
