/**
 * MOMENTOS 3D — Fase 4: QUAIS lances da partida viram 3D.
 *
 * Regra (docs/PARTIDA-3D-PLANO.md §6, Fase 4):
 *  - OBRIGATÓRIOS: todo lance que pode virar gol — o momento decisivo (todo gol
 *    natural é um, com o desfecho por opção) e o pênalti. É o que a custódia conta
 *    (`lanceDoEvento` com k = goal/penalty — os únicos que `golDoLance` deixa
 *    virar gol), então NUNCA sai gol fora do 3D.
 *  - EXTRAS, até a partida ter 3 a 5: defesaça, bola na trave, expulsão, chance
 *    clara perdida — os mais pesados primeiro, espalhados (≥ 6' entre eles).
 *
 * Função PURA sobre o plano: não muda evento nenhum (o placar continua sendo
 * só `golDoLance` + escolhas). Teste: npm run test:momentos-3d.
 */
import type { MatchPlanEvent } from '@/match/quickPlanTypes';
import { lanceDoEvento } from '../../server/src/lib/partida/placar';

export const MIN_MOMENTOS = 3;
export const MAX_MOMENTOS = 5;

/** Chave estável do lance (sem o texto: a narração pode ser reescrita pelo servidor). */
export const chaveDoMomento = (e: Pick<MatchPlanEvent, 'minute' | 'kind' | 'actor_id'>) => `${e.minute}|${e.kind}|${e.actor_id ?? ''}`;

/** Lance que pode virar gol (decisivo ou pênalti) — sempre 3D. */
export const podeSerGol = (e: MatchPlanEvent) => { const k = lanceDoEvento(e)?.k; return k === 'goal' || k === 'penalty'; };

const PESO_TIPO: Record<string, number> = { save: 5, woodwork: 4, red: 4, chance: 3, counter: 1, shot: 0.5, corner: 0.2 };
const PESO_TIER: Record<string, number> = { epic: 3, big: 2, normal: 1, minor: 0 };

export interface Momentos3D {
  /** Chaves dos lances obrigatórios (podem virar gol). */
  obrigatorios: string[];
  /** Chaves dos extras escolhidos. */
  extras: string[];
}

export function escolherMomentos3D(events: readonly MatchPlanEvent[]): Momentos3D {
  const obrigatorios = events.filter(podeSerGol);
  const minutos = obrigatorios.map((e) => e.minute);
  const vagas = Math.max(0, MAX_MOMENTOS - obrigatorios.length);
  const candidatos = events
    .filter((e) => !podeSerGol(e))
    .map((e) => ({ e, peso: (PESO_TIPO[e.kind.replace(/_(home|away)$/, '')] ?? 0) * 10 + (PESO_TIER[e.weight_tier] ?? 0) }))
    .filter((c) => c.peso > 0)
    .sort((a, b) => b.peso - a.peso || a.e.minute - b.e.minute);
  const extras: MatchPlanEvent[] = [];
  // Quer pelo menos MIN; passa disso só com lance pesado (tier big/epic) até MAX.
  const perto = (e: MatchPlanEvent, folga: number) => [...minutos, ...extras.map((x) => x.minute)].some((m) => Math.abs(m - e.minute) < folga);
  for (const c of candidatos) {
    if (extras.length >= vagas) break;
    const total = obrigatorios.length + extras.length;
    if (c.peso < 10) continue;
    if (total >= MIN_MOMENTOS && (PESO_TIER[c.e.weight_tier] ?? 0) < 2) continue;
    if (perto(c.e, 6)) continue;
    extras.push(c.e);
  }
  // Partida magra (pouca coisa grande): completa até o mínimo com o que tiver — chute, escanteio —, folga de 2'.
  for (const c of candidatos) {
    if (obrigatorios.length + extras.length >= MIN_MOMENTOS || extras.length >= vagas) break;
    if (extras.includes(c.e) || c.peso <= 0 || perto(c.e, 2)) continue;
    extras.push(c.e);
  }
  return { obrigatorios: obrigatorios.map(chaveDoMomento), extras: extras.sort((a, b) => a.minute - b.minute).map(chaveDoMomento) };
}

/**
 * A CABINE NA PARTIDA INTEIRA (30/11): 'cabine' = o 3D de longe desenha o jogo corrido; 'campo' = o 2D, com o 3D só nos
 * momentos. Fica lembrado no aparelho. Sem escolha: `VITE_CABINE=1` abre na cabine; senão, no campo. `?visao=` força (lab).
 */
export type Visao = 'cabine' | 'campo';
export function visaoLembrada(padrao?: Visao): Visao {
  try {
    const u = new URLSearchParams(window.location.search).get('visao');
    if (u === 'cabine' || u === 'campo') return u;
    // LEGACY LIVE (10/12, pedido do fundador: "a pessoa não sabe que tem o outro modo e estamos investindo pesado nisso"):
    // TODA partida ao vivo abre na cabine 3D — a escolha lembrada do campo 2D não vale mais na entrada (a troca segue
    // livre durante a partida; o aparelho que não aguenta volta sozinho pro campo, como antes).
    if (padrao === 'cabine') return 'cabine';
    const g = localStorage.getItem('olefoot:visao');
    if (g === 'cabine' || g === 'campo') return g;
  } catch { /* sem storage */ }
  // LEGACY LIVE (09/12, docs/match-engine/LEGACY-BETA-PLANO.md §3): abre na cabine quem nunca escolheu.
  if (padrao) return padrao;
  return import.meta.env.VITE_CABINE === '1' ? 'cabine' : 'campo';
}
export function lembrarVisao(v: Visao): void { try { localStorage.setItem('olefoot:visao', v); } catch { /* sem storage */ } }

/** 16/12: a câmera do 3D — 'cabine' (a de sempre) ou 'tv' (a transmissão de longe). Lembrada no aparelho; `?camera=tv` força. */
export type CameraDoTresD = 'cabine' | 'tv';
export function cameraLembrada(): CameraDoTresD {
  try {
    const u = new URLSearchParams(window.location.search).get('camera');
    if (u === 'cabine' || u === 'tv') return u;
    return localStorage.getItem('olefoot:camera3d') === 'tv' ? 'tv' : 'cabine';
  } catch { return 'cabine'; }
}
export function lembrarCamera(v: CameraDoTresD): void { try { localStorage.setItem('olefoot:camera3d', v); } catch { /* sem storage */ } }

/**
 * O APARELHO AGUENTA? Vigia o tempo de quadro com a cabine aberta: 5 s seguidos com a mediana acima de 45 ms (menos de 22
 * quadros por segundo) e a qualidade já no mínimo = volta pro campo 2D. Conta pura (testável).
 */
export class VigiaDaCabine {
  private ruins = 0; private janela: number[] = []; private soma = 0;
  quadro(ms: number, noMinimo: boolean): boolean {
    if (ms > 1500) return false;   // (aba escondida, não é quadro lento)
    this.janela.push(ms); this.soma += ms;
    if (this.soma < 1000) return false;
    const o = this.janela.sort((a, b) => a - b), med = o[o.length >> 1]!;
    this.janela = []; this.soma = 0;
    this.ruins = med > 45 && noMinimo ? this.ruins + 1 : 0;
    return this.ruins >= 5;
  }
  zerar(): void { this.ruins = 0; this.janela = []; this.soma = 0; }
}

const minutoDaChave = (k: string) => Number(k.split('|', 1)[0]);

/**
 * OS MOMENTOS DA PARTIDA INTEIRA (Etapa 1, 06/12). Os extras eram escolhidos uma vez, no plano do 1º tempo; depois do
 * replan do intervalo ou de um comando (`from_minute`), os lances novos nunca viravam 3D. `extras` é o MESMO Set a vida
 * toda (o palco guarda a referência): `emendar` troca só do minuto `desde` em diante — o que já passou fica como foi
 * escolhido, e a conta de 3 a 5 momentos é refeita sobre a partida emendada (passado + futuro novo).
 */
export class MomentosDaPartida {
  readonly extras = new Set<string>();
  private eventos: MatchPlanEvent[];
  constructor(events: readonly MatchPlanEvent[]) {
    this.eventos = [...events];
    for (const k of escolherMomentos3D(this.eventos).extras) this.extras.add(k);
  }
  emendar(novos: readonly MatchPlanEvent[], desde: number): void {
    this.eventos = [...this.eventos.filter((e) => e.minute < desde), ...novos.filter((e) => e.minute >= desde)];
    const passado = [...this.extras].filter((k) => minutoDaChave(k) < desde);
    this.extras.clear();
    for (const k of passado) this.extras.add(k);
    for (const k of escolherMomentos3D(this.eventos).extras) if (minutoDaChave(k) >= desde) this.extras.add(k);
  }
}

/**
 * Momentos 3D ligados neste aparelho? LIGADOS POR PADRÃO desde 06/12 (Etapa 1 do docs/match-engine/ROADMAP.md, ⚑1):
 * nenhum `.env` ligava a chave e o 3D — o grande investimento — nunca entrava na partida. `VITE_MOMENTOS_3D=0`
 * desliga pra todos; `?3d=1` / `?3d=0` na URL liga/desliga e fica lembrado. Sem WebGL 2, nunca.
 */
export function momentos3dLigados(): boolean {
  if (typeof window === 'undefined') return false;
  let pedido: string | null = null;
  try {
    pedido = new URLSearchParams(window.location.search).get('3d');
    if (pedido === '1' || pedido === '0') localStorage.setItem('olefoot:3d', pedido);
    else pedido = localStorage.getItem('olefoot:3d');
  } catch { /* sem storage: vale só a env */ }
  const ligado = pedido === '1' || (pedido !== '0' && import.meta.env.VITE_MOMENTOS_3D !== '0');
  if (!ligado) return false;
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}
