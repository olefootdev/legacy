/**
 * ELENCO DE TESTE (só em `vite dev`): `?semsessao=1&elenco=teste` na URL põe 18 jogadores inventados e
 * escalados no save desta aba, pra ver a partida completa (campo + lances 3D) sem login.
 * Não fala com servidor nem com o banco: é só o save local. Não roda em produção.
 */
import { buildDefaultLineup } from '@/entities/lineup';
import { createPlayer } from '@/entities/player';
import type { PlayerEntity } from '@/entities/types';
import { dispatchGame, getGameState } from '@/game/store';

const NOMES: Array<[pos: string, nome: string]> = [
  ['GOL', 'Tadeu Rocha'], ['GOL', 'Ivo Sarmento'],
  ['ZAG', 'Baltazar Nóbrega'], ['ZAG', 'Otávio Pedrosa'], ['ZAG', 'Hélio Quintela'],
  ['LE', 'Dirceu Malta'], ['LD', 'Juca Farias'], ['LD', 'Anselmo Braga'],
  ['VOL', 'Zeca Monteiro'], ['VOL', 'Lauro Teles'],
  ['MC', 'Nando Vidal'], ['MC', 'Caio Brandão'], ['MC', 'Tito Azevedo'],
  ['PE', 'Biro Lacerda'], ['PD', 'Maicon Prates'],
  ['ATA', 'Jairo Bezerra'], ['ATA', 'Léo Cardim'], ['ATA', 'Samuca Dantas'],
];

export function semearElencoDeTeste(): void {
  if (!import.meta.env.DEV) return;
  if (Object.keys(getGameState().players).length >= 14) return;   // já tem elenco: não mexe
  const players: Record<string, PlayerEntity> = {};
  NOMES.forEach(([pos, name], i) => {
    const v = (k: number) => 68 + ((i * 7 + k * 5) % 13);          // 68–80, fixo por jogador
    const id = `dev-teste-${i + 1}`;
    players[id] = createPlayer({
      id, num: i + 1, name, pos, age: 20 + (i % 12), fatigue: 10,
      attrs: { passe: v(1), marcacao: v(2), velocidade: v(3), drible: v(4), finalizacao: v(5), fisico: v(6), tatico: v(7) },
    });
  });
  dispatchGame({ type: 'MERGE_PLAYERS', players });
  dispatchGame({ type: 'SET_LINEUP', lineup: buildDefaultLineup(getGameState().players) });
}
