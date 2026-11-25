/**
 * /dev/atleta — ATLETA 3D v2 (só em DEV): os três portes de jogador de futebol
 * (gerados por scripts/atleta3d/gerar_atleta.py) com as animações do pack
 * redirecionadas, uniforme completo no shader e ROSTO VIVO (piscar, olhar, emoção).
 * URL: ?clip=corrida&perto=1&ang=0.3&emocao=grito&girar=0  (pra conferir sem cliques)
 */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { redirecionarClipe } from '@/partida3d/redirecionar';
import { vestirAtleta, type Uniforme } from '@/partida3d/uniforme3d';
import { fundoDeEstadio, materialDeGrama } from '@/partida3d/cenario3d';
import { animarSemAcumular, bracosDeAtleta, esquecerPose, nivelarCabeca, posturaDeAtleta, relaxarMaos } from '@/partida3d/postura';
import { RostoVivo, type Emocao } from '@/partida3d/vida';
import { unificarEsqueleto } from '@/partida3d/mixamo3d';
import { gerarLote, LOTE_JOHN } from '@/player-lab/player-factory/fabrica';
import { PORTES_JOHN } from '@/player-lab/body-engine/corpo';
import { carregarBase, montarAtleta } from '@/player-lab/character/atleta';

// Uniforme no estilo das referências: painel branco no meio, lados azul e vermelho, frisos dourados.
const KIT: Uniforme = {
  camisa: '#f2f1ee', camisa2: '#b5162f', camisa3: '#1b2a5c', padrao: 'paineis',
  calcao: '#f2f1ee', calcao2: '#b5162f', meiao: '#f2f1ee', listrasMeiao: ['#1b2a5c', '#b5162f'],
  detalhe: '#c9a35e', contorno: '#1b2a5c', sigla: 'OLE', peleAlta: true,
};
const KIT_GOLEIRO: Partial<Uniforme> = {
  camisa: '#16181d', camisa2: '#16181d', camisa3: '#a3162a', calcao: '#16181d', calcao2: '#a3162a', meiao: '#16181d',
  listrasMeiao: ['#1b2a5c', '#a3162a'], contorno: '#000000', luva: '#f2f2f2',
};
const TIPOS: { id: string; numero: number; nome: string; visual: Partial<Uniforme> }[] = [
  { id: 'goleiro', numero: 1, nome: 'Goleiro', visual: { ...KIT_GOLEIRO, estiloBarba: 'rala', barba: 0.5, corCabelo: '#2a1c12' } },
  { id: 'forte', numero: 4, nome: 'Lugano', visual: { estiloBarba: 'rala', barba: 0.55, corCabelo: '#8a6a48', gola: 'redonda', olhos: 'verde' } },
  { id: 'medio', numero: 9, nome: 'Palhinha', visual: { estiloBarba: 'rala', barba: 0.5, corCabelo: '#3a3030', capitao: true, patrocinador: 'OLEFOOT' } },
  { id: 'magro', numero: 10, nome: 'Ponta', visual: { barba: 0, corCabelo: '#6a4a30' } },
];
const ESPACO = 1.05;
// ?padrao=6 — elenco do PADRÃO JOHN gerado pela fábrica do Player Lab: quantos jogadores mostrar (até 8).
const PADRAO = Math.max(0, Math.min(8, Number(new URLSearchParams(window.location.search).get('padrao') ?? 0) || 0));
const CLIPES = ['repouso', 'parado', 'frente', 'corrida', 'chute', 'cabeceio', 'comemora', 'lamenta', 'goleiroParado', 'defesaEsq'];
const EMOCOES: Emocao[] = ['neutro', 'foco', 'esforco', 'grito', 'alegre', 'triste'];
const EMOCAO_DO_CLIPE: Record<string, Emocao> = { comemora: 'grito', lamenta: 'triste', corrida: 'esforco', chute: 'esforco', cabeceio: 'esforco', frente: 'foco', parado: 'foco', defesaEsq: 'esforco' };

/** ?torso=1: o close enquadra o tronco (pra julgar peito e camisa). */
const _qs = new URLSearchParams(window.location.search);
// ?torso=1 desce 40 cm; ?torso=0.65 desce o quanto pedir (barra, calção). ?dist=0.8 chega mais perto.
const TORSO = _qs.get('torso') ? (Number(_qs.get('torso')) === 1 ? 0.4 : Number(_qs.get('torso'))) : 0;
const DIST = _qs.get('dist') ? Number(_qs.get('dist')) : 0;

export default function Lab3dAtleta() {
  const q = new URLSearchParams(window.location.search);
  const host = useRef<HTMLDivElement>(null);
  const tocarRef = useRef<(n: string) => void>(() => {});
  const angRef = useRef(Number(q.get('ang') ?? 0.3));
  const [clipe, setClipe] = useState(q.get('clip') ?? 'parado');
  const [girar, setGirar] = useState(q.get('girar') === '1');
  const girarRef = useRef(girar); girarRef.current = girar;
  const [perto, setPerto] = useState<number | null>(q.get('perto') !== null ? Number(q.get('perto')) : null);
  const pertoRef = useRef(perto); pertoRef.current = perto;
  const [emocao, setEmocao] = useState<Emocao | 'auto'>((q.get('emocao') as Emocao) ?? 'auto');
  const emocaoRef = useRef(emocao); emocaoRef.current = emocao;
  const clipeRef = useRef(clipe); clipeRef.current = clipe;
  const [info, setInfo] = useState('carregando…');

  useEffect(() => {
    const el = host.current!;
    const r = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(r.domElement);
    const cena = new THREE.Scene();
    // Gramado à noite (padrão): é onde o jogador vive. ?estudio=1 volta pro estúdio cinza das referências de modelagem.
    const ESTUDIO = !!new URLSearchParams(window.location.search).get('estudio');
    if (ESTUDIO) {
      const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256;
      const g = cv.getContext('2d')!; const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#2b2d30'); gr.addColorStop(0.55, '#45484c'); gr.addColorStop(1, '#5a5d61');
      g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
      cena.background = tx;
    } else cena.background = fundoDeEstadio();
    // Luz de estádio à noite: ambiente fraco (reflexo nos olhos e na pele) + refletor
    // principal + dois contraluzes frios (o contorno de luz que solta o jogador do fundo).
    const pm = new THREE.PMREMGenerator(r);
    cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    cena.environmentIntensity = ESTUDIO ? 0.5 : 0.45;
    cena.add(new THREE.HemisphereLight(0xdfe8f5, ESTUDIO ? 0x4a4c58 : 0x24331c, ESTUDIO ? 0.4 : 0.35));
    const sol = new THREE.DirectionalLight(0xfff6ea, ESTUDIO ? 2.9 : 2.6);
    sol.position.set(3.5, 7, 6);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
    Object.assign(sol.shadow.camera, { left: -4, right: 4, top: 3, bottom: -1, near: 1, far: 20 });
    cena.add(sol);
    for (const [x, z] of [[-6, -5], [6, -6]] as const) { const c = new THREE.DirectionalLight(0xbcd3ff, 1.5); c.position.set(x, 5, z); cena.add(c); }
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(ESTUDIO ? 80 : 14, ESTUDIO ? 80 : 14).rotateX(-Math.PI / 2), ESTUDIO ? new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 1 }) : materialDeGrama(14));
    chao.receiveShadow = true;
    cena.add(chao);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    (window as unknown as { __atleta?: unknown }).__atleta = { cena, THREE };
    const mixers: THREE.AnimationMixer[] = [];
    const raizes: THREE.Object3D[] = [];
    const rostos: RostoVivo[] = [];
    let acoes: Record<string, THREE.AnimationAction>[] = [];
    let atual = '';
    tocarRef.current = (n: string) => {
      if (n === 'repouso') {
        for (const m of mixers) m.stopAllAction();
        for (const rz of raizes) { esquecerPose(rz); rz.traverse((o) => { const sm = o as THREE.SkinnedMesh; if (sm.isSkinnedMesh) sm.skeleton.pose(); }); }
        atual = n; return;
      }
      for (const a of acoes) {
        const nova = a[n];
        if (!nova) continue;
        const velha = atual ? a[atual] : undefined;
        nova.reset().setEffectiveWeight(1).play();
        if (velha && velha !== nova) velha.crossFadeTo(nova, 0.25, false);
      }
      atual = n;
    };

    let parado = false;
    (async () => {
      const ld = new GLTFLoader();
      const [xbot, ...atletas] = await Promise.all([ld.loadAsync('/partida3d/jogador.glb'), ...TIPOS.map((t) => ld.loadAsync(`/partida3d/atletas/${t.id}.gltf`))]);
      if (parado) return;
      const t0 = performance.now();
      let tris = 0;
      atletas.forEach((g, i) => {
        if (PADRAO) return;   // ?padrao=N mostra só o elenco do padrão JOHN
        const at = g.scene;
        unificarEsqueleto(at);
        vestirAtleta(at, { ...KIT, numero: TIPOS[i]!.numero, nome: TIPOS[i]!.nome, ...TIPOS[i]!.visual });
        at.position.x = (i - (TIPOS.length - 1) / 2) * ESPACO;
        cena.add(at);
        raizes.push(at);
        rostos.push(new RostoVivo(at, i * 0.37));
        if (i === 2) at.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) tris += (m.geometry.index?.count ?? m.geometry.attributes.position!.count) / 3; });
        const redir = xbot.animations.map((c) => redirecionarClipe(c, xbot.scene, at));
        const mx = new THREE.AnimationMixer(at);
        mixers.push(mx);
        acoes.push(Object.fromEntries(redir.map((c) => [c.name, mx.clipAction(c)])));
      });
      // Modelo comprado (convertido por scripts/atleta3d/converter_comprado.py): entra ao lado, com a roupa dele.
      if (PADRAO) {
        // ELENCO DO PADRÃO JOHN, saído da FÁBRICA do Player Lab (o mesmo sorteio da tela): ?semente=N troca o lote.
        const semente = Number(new URLSearchParams(window.location.search).get('semente') ?? LOTE_JOHN.semente);
        // ?gol=1: só goleiros (no lote normal sai 1 a cada 11)
        const soGol = !!new URLSearchParams(window.location.search).get('gol');
        const lote = await gerarLote({ ...LOTE_JOHN, quantidade: PADRAO, semente, ...(soGol ? { portes: { comprado_gol: 1 } } : {}) });
        const base = await carregarBase('comprado');
        if (parado) return;
        const redir = xbot.animations.map((c) => redirecionarClipe(c, xbot.scene, base.scene));
        // ?cortes=1: cada um com um corte da lista, na ordem (pra julgar todos os cortes lado a lado)
        const TODOS_CORTES = ['careca', 'short01', 'short04', 'afro01', 'culturalibre_hair_02'] as const;
        const verCortes = !!new URLSearchParams(window.location.search).get('cortes');
        for (const [i, dna0] of lote.jogadores.entries()) {
          const dna = verCortes ? { ...dna0, appearance: { ...dna0.appearance, cabelo: TODOS_CORTES[(i + Number(new URLSearchParams(window.location.search).get('de') ?? 0)) % TODOS_CORTES.length]! } } : dna0;
          // ?portes=1: a MESMA pessoa (a primeira do lote) nos três portes, lado a lado
          if (new URLSearchParams(window.location.search).get('portes')) {
            const pj = PORTES_JOHN[i % PORTES_JOHN.length]!;
            const zero = { ombros: 0, torax: 0, cintura: 0, quadril: 0, bracosComprimento: 0, bracosEspessura: 0, pernasComprimento: 0, coxas: 0, panturrilhas: 0, musculo: 0 };
            Object.assign(dna, { ...lote.jogadores[0]!, playerId: dna.playerId, body: { ...lote.jogadores[0]!.body, ...zero, ...pj.medidas, altura: 1.8, preset: pj.id } });
          }
          // ?barbas=1: a MESMA pessoa nos cinco níveis de barba, lado a lado (?quem=K escolhe a pessoa do lote)
          if (new URLSearchParams(window.location.search).get('barbas')) {
            const BARBAS = [['sem', 0], ['rala', 0.6], ['cheia', 1], ['cavanhaque', 1], ['bigode', 1]] as const;
            const [estiloBarba, barba] = BARBAS[i % BARBAS.length]!;
            const quem = lote.jogadores[Number(new URLSearchParams(window.location.search).get('quem') ?? 0)]!;
            Object.assign(dna, { ...quem, playerId: dna.playerId, appearance: { ...quem.appearance, estiloBarba, barba } });
          }
          // ?rostos=1: a MESMA pessoa com olhos e sobrancelhas diferentes (?quem=K escolhe a pessoa do lote)
          if (new URLSearchParams(window.location.search).get('rostos')) {
            const ROSTOS = [['castanho', undefined], ['verde', 'fina'], ['azul', 'grossa'], ['mel', undefined], ['cinza', 'fina']] as const;
            const [olhos, sobrancelha] = ROSTOS[i % ROSTOS.length]!;
            const quem = lote.jogadores[Number(new URLSearchParams(window.location.search).get('quem') ?? 0)]!;
            Object.assign(dna, { ...quem, playerId: dna.playerId, appearance: { ...quem.appearance, olhos, sobrancelha, estiloBarba: 'sem', barba: 0 } });
          }
          const { boneco: at } = await montarAtleta(dna);
          if (parado) return;
          at.position.x = (i - (lote.jogadores.length - 1) / 2) * ESPACO;
          cena.add(at);
          raizes.push(at);
          const mx = new THREE.AnimationMixer(at);
          mixers.push(mx);
          acoes.push(Object.fromEntries(redir.map((c) => [c.name, mx.clipAction(c)])));
        }
      } else if (new URLSearchParams(window.location.search).get('comprado')) {
        const gc = await ld.loadAsync('/partida3d/comprado/jogador01.glb');
        if (parado) return;
        const at = gc.scene;
        at.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } });
        at.position.x = (TIPOS.length - (TIPOS.length - 1) / 2) * ESPACO;
        cena.add(at);
        raizes.push(at);
        const redir = xbot.animations.map((c) => redirecionarClipe(c, xbot.scene, at));
        const mx = new THREE.AnimationMixer(at);
        mixers.push(mx);
        acoes.push(Object.fromEntries(redir.map((c) => [c.name, mx.clipAction(c)])));
      }
      setInfo(`3 atletas · ~${Math.round(tris / 1000)}k triângulos cada · animações redirecionadas em ${Math.round(performance.now() - t0)} ms`);
      tocarRef.current(clipeRef.current);
    })().catch((e) => setInfo('erro: ' + (e as Error).message));

    let antes = performance.now(), raf = 0;
    const alvoCab = new THREE.Vector3();
    const laco = (agora: number) => {
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      mixers.forEach((m, i) => animarSemAcumular(raizes[i]!, m, dt));
      if (atual !== 'repouso') for (const rz of raizes) relaxarMaos(rz);
      if (atual === 'parado') for (const rz of raizes) { posturaDeAtleta(rz); bracosDeAtleta(rz, 0.9); nivelarCabeca(rz, 0.06); }
      const em = emocaoRef.current === 'auto' ? EMOCAO_DO_CLIPE[atual] ?? 'neutro' : emocaoRef.current;
      for (const rv of rostos) { rv.emocao = em; rv.atualizar(dt); }
      if (girarRef.current) angRef.current += dt * 0.35;
      const ang = angRef.current;
      const w = el.clientWidth, h = el.clientHeight;
      if (r.domElement.width !== Math.floor(w * r.getPixelRatio()) || r.domElement.height !== Math.floor(h * r.getPixelRatio())) { r.setSize(w, h, false); r.domElement.style.width = '100%'; r.domElement.style.height = '100%'; }
      cam.aspect = w / h;
      const p = pertoRef.current;
      if (p !== null && raizes[p]) {
        // Close: segue a CABEÇA do jogador (não um ponto fixo).
        let cab: THREE.Object3D | undefined;
        raizes[p]!.traverse((o) => { if (o.name.endsWith('Head')) cab = o; });
        if (cab) cab.getWorldPosition(alvoCab); else alvoCab.set((p - (TIPOS.length - 1) / 2) * ESPACO, 1.6, 0);
        alvoCab.y += 0.06 - TORSO;
        cam.fov = TORSO ? 30 : 24;
        const dist = DIST || (TORSO ? 2.1 : 1.5);
        cam.position.set(alvoCab.x + Math.sin(ang) * dist, alvoCab.y + 0.03, alvoCab.z + Math.cos(ang) * dist);
        cam.lookAt(alvoCab.x, alvoCab.y - 0.12, alvoCab.z);
      } else { cam.fov = 30; cam.position.set(Math.sin(ang) * 7.4, 1.5, Math.cos(ang) * 7.4); cam.lookAt(0, 0.95, 0); }
      cam.updateProjectionMatrix();
      r.render(cena, cam);
      raf = requestAnimationFrame(laco);
    };
    raf = requestAnimationFrame(laco);
    return () => { parado = true; cancelAnimationFrame(raf); pm.dispose(); r.dispose(); r.domElement.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { tocarRef.current(clipe); }, [clipe]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0b0f17', color: '#f4f1ea', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      <div style={{ position: 'absolute', top: 10, left: 10, right: 10, display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
        <b style={{ fontSize: 13, marginRight: 6 }}>Atleta 3D v2</b>
        {CLIPES.map((c) => <button key={c} onClick={() => setClipe(c)} style={botao(clipe === c)}>{c}</button>)}
        <span style={{ width: '100%' }} />
        <button onClick={() => setGirar((v) => !v)} style={botao(girar)}>girar</button>
        <button onClick={() => { angRef.current = 0.3; setGirar(false); }} style={botao(false)}>de frente</button>
        <button onClick={() => { angRef.current = Math.PI + 0.3; setGirar(false); }} style={botao(false)}>de costas</button>
        {TIPOS.map((t, i) => <button key={t.id} onClick={() => setPerto((v) => (v === i ? null : i))} style={botao(perto === i)}>perto: {t.id}</button>)}
        <span style={{ fontSize: 12, opacity: 0.7, margin: '0 4px' }}>emoção:</span>
        <button onClick={() => setEmocao('auto')} style={botao(emocao === 'auto')}>auto</button>
        {EMOCOES.map((e) => <button key={e} onClick={() => setEmocao(e)} style={botao(emocao === e)}>{e}</button>)}
        <span style={{ fontSize: 12, opacity: 0.75, width: '100%' }}>{info}</span>
      </div>
    </div>
  );
}

const botao = (on: boolean): React.CSSProperties => ({
  background: on ? '#d8b25a' : 'rgba(0,0,0,.55)', color: on ? '#111' : '#f4f1ea', border: '1px solid rgba(255,255,255,.15)',
  borderRadius: 6, padding: '5px 8px', font: '600 12px Inter, system-ui, sans-serif', cursor: 'pointer',
});
