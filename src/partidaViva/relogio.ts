/**
 * PARTIDA VIVA — O RELÓGIO DA PARTIDA (fundador 01/12: "quero essa lógica de motor-clock-engine perfeita").
 *
 * Antes havia DOIS relógios: o campo andava em tempo de jogo (real × velocidade × câmera lenta) e o minuto andava num
 * setTimeout, em tempo real — com pisos que a velocidade não dividia. Em 4× tudo corria e o minuto ficava pra trás.
 *
 * Agora há UM: o laço do campo mede o tempo de jogo de cada quadro e ele move os dois. Toda espera do minuto é
 * contada em tempo de JOGO (1×); a velocidade, a câmera lenta, o congelado e a pausa valem pros dois por construção.
 * Só apresentação: o que acontece em cada minuto é do plano do servidor.
 */
import type { QuadroAoVivo } from './tipos';
import { FASES_FORA_DO_CAMPO } from './tipos';

export class RelogioDaPartida {
  private falta = 0;
  private fn: (() => void) | null = null;
  private batidaEm = -Infinity;
  /** O que passou do ponto no último disparo: entra na espera seguinte (o minuto não perde um quadro por vez). */
  private sobra = 0;
  /**
   * ETAPA 5 — O RELÓGIO ESPERA A POSSE DO PRÉ-ROLL: o campo diz se a posse que leva ao lance ainda está no ar (a bola
   * voando, o passe por chegar). O minuto não vira enquanto isso — até `ESPERA_MAX_MS` por espera. Só apresentação.
   */
  segurar: (() => boolean) | null = null;
  private segurou = 0;
  /**
   * ESTUDO DA CRONOLOGIA · C3 (15/12): o minuto não vira no MEIO DE UM LANCE — enquanto o campo diz que o lance ainda
   * está em cena, a ponte (e o minuto seguinte) espera, até `ESPERA_CENA_MAX_MS`. Antes o relógio corria 5–10 minutos
   * durante um chute.
   */
  segurarCena: (() => boolean) | null = null;
  private segurouCena = 0;

  /** Daqui a `ms` de jogo, `fn`. Só uma espera por vez: a nova substitui a anterior. */
  agendar(ms: number, fn: () => void): void {
    this.falta = Math.max(0, ms - this.sobra);
    this.sobra = 0;
    this.fn = fn;
  }
  cancelar(): void { this.fn = null; this.sobra = 0; }
  get pendente(): boolean { return this.fn !== null; }
  /** Quanto falta (ms de jogo); null = nada agendado. */
  get restante(): number | null { return this.fn ? this.falta : null; }

  /** O campo andou `ms` de jogo. Dispara no máximo uma espera por quadro (a tela precisa ver cada passo). */
  andar(ms: number): void {
    if (!this.fn || !(ms > 0) || !Number.isFinite(ms)) return;
    this.falta -= ms;
    if (this.falta > 0) return;
    if (this.segurarCena && this.segurouCena < ESPERA_CENA_MAX_MS && this.segurarCena()) { this.segurouCena += ms; this.falta = 0; return; }
    if (this.segurar && this.segurou < ESPERA_MAX_MS && this.segurar()) { this.segurou += ms; this.falta = 0; return; }
    this.segurou = 0;
    this.segurouCena = 0;
    const fn = this.fn;
    this.sobra = Math.min(60, -this.falta);
    this.fn = null;
    try { fn(); } finally { this.sobra = 0; }
  }

  /** O laço do campo está vivo (chamado em todo quadro, mesmo parado). */
  bater(agora: number): void { this.batidaEm = agora; }
  /** Campo ainda montando ou morto: quem tem o relógio na mão anda por ele. */
  semCampo(agora: number): boolean { return agora - this.batidaEm > 1500; }
}

/** O teto da espera pela posse do pré-roll (ms de jogo). */
export const ESPERA_MAX_MS = 6000;
/** O teto da espera pelo lance em cena (ms de jogo): nunca trava o relógio. */
export const ESPERA_CENA_MAX_MS = 15000;

export type Velocidade = 1 | 2 | 4;

const norm = (chave: string) => chave.replaceAll('|', '-');

/** O quadro está num LANCE 3D (o que pode virar gol ou um dos extras escolhidos)? `momentos` = chaves dos extras. */
export function noLance3D(q: QuadroAoVivo | null, momentos: ReadonlySet<string>): boolean {
  if (!q) return false;
  if (q.gol || q.decisao?.tipo === 'decisivo' || q.decisao?.tipo === 'penalti') return true;
  const l = q.lance;
  if (l && (l.decisivo || l.penalti || momentos.has(`${l.minute}|${l.kind}|${l.actor_id ?? ''}`))) return true;
  // O lance está sendo anunciado (neste minuto): a desaceleração vem antes da jogada, não no meio dela.
  const v = q.aVista;
  return !!v && !v.cedo && (v.gol || [...momentos].some((m) => norm(m) === v.chave));
}

/** Decisão que PARA o relógio e espera o manager: o campo não corre na frente dele. */
export const esperaOManager = (q: QuadroAoVivo | null): boolean =>
  !!q?.decisao && q.decisao.tipo !== 'analista';

/**
 * A velocidade que vale AGORA. O manager escolhe 1×/2×/4× pro jogo corrido; lance em 3D, roteiro do gol e decisão
 * aberta são sempre 1×. A escolha dele não muda: volta sozinha quando o lance acaba.
 */
export function velocidadeDaHora(a: {
  escolhida: Velocidade; quadro: QuadroAoVivo | null;
  /** Extras em 3D; null = esta tela não tem 3D. */
  momentos: ReadonlySet<string> | null;
  /** O 3D está na tela mostrando um momento (a cabine no jogo corrido não conta). */
  momentoNaTela: boolean;
  /** Filme/arena: não há manager decidindo. */
  noFilme?: boolean;
  /**
   * ETAPA 5 — TIME-LAPSE da Completa: trecho sem perigo (o diretor marca) anda a `TIME_LAPSE`×; o perigo volta à
   * velocidade escolhida, e o lance 3D e a decisão a 1×, como sempre.
   */
  timeLapse?: Velocidade;
}): Velocidade {
  const escolhida = a.timeLapse && a.timeLapse > a.escolhida ? a.timeLapse : a.escolhida;
  if (escolhida === 1) return 1;
  if (a.quadro && FASES_FORA_DO_CAMPO.has(a.quadro.fase)) return escolhida;
  if (a.momentoNaTela || (a.momentos && noLance3D(a.quadro, a.momentos))) return 1;
  return !a.noFilme && esperaOManager(a.quadro) ? 1 : escolhida;
}

/** Entra em 1× na hora; volta pra velocidade escolhida em rampa (~0,7 s), sem tranco. */
export function acelerarAte(atual: number, alvo: number, real: number): number {
  return alvo <= atual ? alvo : Math.min(alvo, atual + (alvo * real) / 0.7);
}

/** "Pular": o minuto de 1,1 s passa em ~28 ms até o próximo lance. */
export const FATOR_PULANDO = 40;
