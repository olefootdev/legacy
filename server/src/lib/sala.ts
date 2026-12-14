/**
 * CRIAR PARTIDA (14/12, docs/CRIAR-PARTIDA.md) — a sala do duelo entre dois managers.
 *
 * O dono cria a sala e recebe um CÓDIGO (vai no link pro amigo). O amigo entra,
 * os dois dão "pronto" e o servidor pede ao motor UM plano no modo duelo
 * (`pvp: true`: quem ataca decide o lance, os dois escolhem batedor). Os dois
 * aparelhos tocam o mesmo plano — o dono como casa, o convidado espelhado
 * (`partida/espelho.ts`) — a partir do mesmo instante (`inicioEm`).
 *
 * O que viaja durante o jogo são só as ESCOLHAS: no lance do seu time quem
 * decide é você; no do rival, o seu aparelho espera a escolha dele chegar
 * (ou o prazo vencer: escolha automática, a mesma do jogo solo). A primeira
 * escolha de cada lance vale e não muda. O placar final é a MESMA conta da
 * Partida Rápida (`contarPartida`) sobre o plano + as escolhas — o aparelho
 * nunca diz o placar ao servidor.
 *
 * Presença (a mesma regra da Liga ao vivo, docs/LIGA-AO-VIVO.md §6): cada
 * aparelho consulta a sala a cada ~1,5 s. Quem não apareceu nos
 * `AUSENCIA_WO_MS` antes do APITO toma W.O. (3 × 0 pro outro). Quem cai com a
 * bola rolando NÃO toma W.O.: a partida segue, os lances dele vão na escolha
 * automática e o placar é a conta de sempre. Se nenhum aparelho fechar a
 * partida, o servidor fecha sozinho depois de `DURACAO_MAXIMA_MS`.
 *
 * As salas vivem na memória do servidor (somem se ele reiniciar) — basta pra
 * uma partida de ~5 min. O desafio marcado com hora (2º momento) vai pro banco.
 * Este módulo é PURO na regra: o motor chega por injeção (`gerarPlano`).
 */
import { contarPartida, escolhasVazias, lanceDoEvento, type Escolhas, type LanceDaVerdade } from './partida/placar.js';
import { espelharPlano } from './partida/espelho.js';

export type LadoNaSala = 'home' | 'away';
export type FaseDaSala = 'esperando' | 'pronta' | 'jogando' | 'fim';

/** O time como o aparelho manda (o mesmo formato do pedido de plano da Partida Rápida). */
export interface TimeDaSala {
  nome: string;
  short: string;
  strength: number;
  intensity: string;
  lineup: Record<string, unknown>[];
  banco: Record<string, unknown>[];
  dna?: Record<string, unknown>;
  escudo?: string;
  cores?: { primaria?: string; secundaria?: string };
}

interface Participante {
  chave: string;
  time: TimeDaSala;
  pronto: boolean;
  vistoEm: number;
  /** Conta do manager (quando logado) — evita jogar contra si mesmo. */
  dono?: string | null;
}

export interface Sala {
  codigo: string;
  criadaEm: number;
  provocacao: string | null;
  casa: Participante;
  fora: Participante | null;
  fase: FaseDaSala;
  seed: string | null;
  /** O plano no ponto de vista do DONO (casa). */
  plano: Record<string, unknown> | null;
  /** Os lances que contam (do plano), pra validar escolha e contar o placar. */
  lances: LanceDaVerdade[];
  inicioEm: number | null;
  escolhas: Escolhas;
  /**
   * Ids repetidos (o mesmo Genesis nos dois times): no plano o do convidado vira `id~2`. Na visão do convidado
   * os dele voltam ao id de verdade e os repetidos do dono é que ganham o `~2` — cada aparelho acha os seus.
   */
  trocaDoConvidado: Record<string, string>;
  /** Fim: placar do ponto de vista da casa; `wo` = quem tomou W.O. */
  resultado: { placar: [number, number]; wo: LadoNaSala | null } | null;
  /** O W.O. do apito já foi conferido (uma vez só). */
  apitoConferido?: boolean;
}

export const PROVOCACOES = [
  'Vem perder de novo.',
  'Hoje não tem VAR pra te salvar.',
  'Traz o lenço que vai ter choro.',
  'Meu time tá com fome de gol.',
  'Quem perder paga a resenha.',
  'Só aceita se tiver coragem.',
] as const;

/** Sem aparecer por isto antes do apito = W.O. (o mesmo "online" da Liga ao vivo: sinal nos últimos 60 s). */
export const AUSENCIA_WO_MS = 60_000;
/** Do apito até o servidor fechar sozinho (a partida no aparelho dura ~3–5 min; folga pra celular lento). */
export const DURACAO_MAXIMA_MS = 20 * 60 * 1000;
/** Contagem entre "os dois prontos" e o apito (os dois aparelhos carregam o campo). */
export const ESPERA_DO_APITO_MS = 8_000;
/** Sala esquecida some. */
export const VIDA_DA_SALA_MS = 2 * 60 * 60 * 1000;
/** Placar do W.O. (pro lado de quem ficou). */
export const PLACAR_DO_WO = 3;

const salas = new Map<string, Sala>();

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function aleatorio(n: number, alfabeto = ALFABETO): string {
  let s = '';
  for (let i = 0; i < n; i++) s += alfabeto[Math.floor(Math.random() * alfabeto.length)];
  return s;
}

const ATRIBUTOS = ['finalizacao', 'passe', 'marcacao', 'velocidade', 'fisico', 'confianca', 'drible', 'tatico', 'cabeceio', 'bola_parada', 'penalti', 'mentalidade', 'fair_play'];
const ROLES = new Set(['attack', 'mid', 'def', 'gk']);
const ESTILOS = new Set(['defensive', 'balanced', 'offensive']);
const num = (v: unknown, min: number, max: number, padrao: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : padrao;
};
const texto = (v: unknown, max: number, padrao = '') => (typeof v === 'string' ? v.trim().slice(0, max) : padrao);

function limparJogador(raw: unknown, i: number): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const id = texto(p.id, 80);
  if (!id) return null;
  const o: Record<string, unknown> = {
    id,
    name: texto(p.name, 60, `Jogador ${i + 1}`),
    pos: texto(p.pos, 8, 'MC'),
    role: ROLES.has(String(p.role)) ? p.role : 'mid',
    fatigue: num(p.fatigue, 0, 100, 0),
  };
  if (typeof p.pos_slot === 'string') o.pos_slot = texto(p.pos_slot, 8);
  if (p.pe === 'left' || p.pe === 'right' || p.pe === 'both') o.pe = p.pe;
  for (const k of ATRIBUTOS) if (p[k] != null) o[k] = num(p[k], 20, 99, 60);
  return o;
}

/**
 * O time que veio do aparelho, limpo: 7 a 11 titulares, até 9 no banco,
 * atributos entre 20 e 99. (Amistoso sem nada em jogo: a conferência contra as
 * fichas do banco fica pro desafio que vale ranking.)
 */
export function limparTime(raw: unknown, lado: LadoNaSala): TimeDaSala | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Record<string, unknown>;
  void lado;
  const vistos = new Set<string>();
  const unico = (p: Record<string, unknown> | null): p is Record<string, unknown> => !!p && !vistos.has(String(p.id)) && !!vistos.add(String(p.id));
  const lineup = (Array.isArray(t.lineup) ? t.lineup : []).slice(0, 11).map((p, i) => limparJogador(p, i)).filter(unico);
  if (lineup.length < 7) return null;
  const banco = (Array.isArray(t.banco) ? t.banco : []).slice(0, 9).map((p, i) => limparJogador(p, i)).filter(unico);
  const nome = texto(t.nome, 40) || 'Time';
  const cores = t.cores && typeof t.cores === 'object' ? (t.cores as Record<string, unknown>) : {};
  const cor = (v: unknown) => (typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : undefined);
  return {
    nome,
    short: (texto(t.short, 4) || nome.slice(0, 3)).toUpperCase(),
    strength: num(t.strength, 30, 99, 70),
    intensity: ESTILOS.has(String(t.intensity)) ? String(t.intensity) : 'balanced',
    lineup,
    banco,
    ...(t.dna && typeof t.dna === 'object' ? { dna: t.dna as Record<string, unknown> } : {}),
    ...(typeof t.escudo === 'string' && t.escudo.length < 400 ? { escudo: t.escudo } : {}),
    cores: { primaria: cor(cores.primaria), secundaria: cor(cores.secundaria) },
  };
}

function limparValidades(agora: number) {
  for (const [k, s] of salas) if (agora - s.criadaEm > VIDA_DA_SALA_MS) salas.delete(k);
}

export function criarSala(time: TimeDaSala, provocacao: unknown, dono: string | null = null, agora = Date.now()): Sala {
  limparValidades(agora);
  let codigo = aleatorio(5);
  while (salas.has(codigo)) codigo = aleatorio(5);
  const p = typeof provocacao === 'string' && (PROVOCACOES as readonly string[]).includes(provocacao) ? provocacao : null;
  const sala: Sala = {
    codigo, criadaEm: agora, provocacao: p,
    casa: { chave: aleatorio(24), time, pronto: false, vistoEm: agora, dono },
    fora: null, fase: 'esperando', seed: null, plano: null, lances: [], inicioEm: null,
    escolhas: escolhasVazias(), resultado: null, trocaDoConvidado: {},
  };
  salas.set(codigo, sala);
  return sala;
}

export function acharSala(codigo: string): Sala | null {
  return salas.get(String(codigo ?? '').toUpperCase().trim()) ?? null;
}

export function ladoDaChave(sala: Sala, chave: unknown): LadoNaSala | null {
  if (typeof chave !== 'string' || !chave) return null;
  if (sala.casa.chave === chave) return 'home';
  if (sala.fora?.chave === chave) return 'away';
  return null;
}

export type Recusa = { recusa: string };

export function entrarNaSala(sala: Sala, time: TimeDaSala, dono: string | null = null, agora = Date.now(), permitirContraSi = false): { chave: string } | Recusa {
  if (sala.fora) return { recusa: 'a sala já tem os dois times' };
  // (só o servidor de desenvolvimento deixa: é como se testa os dois lados numa máquina só)
  if (!permitirContraSi && dono && sala.casa.dono && dono === sala.casa.dono) return { recusa: 'não dá pra jogar contra você mesmo' };
  const daCasa = new Set([...sala.casa.time.lineup, ...sala.casa.time.banco].map((p) => String(p.id)));
  const troca: Record<string, string> = {};
  const renomear = (p: Record<string, unknown>) => {
    const id = String(p.id);
    if (!daCasa.has(id)) return p;
    troca[`${id}~2`] = id;
    troca[id] = `${id}~2`;
    return { ...p, id: `${id}~2` };
  };
  sala.trocaDoConvidado = troca;
  sala.fora = { chave: aleatorio(24), time: { ...time, lineup: time.lineup.map(renomear), banco: time.banco.map(renomear) }, pronto: false, vistoEm: agora, dono };
  sala.fase = 'pronta';
  return { chave: sala.fora.chave };
}

/** O pedido ao motor: o dono em casa, o convidado fora, modo duelo, sem técnico nem plano salvo (os dois estão ali). */
export function pedidoDoMotor(sala: Sala, seed: string): Record<string, unknown> {
  const c = sala.casa.time, f = sala.fora!.time;
  return {
    seed, mode: 'full', pvp: true, tecnico_fora: false, aprende: false,
    home_short: c.short, away_short: f.short === c.short ? `${f.short.slice(0, 2)}2` : f.short,
    home_team: { strength: c.strength, intensity: c.intensity, lineup: c.lineup, ...(c.banco.length ? { banco: c.banco } : {}), ...(c.dna ? { dna: c.dna } : {}) },
    away_team: { strength: f.strength, intensity: f.intensity, lineup: f.lineup, ...(f.dna ? { dna: f.dna } : {}) },
    is_derby: false,
  };
}

/**
 * "Pronto". Quando os dois estão prontos, gera o plano (uma vez só) e marca o
 * apito. `gerarPlano` = o motor (injetado: o teste usa o Python direto).
 */
export async function marcarPronto(
  sala: Sala, lado: LadoNaSala,
  gerarPlano: (pedido: Record<string, unknown>) => Promise<Record<string, unknown> | null>,
  agora = Date.now(),
): Promise<Sala | Recusa> {
  if (sala.fase !== 'pronta') return sala.fase === 'esperando' ? { recusa: 'o rival ainda não entrou' } : sala;
  const eu = lado === 'home' ? sala.casa : sala.fora!;
  eu.pronto = true;
  eu.vistoEm = agora;
  if (!sala.casa.pronto || !sala.fora?.pronto || sala.seed) return sala;
  const seed = `duelo-${sala.codigo}-${agora}`;
  sala.seed = seed; // trava: o segundo "pronto" que chegar junto não pede outro plano
  const plano = await gerarPlano(pedidoDoMotor(sala, seed)).catch(() => null);
  if (!plano || !Array.isArray(plano.events)) {
    sala.seed = null;
    sala.casa.pronto = false;
    if (sala.fora) sala.fora.pronto = false;
    return { recusa: 'o motor não respondeu — tentem de novo' };
  }
  sala.plano = plano;
  sala.lances = (plano.events as Record<string, unknown>[]).map(lanceDoEvento).filter((l): l is LanceDaVerdade => !!l);
  sala.inicioEm = Date.now() + ESPERA_DO_APITO_MS;
  sala.fase = 'jogando';
  return sala;
}

/**
 * Uma escolha de quem decide o lance: o decisivo (gol) ou o batedor (pênalti)
 * do lado de quem manda. A primeira vale; repetir a mesma é ok; mudar, não.
 */
export function registrarEscolha(sala: Sala, lado: LadoNaSala, tipo: unknown, minuto: unknown, valor: unknown): { escolhas: Escolhas } | Recusa {
  if (sala.fase !== 'jogando') return { recusa: 'a partida não está rolando' };
  // O batedor do convidado chega no id da visão dele.
  if (lado === 'away' && typeof valor === 'string' && valor in sala.trocaDoConvidado) valor = sala.trocaDoConvidado[valor];
  const m = Math.floor(Number(minuto));
  if (!Number.isFinite(m) || typeof valor !== 'string' || !valor) return { recusa: 'escolha inválida' };
  const k = tipo === 'penalti' ? 'penalty' : tipo === 'decisivo' ? 'goal' : null;
  if (!k) return { recusa: 'escolha inválida' };
  const lance = sala.lances.find((l) => l.m === m && l.k === k && l.lado === lado);
  if (!lance) return { recusa: 'esse lance não é seu' };
  const valida = k === 'goal' ? !!lance.decisivo && valor in lance.decisivo.opcoes : !!lance.penalti?.por_batedor && valor in lance.penalti.por_batedor;
  if (!valida) return { recusa: 'opção que não existe nesse lance' };
  const tabela = k === 'goal' ? sala.escolhas.decisivos : sala.escolhas.penaltis;
  const ja = tabela[String(m)];
  if (ja && ja !== valor) return { recusa: 'esse lance já foi decidido' };
  tabela[String(m)] = valor;
  return { escolhas: lado === 'away' ? traduzirIds(sala.escolhas, sala.trocaDoConvidado) : sala.escolhas };
}

/** Troca ids em todo o objeto (valores de texto e chaves). */
export function traduzirIds<T>(o: T, troca: Record<string, string>): T {
  if (!Object.keys(troca).length) return o;
  const ir = (v: unknown): unknown => {
    if (typeof v === 'string') return troca[v] ?? v;
    if (Array.isArray(v)) return v.map(ir);
    if (v && typeof v === 'object') {
      const r: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) r[troca[k] ?? k] = ir(x);
      return r;
    }
    return v;
  };
  return ir(o) as T;
}

/** Atualiza a presença; no apito, quem não estava tomou W.O.; depois do apito ninguém toma (a partida segue). */
export function verPresenca(sala: Sala, lado: LadoNaSala | null, agora = Date.now()): void {
  if (lado === 'home') sala.casa.vistoEm = agora;
  if (lado === 'away' && sala.fora) sala.fora.vistoEm = agora;
  if (sala.fase !== 'jogando' || !sala.fora || !sala.inicioEm || agora < sala.inicioEm) return;
  if (agora - sala.inicioEm > DURACAO_MAXIMA_MS) { fecharSala(sala); return; }
  if (sala.apitoConferido) return;
  sala.apitoConferido = true;
  // "Estava" = foi visto nos AUSENCIA_WO_MS antes do apito (ou depois dele).
  const sumiuCasa = sala.casa.vistoEm < sala.inicioEm - AUSENCIA_WO_MS;
  const sumiuFora = sala.fora.vistoEm < sala.inicioEm - AUSENCIA_WO_MS;
  if (sumiuCasa === sumiuFora) return; // os dois ali (ou os dois sumidos: a partida segue, ninguém ganha no grito)
  const wo: LadoNaSala = sumiuCasa ? 'home' : 'away';
  sala.fase = 'fim';
  sala.resultado = { placar: wo === 'home' ? [0, PLACAR_DO_WO] : [PLACAR_DO_WO, 0], wo };
}

/** O fim (qualquer um dos dois pode pedir): a conta oficial sobre o plano + as escolhas. */
export function fecharSala(sala: Sala): Sala | Recusa {
  if (sala.fase === 'fim') return sala;
  if (sala.fase !== 'jogando') return { recusa: 'a partida não começou' };
  const conta = contarPartida(sala.lances, sala.escolhas);
  sala.fase = 'fim';
  sala.resultado = { placar: conta.placar, wo: null };
  return sala;
}

/** O que cada aparelho vê: tudo no ponto de vista DELE (o convidado recebe o plano espelhado e o placar trocado). */
export function vistaDaSala(sala: Sala, lado: LadoNaSala | null, agora = Date.now()) {
  const eu = lado === 'away' ? sala.fora : sala.casa;
  const rival = lado === 'away' ? sala.casa : sala.fora;
  const publico = (p: Participante | null) => p && {
    nome: p.time.nome, short: p.time.short, strength: p.time.strength, escudo: p.time.escudo ?? null, cores: p.time.cores ?? null,
    pronto: p.pronto, online: agora - p.vistoEm < 6_000,
  };
  const placar = sala.resultado ? (lado === 'away' ? [sala.resultado.placar[1], sala.resultado.placar[0]] : sala.resultado.placar) : null;
  const wo = sala.resultado?.wo ? (lado ? (sala.resultado.wo === lado ? 'eu' : 'rival') : sala.resultado.wo) : null;
  const visao = <T,>(v: T): T => (lado === 'away' ? traduzirIds(v, sala.trocaDoConvidado) : v);
  return {
    codigo: sala.codigo,
    fase: sala.fase,
    lado,
    provocacao: sala.provocacao,
    eu: lado ? publico(eu) : null,
    rival: lado ? publico(rival) : null,
    // Quem ainda não entrou vê só o convite.
    convite: { dono: publico(sala.casa), temVaga: !sala.fora },
    inicioEm: sala.inicioEm,
    agora,
    // O elenco do rival vai junto (o campo desenha os 22); o plano, no ponto de vista de quem pede.
    elencoRival: lado && sala.plano && rival ? visao({ lineup: rival.time.lineup, banco: rival.time.banco }) : null,
    meuElenco: lado && sala.plano && eu ? visao({ lineup: eu.time.lineup, banco: eu.time.banco }) : null,
    plano: lado && sala.plano ? (lado === 'away' ? visao(espelharPlano(sala.plano)) : sala.plano) : null,
    escolhas: visao(sala.escolhas),
    resultado: placar ? { placar, wo } : null,
  };
}

/** Só pro teste. */
export function _limparSalas() {
  salas.clear();
}
