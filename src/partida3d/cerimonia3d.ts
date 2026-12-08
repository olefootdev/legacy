/**
 * NOITE DE FINAL (Fase 1): a CERIMÔNIA antes do apito — um roteiro de ~36 s que só usa o que o palco já sabe
 * desenhar (22 posições + bola + a câmera). Nada aqui decide o jogo: no fim, os 22 estão exatamente onde o
 * coreógrafo começa a partida (o primeiro quadro dele), e a partida segue de lá.
 *
 *   0 – 10,5 s  CHEGADA   a câmera vem de fora da cidade, passa por cima da cobertura e desce até a boca do túnel
 *  10 – 29 s    ENTRADA   os dois times saem do túnel em fila, ANDANDO (Onda 3: o andar da Epic, 2,3 m/s), o goleiro
 *                         na frente, sobem até a linha e abrem pros lados; fogos, fumaça e papel picado
 *  29 – 34,5 s  HINO      5,5 s: os 22 de pé virados pras câmeras, a torcida de pé com cachecol e o mosaico
 *                         OLEFOOT subindo na arquibancada norte; a câmera passa rosto por rosto
 *  34,5 – 42,5 s POSIÇÕES cada um trota pro seu lugar do pontapé inicial; a câmera sobe até a de TV
 *
 * Quem se mexe acima de 3,4 m/s fica de frente pra onde corre (corpo.ts); parado, olha a bola. Por isso a bola
 * fica escondida LONGE, do lado das câmeras, até o hino acabar: parados, todos olham pra lá.
 */
import * as THREE from 'three';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import type { Pose } from './diretor3d';

const C = 105;
const L = 68;
/** Mundo → metros do campo. */
const ex = (x: number) => x + C / 2;
const ez = (z: number) => z + L / 2;

export type FaseDaCerimonia = 'chegada' | 'entrada' | 'hino' | 'posicoes' | 'fim';

export const TEMPOS = { entrada: 10, hino: 29, posicoes: 34.5, fim: 42.5 } as const;
/** m/s: andando (o andar da Epic vai até ~1,9–2,6 m/s; o caminho mais longo tem ~42 m e cabe em 19 s). */
const V_ENTRADA = 2.3;
const Z_LINHA = 20;           // a linha do hino (metros do campo; 14 m dentro da lateral das câmeras)
const PASSO_LINHA = 1.25;     // um jogador a cada 1,25 m

interface Caminho { pts: THREE.Vector2[]; comp: number[]; total: number; inicio: number; v: number }

function caminho(pts: THREE.Vector2[], inicio: number, v: number): Caminho {
  const comp = [0];
  for (let i = 1; i < pts.length; i++) comp.push(comp[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!));
  return { pts, comp, total: comp[comp.length - 1]!, inicio, v };
}

/** Onde está e a que velocidade, `t` segundos depois do começo (freia no último 1,5 m). */
function noCaminho(c: Caminho, t: number): { x: number; z: number; vx: number; vz: number } {
  const dt = Math.max(0, t - c.inicio);
  // anda a v e freia suave no fim (a distância percorrida segue a velocidade que cai)
  const freio = 1.5, sFreio = c.total - freio;
  let s = c.v * dt, v = c.v;
  if (s > sFreio) {
    const tf = dt - sFreio / c.v;                     // tempo dentro do freio
    const tTotal = (2 * freio) / c.v;                 // desacelera linear até 0
    const u = Math.min(1, tf / tTotal);
    s = sFreio + freio * (1 - (1 - u) * (1 - u));
    v = c.v * (1 - u);
  }
  if (dt <= 0) v = 0;
  s = Math.min(s, c.total);
  let i = 1;
  while (i < c.comp.length - 1 && c.comp[i]! < s) i++;
  const a = c.pts[i - 1]!, b = c.pts[i]!;
  const seg = Math.max(1e-6, c.comp[i]! - c.comp[i - 1]!);
  const k = THREE.MathUtils.clamp((s - c.comp[i - 1]!) / seg, 0, 1);
  const dx = (b.x - a.x) / seg, dz = (b.y - a.y) / seg;
  return { x: a.x + (b.x - a.x) * k, z: a.y + (b.y - a.y) * k, vx: dx * v, vz: dz * v };
}

/** Uma tomada: posições da câmera e pra onde olha, numa curva suave, de `de` até `ate`. */
interface Tomada { de: number; ate: number; pos: THREE.CatmullRomCurve3; olhar: THREE.CatmullRomCurve3; fov: [number, number]; suave?: boolean; /** Câmera na mão + foco no rosto + luz de retrato. */ mao?: boolean }
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const curva = (...p: THREE.Vector3[]) => new THREE.CatmullRomCurve3(p, false, 'centripetal');
const suave = (u: number) => u * u * (3 - 2 * u);

export class Cerimonia3D {
  private caminhos = new Map<string, Caminho>();
  private segunda = new Map<string, Caminho>();
  private tomadas: Tomada[];
  private base: QuadroDoPalco;
  /** O que o palco precisa fazer neste quadro (o palco lê e dispara uma vez). */
  readonly marcos: { em: number; nome: 'fogos' | 'hino' | 'fimDoHino' | 'apito' }[] = [
    { em: 0.6, nome: 'fogos' }, { em: TEMPOS.hino, nome: 'hino' }, { em: TEMPOS.posicoes, nome: 'fimDoHino' }, { em: TEMPOS.fim - 0.2, nome: 'apito' },
  ];

  /**
   * `inicial`: o primeiro quadro do coreógrafo (onde cada um tem que estar no apito).
   * `tunel`: a boca do túnel no mundo (entorno3d.ts).
   */
  constructor(inicial: QuadroDoPalco, tunel: { x: number; z: number }) {
    this.base = { ...inicial, jogadores: inicial.jogadores.map((j) => ({ ...j })), rastro: [], arcos: [], fitas: [], trilhaDoMatador: [], passe: null, dono: null, festa: null, agenda: [], mira: null, recebe: null, gestos: [], toque: undefined, cobranca: null };
    const xt = ex(tunel.x), zt = ez(tunel.z);
    for (const lado of ['home', 'away'] as const) {
      // (o goleiro puxa a fila; o resto na ordem da ficha)
      const time = inicial.jogadores.filter((j) => j.f.lado === lado).sort((a, b) => (a.f.slot === 'gol' ? -1 : b.f.slot === 'gol' ? 1 : 0));
      const s = lado === 'home' ? -1 : 1;
      const cx = xt + s * 0.8;
      time.forEach((j, k) => {
        const n = time.length;
        const inicio = new THREE.Vector2(cx, zt - 0.6 - k * 1.4);
        const curvaNaLinha = new THREE.Vector2(cx, Z_LINHA);
        // quem sai primeiro vai mais longe: a fila abre do meio pra fora e cada um para no seu lugar
        const lugar = new THREE.Vector2(xt + s * (1.0 + (n - 1 - k) * PASSO_LINHA), Z_LINHA);
        this.caminhos.set(j.f.id, caminho([inicio, curvaNaLinha, lugar], TEMPOS.entrada, V_ENTRADA));
        // depois do hino: trota pro lugar do pontapé inicial (o goleiro vai mais rápido, é longe)
        const alvo = new THREE.Vector2(j.x, j.z);
        const d = lugar.distanceTo(alvo);
        this.segunda.set(j.f.id, caminho([lugar, alvo], TEMPOS.posicoes + 0.15 * (k % 4), THREE.MathUtils.clamp(d / 6.2, 3.6, 7.6)));
      });
    }

    // A linha da casa no mundo (pra câmera do hino): de x = −13 a −1, em z = Z_LINHA − 34.
    const zl = Z_LINHA - L / 2;
    this.tomadas = [
      // CHEGADA: de fora da cidade, por cima da cobertura sul, até a boca do túnel
      { de: 0, ate: 10.6, fov: [34, 42], suave: true,
        // (a cobertura sul vai de z −45 a −70 a 27,8 m: a câmera passa POR CIMA dela e só desce depois da borda)
        // Onda 3: ALTO por cima da cobertura (≥ 60 m até passar da borda de dentro, z −45) e só então desce pelo vão,
        // dentro do estádio — antes ela passava rente (36 m) e a laje escura tapava 30–40% da tela por ~4 s.
        pos: curva(v3(-330, 135, -390), v3(-200, 100, -235), v3(-105, 74, -122), v3(-48, 64, -66), v3(-24, 52, -40), v3(-12, 30, -32), v3(-4, 9, -28.5), v3(4.5, 2.1, -27)),
        olhar: curva(v3(0, 18, 0), v3(0, 12, 0), v3(0, 6, -6), v3(0, 3, -14), v3(0, 1.8, -26), v3(0, 1.6, -35), v3(0, 1.5, -39), v3(0, 1.4, -41)) },
      // ENTRADA (1): rente ao chão, recuando na frente da fila que sai do túnel
      // (Onda 3: andando, a fila leva ~8 s pra chegar perto; a câmera recua devagar na frente dela)
      { de: 10.6, ate: 19.5, fov: [42, 38],
        pos: curva(v3(4.5, 2.1, -27), v3(5.4, 1.8, -23.5), v3(6.4, 1.7, -18.5)),
        olhar: curva(v3(0, 1.4, -41), v3(0, 1.4, -35), v3(0, 1.3, -27)) },
      // ENTRADA (2): grua alta de lado, vendo as filas abrirem na linha
      { de: 19.5, ate: TEMPOS.hino, fov: [40, 36],
        pos: curva(v3(-30, 13, -42), v3(-20, 10, -38), v3(-9, 7.5, -33)),
        olhar: curva(v3(0, 1, -22), v3(0, 1, -17), v3(0, 1.2, zl)) },
      // HINO (1): aberto — os 22 de frente, o mosaico atrás
      { de: TEMPOS.hino, ate: TEMPOS.hino + 1.6, fov: [36, 34],
        pos: curva(v3(0, 3.4, zl - 16), v3(0, 3.0, zl - 14.5)),
        olhar: curva(v3(0, 4, zl + 20), v3(0, 3.6, zl + 20)) },
      // HINO (2): rosto por rosto na linha da casa (a 2,7 m, altura dos olhos)
      // (um pouco abaixo dos olhos, olhando de leve pra cima: o atleta fica maior; câmera na mão, foco no rosto)
      { de: TEMPOS.hino + 1.6, ate: TEMPOS.posicoes, fov: [24, 22], mao: true,
        pos: curva(v3(-13.4, 1.5, zl - 2.5), v3(-7.2, 1.46, zl - 2.75), v3(-1.4, 1.52, zl - 2.45)),
        olhar: curva(v3(-12.5, 1.68, zl), v3(-6.3, 1.66, zl), v3(-0.9, 1.7, zl)) },
      // POSIÇÕES: sobe e vai pra cadeira da TV (a mesma do diretor: x 0, 25 m de altura, 26 m atrás da lateral)
      { de: TEMPOS.posicoes, ate: TEMPOS.fim - 1.5, fov: [34, 41], suave: true,
        pos: curva(v3(-2, 4, zl - 8), v3(-1, 12, -40), v3(0, 22, -55), v3(0, 25, -L / 2 - 26)),
        olhar: curva(v3(0, 1.5, zl + 4), v3(0, 0.8, -4), v3(0, 0.3, 2), v3(0, 0, 3)) },
      { de: TEMPOS.fim - 1.5, ate: TEMPOS.fim + 5, fov: [41, 41],
        pos: curva(v3(0, 25, -L / 2 - 26), v3(0, 25, -L / 2 - 26)),
        olhar: curva(v3(0, 0, 3), v3(0, 0, 3)) },
    ];
  }

  fase(t: number): FaseDaCerimonia {
    if (t >= TEMPOS.fim) return 'fim';
    if (t >= TEMPOS.posicoes) return 'posicoes';
    if (t >= TEMPOS.hino) return 'hino';
    if (t >= TEMPOS.entrada) return 'entrada';
    return 'chegada';
  }

  /** A bola aparece no meio-campo só depois do hino. */
  bolaVisivel(t: number): boolean { return t >= TEMPOS.posicoes; }

  /** Quanto a névoa abre (a câmera de fora precisa ver o estádio e a cidade). */
  nevoaAberta(t: number): number { return 1 - THREE.MathUtils.smoothstep(t, 6.5, 9.8); }

  quadro(t: number): QuadroDoPalco {
    const q = this.base;
    const depoisDoHino = t >= TEMPOS.posicoes;
    for (const j of q.jogadores) {
      const c = (depoisDoHino ? this.segunda : this.caminhos).get(j.f.id);
      if (!c) continue;
      const p = noCaminho(c, t);
      j.x = p.x; j.z = p.z; j.vx = p.vx; j.vz = p.vz; j.apagado = false;
    }
    // A bola: longe, do lado das câmeras, até o hino acabar (parados, todos olham pra lá); depois, no meio.
    q.bola = depoisDoHino ? { x: C / 2, z: L / 2, h: 0 } : { x: C / 2, z: -900, h: 1.7 };
    q.camera = { x: C / 2, z: L / 2, zoom: 1 };
    q.t = t;
    q.cerimonia = true;
    return q;
  }

  camera(t: number, out: Pose): Pose {
    const tm = this.tomadas.find((s) => t >= s.de && t < s.ate) ?? this.tomadas[this.tomadas.length - 1]!;
    let u = THREE.MathUtils.clamp((t - tm.de) / (tm.ate - tm.de), 0, 1);
    if (tm.suave) u = suave(u);
    tm.pos.getPoint(u, out.pos);
    tm.olhar.getPoint(u, out.olhar);
    out.fov = tm.fov[0] + (tm.fov[1] - tm.fov[0]) * u;
    out.rolo = 0;
    out.foco = null; out.retrato = 0;
    if (tm.mao) {
      // CÂMERA NA MÃO: deriva lenta e sem padrão (somas de senos), um pouco de rolagem; o foco fica no rosto
      const a = t * 0.9;
      out.pos.x += 0.035 * Math.sin(a * 1.3) + 0.02 * Math.sin(a * 2.9 + 1);
      out.pos.y += 0.025 * Math.sin(a * 1.7 + 2) + 0.012 * Math.sin(a * 3.7);
      out.olhar.x += 0.03 * Math.sin(a * 1.1 + 0.5);
      out.olhar.y += 0.02 * Math.sin(a * 1.5 + 1.2);
      out.rolo = 0.012 * Math.sin(a * 0.8 + 0.3);
      out.foco = out.pos.distanceTo(out.olhar);
      out.retrato = Math.min(1, (t - tm.de) / 0.4, (tm.ate - t) / 0.4);
    }
    return out;
  }

  /** Pra onde a câmera olha, no referencial do campo (o pool de corpos animados vai pra quem está na tela). */
  foco(p: Pose): { id: string | null; x: number; z: number } { return { id: null, x: p.olhar.x, z: p.olhar.z }; }
}
