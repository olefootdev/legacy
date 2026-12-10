/**
 * LEGACY 5 · F7 INOVAR 6 (10/12) — O ARCO DO JOGADOR. Quem errou no gol sofrido (perdeu a bola, fez a falta, foi
 * desarmado) e, mais tarde, faz o lance de volta — o gol, a assistência, o chute, a roubada. O diretor põe esse lance na
 * tela e o campo cola a fita "REDENÇÃO · nome" nele.
 *
 * Nada é inventado: o culpado e a redenção saem das jogadas e dos lances do plano (o motor já decidiu tudo). Puro —
 * a régua (`scripts/estudo-arco.ts`) e o aparelho usam as mesmas funções.
 */
import type { JogadaDoPlano, MatchPlanEvent } from '@/match/quickPlanTypes';

const base = (e: Pick<MatchPlanEvent, 'kind'>) => e.kind.replace(/_(home|away)$/, '');
const ordem = (j: Pick<JogadaDoPlano, 'm' | 'k'>) => j.m * 10 + (j.k ?? 0);
const ladoDe = (s: 'home' | 'away'): 'h' | 'a' => (s === 'home' ? 'h' : 'a');

/** Lances que valem como redenção (o que ele faz de volta). */
const VOLTA = /^(goal|shot|chance|woodwork|save|counter|penalty)$/;

export interface Arco {
  /** O gol sofrido. */
  gol: MatchPlanEvent;
  /** Quem errou e como. */
  culpado: string;
  erro: 'desarmado' | 'perdeu' | 'falta';
  /** O lance de volta (null: o plano não tem). */
  redencao: MatchPlanEvent | null;
  /** Como ele aparece no lance de volta. */
  papel?: 'autor' | 'assistencia' | 'na_jogada';
}

/** Quem errou no gol que `lado` sofreu (null: o gol não nasceu de um erro de alguém). */
export function culpadoDoGol(gol: MatchPlanEvent, jogadas: readonly JogadaDoPlano[], lado: 'home' | 'away'): { id: string; erro: Arco['erro'] } | null {
  if (base(gol) !== 'goal' || gol.actor_side === lado) return null;
  const marca = ladoDe(gol.actor_side);
  const ord = [...jogadas].sort((a, b) => ordem(a) - ordem(b));
  const i = ord.findIndex((j) => j.m === gol.minute && j.lado === marca && j.fim === 'gol');
  const acoes = i >= 0 ? ord[i]!.acoes : (gol.cadeia?.acoes ?? []);
  // 1) desarmado na jogada do gol (o `para` do desarme é quem perdeu a bola)
  const meus = new Set<string>();
  for (const j of ord) if (j.lado === ladoDe(lado)) for (const a of j.acoes) if (a.t !== 'falta' && a.t !== 'desvio') meus.add(a.de);
  const desarme = acoes.find((a) => a.t === 'desarme' && a.para && meus.has(a.para));
  if (desarme?.para) return { id: desarme.para, erro: 'desarmado' };
  if (i <= 0) return null;
  const j = ord[i]!;
  const antes = ord[i - 1]!;
  if (antes.m < j.m - 1) return null;
  // 2) a posse anterior era nossa e acabou num erro (passe interceptado, drible perdido)
  if (j.inicio === 'roubada' && antes.lado === ladoDe(lado)) {
    const perdeu = [...antes.acoes].reverse().find((a) => a.ok === 0 && meus.has(a.de));
    if (perdeu) return { id: perdeu.de, erro: 'perdeu' };
  }
  // 3) o gol nasceu da falta que fizemos
  if (j.inicio === 'falta') {
    const falta = [...antes.acoes].reverse().find((a) => a.t === 'falta' && meus.has(a.de));
    if (falta) return { id: falta.de, erro: 'falta' };
  }
  return null;
}

/** Como `id` aparece no lance (autor, assistência, ou numa ação certa da jogada). */
function papelNoLance(e: MatchPlanEvent, id: string): Arco['papel'] | null {
  if (e.actor_id === id) return 'autor';
  if (e.assist_id === id) return 'assistencia';
  if (e.cadeia?.acoes.some((a) => a.de === id && a.t !== 'falta' && a.t !== 'desvio')) return 'na_jogada';
  return null;
}

const PESO_DO_PAPEL = { autor: 3, assistencia: 2, na_jogada: 1 } as const;

/** Os arcos do `lado` (o time do manager): cada gol sofrido com culpado, e o melhor lance de volta dele. */
export function arcosDaPartida(events: readonly MatchPlanEvent[], jogadas: readonly JogadaDoPlano[], lado: 'home' | 'away' = 'home'): Arco[] {
  const out: Arco[] = [];
  const vistos = new Set<string>();
  for (const gol of events) {
    const c = culpadoDoGol(gol, jogadas, lado);
    if (!c || vistos.has(c.id)) continue;
    vistos.add(c.id);
    const volta = events
      .filter((e) => e.minute > gol.minute && e.actor_side === lado && VOLTA.test(base(e)) && e.cadeia?.acoes.length)
      .map((e) => ({ e, p: papelNoLance(e, c.id) }))
      .filter((x): x is { e: MatchPlanEvent; p: NonNullable<Arco['papel']> } => !!x.p)
      .sort((a, b) => PESO_DO_PAPEL[b.p] - PESO_DO_PAPEL[a.p] || (base(b.e) === 'goal' ? 1 : 0) - (base(a.e) === 'goal' ? 1 : 0) || a.e.minute - b.e.minute)[0];
    out.push({ gol, culpado: c.id, erro: c.erro, redencao: volta?.e ?? null, papel: volta?.p });
  }
  return out;
}

/** O arco cuja redenção é este lance (o campo cola a fita nele). */
export function arcoDoLance(e: MatchPlanEvent | null | undefined, arcos: readonly Arco[]): Arco | null {
  if (!e) return null;
  return arcos.find((a) => a.redencao && a.redencao.minute === e.minute && a.redencao.kind === e.kind && (a.redencao.k ?? 0) === (e.k ?? 0)) ?? null;
}
