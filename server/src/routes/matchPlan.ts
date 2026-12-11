/**
 * Match Plan — pré-computa uma Partida Rápida via Python.
 *
 * Pipeline:
 *   Frontend → POST /api/match/quick-plan {seed, home, away, intensity}
 *   Backend spawn python3 smartfield/match_simulator.py com input JSON via stdin
 *   Python simula 90' em ~5-50ms, devolve MatchPlan JSON via stdout
 *   Backend valida shape + devolve pro frontend
 *
 * Cache: por hash(seed + home + away + intensity). Plan idêntico = mesmo resultado.
 * O TS renderiza o plan em ~25s com timing variável por weightTier (FIX F).
 */

import { Hono } from 'hono';
import { rateLimit } from '../lib/rateLimit.js';
import { donoDaSessao } from '../lib/sessao.js';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { estadoNoMinuto, resumirPlano, type ResumoDoPlano } from '../lib/smartProfile/custodia.js';
import { lerEscolhas, type Escolhas } from '../lib/partida/placar.js';
import { entradaDoMotor, somarPreferencias, type PlanoGuardado } from '../lib/arena.js';
import { planoSalvoDaCustodia, type RegraDoPlano } from '../lib/planoSalvo.js';
import {
  aplicarTracos, conferenciaVazia, conferirEscalacao, conferirFadiga, forcaDaEscalacao, impressaoDaEscalacao,
  type Conferencia, type FichaDoMotor,
} from '../lib/smartProfile/plano.js';
import { sincronizarFichas } from '../lib/smartProfile/sincronizar.js';
import { classesDaPartida } from '../lib/smartProfile/classesDaPartida.js';
import { idiomaDoPedido } from '../lib/idioma.js';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

interface QuickPlanPlayerInput {
  id: string;
  name?: string;
  pos?: string;
  role?: 'attack' | 'mid' | 'def' | 'gk';
  finalizacao?: number;
  passe?: number;
  marcacao?: number;
  velocidade?: number;
  fisico?: number;
  confianca?: number;
  // Os quatro que o jogo já mandava e esta interface não declarava — a
  // conferência da Fase 3 olha todos, então ficam explícitos.
  drible?: number;
  tatico?: number;
  mentalidade?: number;
  fair_play?: number;
  fatigue?: number;
  /** Partida Viva: especialistas — só a cadeia de lances lê (não mexem no placar). */
  cabeceio?: number;
  bola_parada?: number;
  penalti?: number;
  pe?: 'left' | 'right' | 'both';
  /** Etapa 7: a posição do LUGAR em que ele joga na escalação (o motor cobra o fora de posição — posicao.py). */
  pos_slot?: string;
}

interface QuickPlanTeamInput {
  strength: number;
  intensity?: 'defensive' | 'balanced' | 'offensive';
  lineup: QuickPlanPlayerInput[];
  /** UMA VERDADE SÓ: o banco da casa (até 12) — o motor decide o pênalti também pra quem entra. Conferido como a escalação. */
  banco?: QuickPlanPlayerInput[];
  /** DNA da fundação do clube (7 eixos 0–1). Ausente = neutro. Ver `limparDna`. */
  dna?: Record<string, number>;
}

const EIXOS_DNA = ['posse', 'pressao', 'vertical', 'criatividade', 'solidez', 'disciplina', 'intensidade'] as const;

/**
 * O DNA vem do cliente: só passa eixo conhecido, número finito, preso em 0–1
 * e com 3 casas. Qualquer outra coisa some — um pedido adulterado não injeta
 * multiplicador no motor. Sem eixo válido nenhum, o time joga neutro.
 */
export function limparDna(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, number> = {};
  for (const k of EIXOS_DNA) {
    const v = Number((raw as Record<string, unknown>)[k]);
    if (Number.isFinite(v)) out[k] = Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * DNA de um clube, lido do `lineup_snapshot` que ele sincroniza com a Liga
 * Global — a mesma fonte do tick da liga. O time é achado pelas identidades
 * da RLS (uid OU e-mail em minúsculas: a liga registra pelo e-mail). Cache
 * curto: o DNA só muda quando o manager refaz a fundação.
 */
const dnaCache = new Map<string, { ts: number; dna: Record<string, number> | undefined }>();
const DNA_CACHE_MS = 60_000;

async function dnaDoUsuario(userId: string): Promise<Record<string, number> | undefined> {
  const hit = dnaCache.get(userId);
  if (hit && Date.now() - hit.ts < DNA_CACHE_MS) return hit.dna;
  const sb = getSupabaseAdmin();
  if (!sb) return undefined;
  try {
    const { data: u } = await sb.auth.admin.getUserById(userId);
    const ids = [userId, u?.user?.email?.toLowerCase()].filter((v): v is string => !!v);
    const { data } = await sb
      .from('global_league_teams')
      .select('lineup_snapshot')
      .in('manager_id', ids)
      .limit(1)
      .maybeSingle();
    const dna = limparDna((data as { lineup_snapshot?: { dna?: unknown } } | null)?.lineup_snapshot?.dna);
    dnaCache.set(userId, { ts: Date.now(), dna });
    return dna;
  } catch {
    return undefined;
  }
}

/** Dono do clube adversário pelo short (mesmo caminho do opponent-roster). */
async function donoDoClube(clubShort: string | undefined): Promise<string | null> {
  const short = clubShort?.trim();
  const sb = getSupabaseAdmin();
  if (!short || !sb) return null;
  const { data } = await sb.from('profiles').select('id').ilike('club_short', short).limit(1);
  return (data?.[0] as { id?: string } | undefined)?.id ?? null;
}

interface QuickPlanDecisionInput {
  beat_id?: string;
  choice_id?: string;
  channel: string;
  target_side?: 'home' | 'away';
  weight: number;
}

interface QuickPlanFirstHalfInput {
  home_score: number;
  away_score: number;
  /** Fase 3: quem foi expulso e quem tem amarelo (derivados da custódia quando há cadeia). */
  expulsos?: string[];
  amarelados?: string[];
  /** Etapa 7: o momento pós-gol que entra no replan (placar.ts, `ContaDaPartida.choque`). */
  choque?: number;
  momentum_end?: number;
  cards_home?: number;
  cards_away?: number;
  sent_off_home?: number;
  sent_off_away?: number;
}

interface QuickPlanRequestBody {
  seed: string;
  home_short: string;
  away_short: string;
  home_team: QuickPlanTeamInput;
  away_team: QuickPlanTeamInput;
  /** Fase A (Quick 2.0): 'second_half' = replan dos minutos 46-90.
   *  LEGACY (Fase 4b): 'from_minute' = replan a partir de `from_minute` depois de
   *  um grito/ordem do manager, com o `estado` daquele minuto. */
  mode?: 'full' | 'second_half' | 'from_minute';
  first_half?: QuickPlanFirstHalfInput;
  from_minute?: number;
  estado?: QuickPlanFirstHalfInput;
  /** Comandos do manager (grito, ordem, estilo, lenda) — validados no Python (`comandos_ao_vivo.py`). */
  comandos?: unknown[];
  /** UMA VERDADE SÓ: as escolhas feitas até aqui — o servidor deriva o estado do replan delas, não do celular. */
  escolhas?: unknown;
  /** Fase 3: a causa do replan (o comando ou a decisão) — o motor devolve a PROVA (com × sem, mesmos dados). */
  prova_de_causa?: { tipo: 'comando' | 'decisao'; jogador?: string; alvo?: string; ordem?: string; grito?: string; estilo?: string };
  decisions?: QuickPlanDecisionInput[];
  /** FABLE — DERBY/CLÁSSICO: Python amplia agressividade dos 2 lados (~×1.12). */
  is_derby?: boolean;
  /** Idioma da narração (o servidor preenche pelo header — o cliente não manda). */
  lang?: 'pt' | 'en';
  /**
   * JOGO DA FUNDAÇÃO: o rival é o FANTASMA de um time histórico (sem dono no
   * banco), então o DNA dele vem do cliente — limpo por `limparDna`. Não abre
   * brecha nova: o lado de fora (elenco e força) já vinha do cliente; a
   * estreia não paga prêmio nem conta pra liga.
   */
  fantasma?: boolean;
}

const simpleCache = new Map<string, { ts: number; plan: unknown }>();
const CACHE_TTL_MS = 60_000;
const PYTHON_CMD = process.env.PYTHON_BIN ?? 'python3';

/** Resolve o caminho do script Python relativo ao repo.
 *  Ordem de busca:
 *    1. server/smartfield/ (Railway prod, Root Directory = server/)
 *    2. ../smartfield/ (dev local com cwd = server/)
 *    3. smartfield/ (dev local com cwd = repo root)
 *    4. /app/smartfield/ (fallback container)
 */
export function resolveScriptPath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'smartfield/match_simulator.py'),
    path.resolve(process.cwd(), '../smartfield/match_simulator.py'),
    path.resolve('/app/smartfield/match_simulator.py'),
    path.resolve('/app/server/smartfield/match_simulator.py'),
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return candidates[0]!; // fallback
}

export function runPython(scriptPath: string, inputJson: string, timeoutMs = 5000): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(PYTHON_CMD, [scriptPath], {
      cwd: path.dirname(scriptPath),
      timeout: timeoutMs,
    });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`python exited ${code}: ${stderr.slice(0, 400)}`));
    });
    proc.stdin.write(inputJson);
    proc.stdin.end();
  });
}

/**
 * CONFERÊNCIA (SMART-PROFILE, Fase 3): com manager logado, os atributos de cada
 * titular são conferidos contra a ficha em `player_profiles` antes de o corpo
 * chegar ao Python. Partida honesta sai idêntica; o que passa do envelope legal
 * dos tilts desce ao teto. ALTERA `body.home_team.lineup` no lugar — tem de
 * rodar antes da chave do cache, senão um pedido adulterado deixaria o plano
 * dele no cache para o próximo.
 *
 * Só o lado `home` é conferido: ver `conferirEscalacao` (ids de Genesis repetem
 * entre managers, e a ficha do adversário tem outro dono).
 *
 * Sem login, sem a tabela ou com erro de banco, segue como antes — a guarda
 * nunca derruba a geração do plano.
 */
async function conferirContraAsFichas(dono: string | null, body: QuickPlanRequestBody): Promise<Conferencia> {
  const conferencia = conferenciaVazia();
  if (!dono) return conferencia;
  try {
    const sb = getSupabaseAdmin();
    if (!sb) return conferencia;
    if (!body.home_team.lineup.some((p) => typeof p.id === 'string' && p.id)) return conferencia;
    // SINCRONIZA ANTES DE CONFERIR. A ficha só se atualizava quando o cliente
    // abria GET /api/player-profiles; entre uma leitura e outra o elenco evolui
    // (treino, partida) e a ficha fica atrás. Conferir contra ficha velha corta
    // jogador HONESTO e marca a partida como suspeita — foi o que aconteceu com
    // `fair_play` 40 no elenco contra 39 na ficha. O sync lê `manager_squad`,
    // concilia e registra cada mudança no histórico, então o número conferido é
    // o de agora. Enquanto a evolução é do cliente (até a Fase 2C) é isto que o
    // servidor pode garantir: não que o atributo seja dele, mas que seja o MESMO
    // em todo canal — e que mudar deixe rastro.
    const { fichas: atualizadas } = await sincronizarFichas(sb, dono);
    if (!atualizadas.length) return conferencia;
    const fichas = new Map<string, FichaDoMotor>(
      atualizadas.map((f) => [f.player_id, { atributos: f.atributos, ovr: f.ovr, tracos: f.tracos, cerebro: f.cerebro }]),
    );
    body.home_team.lineup = conferirEscalacao(body.home_team.lineup, fichas, conferencia).escalacao;
    // UMA VERDADE SÓ: o banco também é conferido — a finalização de quem está
    // no banco decide o pênalti se ele entrar (e inflar reserva seria o atalho).
    if (Array.isArray(body.home_team.banco) && body.home_team.banco.length) {
      body.home_team.banco = conferirEscalacao(body.home_team.banco.slice(0, 12), fichas, conferencia).escalacao;
    }

    // FASE 3B — FORÇA DO TIME. `strength` escala a probabilidade de gol no
    // Python: mandar 95 é cheat mais barato que inflar atributo. O servidor
    // refaz a média de OVR pelas fichas.
    //
    // No replano do 2º tempo o cliente FIXA de propósito a força do 1º tempo
    // (`baseStrengthRef` em MatchQuickEngaged) — recalcular pela escalação nova,
    // com as substituições do intervalo, mudaria o jogo de quem joga limpo. Por
    // isso o 2º tempo herda a força do plano do 1º, pela seed.
    const daFicha = forcaDaEscalacao(body.home_team.lineup, fichas);
    if (daFicha !== null) {
      const enviada = Number(body.home_team.strength);
      let valor = daFicha;
      let fonte: 'ficha' | 'plano-do-1o-tempo' = 'ficha';
      if (body.mode === 'second_half') {
        const doPrimeiroTempo = await forcaDoPrimeiroTempo(sb, dono, String(body.seed));
        if (doPrimeiroTempo !== null) { valor = doPrimeiroTempo; fonte = 'plano-do-1o-tempo'; }
      }
      body.home_team.strength = valor;
      conferencia.forca = { daFicha, enviada: Number.isFinite(enviada) ? enviada : 0, fonte };
    }

    // FASE 4 (RPG) — o efeito dos traços entra aqui, DEPOIS da conferência: o
    // celular não sabe do traço e não poderia reivindicá-lo, então o envelope
    // não precisa acomodá-lo. Antes da impressão do cache, porque o traço muda
    // os números que vão ao motor.
    // FASE 5 (MANAGER-IDEAS) — o contexto que aciona o cérebro. `minhaForca`
    // vem da ficha (firme); a do adversário e o clássico vêm do pedido, e não
    // são brecha: inflar o adversário deixa a partida MAIS difícil no motor.
    const contexto = {
      minhaForca: conferencia.forca?.daFicha ?? null,
      forcaAdversario: Number(body.away_team?.strength) || 0,
      derby: body.is_derby === true,
      intensidade: body.home_team.intensity ?? 'balanced',
      segundoTempo: body.mode === 'second_half',
    } as const;
    const comTracos = aplicarTracos(body.home_team.lineup, fichas, contexto);
    body.home_team.lineup = comTracos.escalacao;
    if (Array.isArray(body.home_team.banco) && body.home_team.banco.length) {
      body.home_team.banco = aplicarTracos(body.home_team.banco, fichas, contexto).escalacao;
    }
    if (comTracos.aplicados.jogadores > 0) {
      conferencia.tracos = comTracos.aplicados;
      const acionadas = Object.values(comTracos.aplicados.ideias ?? {}).flat();
      console.info(`[rpg] ajustes em ${comTracos.aplicados.jogadores} titular(es), ${comTracos.aplicados.pontos} ponto(s)`
        + (acionadas.length ? ` · ideias acionadas: ${[...new Set(acionadas)].join(', ')}` : '')
        + (comTracos.aplicados.dormindo ? ` · ${comTracos.aplicados.dormindo} dormindo` : ''));
    }

    // FADIGA — medida, nunca trocada. Ver `Conferencia.fadiga`.
    conferencia.fadiga = conferirFadiga(body.home_team.lineup, await fadigaConhecida(sb, dono));

    if (conferencia.corrigidos > 0) {
      console.warn(`[plano] ${conferencia.corrigidos} titular(es) fora da ficha: ${conferencia.motivos.slice(0, 3).join('; ')}`);
    }
    if (conferencia.forca && Math.abs(conferencia.forca.enviada - conferencia.forca.daFicha) > 1) {
      console.warn(`[plano] força enviada ${conferencia.forca.enviada} vs ficha ${conferencia.forca.daFicha} (usei ${body.home_team.strength}, fonte ${conferencia.forca.fonte})`);
    }
  } catch (e) {
    console.error('[plano] conferência falhou', e instanceof Error ? e.message : e);
  }
  return conferencia;
}

/**
 * Força do time que o servidor usou no plano do 1º TEMPO desta seed. O replano
 * do 2º tempo herda esse número — é o que o cliente faz, e recalcular com as
 * substituições do intervalo mudaria a partida de quem joga limpo.
 */
async function forcaDoPrimeiroTempo(
  sb: ReturnType<typeof getSupabaseAdmin>, dono: string, seed: string,
): Promise<number | null> {
  if (!sb) return null;
  const { data, error } = await sb.from('quick_plans_emitidos')
    .select('resumo').eq('owner_id', dono).eq('seed', seed.slice(0, 200)).eq('modo', 'full')
    .order('criado_em', { ascending: false }).limit(1).maybeSingle();
  if (error || !data) return null;
  const forca = (data.resumo as { conferencia?: { forca?: { daFicha?: unknown } } } | null)?.conferencia?.forca?.daFicha;
  return typeof forca === 'number' && Number.isFinite(forca) ? forca : null;
}

/**
 * Fadiga que o servidor conhece de cada jogador: `manager_game_state.player_health`
 * manda, com o `fatigue` do elenco como reserva — a mesma ordem de
 * `getEffectiveFatigue` (src/systems/fatigue.ts), que é o SSOT do jogo.
 *
 * Serve só para MEDIR: as duas fontes são escritas pelo snapshot do cliente e
 * podem estar atrás do jogo sem ninguém ter trapaceado.
 */
async function fadigaConhecida(
  sb: ReturnType<typeof getSupabaseAdmin>, dono: string,
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!sb) return out;
  try {
    const [elenco, estado] = await Promise.all([
      sb.from('manager_squad').select('players').eq('user_id', dono).maybeSingle(),
      sb.from('manager_game_state').select('player_health').eq('user_id', dono).maybeSingle(),
    ]);
    for (const p of (elenco.data?.players ?? []) as Record<string, unknown>[]) {
      if (p && typeof p.id === 'string' && typeof p.fatigue === 'number') out.set(p.id, p.fatigue);
    }
    const saude = (estado.data?.player_health ?? {}) as Record<string, { fatigue?: unknown }>;
    for (const [id, h] of Object.entries(saude)) {
      if (h && typeof h.fatigue === 'number') out.set(id, h.fatigue);
    }
  } catch { /* medir é opcional: nunca derruba o plano */ }
  return out;
}

/** Teto de replans de comando por partida (o inteiro e o do intervalo não contam). */
const MAX_REPLANS_DE_COMANDO = 32;

/**
 * UMA VERDADE SÓ — o ESTADO de um replan vem da custódia, não do celular.
 *
 * Até 10/10 o celular mandava `estado` (placar, momento, cartões) e o motor
 * partia dali — qualquer número. Agora o servidor lê a cadeia de planos que
 * ELE emitiu para esta seed, costura-os (cada um vale do seu minuto inicial)
 * e recalcula o estado no minuto do replan com as escolhas que o celular
 * declara (`escolhas`): placar, cartões, expulsos e o momento do plano.
 *
 * Também impõe a ORDEM: um replan de comando começa sempre depois do início
 * do anterior (nunca reescreve um trecho já emitido), há um só replan de
 * intervalo e um teto por partida. Sem cadeia (visitante, banco fora do ar,
 * plano emitido antes da Fase 0) vale o estado do celular, registrado como tal.
 */
async function estadoDaCustodia(
  dono: string | null, body: QuickPlanRequestBody,
): Promise<{ fonte: 'custodia' | 'celular'; escolhas: Escolhas; recusa?: string }> {
  const escolhas = lerEscolhas(body.escolhas);
  if (!dono || (body.mode !== 'second_half' && body.mode !== 'from_minute')) return { fonte: 'celular', escolhas };
  try {
    const sb = getSupabaseAdmin();
    if (!sb) return { fonte: 'celular', escolhas };
    const { data, error } = await sb.from('quick_plans_emitidos')
      .select('modo, resumo').eq('owner_id', dono).eq('seed', String(body.seed).slice(0, 200)).is('usado_em', null)
      .order('criado_em', { ascending: true }).limit(64);
    if (error || !data?.length) return { fonte: 'celular', escolhas };
    const planos = data.map((d) => d.resumo as ResumoDoPlano).filter((r) => r && Array.isArray(r.lances));
    if (!planos.some((p) => p.modo === 'full')) return { fonte: 'celular', escolhas };

    const deComando = planos.filter((p) => p.modo === 'from_minute');
    const ultimoInicio = Math.max(0, ...planos.filter((p) => p.modo !== 'full').map((p) => p.minutoInicial));
    if (body.mode === 'second_half') {
      if (planos.some((p) => p.modo === 'second_half')) return { fonte: 'custodia', escolhas, recusa: 'o 2º tempo desta partida já foi planejado' };
    } else {
      const inicio = Number(body.from_minute);
      if (deComando.length >= MAX_REPLANS_DE_COMANDO) return { fonte: 'custodia', escolhas, recusa: 'teto de replans de comando nesta partida' };
      if (!(inicio > ultimoInicio)) return { fonte: 'custodia', escolhas, recusa: `replan fora de ordem: começa no ${inicio}' e o anterior já começou no ${ultimoInicio}'` };
    }

    const estado = estadoNoMinuto(planos, escolhas, body.mode, Number(body.from_minute) || 46);
    const enviado = body.mode === 'second_half' ? body.first_half : body.estado;
    if (enviado && (enviado.home_score !== estado.home_score || enviado.away_score !== estado.away_score)) {
      console.warn(`[custodia] estado do replan difere do celular: celular ${enviado.home_score}×${enviado.away_score}, custódia ${estado.home_score}×${estado.away_score} (seed ${String(body.seed).slice(0, 40)})`);
    }
    if (body.mode === 'second_half') body.first_half = estado; else body.estado = estado;
    return { fonte: 'custodia', escolhas };
  } catch (e) {
    console.error('[custodia] derivar estado falhou', e instanceof Error ? e.message : e);
    return { fonte: 'celular', escolhas };
  }
}

/**
 * CUSTÓDIA (SMART-PROFILE, Fase 2B): com manager logado, o plano emitido fica
 * registrado em `quick_plans_emitidos` e o id volta ao celular, que o cita no
 * relato do fim da partida. A conferência da Fase 3 viaja no resumo: o relato
 * que citar um plano corrigido sai `suspeita`. Sem login (visitante) ou sem a
 * tabela, a partida segue igual — só não há custódia. Nunca derruba o plano.
 */
async function guardarCustodia(
  dono: string | null, body: QuickPlanRequestBody, plan: unknown, conferencia: Conferencia,
  estado: { fonte: 'custodia' | 'celular'; escolhas: Escolhas },
): Promise<string | null> {
  try {
    const sb = getSupabaseAdmin();
    if (!dono || !sb) return null;
    const resumo = {
      ...resumirPlano(plan, body.home_team.lineup.map((p) => p.id), {
        banco: (body.home_team.banco ?? []).map((p) => p.id),
        ...(body.mode === 'second_half' || body.mode === 'from_minute' ? { escolhasDeclaradas: estado.escolhas, estadoFonte: estado.fonte } : {}),
      }),
      conferencia,
      // Fase 4 — o filme como arena: o pedido que foi ao motor (quem assumir o lance parte dele).
      entrada: entradaDoMotor(body as unknown as Record<string, unknown>),
    };
    const { data, error } = await sb.from('quick_plans_emitidos')
      .insert({ owner_id: dono, seed: String(body.seed).slice(0, 200), modo: resumo.modo, resumo })
      .select('id').single();
    if (error) return null;
    return (data as { id: string }).id;
  } catch {
    return null;
  }
}

/**
 * LENDA COMO AGENTE (Fase 4): as escolhas que o ATLETA de cada lenda em campo fez
 * quando assumiu lances dela na arena (`arena_tentativas.escolhas_da_lenda`).
 * Vai ao motor como `agentes`: no momento decisivo da lenda sem resposta do
 * técnico, ela decide como o atleta decidiria. Sem a tabela (migration da
 * Fase 4 pendente) ou sem lenda: nada muda.
 */
const agentesCache = new Map<string, { ts: number; agentes: Record<string, Record<string, number>> }>();
async function agentesDasLendas(body: QuickPlanRequestBody): Promise<Record<string, Record<string, number>> | undefined> {
  const ids = [...body.home_team.lineup, ...(body.home_team.banco ?? [])].map((p) => p.id).filter((id) => typeof id === 'string' && id.startsWith('legacy-'));
  if (!ids.length) return undefined;
  const chave = [...ids].sort().join(',');
  const hit = agentesCache.get(chave);
  if (hit && Date.now() - hit.ts < 5 * 60_000) return Object.keys(hit.agentes).length ? hit.agentes : undefined;
  try {
    const sb = getSupabaseAdmin();
    if (!sb) return undefined;
    const { data, error } = await sb.from('arena_tentativas').select('escolhas_da_lenda').overlaps('lendas', ids).limit(500);
    if (error) return undefined;
    const agentes = somarPreferencias((data ?? []).map((d) => d.escolhas_da_lenda as Record<string, Record<string, number>>), ids);
    agentesCache.set(chave, { ts: Date.now(), agentes });
    return Object.keys(agentes).length ? agentes : undefined;
  } catch {
    return undefined;
  }
}

/** DNA do rival: do banco (dono do clube) ou, no Jogo da Fundação, o do fantasma (cliente, limpo). */
async function resolverDnaDoRival(body: QuickPlanRequestBody, dono: string | null): Promise<string | null> {
  if (body.fantasma === true) {
    body.away_team.dna = limparDna(body.away_team.dna);
    return null;
  }
  const donoRival = await donoDoClube(body.away_short);
  body.away_team.dna = donoRival && donoRival !== dono ? await dnaDoUsuario(donoRival) : undefined;
  return donoRival && donoRival !== dono ? donoRival : null;
}

/**
 * O ADVERSÁRIO AUSENTE JOGA PELO PLANO SALVO (Fase 4): as decisões que o dono
 * do time de fora tomou na última partida LEGACY dele (custódia), presas à
 * situação do placar. Vai ao motor como `plano_fora`. Sem partida com comando
 * guardada: nada (o time dele joga pelo DNA, como antes).
 */
const planoSalvoCache = new Map<string, { ts: number; regras: RegraDoPlano[] }>();
async function planoSalvoDoRival(donoRival: string | null): Promise<RegraDoPlano[] | undefined> {
  if (!donoRival) return undefined;
  const hit = planoSalvoCache.get(donoRival);
  if (hit && Date.now() - hit.ts < 10 * 60_000) return hit.regras.length ? hit.regras : undefined;
  try {
    const sb = getSupabaseAdmin();
    if (!sb) return undefined;
    const { data, error } = await sb.from('quick_plans_emitidos')
      .select('seed, modo, resumo, criado_em').eq('owner_id', donoRival).order('criado_em', { ascending: false }).limit(60);
    if (error) return undefined;
    // A última partida em que ele DEU comando (replan de comando = from_minute com o pedido guardado).
    const linhas = data ?? [];
    const seed = linhas.find((l) => l.modo === 'from_minute' && (l.resumo as PlanoGuardado | null)?.entrada)?.seed as string | undefined;
    const planos = seed ? linhas.filter((l) => l.seed === seed).reverse().map((l) => l.resumo as PlanoGuardado) : [];
    const regras = planoSalvoDaCustodia(planos);
    planoSalvoCache.set(donoRival, { ts: Date.now(), regras });
    return regras.length ? regras : undefined;
  } catch {
    return undefined;
  }
}

/**
 * O ADVERSÁRIO DA LEGACY LEAGUE É O DO SERVIDOR (revisão de 11/12). Quem
 * sorteia o adversário é /api/legacy-league/partida, mas o time de fora que
 * chega aqui é montado pelo celular — dava pra jogar a liga contra um time
 * inventado e fraco. Numa partida da liga (seed `…-LL<id da partida>`):
 *   · a partida tem de ser deste manager;
 *   · os titulares de fora têm de ser do elenco do adversário sorteado;
 *   · os atributos são conferidos contra as fichas DELE (como os da casa);
 *   · a força não desce abaixo da das fichas (subir só deixa o jogo mais difícil).
 * Fora da liga: não mexe em nada. Devolve a recusa, se houver.
 */
const SEED_DA_LIGA = /-LL([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
async function conferirAdversarioDaLiga(dono: string | null, body: QuickPlanRequestBody): Promise<string | null> {
  const m = SEED_DA_LIGA.exec(String(body.seed ?? ''));
  if (!m) return null;
  if (!dono) return 'partida da liga sem sessão';
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  const { data: partida } = await sb.from('legacy_league_partidas').select('dono, adversario').eq('id', m[1]!).maybeSingle();
  if (!partida || partida.dono !== dono) return 'esta partida da liga não é sua';
  const rival = String(partida.adversario);
  const { data: elenco } = await sb.from('manager_squad').select('players').eq('user_id', rival).maybeSingle();
  const doElenco = new Set(
    (Array.isArray(elenco?.players) ? (elenco!.players as Array<{ id?: unknown }>) : [])
      .map((p) => (typeof p?.id === 'string' ? p.id : '')).filter(Boolean),
  );
  const fora = Array.isArray(body.away_team?.lineup) ? body.away_team.lineup : [];
  // A mesma carta nos dois times ganha `@fora` no id do visitante (src/match/quickEngaged/buildQuickPlanInputs.ts).
  const origem = (id: unknown) => (typeof id === 'string' ? id.replace(/@fora\d*$/, '') : '');
  if (fora.length === 0 || fora.some((p) => !doElenco.has(origem(p.id)))) {
    return 'o time de fora não é o do adversário da liga';
  }
  try {
    const { fichas: doRival } = await sincronizarFichas(sb, rival);
    if (doRival.length) {
      const porJogador = new Map<string, FichaDoMotor>(
        doRival.map((f) => [f.player_id, { atributos: f.atributos, ovr: f.ovr, tracos: f.tracos, cerebro: f.cerebro }]),
      );
      // Chaveada pelo id COMO VEIO (com o `@fora`), que é o que a conferência procura.
      const fichas = new Map<string, FichaDoMotor>();
      for (const p of fora) {
        const f = porJogador.get(origem(p.id));
        if (f && typeof p.id === 'string') fichas.set(p.id, f);
      }
      body.away_team.lineup = conferirEscalacao(body.away_team.lineup, fichas).escalacao;
      const daFicha = forcaDaEscalacao(body.away_team.lineup, fichas);
      if (daFicha !== null) body.away_team.strength = Math.max(daFicha, Number(body.away_team.strength) || 0);
    }
  } catch (e) {
    console.warn('[liga] conferir adversário:', e instanceof Error ? e.message : e);
  }
  return null;
}

export const matchPlanRoutes = new Hono();

/**
 * RELATÓRIO DE IDENTIDADE (Fundação, Fase 3). Um jogo não prova identidade
 * (o efeito do DNA some no ruído de uma partida), então o motor roda o MESMO
 * confronto em N seeds com e sem o DNA da casa e devolve as médias — a
 * diferença é o DNA. Mesmas regras do quick-plan: DNA da casa do banco,
 * escalação conferida contra as fichas. ~1,2 s pra 150 pares.
 */
const ANALISE_PARES = 150;
const analiseCache = new Map<string, { ts: number; analise: unknown }>();
matchPlanRoutes.post('/api/match/identidade', rateLimit(6), async (c) => {
  const body = await c.req.json<QuickPlanRequestBody>().catch(() => null);
  if (!body?.seed || !body.home_team || !body.away_team) {
    return c.json({ ok: false, error: 'campos obrigatórios: seed, home_team, away_team' }, 400);
  }
  const dono = await donoDaSessao(c.req.header('Authorization'));
  body.home_team.dna = (dono ? await dnaDoUsuario(dono) : undefined) ?? limparDna(body.home_team.dna);
  if (!body.home_team.dna) return c.json({ ok: false, error: 'clube sem identidade: nada a comparar' }, 400);
  await resolverDnaDoRival(body, dono);
  await conferirContraAsFichas(dono, body);
  delete body.mode;
  delete body.first_half;
  delete body.decisions;

  const chave = JSON.stringify({
    s: body.seed,
    dna: EIXOS_DNA.map((k) => body.home_team.dna?.[k] ?? '').join(','),
    dnaA: body.away_team.dna ? EIXOS_DNA.map((k) => body.away_team.dna?.[k] ?? '').join(',') : '',
    hs: body.home_team.strength,
    as: body.away_team.strength,
    af: impressaoDaEscalacao([body.home_team.lineup, body.away_team.lineup]),
  });
  const hit = analiseCache.get(chave);
  if (hit && Date.now() - hit.ts < 10 * 60_000) return c.json({ ok: true, analise: hit.analise, cached: true });

  const scriptPath = resolveScriptPath();
  if (!existsSync(scriptPath)) return c.json({ ok: false, error: `script Python não encontrado: ${scriptPath}` }, 500);
  try {
    const stdout = await runPython(scriptPath, JSON.stringify({ ...body, analise_identidade: ANALISE_PARES }), 20_000);
    const { analise } = JSON.parse(stdout) as { analise: unknown };
    analiseCache.set(chave, { ts: Date.now(), analise });
    return c.json({ ok: true, analise, cached: false });
  } catch (e) {
    return c.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }
});

matchPlanRoutes.post('/api/match/quick-plan', rateLimit(20), async (c) => {
  const body = await c.req.json<QuickPlanRequestBody>().catch(() => null);
  if (!body?.seed || !body.home_team || !body.away_team) {
    return c.json({ ok: false, error: 'campos obrigatórios: seed, home_team, away_team' }, 400);
  }
  if (body.mode === 'second_half' && !body.first_half) {
    return c.json({ ok: false, error: "mode 'second_half' exige first_half" }, 400);
  }
  if (body.mode === 'from_minute' && (!body.estado || !Number.isFinite(Number(body.from_minute)))) {
    return c.json({ ok: false, error: "mode 'from_minute' exige from_minute e estado" }, 400);
  }

  // Narração no idioma do jogador (header X-Olefoot-Idioma). Só o TEXTO muda:
  // a partida em inglês é a mesma do português (test_cadeia_lances confere).
  body.lang = idiomaDoPedido(c);

  // FASE 3 — o motor para de receber atributo de fora. O dono sai do token uma
  // vez e serve à conferência e à custódia.
  const dono = await donoDaSessao(c.req.header('Authorization'));

  // DNA dos DOIS lados vem do banco (lineup_snapshot da Liga Global), não do
  // cliente. Sem sessão ou sem time inscrito, a casa usa o que o cliente
  // mandou (limpo); o adversário só joga com DNA se o dono dele tiver um.
  // Nunca o próprio DNA dos dois lados (amistoso contra si mesmo).
  // LEGACY BETA · FASE 7 (09/12) — AS CONSULTAS EM PARALELO. Logado, o plano levava 18,5 s no Render grátis: sete
  // idas ao banco uma atrás da outra. São três cadeias independentes (cada uma mexe em campos diferentes do pedido):
  //   DNA → rival → plano salvo dele (home/away.dna, plano_fora) · fichas → lendas (lineup, banco, strength) · custódia.
  const cadeiaDoDna = (async () => {
    const dnaCasaBanco = dono ? await dnaDoUsuario(dono) : undefined;
    body.home_team.dna = dnaCasaBanco ?? limparDna(body.home_team.dna);
    const donoRival = await resolverDnaDoRival(body, dono);
    // Fase 4: o adversário ausente joga pelo plano salvo dele (o que ele decidiu na última partida).
    const planoFora = await planoSalvoDoRival(donoRival);
    (body as QuickPlanRequestBody & { plano_fora?: RegraDoPlano[] }).plano_fora = planoFora;
  })();
  const cadeiaDasFichas = (async () => {
    const conferencia = await conferirContraAsFichas(dono, body);
    // Fase 4 — LENDA COMO AGENTE: as lendas em campo decidem como os atletas delas (sem resposta do técnico).
    // (depois da conferência: ela pode trocar a escalação que as lendas leem)
    const agentes = await agentesDasLendas(body);
    (body as QuickPlanRequestBody & { agentes?: Record<string, Record<string, number>> }).agentes = agentes;
    return conferencia;
  })();
  // UMA VERDADE SÓ: o estado do replan vem da cadeia de planos + escolhas (não do celular).
  const [, conferencia, estado, recusaDaLiga] = await Promise.all([cadeiaDoDna, cadeiaDasFichas, estadoDaCustodia(dono, body), conferirAdversarioDaLiga(dono, body)]);
  if (estado.recusa) return c.json({ ok: false, error: estado.recusa }, 409);
  if (recusaDaLiga) return c.json({ ok: false, error: recusaDaLiga }, 409);
  const { agentes, plano_fora: planoFora } = body as QuickPlanRequestBody & { agentes?: Record<string, Record<string, number>>; plano_fora?: RegraDoPlano[] };

  const cacheKey = JSON.stringify({
    lg: body.lang,
    s: body.seed,
    h: body.home_short,
    a: body.away_short,
    hi: body.home_team.intensity,
    hs: body.home_team.strength,
    as: body.away_team.strength,
    // (Etapa 7: o lugar na escalação entra na chave — o mesmo time noutra ordem é outro plano)
    hl: body.home_team.lineup.map((p) => (p.pos_slot ? `${p.id}@${p.pos_slot}` : p.id)).join(','),
    hb: (body.home_team.banco ?? []).map((p) => p.id).join(','),
    al: body.away_team.lineup.map((p) => p.id).join(','),
    m: body.mode ?? 'full',
    // LEGACY (Fase 4b): replan do meio do jogo — minuto, estado e comandos entram na chave.
    fm: body.mode === 'from_minute' ? Number(body.from_minute) : '',
    est: body.estado ? `${body.estado.home_score}-${body.estado.away_score}-${body.estado.momentum_end ?? 50}-${body.estado.sent_off_home ?? 0}-${body.estado.sent_off_away ?? 0}-${(body.estado.expulsos ?? []).join('.')}-${(body.estado.amarelados ?? []).join('.')}-${body.estado.choque ?? 0}` : '',
    ag: agentes ? JSON.stringify(agentes).slice(0, 2000) : '',
    pf: planoFora ? JSON.stringify(planoFora) : '',
    pc: body.prova_de_causa ? JSON.stringify(body.prova_de_causa).slice(0, 200) : '',
    cmd: Array.isArray(body.comandos) ? JSON.stringify(body.comandos).slice(0, 4000) : '',
    fh: body.first_half
      ? `${body.first_half.home_score}-${body.first_half.away_score}-${body.first_half.momentum_end ?? 50}-${(body.first_half as { choque?: number }).choque ?? 0}`
      : '',
    d: (body.decisions ?? [])
      .map((d) => `${d.channel}:${d.target_side ?? 'home'}:${d.weight}`)
      .join('|'),
    // Derby entra na chave — mesmo seed com/sem clássico são planos distintos.
    dy: body.is_derby === true ? 1 : 0,
    f: body.fantasma === true ? 1 : 0,
    // DNA da fundação: mesmo seed com DNA diferente = plano diferente.
    dna: body.home_team.dna ? EIXOS_DNA.map((k) => body.home_team.dna?.[k] ?? '').join(',') : '',
    dnaA: body.away_team.dna ? EIXOS_DNA.map((k) => body.away_team.dna?.[k] ?? '').join(',') : '',
    // Os NÚMEROS que vão ao motor (já conferidos). Antes a chave olhava só os
    // ids: ativar a lenda não mudava o plano dentro da janela do cache, e um
    // pedido adulterado deixava o plano dele para o próximo. Ver
    // `impressaoDaEscalacao`.
    af: impressaoDaEscalacao([body.home_team.lineup, body.away_team.lineup, body.home_team.banco ?? []]),
  });
  // PARTIDA VIVA: a classe de cada jogador viaja com o plano (o campo desenha) e,
  // desde a Fase 1b do Motor de Posses, vai ao motor (ocupação e preferência de jogada).
  const classes = classesDaPartida([body.home_team.lineup, body.away_team.lineup, body.home_team.banco ?? []]);
  (body as QuickPlanRequestBody & { classes?: Record<string, string> }).classes = classes;
  const cached = simpleCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return c.json({ ok: true, plan: { ...(cached.plan as object), classes }, cached: true, plano_id: await guardarCustodia(dono, body, cached.plan, conferencia, estado) });
  }

  const scriptPath = resolveScriptPath();
  if (!existsSync(scriptPath)) {
    return c.json({ ok: false, error: `script Python não encontrado: ${scriptPath}` }, 500);
  }

  try {
    const stdout = await runPython(scriptPath, JSON.stringify(body));
    const plan = JSON.parse(stdout);
    simpleCache.set(cacheKey, { ts: Date.now(), plan });
    return c.json({ ok: true, plan: { ...plan, classes }, cached: false, plano_id: await guardarCustodia(dono, body, plan, conferencia, estado) });
  } catch (e) {
    return c.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }
});
