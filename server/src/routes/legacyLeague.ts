/**
 * LEGACY LEAGUE — a liga que só se joga na Partida Viva (regras em lib/legacyLeague.ts).
 *
 *   GET  /api/legacy-league            — a escada (0–1.000), divisões, hoje, minha linha, minhas partidas
 *   POST /api/legacy-league/partida    — abre uma partida da liga (o servidor sorteia o
 *                                        adversário: o time de outro manager real)
 *   POST /api/legacy-league/resultado  — fecha a partida: vale com custódia válida + filme
 *   GET  /api/premios-do-manager       — Manager do Mês (por divisão) e Best Manager of the Year
 *   GET  /api/liga-dos-amigos          — você e os amigos na escada aberta + campeões das escadas passadas
 *                                        (lib/premiosDoManager.ts): corrida ao vivo, vencedores e pagamento
 *
 * A tabela `legacy_league_partidas` é só do servidor (RLS fechada).
 */
import { Hono } from 'hono';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { donoDaSessao } from '../lib/sessao.js';
import { amigosDe, tabelaDosAmigos, type FriendshipRow } from '../lib/ligaDosAmigos.js';
import { rateLimit } from '../lib/rateLimit.js';
import {
  campeaoDaEscada, diaBRT, divisaoDe, DIVISOES, ESCADA_INICIAL, idDaEscada, inicioDoDiaBRT, LIMITE_DURO_POR_DIA, linhaDaEscada, META_DA_ESCADA, montarEscada,
  motivoDoPremio, PERDA_POR_DIA_FORA, PONTUAM_POR_DIA, proximosPremios, VALIDADE_DA_PARTIDA_MS, veredito,
  PREMIO_CAMPEAO, type LinhaDaEscada, type PartidaDaEscada, type PremioDaEscada,
} from '../lib/legacyLeague.js';
import {
  anoBRT, doAno, doMes, inicioDoPeriodoBRT, managersDoMes, mesAnterior, mesBRT, motivoDoAno, motivoDoMes, placarDoPeriodo,
  PREMIO_BEST_MANAGER, type LinhaDoPremio, type PartidaPontuada,
} from '../lib/premiosDoManager.js';

export const legacyLeagueRoutes = new Hono();
type Sb = NonNullable<ReturnType<typeof getSupabaseAdmin>>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Nome e sigla do clube de cada manager (a tabela mostra clube, nunca e-mail). */
async function clubes(sb: Sb, ids: string[]): Promise<Map<string, { nome: string; sigla: string }>> {
  const out = new Map<string, { nome: string; sigla: string }>();
  if (!ids.length) return out;
  const { data } = await sb.from('profiles').select('id, club_name, club_short, display_name').in('id', ids);
  for (const p of data ?? []) {
    out.set(p.id as string, { nome: String(p.club_name ?? p.display_name ?? 'Clube'), sigla: String(p.club_short ?? '---') });
  }
  return out;
}

/** Partidas abertas há mais de 3 h viram `expirada` (não contam, não voltam). */
async function expirarVelhas(sb: Sb, dono: string) {
  const limite = new Date(Date.now() - VALIDADE_DA_PARTIDA_MS).toISOString();
  await sb.from('legacy_league_partidas').update({ status: 'expirada', fechado_em: new Date().toISOString(), motivo: 'não jogada a tempo' })
    .eq('dono', dono).eq('status', 'aberta').lt('criado_em', limite);
}

interface Escada { numero: number; id: string }

/** A escada aberta. Sem a tabela (migração não aplicada), é a E1 de sempre. */
async function escadaAberta(sb: Sb): Promise<Escada> {
  const { data, error } = await sb.from('legacy_league_escadas').select('numero, id')
    .is('fechada_em', null).order('numero', { ascending: false }).limit(1).maybeSingle();
  if (error) return { numero: 1, id: ESCADA_INICIAL };
  if (data) return { numero: data.numero as number, id: data.id as string };
  // Nenhuma aberta (fechou e a próxima não entrou): abre a seguinte.
  const { data: ultima } = await sb.from('legacy_league_escadas').select('numero').order('numero', { ascending: false }).limit(1).maybeSingle();
  const numero = ((ultima?.numero as number | undefined) ?? 0) + 1;
  await sb.from('legacy_league_escadas').insert({ numero, id: idDaEscada(numero) });
  return { numero, id: idDaEscada(numero) };
}

async function partidasValidas(sb: Sb, escada: string, dono?: string) {
  let q = sb.from('legacy_league_partidas').select('dono, gols_pro, gols_contra, pontos, criado_em').eq('temporada', escada).eq('status', 'valida');
  if (dono) q = q.eq('dono', dono);
  return q;
}

/**
 * Chegou a 1.000 (fundador, 10/12): o primeiro é o campeão, a escada FECHA e
 * a próxima abre do zero. `.is('fechada_em', null)` faz só um pedido fechar.
 * Devolve a escada nova quando fechou; null se a escada segue.
 */
async function fecharSeTemCampeao(sb: Sb, escada: Escada, linhas: readonly LinhaDaEscada[]): Promise<Escada | null> {
  const campeao = campeaoDaEscada(linhas);
  if (!campeao) return null;
  const { data: fechou, error } = await sb.from('legacy_league_escadas')
    .update({ fechada_em: new Date().toISOString(), campeao: campeao.dono, campeao_em: campeao.chegouAMetaEm })
    .eq('numero', escada.numero).is('fechada_em', null).select('numero');
  if (error) return null; // sem a tabela: a escada segue (como antes)
  const proxima = { numero: escada.numero + 1, id: idDaEscada(escada.numero + 1) };
  if (fechou?.length) {
    await sb.from('legacy_league_escadas').insert({ numero: proxima.numero, id: proxima.id });
    console.log(`[legacy-league] ${escada.id} fechou: campeão ${campeao.dono}; ${proxima.id} começou`);
  }
  return proxima;
}

/**
 * Credita em EXP os prêmios da escada que ainda não foram pagos (docs/OLEFOOT-ENGAJADO.md §7).
 * Cada prêmio é uma linha de wallet_credits com reason único por manager
 * (índice wallet_credits_legacy_league_premio_uq): recontar a escada, dois
 * pedidos ao mesmo tempo ou um GET depois do resultado nunca pagam duas vezes.
 * O celular recebe pelo claim_pending_wallet_credits de sempre. Nunca lança.
 */
async function pagarPremios(sb: Sb, dono: string, escada: string, premios: readonly PremioDaEscada[]): Promise<PremioDaEscada[]> {
  if (!premios.length) return [];
  try {
    const { data: pagos, error } = await sb.from('wallet_credits').select('reason').eq('user_id', dono).like('reason', 'legacy_league:%');
    if (error) return [];
    const ja = new Set((pagos ?? []).map((r) => r.reason as string));
    const novos: PremioDaEscada[] = [];
    for (const p of premios) {
      // Os 5 milhões são só do campeão da escada (o que a fechou): pagarCampeao.
      if (p.tipo === 'campeao') continue;
      const reason = motivoDoPremio(escada, p);
      if (ja.has(reason) || p.exp <= 0) continue;
      const { error: e } = await sb.from('wallet_credits').insert({ user_id: dono, bro_cents: 0, exp_amount: p.exp, reason });
      if (!e) novos.push(p); // 23505 = outro pedido pagou antes: tudo certo
      else if (e.code !== '23505') console.warn('[legacy-league] prêmio não creditado:', reason, e.message);
    }
    return novos;
  } catch (e) {
    console.warn('[legacy-league] pagarPremios:', e instanceof Error ? e.message : e);
    return [];
  }
}

/**
 * O prêmio de campeão: só pra quem ficou gravado como campeão da escada
 * (legacy_league_escadas.campeao). Chegar a 1.000 depois que a escada fechou
 * não paga. Idempotente pelo mesmo índice único dos outros prêmios.
 */
async function pagarCampeao(sb: Sb, dono: string, escada: string): Promise<PremioDaEscada | null> {
  const premio: PremioDaEscada = { chave: 'campeao', tipo: 'campeao', exp: PREMIO_CAMPEAO, rotulo: 'Campeão da escada · 1.000', quando: new Date().toISOString() };
  const { error } = await sb.from('wallet_credits').insert({ user_id: dono, bro_cents: 0, exp_amount: premio.exp, reason: motivoDoPremio(escada, premio) });
  if (!error) return premio;
  if (error.code !== '23505') console.warn('[legacy-league] prêmio de campeão não creditado:', escada, error.message);
  return null;
}

const premioPublico = (p: PremioDaEscada) => ({ chave: p.chave, tipo: p.tipo, exp: p.exp, rotulo: p.rotulo, quando: p.quando });

legacyLeagueRoutes.get('/api/legacy-league', rateLimit(30), async (c) => {
  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ ok: false }, 503);
  const eu = await donoDaSessao(c.req.header('Authorization'));
  if (!eu) return c.json({ ok: false, erro: 'sessão inválida' }, 401);
  await expirarVelhas(sb, eu);
  const agoraMs = Date.now();
  const inicioDeHoje = new Date(inicioDoDiaBRT(diaBRT(agoraMs))).toISOString();

  // A ESCADA (docs/OLEFOOT-ENGAJADO.md): recontada das partidas válidas a cada leitura.
  let escadaAtual = await escadaAberta(sb);
  const [{ data: validasDaEscada, error }, { data: minhas }, { count: jogadasHoje }] = await Promise.all([
    partidasValidas(sb, escadaAtual.id),
    sb.from('legacy_league_partidas').select('id, adversario, status, motivo, gols_pro, gols_contra, pontos, criado_em')
      .eq('dono', eu).order('criado_em', { ascending: false }).limit(12),
    sb.from('legacy_league_partidas').select('id', { count: 'exact', head: true })
      .eq('dono', eu).neq('status', 'expirada').gte('criado_em', inicioDeHoje),
  ]);
  if (error) return c.json({ ok: false, erro: 'liga indisponível' }, 503); // tabela ainda não existe

  let validas = (validasDaEscada ?? []) as PartidaDaEscada[];
  let escada = montarEscada(validas, agoraMs);
  // Alguém chegou a 1.000 e a escada ainda não tinha fechado: fecha e lê a nova.
  const nova = await fecharSeTemCampeao(sb, escadaAtual, escada);
  if (nova) {
    // Prêmios da escada que fechou (o campeão recebe os 5 milhões mesmo lendo depois da virada).
    const linhaVelha = escada.find((l) => l.dono === eu);
    if (linhaVelha) await pagarPremios(sb, eu, escadaAtual.id, linhaVelha.premios);
    escadaAtual = nova;
    validas = ((await partidasValidas(sb, nova.id)).data ?? []) as PartidaDaEscada[];
    escada = montarEscada(validas, agoraMs);
  }
  const minhaLinha: LinhaDaEscada = escada.find((l) => l.dono === eu) ?? linhaDaEscada(eu, [], agoraMs);
  const posicao = escada.findIndex((l) => l.dono === eu);

  // Os campeões das escadas que já fecharam (o último na página; os meus viram troféu da Lenda).
  const { data: fechadas } = await sb.from('legacy_league_escadas').select('numero, id, campeao, campeao_em')
    .not('campeao', 'is', null).order('numero', { ascending: false }).limit(50);
  const ultimoCampeao = fechadas?.[0] ?? null;
  const meusTitulos = (fechadas ?? []).filter((f) => f.campeao === eu).map((f) => ({ escada: f.id as string, numero: f.numero as number, quando: f.campeao_em as string | null }));
  // Campeão gravado e ainda sem os 5 milhões (o pedido que fechou a escada caiu)? Paga agora.
  await Promise.all(meusTitulos.map((t) => pagarCampeao(sb, eu, t.escada)));

  const ids = [...new Set([...escada.slice(0, 50).map((l) => l.dono), ...(minhas ?? []).map((p) => p.adversario as string), ...(ultimoCampeao ? [ultimoCampeao.campeao as string] : []), eu])];
  const [nomes, novos] = await Promise.all([clubes(sb, ids), pagarPremios(sb, eu, escadaAtual.id, minhaLinha.premios)]);
  const div = divisaoDe(minhaLinha.pontos);
  const publica = (l: LinhaDaEscada, i: number) => ({
    posicao: i + 1, voce: l.dono === eu, clube: nomes.get(l.dono) ?? null,
    pontos: l.pontos, divisao: l.divisao, nivel: l.nivel, diasAtivos: l.diasAtivos, sequencia: l.sequencia,
    jogos: l.jogos, v: l.v, e: l.e, d: l.d, gp: l.gp, gc: l.gc, saldo: l.saldo,
  });

  return c.json({
    ok: true,
    escada: escadaAtual.id,
    numero: escadaAtual.numero,
    regras: { pontuamPorDia: PONTUAM_POR_DIA, limiteDuroPorDia: LIMITE_DURO_POR_DIA, meta: META_DA_ESCADA, perdaPorDiaFora: PERDA_POR_DIA_FORA, divisoes: DIVISOES },
    hoje: {
      jogadas: jogadasHoje ?? 0,
      validas: minhaLinha.hoje.validas,
      restamQuePontuam: minhaLinha.hoje.restamQuePontuam,
      restantesHoje: Math.max(0, LIMITE_DURO_POR_DIA - (jogadasHoje ?? 0)),
      ativo: minhaLinha.hoje.validas > 0,
      perdeSeNaoJogar: minhaLinha.perdeSeNaoJogarHoje,
    },
    // Na tabela, o id do manager não sai: só posição, clube e números (e "você").
    tabela: escada.slice(0, 50).map(publica),
    minha: {
      ...publica(minhaLinha, posicao >= 0 ? posicao : escada.length),
      ranqueado: posicao >= 0,
      diasFora: minhaLinha.diasFora,
      perdidosPorAusencia: minhaLinha.perdidosPorAusencia,
      proximaDivisao: div.proxima ? { nome: div.proxima.nome, faltam: div.proxima.min - minhaLinha.pontos } : null,
    },
    // Prêmios em EXP (§7): o que já ganhou, o que entrou agora e o que vem a seguir.
    premios: {
      total: minhaLinha.premios.reduce((t, p) => t + p.exp, 0),
      ganhos: [...minhaLinha.premios].reverse().slice(0, 30).map(premioPublico),
      novos: novos.map(premioPublico),
      proximos: proximosPremios(minhaLinha),
    },
    // O campeão da última escada que fechou (quem chegou primeiro a 1.000).
    campeao: ultimoCampeao
      ? { escada: ultimoCampeao.id, numero: ultimoCampeao.numero, clube: nomes.get(ultimoCampeao.campeao as string) ?? null, quando: ultimoCampeao.campeao_em, voce: ultimoCampeao.campeao === eu }
      : null,
    // Troféus da Lenda: as escadas que EU ganhei.
    titulos: meusTitulos,
    partidas: (minhas ?? []).map((p) => ({
      id: p.id, status: p.status, motivo: p.motivo, golsPro: p.gols_pro, golsContra: p.gols_contra, pontos: p.pontos,
      quando: p.criado_em, adversario: nomes.get(p.adversario as string) ?? null,
    })),
  });
});

/** Paga um prêmio do manager uma vez (índice único `legacy_league:%`). true = pagou agora. */
async function pagarPremioDoManager(sb: Sb, dono: string, reason: string, exp: number): Promise<boolean> {
  const { error } = await sb.from('wallet_credits').insert({ user_id: dono, bro_cents: 0, exp_amount: exp, reason });
  if (!error) return true;
  if (error.code !== '23505') console.warn('[premios-do-manager] não creditado:', reason, error.message);
  return false;
}

legacyLeagueRoutes.get('/api/premios-do-manager', rateLimit(20), async (c) => {
  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ ok: false }, 503);
  const eu = await donoDaSessao(c.req.header('Authorization'));
  if (!eu) return c.json({ ok: false, erro: 'sessão inválida' }, 401);
  const agoraMs = Date.now();
  const mes = mesBRT(agoraMs);
  const ano = anoBRT(agoraMs);
  const mesPassado = mesAnterior(mes);
  const anoPassado = String(Number(ano) - 1);
  const desde = new Date(inicioDoPeriodoBRT(mes.endsWith('-01') ? anoPassado : ano)).toISOString();

  const escadaAtual = await escadaAberta(sb);
  const [{ data: partidas, error }, { data: daEscada }, { data: fechadas }] = await Promise.all([
    sb.from('legacy_league_partidas').select('dono, pontos, criado_em').eq('status', 'valida').gte('criado_em', desde).limit(50000),
    partidasValidas(sb, escadaAtual.id),
    sb.from('legacy_league_escadas').select('campeao, campeao_em').not('campeao', 'is', null).gte('campeao_em', desde),
  ]);
  if (error) return c.json({ ok: false, erro: 'prêmios indisponíveis' }, 503);
  const lista = (partidas ?? []) as PartidaPontuada[];
  const titulos = (fechadas ?? []).map((f) => ({ dono: f.campeao as string, quando: f.campeao_em as string | null }));
  const escada = montarEscada((daEscada ?? []) as PartidaDaEscada[], agoraMs);
  const pontosNaEscada = new Map(escada.map((l) => [l.dono, l.pontos]));
  const naEscada = (dono: string) => pontosNaEscada.get(dono) ?? 0;

  const placarMes = placarDoPeriodo(lista, titulos, doMes(mes));
  const placarMesPassado = placarDoPeriodo(lista, titulos, doMes(mesPassado));
  const placarAno = placarDoPeriodo(lista, titulos, doAno(ano));
  const placarAnoPassado = mes.endsWith('-01') ? placarDoPeriodo(lista, titulos, doAno(anoPassado)) : [];
  const doMesAtual = managersDoMes(placarMes, naEscada);
  const doMesPassado = managersDoMes(placarMesPassado, naEscada);
  const melhorDoAnoPassado = placarAnoPassado[0] ?? null;

  // Pagamento: só períodos que já acabaram, só pra quem venceu (uma vez).
  const pagos: { motivo: string; exp: number; rotulo: string }[] = [];
  for (const m of doMesPassado) {
    if (m.vencedor.dono !== eu) continue;
    if (await pagarPremioDoManager(sb, eu, motivoDoMes(mesPassado), m.premio)) pagos.push({ motivo: motivoDoMes(mesPassado), exp: m.premio, rotulo: `Manager do Mês · ${m.nome} · ${mesPassado}` });
  }
  if (melhorDoAnoPassado?.dono === eu && melhorDoAnoPassado.total > 0) {
    if (await pagarPremioDoManager(sb, eu, motivoDoAno(anoPassado), PREMIO_BEST_MANAGER)) pagos.push({ motivo: motivoDoAno(anoPassado), exp: PREMIO_BEST_MANAGER, rotulo: `Best Manager of the Year ${anoPassado}` });
  }
  // Os prêmios que eu já ganhei (pra sala de troféus), lidos do próprio extrato.
  const { data: meus } = await sb.from('wallet_credits').select('reason, exp_amount, created_at').eq('user_id', eu)
    .or('reason.like.legacy_league:manager_do_mes:%,reason.like.legacy_league:best_manager:%');

  const ids = [...new Set([...placarAno.slice(0, 10), ...placarMes.slice(0, 10), ...doMesAtual.map((m) => m.vencedor), ...doMesPassado.map((m) => m.vencedor), ...(melhorDoAnoPassado ? [melhorDoAnoPassado] : [])].map((l) => l.dono).concat(eu))];
  const nomes = await clubes(sb, ids);
  const pub = (l: LinhaDoPremio, i?: number) => ({ posicao: i != null ? i + 1 : undefined, clube: nomes.get(l.dono) ?? null, pontos: l.pontos, lendas: l.lendas, total: l.total, voce: l.dono === eu });
  const minhaNo = (placar: LinhaDoPremio[]) => { const i = placar.findIndex((l) => l.dono === eu); return i >= 0 ? pub(placar[i]!, i) : null; };
  const divisoes = (lista2: ReturnType<typeof managersDoMes>) => lista2.map((m) => ({ divisao: m.divisao, nome: m.nome, premio: m.premio, vencedor: pub(m.vencedor) }));

  return c.json({
    ok: true,
    regra: { bonusPorLenda: 300, pontosPorDiaNoMaximo: 30, premioBestManager: PREMIO_BEST_MANAGER },
    ano: { periodo: ano, corrida: placarAno.slice(0, 10).map((l, i) => pub(l, i)), minha: minhaNo(placarAno) },
    anoPassado: placarAnoPassado.length ? { periodo: anoPassado, vencedor: melhorDoAnoPassado ? pub(melhorDoAnoPassado, 0) : null } : null,
    mes: { periodo: mes, porDivisao: divisoes(doMesAtual), minha: minhaNo(placarMes) },
    mesPassado: { periodo: mesPassado, porDivisao: divisoes(doMesPassado) },
    pagosAgora: pagos,
    meusPremios: (meus ?? []).map((r) => ({ motivo: r.reason as string, exp: r.exp_amount as number, quando: r.created_at as string })),
  });
});

legacyLeagueRoutes.post('/api/legacy-league/partida', rateLimit(10), async (c) => {
  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ ok: false }, 503);
  const eu = await donoDaSessao(c.req.header('Authorization'));
  if (!eu) return c.json({ ok: false, erro: 'sessão inválida' }, 401);
  await expirarVelhas(sb, eu);
  const temporada = (await escadaAberta(sb)).id;

  // Partida aberta e ainda válida: devolve a mesma (sair e voltar não queima jogo).
  const { data: aberta } = await sb.from('legacy_league_partidas').select('id, adversario')
    .eq('dono', eu).eq('status', 'aberta').order('criado_em', { ascending: false }).limit(1).maybeSingle();
  let partida = aberta as { id: string; adversario: string } | null;

  if (!partida) {
    // Dia de Brasília. Da 11ª em diante a partida não soma (a escada conta só 10);
    // a trava dura (30) só segura abuso.
    const hoje = new Date(inicioDoDiaBRT(diaBRT(Date.now()))).toISOString();
    const { count } = await sb.from('legacy_league_partidas').select('id', { count: 'exact', head: true })
      .eq('dono', eu).neq('status', 'expirada').gte('criado_em', hoje);
    if ((count ?? 0) >= LIMITE_DURO_POR_DIA) return c.json({ ok: false, erro: 'limite do dia', limite: LIMITE_DURO_POR_DIA }, 429);

    // Sorteio do adversário: elenco completo, outro manager, de preferência inédito na temporada.
    const [{ data: elencos }, { data: enfrentados }] = await Promise.all([
      sb.from('manager_squad').select('user_id, players').neq('user_id', eu).limit(400),
      sb.from('legacy_league_partidas').select('adversario').eq('dono', eu).eq('temporada', temporada),
    ]);
    const completos = (elencos ?? []).filter((e) => Array.isArray(e.players) && (e.players as unknown[]).length >= 11).map((e) => e.user_id as string);
    const ja = new Set((enfrentados ?? []).map((p) => p.adversario as string));
    const ineditos = completos.filter((id) => !ja.has(id));
    const pool = ineditos.length ? ineditos : completos;
    if (!pool.length) return c.json({ ok: false, erro: 'sem adversário disponível' }, 503);
    const adversario = pool[Math.floor(Math.random() * pool.length)]!;
    const { data: nova, error } = await sb.from('legacy_league_partidas')
      .insert({ temporada, dono: eu, adversario }).select('id, adversario').single();
    if (error || !nova) return c.json({ ok: false, erro: 'liga indisponível' }, 503);
    partida = nova as { id: string; adversario: string };
  }

  // O time do adversário, no MESMO formato da busca de amistoso (o celular reaproveita a conversão).
  const [{ data: elenco }, { data: perfil }] = await Promise.all([
    sb.from('manager_squad').select('user_id, players, lineup, formation_scheme').eq('user_id', partida.adversario).maybeSingle(),
    sb.from('profiles').select('display_name, club_name, club_short, onboarding_data').eq('id', partida.adversario).maybeSingle(),
  ]);
  if (!elenco) return c.json({ ok: false, erro: 'o adversário ficou sem elenco' }, 409);
  return c.json({
    ok: true,
    partida: partida.id,
    adversario: {
      user_id: elenco.user_id, players: elenco.players, lineup: elenco.lineup, formation_scheme: elenco.formation_scheme,
      display_name: perfil?.display_name ?? null, club_name: perfil?.club_name ?? null, club_short: perfil?.club_short ?? null,
      onboarding_data: perfil?.onboarding_data ?? null, player_count: Array.isArray(elenco.players) ? (elenco.players as unknown[]).length : 0,
    },
  });
});

legacyLeagueRoutes.post('/api/legacy-league/resultado', rateLimit(30), async (c) => {
  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ ok: false }, 503);
  const eu = await donoDaSessao(c.req.header('Authorization'));
  if (!eu) return c.json({ ok: false, erro: 'sessão inválida' }, 401);
  const corpo = (await c.req.json().catch(() => null)) as { partida?: unknown; seed?: unknown } | null;
  const id = typeof corpo?.partida === 'string' ? corpo.partida : '';
  const seed = typeof corpo?.seed === 'string' ? corpo.seed.slice(0, 200) : '';
  if (!UUID.test(id) || !seed) return c.json({ ok: false, erro: 'partida inválida' }, 400);

  const { data: partida } = await sb.from('legacy_league_partidas').select('id, temporada, adversario, status, pontos, gols_pro, gols_contra, motivo')
    .eq('id', id).eq('dono', eu).maybeSingle();
  if (!partida) return c.json({ ok: false, erro: 'partida não encontrada' }, 404);
  if (partida.status !== 'aberta') {
    return c.json({ ok: true, status: partida.status, pontos: partida.pontos, golsPro: partida.gols_pro, golsContra: partida.gols_contra, motivo: partida.motivo });
  }

  const [{ data: sombra }, { data: filme }] = await Promise.all([
    sb.from('evolucao_sombra').select('custodia, resultado, placar').eq('owner_id', eu).eq('seed', seed).maybeSingle(),
    sb.from('partidas_filme').select('resumo').eq('dono', eu).eq('seed', seed).maybeSingle(),
  ]);
  const v = veredito({
    seed, partidaId: id, adversario: partida.adversario as string,
    sombra: sombra ? { custodia: String(sombra.custodia), resultado: String(sombra.resultado) } : null,
    filme: filme?.resumo ? (filme.resumo as { placarCasa: number; placarFora: number }) : null,
  });
  if (v.status === 'aguardando') return c.json({ ok: true, status: 'aguardando', falta: v.falta }, 202);

  const fechado = new Date().toISOString();
  const linha = v.status === 'valida'
    ? { status: 'valida', seed, gols_pro: v.gols_pro, gols_contra: v.gols_contra, pontos: v.pontos, fechado_em: fechado, motivo: null }
    : { status: 'invalida', seed, pontos: 0, fechado_em: fechado, motivo: v.motivo };
  // `.eq('status','aberta')`: dois pedidos ao mesmo tempo não fecham duas vezes.
  const { error } = await sb.from('legacy_league_partidas').update(linha).eq('id', id).eq('status', 'aberta');
  if (error) return c.json({ ok: false, erro: 'não fechou' }, 500);

  // Partida válida: paga os prêmios que ela destravou (dia ativo, dia cheio, sequência, subida).
  let novos: PremioDaEscada[] = [];
  let campeao = false;
  if (linha.status === 'valida') {
    // A escada da PARTIDA (aberta antes de uma virada, ela fecha na escada dela).
    const daPartida = String(partida.temporada);
    const minhaLinha = linhaDaEscada(eu, ((await partidasValidas(sb, daPartida, eu)).data ?? []) as PartidaDaEscada[], Date.now());
    novos = await pagarPremios(sb, eu, daPartida, minhaLinha.premios);
    // Esta partida me levou a 1.000? Fecha a escada (se ainda está aberta) e abre a próxima.
    if (minhaLinha.chegouAMetaEm) {
      const aberta = await escadaAberta(sb);
      if (aberta.id === daPartida) {
        const todas = montarEscada(((await partidasValidas(sb, daPartida)).data ?? []) as PartidaDaEscada[], Date.now());
        const nova = await fecharSeTemCampeao(sb, aberta, todas);
        // Campeão é quem ficou gravado ao fechar a escada (só ele recebe os 5 milhões).
        const { data: fechada } = await sb.from('legacy_league_escadas').select('campeao').eq('id', daPartida).maybeSingle();
        campeao = !!nova && fechada?.campeao === eu;
        if (campeao) {
          const premio = await pagarCampeao(sb, eu, daPartida);
          if (premio) novos = [...novos, premio];
        }
      }
    }
  }
  return c.json({
    ok: true, status: linha.status, pontos: linha.pontos, golsPro: v.status === 'valida' ? v.gols_pro : null, golsContra: v.status === 'valida' ? v.gols_contra : null, motivo: linha.motivo,
    premios: novos.map(premioPublico),
    campeao,
  });
});


/** LIGA DOS AMIGOS (Fase 5): a escada aberta só com você e os seus amigos aceitos. */
legacyLeagueRoutes.get('/api/liga-dos-amigos', rateLimit(20), async (c) => {
  const sb = getSupabaseAdmin();
  if (!sb) return c.json({ ok: false, erro: 'indisponível' }, 503);
  const eu = await donoDaSessao(c.req.header('Authorization'));
  if (!eu || !UUID.test(eu)) return c.json({ ok: false, erro: 'sessão inválida' }, 401);
  const { data: amizades } = await sb.from('manager_friendships').select('requester_id, addressee_id, status')
    .eq('status', 'accepted').or(`requester_id.eq.${eu},addressee_id.eq.${eu}`).limit(200);
  const membros = [eu, ...amigosDe(eu, (amizades ?? []) as FriendshipRow[])];
  const escada = await escadaAberta(sb);
  const { data: partidas } = await sb.from('legacy_league_partidas').select('dono, gols_pro, gols_contra, pontos, criado_em')
    .eq('temporada', escada.id).eq('status', 'valida').in('dono', membros);
  const tabela = tabelaDosAmigos(membros, montarEscada((partidas ?? []) as PartidaDaEscada[], Date.now()));
  const { data: passadas } = await sb.from('legacy_league_escadas').select('numero, campeao, campeao_em')
    .not('campeao', 'is', null).order('numero', { ascending: false }).limit(10);
  const nomes = await clubes(sb, [...membros, ...(passadas ?? []).map((p) => p.campeao as string)]);
  return c.json({
    ok: true,
    escada: escada.numero,
    tabela: tabela.map((l) => ({ ...l, dono: undefined, voce: l.dono === eu, clube: nomes.get(l.dono) ?? null })),
    campeoes: (passadas ?? []).map((p) => ({ escada: p.numero as number, quando: p.campeao_em as string, voce: p.campeao === eu, clube: nomes.get(p.campeao as string) ?? null })),
  });
});
