/**
 * DEV — /dev/semelhanca: o rosto gerado PARECE com a pessoa? Gera a cabeça de cada foto com o gerador do app, fotografa
 * a cabeça de frente (luz neutra) e mede contra cada foto com a mesma régua da selfie (mesmaPessoa: forma dos 51 pontos
 * de osso + aparência do retrato alinhado). A matriz gerado × foto tem que ganhar na diagonal; a cabeça CRUA do JOHN é a
 * linha de base (se o gerado não ganha dela, o gerador não está trazendo a pessoa).
 * Fotos fora do git: public/partida3d/comprado/_teste/<nome>.png. ?fotos=a,b,c
 */
import { useEffect, useState } from 'react';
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

async function fotografar(rosto: RostoGerado | null): Promise<HTMLCanvasElement> {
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
  const cam = new THREE.PerspectiveCamera(22, 768 / 1024, 0.05, 20);
  cam.position.set(cabeca.x, cabeca.y + 0.06, cabeca.z + 0.85); cam.lookAt(cabeca.x, cabeca.y + 0.06, cabeca.z);
  r.render(cena, cam);
  const c = document.createElement('canvas'); c.width = 768; c.height = 1024; c.getContext('2d')!.drawImage(r.domElement, 0, 0);
  r.dispose();
  return c;
}

interface Linha { nome: string; foto: string; gerado: string; rostoFoto: Rosto | null; rostoGerado: Rosto | null }

export default function Semelhanca() {
  const [log, setLog] = useState<string[]>([]);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [base, setBase] = useState<{ img: string; rosto: Rosto | null } | null>(null);
  useEffect(() => {
    const nomes = (new URLSearchParams(location.search).get('fotos') ?? 'jonhnes').split(',');
    const diz = (s: string) => setLog((l) => [...l, s]);
    void (async () => {
      const det = await detectorDeImagem();
      const medir = (c: HTMLCanvasElement) => { const m = medirResultado(c, det.detect(c)); return m.pontos ? rostoDe(c, m.pontos) : null; };
      const cru = await fotografar(null);
      const b = { img: cru.toDataURL('image/jpeg', 0.85), rosto: medir(cru) };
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
        const r = await gerarRosto(c, { estilo: 'curto', barba: 'sem', cor: corMedida ? corMaisPerto(corMedida).id : 'preto', pele: 1 }, 12345);
        const g = await fotografar(r);
        out.push({ nome, foto: c.toDataURL('image/jpeg', 0.85), gerado: g.toDataURL('image/jpeg', 0.85), rostoFoto: rostoDe(c, m.pontos), rostoGerado: medir(g) });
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
