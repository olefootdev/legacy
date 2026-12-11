/**
 * LEGACY LEAGUE — regras puras (sem banco). Rotas em routes/legacyLeague.ts.
 *
 * A escada de 0 a 1.000 (decisões de 10/12, docs/OLEFOOT-ENGAJADO.md §6): até 10
 * partidas por dia somam pontos, 1 já deixa o dia ativo, dia fora custa 3 × os
 * dias seguidos fora, virada do dia em Brasília. O primeiro a 1.000 é o campeão
 * e a escada recomeça (E1, E2, …). Uma partida só VALE quando o servidor tem:
 *   - custódia válida do relato (evolucao_sombra.custodia = 'valida', com o
 *     placar conferido em evolucao_sombra.placar), e
 *   - o filme da partida (partidas_filme) com o MESMO placar.
 * Sem as duas, fica `aguardando` (o celular tenta de novo por alguns segundos);
 * com custódia suspeita ou placar que não bate, `invalida` (0 pontos).
 * (`temporadaDe` — semana ISO — fica pra Arena, que ainda usa a semana.)
 */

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
  /** `placar`: o placar [casa, fora] que a custódia conferiu (nulo em linhas antigas). */
  sombra: { custodia: string; resultado: string; placar?: number[] | null } | null;
  filme: { placarCasa: number; placarFora: number } | null;
}): Veredito {
  if (!seedDaPartida(args.seed, args.partidaId, args.adversario)) return { status: 'invalida', motivo: 'a seed não é desta partida da liga' };
  if (!args.sombra) return { status: 'aguardando', falta: 'custodia' };
  if (args.sombra.custodia !== 'valida') return { status: 'invalida', motivo: `custódia ${args.sombra.custodia}` };
  if (!args.filme) return { status: 'aguardando', falta: 'filme' };
  const { placarCasa: pro, placarFora: contra } = args.filme;
  // O filme vem do aparelho: o placar que vale é o que a custódia conferiu
  // contra os planos do servidor. Filme diferente = partida inválida.
  const conferido = args.sombra.placar;
  if (Array.isArray(conferido) && conferido.length === 2) {
    if (pro !== conferido[0] || contra !== conferido[1]) return { status: 'invalida', motivo: 'o placar do filme não bate com o da custódia' };
    return { status: 'valida', gols_pro: pro, gols_contra: contra, pontos: pontosDe(pro, contra) };
  }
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
/**
 * As escadas (fundador, 10/12): quem chega primeiro a 1.000 é o campeão, a
 * escada fecha e começa uma nova do zero. 'E1', 'E2', … (tabela legacy_league_escadas).
 */
export const ESCADA_INICIAL = 'E1';
export function idDaEscada(numero: number): string {
  return `E${numero}`;
}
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
  /** Prêmios em EXP já ganhos nesta escada (docs/OLEFOOT-ENGAJADO.md §7). */
  premios: PremioDaEscada[];
}

/**
 * PRÊMIOS EM EXP (docs/OLEFOOT-ENGAJADO.md §7). Cada prêmio tem uma CHAVE
 * única na escada — o servidor credita cada chave uma vez só, então recontar
 * a escada não paga de novo.
 */
export const PREMIO_DIA_ATIVO_POR_NIVEL = 5_000; // × divisão (Várzea 1 … Elite 6)
export const PREMIO_DIA_CHEIO = 25_000;
export const PREMIO_SEQUENCIA: Readonly<Record<number, number>> = { 7: 50_000, 14: 150_000, 30: 500_000 };
export const PREMIO_SUBIU: Readonly<Record<string, number>> = {
  terrao: 50_000, acesso: 100_000, serie_b: 200_000, serie_a: 400_000, elite: 800_000,
};
export const PREMIO_CAMPEAO = 5_000_000;

export type TipoDePremio = 'dia_ativo' | 'dia_cheio' | 'sequencia' | 'subiu' | 'campeao';
export interface PremioDaEscada {
  /** Única na escada: 'dia_ativo:2026-12-10', 'sequencia:7:2026-12-16', 'subiu:terrao', 'campeao'. */
  chave: string;
  tipo: TipoDePremio;
  exp: number;
  rotulo: string;
  /** Quando foi ganho (ISO da partida que deu o prêmio). */
  quando: string;
}

/**
 * O `reason` da linha em wallet_credits — é ele que impede pagar duas vezes.
 * Os prêmios do DIA (dia ativo, dia cheio, sequência) não levam a escada: no
 * dia em que uma escada fecha e outra abre, o mesmo dia não paga duas vezes.
 * Subida e campeão são de cada escada.
 */
export function motivoDoPremio(escada: string, p: Pick<PremioDaEscada, 'tipo' | 'chave'>): string {
  return p.tipo === 'subiu' || p.tipo === 'campeao' ? `legacy_league:${escada}:${p.chave}` : `legacy_league:${p.chave}`;
}

/** O campeão da escada: o primeiro a chegar a 1.000 (null se ninguém chegou). */
export function campeaoDaEscada(linhas: readonly LinhaDaEscada[]): LinhaDaEscada | null {
  return linhas.filter((l) => l.chegouAMetaEm).sort((a, b) => a.chegouAMetaEm!.localeCompare(b.chegouAMetaEm!))[0] ?? null;
}

/** 'Dia ativo', '+5 mil' … pro celular. */
export function milhares(exp: number): string {
  if (exp >= 1_000_000) return `${(exp / 1_000_000).toLocaleString('pt-BR')} milhões`.replace(/^1 milhões/, '1 milhão');
  return `${(exp / 1000).toLocaleString('pt-BR')} mil`;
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
    perdeSeNaoJogarHoje: 0, chegouAMetaEm: null, ultimaQueSomou: null, premios: [],
  };
  const dias = [...porDia.keys()].sort();
  if (!dias.length) return l;

  let fora = 0;
  let seq = 0;
  // A divisão mais alta que já pisou nesta escada: subir paga só na 1ª vez na faixa.
  let maiorNivel = 1;
  const premio = (chave: string, tipo: TipoDePremio, exp: number, rotulo: string, quando: string) =>
    l.premios.push({ chave, tipo, exp, rotulo, quando });
  for (let dia = dias[0]!; dia <= hoje; dia = proximoDia(dia)) {
    const doDia = porDia.get(dia) ?? [];
    if (doDia.length) {
      fora = 0;
      seq += 1;
      l.diasAtivos += 1;
      // Dia ativo: vale a divisão em que o dia COMEÇOU (Lenda paga como Elite).
      const nivelDoDia = Math.min(6, divisaoDe(l.pontos).nivel);
      premio(`dia_ativo:${dia}`, 'dia_ativo', PREMIO_DIA_ATIVO_POR_NIVEL * nivelDoDia, 'Dia ativo', doDia[0]!.criado_em);
      if (doDia.length >= PONTUAM_POR_DIA) premio(`dia_cheio:${dia}`, 'dia_cheio', PREMIO_DIA_CHEIO, 'Dia cheio · 10 partidas', doDia[PONTUAM_POR_DIA - 1]!.criado_em);
      const daSeq = PREMIO_SEQUENCIA[seq];
      if (daSeq) premio(`sequencia:${seq}:${dia}`, 'sequencia', daSeq, `${seq} dias seguidos`, doDia[0]!.criado_em);
      doDia.forEach((p, i) => {
        if (i >= PONTUAM_POR_DIA) return; // da 11ª em diante: jogou, não soma
        l.jogos++; l.gp += p.gols_pro; l.gc += p.gols_contra;
        if (p.pontos === 3) l.v++; else if (p.pontos === 1) l.e++; else l.d++;
        const antes = l.pontos;
        l.pontos = Math.min(META_DA_ESCADA, l.pontos + p.pontos);
        if (l.pontos > antes) l.ultimaQueSomou = p.criado_em;
        if (antes < META_DA_ESCADA && l.pontos >= META_DA_ESCADA) l.chegouAMetaEm = p.criado_em;
        const nivel = divisaoDe(l.pontos).nivel;
        for (; maiorNivel < nivel; ) {
          maiorNivel += 1;
          const d = DIVISOES[maiorNivel - 1]!;
          if (d.id === 'lenda') premio('campeao', 'campeao', PREMIO_CAMPEAO, 'Campeão da escada · 1.000', p.criado_em);
          else premio(`subiu:${d.id}`, 'subiu', PREMIO_SUBIU[d.id] ?? 0, `Subiu pra ${d.nome}`, p.criado_em);
        }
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

/** O que dá pra ganhar a seguir — pro celular mostrar "falta pouco". */
export interface ProximoPremio { tipo: TipoDePremio; rotulo: string; exp: number; falta: string }
export function proximosPremios(l: LinhaDaEscada): ProximoPremio[] {
  const out: ProximoPremio[] = [];
  const jogouHoje = l.hoje.validas > 0;
  if (!jogouHoje) out.push({ tipo: 'dia_ativo', rotulo: 'Dia ativo', exp: PREMIO_DIA_ATIVO_POR_NIVEL * Math.min(6, l.nivel), falta: '1 partida hoje' });
  if (l.hoje.validas < PONTUAM_POR_DIA) {
    const f = PONTUAM_POR_DIA - l.hoje.validas;
    out.push({ tipo: 'dia_cheio', rotulo: 'Dia cheio', exp: PREMIO_DIA_CHEIO, falta: `${f} partida${f > 1 ? 's' : ''} hoje` });
  }
  // A sequência conta hoje só depois de jogar hoje.
  const alvo = Object.keys(PREMIO_SEQUENCIA).map(Number).sort((a, b) => a - b).find((n) => n > l.sequencia);
  if (alvo) {
    const f = alvo - l.sequencia;
    out.push({ tipo: 'sequencia', rotulo: `${alvo} dias seguidos`, exp: PREMIO_SEQUENCIA[alvo]!, falta: `${f} dia${f > 1 ? 's' : ''}` });
  }
  const pagas = new Set(l.premios.filter((x) => x.tipo === 'subiu' || x.tipo === 'campeao').map((x) => x.chave));
  const prox = DIVISOES.find((d) => d.min > l.pontos && !pagas.has(d.id === 'lenda' ? 'campeao' : `subiu:${d.id}`));
  if (prox) {
    const lenda = prox.id === 'lenda';
    out.push({
      tipo: lenda ? 'campeao' : 'subiu', rotulo: lenda ? 'Campeão da escada' : `Subir pra ${prox.nome}`,
      exp: lenda ? PREMIO_CAMPEAO : PREMIO_SUBIU[prox.id] ?? 0, falta: `${prox.min - l.pontos} pontos`,
    });
  }
  return out;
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
