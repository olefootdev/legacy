/**
 * PARTIDA VIVA — pra onde o CORPO de cada jogador olha (fundador 27/11: "vi 2 gols com o goleiro de costas
 * pra bola"; "o atacante de frente chutou uma bola que foi pra trás").
 *
 * O coreógrafo só move pontos; o 3D desenha um corpo, e o corpo tem frente. Antes a regra era uma só:
 * rápido ou com a bola, olha pra onde corre; devagar, olha pra bola. Agora é um ÍMÃ — cada um se vira pro
 * que importa na jogada:
 *   1. quem vai chutar (o chute já pedido, o passe que ele está vendo) vira pro ALVO antes da bola sair;
 *   2. o goleiro olha SEMPRE pra bola (anda de lado e de costas sem virar as costas pro jogo);
 *   3. quem vai receber fica de frente pra bola que vem (abre o corpo pro próximo toque, se já tem um);
 *   4. quem conduz olha pra onde leva a bola; parado com ela, pro gol que ataca;
 *   5. perto do lance (16 m), quem não está fugindo da bola num pique olha pra ela;
 *   6. o resto: correndo, pra onde corre; andando, pra bola.
 * Função pura: o 3D (mixamo3d.ts) usa a cada quadro e a régua (`regua:partida`) mede com ela.
 * Ângulo = rotação em Y do corpo; a frente é (sin a, cos a) no plano do campo (x, z).
 */
import type { QuadroDoPalco } from './coreografo';

type Jogador = QuadroDoPalco['jogadores'][number];

export const rumo = (dx: number, dz: number) => Math.atan2(dx, dz);

/** a − b, entre −π e π. */
export function difAng(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Média de dois rumos (o corpo "aberto" entre a bola que vem e o próximo toque). Opostos demais: o primeiro. */
function entre(a: number, b: number): number {
  const x = Math.sin(a) + Math.sin(b), z = Math.cos(a) + Math.cos(b);
  return Math.hypot(x, z) < 0.5 ? a : Math.atan2(x, z);
}

/** Pra onde `j` quer olhar e com que pressa vira (1/s). */
export function rumoQuerido(j: Jogador, q: QuadroDoPalco, atual: number): { alvo: number; k: number } {
  const b = q.bola;
  const vel = Math.hypot(j.vx, j.vz);
  const db = Math.hypot(b.x - j.x, b.z - j.z);
  const praBola = db > 0.4 ? rumo(b.x - j.x, b.z - j.z) : atual;
  const correndo = vel > 0.3 ? rumo(j.vx, j.vz) : atual;
  const id = j.f.id;
  if (q.cerimonia) return { alvo: vel > 0.25 ? correndo : praBola, k: 5 };
  if (q.festa) return { alvo: vel > 3.4 ? correndo : praBola, k: 7 };
  // (a mira; sem ela, o próximo toque dele na AGENDA do Match Director — a ponte e a fila também avisam)
  const ag = !q.mira || q.mira.id !== id ? q.agenda?.find((a) => a.id === id && q.t !== undefined && a.em - q.t < 0.7) : undefined;
  const alvoDoToque = q.mira && q.mira.id === id ? q.mira : ag ?? null;
  const mira = alvoDoToque && Math.hypot(alvoDoToque.x - j.x, alvoDoToque.z - j.z) > 0.6 ? rumo(alvoDoToque.x - j.x, alvoDoToque.z - j.z) : null;
  const recebe = q.recebe?.id === id && db < 35;
  // 1) quem vai chutar: pro alvo (se a bola ainda vem, abre o corpo entre ela e o alvo)
  if (mira !== null) return { alvo: recebe && db > 6 ? entre(praBola, mira) : mira, k: 16 };
  // 2) o goleiro nunca vira as costas pra bola
  if (j.f.slot === 'gol') return { alvo: praBola, k: 10 };
  // 3) quem vai receber: de frente pra bola que vem
  if (recebe) return { alvo: praBola, k: 10 };
  // 4) com a bola
  if (q.dono?.id === id) return { alvo: vel > 0.3 ? correndo : rumo(j.f.lado === 'home' ? 1 : -1, 0), k: 8 };
  // 5) o ímã do lance
  if (db < 16) {
    const foge = vel > 3.4 && Math.cos(difAng(correndo, praBola)) < -0.35;
    if (!foge && vel < 6.2) return { alvo: praBola, k: 8 };
  }
  // 6) o resto
  return { alvo: vel > 3.4 ? correndo : praBola, k: 7 };
}

/** O rumo do corpo depois de `dt` segundos. */
export function virarCorpo(atual: number, j: Jogador, q: QuadroDoPalco, dt: number): number {
  const { alvo, k } = rumoQuerido(j, q, atual);
  return atual + difAng(alvo, atual) * Math.min(1, dt * k);
}

/**
 * A bola saiu do pé: se o corpo estava torto pro chute (mais de 40°), ele vira com a bola — o golpe (chute,
 * passe) sai de frente pra onde a bola foi. Ninguém chuta pra trás.
 */
export function corpoNoChute(atual: number, dirDoChute: number): number {
  const d = difAng(dirDoChute, atual);
  return Math.abs(d) > 0.7 ? dirDoChute - Math.sign(d) * 0.25 : atual;
}
