/**
 * PARTIDA VIVA — self-test do coreógrafo (Fase 1).
 *
 * Roda uma partida inteira (90' de quadros sintéticos, como o QuickPlanPlayer
 * emite) e confere o que o manager VÊ:
 *  1. ninguém sai do campo (fichas e bola dentro de limites);
 *  2. sem lance, ninguém "mora" na linha de fundo (o bug do escorrimento);
 *  3. gol encenado põe a bola dentro da rede do lado certo;
 *  4. mesma seed + mesmos quadros = mesmas posições (determinismo → o "filme");
 *  5. fichas não se atropelam (distância mínima média saudável).
 *
 * npm run test:partida-viva
 */
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { fatorDoMinuto } from '../src/partidaViva/ritmo';
import { montarFichas } from '../src/partidaViva/escalacao';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlanEvent } from '../src/match/quickPlanTypes';
import { ajustarPorEstilo, ajustarPorGrito, alvoNaForma, formaDe, intencaoDoTime } from '../src/partidaViva/forma';
import { pontosDoGiz, quadroDoReplay } from '../src/partidaViva/filme';
import { corredorEmMetros, lerPrancheta } from '../src/partidaViva/prancheta';
import { entregarQuadro, gravarEntrega, type Trecho } from '../src/partidaViva/gravacao';
import { decidirToque } from '../src/partidaViva/jogoAmbiente';

let falhas = 0;
function confere(cond: boolean, msg: string) {
  console.log(`${cond ? '✓' : '✗'} ${msg}`);
  if (!cond) falhas++;
}

const POS = ['GOL', 'ZAG', 'ZAG', 'LE', 'LD', 'VOL', 'MC', 'MC', 'PE', 'ATA', 'PD'];
const time = (lado: 'home' | 'away') =>
  montarFichas(lado, POS.map((pos, i) => ({ id: `${lado}-${i}`, nome: `${lado}${i} Teste`, pos, fadiga: 20, velocidade: 50 + i * 3 })));
const fichas = [...time('home'), ...time('away')];

function quadro(minuto: number, extra: Partial<QuadroAoVivo> = {}): QuadroAoVivo {
  return { minuto, fase: 'playing', placarCasa: 0, placarFora: 0, momento: 50 + 18 * Math.sin(minuto / 9), lance: null, gol: null, narracao: [], ...extra };
}
function lance(minuto: number, kind: MatchPlanEvent['kind'], lado: 'home' | 'away', zone: MatchPlanEvent['zone'], channel: MatchPlanEvent['channel']): MatchPlanEvent {
  return { minute: minuto, kind, actor_side: lado, actor_id: `${lado}-9`, weight_tier: 'big', zone, channel, text: '' };
}

/** Roteiro: um lance a cada ~7', um gol de cada lado. Devolve o histórico de posições. */
function rodar(seed: string) {
  const c = new Coreografo(fichas, '4-3-3', '4-4-2', seed);
  const hist: number[] = [];
  let fundoSemLance = 0, amostras = 0, foraDoCampo = 0, somaMin = 0;
  const golCasa: { x: number; z: number }[] = [];
  const golFora: { x: number; z: number }[] = [];
  for (let m = 1; m <= 90; m++) {
    let q = quadro(m);
    let emLance = false;
    if (m % 7 === 0) { q = quadro(m, { lance: lance(m, m % 14 === 0 ? 'save_away' : 'shot_home', m % 14 === 0 ? 'away' : 'home', 'att', m % 21 === 0 ? 'corredor_esquerdo' : 'ataque_central') }); emLance = true; }
    if (m === 30) q = quadro(m, { gol: { chave: 'g1', nome: 'X', lado: 'home', actorId: 'home-9' } });
    if (m === 70) q = quadro(m, { gol: { chave: 'g2', nome: 'Y', lado: 'away', actorId: 'away-9' } });
    c.receber(q);
    // ~6 s de "tela" por minuto, como na Partida Rápida
    for (let i = 0; i < 6 / DT; i++) {
      c.passo();
      const f = c.quadro(1);
      for (const j of f.jogadores) {
        hist.push(Math.round(j.x * 100), Math.round(j.z * 100));
        if (j.x < -2.5 || j.x > 107.5 || j.z < -2.5 || j.z > 70.5) foraDoCampo++;
      }
      if (!emLance && !q.gol && m !== 31 && m !== 71) {
        amostras++;
        if (f.jogadores.some((j) => j.f.slot !== 'gol' && (j.x < 4 || j.x > 101))) fundoSemLance++;
        let menor = Infinity;
        for (const a of f.jogadores) for (const b of f.jogadores) if (a !== b) menor = Math.min(menor, Math.hypot(a.x - b.x, a.z - b.z));
        somaMin += menor;
      }
      // 26/11: sem teletransporte, a bola é lançada pra entrada da área antes do chute. Desde a Etapa 4 (06/12) o chute
      // voa a 31 m/s e a festa espera a bola chegar: a rede não é mais aos 2,5 s cravados — vale o ponto mais fundo
      // que a bola alcança no minuto do gol.
      if (m === 30 && (!golCasa[0] || f.bola.x > golCasa[0].x)) golCasa[0] = { x: f.bola.x, z: f.bola.z };
      if (m === 70 && (!golFora[0] || f.bola.x < golFora[0].x)) golFora[0] = { x: f.bola.x, z: f.bola.z };
    }
    if (q.gol) c.receber(quadro(m)); // comemoração acabou → recomeço
  }
  return { hist, fundoSemLance, amostras, foraDoCampo, minMedio: somaMin / Math.max(1, amostras), golCasa, golFora };
}

/** 10' sem lance nenhum, jogo equilibrado: a bola tem que circular no meio, não escorrer pro fundo. */
function semLance(seed: string) {
  const c = new Coreografo(fichas, '4-3-3', '4-3-3', seed);
  let noFundo = 0, total = 0, somaX = 0;
  for (let m = 1; m <= 10; m++) {
    c.receber({ ...quadro(m), momento: 50 });
    for (let i = 0; i < 6 / DT; i++) {
      c.passo();
      const bx = c.quadro(1).bola.x;
      total++; somaX += bx;
      if (bx < 12 || bx > 93) noFundo++;
    }
  }
  return { pctFundo: noFundo / total, xMedio: somaX / total };
}

const a = rodar('seed-teste');
const b = rodar('seed-teste');
const outra = rodar('outra-seed');

confere(a.foraDoCampo === 0, `ninguém sai do campo (${a.foraDoCampo} saídas)`);
const pctFundo = a.fundoSemLance / Math.max(1, a.amostras);
confere(pctFundo < 0.03, `sem lance, ninguém mora na linha de fundo (${(pctFundo * 100).toFixed(1)}% dos quadros)`);
const eq = semLance('equilibrio');
confere(eq.pctFundo < 0.1, `jogo equilibrado sem lance: bola perto da linha de fundo só ${(eq.pctFundo * 100).toFixed(1)}% do tempo`);
confere(Math.abs(eq.xMedio - 52.5) < 18, `jogo equilibrado: bola circula no meio (x médio ${eq.xMedio.toFixed(1)} m)`);
confere(a.minMedio > 1.6, `fichas não se atropelam (distância mínima média ${a.minMedio.toFixed(2)} m)`);
const gc = a.golCasa[0], gf = a.golFora[0];
confere(!!gc && gc.x > 104 && Math.abs(gc.z - 34) < 4.5, `gol da casa entra na rede da direita (bola em ${gc?.x.toFixed(1)}, ${gc?.z.toFixed(1)})`);
confere(!!gf && gf.x < 1 && Math.abs(gf.z - 34) < 4.5, `gol de fora entra na rede da esquerda (bola em ${gf?.x.toFixed(1)}, ${gf?.z.toFixed(1)})`);
confere(a.hist.length === b.hist.length && a.hist.every((v, i) => v === b.hist[i]), 'mesma seed → mesmo filme (determinístico)');
confere(a.hist.some((v, i) => v !== outra.hist[i]), 'outra seed → outro filme');

// ── Fase 2: jogada contada pelo servidor, toque a toque ─────────────────────
{
  const cadeia = {
    inicio: { x: 40, z: 30 },
    finalizacao: 'chute' as const,
    acoes: [
      { t: 'passe' as const, de: 'home-6', para: 'home-10', x: 62, z: 12 },
      { t: 'drible' as const, de: 'home-10', para: 'away-4', x: 80, z: 12 },
      { t: 'cruzamento' as const, de: 'home-10', para: 'home-9', x: 94, z: 33 },
      { t: 'chute' as const, de: 'home-9', para: null, x: 104.5, z: 34 },
    ],
  };
  const c = new Coreografo(fichas, '4-3-3', '4-3-3', 'cadeia');
  for (let i = 0; i < 30; i++) c.passo();
  c.receber(quadro(20, { gol: { chave: 'goal-3', nome: 'Nove', lado: 'home', actorId: 'home-9', cadeia } }));
  const donos: string[] = [];
  const pertoDe = cadeia.acoes.slice(0, 3).map(() => Infinity);
  let fimBola = { x: 0, z: 0 }, naRede = false;
  // Onde cada passe/cruzamento POUSOU: quem recebe estava no pé da bola (≤ 2,5 m)?
  const pousoNoPe: boolean[] = cadeia.acoes.slice(0, 3).map(() => false);
  let vooAntes = c.voo;
  for (let i = 0; i < 70; i++) {
    c.passo();
    if (vooAntes && !c.voo && vooAntes.para) {
      const k = cadeia.acoes.slice(0, 3).findIndex((ac) => ac.para === vooAntes!.para!.f.id && (ac.t === 'passe' || ac.t === 'cruzamento'));
      if (k >= 0 && Math.hypot(vooAntes.para.x - c.bola.x, vooAntes.para.z - c.bola.z) <= 2.5) pousoNoPe[k] = true;
    }
    vooAntes = c.voo;
    const f = c.quadro(1);
    if (f.dono && donos[donos.length - 1] !== f.dono.id) donos.push(f.dono.id);
    cadeia.acoes.slice(0, 3).forEach((ac, k) => { pertoDe[k] = Math.min(pertoDe[k]!, Math.hypot(f.bola.x - ac.x, f.bola.z - ac.z)); });
    if (!naRede) fimBola = { x: f.bola.x, z: f.bola.z };
    if (f.bola.x > 104 && Math.abs(f.bola.z - 34) < 4.5) naRede = true;
  }
  // 26/11, sem teletransporte: a bola VOA até o ponto do plano (passe, cruzamento — 2,5 m); na condução e no
  // drible ela vai no pé de quem carrega, e quem estava longe chega atrasado — ali vale ir na direção do ponto.
  // 27/11 (bola fantasma): o passe pousa NO PÉ de quem recebe — no ponto do plano, ou onde ele alcança se não chega
  // a tempo (o ponto é a intenção; a bola num gramado vazio é o que o olho cobra). O drible sai de onde ele recebeu,
  // rumo ao ponto (18 m: o recebedor pode ter dominado longe do ponto do passe).
  const ok = cadeia.acoes.slice(0, 3).map((ac, k) => (ac.t === 'drible' || ac.t === 'conducao' ? pertoDe[k]! < 18 : pertoDe[k]! < 2.5 || (pousoNoPe[k] ?? false)));
  confere(ok.every(Boolean), `a bola passa por cada ponto da jogada ou pousa no pé de quem recebe (${pertoDe.map((d) => d.toFixed(1)).join(' / ')} m; no pé: ${pousoNoPe.map((b) => (b ? 'sim' : 'não')).join(' / ')})`);
  const ordem = ['home-6', 'home-10', 'home-9'];
  confere(ordem.every((id, k) => donos.indexOf(id) >= 0 && (k === 0 || donos.indexOf(id) > donos.indexOf(ordem[k - 1]!))),
    `a bola passa pelos pés na ordem da jogada (${donos.join(' → ')})`);
  confere(fimBola.x > 104 && Math.abs(fimBola.z - 34) < 4.5, `a jogada termina dentro da rede (bola em ${fimBola.x.toFixed(1)}, ${fimBola.z.toFixed(1)})`);
}

// ── Fase 3: forma do time + classe do SMART-PROFILE ─────────────────────────
{
  const osc = { x: 0, z: 0 };
  const alvo = (o: { comBola: boolean; profBola: number; classe?: string; ancoraProf: number; ancoraZ?: number }) => {
    const intencao = intencaoDoTime({ comBola: o.comBola, profBola: o.profBola, emTransicao: false, ultimoLanceChute: false, dominio: 50 });
    return alvoNaForma({
      lado: 'home', ancoraProf: o.ancoraProf, ancoraZ: o.ancoraZ ?? 34, centroProf: 0.45,
      forma: formaDe(intencao, '4-3-3'), bola: { x: o.profBola * 105, z: 34 }, comBola: o.comBola, classe: o.classe, oscilacao: osc,
    });
  };
  const zagAtacando = alvo({ comBola: true, profBola: 0.8, ancoraProf: 0.26 }).x;
  const zagDefendendo = alvo({ comBola: false, profBola: 0.2, ancoraProf: 0.26 }).x;
  confere(zagAtacando - zagDefendendo > 15, `o bloco sobe atacando e desce defendendo (zagueiro ${zagDefendendo.toFixed(0)} m → ${zagAtacando.toFixed(0)} m)`);
  const meio = { comBola: true, profBola: 0.55, ancoraProf: 0.5 };
  confere(alvo({ ...meio, classe: 'regista' }).x < alvo(meio).x - 4, 'regista recua pra buscar a bola');
  confere(alvo({ ...meio, classe: 'velocista', ancoraProf: 0.72 }).x > alvo({ ...meio, ancoraProf: 0.72 }).x + 6, 'velocista ataca as costas');
  const area = { comBola: true, profBola: 0.75, ancoraProf: 0.78, ancoraZ: 20 };
  const mat = alvo({ ...area, classe: 'matador' });
  confere(mat.x >= 0.85 * 105 - 0.1 && Math.abs(mat.z - 34) < Math.abs(alvo(area).z - 34), `matador ronda a área (x ${mat.x.toFixed(0)} m, mais perto do centro)`);
  const ladoEsq = { comBola: true, profBola: 0.55, ancoraProf: 0.7, ancoraZ: 10 };
  confere(alvo({ ...ladoEsq, classe: 'ponta_driblador' }).z < alvo(ladoEsq).z, 'ponta driblador abre o campo');
}

// ── Fase 3: direção (câmera lenta pelo xG, gol congela, cinema, linha do passe) ──
{
  const cad = {
    inicio: { x: 50, z: 34 }, finalizacao: 'chute' as const,
    acoes: [
      { t: 'passe' as const, de: 'home-6', para: 'home-9', x: 86, z: 34 },
      { t: 'chute' as const, de: 'home-9', para: null, x: 104.5, z: 34 },
    ],
  };
  const menorEscala = (xg: number, kind: MatchPlanEvent['kind']) => {
    const c = new Coreografo(fichas, '4-3-3', '4-3-3', 'direcao');
    c.receber(quadro(30, { lance: { ...lance(30, kind, 'home', 'att', 'ataque_central'), xg, weight_tier: 'big', cadeia: cad } }));
    let menor = 1, cinema = false, linha = false;
    for (let i = 0; i < 40; i++) {
      c.passo();
      const f = c.quadro(1);
      menor = Math.min(menor, c.escalaDoTempo());
      cinema = cinema || f.cinema;
      linha = linha || !!f.passe;
    }
    return { menor, cinema, linha };
  };
  const clara = menorEscala(0.45, 'save_home'), dificil = menorEscala(0.06, 'shot_home');
  confere(clara.menor < 0.45 && dificil.menor > 0.85, `câmera lenta pelo xG (chance clara ${clara.menor.toFixed(2)}×, chute difícil ${dificil.menor.toFixed(2)}×)`);
  confere(clara.cinema, 'lance grande ganha faixas de cinema');
  confere(clara.linha, 'a linha do passe aparece antes de a bola sair');
  const g = new Coreografo(fichas, '4-3-3', '4-3-3', 'congela');
  g.receber(quadro(40, { gol: { chave: 'goal-9', nome: 'Nove', lado: 'home', actorId: 'home-9', cadeia: cad, xg: 0.5 } }));
  let congelou = 0;
  for (let i = 0; i < 60; i++) { g.passo(); if (g.consumirCongelamento()) congelou++; }
  confere(congelou === 1, `o gol congela a imagem uma vez (${congelou})`);
}

// ── Fase 4: comando camada 1 — o estilo muda a forma da casa NA HORA ─────────
{
  const base = formaDe('bloco_medio', '4-3-3');
  const zag = (estilo?: string) => alvoNaForma({
    lado: 'home', ancoraProf: 0.26, ancoraZ: 34, centroProf: 0.45, forma: ajustarPorEstilo(base, estilo, false),
    bola: { x: 60, z: 34 }, comBola: false, oscilacao: { x: 0, z: 0 },
  }).x;
  confere(zag('press') > zag() + 5 && zag('defend') < zag() - 5,
    `pressão sobe o bloco e retranca baixa (zagueiro: retranca ${zag('defend').toFixed(0)} m · normal ${zag().toFixed(0)} m · pressão ${zag('press').toFixed(0)} m)`);
  confere(ajustarPorEstilo(base, 'press', false).pressao > base.pressao + 0.3, 'pressão liga o gatilho de pressionar o portador');
}

// ── Fase 5: entrada em campo, som, filme do gol, jogada a giz ───────────────
{
  // Sem cerimônia (fundador 10/10): já na posição de saída, contagem 3-2-1, apito.
  const e = new Coreografo(fichas, '4-3-3', '4-3-3', 'entrada', true);
  const abertura = e.quadro(1).jogadores;
  const jaPosicionados = abertura.length === 22 && abertura.every((j) => j.z > 1 && j.z < 67 && (j.f.lado === 'home' ? j.x <= 53 : j.x >= 52));
  const contagens = new Set<number>();
  let apito = false, passoDoApito = -1, bolaAntes = 0, mexeu = 0, naHoraDoApito: ReturnType<typeof e.quadro> | null = null;
  for (let i = 0; i < 140 && !apito; i++) {
    const c = e.contagem();
    if (c != null) contagens.add(c);
    e.passo();
    if (e.consumirApito()) { apito = true; passoDoApito = i; naHoraDoApito = e.quadro(1); }
    else {
      bolaAntes = Math.max(bolaAntes, Math.hypot(e.quadro(1).bola.x - 52.5, e.quadro(1).bola.z - 34));
      e.quadro(1).jogadores.forEach((j, k) => { mexeu = Math.max(mexeu, Math.hypot(j.x - abertura[k]!.x, j.z - abertura[k]!.z)); });
    }
  }
  confere(jaPosicionados, 'abertura: os times JÁ estão na posição de saída (sem túnel, sem perfilar)');
  confere(mexeu < 1, `abertura: ninguém corre antes do apito (máx ${mexeu.toFixed(2)} m)`);
  confere([3, 2, 1].every((n) => contagens.has(n)) && contagens.size === 3, `abertura: contagem 3, 2, 1 (${[...contagens].join(', ')})`);
  confere(apito && Math.abs(passoDoApito * 0.1 - 3) < 0.25, `abertura: o apito sai no fim da contagem (${(passoDoApito * 0.1).toFixed(1)} s)`);
  confere(e.contagem() === null, 'depois do apito não há contagem');
  const posicoes = naHoraDoApito?.jogadores ?? [];
  confere(posicoes.length === 22 && posicoes.every((j) => (j.f.lado === 'home' ? j.x <= 53 : j.x >= 52)), 'pré-apito: cada time no SEU campo na hora do apito');
  const atacante = posicoes.find((j) => j.f.id === 'home-9');
  confere(!!atacante && Math.hypot(atacante.x - 52.5, atacante.z - 34) < 2.5, 'pré-apito: o atacante da casa na bola, no centro');
  confere(bolaAntes < 0.9, 'antes do apito a bola não rola');
  confere(!e.consumirApito(), 'o apito avisa uma vez só');

  const cad = {
    inicio: { x: 50, z: 34 }, finalizacao: 'chute' as const,
    acoes: [
      { t: 'passe' as const, de: 'home-6', para: 'home-10', x: 70, z: 14 },
      { t: 'drible' as const, de: 'home-10', para: 'away-4', x: 84, z: 16 },
      { t: 'cruzamento' as const, de: 'home-10', para: 'home-9', x: 95, z: 33 },
      { t: 'chute' as const, de: 'home-9', para: null, x: 104.5, z: 34 },
    ],
  };
  const g = new Coreografo(fichas, '4-3-3', '4-3-3', 'filme');
  g.receber(quadro(50, { gol: { chave: 'goal-4', nome: 'Nove', lado: 'home', actorId: 'home-9', cadeia: cad, xg: 0.4 } }));
  const sons = new Set<string>();
  const fitas = new Set<string>();
  for (let i = 0; i < 80; i++) { g.passo(); g.consumirSons().forEach((x) => sons.add(x)); g.quadro(1).fitas.forEach((f) => fitas.add(f.texto)); }
  confere(sons.has('chute') && sons.has('gol') && sons.has('passe'), `som: passe, chute e gol (${[...sons].join(', ')})`);
  confere(fitas.has('DRIBLE') || fitas.has('DRIBBLE'), 'fita DRIBLE colada no campo');
  confere(g.filme.length > 20 && !g.gravando && g.golGravado?.autorId === 'home-9', `o gol fica gravado pro replay (${g.filme.length} quadros)`);
  const rp = quadroDoReplay(g.filme, fichas, 'home-9', 0.5);
  confere(!!rp && rp.camera.zoom > 1.4, 'replay: câmera colada no autor');
  const giz = pontosDoGiz(cad, fichas);
  confere(giz[0]!.numero === 1 && giz[giz.length - 1]!.gol && giz.filter((p) => p.numero != null).length === 4,
    `jogada a giz: ${giz.filter((p) => p.numero != null).length} toques numerados e termina no GOL`);
}

// ── Fase 4b: gritos e ordens — o time reage NA HORA ────────────────────────
{
  const base = formaDe(intencaoDoTime({ comBola: false, profBola: 0.5, emTransicao: false, ultimoLanceChute: false, dominio: 50 }), '4-3-3');
  const cobra = ajustarPorGrito(base, 'cobrar', false);
  const calma = ajustarPorGrito(base, 'acalmar', false);
  confere(cobra.pressao > base.pressao + 0.2 && cobra.alturaLinha > base.alturaLinha, 'grito "cobrar": o time sobe e aperta');
  confere(calma.compactacao > base.compactacao && calma.alturaLinha < base.alturaLinha, 'grito "acalmar": o time recua e fecha');
  const args = { lado: 'home' as const, ancoraProf: 0.62, ancoraZ: 34, centroProf: 0.45, forma: base, bola: { x: 80, z: 34 }, comBola: true, oscilacao: { x: 0, z: 0 } };
  const livre = alvoNaForma(args), espaco = alvoNaForma({ ...args, ordem: 'atacar_espaco' }), segura = alvoNaForma({ ...args, ordem: 'segurar' });
  confere(espaco.x > livre.x + 4, `ordem "atacar o espaço": avança (${livre.x.toFixed(1)} → ${espaco.x.toFixed(1)} m)`);
  confere(segura.x <= livre.x && segura.x <= 0.62 * 105 + 1, `ordem "segurar": não passa da posição (${segura.x.toFixed(1)} m)`);

  const c = new Coreografo(fichas, '4-3-3', '4-3-3', 'grito');
  for (let i = 0; i < 60; i++) c.passo(); // entrada
  c.receber(quadro(30));
  for (let i = 0; i < 10; i++) c.passo();
  c.receber(quadro(31, { grito: { tipo: 'cobrar', ate: 41 }, gritoLivreEm: 46, ordens: { 'home-9': 'atacar_espaco' } }));
  const fitas = new Set<string>();
  for (let i = 0; i < 6; i++) { c.passo(); c.quadro(1).fitas.forEach((f) => fitas.add(f.texto)); }
  confere(fitas.has('APERTA!') || fitas.has('PRESS!'), `grito vira fita no campo (${[...fitas].join(', ')})`);
  confere(fitas.has('ESPAÇO') || fitas.has('SPACE'), 'ordem vira fita presa no jogador');
  const fitas2 = new Set<string>();
  c.receber(quadro(32, { grito: { tipo: 'cobrar', ate: 41 }, gritoLivreEm: 46, ordens: { 'home-9': 'atacar_espaco' } }));
  for (let i = 0; i < 30; i++) { c.passo(); }
  c.receber(quadro(33, { grito: { tipo: 'cobrar', ate: 41 }, gritoLivreEm: 46, ordens: { 'home-9': 'atacar_espaco' } }));
  for (let i = 0; i < 3; i++) { c.passo(); c.quadro(1).fitas.forEach((f) => fitas2.add(f.texto)); }
  confere(!fitas2.has('APERTA!') && !fitas2.has('PRESS!'), 'o mesmo grito não repete a fita a cada quadro');
}

// ── Fase 4c: banco, prancheta e o analista desenhado ───────────────────────
{
  const c = new Coreografo(fichas, '4-3-3', '4-3-3', 'banco');
  for (let i = 0; i < 80; i++) c.passo();
  const slot = c.corpos.find((k) => k.f.id === 'home-9')!.f.slot;
  const reserva = { id: 'reserva-1', nome: 'Reserva', iniciais: 'RE', lado: 'home' as const, slot: '', rosto: null, fadiga: 0, velocidade: 80 };
  const nova = c.trocar('home-9', reserva);
  confere(!!nova && nova.slot === slot && !c.corpos.some((k) => k.f.id === 'home-9'), `troca: quem entra assume o slot de quem sai (${slot})`);
  const corpo = c.corpos.find((k) => k.f.id === 'reserva-1')!;
  const z0 = corpo.z;
  c.receber(quadro(60));
  for (let i = 0; i < 60; i++) c.passo();
  confere(z0 > 67 && corpo.z < 64, `troca: entra pela lateral e corre pro lugar (z ${z0.toFixed(1)} → ${corpo.z.toFixed(1)})`);
  confere(c.trocar('nao-existe', reserva) === null, 'troca: quem não está em campo não sai');

  // Prancheta: posições congeladas → leitura.
  const pos = (lado: 'home' | 'away', x: number, z: number, i: number, slot = 'mc1') =>
    ({ f: { ...fichas[0]!, id: `${lado}-${i}`, lado, slot }, x, z });
  // Eles (atacam −x): defesa em x 70 com um buraco no meio; meio em x 50 → entrelinhas de 20 m.
  const deles = [pos('away', 103, 34, 0, 'gol'), pos('away', 70, 8, 1), pos('away', 70, 20, 2), pos('away', 70, 48, 3), pos('away', 70, 60, 4),
    pos('away', 50, 20, 5), pos('away', 50, 34, 6), pos('away', 50, 48, 7), pos('away', 30, 15, 8), pos('away', 30, 34, 9), pos('away', 30, 53, 10)];
  const nossos = [pos('home', 2, 34, 0, 'gol'), pos('home', 25, 10, 1), pos('home', 25, 26, 2), pos('home', 25, 42, 3), pos('home', 25, 58, 4),
    pos('home', 45, 22, 5), pos('home', 45, 46, 6), pos('home', 55, 34, 7), pos('home', 65, 12, 8), pos('home', 75, 34, 9), pos('home', 65, 56, 10)];
  const lido = lerPrancheta([...nossos, ...deles], 'home-7');
  confere(lido.bloco.away === 40 && lido.bloco.home > 30, `prancheta: comprimento dos blocos (nós ${lido.bloco.home} m, eles ${lido.bloco.away} m)`);
  confere(!!lido.entrelinhas && Math.round(lido.entrelinhas.x1 - lido.entrelinhas.x0) === 20, 'prancheta: entrelinhas deles = 20 m');
  confere(!!lido.buraco && lido.buraco.z0 > 20 && lido.buraco.z1 < 48, 'prancheta: acha o buraco no meio da defesa deles');
  const fechado = lido.passes.find((p) => p.para === 'home-9');
  const livre = lido.passes.find((p) => p.para === 'home-6');
  confere(!!livre?.livre, 'prancheta: passe sem ninguém no caminho é livre');
  confere(lido.passes.length >= 4 && lido.passes.some((p) => !p.livre) === !!fechado && fechado !== undefined, `prancheta: ${lido.passes.filter((p) => p.livre).length} de ${lido.passes.length} passes livres`);

  const nosso = corredorEmMetros('corredor_esquerdo', 'nosso')!, perigo = corredorEmMetros('corredor_esquerdo', 'perigo')!;
  confere(nosso.x0 > 52.5 && nosso.z1 < 34, 'analista: nossa chance pela esquerda = campo de ataque, faixa de cima');
  confere(perigo.x1 < 52.5 && perigo.z0 > 34, 'analista: o perigo pela esquerda DELES = nosso campo, faixa de baixo');
  confere(corredorEmMetros('qualquer', 'nosso') === null, 'analista: canal desconhecido não desenha nada');
}

// ── Fase 6: o filme — ao vivo e reassistido têm de ser IDÊNTICOS ──────────
{
  const reserva = { id: 'reserva-9', nome: 'Reserva Nove', iniciais: 'RN', lado: 'home' as const, slot: '', rosto: null, fadiga: 0, velocidade: 78 };
  const banco = [reserva];
  const emCampo = fichas.filter((f) => f.lado === 'home').map((f) => f.id);
  const comTroca = emCampo.map((id) => (id === 'home-9' ? 'reserva-9' : id));
  const gol = { chave: 'goal-x', nome: 'Dez', lado: 'home' as const, actorId: 'home-10', xg: 0.3 };
  // Roteiro "ao vivo": quadros chegando em passos irregulares (como o React entrega), repetidos às vezes.
  const chegadas: { p: number; q: QuadroAoVivo }[] = [];
  let p = 3;
  for (let m = 1; m <= 40; m++) {
    const extra: Partial<QuadroAoVivo> = { emCampo: m >= 22 ? comTroca : emCampo, estilo: m >= 15 ? 'press' : 'possession' };
    if (m % 6 === 0) extra.lance = lance(m, m % 12 === 0 ? 'shot_away' : 'chance_home', m % 12 === 0 ? 'away' : 'home', 'att', 'ataque_central');
    if (m === 30) extra.gol = gol;
    if (m >= 25 && m < 35) extra.grito = { tipo: 'cobrar', ate: 35 };
    chegadas.push({ p, q: quadro(m, { ...extra, placarCasa: m >= 30 ? 1 : 0 }) });
    if (m % 5 === 0) chegadas.push({ p: p + 1, q: quadro(m, { ...extra, placarCasa: m >= 30 ? 1 : 0 }) }); // quadro repetido
    p += 7 + ((m * 13) % 11);
  }
  const total = p + 120;
  const rodarAoVivo = () => {
    const c = new Coreografo(fichas, '4-3-3', '4-3-3', 'filme-seed', true);
    const t: Trecho = { comEntrada: true, roteiro: [] };
    const hist: number[] = [];
    let k = 0;
    for (let passo = 0; passo < total; passo++) {
      while (k < chegadas.length && chegadas[k]!.p <= c.passos) {
        const e = chegadas[k++]!;
        gravarEntrega(t, c.passos, e.q);
        entregarQuadro(c, e.q, banco);
      }
      c.passo();
      for (const j of c.quadro(1).jogadores) hist.push(Math.round(j.x * 100), Math.round(j.z * 100));
    }
    return { hist, t, ids: c.corpos.map((k2) => k2.f.id) };
  };
  const vivo = rodarAoVivo();
  const roteiro = (JSON.parse(JSON.stringify(vivo.t)) as Trecho).roteiro; // como sai do localStorage
  const c2 = new Coreografo(fichas, '4-3-3', '4-3-3', 'filme-seed', true);
  const hist2: number[] = [];
  let k = 0;
  for (let passo = 0; passo < total; passo++) {
    while (k < roteiro.length && roteiro[k]!.p <= c2.passos) entregarQuadro(c2, roteiro[k++]!.q, banco);
    c2.passo();
    for (const j of c2.quadro(1).jogadores) hist2.push(Math.round(j.x * 100), Math.round(j.z * 100));
  }
  const iguais = vivo.hist.length === hist2.length && vivo.hist.every((v, i) => v === hist2[i]);
  const primeira = vivo.hist.findIndex((v, i) => v !== hist2[i]);
  confere(iguais, `filme: reassistido == ao vivo, posição a posição (${total} passos${iguais ? '' : `, diverge no passo ${Math.floor(primeira / 44)}`})`);
  confere(vivo.ids.includes('reserva-9') && c2.corpos.some((c) => c.f.id === 'reserva-9'), 'filme: a troca entra no filme');
  confere(roteiro.length < chegadas.length, `filme: quadros repetidos não são gravados (${roteiro.length} de ${chegadas.length})`);
  const kb = JSON.stringify(vivo.t).length / 1024;
  confere(kb < 120, `filme: cabe no aparelho (${kb.toFixed(1)} KB pra 40 minutos)`);
}

// ── Fase 10: skill com nome chega ao trilho na hora da ação ────────────────
{
  const c = new Coreografo(fichas, '4-3-3', '4-3-3', 'skill');
  for (let i = 0; i < 60; i++) c.passo();
  const cad = {
    inicio: { x: 50, z: 34 }, finalizacao: 'chute' as const,
    acoes: [
      { t: 'passe' as const, de: 'home-6', para: 'home-10', x: 70, z: 14 },
      { t: 'drible' as const, de: 'home-10', para: 'away-4', x: 84, z: 16, skill: 'elastico', skill_nota: 86 },
      { t: 'chute' as const, de: 'home-10', para: null, x: 104.5, z: 34 },
    ],
  };
  c.receber(quadro(20, { lance: { ...lance(20, 'save_home', 'home', 'att', 'corredor_esquerdo'), actor_id: 'home-10', cadeia: cad } }));
  const vistas: string[] = [];
  let antes = 0;
  for (let i = 0; i < 60; i++) {
    c.passo();
    for (const sk of c.consumirSkills()) { vistas.push(`${sk.codigo}:${sk.jogador}:${sk.nota}`); if (!antes) antes = i; }
  }
  confere(vistas.length === 1 && vistas[0] === 'elastico:home10:86', `skill no trilho: ${vistas.join(', ') || 'nenhuma'}`);
  confere(antes > 0, 'a skill aparece na hora da ação (não no começo do lance)');
}

// ── Fase 11: bola parada (feedback do fundador 10/10) ──────────────────────
{
  const rodarAte = (c: Coreografo, seg: number, cada?: (c: Coreografo) => void) => { for (let i = 0; i < seg / DT; i++) { c.passo(); cada?.(c); } };
  const pronto = () => { const c = new Coreografo(fichas, '4-3-3', '4-3-3', 'bola-parada'); rodarAte(c, 6); return c; };
  const naArea = (c: Coreografo, lado: 'home' | 'away') => c.corpos.filter((k) => k.f.lado === lado && k.f.slot !== 'gol' && k.x > 105 - 16.5 && Math.abs(k.z - 34) < 20.16);

  // ESCANTEIO: o cobrador CORRE até a bandeirinha; a área enche, com marcação.
  {
    const c = pronto();
    const cad = { inicio: { x: 80, z: 60 }, finalizacao: 'cabeceio' as const, acoes: [
      { t: 'conducao' as const, de: 'home-10', para: null, x: 90, z: 60 },
      { t: 'cruzamento' as const, de: 'home-10', para: null, x: 98, z: 50 },
      { t: 'desvio' as const, de: 'away-3', para: null, x: 104.5, z: 67.5 },
      { t: 'escanteio' as const, de: 'home-8', para: 'home-1', x: 97, z: 33 },
      { t: 'cabeceio' as const, de: 'home-1', para: null, x: 104.5, z: 34 },
    ] };
    c.receber(quadro(30, { lance: { ...lance(30, 'save_home', 'home', 'att', 'bola_parada'), actor_id: 'home-1', cadeia: cad } }));
    const cobrador = c.corpos.find((k) => k.f.id === 'home-8')!;
    // Pode haver UM corte (ele aparece a ~12 m), mas a chegada é correndo: os últimos 8 m à vista.
    let menorDist = Infinity, maxNaArea = 0, maxMarcados = 0, saltos = 0, corridaFinal = 0, ant = { x: cobrador.x, z: cobrador.z };
    rodarAte(c, 6, (k) => {
      const d = Math.hypot(cobrador.x - 104.5, cobrador.z - 67.4);
      const passo = Math.hypot(cobrador.x - ant.x, cobrador.z - ant.z);
      if (passo > 3) saltos++;
      else if (d < 12) corridaFinal += passo;
      ant = { x: cobrador.x, z: cobrador.z };
      menorDist = Math.min(menorDist, d);
      const ataque = naArea(k, 'home');
      maxNaArea = Math.max(maxNaArea, ataque.length);
      maxMarcados = Math.max(maxMarcados, ataque.filter((a) => k.corpos.some((dd) => dd.f.lado === 'away' && Math.hypot(dd.x - a.x, dd.z - a.z) < 2.5)).length);
    });
    // 27/11: com a bola fora de jogo o corte de TV já traz o cobrador junto dela (a bola não fica sozinha na bandeirinha).
    confere(menorDist < 2.5 && saltos <= 1 && (corridaFinal > 8 || saltos === 1), `escanteio: o cobrador está na bandeirinha (chegou a ${menorDist.toFixed(1)} m, ${corridaFinal.toFixed(0)} m correndo, ${saltos} corte)`);
    confere(maxNaArea >= 4, `escanteio: ${maxNaArea} atacantes na área pro cabeceio`);
    confere(maxMarcados >= 3, `escanteio: ${maxMarcados} deles com marcador colado`);
  }

  // FALTA: barreira a 9,15 m, entre a bola e o gol; o cobrador bate da bola.
  {
    const c = pronto();
    const cad = { inicio: { x: 70, z: 30 }, finalizacao: 'cobranca_falta' as const, acoes: [
      { t: 'conducao' as const, de: 'home-9', para: null, x: 78, z: 30 },
      { t: 'falta' as const, de: 'away-2', para: 'home-9', x: 78.5, z: 30 },
      { t: 'cobranca_falta' as const, de: 'home-7', para: null, x: 104.5, z: 34 },
    ] };
    c.receber(quadro(40, { lance: { ...lance(40, 'save_home', 'home', 'att', 'bola_parada'), actor_id: 'home-7', cadeia: cad } }));
    let barreiraMax = 0;
    rodarAte(c, 5.2, (k) => {
      const bola = { x: 78.5, z: 30 };
      const naBarreira = k.corpos.filter((d) => d.f.lado === 'away' && d.f.slot !== 'gol' && Math.abs(Math.hypot(d.x - bola.x, d.z - bola.z) - 9.15) < 1.4 && d.x > bola.x);
      barreiraMax = Math.max(barreiraMax, naBarreira.length);
    });
    confere(barreiraMax >= 3, `falta: barreira de ${barreiraMax} a 9,15 m da bola`);
  }

  // PÊNALTI MARCADO: falta na área, todo mundo fora da área, esperando o batedor (ninguém toca na bola).
  {
    const c = pronto();
    const cad = { inicio: { x: 82, z: 34 }, finalizacao: 'cobranca' as const, acoes: [
      { t: 'conducao' as const, de: 'home-9', para: null, x: 92, z: 34 },
      { t: 'falta' as const, de: 'away-1', para: 'home-9', x: 93, z: 34 },
      { t: 'cobranca' as const, de: 'home-9', para: null, x: 104.5, z: 34 },
    ] };
    c.receber(quadro(50, { lance: { ...lance(50, 'penalty_home', 'home', 'att', 'ataque_central'), actor_id: 'home-9', cadeia: cad } }));
    rodarAte(c, 8);
    const dentro = c.corpos.filter((k) => k.f.slot !== 'gol' && k.f.id !== 'home-9' && k.x > 105 - 16.5 && Math.abs(k.z - 34) < 20.16);
    const bola = c.quadro(1).bola;
    confere(dentro.length === 0, `pênalti: todos fora da área (${dentro.length} dentro)`);
    confere(Math.hypot(bola.x - 94, bola.z - 34) < 1, 'pênalti: a bola na marca, esperando o batedor (ninguém toca)');
    // O resultado chega com o batedor escolhido: a cobrança sai.
    const cobranca = { inicio: { x: 94, z: 34 }, finalizacao: 'cobranca' as const, acoes: [{ t: 'cobranca' as const, de: 'home-6', para: null, x: 104.5, z: 34 }] };
    c.receber(quadro(50, { gol: { chave: 'pen-9', nome: 'Seis', lado: 'home', actorId: 'home-6', cadeia: cobranca, xg: 0.76 } }));
    let gol = false;
    rodarAte(c, 6, (k) => { if (k.consumirSons().includes('gol')) gol = true; });
    confere(gol, 'pênalti: o batedor escolhido cobra e é gol');
  }

  // CARTÃO: a falta acontece e o amarelo aparece em quem derrubou.
  {
    const c = pronto();
    const cad = { inicio: { x: 40, z: 20 }, finalizacao: null, acoes: [
      { t: 'conducao' as const, de: 'away-9', para: null, x: 45, z: 22 },
      { t: 'falta' as const, de: 'home-5', para: 'away-9', x: 45, z: 22 },
    ] };
    c.receber(quadro(20, { lance: { ...lance(20, 'yellow_home', 'home', 'mid', 'ataque_central'), actor_id: 'home-5', cadeia: cad } }));
    const fitas = new Set<string>();
    rodarAte(c, 4, (k) => k.quadro(1).fitas.forEach((f) => fitas.add(f.texto)));
    confere((fitas.has('FALTA') || fitas.has('FOUL')) && (fitas.has('AMARELO') || fitas.has('YELLOW')), `cartão: falta + amarelo no campo (${[...fitas].join(', ')})`);
  }
}

// ── Fase 12: o jogo entre os lances (posse do plano, regras, perfil) ───────
{
  const posse = (m: number, lado: 'home' | 'away', zona: 'def' | 'mid' | 'att', ator: string) => ({ lado, zona, roubou: false, ator });
  // 1) A posse do plano manda: 10' da casa no ataque → a bola mora no campo de ataque.
  const c = new Coreografo(fichas, '4-3-3', '4-3-3', 'fluxo');
  for (let i = 0; i < 60; i++) c.passo();
  let somaX = 0, n = 0, ladoCerto = 0;
  for (let m = 1; m <= 10; m++) {
    c.receber(quadro(m, { momento: 50, posse: posse(m, 'home', 'att', 'home-9') }));
    for (let i = 0; i < 40; i++) { c.passo(); somaX += c.quadro(1).bola.x; n++; if (c.posse === 'home') ladoCerto++; }
  }
  confere(somaX / n > 62, `posse do plano: casa no ataque → a bola no campo de ataque (x médio ${(somaX / n).toFixed(0)} m)`);
  confere(ladoCerto / n > 0.85, `posse do plano: a casa fica com a bola (${Math.round((100 * ladoCerto) / n)}% do tempo)`);

  // 2) Quando a posse muda, a mudança vira regra: lateral, tiro de meta ou impedimento aparecem.
  const r = new Coreografo(fichas, '4-3-3', '4-3-3', 'regras');
  for (let i = 0; i < 60; i++) r.passo();
  const regras = new Set<string>();
  for (let m = 1; m <= 40; m++) {
    const lado = m % 2 ? 'home' : 'away';
    r.receber(quadro(m, { momento: 50, posse: posse(m, lado, m % 4 < 2 ? 'att' : 'mid', `${lado}-9`) }));
    for (let i = 0; i < 45; i++) { r.passo(); r.quadro(1).fitas.forEach((f) => regras.add(f.texto)); }
  }
  const viu = ['LATERAL', 'THROW-IN', 'TIRO DE META', 'GOAL KICK', 'IMPEDIMENTO', 'OFFSIDE'].filter((t) => regras.has(t));
  confere(viu.length >= 3, `troca de posse vira regra no campo (${viu.join(', ')})`);

  // 3) Perfil: o driblador ENCARA (conduz pra frente) no campo de ataque; o cansado toca curto.
  const fichasDribl = fichas.map((f) => (f.id === 'home-10' ? { ...f, classe: 'ponta_driblador', drible: 88 } : f));
  const d = new Coreografo(fichasDribl, '4-3-3', '4-3-3', 'perfil');
  const ponta = d.corpos.find((k) => k.f.id === 'home-10')!;
  let encarou = 0;
  for (let k = 0; k < 30; k++) {
    ponta.x = ponta.px = 80; ponta.z = ponta.pz = 15; ponta.alvo = null; d.voo = null;
    d.bola = { x: 80, z: 15, h: 0 }; d.dono = ponta;
    decidirToque(d, ponta);
    if (ponta.alvo && ponta.alvo.x > 85 && !d.voo) encarou++;
  }
  confere(encarou >= 6, `perfil: o driblador encara ${encarou} de 30 vezes no ataque (em vez de só tocar)`);
  const fichasCansado = fichas.map((f) => (f.id === 'home-6' ? { ...f, fadiga: 90 } : f));
  const t = new Coreografo(fichasCansado, '4-3-3', '4-3-3', 'cansado');
  const cansado = t.corpos.find((k) => k.f.id === 'home-6')!;
  let longe = 0;
  for (let k = 0; k < 30; k++) {
    cansado.x = cansado.px = 50; cansado.z = cansado.pz = 34; t.voo = null; t.bola = { x: 50, z: 34, h: 0 }; t.dono = cansado; t.carregadorDoMinuto = null;
    decidirToque(t, cansado);
    if (t.voo && Math.hypot(t.voo.x1 - 50, t.voo.z1 - 34) > 18) longe++;
  }
  confere(longe === 0, `perfil: o cansado (fôlego 10%) só toca curto (${longe} passes longos em 30)`);

  // 4) O filme continua idêntico com o fluxo do plano (posse + regras + perfil).
  const roteiroVivo = () => {
    const co = new Coreografo(fichasDribl, '4-3-3', '4-3-3', 'filme-fluxo', true);
    const hist: number[] = [];
    let k = 0;
    const entregas = Array.from({ length: 30 }, (_, i) => ({ p: 120 + i * 23, q: quadro(i + 1, { momento: 50, posse: posse(i + 1, i % 3 ? 'home' : 'away', (['def', 'mid', 'att'] as const)[i % 3]!, i % 3 ? 'home-9' : 'away-9') }) }));
    const json = JSON.parse(JSON.stringify(entregas)) as typeof entregas;
    for (let passo = 0; passo < 120 + 30 * 23 + 50; passo++) {
      while (k < json.length && json[k]!.p <= co.passos) entregarQuadro(co, json[k++]!.q, []);
      co.passo();
      for (const j of co.quadro(1).jogadores) hist.push(Math.round(j.x * 100));
    }
    return hist;
  };
  const h1 = roteiroVivo(), h2 = roteiroVivo();
  confere(h1.length === h2.length && h1.every((v, i) => v === h2[i]), 'filme: com fluxo e regras, reassistido == ao vivo');
}

// ── Trava do 16' (fundador 10/10): ninguém fica preso, nada vira NaN ──────
{
  // 1) Reserva sem número de fôlego: entrava NaN e contaminava o campo.
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', 'nan');
  for (let i = 0; i < 50; i++) co.passo();
  const nova = co.trocar('home-6', { id: 'res-1', nome: 'Reserva', iniciais: 'RE', lado: 'home', slot: '', rosto: null, fadiga: undefined as unknown as number, velocidade: Number.NaN });
  confere(!!nova && Number.isFinite(nova.fadiga) && Number.isFinite(nova.velocidade), 'reserva sem fôlego entra com números de verdade');
  for (let i = 0; i < 400; i++) co.passo();
  const q = co.quadro(1);
  confere(q.jogadores.every((j) => Number.isFinite(j.x) && Number.isFinite(j.z)) && Number.isFinite(q.bola.x), 'nenhum NaN no campo depois da troca');
  const bancoNaN = montarFichas('home', [{ id: 'b', nome: 'B', pos: 'MC', fadiga: undefined as unknown as number }]);
  confere(bancoNaN[0]!.fadiga === 0, 'montarFichas: fôlego vazio = descansado (0), não NaN');

  // 2) Lance novo no meio de um drible: a limpeza do drible se perdia e os dois ficavam PRESOS.
  const c2 = new Coreografo(fichas, '4-3-3', '4-3-3', 'preso');
  for (let i = 0; i < 30; i++) c2.passo();
  const drib = c2.corpos.find((c) => c.f.id === 'home-10')!, marc = c2.corpos.find((c) => c.f.id === 'away-4')!;
  drib.alvo = { x: 80, z: 20 }; marc.alvo = { x: 80, z: 20 }; drib.vmax = 30;
  c2.depois(1.3, () => { drib.alvo = null; marc.alvo = null; }); // a limpeza do drible
  const lance = { minute: 5, kind: 'shot_home', actor_id: 'home-9', actor_side: 'home', text: 'x', weight_tier: 'mid', xg: 0.1,
    cadeia: { inicio: { x: 40, z: 34 }, finalizacao: 'chute', acoes: [{ t: 'passe', de: 'home-6', para: 'home-9', x: 60, z: 34 }, { t: 'chute', de: 'home-9', para: null, x: 104, z: 34 }] } } as unknown as MatchPlanEvent;
  c2.receber({ minuto: 5, fase: 'playing', placarCasa: 0, placarFora: 0, momento: 50, lance, gol: null, narracao: [] });
  for (let i = 0; i < 120; i++) c2.passo();
  confere(!drib.alvo && !marc.alvo, 'lance novo no meio do drible: driblador e marcador SOLTOS (não presos no alvo)');
  confere(drib.vmax < 10, `lance novo no meio do drible: velocidade de volta ao normal (${drib.vmax.toFixed(1)} m/s)`);

  // 3) Cansado isolado (ninguém a 16 m): a bola não fica parada no pé dele.
  const c3 = new Coreografo(fichas.map((f) => ({ ...f, fadiga: 90 })), '4-3-3', '4-3-3', 'isolado');
  for (let i = 0; i < 30; i++) c3.passo();
  const so = c3.corpos.find((c) => c.f.id === 'home-2')!;
  so.x = so.px = 3; so.z = so.pz = 3;
  for (const c of c3.corpos) if (c !== so && c.f.lado === 'home') { c.x = c.px = 60; }
  c3.dono = so; c3.posse = 'home';
  confere(decidirToque(c3, so), 'cansado isolado: toca no mais perto (não trava)');
}

// ── Motor de Posses, Fase 2: o campo encena a VERDADE entre os lances ───────
{
  type J = import('../src/match/quickPlanTypes').JogadaDoPlano;
  const jog = (m: number, lado: 'h' | 'a', inicio: J['inicio'], acoes: J['acoes'], fim: J['fim'] = 'perda'): J => ({ m, lado, inicio, acoes, fim, reinicio: 'roubada' });
  const roteiro: J[] = [
    jog(1, 'h', 'saida', [{ t: 'passe', de: 'home-9', para: 'home-6', x: 45, z: 34 }, { t: 'passe', de: 'home-6', para: 'home-3', x: 30, z: 10 }], 'continua'),
    jog(2, 'h', 'normal', [{ t: 'conducao', de: 'home-3', para: null, x: 48, z: 8 }, { t: 'passe', de: 'home-3', para: 'home-8', x: 66, z: 9, ok: 0 }]),
    jog(3, 'a', 'lateral', [{ t: 'passe', de: 'away-3', para: 'away-6', x: 40, z: 20 }], 'continua'),
    jog(4, 'a', 'normal', [{ t: 'drible', de: 'away-6', para: 'home-6', x: 48, z: 24, ok: 0 }]),
    jog(5, 'h', 'roubada', [{ t: 'desarme', de: 'home-6', para: 'away-6', x: 48, z: 24 }, { t: 'lancamento', de: 'home-6', para: 'home-9', x: 85, z: 30 }], 'continua'),
  ];
  const rodarJogadas = (seg: number) => {
    const co = new Coreografo(fichas, '4-3-3', '4-3-3', 'jogadas');
    for (let i = 0; i < 20; i++) co.passo();
    const log: { m: number; dono: string | null; posse: string; fitas: string[]; passes: number }[] = [];
    let passes = 0;
    for (const j of roteiro) {
      co.receber({ ...quadro(j.m), jogada: j, folego: j.m === 5 ? { 'home-6': 77 } : undefined });
      const fitas = new Set<string>();
      // O relógio do campo segue a jogada (ritmo.ts, 24/11): o minuto dura base × fator.
      for (let i = 0; i < (seg * fatorDoMinuto(j)) / DT; i++) {
        co.passo();
        for (const f of co.quadro(1).fitas) fitas.add(f.texto);
        passes += co.consumirSons().filter((x) => x === 'passe').length;
      }
      // (a bola no ar conta por quem ela vai chegar: o minuto pode acabar com o passe em voo)
      log.push({ m: j.m, dono: co.dono?.f.id ?? co.voo?.para?.f.id ?? null, posse: co.posse, fitas: [...fitas], passes });
    }
    return { co, log };
  };
  const { co, log } = rodarJogadas(4);
  confere(log[0]!.dono === 'home-3', `a bola termina em quem a jogada diz (1': ${log[0]!.dono})`);
  confere(log[1]!.dono?.startsWith('away-') === true && log[1]!.posse === 'away', `passe errado: o rival corta e a posse muda ali (2': ${log[1]!.dono})`);
  confere(log[2]!.fitas.some((f) => /LATERAL|THROW/.test(f)) && !log.filter((_, i) => i !== 2).some((l) => l.fitas.some((f) => /LATERAL|THROW|TIRO DE META|GOAL KICK|IMPEDIMENTO|OFFSIDE/.test(f))),
    'reinício só quando aconteceu: lateral no 3\', nenhum lateral/tiro de meta/impedimento inventado nos outros');
  confere(log[3]!.dono === 'home-6', `drible perdido: o marcador fica com a bola (4': ${log[3]!.dono})`);
  confere(log[4]!.dono === 'home-9', `desarme + lançamento: a bola chega em quem a jogada diz (5': ${log[4]!.dono})`);
  // 24/11 (aprovado pelo fundador): passe longo rasteiro pode passar pelo terceiro homem (triangulação) —
  // um toque a mais por passe CERTO, no máximo. Fora isso, nada inventado.
  const passesCertos = roteiro.reduce((n, j) => n + j.acoes.filter((a) => a.t === 'passe' && a.ok !== 0).length, 0);
  confere(log[4]!.passes <= 6 + passesCertos, `só os toques da jogada, as pontes e o terceiro homem (${log[4]!.passes} passes; teto ${6 + passesCertos})`);
  confere(co.corpos.find((c) => c.f.id === 'home-6')!.f.fadiga === 77, 'o fôlego do servidor chega na ficha (anel e passo)');
  const b = rodarJogadas(4);
  confere(JSON.stringify(b.co.corpos.map((c) => [c.x.toFixed(3), c.z.toFixed(3)])) === JSON.stringify(co.corpos.map((c) => [c.x.toFixed(3), c.z.toFixed(3)])), 'mesmas jogadas, mesmos passos = mesmo campo (o filme)');
  // Minuto curto (modo Lances): comprime — toca o fim da posse, o dono final é o mesmo.
  const curto = rodarJogadas(1.1);
  confere(curto.log[0]!.dono === 'home-3' || curto.log[0]!.dono === 'home-6', `minuto curto: a jogada é comprimida sem perder o fio (1': ${curto.log[0]!.dono})`);
  // A bola do último lançamento pode estar no ar quando o minuto acaba: ela pousa no seguinte.
  for (let i = 0; i < 20; i++) curto.co.passo();
  confere(curto.co.dono?.f.id === 'home-9', `minuto curto: a roubada e o lançamento ainda contam — a bola pousa em quem a jogada diz (${curto.co.dono?.f.id})`);
}

if (falhas) { console.error(`\n${falhas} falha(s)`); process.exit(1); }
console.log('\nPartida Viva: coreógrafo ok');
