/**
 * RÉGUA DA PARTIDA — continuidade, consequência e comando (fundador 26/11):
 * "a bola está num lado do campo e de repente já está do outro, sem lógica".
 *
 * Toca N partidas reais do motor no coreógrafo (ritmo do LEGACY, lances comprimidos como na tela),
 * TRÊS vezes cada uma — tudo ligado · sem consequência dos eventos · sem comando do manager — e mede:
 *
 *   FASE 1 · O FIO DA BOLA (o campo)
 *     A1 saltos da bola (mais de 5 m num décimo de segundo, fora do voo)        meta 0
 *     A2 jogadores reposicionados de uma vez (mais de 1,6 m num décimo)        meta 0
 *     A3 bola andando sozinha (sem voo, mais de 3,5 m/s, ninguém a 3 m)          meta ≤ 2 s
 *     A4 corte de transmissão com a bola em jogo (só vale na bola parada)        meta 0
 *   FASE 2 · POSSE ENCADEADA (o plano)
 *     B1 bola que pula entre posses: o 1º toque além do alcance da ação (p90)  meta ≤ 5 m
 *     B2 a cadeia do lance nos MESMOS pontos da posse do minuto               meta 100%
 *   FASE 3 · CONSEQUÊNCIA (o que aconteceu muda o que se vê)
 *     C1 quem sofreu o gol sobe a linha nos 3' seguintes                       meta ≥ 4 m
 *     C2 o pendurado não dá o bote: tempo indo pra cima de um rival a <4 m (com ÷ sem)  meta ≤ 0,5
 *     C3 o expulso sai de campo em até 15 s                                    meta 100%
 *     C4 alguém cobre o lugar do expulso                                       meta 100%
 *     C5 o cansado anda longe da bola (velocidade cansado ÷ descansado)        meta ≤ 0,75
 *   FASE 4 · O MANAGER INTERFERE
 *     D1 cada comando mexe no jogo pro lado que promete, sem virar atalho     meta ≥ 90%
 *        (estudo_comandos.py: as mesmas partidas com e sem o comando; INTERFERE=pct pula)
 *        sem nota: gols com comando que começou nas 10 posses (critério antigo, depende do ritmo do manager)
 *     D2 o estilo muda a linha da casa na hora (pressão sobe, fechar desce)    meta ≥ 4 m
 *     D3 o comando vale a partir do minuto seguinte (replan em m+1)            meta 1 minuto
 *   T  tempo de tela da partida no Relâmpago (estudo-diretor, manager típico)   meta ≤ 4 min
 *
 *   npm run regua:partida            (30 partidas; INTERFERE / GOL_COMANDO / TELA pulam os estudos demorados)
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { montarFichas } from '../src/partidaViva/escalacao';
import { msParaMostrar } from '../src/partidaViva/cronograma';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { fatorDoMinuto } from '../src/partidaViva/ritmo';
import { comprimirEventos } from '../src/partidaViva/compressao';
import { C, L } from '../src/partidaViva/fisica';
import { difAng, rumo, virarCorpo } from '../src/partidaViva/corpo';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan, MatchPlanEvent } from '../src/match/quickPlanTypes';

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
const arquivo = process.argv[2] ?? '/tmp/olefoot-regua.json';
const partidas = JSON.parse(readFileSync(arquivo, 'utf8')) as Entrada[];
const PASSOS_POR_MINUTO = Math.round(1.1 / DT);
const prof = (lado: 'home' | 'away', x: number) => (lado === 'home' ? x : C - x);
const media = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);

/** Comandos de teste da casa (estilo do dock): pressão do 20' ao 30', fechar do 60' ao 70'. */
const SALTOS = new Map<string, number>();
const estiloNoMinuto = (m: number) => (m >= 20 && m < 30 ? 'press' : m >= 60 && m < 70 ? 'defend' : undefined);

interface Medidas {
  saltosBola: number; saltosCorpo: number; bolaSozinha: number; cortes: number; cortesEmJogo: number;
  /** BOLA FANTASMA (fundador 27/11): passos com a bola em jogo, no chão, sem ninguém a 2,5 m · andando sem jogador · total. */
  fantasmaParada: number; fantasmaAndando: number; passosEmJogo: number; longeDeTodos: number;
  /** Chutes (voo novo) e quantos saíram sem ninguém no pé da bola (cobrança sem cobrador). */
  chutes: number; chutesSemPe: number; chutesLonge: number;
  /** Altura da linha (4 de trás) por time, amostrada a cada passo com o minuto. */
  linha: { m: number; t: number; home: number; away: number }[];
  gols: { t: number; sofreu: 'home' | 'away' }[];
  amarelos: { t: number; id: string }[];
  vermelhos: { t: number; id: string; lado: 'home' | 'away'; conferido?: boolean }[];
  /** Distância do amarelado ao rival mais perto quando o time dele defende (perto da bola). */
  distAmarelado: Map<string, { antes: number[]; depois: number[] }>;
  expulsoFora: number; expulsoConferido: number; expulsoCoberto: number; expulsoAtacante: number;
  velCansado: number[]; velDescansado: number[];
  /** CORPO E GOLEIRO (fundador 27/11): chutes com o corpo virado mais de 90° do chute · passos do goleiro de costas
   *  pra bola (bola a até 45 m do gol dele) · chutes a gol com o goleiro fora da reta bola → gol · toques do goleiro. */
  chutesDeCostas: number; chutesComCorpo: number; goleiroDeCostas: number; goleiroAmostras: number;
  chutesAGol: number; goleiroNoAngulo: number; toquesDoGoleiro: number;
  /** FALTA (27/11): cobranças · com quem defende a 9 m · tempo parado (s). */
  faltas: number; faltasNaDistancia: number; paradaDaFalta: number[];
  /** Fase A do 3D: gestos contados pelo coreógrafo (por tipo) e jeitos de toque (lateral, cobrança, mão). */
  gestos: Map<string, number>;
}

function tocar(e: Entrada, n: number, modo: { consequencias: boolean; comandos: boolean }): Medidas {
  const CLASSES = ['regista', 'maestro', 'ponta_driblador', 'velocista', 'box_to_box', 'matador', undefined];
  const perfil = (i: number) => ({ classe: CLASSES[(i + n) % CLASSES.length], passe: 70 + ((i * 7 + n) % 25), drible: 65 + ((i * 11 + n) % 30) });
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20, classe: perfil(i).classe }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20, classe: perfil(i + 3).classe }))),
  ].map((f, i) => ({ ...f, passe: perfil(i).passe, drible: perfil(i).drible }));
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  co.consequencias = modo.consequencias;
  let origemDoVoo = '';
  let dbg3 = 0;
  let origemDoDono = '';
  let origemCorte = '', origemCorteAnt = '';
  if (process.env.DEBUG_CORTE) {
    const orig = co.marcarCorte.bind(co);
    co.marcarCorte = () => { if (medindo) { origemCorte = (new Error().stack ?? '').split('\n').slice(2, 4).map((l) => l.trim().replace(/^at /, '').replace(/\(.*\/(\w+\.ts):(\d+):\d+\)/, '$1:$2').replace(/Coreografo\.|Object\./g, '')).join('<'); const k = 'CORTE ' + (new Error().stack ?? '').split('\n').slice(2, 4).map((l) => l.trim().replace(/^at /, '').replace(/\(.*\/(\w+\.ts):(\d+):\d+\)/, '$1:$2')).join(' < '); if (modo.consequencias && modo.comandos) SALTOS.set(k, (SALTOS.get(k) ?? 0) + 3); } orig(); };
  }
  if (process.env.DEBUG_DONO) {
    let donoAtual: unknown = co.dono;
    Object.defineProperty(co, 'dono', {
      get() { return donoAtual; },
      set(v) { if (v && v !== donoAtual) origemDoDono = (new Error().stack ?? '').split('\n').slice(2, 4).map((l) => l.trim().replace(/^at /, '').replace(/\(.*\/(\w+\.ts):(\d+):\d+\)/, '$1:$2')).join(' < '); donoAtual = v; },
    });
  }
  if (process.env.DEBUG_CORPO || process.env.DEBUG_PE) {
    let vooAtual: unknown = null;
    Object.defineProperty(co, 'voo', {
      get() { return vooAtual; },
      set(v) { if (v && v !== vooAtual) { const st = (new Error().stack ?? '').split('\n').slice(2, 5).map((l) => l.trim().replace(/^at /, '').replace(/\(.*\/(\w+\.ts):(\d+):\d+\)/, '$1:$2')).join(' < '); origemDoVoo = st; } vooAtual = v; },
    });
  }
  const M: Medidas = { saltosBola: 0, saltosCorpo: 0, bolaSozinha: 0, cortes: 0, cortesEmJogo: 0, fantasmaParada: 0, fantasmaAndando: 0, passosEmJogo: 0, longeDeTodos: 0, chutes: 0, chutesSemPe: 0, chutesLonge: 0, linha: [], gols: [], amarelos: [], vermelhos: [], distAmarelado: new Map(), expulsoFora: 0, expulsoConferido: 0, expulsoCoberto: 0, expulsoAtacante: 0, velCansado: [], velDescansado: [], chutesDeCostas: 0, chutesComCorpo: 0, goleiroDeCostas: 0, goleiroAmostras: 0, chutesAGol: 0, goleiroNoAngulo: 0, toquesDoGoleiro: 0, faltas: 0, faltasNaDistancia: 0, paradaDaFalta: [], gestos: new Map() };
  let seqGesto = 0;
  const jeitosVistos = new Set<string>();
  // O corpo de cada um, como o 3D vira (corpo.ts) — medido ANTES do acerto no chute (o 3D ainda corrige no golpe).
  const angs = new Map<string, number>(co.corpos.map((c) => [c.f.id, c.f.lado === 'home' ? Math.PI / 2 : -Math.PI / 2]));
  let falta: { ref: object; desde: number; x: number; z: number; lado: 'home' | 'away'; chegou: boolean } | null = null;
  const faltasVistas = new WeakSet<object>();
  let minuto = 0, placarCasa = 0, placarFora = 0, medindo = false;
  const amarelados = new Set<string>();
  const jogadas = new Map((e.plan.jogadas ?? []).map((j) => [j.m, j] as const));
  const folego = new Map((e.plan.folego ?? []).map((f) => [f[0], f[1]] as const));
  let folegoVivo: Record<string, number> | undefined;

  // O que o olho vê: a posição no FIM de cada passo contra o fim do passo anterior (o lance entregue entre
  // dois passos também conta — era aí que a encenação teletransportava a bola e os jogadores).
  let ultimo: { bola: { x: number; z: number }; pos: (readonly [number, number])[]; ids: string[]; festa: boolean } | null = null;
  let entregou = false;
  let corteVisto = co.corteEm;
  let ultimoCorteT = -99;
  let dbgF = 0;
  const entregar = (q: QuadroAoVivo) => { entregou = true; entregarQuadro(co, q, []); };
  const passo = () => {
    // O corpo: vira como no 3D — com o quadro que a tela tem ENTRE este passo e o próximo (o lance entregue já está
    // nele: o 3D vira o corpo nos ~6 quadros de tela antes do toque sair). Antes virava com o quadro de antes da
    // entrega e contava de costas quem o 3D já tinha virado; o goleiro com a bola a até 45 m do gol dele não pode estar de costas pra ela.
    {
      const q = co.quadro(1);
      for (const j of q.jogadores) {
        const a = virarCorpo(angs.get(j.f.id) ?? 0, j, q, DT);
        angs.set(j.f.id, a);
        if (medindo && j.f.slot === 'gol' && !co.festa && co.t >= co.entradaAte && !co.expulsos.has(co.corpos.find((c) => c.f.id === j.f.id)!)) {
          const gx = j.f.lado === 'home' ? 0 : C;
          const db = Math.hypot(co.bola.x - j.x, co.bola.z - j.z);
          if (Math.abs(co.bola.x - gx) < 45 && db > 1.5) {
            M.goleiroAmostras++;
            if (Math.abs(difAng(rumo(co.bola.x - j.x, co.bola.z - j.z), a)) > Math.PI / 2) M.goleiroDeCostas++;
          }
        }
      }
    }
    const miraAntes = process.env.DEBUG_CORPO ? co.quadro(1).mira : null;
    const ctx0 = { t: co.t, voo: !!co.voo, seq: co.jogadaSeq, pos: co.posicionados.size, rein: co.reinicioAte, dono: co.dono, vooObj: co.voo, bola: { ...co.bola } };
    co.passo();
    // BOLA FANTASMA: a bola em jogo (fora a festa do gol) no chão sem ninguém perto, ou andando sem jogador.
    if (medindo && !co.festa && co.t >= co.entradaAte) {
      M.passosEmJogo++;
      const perto = Math.min(...co.corpos.filter((c) => !co.expulsos.has(c)).map((c) => Math.hypot(c.x - co.bola.x, c.z - co.bola.z)));
      const andou = Math.hypot(co.bola.x - ctx0.bola.x, co.bola.z - ctx0.bola.z);
      const tag = () => `${co.dono ? (Math.hypot(co.dono.x - co.bola.x, co.dono.z - co.bola.z) > 2.5 ? 'dono longe' : 'dono perto') : 'sem dono'}${co.posicionados.size ? ' · bola parada' : ''}${co.t < co.reinicioAte ? ' · reinício' : ''}${co.envolvidos ? ' · lance' : ''}${co.dono?.f.slot === 'gol' ? ' · goleiro' : ''}${co.bola.x < 0 || co.bola.x > C || co.bola.z < 0 || co.bola.z > L ? ' · fora do campo' : ''}`;
      if (!co.voo && !ctx0.voo && andou > 0.05 && perto > 2.5) {
        M.fantasmaAndando++;
        if (process.env.DEBUG_SALTOS) SALTOS.set(`andando: ${tag()}`, (SALTOS.get(`andando: ${tag()}`) ?? 0) + DT);
      } else if (!co.voo && co.bola.h < 0.3 && perto > 2.5 && (M.longeDeTodos++, process.env.DEBUG_DONO && SALTOS.set(`LONGE ${co.dono ? 'dono ' + origemDoDono : co.vooEspera ? 'chute na fila' : co.buscador ? 'buscador' : co.t < co.reinicioAte ? 'reinício' : co.posicionados.size ? 'bola parada' : 'ninguém'}`, (SALTOS.get(`LONGE ${co.dono ? 'dono ' + origemDoDono : co.vooEspera ? 'chute na fila' : co.buscador ? 'buscador' : co.t < co.reinicioAte ? 'reinício' : co.posicionados.size ? 'bola parada' : 'ninguém'}`) ?? 0) + DT), true)
        // SEM INTENÇÃO: ninguém a 2,5 m E ninguém indo nela (a menos de 25 m, correndo na direção dela a mais de 2 m/s).
        && !co.corpos.some((c) => { const dx = co.bola.x - c.x, dz = co.bola.z - c.z, d = Math.hypot(dx, dz); return d < 25 && d > 0.01 && (c.vx * dx + c.vz * dz) / d > 2; })) {
        M.fantasmaParada++;
        if (process.env.DEBUG_SALTOS) {
          SALTOS.set(`parada: ${tag()}`, (SALTOS.get(`parada: ${tag()}`) ?? 0) + DT);
          const quem = co.dono ?? co.buscador;
          const vel = quem ? Math.hypot(quem.vx, quem.vz) : 0;
          const k = `  porque: ${co.vooEspera ? 'chute pendente' : co.buscador ? 'buscador' : co.dono ? 'dono' : 'ninguém'} · mais perto ${perto < 5 ? '2,5–5' : perto < 10 ? '5–10' : '10+'} m · quem busca ${quem ? (vel < 1 ? 'PARADO' : 'correndo') : '-'}${quem?.alvo ? ' · com alvo' : ''}`;
          SALTOS.set(k, (SALTOS.get(k) ?? 0) + DT);
        }
      }
      // DEBUG_POUSO: a bola pousou e quem recebe não estava nela — por quê?
      if (process.env.DEBUG_POUSO && ctx0.vooObj && co.voo !== ctx0.vooObj && ctx0.vooObj.para) {
        const v = ctx0.vooObj, r = v.para!, d = Math.hypot(r.x - co.bola.x, r.z - co.bola.z);
        if (d > 2.5) {
          const k = `POUSO longe ${d < 5 ? '2,5–5' : d < 10 ? '5–10' : '10+'} · ${v.fixo ? 'fixo' : 'segue'}${v.ponte ? ' · ponte' : ''}${v.chute ? ' · chute' : ''}${v.rola ? ' · rola' : ''} · ${co.envolvidos ? 'lance' : 'posse'}${co.gravando ? ' GOL' : ''} · ${Math.hypot(r.vx, r.vz) > 2 ? 'correndo' : 'parado'}${r.alvo ? ' · alvo a ' + Math.round(Math.hypot(r.alvo.x - co.bola.x, r.alvo.z - co.bola.z)) + ' m da bola' : ' · sem alvo'} · dur ${v.dur < 0.4 ? '<0,4' : v.dur < 1 ? '<1' : '1+'}`;
          SALTOS.set(k, (SALTOS.get(k) ?? 0) + 1);
        }
      }
      // Chute novo: quem está no pé da bola (de onde ela saiu)?
      if (co.voo && co.voo !== ctx0.vooObj && co.corteEm === corteVisto) {
        const v = co.voo;
        // Quem chutou: o dono (se estava na bola), senão o mais perto dela.
        const dDono = ctx0.dono ? Math.hypot(ctx0.dono.x - v.x0, ctx0.dono.z - v.z0) : Infinity;
        // (quem bateu de fato — o mesmo que o 3D anima: coreografo.toque)
        const dDe = v.de ? Math.hypot(v.de.x - v.x0, v.de.z - v.z0) : Infinity;
        const chutador = dDe <= 2.5 ? { c: v.de!, d: dDe } : dDono <= 2.5 ? { c: ctx0.dono!, d: dDono } : co.corpos.filter((c) => !co.expulsos.has(c)).map((c) => ({ c, d: Math.hypot(c.x - v.x0, c.z - v.z0) })).sort((a, b) => a.d - b.d)[0];
        if (chutador && chutador.d <= 2.5 && Math.hypot(v.x1 - v.x0, v.z1 - v.z0) > 3 && !v.rola) {
          M.chutesComCorpo++;
          const a = angs.get(chutador.c.f.id) ?? 0;
          if (Math.abs(difAng(rumo(v.x1 - v.x0, v.z1 - v.z0), a)) > Math.PI / 2) {
            M.chutesDeCostas++;
            if (process.env.DEBUG_CORPO === '4' && miraAntes && miraAntes.id !== chutador.c.f.id && dbg3++ < 14) {
              const ch = chutador.c;
              console.log('DBG4', co.t.toFixed(1), ch.f.id, 'corpo', ch.x.toFixed(1), ch.z.toFixed(1), 'bola0', v.x0.toFixed(1), v.z0.toFixed(1), 'mira', miraAntes.x.toFixed(1), miraAntes.z.toFixed(1), 'voo→', v.x1.toFixed(1), v.z1.toFixed(1), 'ang', (a * 57.3).toFixed(0), 'chute', (rumo(v.x1 - v.x0, v.z1 - v.z0) * 57.3).toFixed(0), 'praMira', (rumo(miraAntes.x - ch.x, miraAntes.z - ch.z) * 57.3).toFixed(0), v.ponte ? 'ponte' : '', v.para ? 'para ' + v.para.f.id : '', v.fixo ? 'fixo' : '', 'MIRA DE', miraAntes.id, 'de', v.de?.f.id, 'dono0', ctx0.dono?.f.id);
            }
            if (process.env.DEBUG_CORPO) {
              const ch = chutador.c;
              const k = `costas: ${co.envolvidos ? 'lance' : 'posse'}${v.ponte ? ' · ponte' : ''}${ctx0.vooObj ? ' · de primeira' : ''}${ctx0.dono === ch ? ' · era o dono' : ctx0.dono ? ' · dono era outro' : ' · sem dono'}${ch.f.slot === 'gol' ? ' · goleiro' : ''}${v.para ? '' : ' · pro ponto'}${miraAntes?.id === ch.f.id ? ' · tinha mira' : miraAntes ? ' · mira de outro' : ' · sem mira'} ⟵ ${origemDoVoo}`;
              SALTOS.set(k, (SALTOS.get(k) ?? 0) + 1);
              if (process.env.DEBUG_CORPO === '3' && k.includes('sem dono · sem mira') && dbg3++ < 6) console.log('DBG3', co.t.toFixed(1), 'pa', JSON.stringify(co.passesAgendados.map((p) => [+(p.em - co.t).toFixed(2), p.de.f.id])), 'mi', JSON.stringify(co.mirasAgendadas.map((p) => [+(p.em - co.t).toFixed(2), p.de?.f.id ?? '-'])), 'chut', ch.f.id, 'voo.de', v.de?.f.id, 'quem perto', co.corpos.filter((c) => Math.hypot(c.x - v.x0, c.z - v.z0) < 2.5).map((c) => c.f.id).join(','));
              if (process.env.DEBUG_CORPO === '2' && k.includes('posse · era o dono · sem mira') && k.includes(':240')) console.log('DBG', co.t.toFixed(1), JSON.stringify(co.mirasAgendadas.filter((m) => m.de === ch).map((m) => +(m.em - co.t).toFixed(2))), 'todas', co.mirasAgendadas.length, 'dono', co.dono?.f.id, 'chut', ch.f.id);
            }
          }
          if (chutador.c.f.slot === 'gol') M.toquesDoGoleiro++;
        }
        // Chute a gol (a bola vai pra linha de fundo, entre as traves ± 6 m): o goleiro está na reta bola → gol?
        const gx = v.x1 > C / 2 ? C : 0;
        if (Math.abs(v.x1 - gx) < 2 && Math.abs(v.z1 - L / 2) < 9 && Math.abs(v.x0 - gx) < 35) {
          const g = co.achar(gx === C ? 'away' : 'home', 'gol');
          if (g) {
            M.chutesAGol++;
            // distância do goleiro à reta entre a bola e o meio do gol
            const ax = gx - v.x0, az = L / 2 - v.z0, k = Math.max(0, Math.min(1, ((g.x - v.x0) * ax + (g.z - v.z0) * az) / (ax * ax + az * az)));
            if (Math.hypot(g.x - (v.x0 + ax * k), g.z - (v.z0 + az * k)) <= 2.2) M.goleiroNoAngulo++;
          }
        }
        M.chutes++;
        const pe = Math.min(...co.corpos.map((c) => Math.hypot(c.x - co.voo!.x0, c.z - co.voo!.z0)));
        if (pe > 5) M.chutesLonge++;
        if (pe > 2) {
          M.chutesSemPe++;
          if (process.env.DEBUG_PE) {
            const de = co.voo.de;
            const dDe = de ? Math.hypot(de.x - co.voo.x0, de.z - co.voo.z0) : -1;
            const faixa = (d: number) => d < 0 ? 'sem' : d < 2 ? '<2' : d < 5 ? '2–5' : d < 10 ? '5–10' : '10+';
            const k = `PE ${co.gravando ? 'GOL ' : ''}${co.envolvidos ? 'lance' : 'posse'} · quem chuta ${de ? (de === co.pousouPara ? 'é quem recebeu' : 'outro') : 'ninguém marcado'} a ${faixa(dDe)} m · ${de ? (Math.hypot(de.vx, de.vz) > 2 ? 'correndo' : 'parado') : ''} · pousou há ${co.pousouEm < 0 ? '?' : (co.t - co.pousouEm) < 0.3 ? '<0,3 s' : (co.t - co.pousouEm) < 1 ? '0,3–1 s' : '>1 s'} · ${co.voo.ponte ? 'ponte' : co.voo.para ? 'passe' : 'pro ponto'} ⟵ ${origemDoVoo}`;
            SALTOS.set(k, (SALTOS.get(k) ?? 0) + 1);
          }
          if (process.env.DEBUG_SALTOS) {
            const dd = ctx0.dono ? Math.hypot(ctx0.dono.x - co.voo.x0, ctx0.dono.z - co.voo.z0) : -1;
            const k2 = `  detalhe: pé a ${pe < 5 ? '2–5' : pe < 10 ? '5–10' : '10+'} m · dono antes ${ctx0.dono ? (dd < 2.5 ? 'perto' : 'longe') : 'nenhum'} · voo antes ${ctx0.vooObj ? 'sim' : 'não'}`;
            SALTOS.set(k2, (SALTOS.get(k2) ?? 0) + 1);
          }
          if (process.env.DEBUG_SALTOS) { const k = `chute sem pé:${co.voo.para ? 'pro jogador' : 'pro ponto'}${co.voo.fixo ? ' fixo' : ''}${co.posicionados.size ? ' · bola parada' : ''}${co.t < co.reinicioAte ? ' · reinício' : ''}${co.envolvidos ? ' · lance' : ''}`; SALTOS.set(k, (SALTOS.get(k) ?? 0) + 1); }
        }
      }
    }
    if (medindo) {
      for (const g of co.gestos) if (g.seq > seqGesto) { seqGesto = g.seq; M.gestos.set(g.g, (M.gestos.get(g.g) ?? 0) + 1); }
      for (const [c, j] of co.jeitos) { const k = `${c.f.id}|${j.g}|${j.ate}`; if (!jeitosVistos.has(k) && j.ate > co.t + 0.6) { jeitosVistos.add(k); M.gestos.set(`jeito ${j.g}`, (M.gestos.get(`jeito ${j.g}`) ?? 0) + 1); } }
    }
    // A FALTA: armada (co.cobranca) → quando a bola sai do lugar (ou a cobrança é liberada), quem defende está a 9 m?
    if (medindo) {
      const cb = co.cobranca;
      if (cb && cb.tipo === 'falta' && !faltasVistas.has(cb) && (!falta || falta.ref !== cb)) { faltasVistas.add(cb); falta = { ref: cb, desde: co.t, x: cb.x, z: cb.z, lado: cb.lado, chegou: false }; }
      if (falta && process.env.DEBUG_FALTA && co.t - falta.desde > 1.5 && dbgF < 10) {
        const f = falta;
        const c = co.corpos.filter((k) => k.f.lado !== f.lado && !co.expulsos.has(k)).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0]!;
        if (Math.hypot(c.x - f.x, c.z - f.z) < 3) { dbgF++; const al = (co as unknown as { alvoDaForma: (c: unknown) => { x: number; z: number } }).alvoDaForma(c); console.log('DBGF', (co.t - f.desde).toFixed(1), c.f.id, c.f.slot, 'pos', c.x.toFixed(1), c.z.toFixed(1), 'falta', f.x.toFixed(1), f.z.toFixed(1), 'bola', co.bola.x.toFixed(1), co.bola.z.toFixed(1), 'alvoForma', al.x.toFixed(1), al.z.toFixed(1), 'vmax', c.vmax.toFixed(1), 'alvo', c.alvo ? 'sim' : 'não', 'dono', co.dono?.f.id, 'buscador', co.buscador?.f.id, 'cobr', co.cobranca ? co.cobranca.tipo + ' ' + co.cobranca.lado : '-', 'falta.lado', f.lado, 'env', !!co.envolvidos); }
      }
      if (falta) {
        // (a bola primeiro chega no lugar da falta — rolando; "saiu" é depois disso)
        if (Math.hypot(co.bola.x - falta.x, co.bola.z - falta.z) < 1) falta.chegou = true;
        const saiu = falta.chegou && Math.hypot(co.bola.x - falta.x, co.bola.z - falta.z) > 0.4;
        if (saiu || co.cobranca !== falta.ref) {
          M.faltas++;
          M.paradaDaFalta.push(co.t - falta.desde);
          const f = falta;
          const perto = co.corpos.filter((c) => c.f.lado !== f.lado && c.f.slot !== 'gol' && !co.expulsos.has(c)).map((c) => Math.hypot(c.x - f.x, c.z - f.z));
          if (Math.min(...perto) >= 8) M.faltasNaDistancia++;
          else if (process.env.DEBUG_FALTA) {
            const c = co.corpos.filter((k) => k.f.lado !== f.lado && !co.expulsos.has(k)).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0]!;
            const k = `falta perto: ${co.envolvidos ? 'lance' : 'posse'} · ${c.alvo ? `com alvo a ${Math.hypot(c.alvo.x - f.x, c.alvo.z - f.z).toFixed(0)} m da bola, falta ${Math.hypot(c.alvo.x - c.x, c.alvo.z - c.z).toFixed(0)} m` : 'sem alvo'} · ${c.f.slot}${co.amarelados.has(c) ? ' AMARELADO' : ''}${co.dono === c ? ' DONO' : ''}${co.posicionados.has(c) ? ' POSTO' : ''}${co.jogadaAlvos.has(c) ? ' JA' : ''} a ${Math.hypot(c.x - f.x, c.z - f.z).toFixed(1)} m (vel ${Math.hypot(c.vx, c.vz).toFixed(1)}) · bola a ${Math.hypot(co.bola.x - f.x, co.bola.z - f.z).toFixed(1)} m do lugar · parado ${(co.t - f.desde).toFixed(1)} s · ${saiu ? 'bola saiu' : 'liberada'}`;
            SALTOS.set(k, (SALTOS.get(k) ?? 0) + 1);
          }
          falta = null;
        }
      }
    }
    const agora = { bola: { x: co.bola.x, z: co.bola.z }, pos: co.corpos.map((c) => [c.x, c.z] as const), ids: co.corpos.map((c) => c.f.id), festa: !!co.festa };
    const antes = ultimo;
    ultimo = agora;
    const veioQuadro = entregou;
    entregou = false;
    if (!medindo || !antes) return;
    // Recomeço depois do gol (bola no centro, depois da festa) é corte de TV de verdade: não conta.
    const recomecou = antes.festa && !agora.festa;
    const db = Math.hypot(agora.bola.x - antes.bola.x, agora.bola.z - antes.bola.z);
    // Corte de transmissão declarado (só na bola parada, bola fora de jogo; o palco escurece a tela): conta à parte.
    // O corte pode vir no quadro entregue ENTRE dois passos (reinício montado ao chegar a posse): conta desde o passo anterior.
    const cortou = co.corteEm !== corteVisto;
    corteVisto = co.corteEm;
    // Bola fora de jogo: bola parada armada OU reinício em curso (lateral, tiro de meta, falta, saída do 2º tempo).
    // (o coreógrafo anota na hora do corte se a bola estava em jogo — o reinício pode ter acabado no mesmo passo)
    const foraDeJogo = cortou ? !co.corteEmJogo : co.posicionados.size > 0 || co.t < co.reinicioAte;
    if (cortou && foraDeJogo) { M.cortes++; if (process.env.DEBUG_CORTE) { const dt = co.t - ultimoCorteT; if (dt < 4) { const k = `PAR ${origemCorteAnt} ⇒ ${origemCorte}`; SALTOS.set(k, (SALTOS.get(k) ?? 0) + 1); } origemCorteAnt = origemCorte; } ultimoCorteT = co.t; }
    else if (cortou) {
      M.cortesEmJogo++;
      if (process.env.DEBUG_SALTOS) { const k = `corte em jogo: ${veioQuadro ? 'quadro novo' : 'passo'}${co.envolvidos ? ' · lance' : ''}${co.festa ? ' · festa' : ''}${co.voo ? ' · voo' : ''} · rein ${(co.reinicioAte - co.t).toFixed(1)} · jogada ${jogadas.get(minuto)?.inicio ?? '-'} · lance ${(e.plan.events.find((x) => x.minute === minuto && x.cadeia)?.kind ?? '-').replace(/_(home|away)/, '')}`; SALTOS.set(k, (SALTOS.get(k) ?? 0) + 1); }
    }
    let saltos = 0;
    agora.pos.forEach((p, i) => {
      if (agora.ids[i] !== antes.ids[i] || recomecou || cortou) return; // quem acabou de entrar vem da lateral
      if (Math.hypot(p[0] - antes.pos[i]![0], p[1] - antes.pos[i]![1]) > 1.6) saltos++;
    });
    if (db > 5 && !recomecou && !(cortou && foraDeJogo)) M.saltosBola++;
    M.saltosCorpo += saltos;
    if (process.env.DEBUG_SALTOS) {
      const causa = veioQuadro ? 'quadro novo' : co.jogadaSeq !== ctx0.seq ? 'lance' : co.posicionados.size > ctx0.pos ? 'bola parada' : co.reinicioAte !== ctx0.rein ? 'reinício' : ctx0.voo && !co.voo ? 'fim do voo' : co.voo && ctx0.voo ? 'voo rápido' : co.dono !== ctx0.dono ? 'troca de dono' : 'outro';
      if (db > 5 && !recomecou) SALTOS.set(`bola:${causa}`, (SALTOS.get(`bola:${causa}`) ?? 0) + 1);
      if (saltos) SALTOS.set(`corpo:${causa}`, (SALTOS.get(`corpo:${causa}`) ?? 0) + saltos);
    }
    if (!co.voo && !ctx0.voo && db > 0.35 && !recomecou) {
      const perto = Math.min(...co.corpos.map((c) => Math.hypot(c.x - co.bola.x, c.z - co.bola.z)));
      if (perto > 3) {
        M.bolaSozinha += DT;
        if (process.env.DEBUG_SALTOS) {
          const k = `sozinha:${co.dono ? 'rolando pro dono' : 'sem dono'}${co.envolvidos ? ' · lance' : ''}${co.posicionados.size ? ' · bola parada' : ''}${co.t < co.reinicioAte ? ' · reinício' : ''}${co.dono?.f.slot === 'gol' ? ' · goleiro' : ''}`;
          SALTOS.set(k, (SALTOS.get(k) ?? 0) + DT);
        }
      }
    }
    // Expulso: 15 s de jogo depois do cartão, ele já saiu de campo?
    for (const v of M.vermelhos) {
      if (v.conferido || co.t < v.t + 15) continue;
      v.conferido = true;
      const c = co.corpos.find((k) => k.f.id === v.id);
      M.expulsoConferido++;
      if (c && co.expulsos.has(c) && (c.z < -0.5 || c.z > L + 0.5 || c.x < -0.5 || c.x > C + 0.5)) M.expulsoFora++;
      else if (process.env.DEBUG_SALTOS && co.consequencias && c) console.log(`expulso em campo: ${c.f.id} expulso=${co.expulsos.has(c)} em ${c.x.toFixed(1)},${c.z.toFixed(1)}`);
    }
    // Linha: a média dos 4 de linha mais recuados (do próprio gol).
    const linha = (lado: 'home' | 'away') => {
      const v = co.corpos.filter((c) => c.f.lado === lado && c.f.slot !== 'gol' && !co.expulsos.has(c)).map((c) => prof(lado, c.x)).sort((a, b) => a - b).slice(0, 4);
      return media(v);
    };
    M.linha.push({ m: minuto, t: co.t, home: linha('home'), away: linha('away') });
    // Amarelado: distância ao rival mais perto quando o time dele defende e a bola está a menos de 30 m.
    if (!co.festa && co.posicionados.size === 0) {
      for (const c of co.corpos) {
        // Só o jogo livre dele: quando a jogada do plano o põe numa ação (falta, desarme), ele cumpre.
        if (co.expulsos.has(c) || c.f.lado === co.posse || c.alvo) continue;
        const d = M.distAmarelado.get(c.f.id);
        if (!d || Math.hypot(c.x - co.bola.x, c.z - co.bola.z) > 30) continue;
        // O BOTE: a menos de 4 m de um rival e indo pra cima dele (mais de 2 m/s na direção dele).
        let bote = 0;
        for (const o of co.corpos) {
          if (o.f.lado === c.f.lado || co.expulsos.has(o)) continue;
          const dx = o.x - c.x, dz = o.z - c.z, dd = Math.hypot(dx, dz);
          if (dd < 4 && dd > 0.01 && (c.vx * dx + c.vz * dz) / dd > 2) { bote = 1; break; }
        }
        (amarelados.has(c.f.id) ? d.depois : d.antes).push(bote);
      }
    }
    // Cansaço longe da bola (a mais de 30 m dela, fora de lance): quem está no vermelho anda.
    if (folegoVivo && !co.envolvidos && !co.festa && co.posicionados.size === 0) {
      for (const c of co.corpos) {
        if (c.f.slot === 'gol' || co.expulsos.has(c) || Math.hypot(c.x - co.bola.x, c.z - co.bola.z) < 30) continue;
        const v = Math.hypot(c.vx, c.vz);
        if (c.f.fadiga >= 70) M.velCansado.push(v); else if (c.f.fadiga <= 40) M.velDescansado.push(v);
      }
    }
  };
  let acumulado = 0;
  const esperar = (passosDeRelogio: number) => {
    for (let i = 0; i < passosDeRelogio; i++) {
      acumulado += DT * co.escalaDoTempo();
      while (acumulado >= DT) { passo(); acumulado -= DT; }
    }
  };
  const quadro = (extra: Partial<QuadroAoVivo>): QuadroAoVivo => {
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === minuto);
    return {
      minuto, fase: 'playing', placarCasa, placarFora, momento: e.plan.momentum_curve[Math.max(0, minuto - 1)] ?? 50,
      lance: null, gol: null, narracao: [],
      posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null,
      jogada: jogadas.get(minuto) ?? null,
      folego: folegoVivo,
      estilo: modo.comandos ? estiloNoMinuto(minuto) : undefined,
      ...extra,
    };
  };
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  medindo = true;
  for (const c of co.corpos) M.distAmarelado.set(c.f.id, { antes: [], depois: [] });
  for (minuto = 1; minuto <= 90; minuto++) {
    // Fôlego da partida: o do motor, empurrado pra cima no 2º tempo (o fim de jogo cansa de verdade).
    const fol = folego.get(minuto) ?? (minuto % 5 === 0 ? undefined : undefined);
    if (fol) folegoVivo = Object.fromEntries(Object.entries(fol).map(([id, v], k) => [id, Math.min(100, v + (minuto > 60 ? (k % 3) * 25 : 0))]));
    entregar(quadro({}));
    for (const ev of comprimirEventos(e.plan.events.filter((x) => x.minute === minuto))) {
      const base = ev.kind.replace(/_(home|away)$/, '');
      if (base === 'goal' && ev.cadeia) {
        entregar(quadro({ gol: { chave: `g-${minuto}-${ev.actor_id}`, nome: 'x', lado: ev.actor_side, actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg } }));
        for (let i = 0; i < 160; i++) passo();
        if (ev.actor_side === 'home') placarCasa++; else placarFora++;
        M.gols.push({ t: co.t, sofreu: ev.actor_side === 'home' ? 'away' : 'home' });
        entregar(quadro({}));
      } else if (base === 'penalty' && ev.cadeia) {
        entregar(quadro({ lance: ev }));
        for (let i = 0; i < 70; i++) passo();
        const cobranca = { inicio: { x: 94, z: 34 }, finalizacao: 'cobranca' as const, acoes: [{ t: 'cobranca' as const, de: ev.actor_id, para: null, x: ev.actor_side === 'home' ? 104.5 : 0.5, z: 34 }] };
        entregar(quadro({ lance: { ...ev, kind: ev.actor_side === 'home' ? 'save_home' : 'save_away', cadeia: cobranca } as MatchPlanEvent }));
        for (let i = 0; i < 60; i++) passo();
      } else if (ev.cadeia || base === 'red') {
        entregar(quadro({ lance: ev }));
        if (base === 'yellow' && ev.actor_id) { amarelados.add(ev.actor_id); M.amarelos.push({ t: co.t, id: ev.actor_id }); }
        if (base === 'red' && ev.actor_id) M.vermelhos.push({ t: co.t, id: ev.actor_id, lado: ev.actor_side });
        esperar(Math.max(10, Math.round(msParaMostrar(ev.cadeia) / 1000 / DT)));
      }
    }
    entregar(quadro({}));
    esperar(Math.round(PASSOS_POR_MINUTO * fatorDoMinuto(jogadas.get(minuto))));
  }
  // Expulsos: fora do campo em 15 s? Alguém cobre o lugar?
  for (const v of M.vermelhos) {
    const c = co.corpos.find((k) => k.f.id === v.id);
    if (!c) continue;
    const lugar = co.lugarDoExpulso.get(c);
    if (process.env.DEBUG_SALTOS && !(lugar && co.corpos.some((o) => o !== c && o.f.lado === c.f.lado && !co.expulsos.has(o) && Math.hypot(o.ancora.x - lugar.x, o.ancora.z - lugar.z) < 4))) if (co.consequencias) console.log(`sem cobertura: ${c.f.id} ${c.f.slot} expulso=${co.expulsos.has(c)} lugar=${lugar ? `${lugar.x.toFixed(0)},${lugar.z.toFixed(0)}` : '-'} âncora=${c.ancora.x.toFixed(0)} · time: ${co.corpos.filter((o) => o.f.lado === c.f.lado && o !== c).map((o) => `${o.f.slot}${co.expulsos.has(o) ? '(x)' : ''}@${o.ancora.x.toFixed(0)},${o.ancora.z.toFixed(0)}`).join(' ')}`);
    // Atacante expulso não é coberto de propósito (o time fica com um a menos lá na frente): fora da conta.
    if (!lugar && co.expulsos.has(c) && (c.f.lado === 'home' ? c.ancora.x / C : 1 - c.ancora.x / C) >= 0.62) { M.expulsoAtacante++; continue; }
    if (lugar && co.corpos.some((o) => o !== c && o.f.lado === c.f.lado && !co.expulsos.has(o) && Math.hypot(o.ancora.x - lugar.x, o.ancora.z - lugar.z) < 4)) M.expulsoCoberto++;
  }
  return M;
}

/** Altura média da linha de `lado` entre t0 e t1 (s de jogo). */
const linhaEntre = (M: Medidas, lado: 'home' | 'away', t0: number, t1: number) => media(M.linha.filter((l) => l.t >= t0 && l.t < t1).map((l) => l[lado]));
const linhaNosMinutos = (M: Medidas, lado: 'home' | 'away', m0: number, m1: number) => media(M.linha.filter((l) => l.m >= m0 && l.m < m1).map((l) => l[lado]));

const A1: number[] = [], A2: number[] = [], A3: number[] = [], A4: number[] = [], A4b: number[] = [];
const G1: number[] = [], G2: number[] = [], G3: number[] = [], G0: number[] = [], G3l: number[] = [];
const GESTOS = new Map<string, number>();
const H1: number[] = [], H2: number[] = [], H3: number[] = [], H4: number[] = [], F1: number[] = [], F2: number[] = [];
const C1: number[] = [], C2: number[] = [], C2a: number[] = [], C2b: number[] = [], C5c: number[] = [], C5d: number[] = [], D2p: number[] = [], D2d: number[] = [];
let vermelhos = 0, foraOk = 0, cobertoOk = 0, atacantes = 0, conferidos = 0;
for (const [n, e] of partidas.entries()) {
  const tudo = tocar(e, n, { consequencias: true, comandos: true });
  const semConseq = tocar(e, n, { consequencias: false, comandos: true });
  const semComando = tocar(e, n, { consequencias: true, comandos: false });
  G3l.push(100 * tudo.chutesLonge / Math.max(1, tudo.chutes));
  G0.push(100 * tudo.longeDeTodos / Math.max(1, tudo.passosEmJogo));
  G1.push(100 * tudo.fantasmaParada / Math.max(1, tudo.passosEmJogo)); G2.push(100 * tudo.fantasmaAndando / Math.max(1, tudo.passosEmJogo)); G3.push(100 * tudo.chutesSemPe / Math.max(1, tudo.chutes));
  H1.push(100 * tudo.chutesDeCostas / Math.max(1, tudo.chutesComCorpo)); H2.push(100 * tudo.goleiroDeCostas / Math.max(1, tudo.goleiroAmostras));
  H3.push(100 * tudo.goleiroNoAngulo / Math.max(1, tudo.chutesAGol)); H4.push(tudo.toquesDoGoleiro);
  if (tudo.faltas) F1.push(100 * tudo.faltasNaDistancia / tudo.faltas);
  F2.push(...tudo.paradaDaFalta);
  for (const [k, v] of tudo.gestos) GESTOS.set(k, (GESTOS.get(k) ?? 0) + v);
  A1.push(tudo.saltosBola); A2.push(tudo.saltosCorpo); A3.push(tudo.bolaSozinha); A4.push(tudo.cortesEmJogo); A4b.push(tudo.cortes);
  // C1: a linha de quem sofreu, do recomeço até 3' de jogo (≈ 3 × 1,1 s × fator… usamos 25 s de jogo), ligado × desligado.
  tudo.gols.forEach((g, k) => {
    const s = semConseq.gols[k];
    if (!s) return;
    C1.push(linhaEntre(tudo, g.sofreu, g.t, g.t + 25) - linhaEntre(semConseq, s.sofreu, s.t, s.t + 25));
  });
  // C2: amarelado — distância ao rival depois do cartão, ligado × desligado.
  for (const a of tudo.amarelos) {
    const d1 = tudo.distAmarelado.get(a.id)?.depois ?? [], d0 = semConseq.distAmarelado.get(a.id)?.depois ?? [];
    if (d1.length > 20 && d0.length > 20) { C2a.push(...d1); C2b.push(...d0); }
  }
  vermelhos += tudo.vermelhos.length; foraOk += tudo.expulsoFora; conferidos += tudo.expulsoConferido; cobertoOk += tudo.expulsoCoberto; atacantes += tudo.expulsoAtacante;
  C5c.push(...tudo.velCansado); C5d.push(...tudo.velDescansado);
  // D2: a linha da casa com o estilo × sem comando, nas janelas do teste.
  D2p.push(linhaNosMinutos(tudo, 'home', 20, 30) - linhaNosMinutos(semComando, 'home', 20, 30));
  D2d.push(linhaNosMinutos(tudo, 'home', 60, 70) - linhaNosMinutos(semComando, 'home', 60, 70));
}

if (process.env.DEBUG_POUSO || process.env.DEBUG_SALTOS || process.env.DEBUG_CORPO || process.env.DEBUG_FALTA || process.env.DEBUG_PE || process.env.DEBUG_DONO || process.env.DEBUG_CORTE) console.log([...SALTOS].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / partidas.length / 3).toFixed(1)}`).join('\n'));

// ── Fase 2: o plano ────────────────────────────────────────────────────────
const buracos: number[] = [];
/** Quanto a 1ª ação de uma posse alcança a partir de onde a bola está (m). */
const ALCANCE: Record<string, number> = { desarme: 4, conducao: 15, drible: 15, passe: 32, lancamento: 60, cruzamento: 60, chute: 40, cabeceio: 15, cobranca: 15, cobranca_falta: 40, falta: 5, desvio: 30 };
let naMesmaPosse = 0, acoesDeCadeia = 0;
for (const e of partidas) {
  const js = e.plan.jogadas ?? [];
  for (let i = 1; i < js.length; i++) {
    const a = js[i - 1]!, b = js[i]!;
    if (!a.acoes.length || !b.acoes.length || ['saida', 'tiro_meta', 'escanteio'].includes(b.inicio)) continue;
    // O 1º toque da posse sai de onde a bola ficou: o que passa do alcance da ação é buraco (bola que pulou).
    const u = a.acoes[a.acoes.length - 1]!, p = b.acoes[0]!;
    buracos.push(Math.max(0, Math.hypot(u.x - p.x, u.z - p.z) - (ALCANCE[p.t] ?? 20)));
  }
  const porMinuto = new Map(js.map((j) => [j.m, j] as const));
  for (const ev of e.plan.events) {
    const cad = ev.cadeia;
    if (!cad?.acoes.length) continue;
    const pool = [...(porMinuto.get(ev.minute - 1)?.acoes ?? []), ...(porMinuto.get(ev.minute)?.acoes ?? [])];
    // A cadeia é o FIM da posse: casa de trás pra frente.
    let k = pool.length - 1;
    for (const ac of [...cad.acoes].reverse()) {
      // Ações que não são da posse (o desvio que deu o escanteio, a falta do cartão) não têm par.
      let j = -1;
      for (let i = k; i >= 0; i--) { const x = pool[i]!; if (x.t === ac.t && x.de === ac.de && (x.para ?? null) === (ac.para ?? null)) { j = i; break; } }
      if (j < 0) continue;
      acoesDeCadeia++;
      k = j - 1;
      if (Math.hypot(pool[j]!.x - ac.x, pool[j]!.z - ac.z) < 1) naMesmaPosse++;
    }
  }
}
buracos.sort((a, b) => a - b);
const B1 = buracos[Math.floor(buracos.length * 0.9)] ?? 0;
const B2 = 100 * naMesmaPosse / Math.max(1, acoesDeCadeia);

// ── Fase 4 e tempo de tela: os estudos do motor e do relógio ───────────────
// D1 — O COMANDO INTERFERE (estudo_comandos.py, mesmas partidas com e sem): cada comando mexe no jogo pro lado
// que promete, e nenhum vira atalho. INTERFERE=pct pula o estudo (ele leva minutos).
const estudoComandos = process.env.INTERFERE ? null : (() => {
  try { return { saida: execSync('python3 server/smartfield/estudo_comandos.py --n 300', { encoding: 'utf8' }), ok: true }; }
  catch (e) { return { saida: String((e as { stdout?: string }).stdout ?? ''), ok: false }; }
})();
const D1 = Number(process.env.INTERFERE ?? (/comandos que interferem: \d+\/\d+ = (\d+)%/.exec(estudoComandos?.saida ?? '')?.[1] ?? 'NaN'));
const atalho = estudoComandos ? !estudoComandos.ok : false;
// Critério antigo (sem nota): gols com um comando que COMEÇOU nas 10 posses anteriores — depende de quantas
// vezes o manager comanda (ritmo real: 3,4 por partida), não do motor. GOL_COMANDO=pct pula o estudo.
const D1b = Number(process.env.GOL_COMANDO ?? (() => {
  const s = execSync('python3 server/smartfield/estudo_gol_com_comando.py --n 300', { encoding: 'utf8' });
  return /nas 10 posses anteriores: \d+ = ([\d.]+)%/.exec(s)?.[1] ?? 'NaN';
})());
const inicioDoReplan = /Math\.max\(m \+ (\d+), ultimoInicioRef/.exec(readFileSync('src/match/QuickPlanPlayer.tsx', 'utf8'))?.[1];
const D3 = Number(inicioDoReplan ?? 3);
// Etapa 5: o tempo de tela é o do DIRETOR (estudo-diretor.ts, as mesmas partidas): o modo Relâmpago contra os 4 min do
// fundador (o "modo Lances" de antes). O Estendido (~5 min) sai junto, só pra ver.
let telaEstendido = '';
const T = Number(process.env.TELA ?? (() => {
  let s = '';
  try { s = execSync(`npx tsx scripts/estudo-diretor.ts ${process.argv[2] ?? '/tmp/olefoot-regua.json'}`, { encoding: 'utf8' }); }
  catch (e) { s = String((e as { stdout?: string }).stdout ?? ''); }
  const seg = (modo: string) => { const m = new RegExp(`${modo}\\s+tela: mediana (\\d+)min(\\d+)s`).exec(s); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
  telaEstendido = String(seg('ESTENDIDO'));
  return String(seg('RELAMPAGO'));
})());

// ── Nota ───────────────────────────────────────────────────────────────────
const N = partidas.length;
const nota = (v: number, ruim: number, meta: number) => {
  if (!Number.isFinite(v)) return 0;
  const k = (v - ruim) / (meta - ruim);
  return Math.max(0, Math.min(10, 10 * k));
};
const cansado = media(C5c) / Math.max(0.01, media(C5d));
const linhas: [string, string, number][] = [
  ['A1 saltos da bola por partida', media(A1).toFixed(1), nota(media(A1), 227, 0)],
  ['A2 jogadores reposicionados de uma vez por partida', media(A2).toFixed(1), nota(media(A2), 261, 0)],
  ['A3 bola andando sozinha (s por partida)', media(A3).toFixed(1), nota(media(A3), 30, 2)],
  [`A4 cortes de transmissão com a bola EM JOGO (na bola parada: ${media(A4b).toFixed(1)} por partida)`, media(A4).toFixed(1), nota(media(A4), 5, 0)],
  ['G1 bola SEM INTENÇÃO: ninguém a 2,5 m e ninguém indo nela (% do tempo)', media(G1).toFixed(1), nota(media(G1), 10, 0.5)],
  ['G2 bola andando sem jogador (% do tempo em jogo)', media(G2).toFixed(1), nota(media(G2), 5, 0.1)],
  ['G3 bola chutada sem ninguém no pé dela (% dos chutes)', media(G3).toFixed(1), nota(media(G3), 20, 0.5)],
  ['H1 chute com o corpo virado mais de 90° do chute (% dos chutes)', media(H1).toFixed(1), nota(media(H1), 30, 1)],
  ['H2 goleiro de costas pra bola (% do tempo, bola no campo dele)', media(H2).toFixed(1), nota(media(H2), 20, 0.5)],
  ['H3 chute a gol com o goleiro na reta bola → gol (%)', media(H3).toFixed(0), nota(media(H3), 40, 90)],
  ['H4 goleiro na construção (toques dele por partida)', media(H4).toFixed(1), nota(media(H4), 0, 6)],
  [`F1 falta cobrada com quem defende a 9 m da bola (8 m de tolerância; % de ${F2.length})`, media(F1).toFixed(0), nota(media(F1), 30, 95)],
  ['B1 bola que pula entre posses, p90 (m além do alcance)', B1.toFixed(1), nota(B1, 13.6, 5)],
  ['B2 cadeia do lance = posse do minuto (%)', B2.toFixed(1), nota(B2, 0, 100)],
  [`C1 quem sofreu o gol sobe a linha (m, ${C1.length} gols)`, media(C1).toFixed(1), nota(media(C1), 0, 4)],
  [`C2 pendurado dá o bote (tempo, com ÷ sem a consequência; ${(100 * media(C2a)).toFixed(1)}% × ${(100 * media(C2b)).toFixed(1)}%)`, (media(C2a) / Math.max(1e-6, media(C2b))).toFixed(2), nota(media(C2a) / Math.max(1e-6, media(C2b)), 1, 0.5)],
  [`C3 expulso sai de campo em 15 s (% de ${conferidos}; ${vermelhos - conferidos} no fim do jogo, sem 15 s)`, conferidos ? (100 * foraOk / conferidos).toFixed(0) : '—', conferidos ? nota(100 * foraOk / conferidos, 0, 100) : 10],
  [`C4 alguém cobre o lugar do expulso (% de ${vermelhos - atacantes}; ${atacantes} atacante(s) sem cobertura, de propósito)`, vermelhos - atacantes ? (100 * cobertoOk / (vermelhos - atacantes)).toFixed(0) : '—', vermelhos - atacantes ? nota(100 * cobertoOk / (vermelhos - atacantes), 0, 100) : 10],
  ['C5 cansado ÷ descansado longe da bola (velocidade)', cansado.toFixed(2), nota(cansado, 1, 0.75)],
  [`D1 cada comando mexe no jogo pro lado que promete (%)${atalho ? ' — ✗ algum virou atalho' : ''}`, D1.toFixed(0), atalho ? 0 : nota(D1, 30, 90)],
  ['D2 estilo muda a linha na hora (m: pressão | fechar)', `${media(D2p).toFixed(1)} | ${media(D2d).toFixed(1)}`, (nota(media(D2p), 0, 4) + nota(-media(D2d), 0, 4)) / 2],
  ['D3 comando vale a partir de (minutos)', `+${D3}`, nota(D3, 3, 1)],
  [`T  tempo de tela no Relâmpago, manager típico (s; Estendido ${telaEstendido || '—'} s)`, T.toFixed(0), nota(T, 300, 240)],
];
console.log(`\nRÉGUA DA PARTIDA — ${N} partidas (×3: tudo · sem consequência · sem comando)\n`);
for (const [nome, v, s] of linhas) console.log(`${s >= 9.95 ? '✓' : '✗'} ${nome.padEnd(56)} ${v.padStart(12)}   nota ${s.toFixed(1)}`);
const fases = [
  ['Fase 1 · o fio da bola', [0, 1, 2, 3]], ['Bola fantasma (27/11)', [4, 5, 6]], ['Corpo, goleiro e falta (27/11)', [7, 8, 9, 10, 11]], ['Fase 2 · posse encadeada', [12, 13]], ['Fase 3 · consequência', [14, 15, 16, 17, 18]], ['Fase 4 · o manager interfere', [19, 20, 21]], ['Tempo de tela', [22]],
] as const;
console.log(`  (sem nota) chute com o jogador mais perto a mais de 5 m da bola: ${media(G3l).toFixed(1)}% dos chutes`);
console.log(`  (sem nota) gestos do 3D por partida: ${[...GESTOS].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / partidas.length).toFixed(1)}`).join(' · ')}`);
console.log(`  (sem nota) falta: o jogo fica parado em média ${media(F2).toFixed(1)} s (p90 ${[...F2].sort((a, b) => a - b)[Math.floor(F2.length * 0.9)]?.toFixed(1) ?? '-'} s) até a cobrança`);
console.log(`  (sem nota) bola no chão longe de todos (2,5 m), com ou sem alguém indo nela: ${media(G0).toFixed(1)}% do tempo em jogo`);
console.log(`  (sem nota) gols com comando que começou nas 10 posses anteriores: ${D1b.toFixed(1)}% — critério antigo 35–50%, depende do ritmo do manager (3,4 comandos por partida)`);
console.log('');
for (const [nome, idx] of fases) console.log(`${nome.padEnd(30)} nota ${media(idx.map((i) => linhas[i]![2])).toFixed(1)}`);
const final = media(linhas.map((l) => l[2]));
console.log(`\nNOTA ${final.toFixed(1)} / 10`);
if (process.env.EXIGIR && final < Number(process.env.EXIGIR)) process.exit(1);
