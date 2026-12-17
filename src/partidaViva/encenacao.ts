/**
 * PARTIDA VIVA — encenação dos lances (Fases 1–3).
 *
 * Funções que o `Coreografo` chama quando a Partida Rápida mostra um lance ou
 * um gol. Elas só ENCENAM: o desfecho visual vem do lance mostrado (já com
 * estilo, lenda, formação e momento decisivo aplicados).
 *
 * - Com `cadeia` (servidor contou a jogada, Fase 2): toque a toque, com corte
 *   inicial, receptor atacando o espaço, drible deixando o marcador pra trás.
 * - Sem cadeia (plano antigo): aproximação por zona + canal (Fase 1).
 * - Direção (Fase 3): câmera lenta proporcional ao xG no chute, gol congela,
 *   faixas de cinema nos lances grandes, linha do passe, assinaturas por classe.
 */
import type { CadeiaDeLance, MatchPlanEvent } from '@/match/quickPlanTypes';
import { bolaParadaDe, cronogramaDaCadeia, tempoDeVoo, VEL_CONDUCAO, VEL_PONTE } from './cronograma';
import { montarBolaParada, soltarBolaParada } from './bolaParada';
import { caudaDoGol } from './compressao';
import { C, L, PE_NA_BOLA, TELEPORTE_ANTIGO, lim, type Corpo } from './fisica';
import type { Coreografo } from './coreografo';
import { PREPARO_DO_PE_S } from './coreografo';
import { forcaDoToque, CHUTE_FORTE_2D } from './forca';
import { L as T } from '@/i18n/L';
import { CORRIDA_ANTES_S, SEM_INTEL_CAMPO, armarCorridas, noTercoFinal } from './corridas';
/** FASE 3 (09/12): a altura da cabeça no salto (m) — onde a bola alçada chega quando o próximo toque é o cabeceio. */
const ALTURA_DA_CABECA_M = 1.95;

/** Teto da jogada de um gol (a comemoração da Partida Rápida some em 5 s). */
const GOL_MAX_S = 4.2;
export type Desfecho = 'gol' | 'defesa' | 'trave' | 'fora';

const desfechoDe = (ev: MatchPlanEvent): Desfecho => {
  const k = ev.kind.replace(/_(home|away)$/, '');
  return k === 'save' ? 'defesa' : k === 'woodwork' ? 'trave' : k === 'goal' ? 'gol' : 'fora';
};
const grande = (ev: MatchPlanEvent) => ev.weight_tier === 'big' || ev.weight_tier === 'epic';
/** LEGACY 5 · F2: a defesa que a narração conta como voo (o resto é a pega). */
const deVoo = (ev: MatchPlanEvent) => /voou|milagre|espalm|voa |voando/i.test(ev.text ?? '');

/** O cartão diz o MOTIVO (10/12): o último homem, a entrada violenta, a falta dura. */
function textoDoCartao(vermelho: boolean, f: MatchPlanEvent['falta']): string {
  if (vermelho) {
    if (f?.perigo) return T('VERMELHO! · ÚLTIMO HOMEM', 'RED CARD! · LAST MAN');
    if (f && f.forca >= 0.92) return T('VERMELHO! · ENTRADA VIOLENTA', 'RED CARD! · VIOLENT TACKLE');
    return T('VERMELHO!', 'RED CARD!');
  }
  if (f?.perigo) return T('AMARELO · MATOU O ATAQUE', 'YELLOW · STOPPED THE ATTACK');
  if (f && f.forca >= 0.75) return T('AMARELO · FALTA DURA', 'YELLOW · HARD FOUL');
  return T('AMARELO', 'YELLOW');
}

export function encenarLance(co: Coreografo, ev: MatchPlanEvent): void {
  // EXPULSÃO (Fase 3): o vermelho aparece em quem foi expulso e ele sai de campo; o time se reorganiza.
  if (ev.kind.startsWith('red_') && !ev.cadeia?.acoes.length) {
    const quem = co.corpos.find((c) => c.f.id === ev.actor_id);
    if (quem) {
      co.fita(T('VERMELHO!', 'RED CARD!'), 0, 0, 2.2, true, quem);
      co.gesto(quem, 'cartao');
      co.mostrarCartao(quem, 'vermelho');
      // Na hora (não pela fila: o lance seguinte limpa a fila e o expulso ficava em campo).
      co.expulsar(quem);
    }
    return;
  }
  if (ev.cadeia?.acoes.length) {
    const base = ev.kind.replace(/_(home|away)$/, '');
    // PÊNALTI MARCADO: a falta na área e os times se posicionando — a cobrança
    // vem depois, no lance do resultado (gol/defesa), com o batedor escolhido.
    const cobranca = base === 'penalty' ? ev.cadeia.acoes.findIndex((a) => a.t === 'cobranca') : -1;
    co.defesaDeVoo = deVoo(ev);
    co.sobraDoLance = SEM_INTEL_CAMPO ? null : ev.sobra ?? null;
    const total = encenarCadeia(co, ev.cadeia, ev.actor_side, desfechoDe(ev), ev.xg ?? 0.1, Infinity, cobranca >= 0 ? cobranca : undefined, ev.actor_id);
    if (grande(ev) || ev.cadeia.finalizacao || base === 'penalty') co.cinemaAte = co.t + total + 1.2;
    // CARTÃO: a falta acontece no campo e o cartão aparece em quem derrubou.
    if (base === 'yellow' || base === 'red') {
      const i = ev.cadeia.acoes.findIndex((a) => a.t === 'falta');
      const t = i >= 0 ? cronogramaDaCadeia(ev.cadeia).tempos[i]! : null;
      const quem = co.corpos.find((c) => c.f.id === ev.actor_id);
      if (t && quem) co.depois(t.ini + t.dur + 0.5, () => {
        co.fita(textoDoCartao(base === 'red', ev.falta), 0, 0, 2, base === 'red', quem);
        co.gesto(quem, 'cartao');
        co.mostrarCartao(quem, base === 'red' ? 'vermelho' : 'amarelo');
        if (base === 'yellow') co.amarelar(quem);
        else co.depois(1.2, () => co.expulsar(quem));
      });
    }
    return;
  }
  // ── Fase 1: aproximação por zona + canal ──────────────────────────────────
  const lado = ev.actor_side;
  co.posse = lado;
  co.limparCena();
  const dir = lado === 'home' ? 1 : -1;
  const ataque = ev.zone === 'att' ? 0.82 : ev.zone === 'mid' ? 0.55 : 0.28;
  const x = lado === 'home' ? ataque * C : (1 - ataque) * C;
  const z = co.zDoCanal(ev, lado);
  const autor = co.corpos.find((c) => c.f.id === ev.actor_id) ?? co.maisPerto(lado, x, z, true);
  if (!autor) return;
  const marcador = co.maisPerto(lado === 'home' ? 'away' : 'home', x, z, true);
  const goleiro = co.achar(lado === 'home' ? 'away' : 'home', 'gol');
  co.envolvidos = new Set([autor, marcador, goleiro].filter((c): c is Corpo => !!c));
  const chegada = { x: lim(x - dir * 7, 3, C - 3), z };
  autor.alvo = chegada;
  if (co.dono !== autor) co.passar(autor, 0.7, Math.abs((co.dono?.x ?? co.bola.x) - chegada.x) > 25 ? 3 : 0.4);
  co.depois(0.8, () => { autor.alvo = { x, z }; if (marcador) marcador.alvo = { x: x + dir * 2, z: z + 2 }; });
  const k = ev.kind.replace(/_(home|away)$/, '');
  if (['shot', 'save', 'chance', 'woodwork', 'goal', 'penalty'].includes(k)) {
    co.depois(1.5, () => { co.defesaDeVoo = deVoo(ev); chutar(co, autor, desfechoDe(ev), ev.xg ?? 0.1); });
    if (grande(ev)) co.cinemaAte = co.t + 2.8;
  }
}

export function encenarGol(co: Coreografo, lado: 'home' | 'away', actorId?: string, cadeiaDoPlano?: CadeiaDeLance, xg = 0.4): void {
  co.cinemaAte = co.t + GOL_MAX_S + 2;
  // (jogada longa: só a cauda cabe no tempo do gol — o resto vira ponte)
  const cadeia = cadeiaDoPlano ? caudaDoGol(cadeiaDoPlano) : undefined;
  if (cadeia?.acoes.length) {
    // O filme do gol: grava a jogada inteira pro replay (Fase 5).
    co.gravando = true;
    co.filme = [];
    co.golGravado = { cadeia, autorId: actorId };
    // Bola parada no gol (escanteio, falta, pênalti): a preparação não entra no teto.
    const prep = cronogramaDaCadeia(cadeia).tempos.reduce((s, t) => s + t.prep, 0);
    const fim = encenarCadeia(co, cadeia, lado, 'gol', xg, GOL_MAX_S + prep + cronogramaDaCadeia(cadeia).ponte, undefined, actorId);
    // As faixas de cinema cobrem a jogada INTEIRA: no gol de bola parada a preparação passava do tempo e o
    // cinema acabava antes do chute (no 3D a câmera voltava pra transmissão na hora da finalização).
    co.cinemaAte = Math.max(co.cinemaAte, co.t + fim + 2);
    // (sem autor, quem finalizou; nunca fica sem festa: é ela que devolve o jogo)
    const deQuem = actorId ?? cadeia.acoes[cadeia.acoes.length - 1]?.de;
    const autor = co.corpos.find((c) => c.f.id === deQuem) ?? co.maisPerto(lado, lado === 'home' ? C : 0, L / 2, true);
    // A festa espera a bola CHEGAR: o cronograma conta o tempo, mas o voo de verdade pode esticar (Etapa 4: a festa começava
    // com o chute de 40 m ainda no ar). Espera até 3 s a mais.
    // Ciclo 2 (09/12): e espera o chute SAIR — no desarme seguido de chute o roubo atrasava, a festa começava com o rival ainda
    // com a bola e o 3D perdia o chute (test:camera-3d). A bola tem de estar no gol (a 2 m da linha) ou voando pra ele.
    const naoChegou = () => co.voo?.chute || (lado === 'home' ? co.bola.x < C - 2 : co.bola.x > 2);
    const festejar = (tentativas: number) => { if (naoChegou() && tentativas > 0) co.depois(0.1, () => festejar(tentativas - 1)); else comemorar(co, autor!, lado); };
    if (autor) co.depois(fim + 0.7, () => festejar(30));
    return;
  }
  co.limparCena();
  co.posse = lado;
  const autor = co.corpos.find((c) => c.f.id === actorId)
    ?? co.maisPerto(lado, lado === 'home' ? C * 0.85 : C * 0.15, L / 2, true);
  if (!autor) return;
  // Sem a jogada contada (plano antigo): a bola é lançada pra entrada da área, o autor chega correndo e bate.
  const gx = lado === 'home' ? C : 0;
  const lugar = { x: lim(gx - (lado === 'home' ? 13 : -13), 2, C - 2), z: L / 2 + (co.rnd() - 0.5) * 10 };
  const voa = co.levarBola(lugar, 34, 1.8);
  co.correr(autor, lugar, voa);
  co.envolvidos = new Set([autor]);
  co.depois(voa + 0.1, () => {
    co.dono = autor;
    chutar(co, autor, 'gol', xg);
    co.festa = autor;
    co.envolvidos = null;
    co.depois(0.7, () => comemorar(co, autor, lado));
  });
}

/**
 * MATCH DIRECTOR 2.0 — QUEM TOCA NO MEIO DO LANCE (28/11). A geometria do plano e o campo 2D não batem: quem o plano
 * manda receber estava a 20–70 m do ponto, e a bola saía de um gramado vazio (o chute fantasma longo). No MEIO da
 * jogada vale a regra da ponte: se o do plano não chega ao ponto a tempo, toca o companheiro que chega. Ficam SEMPRE
 * com o plano: quem finaliza, quem dá o último passe, quem tem skill no lance e o autor do gol. O placar, o MVP e as
 * estatísticas são do plano; isto é só quem o campo mostra tocando a bola.
 * Devolve id do plano → corpo que toca no lugar dele. `extra`: tempo a mais até o lance começar (a preparação).
 */
export function trocasDoLance(co: Coreografo, cad: CadeiaDeLance, lado: 'home' | 'away', tempos: readonly { ini: number; dur: number }[], extra = 0, autorId?: string): Map<string, Corpo> {
  const troca = new Map<string, Corpo>();
  if (globalThis.process?.env?.SEM_TROCA) return troca;
  const raw = (id: string | null | undefined) => (id ? co.corpos.find((c) => c.f.id === id && !co.expulsos.has(c)) ?? null : null);
  const protegidos = new Set<string>();
  if (autorId) protegidos.add(autorId);
  const fin = cad.acoes.findIndex((a) => ['chute', 'cabeceio', 'cobranca', 'cobranca_falta'].includes(a.t));
  if (fin >= 0) {
    const f = cad.acoes[fin]!;
    if (f.de) protegidos.add(f.de);
    for (let i = fin - 1; i >= 0; i--) {
      const a = cad.acoes[i]!;
      if (['passe', 'lancamento', 'cruzamento', 'escanteio'].includes(a.t)) { if (a.de) protegidos.add(a.de); break; }
    }
  }
  for (const a of cad.acoes) if (a.skill && a.de) protegidos.add(a.de);
  const usados = new Set<Corpo>();
  for (const a of cad.acoes) { const d = raw(a.de), p = raw(a.para); if (d) usados.add(d); if (p) usados.add(p); }
  // Onde e quando cada um precisa estar na 1ª vez que age (até a 1ª bola parada: dali quem posiciona é a montagem).
  const pontos: { id: string; x: number; z: number; T: number }[] = [];
  const a0 = cad.acoes[0];
  if (a0?.de && !['desarme', 'desvio', 'falta'].includes(a0.t)) pontos.push({ id: a0.de, x: cad.inicio.x, z: cad.inicio.z, T: tempos[0]?.ini ?? 0 });
  for (let i = 0; i < cad.acoes.length; i++) {
    const ac = cad.acoes[i]!;
    if (i > 0 && bolaParadaDe(cad.acoes, i) !== null) break;
    const t = tempos[i];
    if (t && ac.para && ['passe', 'lancamento', 'cruzamento'].includes(ac.t)) pontos.push({ id: ac.para, x: ac.x, z: ac.z, T: t.ini + t.dur });
  }
  const visto = new Set<string>();
  for (const p of pontos) {
    if (visto.has(p.id)) continue;
    visto.add(p.id);
    const c = raw(p.id);
    if (!c || c.f.lado !== lado || protegidos.has(p.id)) continue;
    const falta = (k: Corpo) => { const r = co.alcance(k, p, p.T + extra); return Math.hypot(r.x - p.x, r.z - p.z); };
    const dele = falta(c);
    if (dele <= 6) continue;
    let melhor: Corpo | null = null, me = Infinity;
    for (const k of co.corpos) {
      if (k.f.lado !== lado || k.f.slot === 'gol' || co.expulsos.has(k) || usados.has(k)) continue;
      const e = falta(k);
      if (e < me) { me = e; melhor = k; }
    }
    if (melhor && me <= 3 && me < dele - 6) { troca.set(p.id, melhor); usados.add(melhor); }
  }
  return troca;
}

/**
 * MATCH DIRECTOR 2.0 — O LANCE QUE VEM (28/11). Cada um que vai receber no lance (e quem o começa) chega PERTO do
 * ponto antes de ele começar: o bastante pra cobrir o resto a 70% do pique no tempo do cronograma — e não mais
 * (parado no ponto, esperaria a bola feito estátua). Bola parada no meio do lance: dali em diante quem posiciona é
 * a montagem da bola parada. `poupar`: quem joga a posse de agora (segue nela). `segurar`: quem já está perto fica.
 * `comBola`: sem posse tocando, a bola vai a quem começa o lance.
 */
export function posicionarParaOLance(
  co: Coreografo, cad: CadeiaDeLance, lado: 'home' | 'away', gol: boolean,
  { comBola = false, autorId, prazo = 1.4, poupar, segurar = false }: { comBola?: boolean; autorId?: string; prazo?: number; poupar?: ReadonlySet<string>; segurar?: boolean } = {},
): void {
  if (co.festa || co.posicionados.size) return;
  const crono = cronogramaDaCadeia(cad);
  const prep = crono.tempos.reduce((s, t) => s + t.prep, 0);
  const escala = Math.min(1, (gol ? GOL_MAX_S + prep + crono.ponte : Infinity) / crono.total);
  // (quem toca no lugar de quem não chega: o mesmo critério que o lance vai usar, com o tempo da preparação a mais)
  const troca = trocasDoLance(co, cad, lado, crono.tempos.map((t) => ({ ini: t.ini * escala, dur: t.dur * escala })), prazo, autorId);
  const por = (id: string | null) => (id ? troca.get(id) ?? co.corpos.find((c) => c.f.id === id && !co.expulsos.has(c)) ?? null : null);
  const vCorre = co.sprint() * 0.8;
  const a0 = cad.acoes[0]!;
  const donoDoInicio = a0.t === 'desarme' ? null : a0.t === 'desvio' || a0.t === 'falta' ? null : por(a0.de);
  const quer = new Map<Corpo, { x: number; z: number; T: number }>();
  if (donoDoInicio) quer.set(donoDoInicio, { x: cad.inicio.x, z: cad.inicio.z, T: crono.ponte * escala });
  for (let i = 0; i < cad.acoes.length; i++) {
    const ac = cad.acoes[i]!;
    if (i > 0 && bolaParadaDe(cad.acoes, i) !== null) break;
    if (!['passe', 'lancamento', 'cruzamento'].includes(ac.t)) continue;
    const p = por(ac.para);
    const t = crono.tempos[i];
    if (p && t && !quer.has(p)) quer.set(p, { x: ac.x, z: ac.z, T: (t.ini + t.dur) * escala });
  }
  for (const [c, q] of quer) {
    // (quem joga a posse de agora segue nela; quem está com a bola não larga ela pra se posicionar)
    if (c.f.lado !== lado || poupar?.has(c.f.id) || co.dono === c) continue;
    const d = Math.hypot(q.x - c.x, q.z - c.z);
    const folga = vCorre * q.T * 0.7;
    if (d <= folga + 1) {
      // Já perto (veio no minuto de antes): segura ali — solto, a forma do time o puxava de volta na chamada.
      if (segurar) { c.alvo = { x: c.x, z: c.z }; co.jogadaAlvos.add(c); }
      continue;
    }
    const k = folga / d;
    co.correr(c, { x: q.x + (c.x - q.x) * k, z: q.z + (c.z - q.z) * k }, prazo);
    co.jogadaAlvos.add(c);
  }
  // Sem prefácio tocando: a bola vai a quem começa o lance (do pé de um companheiro: nunca do rival, nunca de um
  // gramado vazio).
  if (comBola && donoDoInicio && co.dono && co.dono !== donoDoInicio && co.dono.f.lado === lado && !co.voo && !co.vooEspera
    && Math.hypot(co.dono.x - donoDoInicio.x, co.dono.z - donoDoInicio.z) > 3
    && Math.hypot(co.dono.x - donoDoInicio.x, co.dono.z - donoDoInicio.z) / 22 <= 0.8) { // (só o passe que pousa antes do lance)
    const dist = Math.hypot(co.dono.x - donoDoInicio.x, co.dono.z - donoDoInicio.z);
    co.passar(donoDoInicio, lim(dist / 22, 0.35, 1.2), dist > 26 ? 1.3 : 0.3);
    co.sons.push('passe');
  }
}

/** Autor corre pra bandeirinha, o time inteiro vai junto; o rival apaga (via `festa`) e volta andando. */
function comemorar(co: Coreografo, autor: Corpo, lado: 'home' | 'away'): void {
  co.gravando = false;
  co.festa = autor;
  co.envolvidos = null;
  // Os alvos da festa moram à parte (`festaAlvos`): as limpezas pendentes do lance apagavam o alvo do autor logo depois de a festa
  // começar — ele marcava e ficava parado na área, sozinho (achado pela régua do espetáculo, 01/12). A fila NÃO se apaga: num
  // chute atrasado ela ainda tem o próprio chute (apagá-la fazia a bola nunca entrar).
  co.festaAlvos.clear();
  // Corre pro canto, mas no máximo 17 m: o time precisa alcançá-lo enquanto a câmera ainda mostra.
  const canto = { x: lado === 'home' ? C - 4 : 4, z: autor.z < L / 2 ? 5 : L - 5 };
  // Ciclo 2 (09/12): 17 → 9 m — com a linha de 4 junta, os de trás ficam a 40 m e não alcançavam a roda (régua do espetáculo).
  const dc = Math.hypot(canto.x - autor.x, canto.z - autor.z) || 1, kc = Math.min(1, (Number(typeof process !== "undefined" && process.env?.FESTA_M) || 9) / dc);
  const al = { x: autor.x + (canto.x - autor.x) * kc, z: autor.z + (canto.z - autor.z) * kc };
  co.festaAlvos.set(autor, { ...al, v: 7.2 });
  autor.vmax = Math.max(autor.vmax, 7.2);
  // REAÇÃO COLETIVA (30/11): o time INTEIRO vai. Os de perto já; os de longe saem em fila (a notícia corre o campo) e fecham a
  // roda em volta dele. O goleiro vem até o meio. Quem sofreu volta andando pro próprio campo, de cabeça baixa.
  const d = (a: Corpo) => Math.hypot(a.x - autor.x, a.z - autor.z);
  const colegas = co.corpos.filter((c) => c.f.lado === lado && c !== autor && c.f.slot !== 'gol' && !co.expulsos.has(c)).sort((a, b) => d(a) - d(b));
  const dir = lado === 'home' ? -1 : 1, cz = al.z < L / 2 ? 1 : -1;
  colegas.forEach((c, i) => {
    // roda de três fileiras, do lado de dentro do campo (a bandeirinha está nas costas do autor)
    const fila = i < 3 ? 0 : i < 6 ? 1 : 2, k = i % 3, ang = 0.25 + k * 0.52 + fila * 0.17, r = 1.9 + fila * 1.5;
    const vai = () => { if (co.festa !== autor) return; co.festaAlvos.set(c, { x: lim(al.x + dir * Math.cos(ang) * r, 0.8, C - 0.8), z: lim(al.z + cz * Math.sin(ang) * r, 0.8, L - 0.8), v: 8.4 }); };
    if (i < 4) vai(); else co.depois(0.12 * (i - 3), vai);
  });
  for (const c of co.corpos) {
    if (co.expulsos.has(c)) continue;
    if (c.f.lado === lado && c.f.slot === 'gol') co.festaAlvos.set(c, { x: lado === 'home' ? 32 : C - 32, z: L / 2, v: 6 });
    else if (c.f.lado !== lado && c.f.slot !== 'gol') co.depois(0.5 + (c.ancora.z % 5) * 0.18, () => { if (co.festa === autor) co.festaAlvos.set(c, { x: lado === 'home' ? lim(C / 2 + Math.abs(c.ancora.x - C / 2) * 0.5, C / 2 + 2, C - 14) : lim(C / 2 - Math.abs(c.ancora.x - C / 2) * 0.5, 14, C / 2 - 2), z: c.ancora.z, v: 1.5 }); });
  }
  // TELEPORTE DA SAÍDA (13/12, bateria do corpo: "corpo pula de lugar" 6 por partida): quem vai dar a saída (o mesmo que
  // `recomecar` escolhe) não volta de cabeça baixa com os outros — vai buscar a bola no centro durante a festa, trotando.
  // Antes ele aparecia no círculo central de uma vez (5–15 m num quadro, sem corte) quando a festa acabava.
  const sofreu = lado === 'home' ? 'away' : 'home';
  const saida = co.achar(sofreu, 'ata') ?? co.achar(sofreu, 'mc1');
  if (saida && !TELEPORTE_ANTIGO) co.depois(0.9, () => { if (co.festa === autor) co.festaAlvos.set(saida, { x: C / 2 + (sofreu === 'home' ? -1 : 1), z: L / 2, v: 3.2 }); });
}

/**
 * Jogada contada pelo servidor, toque a toque. Devolve a duração (s).
 * `ate`: encena só até essa ação (exclusive) e PREPARA a bola parada dela,
 * segurando os times posicionados (pênalti marcado esperando o batedor).
 */
function encenarCadeia(co: Coreografo, cad: CadeiaDeLance, lado: 'home' | 'away', desfecho: Desfecho, xg: number, maxDur = Infinity, ate?: number, autorId?: string): number {
  // MATCH DIRECTOR 2.0 (28/11): a bola que está no AR quando o lance começa termina o voo — antes o voo era cortado, ela
  // parava no meio do caminho e a ponte saía dali com o "mais perto" a 10+ m (metade dos começos de gol na régua).
  const v0 = co.voo;
  const vooVivo = v0 && !v0.chute && !v0.rola && v0.dur - v0.t > 0 && v0.dur - v0.t <= 1.0 && !co.festa && !globalThis.process?.env?.SEM_POUSO ? v0 : null;
  co.limparCena();
  if (vooVivo) co.voo = vooVivo;
  co.lanceDeGol = desfecho === 'gol';
  co.posse = lado;
  co.passesAgendados = [];
  let troca = new Map<string, Corpo>();
  const por = (id: string | null) => (id ? troca.get(id) ?? co.corpos.find((c) => c.f.id === id) ?? null : null);
  // (cópias: o ponto do passe pode ser ajeitado abaixo, e o replay encena de novo a partir do plano)
  const acoes = (ate !== undefined ? cad.acoes.slice(0, ate) : cad.acoes).map((a) => ({ ...a }));
  const crono = cronogramaDaCadeia({ ...cad, acoes: cad.acoes });
  const escala = Math.min(1, maxDur / crono.total);
  const tempos = crono.tempos.map((t) => ({ ini: t.ini * escala, dur: t.dur * escala, prep: t.prep }));
  // Quem não chega ao ponto dele no meio do lance dá o lugar a quem chega (trocasDoLance). Só no lance com hora (o gol
  // gravado): fora dele, a jogada já espera quem toca.
  if (desfecho === 'gol') troca = trocasDoLance(co, cad, lado, tempos, 0, autorId);
  if ((co.gravando || co.lanceDeGol) && !globalThis.process?.env?.SEM_PONTO_ALCANCE) pontosQueAlcancam(co, acoes, cad, tempos, por);
  let total = crono.total * escala;
  const envolvidos = new Set<Corpo>();
  const goleiro = co.achar(lado === 'home' ? 'away' : 'home', 'gol');
  if (goleiro) envolvidos.add(goleiro);
  for (const ac of acoes) { const d = por(ac.de), p = por(ac.para); if (d) envolvidos.add(d); if (p) envolvidos.add(p); }
  co.envolvidos = envolvidos;

  // A PONTE (26/11 — fim do corte): a bola sai de ONDE ESTÁ e passa pelos toques que vieram antes do lance
  // (a posse do minuto, e o que a compressão pulou) até o começo da jogada; cada envolvido CORRE pra onde vai
  // agir, no prazo da ação dele. Ninguém aparece no lugar.
  const dir = lado === 'home' ? 1 : -1;
  const a0 = acoes[0]!;
  // Quem está com a bola quando a jogada começa: no desarme, o rival que vai perdê-la; no desvio/falta, ninguém.
  const donoDoInicio = a0.t === 'desarme' ? por(a0.para) : a0.t === 'desvio' || a0.t === 'falta' ? null : por(a0.de);
  // A ponte passa por UM toque do plano no máximo, e só quando a bola está longe do lance (mais de 40 m): com dois ou
  // três toques em pouco mais de 1 s, ninguém chegava nos pontos e a bola saía de gramado vazio (a bola fantasma).
  const fim = { x: cad.inicio.x, z: cad.inicio.z, de: donoDoInicio?.f.id ?? null };
  const meio = (cad.ponte ?? []).slice(-1)[0];
  // (a bola no ar: o caminho começa onde ela pousa)
  const pouso = vooVivo ? { x: vooVivo.x1, z: vooVivo.z1 } : { x: co.bola.x, z: co.bola.z };
  const restoDoVoo = vooVivo ? vooVivo.dur - vooVivo.t : 0;
  const caminho = meio && Math.hypot(fim.x - pouso.x, fim.z - pouso.z) > 40 ? [meio, fim] : [fim];
  let onde = { ...pouso };
  const trechos = caminho.map((p) => { const d = Math.hypot(p.x - onde.x, p.z - onde.z); onde = p; return d; });
  const caminhoTotal = trechos.reduce((a, b) => a + b, 0);
  // A bola estava mais longe do que a ponte do cronograma cobre (o campo não é o plano): a jogada espera ela
  // chegar — no máximo 0,9 s a mais — em vez de começar com a bola ainda no ar.
  // Bola parada logo no começo (o desvio que dá o escanteio, a falta): a preparação já dá tempo pra bola chegar.
  // Esperar mais empurrava a cobrança pra depois da hora do lance seguinte — e ela nunca acontecia.
  const paradaNoComeco = acoes.slice(0, 2).some((a, i) => bolaParadaDe(cad.acoes, i) !== null || a.t === 'desvio' || a.t === 'falta');
  // No GOL a Rápida espera o campo (a bola tem que entrar): dá pra esperar a bola chegar mais.
  const espera = desfecho === 'gol' ? 1.5 : 0.6;
  // MATCH DIRECTOR 2.0 — S1 (28/11): o mesmo vale pros JOGADORES. O plano manda o toque pra um ponto e dá X segundos;
  // se quem toca (ou recebe) não chega lá nem no sprint de gente, a bola saía de gramado vazio (o chute fantasma: 18%
  // dos toques da jogada com hora, até 17 m). A jogada espera o que falta pra ele chegar — dentro do mesmo teto.
  const vCorre = co.sprint() * 0.8;
  let atrasoCorpo = 0;
  acoes.forEach((ac, i) => {
    const t = tempos[i];
    if (!t) return;
    const ant = i > 0 ? acoes[i - 1]! : cad.inicio;
    const de = i > 0 ? por(ac.de) : null;
    if (de && ['passe', 'lancamento', 'cruzamento', 'chute', 'cabeceio'].includes(ac.t)) {
      atrasoCorpo = Math.max(atrasoCorpo, Math.hypot(ant.x - de.x, ant.z - de.z) / vCorre + 0.25 - t.ini);
    }
    const p = por(ac.para);
    if (p && ['passe', 'lancamento', 'cruzamento'].includes(ac.t)) {
      atrasoCorpo = Math.max(atrasoCorpo, Math.hypot(ac.x - p.x, ac.z - p.z) / vCorre + 0.1 - (t.ini + t.dur));
    }
  });
  const atrasoBola = restoDoVoo + (caminhoTotal > 1.5 ? caminhoTotal / VEL_PONTE + 0.2 : 0) - crono.ponte * escala;
  const atraso = paradaNoComeco ? 0 : Math.max(0, Math.min(espera, Math.max(atrasoBola, atrasoCorpo)));
  const t0 = crono.ponte * escala + atraso;
  if (atraso > 0) for (const t of tempos) t.ini += atraso;
  total += atraso;
  const posto = new Set<Corpo>();
  const ir = (c: Corpo | null, x: number, z: number, prazo: number) => {
    if (!c || posto.has(c)) return;
    posto.add(c);
    envolvidos.add(c);
    co.correr(c, { x, z }, prazo);
  };
  if (caminhoTotal > 1.5) {
    // A ponte termina um instante ANTES da 1ª ação: quem começa a jogada já está com a bola (e vê o passe).
    const tPonte = Math.max(0.15, t0 - 0.2);
    let tt = 0;
    // BOLA FANTASMA NO 2D (27/11): a ponte ia aos PONTOS do plano e a bola pousava a 10+ m de quem devia recebê-la —
    // e já saía de novo dali, de um gramado vazio. Agora cada toque da ponte vai a um PÉ: o de quem o plano diz, se ele
    // alcança o ponto; senão o companheiro que chega mais perto dele (a ponte é o pedaço que o relógio pulou: quem
    // toca nela importa menos que a bola nunca andar sozinha).
    let anterior: Corpo | null = null;
    caminho.forEach((p, k) => {
      const d = trechos[k]!;
      if (d < 0.5) return;
      const dur = Math.max(0.1, tPonte * (d / caminhoTotal));
      const ultimo = k === caminho.length - 1;
      const doPlano = ultimo ? donoDoInicio : por(p.de);
      const quemChuta = anterior;
      const ladoDoToque = doPlano?.f.lado ?? lado;
      const chega = (c: Corpo) => { const a = co.alcance(c, p, tt + dur); return Math.hypot(a.x - p.x, a.z - p.z); };
      let quem = doPlano;
      if (!quem || chega(quem) > 4) {
        const melhor = co.corpos.filter((c) => c.f.lado === ladoDoToque && c !== quemChuta && !co.expulsos.has(c) && c.f.slot !== 'gol')
          .map((c) => ({ c, e: chega(c) })).sort((a, b) => a.e - b.e)[0];
        if (melhor && melhor.e <= 4 && (!quem || melhor.e < chega(quem) - 2)) quem = melhor.c;
      }
      anterior = quem;
      if (quem) { envolvidos.add(quem); co.correr(quem, p, tt + dur); }
      // (mira onde a bola vai de fato: o pé de quem recebe, não o ponto do plano)
      co.mirasAgendadas.push({ em: co.t + tt, de: quemChuta, para: null, x: p.x, z: p.z }); // a ponte vai a um PONTO (o pé de quem alcança), não segue ninguém
      co.depois(tt, () => {
        // A bola vai aonde quem recebe ALCANÇA (no pé dele); sem ninguém que chegue, ao ponto do plano.
        const ate = quem ? co.alcance(quem, p, dur) : p;
        const mira = Math.hypot(ate.x - p.x, ate.z - p.z) <= 6 ? ate : p;
        // Cada toque sai do pé de alguém: quem vai tocar tem até 0,5 s (o 1º) / 0,3 s (os outros) pra chegar na bola.
        // Na jogada do gol só o 1º espera (o gol tem hora: a câmera e o replay contam com ela).
        const pe = k === 0 || !co.gravando ? PE_NA_BOLA : Infinity;
        // B1 (estudo da cronologia 15/12): a ponte nunca começa com o RIVAL passando a bola pro time do lance ("o zagueiro
        // rival passa 23 m para o zagueiro do OLE"). Com a bola no pé do rival, corte de câmera: o lance abre com ela já
        // no pé de quem o começa. `POSSE_SEM_DISPUTA=1` = antes.
        const chuta0 = quemChuta ?? co.dono;
        if (k === 0 && quem && chuta0 && chuta0.f.lado !== quem.f.lado && !co.voo && !globalThis.process?.env?.POSSE_SEM_DISPUTA) {
          co.vooEspera = null;
          co.voo = null;
          co.bola = { x: quem.x, z: quem.z, h: 0 }; co.pbola = { ...co.bola };
          co.dono = quem; co.posse = quem.f.lado;
          co.marcarCorte(true);
          return;
        }
        co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: mira.x, z1: mira.z, t: 0, dur, altura: d > 18 ? 1.6 : 0.25, para: quem, fixo: true, ponte: true }, quemChuta ?? co.dono ?? co.maisPerto(lado, co.bola.x, co.bola.z, false), pe, k === 0 ? (co.gravando ? 0.5 : 1.0) : 0.3);
        if (!ultimo) co.sons.push('passe');
      });
      tt += dur;
    });
  } else if (donoDoInicio && !vooVivo) {
    co.voo = null;
    co.dono = donoDoInicio;
  }
  ir(donoDoInicio, cad.inicio.x, cad.inicio.z, t0);
  acoes.forEach((ac, i) => {
    const de = por(ac.de), p = por(ac.para);
    const ini = tempos[i]!.ini, chega = ini + tempos[i]!.dur;
    if (p && ['passe', 'lancamento', 'cruzamento', 'escanteio'].includes(ac.t)) {
      ir(p, ac.x, ac.z, chega); // o "ataque ao espaço": chega no ponto junto com a bola
    } else if (p && (ac.t === 'drible' || ac.t === 'falta')) {
      const ant = i > 0 ? acoes[i - 1]! : cad.inicio;
      ir(p, ant.x + dir * 3, ant.z, ini);
    } else if (p && ac.t === 'desarme') {
      ir(p, ac.x - dir * 1.5, ac.z, ini);
    }
    if (de && (ac.t === 'desarme' || ac.t === 'falta' || ac.t === 'desvio')) ir(de, ac.x + dir * 3, ac.z + 1.5, ini);
    else if (de && i === 0) ir(de, cad.inicio.x, cad.inicio.z, t0);
    // Linha do passe: o portador "vê" o passe antes de soltar.
    if (de && ['passe', 'lancamento', 'cruzamento', 'escanteio'].includes(ac.t)) co.passesAgendados.push({ em: co.t + ini, de, x: ac.x, z: ac.z });
    // O chute do lance também entra na mira antes (P1 27/11, corpo pronto pro chute): quem vai bater já vira pro gol.
    if (de && ['chute', 'cabeceio', 'cobranca', 'cobranca_falta'].includes(ac.t)) co.mirasAgendadas.push({ em: co.t + ini, de, para: null, x: de.f.lado === 'home' ? C : 0, z: L / 2, g: ac.t === 'cabeceio' ? 'cabeceio' : 'chute' });
  });

  // INTELIGÊNCIA fase 4 (16/12): as corridas sem bola da posse do lance — quem ataca o espaço arranca antes da bola chegar
  // no terço final (o giz mostra a corrida). Quem age no lance não é desviado: ele já vai pro ponto dele.
  const i3 = acoes.findIndex((a) => noTercoFinal(lado, a.x));
  if (cad.corridas?.length && i3 >= 0) {
    const resto = acoes.slice(i3);
    armarCorridas(co, cad.corridas, lado, tempos[i3]!.ini - CORRIDA_ANTES_S, () => co.envolvidos === envolvidos,
      (c, p) => { c.alvo = p; envolvidos.add(c); },
      (id) => {
        const rec = resto.find((a) => a.para === id && ['passe', 'lancamento', 'cruzamento', 'escanteio'].includes(a.t));
        if (rec) return { x: rec.x, z: rec.z };
        const c = resto.some((a) => a.de === id) ? por(id) : null;
        return c ? { x: c.x, z: c.z } : null;
      });
  } else co.corredores.clear();

  // BOLA PARADA: na janela de preparação, o jogo para e os times se posicionam.
  const nomeDaBolaParada = { escanteio: T('ESCANTEIO', 'CORNER'), falta: T('FALTA', 'FREE KICK'), penalti: T('PÊNALTI', 'PENALTY') } as const;
  const prepararEm = (i: number) => {
    const tipo = bolaParadaDe(cad.acoes, i);
    const t = tempos[i];
    if (!tipo || !t) return;
    co.depois(Math.max(0, t.ini - t.prep * escala), () => {
      // Compacta: a câmera volta com a bola parada quase armada (corte curto, cada um a ~1,5 m do seu lugar).
      const ponto = montarBolaParada(co, tipo, cad.acoes, i, lado, por, t.prep * escala);
      for (const c of co.posicionados) envolvidos.add(c);
      co.fita(nomeDaBolaParada[tipo], ponto.x, ponto.z, 1.6, true);
    });
  };
  acoes.forEach((_, i) => prepararEm(i));
  if (ate !== undefined) prepararEm(ate); // pênalti marcado: posiciona e espera

  const vmaxOriginal = new Map<Corpo, number>();
  const feitas = { n: 0 };
  acoes.forEach((ac, i) => {
    const passo = tempos[i]!.dur;
    aposOAnterior(co, tempos[i]!.ini, total, i, feitas, () => {
      const de = por(ac.de), para = por(ac.para);
      // ETAPA 6 — O PRÓXIMO QUE RECEBE JÁ SAI CORRENDO (o chute fantasma da jogada do gol): quando esta ação sai, quem
      // recebe o PRÓXIMO passe vai pro ponto dele (no prazo até aquela bola pousar). Antes só corria quando o passe saía,
      // e quem já tinha tocado antes (a tabela, quem começou a jogada) recebia a 15–20 m do ponto, atrás de quem passa:
      // a bola ia ao ponto e o toque seguinte saía de longe. Quem está com a bola agora (ou recebe esta) fica nela.
      const prox = acoes[i + 1];
      if (prox && tempos[i + 1] && ['passe', 'lancamento', 'cruzamento'].includes(prox.t)) {
        const r2 = por(prox.para);
        if (r2 && r2 !== para && r2 !== por(prox.de) && !co.expulsos.has(r2) && r2.f.slot !== 'gol') {
          envolvidos.add(r2);
          co.correr(r2, { x: prox.x, z: prox.z }, Math.max(0.4, tempos[i + 1]!.ini + tempos[i + 1]!.dur - tempos[i]!.ini));
        }
      }
      // Fase 10: a skill com nome aparece no trilho na hora da ação.
      if (ac.skill && de) co.registrarSkill(ac.skill, ac.skill_nota ?? 0, de);
      switch (ac.t) {
        case 'passe': case 'lancamento': case 'cruzamento': case 'escanteio': {
          // (INTELIGÊNCIA fase 9: o cruzamento RASTEIRO vem pelo chão)
          const rasteiro = ac.st === 'rasteiro' && !SEM_INTEL_CAMPO;
          const alto = (ac.t === 'lancamento' || ac.t === 'cruzamento' || ac.t === 'escanteio') && !rasteiro;
          // (INTELIGÊNCIA fase 5: o goleiro sai e ENCAIXA ou SOCA o cruzamento — a bola vai nele, não em quem ia cabecear)
          const goleiro = (ac.c === 'encaixa' || ac.c === 'soca') && !SEM_INTEL_CAMPO ? por(ac.r ?? null) : null;
          // Escanteio: o cobrador já correu até a bandeirinha na preparação
          // (só se ele não chegou — preparação curta demais — vai direto pra lá).
          if (para) co.correr(para, goleiro ? { x: ac.x - (lado === 'home' ? 1.5 : -1.5), z: ac.z } : { x: ac.x, z: ac.z }, passo);
          if (goleiro) { co.correr(goleiro, { x: ac.x, z: ac.z }, passo * 0.9); envolvidos.add(goleiro); }
          if (rasteiro) co.fita(T('CRUZOU RASTEIRO', 'LOW CROSS'), 0, 0, 1.0, false, de ?? undefined);
          // Assinatura do regista/maestro: o lançamento deixa um arco de giz.
          if (de && ac.t === 'lancamento' && (de.f.classe === 'regista' || de.f.classe === 'maestro')) {
            co.arcos.push({ x0: co.bola.x, z0: co.bola.z, x1: ac.x, z1: ac.z, em: co.t });
          }
          // A bola vai ao PONTO do plano (uma verdade só); quem recebe chega correndo — atrasado, ataca a bola solta.
          // Bola parada (falta cruzada, escanteio): o cobrador vem da corrida e a bola sai do pé dele.
          const parada = bolaParadaDe(cad.acoes, i);
          const solta = () => {
            if (parada && de) co.sons.push('apito');
            // Fora do gol, o passe espera quem toca chegar na bola (até 0,3 s); no gol, o tempo é contado (Infinity).
            // LEGACY BETA · FASE 3 (09/12): a bola alçada que vai pra CABEÇA chega na altura dela — antes pousava no chão e
            // o cabeceio saía da grama (a régua via 0% de cabeceio depois do cruzamento no Estendido).
            const naCabeca = alto && (acoes[i + 1]?.t === 'cabeceio' || acoes[i + 1]?.t === 'desvio') ? ALTURA_DA_CABECA_M : undefined; // (o desvio da zaga também é de cabeça)
            co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: ac.x, z1: ac.z, t: 0, dur: passo * 0.9, altura: alto || goleiro ? 2.6 : 0.3, para: goleiro ?? para, fixo: true, h1: goleiro ? 2.3 : naCabeca }, de, parada ? PE_NA_BOLA : co.gravando ? Infinity : PE_NA_BOLA, parada ? 0.7 : 0.8);
            if (goleiro) co.depois(passo * 0.9, () => {
              if (ac.c === 'encaixa') { co.dono = goleiro; co.posse = goleiro.f.lado; co.gesto(goleiro, 'dominio'); co.fita(T('O GOLEIRO ENCAIXA', 'KEEPER CLAIMS IT'), 0, 0, 1.2, false, goleiro); return; }
              const gx = lado === 'home' ? C : 0, dir = lado === 'home' ? 1 : -1;
              const sai = { x: lim(gx - dir * 21, 2, C - 2), z: lim(L / 2 + (ac.z - L / 2) * 0.5, 2, L - 2) };
              co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: sai.x, z1: sai.z, t: 0, dur: 0.8, altura: 2.0, para: null, fixo: true }, goleiro, Infinity);
              co.fita(T('SOCOU!', 'PUNCHED!'), 0, 0, 1.1, false, goleiro);
            });
          };
          // Falta cruzada: o cruzamento só sai com todos no lugar (no máximo 0,8 s a mais).
          if (parada === 'falta') quandoPronta(co, solta); else solta();
          // Fase 12: bola alçada na pequena área → o goleiro sai pra cortar (e volta no fim da jogada).
          if (alto && ac.t !== 'lancamento') {
            const gx = lado === 'home' ? C : 0;
            const g = co.achar(lado === 'home' ? 'away' : 'home', 'gol');
            if (g && Math.abs(ac.x - gx) < 11 && Math.abs(ac.z - L / 2) < 13) {
              g.alvo = { x: gx + (ac.x - gx) * 0.55, z: L / 2 + (ac.z - L / 2) * 0.55 };
              envolvidos.add(g);
            }
          }
          co.dono = null;
          co.sons.push('passe');
          if (ac.t === 'escanteio') co.fita(T('ESCANTEIO', 'CORNER'), ac.x, ac.z, 1.2);
          // LEGACY BETA · FASE 4 (09/12): a construção do lance que dá pra LER — o subtipo do motor vira o rótulo (quem
          // recebe a enfiada e a devolução da tabela já correm antes: "o próximo que recebe já sai correndo", acima).
          const ant = i > 0 ? acoes[i - 1] : undefined;
          const sub = ac.st === 'enfiada' ? 'enfiada' : ac.st === 'inversao' ? 'inversao'
            : ac.st === 'tabela' && ant?.st === 'tabela' && ant.de === ac.para && ant.para === ac.de ? 'tabela' : null;
          if (sub && para) {
            co.subtiposVistos.set(sub, (co.subtiposVistos.get(sub) ?? 0) + 1);
            co.fita(sub === 'enfiada' ? T('ENFIADA', 'THROUGH BALL') : sub === 'inversao' ? T('INVERSÃO', 'SWITCH') : T('TABELA', 'ONE-TWO'), 0, 0, 1.0, false, para);
          }
          break;
        }
        case 'desvio':
          if (de) de.alvo = { x: co.bola.x, z: co.bola.z };
          co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: ac.x, z1: ac.z, t: 0, dur: passo * 0.8, altura: 1.2, para: null, fixo: true }, de, Infinity);
          break;
        case 'conducao':
        case 'drible':
          if (de) {
            co.dono = de;
            de.alvo = { x: ac.x, z: ac.z };
            if (!vmaxOriginal.has(de)) vmaxOriginal.set(de, de.vmax);
            de.vmax = Math.max(de.vmax, Math.min(co.sprint(), (VEL_CONDUCAO * 1.15) / escala));
          }
          if (ac.t !== 'drible') break;
          if (de) co.fita(ac.st === 'goleiro' && !SEM_INTEL_CAMPO ? T('DRIBLOU O GOLEIRO!', 'ROUNDS THE KEEPER!') : T('DRIBLE', 'DRIBBLE'), 0, 0, 1.3, ac.st === 'goleiro', de);
          if (para) { para.alvo = { x: co.bola.x, z: co.bola.z }; co.depois(passo * 0.6, () => { para.alvo = { x: para.x + (lado === 'home' ? -2.5 : 2.5), z: para.z + 1.5 }; }); }
          break;
        case 'desarme':
          if (de && para) {
            de.alvo = { x: para.x, z: para.z }; co.dono = para;
            co.perseguir(de, para, passo * 0.7);
            // B8: o carrinho sai antes do contato (o pé chega na bola na hora); quem perde cai no contato
            if (ac.c === 'carrinho') co.depois(Math.max(0, passo * 0.7 - 0.45), () => co.gesto(de, 'carrinho'));
            // LEGACY 5 · F1: o bote em pé/ombro sai ANTES da troca (depois dela, o 3D o trocava por um domínio)
            // (no chão — a bola está no pé dele — é bote; a interceptação de verdade é a bola no ar)
            const dom = (ac.c === 'intercepta' || ac.c === 'recupera') && !!co.voo;
            if (ac.c !== 'carrinho' && !dom) co.depois(Math.max(0, passo * 0.7 - 0.3), () => co.gesto(de, co.qualBote(de, para)));
            co.depois(passo * 0.7, () => co.contato(dom ? null : de, para, (tocou) => {
              co.dono = de; de.alvo = { x: ac.x, z: ac.z };
              if (ac.c === 'carrinho') { if (tocou) co.gesto(para, 'tombo'); }
              else if (dom) co.gesto(de, 'dominio');
              else if (tocou) co.gesto(para, 'tranco');   // (LEGACY 5 · F5: quem perde no contato sente o tranco, sem cair)
              co.sons.push('roubada'); co.fita(ac.c === 'carrinho' ? T('CARRINHO!', 'SLIDE TACKLE!') : ac.c === 'intercepta' ? T('INTERCEPTOU!', 'INTERCEPTED!') : T('ROUBOU!', 'WON IT!'), 0, 0, 1.4, true, de);
              // ETAPA 6: o GOLEIRO desarmado fora da área cai e fica (não corre colado em quem o roubou — o chute saía
              // de dentro do corpo dele).
              if (para.f.slot === 'gol' && tocou) {
                co.gesto(para, 'tombo');
                para.alvo = { x: para.x, z: para.z };
                if (!vmaxOriginal.has(para)) vmaxOriginal.set(para, para.vmax);
                para.vmax = 0.6;
              }
            }, 0.4));
          }
          break;
        case 'falta':
          // B8: a entrada sai antes do contato, quem sofre cai no contato, e o APITO vem depois (não antes do carrinho)
          if (de) {
            de.alvo = { x: ac.x, z: ac.z };
            const contato = passo * 0.6;
            co.perseguir(de, para, contato, true);
            co.depois(Math.max(0, contato - 0.45), () => co.gesto(de, 'falta'));
            co.depois(contato, () => co.contato(de, para, (tocou) => { if (tocou) co.gesto(para, 'tombo'); }, 0.7));
            co.depois(contato + 0.25, () => { co.sons.push('apito'); co.fita(T('FALTA', 'FOUL'), ac.x, ac.z, 1.3); co.depois(0.5, () => { if (de.alvo && Math.hypot(de.alvo.x - ac.x, de.alvo.z - ac.z) < 2) de.alvo = null; }); });
          }
          break;
        case 'chute': case 'cabeceio': case 'cobranca':
          if (de && ac.t === 'cobranca') co.jeito(de, 'cobranca', 4);
          // (INTELIGÊNCIA: o chute de PRIMEIRA, da sobra, e o do gol sem goleiro — o motor decidiu, o campo diz)
          if (de && !SEM_INTEL_CAMPO && (ac.st === 'primeira' || ac.st === 'vazio')) co.fita(ac.st === 'vazio' ? T('SEM GOLEIRO!', 'EMPTY NET!') : T('DE PRIMEIRA!', 'FIRST TIME!'), 0, 0, 1.0, false, de);
          if (de) noPe(co, de, () => chutar(co, de, desfecho, xg));
          break;
        case 'cobranca_falta':
          if (de) {
            // O apito, a corrida (ele tomou distância na preparação) e o chute por cima da barreira — do pé dele.
            quandoPronta(co, () => {
              co.sons.push('apito');
              co.jeito(de, 'cobranca', 2);
              correrPraBola(co, de, () => { chutar(co, de, desfecho, xg); if (co.voo) { co.voo.altura = 2.6; co.voo.dur = 0.75; } });
            });
          }
          break;
      }
    });
  });
  co.encenandoAte = co.t + total + 1.4;
  // Pênalti marcado: segura os times posicionados até o lance da cobrança chegar.
  if (ate !== undefined) { co.encenandoAte = Infinity; return tempos[ate]?.ini ?? total; }
  // (com a jogada encadeada, o fim espera a última ação sair: 1,4 s depois dela, como antes)
  const aoFim = (): void => { if (feitas.n < acoes.length) { co.depois(0.1, aoFim); return; } co.depois(1.4, limpar); };
  const limpar = (): void => {
    for (const c of envolvidos) { c.alvo = null; co.passoNormal(c); }
    for (const [c, v] of vmaxOriginal) c.vmax = v;
    co.lanceDeGol = false;
    soltarBolaParada(co);
    if (!co.festa) co.envolvidos = null;
  };
  co.depois(total, aoFim);
  return total;
}

/**
 * ETAPA 6 — A JOGADA ENCADEADA. A ação da jogada encenada espera a anterior ACONTECER (a bola sair do pé e chegar), em
 * vez de sair na hora contada com a bola ainda a caminho: era a maior fonte do "chute fantasma" no 3D (quem toca a
 * 10 m da bola). No máximo `ESPERA_DA_CADEIA_S` a mais por ação; o lance segura a cena enquanto espera.
 */
/** ETAPA 6 — no passe antes do cabeceio, do drible ou da condução, o quanto o ponto pode andar até quem recebe (m): a
 * cabeçada fica na área e o drible sai perto do ponto dele. */
const AJUSTE_ANTES_DO_CABECEIO_M = 6;

/**
 * ETAPA 6 — O PONTO DO PASSE QUE QUEM RECEBE ALCANÇA (o chute fantasma da jogada do gol). O motor sorteia o ponto do
 * passe dentro de uma célula da grade 3×3, sem saber onde os corpos estão; aqui eles estão. Se quem recebe não chega
 * ao ponto até a bola pousar (correndo de onde está quando a jogada começa, ou de onde soltou a bola antes, na
 * tabela), o ponto vai até onde ele chega. O placar não depende do ponto (é do `decisivo`); a jogada é a mesma.
 * O cruzamento não muda, e o passe antes do cabeceio, do drible ou da condução anda no máximo
 * `AJUSTE_ANTES_DO_CABECEIO_M` (a cabeçada é na área; o drible sai perto do ponto dele).
 * Antes do chute o ponto anda até onde ele chega: o ponto alcançável fica entre ele e o do plano, rumo ao gol.
 */
function pontosQueAlcancam(co: Coreografo, acoes: CadeiaDeLance['acoes'], cad: CadeiaDeLance, tempos: { ini: number; dur: number }[], por: (id: string | null) => Corpo | null): void {
  acoes.forEach((ac, i) => {
    if (!['passe', 'lancamento'].includes(ac.t) || bolaParadaDe(cad.acoes, i) || !tempos[i]) return;
    const p = por(ac.para);
    if (!p || co.expulsos.has(p) || p.f.slot === 'gol') return;
    // De onde ele sai: a última vez que soltou a bola antes (a tabela), ou de onde está agora.
    let k = -1;
    for (let j = 0; j < i; j++) if (por(acoes[j]!.de) === p) k = j;
    const desde = k >= 0 ? tempos[k]!.ini : 0;
    const de = k >= 0 ? (k > 0 ? acoes[k - 1]! : cad.inicio) : p;
    const corpo = { ...p, x: de.x, z: de.z, vx: k >= 0 ? 0 : p.vx, vz: k >= 0 ? 0 : p.vz } as Corpo;
    const prazo = tempos[i]!.ini + tempos[i]!.dur - desde;
    const r = co.alcance(corpo, { x: ac.x, z: ac.z }, Math.max(0, prazo));
    const falta = Math.hypot(r.x - ac.x, r.z - ac.z);
    if (falta <= 2.5) return;
    const prox = acoes[i + 1];
    // B7 (08/12): antes do chute o ponto anda no máximo 4 m — a distância do chute é a do motor (o gol de longe que
    // não era de longe vinha daqui: o receptor não chegava e o passe recuava até ele).
    const teto = prox && ['cabeceio', 'drible', 'conducao'].includes(prox.t) ? AJUSTE_ANTES_DO_CABECEIO_M
      : prox?.t === 'chute' ? 4 : Infinity;
    const anda = Math.min(falta, teto) / falta;
    ac.x = ac.x + (r.x - ac.x) * anda;
    ac.z = ac.z + (r.z - ac.z) * anda;
  });
}

const ESPERA_DA_CADEIA_S = 2.5;
function aposOAnterior(co: Coreografo, em: number, total: number, i: number, feitas: { n: number }, faz: () => void): void {
  co.depois(em, () => {
    let esperou = 0;
    // (a jogada estava na janela de cinema na hora contada: a janela anda junto enquanto ela espera)
    const comCinema = co.cinemaAte > co.t;
    const tenta = () => {
      const v = co.voo;
      const pendente = co.chutes.length > 0 || (!!v && !v.chute && v.dur - v.t > 0.12);
      // (a ordem da jogada nunca inverte: a ação i só sai depois da i−1, mesmo se ela esperou)
      if (i > 0 && (feitas.n < i || (pendente && esperou < ESPERA_DA_CADEIA_S))) {
        esperou += 0.1;
        co.encenandoAte = Math.max(co.encenandoAte, co.t + 1.5);
        if (comCinema) co.cinemaAte = Math.max(co.cinemaAte, co.t + 1.2);
        co.depois(0.1, tenta);
        return;
      }
      feitas.n = Math.max(feitas.n, i + 1);
      // (o que esperou empurra o fim da cena junto: o resto da jogada ainda tem o tempo que tinha + 1,4 s)
      co.encenandoAte = Math.max(co.encenandoAte, co.t + (total - em) + 1.4);
      // ...e a janela de cinema (a câmera de trás do gol) também, se a jogada estava nela
      if (comCinema) co.cinemaAte = Math.max(co.cinemaAte, co.t + (total - em) + 1.2);
      faz();
    };
    tenta();
  });
}

/**
 * NINGUÉM CHUTA A BOLA NO AR (27/11): se ela ainda vem voando (o passe que serve o chute), quem chuta vai ao
 * encontro e bate quando ela POUSA (de primeira). No máximo 1,3 s — o chute inteiro (câmera lenta, gol) vai junto.
 * O lance tem tempo contado (a câmera de cinema, o relógio): aqui não se espera ninguém ANDAR até a bola.
 */
/** ETAPA 6 — na jogada do gol, até quando o chute espera quem chuta chegar na bola (s). */
const ESPERA_DO_CHUTE_NO_GOL_S = 2.5;

function noPe(co: Coreografo, de: Corpo, chuta: () => void, limite = 1.3): void {
  // O corpo dele já vira pro gol enquanto a bola chega (corpo.ts): o chute sai de frente.
  co.miraManual = { c: de, x: de.f.lado === 'home' ? C : 0, z: L / 2, ate: co.t + limite + 0.3 };
  let rolou = false;
  let armado = -1;
  const tenta = (esperou: number) => {
    const d = Math.hypot(de.x - co.bola.x, de.z - co.bola.z);
    // A BOLA VAI A QUEM CHUTA (27/11, 2ª bateria: o chute saía de um gramado vazio, com o autor a 10 m): se um
    // companheiro ficou com ela, ele rola pro autor, que bate de primeira — em vez de a bola sair sozinha.
    // ETAPA 6: na jogada do gol também, quando quem chuta não chega na bola a tempo (os chutes de 13–68 m da bola).
    const naoChega = co.comHora() && co.tempoAte(de, co.bola) > ESPERA_DO_CHUTE_NO_GOL_S - esperou;
    if ((!co.comHora() || naoChega) && !rolou && !co.voo && !co.vooEspera && d > 2.5 && (esperou >= 0.2 || co.comHora())) {
      const comBola = co.corpos.find((c) => c !== de && c.f.lado === de.f.lado && !co.expulsos.has(c) && Math.hypot(c.x - co.bola.x, c.z - co.bola.z) <= PE_NA_BOLA);
      if (comBola) {
        rolou = true;
        co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: de.x, z1: de.z, t: 0, dur: lim(d / 24, 0.3, 1.1), altura: d > 26 ? 1.3 : 0.3, para: de }, comBola);
        co.sons.push('passe');
      }
    }
    // Espera também os toques ANTES dele (a fila de chutes): o chute nunca passa na frente do passe que o serviu.
    // Fora do gol, o chute também espera quem chuta encostar na bola (até 1,4 s; 2,4 s se a bola foi rolada pra ele).
    // ...e quem já está CORRENDO pra bola e chega nela em até 1,4 s ganha até 2,8 s (o lance segura a cena pra ele).
    // ETAPA 6: na jogada do gol (com hora), o chute também espera o pé — se quem chuta chega na bola antes de
    // `ESPERA_DO_CHUTE_NO_GOL_S`. Antes saía na hora, de onde ele estivesse (chutes de 16–34 m da bola na régua do corpo).
    // A câmera de trás do gol espera junto.
    // (a bola rolada pra ele: espera ela chegar, até 2,4 s)
    const esperaNoGol = co.comHora() && d > 1.5 && (rolou ? esperou < 2.4 : !co.voo && co.tempoAte(de, co.bola) <= ESPERA_DO_CHUTE_NO_GOL_S - esperou);
    const longe = (!co.comHora() && d > 1.5 && (esperou < (rolou ? 2.4 : 1.4) || (esperou < 2.8 && co.tempoAte(de, co.bola) <= 1.4))) || esperaNoGol;
    if (longe) co.encenandoAte = Math.max(co.encenandoAte, co.t + 0.6);
    if (esperaNoGol && co.cinemaAte > co.t) co.cinemaAte = Math.max(co.cinemaAte, co.t + 0.6);
    // ETAPA 6 (régua do goleiro): o goleiro COLADO na bola (acabou de ser desarmado) — o chute saía de dentro do corpo
    // dele. Quem chuta leva a bola um passo pra frente antes (no máximo 1,2 s).
    const gk = co.achar(de.f.lado === 'home' ? 'away' : 'home', 'gol');
    const colado = !!gk && !co.voo && co.dono === de && esperou < 1.2 && Math.hypot(gk.x - co.bola.x, gk.z - co.bola.z) < 2.5;
    if (colado) {
      const pra = de.f.lado === 'home' ? 1 : -1;
      de.alvo = { x: lim(de.x + pra * 3, 1, C - 1), z: de.z + (de.z > gk.z ? 1.5 : -1.5) };
    }
    const chegou = !co.voo && !co.vooEspera && !co.cobrancaPendente && !longe && !colado;
    // (a falta cruzada ainda não saiu: espera mais — senão o cabeceio saía do lugar da falta, a 29 m do gol)
    // LEGACY 5 · F3 ciclo 2: com o 3D em cena, quem chegou na bola segura o chute PREPARO_DO_PE_S (a agenda mostra a
    // hora e o corpo arma o gesto) — antes saía no mesmo passo em que ele encostava: o chute do gol sem preparo.
    // (a bola alta — o cabeceio, o voleio — não espera: ela não fica parada no ar)
    if (chegou && co.preparoDoCorpo && !co.semAgendaNoAr && co.bola.h < 0.6 && (armado >= 0 || !co.dono || co.dono === de)) {
      if (armado < 0) { armado = co.t; co.chuteNoPe = { de, em: co.t + PREPARO_DO_PE_S }; }
      if (co.t - armado < PREPARO_DO_PE_S - 1e-6) { co.encenandoAte = Math.max(co.encenandoAte, co.t + 0.6); co.depois(0.1, () => tenta(esperou + 0.1)); return; }
    }
    if (chegou || (!esperaNoGol && esperou >= limite + (co.cobrancaPendente ? 1.5 : 0) + (co.comHora() ? 0 : 1.6))) { if (co.chuteNoPe?.de === de) co.chuteNoPe = null; chuta(); return; }
    const alvo = co.voo ? { x: co.voo.x1, z: co.voo.z1 } : { x: co.bola.x, z: co.bola.z };
    de.alvo = { ...alvo };
    de.vmax = Math.max(de.vmax, Math.min(co.sprint(), 8));
    co.depois(0.1, () => tenta(esperou + 0.1));
  };
  tenta(0);
}

/** A falta armada espera todos no lugar (quem defende a 9 m, cada um no seu ponto) — no máximo `max` s a mais. */
function quandoPronta(co: Coreografo, faz: () => void, max = 0.8): void {
  // Enquanto a cobrança espera, o toque seguinte (o cabeceio do cruzamento) espera junto (noPe).
  co.cobrancaPendente = true;
  // (B7, 08/12: com a pressão de 2–3 em cima da bola, quem defende ainda está saindo do raio quando o prazo acaba —
  // a cobrança espera até 1 s a mais por ele, como a falta da posse em jogadaReal.faltaMarcada; régua F1)
  const cb = co.cobranca;
  const naDistancia = () => !cb || !co.corpos.some((c) => c.f.lado !== cb.lado && c.f.slot !== 'gol' && !co.expulsos.has(c)
    && Math.hypot(c.x - co.bola.x, c.z - co.bola.z) < 8);
  const tenta = (esperou: number) => {
    if ((co.faltaPronta() || esperou >= max) && (naDistancia() || esperou >= max + 1.6)) { co.cobrancaPendente = false; faz(); }
    else co.depois(0.1, () => tenta(esperou + 0.1));
  };
  tenta(0);
}

/** A corrida do cobrador: sai de onde tomou distância e bate quando chega na bola (no máximo 0,6 s). */
function correrPraBola(co: Coreografo, de: Corpo, bate: () => void): void {
  co.miraManual = { c: de, x: de.f.lado === 'home' ? C : 0, z: L / 2, ate: co.t + 1 };
  const tenta = (esperou: number) => {
    if (Math.hypot(de.x - co.bola.x, de.z - co.bola.z) <= 1.1 || esperou >= 0.6) { bate(); return; }
    de.alvo = { x: co.bola.x, z: co.bola.z };
    de.vmax = Math.max(de.vmax, 6);
    co.depois(0.1, () => tenta(esperou + 0.1));
  };
  tenta(0);
}

/**
 * O chute. Câmera lenta proporcional ao xG (chance clara ~0,35×, chute
 * difícil quase nada). No gol, o campo congela quando a bola entra.
 */
export function chutar(co: Coreografo, autor: Corpo, como: Desfecho, xg: number): void {
  const gx = autor.f.lado === 'home' ? C + 1.5 : -1.5;
  const goleiro = co.achar(autor.f.lado === 'home' ? 'away' : 'home', 'gol');
  let zAlvo = como === 'trave' ? L / 2 + 3.66 : como === 'fora' ? L / 2 + (co.rnd() < 0.5 ? -6 : 6) : L / 2 + (co.rnd() - 0.5) * 5;
  // GOLEIRO BATIDO (fundador 06/12, "tomou um gol que passou no corpo dele"): o gol vai pro canto LONGE do goleiro
  // (a trave fica a 3,66 m do meio) e ele só dá um passo (15% do caminho) — antes ele ia pro ponto exato da bola e a
  // bola entrava atravessando o corpo.
  const batido = como === 'gol' && goleiro && !co.semGoleiroBatido;
  if (batido) {
    // Onde a bola passa na PROFUNDIDADE do goleiro (ele sai da linha e fecha o ângulo): o canto escolhido tem que
    // deixar ≥ 1,7 m entre a bola e ele ali. Testa os dois lados, do mais aberto pro mais fechado; fica com o melhor.
    const g = goleiro!;
    const naProfundidade = (z: number) => {
      const k = Math.abs(gx - co.bola.x) > 0.5 ? lim((g.x - co.bola.x) / (gx - co.bola.x), 0, 1) : 1;
      return co.bola.z + (z - co.bola.z) * k;
    };
    const preferido = Math.abs(g.z - L / 2) > 0.3 ? -Math.sign(g.z - L / 2) : co.rnd() < 0.5 ? -1 : 1;
    let melhor = { z: L / 2 + preferido * 2.6, folga: -1 };
    for (const lado of [preferido, -preferido]) {
      for (const a of [2.2 + co.rnd() * 0.9, 3.1, 3.35]) {
        const z = L / 2 + lado * a;
        const folga = Math.abs(naProfundidade(z) - g.z);
        if (folga >= 1.7) { melhor = { z, folga }; break; }
        if (folga > melhor.folga) melhor = { z, folga };
      }
      if (melhor.folga >= 1.7) break;
    }
    zAlvo = melhor.z;
  }
  // INTELIGÊNCIA fase 1 (16/12): o chute ESPIRRA — o goleiro rebate, a bola volta da trave, o zagueiro bloqueia — e
  // quem o motor diz chega nela (o atacante: segunda bola; o zagueiro: afasta).
  const sobra = como !== 'gol' ? co.sobraDoLance : null;
  co.sobraDoLance = null;
  const bloqueio = sobra?.tipo === 'bloqueio';
  const bloqueador = bloqueio ? co.maisPerto(autor.f.lado === 'home' ? 'away' : 'home', co.bola.x + (gx - co.bola.x) * 0.3, co.bola.z + (L / 2 - co.bola.z) * 0.3, true) : null;
  let x1 = como === 'defesa' && goleiro ? goleiro.x : gx;
  // LEGACY 5 · F2 — A DEFESA NA LINHA DA BOLA. Pega: a bola vem no corpo dele (até 0,6 m pro lado) e ele fica nela. Voo:
  // a bola vai a 2,7–3,3 m dele, pro lado do gol mais aberto, e ele só dá o primeiro passo — o mergulho (3D) faz o resto
  // e a bola acaba na mão (ele segura: jeito 'mao').
  const defesa = como === 'defesa' && goleiro && !co.semDefesaNaLinha;
  const voo = defesa && co.defesaDeVoo;
  co.defesaDeVoo = false;

  let zDef = goleiro?.z ?? L / 2;
  let mergulhoAqui: { lado: number; frente: number } | null = null;
  if (defesa) {
    const g = goleiro!;
    const lado = Math.abs(g.z - L / 2) > 0.4 ? -Math.sign(g.z - L / 2) : co.rnd() < 0.5 ? -1 : 1;
    // (o clipe do mergulho leva o corpo pro lado sozinho, de frente pro campo: no contato a mão está a 1,95 m pro lado e
    // 1,1 m à frente num, 2,4 m e 0,75 m no outro — medido nos clipes; o 3D escolhe pelo lado: home com a bola em z menor
    // = defesaEsq)
    const esq = g.f.lado === 'home' ? lado < 0 : lado > 0;
    mergulhoAqui = voo ? { lado: lado * (esq ? 1.95 : 2.4), frente: esq ? 1.1 : 0.75 } : null;
    zDef = voo ? g.z + mergulhoAqui!.lado : g.z + (co.rnd() - 0.5) * 1.2;
    zDef = lim(zDef, L / 2 - 3.4, L / 2 + 3.4);
  }
  const z1 = lim(como === 'defesa' && goleiro ? zDef : zAlvo, 0, L);
  if (como === 'trave') x1 = autor.f.lado === 'home' ? C : 0;
  // (bloqueado: a bola morre no corpo do zagueiro que se jogou na frente, a 2–6 m de quem chutou)
  let bx1 = x1, bz1 = z1;
  if (bloqueio) {
    const d = Math.hypot(gx - co.bola.x, L / 2 - co.bola.z) || 1, k = Math.min(0.35, 5 / d);
    bx1 = co.bola.x + (gx - co.bola.x) * k; bz1 = co.bola.z + (L / 2 - co.bola.z) * k;
    if (bloqueador) { bloqueador.alvo = { x: bx1, z: bz1 }; bloqueador.vmax = Math.max(bloqueador.vmax, 7); }
  }
  if (goleiro && como !== 'fora') goleiro.alvo = defesa
    ? { x: goleiro.x, z: voo ? goleiro.z : zDef }
    : { x: goleiro.x, z: batido ? goleiro.z + (zAlvo - goleiro.z) * 0.35 : lim(zAlvo, L / 2 - 4, L / 2 + 4) };
  // ETAPA 6 (régua do goleiro, 07/12): batido e NA LINHA da bola (sem canto com folga: ângulo fechado, ou o goleiro
  // fora da área, desarmado ali mesmo), o passo de 15% na bola fechava o resto e ela passava raspando o corpo (−1 a −3
  // cm). Ele foi enganado: sai da linha da bola pro lado dele, até 2,3 m dela.
  if (batido && goleiro) {
    const ax = gx - co.bola.x, az = zAlvo - co.bola.z, n2 = ax * ax + az * az;
    const k = n2 > 1e-6 ? lim(((goleiro.x - co.bola.x) * ax + (goleiro.z - co.bola.z) * az) / n2, 0, 1) : 0;
    const px = co.bola.x + ax * k, pz = co.bola.z + az * k;
    const dx = goleiro.x - px, dz = goleiro.z - pz, dl = Math.hypot(dx, dz);
    if (dl < 2) {
      // a normal da reta, pro lado em que ele já está (na reta exata: pro centro do gol)
      let nx = -az, nz = ax; const nn = Math.hypot(nx, nz) || 1; nx /= nn; nz /= nn;
      if (dx * nx + dz * nz < 0 || (dl < 0.05 && Math.sign(nz) !== Math.sign(L / 2 - pz))) { nx = -nx; nz = -nz; }
      goleiro.alvo = { x: lim(px + nx * 2.3, 0.5, C - 0.5), z: lim(pz + nz * 2.3, 0.5, L - 0.5) };
      goleiro.vmax = Math.max(goleiro.vmax, 7);
    }
  }
  // A bola sai de onde está (no pé de quem chuta, ou chegando nele), no tempo que a distância pede.
  const voa = bloqueio ? 0.3 : Math.max(0.45, tempoDeVoo('chute', Math.hypot(x1 - co.bola.x, z1 - co.bola.z)));
  co.voo = bloqueio
    ? { x0: co.bola.x, z0: co.bola.z, x1: bx1, z1: bz1, t: 0, dur: voa, altura: 0.5, para: null, de: autor, chute: true, fixo: true }
    : { x0: co.bola.x, z0: co.bola.z, x1, z1, t: 0, dur: voa, altura: 0.9, para: como === 'defesa' ? (goleiro ?? null) : null, de: autor, chute: true };
  // (LEGACY 5 · F2: a defesa chega na altura das mãos — a pega no peito, o voo a meia altura; antes pousava no chão e
  // a bola "na mão" subia do pé dele depois)
  if (defesa) co.voo.h1 = voo ? 0.85 + co.rnd() * 0.45 : 0.9 + co.rnd() * 0.35;
  if (voo && goleiro) {
    // (o voo do 2D acompanha o mergulho do 3D: nos últimos 0,4 s ele vai até a bola — chega nela no pouso)
    // (o 2D NÃO anda: o clipe do mergulho já leva o corpo até a bola; ela cai com ele, no chão, e ele levanta com ela)
    co.voo.mergulho = mergulhoAqui ?? { lado: zDef - goleiro.z, frente: 1 };
    const g = goleiro;
    co.depois(voa + 0.45, () => { if (co.dono === g && !co.voo) co.bola = { ...co.bola, h: 0.25 }; });
  }
  co.dono = null;
  co.lento = { desde: co.t - 0.25, ate: co.t + voa + 0.15, fator: lim(1 - xg * 1.45, 0.32, 1) };
  // Etapa 6: a jogada encadeada pode chegar ao chute depois da janela contada — a câmera de cinema fica até a bola chegar.
  if (co.cinemaAte > co.t - 2) co.cinemaAte = Math.max(co.cinemaAte, co.t + voa + 1.2);
  // Defesa encaixada: o goleiro fica com a bola NA MÃO — a reposição dele sai lançada ou no chutão (3D).
  if (como === 'defesa' && goleiro && !sobra) co.jeito(goleiro, 'mao', voa + 8);
  if (sobra) {
    const rec = sobra.com ? co.corpos.find((c) => c.f.id === sobra.com && !co.expulsos.has(c)) ?? null : null;
    // onde ela cai: do impacto rumo a quem chega nela — o rebote fica na pequena área/marca do pênalti, a trave e o
    // bloqueio voltam pra entrada da área
    const ix = bloqueio ? bx1 : x1, iz = bloqueio ? bz1 : z1, dirG = autor.f.lado === 'home' ? 1 : -1;
    const longe = sobra.tipo === 'rebote' ? 8 : 12;
    const p = rec ? { x: ix + (rec.x - ix) * Math.min(0.8, longe / (Math.hypot(rec.x - ix, rec.z - iz) || 1)), z: iz + (rec.z - iz) * Math.min(0.8, longe / (Math.hypot(rec.x - ix, rec.z - iz) || 1)) }
      : { x: ix - dirG * longe, z: iz + (L / 2 - iz) * 0.4 };
    p.x = lim(p.x, 2, C - 2); p.z = lim(p.z, 2, L - 2);
    if (rec) { rec.alvo = { x: p.x, z: p.z }; rec.vmax = Math.max(rec.vmax, 7); co.envolvidos?.add(rec); }
    co.depois(voa + (sobra.tipo === 'rebote' ? 0.15 : 0.02), () => {
      const de = sobra.tipo === 'rebote' ? goleiro : sobra.tipo === 'bloqueio' ? bloqueador : null;
      co.voo = null; co.dono = null;
      const m = Math.hypot(p.x - co.bola.x, p.z - co.bola.z);
      co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: p.x, z1: p.z, t: 0, dur: lim(m / 12, 0.4, 1.1), altura: sobra.tipo === 'bloqueio' ? 0.4 : 1.2, para: rec, fixo: true }, de, Infinity);
      co.posse = rec?.f.lado ?? co.posse;
      co.sobraNoLanceEm = co.t;
      co.subtiposVistos.set('sobra_lance', (co.subtiposVistos.get('sobra_lance') ?? 0) + 1);
      const txt = sobra.tipo === 'rebote' ? (sobra.ataque ? T('REBOTE!', 'REBOUND!') : T('REBOTE… A ZAGA AFASTA', 'REBOUND… CLEARED'))
        : sobra.tipo === 'trave' ? T('NA TRAVE… E A SOBRA!', 'OFF THE POST… LOOSE BALL!')
          : sobra.ataque ? T('BLOQUEADO! A SOBRA', 'BLOCKED! LOOSE BALL') : T('BLOQUEADO!', 'BLOCKED!');
      co.fita(txt, 0, 0, 1.4, true, rec ?? de ?? undefined);
      if (bloqueio) co.sons.push('roubada');
    });
  }
  // (LEGACY 5 · F4: o chute forte tem o estalo — a mesma força que escolhe o gesto no 3D)
  co.sons.push(forcaDoToque(co.bola.x, co.bola.z, x1, z1, true) >= CHUTE_FORTE_2D ? 'chuteForte' : 'chute');
  co.depois(voa, () => {
    if (como === 'gol') { co.congelarPedido = true; co.sons.push('gol'); }
    else if (como === 'trave') { co.sons.push('trave'); co.fita(T('NA TRAVE', 'OFF THE POST'), x1, z1, 1.4, true); }
    else if (como === 'defesa' && goleiro) { co.sons.push('defesa'); co.fita(T('DEFESA', 'SAVE'), 0, 0, 1.4, true, goleiro); }
  });
  co.depois(voa + 0.75, () => {
    if (goleiro) goleiro.alvo = null;
    if ((como === 'trave' || como === 'fora') && !sobra) {
      // Pra fora: tiro de meta — corte (a bola está fora de jogo) com a bola na marca; o goleiro vai até ela correndo
      // (13/12: com prazo 0,4 s ele entrava pelo corte e o 3D o via pular 6–9 m; a 1,6 s quem está perto chega à vista). Na trave: o
      // rebote fica com o goleiro, que vai buscá-la (a bola está em jogo).
      const g = co.achar(autor.f.lado === 'home' ? 'away' : 'home', 'gol');
      if (g && !co.festa) {
        co.voo = null; co.posse = g.f.lado;
        if (como === 'fora') {
          const marca = { x: g.f.lado === 'home' ? 5.5 : C - 5.5, z: L / 2 + (co.bola.z < L / 2 ? -8 : 8) };
          co.bola = { x: marca.x, z: marca.z, h: 0 }; co.pbola = { ...co.bola };
          co.montandoBolaParada = true;
          try { co.marcarCorte(); co.cobradorNaBola(g, marca, TELEPORTE_ANTIGO ? 0.4 : 1.6, g.f.lado); } finally { co.montandoBolaParada = false; }
          g.alvo = null;
        }
        co.dono = g;
      }
    }
    autor.alvo = null;
  });
}

/**
 * Pré-apito SEM cerimônia (pedido do fundador 10/10): o jogo abre com os dois
 * times já nas posições de saída, o atacante da casa na bola — contagem 3, 2, 1
 * (o palco mostra) e o apito. Nada de túnel nem de perfilar.
 */
export const CONTAGEM_S = 3;
export function entrarEmCampo(co: Coreografo): void {
  const atacante = co.achar('home', 'ata') ?? co.achar('home', 'mc1');
  if (atacante) co.saida.set(atacante, { x: C / 2 - 0.8, z: L / 2 });
  for (const c of co.corpos) {
    const s = co.saida.get(c);
    if (!s) continue;
    c.x = c.px = s.x; c.z = c.pz = s.z;
    c.vx = c.vz = 0;
    c.alvo = { ...s };
  }
  co.bola = { x: C / 2, z: L / 2, h: 0 };
  co.dono = atacante;
  co.preApito = { limite: co.t + CONTAGEM_S };
}
