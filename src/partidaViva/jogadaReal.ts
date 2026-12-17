/**
 * PARTIDA VIVA — o campo encena a VERDADE entre os lances (Fase 2 do Motor de
 * Posses, docs/MOTOR-DE-POSSES.md).
 *
 * Antes, entre os lances, o campo inventava o jogo: todo passe acertava, a
 * pressão nunca desarmava e lateral, tiro de meta e impedimento eram sorteados
 * (`jogoAmbiente.ts`). Agora o motor manda a posse de cada minuto (`jogada`) e
 * o campo toca ESSA posse:
 *   - as ações reais, nos pés de quem fez, com a bola perdida onde foi perdida
 *     (passe interceptado, drible desarmado, condução roubada);
 *   - o reinício que ACONTECEU (lateral, tiro de meta, impedimento, falta) — e
 *     só ele;
 *   - comprimida quando o minuto é curto (modo Lances): toca o FIM da posse,
 *     o que leva ao que vem depois; o começo é o que o relógio pulou.
 *
 * Nada aqui sorteia: o filme (Fase 6) continua idêntico entregando os mesmos
 * quadros nos mesmos passos.
 */
import type { AcaoDaJogada, JogadaDoPlano } from '@/match/quickPlanTypes';
import { BOLA_PERTO, C, L, PE_NA_BOLA, lim, type Corpo } from './fisica';
import type { Coreografo } from './coreografo';
import { RAIO_DO_CONTATO } from './coreografo';
import { lateral, tiroDeMeta } from './jogoAmbiente';
import { armarFalta, jeitoDaFalta } from './bolaParada';
import { L as T } from '@/i18n/L';
import { tempoDeVoo } from './cronograma';
import { CORRIDA_ANTES_S, SEM_INTEL_CAMPO, armarCorridas, noTercoFinal, rotuloDaSobra } from './corridas';

import { PREPARO_DO_REINICIO, SO_EM_LANCE, espacoDaAcao, fatorDoMinuto } from './ritmo';

const VOA = new Set(['passe', 'lancamento', 'cruzamento']);
const CORRE = new Set(['conducao', 'drible']);
/** Jogada combinada: 'tabela' é do plano (o motor a jogou); 'triangulo' é o terceiro homem que o campo põe num passe longo. */
type Combinada = 'triangulo' | 'tabela';

/** Duração natural de uma ação (s), pela distância — a mesma régua do cronograma dos lances. */
export function duracaoDaAcao(ac: AcaoDaJogada, de: { x: number; z: number }): number {
  const dist = Math.hypot(ac.x - de.x, ac.z - de.z);
  // Etapa 4: velocidade de futebol, pela distância — passe e cruzamento 12–24 m/s, lançamento 16–28. Sem o mínimo de
  // 0,35 s (o toque curto ficava lento) nem o máximo de 1,1 s (o lançamento de 40 m saía a 36 m/s).
  if (VOA.has(ac.t)) return tempoDeVoo(ac.t, dist);
  if (CORRE.has(ac.t)) return lim(dist / 8, 0.6, 2.4);
  return 0.6;
}

/** Quanto tempo de reinício cada tipo pede antes das ações (s). */
const PREPARO = PREPARO_DO_REINICIO;

/**
 * As ações que cabem no tempo: o FIM da posse (o que leva ao que vem depois).
 * O desarme do começo (a roubada) fica sempre — é ele que conta quem pegou a bola.
 */
export function cortarParaCaber(acoes: readonly AcaoDaJogada[], tempo: number, _inicio?: { x: number; z: number }): AcaoDaJogada[] {
  const jogaveis = acoes.filter((a) => !SO_EM_LANCE.has(a.t));
  if (!jogaveis.length) return [];
  const roubada = jogaveis[0]!.t === 'desarme' ? [jogaveis[0]!] : [];
  const resto = roubada.length ? jogaveis.slice(1) : jogaveis;
  const out: AcaoDaJogada[] = [];
  let usado = roubada.length ? 0.6 : 0;
  for (let i = resto.length - 1; i >= 0; i--) {
    // (a bola sai de onde a ação anterior a deixou; a 1ª, de onde ela está)
    const d = espacoDaAcao(resto[i]!, i > 0 ? resto[i - 1]! : _inicio ?? null);
    if (out.length && usado + d > tempo) break;
    out.unshift(resto[i]!);
    usado += d;
  }
  return [...roubada, ...out];
}

const ladoDe = (j: JogadaDoPlano): 'home' | 'away' => (j.lado === 'h' ? 'home' : 'away');

/**
 * A posse do minuto chegou. Cancela o que sobrou da anterior e toca esta.
 * Lance do plano em cena ou bola parada montada: a posse muda em silêncio.
 */
/** F7 ciclo 3: a partir daqui o portador da posse sem ações está longe demais pra "ficar com a bola" (quem vai é o mais perto). */
const PORTADOR_LONGE_M = 15;
const SEM_PORTADOR_PERTO = typeof process !== 'undefined' && !!process.env?.SEM_PORTADOR_PERTO;
/** Estudo da cronologia (15/12): acima disto a bola não vai sozinha até o lugar da falta (`BOLA_SOZINHA=1` = antes). */
const BOLA_SOZINHA_MAX_M = 20;
const PASSE_COMPRIMIDO = typeof process !== 'undefined' && !!process.env?.PASSE_COMPRIMIDO;
const BOLA_SOZINHA = typeof process !== 'undefined' && !!process.env?.BOLA_SOZINHA;

export function tocarJogada(co: Coreografo, j: JogadaDoPlano, adiada = false, faltaCobrada = false, parte = false): void {
  const lado = ladoDe(j);
  // PARTE DO MINUTO (Etapa 3): a 2ª/3ª posse de um minuto com várias não mede o relógio nem reinicia a chegada do minuto.
  if (parte) adiada = true;
  // Quanto dura um minuto na tela agora (média das chegadas): é o orçamento da jogada.
  // O relógio agora varia com a jogada (ritmo.ts): mede-se o minuto-BASE (o que passou ÷ o fator da jogada anterior).
  // (pré-roll do diretor, Etapa 5: o orçamento veio dado — não mede o relógio, e o minuto seguinte não mede por ele)
  const explicito = co.orcamentoDe.get(j);
  if (explicito != null) co.jogadaChegouEm = -1;
  else if (adiada) { /* a posse que esperou a cena: o relógio já foi medido quando ela chegou */ } else if (co.jogadaChegouEm >= 0) {
    const passou = lim((co.t - co.jogadaChegouEm) / co.fatorDaJogada, 0.5, 4);
    co.minutoNaTela = co.minutoNaTela < 0 ? passou : co.minutoNaTela * 0.6 + passou * 0.4;
  }
  if (!parte && explicito == null) {
    co.jogadaChegouEm = co.t;
    co.fatorDaJogada = fatorDoMinuto(j);
  }
  // A fase do time (Etapa 2): o campo lê a do motor em vez de adivinhar (forma.ts, tetoDoEsforco).
  co.faseDoPlano = j.fase ? { ataca: lado, comBola: j.fase[0], semBola: j.fase[1], desde: co.t } : null;
  // A FALTA da posse anterior ainda está sendo armada (todos indo pro lugar): esta posse espera a cobrança sair —
  // senão o minuto seguinte atropelava a bola parada no meio (27/11: a barreira nunca se formava).
  if (co.cobranca?.tipo === 'falta' && co.t < co.reinicioAte && !co.posicionados.size && !co.festa) {
    co.jogadaPendente = j;
    co.depois(co.reinicioAte - co.t + 0.15, () => { if (co.jogadaPendente === j) tocarJogada(co, j, true, false, parte); });
    return;
  }
  co.jogadaPendente = null;
  co.jogadaSeq++;
  co.ultimaAcaoFeita = !j.acoes.length;
  for (const c of co.jogadaAlvos) c.alvo = null;
  co.jogadaAlvos.clear();
  co.corredores.clear();
  if (co.t < co.encenandoAte || co.posicionados.size || co.festa) {
    co.posse = lado;
    // CRONOLOGIA (26/11): a posse não some quando o lance anterior ainda está em cena — ela ESPERA a cena acabar
    // e é contada logo depois (comprimida no que sobrar do minuto). Sumida, a bola ficava lá atrás e o lance
    // seguinte tinha de atravessar o campo inteiro pra começar.
    const falta = co.encenandoAte - co.t;
    if (!adiada && !co.festa && Number.isFinite(falta) && falta > 0 && falta < 4) {
      const seq = co.jogadaSeq;
      co.depois(falta + 0.05, () => { if (seq === co.jogadaSeq && !co.posicionados.size && !co.festa) tocarJogada(co, j, true, false, parte); });
    }
    return;
  }

  // (só agora: a posse que espera o lance em cena não apaga a mira dos toques do lance)
  co.mirasAgendadas = [];
  co.passesAgendados = [];
  const seq = co.jogadaSeq;
  const vale = () => seq === co.jogadaSeq;
  const por = (id: string | null | undefined) => (id ? co.corpos.find((c) => c.f.id === id) ?? null : null);
  // (com várias posses no minuto, cada uma fica com a fração dela do minuto: `fracaoDaJogada`, posta pelo coreógrafo)
  // (com um lance no minuto seguinte, a posse acaba com folga: a última ação tem de chegar antes dele — Etapa 3.2)
  const orcamento = explicito != null ? explicito * 0.97
    : (co.minutoNaTela < 0 ? 1.1 : co.minutoNaTela) * co.fatorDaJogada * co.fracaoDaJogada * (co.lanceQueVem ? 0.7 : 0.92);

  // 1) O reinício que aconteceu (só ele).
  let t0 = co.voo ? Math.max(0, co.voo.dur - co.voo.t) : 0;
  const prep = PREPARO[j.inicio] ?? 0;
  const primeira = j.acoes.find((a) => !SO_EM_LANCE.has(a.t));
  if (prep && primeira && co.reinicioAte <= co.t && !faltaCobrada) {
    co.voo = null;
    // A falta para o jogo até todos estarem no lugar; a posse segue DEPOIS da cobrança (tocarJogada de novo).
    if (j.inicio === 'falta') { faltaMarcada(co, lado, por(primeira.de), primeira, vale, () => tocarJogada(co, j, true, true)); co.posse = lado; return; }
    if (j.inicio === 'lateral') lateral(co, lado, true);
    else if (j.inicio === 'tiro_meta') tiroDeMeta(co, lado, true);
    else if (j.inicio === 'impedimento') impedimentoMarcado(co, lado, primeira, vale);
    t0 = Math.max(t0, co.reinicioAte - co.t);
  }
  co.posse = lado;
  if (!j.acoes.length) {
    const p = j.portador ? por(j.portador.id) : null;
    // (F7 ciclo 3: o portador do plano a 80 m da bola não "fica com ela" de longe — a bola ficava parada no chão, sem
    // ninguém, enquanto ele atravessava o campo. Longe, quem vai nela é o mais perto do time; o portador segue na forma.)
    if (p && co.dono !== p && !co.voo) {
      const longe = Math.hypot(p.x - co.bola.x, p.z - co.bola.z) > PORTADOR_LONGE_M;
      if (!longe || SEM_PORTADOR_PERTO) co.dono = p;
      else co.dono = null;
    }
    return;
  }

  // 2) As ações, comprimidas pro tempo do minuto.
  // (a retomada — Etapa 6 — é encenada mesmo passando do orçamento: o corte abaixo tira ações do começo pra caber. Só
  // não é quando a posse já não tem tempo nenhum — a bola de antes ainda no ar —: aí quem começa a posse vai direto.)
  const tetoDaRetomada = orcamento - t0 >= 0.6 ? Infinity : 0;
  const precisaRetomar = (c: Corpo) => comRival(co, c.f.lado) || (!co.dono && !prep);
  let acoes = cortarParaCaber(j.acoes, Math.max(0.6, orcamento - t0), co.bola);
  // (o corte não via o toque de abertura — a bola até quem faz a 1ª ação — e a posse passava do minuto: a próxima a
  // cortava antes do fim. Conta tudo como vai tocar e tira do começo até caber.)
  const tocaEm = (lista: AcaoDaJogada[]): number => {
    let s = 0;
    let o = { x: co.bola.x, z: co.bola.z };
    const a0 = lista[0];
    const d0 = a0 && a0.t !== 'desarme' ? por(a0.de) : null;
    if (d0 && co.dono && co.dono !== d0 && co.dono.f.lado === d0.f.lado) s += duracaoDaAcao({ ...a0!, x: d0.x, z: d0.z }, o);
    else if (d0 && (comRival(co, d0.f.lado) || !co.dono)) s += (precisaRetomar(d0) ? planoDaRetomada(co, lado, d0, a0!, tetoDaRetomada)?.dur : null) ?? 0.6;
    for (const ac of lista) { s += espacoDaAcao(ac, o); o = { x: ac.x, z: ac.z }; }
    return s;
  };
  while (acoes.length > 1 && tocaEm(acoes) > Math.max(0.6, orcamento - t0) + 0.2) acoes = acoes[0]!.t === 'desarme' && acoes.length > 2 ? [acoes[0]!, ...acoes.slice(2)] : acoes.slice(1);
  let t = t0;
  let onde = { x: co.bola.x, z: co.bola.z };
  // Ponte: a 1ª ação é de alguém do mesmo time que não está com a bola — ela chega nele
  // (é o pedaço da posse que o relógio pulou), sem teleporte.
  const abre = acoes[0];
  const de0 = abre && abre.t !== 'desarme' ? por(abre.de) : null;
  // INTELIGÊNCIA fase 1 (16/12): a posse nasceu de uma SEGUNDA BOLA (rebote, trave, bloqueio, corte, soco) — a bola
  // espirra de onde está (a luva, a trave, o corpo do zagueiro) rumo a quem o motor diz que a pegou, e ele vai nela.
  let sobraFeita = false;
  // (se a bola já espirrou no lance do chute — encenacao.chutar —, ele só vai nela: nada de espirrar de novo)
  if (!SEM_INTEL_CAMPO && j.inicio === 'sobra' && de0 && !co.voo && !co.expulsos.has(de0) && co.t - co.sobraNoLanceEm > 8) {
    const m0 = Math.hypot(de0.x - co.bola.x, de0.z - co.bola.z);
    const k = m0 > 0.5 ? Math.min(0.8, 14 / m0) : 0;
    const p = { x: lim(co.bola.x + (de0.x - co.bola.x) * k, 1, C - 1), z: lim(co.bola.z + (de0.z - co.bola.z) * k, 1, L - 1) };
    const m = Math.hypot(p.x - co.bola.x, p.z - co.bola.z);
    const quem = co.dono;
    const voa = lim(m / 13, 0.35, 1.0);
    co.dono = null; co.vooEspera = null;
    seguir(co, de0, p);
    co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: p.x, z1: p.z, t: 0, dur: voa, altura: j.sb === 'trave' || j.sb === 'soco' ? 1.4 : 0.5, para: de0, fixo: true }, quem, Infinity);
    co.sons.push('roubada');
    co.fita(rotuloDaSobra(j.sb), 0, 0, 1.3, true, de0);
    co.subtiposVistos.set('sobra', (co.subtiposVistos.get('sobra') ?? 0) + 1);
    t += lim(Math.max(voa, co.tempoAte(de0, p)), 0.4, 1.6);
    sobraFeita = true;
  }
  const retomada = !sobraFeita && de0 && precisaRetomar(de0) ? planoDaRetomada(co, lado, de0, abre!, tetoDaRetomada) : null;
  if (!sobraFeita && abre && abre.t !== 'desarme') {
    const de = por(abre.de);
    if (de && co.dono && co.dono !== de && co.dono.f.lado === de.f.lado) {
      const dur = duracaoDaAcao({ ...abre, x: de.x, z: de.z }, onde);
      co.mirasAgendadas.push({ em: co.t + t, de: co.dono, para: de, x: de.x, z: de.z });
      co.depois(t, () => { if (vale() && !co.voo) { co.passar(de, dur, 0.3); co.sons.push('passe'); } });
      t += dur;
    } else if (de && retomada) {
      // A bola estava com o rival (ou solta, fora de um reinício): a RETOMADA é encenada antes do 1º toque (Etapa 6).
      t += retomar(co, lado, de, retomada, t, vale);
    } else if (de && (!co.dono || co.dono.f.lado !== de.f.lado)) {
      // A bola estava solta ou com o rival e a retomada não cabe: quem age primeiro vai buscá-la.
      seguir(co, de, onde);
      // Fica com ela quando CHEGA nela (antes, ganhava a bola a 20 m e ela rolava sozinha até ele).
      co.depois(t + 0.5, () => { if (vale() && !co.voo && Math.hypot(de.x - co.bola.x, de.z - co.bola.z) <= BOLA_PERTO) co.dono = de; });
      t += 0.6;
    }
  }
  let armouCorridas = false;
  for (let i = 0; i < acoes.length; i++) {
    const ac = acoes[i]!;
    const de = por(ac.de);
    const para = por(ac.para);
    if (!de) continue;
    const ponto = { x: ac.x, z: ac.z };
    // INTELIGÊNCIA fase 4 (16/12): a bola vai chegar no terço final — quem o motor mandou correr arranca antes (corridas.ts)
    if (!armouCorridas && j.corridas?.length && noTercoFinal(lado, ac.x)) {
      armouCorridas = true;
      const depoisDaqui = acoes.slice(i);
      armarCorridas(co, j.corridas, lado, t - CORRIDA_ANTES_S, vale, (c, p) => seguir(co, c, p), (id) => {
        const rec = depoisDaqui.find((a) => a.para === id && (a.t === 'passe' || a.t === 'lancamento' || a.t === 'cruzamento'));
        if (rec) return { x: rec.x, z: rec.z };
        const age = depoisDaqui.find((a) => a.de === id);
        const c = age ? por(id) : null;
        return c ? { x: c.x, z: c.z } : null; // (quem age mais adiante fica no lugar dele)
      });
    }
    const falhou = ac.ok === 0;
    // TABELA de verdade (motor, 24/11): A toca em B e B devolve pra A na frente — a fita sai na devolução.
    const antes = i > 0 ? acoes[i - 1]! : null;
    const tabela = !falhou && ac.t === 'passe' && !!antes && antes.t === 'passe' && antes.ok !== 0 && antes.de === ac.para && antes.para === ac.de
      && Math.abs(ac.x - antes.x) > 5;
    const comb: Combinada | null = !falhou && ac.t === 'passe' && para ? (tabela ? 'tabela' : 'triangulo') : null;
    const dur = espacoDaAcao(ac, onde);
    // Quem vai receber um passe se OFERECE antes: encurta até a distância de um toque (no máx. 12 m de corrida).
    if (!falhou && ac.t === 'passe' && para) {
      co.depois(Math.max(0, t - 1.6), () => {
        if (!vale()) return;
        const d = Math.hypot(de.x - para.x, de.z - para.z);
        if (d <= 14) return;
        const anda = Math.min(d - 12, 12) / d;
        seguir(co, para, { x: para.x + (de.x - para.x) * anda, z: para.z + (de.z - para.z) * anda });
      });
    }
    // O espaço que o MOTOR viu vira marcação no campo: solto = a defesa abre; marcado = um rival cola nele.
    if (ac.t === 'passe' && para && ac.e) {
      const e = ac.e;
      co.depois(Math.max(0, t - 3), () => { if (vale()) co.marcarEspaco(para, e, co.t + Math.min(3, t) + dur + 0.2); });
    }
    // LEGACY 5 · F1 (10/12): quem vai fazer a FALTA (ou dar o bote) sai atrás de quem conduz ANTES — o plano escolhe o
    // marcador da zona, que às vezes estava a 15–50 m (antes a vítima caía sozinha; com o contato exigido, ninguém caía:
    // 2 quedas em 25 faltas). Até 3,5 s antes ele vai cortando o caminho; na ação, o encontro.
    if ((ac.t === 'falta' || ac.t === 'desarme') && para && para.f.lado !== de.f.lado) {
      const ini = Math.max(0, t - 5);
      // (só se dá pra chegar: quem está longe demais segura a linha — correr à toa abria a defesa, régua 75% → 69%)
      co.depois(ini, () => { if (vale() && Math.hypot(de.x - para.x, de.z - para.z) <= de.vmax * (t - ini) * 0.8 + 2) co.perseguir(de, para, t - ini, false, true); });
    }
    // O corpo de quem vai tocar vira pro alvo antes da bola sair (corpo.ts: a "mira" do próximo passe).
    if (VOA.has(ac.t)) co.mirasAgendadas.push({ em: co.t + t, de, para: ac.t === 'passe' && !falhou ? para : null, x: ac.x, z: ac.z });
    // LEGACY BETA · FASE 4 (09/12): a construção que dá pra LER — cada subtipo do motor tem o seu desenho.
    if (!falhou && ac.st && para) encenarSubtipo(co, ac, acoes[i + 1] ?? null, de, para, t, vale);
    // ETAPA 3.2 no 2D: a ÚLTIMA ação antes de um lance leva a bola até onde o lance começa (lido na hora: o lance que
    // vem é avisado no mesmo quadro, depois da jogada).
    const ultima = i === acoes.length - 1;
    co.depois(t, () => {
      if (!vale()) return;
      const lv = ultima ? co.lanceQueVem : null;
      executar(co, ac, de, para, lv ? { x: lv.x, z: lv.z } : ponto, dur, falhou, vale, comb, !!lv);
      if (ultima) co.ultimaAcaoFeita = true;
    });
    t += dur;
    onde = ponto;
  }
  co.jogadaAte = co.t + t;
  co.proxToque = co.jogadaAte + 0.4;
}

/** ETAPA 6 — até quanto tempo de pique o nosso vai no rival que está com a bola e a toma (desarme); mais longe, o rival a perde. */
const RETOMA_NO_PIQUE_S = 1.2;
/** Na bola perdida, em quanto tempo de corrida o nosso a alcança (onde ela pousa). */
const BOLA_PERDIDA_S = 0.8;
/** Quanto o jogador que o plano diz ganha na escolha de quem recupera (s): o outro só vai se chega bem antes (cada ponte atrasa o contra-ataque). */
const PREFERENCIA_DO_PLANO_S = 2;

/** A bola está com o rival de `lado` — no pé dele, ou voando pra ele (o passe cortado ainda no ar). */
function comRival(co: Coreografo, lado: 'home' | 'away'): boolean {
  const c = co.dono ?? (co.voo?.para && !co.voo.chute ? co.voo.para : null);
  return !!c && c.f.lado !== lado;
}

/** Estudo da cronologia · B1 (15/12): `POSSE_SEM_DISPUTA=1` = antes (a bola errada ia pro rival onde ele estivesse, e o
 *  dono trocava de longe). */
/** B2 (estudo da cronologia): `LANCE_LONGE=1` = antes (a perda antes do lance não mirava onde o lance começa). */
const LANCE_LONGE = typeof process !== 'undefined' && !!process.env?.LANCE_LONGE;
const POSSE_SEM_DISPUTA = typeof process !== 'undefined' && !!process.env?.POSSE_SEM_DISPUTA;

/**
 * B1 — O PASSE ERRADO É CORTADO NO CAMINHO. O plano diz que o passe falhou e quem ficou com a bola (`preferido`); antes a
 * bola ia até ele onde ele estivesse — às vezes a 25–40 m, um passe para o rival. Aqui: o ponto do caminho da bola (de
 * `o` até `alvo`, em `dur` s) onde um rival chega antes dela. O do plano tem 0,5 s de preferência; ninguém chega → null.
 */
function corteNoCaminho(co: Coreografo, lado: 'home' | 'away', o: { x: number; z: number }, alvo: { x: number; z: number }, dur: number, preferido: Corpo | null, ini = 0.3): { c: Corpo; p: { x: number; z: number }; f: number; chega: number } | null {
  let melhor: { c: Corpo; p: { x: number; z: number }; f: number; chega: number } | null = null, folga = -Infinity;
  for (const c of co.corpos) {
    if (c.f.lado !== lado || co.expulsos.has(c) || c.f.slot === 'gol') continue;
    if (Math.min(Math.hypot(c.x - o.x, c.z - o.z), Math.hypot(c.x - alvo.x, c.z - alvo.z)) > 40) continue;
    for (let f = ini; f <= 1.0001; f += 0.05) {
      const p = { x: o.x + (alvo.x - o.x) * f, z: o.z + (alvo.z - o.z) * f };
      const k = dur * f - co.tempoAte(c, p) + (c === preferido ? 0.5 : 0);
      if (k > folga) { folga = k; melhor = { c, p, f, chega: co.tempoAte(c, p) }; }
    }
  }
  return melhor;
}

/** B1: a bola que ESCAPA de quem a tinha, rumo a quem a ganha — no máximo 8 m (mais que isso seria um passe pro rival):
 *  ele chega nela correndo. */
function escapa(co: Coreografo, quem: Corpo): { x: number; z: number } {
  const a = co.alcance(quem, co.bola, 0.7), dx = a.x - co.bola.x, dz = a.z - co.bola.z, d = Math.hypot(dx, dz);
  const k = d > 8 ? 8 / d : 1;
  return { x: lim(co.bola.x + dx * k, 1, C - 1), z: lim(co.bola.z + dz * k, 1, L - 1) };
}

interface Retomada { rec: Corpo; rival: Corpo | null; modo: 'desarme' | 'perdida' | 'solta'; ate: number; ponte: number; dur: number }

/**
 * ETAPA 6 — A RETOMADA NA TROCA DE POSSE. O plano termina uma posse com a bola no rival (o passe cortado fica com quem
 * cortou) e começa a próxima com o NOSSO time tocando — a recuperação acontece entre as duas e o motor não a conta.
 * Antes o 2D não a encenava: o 1º passe esperava o pé só 1,3 s (`ESPERA_COM_RIVAL_NA_BOLA_S`) e saía de 10–15 m da
 * bola, com o rival em cima dela (o maior resto de toque fantasma da Etapa 6). Agora:
 *  - quem chega primeiro (o do plano tem `PREFERENCIA_DO_PLANO_S` de preferência) vai na bola; com o rival nela e perto, DESARMA;
 *  - longe demais (> `RETOMA_NO_PIQUE_S`), o rival a PERDE — um toque dele que sai pro alcance do nosso;
 *  - quem recuperou não é quem começa a posse: toca pra ele (a ponte), e a posse segue do pé dele.
 * O placar não muda: a posse e as ações são as do plano; só a bola chega ao pé certo.
 */
function planoDaRetomada(co: Coreografo, lado: 'home' | 'away', de: Corpo, abre: AcaoDaJogada, teto = Infinity): Retomada | null {
  const bola = co.voo ? { x: co.voo.x1, z: co.voo.z1 } : { x: co.bola.x, z: co.bola.z };
  const d = (c: Corpo) => Math.hypot(c.x - bola.x, c.z - bola.z);
  const custo = (c: Corpo) => { const t = co.tempoAte(c, bola); return (t >= 2.5 ? 2.5 + d(c) / 8 : t) - (c === de ? PREFERENCIA_DO_PLANO_S : 0); };
  let rec = de, melhor = custo(de);
  for (const c of co.corpos) {
    if (c === de || c.f.lado !== lado || co.expulsos.has(c) || c.f.slot === 'gol') continue;
    const k = custo(c);
    if (k < melhor) { melhor = k; rec = c; }
  }
  const comEle = co.dono ?? (co.voo?.para && !co.voo.chute ? co.voo.para : null);
  const dono = comEle && comEle.f.lado !== lado && !co.expulsos.has(comEle) ? comEle : null;
  const rival = dono && (co.voo || d(dono) <= BOLA_PERTO) ? dono : null;
  const monta = (rec: Corpo): Retomada => {
    const tr = d(rec) <= PE_NA_BOLA ? 0 : co.tempoAte(rec, bola);
    const modo: Retomada['modo'] = !rival ? 'solta' : tr <= RETOMA_NO_PIQUE_S ? 'desarme' : 'perdida';
    const ate = modo === 'perdida' ? BOLA_PERDIDA_S + 0.2 : Math.max(0.3, Math.min(tr, 2.5)) + 0.1;
    const ponte = rec === de ? 0 : duracaoDaAcao({ ...abre, x: de.x, z: de.z }, bola);
    return { rec, rival, modo, ate, ponte, dur: ate + ponte };
  };
  // Não cabe (minuto curto, até 40% do que a posse tem): quem o plano diz vai direto; nem assim, nada é encenado (null).
  const r = monta(rec);
  if (r.dur <= teto) return r;
  const direto = rec !== de ? monta(de) : null;
  return direto && direto.dur <= teto ? direto : null;
}

function retomar(co: Coreografo, lado: 'home' | 'away', de: Corpo, r: Retomada, t: number, vale: () => boolean): number {
  const { rec, rival } = r;
  const em = (seg: number, faz: () => void) => co.depois(seg, () => { if (vale()) faz(); });
  if (r.modo === 'perdida' && rival) {
    // O rival segura a bola até sair o toque perdido: ele vai pro alcance do nosso.
    em(t, () => {
      if (co.voo) return;
      const p = co.alcance(rec, co.bola, BOLA_PERDIDA_S);
      const dist = Math.hypot(p.x - co.bola.x, p.z - co.bola.z);
      seguir(co, rec, p);
      co.ultimoPassador = rival;
      co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: p.x, z1: p.z, t: 0, dur: lim(dist / 16, 0.3, BOLA_PERDIDA_S), altura: 0.3, para: rec, fixo: true }, rival);
      co.sons.push('passe');
    });
  } else {
    // O rival PROTEGE conduzindo devagar pro lado dele (LEGACY 5 · F1: parado, ele e o nosso ficavam colados sem
    // ninguém fazer nada — a "trava" que o fundador viu) e o nosso chega nele.
    if (rival) { const ax = rival.f.lado === 'home' ? 1 : -1; seguir(co, rival, { x: rival.x + ax * 1.8, z: rival.z + (rival.z < L / 2 ? -0.8 : 0.8) }); }
    seguir(co, rec, co.voo ? { x: co.voo.x1, z: co.voo.z1 } : { x: co.bola.x, z: co.bola.z });
    co.depois(t + Math.max(0, r.ate - 0.6), () => { if (vale() && !co.voo && rec.alvo) rec.alvo = { x: co.bola.x, z: co.bola.z }; });
  }
  // LEGACY 5 · F1: o BOTE sai antes da troca (o 3D trocava o desarme de quem já era o dono por um domínio — o bote sumia).
  // (o bote é em quem estiver com a bola na hora — o plano às vezes já trocou de pé dentro do time dele)
  let deuBote = false;
  if (r.modo === 'desarme') em(t + Math.max(0, r.ate - BOTE_ANTES), () => { const d = co.dono; if (!co.voo && d && d.f.lado !== lado) { deuBote = true; co.gesto(rec, co.qualBote(rec, d)); } });
  em(t + r.ate, () => {
    if (co.voo) return;
    // (a bola chegou no pé do rival depois da hora do bote: a estocada sai junto com a troca)
    if (!deuBote && co.dono && co.dono.f.lado !== lado) co.gesto(rec, 'boteEmPe');
    co.dono = rec; co.posse = lado;
    if (rival) { rival.alvo = null; co.passoNormal(rival); }
    if (r.modo === 'desarme') co.sons.push('roubada');
  });
  if (r.ponte) {
    co.mirasAgendadas.push({ em: co.t + t + r.ate, de: rec, para: de, x: de.x, z: de.z });
    em(t + r.ate, () => { if (!co.voo) { co.passar(de, r.ponte, 0.3); co.sons.push('passe'); } });
  }
  return r.dur;
}

/** Corre pra um ponto (e o alvo é solto quando a próxima jogada chegar). */
/** B8 — o gesto de contato (carrinho, entrada da falta) sai este tanto ANTES do contato: o 3D começa o clipe aí e o pé chega na hora. */
const CARRINHO_ANTES = 0.45;
/** LEGACY 5 · F1: o bote (em pé / ombro) sai este tanto antes da bola trocar de pé — o 3D mostra a estocada inteira. */
const BOTE_ANTES = 0.3;
/** O apito vem depois do contato (o juiz vê a falta, depois apita). */
const APITO_DEPOIS = 0.25;

function seguir(co: Coreografo, c: Corpo, ponto: { x: number; z: number }): void {
  c.alvo = { x: lim(ponto.x, 0.6, C - 0.6), z: lim(ponto.z, 0.6, L - 0.6) };
  co.jogadaAlvos.add(c);
}

/** Vetor encurtado a `max` metros. */
function ate(dx: number, dz: number, max: number): { x: number; z: number } {
  const d = Math.hypot(dx, dz);
  return d <= max || d === 0 ? { x: dx, z: dz } : { x: (dx / d) * max, z: (dz / d) * max };
}

/**
 * LEGACY BETA · FASE 4 (09/12) — O SUBTIPO ENCENADO. O motor sempre soube se o passe era tabela, enfiada, inversão ou
 * recuo; o campo desenhava tudo igual ("não tem construção de jogada"). Só visual: os corpos se mexem ANTES/durante o
 * passe como o subtipo pede; a bola e quem recebe continuam sendo os do plano.
 */
function encenarSubtipo(co: Coreografo, ac: AcaoDaJogada, prox: AcaoDaJogada | null, de: Corpo, para: Corpo, t: number, vale: () => boolean): void {
  const lado = de.f.lado, dir = lado === 'home' ? 1 : -1;
  const conta = (k: string) => co.subtiposVistos.set(k, (co.subtiposVistos.get(k) ?? 0) + 1);
  switch (ac.st) {
    case 'tabela': {
      // PASSA E ACOMPANHA: quem toca na parede arranca na hora pro ponto da devolução.
      if (!prox || prox.t !== 'passe' || prox.para !== ac.de || prox.ok === 0) return;
      co.depois(t + 0.05, () => { if (!vale()) return; seguir(co, de, { x: prox.x, z: prox.z }); conta('tabela'); });
      return;
    }
    case 'enfiada': {
      // A CORRIDA NAS COSTAS: quem recebe já parte 0,7 s antes do passe, em curva (abre e ataca o espaço).
      co.depois(Math.max(0, t - 0.7), () => {
        if (!vale()) return;
        const curva = { x: para.x + (ac.x - para.x) * 0.5 - dir * 1.5, z: para.z + (ac.z - para.z) * 0.5 + (para.z < ac.z ? -2 : 2) };
        seguir(co, para, curva);
        co.depois(0.35, () => { if (vale()) seguir(co, para, { x: ac.x, z: ac.z }); });
        conta('enfiada');
      });
      co.depois(t, () => { if (vale()) co.fita(T('ENFIADA', 'THROUGH BALL'), 0, 0, 1.0, false, para); });
      return;
    }
    case 'inversao': {
      // O LADO DE LÁ ABRE: quem recebe a inversão vai pra linha lateral antes da bola atravessar.
      co.depois(Math.max(0, t - 1.0), () => {
        if (!vale()) return;
        seguir(co, para, { x: ac.x, z: ac.z < L / 2 ? Math.max(3, ac.z - 2) : Math.min(L - 3, ac.z + 2) });
        conta('inversao');
      });
      co.depois(t, () => { if (vale()) co.fita(T('INVERSÃO', 'SWITCH'), 0, 0, 1.0, false, para); });
      return;
    }
    case 'recuo': {
      // RECUO AO GOLEIRO: os dois zagueiros abrem nas pontas da área pra sair jogando.
      if (para.f.slot !== 'gol') return;
      co.depois(t, () => {
        if (!vale()) return;
        const gx = lado === 'home' ? 0 : C;
        for (const [slot, lz] of [['zag1', L / 2 - 17], ['zag2', L / 2 + 17]] as const) {
          const z = co.achar(lado, slot);
          if (z && z !== de && !co.expulsos.has(z)) seguir(co, z, { x: gx + dir * 6, z: lz });
        }
        conta('recuo');
      });
      return;
    }
    case 'corta_luz': {
      // INTELIGÊNCIA fase 9 (16/12) — O CORTA-LUZ: o companheiro no caminho do passe finge que vai dominar e deixa passar
      // (o zagueiro vai nele); a bola chega no de trás.
      if (SEM_INTEL_CAMPO) return;
      co.depois(Math.max(0, t - 0.8), () => {
        if (!vale()) return;
        const mx = (de.x + para.x) / 2, mz = (de.z + para.z) / 2;
        const isca = co.corpos.filter((c) => c.f.lado === lado && c !== de && c !== para && c.f.slot !== 'gol' && !co.expulsos.has(c))
          .map((c) => ({ c, d: Math.hypot(c.x - mx, c.z - mz) })).filter((o) => o.d < 16).sort((a, b) => a.d - b.d)[0]?.c;
        if (!isca) return;
        // ele vai pra linha da bola (um pouco à frente do meio) e o zagueiro mais perto o acompanha
        const p = { x: de.x + (para.x - de.x) * 0.6, z: de.z + (para.z - de.z) * 0.6 };
        seguir(co, isca, p);
        const m = co.maisPerto(lado === 'home' ? 'away' : 'home', p.x, p.z, true);
        if (m && Math.hypot(m.x - p.x, m.z - p.z) < 14) seguir(co, m, { x: p.x + dir * 1.3, z: p.z });
        co.depois(0.8, () => { if (vale()) co.fita(T('CORTA-LUZ!', 'DUMMY!'), 0, 0, 1.1, true, isca); });
        conta('corta_luz');
      });
      return;
    }
    default:
      return;
  }
}

/** Altura da cabeça no salto (m): onde o cruzamento disputado chega. */
const CABECA_M = 1.95;

/**
 * LEGACY BETA · FASE 3 (09/12) — O CRUZAMENTO DE VERDADE. Antes era um lançamento comum: a bola caía, alguém dominava
 * no peito e, quando a zaga ganhava, ela sumia. Agora:
 *  - o ROTEIRO DA ÁREA: até 2 companheiros atacam 1º pau, 2º pau ou a marca do pênalti, e um zagueiro acompanha cada um
 *    pelo lado do gol (a disputa aparece, não só a bola);
 *  - a bola faz a parábola e chega na ALTURA DA CABEÇA;
 *  - o resultado que o motor decidiu (`ar`): a zaga corta de cabeça ("z"), ou o atacante sobe com o zagueiro e perde ("d")
 *    — a bola sai da cabeça de quem ganhou. Sem `ar` (chegou e virou finalização), o lance do gol/chance segue como antes.
 * Devolve false quando não há a quem cruzar (o caso cai no lançamento comum).
 */
function cruzarNaArea(co: Coreografo, ac: AcaoDaJogada, de: Corpo, para: Corpo | null, ponto: { x: number; z: number }, dur: number,
  doMotor: Corpo | null, depois: (seg: number, faz: () => void) => void): boolean {
  if (!para) return false;
  const lado = de.f.lado, rival = lado === 'home' ? 'away' : 'home';
  const gx = lado === 'home' ? C : 0, dir = lado === 'home' ? 1 : -1;
  const meio = L / 2, doLado = de.z < meio ? -1 : 1;
  // Onde a bola cai fica onde o motor mandou; os outros pontos da área são ocupados por quem chega.
  const pontos: { x: number; z: number; pau?: string }[] = [
    { x: gx - dir * 5.5, z: meio + doLado * 3, pau: '1o_pau' },   // 1º pau
    { x: gx - dir * 6.5, z: meio - doLado * 4.5, pau: '2o_pau' }, // 2º pau
    { x: gx - dir * 11, z: meio },                  // marca do pênalti
  ].filter((p) => Math.hypot(p.x - ponto.x, p.z - ponto.z) > 4);
  const usados = new Set<Corpo>([de, para]);
  const livres = (lad: string) => co.corpos.filter((c) => c.f.lado === lad && c.f.slot !== 'gol' && !usados.has(c) && !co.expulsos.has(c));
  const quemAtaca: { c: Corpo; p: { x: number; z: number } }[] = [];
  for (const p of pontos.slice(0, 2)) {
    // (INTELIGÊNCIA fase 4: quem o motor mandou atacar o 1º/2º pau vai primeiro — o giz da corrida já mostrou)
    const pau = p.pau ? livres(lado).find((k) => co.corredores.get(k.f.id) === p.pau && Math.hypot(k.x - p.x, k.z - p.z) < 40) : undefined;
    const c = pau ?? livres(lado).map((k) => ({ k, d: Math.hypot(k.x - p.x, k.z - p.z) })).filter((o) => o.d < 32).sort((a, b) => a.d - b.d)[0]?.k;
    if (!c) continue;
    usados.add(c); quemAtaca.push({ c, p });
    seguir(co, c, p);
  }
  // Quem defende: o zagueiro do motor (`r`) vai na bola; os outros marcam quem ataca, no lado do gol.
  // (B1, estudo da cronologia: o zagueiro do motor que não chega na bola a tempo não a "ganha" de longe — vai quem chega)
  const rasteiro = ac.st === 'rasteiro' && !SEM_INTEL_CAMPO;
  // INTELIGÊNCIA fase 5 (16/12): o GOLEIRO sai no cruzamento — encaixa (fica com ela) ou soca (a bola volta pra meia-lua)
  if ((ac.c === 'encaixa' || ac.c === 'soca') && doMotor && doMotor.f.slot === 'gol' && !SEM_INTEL_CAMPO) {
    const g = doMotor;
    seguir(co, g, ponto);
    seguir(co, para, { x: ponto.x - dir * 1.5, z: ponto.z });
    co.ultimoPassador = de;
    const voa = lim(Math.hypot(ponto.x - co.bola.x, ponto.z - co.bola.z) / 24, 0.7, Math.max(0.7, dur));
    co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: ponto.x, z1: ponto.z, t: 0, dur: voa, altura: 2.6, para: g, fixo: true, h1: 2.3 }, de);
    co.sons.push('passe');
    co.subtiposVistos.set(`goleiro_${ac.c}`, (co.subtiposVistos.get(`goleiro_${ac.c}`) ?? 0) + 1);
    if (ac.c === 'encaixa') {
      depois(voa, () => { co.dono = g; co.posse = rival; co.gesto(g, 'dominio'); co.fita(T('O GOLEIRO ENCAIXA', 'KEEPER CLAIMS IT'), 0, 0, 1.2, false, g); });
    } else {
      const sai = { x: lim(gx - dir * (21 + (ponto.z % 4)), 2, C - 2), z: lim(meio + (ponto.z - meio) * 0.5, 2, L - 2) };
      co.mirasAgendadas.push({ em: co.t + voa, de: g, para: null, x: sai.x, z: sai.z, g: 'cabeceio' });
      co.lancar({ x0: ponto.x, z0: ponto.z, x1: sai.x, z1: sai.z, t: 0, dur: 0.8, altura: 2.0, para: null, fixo: true }, g, Infinity);
      depois(voa, () => { co.fita(T('SOCOU!', 'PUNCHED!'), 0, 0, 1.1, false, g); });
    }
    return true;
  }
  const zag0 = doMotor ?? co.maisPerto(rival, ponto.x, ponto.z, true);
  const noAr = lim(Math.hypot(ponto.x - co.bola.x, ponto.z - co.bola.z) / 24, 0.7, Math.max(0.7, dur));
  const zag = zag0 && ac.ar && !POSSE_SEM_DISPUTA && co.tempoAte(zag0, ponto) > noAr + 0.4
    ? co.corpos.filter((c) => c.f.lado === rival && !co.expulsos.has(c) && c.f.slot !== 'gol').sort((a, b) => co.tempoAte(a, ponto) - co.tempoAte(b, ponto))[0] ?? zag0
    : zag0;
  if (zag) usados.add(zag);
  for (const { c, p } of [{ c: para, p: ponto }, ...quemAtaca]) {
    const m = c === para && zag ? zag : livres(rival).map((k) => ({ k, d: Math.hypot(k.x - p.x, k.z - p.z) })).filter((o) => o.d < 28).sort((a, b) => a.d - b.d)[0]?.k;
    if (!m) continue;
    usados.add(m);
    seguir(co, m, { x: p.x + dir * 1.2, z: p.z + (meio - p.z) * 0.08 });
  }
  // A bola: parábola até a cabeça de quem ganha (o zagueiro, se a zaga cortou antes; senão quem o motor mandou).
  const zagaCorta = ac.ar === 'z' && zag;
  const cabeca = zagaCorta ? zag : para;
  seguir(co, cabeca, ponto);
  co.ultimoPassador = de;
  const dist = Math.hypot(ponto.x - co.bola.x, ponto.z - co.bola.z);
  const voa = lim(dist / 24, 0.7, Math.max(0.7, dur));
  // (INTELIGÊNCIA fase 9: o RASTEIRO vem no chão, forte, pra trás da zaga — e a zaga corta de pé, não de cabeça)
  co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: ponto.x, z1: ponto.z, t: 0, dur: rasteiro ? Math.max(0.5, voa * 0.8) : voa, altura: rasteiro ? 0.25 : 2.6, para: cabeca, fixo: true, h1: ac.ar && !rasteiro ? CABECA_M : undefined }, de);
  co.sons.push('passe');
  if (rasteiro) { co.fita(T('CRUZOU RASTEIRO', 'LOW CROSS'), 0, 0, 1.0, false, de); co.subtiposVistos.set('rasteiro', (co.subtiposVistos.get('rasteiro') ?? 0) + 1); }
  if (!ac.ar) return true; // chegou: o lance (chute/cabeceio) é do evento do minuto
  // Quem ganhou pelo alto testa a bola PRA LONGE do gol dele: cabeceio de primeira (o 3D sobe com os dois).
  const ganhou = zag ?? cabeca;
  // (curto: quem ganhou testa pra frente e vai na sobra — a próxima posse do motor começa com ELE recuperando)
  const sai = { x: lim(ponto.x - dir * (6 + (ponto.z % 2)), 2, C - 2), z: lim(ponto.z + (meio - ponto.z) * 0.2, 2, L - 2) };
  co.mirasAgendadas.push({ em: co.t + voa, de: cabeca, para: null, x: sai.x, z: sai.z, g: rasteiro ? 'passe' : 'cabeceio' });
  if (ac.ar === 'd' && zag && zag !== cabeca) co.mirasAgendadas.push({ em: co.t + voa, de: zag, para: null, x: sai.x, z: sai.z, g: rasteiro ? 'passe' : 'cabeceio' });
  // (na fila: sai assim que a bola chega na cabeça — sem domínio no peito antes)
  // (B1: quem testa é quem GANHOU pelo alto — antes saía da cabeça do atacante, um passe de cabeça para o zagueiro)
  co.lancar({ x0: ponto.x, z0: ponto.z, x1: sai.x, z1: sai.z, t: 0, dur: 0.7, altura: 1.2, para: ganhou, fixo: true }, POSSE_SEM_DISPUTA ? cabeca : ganhou, POSSE_SEM_DISPUTA ? PE_NA_BOLA : Infinity);
  depois(voa + 0.3, () => { co.posse = rival; });
  depois(voa, () => { co.fita(rasteiro ? T('CORTOU', 'CLEARED') : ac.ar === 'z' ? T('CORTOU DE CABEÇA', 'HEADED CLEAR') : T('GANHOU PELO ALTO', 'WON IN THE AIR'), 0, 0, 1.1, false, ganhou); });
  return true;
}

/** Voo de um passe rasteiro (ou meio alto, se longo) ao PÉ de quem recebe — a bola persegue o corpo. */
function tocarPara(co: Coreografo, de: Corpo, recebe: Corpo, teto: number): number {
  const dist = Math.hypot(recebe.x - co.bola.x, recebe.z - co.bola.z);
  // (estudo da cronologia 15/12: o teto da tabela comprimida fazia o passe de 10 m sair a 27–30 m/s, mais que um chute;
  // o passe tem o tempo de um passe — `tempoDeVoo`, 14–24 m/s; quem vem depois espera a bola chegar. PASSE_COMPRIMIDO=1 = antes)
  const dur = PASSE_COMPRIMIDO ? lim(dist / 22, 0.3, teto) : Math.max(lim(dist / 22, 0.3, teto), tempoDeVoo(dist > 26 ? 'lancamento' : 'passe', dist));
  co.ultimoPassador = de;
  // Sai do pé de quem passa (se a bola ainda vem chegando nele, espera chegar — coreografo.lancar).
  co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: recebe.x, z1: recebe.z, t: 0, dur, altura: dist > 26 ? 1.3 : 0.3, para: recebe }, de);
  co.sons.push('passe');
  return dur;
}

/** O terceiro homem: companheiro (sem goleiro) que encurta o caminho entre os dois sem dar volta. */
function terceiro(co: Coreografo, de: Corpo, para: Corpo): Corpo | null {
  const direto = Math.hypot(para.x - de.x, para.z - de.z);
  if (direto < 18) return null;
  let melhor: Corpo | null = null, mc = direto * 1.35;
  for (const c of co.corpos) {
    if (c === de || c === para || c.f.lado !== de.f.lado || c.f.slot === 'gol') continue;
    const a = Math.hypot(c.x - de.x, c.z - de.z), b = Math.hypot(para.x - c.x, para.z - c.z);
    if (a < 5 || b < 5) continue;
    if (a + b < mc) { mc = a + b; melhor = c; }
  }
  return melhor;
}

function executar(co: Coreografo, ac: AcaoDaJogada, de: Corpo, para: Corpo | null, ponto: { x: number; z: number }, dur: number, falhou: boolean, vale: () => boolean, comb: Combinada | null = null, aoPonto = false): void {
  // Os passos de dentro da ação também conferem: a jogada seguinte já pode ter chegado.
  const depois = (seg: number, faz: () => void) => co.depois(seg, () => { if (vale()) faz(); });
  const rival = de.f.lado === 'home' ? 'away' : 'home';
  // BRAIN-GAME B6: quem tirou a bola vem do motor (`r`); só sem ele o campo escolhe o rival mais perto.
  const doMotor = ac.r ? co.corpos.find((c) => c.f.id === ac.r && c.f.lado === rival && !co.expulsos.has(c)) ?? null : null;
  switch (ac.t) {
    case 'passe': {
      // O ponto do plano é o centro de uma célula de 35 m: tocado ao pé da letra, o passe ia pra um
      // ponto vazio a 30–60 m. Aqui a bola vai AO PÉ de quem recebe, e ele recebe andando pro ponto do plano.
      if (falhou || !para) {
        // Errou: a bola sai rumo a quem ia receber e o rival mais perto do caminho corta.
        let alvo = para && !aoPonto ? { x: de.x + (para.x - de.x) * 0.7, z: de.z + (para.z - de.z) * 0.7 } : ponto;
        let ladrao = doMotor ?? co.maisPerto(rival, alvo.x, alvo.z, true);
        if (!ladrao) break;
        // A bola sai NA DIREÇÃO de quem ia receber (o corpo de quem toca já está virado pra ele) e o rival corta no caminho.
        let dist = Math.hypot(alvo.x - co.bola.x, alvo.z - co.bola.z);
        let d = lim(dist / 22, 0.3, dur * 0.9);
        // B1 (estudo da cronologia 15/12): quem corta é quem CHEGA no caminho — o passe nunca vai ao pé de um rival longe.
        // (a linha inteira até quem ia receber; se nem assim ninguém chega a tempo, o passe sai FRACO — no máx. 2 s,
        // nunca abaixo de 7 m/s — e o rival mais bem colocado o corta)
        const fim = para && !aoPonto ? { x: para.x, z: para.z } : alvo;
        const dFim = lim(Math.hypot(fim.x - co.bola.x, fim.z - co.bola.z) / 22, 0.3, Math.max(0.3, dur * 0.9));
        // (B2: com o lance logo depois — `aoPonto` —, o corte fica perto do ponto onde o lance começa)
        const corte = POSSE_SEM_DISPUTA ? null : corteNoCaminho(co, rival, co.bola, fim, dFim, ladrao, aoPonto && !LANCE_LONGE ? 0.85 : 0.3);
        if (corte) {
          ladrao = corte.c; alvo = corte.p;
          dist = Math.hypot(alvo.x - co.bola.x, alvo.z - co.bola.z);
          d = Math.max(0.25, dFim * corte.f, Math.min(corte.chega + 0.1, 2, dist / 7));
          // (nem fraco ele chega: o passe sai torto, pro ponto que ele alcança — nunca pousa no vazio)
          if (corte.chega > d + 0.2 && !aoPonto) { alvo = co.alcance(ladrao, corte.p, d); dist = Math.hypot(alvo.x - co.bola.x, alvo.z - co.bola.z); }
        }
        seguir(co, ladrao, alvo);
        co.ultimoPassador = de;
        co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: alvo.x, z1: alvo.z, t: 0, dur: d, altura: dist > 26 ? 1.3 : 0.3, para: ladrao, fixo: true }, de);
        co.sons.push('passe');
        depois(d, () => { co.posse = ladrao.f.lado; });
        break;
      }
      // O lance que vem começa ALI: o passe vai ao ponto (não ao pé) e quem recebe ataca o ponto — como a bola longa.
      if (aoPonto) {
        seguir(co, para, ponto);
        co.ultimoPassador = de;
        const dist = Math.hypot(ponto.x - co.bola.x, ponto.z - co.bola.z);
        const voa = Math.max(0.3, tempoDeVoo(dist > 26 ? 'lancamento' : 'passe', dist));
        co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: ponto.x, z1: ponto.z, t: 0, dur: voa, altura: dist > 26 ? 1.3 : 0.3, para, fixo: true }, de);
        co.sons.push('passe');
        break;
      }
      if (comb === 'tabela') co.fita(T('TABELA', 'ONE-TWO'), 0, 0, 1.2, false, para);
      const meio = comb === 'triangulo' ? terceiro(co, de, para) : null;
      if (!meio) {
        // Recebe andando pro ponto do plano (se já veio se oferecer, segue vindo).
        if (Math.hypot(de.x - para.x, de.z - para.z) <= 16) { const avanca = ate(ponto.x - para.x, ponto.z - para.z, 5); seguir(co, para, { x: para.x + avanca.x, z: para.z + avanca.z }); }
        tocarPara(co, de, para, dur * 0.9);
        break;
      }
      // TRIANGULAÇÃO: longe demais pra um toque só — o terceiro homem aparece no meio, recebe e solta de primeira.
      seguir(co, meio, { x: (de.x + para.x) / 2 + (meio.x - (de.x + para.x) / 2) * 0.5, z: (de.z + para.z) / 2 + (meio.z - (de.z + para.z) / 2) * 0.5 });
      const d1 = tocarPara(co, de, meio, dur * 0.4);
      co.mirasAgendadas.push({ em: co.t + d1 + 0.1, de: meio, para, x: para.x, z: para.z });
      depois(d1 + 0.1, () => { if (co.dono === meio || !co.voo) tocarPara(co, meio, para, dur * 0.4); });
      break;
    }
    case 'cruzamento':
      if (!falhou && cruzarNaArea(co, ac, de, para, ponto, dur, doMotor, depois)) break;
    // falls through
    case 'lancamento': {
      // Bola longa: vai ao PONTO (o do plano) e quem recebe ataca o ponto. Falhou: o rival mais perto dali corta.
      let recebe = falhou ? doMotor ?? co.maisPerto(rival, ponto.x, ponto.z, true) : para;
      co.ultimoPassador = de;
      let dist = Math.hypot(ponto.x - co.bola.x, ponto.z - co.bola.z);
      // (estudo da cronologia 15/12: o tempo comprimido da ação fazia o lançamento sair a 27+ m/s — piso de lançamento/cruzamento)
      const tempoDaBola = (m: number) => PASSE_COMPRIMIDO ? lim(m / 24, 0.45, dur) : Math.max(lim(m / 24, 0.45, dur), tempoDeVoo(ac.t === 'cruzamento' ? 'cruzamento' : 'lancamento', m));
      // B1: a bola longa errada cai com o rival que CHEGA nela (do meio do caminho pra frente) — não no pé de um longe.
      if (falhou && !POSSE_SEM_DISPUTA) {
        const corte = corteNoCaminho(co, rival, co.bola, ponto, tempoDaBola(dist), recebe, aoPonto && !LANCE_LONGE ? 0.85 : 0.55);
        if (corte && corte.chega <= tempoDaBola(dist) * corte.f + 0.6) { recebe = corte.c; ponto = corte.p; dist = Math.hypot(ponto.x - co.bola.x, ponto.z - co.bola.z); }
      }
      if (recebe) seguir(co, recebe, ponto);
      const voa = tempoDaBola(dist);
      co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: ponto.x, z1: ponto.z, t: 0, dur: voa, altura: ac.t === 'cruzamento' ? (ac.st === 'rasteiro' && !SEM_INTEL_CAMPO ? 0.25 : 2.4) : 1.8, para: recebe, fixo: !recebe || ac.t === 'cruzamento' }, de);
      if (ac.t === 'lancamento' && (de.f.classe === 'regista' || de.f.classe === 'maestro')) co.arcos.push({ x0: co.bola.x, z0: co.bola.z, x1: ponto.x, z1: ponto.z, em: co.t });
      co.sons.push('passe');
      if (falhou && recebe) depois(voa, () => { co.posse = recebe.f.lado; });
      break;
    }
    case 'conducao':
    case 'drible': {
      // (LEGACY 5 · F1: se a bola estava no pé de um rival colado, quem vai conduzir a toma com a estocada)
      // B1 (estudo da cronologia 15/12): quem vai conduzir está LONGE da bola (o plano comprimido não sabe onde cada um
      // está) — antes o dono trocava de longe e a bola ficava parada no pé de outro até ele chegar. Com um companheiro na
      // bola, ele toca; com o rival, o rival a perde pro alcance dele.
      const longeDaBola = !co.voo && !!co.dono && co.dono !== de && !POSSE_SEM_DISPUTA && Math.hypot(de.x - co.bola.x, de.z - co.bola.z) > 6
        && Math.hypot(co.dono.x - co.bola.x, co.dono.z - co.bola.z) <= BOLA_PERTO;
      if (longeDaBola && co.dono!.f.lado === de.f.lado) tocarPara(co, co.dono!, de, Math.max(0.5, dur * 0.6));
      else if (longeDaBola) {
        const p = escapa(co, de), m = Math.hypot(p.x - co.bola.x, p.z - co.bola.z);
        const quem = co.dono!;
        co.dono = null;
        co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: p.x, z1: p.z, t: 0, dur: lim(m / 14, 0.3, 0.9), altura: 0.2, para: de, fixo: true }, quem, Infinity);
        co.sons.push('roubada');
      } else {
        if (!co.voo && co.dono && co.dono !== de && co.dono.f.lado !== de.f.lado) co.gesto(de, 'boteEmPe');
        if (!co.voo) co.dono = de;
      }
      // Corre o que dá pra correr no tempo da ação, na direção do ponto do plano.
      const passo = aoPonto ? ate(ponto.x - de.x, ponto.z - de.z, Math.max(dur * 7, 12)) : ate(ponto.x - de.x, ponto.z - de.z, ac.t === 'drible' ? 6 : dur * 7);
      const fim = { x: de.x + passo.x, z: de.z + passo.z };
      seguir(co, de, fim);
      if (para) seguir(co, para, ac.t === 'drible' && !falhou ? { x: de.x, z: de.z } : fim);
      if (falhou) {
        // Perdeu: o marcador (ou o rival mais perto) fica com a bola no fim da corrida.
        const ladrao0 = doMotor ?? (para && para.f.lado === rival ? para : null) ?? co.maisPerto(rival, fim.x, fim.z, true);
        // B1 (estudo da cronologia): o marcador do motor a 20–40 m não "rouba" de longe — quem toma é o rival que chega
        // em quem conduz no tempo da ação (o do motor, se ele chega).
        // (INTELIGÊNCIA fase 5: o GOLEIRO que saiu nos pés é ele mesmo, de onde estiver — sai do gol em disparada)
        const goleiroSai = ac.c === 'goleiro_sai' && !!ladrao0 && ladrao0.f.slot === 'gol' && !SEM_INTEL_CAMPO;
        if (goleiroSai) { co.depois(dur * 0.7, () => { if (vale()) co.fita(T('O GOLEIRO SAIU NOS PÉS!', 'KEEPER RUSHES OUT!'), 0, 0, 1.3, true, ladrao0); }); co.subtiposVistos.set('goleiro_sai', (co.subtiposVistos.get('goleiro_sai') ?? 0) + 1); }
        const pertoDele = goleiroSai || !ladrao0 || POSSE_SEM_DISPUTA || co.tempoAte(ladrao0, fim) <= dur * 0.7 + 0.4 ? null
          : co.corpos.filter((c) => c.f.lado === rival && !co.expulsos.has(c) && c.f.slot !== 'gol').sort((a, b) => co.tempoAte(a, fim) - co.tempoAte(b, fim))[0] ?? null;
        const ladrao = pertoDele ?? ladrao0;
        if (ladrao) seguir(co, ladrao, fim);
        if (ladrao && ac.c === 'carrinho') {
          // B5/B8: o CARRINHO — ele chega deslizando, o contato tira a bola (que espirra uns metros) e quem conduzia cai.
          // O gesto sai ANTES do contato (o 3D põe o pé na bola na hora), a bola só sai no contato.
          const contato = dur * 0.7;
          co.perseguir(ladrao, de, contato);
          depois(Math.max(0, contato - CARRINHO_ANTES), () => { co.gesto(ladrao, 'carrinho'); });
          // (LEGACY 5 · F1: quem conduzia só cai se o carrinho ENCOSTA — senão a bola espirra e ele segue de pé)
          depois(contato, () => co.contato(ladrao, de, (tocou) => {
            const dx = fim.x - de.x, dz = fim.z - de.z, d = Math.hypot(dx, dz) || 1;
            co.levarBola({ x: lim(co.bola.x + (dx / d) * 3, 1, C - 1), z: lim(co.bola.z + (dz / d) * 3 + 1.2, 1, L - 1) }, 6);
            co.posse = ladrao.f.lado;
            if (tocou) co.gesto(de, 'tombo');
            co.sons.push('roubada');
            co.fita(T('CARRINHO!', 'SLIDE TACKLE!'), 0, 0, 1.2, false, ladrao);
          }, 0.5));
          break;
        }
        // LEGACY 5 · F1: o ladrão DÁ O BOTE (em pé, ombro ou carrinho, pela geometria) antes de ficar com a bola, e a bola
        // só muda quando os dois se encostam (antes ela teletransportava pro pé dele, sem gesto nenhum).
        // (a condução tem a bola em voos curtos entre os toques — o bote não espera ela pousar)
        co.perseguir(ladrao, de, dur * 0.7);
        depois(Math.max(0, dur * 0.7 - BOTE_ANTES), () => { if (ladrao) co.gesto(ladrao, co.qualBote(ladrao, de)); });
        depois(dur * 0.7, () => {
          if (!ladrao) return;
          co.contato(ladrao, de, (tocou) => {
            if (co.voo || (co.dono && co.dono !== de)) return;
            // B1: não encostou e ele está longe da bola — quem conduzia PERDE o controle: a bola espirra pro alcance dele
            // (antes o dono trocava de longe e a bola ficava parada até ele atravessar 20+ m).
            if (!tocou && !POSSE_SEM_DISPUTA && Math.hypot(ladrao.x - co.bola.x, ladrao.z - co.bola.z) > BOLA_PERTO) {
              const p = escapa(co, ladrao), m = Math.hypot(p.x - co.bola.x, p.z - co.bola.z);
              seguir(co, ladrao, p);
              co.dono = null;
              co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: p.x, z1: p.z, t: 0, dur: lim(m / 14, 0.3, 0.9), altura: 0.2, para: ladrao, fixo: true }, de, Infinity);
              co.posse = ladrao.f.lado;
              co.sons.push('roubada');
              return;
            }
            co.dono = ladrao; co.posse = ladrao.f.lado;
            if (tocou) co.gesto(de, 'tranco');   // (LEGACY 5 · F5: quem perde no contato sente o tranco, sem cair)
            co.sons.push('roubada');
            co.fita(T('ROUBOU!', 'WON IT!'), 0, 0, 1.2, false, ladrao);
          }, 0.3);
        });
      } else if (ac.t === 'drible' && ac.skill) {
        co.registrarSkill(ac.skill, ac.skill_nota ?? 0, de);
      }
      // LEGACY BETA · FASE 6 (09/12) — O DUELO MOSTRA QUEM GANHOU E POR QUÊ: o drible que passou leva o atributo que
      // decidiu ("DRI 85" × a velocidade de quem marcava), no meio da corrida, quando os dois se cruzam.
      if (ac.t === 'drible' && !falhou && !ac.skill) {
        const marc = para && para.f.lado === rival ? para : co.maisPerto(rival, de.x, de.z, true);
        // LEGACY 5 · F5: a ROLETA (o giro de 360° com a bola) — o marcador colado, um drible em três (só o corpo; o 2D é o mesmo)
        // (ANIMAÇÕES · onda 2, 10/12: a distância vale NA HORA do giro — no começo do drible o marcador quase nunca estava a
        //  3 m e a roleta tocava 0 vezes; o 2D não muda, só o corpo
        //  — e quem está colado NAQUELA hora: o 'para' do drible chegava a estar a 16–37 m no 2D)
        if (Math.round(co.t * 10) % 3 === 0) depois(dur * 0.3, () => { const m = co.maisPerto(rival, de.x, de.z, true); if (co.dono === de && m && Math.hypot(m.x - de.x, m.z - de.z) < 3.5) co.gesto(de, 'roleta'); });
        if (ac.st === 'goleiro' && !SEM_INTEL_CAMPO) {
          depois(dur * 0.5, () => co.fita(T('DRIBLOU O GOLEIRO!', 'ROUNDS THE KEEPER!'), 0, 0, 1.3, true, de));
        } else if (marc && Math.hypot(marc.x - de.x, marc.z - de.z) < 8) {
          const dri = Math.round(de.f.drible ?? de.f.velocidade), vel = Math.round(marc.f.velocidade);
          depois(dur * 0.5, () => co.fita(`${T('PASSOU', 'BEAT HIM')} · DRI ${dri} × VEL ${vel}`, 0, 0, 1.1, false, de));
        }
      }
      break;
    }
    case 'desarme': {
      seguir(co, de, { x: co.bola.x, z: co.bola.z });
      // Antes do fim da ação (o passo arredonda até 0,1 s): a próxima ação não pode ser atropelada.
      // B6: a interceptação e a sobra são um domínio (a bola veio até ele); o desarme em pé é o bote; o carrinho já
      // foi encenado na ação perdida (a bola espirrou) — aqui ele só fica com ela.
      // LEGACY 5 · F1: o bote (pela geometria) sai ANTES da troca — o domínio da interceptação, depois.
      // (a bola no pé do rival, no chão, é BOTE mesmo que o plano chame de interceptação/sobra — domínio é só a bola que
      // veio pelo ar; o carrinho só não repete se acabou de acontecer)
      // (decidido NA HORA do bote, com quem estiver com a bola — no começo da ação ela podia estar rolando ainda)
      const naTroca = Math.min(dur, 0.6) * 0.65;
      let deuBote = false;
      depois(Math.max(0, naTroca - BOTE_ANTES), () => {
        const roubado = co.dono && co.dono.f.lado !== de.f.lado && !co.voo ? co.dono : null;
        if (!roubado) return;
        deuBote = true;
        co.gesto(de, ac.c === 'carrinho' ? 'carrinho' : co.qualBote(de, roubado));
      });
      depois(naTroca, () => {
        const doPe = co.dono && co.dono.f.lado !== de.f.lado && !co.voo;
        // F7 ciclo 3: o desarme do plano com quem está LONGE da bola (o plano comprimido não sabe onde cada um está no
        // campo) — antes ele "ganhava" a bola a 30–80 m dela e a bola ficava parada no chão até ele atravessar o campo.
        // Longe, quem ganha é o companheiro dele mais perto da bola.
        let ganha = de;
        if (!SEM_PORTADOR_PERTO && Math.hypot(de.x - co.bola.x, de.z - co.bola.z) > PORTADOR_LONGE_M) {
          const perto = co.maisPerto(de.f.lado, co.bola.x, co.bola.z, true);
          if (perto && Math.hypot(perto.x - co.bola.x, perto.z - co.bola.z) < Math.hypot(de.x - co.bola.x, de.z - co.bola.z)) ganha = perto;
        }
        // B1 (estudo da cronologia 15/12): quem ganha ainda está LONGE da bola — ninguém rouba de longe. O rival com ela
        // a perde pro alcance dele (um toque que escapa); a bola no ar desvia pra ele. Solta no chão, ele vai buscá-la.
        const temRival = doPe || (!!co.voo && !!co.voo.para && co.voo.para.f.lado !== ganha.f.lado && !co.voo.chute);
        if (temRival && !POSSE_SEM_DISPUTA && Math.hypot(ganha.x - co.bola.x, ganha.z - co.bola.z) > BOLA_PERTO) {
          // (a bola no ar segue o voo: ele vai onde ela cai e fica com ela lá — sem chute saindo do nada)
          if (!doPe && co.voo) { co.voo.para = ganha; co.voo.fixo = true; seguir(co, ganha, { x: co.voo.x1, z: co.voo.z1 }); co.posse = ganha.f.lado; if (ac.c !== 'carrinho') co.sons.push('roubada'); return; }
          const p = escapa(co, ganha), m = Math.hypot(p.x - co.bola.x, p.z - co.bola.z);
          const quem = co.dono;
          seguir(co, ganha, p);
          co.voo = null; co.vooEspera = null; co.dono = null;
          co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: p.x, z1: p.z, t: 0, dur: lim(m / 14, 0.3, 0.9), altura: co.bola.h > 0.6 ? 0.8 : 0.2, para: ganha, fixo: true }, quem, Infinity);
          co.posse = ganha.f.lado;
          if (ac.c !== 'carrinho') co.sons.push('roubada');
          return;
        }
        // (LEGACY 5 · F5: quem tinha a bola no pé e foi roubado colado sente o tranco)
        if (doPe && co.dono && Math.hypot(co.dono.x - ganha.x, co.dono.z - ganha.z) <= RAIO_DO_CONTATO) co.gesto(co.dono, 'tranco');
        co.voo = null; co.dono = ganha; co.posse = ganha.f.lado;
        if (doPe && !deuBote) co.gesto(ganha, 'boteEmPe');
        else if (!doPe && !deuBote) co.gesto(ganha, 'dominio');
        if (ac.c !== 'carrinho') co.sons.push('roubada');
      });
      break;
    }
    case 'falta': {
      // Quem derruba chega em quem conduzia; o bote (o carrinho/a entrada) sai ANTES do contato, o corpo cai no contato e
      // o APITO vem depois (antes: apito, e só então o carrinho — o juiz apitava uma falta que ainda não tinha acontecido).
      if (para) seguir(co, de, { x: para.x, z: para.z });
      co.perseguir(de, para, Math.min(dur, 0.6) * 0.65, true);
      // (o contato fica DENTRO da ação: empurrá-lo 0,45 s pra frente punha o apito depois da falta já armada — a bola
      // ia pro lugar com a barreira montada e quem defende a menos de 9 m; régua F1 62%, 08/12)
      const contato = Math.min(dur, 0.6) * 0.65;
      // (a bola vai pro lugar da falta já no começo, como antes do B6: ela chega lá antes da falta ser armada)
      // 08/12 — quem SOFRE a falta leva a bola no pé até lá (rolando sozinha, a régua G3 via "chute sem ninguém no pé")
      const comBola = !!para && !co.voo && Math.hypot(para.x - co.bola.x, para.z - co.bola.z) < 3;
      if (comBola) { co.vooEspera = null; co.dono = para; seguir(co, para!, ponto); }
      else {
        // ESTUDO DA CRONOLOGIA (15/12): a bola ia SOZINHA até o lugar da falta — 20 a 92 m rolando pelo campo sem
        // ninguém chutar. Longe: quem está com ela (do time de quem sofre) toca pra ele; sem ninguém do time no pé dela,
        // corte de câmera com a bola já com quem vai sofrer. Perto (até 20 m), como antes. `BOLA_SOZINHA=1` = antes.
        const longeDaBola = Math.hypot(ponto.x - co.bola.x, ponto.z - co.bola.z) > BOLA_SOZINHA_MAX_M;
        const comp = co.dono && para && co.dono !== para && co.dono.f.lado === para.f.lado && !co.voo
          && Math.hypot(co.dono.x - co.bola.x, co.dono.z - co.bola.z) <= PE_NA_BOLA ? co.dono : null;
        if (!longeDaBola || BOLA_SOZINHA || !para) co.levarBola(ponto, aoPonto ? 18 : 12);
        else if (comp) {
          const d = Math.hypot(ponto.x - co.bola.x, ponto.z - co.bola.z);
          co.vooEspera = null;
          co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: ponto.x, z1: ponto.z, t: 0, dur: tempoDeVoo(d > 30 ? 'lancamento' : 'passe', d), altura: d > 30 ? 2.2 : 0.3, para, fixo: true }, comp);
          co.sons.push('passe');
        } else {
          co.voo = null; co.vooEspera = null;
          co.bola = { x: para.x, z: para.z, h: 0 }; co.pbola = { ...co.bola };
          co.dono = para;
          co.marcarCorte(true);
          seguir(co, para, ponto);
        }
      }
      depois(Math.max(0, contato - CARRINHO_ANTES), () => { co.gesto(de, 'falta'); });
      // (LEGACY 5 · F1: cai quando a entrada ENCOSTA — quem faz a falta persegue até lá)
      depois(contato, () => co.contato(de, para, (tocou) => { if (tocou) co.gesto(para, 'tombo'); }, 0.7));
      depois(contato + APITO_DEPOIS, () => {
        co.sons.push('apito');
        co.fita(T('FALTA', 'FOUL'), 0, 0, 1.4, false, para ?? de);
      });
      break;
    }
    default:
      break;
  }
}

/** Impedimento marcado: o apito, a fita no atacante adiantado, a defesa cobra onde a bola parou. */
function impedimentoMarcado(co: Coreografo, lado: 'home' | 'away', primeira: AcaoDaJogada, vale: () => boolean): void {
  const ataca = lado === 'home' ? 'away' : 'home';
  const adiantado = co.maisPerto(ataca, co.bola.x, co.bola.z, true);
  co.sons.push('apito');
  if (adiantado) co.fita(T('IMPEDIMENTO', 'OFFSIDE'), 0, 0, 1.8, true, adiantado);
  const cobrador = co.corpos.find((c) => c.f.id === primeira.de) ?? co.maisPerto(lado, co.bola.x, co.bola.z, true);
  co.voo = null; co.dono = null;
  co.reinicioAte = co.t + (PREPARO.impedimento ?? 1.2);
  if (cobrador) {
    co.cobradorNaBola(cobrador, { x: co.bola.x, z: co.bola.z }, 0.95, lado);
    co.jogadaAlvos.add(cobrador);
    co.depois(1.0, () => { if (vale()) { co.dono = cobrador; co.posse = lado; } });
  }
}

/**
 * FALTA MARCADA NA POSSE (fundador 27/11: "é obrigatório que seja parado o jogo, posicionado os jogadores e que
 * continue assim que estiverem bem posicionados"). A bola para onde foi a falta; o time lê a falta pela 1ª ação
 * do plano (cruzamento = bola na área; o resto = reinício curto) e todo mundo se posiciona (bolaParada.ts). A
 * cobrança sai quando o último chega no lugar — no mínimo 1 s, no máximo 2 s.
 */
function faltaMarcada(co: Coreografo, lado: 'home' | 'away', cobrador: Corpo | null, primeira: AcaoDaJogada, vale: () => boolean, segue: () => void): void {
  // (a bola ainda ROLANDO pro lugar da falta — levarBola da posse anterior: ela termina de rolar e a falta é ALI;
  // cortar o voo a deixava no meio do caminho, a 10–20 m de onde o lance seguinte começa)
  const rolando = co.voo?.rola ? co.voo : null;
  if (!rolando) co.voo = null;
  // (o toque que ainda esperava o pé na fila — da posse que a falta parou — não sai mais: ele chutava a bola da
  // falta armada 0,1–0,4 s depois, com a barreira ainda saindo; régua F1, 08/12)
  co.vooEspera = null;
  co.dono = null;
  const bola = rolando ? { x: rolando.x1, z: rolando.z1 } : { x: co.bola.x, z: co.bola.z };
  const quem = cobrador ?? co.maisPerto(lado, bola.x, bola.z, true);
  if (!quem) { segue(); return; }
  const jeito = primeira.t === 'cruzamento' && jeitoDaFalta(lado, bola) !== 'curta' ? 'cruzada' : 'curta';
  co.montandoBolaParada = true;
  let postos: Corpo[];
  try {
    postos = armarFalta(co, lado, bola, quem, jeito, { x: primeira.x, z: primeira.z }, FALTA_MAX * 0.8);
  } finally { co.montandoBolaParada = false; }
  // Não trava o jogo (posicionados seguram tudo): quem se posicionou fica no alvo até a cobrança.
  for (const c of postos) { co.posicionados.delete(c); co.jogadaAlvos.add(c); }
  const desde = co.t;
  co.reinicioAte = co.t + FALTA_MAX;
  const confere = () => {
    if (!vale()) { co.cobranca = null; return; }
    // Continua QUANDO TODOS ESTÃO NO LUGAR (quem defende a 9 m, cada um no seu ponto) — no máximo FALTA_MAX.
    // (P1 27/11: passou do prazo com alguém de quem defende ainda a menos de 8 m da bola — saindo do raio: até 1 s a mais)
    const dentro = co.t - desde < FALTA_MAX + 1.6 - 1e-6 && co.corpos.some((c) => c.f.lado !== lado && c.f.slot !== 'gol' && !co.expulsos.has(c) && Math.hypot(c.x - co.bola.x, c.z - co.bola.z) < 8);
    if ((co.t - desde < FALTA_MAX - 1e-6 && !co.faltaPronta()) || dentro) { if (dentro) co.reinicioAte = Math.max(co.reinicioAte, co.t + 0.2); co.depois(0.1, confere); return; }
    co.cobranca = null;
    co.reinicioAte = co.t;
    for (const c of postos) if (c !== quem) { c.alvo = null; co.passoNormal(c); }
    co.posse = lado;
    // Curta: o cobrador está na bola. Cruzada: ele vem da corrida (o cruzamento espera o pé — coreografo.lancar).
    if (jeito === 'curta' && Math.hypot(quem.x - co.bola.x, quem.z - co.bola.z) <= 2.5) co.dono = quem;
    else quem.alvo = { x: co.bola.x, z: co.bola.z };
    co.sons.push('apito');
    segue();
  };
  co.depois(FALTA_MIN, confere);
}

/** A falta da posse: no mínimo 0,9 s parada (o apito, todos no lugar), no máximo 2,2 s. */
const FALTA_MIN = 0.9;
const FALTA_MAX = 2.2;
