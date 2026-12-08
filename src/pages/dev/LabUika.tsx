/**
 * /dev/uika — TESTE (só DEV): cabeça UIKA (splats, fora do git em public/partida3d/premium/uika/) no corpo do JOHN,
 * com o mesmo estádio/luz/uniforme do /dev/digital. Não mexe no jogo.
 * ?id=001&cam=rosto|busto|corpo&ang=0&giro=1  · ajuste ao vivo: window.__uika.ajuste({ ox, oy, oz, esc, rx }) / .grade({...})
 */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js';
import { redirecionarClipe } from '@/partida3d/redirecionar';
import { fundoDeEstadio, materialDeGrama } from '@/partida3d/cenario3d';
import { animarSemAcumular, bracosDeAtleta, nivelarCabeca, posturaDeAtleta, relaxarMaos } from '@/partida3d/postura';
import { carregarBase, montarAtleta } from '@/player-lab/character/atleta';
import { ehPeca } from '@/player-lab/character/corpoBase';
import { ELENCO_JOHN } from '@/player-lab/player-dna/elenco';
import { GENESIS } from '@/player-lab/digital/elencoDigital';
import { PORTES, aplicarPorte, ombroNatural, pernasParado } from '@/player-lab/digital/corpoDigital';
import { aplicarRostoDigital, carregarRosto, tomHex } from '@/player-lab/digital/rostoDigital';
import { carregarCabecaSplat, type CabecaSplat, type Grade } from '@/player-lab/uika/splatCabeca';

const CAMS = { corpo: [4.6, 0, 26], rosto: [1.25, 0, 24], busto: [2.6, 0, 26], close: [0.8, 0, 22], heroi: [0.9, -0.16, 22] } as const;
type Cam = keyof typeof CAMS;
/**
 * Corpo à altura do rosto (TESTE): mesmos shaders do jogo (padrão da camisa, tom de pele), só que em material
 * físico — brilho de tecido (sheen) no uniforme e pele com penugem + luz que atravessa (receita da pele Premium).
 */
function materialFisico(o: THREE.MeshStandardMaterial, extra: Partial<THREE.MeshPhysicalMaterialParameters>, sss = 0): THREE.MeshPhysicalMaterial {
  const f = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(f, o);
  f.defines = { STANDARD: '', PHYSICAL: '' };
  Object.assign(f, extra);
  const antes = o.onBeforeCompile.bind(o), chave = o.customProgramCacheKey.bind(o);
  f.customProgramCacheKey = () => `${chave()}-fisico-${sss}`;
  f.onBeforeCompile = (sh, rd) => {
    antes(sh, rd);
    if (sss) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.30, 0.10, 0.06) * ${sss.toFixed(2)};`);
  };
  return f;
}
function melhorarCorpo(boneco: THREE.Object3D): void {
  boneco.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.isMeshStandardMaterial || (mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) return;
    const nome = String(m.userData.matOriginal ?? mat.name ?? '');
    if (ehPeca(nome, '(braco|perna)')) m.material = materialFisico(mat, { roughness: 0.58, sheen: 0.35, sheenRoughness: 0.8, sheenColor: new THREE.Color('#d98c74'), specularIntensity: 0.45 }, 0.35);
    else if (/^(camisa|calcao|meiao)/i.test(nome)) m.material = materialFisico(mat, { roughness: 0.78, metalness: 0, sheen: 0.22, sheenRoughness: 0.5, sheenColor: new THREE.Color('#a8a8a8'), specularIntensity: 0.3 });
  });
}

export interface Ajuste { ox: number; oy: number; oz: number; esc: number; rx: number }

export default function LabUika() {
  const q = new URLSearchParams(window.location.search);
  const id = q.get('id') ?? '001';
  const host = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState('carregando…');
  const [cam, setCam] = useState<Cam>((q.get('cam') as Cam) in CAMS ? (q.get('cam') as Cam) : 'rosto');
  const [ang, setAng] = useState(Number(q.get('ang') ?? 0));
  const [uika, setUika] = useState(q.get('uika') !== '0');
  const est = useRef({ cam, ang, uika });
  est.current = { cam, ang, uika };

  useEffect(() => {
    const el = host.current!;
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Number(q.get('px') ?? 2)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(r.domElement);
    const BRANCO = q.get('branco') === '1'; // fundo branco e sem grama: vistas de referência para o UIKA
    const cena = new THREE.Scene(); cena.background = BRANCO ? new THREE.Color('#ffffff') : fundoDeEstadio();
    const pm = new THREE.PMREMGenerator(r); cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; cena.environmentIntensity = 0.45;
    cena.add(new THREE.HemisphereLight(0xdfe8f5, 0x24331c, 0.35));
    const sol = new THREE.DirectionalLight(0xfff6ea, 2.6); sol.position.set(3.5, 7, 6); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
    Object.assign(sol.shadow.camera, { left: -4, right: 4, top: 3, bottom: -1, near: 1, far: 20 }); cena.add(sol);
    for (const [x, z] of [[-6, -5], [6, -6]] as const) { const c = new THREE.DirectionalLight(0xbcd3ff, 1.5); c.position.set(x, 5, z); cena.add(c); }
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), materialDeGrama(14)); chao.receiveShadow = true; cena.add(chao);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
    // PROFUNDIDADE DE CAMPO de TV (lente longa): estádio e grama desfocados, atleta nítido. O fundo vai para um
    // alvo HDR, é borrado (separável) e volta como primeira camada; o atleta é desenhado por cima.
    const fundo = cena.background as THREE.Texture | THREE.Color;
    const rtA = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }), rtB = rtA.clone();
    const borraH = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(HorizontalBlurShader.uniforms), vertexShader: HorizontalBlurShader.vertexShader, fragmentShader: HorizontalBlurShader.fragmentShader });
    const borraV = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(VerticalBlurShader.uniforms), vertexShader: VerticalBlurShader.vertexShader, fragmentShader: VerticalBlurShader.fragmentShader });
    const copia = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, uFundo: { value: Number(q.get('fundo') ?? 0.72) } }, toneMapped: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D t; uniform float uFundo; varying vec2 vUv; void main() { gl_FragColor = texture2D(t, vUv);
  vec2 q = vUv - 0.5; gl_FragColor.rgb *= uFundo * (1.0 - 0.55 * dot(q, q) * 2.0); // fundo mais baixo + vinheta: o rosto salta
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    const quad = new FullScreenQuad(borraH);
    const DOF = Number(q.get('dof') ?? 1);
    const desenhar = (w: number, h: number, perto: boolean) => {
      if (!DOF || !perto || BRANCO) { cena.background = fundo; chao.visible = !BRANCO; r.setRenderTarget(null); r.render(cena, camera); return; }
      const bw = Math.max(1, w >> 1), bh = Math.max(1, h >> 1);
      if (rtA.width !== bw || rtA.height !== bh) { rtA.setSize(bw, bh); rtB.setSize(bw, bh); }
      const vis = boneco?.visible ?? false, sv = suporte.visible;
      if (boneco) boneco.visible = false; suporte.visible = false;
      cena.background = fundo; chao.visible = true;
      r.setRenderTarget(rtA); r.render(cena, camera);
      for (let k = 0; k < 3; k++) {
        quad.material = borraH; borraH.uniforms.tDiffuse!.value = rtA.texture; borraH.uniforms.h!.value = (DOF * 1.6) / bw; r.setRenderTarget(rtB); quad.render(r);
        quad.material = borraV; borraV.uniforms.tDiffuse!.value = rtB.texture; borraV.uniforms.v!.value = (DOF * 1.6) / bh; r.setRenderTarget(rtA); quad.render(r);
      }
      r.setRenderTarget(null);
      quad.material = copia; copia.uniforms.t!.value = rtA.texture; quad.render(r);
      if (boneco) boneco.visible = vis; suporte.visible = sv;
      cena.background = null; chao.visible = false;
      const ac = r.autoClear; r.autoClear = false; r.clearDepth(); r.render(cena, camera); r.autoClear = ac;
    };
    let boneco: THREE.Object3D | null = null, mixer: THREE.AnimationMixer | null = null, cabeca: CabecaSplat | null = null;
    let osso: THREE.Bone | null = null, preso = 0, morto = false;
    const suporte = new THREE.Group(); suporte.name = 'suporte-uika';
    const aj: Ajuste = { ox: Number(q.get('ox') ?? 0), oy: Number(q.get('oy') ?? 0.045), oz: Number(q.get('oz') ?? 0.02), esc: Number(q.get('esc') ?? 1), rx: Number(q.get('rx') ?? 0) };
    const escondidas: THREE.Object3D[] = [];

    /** Prende a cabeça no osso Head: na pose de agora, rosto para +z, em pé; depois ela segue o osso. */
    const prender = () => {
      if (!osso || !cabeca || !boneco) return;
      boneco.updateMatrixWorld(true);
      const pOsso = new THREE.Vector3(), qOsso = new THREE.Quaternion(), sOsso = new THREE.Vector3();
      osso.matrixWorld.decompose(pOsso, qOsso, sOsso);
      const qRaiz = boneco.getWorldQuaternion(new THREE.Quaternion());
      const qDesejo = qRaiz.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(aj.rx, 0, 0)));
      const pDesejo = pOsso.clone().add(new THREE.Vector3(aj.ox, aj.oy, aj.oz).applyQuaternion(qRaiz));
      // o osso tem escala não uniforme (aplicarPorte): pendurar a cabeça nele cisalha os splats.
      // Guarda só o deslocamento/rotação relativos (sem escala) e segue o osso a cada quadro.
      const inv = qOsso.clone().invert();
      rel.p.copy(pDesejo).sub(pOsso).applyQuaternion(inv);
      rel.q.copy(inv).multiply(qDesejo);
      if (suporte.parent !== cena) cena.add(suporte);
      suporte.scale.setScalar(aj.esc);
    };
    const rel = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
    const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
    const seguir = () => {
      if (!osso || suporte.parent !== cena) return;
      osso.updateWorldMatrix(true, false);
      osso.matrixWorld.decompose(_p, _q, _s);
      suporte.quaternion.copy(_q).multiply(rel.q);
      suporte.position.copy(rel.p).applyQuaternion(_q).add(_p);
    };

    (async () => {
      const g = GENESIS.find((x) => x.id === id) ?? GENESIS[0]!;
      const x = await new GLTFLoader().loadAsync('/partida3d/jogador.glb');
      const rosto = await carregarRosto(g.id);
      const b0 = ELENCO_JOHN.linha[0]!;
      const base = await carregarBase(b0.body.base);
      const zero = { ombros: 0, torax: 0, cintura: 0, quadril: 0, bracosComprimento: 0, bracosEspessura: 0, pernasComprimento: 0, coxas: 0, panturrilhas: 0, musculo: 0 };
      const dna = { ...b0, name: g.nome, face: { ...b0.face, morphs: {} }, body: { ...b0.body, ...zero, altura: g.altura }, appearance: { ...b0.appearance, tomPele: rosto ? tomHex(rosto) : undefined, cabelo: 'careca' as const, corCabelo: rosto ? b0.appearance.corCabelo : '', estiloBarba: 'cheia' as const, barba: 1, olhos: undefined, sobrancelha: undefined },
        uniform: { ...b0.uniform, camisa: '#f2c61e', camisa2: '#15161a', camisa3: undefined, padrao: 'listras' as const, calcao: '#15161a', calcao2: '#f2c61e', meiao: '#f2c61e', detalhe: '#15161a', contorno: '#f4f1ea', sigla: 'OLE', chuteira: '#f1f0ec', chuteira2: '#15161a', patrocinador: undefined, numero: g.n, nome: g.nome.split(' ').pop()!.toUpperCase(), gola: 'redonda' as const } };
      const m = await montarAtleta(dna);
      if (morto) return;
      boneco = m.boneco;
      if (rosto) aplicarRostoDigital(boneco, rosto); // a cabeça de hoje: aparece quando a câmera vai para trás
      aplicarPorte(boneco, PORTES[g.porte]);
      if (q.get('tecido') !== '0') melhorarCorpo(boneco);
      // pele do corpo puxada para a do rosto UIKA (multiplica o tom do rosto digital antigo)
      const pele = q.get('pele') ?? '#9c9389';
      boneco.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (mm?.color && ehPeca(String(o.userData.matOriginal ?? mm.name ?? ''), '(braco|perna)')) mm.color.set(pele); });
      cena.add(boneco);
      mixer = new THREE.AnimationMixer(boneco);
      const parado = x.animations.find((c) => c.name === 'parado');
      if (parado) mixer.clipAction(redirecionarClipe(parado, x.scene, base.scene)).play();
      boneco.traverse((o) => { if (o.name.endsWith('Head') && (o as THREE.Bone).isBone) osso = o as THREE.Bone; });
      boneco.traverse((o) => {
        const sm = o as THREE.SkinnedMesh;
        if (!sm.isSkinnedMesh) return;
        const nome = String(sm.userData.matOriginal ?? (sm.material as THREE.Material).name ?? '');
        if (ehPeca(nome, 'cabeca') || nome.startsWith('cabelo_') || sm.userData.cabeloDigital || /cabelo-digital/.test((sm.material as THREE.Material).customProgramCacheKey?.() ?? '')) escondidas.push(sm);
      });
      cabeca = await carregarCabecaSplat(`/partida3d/premium/uika/${q.get('bin') ?? `g${g.id}`}.bin`);
      suporte.add(cabeca.malha);
      cabeca.grade({ reluz: Number(q.get('reluz') ?? 0.55), contraluz: Number(q.get('contraluz') ?? 0.22), exposicao: Number(q.get('expo') ?? 1), temperatura: Number(q.get('temp') ?? -0.35), saturacao: Number(q.get('sat') ?? 0.9) });
      setInfo(`${g.nome} · ${cabeca.n} splats`);
      (window as unknown as Record<string, unknown>).__uika = {
        cabeca, aj, boneco, r, cena, camera,
        ajuste: (o: Partial<Ajuste>) => { Object.assign(aj, o); preso = 0; },
        grade: (o: Partial<Grade>) => cabeca!.grade(o),
      };
    })().catch((e) => setInfo(`erro: ${(e as Error).message}`));

    let antes = performance.now(), raf = 0; const v = new THREE.Vector3(), frente = new THREE.Vector3(), paraCam = new THREE.Vector3();
    const LIMITE_TRAS = Number(q.get('tras') ?? -0.17);
    const laco = (t: number) => {
      const dt = Math.min(0.05, (t - antes) / 1000); antes = t;
      const s = est.current;
      if (boneco && mixer) {
        // ?t=1.2 congela o parado nesse instante (comparar rodadas no mesmo quadro)
        if (q.get('t')) { mixer.setTime(0); animarSemAcumular(boneco, mixer, Number(q.get('t'))); } else animarSemAcumular(boneco, mixer, dt);
        relaxarMaos(boneco); posturaDeAtleta(boneco); bracosDeAtleta(boneco, 0.9); nivelarCabeca(boneco, 0.06); pernasParado(boneco); ombroNatural(boneco);
        if (preso++ === 5) prender();
        seguir();
        // UIKA só onde a foto enxergou: câmera a até ~100° do rosto; atrás disso, a cabeça de hoje
        frente.set(0, 0, 1).applyQuaternion(suporte.quaternion);
        paraCam.copy(camera.position).sub(suporte.position).normalize();
        const usa = s.uika && preso > 5 && frente.dot(paraCam) > LIMITE_TRAS;
        for (const o of escondidas) o.visible = !usa;
        suporte.visible = usa;
      }
      const w = el.clientWidth, h = el.clientHeight;
      if (el.dataset.t !== `${w}x${h}`) { el.dataset.t = `${w}x${h}`; r.setSize(w, h, false); }
      r.domElement.style.cssText = 'width:100%;height:100%'; camera.aspect = w / h;
      const [dist, alt, fov] = CAMS[s.cam];
      v.set(0, 1, 0);
      if (osso) { (osso as THREE.Bone).getWorldPosition(v); v.y += s.cam === 'corpo' ? 0 : s.cam === 'busto' ? -0.05 : 0.07; if (s.cam === 'corpo') v.y = 0.98; }
      const a = q.get('giro') === '1' ? t / 3000 : s.ang;
      camera.fov = fov; camera.position.set(v.x + Math.sin(a) * dist, v.y + alt, v.z + Math.cos(a) * dist); camera.lookAt(v); camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      if (cabeca) { const d = r.getDrawingBufferSize(new THREE.Vector2()); cabeca.tela(d.x, d.y); cabeca.ordenar(camera); }
      const d2 = r.getDrawingBufferSize(new THREE.Vector2()); desenhar(d2.x, d2.y, s.cam !== 'corpo'); raf = requestAnimationFrame(laco);
    };
    raf = requestAnimationFrame(laco);
    return () => { morto = true; cancelAnimationFrame(raf); pm.dispose(); r.dispose(); r.domElement.remove(); };
  }, []);

  const b = (on: boolean): React.CSSProperties => ({ background: on ? '#F2E61E' : 'rgba(0,0,0,.6)', color: on ? '#111' : '#f4f1ea', padding: '8px 10px', font: '600 13px Inter, sans-serif' });
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0b0f17', color: '#f4f1ea' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      <div style={{ position: 'absolute', inset: '10px 10px auto', display: q.get('limpo') ? 'none' : 'flex', gap: 5, flexWrap: 'wrap' }}>
        {(Object.keys(CAMS) as Cam[]).map((c) => <button key={c} style={b(cam === c)} onClick={() => setCam(c)}>{c}</button>)}
        {[['frente', 0], ['45°', 0.75], ['perfil', 1.57], ['costas', 3.14]].map(([n, a]) => <button key={n} style={b(ang === a)} onClick={() => setAng(a as number)}>{n}</button>)}
        <button style={b(uika)} onClick={() => setUika((x) => !x)}>UIKA</button>
        <span id="estado" style={{ fontSize: 12 }}>{info}</span>
      </div>
    </div>
  );
}
