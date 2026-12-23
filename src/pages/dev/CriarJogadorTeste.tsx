/**
 * DEV — /dev/criar-jogador-teste: o gerador do app (src/criarJogador) com a foto e a RECEITA de um Genesis no ar,
 * comparado com os arquivos dele (forma_XXX.bin, normal_XXX.bin). A foto fica fora do git
 * (public/partida3d/comprado/_teste/foto_XXX.png). ?id=007
 */
import { useEffect, useState } from 'react';
import { detectorDeImagem } from '@/criarJogador/deteccao';
import { prepararGerador } from '@/criarJogador/gerador';
import { gerarRostoDaFoto, imagemDe } from '@/criarJogador/gerarRosto';
import { PASTA_CORPO } from '@/player-lab/character/corpoBase';

const std = (hl: number, r = 0) => [[0, hl], [0.40, hl - 0.01 + r], [0.62, hl - 0.06 + r], [0.82, hl - 0.24 + r * 0.7], [0.98, 0.12], [1.20, -0.08], [1.42, -0.20], [1.57, -0.18], [1.68, 0.10], [1.90, 0.12], [2.03, -0.14], [2.22, -0.44], [2.75, -0.58], [3.2, -0.60]];
const CFG: Record<string, Record<string, unknown>> = {
  '007': { linha: std(0.64), irreg: 0.03, mole: 0.028, fade: [0.40, -0.40, 0.62], sobe: [0.35, 0.70], lado: 0.0012, alt: 0.011, chato: 0.5, tex: 'crespo', barba: 0, passo: 0.0048, minU: 0.30, fios: 'cacho', tipo: 'lamina' },
  '045': { linha: std(0.64), irreg: 0.06, mole: 0.035, fade: [0.84, -0.3, 0.30], sobe: [0.25, 0.72], lado: 0.0025, alt: 0.009, chato: 0.2, barba: 0, passo: 0.0058, minU: 0.12, fios: 'curto', dir: 'frente', cLado: 0.007, cTopo: 0.021, lg: 0.0085, tipo: 'lamina' },
};
const COR: Record<string, number[]> = { '007': [0.010, 0.008, 0.007], '045': [0.010, 0.009, 0.008] };

export default function CriarJogadorTeste() {
  const [log, setLog] = useState<string[]>([]);
  const [tex, setTex] = useState<string | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('id') ?? '007';
    const diz = (s: string) => setLog((l) => [...l, s]);
    void (async () => {
      const t0 = performance.now();
      const det = await detectorDeImagem();
      const base = await prepararGerador();
      diz(`base pronta ${((performance.now() - t0) / 1000).toFixed(1)} s`);
      const im = await imagemDe(`${PASTA_CORPO}_teste/foto_${id}.png`);
      const t1 = performance.now();
      const r = await gerarRostoDaFoto(det, base, im, CFG[id], COR[id], Number(id) * 7919);
      diz(`rosto ${((performance.now() - t1) / 1000).toFixed(1)} s · cabelo ${r.cabelo.i.length / 3} tri`);
      const ref = new Float32Array(await (await fetch(`${PASTA_CORPO}digital/forma_${id}.bin`)).arrayBuffer());
      let mx = 0, md = 0;
      for (let i = 0; i < ref.length; i++) { const d = Math.abs(ref[i]! - r.forma[i]!); mx = Math.max(mx, d); md += d; }
      diz(`forma × no ar: ${ref.length === r.forma.length ? 'mesmo tamanho' : 'TAMANHO DIFERENTE'} · média ${(md / ref.length * 1000).toFixed(3)} mm(×) · máx ${(mx * 1000).toFixed(2)}`);
      setTex(r.tex.toDataURL('image/jpeg', 0.8));
      (window as unknown as { __teste?: unknown }).__teste = { media: md / ref.length, max: mx, tri: r.cabelo.i.length / 3, seg: (performance.now() - t1) / 1000 };
    })().catch((e) => { diz(`ERRO ${(e as Error).message}`); (window as unknown as { __teste?: unknown }).__teste = { erro: String(e) }; });
  }, []);
  return (
    <div style={{ padding: 16, color: '#eee', background: '#111', minHeight: '100vh', fontFamily: 'monospace' }}>
      {log.map((l, i) => <div key={i}>{l}</div>)}
      {tex && <img src={tex} alt="" style={{ width: 512 }} />}
    </div>
  );
}
