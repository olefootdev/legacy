/**
 * INTELIGÊNCIA NO CAMPO (16/12) — o que o motor decide sem a bola, encenado.
 *
 * O motor (server/smartfield/inteligencia.py) já decide as corridas sem bola (fase 4), a segunda bola (fase 1) e o
 * goleiro que sai (fase 5); o campo desenhava a jogada como antes. Aqui:
 *  - CORRIDAS: quando a bola chega no terço final, quem o motor mandou correr ataca o espaço dele — 1º pau, 2º pau,
 *    infiltração nas costas, o lateral passando por fora, a isca que arrasta o zagueiro — com o risco de giz da
 *    corrida (a leitura do jogo: dá pra ver o movimento antes do passe);
 *  - SEGUNDA BOLA: a posse que nasceu de um rebote/bloqueio/corte/soco começa com a bola espirrando e o rótulo;
 *  - os rótulos do goleiro, do rasteiro, do corta-luz e do chute de primeira.
 * Só visual: o placar e a jogada são os do plano. `SEM_INTEL_CAMPO=1` = antes (pra comparar nas réguas).
 */
import type { CorridaSemBola } from '@/match/quickPlanTypes';
import { C, L, lim, type Corpo } from './fisica';
import type { Coreografo } from './coreografo';
import { L as T } from '@/i18n/L';

export const SEM_INTEL_CAMPO = typeof process !== 'undefined' && !!process.env?.SEM_INTEL_CAMPO;

/** Quanto tempo antes da bola chegar no terço final quem corre arranca (s). */
export const CORRIDA_ANTES_S = 1.0;
/** Até quantas corridas por jogada (o motor manda no máximo 3). */
const MAX_CORRIDAS = 3;

const ROTULO: Record<CorridaSemBola['t'], () => string> = {
  '1o_pau': () => T('1º PAU', 'NEAR POST'),
  '2o_pau': () => T('2º PAU', 'FAR POST'),
  infiltra: () => T('NAS COSTAS', 'IN BEHIND'),
  sobrepor: () => T('PASSOU POR FORA', 'OVERLAP'),
  isca: () => T('ARRASTOU O ZAGUEIRO', 'DECOY RUN'),
};

/** A bola está no terço final de quem ataca (`lado`)? (x em metros, 0–105) */
export function noTercoFinal(lado: 'home' | 'away', x: number): boolean {
  return lado === 'home' ? x >= C * 0.64 : x <= C * 0.36;
}

/** Onde a corrida `t` termina, com a bola em `bola` e quem corre em `quem`. */
export function destinoDaCorrida(t: CorridaSemBola['t'], lado: 'home' | 'away', bola: { x: number; z: number }, quem: Corpo): { x: number; z: number } {
  const gx = lado === 'home' ? C : 0, dir = lado === 'home' ? 1 : -1, meio = L / 2;
  const doLado = bola.z < meio ? -1 : 1;
  let p: { x: number; z: number };
  switch (t) {
    case '1o_pau': p = { x: gx - dir * 5.5, z: meio + doLado * 3.5 }; break;
    case '2o_pau': p = { x: gx - dir * 7, z: meio - doLado * 5.5 }; break;
    case 'infiltra': p = { x: gx - dir * 15, z: quem.z + (meio - quem.z) * 0.45 }; break;
    case 'sobrepor': {
      // por fora de quem está com a bola, colado na linha, uns 12 m à frente (nunca dentro da área)
      const x = bola.x + dir * 12;
      p = { x: dir > 0 ? Math.min(x, gx - 8) : Math.max(x, gx + 8), z: doLado < 0 ? 4 : L - 4 };
      break;
    }
    case 'isca': p = { x: gx - dir * 11, z: meio + doLado * 9 }; break;
  }
  return { x: lim(p.x, 1, C - 1), z: lim(p.z, 1, L - 1) };
}

/**
 * Arma as corridas da jogada: daqui a `em` segundos, cada um que o motor mandou correr ataca o espaço dele (com o giz).
 * `alvoDe(id)`: se ele recebe a bola mais adiante na jogada, o ponto onde recebe — aí ele já vai pra lá (pelo próprio
 * encenador) e o giz só mostra a corrida, sem mexer no corpo. `mover`: como o encenador manda o corpo andar.
 */
export function armarCorridas(co: Coreografo, corridas: readonly CorridaSemBola[] | undefined, lado: 'home' | 'away', em: number,
  vale: () => boolean, mover: (c: Corpo, p: { x: number; z: number }) => void, alvoDe: (id: string) => { x: number; z: number } | null): void {
  co.corredores.clear();
  if (SEM_INTEL_CAMPO || !corridas?.length) return;
  for (const r of corridas) co.corredores.set(r.id, r.t);
  const rival = lado === 'home' ? 'away' : 'home', dir = lado === 'home' ? 1 : -1;
  co.depois(Math.max(0, em), () => {
    if (!vale()) return;
    let rotulou = false;
    for (const r of corridas.slice(0, MAX_CORRIDAS)) {
      const c = co.corpos.find((k) => k.f.id === r.id && k.f.lado === lado);
      if (!c || co.expulsos.has(c) || c.f.slot === 'gol' || c === co.dono) continue;
      const recebe = alvoDe(r.id);
      const p = recebe ?? destinoDaCorrida(r.t, lado, co.bola, c);
      if (Math.hypot(p.x - c.x, p.z - c.z) < 3) continue; // já está lá: não há corrida pra mostrar
      if (!recebe) mover(c, p);
      co.corridasVistas.push({ de: c, x1: p.x, z1: p.z, em: co.t, isca: r.t === 'isca' });
      co.subtiposVistos.set(`corrida_${r.t}`, (co.subtiposVistos.get(`corrida_${r.t}`) ?? 0) + 1);
      // a ISCA arrasta: o zagueiro mais perto vai junto (é o espaço que ela abre pro outro)
      if (r.t === 'isca') {
        const m = co.maisPerto(rival, c.x, c.z, true);
        if (m && Math.hypot(m.x - c.x, m.z - c.z) < 16) mover(m, { x: p.x + dir * 1.2, z: p.z });
      }
      // um rótulo só por jogada (o pau já tem o roteiro da área no cruzamento)
      if (!rotulou && r.t !== '1o_pau' && r.t !== '2o_pau') { co.fita(ROTULO[r.t](), 0, 0, 1.1, false, c); rotulou = true; }
    }
  });
}

/** O rótulo da segunda bola (a posse que nasceu dela). */
export function rotuloDaSobra(sb: string | undefined): string {
  switch (sb) {
    case 'rebote': return T('REBOTE!', 'REBOUND!');
    case 'trave': return T('NA TRAVE… E A SOBRA!', 'OFF THE POST… LOOSE BALL!');
    case 'bloqueio': return T('BLOQUEADO! A SOBRA', 'BLOCKED! LOOSE BALL');
    case 'soco': return T('O GOLEIRO SOCOU', 'PUNCHED CLEAR');
    default: return T('SEGUNDA BOLA', 'SECOND BALL');
  }
}
