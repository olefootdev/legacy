if (process.env.SEM_GIROS_EPIC) (globalThis as { SEM_GIROS_EPIC?: string }).SEM_GIROS_EPIC = process.env.SEM_GIROS_EPIC;
/**
 * RÉGUA DO CORPO 3D — Match Director 2.0, E0 (28/11). docs/MATCH-DIRECTOR-2.md
 *
 * Toca os gols de partidas reais do motor no coreógrafo (como o test:camera-3d) e passa cada quadro pelo
 * diretor de TV e pelo ANIMADOR DE VERDADE (Mixamo3D, X Bot do jogador.glb), sem tela. Em cada toque na bola
 * de quem tem corpo animado, mede:
 *   C1 preparo     — quanto do clipe ANTES do contato apareceu (s)
 *   C2 pé na bola  — distância do osso do contato (pé/ponta; cabeça no cabeceio; mão) ao centro da bola
 *                    no quadro em que a bola sai (C2a) e no quadro em que o clipe passa pelo contato (C2b)
 *   C3 corpo virado — % dos toques com o corpo a > 90° de para onde a bola foi
 *   C4 hora do contato — quando o clipe passa pelo contato − quando a bola saiu (s; + = atrasado)
 *   C5 pé patinando — deslize do pé apoiado no chão, por apoio (cm)
 *   C6 mistura      — peso mínimo da camada base (0 = pose T)
 *
 *   python3 scripts/gerar-planos-estresse.py /tmp/olefoot-corpo3d.json 40 && npx tsx scripts/medir-corpo-3d.mts /tmp/olefoot-corpo3d.json
 *   VER=1 lista os piores toques · SEM_PREPARO=1 desliga a antecipação (E1) · SEM_PES=1 desliga a trava dos pés (S3).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { Coreografo, DT } from '../src/partidaViva/coreografo';
import { entregarQuadro } from '../src/partidaViva/gravacao';
import { montarFichas } from '../src/partidaViva/escalacao';
import { Diretor3D } from '../src/partida3d/diretor3d';
import type { QuadroAoVivo } from '../src/partidaViva/tipos';
import type { MatchPlan } from '../src/match/quickPlanTypes';

// O GLTFLoader busca o jogador.glb por fetch: o endereço http://local/… lê do public/.
const fetchOriginal = globalThis.fetch;
globalThis.fetch = (async (u: RequestInfo | URL, init?: RequestInit) => {
  const s = u instanceof Request ? u.url : String(u);
  // (LOCOMOÇÃO PRÓPRIA, 10/12: SEM_EPIC=1 = o site — sem o mixamo/epic.glb, que não sai desta máquina)
  if (process.env.SEM_EPIC && s.endsWith('mixamo/epic.glb')) return new Response('não', { status: 404 });
  if (process.env.BATERIA && s.startsWith('/partida3d/')) return new Response(readFileSync(join('public', s.split('?')[0]!)));
  if (s.startsWith('http://local/')) return new Response(readFileSync(join('public', s.slice('http://local/'.length))));
  return fetchOriginal(u, init);
}) as typeof fetch;

// (o FileLoader do three avisa o progresso com ProgressEvent, que o Node não tem)
(globalThis as unknown as { ProgressEvent: unknown }).ProgressEvent ??= class { constructor(public type: string, o: object) { Object.assign(this, o); } };
const { Mixamo3D } = await import('../src/partida3d/mixamo3d');

type Entrada = { plan: MatchPlan; home: { id: string; pos: string }[]; away: { id: string; pos: string }[] };
if (process.argv.includes('--camadas')) { process.env.N ??= '12'; process.env.LANCES ??= '1'; process.env.TRANCO_TESTE ??= '1'; }   // npm run regua:camadas (LEGACY 5 · F6)
const partidas = (JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Entrada[]).slice(Number(process.env.DESDE ?? 0), Number(process.env.DESDE ?? 0) + Number(process.env.N ?? 1e9));   // (DESDE=13 N=2: só a 14ª e a 15ª)   // (N=12: só as 12 primeiras)
const FPS = 30;
const C = 105, L = 68;
const scene = new THREE.Scene();
const cores = { home: { camisa: '#e9e4d8', calcao: '#c8102e' }, away: { camisa: '#1f4fbf', calcao: '#ffffff' } };
// BATERIA=1: o corpo de verdade (JOHN) no lugar do X Bot — as texturas não importam sem tela (imagem de mentira de 1 px)
if (process.env.BATERIA) (globalThis as unknown as { createImageBitmap: unknown }).createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
if (process.env.BATERIA) { (globalThis as unknown as { self: unknown }).self ??= globalThis; const R = globalThis.Request; globalThis.Request = class extends R { constructor(u: RequestInfo | URL, i?: RequestInit) { super(typeof u === 'string' && u.startsWith('/') ? 'http://local' + u : u, i); } } as typeof Request; }   // (o site pede o corpo por caminho)
if (process.env.BATERIA && typeof document === 'undefined') {   // (a roupa pinta texturas numa tela: sem tela, uma de mentira que aceita tudo)
  const pixels = new Uint8ClampedArray(4);
  const nada: unknown = new Proxy(function () {}, { get: (_t, k) => (k === 'data' ? pixels : k === 'width' || k === 'height' ? 1 : k === 'then' || typeof k === 'symbol' ? undefined : nada), apply: () => nada, construct: () => nada as object, set: () => true });
  const peca = (nome: string) => (String(nome).toLowerCase() === 'img'
    ? { width: 1, height: 1, style: {}, addEventListener(ev: string, f: () => void) { if (ev === 'load') setTimeout(f, 0); }, removeEventListener() {} }
    : { width: 1, height: 1, style: {}, getContext: () => nada, toDataURL: () => '', addEventListener() {}, removeEventListener() {} });
  (globalThis as unknown as { document: unknown }).document = { createElement: peca, createElementNS: (_n: string, nome: string) => peca(nome), body: nada, documentElement: nada, addEventListener() {}, removeEventListener() {} };
}
const mix = new Mixamo3D(scene, cores, 10, !!process.env.BATERIA);
const deitaLado: number[] = []; (mix as unknown as { deitaVisto?: (l: number) => void }).deitaVisto = (l) => { deitaLado.push(Math.abs(l)); };
// GASP_V=0.9: escala a velocidade dos clipes da Epic (procurar a `v` que não patina)
if (process.env.GASP_V) { const { CLIPES } = await import('../src/partida3d/clipesMixamo'); for (const d of Object.values(CLIPES)) if (d.unreal && d.v) d.v *= Number(process.env.GASP_V); }
await mix.carregar('http://local/partida3d/jogador.glb');
// SEM_PREPARO=1: o animador como era antes do Match Director (o golpe só começa depois da bola sair) — pra comparar.
if (process.env.SEM_PES) mix.semPes = true;
if (process.env.SEM_PIVO) mix.semPivo = true;
if (process.env.SEM_PASSO_LIMITE) mix.semPassoNoLimite = true;
// Rodada 3 (29/11): viradas (§8), mergulho na hora da bola, animation LOD (§12).
// Rodada 4: viradas LIGADAS com o freio de desenho (SEM_VIRADAS=1 = Rodada 3; SEM_FREIO=1 = viradas sem freio).
if (process.env.SEM_VIRADAS) mix.semViradas = true;
if (process.env.SEM_FREIO) mix.semFreio = true;
mix.medindo = true;
if (process.env.SEM_QUADRIL) mix.semQuadril = true;
if (process.env.SEM_MAO) mix.semMaoNaBola = true;
if (process.env.FREIO_MAX) mix.freioTeto = Number(process.env.FREIO_MAX);
if (process.env.FREIO_VOLTA) mix.freioVolta = Number(process.env.FREIO_VOLTA);
if (process.env.SEM_MERGULHO) mix.semMergulhoNaHora = true;
if (process.env.SEM_LOD) mix.semLod = true;
if (process.env.SEM_GASP) mix.semGasp = true;
if (process.env.SEM_CAMADA) mix.semCamada = true;   // LEGACY 5 · F6: o tranco de quem corre no corpo inteiro (como na F5)
if (process.env.SEM_RESPIRA) mix.semRespira = true;
if (process.env.SEM_GASP_ANDAR) mix.semGaspAndar = true;   // GASP (06/12): a mistura antiga do Mixamo, pra comparar
const msAtualizar: number[] = [];
const deslizeVirada: number[] = [];
const porVirada: Record<string, number[]> = {};
if (process.env.SEM_PREPARO) (mix as unknown as { prepararOuSegurar: () => void }).prepararOuSegurar = () => {};
interface CorpoVisto { dono: string | null; raiz: THREE.Group; boneco: THREE.Object3D; golpe: THREE.AnimationAction | null; golpeNome: string | null; loco: Record<string, THREE.AnimationAction | undefined>; freio?: { x: number; z: number } }
const corpos = (mix as unknown as { corpos: CorpoVisto[] }).corpos;
const ossos = new Map<CorpoVisto, Record<string, THREE.Object3D>>();
for (const c of corpos) {
  const o: Record<string, THREE.Object3D> = {};
  c.boneco.traverse((b) => { const m = /(LeftFoot|RightFoot|LeftToeBase|RightToeBase|Head|LeftHand|RightHand)$/.exec(b.name); if (m && !o[m[1]!]) o[m[1]!] = b; });
  ossos.set(c, o);
}
const OSSOS_DO_GOLPE: Record<string, string[]> = {
  cabeceio: ['Head'], cabeceioAlto: ['Head'], lateral: ['LeftHand', 'RightHand'], maoGoleiro: ['LeftHand', 'RightHand'],
};
const PES = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'];
// Os golpes de bola são os do animador (`DE_BOLA`): a cópia daqui não tinha passe2, lançamento e bicicleta, e o toque
// com eles contava como "sem golpe" (Etapa 6: 20 de 29 dos "sem golpe" eram isso).
const GOLPES_DE_BOLA: ReadonlySet<string> = (await import('../src/partida3d/mixamo3d')).DE_BOLA;
const v = new THREE.Vector3();
const bolaMundo = (b: { x: number; z: number; h: number }) => new THREE.Vector3(b.x - C / 2, b.h + 0.11, b.z - L / 2);
/** 12/12: o osso que vale no golpe de pé é o do pé que BATE (antes contava o mais perto, que podia ser o de apoio). */
const doGolpe = (c: CorpoVisto, g: string): string[] => {
  if (OSSOS_DO_GOLPE[g]) return OSSOS_DO_GOLPE[g]!;
  if (process.env.PE_MAIS_PERTO) return PES;
  const l = mix.peDoGolpe(c, g);
  return l ? [`${l}Foot`, `${l}ToeBase`] : PES;
};
const distOsso = (c: CorpoVisto, nomes: string[], p: THREE.Vector3) => {
  let m = Infinity;
  for (const n of nomes) { const o = ossos.get(c)![n]; if (!o) continue; o.getWorldPosition(v); m = Math.min(m, v.distanceTo(p)); }
  return m;
};

// Resultados
const duracaoApoio: number[] = [];
const aceleracoes: number[] = [];
const porVel: number[][] = [[], [], [], []];
const porGiro: number[][] = [[], [], []];
/** Rodada 4: apoios enquanto o corpo devolve o atraso da virada (freio > 5 cm) × o resto. */
const comFreio: number[] = [];
const giroLento: number[] = [], giroRapido: number[] = [];
const rotAntes = new Map<object, number>();
const donoAntes = new Map<object, string | null>();
let saltos = 0;
const contatoPreparado: number[] = [], contatoSemPreparo: number[] = [];
const GOLPES_DE_PE = new Set(['passe', 'passe2', 'chute', 'chuteCorrendo', 'lancamento', 'cobranca', 'chutao']);
const tempoAntes = new Map<unknown, number>(); let estatua = 0, estatuaAnda = 0;
/** C5g: quanto o pé de apoio anda no chão durante o golpe de pé (m, por apoio de ≥ 3 quadros). */
const deslizeGolpe: number[] = [];
// LEGACY 5 · F4 — a régua do chute (regua:chute)
const GESTOS_DE_PE = new Set(['passe', 'passe2', 'lancamento', 'chute', 'chuteCorrendo', 'cobranca', 'bicicleta']);
const DE_PASSE = new Set(['passe', 'passe2', 'lancamento']);
const gestosPorPartida = new Map<number, Set<string>>();
/** LEGACY 5 · F5: quantas vezes cada clipe tocou (os novos têm que aparecer). */
const clipesTocados = new Map<string, number>();
/** F8 · bateria: segundos em que cada laço novo tocou com peso > 0,5 */
const tempoDeLaco: Record<string, number> = { ofegante: 0, reclama2: 0, comemora5: 0, comemora6: 0, reclama: 0, parado: 0 };
const gestosEmitidos = new Map<string, number>();
const gestosVistos = new WeakMap<object, number>();
/** LEGACY 5 · F6: o pé apoiado durante as REAÇÕES (tranco, queda que levanta, roleta) — por clipe (m por apoio). */
const deslizeReacao: Record<string, number[]> = {};
/** LEGACY 5 · F6: LANCES=1 toca também os lances que não são gol (chute, defesa, construção, contra-ataque) — onde estão os duelos. */
const TODOS_OS_LANCES = !!process.env.LANCES;
// BATERIA=1 (npm run bateria:corpo): corpo atravessando corpo, pé debaixo do gramado e trancos, em todo quadro
const ambiente = process.env.AMBIENTE ? (await import('./bateria-ambiente.mts')).criarAmbiente() : null;
const bateria = process.env.BATERIA ? (await import('./bateria-corpo.mts')).criarBateria() : null;
const toquesDePe = new Map<number, number>();
const chutesF4: { fora: boolean; g: string }[] = [];
const forcaPorGesto: Record<string, number[]> = {};
const contradicoes: string[] = [];
const ultimaForcaAg = new Map<string, string>();
/** A tabela gesto × força: o chute forte fraco, o passe de chapa forte, o lançamento curto, a finalização com gesto de passe. */
function contradiz(g: string, f: number, chute: boolean): boolean {
  if (chute) return DE_PASSE.has(g) || (g === 'cobranca' && f < 0.5);
  return (g === 'passe2' && f > 0.45) || (g === 'lancamento' && f < 0.2) || g === 'cobranca' || g === 'chute' && f < 0.15;
}
const preparoReal2D: number[] = [];
const golpePorVel: number[][] = [[], [], [], []];
const fasesGolpe: Record<string, number> = { entrada: 0, preparo: 0, contato: 0, depois: 0 };
const { CLIPES: CLIPES_M } = await import('../src/partida3d/clipesMixamo');
// F8 onda 4 (10/12): V_<clipe>=<m/s> troca a `v` de um clipe de locomoção (busca da v que zera o pé)
for (const [k, val] of Object.entries(process.env)) if (k.startsWith('V_') && val) { const d = (CLIPES_M as Record<string, { v?: number }>)[k.slice(2)]; if (d) d.v = Number(val); }
/** POR_LOCO=1: o pé patinando por clipe de locomoção que mais pesava no começo do apoio */
const porLoco: Record<string, number[]> = {};
const locoDominante = (c: { loco: Record<string, { getEffectiveWeight(): number } | undefined> }) => { let m = '', p = 0; for (const [k, a] of Object.entries(c.loco)) { const w = a?.getEffectiveWeight() ?? 0; if (w > p) { p = w; m = k; } } return m; };
/** LEGACY 5 · F3: o contato dos toques em que o 2D pôs quem toca NA bola (≤ 1 m) — o resto é o chute fantasma do 2D. */
const contatoNaBola2D: number[] = [], preparoNaBola2D: number[] = [];
const preparo: number[] = [], peNaSaida: number[] = [], peNoContato: number[] = [], atraso: number[] = [], deslize: number[] = [];
const fantasmas: { d: number; tipo: string }[] = [];
let noGol = false, toquesNoGol = 0;
const fantGol: number[] = [];
const tiposGol: Record<string, number> = {};
let tocouPerto = 0, viradosPerto = 0, corpoTarde = 0;
const ganhouCorpo = new Map<string, number>();
const semGolpePor: Record<string, number> = {};
let toques = 0, toquesComCorpo = 0, virados = 0, semGolpe = 0, pesoMin = Infinity, quadrosPesoBaixo = 0, quadrosCorpo = 0;
const piores: string[] = [];

for (const [n, e] of partidas.entries()) {
  const fichas = [
    ...montarFichas('home', e.home.map((p, i) => ({ id: p.id, nome: `Casa${i}`, pos: p.pos, fadiga: 20 }))),
    ...montarFichas('away', e.away.map((p, i) => ({ id: p.id, nome: `Fora${i}`, pos: p.pos, fadiga: 20 }))),
  ];
  const co = new Coreografo(fichas, '4-3-3', '4-3-3', e.plan.seed, true);
  // como na partida com o 3D em cena (SEM_PREPARO: como era antes)
  co.preparoDoCorpo = !process.env.SEM_PREPARO;
  const d = new Diretor3D();
  d.externo = true;
  const jogadas = new Map((e.plan.jogadas ?? []).map((j) => [j.m, j] as const));
  for (let i = 0; i < 300 && !co.consumirApito(); i++) co.passo();
  let segundo = false;
  const quadro = (minuto: number, extra: Partial<QuadroAoVivo>): QuadroAoVivo => {
    const f = (e.plan.fluxo ?? []).find((x) => x[0] === minuto);
    return {
      minuto, fase: 'playing', placarCasa: 0, placarFora: 0, momento: e.plan.momentum_curve[Math.max(0, minuto - 1)] ?? 50,
      lance: null, gol: null, narracao: [],
      posse: f ? { lado: f[1] === 'h' ? 'home' : 'away', zona: f[2], roubou: f[3] === 1, ator: f[4] } : null,
      jogada: jogadas.get(minuto) ?? null, ...extra,
    };
  };
  for (const ev of e.plan.events) {
    const eGol = ev.kind.startsWith('goal_');
    if (!(eGol || (TODOS_OS_LANCES && /^(shot|save|buildup|counter|chance)_/.test(ev.kind))) || !ev.cadeia?.acoes.length) continue;
    // Como no jogo: o minuto ANTES do gol (com o lance do seguinte à vista, `cedo`) e o minuto do gol, que chega antes
    // do gol (a chamada e o decisivo), com o lance à vista. SEM_AVISTA=1: como era antes (só o minuto do gol, sem aviso).
    const avista = process.env.SEM_AVISTA ? null : { chave: `av-${n}-${ev.minute}`, lado: ev.actor_side, cadeia: ev.cadeia, gol: eGol, autorId: ev.actor_id };
    const preQuadros: QuadroAoVivo[] = [];
    if (ev.minute - 1 >= 46 && !segundo) { segundo = true; preQuadros.push(quadro(46, {})); }
    if (ev.minute > 1) preQuadros.push(quadro(ev.minute - 1, { aVista: avista && { ...avista, cedo: true } }));
    let acumulado = 0;
    /** O tempo que a tela mostra (o quadro interpola entre o passo anterior e o atual). */
    const agora = () => co.t - DT + acumulado;
    // Toques (a bola saiu do pé de quem tem corpo) e CONTATOS (o clipe passou pelo segundo do contato): no fim do gol,
    // cada toque casa com o contato mais perto do mesmo jogador (±0,6 s). Assim a régua vale com e sem preparo.
    const vistos: { forca?: number; lado?: string; emAg?: string; aviso?: number; id: string; t: number; x: number; z: number; dir?: number; perto: boolean; d?: number; g?: string | null; tipo?: string }[] = [];
    const contatos: { id: string; t: number; g: string; dist: number; preparo: number; real: number }[] = [];
    const emCurso = new Map<CorpoVisto, { g: string; contato: number; inicio: number; cruzou: boolean; real: number }>();
    mix.aoGolpe = (i) => {
      clipesTocados.set(i.g, (clipesTocados.get(i.g) ?? 0) + 1);
      const c = corpos.find((k) => k.dono === i.id);
      if (!c) return;
      if (GOLPES_DE_BOLA.has(i.g)) { // (LEGACY 5 · F4: a troca de gesto NO contato — a força desmentiu o armado — herda o preparo que o corpo já mostrou)
        const ant = emCurso.get(c); const herda = ant && !ant.cruzou && i.inicio >= i.contato - 0.06;
        emCurso.set(c, { g: i.g, contato: i.contato, inicio: herda ? i.contato - (ant!.contato - ant!.inicio) : i.inicio, cruzou: false, real: herda ? ant!.real : agora() }); }
      else emCurso.delete(c);
    };
    const posAntes = new Map<string, { x: number; z: number; vx?: number; vz?: number }>();
    const apoio = new Map<string, { x: number; z: number; soma: number; n: number; v: number; g: number; f?: boolean; l?: string; w?: number; mix?: string } | null>();
    let seqVisto = co.quadro(0).toque?.seq ?? 0;
    const naAgendaDesde = new Map<string, { desde: number; ate: number; em: number; em0: number }>();
    let quadroN = 0;
    let cortesVistos = co.cortesN;   // (13/12: o corte do 2D que caiu desde o quadro anterior — entrega de quadro incluída)
    const umQuadro = () => {
      // LEGACY 5 · F6 (TRANCO_TESTE=1): a cada 3 s de lance, um tranco num jogador correndo (> 2 m/s, sem a bola) — só pra medir
      // o pé na reação (nos lances gravados quase não há roubada). Não é o jogo.
      if (process.env.TRANCO_TESTE && ++quadroN % (3 * FPS) === 0) { const alvo = co.corpos.filter((k) => k !== co.dono && Math.hypot(k.vx, k.vz) > 2 && k.f.slot !== 'gol').sort((a, b) => Math.hypot(a.x - co.bola.x, a.z - co.bola.z) - Math.hypot(b.x - co.bola.x, b.z - co.bola.z))[0]; if (alvo) co.gesto(alvo, 'tranco'); }
      acumulado += (1 / FPS) * co.escalaDoTempo();
      let entrou = false;
      const cortes0 = cortesVistos; cortesVistos = co.cortesN;
      while (acumulado >= DT) { co.passo(); acumulado -= DT; if (co.consumirCongelamento()) { entrou = true; acumulado = 0; break; } }
      const q = co.quadro(acumulado / DT);
      for (const gs of q.gestos ?? []) if (!gestosVistos.has(co) || gs.seq > gestosVistos.get(co)!) { gestosVistos.set(co, gs.seq); gestosEmitidos.set(gs.g, (gestosEmitidos.get(gs.g) ?? 0) + 1); }   // (ANIMAÇÕES · onda 2: o que o 2D pediu)
      if (process.env.AVISO) { const ids = new Set((q.agenda ?? []).map((a) => a.id)); for (const id of ids) { const agE = (q.agenda ?? []).find((a) => a.id === id)!; const em = agE.em; ultimaForcaAg.set(id, `${agE.g}:${agE.forca?.toFixed(2)}`); const u = naAgendaDesde.get(id); if (!u || u.ate < agora() - 0.12) naAgendaDesde.set(id, { desde: agora(), ate: agora(), em, em0: em }); else { u.ate = agora(); u.em = em; } } }
      d.quadro(q, co.t, 1 / FPS);
      const t0a = performance.now();
      mix.atualizar(q, (1 / FPS) * co.escalaDoTempo(), d.emFoco);
      msAtualizar.push(performance.now() - t0a);
      scene.updateMatrixWorld(true);
      // (a bola que o palco desenha: presa nas mãos do goleiro, ela sai do centro dele pra frente do peito)
      bateria?.quadro(n, agora(), corpos as never, mix.bolaPresa ? { x: q.bola.x + (mix.bolaPresa.x + 52.5 - q.bola.x) * mix.bolaPresa.peso, z: q.bola.z + (mix.bolaPresa.z + 34 - q.bola.z) * mix.bolaPresa.peso, h: q.bola.h + (mix.bolaPresa.y - 0.11 - q.bola.h) * mix.bolaPresa.peso } : q.bola, co.cortesN !== cortes0);
      ambiente?.quadro(n, agora(), corpos as never, q as never);
      for (const c of corpos) if (c.dono && !ganhouCorpo.has(c.dono + '|' + n)) ganhouCorpo.set(c.dono + '|' + n, agora());
      for (const [k] of ganhouCorpo) { const id = k.split('|')[0]!; if (k.endsWith('|' + n) && !corpos.some((c) => c.dono === id)) ganhouCorpo.delete(k); }
      // Toque novo: quem bateu tem corpo animado?
      if (q.toque && q.toque.seq !== seqVisto) {
        seqVisto = q.toque.seq;
        toques++;
        const c = corpos.find((k) => k.dono && k.dono === q.toque!.id);
        if (c) {
          const g0 = ganhouCorpo.get(c.dono + '|' + n);
          if (g0 !== undefined && agora() - g0 < 0.5) corpoTarde++;
          toquesComCorpo++;
          const jq = q.jogadores.find((x) => x.f.id === c.dono)!;
          const dj = Math.hypot(jq.x - q.toque.x, jq.z - q.toque.z);
          if (noGol) {
            toquesNoGol++;
            if (dj > 2) {
              fantGol.push(dj);
              const vo = (co as unknown as { voo: { ponte?: boolean; chute?: boolean; para?: unknown } | null }).voo;
              const tg = vo?.chute ? 'chute' : vo?.ponte ? 'ponte' : vo?.para ? 'passe' : 'outro';
              tiposGol[tg] = (tiposGol[tg] ?? 0) + 1;
            }
          }
          { const vo0 = (co as unknown as { voo: { ponte?: boolean; chute?: boolean; para?: unknown; rola?: boolean; altura?: number } | null }).voo; vistos.push({ emAg: (() => { const u = naAgendaDesde.get(c.dono!); return u && u.ate >= agora() - 0.15 ? `${(co.t - u.em).toFixed(2)}/${(co.t - u.em0).toFixed(2)}` : '-'; })(), aviso: (() => { const u = naAgendaDesde.get(c.dono!); return u && u.ate >= agora() - 0.15 ? u.ate - u.desde : -1; })(), id: c.dono!, t: agora(), x: q.toque.x, z: q.toque.z, forca: q.toque.forca, lado: jq.f.lado, perto: dj <= 2, d: dj, g: c.golpeNome ?? null, tipo: vo0?.chute ? 'chute' : vo0?.ponte ? 'ponte' : vo0?.para ? 'passe' : vo0?.rola ? 'rola' : 'outro' }); }
          if (dj > 2) {
            const vo = (co as unknown as { voo: { ponte?: boolean; chute?: boolean; para?: unknown } | null }).voo;
            const tipo = vo?.chute ? 'chute' : vo?.ponte ? 'ponte' : vo?.para ? 'passe' : 'outro';
            fantasmas.push({ d: dj, tipo });
            if (process.env.VER4 && dj > 4) {
              const cx = co as unknown as { pousouEm: number; pousouPara: { f: { id: string } } | null; dono: { f: { id: string } } | null };
              const cg = co as unknown as { gravando: boolean; lanceDeGol: boolean; encenandoAte: number }; const viz = q.jogadores.filter((x) => x.f.lado === jq.f.lado).map((x) => Math.hypot(x.x - q.toque!.x, x.z - q.toque!.z)).sort((p, r) => p - r)[0] ?? 0;
              console.log(`FANT grav=${cg.gravando} gol=${cg.lanceDeGol} enc=${co.t < cg.encenandoAte} noGol=${noGol} vizinho=${viz.toFixed(1)} ${tipo} d=${dj.toFixed(1)} quem=${c.dono} pousouPara=${cx.pousouPara?.f.id ?? '-'} haPousou=${(co.t - cx.pousouEm).toFixed(2)} vel=${Math.hypot(jq.vx, jq.vz).toFixed(1)} tipoJ=${(jq.f as { slot?: string }).slot}`);
            }
          }
          peNaSaida.push(distOsso(c, PES, bolaMundo({ x: q.toque.x, z: q.toque.z, h: q.bola.h })));
        }
      }
      // O clipe passou pelo contato?
      for (const [c, g] of emCurso) {
        if (!c.golpe || c.golpeNome !== g.g || !c.dono) { emCurso.delete(c); continue; }
        if (!g.cruzou && c.golpe.time >= g.contato - 1e-3) {
          g.cruzou = true;
          contatos.push({ id: c.dono, t: agora(), g: g.g, dist: distOsso(c, doGolpe(c, g.g), bolaMundo(q.bola)), preparo: Math.max(0, g.contato - g.inicio), real: agora() - g.real });
          if (process.env.DBG_CHUTE && g.g === 'chute') { const b = bolaMundo(q.bola); const jq = q.jogadores.find((x) => x.f.id === c.dono); const dd = distOsso(c, OSSOS_DO_GOLPE[g.g] ?? PES, b); if (dd > 1) console.log(`DBGC raiz ${c.raiz.position.x.toFixed(2)},${c.raiz.position.z.toFixed(2)} bola3D ${b.x.toFixed(2)},${b.y.toFixed(2)},${b.z.toFixed(2)} bola2D ${q.bola.x.toFixed(2)},${q.bola.h.toFixed(2)},${q.bola.z.toFixed(2)} j2D ${jq?.x.toFixed(2)},${jq?.z.toFixed(2)} rotY ${c.raiz.rotation.y.toFixed(2)} dd ${dd.toFixed(2)} ag ${JSON.stringify((q.agenda ?? []).filter((a) => a.id === c.dono).map((a) => [a.g, a.h, +(a.em - (q.t ?? 0)).toFixed(2)]))} prep ${(g.contato - g.inicio).toFixed(2)} slot ${(jq?.f as { slot?: string })?.slot} noGol ${noGol} cnp ${!!(co as unknown as { chuteNoPe: unknown }).chuteNoPe} dono ${(co as unknown as { dono: { f: { id: string } } | null }).dono?.f.id === c.dono}`); }
          if (process.env.CABECA && (g.g === 'cabeceio' || g.g === 'cabeceioAlto')) { const hd = ossos.get(c)!.Head; if (hd) { hd.getWorldPosition(v); const b = bolaMundo(q.bola); console.log(`CABECA ${g.g} dy ${(b.y - v.y).toFixed(2)} dxz ${Math.hypot(b.x - v.x, b.z - v.z).toFixed(2)} bolaH ${q.bola.h.toFixed(2)} prep ${(g.contato - g.inicio).toFixed(2)} slot ${(jq?.f as { slot?: string })?.slot} noGol ${noGol} cnp ${!!(co as unknown as { chuteNoPe: unknown }).chuteNoPe} dono ${(co as unknown as { dono: { f: { id: string } } | null }).dono?.f.id === c.dono}`); } }
        }
      }
      // C3: pra onde a bola foi (0,1 s depois) × pra onde o corpo olha.
      for (const a of vistos) {
        if (a.dir !== undefined || agora() - a.t < 0.1) continue;
        const c = corpos.find((k) => k.dono === a.id);
        const dx = q.bola.x - a.x, dz = q.bola.z - a.z;
        if (Math.hypot(dx, dz) > 0.3 && c) {
          const ang = c.raiz.rotation.y;
          a.dir = (dx * Math.sin(ang) + dz * Math.cos(ang)) / Math.hypot(dx, dz);
          if (a.dir < 0) virados++;
          if (a.perto) { tocouPerto++; if (a.dir < 0) viradosPerto++; }
          if (process.env.VER3 && a.perto && a.dir < 0) { const jq = q.jogadores.find((x) => x.f.id === a.id)!; console.log(`VIRADO ${c.golpeNome ?? '·'} dir=${a.dir.toFixed(2)} bola anda ${Math.hypot(dx, dz).toFixed(1)} m vel jogador ${Math.hypot(jq.vx, jq.vz).toFixed(1)} dono=${q.dono?.id === a.id} recebe=${q.recebe?.id === a.id} mira=${q.mira?.id === a.id} toque=${q.toque?.id === a.id}`); }
        } else a.dir = 1;
      }
      // C7: troca brusca de velocidade entre quadros (o corpo "quebra" a cada décimo), de quem tem corpo animado.
      for (const j of q.jogadores) {
        if (!corpos.some((k) => k.dono === j.f.id)) continue;
        const ant = posAntes.get(j.f.id), dtq = (1 / FPS) * co.escalaDoTempo();
        if (ant && dtq > 0) {
          const vx = (j.x - ant.x) / dtq, vz = (j.z - ant.z) / dtq;
          if (ant.vx !== undefined && Math.hypot(vx, vz) < 14) aceleracoes.push(Math.hypot(vx - ant.vx, vz - ant.vz!) / dtq);
          posAntes.set(j.f.id, { x: j.x, z: j.z, vx, vz });
        } else posAntes.set(j.f.id, { x: j.x, z: j.z });
      }
      // C5/C6 em cada corpo animado.
      for (const c of corpos) {
        if (!c.dono) continue;
        quadrosCorpo++;
        let w = c.golpe ? c.golpe.getEffectiveWeight() : 0;
        for (const a of Object.values(c.loco)) if (a) w += a.getEffectiveWeight();
        pesoMin = Math.min(pesoMin, w);
        if (w < 0.9) quadrosPesoBaixo++;
        // apoio só na locomoção (no golpe o pé sai do chão de propósito) — e, à parte, nas VIRADAS (Rodada 3)
        const naVirada = /^(giro|virada|freia)/.test(c.golpeNome ?? '');
        // LEGACY 5 · F3 (C5g): o pé de APOIO no golpe de pé (passe, chute, lançamento) — o que fica no chão não patina
        const noGolpe = !!c.golpeNome && GOLPES_DE_PE.has(c.golpeNome);
        // MOVIMENTO 2 (E1): a ESTÁTUA — golpe de pé armado com o clipe parado (e o corpo andando)
        if (noGolpe && c.golpe) { const jv0 = q.jogadores.find((x) => x.f.id === c.dono); if (tempoAntes.get(c) === c.golpe.time && c.golpe.time < (c.golpe.getClip().duration - 0.05)) { estatua++; if (jv0 && Math.hypot(jv0.vx, jv0.vz) > 2) estatuaAnda++; } tempoAntes.set(c, c.golpe.time); } else tempoAntes.delete(c);
        const naReacao = /^(tranco|tomboRola|roleta)/.test(c.golpeNome ?? '') || !!c.camadaNome;
        if (c.golpeNome && !naVirada && !noGolpe && !naReacao) continue;
        // (na janela do contato, o pé mais perto da bola é o que BATE — o IK o leva à bola rasteira; o apoio é o outro)
        let quemBate: string | null = null;
        if (noGolpe && c.golpe) {
          const kc = (CLIPES_M as Record<string, { contato?: number }>)[c.golpeNome!]?.contato ?? 0, u = c.golpe.time - kc;
          if (u >= -0.15 && u <= 0.12) { const b = bolaMundo(q.bola); const dl = ossos.get(c)!.LeftToeBase?.getWorldPosition(v).distanceTo(b) ?? 9, dr = ossos.get(c)!.RightToeBase?.getWorldPosition(v).distanceTo(b) ?? 9; quemBate = dl < dr ? 'Left' : 'Right'; }
        }
        for (const lado of ['Left', 'Right']) {
          const o = ossos.get(c)![`${lado}ToeBase`], tz = ossos.get(c)![`${lado}Foot`];
          if (!o || !tz) continue;
          if (lado === quemBate) { const k0 = `G|${c.dono}|${lado}`; const a0 = apoio.get(k0); if (a0) { if (a0.n >= 3) deslizeGolpe.push(a0.soma); apoio.set(k0, null); } continue; }
          // PÉ CHATO no chão: tornozelo E ponta baixos (só a ponta baixa é o pé passando rente no balanço)
          tz.getWorldPosition(v);
          const tornozelo = v.y;
          o.getWorldPosition(v);
          if (tornozelo > 0.14) v.y = 1;
          if (process.env.VER_GOLPE && noGolpe && c.golpe) { const kc = (CLIPES_M as Record<string, { contato?: number }>)[c.golpeNome!]?.contato ?? 0; const t = (c as unknown as { pes: Record<string, { on: boolean; peso: number; passo: { s: number } | null }> }).pes[lado]!; const jj = q.jogadores.find((x) => x.f.id === c.dono)!; console.log('GP', c.golpeNome, c.dono, lado, 'u', (c.golpe.time - kc).toFixed(2), 'w', c.golpe.getEffectiveWeight().toFixed(2), 'v', Math.hypot(jj.vx, jj.vz).toFixed(1), 'torn', tornozelo.toFixed(2), 'y', v.y.toFixed(2), 'x', v.x.toFixed(2), v.z.toFixed(2), 'raiz', c.raiz.position.x.toFixed(2), c.raiz.position.z.toFixed(2), 'on', t.on ? 1 : 0, t.peso.toFixed(2), t.passo ? 'passo' + t.passo.s.toFixed(1) : '-'); }
          const k = `${naReacao ? `R:${c.camadaNome ?? c.golpeNome}|` : naVirada ? 'V|' : noGolpe ? 'G|' : ''}${c.dono}|${lado}`;
          const ap = apoio.get(k);
          if (v.y < 0.06) {
            const jv = q.jogadores.find((x) => x.f.id === c.dono); const vj = jv ? Math.hypot(jv.vx, jv.vz) : 0;
            // giro da raiz neste quadro (°/s)
            const ry = c.raiz.rotation.y, ra0 = rotAntes.get(c), ra = ra0 === undefined || Number.isNaN(ra0) ? ry : ra0;
            let dr = ry - ra; while (dr > Math.PI) dr -= 2 * Math.PI; while (dr < -Math.PI) dr += 2 * Math.PI;
            const giro = Math.abs(dr) * FPS * 180 / Math.PI;
            // (o corpo trocou de dono ou houve corte: o pé "salta" metros num quadro — não é patinar; descarta o apoio)
            const passo = ap ? Math.hypot(v.x - ap.x, v.z - ap.z) : 0;
            if (ap && (passo > 0.35 || donoAntes.get(c) !== c.dono)) { apoio.set(k, null); saltos++; }
            else if (ap) {
              ap.soma += passo; ap.x = v.x; ap.z = v.z;
              if (process.env.VER_ROLA && k.startsWith('R:' + process.env.VER_ROLA)) console.log('ROLA', k, 'tc', c.golpe?.time.toFixed(2), 'passo', (passo*100).toFixed(1), 'vj', vj.toFixed(2), 'raiz', c.raiz.position.x.toFixed(2), c.raiz.position.z.toFixed(2), '2d', (jv ? (jv.x - 52.5).toFixed(2) + ' ' + (jv.z - 34).toFixed(2) : '-'), 'pe', v.x.toFixed(2), v.z.toFixed(2));
              if (noGolpe && c.golpe) { const kc = (CLIPES_M as Record<string, { contato?: number }>)[c.golpeNome!]?.contato ?? 0; const u = c.golpe.time - kc; const w = c.golpe.getEffectiveWeight(); fasesGolpe[u < -0.15 ? (w < 0.95 ? 'entrada' : 'preparo') : u <= 0.12 ? 'contato' : 'depois'] += passo; } ap.n++; ap.v += vj; ap.g = Math.max(ap.g, giro); if (c.freio && Math.hypot(c.freio.x, c.freio.z) > 0.05) ap.f = true; }
            else apoio.set(k, { x: v.x, z: v.z, soma: 0, n: 1, v: vj, g: giro, l: process.env.POR_LOCO ? locoDominante(c as never) : '', w: process.env.VER_LOCO ? Math.max(...Object.values(c.loco).map((a) => a?.getEffectiveWeight() ?? 0)) : 0, mix: process.env.VER_LOCO ? Object.entries(c.loco).filter(([, a]) => (a?.getEffectiveWeight() ?? 0) > 0.05).map(([k, a]) => `${k}:${a!.getEffectiveWeight().toFixed(2)}`).join(',') : '' });
          } else if (ap && k.startsWith('G|')) { if (ap.n >= 3) { deslizeGolpe.push(ap.soma); const vm = ap.v / ap.n; (vm < 1 ? golpePorVel[0] : vm < 3 ? golpePorVel[1] : vm < 5 ? golpePorVel[2] : golpePorVel[3])!.push(ap.soma); } apoio.set(k, null); }
          else if (ap && k.startsWith('R:')) { if (ap.n >= 3) (deslizeReacao[k.slice(2, k.indexOf('|'))] ??= []).push(ap.soma); apoio.set(k, null); }
          else if (ap && k.startsWith('V|')) { deslizeVirada.push(ap.soma); (porVirada[c.golpeNome ?? '?'] ??= []).push(ap.soma); apoio.set(k, null); }
          else if (ap) {
            deslize.push(ap.soma); duracaoApoio.push(ap.n / FPS); const vm = ap.v / ap.n; (vm < 1 ? porVel[0] : vm < 3 ? porVel[1] : vm < 6 ? porVel[2] : porVel[3])!.push(ap.soma);
            if (ap.f) comFreio.push(ap.soma);
            if (ap.l) (porLoco[ap.l] ??= []).push(ap.soma);
            if (process.env.VER_LOCO && ap.l === process.env.VER_LOCO && ap.soma > 0.08) console.log(`DBG ${ap.l} soma=${(ap.soma * 100).toFixed(1)} n=${ap.n} vm=${(ap.v / ap.n).toFixed(2)} g=${ap.g.toFixed(0)} w=${ap.w?.toFixed(2)} ${ap.mix ?? ''}`);
            (ap.g < 90 ? porGiro[0] : ap.g < 270 ? porGiro[1] : porGiro[2])!.push(ap.soma);
            if (ap.g >= 270) (vm < 3 ? giroLento : giroRapido).push(ap.soma);
            if (ap.g >= 270 && process.env.VER6 && ap.soma > 1) console.log(`GIRO ${c.dono} soma=${ap.soma.toFixed(2)} n=${ap.n} vm=${vm.toFixed(1)} g=${ap.g.toFixed(0)}`);
            apoio.set(k, null);
          }
        }
      }
      for (const c of corpos) { rotAntes.set(c, donoAntes.get(c) === c.dono ? c.raiz.rotation.y : NaN); donoAntes.set(c, c.dono); }
      for (const c of corpos) if (c.dono) for (const k of Object.keys(tempoDeLaco)) if (((c as unknown as { loco: Record<string, { getEffectiveWeight(): number } | undefined> }).loco[k]?.getEffectiveWeight() ?? 0) > 0.5) tempoDeLaco[k]! += 1 / FPS;
      return entrou;
    };
    for (const pq of preQuadros) { entregarQuadro(co, pq, []); for (let i = 0; i < (pq.minuto === 46 && pq.minuto !== ev.minute - 1 ? 4 : 2.2) * FPS; i++) umQuadro(); }
    // (o intervalo mínimo do jogo: o minuto com lance, 200 ms, e a chamada, 1,3 s — o decisivo, em câmera lenta, vem a mais)
    entregarQuadro(co, quadro(ev.minute, { fase: 'leadin', aVista: avista }), []);
    for (let i = 0; i < 1.5 * FPS; i++) umQuadro();
    d.reiniciar(true);
    noGol = true;
    entregarQuadro(co, quadro(ev.minute, eGol ? { gol: { chave: `g-${n}-${ev.minute}-${ev.actor_id}`, nome: 'x', lado: ev.actor_side, actorId: ev.actor_id, cadeia: ev.cadeia, xg: ev.xg } } : { lance: ev }), []);
    for (let i = 0; i < (eGol ? 12 : 8) * FPS; i++) {
      const q0 = co.quadro(0);
      if (umQuadro()) { if (eGol) d.golEntrou(q0, ev.actor_id); break; }
    }
    // termina o golpe do chute (o contato do último toque)
    for (let i = 0; i < 0.5 * FPS; i++) umQuadro();
    for (const v0 of vistos) {
      let melhor: (typeof contatos)[number] | null = null;
      for (const k of contatos) if (k.id === v0.id && Math.abs(k.t - v0.t) <= 0.6 && (!melhor || Math.abs(k.t - v0.t) < Math.abs(melhor.t - v0.t))) melhor = k;
      if (!melhor) { semGolpe++; const mot = (v0.d ?? 0) > 3 ? 'longe' : v0.g ? `ocupado:${v0.g}` : `livre:${v0.tipo}`; semGolpePor[mot] = (semGolpePor[mot] ?? 0) + 1; if (process.env.VER) piores.push(`partida ${n} ${ev.minute}' toque de ${v0.id} aos ${v0.t.toFixed(2)} [${mot} d=${(v0.d ?? 0).toFixed(1)}] sem contato no 3D (golpes do jogador: ${contatos.filter((k) => k.id === v0.id).map((k) => `${k.g}@${k.t.toFixed(2)}`).join(', ') || 'nenhum'})`); continue; }
      contatos.splice(contatos.indexOf(melhor), 1);
      // LEGACY 5 · F4 — a régua do chute
      if (GESTOS_DE_PE.has(melhor.g)) { const st = gestosPorPartida.get(n) ?? new Set<string>(); st.add(melhor.g); gestosPorPartida.set(n, st); toquesDePe.set(n, (toquesDePe.get(n) ?? 0) + 1); }
      if (v0.tipo === 'chute') {
        const gx = v0.lado === 'home' ? C : 0, foraDaArea = Math.abs(gx - v0.x) > 16.5 || Math.abs(v0.z - L / 2) > 20.16;
        chutesF4.push({ fora: foraDaArea, g: melhor.g });
      }
      if (v0.forca !== undefined) { forcaPorGesto[melhor.g] ??= []; forcaPorGesto[melhor.g]!.push(v0.forca); if (contradiz(melhor.g, v0.forca, v0.tipo === 'chute')) contradicoes.push(`${melhor.g} força ${v0.forca.toFixed(2)}${v0.tipo === "chute" ? " (chute)" : ""} ag ${ultimaForcaAg.get(v0.id) ?? "-"} prep ${melhor.real.toFixed(2)} ${v0.tipo}`); }
      atraso.push(melhor.t - v0.t);
      peNoContato.push(melhor.dist);
      if ((v0.d ?? 0) <= 1) { contatoNaBola2D.push(melhor.dist); preparoNaBola2D.push(melhor.preparo); preparoReal2D.push(melhor.real); }
      if (process.env.DIST && (melhor.dist > 0.1 || (process.env.DIST === "2" && melhor.real < 0.195))) console.log(`DIST ${melhor.g} ${melhor.dist.toFixed(2)} prep ${melhor.preparo.toFixed(2)} d2D ${(v0.d ?? 0).toFixed(2)} ${v0.tipo} aviso ${(v0.aviso ?? -1).toFixed(2)} real ${melhor.real.toFixed(2)} tMenosEm ${v0.emAg} g3d ${v0.g ?? '-'}`);
      (melhor.preparo >= 0.1 ? contatoPreparado : contatoSemPreparo).push(melhor.dist);
      preparo.push(melhor.preparo);
      if (process.env.VER && melhor.dist > 0.6) piores.push(`partida ${n} ${ev.minute}' ${melhor.g} de ${v0.id}: osso a ${melhor.dist.toFixed(2)} m da bola no contato, ${((melhor.t - v0.t) * 1000).toFixed(0)} ms da saída, preparo ${(melhor.preparo * 1000).toFixed(0)} ms`);
    }
    mix.aoGolpe = null;
    noGol = false;
  }
}

const pct = (a: number[], p: number) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]!; };
const f2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '—');
console.log(`\nRÉGUA DO CORPO 3D — ${partidas.length} partidas, ${toques} toques na bola, ${toquesComCorpo} com corpo animado`);
console.log(`C8 toque sem corpo animado ${toques - toquesComCorpo} (${(((toques - toquesComCorpo) / Math.max(1, toques)) * 100).toFixed(1)}%) · corpo chegou < 0,5 s antes do toque ${corpoTarde} (${((corpoTarde / Math.max(1, toquesComCorpo)) * 100).toFixed(1)}%)`);
console.log(`C1 preparo antes do contato   mediana ${f2(pct(preparo, 0.5))} s · com ≥ 0,15 s: ${((preparo.filter((p) => p >= 0.15).length / Math.max(1, preparo.length)) * 100).toFixed(1)}% de ${preparo.length} golpes`);
console.log(`    quem toca a > 2 m da bola (chute fantasma do 2D): ${(((toquesComCorpo - tocouPerto) / Math.max(1, toquesComCorpo)) * 100).toFixed(1)}%`);
{
  const faixa = (a: number, b: number) => fantasmas.filter((f) => f.d > a && f.d <= b).length;
  const porTipo: Record<string, number> = {};
  for (const f of fantasmas) if (f.d > 4) porTipo[f.tipo] = (porTipo[f.tipo] ?? 0) + 1;
  console.log(`    por distância: 2–4 m ${faixa(2, 4)} · 4–8 m ${faixa(4, 8)} · > 8 m ${faixa(8, Infinity)} · > 4 m por tipo ${JSON.stringify(porTipo)}`);
}
console.log(`    NA JOGADA DO GOL: ${toquesNoGol} toques · a > 2 m ${((fantGol.length / Math.max(1, toquesNoGol)) * 100).toFixed(1)}% · > 4 m ${((fantGol.filter((d) => d > 4).length / Math.max(1, toquesNoGol)) * 100).toFixed(1)}% · > 8 m ${fantGol.filter((d) => d > 8).length} · P95 ${f2(pct(fantGol.length ? fantGol : [0], 0.95))} m · por tipo ${JSON.stringify(tiposGol)}`);
console.log(`C2a pé na bola na SAÍDA         P50 ${f2(pct(peNaSaida, 0.5))} m · P95 ${f2(pct(peNaSaida, 0.95))} m`);
console.log(`M2 corpo deitado na curva: P95 ${(pct(deitaLado, 0.95) * 57.3).toFixed(1)}° · máx ${(pct(deitaLado, 1) * 57.3).toFixed(1)}° · quadros > 5° ${((deitaLado.filter((x) => x > 0.087).length / Math.max(1, deitaLado.length)) * 100).toFixed(1)}%`);
console.log('M4 golpes batidos de esquerda (canhotos)', mix.canhotosVistos);
console.log('M3 gestos nossos', JSON.stringify((mix as unknown as { nossos?: unknown }).nossos ?? {}));
console.log(`M1 estátua (golpe armado e parado): ${(estatua / 30).toFixed(1)} s no total · andando a > 2 m/s ${(estatuaAnda / 30).toFixed(1)} s · golpes que voltaram pra corrida ${(mix as unknown as { golpesSoltos?: number }).golpesSoltos ?? 0}`);
console.log(`C5g pé de apoio no golpe de pé   P50 ${(pct(deslizeGolpe, 0.5) * 100).toFixed(1)} cm · P95 ${(pct(deslizeGolpe, 0.95) * 100).toFixed(1)} cm · ≤ 3 cm ${((deslizeGolpe.filter((d) => d <= 0.03).length / Math.max(1, deslizeGolpe.length)) * 100).toFixed(1)}% de ${deslizeGolpe.length} (meta ≤ 3 cm)`);
console.log(`    LEGACY 5 · F3: preparo em tempo de tela (do golpe começar ao contato, com a espera segurando) ≥ 0,2 s, com o 2D na bola: ${(preparoReal2D.filter((x) => x >= 0.195).length / Math.max(1, preparoReal2D.length) * 100).toFixed(1)}% de ${preparoReal2D.length}`);
console.log(`    onde o pé anda (m somados): ${Object.entries(fasesGolpe).map(([k, x]) => `${k} ${x.toFixed(1)}`).join(' · ')}`);
console.log(`    por velocidade do ponto (P50 cm · n): < 1 m/s ${(pct(golpePorVel[0]!, 0.5) * 100).toFixed(1)} · ${golpePorVel[0]!.length} | 1–3 ${(pct(golpePorVel[1]!, 0.5) * 100).toFixed(1)} · ${golpePorVel[1]!.length} | 3–5 ${(pct(golpePorVel[2]!, 0.5) * 100).toFixed(1)} · ${golpePorVel[2]!.length} | > 5 ${(pct(golpePorVel[3]!, 0.5) * 100).toFixed(1)} · ${golpePorVel[3]!.length}`);
console.log(`C2b osso na bola no CONTATO     P50 ${f2(pct(peNoContato, 0.5))} m · P95 ${f2(pct(peNoContato, 0.95))} m`);
const pctAte = (xs: number[], lim: number) => ((xs.filter((d) => d <= lim).length / Math.max(1, xs.length)) * 100).toFixed(1);
{
  const fora = chutesF4.filter((c) => c.fora), foraPasse = fora.filter((c) => DE_PASSE.has(c.g)).length, todosPasse = chutesF4.filter((c) => DE_PASSE.has(c.g)).length;
  const ns = [...gestosPorPartida.values()].map((x) => x.size), com4 = ns.filter((x) => x >= 4).length;
  console.log(`    LEGACY 5 · F4: finalização de fora da área com gesto de passe: ${(foraPasse / Math.max(1, fora.length) * 100).toFixed(1)}% (${foraPasse}/${fora.length}) (meta 0%) · todas as finalizações: ${todosPasse}/${chutesF4.length}`);
  const ricas = [...gestosPorPartida.entries()].filter(([k]) => (toquesDePe.get(k) ?? 0) >= 10).map(([, x]) => x.size), ricas4 = ricas.filter((x) => x >= 4).length;
  console.log(`    LEGACY 5 · F4: ≥ 4 gestos de pé por partida: ${(com4 / Math.max(1, ns.length) * 100).toFixed(0)}% de ${ns.length} · nas partidas com ≥ 10 toques de pé vistos (a régua só vê as jogadas dos gols): ${(ricas4 / Math.max(1, ricas.length) * 100).toFixed(0)}% de ${ricas.length} (meta ≥ 90%) · mediana ${[...ns].sort((a, b) => a - b)[Math.floor(ns.length / 2)] ?? 0}`);
  { const ks = Object.keys(deslizeReacao).sort(); const tudo = ks.flatMap((k) => deslizeReacao[k]!); console.log(`    LEGACY 5 · F6: pé patinando nas reações (por apoio): P50 ${(pct(tudo, 0.5) * 100).toFixed(1)} cm · P95 ${(pct(tudo, 0.95) * 100).toFixed(1)} cm de ${tudo.length}${ks.length ? ' — ' + ks.map((k) => `${k} ${(pct(deslizeReacao[k]!, 0.5) * 100).toFixed(1)}/${(pct(deslizeReacao[k]!, 0.95) * 100).toFixed(1)} cm (${deslizeReacao[k]!.length})`).join(' · ') : ''} (meta P95 ≤ 7 cm, o da locomoção)`); }
  console.log(`    ANIMAÇÕES · onda 2: gestos que o 2D pediu: ${JSON.stringify(Object.fromEntries(gestosEmitidos))}`);
  console.log(`    F8 · bateria do Mixamo: golpes tropeco ${clipesTocados.get('tropeco') ?? 0} · caiCorrendo ${clipesTocados.get('caiCorrendo') ?? 0} · dor ${clipesTocados.get('dor') ?? 0} · laços (s com peso > 0,5): ${Object.entries(tempoDeLaco).map(([k, s]) => `${k} ${s.toFixed(1)}`).join(' · ')}`);
  { const novos = ['noChao', 'tomboRola', 'coxa2', 'trancoParado', 'trancoAndando', 'trancoGiro', 'roleta']; console.log(`    LEGACY 5 · F5: clipes novos tocados: ${novos.map((k) => `${k} ${clipesTocados.get(k) ?? 0}`).join(' · ')} · tombo ${clipesTocados.get('tombo') ?? 0} · coxa ${clipesTocados.get('coxa') ?? 0}`); }
  console.log(`    LEGACY 5 · F4: gesto × força sem contradição: ${contradicoes.length} contradições (meta 0)${contradicoes.length ? ' — ' + contradicoes.slice(0, process.env.GESTOS ? 99 : 6).join(' · ') : ''}`);
  if (process.env.GESTOS) for (const [k, st] of gestosPorPartida) console.log(`GESTOS ${k} toques ${toquesDePe.get(k)} ${[...st].join(",")}`);
  console.log(`    força por gesto (P50 · n): ${Object.entries(forcaPorGesto).map(([g, f]) => `${g} ${pct(f, 0.5).toFixed(2)}·${f.length}`).join(' | ')}`);
}
console.log(`    LEGACY 5 · F3: folga pé–bola ≤ 10 cm (osso a ≤ 21 cm do centro; raio 11 cm): ${pctAte(peNoContato, 0.21)}% de ${peNoContato.length} · com o 2D na bola (≤ 1 m): ${pctAte(contatoNaBola2D, 0.21)}% de ${contatoNaBola2D.length} (meta ≥ 90%) · osso a ≤ 10 cm do centro ${pctAte(peNoContato, 0.1)}%`);
console.log(`    LEGACY 5 · F3: preparo ≥ 0,2 s ${((preparo.filter((x) => x >= 0.195).length / Math.max(1, preparo.length)) * 100).toFixed(1)}% · com o 2D na bola ${((preparoNaBola2D.filter((x) => x >= 0.195).length / Math.max(1, preparoNaBola2D.length)) * 100).toFixed(1)}% (meta ≥ 90%)`);
console.log(`    preparados (≥ 0,1 s)         P50 ${f2(pct(contatoPreparado, 0.5))} m · P75 ${f2(pct(contatoPreparado, 0.75))} m (${contatoPreparado.length}) · sem preparo P50 ${f2(pct(contatoSemPreparo, 0.5))} m (${contatoSemPreparo.length})`);
console.log(`C3 corpo a > 90° da bola        ${((virados / Math.max(1, toquesComCorpo)) * 100).toFixed(1)}% · com quem toca a ≤ 2 m da bola: ${((viradosPerto / Math.max(1, tocouPerto)) * 100).toFixed(1)}% de ${tocouPerto}`);
console.log(`C4 contato do clipe − saída     P5 ${(pct(atraso, 0.05) * 1000).toFixed(0)} ms · P50 ${(pct(atraso, 0.5) * 1000).toFixed(0)} ms · P95 ${(pct(atraso, 0.95) * 1000).toFixed(0)} ms (− = o clipe tocou antes da bola sair)`);
console.log(`   toques sem golpe no 3D       ${semGolpe} (${((semGolpe / Math.max(1, toquesComCorpo)) * 100).toFixed(1)}%) · por motivo ${JSON.stringify(semGolpePor)}`);
console.log(`C5 pé patinando por apoio       P50 ${(pct(deslize, 0.5) * 100).toFixed(1)} cm · P95 ${(pct(deslize, 0.95) * 100).toFixed(1)} cm (${deslize.length} apoios, duração mediana ${f2(pct(duracaoApoio, 0.5))} s; ${saltos} descartados por salto/troca de dono)`);
console.log(`    por velocidade (P50 cm · n): < 1 m/s ${(pct(porVel[0]!, 0.5) * 100).toFixed(1)} · ${porVel[0]!.length} | 1–3 ${(pct(porVel[1]!, 0.5) * 100).toFixed(1)} · ${porVel[1]!.length} | 3–6 ${(pct(porVel[2]!, 0.5) * 100).toFixed(1)} · ${porVel[2]!.length} | > 6 ${(pct(porVel[3]!, 0.5) * 100).toFixed(1)} · ${porVel[3]!.length}`);
const g3 = (a: number[]) => `P50 ${(pct(a, 0.5) * 100).toFixed(1)} · P95 ${(pct(a, 0.95) * 100).toFixed(1)} · ${a.length}`;
if (process.env.POR_LOCO) console.log(`    por clipe de locomoção (P50/P95 cm · n): ${Object.entries(porLoco).sort((a, b) => b[1].length - a[1].length).map(([k, d]) => `${k} ${(pct(d, 0.5) * 100).toFixed(1)}/${(pct(d, 0.95) * 100).toFixed(1)} · ${d.length}`).join(' | ')}`);
console.log(`    por giro da raiz (cm): < 90°/s ${g3(porGiro[0]!)} | 90–270 ${g3(porGiro[1]!)} | > 270 ${g3(porGiro[2]!)} (devagar < 3 m/s ${g3(giroLento)} · rápido ${g3(giroRapido)})`);
console.log(`C7 troca de velocidade entre quadros  P50 ${pct(aceleracoes, 0.5).toFixed(1)} m/s² · P95 ${pct(aceleracoes, 0.95).toFixed(1)} m/s² · > 30 m/s²: ${((aceleracoes.filter((a) => a > 30).length / Math.max(1, aceleracoes.length)) * 100).toFixed(1)}% dos quadros`);
console.log(`C6 mistura                      peso mínimo ${f2(pesoMin)} · quadros < 0,9: ${quadrosPesoBaixo} de ${quadrosCorpo}`);
if (piores.length) console.log(`\npiores:\n  ${piores.slice(0, 25).join('\n  ')}`);
{ const pc = [...mix.pernaCurta].sort((a, b) => a - b); const curta = pc.filter((x) => x > 0.01).length;
  console.log(`R4 perna curta na trava do pé (o tornozelo não chega): > 1 cm em ${((curta / Math.max(1, pc.length)) * 100).toFixed(1)}% de ${pc.length} travas · P99 ${(pct(pc, 0.99) * 100).toFixed(1)} cm · máx ${((pc[pc.length - 1] ?? 0) * 100).toFixed(1)} cm`);
  const mb = mix.maoNaBola; const an = mb.map((x) => x.antes), de = mb.map((x) => x.depois);
  { const d = mb.filter((x) => x.defesa), f = mb.filter((x) => !x.defesa), dd = d.map((x) => x.depois);
    console.log(`R4 DEFESAS (o 2D marcou a defesa): mão na bola no contato P50 ${(pct(dd.length ? dd : [0], 0.5) * 100).toFixed(0)} cm · P90 ${(pct(dd.length ? dd : [0], 0.9) * 100).toFixed(0)} cm · a ≤ 25 cm ${dd.filter((x) => x <= 0.25).length} de ${d.length} (meta ≥ 80%) · chutes pra fora/sem defesa: ${f.length}`);
    if (process.env.VER_MAO) console.log(`    longe: ${d.filter((x) => x.depois > 0.25).map((x) => `${x.g} ${(x.depois * 100).toFixed(0)} [bola x ${x.bx?.toFixed(1)} vx ${x.bvx?.toFixed(1)} · gk x ${x.gx?.toFixed(1)}]`).join(" | ")}`); }
  console.log(`R4 mão do goleiro na bola no contato (${mb.length}): antes P50 ${(pct(an.length ? an : [0], 0.5) * 100).toFixed(0)} cm · depois P50 ${(pct(de.length ? de : [0], 0.5) * 100).toFixed(0)} cm · a ≤ 25 cm: ${an.filter((x) => x <= 0.25).length} → ${de.filter((x) => x <= 0.25).length} · ${mb.map((x) => `${x.g} ${(x.antes * 100).toFixed(0)}→${(x.depois * 100).toFixed(0)}${process.env.VER_MAO ? ` [bola x ${x.bx?.toFixed(1)} vx ${x.bvx?.toFixed(1)} · goleiro x ${x.gx?.toFixed(1)}]` : ''}`).join(', ')}`); }
console.log(`R4 apoios com o corpo devolvendo o atraso: P50 ${(pct(comFreio.length ? comFreio : [0], 0.5) * 100).toFixed(1)} cm · P95 ${(pct(comFreio.length ? comFreio : [0], 0.95) * 100).toFixed(1)} cm (${comFreio.length})`);
console.log(`R4 freio da virada: maior atraso de desenho ${mix.freioMax.toFixed(2)} m · cortadas no teto ${mix.viradasCortadas} · recusadas (não cabiam) ${mix.viradasRecusadas}`);
console.log(`R3 viradas tocadas ${mix.viradas} · esqueletos atualizados ${mix.lodConta.feitos} × pulados ${mix.lodConta.pulados} (${((mix.lodConta.pulados / Math.max(1, mix.lodConta.feitos + mix.lodConta.pulados)) * 100).toFixed(0)}% pulados) · atualizar() por quadro P50 ${pct(msAtualizar, 0.5).toFixed(2)} ms · P95 ${pct(msAtualizar, 0.95).toFixed(2)} ms`);
console.log(`R3 pé DURANTE a virada (apoios no clipe de virada): P50 ${(pct(deslizeVirada.length ? deslizeVirada : [0], 0.5) * 100).toFixed(1)} cm · P95 ${(pct(deslizeVirada.length ? deslizeVirada : [0], 0.95) * 100).toFixed(1)} cm (${deslizeVirada.length} apoios)`);
console.log(`    por clipe (P50/P95 cm · n): ${Object.entries(porVirada).map(([k, v]) => `${k} ${(pct(v, 0.5) * 100).toFixed(1)}/${(pct(v, 0.95) * 100).toFixed(1)} · ${v.length}`).join(' | ')}`);
console.log(`R3 gestos de comportamento: ${JSON.stringify(mix.gestosVistos)}`);
{ const mv = mix.mergulhoVisto; const por: Record<string, number> = {}; for (const m of mv) por[m.g] = (por[m.g] ?? 0) + 1; console.log(`R3 mergulhos do goleiro: ${mv.length} · bola chega em P50 ${pct(mv.map((m) => m.chega), 0.5).toFixed(2)} s (antes o voo começava no quadro do chute, já no contato do clipe) · ${JSON.stringify(por)}`); }
bateria?.fim(process.env.BATERIA_SAIDA);
ambiente?.fim(process.env.AMBIENTE_SAIDA);
