/**
 * LEGACY LEAGUE — regras puras (sem banco). Rotas em routes/legacyLeague.ts.
 *
 * Temporada semanal ISO (segunda a domingo, UTC). Até 3 partidas da liga por
 * dia. Uma partida só VALE quando o servidor tem as duas provas:
 *   - custódia válida do relato (evolucao_sombra.custodia = 'valida'), e
 *   - o filme da partida (partidas_filme) — só existe se o campo esteve aberto.
 * Sem as duas, fica `aguardando` (o celular tenta de novo por alguns segundos);
 * com custódia suspeita ou placar que não bate, `invalida` (0 pontos).
 */

export const LIMITE_POR_DIA = 3;
/** Partida aberta e não jogada vira `expirada` depois disto. */
export const VALIDADE_DA_PARTIDA_MS = 3 * 3600 * 1000;

/** '2026-W41' — semana ISO (segunda a domingo, UTC). */
export function temporadaDe(d: Date): string {
  const dia = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const semana = (dia.getUTCDay() + 6) % 7; // segunda = 0
  dia.setUTCDate(dia.getUTCDate() - semana + 3); // quinta da semana decide o ano ISO
  const ano = dia.getUTCFullYear();
  const primeiraQuinta = new Date(Date.UTC(ano, 0, 4));
  const n = 1 + Math.round(((dia.getTime() - primeiraQuinta.getTime()) / 86400000 - 3 + ((primeiraQuinta.getUTCDay() + 6) % 7)) / 7);
  return `${ano}-W${String(n).padStart(2, '0')}`;
}

/** A temporada anterior (pro "campeão da semana passada"). */
export function temporadaAnterior(d: Date): string {
  return temporadaDe(new Date(d.getTime() - 7 * 86400000));
}

/** Quando a temporada de `d` acaba (domingo 23:59:59 UTC). */
export function fimDaTemporada(d: Date): Date {
  const dia = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const ateDomingo = (7 - dia.getUTCDay()) % 7;
  return new Date(dia.getTime() + ateDomingo * 86400000 + 86399999);
}

export const pontosDe = (pro: number, contra: number): 0 | 1 | 3 => (pro > contra ? 3 : pro === contra ? 1 : 0);

export interface PartidaValida { dono: string; gols_pro: number; gols_contra: number; pontos: number }
export interface LinhaDaTabela { dono: string; jogos: number; v: number; e: number; d: number; gp: number; gc: number; saldo: number; pontos: number }

/** Tabela da temporada: pontos, saldo, gols pró; quem jogou menos fica na frente no empate total. */
export function montarTabela(partidas: readonly PartidaValida[]): LinhaDaTabela[] {
  const por = new Map<string, LinhaDaTabela>();
  for (const p of partidas) {
    const l = por.get(p.dono) ?? { dono: p.dono, jogos: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, saldo: 0, pontos: 0 };
    l.jogos++; l.gp += p.gols_pro; l.gc += p.gols_contra; l.pontos += p.pontos;
    if (p.pontos === 3) l.v++; else if (p.pontos === 1) l.e++; else l.d++;
    l.saldo = l.gp - l.gc;
    por.set(p.dono, l);
  }
  return [...por.values()].sort((a, b) => b.pontos - a.pontos || b.saldo - a.saldo || b.gp - a.gp || a.jogos - b.jogos || a.dono.localeCompare(b.dono));
}

/** A seed da partida da liga carrega o id da partida e o do adversário. */
export function seedDaPartida(seed: string, partidaId: string, adversario: string): boolean {
  return seed.includes(`-LL${partidaId}`) && seed.includes(`-${adversario}-`);
}

export type Veredito =
  | { status: 'valida'; gols_pro: number; gols_contra: number; pontos: 0 | 1 | 3 }
  | { status: 'invalida'; motivo: string }
  | { status: 'aguardando'; falta: 'custodia' | 'filme' };

/**
 * O veredito da partida. `sombra`: a linha da custódia (owner+seed);
 * `filme`: o resumo do filme (owner+seed). O placar oficial é o do filme, e tem
 * de bater com o resultado que a custódia conferiu.
 */
export function veredito(args: {
  seed: string; partidaId: string; adversario: string;
  sombra: { custodia: string; resultado: string } | null;
  filme: { placarCasa: number; placarFora: number } | null;
}): Veredito {
  if (!seedDaPartida(args.seed, args.partidaId, args.adversario)) return { status: 'invalida', motivo: 'a seed não é desta partida da liga' };
  if (!args.sombra) return { status: 'aguardando', falta: 'custodia' };
  if (args.sombra.custodia !== 'valida') return { status: 'invalida', motivo: `custódia ${args.sombra.custodia}` };
  if (!args.filme) return { status: 'aguardando', falta: 'filme' };
  const { placarCasa: pro, placarFora: contra } = args.filme;
  // Empate no tempo normal pode ter ido aos pênaltis (a custódia grava quem
  // venceu a disputa): na liga, empate é empate — 1 ponto, qualquer desfecho.
  const resultado = pro > contra ? 'win' : pro === contra ? 'draw' : 'loss';
  const bate = resultado === 'draw' ? true : resultado === args.sombra.resultado;
  if (!bate) return { status: 'invalida', motivo: 'o placar do filme não bate com o da custódia' };
  return { status: 'valida', gols_pro: pro, gols_contra: contra, pontos: pontosDe(pro, contra) };
}

// ═══════════════════════════════════════════════════════════════════════════
// A ESCADA (fundador, 10/12 — docs/OLEFOOT-ENGAJADO.md): a Legacy League vira a
// liga principal e premia quem entra TODO DIA.
//   · Pontos ACUMULAM numa escada de 0 a 1.000 (não zeram na semana); a divisão
//     é a faixa de pontos.
//   · Por dia (Brasília): até 10 partidas válidas somam pontos; da 11ª em diante
//     não somam. Trava dura em 30 partidas/dia.
//   · 1 partida válida no dia = dia ATIVO.
//   · Dia sem partida válida: perde 3 × (dias seguidos fora). Nunca abaixo de 0.
//   · Desempate: pontos → dias ativos → saldo → gols pró → quem chegou antes.
// Tudo sai da tabela de partidas (sem estado novo): a escada é recontada a cada
// leitura, então não há job diário que possa falhar.
// ═══════════════════════════════════════════════════════════════════════════

/** A escada atual (o `temporada` das partidas novas). Uma escada nova = outro id. */
export const ESCADA_ATUAL = 'E1';
export const PONTUAM_POR_DIA = 10;
export const LIMITE_DURO_POR_DIA = 30;
export const META_DA_ESCADA = 1000;
export const PERDA_POR_DIA_FORA = 3;

export interface Divisao { id: string; nome: string; min: number }
export const DIVISOES: readonly Divisao[] = [
  { id: 'varzea', nome: 'Várzea', min: 0 },
  { id: 'terrao', nome: 'Terrão', min: 100 },
  { id: 'acesso', nome: 'Acesso', min: 250 },
  { id: 'serie_b', nome: 'Série B', min: 450 },
  { id: 'serie_a', nome: 'Série A', min: 650 },
  { id: 'elite', nome: 'Elite', min: 850 },
  { id: 'lenda', nome: 'Lenda', min: 1000 },
];

export function divisaoDe(pontos: number): { atual: Divisao; nivel: number; proxima: Divisao | null } {
  let nivel = 0;
  for (let i = 0; i < DIVISOES.length; i++) if (pontos >= DIVISOES[i]!.min) nivel = i;
  return { atual: DIVISOES[nivel]!, nivel: nivel + 1, proxima: DIVISOES[nivel + 1] ?? null };
}

/** 'AAAA-MM-DD' do dia em Brasília (UTC−3, sem horário de verão desde 2019). */
export function diaBRT(ms: number): string {
  return new Date(ms - 3 * 3600 * 1000).toISOString().slice(0, 10);
}
/** O instante em que o dia de Brasília `dia` começa (00:00 BRT = 03:00 UTC). */
export function inicioDoDiaBRT(dia: string): number {
  return Date.parse(`${dia}T03:00:00.000Z`);
}
function proximoDia(dia: string): string {
  return new Date(Date.parse(`${dia}T00:00:00.000Z`) + 86400000).toISOString().slice(0, 10);
}

export interface PartidaDaEscada { dono: string; gols_pro: number; gols_contra: number; pontos: number; criado_em: string }
export interface LinhaDaEscada {
  dono: string;
  pontos: number;
  /** Divisão pela faixa de pontos (nivel 1 = Várzea … 7 = Lenda). */
  divisao: string; nivel: number;
  jogos: number; v: number; e: number; d: number; gp: number; gc: number; saldo: number;
  diasAtivos: number;
  /** Dias ativos seguidos até hoje (ou até ontem, se hoje ainda não jogou). */
  sequencia: number;
  /** Dias seguidos fora até ontem (0 = jogou ontem ou hoje). */
  diasFora: number;
  /** Pontos perdidos por ausência na escada inteira. */
  perdidosPorAusencia: number;
  hoje: { validas: number; pontuam: number; restamQuePontuam: number };
  /** Quanto perde se fechar o dia de hoje sem partida válida (0 se já jogou hoje). */
  perdeSeNaoJogarHoje: number;
  /** Quando cruzou 1.000 (ISO), se cruzou. */
  chegouAMetaEm: string | null;
  /** Instante da última partida que somou pontos (desempate "quem chegou antes"). */
  ultimaQueSomou: string | null;
}

/**
 * A linha de UM manager na escada, recontada das partidas válidas dele.
 * `agoraMs` decide o que é "hoje": hoje soma, mas só os dias que JÁ fecharam
 * cobram ausência.
 */
export function linhaDaEscada(dono: string, partidas: readonly PartidaDaEscada[], agoraMs: number): LinhaDaEscada {
  const hoje = diaBRT(agoraMs);
  const porDia = new Map<string, PartidaDaEscada[]>();
  for (const p of [...partidas].sort((a, b) => a.criado_em.localeCompare(b.criado_em))) {
    const dia = diaBRT(Date.parse(p.criado_em));
    const lista = porDia.get(dia) ?? [];
    lista.push(p);
    porDia.set(dia, lista);
  }
  const l: LinhaDaEscada = {
    dono, pontos: 0, divisao: DIVISOES[0]!.id, nivel: 1, jogos: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, saldo: 0,
    diasAtivos: 0, sequencia: 0, diasFora: 0, perdidosPorAusencia: 0,
    hoje: { validas: 0, pontuam: 0, restamQuePontuam: PONTUAM_POR_DIA },
    perdeSeNaoJogarHoje: 0, chegouAMetaEm: null, ultimaQueSomou: null,
  };
  const dias = [...porDia.keys()].sort();
  if (!dias.length) return l;

  let fora = 0;
  let seq = 0;
  for (let dia = dias[0]!; dia <= hoje; dia = proximoDia(dia)) {
    const doDia = porDia.get(dia) ?? [];
    if (doDia.length) {
      fora = 0;
      seq += 1;
      l.diasAtivos += 1;
      doDia.forEach((p, i) => {
        if (i >= PONTUAM_POR_DIA) return; // da 11ª em diante: jogou, não soma
        l.jogos++; l.gp += p.gols_pro; l.gc += p.gols_contra;
        if (p.pontos === 3) l.v++; else if (p.pontos === 1) l.e++; else l.d++;
        const antes = l.pontos;
        l.pontos = Math.min(META_DA_ESCADA, l.pontos + p.pontos);
        if (l.pontos > antes) l.ultimaQueSomou = p.criado_em;
        if (antes < META_DA_ESCADA && l.pontos >= META_DA_ESCADA) l.chegouAMetaEm = p.criado_em;
      });
      if (dia === hoje) l.hoje = { validas: doDia.length, pontuam: Math.min(doDia.length, PONTUAM_POR_DIA), restamQuePontuam: Math.max(0, PONTUAM_POR_DIA - doDia.length) };
    } else if (dia < hoje) {
      // Dia fechado sem partida válida: perde 3 × dias seguidos fora.
      seq = 0;
      fora += 1;
      const perda = Math.min(l.pontos, PERDA_POR_DIA_FORA * fora);
      l.pontos -= perda;
      l.perdidosPorAusencia += perda;
    }
  }
  l.saldo = l.gp - l.gc;
  l.diasFora = fora;
  // Sequência: se hoje ainda não jogou, vale a de até ontem (o dia não fechou).
  l.sequencia = seq;
  l.perdeSeNaoJogarHoje = l.hoje.validas > 0 ? 0 : PERDA_POR_DIA_FORA * (fora + 1);
  const div = divisaoDe(l.pontos);
  l.divisao = div.atual.id;
  l.nivel = div.nivel;
  return l;
}

/** A escada inteira, ordenada pelos desempates. */
export function montarEscada(partidas: readonly PartidaDaEscada[], agoraMs: number): LinhaDaEscada[] {
  const por = new Map<string, PartidaDaEscada[]>();
  for (const p of partidas) {
    const lista = por.get(p.dono) ?? [];
    lista.push(p);
    por.set(p.dono, lista);
  }
  const linhas = [...por.entries()].map(([dono, ps]) => linhaDaEscada(dono, ps, agoraMs));
  return linhas.sort((a, b) =>
    b.pontos - a.pontos
    || b.diasAtivos - a.diasAtivos
    || b.saldo - a.saldo
    || b.gp - a.gp
    || (a.chegouAMetaEm ?? a.ultimaQueSomou ?? '9').localeCompare(b.chegouAMetaEm ?? b.ultimaQueSomou ?? '9')
    || a.dono.localeCompare(b.dono));
}
