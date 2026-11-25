/**
 * ELENCO JOHN — as pessoas FIXAS do jogo no padrão JOHN (fundador 21/11: "podemos utilizar eles criando
 * verdadeiramente no game"). O arquivo `elenco-john.json` guarda 30 de linha + 4 goleiros, saídos da
 * fábrica do Player Lab e congelados por `scripts/atleta3d/fixar-elenco-john.mts`.
 *
 * Cada time fica com 15 de linha + 2 goleiros. Dentro de uma partida, cada jogador é UMA dessas pessoas e
 * ninguém se repete no time (até acabar o elenco). Só o visual: nada aqui decide jogo.
 * Quem tem atleta próprio vinculado no Player Lab passa na frente (ver `vinculos.ts`).
 */
import type { PlayerDNA } from '../types/dna';
import dados from './elenco-john.json';

const ELENCO = dados as unknown as { linha: PlayerDNA[]; goleiros: PlayerDNA[] };
export const ELENCO_JOHN = ELENCO;

type Lado = 'home' | 'away';
/** A metade do elenco de cada time: o mandante fica com a primeira, o visitante com a segunda. */
function metade(lista: PlayerDNA[], lado: Lado): PlayerDNA[] {
  const m = Math.ceil(lista.length / 2);
  return lado === 'home' ? lista.slice(0, m) : lista.slice(m);
}

/** Quem é quem numa partida. Uma por palco: a pessoa de cada jogador não muda até o fim. */
export class Escalacao {
  private dono = new Map<string, PlayerDNA>();
  private usados = new Set<string>();

  /** `sorte` = número estável do jogador (o mesmo jogador começa sempre na mesma pessoa). */
  dna(id: string, lado: Lado, goleiro: boolean, sorte: number): PlayerDNA | undefined {
    const ja = this.dono.get(id);
    if (ja) return ja;
    const lista = metade(goleiro ? ELENCO.goleiros : ELENCO.linha, lado);
    if (!lista.length) return undefined;
    // começa na pessoa do sorteio e anda até achar uma livre no time; elenco esgotado: repete a do sorteio
    let d = lista[sorte % lista.length]!;
    for (let k = 0; k < lista.length; k++) {
      const c = lista[(sorte + k) % lista.length]!;
      if (!this.usados.has(c.playerId)) { d = c; break; }
    }
    this.usados.add(d.playerId);
    this.dono.set(id, d);
    return d;
  }
}
