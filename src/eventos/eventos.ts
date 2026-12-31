/**
 * PASSE E EVENTOS (Fase 4 do plano "Olefoot engajado"). PURO.
 *
 *  - PASSE DA TEMPORADA: 30 níveis de 100 XP. XP vem de jogar (+10), vencer (+20),
 *    resgatar desafio diário (+15) e do clássico (+30). Trilha grátis paga EXP em todo
 *    nível; a trilha premium aparece, mas o pagamento dela é decisão em aberto do fundador.
 *  - COPA DE FIM DE SEMANA (cargo Campeão+): sábado e domingo, 4 rodadas contra clubes
 *    cada vez mais fortes; perdeu, cai até o próximo fim de semana; campeão leva troféu.
 *  - CLÁSSICO DE DOMINGO: um rival fixo por clube; uma partida por domingo, vale mais.
 *  - EVENTO DA TEMPORADA: um por temporada, com janela de datas e marcos de vitórias.
 * O resultado das partidas especiais é reconhecido pelo id do adversário (`classico-…`, `copafds-…`).
 */
import { hash, sorteador } from '@/elenco/elencoVivo';
import { L } from '@/i18n/L';

// ───────────────────────────── estado ─────────────────────────────

export interface EventosState {
  passe: { temporada?: string; xp: number };
  classico: { v: number; e: number; d: number; ultimoDomingo?: string };
  copa: { semana?: string; rodada: number; eliminado: boolean; titulos: number; campeaoEm: string[] };
  festival: { id?: string; vitorias: number };
}

export const eventosVazio = (): EventosState => ({
  passe: { xp: 0 }, classico: { v: 0, e: 0, d: 0 }, copa: { rodada: 0, eliminado: false, titulos: 0, campeaoEm: [] }, festival: { vitorias: 0 },
});

export function hidratarEventos(raw: unknown): EventosState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<EventosState>;
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  const s = (x: unknown) => (typeof x === 'string' ? x : undefined);
  return {
    passe: { temporada: s(r.passe?.temporada), xp: n(r.passe?.xp) },
    classico: { v: n(r.classico?.v), e: n(r.classico?.e), d: n(r.classico?.d), ultimoDomingo: s(r.classico?.ultimoDomingo) },
    copa: { semana: s(r.copa?.semana), rodada: Math.min(4, n(r.copa?.rodada)), eliminado: !!r.copa?.eliminado, titulos: n(r.copa?.titulos), campeaoEm: Array.isArray(r.copa?.campeaoEm) ? r.copa!.campeaoEm.filter((x) => typeof x === 'string').slice(-60) : [] },
    festival: { id: s(r.festival?.id), vitorias: n(r.festival?.vitorias) },
  };
}

// ───────────────────────────── dias ─────────────────────────────

/** 0 = domingo … 6 = sábado, para um dia 'YYYY-MM-DD'. */
export const diaDaSemana = (dia: string) => new Date(`${dia}T12:00:00Z`).getUTCDay();
export const eFimDeSemana = (dia: string) => diaDaSemana(dia) === 0 || diaDaSemana(dia) === 6;
export const eDomingo = (dia: string) => diaDaSemana(dia) === 0;

// ───────────────────────────── passe ─────────────────────────────

export const XP_POR_NIVEL = 100;
export const NIVEIS_DO_PASSE = 30;
export const XP = { jogo: 10, vitoria: 20, desafio: 15, classico: 30 } as const;

export function nivelDoPasse(xp: number): number {
  return Math.min(NIVEIS_DO_PASSE, Math.floor(xp / XP_POR_NIVEL));
}

export interface PremioDoPasse { nivel: number; exp: number; titulo?: string }

/** Trilha grátis: EXP em todo nível, mais nos marcos (10, 20, 30). Sempre ≤ 100 mil por nível. */
export function trilhaGratis(): PremioDoPasse[] {
  return Array.from({ length: NIVEIS_DO_PASSE }, (_, i) => {
    const nivel = i + 1;
    if (nivel === 30) return { nivel, exp: 100_000, titulo: L('Selo da temporada', 'Season badge') };
    if (nivel % 10 === 0) return { nivel, exp: 50_000, titulo: L(`Marco ${nivel}`, `Milestone ${nivel}`) };
    return { nivel, exp: 3_000 + nivel * 500 };
  });
}

/** Trilha premium (só leitura até o fundador decidir como se paga). */
export function trilhaPremium(): { nivel: number; descricao: string }[] {
  return [5, 10, 15, 20, 25, 30].map((nivel) => ({
    nivel,
    descricao: nivel === 30 ? L('Uniforme especial da temporada', 'Special season kit') : nivel % 10 === 0 ? L('Moldura animada do clube', 'Animated club frame') : L('Comemoração extra no gol', 'Extra goal celebration'),
  }));
}

export const chaveDoPasse = (temporada: string, nivel: number) => `passe:${temporada}:${nivel}`;

// ───────────────────────────── clássico ─────────────────────────────

const RIVAIS = ['Atlético Serrano', 'Real Capixaba', 'União Ribeirinha', 'Esporte Clube Ventania', 'Sport Planalto', 'Ferroviário do Norte', 'Náutico das Dunas', 'Grêmio Cerrado', 'Operário Litoral', 'Juventus da Mooca Alta'];

export function rivalDoClube(clubeId: string): { id: string; nome: string; sigla: string } {
  const nome = RIVAIS[hash(`rival|${clubeId}`) % RIVAIS.length]!;
  const sigla = nome.split(' ').filter((w) => w.length > 2).map((w) => w[0]).join('').slice(0, 3).toUpperCase();
  return { id: `rival-${hash(nome).toString(36)}`, nome, sigla };
}

export const idDoClassico = (dia: string) => `classico-${dia}`;
export const premioDoClassico = (cargo: number) => Math.min(100_000, 15_000 * Math.max(1, cargo));
export const podeJogarClassico = (ev: EventosState, dia: string) => eDomingo(dia) && ev.classico.ultimoDomingo !== dia;

// ───────────────────────────── copa de fim de semana ─────────────────────────────

export const RODADAS_DA_COPA = ['Oitavas', 'Quartas', 'Semifinal', 'Final'];
export const idDaCopa = (semana: string, rodada: number) => `copafds-${semana}-${rodada}`;
export const PREMIO_DA_COPA = 100_000;

/** Adversário da rodada: mais forte a cada fase (força do seu XI + 0, +2, +4, +6). */
export function adversarioDaCopa(semana: string, rodada: number, forcaDoXi: number): { nome: string; sigla: string; forca: number } {
  const r = sorteador(`copa|${semana}|${rodada}`);
  const nome = RIVAIS[Math.floor(r() * RIVAIS.length)]!;
  return { nome, sigla: nome.slice(0, 3).toUpperCase(), forca: Math.round(forcaDoXi + rodada * 2) };
}

/** Copa na semana nova recomeça do zero. */
export function copaDaSemana(c: EventosState['copa'], semana: string): EventosState['copa'] {
  return c.semana === semana ? c : { ...c, semana, rodada: 0, eliminado: false };
}

export function copaDepois(c: EventosState['copa'], resultado: 'W' | 'D' | 'L'): { copa: EventosState['copa']; campeao: boolean } {
  if (c.eliminado || c.rodada >= 4) return { copa: c, campeao: false };
  // Mata-mata: empate também elimina (não há pênaltis fora da partida).
  if (resultado !== 'W') return { copa: { ...c, eliminado: true }, campeao: false };
  const rodada = c.rodada + 1;
  const campeao = rodada === 4;
  return { copa: { ...c, rodada, titulos: c.titulos + (campeao ? 1 : 0), campeaoEm: campeao ? [...c.campeaoEm, c.semana ?? ''] : c.campeaoEm }, campeao };
}

// ───────────────────────────── evento da temporada ─────────────────────────────

export interface EventoDaTemporada { id: string; nome: string; descricao: string; inicio: string; fim: string; marcos: { vitorias: number; exp: number }[] }

export const EVENTOS: Record<string, EventoDaTemporada> = {
  '2026-12-10': {
    id: 'festival-de-verao-2026',
    nome: L('Festival de Verão', 'Summer Festival'),
    descricao: L('Vitórias entre 20/12 e 31/01 contam pros marcos do festival.', 'Wins between Dec 20 and Jan 31 count toward the festival milestones.'),
    inicio: '2026-12-20', fim: '2027-01-31',
    marcos: [{ vitorias: 5, exp: 20_000 }, { vitorias: 15, exp: 50_000 }, { vitorias: 30, exp: 100_000 }],
  },
  '2027-01-03': {
    id: 'festival-de-verao-2027',
    nome: L('Festival de Verão', 'Summer Festival'),
    descricao: L('Vitórias até 31/01 contam pros marcos do festival.', 'Wins until Jan 31 count toward the festival milestones.'),
    inicio: '2027-01-03', fim: '2027-01-31',
    marcos: [{ vitorias: 5, exp: 20_000 }, { vitorias: 15, exp: 50_000 }, { vitorias: 30, exp: 100_000 }],
  },
};

export const eventoDe = (temporada: string): EventoDaTemporada | undefined => EVENTOS[temporada];
export const noEvento = (e: EventoDaTemporada, dia: string) => dia >= e.inicio && dia <= e.fim;
export const chaveDoFestival = (id: string, marco: number) => `festival:${id}:${marco}`;
