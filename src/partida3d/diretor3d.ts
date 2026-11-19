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
  replayExterno: { progresso: number; lado: 'home' | 'away' } | null = null;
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
  private atual: Pose = { pos: new THREE.Vector3(0, 95, -1), olhar: new THREE.Vector3(), fov: 45 };
  private tmp: Pose = { pos: new THREE.Vector3(), olhar: new THREE.Vector3(), fov: 40 };
  private tmp2: Pose = { pos: new THREE.Vector3(), olhar: new THREE.Vector3(), fov: 40 };

  /** Velocidade da IMAGEM (animação dos corpos): parada no congelamento, lenta no replay. */
  escalaDaImagem(): number {
    if (this.decisao || this.roteiroGol?.fase === 'congela') return 0;
    if (this.replay) return 0.42;
    return this.tJogo < this.lentoAte ? 0.4 : 1;
  }

  /** Recomeço (lance novo do zero): esquece a gravação e abre com o mergulho. */
  reiniciar(): void {
    this.gravacao = []; this.replay = null; this.roteiroGol = null; this.decisao = null; this.lentoAte = 0; this.replayExterno = null;
    this.trocar('mergulho');
  }

  /** Multiplicador do tempo do jogo (0 = parado: decisão, replay, imagem congelada). */
  escala(): number {
    if (this.decisao || this.replay || this.roteiroGol?.fase === 'congela') return 0;
    return this.tJogo < this.lentoAte ? 0.4 : 1;
  }

  emReplay(): boolean { return this.replay !== null; }
  emDecisao(): boolean { return this.decisao !== null; }

  /** Fase 4: a bola chegou no craque e o manager decide. O jogo para; a câmera gira em volta dele. */
  congelar(id: string): void { if (!this.decisao) { this.decisao = { id, ang: 0 }; this.trocar('decisao'); } }
  /** Escolheu: o jogo volta em câmera lenta por 1,2 s de jogo. */
  soltar(): void { this.decisao = null; this.lentoAte = this.tJogo + 1.2; this.trocar('atrasDoGol'); }

  /** O coreógrafo avisou que a bola entrou (consumirCongelamento). */
  golEntrou(q: QuadroDoPalco): void {
    // Na hora em que entra a bola já não tem dono: vale o último time que atacou.
    const lado = this.ladoDoAtaque;
    // Autor = o último a tocar antes da bola entrar (a `festa` do coreógrafo só chega 0,7 s depois).
    this.roteiroGol = { fase: 'congela', ate: 0.6, autor: this.ultimoDono, lado };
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
    this.trocar('replayLateral');
  }

  private trocar(p: Plano): void { if (this.plano !== p) { this.plano = p; this.corte = true; this.noPlano = 0; } }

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
      this.trocar(this.replayExterno.progresso < 0.62 ? 'replayLateral' : 'replayGol');
      this.ladoDoAtaque = this.replayExterno.lado;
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
          this.trocar('replayLateral');
        }
      }
    }

    // ── Plano automático ao vivo ──────────────────────────────────────────
    if (!this.replay && !this.roteiroGol && !this.decisao) {
      if (this.plano === 'mergulho' && this.noPlano < 2.2) { /* segue mergulhando */ }
      else {
        const terco = q.bola.x > C * 0.7 ? 'home' : q.bola.x < C * 0.3 ? 'away' : null;
        if (q.cinema && terco) { this.ladoDoAtaque = terco; this.trocar('atrasDoGol'); }
        else if (this.plano !== 'atrasDoGol' || !q.cinema) this.trocar('transmissao');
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
    const seco = this.corte && !manual && plano !== 'transmissao' && plano !== 'mergulho';
    this.corte = false;
    const rate = plano === 'transmissao' ? 2.2 : plano === 'orbita' || plano === 'decisao' ? 6 : plano === 'mergulho' ? 50 : 3.6;
    const k = seco ? 1 : 1 - Math.exp(-dt * rate);
    this.atual.pos.lerp(alvo.pos, k);
    this.atual.olhar.lerp(alvo.olhar, k);
    this.atual.fov += (alvo.fov - this.atual.fov) * k;
    return this.atual;
  }

  private jogador(q: QuadroDoPalco, id: string | null | undefined) {
    return id ? q.jogadores.find((j) => j.f.id === id) ?? null : null;
  }

  private calcular(plano: Plano, q: QuadroDoPalco, dt: number, out: Pose): Pose {
    const bx = mx(q.bola.x), bz = mz(q.bola.z);
    const s = this.ladoDoAtaque === 'home' ? 1 : -1;
    switch (plano) {
      case 'mergulho': {
        // De cima (enquadramento do campo 2D) até a transmissão.
        const tv = this.calcular('transmissao', q, dt, this.tmp2);
        const k = ease(Math.min(1, this.noPlano / 2.2));
        out.pos.set(0, 95, -1).lerp(tv.pos, k);
        out.olhar.set(0, 0, 0).lerp(tv.olhar, k);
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
        // Congelado: gira devagar em volta do craque, com o gol ao fundo.
        const j = this.jogador(q, this.decisao?.id);
        const px = j ? mx(j.x) : bx, pz = j ? mz(j.z) : bz;
        if (this.decisao) this.decisao.ang += dt * 0.18;
        const a = (this.decisao?.ang ?? 0) + (s > 0 ? Math.PI : 0) - 0.5;
        out.pos.set(px + Math.cos(a) * 6.5, 2.3, pz + Math.sin(a) * 6.5);
        out.olhar.set(px + s * 3, 1.1, pz);
        out.fov = 36;
        return out;
      }
      case 'replayLateral': {
        // Beira do campo, na altura do bandeirinha, do lado da bola.
        const lado = bz > 0 ? 1 : -1;
        out.pos.set(bx - s * 9, 2.4, lado * (L / 2 + 2.6));
        out.olhar.set(bx + s * 2, 1, bz);
        out.fov = 36;
        return out;
      }
      case 'replayGol': {
        const sg = (this.replay?.ladoDoGol ?? this.replayExterno?.lado) === 'away' ? -1 : 1;
        out.pos.set(sg * (C / 2 + 2.5), 1.9, bz * 0.15);
        out.olhar.set(bx, 1, bz);
        out.fov = 34;
        return out;
      }
    }
  }
}
