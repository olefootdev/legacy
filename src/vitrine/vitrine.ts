/**
 * VITRINE DE UNIFORMES — página solta (vitrine/index.html, `npm run vitrine:build`) pra ver o tecido e a
 * estampa da camisa e do calção (PLAYER-LAB § 12) nos atletas de verdade: os GENESIS digitalizados sobre o JOHN
 * (o mesmo da partida), as mesmas animações e o MESMO `vestirAtleta`. Os bonecos MakeHuman
 * (atletas/<porte>.gltf) não aparecem aqui: o fundador não quer esses jogadores. Tudo por caminho relativo.
 *   ?comparar=1  sem tecido e sem estampa (o uniforme de antes)     ?caimento=0  a roupa folgada do arquivo
 */
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clone as clonarEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { vestirAtleta, soltarAtleta, type Uniforme } from '@/partida3d/uniforme3d';
import { ESTAMPAS, TECIDOS } from '@/partida3d/tecidoCatalogo';
import { redirecionarClipe } from '@/partida3d/redirecionar';
import { unificarEsqueleto } from '@/partida3d/mixamo3d';
import { fundoDeEstadio, materialDeGrama } from '@/partida3d/cenario3d';
import { animarSemAcumular, bracosDeAtleta, nivelarCabeca, posturaDeAtleta, relaxarMaos } from '@/partida3d/postura';
import { GENESIS } from '@/player-lab/digital/elencoDigital';
import { porteDoJogador, aplicarPorte } from '@/player-lab/digital/corpoDigital';
import { aplicarRostoDigital, carregarRosto, pastaDosRostos, piscarSozinho, tomHex } from '@/player-lab/digital/rostoDigital';

const PASTA = './partida3d/';
const TEXTURAS = `${PASTA}atletas/texturas/`;

pastaDosRostos(`${PASTA}comprado/digital/`);
/** `genesis`: o atleta digitalizado (elencoDigital.ts) que veste o kit; o porte e o número vêm dele. */
interface Ficha { nome: string; genesis: string; kit: Uniforme }

// Oito uniformes: cada estampa aparece uma vez, os três tecidos se revezam. Cores e marcas próprias da Olefoot.
const ELENCO: Ficha[] = [
  { nome: 'Rua', genesis: '001', kit: { camisa: '#f2e61e', camisa2: '#0d0d0c', padrao: 'listras', calcao: '#0d0d0c', calcao2: '#f2e61e', meiao: '#f2e61e', detalhe: '#0d0d0c', contorno: '#eee9df', numero: 10, nome: 'RUA', sigla: 'OLE', patrocinador: 'OLEFOOT', tecido: 'dryfit', estampa: 'torcida' } },
  { nome: 'Gala', genesis: '010', kit: { camisa: '#f2f1ee', camisa2: '#b5162f', camisa3: '#1b2a5c', padrao: 'paineis', calcao: '#f2f1ee', calcao2: '#b5162f', meiao: '#f2f1ee', detalhe: '#c9a35e', contorno: '#1b2a5c', numero: 4, nome: 'GALA', sigla: 'OLE', tecido: 'dryfit', estampa: 'pinstripe', corEstampa: '#1b2a5c', estampaForca: 0.6 } },
  { nome: 'Brasa', genesis: '007', kit: { camisa: '#b3121b', padrao: 'liso', calcao: '#1a1d24', calcao2: '#b3121b', meiao: '#b3121b', detalhe: '#f4f1ea', contorno: '#1a1d24', numero: 7, nome: 'BRASA', sigla: 'OLE', tecido: 'dryfit', estampa: 'degrade', corEstampa: '#3a0508' } },
  { nome: 'Noite', genesis: '045', kit: { camisa: '#0b3d91', padrao: 'liso', calcao: '#f4f1ea', calcao2: '#0b3d91', meiao: '#0b3d91', detalhe: '#f4f1ea', contorno: '#0b3d91', numero: 5, nome: 'NOITE', sigla: 'OLE', gola: 'redonda', tecido: 'piquet', estampa: 'geometrico' } },
  { nome: 'Mata', genesis: '012', kit: { camisa: '#0e7a3a', padrao: 'liso', calcao: '#0e7a3a', calcao2: '#f4f1ea', meiao: '#f4f1ea', detalhe: '#f4f1ea', contorno: '#0d2a18', numero: 8, nome: 'MATA', sigla: 'OLE', tecido: 'microfibra', estampa: 'ondas' } },
  { nome: 'Vinho', genesis: '019', kit: { camisa: '#7a1f2b', camisa2: '#c9a13b', padrao: 'faixa', calcao: '#7a1f2b', calcao2: '#c9a13b', meiao: '#7a1f2b', detalhe: '#c9a13b', contorno: '#2a0a0e', numero: 11, nome: 'VINHO', sigla: 'OLE', tecido: 'dryfit', estampa: 'xadrez', estampaForca: 0.7, estampaCalcao: false } },
  { nome: 'Céu', genesis: '016', kit: { camisa: '#6fa8dc', padrao: 'liso', calcao: '#f4f1ea', calcao2: '#6fa8dc', meiao: '#f4f1ea', detalhe: '#1a1d24', contorno: '#f4f1ea', numero: 9, nome: 'CEU', sigla: 'OLE', capitao: true, tecido: 'dryfit', estampa: 'listras-finas' } },
  { nome: 'Muralha', genesis: '032', kit: { camisa: '#16181d', camisa2: '#16181d', camisa3: '#e8731c', padrao: 'liso', calcao: '#16181d', calcao2: '#e8731c', meiao: '#16181d', listrasMeiao: ['#e8731c', '#e8731c'], detalhe: '#e8731c', contorno: '#000000', luva: '#f2f2f2', numero: 1, nome: 'MURALHA', sigla: 'OLE', tecido: 'piquet', estampa: 'degrade-diagonal', corEstampa: '#e8731c', estampaForca: 0.8 } },
];
const ESPACO = 1.0;
const nomeTecido = (t?: string) => TECIDOS.find((x) => x.id === t)?.nome ?? 'Clássico';
const nomeEstampa = (e?: string) => ESTAMPAS.find((x) => x.id === e)?.nome ?? 'Sem estampa';

const host = document.getElementById('palco')!;
const estado = document.getElementById('estado')!;
const r = new THREE.WebGLRenderer({ antialias: true });
r.setPixelRatio(Math.min(devicePixelRatio, 2));
r.outputColorSpace = THREE.SRGBColorSpace;
r.toneMapping = THREE.ACESFilmicToneMapping;
r.toneMappingExposure = 1.05;
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(r.domElement);

const cena = new THREE.Scene();
cena.background = fundoDeEstadio();
const pm = new THREE.PMREMGenerator(r);
cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
cena.environmentIntensity = 0.45;
cena.add(new THREE.HemisphereLight(0xdfe8f5, 0x24331c, 0.35));
const sol = new THREE.DirectionalLight(0xfff6ea, 2.6);
sol.position.set(3.5, 7, 6);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
Object.assign(sol.shadow.camera, { left: -5, right: 5, top: 3, bottom: -1, near: 1, far: 20 });
cena.add(sol);
for (const [x, z] of [[-6, -5], [6, -6]] as const) { const c = new THREE.DirectionalLight(0xbcd3ff, 1.5); c.position.set(x, 5, z); cena.add(c); }
const chao = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), materialDeGrama(60));
chao.receiveShadow = true;
cena.add(chao);

const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
const ctl = new OrbitControls(cam, r.domElement);
ctl.enableDamping = true; ctl.minDistance = 0.35; ctl.maxDistance = 40; ctl.maxPolarAngle = Math.PI * 0.495;

interface Atleta { raiz: THREE.Object3D; mixer: THREE.AnimationMixer; acoes: Map<string, THREE.AnimationAction>; ficha: Ficha }
const atletas: Atleta[] = [];
let clipe = 'parado';
let girar = false;
let comparar = false;
let foco: number | null = null;

// ── vistas ──────────────────────────────────────────────────────────────────────────────
type Vista = 'elenco' | 'perto' | 'tecido' | 'costas' | 'calcao' | 'jogo';
let vista: Vista = 'elenco';
const VISTAS: { id: Vista; rotulo: string }[] = [
  { id: 'elenco', rotulo: 'Elenco' }, { id: 'perto', rotulo: 'Peito' }, { id: 'tecido', rotulo: 'Tecido (bem perto)' }, { id: 'costas', rotulo: 'Costas' }, { id: 'calcao', rotulo: 'Calção' }, { id: 'jogo', rotulo: 'Distância de jogo' },
];
const xDe = (i: number) => (i - (ELENCO.length - 1) / 2) * ESPACO;
function mirar(): void {
  const i = foco ?? 0;
  const x = foco === null && vista === 'elenco' ? 0 : xDe(i);
  const k = GENESIS.find((g) => g.id === ELENCO[i]!.genesis)?.gol ? 1.05 : 1;
  const p = {
    elenco: { alvo: [0, 0.95, 0], pos: [0, 1.5, 10.5] },
    perto: { alvo: [x, 1.28 * k, 0], pos: [x + 0.3, 1.38 * k, 1.05] },
    tecido: { alvo: [x + 0.04, 1.3 * k, 0.1], pos: [x + 0.12, 1.34 * k, 0.48] },
    costas: { alvo: [x, 1.25 * k, 0], pos: [x - 0.25, 1.4 * k, -1.15] },
    calcao: { alvo: [x, 0.82 * k, 0], pos: [x + 0.3, 0.95 * k, 1.1] },
    jogo: { alvo: [0, 0.9, 0], pos: [6, 8, 19] },
  }[vista];
  ctl.target.set(p.alvo[0]!, p.alvo[1]!, p.alvo[2]!);
  cam.position.set(p.pos[0]!, p.pos[1]!, p.pos[2]!);
  ctl.update();
  desenharBotoes();
}

// Comparar = recarregar sem tecido/estampa: vestir de novo um Genesis por cima do rosto digital trocaria a pele dele.
const COMPARAR = new URLSearchParams(location.search).get('comparar') === '1';
comparar = COMPARAR;
void soltarAtleta;

function tocar(n: string): void {
  clipe = n;
  for (const a of atletas) {
    const nova = a.acoes.get(n);
    if (!nova) continue;
    for (const [k, ac] of a.acoes) if (k !== n) ac.fadeOut(0.25);
    nova.reset().setEffectiveWeight(1).fadeIn(0.25).play();
  }
  desenharBotoes();
}

// ── interface ───────────────────────────────────────────────────────────────────────────
const elVistas = document.getElementById('vistas')!, elClipes = document.getElementById('clipes')!, elFichas = document.getElementById('fichas')!;
const CLIPES: [string, string][] = [['parado', 'Parado'], ['corrida', 'Correndo'], ['comemora', 'Comemorando']];
function botao(rotulo: string, ativo: boolean, acao: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = rotulo; b.setAttribute('aria-pressed', String(ativo)); b.onclick = acao;
  return b;
}
function desenharBotoes(): void {
  elVistas.replaceChildren(...VISTAS.map((v) => botao(v.rotulo, vista === v.id, () => { vista = v.id; if (v.id !== 'elenco' && v.id !== 'jogo' && foco === null) foco = 0; mirar(); })));
  elClipes.replaceChildren(...CLIPES.map(([id, rot]) => botao(rot, clipe === id, () => tocar(id))));
  for (const [i, el] of [...elFichas.children].entries()) el.setAttribute('aria-pressed', String(foco === i));
  document.getElementById('comparar')!.setAttribute('aria-pressed', String(comparar));
  document.getElementById('girar')!.setAttribute('aria-pressed', String(girar));
}
ELENCO.forEach((f, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ficha';
  const cores = [f.kit.camisa, f.kit.camisa2, f.kit.calcao, f.kit.corEstampa].filter((c, j, a): c is string => !!c && a.indexOf(c) === j);
  const amostra = document.createElement('div'); amostra.className = 'amostra';
  for (const c of cores) { const s = document.createElement('i'); s.style.background = c; amostra.append(s); }
  const t = document.createElement('b'); t.textContent = `${f.kit.numero} · ${f.nome}`;
  const d1 = document.createElement('span'); d1.textContent = `${nomeTecido(f.kit.tecido)} · ${nomeEstampa(f.kit.estampa)}`;
  const d2 = document.createElement('span'); d2.textContent = f.kit.corEstampa ? 'estampa em cor própria' : 'estampa no tom da camisa';
  b.append(amostra, t, d1, d2);
  b.onclick = () => { foco = i; if (vista === 'elenco' || vista === 'jogo') vista = 'perto'; mirar(); };
  elFichas.append(b);
});
document.getElementById('comparar')!.onclick = () => { const q = new URLSearchParams(location.search); if (comparar) q.delete('comparar'); else q.set('comparar', '1'); location.search = q.toString(); };
document.getElementById('girar')!.onclick = () => { girar = !girar; desenharBotoes(); };
desenharBotoes();

// ── carga ───────────────────────────────────────────────────────────────────────────────
const ld = new GLTFLoader();
const bases = new Map<string, Promise<GLTF>>();
const base = (gol: boolean) => { const p = `${PASTA}comprado/${gol ? 'jogador01_goleiro' : 'jogador01'}.glb`; let g = bases.get(p); if (!g) { g = ld.loadAsync(p); bases.set(p, g); } return g; };
let bytes = 0;
THREE.DefaultLoadingManager.onProgress = (_u, feitos, total) => { estado.textContent = `Carregando atletas… ${feitos} de ${total} arquivos`; };

(async () => {
  const t0 = performance.now();
  const xbot = await ld.loadAsync(`${PASTA}jogador.glb`);
  const gen = ELENCO.map((f) => GENESIS.find((g) => g.id === f.genesis)!);
  const [gs, rostos] = await Promise.all([Promise.all(gen.map((g) => base(!!g.gol))), Promise.all(gen.map((g) => carregarRosto(g.id)))]);
  for (const [i, f] of ELENCO.entries()) {
    const raiz = clonarEsqueleto(gs[i]!.scene) as THREE.Group;
    unificarEsqueleto(raiz);
    raiz.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.frustumCulled = false; });
    const rosto = rostos[i]!;
    // o mesmo caminho da partida: veste o kit, depois rosto digital e o porte do Genesis
    vestirAtleta(raiz, { ...f.kit, pastaTexturas: TEXTURAS, tomPele: tomHex(rosto), cabelo: 'careca', barba: 0, ...(comparar ? { tecido: undefined, estampa: undefined } : {}) });
    aplicarRostoDigital(raiz, rosto);
    aplicarPorte(raiz, porteDoJogador(gen[i]!.id, gen[i]!.porte));
    raiz.position.x = xDe(i);
    raiz.rotation.y = (i % 2 ? -1 : 1) * 0.08;
    cena.add(raiz);
    const mixer = new THREE.AnimationMixer(raiz);
    const acoes = new Map<string, THREE.AnimationAction>();
    for (const c of xbot.animations) if (CLIPES.some(([id]) => id === c.name)) acoes.set(c.name, mixer.clipAction(redirecionarClipe(c, xbot.scene, raiz)));
    atletas.push({ raiz, mixer, acoes, ficha: f });
  }
  tocar('parado');
  // cada um num tempo diferente do clipe: o elenco não respira junto
  atletas.forEach((a, i) => a.mixer.update(i * 0.37));
  THREE.DefaultLoadingManager.onProgress = () => {};
  estado.textContent = `${atletas.length} atletas prontos em ${((performance.now() - t0) / 1000).toFixed(1)} s · arraste pra girar a câmera, role pra aproximar`;
  (window as unknown as { __vitrine?: unknown }).__vitrine = { pronto: true, atletas: atletas.length, bytes };
})().catch((e) => { estado.textContent = `Erro ao carregar: ${(e as Error).message}`; (window as unknown as { __vitrine?: unknown }).__vitrine = { erro: String(e) }; });

mirar();

// ── laço ────────────────────────────────────────────────────────────────────────────────
let antes = performance.now();
let quadros = 0, tQuadros = performance.now();
function laco(agora: number): void {
  const dt = Math.min(0.05, (agora - antes) / 1000);
  antes = agora;
  for (const a of atletas) {
    animarSemAcumular(a.raiz, a.mixer, dt);
    relaxarMaos(a.raiz);
    if (clipe === 'parado') { posturaDeAtleta(a.raiz); bracosDeAtleta(a.raiz, 0.9, 0.6); nivelarCabeca(a.raiz, 0.02, 1, 1); }
    piscarSozinho(a.raiz, agora / 1000, atletas.indexOf(a) + 1);
    // correndo no lugar: a raiz não anda
    a.raiz.position.z = 0;
  }
  if (girar) { const v = cam.position.clone().sub(ctl.target); v.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.35); cam.position.copy(ctl.target).add(v); }
  ctl.update();
  const w = host.clientWidth, h = host.clientHeight;
  if (r.domElement.width !== Math.floor(w * r.getPixelRatio()) || r.domElement.height !== Math.floor(h * r.getPixelRatio())) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  r.render(cena, cam);
  quadros++;
  if (agora - tQuadros > 1000) { (window as unknown as { __fps?: number }).__fps = Math.round((quadros * 1000) / (agora - tQuadros)); quadros = 0; tQuadros = agora; }
  requestAnimationFrame(laco);
}
requestAnimationFrame(laco);
