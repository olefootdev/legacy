/**
 * PARTIDA VIVA — bola parada (feedback do fundador, 10/10).
 *
 * "Quando sai um escanteio a bola vai até o canto e, sem ninguém ir lá, é
 * cruzada na área." Agora, antes de cada bola parada o jogo PARA e os dois
 * times se posicionam, como na TV:
 *   - ESCANTEIO: o cobrador corre até a bandeirinha; atacantes no 1º pau, no
 *     2º pau, na marca do pênalti e na entrada da área, cada um com o seu
 *     marcador colado (do lado do gol); goleiro na linha; um zagueiro no 1º pau;
 *     dois de cada lado lá atrás, de olho no contra-ataque.
 *   - FALTA: barreira a 9,15 m da bola, na linha do gol; goleiro cobrindo o
 *     outro canto; o cobrador toma distância; gente na área pro cruzamento.
 *   - PÊNALTI: todo mundo fora da área (na meia-lua e na linha da grande área);
 *     goleiro na linha; o batedor na marca, tomando distância.
 *
 * Só ALVOS (pra onde cada um corre) — o movimento continua sendo o do
 * coreógrafo, determinístico. A bola vai rolando até o lugar da cobrança.
 */
import type { AcaoDeLance } from '@/match/quickPlanTypes';
import { C, L, lim, type Corpo } from './fisica';
import type { Coreografo } from './coreografo';

export type TipoDeBolaParada = 'escanteio' | 'falta' | 'penalti';

const BARREIRA_M = 9.15;
const ORDEM_DE_AREA = ['zag1', 'zag2', 'ata', 'mc1', 'pe', 'pd', 'mc2', 'vol', 'le', 'ld'];

/**
 * Coloca o ALVO e registra o jogador como posicionado (o fim da jogada solta). Sem corte (26/11): quem está
 * longe CORRE pra chegar no prazo da cobrança (até um sprint) — ninguém aparece no lugar.
 */
function ir(co: Coreografo, c: Corpo | null | undefined, x: number, z: number, folga = 0.8): void {
  if (!c) return;
  // A bola está FORA DE JOGO: quem não chega trotando no prazo da cobrança entra pelo corte de transmissão
  // (a tela escurece um instante) a uma distância de trote do lugar — e chega andando, à vista.
  // `folga` < 0,8: tem que chegar ANTES (o cobrador, que bate na bola).
  const perto = TROTE * prazoAtual * folga;
  const d = Math.hypot(c.x - x, c.z - z);
  if (d > perto + 1.5) co.cortar(c, { x, z }, Math.max(1.5, perto));
  else if (folga < 0.8 && d > 1.5) {
    // Quem bate na bola: se estava correndo pro outro lado, conta o tempo de frear e virar (inércia).
    const afasta = Math.max(0, ((c.x - x) * c.vx + (c.z - z) * c.vz) / d);
    if (afasta / 5 + d / 8 + 0.3 > prazoAtual * 0.9) co.cortar(c, { x, z }, Math.max(1, Math.min(perto, 8 * (prazoAtual * 0.9 - 0.3))));
  }
  co.correr(c, { x, z }, prazoAtual * (folga / 0.8));
  co.posicionados.add(c);
}

/** Passo de quem vai se posicionar numa bola parada (m/s): um trote, não um sprint. */
const TROTE = 6;

/** Atacantes que vão pra área, na ordem de quem sobe pro cabeceio. */
function praArea(time: Corpo[], fora: Set<Corpo>, n: number): Corpo[] {
  const livres = time.filter((c) => !fora.has(c) && c.f.slot !== 'gol');
  livres.sort((a, b) => {
    const ia = ORDEM_DE_AREA.indexOf(a.f.slot), ib = ORDEM_DE_AREA.indexOf(b.f.slot);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  return livres.slice(0, n);
}

/** Marcação: cada atacante pega o defensor mais perto (sem repetir). */
function marcar(co: Coreografo, atacantes: { c: Corpo; x: number; z: number }[], defensores: Corpo[], dirGol: number): Set<Corpo> {
  const usados = new Set<Corpo>();
  for (const a of atacantes) {
    const d = defensores.filter((k) => !usados.has(k)).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0];
    if (!d) break;
    usados.add(d);
    ir(co, d, a.x + dirGol * 1.1, a.z + 0.6); // colado, do lado do gol
  }
  return usados;
}

/**
 * Monta a bola parada que a ação `i` vai cobrar. `lado` = quem cobra (ataca).
 * Devolve onde a bola fica parada.
 */
/** Segundos até a cobrança (quem está longe corre mais pra chegar). */
let prazoAtual = 2.8;

/** Monta a bola parada; `prazo` = segundos até a cobrança (a preparação do cronograma). */
export function montarBolaParada(
  co: Coreografo, tipo: TipoDeBolaParada, acoes: readonly AcaoDeLance[], i: number, lado: 'home' | 'away',
  por: (id: string | null) => Corpo | null, prazo = 2.8,
): { x: number; z: number } {
  prazoAtual = Math.max(0.3, prazo);
  // A bola está fora de jogo enquanto a bola parada é montada: o corte de TV daqui é legítimo (a régua confere).
  co.montandoBolaParada = true;
  try {
    return montar(co, tipo, acoes, i, lado, por);
  } finally {
    co.montandoBolaParada = false;
    prazoAtual = 2.8;
  }
}

function montar(
  co: Coreografo, tipo: TipoDeBolaParada, acoes: readonly AcaoDeLance[], i: number, lado: 'home' | 'away',
  por: (id: string | null) => Corpo | null,
): { x: number; z: number } {
  const ac = acoes[i]!;
  const casa = lado === 'home';
  const dirGol = casa ? 1 : -1;
  const gx = casa ? C : 0;                 // linha do gol que se ataca
  const mx = (dist: number) => gx - dirGol * dist; // x a `dist` metros da linha do gol
  // Expulso não volta pra bola parada (o corte de transmissão o trazia de volta pro campo).
  const atacam = co.corpos.filter((c) => c.f.lado === lado && !co.expulsos.has(c));
  const defendem = co.corpos.filter((c) => c.f.lado !== lado && !co.expulsos.has(c));
  const goleiro = co.achar(casa ? 'away' : 'home', 'gol');
  const cobrador = por(ac.de);
  co.dono = null;

  if (tipo === 'penalti') {
    const marca = { x: mx(11), z: L / 2 };
    co.bolaPraCobranca(marca, prazoAtual);
    if (cobrador) co.cortar(cobrador, { x: marca.x - dirGol * 2.2, z: marca.z - 0.8 }, 0.8);
    ir(co, cobrador, marca.x - dirGol * 2.2, marca.z - 0.8, 0.55);
    ir(co, goleiro, mx(0.4), L / 2);
    // Todo o resto fora da área: na linha da grande área e na meia-lua, intercalados.
    const resto = co.corpos.filter((c) => c !== cobrador && c !== goleiro && c.f.slot !== 'gol' && !co.expulsos.has(c));
    // Metade na linha da grande área (espalhada), metade em volta da meia-lua — sem fila única.
    resto.forEach((c, k) => {
      if (k % 2 === 0) {
        const j = k / 2;
        ir(co, c, mx(18.2) - dirGol * ((j % 2) * 1.2), 15 + j * (38 / 9));
      } else {
        const j = (k - 1) / 2, ang = -1.1 + j * (2.2 / 9);
        ir(co, c, mx(11 + 12.5 * Math.cos(ang)) - dirGol * ((j % 3) * 1.5), L / 2 + 12.5 * Math.sin(ang) * 1.6);
      }
    });
    // O goleiro de quem cobra fica no gol dele.
    const meuGoleiro = co.achar(lado, 'gol');
    if (meuGoleiro) ir(co, meuGoleiro, casa ? 4 : C - 4, L / 2);
    return marca;
  }

  if (tipo === 'escanteio') {
    // A bandeirinha do lado por onde a bola saiu (o desvio anterior), senão pelo alvo do cruzamento.
    const saiu = acoes[i - 1]?.t === 'desvio' ? acoes[i - 1]! : ac;
    const zCanto = saiu.z < L / 2 ? 0.6 : L - 0.6;
    const canto = { x: gx - dirGol * 0.6, z: zCanto };
    co.bolaPraCobranca(canto, prazoAtual);
    if (cobrador) co.cortar(cobrador, { x: canto.x - dirGol * 0.4, z: canto.z + (zCanto < L / 2 ? 0.8 : -0.8) }, 0.8);
    ir(co, cobrador, canto.x - dirGol * 0.4, canto.z + (zCanto < L / 2 ? 0.8 : -0.8), 0.55);
    const perto = zCanto < L / 2 ? -1 : 1; // sinal do 1º pau
    const pontos = [
      { x: mx(5), z: L / 2 + perto * 4 },    // 1º pau
      { x: mx(6.5), z: L / 2 - perto * 5 },  // 2º pau
      { x: mx(8), z: L / 2 },                // no meio da pequena área
      { x: mx(11), z: L / 2 - perto * 2 },   // marca do pênalti
      { x: mx(17), z: L / 2 + perto * 3 },   // entrada da área (rebote)
    ];
    const autor = por(acoes[i]?.para ?? null);
    const fora = new Set<Corpo>([cobrador, co.achar(lado, 'gol')].filter((c): c is Corpo => !!c));
    const naArea = praArea(atacam, fora, pontos.length);
    // Quem vai cabecear fica no ponto mais perto de onde a bola vai cair.
    if (autor && !naArea.includes(autor) && autor !== cobrador) naArea[naArea.length - 1] = autor;
    const alvoDoCruzamento = { x: ac.x, z: ac.z };
    const ordenados = [...pontos].sort((a, b) => Math.hypot(a.x - alvoDoCruzamento.x, a.z - alvoDoCruzamento.z) - Math.hypot(b.x - alvoDoCruzamento.x, b.z - alvoDoCruzamento.z));
    const fila = autor && naArea.includes(autor) ? [autor, ...naArea.filter((c) => c !== autor)] : naArea;
    const posicoes = fila.map((c, k) => ({ c, ...ordenados[k]! }));
    for (const p of posicoes) ir(co, p.c, p.x, p.z);
    const defensores = defendem.filter((c) => c !== goleiro);
    const marcadores = marcar(co, posicoes.slice(0, 4), defensores, dirGol);
    ir(co, goleiro, mx(0.6), L / 2 + perto * 1.5);
    const sobra = defensores.filter((c) => !marcadores.has(c));
    ir(co, sobra[0], mx(1.2), L / 2 + perto * 4.6);   // zagueiro no 1º pau
    ir(co, sobra[1], mx(18), L / 2 - perto * 4);      // rebote
    // Lá atrás: os outros de cada time perto do meio-campo (contra-ataque).
    sobra.slice(2).forEach((c, k) => ir(co, c, C / 2 + dirGol * (6 + k * 3), L / 2 + (k % 2 ? 12 : -12)));
    atacam.filter((c) => !fora.has(c) && !fila.includes(c) && c.f.slot !== 'gol')
      .forEach((c, k) => ir(co, c, C / 2 - dirGol * (2 + k * 4), L / 2 + (k % 2 ? 10 : -10)));
    return canto;
  }

  // FALTA: a bola onde houve a falta (a ação anterior). O time que cobra LÊ a falta: perto do gol e de frente,
  // vai direto (cobranca_falta); de lado ou longe, cruza na área (cruzamento) — e cada um se posiciona pra isso.
  const lugar = acoes[i - 1]?.t === 'falta' ? acoes[i - 1]! : ac;
  const bola = { x: lugar.x, z: lugar.z };
  co.bolaPraCobranca(bola, prazoAtual);
  armarFalta(co, lado, bola, cobrador, ac.t === 'cobranca_falta' ? 'direta' : 'cruzada', { x: ac.x, z: ac.z });
  return bola;
}

/** A falta lida pelo time: chute direto, cruzamento na área ou só reinício (longe do gol). */
export type JeitoDaFalta = 'direta' | 'cruzada' | 'curta';

/** Longe do gol, a falta é só um reinício; perto (até 35 m), é bola parada com barreira e área. */
export function jeitoDaFalta(lado: 'home' | 'away', bola: { x: number; z: number }): JeitoDaFalta {
  const gx = lado === 'home' ? C : 0;
  const dist = Math.hypot(gx - bola.x, L / 2 - bola.z);
  if (dist > 35) return 'curta';
  // De frente pro gol (até ~30° do eixo) e a até 30 m: dá pra bater direto.
  const ang = Math.abs(Math.atan2(Math.abs(bola.z - L / 2), Math.abs(gx - bola.x)));
  return dist <= 30 && ang < 0.55 ? 'direta' : 'cruzada';
}

/**
 * ARMA A FALTA (fundador 27/11: "o jogo para, os jogadores se posicionam e segue assim que estiverem bem
 * posicionados"). O cobrador toma distância atrás da bola; quem defende recua a 9,15 m; perto do gol:
 *   - DIRETA: barreira de 3 a 5 tapando o canto do lado da bola, o goleiro no outro, um segundo batedor do
 *     lado da bola (a dúvida de quem bate), três na área pro rebote — cada um com o seu marcador;
 *   - CRUZADA: barreira curta (2), cinco atacantes numa linha na altura da área esperando o cruzamento, cada
 *     um colado no seu marcador, o goleiro adiantado pra sair no cruzamento;
 *   - CURTA (longe do gol): só o cobrador na bola, os rivais a 9,15 m e um companheiro se oferecendo.
 * `mira`: onde a cobrança vai (o ponto do plano) — o cobrador toma distância na reta dela.
 * Só alvos (cada um corre pro seu lugar; quem não chega no prazo entra pelo corte de TV — a bola está fora de jogo).
 */
export function armarFalta(
  co: Coreografo, lado: 'home' | 'away', bola: { x: number; z: number }, cobrador: Corpo | null, jeito: JeitoDaFalta,
  mira?: { x: number; z: number }, prazo?: number,
): Corpo[] {
  const antes = prazoAtual;
  if (prazo !== undefined) prazoAtual = Math.max(0.3, prazo);
  try { return armar(co, lado, bola, cobrador, jeito, mira); } finally { prazoAtual = antes; }
}

function armar(
  co: Coreografo, lado: 'home' | 'away', bola: { x: number; z: number }, cobrador: Corpo | null, jeito: JeitoDaFalta,
  mira?: { x: number; z: number },
): Corpo[] {
  const casa = lado === 'home';
  const dirGol = casa ? 1 : -1;
  const gx = casa ? C : 0;
  const mx = (dist: number) => gx - dirGol * dist;
  const atacam = co.corpos.filter((c) => c.f.lado === lado && !co.expulsos.has(c));
  const defendem = co.corpos.filter((c) => c.f.lado !== lado && !co.expulsos.has(c));
  const goleiro = co.achar(casa ? 'away' : 'home', 'gol');
  const quem = cobrador ?? co.maisPerto(lado, bola.x, bola.z, true);
  const postos: Corpo[] = [];
  const por = (c: Corpo | null | undefined, x: number, z: number, folga = 0.8) => { if (!c) return; ir(co, c, lim(x, 0.6, C - 0.6), lim(z, 0.6, L - 0.6), folga); postos.push(c); };
  co.cobranca = { tipo: 'falta', direta: jeito === 'direta', x: bola.x, z: bola.z, lado };
  // Onde a bola vai: o gol (direta), o ponto do cruzamento, ou o meio do campo deles (curta).
  const alvo = jeito === 'direta' ? { x: gx, z: L / 2 } : mira && Math.hypot(mira.x - bola.x, mira.z - bola.z) > 3 ? mira : jeito === 'cruzada' ? { x: mx(11), z: L / 2 } : { x: bola.x + dirGol * 15, z: bola.z };
  const dAlvo = Math.hypot(alvo.x - bola.x, alvo.z - bola.z) || 1;
  const u = { x: (alvo.x - bola.x) / dAlvo, z: (alvo.z - bola.z) / dAlvo };
  const p = { x: -u.z, z: u.x };
  // O cobrador toma distância atrás da bola, na reta da cobrança (um passo de lado: a corrida em diagonal).
  // (a 2 m: a corrida curta do cobrador — e a bola nunca fica sozinha na tela; o corte já o traz junto dela)
  if (quem) {
    const lugar = { x: bola.x - u.x * 2 + p.x * 0.6, z: bola.z - u.z * 2 + p.z * 0.6 };
    co.cortar(quem, lugar, 0.8);
    por(quem, lugar.x, lugar.z, 0.55);
  }
  // Quem defende e está a menos de 9,15 m da bola recua (do lado do próprio gol).
  const recuar = (c: Corpo) => {
    const d = Math.hypot(c.x - bola.x, c.z - bola.z);
    // (quem fez a falta ainda corre pro lugar dela: o alvo dele também conta)
    const dAlvo = c.alvo ? Math.hypot(c.alvo.x - bola.x, c.alvo.z - bola.z) : Infinity;
    if ((d >= 9.3 && dAlvo >= 9.3) || c === goleiro) return;
    const vx = d > 0.5 ? (c.x - bola.x) / d : dirGol, vz = d > 0.5 ? (c.z - bola.z) / d : 0;
    // sempre pro lado do gol que defende
    const lx = vx * dirGol < 0 ? -vx : vx;
    por(c, bola.x + lx * 9.4, bola.z + vz * 9.4);
  };
  if (jeito === 'curta') {
    for (const c of defendem) recuar(c);
    // Um companheiro se oferece pro toque curto (o mais perto, a 8–10 m, do lado de dentro do campo).
    const apoio = atacam.filter((c) => c !== quem && c.f.slot !== 'gol').sort((a, b) => Math.hypot(a.x - bola.x, a.z - bola.z) - Math.hypot(b.x - bola.x, b.z - bola.z))[0];
    if (apoio) por(apoio, bola.x + dirGol * 2, bola.z + (bola.z < L / 2 ? 8 : -8));
    return postos;
  }
  const dist = Math.hypot(gx - bola.x, L / 2 - bola.z) || 1;
  const ug = { x: (gx - bola.x) / dist, z: (L / 2 - bola.z) / dist };
  const pg = { x: -ug.z, z: ug.x };
  const ladoBola = bola.z < L / 2 - 2 ? -1 : bola.z > L / 2 + 2 ? 1 : 0;
  const defensores = defendem.filter((c) => c !== goleiro);
  // BARREIRA na linha bola → canto do lado da bola (a 9,15 m).
  const nBarreira = jeito === 'cruzada' ? 2 : dist < 20 ? 5 : dist < 25 ? 4 : 3;
  const canto = { x: gx, z: L / 2 + ladoBola * 2.4 };
  const dc = Math.hypot(canto.x - bola.x, canto.z - bola.z) || 1;
  const centro = jeito === 'cruzada'
    ? { x: bola.x + u.x * BARREIRA_M, z: bola.z + u.z * BARREIRA_M }
    : { x: bola.x + ((canto.x - bola.x) / dc) * BARREIRA_M, z: bola.z + ((canto.z - bola.z) / dc) * BARREIRA_M };
  const barreira = [...defensores].sort((a, b) => Math.hypot(a.x - centro.x, a.z - centro.z) - Math.hypot(b.x - centro.x, b.z - centro.z)).slice(0, nBarreira);
  barreira.forEach((c, k) => {
    const off = (k - (nBarreira - 1) / 2) * 0.75;
    por(c, centro.x + pg.x * off, centro.z + pg.z * off);
  });
  const fora = new Set<Corpo>([quem, co.achar(lado, 'gol')].filter((c): c is Corpo => !!c));
  if (jeito === 'direta') {
    // O goleiro cobre o canto que a barreira não tapa; um segundo batedor do lado da bola.
    por(goleiro, gx - dirGol * 0.7, L / 2 - ladoBola * 1.2);
    const segundo = atacam.filter((c) => !fora.has(c) && c.f.slot !== 'gol').sort((a, b) => Math.hypot(a.x - bola.x, a.z - bola.z) - Math.hypot(b.x - bola.x, b.z - bola.z))[0];
    if (segundo) { por(segundo, bola.x - u.x * 1.9 - p.x * 1.3, bola.z - u.z * 1.9 - p.z * 1.3); fora.add(segundo); }
    // Três na área pro rebote, cada um marcado.
    const area = praArea(atacam, fora, 3).map((c, k) => ({ c, x: mx(k === 2 ? 12 : 7.5), z: L / 2 + (k === 0 ? -5.5 : k === 1 ? 5.5 : 0) }));
    for (const a of area) por(a.c, a.x, a.z);
    const marc = marcar(co, area, defensores.filter((c) => !barreira.includes(c)), dirGol);
    for (const c of marc) postos.push(c);
  } else {
    // Cruzamento: cinco numa linha na altura da área (a linha do impedimento), o goleiro adiantado.
    const xLinha = mx(lim(Math.abs(gx - bola.x) - 6, 11, 16));
    por(goleiro, gx - dirGol * 2.2, L / 2 + ladoBola * 1.2);
    const area = praArea(atacam, fora, 5).map((c, k) => ({ c, x: xLinha + dirGol * ((k % 2) * 0.8), z: L / 2 - 10 + k * 5 }));
    for (const a of area) por(a.c, a.x, a.z);
    const marc = marcar(co, area, defensores.filter((c) => !barreira.includes(c)), dirGol);
    for (const c of marc) postos.push(c);
  }
  // Quem sobrou de quem defende e ficou a menos de 9,15 m da bola também recua.
  for (const c of defensores) if (!postos.includes(c)) recuar(c);
  // A 9 m DE VERDADE (P1, 27/11): marcador ou barreira que caiu a menos de 9,15 m da bola (a falta perto da área
  // põe os atacantes do rebote colados nela, e os marcadores iam junto) vai pra 9,4 m — e, sem espaço pra isso
  // (falta a menos de 9 m do gol), pra LINHA DO GOL entre as traves, como manda a regra.
  for (const c of defensores) {
    if (!c.alvo || !postos.includes(c)) continue;
    const d = Math.hypot(c.alvo.x - bola.x, c.alvo.z - bola.z);
    if (d >= 9.15 || Math.abs(c.alvo.x - gx) < 1.2) continue;
    const ux = d > 0.5 ? (c.alvo.x - bola.x) / d : dirGol, uz = d > 0.5 ? (c.alvo.z - bola.z) / d : 0;
    let x = bola.x + ux * 9.4, z = bola.z + uz * 9.4;
    if ((x - gx) * dirGol > -0.6) { x = gx - dirGol * 0.6; z = lim(z, L / 2 - 3.4, L / 2 + 3.4); }
    co.correr(c, { x: lim(x, 0.6, C - 0.6), z: lim(z, 0.6, L - 0.6) }, prazoAtual);
  }
  return postos;
}

/** Fim da bola parada: todo mundo volta a jogar (alvos soltos). */
export function soltarBolaParada(co: Coreografo): void {
  for (const c of co.posicionados) { c.alvo = null; co.passoNormal(c); }
  co.posicionados.clear();
  co.cobranca = null;
}
