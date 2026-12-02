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
import { BOLA_PERTO, C, L, lim, type Corpo } from './fisica';
import type { Coreografo } from './coreografo';
import { lateral, tiroDeMeta } from './jogoAmbiente';
import { armarFalta, jeitoDaFalta } from './bolaParada';
import { L as T } from '@/i18n/L';

import { PREPARO_DO_REINICIO, SO_EM_LANCE, espacoDaAcao, fatorDoMinuto } from './ritmo';

const VOA = new Set(['passe', 'lancamento', 'cruzamento']);
const CORRE = new Set(['conducao', 'drible']);
/** Jogada combinada: 'tabela' é do plano (o motor a jogou); 'triangulo' é o terceiro homem que o campo põe num passe longo. */
type Combinada = 'triangulo' | 'tabela';

/** Duração natural de uma ação (s), pela distância — a mesma régua do cronograma dos lances. */
export function duracaoDaAcao(ac: AcaoDaJogada, de: { x: number; z: number }): number {
  const dist = Math.hypot(ac.x - de.x, ac.z - de.z);
  if (VOA.has(ac.t)) return lim(dist / 24, 0.35, 1.1);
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
    const d = espacoDaAcao(resto[i]!);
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
export function tocarJogada(co: Coreografo, j: JogadaDoPlano, adiada = false, faltaCobrada = false): void {
  const lado = ladoDe(j);
  // Quanto dura um minuto na tela agora (média das chegadas): é o orçamento da jogada.
  // O relógio agora varia com a jogada (ritmo.ts): mede-se o minuto-BASE (o que passou ÷ o fator da jogada anterior).
  if (adiada) { /* a posse que esperou a cena: o relógio já foi medido quando ela chegou */ } else if (co.jogadaChegouEm >= 0) {
    const passou = lim((co.t - co.jogadaChegouEm) / co.fatorDaJogada, 0.5, 4);
    co.minutoNaTela = co.minutoNaTela < 0 ? passou : co.minutoNaTela * 0.6 + passou * 0.4;
  }
  co.jogadaChegouEm = co.t;
  co.fatorDaJogada = fatorDoMinuto(j);
  // A FALTA da posse anterior ainda está sendo armada (todos indo pro lugar): esta posse espera a cobrança sair —
  // senão o minuto seguinte atropelava a bola parada no meio (27/11: a barreira nunca se formava).
  if (co.cobranca?.tipo === 'falta' && co.t < co.reinicioAte && !co.posicionados.size && !co.festa) {
    co.jogadaPendente = j;
    co.depois(co.reinicioAte - co.t + 0.15, () => { if (co.jogadaPendente === j) tocarJogada(co, j, true); });
    return;
  }
  co.jogadaPendente = null;
  co.jogadaSeq++;
  for (const c of co.jogadaAlvos) c.alvo = null;
  co.jogadaAlvos.clear();
  if (co.t < co.encenandoAte || co.posicionados.size || co.festa) {
    co.posse = lado;
    // CRONOLOGIA (26/11): a posse não some quando o lance anterior ainda está em cena — ela ESPERA a cena acabar
    // e é contada logo depois (comprimida no que sobrar do minuto). Sumida, a bola ficava lá atrás e o lance
    // seguinte tinha de atravessar o campo inteiro pra começar.
    const falta = co.encenandoAte - co.t;
    if (!adiada && !co.festa && Number.isFinite(falta) && falta > 0 && falta < 4) {
      const seq = co.jogadaSeq;
      co.depois(falta + 0.05, () => { if (seq === co.jogadaSeq && !co.posicionados.size && !co.festa) tocarJogada(co, j, true); });
    }
    return;
  }

  // (só agora: a posse que espera o lance em cena não apaga a mira dos toques do lance)
  co.mirasAgendadas = [];
  co.passesAgendados = [];
  const seq = co.jogadaSeq;
  const vale = () => seq === co.jogadaSeq;
  const por = (id: string | null | undefined) => (id ? co.corpos.find((c) => c.f.id === id) ?? null : null);
  const orcamento = (co.minutoNaTela < 0 ? 1.1 : co.minutoNaTela) * co.fatorDaJogada * 0.92;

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
    if (p && co.dono !== p && !co.voo) co.dono = p;
    return;
  }

  // 2) As ações, comprimidas pro tempo do minuto.
  const acoes = cortarParaCaber(j.acoes, Math.max(0.6, orcamento - t0), co.bola);
  let t = t0;
  let onde = { x: co.bola.x, z: co.bola.z };
  // Ponte: a 1ª ação é de alguém do mesmo time que não está com a bola — ela chega nele
  // (é o pedaço da posse que o relógio pulou), sem teleporte.
  const abre = acoes[0];
  if (abre && abre.t !== 'desarme') {
    const de = por(abre.de);
    if (de && co.dono && co.dono !== de && co.dono.f.lado === de.f.lado) {
      const dur = duracaoDaAcao({ ...abre, x: de.x, z: de.z }, onde);
      co.mirasAgendadas.push({ em: co.t + t, de: co.dono, para: de, x: de.x, z: de.z });
      co.depois(t, () => { if (vale() && !co.voo) { co.passar(de, dur, 0.3); co.sons.push('passe'); } });
      t += dur;
    } else if (de && (!co.dono || co.dono.f.lado !== de.f.lado)) {
      // A bola estava solta ou com o rival: quem age primeiro vai buscá-la.
      seguir(co, de, onde);
      // Fica com ela quando CHEGA nela (antes, ganhava a bola a 20 m e ela rolava sozinha até ele).
      co.depois(t + 0.5, () => { if (vale() && !co.voo && Math.hypot(de.x - co.bola.x, de.z - co.bola.z) <= BOLA_PERTO) co.dono = de; });
      t += 0.6;
    }
  }
  for (let i = 0; i < acoes.length; i++) {
    const ac = acoes[i]!;
    const de = por(ac.de);
    const para = por(ac.para);
    if (!de) continue;
    const ponto = { x: ac.x, z: ac.z };
    const falhou = ac.ok === 0;
    // TABELA de verdade (motor, 24/11): A toca em B e B devolve pra A na frente — a fita sai na devolução.
    const antes = i > 0 ? acoes[i - 1]! : null;
    const tabela = !falhou && ac.t === 'passe' && !!antes && antes.t === 'passe' && antes.ok !== 0 && antes.de === ac.para && antes.para === ac.de
      && Math.abs(ac.x - antes.x) > 5;
    const comb: Combinada | null = !falhou && ac.t === 'passe' && para ? (tabela ? 'tabela' : 'triangulo') : null;
    const dur = espacoDaAcao(ac);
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
    // O corpo de quem vai tocar vira pro alvo antes da bola sair (corpo.ts: a "mira" do próximo passe).
    if (VOA.has(ac.t)) co.mirasAgendadas.push({ em: co.t + t, de, para: ac.t === 'passe' && !falhou ? para : null, x: ac.x, z: ac.z });
    co.depois(t, () => { if (vale()) executar(co, ac, de, para, ponto, dur, falhou, vale, comb); });
    t += dur;
    onde = ponto;
  }
  co.jogadaAte = co.t + t;
  co.proxToque = co.jogadaAte + 0.4;
}

/** Corre pra um ponto (e o alvo é solto quando a próxima jogada chegar). */
function seguir(co: Coreografo, c: Corpo, ponto: { x: number; z: number }): void {
  c.alvo = { x: lim(ponto.x, 0.6, C - 0.6), z: lim(ponto.z, 0.6, L - 0.6) };
  co.jogadaAlvos.add(c);
}

/** Vetor encurtado a `max` metros. */
function ate(dx: number, dz: number, max: number): { x: number; z: number } {
  const d = Math.hypot(dx, dz);
  return d <= max || d === 0 ? { x: dx, z: dz } : { x: (dx / d) * max, z: (dz / d) * max };
}

/** Voo de um passe rasteiro (ou meio alto, se longo) ao PÉ de quem recebe — a bola persegue o corpo. */
function tocarPara(co: Coreografo, de: Corpo, recebe: Corpo, teto: number): number {
  const dist = Math.hypot(recebe.x - co.bola.x, recebe.z - co.bola.z);
  const dur = lim(dist / 22, 0.3, teto);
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

function executar(co: Coreografo, ac: AcaoDaJogada, de: Corpo, para: Corpo | null, ponto: { x: number; z: number }, dur: number, falhou: boolean, vale: () => boolean, comb: Combinada | null = null): void {
  // Os passos de dentro da ação também conferem: a jogada seguinte já pode ter chegado.
  const depois = (seg: number, faz: () => void) => co.depois(seg, () => { if (vale()) faz(); });
  const rival = de.f.lado === 'home' ? 'away' : 'home';
  switch (ac.t) {
    case 'passe': {
      // O ponto do plano é o centro de uma célula de 35 m: tocado ao pé da letra, o passe ia pra um
      // ponto vazio a 30–60 m. Aqui a bola vai AO PÉ de quem recebe, e ele recebe andando pro ponto do plano.
      if (falhou || !para) {
        // Errou: a bola sai rumo a quem ia receber e o rival mais perto do caminho corta.
        const alvo = para ? { x: de.x + (para.x - de.x) * 0.7, z: de.z + (para.z - de.z) * 0.7 } : ponto;
        const ladrao = co.maisPerto(rival, alvo.x, alvo.z, true);
        if (!ladrao) break;
        seguir(co, ladrao, alvo);
        // A bola sai NA DIREÇÃO de quem ia receber (o corpo de quem toca já está virado pra ele) e o rival corta no caminho.
        const dist = Math.hypot(alvo.x - co.bola.x, alvo.z - co.bola.z);
        const d = lim(dist / 22, 0.3, dur * 0.9);
        co.ultimoPassador = de;
        co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: alvo.x, z1: alvo.z, t: 0, dur: d, altura: dist > 26 ? 1.3 : 0.3, para: ladrao, fixo: true }, de);
        co.sons.push('passe');
        depois(d, () => { co.posse = ladrao.f.lado; });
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
    case 'lancamento':
    case 'cruzamento': {
      // Bola longa: vai ao PONTO (o do plano) e quem recebe ataca o ponto. Falhou: o rival mais perto dali corta.
      const recebe = falhou ? co.maisPerto(rival, ponto.x, ponto.z, true) : para;
      if (recebe) seguir(co, recebe, ponto);
      co.ultimoPassador = de;
      const dist = Math.hypot(ponto.x - co.bola.x, ponto.z - co.bola.z);
      const voa = lim(dist / 24, 0.45, dur);
      co.lancar({ x0: co.bola.x, z0: co.bola.z, x1: ponto.x, z1: ponto.z, t: 0, dur: voa, altura: ac.t === 'cruzamento' ? 2.4 : 1.8, para: recebe, fixo: !recebe || ac.t === 'cruzamento' }, de);
      if (ac.t === 'lancamento' && (de.f.classe === 'regista' || de.f.classe === 'maestro')) co.arcos.push({ x0: co.bola.x, z0: co.bola.z, x1: ponto.x, z1: ponto.z, em: co.t });
      co.sons.push('passe');
      if (falhou && recebe) depois(voa, () => { co.posse = recebe.f.lado; });
      break;
    }
    case 'conducao':
    case 'drible': {
      if (!co.voo) co.dono = de;
      // Corre o que dá pra correr no tempo da ação, na direção do ponto do plano.
      const passo = ate(ponto.x - de.x, ponto.z - de.z, ac.t === 'drible' ? 6 : dur * 7);
      const fim = { x: de.x + passo.x, z: de.z + passo.z };
      seguir(co, de, fim);
      if (para) seguir(co, para, ac.t === 'drible' && !falhou ? { x: de.x, z: de.z } : fim);
      if (falhou) {
        // Perdeu: o marcador (ou o rival mais perto) fica com a bola no fim da corrida.
        const ladrao = para ?? co.maisPerto(rival, fim.x, fim.z, true);
        depois(dur * 0.7, () => {
          if (!ladrao) return;
          co.dono = ladrao; co.posse = ladrao.f.lado; co.voo = null;
          co.sons.push('roubada');
          co.fita(T('ROUBOU!', 'WON IT!'), 0, 0, 1.2, false, ladrao);
        });
      } else if (ac.t === 'drible' && ac.skill) {
        co.registrarSkill(ac.skill, ac.skill_nota ?? 0, de);
      }
      break;
    }
    case 'desarme': {
      seguir(co, de, { x: co.bola.x, z: co.bola.z });
      // Antes do fim da ação (o passo arredonda até 0,1 s): a próxima ação não pode ser atropelada.
      depois(Math.min(dur, 0.6) * 0.65, () => {
        co.voo = null; co.dono = de; co.posse = de.f.lado;
        co.gesto(de, 'desarme');
        co.sons.push('roubada');
      });
      break;
    }
    case 'falta': {
      // Quem derruba chega em quem conduzia; apito e a fita. A cobrança é a posse seguinte.
      if (para) seguir(co, de, { x: para.x, z: para.z });
      depois(Math.min(dur, 0.6) * 0.65, () => {
        co.sons.push('apito');
        co.gesto(de, 'falta'); co.gesto(para, 'tombo');
        co.fita(T('FALTA', 'FOUL'), 0, 0, 1.4, false, para ?? de);
        co.levarBola(ponto, 12);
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
  co.voo = null; co.dono = null;
  const bola = { x: co.bola.x, z: co.bola.z };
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
    const dentro = co.t - desde < FALTA_MAX + 1.0 - 1e-6 && co.corpos.some((c) => c.f.lado !== lado && c.f.slot !== 'gol' && !co.expulsos.has(c) && Math.hypot(c.x - co.bola.x, c.z - co.bola.z) < 8);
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
