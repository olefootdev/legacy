/**
 * Uniforme: tecido, estampa e caimento atlético (PLAYER-LAB § 12, src/partida3d/{tecido3d,caimento,uniforme3d}.ts).
 *
 *  1. Uniforme antigo (sem tecido/estampa) sai com o shader IDÊNTICO (hash da fonte).
 *  2. Com tecido e/ou estampa o shader monta (todos os pontos de troca existem) e declara o que usa.
 *  3. DNA: tecido/estampa válidos ficam, inválidos caem; a força é presa em 0–1.
 *  4. A estampa respeita as cores do uniforme (pedida = exata; sem pedido = tom da própria camisa).
 *  5. Caimento atlético nos corpos de verdade (livre sempre; JOHN quando o arquivo existe aqui):
 *     o calção nunca fica a menos de 4 mm da coxa, a camisa fica fora do calção, a barriga não passa do peito,
 *     e ajustar de novo não mexe (geometria dividida entre clones).
 *
 *   npm run test:uniforme
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';

import { shaderDaCamisa, shaderDoCalcao, marcosDe, faseDaEstampa } from '../src/partida3d/uniforme3d';
import { tomDaEstampa, mascaraDaEstampa, ESTAMPAS, TECIDOS } from '../src/partida3d/tecido3d';
import { vestirJusto } from '../src/partida3d/caimento';
import { dnaPadrao, validarDna } from '../src/player-lab/types/dna';

let n = 0;
async function t(nome: string, f: () => void | Promise<void>) { await f(); n++; console.log(`  ok  ${nome}`); }
const hash = (s: { decl: string; corpo: string }) => createHash('sha256').update(s.decl + '\n' + s.corpo).digest('hex');

await t('uniforme antigo: shader idêntico (hash)', () => {
  assert.equal(hash(shaderDaCamisa()), 'd19b3a5526e658d3f3d65b807d034482c8647f0fe57a5224892de3186d72d013');
  assert.equal(hash(shaderDoCalcao()), '645a077b0fe9dc6f6fce441b9f100f519de368bb146d83ecd7a029d43570c17d');
});

await t('shader monta com e sem tecido/estampa', () => {
  for (const tecido of [false, true]) for (const estampa of [false, true]) {
    for (const s of [shaderDaCamisa({ tecido, estampa }), shaderDoCalcao({ tecido, estampa })]) {
      assert.equal(s.corpo.includes('tecidoEm('), tecido);
      assert.equal(s.decl.includes('uniform sampler2D uTecido'), tecido);
      assert.equal(s.corpo.includes('estampaEm('), estampa);
      assert.equal(s.decl.includes('uniform sampler2D uEstampa'), estampa);
      if (tecido) { assert.ok(s.corpo.includes('uTecLonge'), 'aspereza de longe'); assert.ok(s.corpo.includes('RASANTE_DO_PANO')); }
      if (estampa) assert.ok(s.decl.includes('uManga'), 'manga cilíndrica');
    }
  }
});

await t('DNA: tecido e estampa validados', () => {
  const base = dnaPadrao();
  const ok = validarDna({ ...base, uniform: { ...base.uniform, tecido: 'piquet', estampa: 'ondas', estampaForca: 3, corEstampa: '#123456' } });
  assert.equal(ok.dna.uniform.tecido, 'piquet');
  assert.equal(ok.dna.uniform.estampa, 'ondas');
  assert.equal(ok.dna.uniform.estampaForca, 1);
  assert.equal(ok.dna.uniform.corEstampa, '#123456');
  const ruim = validarDna({ ...base, uniform: { ...base.uniform, tecido: 'seda' as never, estampa: 'logo-real' as never } });
  assert.equal(ruim.dna.uniform.tecido, undefined);
  assert.equal(ruim.dna.uniform.estampa, undefined);
  assert.ok(TECIDOS.length === 3 && ESTAMPAS.length === 8);
});

await t('estampa respeita as cores do uniforme', () => {
  const pedida = tomDaEstampa('#f2c61e', '#15161a');
  assert.equal(pedida.tonal, false);
  assert.equal(pedida.cor.getHexString(), '15161a');
  const clara = tomDaEstampa('#f2c61e'), escura = tomDaEstampa('#15161a'), base = new THREE.Color('#f2c61e');
  assert.ok(clara.tonal && escura.tonal);
  assert.ok(Math.abs(clara.cor.r - base.r * 0.8) < 1e-6 && Math.abs(clara.cor.g - base.g * 0.8) < 1e-6, 'clara escurece × 0,8');
  assert.ok(escura.cor.r > new THREE.Color('#15161a').r, 'escura clareia');
  // máscara em 0–1 e ladrilhável em u (o canvas repete sem degrau)
  for (const e of ESTAMPAS) for (let i = 0; i < 40; i++) {
    const v = i / 40, m0 = mascaraDaEstampa(e.id, 0, v), m1 = mascaraDaEstampa(e.id, 1, v);
    assert.ok(m0 >= 0 && m0 <= 1, `${e.id} fora de 0–1`);
    assert.ok(Math.abs(m0 - m1) < 1e-6, `${e.id} emenda em u`);
  }
  // fase por jogador: 0–6 cm, a mesma pro mesmo número
  for (let k = 0; k < 100; k++) { const f = faseDaEstampa({ numero: k }); assert.ok(f >= 0 && f <= 0.06); assert.equal(f, faseDaEstampa({ numero: k })); }
});

/** Cena só com a malha (posição) e os marcos, lida direto do GLB (o loader do three precisa de navegador). */
function cenaDoGlb(arq: string): THREE.Object3D {
  const b = readFileSync(arq), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString());
  const bin = b.subarray(20 + jl + 8), cena = new THREE.Group();
  for (const no of j.nodes) if (no.extras?.pescoco_y !== undefined) { const o = new THREE.Object3D(); o.userData = { ...no.extras }; cena.add(o); }
  for (const m of j.meshes) for (const p of m.primitives) {
    const a = j.accessors[p.attributes.POSITION], v = j.bufferViews[a.bufferView], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), st = v.byteStride ?? 12;
    const pos = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = bin.readFloatLE(o + i * st + k * 4);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.MeshStandardMaterial(); mat.name = j.materials[p.material]?.name ?? '';
    cena.add(new THREE.Mesh(g, mat));
  }
  return cena;
}
const pts = (cena: THREE.Object3D, re: RegExp) => {
  const r: THREE.Vector3[] = [];
  cena.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && re.test((m.material as THREE.Material).name.toLowerCase())) { const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) r.push(new THREE.Vector3().fromBufferAttribute(p, i)); } });
  return r;
};

for (const [nome, arq] of [['corpo livre', 'public/partida3d/livre/linha.glb'], ['JOHN', 'public/partida3d/comprado/jogador01.glb']] as const) {
  if (!existsSync(arq)) { console.log(`  --  caimento no ${nome}: arquivo fora desta máquina, pulado`); continue; }
  await t(`caimento atlético no ${nome}`, () => {
    const cena = cenaDoGlb(arq);
    const mc0 = marcosDe(cena);
    const camAntes = pts(cena, /^camisa/), calAntes = pts(cena, /^calcao/);
    vestirJusto(cena, mc0);
    const cam = pts(cena, /^camisa/), cal = pts(cena, /^calcao/), coxa = pts(cena, /^(comprado|livre)_perna/);
    // mexeu (é mais justo): a perna do calção afinou e a barriga recuou
    const largura = (ps: THREE.Vector3[], y0: number, y1: number) => { const s = ps.filter((p) => p.y > y0 && p.y < y1 && p.x > 0); return Math.max(...s.map((p) => p.x)) - Math.min(...s.map((p) => p.x)); };
    assert.ok(largura(cal, mc0.barraCalcaoY + 0.02, mc0.barraCalcaoY + 0.06) < largura(calAntes, mc0.barraCalcaoY, mc0.barraCalcaoY + 0.04), 'perna do calção mais fina');
    assert.ok(Math.min(...cal.map((p) => p.y)) > Math.min(...calAntes.map((p) => p.y)) + 0.015, 'calção mais curto');
    const frente = (ps: THREE.Vector3[], y0: number, y1: number) => Math.max(...ps.filter((p) => p.y > y0 && p.y < y1 && Math.abs(p.x) < 0.1).map((p) => p.z));
    assert.ok(frente(cam, mc0.barraY + 0.05, mc0.axilaY - 0.15) <= frente(camAntes, mc0.barraY + 0.05, mc0.axilaY - 0.15) + 1e-6, 'barriga não estufa');
    // a coxa não chega a menos de 4 mm do pano (no repouso), medido na direção radial da perna. Onde o arquivo já
    // vinha mais justo que isso (a borda de cima da pele do corpo livre fica rente ao calção), o ajuste não pode piorar.
    const folga = (p: THREE.Vector3, lado: number) => {
      const viz = coxa.filter((q) => q.x * lado > 0 && Math.abs(q.y - p.y) < 0.02);
      if (viz.length < 4) return Infinity;
      const c = viz.reduce((a, q) => a.add(q), new THREE.Vector3()).multiplyScalar(1 / viz.length);
      const d = new THREE.Vector2(p.x - c.x, p.z - c.z), r = d.length(); d.normalize();
      return r - Math.max(...viz.map((q) => (q.x - c.x) * d.x + (q.z - c.z) * d.y));
    };
    let pior = Infinity;
    const topoCoxa = Math.max(...coxa.map((q) => q.y));
    cal.forEach((p, i) => {
      const lado = p.x >= 0 ? 1 : -1;
      // a borda de cima da pele é corte escondido debaixo do calção (no corpo livre ela já encosta no pano): fora
      if (p.y >= mc0.ganchoY - 0.07 || p.y > topoCoxa - 0.015) return;
      const agora = folga(p, lado), antes = folga(calAntes[i]!, lado);
      if (!isFinite(agora)) return;
      pior = Math.min(pior, agora);
      assert.ok(agora >= Math.min(0.004, antes) - 0.0005, `coxa fura o calção (${nome}, y=${p.y.toFixed(3)}: ${(1000 * agora).toFixed(1)} mm, antes ${(1000 * antes).toFixed(1)} mm)`);
    });
    console.log(`      ${nome}: menor folga coxa × calção = ${(1000 * pior).toFixed(1)} mm`);
    // marco da barra subiu junto (a faixa pintada acompanha)
    assert.ok(marcosDe(cena).barraCalcaoY > mc0.barraCalcaoY + 0.015);
    // de novo: nada muda (nem a malha nem o marco)
    const antes = pts(cena, /^(camisa|calcao)/).map((p) => p.toArray().join());
    vestirJusto(cena, marcosDe(cena));
    assert.deepEqual(pts(cena, /^(camisa|calcao)/).map((p) => p.toArray().join()), antes);
    assert.equal(marcosDe(cena).barraCalcaoY, mc0.barraCalcaoY + 0.02);
  });
}

console.log(`\nUNIFORME: ${n} testes passaram.`);
