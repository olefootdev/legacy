/**
 * PARTIDA VIVA — o JOGO SEM A BOLA (25/11; fundador: "movimentação 5 de 10").
 *
 * Até aqui só quem tocava na bola tinha papel: os outros 20 seguiam o bloco do time (forma.ts). Este módulo dá um
 * PAPEL a quem está perto da jogada, por cima da forma:
 *
 *   quem ataca   apoio (dois companheiros se oferecem, um na frente em diagonal e um de segurança, fugindo do marcador)
 *                profundidade (o mais adiantado joga no ombro do último zagueiro, no buraco entre dois defensores)
 *                ultrapassagem (o lateral passa por fora quando o ponta do lado dele tem a bola no campo de ataque)
 *   quem defende marca (cada atacante perto da área ganha um marcador do lado do gol)
 *                cobertura (um segundo homem atrás de quem pressiona, fechando o caminho do gol)
 *                linha (os de trás que sobraram ficam na MESMA altura — a linha de impedimento)
 *
 * É só POSIÇÃO: não decide passe, roubada nem resultado (o plano do servidor continua mandando — uma verdade só).
 * Funções puras sobre o estado do coreógrafo, sem sorteio: o campo segue determinístico (o filme repete igual).
 */
import { C, L, lim, type Corpo } from './fisica';

export type TipoDePapel = 'apoio' | 'profundidade' | 'ultrapassagem' | 'marca' | 'cobertura' | 'linha';
export interface Papel {
  tipo: TipoDePapel;
  /** marca: o atacante marcado. cobertura: quem pressiona. */
  de?: Corpo;
  /** apoio: 1 = na frente em diagonal, 0 = segurança (ao lado/atrás). Lado do campo: +1 = z maior. */
  frente?: boolean;
  ladoZ?: 1 | -1;
  /** apoio (F7 ciclo 3): o terceiro apoio no terço final — recua pra circular a jogada (12 m atrás da bola). */
  recua?: boolean;
  /** marca: o motor viu esse atacante marcado em cima (passe pra faixa fechada) — corpo a corpo. */
  colada?: boolean;
}

interface Ponto { x: number; z: number }
/** O que o módulo precisa ler do coreógrafo. */
export interface Cena {
  corpos: readonly Corpo[];
  dono: Corpo | null;
  bola: { x: number; z: number };
  t: number;
  /** Quem já tem tarefa (pressão no portador): não recebe papel. */
  ocupados: ReadonlySet<Corpo>;
  /** O espaço que o MOTOR viu em quem vai receber o próximo passe: 1 = solto (ninguém cola), −1 = marcado em cima. */
  doPlano?: ReadonlyMap<Corpo, 1 | -1>;
  /** Quem já estava colado em cada atacante: o marcador não troca no meio da corrida. */
  colados?: ReadonlyMap<Corpo, Corpo>;
  /**
   * Os papéis da rodada anterior (COMPROMISSO, Etapa 2): quem já tem o papel fica com ele numa folga. Sem isso o zagueiro
   * trocava marca↔linha a cada meio segundo (8,8% dos papéis piscavam A→B→A) e corria ora pro atacante, ora pra linha,
   * sem chegar em lugar nenhum: com a defesa organizada, o de linha ficava a 22 m da linha.
   */
  antes?: ReadonlyMap<Corpo, Papel>;
}

const DE_TRAS = new Set(['zag1', 'zag2', 'le', 'ld']);
/** Régua: sem o compromisso (cada rodada escolhe do zero, como antes de 06/12). */
const SEM_COMPROMISSO = typeof process !== 'undefined' && !!process.env?.SEM_COMPROMISSO;
/** A folga de quem já tem o papel (m): ele só perde o papel se outro estiver este tanto mais perto. */
const FOLGA = 5;
/** Na defesa a folga é menor: o marcador preso no atacante antigo deixava o novo livre e a leitura da linha perdia o aviso (test:leitura). */
const FOLGA_DEF = 2;
/** Régua: sem a zona da linha (o zagueiro segue o atacante pra onde for, como antes de 06/12). */
const SEM_LINHA_JUNTA = typeof process !== 'undefined' && !!process.env?.SEM_LINHA_JUNTA;
const SEM_ZONA = typeof process !== 'undefined' && !!process.env?.SEM_ZONA;
/** Régua (F7 ciclo 3): sem o terceiro apoio que recua no terço final. */
const SEM_RECUA = typeof process !== 'undefined' && !!process.env?.SEM_RECUA;
const dist = (a: Ponto, b: Ponto) => Math.hypot(a.x - b.x, a.z - b.z);
/** Profundidade no sentido do ataque de `lado` (0 = próprio gol, 105 = gol rival). */
const adiante = (lado: 'home' | 'away', x: number) => (lado === 'home' ? x : C - x);

/** Distribui os papéis (chamado a cada meio segundo ou quando a bola muda de pé). */
export function distribuirPapeis(cena: Cena): Map<Corpo, Papel> {
  const papeis = new Map<Corpo, Papel>();
  const d = cena.dono;
  if (!d) return papeis;
  const ataca = d.f.lado;
  const dir = ataca === 'home' ? 1 : -1;
  const livre = (c: Corpo) => !c.alvo && !cena.ocupados.has(c) && c.f.slot !== 'gol' && c !== d && !papeis.has(c);
  const meus = cena.corpos.filter((c) => c.f.lado === ataca);
  const deles = cena.corpos.filter((c) => c.f.lado !== ataca);
  const profBola = adiante(ataca, d.x);
  const antes = SEM_COMPROMISSO ? undefined : cena.antes;
  const tinha = (c: Corpo, tipo: TipoDePapel) => antes?.get(c)?.tipo === tipo;
  const folga = (c: Corpo, tipo: TipoDePapel) => (tinha(c, tipo) ? FOLGA : 0);

  // ── ATAQUE ────────────────────────────────────────────────────────────────
  // Profundidade: o mais adiantado (dois, com a bola no campo de ataque) joga no ombro do último zagueiro.
  if (profBola > C * 0.3) {
    const frente = meus.filter(livre).sort((a, b) => adiante(ataca, b.ancora.x) + folga(b, 'profundidade') - adiante(ataca, a.ancora.x) - folga(a, 'profundidade'));
    frente.slice(0, profBola > C * 0.5 ? 2 : 1).forEach((c) => { if (dist(c, d) > 8) papeis.set(c, { tipo: 'profundidade' }); });
  }
  // Ultrapassagem: a bola aberta no campo de ataque → o lateral daquele lado passa por fora.
  const aberto = Math.abs(d.z - L / 2) > 14 && profBola > C * 0.45 && !DE_TRAS.has(d.f.slot);
  if (aberto) {
    const ladoZ: 1 | -1 = d.z > L / 2 ? 1 : -1;
    const lateral = meus.filter((c) => livre(c) && (c.f.slot === 'le' || c.f.slot === 'ld') && (c.ancora.z - L / 2) * ladoZ > 0)[0];
    if (lateral && dist(lateral, d) < 32) papeis.set(lateral, { tipo: 'ultrapassagem', ladoZ });
  }
  // Apoio: os dois mais perto se oferecem — um na frente em diagonal, um de segurança, cada um pra um lado.
  const perto = meus.filter(livre).map((c) => ({ c, k: dist(c, d), f: dist(c, d) - folga(c, 'apoio') })).filter((o) => o.k < 30).sort((a, b) => a.f - b.f).slice(0, 2);
  if (perto.length) {
    // O da frente é o que já está mais adiante; o lado de cada um é o lado em que ele já está em relação à bola.
    const [a, b] = perto.map((o) => o.c);
    const aNaFrente = !b || adiante(ataca, a!.x) >= adiante(ataca, b.x);
    const ladoDe = (c: Corpo): 1 | -1 => (c.z >= d.z ? 1 : -1);
    const ladoA = ladoDe(a!);
    papeis.set(a!, { tipo: 'apoio', frente: aNaFrente, ladoZ: ladoA });
    if (b) papeis.set(b, { tipo: 'apoio', frente: !aNaFrente, ladoZ: ladoDe(b) === ladoA ? (-ladoA as 1 | -1) : ladoDe(b) });
    // LEGACY 5 · F7 ciclo 3 (10/12) — O APOIO QUE RECUA. No terço final a defesa deles está toda ali: a diagonal da frente
    // e os da profundidade ficam no meio dela, e o portador tinha 2+ passes livres em 40% do tempo (régua; 76–96% no
    // meio e atrás). Um terceiro se oferece 12 m atrás da bola, do lado oposto ao da segurança — o volante que circula.
    if (!SEM_RECUA && profBola > C * 0.62) {
      const seg = [...papeis].find(([, p]) => p.tipo === 'apoio' && !p.frente);
      const lz: 1 | -1 = seg ? (-(seg[1].ladoZ ?? 1) as 1 | -1) : 1;
      const terceiro = meus.filter(livre).map((c) => ({ c, k: dist(c, d) - folga(c, 'apoio') })).filter((o) => o.k < 34 && adiante(ataca, o.c.x) < profBola + 4).sort((x, y) => x.k - y.k)[0]?.c;
      if (terceiro) papeis.set(terceiro, { tipo: 'apoio', frente: false, recua: true, ladoZ: lz });
    }
  }

  // ── DEFESA ────────────────────────────────────────────────────────────────
  const golDeles = ataca === 'home' ? C : 0; // o gol que quem defende protege
  // Perto do gol (bola a menos de 35 m dele) a defesa reage SEM folga: é ali que nasce o perigo, e o marcador preso no
  // atacante antigo deixava o novo livre — a leitura da linha perdia o aviso (test:leitura). Longe, os papéis seguram.
  const folgaDef = Math.abs(golDeles - d.x) > 35 ? FOLGA_DEF : 0;
  const livreD = (c: Corpo) => !c.alvo && !cena.ocupados.has(c) && c.f.slot !== 'gol' && !papeis.has(c);
  // Cobertura: atrás de quem pressiona, no caminho do gol.
  // (Quem pressiona de ofício, ou — sem ordem de pressão — o defensor que já está a menos de 7 m da bola.)
  const pressiona = [...cena.ocupados].find((c) => c.f.lado !== ataca)
    ?? deles.filter((c) => c.f.slot !== 'gol' && !c.alvo).map((c) => ({ c, k: dist(c, d) })).filter((o) => o.k < 7).sort((a, b) => a.k - b.k)[0]?.c;
  if (pressiona) {
    const ponto = { x: d.x + dir * 7, z: d.z + (L / 2 - d.z) * 0.25 };
    const cobre = deles.filter((c) => livreD(c) && c !== pressiona).map((c) => ({ c, k: dist(c, ponto) - (tinha(c, 'cobertura') ? folgaDef : 0) })).sort((a, b) => a.k - b.k)[0];
    if (cobre && cobre.k < 22) papeis.set(cobre.c, { tipo: 'cobertura', de: pressiona });
  }
  // O que o motor viu manda primeiro: quem vai receber numa faixa FECHADA ganha um marcador colado, onde estiver;
  // quem vai receber numa faixa ABERTA não é marcado (a brecha é de verdade).
  for (const [at, e] of cena.doPlano ?? []) {
    if (e !== -1 || at.f.lado !== ataca || at === d) continue;
    const antes = cena.colados?.get(at);
    if (antes && livreD(antes)) { papeis.set(antes, { tipo: 'marca', de: at, colada: true }); continue; }
    const marcador = deles.filter(livreD).map((c) => ({ c, k: dist(c, at) })).sort((a, b) => a.k - b.k)[0];
    if (marcador && marcador.k < 24) papeis.set(marcador.c, { tipo: 'marca', de: at, colada: true });
  }
  // Marcação: os atacantes mais perto do gol (até 38 m) ganham um marcador cada, o defensor livre mais próximo.
  const marcadoAntes = new Map<Corpo, Corpo>();
  if (folgaDef) for (const [c, p] of antes ?? []) if (p.tipo === 'marca' && p.de && c.f.lado !== ataca) marcadoAntes.set(p.de, c);
  const jaMarcados = new Set([...papeis.values()].filter((p) => p.tipo === 'marca').map((p) => p.de));
  const perigosos = meus
    .filter((c) => c !== d && c.f.slot !== 'gol' && Math.abs(golDeles - c.x) < 38 + (marcadoAntes.has(c) ? folgaDef : 0) && cena.doPlano?.get(c) !== 1 && !jaMarcados.has(c))
    .sort((a, b) => Math.abs(golDeles - a.x) - Math.abs(golDeles - b.x))
    .slice(0, 5);
  for (const at of perigosos) {
    // Quem já marcava este atacante segue nele (até 16 + FOLGA m); senão, o defensor livre mais perto.
    const velho = marcadoAntes.get(at);
    if (velho && livreD(velho) && dist(velho, at) < 16 + folgaDef) { papeis.set(velho, { tipo: 'marca', de: at }); continue; }
    const marcador = deles.filter(livreD).map((c) => ({ c, k: dist(c, at) })).sort((a, b) => a.k - b.k)[0];
    if (marcador && marcador.k < 16) papeis.set(marcador.c, { tipo: 'marca', de: at });
  }
  // Linha: os de trás que sobraram ficam alinhados.
  for (const c of deles) if (livreD(c) && DE_TRAS.has(c.f.slot)) papeis.set(c, { tipo: 'linha' });
  return papeis;
}

/** A altura (x) da linha de defesa de `lado`: o penúltimo homem (o último é o goleiro). */
export function linhaDeImpedimento(corpos: readonly Corpo[], defende: 'home' | 'away'): number {
  const xs = corpos.filter((c) => c.f.lado === defende && c.f.slot !== 'gol').map((c) => c.x);
  if (!xs.length) return defende === 'home' ? 20 : C - 20;
  return defende === 'home' ? Math.min(...xs) : Math.max(...xs);
}

/**
 * Onde o jogador com esse papel quer estar AGORA. `naForma` é o alvo que a forma do time daria a ele;
 * `alturaDaLinha` é a altura comum dos de trás (calculada uma vez por passo).
 */
export function alvoDoPapel(cena: Cena, c: Corpo, papel: Papel, naForma: Ponto, alturaDaLinha: number): Ponto {
  const d = cena.dono;
  if (!d) return naForma;
  const ataca = d.f.lado;
  const dir = ataca === 'home' ? 1 : -1;
  const rivais = cena.corpos.filter((o) => o.f.lado !== c.f.lado);
  const fugir = (p: Ponto): Ponto => {
    // Sai de perto do marcador: a opção de passe é quem está LIVRE.
    let x = p.x, z = p.z;
    for (const o of rivais) {
      const k = Math.hypot(x - o.x, z - o.z);
      if (k < 4.5 && k > 0.01) { x += ((x - o.x) / k) * (4.5 - k); z += ((z - o.z) / k) * (4.5 - k); }
    }
    return { x: lim(x, 3, C - 3), z: lim(z, 2.5, L - 2.5) };
  };
  switch (papel.tipo) {
    case 'apoio': {
      const lz = papel.ladoZ ?? 1;
      // Na frente: diagonal curta. Segurança: ao lado e um pouco atrás (a bola sempre tem pra onde voltar).
      const p = papel.recua ? { x: d.x - dir * 12, z: d.z + lz * 6 } : papel.frente ? { x: d.x + dir * 8, z: d.z + lz * 9 } : { x: d.x - dir * 4.5, z: d.z + lz * 10 };
      // Bola colada na lateral: o apoio daquele lado vem por dentro.
      if (p.z < 3 || p.z > L - 3) p.z = d.z - lz * 8;
      return fugir(p);
    }
    case 'profundidade': {
      // No ombro do último zagueiro (meio metro antes da linha: em jogo), no buraco entre dois defensores.
      const defende = ataca === 'home' ? 'away' : 'home';
      const linha = linhaDeImpedimento(cena.corpos, defende);
      const naLinha = rivais.filter((o) => o.f.slot !== 'gol' && Math.abs(o.x - linha) < 9).map((o) => o.z).sort((a, b) => a - b);
      let z = naForma.z;
      // O buraco mais perto de onde ele já quer estar.
      let melhor = Infinity;
      for (let i = 0; i + 1 < naLinha.length; i++) {
        const meio = (naLinha[i]! + naLinha[i + 1]!) / 2;
        if (naLinha[i + 1]! - naLinha[i]! > 7 && Math.abs(meio - naForma.z) < melhor) { melhor = Math.abs(meio - naForma.z); z = meio; }
      }
      // Vai e volta: dois metros pra trás (pede no pé) e de novo na linha (pede nas costas) — desencontrado por jogador.
      const balanco = (Math.sin(cena.t * 1.1 + c.ancora.z) + 1) * 1.6;
      // Nunca atrás da bola por causa da linha alta, nem dentro da pequena área.
      const x = linha - dir * (0.8 + balanco);
      const xOk = ataca === 'home' ? lim(x, Math.min(d.x + 6, C - 8), C - 8) : lim(x, 8, Math.max(d.x - 6, 8));
      return { x: xOk, z: lim(z, 6, L - 6) };
    }
    case 'ultrapassagem': {
      const lz = papel.ladoZ ?? 1;
      return { x: lim(d.x + dir * 9, 6, C - 6), z: lz > 0 ? L - 3.5 : 3.5 };
    }
    case 'marca': {
      const at = papel.de!;
      const gol = { x: c.f.lado === 'home' ? 0 : C, z: L / 2 };
      // Do lado do gol, a 2,4 m (o corpo a corpo de quem marca), um passo pro lado da bola.
      const gx = gol.x - at.x, gz = gol.z - at.z, g = Math.hypot(gx, gz) || 1;
      const bx = cena.bola.x - at.x, bz = cena.bola.z - at.z, b = Math.hypot(bx, bz) || 1;
      // Colada (o motor viu a faixa fechada): a um braço, já no caminho da bola.
      const k = papel.colada ? 1.2 : 2.4, kb = papel.colada ? 0.9 : 0.7;
      let x = at.x + (gx / g) * k + (bx / b) * kb, z = at.z + (gz / g) * k + (bz / b) * kb;
      if (papel.colada) {
        // Chega JUNTO com a bola: mira onde o atacante vai estar e não freia na chegada (o corpo desacelera a 5 m do alvo).
        x += at.vx * 0.5; z += at.vz * 0.5;
        const fx = x - c.x, fz = z - c.z, f = Math.hypot(fx, fz);
        if (f > 1.5) { x += (fx / f) * 3.5; z += (fz / f) * 3.5; }
      }
      // A ZONA DA LINHA (06/12, bateria de 50 partidas: a linha de 4 com 7,6 m de desnível — o zagueiro seguia o
      // atacante que recuava até o meio-campo). Um dos 4 de trás marca até 6 m à frente da linha; dali em diante ele
      // ENTREGA o atacante e segura a linha. Fica colado se o motor viu a faixa fechada ou se a bola está nele (< 12 m).
      if (DE_TRAS.has(c.f.slot) && !papel.colada && !SEM_ZONA && Math.hypot(cena.bola.x - at.x, cena.bola.z - at.z) > 12) {
        const doGol = (v: number) => Math.abs(v - gol.x), teto = doGol(alturaDaLinha) + 3;
        if (doGol(x) > teto) x = gol.x + (x > gol.x ? teto : -teto);
        // LEGACY BETA · FASE 5 (09/12): e não AFUNDA mais que 2 m atrás da linha com a bola longe — o atacante que entra
        // nas costas fica impedido, a linha não desce atrás dele (antes: atacante no ombro do último → zagueiro atrás
        // dele → linha atrás do zagueiro → atacante mais fundo… a linha de 4 ia parar a 9 m do gol, bola no meio-campo).
        const piso = Math.max(4, doGol(alturaDaLinha) - 2);
        if (!SEM_LINHA_JUNTA && doGol(x) < piso && Math.hypot(cena.bola.x - at.x, cena.bola.z - at.z) > 20) x = gol.x + (x >= gol.x ? piso : -piso);
      }
      return { x: lim(x, 2, C - 2), z: lim(z, 2, L - 2) };
    }
    case 'cobertura': {
      // Sete metros atrás da bola, no caminho do gol, puxando pro meio.
      return { x: lim(d.x + dir * 7, 4, C - 4), z: lim(d.z + (L / 2 - d.z) * 0.3, 4, L - 4) };
    }
    case 'linha':
      return { x: alturaDaLinha, z: naForma.z };
  }
}
