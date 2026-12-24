/**
 * DEV — /dev/semelhanca: o rosto gerado PARECE com a pessoa? Gera a cabeça de cada foto com o gerador do app, fotografa
 * a cabeça de frente (luz neutra) e mede contra cada foto com a mesma régua da selfie (mesmaPessoa: forma dos 51 pontos
 * de osso + aparência do retrato alinhado). A matriz gerado × foto tem que ganhar na diagonal; a cabeça CRUA do JOHN é a
 * linha de base (se o gerado não ganha dela, o gerador não está trazendo a pessoa).
 * Fotos fora do git: public/partida3d/comprado/_teste/<nome>.png. ?fotos=a,b,c
 */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clone as clonarEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { detectorDeImagem, distanciaDeForma, medirResultado, mesmaPessoa, paraCanvas, rostoDe, type Rosto } from '@/criarJogador/deteccao';
import { corDoCabeloNaFoto, gerarRosto, type RostoGerado } from '@/criarJogador/gerador';
import { corMaisPerto } from '@/criarJogador/estilos';
import { vestirAtleta } from '@/partida3d/uniforme3d';
import { unificarEsqueleto } from '@/partida3d/mixamo3d';
import { PASTA_CORPO } from '@/player-lab/character/corpoBase';
import { aplicarRostoDigital, rostoDeDados, tomHex } from '@/player-lab/digital/rostoDigital';

/** `dist` = distância da câmera em metros (4 = quase sem perspectiva, como foto de estúdio; 0,4 = selfie de braço). */
async function fotografar(rosto: RostoGerado | null, dist = 4): Promise<HTMLCanvasElement> {
  const g = await new GLTFLoader().loadAsync(`${PASTA_CORPO}jogador01.glb`);
  const raiz = clonarEsqueleto(g.scene) as THREE.Group;
  unificarEsqueleto(raiz);
  const dados = rosto ? await rostoDeDados({ ...rosto }, true) : null;
  vestirAtleta(raiz, { camisa: '#888', calcao: '#222', calcao2: '#888', meiao: '#888', detalhe: '#222', contorno: '#eee', padrao: 'liso', numero: 1, nome: 'X', sigla: 'OLE', tecido: 'dryfit', pastaTexturas: '/partida3d/atletas/texturas/', ...(dados ? { tomPele: tomHex(dados) } : {}), cabelo: 'careca', barba: 0 });
  if (dados) aplicarRostoDigital(raiz, dados);
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(768, 1024); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const cena = new THREE.Scene(); cena.background = new THREE.Color('#9aa0a6');
  const pm = new THREE.PMREMGenerator(r); cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; cena.environmentIntensity = 0.6;
  const luz = new THREE.DirectionalLight(0xffffff, 1.6); luz.position.set(0, 2, 4); cena.add(luz);
  cena.add(raiz); raiz.updateMatrixWorld(true);
  // mira na cabeça: o osso Head
  let cabeca = new THREE.Vector3(0, 1.62, 0);
  raiz.traverse((o) => { if (/head$/i.test(o.name) && (o as THREE.Bone).isBone) cabeca = o.getWorldPosition(new THREE.Vector3()); });
  // enquadra ~0,42 m de altura na distância pedida (o rosto ocupa o mesmo tanto da imagem em qualquer distância)
  const fov = (2 * Math.atan(0.21 / dist) * 180) / Math.PI;
  const cam = new THREE.PerspectiveCamera(fov, 768 / 1024, 0.05, 30);
  cam.position.set(cabeca.x, cabeca.y + 0.06, cabeca.z + dist); cam.lookAt(cabeca.x, cabeca.y + 0.06, cabeca.z);
  r.render(cena, cam);
  const c = document.createElement('canvas'); c.width = 768; c.height = 1024; c.getContext('2d')!.drawImage(r.domElement, 0, 0);
  r.dispose();
  return c;
}

/** Proporções do rosto (2D, na escala da distância entre os olhos): o que o olho humano lê como "parece". */
const MEDIDAS: [string, number, number][] = [
  ['largura', 234, 454], ['mandíbula', 172, 397], ['queixo', 136, 365], ['altura', 10, 152], ['testa', 10, 168],
  ['nariz larg.', 129, 358], ['nariz comp.', 168, 2], ['boca', 61, 291], ['nariz-queixo', 2, 152], ['olho-boca', 159, 13],
];
export function proporcoes(p: [number, number, number][]): number[] {
  const d = (a: number, b: number) => Math.hypot(p[a]![0] - p[b]![0], p[a]![1] - p[b]![1]);
  const olhos = d(33, 263) || 1;
  return MEDIDAS.map(([, a, b]) => d(a, b) / olhos);
}
/** Erro médio das proporções em % (|log| da razão). */
export const erroDeProporcao = (a: number[], b: number[]) => (a.reduce((s, x, i) => s + Math.abs(Math.log(x / b[i]!)), 0) / a.length) * 100;

interface Linha { nome: string; foto: string; gerado: string; rostoFoto: Rosto | null; rostoGerado: Rosto | null; propFoto: number[]; propGerado: number[] | null; cor: string }

export default function Semelhanca() {
  const [log, setLog] = useState<string[]>([]);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [base, setBase] = useState<{ img: string; rosto: Rosto | null } | null>(null);
  const uma = useRef(false);
  useEffect(() => {
    if (uma.current) return; uma.current = true;
    const q = new URLSearchParams(location.search);
    const estilo = q.get('estilo') ?? 'curto', barba = q.get('barba') ?? 'sem';
    // ajuste do gerador pra comparar: ?normLarg=0.2&zK=0.5&forca=1.2&fov=50&queixo=0.02&semBarba=0
    const aj: Record<string, number> = {}; for (const k of ['normLarg', 'zK', 'forca', 'fov', 'queixo', 'semBarba', 'procBarba', 'barbaPintada']) if (q.get(k)) aj[k] = Number(q.get(k));
    (globalThis as unknown as { __geradorAjuste?: unknown }).__geradorAjuste = aj;
    const nomes = (new URLSearchParams(location.search).get('fotos') ?? 'jonhnes').split(',');
    const diz = (s: string) => setLog((l) => [...l, s]);
    void (async () => {
      const det = await detectorDeImagem();
      const medir = (c: HTMLCanvasElement) => { const m = medirResultado(c, det.detect(c)); return m.pontos ? rostoDe(c, m.pontos) : null; };
      const medirProp = (c: HTMLCanvasElement) => { const m = medirResultado(c, det.detect(c)); return m.pontos ? proporcoes(m.pontos) : null; };
      if (q.get('simular')) {
        // CIRCUITO FECHADO: a cabeça gerada de cada foto vira a "pessoa" (verdade conhecida). Tira a selfie dela a 40 cm,
        // gera de novo a partir da selfie (sem e com a correção de perspectiva) e da foto de longe, e compara as proporções.
        const aj = (globalThis as unknown as { __geradorAjuste: Record<string, number> }).__geradorAjuste;
        const base0 = { ...aj }, res: Record<string, unknown> = {};
        const hfov = (2 * Math.atan(Math.tan(Math.atan(0.21 / 0.4)) * 0.75) * 180) / Math.PI;
        for (const nome of nomes) {
          const im = new Image(); im.src = `${PASTA_CORPO}_teste/${nome}.png`; await im.decode();
          const c = paraCanvas(im, 1280);
          const pessoa = await gerarRosto(c, { estilo: 'curto', barba: 'sem', cor: 'preto', pele: 1 }, 1);
          const verdade = await fotografar(pessoa, 4), selfie = await fotografar(pessoa, 0.4);
          const pv = medirProp(verdade)!, ps = medirProp(selfie)!;
          res[`${nome} selfie crua × verdade`] = +erroDeProporcao(ps, pv).toFixed(1);
          const rodar = async (foto: HTMLCanvasElement, fov: number) => { Object.assign(aj, base0, { fov }); const r = await gerarRosto(foto, { estilo: 'curto', barba: 'sem', cor: 'preto', pele: 1 }, 1); const g = await fotografar(r, 4); return erroDeProporcao(medirProp(g)!, pv); };
          res[`${nome} de longe`] = +(await rodar(verdade, 0)).toFixed(1);
          res[`${nome} selfie sem correção`] = +(await rodar(selfie, 0)).toFixed(1);
          res[`${nome} selfie corrigida (${hfov.toFixed(0)}°)`] = +(await rodar(selfie, hfov)).toFixed(1);
          diz(`${nome}: ${JSON.stringify(Object.fromEntries(Object.entries(res).filter(([k]) => k.startsWith(nome))))}`);
        }
        Object.assign(aj, base0);
        (window as unknown as { __semelhanca?: unknown }).__semelhanca = res;
        return;
      }
      const cru = await fotografar(null);
      const b = { img: cru.toDataURL('image/jpeg', 0.85), rosto: medir(cru) };
      const propJohn = medirProp(cru);
      setBase(b);
      diz(`JOHN cru: ${b.rosto ? 'rosto achado' : 'SEM rosto'}`);
      const out: Linha[] = [];
      for (const nome of nomes) {
        const im = new Image(); im.src = `${PASTA_CORPO}_teste/${nome}.png`; await im.decode();
        const c = paraCanvas(im, 1280);
        const m = medirResultado(c, det.detect(c));
        if (!m.pontos) { diz(`${nome}: rosto não achado na foto`); continue; }
        const corMedida = corDoCabeloNaFoto(c, m.pontos);
        const t0 = performance.now();
        const cor = corMedida ? corMaisPerto(corMedida).id : 'preto';
        const r = await gerarRosto(c, { estilo, barba, cor, pele: 1 }, 12345);
        const g = await fotografar(r);
        out.push({ nome, foto: c.toDataURL('image/jpeg', 0.85), gerado: g.toDataURL('image/jpeg', 0.85), rostoFoto: rostoDe(c, m.pontos), rostoGerado: medir(g), propFoto: proporcoes(m.pontos), propGerado: medirProp(g), cor: `${cor}${corMedida ? ` (${corMedida.map((x) => x.toFixed(2)).join(',')})` : ''}` });
        diz(`${nome}: gerado em ${((performance.now() - t0) / 1000).toFixed(1)} s`);
        setLinhas([...out]);
      }
      // matriz: gerado (linha) × foto (coluna), e o JOHN cru × cada foto
      const res: Record<string, unknown> = {};
      for (const a of out) for (const f of out) {
        if (!a.rostoGerado || !f.rostoFoto) continue;
        const q = mesmaPessoa(f.rostoFoto, a.rostoGerado);
        res[`${a.nome}>${f.nome}`] = { forma: +q.forma.toFixed(4), aparencia: +q.aparencia.toFixed(3), ok: q.ok };
      }
      for (const f of out) if (b.rosto && f.rostoFoto) { const q = mesmaPessoa(f.rostoFoto, b.rosto); res[`JOHN>${f.nome}`] = { forma: +q.forma.toFixed(4), aparencia: +q.aparencia.toFixed(3), ok: q.ok }; }
      for (const a of out) for (const f of out) if (a.propGerado) res[`prop ${a.nome}>${f.nome}`] = +erroDeProporcao(a.propGerado, f.propFoto).toFixed(1);
      for (const f of out) if (propJohn) res[`prop JOHN>${f.nome}`] = +erroDeProporcao(propJohn, f.propFoto).toFixed(1);
      for (const f of out) for (const h of out) if (f !== h) res[`prop foto ${f.nome}~${h.nome}`] = +erroDeProporcao(f.propFoto, h.propFoto).toFixed(1);
      for (const a of out) res[`cor ${a.nome}`] = a.cor;
      for (const a of out) if (a.propGerado) res[`detalhe ${a.nome}`] = MEDIDAS.map(([n], i) => `${n} ${a.propFoto[i]!.toFixed(2)}→${a.propGerado![i]!.toFixed(2)}${propJohn ? ` (J ${propJohn[i]!.toFixed(2)})` : ''}`).join(' | ');
      for (const f of out) for (const h of out) if (f !== h && f.rostoFoto && h.rostoFoto) res[`foto ${f.nome}~${h.nome}`] = { forma: +distanciaDeForma(f.rostoFoto.forma, h.rostoFoto.forma).toFixed(4) };
      (window as unknown as { __semelhanca?: unknown }).__semelhanca = res;
      diz('pronto');
    })().catch((e) => { diz(`ERRO ${(e as Error).message}`); (window as unknown as { __semelhanca?: unknown }).__semelhanca = { erro: String(e) }; });
  }, []);
  return (
    <div style={{ padding: 12, color: '#eee', background: '#111', minHeight: '100vh', fontFamily: 'monospace', fontSize: 12 }}>
      {log.map((l, i) => <div key={i}>{l}</div>)}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        {base && <figure style={{ margin: 0 }}><img src={base.img} alt="" style={{ height: 300 }} /><figcaption>JOHN cru</figcaption></figure>}
        {linhas.map((l) => (
          <figure key={l.nome} style={{ margin: 0, display: 'flex', gap: 4 }}>
            <img src={l.foto} alt="" style={{ height: 300 }} /><img src={l.gerado} alt="" style={{ height: 300 }} />
            <figcaption>{l.nome}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
