/** /dev/digital — PILOTO dos jogadores digitalizados (só DEV): foto do card × 3D no corpo e na luz do jogo. ?cam=&p=&clip=&ang= */
import type { Uniforme } from '../../partida3d/uniforme3d';
import { aplicarCabecaPremium, carregarCabecaPremium } from '@/player-lab/premium/cabecaPremium';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { redirecionarClipe } from '@/partida3d/redirecionar';
import { fundoDeEstadio, materialDeGrama } from '@/partida3d/cenario3d';
import { animarSemAcumular, bracosDeAtleta, nivelarCabeca, posturaDeAtleta, relaxarMaos } from '@/partida3d/postura';
import { carregarBase, montarAtleta } from '@/player-lab/character/atleta';
import { ELENCO_JOHN } from '@/player-lab/player-dna/elenco';
import { GENESIS, type GenesisDigital } from '@/player-lab/digital/elencoDigital';
import { porteDoJogador, aplicarPorte, ombroNatural, pernasParado } from '@/player-lab/digital/corpoDigital';
import { cos, poseDoCorpo, torcao, torcerAntebraco, virilha } from '@/partida3d/corpoAtleta';
import { aplicarRostoDigital, carregarRosto, piscarSozinho, tomHex, type RostoDigital } from '@/player-lab/digital/rostoDigital';
import { EXPRESSOES, aplicarCamadas, carregarDNA, formaDosGenes, genesDe, type Camadas, type Expressao } from '@/player-lab/digital/motorRosto';
import { gerarTurma, type JovemDigital } from '@/player-lab/digital/jovemDigital';
import { ehEstampa, ehTecido, type EstampaId, type TecidoId } from '@/partida3d/tecidoCatalogo';
import { exportarGlb } from '@/player-lab/export-engine/exportar';
import type { PlayerDNA } from '@/player-lab/types/dna';

/** ?so=004,010 carrega só estes (e o JOHN): 16 corpos de uma vez demoram. */
const SO = new URLSearchParams(window.location.search).get('so')?.split(',');
const TEC = ((v) => (ehTecido(v) ? v : v === 'nenhum' ? undefined : 'dryfit'))(new URLSearchParams(window.location.search).get('tecido')) as TecidoId | undefined;
const EST = ((v) => (ehEstampa(v) ? v : undefined))(new URLSearchParams(window.location.search).get('estampa')) as EstampaId | undefined;
/** Motor do rosto (motorRosto.ts) pela URL, para as fotos de conferência: ?idade=34&expr=raiva&suor=1&barro=.6&corte=1&genes=1.5,,-2
 *  ?jovem=SEMENTE&n=10 troca o elenco por jovens da base gerados (jovemDigital.ts). ?motor=1 abre o painel. */
const QS = new URLSearchParams(window.location.search), NUM = (k: string) => (QS.get(k) === null ? undefined : Number(QS.get(k)));
const CAMADAS_URL: Camadas = { idade: NUM('idade'), suor: NUM('suor'), barro: NUM('barro'), corte: NUM('corte'), detalhe: NUM('detalhe'), expressao: (QS.get('expr') as Expressao | null) ?? undefined,
  genes: QS.get('genes')?.split(',').map((x) => (x === '' ? undefined : Number(x))) };
const TEM_CAMADAS = Object.values(CAMADAS_URL).some((v) => v !== undefined);
const JOVEM = NUM('jovem');
const GENTE: GenesisDigital[] = JOVEM !== undefined
  ? Array.from({ length: NUM('n') ?? 10 }, (_, i) => ({ id: `j${i}`, nome: `Jovem ${i + 1}`, n: 40 + i, altura: 1.76 + (i % 4) * 0.03, porte: 'atletico' as const }))
  : [...GENESIS.filter((g) => !SO || SO.includes(g.id)), { id: 'john', nome: 'O JOHN', n: 17, altura: 1.8, porte: 'atletico' }];
// peito / tecido / calcao: os closes do uniforme (peito a ~0,8 m, a malha a ~0,45 m), onde a textura do pano aparece
const CAMS = { corpo: [4.6, 0, 26], rosto: [1.25, 0, 24], busto: [2.6, 0, 26], peito: [0.8, 0.05, 30], tecido: [0.45, 0.02, 30], calcao: [0.95, 0.1, 30], decisao: [6.5, 0.9, 36], orbita: [7, 1.2, 38], tv: [30, 12, 30] } as const;
type Cam = keyof typeof CAMS;
/** RÉGUA DO CORPO (12/12): câmeras fixas presas num osso — ?alvo=LeftLeg&d=1.1&a=0.1&dy=0 (docs/PLANO-CORPO-ATLETA.md, etapa 0). */
const ALVO = QS.get('alvo');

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
  /** o jogador na tela, para baixar em GLB (corpo + rosto + uniforme com nome de material + clipes) */
  const doc = useRef<{ raizes: THREE.Object3D[]; dnas: PlayerDNA[]; clipes: THREE.AnimationClip[][]; rostos: (RostoDigital | null)[]; jovens: JovemDigital[]; formas: (Float32Array | undefined)[] }>({ raizes: [], dnas: [], clipes: [], rostos: [], jovens: [], formas: [] });
  const [motor, setMotor] = useState<Camadas>(CAMADAS_URL);
  const [genes0, setGenes0] = useState<number[]>([]);
  const [nomes, setNomes] = useState<string[]>([]);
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
    for (const [x, z] of [[-6, -5], [6, -6]] as const) { const c = new THREE.DirectionalLight(0xbcd3ff, 2.2); c.position.set(x, 5, z); cena.add(c); }   // contraluz de estádio: recorta ombro, cabelo e orelha
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), materialDeGrama(14)); chao.receiveShadow = true; cena.add(chao);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    // sombra de contato (AO de tela), só com ?ao=1: ainda marca um retângulo escuro na tela (não é o gramado — tirar o chão do AO não resolveu)
    const comAo = q.get('ao') === '1';
    const comp = comAo ? new EffectComposer(r, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType })) : null, ao = comAo ? new GTAOPass(cena, camera, 2, 2) : null;
    if (ao) {
      // o gramado fica fora do AO (ele é o que marcava o retângulo escuro): o AO é só de contato no corpo
      const ov = ao.overrideVisibility.bind(ao), rv = ao.restoreVisibility.bind(ao);
      ao.overrideVisibility = () => { ov(); chao.visible = false; };
      ao.restoreVisibility = () => { rv(); chao.visible = true; };
    }
    if (comp && ao) { comp.addPass(new RenderPass(cena, camera)); ao.updateGtaoMaterial({ radius: 0.12, distanceExponent: 1.5, thickness: 1, scale: 1.2 }); ao.blendIntensity = 0.8; comp.addPass(ao); comp.addPass(new OutputPass()); }
    const raizes: THREE.Object3D[] = [], mixers: THREE.AnimationMixer[] = [], acoes: Record<string, THREE.AnimationAction>[] = [];
    let morto = false, tocando = '';
    (async () => {
      const x = await new GLTFLoader().loadAsync('/partida3d/jogador.glb');
      const turma = JOVEM !== undefined ? gerarTurma(await carregarDNA(), JOVEM, GENTE.length) : [];
      doc.current.jovens = turma;
      for (const [i, g] of GENTE.entries()) {
        const rosto = g.id === 'john' ? null : await carregarRosto(turma[i]?.parecido ?? g.id);
        const b0 = g.gol ? ELENCO_JOHN.goleiros[0]! : ELENCO_JOHN.linha[0]!;
        const base = await carregarBase(b0.body.base);
        const zero = { ombros: 0, torax: 0, cintura: 0, quadril: 0, bracosComprimento: 0, bracosEspessura: 0, pernasComprimento: 0, coxas: 0, panturrilhas: 0, musculo: 0 };
        const dna = { ...b0, name: g.nome, face: { ...b0.face, morphs: {} }, body: { ...b0.body, ...zero, altura: g.altura }, appearance: { ...b0.appearance, tomPele: rosto ? tomHex(rosto) : undefined, cabelo: 'careca' as const, corCabelo: rosto ? b0.appearance.corCabelo : '', estiloBarba: 'cheia' as const, barba: 1, olhos: undefined, sobrancelha: undefined },
          uniform: { ...b0.uniform, camisa: g.gol ? '#e5d21c' : '#f2c61e', camisa2: g.gol ? '#e5d21c' : '#15161a', camisa3: undefined, padrao: g.gol ? ('liso' as const) : ('listras' as const), calcao: '#15161a', calcao2: '#f2c61e', meiao: g.gol ? '#15161a' : '#f2c61e', detalhe: '#15161a', contorno: '#f4f1ea', sigla: 'OLE', chuteira: q.get('chuteira') ? `#${q.get('chuteira')}` : '#f1f0ec', chuteira2: '#15161a', modeloChuteira: (q.get('modelo') ?? undefined) as Uniforme['modeloChuteira'], segundaPele: q.get('manga') ? `#${q.get('manga')}` : undefined, esparadrapo: (Number(q.get('fita') ?? 0) as 0 | 1 | 2), patrocinador: undefined, numero: g.n, nome: g.nome.split(' ').pop()!.toUpperCase(), gola: 'redonda' as const,
            // tecido e estampa (tecido3d.ts): ?tecido=dryfit|piquet|microfibra|nenhum, ?estampa=<id> (padrão: dry-fit, sem estampa)
            tecido: TEC, estampa: EST } };
        const { boneco } = await montarAtleta(dna);
        if (morto) return;
        if (rosto && q.get('semrosto') !== '1') {
          aplicarRostoDigital(boneco, rosto, q.get('semcabelo') !== '1');
          const forma = turma[i] ? formaDosGenes(await carregarDNA(), turma[i]!.genes) : undefined;
          if (forma || TEM_CAMADAS) await aplicarCamadas(boneco, rosto, { ...CAMADAS_URL, forma });
          doc.current.formas[i] = forma;
        }
        doc.current.rostos[i] = rosto;
        if (rosto) aplicarPorte(boneco, porteDoJogador(g.id, g.porte));
        if (g.premium && q.get('premium') !== '0') {
          try { aplicarCabecaPremium(boneco, await carregarCabecaPremium(g.premium)); } catch (e) { console.warn('[premium] sem a cabeça, segue o rosto digital', e); }
        }
        boneco.position.x = (i - (GENTE.length - 1) / 2) * 1.05; cena.add(boneco); raizes.push(boneco);
        doc.current.raizes = raizes; doc.current.dnas.push(dna as PlayerDNA);
        const mx = new THREE.AnimationMixer(boneco); mixers.push(mx);
        doc.current.clipes.push(x.animations.filter((c) => ['parado', 'corrida', 'chute'].includes(c.name)).map((c) => { const k = redirecionarClipe(c, x.scene, base.scene); k.name = c.name; return k; }));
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
      for (const b of raizes) { relaxarMaos(b, 0.85); if (s.clip === 'parado' && q.get('cru') !== '1') { posturaDeAtleta(b); bracosDeAtleta(b, 0.9, 0.6); nivelarCabeca(b, 0.02, 1, 1); if (q.get('pose') !== '0') pernasParado(b); } }
      const w = el.clientWidth, h = el.clientHeight;
      if (el.dataset.t !== `${w}x${h}`) { el.dataset.t = `${w}x${h}`; r.setSize(w, h, false); comp?.setSize(w, h); } r.domElement.style.cssText = 'width:100%;height:100%'; camera.aspect = w / h;
      const [dist, alt, fov] = CAMS[s.cam], alvo = raizes[s.p];
      const perto = s.cam === 'rosto' || s.cam === 'busto' || s.cam === 'corpo' || s.cam === 'peito' || s.cam === 'tecido' || s.cam === 'calcao';
      v.set(0, 1, 0);
      if (alvo && perto) { let k: THREE.Object3D | undefined; alvo.traverse((o) => { if (o.name.endsWith('Head')) k = o; }); k?.getWorldPosition(v); if (s.cam === 'corpo') v.y = 0.98; else if (s.cam === 'calcao') v.y = 0.86; else v.y += s.cam === 'rosto' ? 0.07 : s.cam === 'peito' || s.cam === 'tecido' ? -0.34 : -0.05; }
      let D = dist as number, A = alt as number;
      if (alvo && ALVO) { let k: THREE.Object3D | undefined; alvo.traverse((o) => { if ((o as THREE.Bone).isBone && o.name.endsWith(ALVO)) k = o; }); k?.getWorldPosition(v); v.y += NUM('dy') ?? 0; D = NUM('d') ?? 1.2; A = NUM('a') ?? 0; }
      camera.fov = fov; camera.position.set(v.x + Math.sin(s.ang) * D, v.y + A, v.z + Math.cos(s.ang) * D); camera.lookAt(v); camera.updateProjectionMatrix();
      if (q.get('pose') !== '0') raizes.forEach((b) => ombroNatural(b));
      raizes.forEach((b) => { b.updateMatrixWorld(true); torcao.ligada = (q.get('torcao') !== '0'); virilha.ligada = (q.get('virilha') !== '0'); cos.ligado = (q.get('cos') === '1'); torcerAntebraco(b); b.updateMatrixWorld(true); poseDoCorpo(b, dt, { suor: NUM('suor') ?? 0, barro: [NUM('sujo') ?? NUM('barro') ?? 0, NUM('sujo') ?? NUM('barro') ?? 0, Math.max(0.15, NUM('sujo') ?? NUM('barro') ?? 0)], resp: 0.5 + 0.5 * Math.sin(t / 900) }); });
      raizes.forEach((b, i) => { if (q.get('pisca')) { if (b.userData.uPisca) b.userData.uPisca.value = Number(q.get('pisca')); } else piscarSozinho(b, t / 1000, i); });
      raizes.forEach((b, i) => { b.visible = !perto || i === s.p; });
      if (comp) comp.render(); else r.render(cena, camera);
      raf = requestAnimationFrame(laco);
    };
    raf = requestAnimationFrame(laco);
    return () => { morto = true; cancelAnimationFrame(raf); comp?.dispose(); pm.dispose(); r.dispose(); r.domElement.remove(); };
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
        <button style={b(false)} onClick={async () => {
          const d = doc.current, boneco = d.raizes[p], dna = d.dnas[p];
          if (!boneco || !dna) return;
          setInfo('exportando…');
          const x0 = boneco.position.x; boneco.position.x = 0;
          try {
            const { glb, relatorio } = await exportarGlb(boneco, dna, d.clipes[p] ?? []);
            const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
            a.download = `olefoot_${GENTE[p]!.id}.glb`; a.click();
            setInfo(`GLB ${(relatorio.bytes / 1e6).toFixed(1)} MB · ${relatorio.triangulos} tri · ${relatorio.ossos} ossos${relatorio.ok ? '' : ' · com aviso'}`);
          } catch (e) { setInfo(`erro no GLB: ${(e as Error).message}`); } finally { boneco.position.x = x0; }
        }}>baixar GLB</button>
        <span id="estado" style={{ fontSize: 12 }}>{info}</span>
      </div>
      {q.get('motor') === '1' && <PainelMotor camadas={motor} genes0={genes0} nomes={nomes} jovem={doc.current.jovens[p]} onAbrir={async () => {
        const r0 = doc.current.rostos[p]; if (!r0) return; const m = await carregarDNA(); setNomes(m.nomes); setGenes0(genesDe(m, doc.current.formas[p] ?? r0.forma).map((x) => +x.toFixed(2)));
      }} onMudar={async (c) => {
        setMotor(c); const r0 = doc.current.rostos[p], b0 = doc.current.raizes[p];
        if (r0 && b0) await aplicarCamadas(b0, r0, { ...c, forma: doc.current.formas[p] });
      }} />}
    </div>
  );
}

/** Painel do motor do rosto (?motor=1): genes do DNA, idade, expressão e marcas da partida no jogador da tela. */
function PainelMotor({ camadas: c, genes0, nomes, jovem, onAbrir, onMudar }: { camadas: Camadas; genes0: number[]; nomes: string[]; jovem?: JovemDigital; onAbrir: () => void; onMudar: (c: Camadas) => void }) {
  const linha = (rotulo: string, v: number | undefined, min: number, max: number, passo: number, mudar: (x: number) => void) => (
    <label style={{ display: 'grid', gridTemplateColumns: '130px 1fr 40px', gap: 6, alignItems: 'center', fontSize: 12 }}>
      <span>{rotulo}</span><input type="range" min={min} max={max} step={passo} value={v ?? 0} onChange={(e) => mudar(Number(e.target.value))} /><span>{(v ?? 0).toFixed(passo < 1 ? 1 : 0)}</span>
    </label>);
  const gene = (i: number) => c.genes?.[i] ?? genes0[i];
  return (
    <div style={{ position: 'absolute', left: 10, bottom: 10, width: 330, maxHeight: '70vh', overflow: 'auto', background: 'rgba(0,0,0,.72)', padding: 10, display: 'grid', gap: 4, font: '500 12px Inter, sans-serif' }}>
      <b>Motor do rosto {jovem ? `· jovem (parecido ${jovem.parecido}, distância ${jovem.distanciaMinima.toFixed(1)})` : ''}</b>
      {linha('idade', c.idade ?? 24, 17, 42, 1, (x) => onMudar({ ...c, idade: x }))}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>{(Object.keys(EXPRESSOES) as Expressao[]).map((e) => (
        <button key={e} onClick={() => onMudar({ ...c, expressao: e })} style={{ background: (c.expressao ?? 'neutra') === e ? '#F2E61E' : '#222', color: (c.expressao ?? 'neutra') === e ? '#111' : '#eee', padding: '4px 6px', fontSize: 11 }}>{e}</button>))}</div>
      {linha('suor', c.suor, 0, 1, 0.1, (x) => onMudar({ ...c, suor: x }))}
      {linha('barro', c.barro, 0, 1, 0.1, (x) => onMudar({ ...c, barro: x }))}
      {linha('corte', c.corte, 0, 1, 0.1, (x) => onMudar({ ...c, corte: x }))}
      {linha('detalhe', c.detalhe ?? 1, 0, 2.5, 0.1, (x) => onMudar({ ...c, detalhe: x }))}
      <button onClick={onAbrir} style={{ background: '#222', color: '#eee', padding: 4 }}>DNA deste rosto (genes 1–8)</button>
      {genes0.length > 0 && genes0.slice(0, 8).map((_, i) => linha(`${i + 1} ${nomes[i] ?? ''}`, gene(i), -3, 3, 0.1, (x) => { const g = [...(c.genes ?? [])]; g[i] = x; onMudar({ ...c, genes: g }); }))}
    </div>);
}
