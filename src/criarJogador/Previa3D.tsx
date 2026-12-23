/**
 * CREATE YOUR PLAYER — a prévia: o jogador criado no corpo JOHN, com o uniforme e o porte, girando. O mesmo caminho da
 * partida e da vitrine (src/vitrine/vitrine.ts): vestirAtleta → aplicarRostoDigital → aplicarPorte. Arraste pra girar.
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clone as clonarEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { vestirAtleta } from '@/partida3d/uniforme3d';
import { redirecionarClipe } from '@/partida3d/redirecionar';
import { unificarEsqueleto } from '@/partida3d/mixamo3d';
import { fundoDeEstadio, materialDeGrama } from '@/partida3d/cenario3d';
import { animarSemAcumular, bracosDeAtleta, nivelarCabeca, posturaDeAtleta, relaxarMaos } from '@/partida3d/postura';
import { PASTA_CORPO } from '@/player-lab/character/corpoBase';
import { aplicarPorte, porteDoJogador } from '@/player-lab/digital/corpoDigital';
import { aplicarRostoDigital, piscarSozinho, rostoDeDados, tomHex } from '@/player-lab/digital/rostoDigital';
import type { PorteGenesis } from '@/player-lab/digital/catalogoGenesis';
import type { RostoGerado } from './gerador';

export interface PreviaProps { rosto: RostoGerado | null; porte: PorteGenesis; altura: number; nome: string; numero: number; camisa?: string; detalhe?: string; perto?: boolean }

const ld = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();
const carregar = (u: string) => { let g = cache.get(u); if (!g) { g = ld.loadAsync(u); cache.set(u, g); } return g; };

export default function Previa3D(p: PreviaProps) {
  const host = useRef<HTMLDivElement>(null);
  const cenaRef = useRef<{ montar: (q: PreviaProps) => Promise<void>; perto: (v: boolean, alt: number) => void } | null>(null);
  useEffect(() => {
    const el = host.current!;
    const r = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(r.domElement); r.domElement.style.touchAction = 'none';
    const cena = new THREE.Scene(); cena.background = fundoDeEstadio();
    const pm = new THREE.PMREMGenerator(r); cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; cena.environmentIntensity = 0.45;
    cena.add(new THREE.HemisphereLight(0xdfe8f5, 0x24331c, 0.35));
    const sol = new THREE.DirectionalLight(0xfff6ea, 2.6); sol.position.set(2.5, 6, 5); sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
    Object.assign(sol.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -0.5, near: 1, far: 15 }); cena.add(sol);
    const contra = new THREE.DirectionalLight(0xbcd3ff, 1.4); contra.position.set(-4, 4, -4); cena.add(contra);
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), materialDeGrama(20)); chao.receiveShadow = true; cena.add(chao);
    const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 100);
    const ctl = new OrbitControls(cam, r.domElement); ctl.enableDamping = true; ctl.enablePan = false; ctl.minDistance = 0.5; ctl.maxDistance = 7; ctl.maxPolarAngle = Math.PI * 0.49;
    const mirar = (perto: boolean, alt = 1.8) => { const k = alt / 1.8; if (perto) { ctl.target.set(0, 1.6 * k, 0); cam.position.set(0.12, 1.66 * k, 0.9); } else { ctl.target.set(0, 0.98 * k, 0); cam.position.set(0.7, 1.3 * k, 4.6); } ctl.update(); };
    mirar(!!p.perto, p.altura);
    let atleta: { raiz: THREE.Object3D; mixer: THREE.AnimationMixer } | null = null, versao = 0, vivo = true;
    const montar = async (q: PreviaProps) => {
      const v = ++versao;
      const gol = q.porte === 'goleiro';
      const [base, xbot] = await Promise.all([carregar(`${PASTA_CORPO}${gol ? 'jogador01_goleiro' : 'jogador01'}.glb`), carregar('/partida3d/jogador.glb')]);
      const rosto = q.rosto ? await rostoDeDados({ ...q.rosto, cabelo: q.rosto.cabelo }, true) : null;
      if (v !== versao || !vivo) return;
      const raiz = clonarEsqueleto(base.scene) as THREE.Group;
      unificarEsqueleto(raiz);
      raiz.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.frustumCulled = false; m.castShadow = true; } });
      vestirAtleta(raiz, { camisa: q.camisa ?? '#f2e61e', calcao: '#0d0d0c', calcao2: q.camisa ?? '#f2e61e', meiao: q.camisa ?? '#f2e61e', detalhe: q.detalhe ?? '#0d0d0c', contorno: '#eee9df', padrao: 'liso', numero: q.numero, nome: q.nome.toUpperCase().slice(0, 12), sigla: 'OLE', tecido: 'dryfit', pastaTexturas: '/partida3d/atletas/texturas/', ...(rosto ? { tomPele: tomHex(rosto) } : {}), cabelo: 'careca', barba: 0 });
      if (rosto) aplicarRostoDigital(raiz, rosto);
      aplicarPorte(raiz, porteDoJogador('meu', q.porte));
      raiz.scale.multiplyScalar(q.altura / 1.8);
      const mixer = new THREE.AnimationMixer(raiz);
      const parado = xbot.animations.find((c) => c.name === 'parado');
      if (parado) mixer.clipAction(redirecionarClipe(parado, xbot.scene, raiz)).play();
      if (atleta) cena.remove(atleta.raiz);
      atleta = { raiz, mixer };
      cena.add(raiz);
    };
    cenaRef.current = { montar, perto: mirar };
    let antes = performance.now(), raf = 0;
    const laco = (agora: number) => {
      const dt = Math.min(0.05, (agora - antes) / 1000); antes = agora;
      if (atleta) { animarSemAcumular(atleta.raiz, atleta.mixer, dt); relaxarMaos(atleta.raiz); posturaDeAtleta(atleta.raiz); bracosDeAtleta(atleta.raiz, 0.9, 0.6); nivelarCabeca(atleta.raiz, 0.02, 1, 1); piscarSozinho(atleta.raiz, agora / 1000, 1); atleta.raiz.position.set(0, 0, 0); }
      ctl.update();
      const w = el.clientWidth, h = el.clientHeight;
      if (w && h && (r.domElement.width !== Math.floor(w * r.getPixelRatio()) || r.domElement.height !== Math.floor(h * r.getPixelRatio()))) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
      r.render(cena, cam);
      raf = requestAnimationFrame(laco);
    };
    raf = requestAnimationFrame(laco);
    return () => { vivo = false; cancelAnimationFrame(raf); ctl.dispose(); pm.dispose(); r.dispose(); r.forceContextLoss(); el.removeChild(r.domElement); cenaRef.current = null; };
  }, []);
  useEffect(() => { void cenaRef.current?.montar(p).catch((e) => console.warn('[criar jogador] prévia', e)); }, [p.rosto, p.porte, p.altura, p.nome, p.numero, p.camisa]);
  useEffect(() => { cenaRef.current?.perto(!!p.perto, p.altura); }, [p.perto, p.altura]);
  return <div ref={host} className="h-full w-full" data-previa-3d />;
}
