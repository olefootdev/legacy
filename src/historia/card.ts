/**
 * O CARD DO CRAQUE (docs/HISTORIA.md): o jogador ilustrado da história. Rosto pronto, apelido e posição; sem foto.
 * Um por conta, de graça, não se vende. Nasce com ~60 e ganha força a cada capítulo vencido (nada se compra). PURO.
 */
import { atributosDoCriado, POSICOES_DO_CRIADO, type PosicaoDoCriado } from '@/criarJogador/jogador';
import { createPlayer, overallFromAttributes } from '@/entities/player';
import type { PlayerAttributes, PlayerEntity } from '@/entities/types';
import { filtrarNome } from '../../server/src/lib/muro';

export const ROSTOS = 16;
export const LETRAS_DO_APELIDO = 18;
/** Pontos em cada atributo por capítulo vencido (uma vez cada). */
export const FORCA_POR_CAPITULO = 2;
const TETO = 95;

const nn = (r: number) => String(r).padStart(2, '0');
export const arteDoRosto = (r: number) => `/historia-arte/rosto-${nn(r)}.webp`;
export const arteDaCara = (r: number) => `/historia-arte/cara-${nn(r)}.webp`;
export const rostoValido = (r: unknown): r is number => typeof r === 'number' && Number.isInteger(r) && r >= 1 && r <= ROSTOS;
export const ehIdDeCard = (id: string) => /^card_[a-z0-9]{6,24}$/.test(id);
export const novoIdDeCard = () => `card_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const cardDe = (players: Record<string, PlayerEntity>): PlayerEntity | undefined => Object.values(players).find((p) => p.cardDaHistoria);

/** Apelido que pode aparecer para os outros: o filtro do Muro, mas nome com sobrenome vale. */
export function apelidoValido(bruto: string): string | null {
  const nome = bruto.replace(/\s+/g, ' ').trim();
  const r = filtrarNome(nome);
  if (nome.length < 2 || nome.length > LETRAS_DO_APELIDO) return null;
  return r.ok || ('motivo' in r && r.motivo === 'sobrenome') ? nome : null;
}

const somar = (a: PlayerAttributes, f: (k: string) => number): PlayerAttributes =>
  Object.fromEntries(Object.entries(a).map(([k, v]) => [k, typeof v === 'number' ? Math.max(1, Math.min(Math.max(TETO, v), v + f(k))) : v])) as unknown as PlayerAttributes;

/** Põe no card a força dos capítulos que ele ainda não contou. Devolve o mesmo objeto se não há o que somar. */
export function comCapitulos(p: PlayerEntity, vencidos: number): PlayerEntity {
  const c = p.cardDaHistoria;
  const faltam = Math.min(7, vencidos) - (c?.capitulos ?? 0);
  if (!c || faltam <= 0) return p;
  return { ...p, attrs: somar(p.attrs, (k) => (k === 'fairPlay' ? 0 : faltam * FORCA_POR_CAPITULO)), cardDaHistoria: { ...c, capitulos: c.capitulos + faltam } };
}

export interface PedidoDeCard { id: string; rosto: number; apelido: string; pos: PosicaoDoCriado }

/** Cria o card ou refaz o que já existe (mesmo jogador, mesma evolução). `null` = pedido inválido. */
export function montarCard(a: PedidoDeCard, atual: PlayerEntity | undefined, num: number, vencidos: number, em: string): PlayerEntity | null {
  const nome = apelidoValido(a.apelido);
  if (!nome || !rostoValido(a.rosto) || !POSICOES_DO_CRIADO.includes(a.pos) || (!atual && !ehIdDeCard(a.id))) return null;
  const novo = createPlayer({
    id: atual?.id ?? a.id, num: atual?.num ?? num, name: nome, pos: a.pos, attrs: atributosDoCriado(a.pos), behavior: 'equilibrado', creatorType: 'amador',
    portraitUrl: arteDoRosto(a.rosto), portraitTokenUrl: arteDaCara(a.rosto), listedOnMarket: false, fatigue: 0, evolutionRate: 1, contractIsLifetime: true,
    bio: 'O craque do 9 de Respeito.',
  });
  if (!atual) return comCapitulos({ ...novo, cardDaHistoria: { rosto: a.rosto, em, capitulos: 0 } }, vencidos);
  // Mudou de posição: troca só o que a posição puxa, o que ele evoluiu fica.
  const de = atributosDoCriado(atual.pos as PosicaoDoCriado) as Record<string, number>, para = atributosDoCriado(a.pos) as Record<string, number>;
  return {
    ...atual, name: nome, pos: novo.pos, zone: novo.zone, portraitUrl: novo.portraitUrl, portraitTokenUrl: novo.portraitTokenUrl,
    attrs: atual.pos === a.pos ? atual.attrs : somar(atual.attrs, (k) => (para[k] ?? 0) - (de[k] ?? 0)),
    cardDaHistoria: { ...atual.cardDaHistoria!, rosto: a.rosto },
  };
}

const VAGAS: Record<PosicaoDoCriado, readonly string[]> = { GOL: ['gol'], ZAG: ['zag1', 'zag2'], LE: ['le'], LD: ['ld'], VOL: ['vol'], MC: ['mc1', 'mc2'], MEI: ['mc1', 'mc2'], PE: ['pe'], PD: ['pd'], ATA: ['ata'] };

/** O card entra no lugar do titular mais fraco da posição, se for melhor que ele. */
export function escalarCard(lineup: Record<string, string>, players: Record<string, PlayerEntity>, card: PlayerEntity): Record<string, string> {
  if (Object.values(lineup).includes(card.id)) return lineup;
  const forca = (s: string) => { const p = players[lineup[s] ?? '']; return p ? overallFromAttributes(p.attrs, p.pos) : -1; };
  const vaga = [...VAGAS[card.pos as PosicaoDoCriado]].sort((a, b) => forca(a) - forca(b))[0]!;
  return forca(vaga) < overallFromAttributes(card.attrs, card.pos) ? { ...lineup, [vaga]: card.id } : lineup;
}
