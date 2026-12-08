/**
 * PARTIDA VIVA — o filme do gol (Fase 5).
 *
 * Depois da comemoração: REPLAY dos últimos instantes da jogada, em câmera
 * lenta e colado no autor; em seguida, A JOGADA A GIZ — o campo escurece e o
 * caminho da bola aparece toque a toque, numerado, com o nome de quem tocou.
 *
 * A gravação é a própria encenação (que segue a cadeia determinística do
 * servidor); este módulo só remonta quadros pro palco.
 */
import type { CadeiaDeLance } from '@/match/quickPlanTypes';
import type { QuadroDoFilme, QuadroDoPalco } from './coreografo';
import type { Ficha } from './tipos';

/** Quanto da jogada o replay mostra (s de jogo) e em que velocidade. */
export const REPLAY_TRECHO_S = 2.2;
/** A gravação segue 0,7 s depois que a bola entra; o replay para 0,3 s depois dela (o resto era bola parada na rede). */
export const REPLAY_SOBRA_S = 0.4;
export const REPLAY_MS = 4000;
export const GIZ_MS = 2600;
export const ESPERA_ANTES_MS = 1600;
/** CARD DO GOL (29/11): quanto o campo mostra a rede e a corrida da comemoração antes do card do jogador cobrir a tela. */
export const ESPERA_CARD_MS = 1500;
/** Com o 3D em cena, o gol tem o PLANO-SEQUÊNCIA (30/11): a grua sobe por ~3 s antes do card. */
export const ESPERA_CARD_3D_MS = 4300;
/** O card: o botão de voltar aparece em 1,4 s; a saída leva 0,32 s. O card volta sozinho depois de `autoMs`. */
export const CARD_CTA_MS = 1400;
export const CARD_SAIDA_MS = 320;

/**
 * Quadro do replay em `p` (0–1), com a câmera colada no autor.
 * A gravação tem 10 quadros por segundo e o replay toca em câmera lenta: sem ligar um quadro no outro eram
 * ~5 imagens por segundo (aos trancos), e os corpos do 3D ficavam parados deslizando (velocidade zero).
 */
export function quadroDoReplay(frames: QuadroDoFilme[], fichas: Ficha[], autorId: string | undefined, p: number): QuadroDoPalco | null {
  if (!frames.length) return null;
  const fim = Math.max(frames[0]!.t, frames[frames.length - 1]!.t - REPLAY_SOBRA_S);
  const t = fim - REPLAY_TRECHO_S + Math.min(1, Math.max(0, p)) * REPLAY_TRECHO_S;
  let i = frames.findIndex((f) => f.t >= t);
  if (i < 0) i = frames.length - 1;
  const f = frames[i]!;
  const a = frames[i - 1] ?? f;
  const dt = f.t - a.t;
  const k = dt > 1e-6 ? Math.min(1, Math.max(0, (t - a.t) / dt)) : 1;
  const entre = (x0: number, x1: number) => x0 + (x1 - x0) * k;
  const iAutor = fichas.findIndex((x) => x.id === autorId);
  const ax = iAutor >= 0 ? entre(a.pos[iAutor * 2]!, f.pos[iAutor * 2]!) : entre(a.bola.x, f.bola.x);
  const az = iAutor >= 0 ? entre(a.pos[iAutor * 2 + 1]!, f.pos[iAutor * 2 + 1]!) : entre(a.bola.z, f.bola.z);
  return {
    jogadores: fichas.map((ficha, j) => {
      const x0 = a.pos[j * 2]!, z0 = a.pos[j * 2 + 1]!, x1 = f.pos[j * 2]!, z1 = f.pos[j * 2 + 1]!;
      return { f: ficha, x: entre(x0, x1), z: entre(z0, z1), vx: dt > 1e-6 ? (x1 - x0) / dt : 0, vz: dt > 1e-6 ? (z1 - z0) / dt : 0, apagado: false };
    }),
    bola: { x: entre(a.bola.x, f.bola.x), z: entre(a.bola.z, f.bola.z), h: entre(a.bola.h, f.bola.h) },
    rastro: [],
    dono: null,
    camera: { x: ax - 3, z: az, zoom: 1.6 },
    cinema: true,
    passe: null,
    arcos: [],
    trilhaDoMatador: [],
    fitas: [],
  };
}

export interface PontoDoGiz { x: number; z: number; numero: number | null; nome: string | null; gol: boolean }

/** Caminho da bola pra desenhar a giz: início, cada ação (numerada) e o GOL. */
export function pontosDoGiz(cad: CadeiaDeLance, fichas: Ficha[]): PontoDoGiz[] {
  const nome = (id: string | null) => (id ? fichas.find((f) => f.id === id)?.nome ?? null : null);
  const pts: PontoDoGiz[] = [{ x: cad.inicio.x, z: cad.inicio.z, numero: 1, nome: nome(cad.acoes[0]?.de ?? null), gol: false }];
  let n = 1, ultimo = pts[0]!.nome;
  for (const ac of cad.acoes) {
    // Ações do rival (falta/desvio) e chutes não ganham número próprio.
    const fim = ac.t === 'chute' || ac.t === 'cabeceio' || ac.t === 'cobranca';
    const quem = ac.t === 'falta' || ac.t === 'desvio' ? null : nome(ac.para ?? ac.de);
    if (fim) { pts.push({ x: ac.x, z: ac.z, numero: null, nome: null, gol: true }); continue; }
    n += 1;
    pts.push({ x: ac.x, z: ac.z, numero: n, nome: quem && quem !== ultimo ? quem : null, gol: false });
    if (quem) ultimo = quem;
  }
  return pts;
}
