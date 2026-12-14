/**
 * PARTIDA VIVA — o jogo ENTRE os lances (Fase 12, pedido do fundador 10/10).
 *
 * Antes, entre os ~20 lances do plano o campo tocava a bola ao acaso. Agora:
 *   1. A POSSE vem do plano, minuto a minuto (`plan.fluxo`): quem tem a bola,
 *      em que terço, quem carrega. O time joga ali — e a bola chega em quem
 *      o motor diz que a teve.
 *   2. Quando a posse muda, a mudança vira REGRA no campo: roubada, LATERAL
 *      (no meio), TIRO DE META ou IMPEDIMENTO (quando quem perdeu estava no ataque).
 *   3. Cada um DECIDE pelo perfil: o driblador encara, o armador inverte com
 *      lançamento, o velocista recebe em profundidade, o cansado toca curto.
 *
 * Tudo determinístico (rnd do coreógrafo) — o filme continua idêntico.
 *
 * MOTOR DE POSSES, Fase 2: com `plan.jogadas` (motor novo) este módulo SÓ serve
 * plano antigo. O campo toca a posse real (`jogadaReal.ts`); `lateral` e
 * `tiroDeMeta` daqui são reusados quando o motor diz que aconteceram.
 */
import { C, L, TELEPORTE_ANTIGO, lim, type Corpo } from './fisica';
import { profundidade } from './forma';
import type { Coreografo } from './coreografo';
import { L as T } from '@/i18n/L';

export type PosseDoPlano = { lado: 'home' | 'away'; zona: 'def' | 'mid' | 'att'; roubou: boolean; ator: string };

const outroLado = (l: 'home' | 'away') => (l === 'home' ? 'away' : 'home');
const ARMADORES = new Set(['regista', 'maestro']);

/** Onde o time com a bola joga: o terço do plano (metros a partir do próprio gol), afinado pelo momento. */
export function xDaZona(co: Coreografo, lado: 'home' | 'away'): number {
  const dominio = lado === 'home' ? co.momento : 100 - co.momento;
  const p = co.posseDoPlano;
  const base = p && p.lado === lado ? (p.zona === 'def' ? 30 : p.zona === 'mid' ? 50 : 70) : 30 + dominio * 0.5;
  const metros = lim(base + (dominio - 50) * 0.1, 22, 84);
  return lado === 'home' ? metros : C - metros;
}

/** A posse do minuto chegou: se mudou de lado, a mudança acontece como regra do jogo. */
export function aplicarPosse(co: Coreografo, p: PosseDoPlano): void {
  const antes = co.posseDoPlano;
  co.posseDoPlano = p;
  co.carregadorDoMinuto = p.ator;
  // Já tem um reinício acontecendo (no modo Lances os minutos voam): troca em silêncio.
  // Lance do plano em cena (o campo pode estar atrás do relógio da Rápida — câmera lenta,
  // celular perdendo quadro): a posse muda depois, sem roubar a bola do escanteio montado.
  if (co.t < co.encenandoAte || co.posicionados.size) return;
  if (co.posse === p.lado || co.festa || co.t < co.reinicioAte) { co.posse = p.lado; return; }
  // A bola estava no ar: o passe é cortado onde ela está — e a troca acontece como regra.
  if (co.voo) { co.voo = null; co.dono = null; }
  const ataqueDeQuemPerdeu = antes?.zona === 'att' && antes.lado !== p.lado;
  const r = co.rnd();
  co.envolvidos = null;
  if (ataqueDeQuemPerdeu && r < 0.35) tiroDeMeta(co, p.lado);
  else if (ataqueDeQuemPerdeu && r < 0.6) impedimento(co, p.lado);
  else if (!ataqueDeQuemPerdeu && r < 0.3) lateral(co, p.lado);
  else roubada(co, p.lado, p.ator);
}

function roubada(co: Coreografo, lado: 'home' | 'away', ator: string): void {
  const prefer = co.corpos.find((c) => c.f.id === ator && c.f.lado === lado && Math.hypot(c.x - co.bola.x, c.z - co.bola.z) < 25);
  const ladrao = prefer ?? co.maisPerto(lado, co.bola.x, co.bola.z, true);
  if (!ladrao) { co.posse = lado; return; }
  ladrao.alvo = { x: co.bola.x, z: co.bola.z };
  co.reinicioAte = co.t + 1.2;
  // (LEGACY 5 · F1: com o bote antes da troca, se a bola está no pé de alguém)
  co.depois(0.3, () => { if (co.dono && co.dono.f.lado !== lado && !co.voo) co.gesto(ladrao, co.qualBote(ladrao, co.dono)); });
  co.depois(0.6, () => { ladrao.alvo = null; co.dono = ladrao; co.posse = lado; co.sons.push('roubada'); });
  co.proxToque = co.t + 1.6;
}

/**
 * `daJogada`: reinício de uma posse do plano (jogadaReal.ts) — corte rápido de transmissão: a bola sai, quem cobra
 * já aparece com ela e a posse real começa (nenhum passe inventado aqui; o primeiro toque é o do plano).
 */
export function lateral(co: Coreografo, lado: 'home' | 'away', daJogada = false): void {
  const ponto = { x: lim(co.bola.x, 4, C - 4), z: co.bola.z < L / 2 ? 0.3 : L - 0.3 };
  const total = daJogada ? 1.1 : 2.6;
  co.reinicioAte = co.t + total;
  co.proxToque = co.t + total;
  // 27/11: a bola sai do pé de quem está nela; sem ninguém nela, é corte de TV direto pra cobrança.
  const sai = co.bolaParaFora(ponto, daJogada ? 0.4 : 0.6, 0.4);
  co.fita(T('LATERAL', 'THROW-IN'), ponto.x, ponto.z, 1.6);
  const cobrador = co.maisPerto(lado, ponto.x, ponto.z, true);
  const cobra = daJogada ? 0.9 : 1.8;
  // Quem cobra está NA BOLA na hora da cobrança (corre se dá; senão o corte o põe a 1 m, com a bola já fora).
  if (cobrador) co.depois(sai, () => { co.cobradorNaBola(cobrador, ponto, Math.max(0.3, cobra - sai), lado); });
  co.depois(cobra, () => {
    co.posse = lado;
    if (!cobrador) return;
    cobrador.alvo = null;
    co.passoNormal(cobrador);
    co.voo = null; co.dono = cobrador;
    co.jeito(cobrador, 'lateral', 2.5);
    if (daJogada) return;
    const receptor = co.corpos.filter((c) => c.f.lado === lado && c !== cobrador && c.f.slot !== 'gol')
      .sort((a, b) => Math.hypot(a.x - ponto.x, a.z - ponto.z) - Math.hypot(b.x - ponto.x, b.z - ponto.z))[0];
    if (receptor) { co.passar(receptor, 0.7, 1.4); co.sons.push('passe'); }
  });
}

export function tiroDeMeta(co: Coreografo, lado: 'home' | 'away', daJogada = false): void {
  const linha = lado === 'home' ? 0.3 : C - 0.3;
  const goleiro = co.achar(lado, 'gol');
  // TELEPORTE NO CORTE (13/12, bateria do corpo: o goleiro "pulava" 8–9 m no clarão do corte): a bola vai pra linha da
  // pequena área do lado do goleiro, a 2,5 m dele (vale qualquer ponto da área de meta), e ele já sai andando pra ela
  // enquanto a bola sai — chega à vista em vez de aparecer nela. Sem goleiro, o ponto de antes (canto da pequena área).
  const ladoDaMarca = co.rnd() < 0.5 ? -1 : 1;
  const marca = { x: lado === 'home' ? 5.5 : C - 5.5, z: goleiro && !TELEPORTE_ANTIGO ? lim(goleiro.z + ladoDaMarca * 2.5, L / 2 - 8, L / 2 + 8) : L / 2 + ladoDaMarca * 8 };
  const total = daJogada ? 1.2 : 3.6;
  co.reinicioAte = co.t + total;
  co.proxToque = co.t + total;
  // A BOLA JÁ ESTÁ NA ÁREA DE META, parada (o chute pra fora do lance já a pôs lá — encenacao.ts): o goleiro vai nela e
  // cobra. Antes ela saía DE NOVO pela linha de fundo (do pé do goleiro, que o corte tinha posto nela) e voltava num
  // corte; com o goleiro chegando correndo (13/12), virava dois cortes.
  const armada = !TELEPORTE_ANTIGO && goleiro && !co.voo && Math.abs(co.bola.x - (lado === 'home' ? 5.5 : C - 5.5)) < 1.5 && Math.abs(co.bola.z - L / 2) < 9.2 && co.bola.h < 0.2;
  if (armada) {
    const p = { x: co.bola.x, z: co.bola.z };
    co.dono = null;
    co.fita(T('TIRO DE META', 'GOAL KICK'), p.x, p.z, 1.8);
    co.cobradorNaBola(goleiro, p, daJogada ? 0.95 : 2.75, lado);
    co.depois(daJogada ? 1.0 : 2.8, () => {
      co.posse = lado;
      goleiro.alvo = null; co.passoNormal(goleiro); co.voo = null; co.dono = goleiro;
      if (daJogada) return;
      const alvo = co.corpos.filter((c) => c.f.lado === lado && c.f.slot !== 'gol').sort((a, b) => Math.abs(a.x - C / 2) - Math.abs(b.x - C / 2))[0];
      if (alvo) { co.passar(alvo, 1.4, 4); co.sons.push('passe'); }
    });
    return;
  }
  // 27/11: a bola passa da linha de fundo saindo do pé de alguém (ou é corte direto); depois, CORTE pra cobrança:
  // a bola na marca e o goleiro nela — a bola nunca rola sozinha da linha até a marca.
  const voa = co.bolaParaFora({ x: linha, z: lim(co.bola.z, L / 2 - 18, L / 2 + 18) }, daJogada ? 0.45 : 0.7, 0.8);
  co.fita(T('TIRO DE META', 'GOAL KICK'), linha, co.bola.z, 1.8);
  if (goleiro && co.dono !== goleiro && !TELEPORTE_ANTIGO && goleiro.x > 0.3 && goleiro.x < C - 0.3) co.correr(goleiro, marca, daJogada ? 0.95 : 2.6);
  // Um corte só: se a bola já saiu pelo corte (ninguém nela), ele já volta com a bola na marca e o goleiro nela.
  // (o prazo do goleiro é o que falta de verdade até a cobrança: com a bola saindo pelo corte direto, o tempo todo)
  const cobraEm = daJogada ? 1.0 : 2.8, cortaEm = voa === 0 ? 0 : daJogada ? 0.5 : 1.2;
  const naMarca = () => {
    co.voo = null; co.vooEspera = null; co.dono = null;
    co.bola = { x: marca.x, z: marca.z, h: 0 }; co.pbola = { ...co.bola };
    co.marcarCorte();
    if (goleiro) co.cobradorNaBola(goleiro, marca, TELEPORTE_ANTIGO ? (daJogada ? 0.45 : 1.5) : Math.max(0.45, cobraEm - cortaEm - 0.05), lado);
  };
  if (voa === 0) naMarca();
  else co.depois(cortaEm, naMarca);
  co.depois(cobraEm, () => {
    co.posse = lado;
    if (goleiro) { goleiro.alvo = null; co.passoNormal(goleiro); co.voo = null; co.dono = goleiro; }
    if (daJogada) return;
    const alvo = co.corpos.filter((c) => c.f.lado === lado && c.f.slot !== 'gol')
      .sort((a, b) => Math.abs(a.x - C / 2) - Math.abs(b.x - C / 2))[0];
    if (alvo) { co.passar(alvo, 1.4, 4); co.sons.push('passe'); }
  });
}

function impedimento(co: Coreografo, lado: 'home' | 'away'): void {
  // `lado` é quem defende (e fica com a bola). O atacante passa da linha do último zagueiro.
  const ataca = outroLado(lado);
  const defensores = co.corpos.filter((c) => c.f.lado === lado && c.f.slot !== 'gol');
  if (!defensores.length) { roubada(co, lado, ''); return; }
  const ultimo = lado === 'away' ? Math.max(...defensores.map((c) => c.x)) : Math.min(...defensores.map((c) => c.x));
  const dir = ataca === 'home' ? 1 : -1;
  const corredor = co.achar(ataca, 'ata') ?? co.maisPerto(ataca, co.bola.x, co.bola.z, true);
  const passador = co.dono && co.dono.f.lado === ataca ? co.dono : co.maisPerto(ataca, co.bola.x, co.bola.z, true);
  if (!corredor || !passador || corredor === passador) { roubada(co, lado, ''); return; }
  const ponto = { x: lim(ultimo + dir * 3.5, 3, C - 3), z: lim(corredor.z, 10, L - 10) };
  corredor.alvo = { ...ponto };
  co.reinicioAte = co.t + 3.6;
  co.proxToque = co.t + 3.6;
  co.depois(0.5, () => {
    co.voo = { x0: co.bola.x, z0: co.bola.z, x1: ponto.x, z1: ponto.z, t: 0, dur: 0.8, altura: 0.6, para: corredor, fixo: true };
    co.dono = null;
    co.sons.push('passe');
  });
  co.depois(1.4, () => {
    co.fita(T('IMPEDIMENTO', 'OFFSIDE'), 0, 0, 1.8, true, corredor);
    co.sons.push('apito');
    corredor.alvo = null;
    co.dono = null;
  });
  co.depois(2.8, () => {
    co.posse = lado;
    const cobrador = co.maisPerto(lado, ponto.x, ponto.z, true);
    if (!cobrador) return;
    co.voo = null;
    co.dono = cobrador;
    const receptor = co.corpos.filter((c) => c.f.lado === lado && c !== cobrador && c.f.slot !== 'gol')
      .sort((a, b) => Math.hypot(a.x - ponto.x, a.z - ponto.z) - Math.hypot(b.x - ponto.x, b.z - ponto.z))[1];
    if (receptor) { co.passar(receptor, 0.9, 0.5); co.sons.push('passe'); }
  });
}

/**
 * Um toque entre os lances — o portador DECIDE pelo perfil dele.
 * Devolve true se fez algo (o coreógrafo agenda o próximo toque).
 */
export function decidirToque(co: Coreografo, daVez: Corpo): boolean {
  const lado = daVez.f.lado;
  const dir = lado === 'home' ? 1 : -1;
  const avanco = profundidade(lado, daVez.x);
  const colegas = co.corpos.filter((c) => c.f.lado === lado && c !== daVez && c.f.slot !== 'gol');
  const cansado = daVez.f.fadiga > 70;

  // 1) O DRIBLADOR ENCARA: conduz pra cima do marcador no campo de ataque.
  //    Só com campo pela frente: colado na linha de fundo ele não encara o nada (ficava parado).
  const alvoDoDrible = { x: lim(daVez.x + dir * 9, 4, C - 4), z: lim(daVez.z + (L / 2 - daVez.z) * 0.2, 4, L - 4) };
  const temCampo = Math.abs(alvoDoDrible.x - daVez.x) > 5;
  if (!cansado && temCampo && avanco > 0.45 && (daVez.f.classe === 'ponta_driblador' || (daVez.f.drible ?? 0) >= 78) && co.rnd() < 0.45) {
    const alvo = alvoDoDrible;
    daVez.alvo = alvo;
    const marcador = co.maisPerto(lado === 'home' ? 'away' : 'home', alvo.x, alvo.z, true);
    if (marcador) marcador.alvo = { x: alvo.x, z: alvo.z };
    co.depois(1.3, () => { daVez.alvo = null; if (marcador) marcador.alvo = null; });
    co.proxToque = co.t + 1.6;
    return true;
  }
  // 2) O ARMADOR INVERTE: lançamento pro lado oposto, à frente.
  if (!cansado && (ARMADORES.has(daVez.f.classe ?? '') || (daVez.f.passe ?? 0) >= 80) && co.rnd() < 0.4) {
    const longe = colegas.filter((c) => Math.abs(c.z - daVez.z) > 20 && (c.x - daVez.x) * dir > -2)
      .sort((a, b) => Math.abs(b.z - daVez.z) - Math.abs(a.z - daVez.z))[0];
    if (longe) {
      if (ARMADORES.has(daVez.f.classe ?? '')) co.arcos.push({ x0: co.bola.x, z0: co.bola.z, x1: longe.x, z1: longe.z, em: co.t });
      co.passar(longe, 1.2, 3);
      co.sons.push('passe');
      co.proxToque = co.t + 2.2;
      return true;
    }
  }
  // 3) O VELOCISTA ATACA AS COSTAS: bola em profundidade, no espaço.
  if (avanco > 0.5 && co.rnd() < 0.35) {
    const vel = colegas.find((c) => c.f.classe === 'velocista' && (c.x - daVez.x) * dir > 4);
    if (vel) {
      const espaco = { x: lim(vel.x + dir * 8, 3, C - 3), z: vel.z };
      vel.alvo = { ...espaco };
      co.voo = { x0: co.bola.x, z0: co.bola.z, x1: espaco.x, z1: espaco.z, t: 0, dur: 0.9, altura: 0.3, para: vel, fixo: true };
      co.dono = null;
      co.depois(1.4, () => { vel.alvo = null; });
      co.sons.push('passe');
      co.proxToque = co.t + 2;
      return true;
    }
  }
  // 4) A bola chega em quem o plano diz que a carregou neste minuto.
  const carregador = co.carregadorDoMinuto ? colegas.find((c) => c.f.id === co.carregadorDoMinuto) : undefined;
  if (carregador && carregador !== co.ultimoPassador && Math.hypot(carregador.x - daVez.x, carregador.z - daVez.z) < 40) {
    co.carregadorDoMinuto = null;
    const longe = Math.hypot(carregador.x - daVez.x, carregador.z - daVez.z) > 22;
    co.passar(carregador, longe ? 1.1 : 0.7, longe ? 2.4 : 0.3);
    co.sons.push('passe');
    co.proxToque = co.t + 1.6 + co.rnd() * 1.2;
    return true;
  }
  // 5) O resto: passe pra quem está mais perto da zona de jogo — o cansado toca curto.
  const xAlvo = xDaZona(co, lado);
  const alcance = cansado ? 16 : 34;
  // Ninguém no alcance (o cansado isolado): toca no mais perto, onde estiver — senão a bola parava no pé dele pra sempre.
  const noAlcance = colegas.filter((c) => Math.hypot(c.x - daVez.x, c.z - daVez.z) < alcance);
  const maisPerto = [...colegas].sort((a, b) => Math.hypot(a.x - daVez.x, a.z - daVez.z) - Math.hypot(b.x - daVez.x, b.z - daVez.z)).slice(0, 2);
  const perto = noAlcance.length ? noAlcance : maisPerto;
  // Sem pingue-pongue: não devolve pra quem acabou de passar (só se não houver mais ninguém).
  const semVolta = perto.filter((c) => c !== co.ultimoPassador);
  const opcoes = semVolta.length ? semVolta : perto;
  if (!opcoes.length) return false;
  let alvo = opcoes[0]!, melhor = Infinity;
  for (const c of opcoes) {
    const nota = Math.abs(c.x - xAlvo) * 0.6 + Math.hypot(c.x - daVez.x, c.z - daVez.z) * 0.3 + co.rnd() * 14;
    if (nota < melhor) { melhor = nota; alvo = c; }
  }
  const longe = Math.hypot(alvo.x - daVez.x, alvo.z - daVez.z) > 22;
  // Ele vira pro companheiro antes de tocar (corpo.ts): o passe sai 0,3 s depois, de frente.
  // (só quando é ele que está com a bola; senão o toque sai na hora, como sempre)
  const toca = () => { co.passar(alvo, longe ? 1.1 : 0.7, longe ? 2.4 : 0.3); co.sons.push('passe'); };
  if (co.dono === daVez) {
    co.mirasAgendadas.push({ em: co.t + 0.3, de: daVez, para: alvo, x: alvo.x, z: alvo.z });
    co.depois(0.3, () => { if (!co.voo) toca(); });
  } else toca();
  co.proxToque = co.t + (cansado ? 2.2 : 1.6) + co.rnd() * 1.6;
  return true;
}
