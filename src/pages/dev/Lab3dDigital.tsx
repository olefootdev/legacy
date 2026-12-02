/** /dev/digital — PILOTO dos jogadores digitalizados (só DEV): foto do card × 3D no corpo e na luz do jogo. ?cam=&p=&clip=&ang= */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { redirecionarClipe } from '@/partida3d/redirecionar';
import { fundoDeEstadio, materialDeGrama } from '@/partida3d/cenario3d';
import { animarSemAcumular, bracosDeAtleta, nivelarCabeca, posturaDeAtleta, relaxarMaos } from '@/partida3d/postura';
import { carregarBase, montarAtleta } from '@/player-lab/character/atleta';
import { ELENCO_JOHN } from '@/player-lab/player-dna/elenco';
import { GENESIS, type GenesisDigital } from '@/player-lab/digital/elencoDigital';
import { PORTES, aplicarPorte, ombroNatural, pernasParado } from '@/player-lab/digital/corpoDigital';
import { aplicarRostoDigital, carregarRosto, piscarSozinho, tomHex } from '@/player-lab/digital/rostoDigital';

/** ?so=004,010 carrega só estes (e o JOHN): 16 corpos de uma vez demoram. */
const SO = new URLSearchParams(window.location.search).get('so')?.split(',');
const GENTE: GenesisDigital[] = [...GENESIS.filter((g) => !SO || SO.includes(g.id)), { id: 'john', nome: 'O JOHN', n: 17, altura: 1.8, porte: 'atletico' }];
const CAMS = { corpo: [4.6, 0, 26], rosto: [1.25, 0, 24], busto: [2.6, 0, 26], decisao: [6.5, 0.9, 36], orbita: [7, 1.2, 38], tv: [30, 12, 30] } as const;
type Cam = keyof typeof CAMS;

export default function Lab3dDigital() {
  const q = new URLSearchParams(window.location.search);
  const host = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState('carregando…');
  const [cam, setCam] = useState<Cam>((q.get('cam') as Cam) in CAMS ? (q.get('cam') as Cam) : 'busto');
  const [p, setP] = useState(Number(q.get('p') ?? 0));
  const [clip, setClip] = useState(q.get('clip') ?? 'parado');
  const [ang, setAng] = useState(Number(q.get('ang') ?? 0));
  const [foto, setFoto] = useState(q.get('foto') !== '0');
  const est = useRef({ cam, p, clip, ang });
  est.current = { cam, p, clip, ang };

  useEffect(() => {
    const el = host.current!;
    const r = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(r.domElement);
    const cena = new THREE.Scene(); cena.background = fundoDeEstadio();
    const pm = new THREE.PMREMGenerator(r); cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; cena.environmentIntensity = 0.45;
    cena.add(new THREE.HemisphereLight(0xdfe8f5, 0x24331c, 0.35));
    const sol = new THREE.DirectionalLight(0xfff6ea, 2.6); sol.position.set(3.5, 7, 6); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
    Object.assign(sol.shadow.camera, { left: -4, right: 4, top: 3, bottom: -1, near: 1, far: 20 }); cena.add(sol);
    for (const [x, z] of [[-6, -5], [6, -6]] as const) { const c = new THREE.DirectionalLight(0xbcd3ff, 1.5); c.position.set(x, 5, z); cena.add(c); }
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), materialDeGrama(14)); chao.receiveShadow = true; cena.add(chao);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const raizes: THREE.Object3D[] = [], mixers: THREE.AnimationMixer[] = [], acoes: Record<string, THREE.AnimationAction>[] = [];
    let morto = false, tocando = '';
    (async () => {
      const x = await new GLTFLoader().loadAsync('/partida3d/jogador.glb');
      for (const [i, g] of GENTE.entries()) {
        const rosto = g.id === 'john' ? null : await carregarRosto(g.id);
        const b0 = g.gol ? ELENCO_JOHN.goleiros[0]! : ELENCO_JOHN.linha[0]!;
        const base = await carregarBase(b0.body.base);
        const zero = { ombros: 0, torax: 0, cintura: 0, quadril: 0, bracosComprimento: 0, bracosEspessura: 0, pernasComprimento: 0, coxas: 0, panturrilhas: 0, musculo: 0 };
        const dna = { ...b0, name: g.nome, face: { ...b0.face, morphs: {} }, body: { ...b0.body, ...zero, altura: g.altura }, appearance: { ...b0.appearance, tomPele: rosto ? tomHex(rosto) : undefined, cabelo: 'careca' as const, corCabelo: rosto ? b0.appearance.corCabelo : '', estiloBarba: 'cheia' as const, barba: 1, olhos: undefined, sobrancelha: undefined },
          uniform: { ...b0.uniform, camisa: g.gol ? '#e5d21c' : '#f2c61e', camisa2: g.gol ? '#e5d21c' : '#15161a', camisa3: undefined, padrao: g.gol ? ('liso' as const) : ('listras' as const), calcao: '#15161a', calcao2: '#f2c61e', meiao: g.gol ? '#15161a' : '#f2c61e', detalhe: '#15161a', contorno: '#f4f1ea', sigla: 'OLE', chuteira: '#f1f0ec', chuteira2: '#15161a', patrocinador: undefined, numero: g.n, nome: g.nome.split(' ').pop()!.toUpperCase(), gola: 'redonda' as const } };
        const { boneco } = await montarAtleta(dna);
        if (morto) return;
        if (rosto && q.get('semrosto') !== '1') aplicarRostoDigital(boneco, rosto);
        if (rosto) aplicarPorte(boneco, PORTES[g.porte]);
        boneco.position.x = (i - (GENTE.length - 1) / 2) * 1.05; cena.add(boneco); raizes.push(boneco);
        const mx = new THREE.AnimationMixer(boneco); mixers.push(mx);
        acoes.push(Object.fromEntries(x.animations.filter((c) => (['parado', 'corrida', 'chute'].includes(c.name) || c.name === (q.get('clip') ?? ''))).map((c) => [c.name, mx.clipAction(redirecionarClipe(c, x.scene, base.scene))])));
      }
      setInfo('pronto');
    })().catch((e) => setInfo(`erro: ${(e as Error).message}`));
    let antes = performance.now(), raf = 0; const v = new THREE.Vector3();
    const laco = (t: number) => {
      const dt = Math.min(0.05, (t - antes) / 1000); antes = t;
      const s = est.current, chave = s.clip + acoes.length;
      if (tocando !== chave) { for (const a of acoes) { Object.values(a).forEach((k) => k.stop()); a[s.clip]?.reset().play(); } tocando = chave; }
      mixers.forEach((m, i) => { if (q.get('t')) { m.setTime(0); } animarSemAcumular(raizes[i]!, m, q.get('t') ? Number(q.get('t')) : dt); });
      for (const b of raizes) { relaxarMaos(b); if (s.clip === 'parado' && q.get('cru') !== '1') { posturaDeAtleta(b); bracosDeAtleta(b, 0.9); nivelarCabeca(b, 0.06); if (q.get('pose') !== '0') pernasParado(b); } }
      const w = el.clientWidth, h = el.clientHeight;
      if (el.dataset.t !== `${w}x${h}`) { el.dataset.t = `${w}x${h}`; r.setSize(w, h, false); } r.domElement.style.cssText = 'width:100%;height:100%'; camera.aspect = w / h;
      const [dist, alt, fov] = CAMS[s.cam], alvo = raizes[s.p];
      const perto = s.cam === 'rosto' || s.cam === 'busto' || s.cam === 'corpo';
      v.set(0, 1, 0);
      if (alvo && perto) { let k: THREE.Object3D | undefined; alvo.traverse((o) => { if (o.name.endsWith('Head')) k = o; }); k?.getWorldPosition(v); if (s.cam === 'corpo') v.y = 0.98; else v.y += s.cam === 'rosto' ? 0.07 : -0.05; }
      camera.fov = fov; camera.position.set(v.x + Math.sin(s.ang) * dist, v.y + alt, v.z + Math.cos(s.ang) * dist); camera.lookAt(v); camera.updateProjectionMatrix();
      if (q.get('pose') !== '0') raizes.forEach((b) => ombroNatural(b));
      raizes.forEach((b, i) => { if (q.get('pisca')) { if (b.userData.uPisca) b.userData.uPisca.value = Number(q.get('pisca')); } else piscarSozinho(b, t / 1000, i); });
      raizes.forEach((b, i) => { b.visible = !perto || i === s.p; });
      r.render(cena, camera); raf = requestAnimationFrame(laco);
    };
    raf = requestAnimationFrame(laco);
    return () => { morto = true; cancelAnimationFrame(raf); pm.dispose(); r.dispose(); r.domElement.remove(); };
  }, []);

  const b = (on: boolean): React.CSSProperties => ({ background: on ? '#F2E61E' : 'rgba(0,0,0,.6)', color: on ? '#111' : '#f4f1ea', padding: '8px 10px', font: '600 13px Inter, sans-serif' });
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0b0f17', color: '#f4f1ea' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      {foto && GENTE[p]!.id !== 'john' && <img src={`/players-photos/genesis/GEN-${GENTE[p]!.id}-card.webp`} alt="" style={{ position: 'absolute', right: 12, bottom: 12, width: 'min(26vw, 300px)' }} />}
      <div style={{ position: 'absolute', inset: '10px 10px auto', display: q.get('limpo') ? 'none' : 'flex', gap: 5, flexWrap: 'wrap' }}>
        {GENTE.map((g, i) => <button key={g.id} style={b(p === i)} onClick={() => setP(i)}>{foto ? g.nome : `Jogador ${i + 1}`}</button>)}
        <span style={{ width: '100%' }} />
        {(Object.keys(CAMS) as Cam[]).map((c) => <button key={c} style={b(cam === c)} onClick={() => setCam(c)}>{c}</button>)}
        {['parado', 'corrida', 'chute'].map((c) => <button key={c} style={b(clip === c)} onClick={() => setClip(c)}>{c}</button>)}
        {[['frente', 0], ['45°', 0.75], ['perfil', 1.57], ['costas', 3.14]].map(([n, a]) => <button key={n} style={b(ang === a)} onClick={() => setAng(a as number)}>{n}</button>)}
        <button style={b(foto)} onClick={() => setFoto((x) => !x)}>foto e nome</button>
        <span id="estado" style={{ fontSize: 12 }}>{info}</span>
      </div>
    </div>
  );
}
