/**
 * LEITURA DO JOGO (pacote B, 30/11) — o que a cabine mostra por cima do gramado pra se VER o jogo pensar:
 *   · o ESPAÇO LIVRE que o motor viu em quem vai receber (o `e: 1` da posse — não é palpite do desenho);
 *   · a LINHA DEFENSIVA de quem está sem a bola, trecho por trecho, e quando ela quebra;
 *   · os FUTUROS da decisão: o caminho de cada opção, montado só de posições — o desfecho (`decisivo.opcoes`) nem entra aqui;
 *   · o DUELO DA PARTIDA: um confronto escolhido pelo manager e o placar dele, contado nas ações do plano.
 * Tudo é leitura: nada muda posse, placar ou custódia.
 */
import type { JogadaDoPlano } from '@/match/quickPlanTypes';
import type { QuadroDoPalco } from './coreografo';
import type { Ficha } from './tipos';

const C = 105, L = 68;
type J = QuadroDoPalco['jogadores'][number];
interface P { x: number; z: number }
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);
const lim = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

// ── Linha defensiva ────────────────────────────────────────────────────────
export interface Trecho { a: P; b: P; /** 0 = inteiro · 1 = alguém chegando nas costas · 2 = rompido (já passaram por aqui). */ estado: 0 | 1 | 2 }
export interface LinhaViva { lado: 'home' | 'away'; trechos: Trecho[]; /** Alguém já passou da linha com a bola por perto. */ rompida: boolean }
const DE_TRAS = /^(zag|le$|ld$|lat)/;

/** A linha de quem defende (null: bola longe, bola parada ou linha ainda se montando). */
export function lerLinha(q: QuadroDoPalco): LinhaViva | null {
  const ataca = q.posse ?? q.dono?.lado;
  if (!ataca || q.cobranca || q.festa) return null;
  const s = ataca === 'home' ? 1 : -1, gx = s > 0 ? C : 0;
  const ate = (j: P) => s * (gx - j.x);
  const d = ate(q.bola);
  if (d > 62 || d < 4) return null;
  const def = q.jogadores.filter((j) => j.f.lado !== ataca && j.f.slot !== 'gol');
  let linha: J[] = def.filter((j) => DE_TRAS.test(j.f.slot.toLowerCase()));
  if (linha.length < 3) linha = [...def].sort((a, b) => ate(a) - ate(b)).slice(0, 4);
  // quem subiu e ficou à frente da bola não está na linha
  linha = linha.filter((j) => ate(j) < d + 4).sort((a, b) => a.z - b.z);
  if (linha.length < 3) return null;
  const prof = linha.map(ate).sort((a, b) => a - b), med = prof[prof.length >> 1]!;
  // MEDIDO (test:leitura, 16 partidas): linha larga ou desalinhada NÃO antecipa perigo (25% × 30% da linha inteira) — pintar
  // isso de vermelho seria enfeite. O que antecipa é o atacante que passou da linha perto da bola (50%). Só ele acende.
  const infiltra = q.jogadores.filter((j) => j.f.lado === ataca && j.f.slot !== 'gol' && dist(j, q.bola) < 24 && Math.abs(j.z - L / 2) < 26)
    .map((j) => ({ z: j.z, alem: med - ate(j), vem: med - (ate(j) - s * j.vx * 0.9) }));
  const passou = infiltra.filter((x) => x.alem > 2), chegando = infiltra.filter((x) => x.alem <= 2 && x.alem > -4 && x.vem > 1.5);
  const trechos: Trecho[] = [];
  for (let i = 1; i < linha.length; i++) {
    const a = linha[i - 1]!, b = linha[i]!, z0 = i === 1 ? -9 : a.z, z1 = i === linha.length - 1 ? L + 9 : b.z;
    const aqui = (l: { z: number }[]) => l.some((x) => x.z >= z0 && x.z < z1);
    trechos.push({ a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, estado: aqui(passou) ? 2 : aqui(chegando) ? 1 : 0 });
  }
  return { lado: ataca === 'home' ? 'away' : 'home', trechos, rompida: passou.length > 0 };
}

// ── Espaço livre (o que o motor viu) ────────────────────────────────────────
export interface EspacoLivre { id: string; x: number; z: number }
/** Quem, do time com a bola, o motor viu solto e ainda vai receber (no máximo dois, os mais perto da bola primeiro). */
export function lerEspaco(q: QuadroDoPalco): EspacoLivre[] {
  const posse = q.posse ?? q.dono?.lado;
  if (!q.soltos?.length || q.cobranca || q.festa) return [];
  return q.jogadores
    .filter((j) => q.soltos!.includes(j.f.id) && j.f.lado === posse && j.f.id !== q.dono?.id)
    // o campo precisa mostrar o mesmo: com rival a menos de 6 m, a mancha desmentiria o que se vê
    .filter((j) => q.jogadores.every((r) => r.f.lado === j.f.lado || r.f.slot === 'gol' || dist(r, j) > 6))
    .sort((a, b) => dist(a, q.bola) - dist(b, q.bola)).slice(0, 2)
    .map((j) => (q.recebe?.id === j.f.id ? { id: j.f.id, x: q.recebe.x, z: q.recebe.z } : { id: j.f.id, x: j.x, z: j.z }));
}

// ── Futuros da decisão ──────────────────────────────────────────────────────
export interface Futuro { id: string; pontos: P[]; /** Altura no meio do caminho (m). */ alto: number; fim: P }
/** `opcoes`: só os ids, na ordem da tela. O desfecho de cada um não passa por aqui (test:leitura confere). */
export function futurosDaDecisao(q: QuadroDoPalco, duelo: { nosso: { id: string }; deles: { id: string } }, opcoes: readonly string[]): Futuro[] {
  const n = q.jogadores.find((j) => j.f.id === duelo.nosso.id), r = q.jogadores.find((j) => j.f.id === duelo.deles.id);
  if (!n) return [];
  const s = n.f.lado === 'home' ? 1 : -1, gx = s > 0 ? C : 0, rival = r ?? n;
  const curva = (a: P, c: P, b: P): P[] => Array.from({ length: 17 }, (_, i) => { const t = i / 16, u = 1 - t; return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, z: u * u * a.z + 2 * u * t * c.z + t * t * b.z }; });
  const meio = (a: P, b: P, desvio: number): P => { const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1; return { x: (a.x + b.x) / 2 - (dz / d) * desvio, z: (a.z + b.z) / 2 + (dx / d) * desvio }; };
  const out: Futuro[] = [];
  for (const id of opcoes) {
    if (id === 'chutar') {
      // pro canto mais longe do goleiro
      const gk = q.jogadores.find((j) => j.f.lado !== n.f.lado && j.f.slot === 'gol');
      const fim = { x: gx, z: L / 2 + ((gk?.z ?? L / 2) > L / 2 ? -2.9 : 2.9) };
      out.push({ id, pontos: curva(n, meio(n, fim, 0.8), fim), alto: 1.1, fim });
    } else if (id === 'driblar') {
      // por fora do rival, pro lado em que há mais campo
      const lado = rival.z > n.z ? -1 : 1, fim = { x: lim(n.x + s * 8, 1.5, C - 1.5), z: lim(n.z + lado * 5.5, 2, L - 2) };
      out.push({ id, pontos: curva(n, { x: n.x + s * 3, z: n.z + lado * 5.2 }, fim), alto: 0, fim });
    } else if (id === 'tocar') {
      // o companheiro mais solto por perto, de preferência à frente
      const rivais = q.jogadores.filter((j) => j.f.lado !== n.f.lado && j.f.slot !== 'gol');
      let m: J | null = null, mv = -1e9;
      for (const j of q.jogadores) {
        if (j.f.lado !== n.f.lado || j.f.id === n.f.id || j.f.slot === 'gol') continue;
        const d = dist(j, n);
        if (d < 4 || d > 32) continue;
        const folga = Math.min(...rivais.map((x) => dist(x, j)), 12), v = folga + 0.25 * s * (j.x - n.x) - 0.18 * d;
        if (v > mv) { mv = v; m = j; }
      }
      const fim = m ? { x: m.x, z: m.z } : { x: lim(n.x - s * 8, 2, C - 2), z: n.z + (n.z > L / 2 ? -8 : 8) };
      out.push({ id, pontos: curva(n, meio(n, fim, 1.2), fim), alto: 0.4, fim });
    } else if (id === 'cercar') {
      // entre o rival e o gol
      const meuGol = { x: s > 0 ? 0 : C, z: L / 2 }, d = dist(rival, meuGol) || 1;
      const fim = { x: rival.x + ((meuGol.x - rival.x) / d) * 2.6, z: rival.z + ((meuGol.z - rival.z) / d) * 2.6 };
      out.push({ id, pontos: curva(n, meio(n, fim, 2.2), fim), alto: 0, fim });
    } else if (id === 'carrinho') {
      const d = dist(n, rival) || 1, fim = { x: rival.x + ((rival.x - n.x) / d) * 2.2, z: rival.z + ((rival.z - n.z) / d) * 2.2 };
      out.push({ id, pontos: curva(n, meio(n, fim, 0), fim), alto: 0, fim });
    } else if (id === 'combate') {
      const fim = { x: rival.x, z: rival.z };
      out.push({ id, pontos: curva(n, meio(n, fim, -1.4), fim), alto: 0, fim });
    }
  }
  return out;
}

// ── Duelo da partida ────────────────────────────────────────────────────────
export interface Duelo { id: string; nosso: Ficha; deles: Ficha }
/** Os três confrontos que se oferecem: ponta esquerda, ponta direita e o homem da área (quem houver na formação). */
export function duelosPossiveis(fichas: readonly Ficha[], nosso: 'home' | 'away' = 'home'): Duelo[] {
  const meus = fichas.filter((f) => f.lado === nosso), deles = fichas.filter((f) => f.lado !== nosso);
  const acha = (l: readonly Ficha[], ...ss: RegExp[]) => { for (const r of ss) { const f = l.find((x) => r.test(x.slot.toLowerCase())); if (f) return f; } return undefined; };
  const pares: [string, Ficha | undefined, Ficha | undefined][] = [
    ['esquerda', acha(meus, /^(pe|pon.*e|ala_?e|me)$/, /e$/), acha(deles, /^ld$/, /^(lat.*d|ala_?d)$/, /^zag2$/)],
    ['centro', acha(meus, /^(ata|cen|ca)/, /^ata/), acha(deles, /^zag1$/, /^zag/)],
    ['direita', acha(meus, /^(pd|pon.*d|ala_?d|md)$/, /d$/), acha(deles, /^le$/, /^(lat.*e|ala_?e)$/, /^zag1$/)],
  ];
  const usados = new Set<string>(), out: Duelo[] = [];
  for (const [id, a, b] of pares) if (a && b && a.slot !== 'gol' && !usados.has(a.id)) { usados.add(a.id); out.push({ id, nosso: a, deles: b }); }
  return out;
}

/**
 * O placar do duelo numa posse. Ponto nosso: o nosso dribla, cruza, finaliza ou conduz com sucesso, ou recebe solto (`e: 1`).
 * Ponto deles: a ação do nosso falha, ou o marcador rouba a bola. Passe de lado que dá certo não conta: duelo é ganhar do outro.
 */
export function pontosDoDuelo(j: JogadaDoPlano, d: Pick<Duelo, 'nosso' | 'deles'>): [number, number] {
  let n = 0, t = 0;
  for (const a of j.acoes) {
    const ok = a.ok !== 0;
    if (a.de === d.nosso.id) {
      if (a.t === 'falta' || a.t === 'desarme' || a.t === 'desvio') continue;
      if (!ok) t++;
      else if (['drible', 'cruzamento', 'conducao', 'chute', 'cabeceio', 'lancamento'].includes(a.t)) n++;
    } else if (a.para === d.nosso.id && ok && a.e === 1 && a.t !== 'desarme' && a.t !== 'falta') n++;
    if (a.de === d.deles.id && a.t === 'desarme') t++;
  }
  return [n, t];
}

// ── O sussurro da decisão (LEGACY 5 · F7 inovar 5, 10/12) ──────────────────────
/**
 * Um fato curto por opção, montado SÓ de posições (como os futuros): a distância do chute e onde está o goleiro, quanto
 * campo há por fora do rival colado, quem está solto pro toque e a que distância. Nunca o desfecho — `medir-leitura`
 * confere que o sussurro é o mesmo seja qual for o resultado de cada opção.
 */
export interface FatoDaDecisao { id: string; tipo: 'chute' | 'drible' | 'toque' | 'cerco'; m: number; extra?: string | number; aberto?: boolean }
export function sussurroDaDecisao(q: QuadroDoPalco, duelo: { nosso: { id: string }; deles: { id: string } }, opcoes: readonly string[]): FatoDaDecisao[] {
  const n = q.jogadores.find((j) => j.f.id === duelo.nosso.id);
  if (!n) return [];
  const r = q.jogadores.find((j) => j.f.id === duelo.deles.id);
  const s = n.f.lado === 'home' ? 1 : -1, gx = s > 0 ? C : 0;
  const rivais = q.jogadores.filter((j) => j.f.lado !== n.f.lado && j.f.slot !== 'gol');
  const out: FatoDaDecisao[] = [];
  for (const id of opcoes) {
    if (id === 'chutar') {
      const gk = q.jogadores.find((j) => j.f.lado !== n.f.lado && j.f.slot === 'gol');
      const adiantado = gk ? Math.abs(gk.x - gx) : 0;
      out.push({ id, tipo: 'chute', m: Math.round(dist(n, { x: gx, z: L / 2 })), extra: Math.round(adiantado * 10) / 10, aberto: adiantado > 3 });
    } else if (id === 'driblar') {
      const ref = r ?? rivais.sort((a, b) => dist(a, n) - dist(b, n))[0];
      const lado = ref && ref.z > n.z ? -1 : 1;
      // campo livre por fora: até o rival mais perto do caminho (ou a linha lateral)
      const alvo = { x: lim(n.x + s * 8, 1.5, C - 1.5), z: lim(n.z + lado * 5.5, 2, L - 2) };
      const livre = Math.min(12, ...rivais.filter((x) => x !== ref).map((x) => dist(x, alvo)));
      out.push({ id, tipo: 'drible', m: Math.round(livre), extra: ref ? Math.round(dist(ref, n) * 10) / 10 : undefined });
    } else if (id === 'tocar') {
      let m: J | null = null, mv = -1e9, folgaM = 0;
      for (const j of q.jogadores) {
        if (j.f.lado !== n.f.lado || j.f.id === n.f.id || j.f.slot === 'gol') continue;
        const d = dist(j, n);
        if (d < 4 || d > 32) continue;
        const folga = Math.min(...rivais.map((x) => dist(x, j)), 12), v = folga + 0.25 * s * (j.x - n.x) - 0.18 * d;
        if (v > mv) { mv = v; m = j; folgaM = folga; }
      }
      if (m) out.push({ id, tipo: 'toque', m: Math.round(dist(m, n)), extra: m.f.nome, aberto: folgaM >= 5 });
    } else {
      const alvo = r ?? n;
      out.push({ id, tipo: 'cerco', m: Math.round(dist(alvo, n) * 10) / 10 });
    }
  }
  return out;
}
