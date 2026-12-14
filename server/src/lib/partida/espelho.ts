/**
 * CRIAR PARTIDA (14/12, docs/CRIAR-PARTIDA.md) — a partida vista do outro lado.
 *
 * No duelo entre dois managers o motor gera UM plano só, com o dono da sala em
 * casa. O aparelho, porém, joga sempre como "casa" (o placar à esquerda, o
 * momento decisivo do próprio time, as cores…). Para o convidado, o servidor
 * entrega o MESMO plano espelhado: casa ↔ fora em tudo que diz lado, o campo
 * girado 180° (x → 105 − x, z → 68 − z: a ponta esquerda continua sendo a
 * esquerda de quem ataca) e as curvas "da casa" invertidas.
 *
 * O que NÃO muda: minutos, ids, desfechos por opção e por batedor. Por isso as
 * escolhas dos dois (por minuto) valem igual nas duas versões e o placar de
 * uma é o da outra trocado — `scripts/test-criar-partida.ts` prova.
 *
 * PURO e sem importações (como `placar.ts`).
 */

const C = 105;
const L = 68;

const LADO: Record<string, string> = { home: 'away', away: 'home', h: 'a', a: 'h' };
const troca = (v: unknown): unknown => (typeof v === 'string' && v in LADO ? LADO[v] : v);
const sufixo = (k: unknown): unknown =>
  typeof k === 'string' ? k.replace(/_(home|away)$/, (_, s: string) => `_${s === 'home' ? 'away' : 'home'}`) : k;
const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Ponto do campo (metros) girado 180°. */
function girar<T extends { x?: unknown; z?: unknown }>(p: T): T {
  const o = { ...p };
  if (typeof o.x === 'number') (o as { x: number }).x = r1(C - o.x);
  if (typeof o.z === 'number') (o as { z: number }).z = r1(L - o.z);
  return o;
}

function trocaCasaFora<T>(o: T): T {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
  const r = { ...(o as Record<string, unknown>) };
  const h = r.home;
  r.home = r.away;
  r.away = h;
  return r as T;
}

type Obj = Record<string, unknown>;
const lista = (v: unknown): Obj[] | null => (Array.isArray(v) ? (v as Obj[]) : null);

function espelharCadeia(c: Obj): Obj {
  const o: Obj = { ...c };
  if (c.inicio && typeof c.inicio === 'object') o.inicio = girar(c.inicio as Obj);
  const acoes = lista(c.acoes);
  if (acoes) o.acoes = acoes.map((a) => girar(a));
  const ponte = lista(c.ponte);
  if (ponte) o.ponte = ponte.map((a) => girar(a));
  return o;
}

function espelharEvento(e: Obj): Obj {
  const o: Obj = { ...e, kind: sufixo(e.kind), actor_side: troca(e.actor_side) };
  if (e.cadeia && typeof e.cadeia === 'object') o.cadeia = espelharCadeia(e.cadeia as Obj);
  return o;
}

function espelharJogada(j: Obj): Obj {
  const o: Obj = { ...j, lado: troca(j.lado) };
  const acoes = lista(j.acoes);
  if (acoes) o.acoes = acoes.map((a) => girar(a));
  if (j.portador && typeof j.portador === 'object') o.portador = girar(j.portador as Obj);
  return o;
}

/**
 * O plano (MatchPlan) do ponto de vista do time de fora. Campos que ninguém
 * conhece passam iguais (o pior caso é um detalhe visual do lado errado, nunca
 * o placar: ele só lê lances, lados e desfechos).
 */
export function espelharPlano<T extends object>(plano: T): T {
  const p = plano as unknown as Obj;
  const o: Obj = { ...p };
  o.home_short = p.away_short;
  o.away_short = p.home_short;
  o.home_score = p.away_score;
  o.away_score = p.home_score;
  const eventos = lista(p.events);
  if (eventos) o.events = eventos.map(espelharEvento);
  if (Array.isArray(p.momentum_curve)) o.momentum_curve = (p.momentum_curve as unknown[]).map((v) => (typeof v === 'number' ? r3(100 - v) : v));
  if (typeof p.possession_home_pct === 'number') o.possession_home_pct = r3(100 - p.possession_home_pct);
  for (const k of ['matchup_matrix', 'team_stats', 'posses', 'dna_applied']) if (p[k]) o[k] = trocaCasaFora(p[k]);
  if (Array.isArray(p.fluxo)) o.fluxo = (p.fluxo as unknown[][]).map((f) => (Array.isArray(f) ? [f[0], troca(f[1]), ...f.slice(2)] : f));
  const jogadas = lista(p.jogadas);
  if (jogadas) o.jogadas = jogadas.map(espelharJogada);
  const beats = lista(p.analyst_beats);
  if (beats) {
    o.analyst_beats = beats.map((b) => {
      const choices = lista(b.choices);
      return choices ? { ...b, choices: choices.map((c) => ({ ...c, target_side: troca(c.target_side) })) } : b;
    });
  }
  return o as unknown as T;
}
