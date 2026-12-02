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
import { bolaParadaDe, cronogramaDaCadeia, VEL_CONDUCAO, VEL_PONTE } from './cronograma';
import { montarBolaParada, soltarBolaParada } from './bolaParada';
import { C, L, PE_NA_BOLA, lim, type Corpo } from './fisica';
import type { Coreografo } from './coreografo';
import { L as T } from '@/i18n/L';

/** Teto da jogada de um gol (a comemoração da Partida Rápida some em 5 s). */
const GOL_MAX_S = 4.2;
export type Desfecho = 'gol' | 'defesa' | 'trave' | 'fora';

const desfechoDe = (ev: MatchPlanEvent): Desfecho => {
  const k = ev.kind.replace(/_(home|away)$/, '');
  return k === 'save' ? 'defesa' : k === 'woodwork' ? 'trave' : k === 'goal' ? 'gol' : 'fora';
};
const grande = (ev: MatchPlanEvent) => ev.weight_tier === 'big' || ev.weight_tier === 'epic';

export function encenarLance(co: Coreografo, ev: MatchPlanEvent): void {
  // EXPULSÃO (Fase 3): o vermelho aparece em quem foi expulso e ele sai de campo; o time se reorganiza.
  if (ev.kind.startsWith('red_') && !ev.cadeia?.acoes.length) {
    const quem = co.corpos.find((c) => c.f.id === ev.actor_id);
    if (quem) {
      co.fita(T('VERMELHO!', 'RED CARD!'), 0, 0, 2.2, true, quem);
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
    const total = encenarCadeia(co, ev.cadeia, ev.actor_side, desfechoDe(ev), ev.xg ?? 0.1, Infinity, cobranca >= 0 ? cobranca : undefined, ev.actor_id);
    if (grande(ev) || ev.cadeia.finalizacao || base === 'penalty') co.cinemaAte = co.t + total + 1.2;
    // CARTÃO: a falta acontece no campo e o cartão aparece em quem derrubou.
    if (base === 'yellow' || base === 'red') {
      const i = ev.cadeia.acoes.findIndex((a) => a.t === 'falta');
      const t = i >= 0 ? cronogramaDaCadeia(ev.cadeia).tempos[i]! : null;
      const quem = co.corpos.find((c) => c.f.id === ev.actor_id);
      if (t && quem) co.depois(t.ini + t.dur + 0.5, () => {
        co.fita(base === 'red' ? T('VERMELHO!', 'RED CARD!') : T('AMARELO', 'YELLOW'), 0, 0, 2, base === 'red', quem);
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
    co.depois(1.5, () => chutar(co, autor, desfechoDe(ev), ev.xg ?? 0.1));
    if (grande(ev)) co.cinemaAte = co.t + 2.8;
  }
}

export function encenarGol(co: Coreografo, lado: 'home' | 'away', actorId?: string, cadeia?: CadeiaDeLance, xg = 0.4): void {
  co.cinemaAte = co.t + GOL_MAX_S + 2;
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
    if (autor) co.depois(fim + 0.7, () => comemorar(co, autor, lado));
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
  const dc = Math.hypot(canto.x - autor.x, canto.z - autor.z) || 1, kc = Math.min(1, 17 / dc);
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
  const acoes = ate !== undefined ? cad.acoes.slice(0, ate) : cad.acoes;
  const crono = cronogramaDaCadeia({ ...cad, acoes: cad.acoes });
  const escala = Math.min(1, maxDur / crono.total);
  const tempos = crono.tempos.map((t) => ({ ini: t.ini * escala, dur: t.dur * escala, prep: t.prep }));
  // Quem não chega ao ponto dele no meio do lance dá o lugar a quem chega (trocasDoLance). Só no lance com hora (o gol
  // gravado): fora dele, a jogada já espera quem toca.
  if (desfecho === 'gol') troca = trocasDoLance(co, cad, lado, tempos, 0, autorId);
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
  acoes.forEach((ac, i) => {
    const passo = tempos[i]!.dur;
    co.depois(tempos[i]!.ini, () => {
      const de = por(ac.de), para = por(ac.para);
      // Fase 10: a skill com nome aparece no trilho na hora da ação.
      if (ac.skill && de) co.registrarSkill(ac.skill, ac.skill_nota ?? 0, de);
      switch (ac.t) {
        case 'passe': case 'lancamento': case 'cruzamento': case 'escanteio': {
          const alto = ac.t === 'lancamento' || ac.t === 'cruzamento' || ac.t === 'escanteio';
          // Escanteio: o cobrador já correu até a bandeirinha na preparação
          // (só se ele não chegou — preparação curta demais — vai direto pra lá).
          if (para) co.correr(para, { x: ac.x, z: ac.z }, passo);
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
            co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: ac.x, z1: ac.z, t: 0, dur: passo * 0.9, altura: alto ? 2.6 : 0.3, para, fixo: true }, de, parada ? PE_NA_BOLA : co.gravando ? Infinity : PE_NA_BOLA, parada ? 0.7 : 0.8);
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
          if (de) co.fita(T('DRIBLE', 'DRIBBLE'), 0, 0, 1.3, false, de);
          if (para) { para.alvo = { x: co.bola.x, z: co.bola.z }; co.depois(passo * 0.6, () => { para.alvo = { x: para.x + (lado === 'home' ? -2.5 : 2.5), z: para.z + 1.5 }; }); }
          break;
        case 'desarme':
          if (de && para) {
            de.alvo = { x: para.x, z: para.z }; co.dono = para;
            co.depois(passo * 0.7, () => { co.dono = de; de.alvo = { x: ac.x, z: ac.z }; co.gesto(de, 'desarme'); co.sons.push('roubada'); co.fita(T('ROUBOU!', 'WON IT!'), 0, 0, 1.4, true, de); });
          }
          break;
        case 'falta':
          if (de) { de.alvo = { x: ac.x, z: ac.z }; co.depois(passo * 0.6, () => { co.sons.push('apito'); co.gesto(de, 'falta'); co.gesto(para, 'tombo'); co.fita(T('FALTA', 'FOUL'), ac.x, ac.z, 1.3); co.depois(0.5, () => { if (de.alvo && Math.hypot(de.alvo.x - ac.x, de.alvo.z - ac.z) < 2) de.alvo = null; }); }); }
          break;
        case 'chute': case 'cabeceio': case 'cobranca':
          if (de && ac.t === 'cobranca') co.jeito(de, 'cobranca', 4);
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
  co.depois(total + 1.4, () => {
    for (const c of envolvidos) { c.alvo = null; co.passoNormal(c); }
    for (const [c, v] of vmaxOriginal) c.vmax = v;
    co.lanceDeGol = false;
    soltarBolaParada(co);
    if (!co.festa) co.envolvidos = null;
  });
  return total;
}

/**
 * NINGUÉM CHUTA A BOLA NO AR (27/11): se ela ainda vem voando (o passe que serve o chute), quem chuta vai ao
 * encontro e bate quando ela POUSA (de primeira). No máximo 1,3 s — o chute inteiro (câmera lenta, gol) vai junto.
 * O lance tem tempo contado (a câmera de cinema, o relógio): aqui não se espera ninguém ANDAR até a bola.
 */
function noPe(co: Coreografo, de: Corpo, chuta: () => void, limite = 1.3): void {
  // O corpo dele já vira pro gol enquanto a bola chega (corpo.ts): o chute sai de frente.
  co.miraManual = { c: de, x: de.f.lado === 'home' ? C : 0, z: L / 2, ate: co.t + limite + 0.3 };
  let rolou = false;
  const tenta = (esperou: number) => {
    const d = Math.hypot(de.x - co.bola.x, de.z - co.bola.z);
    // A BOLA VAI A QUEM CHUTA (27/11, 2ª bateria: o chute saía de um gramado vazio, com o autor a 10 m): se um
    // companheiro ficou com ela, ele rola pro autor, que bate de primeira — em vez de a bola sair sozinha.
    if (!co.comHora() && !rolou && !co.voo && !co.vooEspera && d > 2.5 && esperou >= 0.2) {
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
    const longe = !co.comHora() && d > 1.5 && (esperou < (rolou ? 2.4 : 1.4) || (esperou < 2.8 && co.tempoAte(de, co.bola) <= 1.4));
    if (longe) co.encenandoAte = Math.max(co.encenandoAte, co.t + 0.6);
    const chegou = !co.voo && !co.vooEspera && !co.cobrancaPendente && !longe;
    // (a falta cruzada ainda não saiu: espera mais — senão o cabeceio saía do lugar da falta, a 29 m do gol)
    if (chegou || esperou >= limite + (co.cobrancaPendente ? 1.5 : 0) + (co.comHora() ? 0 : 1.6)) { chuta(); return; }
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
  const tenta = (esperou: number) => {
    if (co.faltaPronta() || esperou >= max) { co.cobrancaPendente = false; faz(); }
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
  const zAlvo = como === 'trave' ? L / 2 + 3.66 : como === 'fora' ? L / 2 + (co.rnd() < 0.5 ? -6 : 6) : L / 2 + (co.rnd() - 0.5) * 5;
  let x1 = como === 'defesa' && goleiro ? goleiro.x : gx;
  const z1 = lim(como === 'defesa' && goleiro ? goleiro.z : zAlvo, 0, L);
  if (como === 'trave') x1 = autor.f.lado === 'home' ? C : 0;
  if (goleiro && como !== 'fora') goleiro.alvo = { x: goleiro.x, z: lim(zAlvo, L / 2 - 4, L / 2 + 4) };
  // A bola sai de onde está (no pé de quem chuta, ou chegando nele), no tempo que a distância pede.
  const voa = Math.max(0.45, Math.hypot(x1 - co.bola.x, z1 - co.bola.z) / 40);
  co.voo = { x0: co.bola.x, z0: co.bola.z, x1, z1, t: 0, dur: voa, altura: 0.9, para: como === 'defesa' ? (goleiro ?? null) : null, de: autor, chute: true };
  co.dono = null;
  co.lento = { desde: co.t - 0.25, ate: co.t + voa + 0.15, fator: lim(1 - xg * 1.45, 0.32, 1) };
  // Defesa encaixada: o goleiro fica com a bola NA MÃO — a reposição dele sai lançada ou no chutão (3D).
  if (como === 'defesa' && goleiro) co.jeito(goleiro, 'mao', voa + 8);
  co.sons.push('chute');
  co.depois(voa, () => {
    if (como === 'gol') { co.congelarPedido = true; co.sons.push('gol'); }
    else if (como === 'trave') { co.sons.push('trave'); co.fita(T('NA TRAVE', 'OFF THE POST'), x1, z1, 1.4, true); }
    else if (como === 'defesa' && goleiro) { co.sons.push('defesa'); co.fita(T('DEFESA', 'SAVE'), 0, 0, 1.4, true, goleiro); }
  });
  co.depois(voa + 0.75, () => {
    if (goleiro) goleiro.alvo = null;
    if (como === 'trave' || como === 'fora') {
      // Pra fora: tiro de meta — corte (a bola está fora de jogo) com a bola na marca e o goleiro nela. Na trave: o
      // rebote fica com o goleiro, que vai buscá-la (a bola está em jogo).
      const g = co.achar(autor.f.lado === 'home' ? 'away' : 'home', 'gol');
      if (g && !co.festa) {
        co.voo = null; co.posse = g.f.lado;
        if (como === 'fora') {
          const marca = { x: g.f.lado === 'home' ? 5.5 : C - 5.5, z: L / 2 + (co.bola.z < L / 2 ? -8 : 8) };
          co.bola = { x: marca.x, z: marca.z, h: 0 }; co.pbola = { ...co.bola };
          co.montandoBolaParada = true;
          try { co.marcarCorte(); co.cobradorNaBola(g, marca, 0.4, g.f.lado); } finally { co.montandoBolaParada = false; }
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
