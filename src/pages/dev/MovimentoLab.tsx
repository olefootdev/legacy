/**
 * /dev/movimento — OS MOVIMENTOS, antes × depois ao vivo e no mesmo instante (só DEV). Plano: docs/PLANO-MOVIMENTO-2.md.
 * ?v=<cena> · ?so=1 = um quadro só · &antes=1 = como era · &parado=2.4 = congela nesse segundo · &limpo=1
 */
import { usarContatoAntigo } from '@/partida3d/clipesMixamo';
import { torcao, virilha } from '@/partida3d/corpoAtleta';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';
import type { Ficha } from '@/partidaViva/tipos';
import { Mixamo3D } from '@/partida3d/mixamo3d';
import { FAIXAS_MOVIMENTO, validarDna, type MovimentoDna, type PlayerDNA } from '@/player-lab/types/dna';
import { repositorio } from '@/player-lab/player-library/banco';
import { ALTURA_DO_MENU } from './MenuDosLabs';
import { desligarDigitais, ligarDigitaisDoLab } from './digitaisDoLab';

const DT = 1 / 60;
const ficha = (id: string, slot = 'mc1', fadiga = 15): Ficha => ({ id, nome: id, iniciais: id.slice(0, 2), lado: id.startsWith('home') ? 'home' : 'away', slot, rosto: null, fadiga, velocidade: 72 });
type P = { x: number; z: number };
/** O que a cena diz num instante: onde está cada um, a bola e os próximos toques. */
interface Roteiro {
  nome: string; etapa: string; oque: string; dur: number; quem: Ficha[];
  anda: (i: number, t: number) => P;
  bola?: (t: number, anda: (i: number, t: number) => P) => { x: number; z: number; h: number };
  toques?: { em: number; quem: number; g: 'passe' | 'chute' | 'cabeceio'; x1: number; z1: number; forca: number; chute?: boolean; /** a agenda promete nesta hora (a bola atrasa até `em`) */ promete?: number }[];
  gestos?: { em: number; quem: number; g: string }[];
  dono?: (t: number) => number | null; recebe?: number;
  cam: { d: number; a: number; lado: number; quem?: number };
}
const M = { x: 52.5, z: 34 };
/** Caminho por distância: acelera, mantém e freia sem tranco. */
const suave = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
const integra = (v: (t: number) => number) => { const T: number[] = [0]; for (let i = 1; i < 2400; i++) T.push(T[i - 1]! + v(i * DT) * DT); return (t: number) => T[Math.max(0, Math.min(2399, Math.round(t / DT)))]!; };
const curvaS = (() => { const X: number[] = [0], Z: number[] = [0]; for (let i = 1; i < 2400; i++) { const t = i * DT, r = 0.95 * Math.sin((t * Math.PI * 2) / 3.2); X.push(X[i - 1]! + Math.cos(r) * 6.2 * DT); Z.push(Z[i - 1]! + Math.sin(r) * 6.2 * DT); } return (t: number) => { const i = Math.max(0, Math.min(2399, Math.round(t / DT))); return { x: X[i]!, z: Z[i]! }; }; })();
const pique = integra((t) => (t < 0.6 ? 0 : t < 2.8 ? 7.4 * suave((t - 0.6) / 0.9) : t < 3.5 ? 7.4 * (1 - suave((t - 2.8) / 0.7)) : t < 4.3 ? 0 : 5 * suave((t - 4.3) / 0.8)));
const corre = integra((t) => 5.6 * suave(t / 0.6) * (t > 3.2 ? 1 - 0.8 * suave((t - 3.2) / 1) : 1));
const pique7 = integra((t) => 7.2 * suave(t / 0.9));
const trote = integra((t) => (t < 4 ? 3.4 : t < 8 ? 6.2 : 1.5));

const passinho = integra((t) => 1.6 * (1 - 0.7 * suave((t - 1.8) / 0.6))), trotinho = integra((t) => 3 * suave(t / 0.5));
const TRIVELEIRO = 'home-9';
export const CENAS: Record<string, Roteiro> = {
  chute: {
    nome: 'Chute correndo', etapa: '1', oque: 'O pé de apoio planta ao lado da bola e fica, em vez de escorregar.', dur: 5, quem: [ficha('home-10', 'ata')],
    anda: (_i, t) => ({ x: M.x - 11 + corre(t), z: M.z }),
    bola: (t, a) => { const k = a(0, 2.2); return t < 2.2 ? { x: k.x + 0.55, z: k.z + 0.12, h: 0 } : { x: k.x + 0.55 + (t - 2.2) * 20, z: k.z + 0.12, h: Math.max(0, (t - 2.2) * 4 - (t - 2.2) ** 2 * 3) }; },
    toques: [{ em: 2.2, quem: 0, g: 'chute', x1: M.x + 25, z1: M.z, forca: 0.85, chute: true }], cam: { d: 5.2, a: 1.05, lado: 1 },
  },
  espera: {
    nome: 'A bola atrasou', etapa: '1', oque: 'Ele não fica mais congelado com a perna no ar: segue correndo e bate quando a bola chega.', dur: 5, quem: [ficha('home-7', 'mc2')],
    anda: (_i, t) => ({ x: M.x - 11 + corre(t), z: M.z }),
    bola: (t, a) => { const k = a(0, 2.7); const x0 = k.x + 0.5, u = Math.max(0, 2.7 - t); return t < 2.7 ? { x: x0 + u * 9, z: k.z + 0.1 + u * 5, h: 0 } : { x: x0 - 2 * (t - 2.7), z: k.z + 0.1 - (t - 2.7) * 14, h: 0 }; },
    toques: [{ em: 2.7, promete: 1.7, quem: 0, g: 'passe', x1: M.x - 2, z1: M.z - 18, forca: 0.4 }], cam: { d: 5.2, a: 1.05, lado: 1 },
  },
  curva: {
    nome: 'Curva correndo', etapa: '2', oque: 'O corpo inteiro deita para dentro da curva.', dur: 9.6, quem: [ficha('home-7', 'mc2')],
    anda: (_i, t) => { const p = curvaS(t); return { x: M.x - 20 + p.x, z: M.z + p.z - 5 }; }, cam: { d: 6, a: 0.12, lado: 0 },
  },
  freada: {
    nome: 'Arrancada e freada', etapa: '2', oque: 'Cai para a frente ao arrancar, senta o quadril ao frear.', dur: 6, quem: [ficha('home-10', 'ata')],
    anda: (_i, t) => ({ x: M.x - 10 + pique(t), z: M.z }), cam: { d: 6, a: 0.8, lado: 1 },
  },
  canhoto: {
    nome: 'Canhoto', etapa: 'F1', oque: 'O mesmo chute, espelhado: quem é canhoto bate de esquerda.', dur: 5, quem: [{ ...ficha('home-10', 'ata'), canhoto: true }],
    anda: (_i, t) => ({ x: M.x - 11 + corre(t), z: M.z }),
    bola: (t, a) => { const k = a(0, 2.2); return t < 2.2 ? { x: k.x + 0.55, z: k.z - 0.12, h: 0 } : { x: k.x + 0.55 + (t - 2.2) * 20, z: k.z - 0.12, h: Math.max(0, (t - 2.2) * 4 - (t - 2.2) ** 2 * 3) }; },
    toques: [{ em: 2.2, quem: 0, g: 'chute', x1: M.x + 25, z1: M.z, forca: 0.85, chute: true }], cam: { d: 5.2, a: 1.05, lado: 1 },
  },
  chapa: {
    nome: 'Passe de chapa', etapa: '5', oque: 'O quadril abre e a parte de dentro do pé vira para a bola.', dur: 4, quem: [ficha('home-7', 'mc2')],
    anda: (_i, t) => ({ x: M.x - 4 + passinho(t), z: M.z }),
    bola: (t, a) => { const k = a(0, 1.8); return t < 1.8 ? { x: k.x + 0.5, z: k.z + 0.1, h: 0 } : { x: k.x + 0.5 + (t - 1.8) * 9, z: k.z + 0.1, h: 0 }; },
    toques: [{ em: 1.8, quem: 0, g: 'passe', x1: M.x + 10, z1: M.z, forca: 0.3 }], cam: { d: 4, a: 0.35, lado: 1 },
  },
  trivela: {
    nome: 'Trivela', etapa: '5', oque: 'Alguns jogadores batem com o lado de fora do pé.', dur: 5, quem: [ficha(TRIVELEIRO, 'mc2')],
    anda: (_i, t) => ({ x: M.x - 11 + corre(t), z: M.z }),
    bola: (t, a) => { const k = a(0, 2.2); return t < 2.2 ? { x: k.x + 0.55, z: k.z + 0.12, h: 0 } : { x: k.x + 0.55 + (t - 2.2) * 18, z: k.z + 0.12 + (t - 2.2) ** 2 * 6, h: Math.max(0, (t - 2.2) * 5 - (t - 2.2) ** 2 * 4) }; },
    toques: [{ em: 2.2, quem: 0, g: 'chute', x1: M.x + 25, z1: M.z, forca: 0.8, chute: true }], cam: { d: 4.4, a: 0.35, lado: 1 },
  },
  proteger: {
    nome: 'Proteger a bola', etapa: '5', oque: 'O braço abre e o corpo entra entre a bola e o rival.', dur: 6, quem: [ficha('home-10', 'ata'), ficha('away-3', 'zag1')],
    anda: (i, t) => { const x = M.x - 6 + trotinho(t); return i === 0 ? { x, z: M.z } : { x: x - 0.35, z: M.z + 0.95 + 2.6 * (1 - suave((t - 0.6) / 1.2)) + 2.4 * suave((t - 4.6) / 1) }; },
    bola: (t, a) => { const k = a(0, t); return { x: k.x + 0.75 + 0.12 * Math.sin(t * 7), z: k.z - 0.22, h: 0 }; }, dono: () => 0, cam: { d: 5, a: 0.5, lado: 1 },
  },
  finta: {
    nome: 'Finta de corpo', etapa: '5', oque: 'Joga o ombro para um lado e sai para o outro.', dur: 4.5, quem: [ficha('home-8', 'mc2'), ficha('away-3', 'zag1')],
    anda: (i, t) => { const x = M.x - 10 + trotinho(t) * 1.35; return i === 0 ? { x, z: M.z - 1.1 * suave((t - 1.9) / 0.7) } : { x: M.x - 10 + trotinho(1.6) * 1.35 + 3.1 - 0.4 * suave(t / 1.5), z: M.z + 0.25 + 0.6 * suave((t - 1.75) / 0.5) }; },
    bola: (t, a) => { const k = a(0, t); return { x: k.x + 0.7 + 0.1 * Math.sin(t * 8), z: k.z + 0.1, h: 0 }; }, dono: () => 0, cam: { d: 6, a: 0.15, lado: 1 },
  },
  olhar: {
    nome: 'Olhar e equilíbrio', etapa: '6', oque: 'Confere as costas antes de a bola chegar e abre os braços depois de bater.', dur: 5.5, quem: [ficha('home-7', 'mc2'), ficha('away-3', 'zag1')],
    anda: (i, t) => (i === 0 ? { x: M.x - 2 + 0.5 * t, z: M.z } : { x: M.x - 6 + 0.55 * t, z: M.z + 2.4 }),
    bola: (t, a) => { const k = a(0, 3.4); return t < 3.4 ? { x: k.x + 0.5 + (3.4 - t) * 8, z: k.z + 0.1 - (3.4 - t) * 3, h: 0 } : { x: k.x + 0.5 + (t - 3.4) * 16, z: k.z + 0.1, h: 0 }; },
    toques: [{ em: 3.4, quem: 0, g: 'passe', x1: M.x + 22, z1: M.z, forca: 0.75 }], recebe: 0, cam: { d: 5, a: 0.3, lado: 1 },
  },
  ajuste: {
    nome: 'Ajustar', etapa: 'F5', oque: 'O da frente corre com o jeito dos controles; o de trás, com o jeito que o porte e a posição dão.', dur: 11, quem: [ficha('home-1', 'mc1'), ficha('home-9', 'mc1')],
    anda: (i, t) => ({ x: M.x - 25 + trote(t), z: M.z + (i ? -1.5 : 0.6) }), cam: { d: 6.2, a: 0.75, lado: 1, quem: 0 },
  },
  atravessa: {
    nome: 'Corpo não atravessa', etapa: 'B', oque: 'No pique, a mão não entra mais na camisa e o pé não afunda no gramado. O de trás vai no trote.', dur: 9, quem: [ficha('home-7', 'ata'), ficha('home-9', 'mc1')],
    anda: (i, t) => ({ x: M.x - 30 + (i ? trotinho(t) : pique7(t)), z: M.z + i * 1.6 }), cam: { d: 3.6, a: 0.22, lado: 0, quem: 0 },
  },
  segura: {
    nome: 'Bola presa', etapa: 'B', oque: 'O goleiro segura a bola na frente do peito; antes, ela ficava dentro dele.', dur: 4, quem: [ficha('home-1', 'gol')],
    anda: () => ({ x: 6, z: M.z }), bola: (t, a) => { const k = a(0, t); return { x: k.x, z: k.z, h: 0.95 }; }, dono: () => 0, cam: { d: 3.2, a: 1.25, lado: 1 },
  },
  jeito: {
    nome: 'Cada um corre do seu jeito', etapa: '4', oque: 'Passada, tronco e braços mudam com o porte e o cansaço. O terceiro está esgotado.', dur: 11, quem: [ficha('home-1', 'ata'), ficha('home-9', 'zag1'), ficha('home-6', 'mc1', 92)],
    anda: (i, t) => ({ x: M.x - 25 + trote(t), z: M.z + (i - 1) * 1.35 }), cam: { d: 8.6, a: 0.5, lado: 1, quem: 1 },
  },
};

export function MovimentoSo({ v, antes, parado }: { v: string; antes: boolean; parado: number | null }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!, R = CENAS[v] ?? CENAS.chute!;
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.85; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(r.domElement);
    const cena = new THREE.Scene(); cena.background = new THREE.Color('#0d131c'); cena.fog = new THREE.Fog('#0d131c', 22, 60);
    const pm = new THREE.PMREMGenerator(r); cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; cena.environmentIntensity = 0.45;
    cena.add(new THREE.HemisphereLight(0xdfe8f5, 0x24331c, 0.35));
    const sol = new THREE.DirectionalLight(0xfff6ea, 2.6); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
    Object.assign(sol.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); cena.add(sol, sol.target);
    for (const [x, z] of [[-6, -5], [6, -6]] as const) { const c = new THREE.DirectionalLight(0xbcd3ff, 1.4); c.position.set(x, 5, z); cena.add(c); }
    // grama em faixas de 1 m com quadrícula: dá pra ver se o pé escorrega
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d')!;
    g.fillStyle = '#2f6b36'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#347540'; g.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${20 + (i % 5) * 9},${70 + (i % 7) * 10},30,.35)`; g.fillRect((i * 97) % 256, (i * 57 + ((i * i) % 31)) % 256, 1, 4); }
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256);
    const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(60, 60); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.95 })); chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; cena.add(chao);
    const bolaM = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 24), new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.4 })); bolaM.castShadow = true; bolaM.visible = !!R.bola; cena.add(bolaM);
    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 120);
    const mede = () => { const w = el.clientWidth || 600, h = el.clientHeight || 500; r.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }; mede();
    window.addEventListener('resize', mede);
    const mix = new Mixamo3D(cena, { home: { camisa: '#f2c61e', calcao: '#16181d' }, away: { camisa: '#1f4fbf', calcao: '#ffffff' } } as never, 10);
    mix.olho = { camera: cam, alturaPx: () => r.domElement.height };
    if (antes) { torcao.ligada = false; virilha.ligada = false; usarContatoAntigo(); }
    if (antes) Object.assign(mix, { semEsperaNova: true, semPlantio: true, semDeitar: true, semJeito: true, semGestoProprio: true, semVida: true, semCanhoto: true,
      semBracoFora: true, semMaoNaCoxa: true, semPernasSeparadas: true, semPiso: true, semPisoDoCorpo: true, semPassoCurto: true, semGiroSuave: true, semPassadaInteira: true, semColuna: true, semJoelhoFrente: true, semTornozelo: true, semRecuoDaBola: true, semPalcoSolido: true, semOmbro: true, semTravaLonge: true, semJoelhoContorna: true, semBolaNaFrente: true });
    (window as unknown as { __mov?: unknown }).__mov = { mix, cam, cena };
    // a tela de ajuste manda o jeito por mensagem (o quadro é embutido): vale na hora no jogador da frente
    const ouvir = (ev: MessageEvent) => { const d = ev.data as { tipo?: string; jeito?: Record<string, number>; canhoto?: boolean } | null; if (d?.tipo !== 'jeito') return; mix.jeitoFixo.set(R.quem[0]!.id, d.jeito ?? {}); R.quem[0]!.canhoto = !!d.canhoto; };
    window.addEventListener('message', ouvir); window.parent?.postMessage({ tipo: 'jeito-pronto' }, window.location.origin);
    let t = 0, seq = 1, vivo = true, raf = 0; const alvo = new THREE.Vector3();
    const quadro = (): QuadroDoPalco => {
      const js = R.quem.map((f, i) => { const p = R.anda(i, t), a = R.anda(i, Math.max(0, t - DT)); return { f, x: p.x, z: p.z, vx: t > 0 ? (p.x - a.x) / DT : 0, vz: t > 0 ? (p.z - a.z) / DT : 0, apagado: false }; });
      const b = R.bola?.(t, R.anda) ?? { x: js[0]!.x + 14, z: js[0]!.z, h: 0 };
      const tq = R.toques?.filter((k) => t >= k.em).at(-1), d = R.dono?.(t) ?? null;
      const gs = (R.gestos ?? []).map((k, i) => ({ k, i })).filter(({ k }) => t >= k.em && t < k.em + 0.1).map(({ k, i }) => ({ seq: seq * 1000 + i, id: R.quem[k.quem]!.id, g: k.g as never }));
      return {
        jogadores: js, bola: b, rastro: [], dono: d === null ? null : R.quem[d]!, camera: { x: js[0]!.x, z: js[0]!.z, zoom: 1 }, cinema: false, passe: null, arcos: [], trilhaDoMatador: [], fitas: [], t, gestos: gs, recebe: R.recebe !== undefined && R.toques && t < R.toques[0]!.em ? { id: R.quem[R.recebe]!.id, x: js[R.recebe]!.x, z: js[R.recebe]!.z } : null,
        toque: tq ? { seq: seq * 100 + R.toques!.indexOf(tq), id: R.quem[tq.quem]!.id, x: b.x, z: b.z, x1: tq.x1, z1: tq.z1, forca: tq.forca, chute: !!tq.chute } : { seq: seq * 100 - 1, id: null, x: b.x, z: b.z },
        agenda: (R.toques ?? []).filter((k) => t < k.em && t > (k.promete ?? k.em) - 1.2).map((k) => ({ id: R.quem[k.quem]!.id, em: (t > k.em - 0.45 ? k.em : k.promete ?? k.em) + 0.1, g: k.g, x: b.x, z: b.z, certo: true, forca: k.forca })),
      } as QuadroDoPalco;
    };
    const passo = () => { const q = quadro(); mix.atualizar(q, DT); bolaM.position.set(q.bola.x - 52.5, q.bola.h + 0.11, q.bola.z - 34); if (mix.bolaPresa) bolaM.position.lerp(new THREE.Vector3(mix.bolaPresa.x, mix.bolaPresa.y, mix.bolaPresa.z), mix.bolaPresa.peso); t += DT; if (t >= R.dur) { t = 0; seq++; } };
    const olha = (k: number) => {
      const p = R.anda(R.cam.quem ?? 0, t); alvo.lerp(new THREE.Vector3(p.x - 52.5, 0.95, p.z - 34), k);
      const a = R.cam.a; cam.position.set(alvo.x + Math.cos(a) * R.cam.d, 1.5, alvo.z + Math.sin(a) * R.cam.d); cam.lookAt(alvo);
      sol.position.set(alvo.x + 3.5, 8, alvo.z + 4); sol.target.position.copy(alvo);
    };
    void mix.carregar().then(() => {
      if (!vivo) return;
      if (parado !== null) {
        while (t < parado) passo();
        olha(1); document.title = 'pronto';
        const so1 = () => { if (!vivo) return; r.render(cena, cam); raf = requestAnimationFrame(so1); }; so1(); return;
      }
      let ultimo = -1;
      const loop = () => {
        if (!vivo) return;
        const agora = (Date.now() / 1000) % R.dur;   // (os dois quadros da página seguem o mesmo relógio)
        if (ultimo < 0) while (Math.abs(t - agora) > DT * 1.5) passo();
        let n = 0; while (n++ < 12 && ((agora - t + R.dur) % R.dur) > DT && ((agora - t + R.dur) % R.dur) < R.dur / 2) { const a0 = t; passo(); if (t < a0) { olha(1); break; } }
        if (n >= 12) while (Math.abs(t - agora) > DT * 2 && n++ < 900) passo();
        ultimo = agora; olha(0.12); r.render(cena, cam); raf = requestAnimationFrame(loop);
      };
      loop();
    });
    return () => { vivo = false; window.removeEventListener('message', ouvir); cancelAnimationFrame(raf); window.removeEventListener('resize', mede); r.dispose(); r.domElement.remove(); };
  }, [v, antes, parado]);
  return <div ref={host} style={{ position: 'fixed', inset: 0, background: '#0d131c' }} />;
}

const ROTULOS: Record<keyof MovimentoDna, [string, string, string]> = {
  ritmo: ['Ritmo da passada', 'lenta', 'rápida'], braco: ['Balanço dos braços', 'pouco', 'muito'], abre: ['Cotovelos', 'colados', 'abertos'],
  cotovelo: ['Dobra do cotovelo', 'solto', 'dobrado'], tronco: ['Tronco', 'reto', 'inclinado'], cabeca: ['Cabeça', 'alta', 'baixa'], ombro: ['Ombro mais alto', 'direito', 'esquerdo'],
};
/** PLAYER FACTORY · etapa 5: mexer no jeito de correr vendo na hora, e guardar no DNA de um atleta da biblioteca. */
function AjusteDoJeito({ trocar }: { trocar: (v: string) => void }) {
  const quadro = useRef<HTMLIFrameElement>(null);
  const [jeito, setJeito] = useState<MovimentoDna>({});
  const [canhoto, setCanhoto] = useState(false);
  const [atletas, setAtletas] = useState<PlayerDNA[]>([]);
  const [alvo, setAlvo] = useState('');
  const [aviso, setAviso] = useState('');
  const mandar = () => quadro.current?.contentWindow?.postMessage({ tipo: 'jeito', jeito, canhoto }, window.location.origin);
  useEffect(() => { void repositorio.listar().then((l) => { setAtletas(l); setAlvo((a) => a || l[0]?.playerId || ''); }); }, []);
  useEffect(() => { mandar(); const pronto = (e: MessageEvent) => { if ((e.data as { tipo?: string } | null)?.tipo === 'jeito-pronto') mandar(); }; window.addEventListener('message', pronto); return () => window.removeEventListener('message', pronto); });
  const carregar = (id: string) => { setAlvo(id); const d = atletas.find((x) => x.playerId === id); if (d) { setJeito(d.movimento ?? {}); setCanhoto(d.peBom === 'esquerdo'); setAviso(''); } };
  const salvar = async () => {
    const d = atletas.find((x) => x.playerId === alvo); if (!d) return;
    const { dna, avisos } = validarDna({ ...d, movimento: jeito, peBom: canhoto ? 'esquerdo' : 'direito' });
    const salvo = await repositorio.salvar(dna, 'jeito de correr');
    setAtletas((l) => l.map((x) => (x.playerId === salvo.playerId ? salvo : x))); setAviso(avisos.length ? avisos.join(' · ') : `Guardado em ${salvo.name}.`);
  };
  const texto = JSON.stringify({ movimento: jeito, peBom: canhoto ? 'esquerdo' : 'direito' });
  const bt: CSSProperties = { background: '#1b1e25', color: '#e8e6df', border: 0, padding: '8px 12px', font: '600 14px system-ui', cursor: 'pointer', borderRadius: 4 };
  return (
    <div style={{ minHeight: `calc(100dvh - ${ALTURA_DO_MENU}px)`, background: '#0c0e12', color: '#f1efe8', font: '15px/1.4 system-ui', padding: 16, boxSizing: 'border-box', display: 'flex', flexWrap: 'wrap', gap: 16 }}>
      <div style={{ flex: '0 1 340px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button style={{ ...bt, alignSelf: 'flex-start' }} onClick={() => trocar('chute')}>← Cenas</button>
        <strong>Jeito de correr</strong>
        <span style={{ opacity: 0.75 }}>O jogador da frente segue os controles. Sem mexer, vale o que o porte e a posição dão.</span>
        {(Object.keys(FAIXAS_MOVIMENTO) as (keyof MovimentoDna)[]).map((k) => {
          const [a, b] = FAIXAS_MOVIMENTO[k], [nome, menos, mais] = ROTULOS[k], val = jeito[k];
          return (
            <label key={k} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span>{nome} <span style={{ opacity: 0.6 }}>{val === undefined ? '(automático)' : val.toFixed(2)}</span></span>
              <input type="range" min={a} max={b} step={(b - a) / 100} value={val ?? (k === 'ritmo' || k === 'braco' ? 1 : 0)} onChange={(e) => setJeito({ ...jeito, [k]: Number(e.target.value) })} />
              <span style={{ display: 'flex', justifyContent: 'space-between', opacity: 0.6, fontSize: 12 }}><span>{menos}</span><span>{mais}</span></span>
            </label>
          );
        })}
        <label><input type="checkbox" checked={canhoto} onChange={(e) => setCanhoto(e.target.checked)} /> Canhoto (bate de esquerda)</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <button style={bt} onClick={() => { setJeito({}); setCanhoto(false); setAviso(''); }}>Voltar ao automático</button>
          <button style={bt} onClick={() => { void navigator.clipboard?.writeText(texto); setAviso('Copiado.'); }}>Copiar</button>
        </div>
        {atletas.length ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <select value={alvo} onChange={(e) => carregar(e.target.value)} style={{ ...bt, flex: 1 }}>{atletas.map((d) => <option key={d.playerId} value={d.playerId}>{d.name}</option>)}</select>
            <button style={{ ...bt, background: '#f2c61e', color: '#111' }} onClick={() => void salvar()}>Guardar no atleta</button>
          </div>
        ) : <span style={{ opacity: 0.75 }}>Nenhum atleta na biblioteca deste navegador. Crie um no Player Lab para guardar nele.</span>}
        {aviso && <span style={{ color: '#f2c61e' }}>{aviso}</span>}
        <code style={{ fontSize: 12, opacity: 0.7, wordBreak: 'break-all' }}>{texto}</code>
      </div>
      <iframe ref={quadro} src="/dev/movimento?so=1&semEpic=1&v=ajuste" title="Jeito de correr" style={{ flex: '1 1 420px', minHeight: 420, border: 0, background: '#0d131c' }} />
    </div>
  );
}

export default function MovimentoLab() {
  const q = new URLSearchParams(window.location.search);
  const [pronto, setPronto] = useState(false);
  const [v, setV] = useState(q.get('v') ?? 'chute');
  const so = q.get('so') === '1';
  useEffect(() => { if (!so) return; void ligarDigitaisDoLab().then(() => setPronto(true)); return desligarDigitais; }, [so]);
  if (so) return pronto ? <MovimentoSo v={v} antes={q.get('antes') === '1'} parado={q.get('parado') === null ? null : Number(q.get('parado'))} /> : null;
  const c = CENAS[v] ?? CENAS.chute!;
  if (v === 'ajuste') return <AjusteDoJeito trocar={setV} />;
  const b = (on: boolean): CSSProperties => ({ background: on ? '#f2c61e' : '#1b1e25', color: on ? '#111' : '#e8e6df', border: 0, padding: '8px 12px', font: '600 14px system-ui', cursor: 'pointer', borderRadius: 4 });
  const quadro = (nome: string, url: string) => (
    <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', minHeight: 320 }}>
      <strong style={{ padding: '6px 0' }}>{nome}</strong>
      <iframe key={url} src={url} title={nome} style={{ flex: 1, border: 0, background: '#0d131c', width: '100%' }} />
    </div>
  );
  return (
    <div style={{ minHeight: `calc(100dvh - ${ALTURA_DO_MENU}px)`, background: '#0c0e12', color: '#f1efe8', font: '15px/1.4 system-ui', padding: 16, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {Object.entries(CENAS).map(([id, x]) => <button key={id} style={b(id === v)} onClick={() => setV(id)}>{x.nome}</button>)}
      </div>
      <div>Etapa {c.etapa}: {c.oque} <span style={{ opacity: 0.7 }}>Cada troca leva uns 10 segundos para carregar.</span></div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, flex: 1 }}>
        {quadro('Antes', `/dev/movimento?so=1&semEpic=1&antes=1&v=${v}`)}
        {quadro('Depois', `/dev/movimento?so=1&semEpic=1&v=${v}`)}
      </div>
    </div>
  );
}
