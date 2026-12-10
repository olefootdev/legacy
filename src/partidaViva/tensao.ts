/**
 * MAPA DE TENSÃO (pacote "adrenalina", 30/11) — um número de 0 a 100 a cada instante: o quanto o estádio prende o ar.
 * Câmera, som, luz, torcida e a janela de ouro leem O MESMO número, então sobem e descem juntos.
 *
 * Lê só o quadro desenhado (posições, bola, quem tem a posse). Nada aqui volta pro jogo nem pro placar.
 */
import type { QuadroDoPalco } from './coreografo';

const C = 105, L = 68;
const lim = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sm = (a: number, b: number, x: number) => { const t = lim((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export interface Contexto { minuto?: number; placarCasa?: number; placarFora?: number }
/** As parcelas do quadro (0–1 cada), pra régua e pro painel de medida. */
export interface Parcelas { gol: number; espaco: number; numero: number; ritmo: number; chute: number; hora: number }

export class MapaDeTensao {
  /** 0–100, suavizado: sobe em ~0,3 s, desce em ~1,4 s. */
  valor = 0;
  /** O mesmo, sem suavizar. */
  bruto = 0;
  /** Quem está ameaçando. */
  lado: 'home' | 'away' = 'home';
  /** Segundos desde a última virada de posse (a câmera elástica e a torcida usam). */
  desdeAVirada = 99;
  parcelas: Parcelas = { gol: 0, espaco: 0, numero: 0, ritmo: 0, chute: 0, hora: 0 };
  private antes: { x: number; z: number } | null = null;
  private vx = 0; private vz = 0;
  private candidato: { lado: 'home' | 'away'; ha: number } | null = null;

  reiniciar(): void { this.valor = this.bruto = 0; this.antes = null; this.vx = this.vz = 0; this.desdeAVirada = 99; this.candidato = null; }

  /** `dt` em segundos de JOGO (congelado = 0: a tensão segura onde está). */
  atualizar(q: QuadroDoPalco, dt: number, ctx: Contexto = {}): number {
    if (!(dt > 0)) return this.valor;
    const b = q.bola;
    if (this.antes) {
      const dx = b.x - this.antes.x, dz = b.z - this.antes.z;
      // (cena remontada: a bola pulou — não é velocidade)
      if (Math.hypot(dx, dz) > 12) { this.vx = this.vz = 0; }
      else { const k = 1 - Math.exp(-dt * 14); this.vx += (dx / dt - this.vx) * k; this.vz += (dz / dt - this.vz) * k; }
    }
    this.antes = { x: b.x, z: b.z };
    this.desdeAVirada += dt;
    // A virada de posse precisa durar 0,2 s (um desvio não vira o jogo).
    const dono = q.posse ?? q.dono?.lado;
    if (dono && dono !== this.lado) {
      if (this.candidato?.lado === dono) this.candidato.ha += dt; else this.candidato = { lado: dono, ha: 0 };
      if (this.candidato!.ha >= 0.2) { this.lado = dono; this.desdeAVirada = 0; this.candidato = null; }
    } else this.candidato = null;

    const s = this.lado === 'home' ? 1 : -1, gx = s > 0 ? C : 0;
    const d = Math.hypot(gx - b.x, (L / 2 - b.z) * 0.8);
    const gol = sm(58, 9, d);
    const contra = q.jogadores.filter((j) => j.f.lado !== this.lado && j.f.slot !== 'gol');
    const meus = q.jogadores.filter((j) => j.f.lado === this.lado && j.f.slot !== 'gol');
    const perto = contra.reduce((m, j) => Math.min(m, Math.hypot(j.x - b.x, j.z - b.z)), 99);
    const espaco = sm(1.5, 8, perto);
    // Vantagem numérica: quem já está (ou chega em 1 s) à frente da bola.
    const aFrente = (l: typeof meus) => l.filter((j) => s * (j.x + j.vx * 0.8 - b.x) > -3 && Math.abs(j.z - b.z) < 34).length;
    const numero = lim((aFrente(meus) - aFrente(contra) + 4) / 5);
    const pra = s * this.vx;
    const ritmo = sm(2, 15, pra);
    // A bola voando pro gol sem dono: o pico.
    let chute = 0;
    if (!q.dono && pra > 11) { const zl = b.z + this.vz * ((s * (gx - b.x)) / pra); if (Math.abs(zl - L / 2) < 8 && s * (gx - b.x) < 38) chute = sm(11, 20, pra) * sm(40, 22, s * (gx - b.x)) ; }
    const dif = Math.abs((ctx.placarCasa ?? 0) - (ctx.placarFora ?? 0));
    const hora = dif <= 1 ? sm(70, 90, ctx.minuto ?? 0) : 0;
    this.parcelas = { gol, espaco, numero, ritmo, chute, hora };
    // O gol manda; espaço, número e ritmo só pesam com a jogada andando pra frente.
    // CICLO 2 (09/12): o placar pesa — o fim de jogo apertado prende o ar (0,06 → 0,18 da hora) e a goleada esfria o
    // estádio (3+ gols de diferença: × 0,75). Câmera, som, luz e torcida leem este número.
    let v = gol * (0.46 + 0.16 * espaco + 0.12 * numero + 0.14 * ritmo) + 0.2 * ritmo * (0.4 + 0.6 * espaco) + 0.18 * hora;
    if (dif >= 3) v *= 0.75;
    // Contra-ataque: a bola roubada com campo aberto já nasce quente.
    if (this.desdeAVirada < 4) v += 0.2 * (1 - this.desdeAVirada / 4) * sm(8, 30, d) * (0.3 + 0.7 * numero) * sm(1, 6, pra);
    if (q.cinema) v = Math.max(v, 0.5 + 0.35 * gol);
    if (q.cobranca?.tipo === 'penalti') v = Math.max(v, 0.92);
    else if (q.cobranca?.direta) v = Math.max(v, 0.7);
    v = Math.max(v, chute);
    if (q.festa) v = 1;
    this.bruto = lim(v) * 100;
    const k = 1 - Math.exp(-dt * (this.bruto > this.valor ? 5 : 1.1));
    this.valor += (this.bruto - this.valor) * k;
    return this.valor;
  }
}

/** Quem pediu menos movimento (no jogo ou no aparelho): sem tremor, sem inclinação e zoom pela metade. */
export function movimentoReduzido(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('olefoot-reduce-motion');
}
