/**
 * PARTIDA VIVA — O DIRETOR DE APRESENTAÇÃO (Etapa 5, docs/match-engine/ROADMAP.md ⚑3).
 *
 * Só apresentação: escolhe O QUE a tela mostra e QUANTO tempo cada trecho leva. Não toca no motor nem no placar — o
 * placar continua sendo `golDoLance(lance, escolhas)`, e todo gol é visto. Os comandos do manager valem em todos os
 * modos (são eles que pedem replan no servidor).
 *
 * Três modos de assistir:
 *  - RELÂMPAGO (~3 min): abertura, os gols, 4–6 chances e o apito final. O resto é PONTE.
 *  - ESTENDIDO (~5 min): mais chances (8–12), pré-roll maior e os momentos do manager (a leitura do analista) à vista.
 *  - COMPLETA: a partida inteira, como antes, com o TIME-LAPSE: trecho sem perigo a 4×; o perigo volta a 1×.
 *
 * As ideias (⚑4, só ideias, zero código):
 *  - open-football (Apache-2.0), HighlightSelector: candidato por xG ≥ 0,075, quota de 5 por time, espaçamento de 1/45
 *    da partida, 5 s antes e 5 s depois do lance.
 *  - FM26 "Dynamic Highlights": o drama — placar apertado no fim, virada, clássico e título sobem; goleada desce.
 *
 * O que a tela faz com o roteiro, minuto a minuto (`TrechoDoMinuto`):
 *  - `jogo`: o minuto toca no ritmo de sempre (`msDoMinuto`).
 *  - `ponte`: o relógio corre sob o cartão da ponte (minuto, placar, a estatística que mudou, a fala). Nunca um corte
 *    seco: a imagem volta pela vinheta de 0,55 s.
 *  - `preRoll`: as posses que levam ao lance tocam INTEIRAS (orçamento explícito por posse), e a última leva a bola até
 *    onde o lance começa — o lance nasce da bola na tela (o fio da Etapa 3).
 *  - `lance`: o minuto abre com o lance (o relógio só pisca).
 */
import type { Arco } from './arco';
import type { JogadaDoPlano, MatchPlanEvent } from '@/match/quickPlanTypes';
import { lanceDoEvento } from '../../server/src/lib/partida/placar';
import { acrescimoDaEtapa, HOLD_MS, LEADIN_MS, LEADIN_REACT_MS, MINUTO_COM_LANCE_MS } from '@/match/temposDoLance';
import { classifyTransition } from '@/match/quickBeatDirector';
import { escolhaAutomatica } from '@/match/placarAoVivo';
import { msParaMostrar } from './cronograma';
import { temConstrucaoNoLance } from './compressao';
import { CARD_CTA_MS, CARD_SAIDA_MS, ESPERA_CARD_3D_MS } from './filme';
import { fatorDoMinuto, msDoMinuto, PREPARO_DO_REINICIO, tempoNatural } from './ritmo';
import { chaveDoMomento, escolherMomentos3D } from '@/partida3d/momentos3d';

export type ModoDeAssistir = 'relampago' | 'estendido' | 'completa';
export const MODOS_DE_ASSISTIR: readonly ModoDeAssistir[] = ['relampago', 'estendido', 'completa'];

/** O orçamento de tela de cada modo (ms, a 1×, com o manager típico). Completa não tem orçamento. */
export const ORCAMENTO_MS: Record<Exclude<ModoDeAssistir, 'completa'>, number> = { relampago: 180_000, estendido: 300_000 };

/** Quantas chances (lances que não são obrigatórios) cada modo mostra. */
const CHANCES: Record<Exclude<ModoDeAssistir, 'completa'>, [number, number]> = { relampago: [4, 6], estendido: [8, 12] };
/** Pré-roll (s de tela antes do lance): 5 s (open-football); o Estendido mostra mais da construção. */
const PRE_ROLL_S: Record<Exclude<ModoDeAssistir, 'completa'>, number> = { relampago: 5, estendido: Number(typeof process !== 'undefined' && process.env?.PRE_ROLL_EST) || 12 }; // FASE 4 (09/12): 8 → 12 s — a construção antes da chance aparece (tela do Estendido 5min08s, 100% das partidas no ±15%)
/** Quantas posses o pré-roll volta no máximo. */
const PRE_ROLL_POSSES = 4;
/**
 * ESTUDO DA CRONOLOGIA · C2 (15/12): a chance que nasce de uma construção (5+ passes até o chute) vale mais na escolha —
 * a régua via 1 de 7 lances com a construção na tela. `DIRETOR_SEM_CONSTRUCAO=1` = antes.
 */
const NOTA_DA_CONSTRUCAO = typeof process !== 'undefined' && process.env?.DIRETOR_SEM_CONSTRUCAO ? 1 : 2.5;
/** Quota por time (open-football). */
const QUOTA_POR_TIME = 5;
/** Espaçamento entre lances escolhidos: 1/45 da partida (open-football). */
const ESPACO_MIN = 2;
/** Chance: xG a partir do qual o lance é candidato (open-football). */
export const XG_DE_CHANCE = 0.075;

/** A vinheta que leva da ponte à imagem (ms de tela). */
export const VINHETA_MS = 550;
/** A ponte: cada minuto que ela atravessa, e o mínimo pra ler o cartão. */
export const PONTE_MS_POR_MINUTO = 60;
export const PONTE_MIN_MS = 1800;
/** Ponte só com 3+ minutos seguidos sem nada; 1–2 minutos tocam no ritmo de sempre (uma ponte de 1 minuto seria mais lenta que ele). */
const PONTE_MIN_MINUTOS = 3;
/** Os degraus do aperto quando a partida não cabe no orçamento (ver `roteiroDaPartida`). */
const APERTO_MAX = 3;
/** Jogo de muitos gols: o modo pode mostrar menos chances que o mínimo, até este piso (os gols são as chances). */
const CHANCES_MIN_COM_GOLS = 2;
/** Folga por posse no orçamento do pré-roll (s): o toque de abertura e o domínio da última bola. */
const FOLGA_DA_POSSE_S = 0.45;
/** Falta: a barreira se forma antes da cobrança (o preparo da tabela é só a bola parada). */
const FOLGA_DA_FALTA_S = 1.6;

/** Time-lapse da Completa: o trecho sem perigo anda a esta velocidade (4–8× do roteiro). */
export const TIME_LAPSE = 4;

export type TipoDoTrecho = 'jogo' | 'ponte' | 'preRoll' | 'lance';

export interface TrechoDoMinuto {
  tipo: TipoDoTrecho;
  /** Pré-roll: as posses a tocar neste minuto (em ordem) e o orçamento de cada uma (s de tela). */
  posses?: JogadaDoPlano[];
  orcamentos?: number[];
  /** O primeiro minuto de imagem depois de uma ponte: a tela entra pela vinheta e o campo corta pra posse. */
  entrada?: boolean;
  /** Ciclo 2: pré-roll SEM lance depois — a construção (5+ passes até o chute) toca inteira, a última ação não vai pro lance. */
  construcao?: boolean;
  /** Entrada: onde a bola está quando a imagem volta (onde a posse anterior deixou a bola) e a posse que começa ali. */
  inicio?: { x: number; z: number };
  posseDaEntrada?: JogadaDoPlano;
  /** Completa: há perigo neste minuto (o time-lapse volta a 1×). */
  perigo?: boolean;
}

export interface Roteiro {
  modo: ModoDeAssistir;
  /** Chaves (`chaveDoMomento`) dos lances encenados. Fora daqui o lance só entra no feed e nos números. */
  encenados: ReadonlySet<string>;
  /** O trecho de cada minuto (1–90). Minuto ausente = `jogo`. */
  minutos: ReadonlyMap<number, TrechoDoMinuto>;
}

const base = (e: Pick<MatchPlanEvent, 'kind'>) => e.kind.replace(/_(home|away)$/, '');
const ehGol = (e: MatchPlanEvent) => base(e) === 'goal';

/**
 * OBRIGATÓRIO em qualquer modo: o que pode virar gol (decisivo ou pênalti — nunca sai gol fora da tela), o vermelho e o
 * que para o jogo pra o manager decidir (lesão nossa). São os mesmos obrigatórios do 3D, mais o vermelho e a lesão.
 */
export function obrigatorio(e: MatchPlanEvent): boolean {
  const k = lanceDoEvento(e)?.k;
  if (k === 'goal' || k === 'penalty') return true;
  const b = base(e);
  return b === 'goal' || b === 'penalty' || b === 'red' || e.kind === 'injury_home';
}

/** Peso do tipo do lance na nota. */
const PESO: Record<string, number> = { woodwork: 1.6, save: 1.3, chance: 1.2, counter: 1.1, shot: 1, corner: 0.6, buildup: 0.5, freekick: 0.8 };

/** Candidato a chance: tem jogada pra mostrar e perigo (xG ≥ 0,075), ou bola na trave. */
export function candidato(e: MatchPlanEvent): boolean {
  if (!e.cadeia?.acoes.length || obrigatorio(e)) return false;
  return base(e) === 'woodwork' || (e.xg ?? 0) >= XG_DE_CHANCE;
}

export interface Contexto {
  /** Clássico e jogo valendo título sobem o drama (FM26). */
  classico?: boolean;
  titulo?: boolean;
}

/** Placar ANTES de cada evento (pelos gols do plano; o decisivo pode mudar — o drama é só estimativa de apresentação). */
function placarAntes(evs: readonly MatchPlanEvent[]): Map<MatchPlanEvent, [number, number]> {
  const out = new Map<MatchPlanEvent, [number, number]>();
  let h = 0, a = 0;
  for (const e of evs) {
    out.set(e, [h, a]);
    if (ehGol(e)) { if (e.actor_side === 'home') h++; else a++; }
  }
  return out;
}

/** Drama (FM26): placar apertado no fim e a virada sobem; goleada desce. */
export function drama(e: MatchPlanEvent, placar: [number, number], ctx: Contexto = {}): number {
  const [h, a] = placar;
  const dif = Math.abs(h - a);
  let d = 1;
  if (e.minute >= 75 && dif <= 1) d *= 1.6;
  // A virada: quem está atrás por 1 ataca (o gol iguala), ou o empate pode virar.
  const atras = (e.actor_side === 'home' ? h < a : a < h);
  if (atras && dif === 1) d *= 1.3;
  if (dif >= 3) d *= 0.55;
  if (ctx.classico) d *= 1.25;
  if (ctx.titulo) d *= 1.25;
  return d;
}

/** Nota do lance: peso do tipo × xG × drama. */
export function notaDoLance(e: MatchPlanEvent, placar: [number, number], ctx?: Contexto): number {
  const xg = base(e) === 'woodwork' ? Math.max(0.3, e.xg ?? 0) : Math.max(XG_DE_CHANCE, e.xg ?? 0);
  return (PESO[base(e)] ?? 0.7) * xg * drama(e, placar, ctx);
}

/** Orçamento de tela de uma posse tocada inteira (s): reinício + as ações no voo de verdade + folga. */
export function orcamentoDaPosse(j: JogadaDoPlano): number {
  return (PREPARO_DO_REINICIO[j.inicio] ?? 0) + (j.inicio === 'falta' ? FOLGA_DA_FALTA_S : 0) + tempoNatural(j) + FOLGA_DA_POSSE_S;
}

const ordem = (j: Pick<JogadaDoPlano, 'm' | 'k'>) => j.m * 10 + (j.k ?? 0);

/** O manager de referência do orçamento (o perfil típico da régua de tempo de tela). */
export const MANAGER_TIPICO = { decisao: 4000, reacao: LEADIN_REACT_MS, troca: 10000, intervalo: 20000 };
const ENTRADA_MS = 6000;
const MINUTO_MS = 1100;
/**
 * O relógio espera a posse do pré-roll acabar na tela (RelogioDaPartida.segurar): o 2D leva mais que a conta do voo (a
 * bola espera o pé, quem recebe domina). Medido na régua da continuidade com o diretor: ~2 s por lance com pré-roll
 * (11 s no Relâmpago, 20 s no Estendido, por partida). Dar mais orçamento à posse piorava o fio (a bola andava sozinha
 * depois da posse): a espera é melhor, e entra aqui na conta.
 */
const ESPERA_MEDIA_DO_PREROLL_MS = 2200;
/**
 * O CARD DO GOL por modo (o "replay curto" do Relâmpago): quanto o card fica antes de voltar sozinho. O manager pode
 * voltar antes; a conta do orçamento supõe que ele não volta.
 */
export const CARD_DO_GOL_MS: Record<ModoDeAssistir, number> = { relampago: 3500, estendido: 7000, completa: 12000 };
/** Depois da bola na rede: o plano-sequência do 3D, o card e a saída dele. */
const golDepoisMs = (modo: ModoDeAssistir) => ESPERA_CARD_3D_MS + CARD_CTA_MS + CARD_DO_GOL_MS[modo] + CARD_SAIDA_MS;

export interface OpcoesDoRoteiro {
  /** F7 inovar 6 (10/12): os arcos do manager (`arco.ts`) — a redenção de quem errou no gol sofrido entra na tela. */
  arcos?: readonly Arco[];
  ctx?: Contexto;
  /** Replan: o minuto em que a tela está. O que veio antes fica como o roteiro `anterior` mostrou. */
  desde?: number;
  anterior?: Roteiro;
  /** Minutos dos momentos do manager (a leitura do analista): à vista no Estendido. */
  beats?: readonly number[];
  /** A curva de momento do plano (a chamada antes do lance depende dela). */
  momento?: readonly number[];
  /**
   * Os lances que só existem por causa de cada comando (o `so_com` de cada prova de causa, um grupo por comando).
   * O diretor põe na tela pelo menos um de cada grupo — é nele que o campo cola o selo "EFEITO DO SEU COMANDO".
   */
  doComando?: readonly (readonly MomentoDoComando[])[];
}

/** Um lance da janela do comando (prova_de_causa.py: minuto, tipo base, lado, autor). */
export interface MomentoDoComando { m: number; k: string; lado: string; a?: string | null }

/** O evento é este momento do comando? (a mesma chave do selo: minuto, tipo e lado — QuickPlanPlayer.efeitoDoComando) */
export function ehDoComando(e: MatchPlanEvent, x: MomentoDoComando): boolean {
  return e.minute === x.m && base(e) === x.k && e.actor_side === x.lado;
}

/**
 * O roteiro da partida. Puro e determinístico sobre o plano. O replan reescreve o futuro: o aparelho chama de novo com
 * `desde` = o minuto atual e o roteiro `anterior` (o passado fica como foi mostrado).
 */
export function roteiroDaPartida(events: readonly MatchPlanEvent[], jogadas: readonly JogadaDoPlano[], modo: ModoDeAssistir, opts: OpcoesDoRoteiro = {}): Roteiro {
  const desde = opts.desde ?? 0;
  const evs = [...events].sort((a, b) => a.minute - b.minute || (a.k ?? 0) - (b.k ?? 0));
  if (modo === 'completa') {
    // A partida inteira, como antes; o diretor só marca o perigo (o time-lapse volta a 1× nele).
    const minutos = new Map<number, TrechoDoMinuto>();
    for (let m = 1; m <= 90; m++) minutos.set(m, { tipo: 'jogo', perigo: perigoNoMinuto(m, evs, jogadas) });
    // (na Completa tudo entra em cena, como antes: o cartão, a lesão deles, o lance sem jogada)
    return { modo, encenados: new Set(evs.map(chaveDoMomento)), minutos };
  }
  const passado = opts.anterior && desde > 0 ? opts.anterior : null;
  const ja = passado ? evs.filter((e) => e.minute <= desde && passado.encenados.has(chaveDoMomento(e))) : [];
  const futuro = evs.filter((e) => e.minute > desde);

  // 1) Os obrigatórios (gol, pênalti, vermelho, lesão nossa). Os momentos 3D extras são chances com prioridade (o 3D
  //    só filma o que o roteiro encena).
  const tres = escolherMomentos3D(evs);
  const em3d = new Set([...tres.obrigatorios, ...tres.extras]);
  const fixos = futuro.filter((e) => obrigatorio(e));
  const escolhidos: MatchPlanEvent[] = [...fixos];
  const ehChance = (e: MatchPlanEvent) => !fixos.includes(e) && !obrigatorio(e);
  const chances = () => ja.filter((e) => !obrigatorio(e)).length + escolhidos.filter(ehChance).length;
  const ocupados = () => [...ja, ...escolhidos].map((e) => e.minute);
  const porTime = (lado: 'home' | 'away') => [...ja, ...escolhidos].filter((e) => !obrigatorio(e) && e.actor_side === lado).length;
  const visiveis = new Set<number>();
  const construidos = new Set<number>();
  let aperto = 0;
  const montar = (): Roteiro => {
    const minutos = new Map<number, TrechoDoMinuto>();
    const encenados = new Set([...ja, ...escolhidos].map(chaveDoMomento));
    montarMinutos(minutos, evs, jogadas, encenados, modo, { desde, beats: opts.beats ?? [], visiveis, aperto });
    // CICLO 2 (09/12): o minuto da construção toca as posses dele INTEIRAS (como o pré-roll) — como jogo corrido, o
    // orçamento do minuto cortava a 2ª posse (a régua viu a posse de 7 passes até o chute nunca tocar).
    for (const m of construidos) {
      const t = minutos.get(m);
      if (t && t.tipo !== 'jogo' && t.tipo !== 'ponte') continue;
      const posses = jogadas.filter((j) => j.m === m).sort((a, b) => ordem(a) - ordem(b));
      if (posses.length) minutos.set(m, { tipo: 'preRoll', posses, orcamentos: posses.map((j) => orcamentoDaPosse(j) * FOLGA_DA_CONSTRUCAO), construcao: true });
    }
    if (passado) for (let m = 1; m <= desde; m++) { const t = passado.minutos.get(m); if (t) minutos.set(m, t); }
    // (as entradas por último: com replan, o minuto antes do futuro é o que a tela mostrou)
    marcarEntradas(minutos, jogadas, desde);
    return { modo, encenados, minutos };
  };
  const orc = ORCAMENTO_MS[modo];
  const custo = () => custoDeTela(evs, jogadas, montar(), { momento: opts.momento });

  // 2) As chances, pela nota, com quota e espaçamento, enquanto cabem no orçamento (o mínimo do modo entra sempre).
  const placar = placarAntes(evs);
  // 2a) O comando que mudou o jogo aparece: de cada prova, o melhor lance que só existe COM o comando (e tem jogada pra
  //     mostrar) entra ANTES das chances comuns — ele ocupa o lugar de uma delas no orçamento, não soma por cima. Sem
  //     ele o selo do comando ("EFEITO DO SEU COMANDO") nunca chega à tela.
  const doComando = new Set<MatchPlanEvent>();
  for (const grupo of opts.doComando ?? []) {
    const doGrupo = (e: MatchPlanEvent) => grupo.some((x) => ehDoComando(e, x));
    if ([...ja, ...escolhidos].some(doGrupo)) { for (const e of escolhidos) if (doGrupo(e)) doComando.add(e); continue; }
    const melhor = futuro.filter((e) => doGrupo(e) && e.cadeia?.acoes.length)
      .map((e) => ({ e, nota: notaDoLance(e, placar.get(e) ?? [0, 0], opts.ctx) }))
      .sort((a, b) => b.nota - a.nota || a.e.minute - b.e.minute)[0]?.e;
    if (melhor) { escolhidos.push(melhor); doComando.add(melhor); }
  }
  const cands = futuro.filter((e) => candidato(e) && !escolhidos.includes(e))
    .map((e) => ({ e, nota: notaDoLance(e, placar.get(e) ?? [0, 0], opts.ctx) * (em3d.has(chaveDoMomento(e)) ? 3 : 1) * (temConstrucaoNoLance(e) ? NOTA_DA_CONSTRUCAO : 1) }))
    .sort((a, b) => b.nota - a.nota || a.e.minute - b.e.minute);
  const [minC, maxC] = CHANCES[modo];
  for (const c of cands) {
    if (chances() >= maxC) break;
    if (ocupados().some((m) => Math.abs(m - c.e.minute) < ESPACO_MIN) || porTime(c.e.actor_side) >= QUOTA_POR_TIME) continue;
    escolhidos.push(c.e);
    if (chances() > minC && custo() > orc) { escolhidos.pop(); break; }
  }
  // Pelo menos 1 lance de cada time (gol conta): sem nenhum, o melhor dele entra, mesmo perto de outro.
  for (const lado of ['home', 'away'] as const) {
    if ([...ja, ...escolhidos].some((e) => e.actor_side === lado)) continue;
    const melhor = cands.find((c) => c.e.actor_side === lado)?.e ?? futuro.find((e) => e.actor_side === lado && e.cadeia?.acoes.length);
    if (melhor) escolhidos.push(melhor);
  }
  // LEGACY 5 · F7 ciclo 2 (10/12) — A CONSTRUÇÃO APARECE: o plano tem um lance que nasce de 5+ passes até o chute e
  // nenhum dos escolhidos é assim — o melhor deles entra (como o lance de cada time, mesmo perto de outro). Sem isso a
  // régua do legacy (item 3) via partidas inteiras sem uma jogada construída na tela, com ela no plano.
  if (![...ja, ...escolhidos].some(temConstrucaoNoLance)) {
    const melhor = cands.find((c) => temConstrucaoNoLance(c.e))?.e ?? futuro.find((e) => !escolhidos.includes(e) && !obrigatorio(e) && temConstrucaoNoLance(e));
    if (melhor) {
      escolhidos.push(melhor);
      // (ela TROCA de lugar com a chance comum de nota mais baixa quando não cabe — não soma por cima: somada, o Relâmpago
      // saía do tempo em mais partidas e o lance de um comando caía no aperto)
      if (custo() > orc) {
        const troca = escolhidos.filter((e) => e !== melhor && ehChance(e) && !doComando.has(e)
          && [...ja, ...escolhidos].filter((x) => x.actor_side === e.actor_side).length > 1)
          .map((e) => ({ e, nota: notaDoLance(e, placar.get(e) ?? [0, 0], opts.ctx) }))
          .sort((a, b) => a.nota - b.nota)[0]?.e;
        if (troca) escolhidos.splice(escolhidos.indexOf(troca), 1);
      }
    }
  }
  // LEGACY 5 · F7 INOVAR 6 (10/12) — O ARCO DO JOGADOR. Quem errou no gol sofrido e faz o lance de volta: o melhor
  // desses lances entra (um por partida, como a construção — trocando com a chance comum de nota mais baixa se não cabe).
  const redencoes = (opts.arcos ?? []).map((a) => a.redencao).filter((e): e is MatchPlanEvent => !!e && e.minute > desde);
  if (redencoes.length && ![...ja, ...escolhidos].some((e) => (opts.arcos ?? []).some((a) => a.redencao === e))) {
    const melhor = redencoes.find((e) => evs.includes(e));
    if (melhor && !escolhidos.includes(melhor)) {
      escolhidos.push(melhor);
      if (custo() > orc) {
        const troca = escolhidos.filter((e) => e !== melhor && ehChance(e) && !doComando.has(e) && !temConstrucaoNoLance(e)
          && [...ja, ...escolhidos].filter((x) => x.actor_side === e.actor_side).length > 1)
          .map((e) => ({ e, nota: notaDoLance(e, placar.get(e) ?? [0, 0], opts.ctx) }))
          .sort((a, b) => a.nota - b.nota)[0]?.e;
        if (troca) escolhidos.splice(escolhidos.indexOf(troca), 1);
      }
    }
  }
  // (ela não fica protegida no aperto: protegida, o aperto tirava o lance de um comando no lugar — 101 → 100 de 101 no
  // Estendido, Relâmpago no tempo 94% → 92% — e a régua do legacy não ganhava nada: 97% × 97%)
  // 3) Não coube nem com o mínimo de chances (muitos gols, pênaltis, lesões): o diretor aperta em degraus — sem o
  //    pós-roll, depois com o pré-roll mais curto, depois com ponte também nas lacunas de 2 minutos.
  while (aperto < APERTO_MAX && custo() > orc * 1.08) aperto++;
  // Ainda não coube (jogo de muitos gols): os gols já são as chances — sai a chance de nota mais baixa, até `CHANCES_MIN_COM_GOLS`,
  //    sem deixar um time sem lance.
  //    O lance do comando é chance também: com ele, as comuns podem sair até sobrar só ele; e, se ainda não couber, sai
  //    o lance de comando de nota mais baixa — mas um fica (o selo do comando é o que o manager veio ver).
  const minimo = () => (doComando.size ? 1 : CHANCES_MIN_COM_GOLS);
  while (chances() > minimo() && custo() > orc * 1.08) {
    const podeSair = (e: MatchPlanEvent) => [...ja, ...escolhidos].filter((x) => x.actor_side === e.actor_side).length > 1;
    const pior = (xs: MatchPlanEvent[]) => xs.filter(podeSair)
      .map((e) => ({ e, nota: notaDoLance(e, placar.get(e) ?? [0, 0], opts.ctx) }))
      .sort((a, b) => a.nota - b.nota)[0]?.e;
    const tira = pior(escolhidos.filter(ehChance).filter((e) => !doComando.has(e)))
      ?? (doComando.size > 1 ? pior(escolhidos.filter((e) => doComando.has(e) && ehChance(e))) : undefined);
    if (!tira) break;
    escolhidos.splice(escolhidos.indexOf(tira), 1);
    doComando.delete(tira);
  }
  // 4) Sobrou orçamento (partida magra): o jogo com perigo aparece no lugar da ponte — a construção que viraria chance.
  let atual = custo();
  if (atual < orc * 0.95) {
    const r0 = montar();
    const pontes = [...r0.minutos].filter(([m, t]) => t.tipo === 'ponte' && m > desde).map(([m]) => m);
    // LEGACY BETA · FASE 3 (09/12): o minuto com cruzamento disputado na área (a zaga cortou, a cabeçada) vem antes
    // — é a disputa que o fundador sentia falta ("não tem cruzamento, não tem cabeçada").
    const interesse = (m: number) => (perigoNoMinuto(m, evs, jogadas) ? 10 : 0) + (temCruzamento(m, jogadas) ? CRUZAMENTO_NA_TELA : 0) + (temConstrucao(m, jogadas) ? CONSTRUCAO_NA_TELA : 0) + pesoDoPlacar(m, evs) + fatorDoMinuto(jogadas.find((j) => j.m === m));
    pontes.sort((a, b) => interesse(b) - interesse(a) || a - b);
    for (const m of pontes) {
      if (atual >= orc * 0.97) break;
      const constr = temConstrucao(m, jogadas);
      visiveis.add(m);
      if (constr) construidos.add(m);
      const novo = custo();
      if (novo > orc * 1.03) { visiveis.delete(m); construidos.delete(m); continue; }
      atual = novo;
    }
  }
  return montar();
}

/** Ciclo 2 (09/12): peso da jogada construída (5+ passes até o chute) na escolha do que vira jogo na tela. */
/**
 * CICLO 2 (09/12) — A TENSÃO PELO PLACAR (item 9 da régua do legacy: "todo minuto tem o mesmo peso na tela"). O jogo
 * apertado (diferença ≤ 1) do 70' em diante pesa mais pra virar jogo na tela — mais ainda do 85' —; o jogo decidido
 * (3+ gols de diferença) pesa menos: vira ponte. O perigo vale 10.
 */
export function pesoDoPlacar(m: number, evs: readonly MatchPlanEvent[]): number {
  let h = 0, a = 0;
  for (const e of evs) { if (e.minute >= m) break; if (ehGol(e)) { if (e.actor_side === 'home') h++; else a++; } }
  const dif = Math.abs(h - a);
  if (dif >= 3) return -PESO_DO_PLACAR;
  if (dif <= 1 && m >= 85) return PESO_DO_PLACAR * 1.6;
  if (dif <= 1 && m >= 70) return PESO_DO_PLACAR;
  return 0;
}
const PESO_DO_PLACAR = Number(typeof process !== 'undefined' && process.env?.PESO_PLACAR) || 12; // medido 6 · 12 · 20: apertado 70+ com imagem 66% → 72% (12 = 20)
/** Ciclo 2: folga no orçamento da posse da construção (o campo cortava passes do começo pra caber). */
const FOLGA_DA_CONSTRUCAO = Number(typeof process !== 'undefined' && process.env?.FOLGA_CONSTR) || 1; // medido 1 · 1,4 · 2 em 30 partidas: 1 falha menos
const CONSTRUCAO_NA_TELA = Number(typeof process !== 'undefined' && process.env?.CONSTR_NA_TELA) || 8;
/** O minuto tem uma posse de 5+ passes certos que termina em finalização — a construção inteira que vale mostrar. */
export function temConstrucao(m: number, jogadas: readonly JogadaDoPlano[]): boolean {
  return jogadas.some((j) => j.m === m && (j.fim === 'defesa' || j.fim === 'fora' || j.fim === 'gol')
    && j.acoes.filter((a) => (a.t === 'passe' || a.t === 'lancamento' || a.t === 'cruzamento') && a.ok !== 0).length >= 5);
}
/** Peso do cruzamento na escolha do que vira jogo na tela (o perigo vale 10). */
const CRUZAMENTO_NA_TELA = Number(typeof process !== 'undefined' && process.env?.CRUZ_NA_TELA) || 6;
/** O minuto tem um cruzamento (na posse comum) — o roteiro da área (jogadaReal.cruzarNaArea). */
export function temCruzamento(m: number, jogadas: readonly JogadaDoPlano[]): boolean {
  return jogadas.some((j) => j.m === m && j.acoes.some((a) => a.t === 'cruzamento'));
}

/** Minuto com perigo (Completa): um lance nele ou no seguinte, ou a posse chega ao terço final / termina em finalização. */
export function perigoNoMinuto(m: number, evs: readonly MatchPlanEvent[], jogadas: readonly JogadaDoPlano[]): boolean {
  if (evs.some((e) => (e.minute === m || e.minute === m + 1) && (e.cadeia?.acoes.length || obrigatorio(e)))) return true;
  for (const j of jogadas) {
    if (j.m !== m) continue;
    if (j.fim === 'gol' || j.fim === 'defesa' || j.fim === 'fora' || j.fim === 'escanteio') return true;
    // o plano fala no campo da casa atacando pra +x
    if (j.acoes.some((a) => (j.lado === 'h' ? a.x >= 70 : a.x <= 35))) return true;
  }
  return false;
}

/** As posses do pré-roll de um lance: voltando da posse anterior a ele, até somar o pré-roll do modo. */
export function possesDoPreRoll(ev: MatchPlanEvent, jogadas: readonly JogadaDoPlano[], alvoS: number, ateMinuto: number): JogadaDoPlano[] {
  const k = ev.k ?? 0;
  const antes = jogadas
    .filter((j) => ordem(j) < ev.minute * 10 + k && j.m > ateMinuto && j.m <= ev.minute && (j.m <= 45) === (ev.minute <= 45))
    .sort((a, b) => ordem(a) - ordem(b));
  const out: JogadaDoPlano[] = [];
  let s = 0;
  for (let i = antes.length - 1; i >= 0 && out.length < PRE_ROLL_POSSES && s < alvoS; i--) {
    const j = antes[i]!;
    // Um gol fecha o minuto (a saída de bola é outro começo): o pré-roll não volta pra antes dele.
    if (j.fim === 'gol') break;
    out.unshift(j);
    s += orcamentoDaPosse(j);
  }
  return out;
}

function montarMinutos(
  minutos: Map<number, TrechoDoMinuto>, evs: readonly MatchPlanEvent[], jogadas: readonly JogadaDoPlano[],
  encenados: ReadonlySet<string>, modo: Exclude<ModoDeAssistir, 'completa'>,
  o: { desde: number; beats: readonly number[]; visiveis?: ReadonlySet<number>; aperto?: number },
): void {
  const aperto = o.aperto ?? 0;
  const mostrados = evs.filter((e) => e.minute > o.desde && encenados.has(chaveDoMomento(e)));
  const visivel = new Set<number>([1, 46, 90, ...(o.visiveis ?? [])]);
  // Estendido: os momentos do manager (a leitura do analista) ficam à vista.
  if (modo === 'estendido') for (const b of o.beats) visivel.add(b);
  let fimAnterior = o.desde;
  for (const e of mostrados) {
    // Outro lance do mesmo minuto já mostrado: o minuto já é dele.
    if (e.minute <= fimAnterior && (minutos.get(e.minute)?.tipo === 'lance' || minutos.get(e.minute)?.tipo === 'preRoll')) { fimAnterior = Math.max(fimAnterior, e.minute); continue; }
    const posses = e.cadeia?.acoes.length ? possesDoPreRoll(e, jogadas, PRE_ROLL_S[modo] * (aperto >= 2 ? 0.6 : 1), fimAnterior) : [];
    const porMinuto = new Map<number, JogadaDoPlano[]>();
    for (const j of posses) porMinuto.set(j.m, [...(porMinuto.get(j.m) ?? []), j]);
    for (const [m, l] of porMinuto) minutos.set(m, { tipo: 'preRoll', posses: l, orcamentos: l.map(orcamentoDaPosse) });
    // O minuto do lance: sem posse dele antes do lance, o relógio só pisca.
    if (!porMinuto.has(e.minute)) minutos.set(e.minute, { tipo: 'lance' });
    // O pós-roll: o minuto seguinte toca no ritmo de sempre (o rebote, o tiro de meta, a saída depois do gol).
    if (aperto < 1 && e.minute < 90 && e.minute !== 45) visivel.add(e.minute + 1);
    // (o pré-roll do lance seguinte pode usar o minuto do pós-roll: lances a 2 minutos ficavam sem pré-roll)
    fimAnterior = e.minute;
  }
  // O resto: ponte (3+ minutos seguidos sem nada), senão jogo. Cada metade à parte (o intervalo corta).
  for (const [de, ate] of [[1, 45], [46, 90]] as const) {
    let m = de;
    while (m <= ate) {
      if (minutos.has(m) || visivel.has(m) || m <= o.desde) { if (!minutos.has(m)) minutos.set(m, { tipo: 'jogo' }); m++; continue; }
      let fim = m;
      while (fim + 1 <= ate && !minutos.has(fim + 1) && !visivel.has(fim + 1)) fim++;
      const tipo: TipoDoTrecho = fim - m + 1 >= (aperto >= 3 ? 2 : PONTE_MIN_MINUTOS) ? 'ponte' : 'jogo';
      for (let x = m; x <= fim; x++) minutos.set(x, { tipo });
      m = fim + 1;
    }
  }
}

/** As entradas: a imagem que volta da ponte (com onde a bola está e a posse que começa ali). */
function marcarEntradas(minutos: Map<number, TrechoDoMinuto>, jogadas: readonly JogadaDoPlano[], desde: number): void {
  // A imagem depois de uma ponte entra pela vinheta (e o campo corta pra posse: nunca um corte seco). O 46' não: a
  // volta do intervalo já é a saída de bola.
  const emOrdem = [...jogadas].sort((a, b) => ordem(a) - ordem(b));
  for (let m = Math.max(2, desde + 1); m <= 90; m++) {
    const t = minutos.get(m)!;
    if (m === 46 || t.tipo === 'ponte' || minutos.get(m - 1)?.tipo !== 'ponte') continue;
    const posse = t.posses?.[0] ?? emOrdem.find((j) => j.m === m);
    const antes = posse ? emOrdem.filter((j) => ordem(j) < ordem(posse)).pop() : undefined;
    const ult = antes?.acoes[antes.acoes.length - 1] ?? antes?.portador;
    minutos.set(m, { ...t, entrada: true, ...(posse ? { posseDaEntrada: posse } : {}), ...(ult ? { inicio: { x: ult.x, z: ult.z } } : {}) });
  }
}

/** Quanto dura o minuto de ponte na tela (ms de jogo, 1×), sabendo quantos minutos a ponte tem. */
export function msDaPonte(nMinutos: number): number {
  return Math.max(PONTE_MS_POR_MINUTO, Math.round(PONTE_MIN_MS / Math.max(1, nMinutos)));
}

/** Quantos minutos tem o bloco de ponte em que `m` está (o bloco inteiro decide o ms de cada minuto). */
export function blocoDaPonte(r: Roteiro, m: number): number {
  if (r.minutos.get(m)?.tipo !== 'ponte') return 0;
  let de = m, ate = m;
  while (r.minutos.get(de - 1)?.tipo === 'ponte') de--;
  while (r.minutos.get(ate + 1)?.tipo === 'ponte') ate++;
  return ate - de + 1;
}

/** Duração de tela do minuto de pré-roll (ms): a soma dos orçamentos das posses dele. */
export const msDoPreRoll = (t: TrechoDoMinuto): number => Math.round((t.orcamentos ?? []).reduce((s, x) => s + x, 0) * 1000);

/** Quanto o minuto dura na tela (ms de jogo, 1×) pelo roteiro: o relógio do aparelho usa isto. */
export function msDoTrecho(r: Roteiro, m: number, primeira: JogadaDoPlano | undefined, minutoMs: number): number {
  const t = r.minutos.get(m);
  if (!t || t.tipo === 'jogo') return msDoMinuto(primeira, minutoMs);
  if (t.tipo === 'ponte') return msDaPonte(blocoDaPonte(r, m));
  if (t.tipo === 'preRoll') return msDoPreRoll(t);
  return MINUTO_COM_LANCE_MS;
}

/**
 * O TEMPO DE TELA da partida com este roteiro (ms, a 1×, com o manager de referência). Uma conta só: o diretor escolhe
 * quantas chances cabem com ela, e a régua (`estudo:diretor`) mede com ela — pelas mesmas regras do aparelho.
 */
export function custoDeTela(
  evs: readonly MatchPlanEvent[], jogadas: readonly JogadaDoPlano[], r: Roteiro,
  o: { momento?: readonly number[]; manager?: typeof MANAGER_TIPICO } = {},
): number {
  const f = o.manager ?? MANAGER_TIPICO;
  const primeira = new Map<number, JogadaDoPlano>();
  for (const j of jogadas) if (!primeira.has(j.m)) primeira.set(j.m, j);
  const completa = r.modo === 'completa';
  const minutoMs = completa ? MINUTO_COMPLETA_MS : MINUTO_MS;
  let t = ENTRADA_MS + f.intervalo;
  for (let m = 1; m <= 90; m++) {
    const tr = r.minutos.get(m);
    if (tr?.entrada) t += VINHETA_MS;
    const ms = msDoTrecho(r, m, primeira.get(m), minutoMs);
    t += completa && !tr?.perigo ? ms / TIME_LAPSE : ms;
  }
  t += (acrescimoDaEtapa(evs, 1) + acrescimoDaEtapa(evs, 2, 2)) * minutoMs / (completa ? TIME_LAPSE : 1);
  let prev: MatchPlanEvent['kind'] | undefined;
  for (const e of evs) {
    if (!r.encenados.has(chaveDoMomento(e))) continue;
    if (r.modo !== 'completa' && e.cadeia?.acoes.length) t += ESPERA_MEDIA_DO_PREROLL_MS;
    const gol = ehGol(e);
    const lead = classifyTransition({ event: e, momentumHome: o.momento?.[Math.max(0, e.minute - 1)] ?? 50, prevKind: prev });
    prev = e.kind;
    if (lead) t += !gol && lead.reactions.length === 3 ? f.reacao : LEADIN_MS;
    if (gol && e.decisivo) t += f.decisao + (e.decisivo.opcoes[escolhaAutomatica(e.decisivo)] ? msParaMostrar(e.cadeia) + golDepoisMs(r.modo) : MINUTO_MS);
    else if (gol) t += msParaMostrar(e.cadeia) + golDepoisMs(r.modo);
    else if (e.kind === 'penalty_home') t += f.decisao + Math.max(HOLD_MS.big, msParaMostrar(e.cadeia)) + (e.penalti?.por_batedor?.[e.penalti.batedor ?? ''] ? golDepoisMs(r.modo) : 900);
    else if (e.kind === 'penalty_away') t += Math.max(HOLD_MS.big, msParaMostrar(e.cadeia)) + (e.penalti?.gol ? golDepoisMs(r.modo) : 900);
    else if (e.kind === 'red_home' || e.kind === 'injury_home') t += f.troca;
    else t += Math.max(HOLD_MS[e.weight_tier], msParaMostrar(e.cadeia));
  }
  return t;
}
/** O minuto-base da Completa (ms). */
export const MINUTO_COMPLETA_MS = 2600;

