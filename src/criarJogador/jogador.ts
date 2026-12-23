/**
 * CREATE YOUR PLAYER — o jogador criado como atleta do elenco. Regras (docs/CREATE-YOUR-PLAYER.md):
 *  - um por conta (criar de novo troca o rosto e os dados do mesmo jogador);
 *  - OVR de entrada fixo (~60, como um prospect da Academia): a foto não compra força;
 *  - não se vende nem se empresta (é a pessoa), contrato sem fim.
 */
import { createPlayer } from '@/entities/player';
import type { PlayerAttributes, PlayerEntity, PlayerStrongFoot } from '@/entities/types';

export const POSICOES_DO_CRIADO = ['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA'] as const;
export type PosicaoDoCriado = (typeof POSICOES_DO_CRIADO)[number];
export const NOME_DA_POSICAO: Record<PosicaoDoCriado, [string, string]> = {
  GOL: ['Goleiro', 'Goalkeeper'], ZAG: ['Zagueiro', 'Centre-back'], LD: ['Lateral direito', 'Right-back'], LE: ['Lateral esquerdo', 'Left-back'], VOL: ['Volante', 'Defensive mid'],
  MC: ['Meio-campo', 'Midfielder'], MEI: ['Meia', 'Attacking mid'], PD: ['Ponta direita', 'Right winger'], PE: ['Ponta esquerda', 'Left winger'], ATA: ['Atacante', 'Striker'],
};

/** Atributos de entrada: 60 de base, a posição puxa o que ela usa. Soma fixa (ninguém escolhe ser craque). */
export function atributosDoCriado(pos: PosicaoDoCriado): Partial<PlayerAttributes> {
  const b = { passe: 60, marcacao: 60, velocidade: 60, drible: 60, finalizacao: 60, fisico: 60, tatico: 60, mentalidade: 62, confianca: 62, fairPlay: 65 };
  const mais: Partial<Record<keyof typeof b, number>> = {
    GOL: { marcacao: 8, fisico: 6, tatico: 4, finalizacao: -14, drible: -8 },
    ZAG: { marcacao: 10, fisico: 8, finalizacao: -10, drible: -8 },
    LD: { velocidade: 8, marcacao: 4, finalizacao: -8, passe: -4 }, LE: { velocidade: 8, marcacao: 4, finalizacao: -8, passe: -4 },
    VOL: { marcacao: 8, tatico: 6, finalizacao: -8, drible: -6 },
    MC: { passe: 8, tatico: 6, finalizacao: -6, fisico: -8 },
    MEI: { passe: 8, drible: 6, marcacao: -8, fisico: -6 },
    PD: { velocidade: 8, drible: 8, marcacao: -10, fisico: -6 }, PE: { velocidade: 8, drible: 8, marcacao: -10, fisico: -6 },
    ATA: { finalizacao: 10, velocidade: 4, marcacao: -10, passe: -4 },
  }[pos];
  return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v + (mais[k as keyof typeof b] ?? 0)])) as Partial<PlayerAttributes>;
}

export const ehIdDeCriado = (id: string): boolean => /^foto_[a-z0-9]{6,24}$/.test(id);
export const novoIdDeCriado = (): string => `foto_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const jogadorCriadoDe = (players: Record<string, PlayerEntity>): PlayerEntity | undefined => Object.values(players).find((p) => p.criadoPorFoto);

export function montarJogadorCriado(p: { id: string; num: number; nome: string; pos: PosicaoDoCriado; pe: PlayerStrongFoot; idade?: number }): PlayerEntity {
  return {
    ...createPlayer({
      id: p.id, num: p.num, name: p.nome, pos: p.pos, attrs: atributosDoCriado(p.pos), behavior: 'equilibrado', creatorType: 'amador',
      strongFoot: p.pe, age: p.idade, listedOnMarket: false, fatigue: 0, evolutionRate: 1, contractIsLifetime: true,
      bio: 'Criado com as próprias fotos (Create Your Player).',
    }),
    criadoPorFoto: { em: new Date().toISOString() },
  };
}

/** Nome do jogador: letras, espaço, hífen e apóstrofo, 2–22 caracteres. */
export const nomeValido = (n: string): boolean => /^[\p{L}][\p{L} '\-]{1,21}$/u.test(n.trim());
