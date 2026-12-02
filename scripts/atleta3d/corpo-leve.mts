/**
 * CORPO LEVE — simplifica o JOHN (linha e goleiro) pros jogadores longe do lance.
 *   npx tsx scripts/atleta3d/corpo-leve.mts
 *   npx tsx scripts/atleta3d/corpo-leve.mts livre    (o corpo livre, MakeHuman CC0: o que vai pro ar)
 * Lê public/partida3d/comprado/jogador01*.glb e grava leve_{linha,goleiro}.bin na MESMA pasta (fora do git: é derivado
 * do corpo comprado, não pode ser distribuído cru). Formato: u32 tamanho do JSON + JSON + blocos alinhados em 4.
 * Os dedos somam no osso da mão. Cada vértice leva a parte (camisa, calção…) e a cor amostrada da textura.
 */
import fs from 'node:fs';
import sharp from 'sharp';
import { MeshoptSimplifier as Simp } from 'meshoptimizer';

const LIVRE = process.argv[2] === 'livre';
const DIR = LIVRE ? 'public/partida3d/livre/' : 'public/partida3d/comprado/';
export const PARTES = ['pele', 'cabeca', 'camisa', 'calcao', 'meiao', 'chuteira', 'luva', 'cabelo'];
/** Triângulos por peça (o par conta duas vezes). */
const ALVO: Record<string, number> = LIVRE ? { cabeca: 900, camisa: 1300, calcao: 620, meiao: 340, chuteira: 400, luva: 380, perna: 240, braco: 520, manga: 240 } : { cabeca: 900, camisa: 900, calcao: 360, meiao: 170, chuteira: 200, luva: 190, perna: 120, braco: 260, manga: 240 };
await Simp.ready;

for (const [arq, sai] of LIVRE ? [['linha.glb', 'leve_linha.bin'], ['goleiro.glb', 'leve_goleiro.bin']] : [['jogador01.glb', 'leve_linha.bin'], ['jogador01_goleiro.glb', 'leve_goleiro.bin']]) {
  const b = fs.readFileSync(DIR + arq), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n);
  const ler = (i: number): number[] => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], nc = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as Record<string, number>)[a.type]!;
    const sz = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1, st = v.byteStride ?? sz * nc, o0 = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), r: number[] = [];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < nc; c++) { const o = o0 + k * st + c * sz; const x = a.componentType === 5126 ? bin.readFloatLE(o) : a.componentType === 5125 ? bin.readUInt32LE(o) : sz === 2 ? bin.readUInt16LE(o) : bin.readUInt8(o); r.push(a.normalized ? x / (sz === 2 ? 65535 : 255) : x); }
    return r;
  };
  const imgs = await Promise.all((j.images ?? []).map(async (im: { bufferView: number }) => { const v = j.bufferViews[im.bufferView]; const { data, info } = await sharp(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; }));
  const nomes: string[] = j.skins[0].joints.map((k: number) => j.nodes[k].name.replace(/^mixamorig:?/, ''));
  const ossos = nomes.filter((x) => !/Hand(Index|Middle|Pinky|Ring|Thumb)/.test(x));
  const mapa = nomes.map((x) => ossos.indexOf(x.replace(/(Hand)(Index|Middle|Pinky|Ring|Thumb)\d/, '$1')));

  const P: number[] = [], N: number[] = [], T: number[] = [], SI: number[] = [], SW: number[] = [], DE: number[] = [], COR: number[] = [], I: number[] = [];
  let antes = 0;
  for (const no of j.nodes.filter((x: { mesh?: number }) => x.mesh !== undefined)) {
   for (const p of j.meshes[no.mesh].primitives) {
    const mat: string = j.materials[p.material].name, nome: string = no.name;
    if (mat.startsWith('cabelo_')) continue;
    if (LIVRE && (no.translation || no.rotation || no.scale)) console.log('  (peça com transformação)', nome, no.translation, no.rotation, no.scale);
    if (no.translation || no.rotation || no.scale) throw new Error('peça com transformação: ' + nome);
    const pos0 = ler(p.attributes.POSITION), pos = pos0, uv = p.attributes.TEXCOORD_0 === undefined ? new Array((pos0.length / 3) * 2).fill(0) as number[] : ler(p.attributes.TEXCOORD_0), ji = ler(p.attributes.JOINTS_0), jw = ler(p.attributes.WEIGHTS_0), idx = ler(p.indices);
    const cab = /^(comprado|livre)_cabeca/.test(mat), manga = /camisa\.00[23]/.test(mat);
    const parte = cab ? 1 : manga ? 11 : mat.startsWith('camisa') ? 2 : mat.startsWith('calcao') ? 3 : mat.startsWith('meiao') ? 4 : /^(comprado_)?chuteira/.test(mat) ? 5 : mat.startsWith('luva') ? 6 : 0;
    const alvo = ALVO[manga ? 'manga' : parte === 0 ? (mat.includes('perna') ? 'perna' : 'braco') : PARTES[parte]!]!;
    // solda: só a cabeça guarda a costura da textura; o resto vira uma casca sem costura
    const novo = new Map<string, number>(), de: number[] = [], rep: number[] = [];
    for (let k = 0; k < pos.length / 3; k++) {
      const c = [0, 1, 2].map((a) => Math.round(pos[k * 3 + a]! * 2e4)).join() + (cab ? '|' + [0, 1].map((a) => Math.round(uv[k * 2 + a]! * 4096)).join() : '');
      if (!novo.has(c)) { novo.set(c, rep.length); rep.push(k); }
      de.push(novo.get(c)!);
    }
    const VP = new Float32Array(rep.flatMap((k) => pos.slice(k * 3, k * 3 + 3)));
    let ind = idx.map((x) => de[x]!);
    ind = ind.filter((_, k) => { const t = k - (k % 3), [a, c, d] = [ind[t], ind[t + 1], ind[t + 2]]; return a !== c && c !== d && a !== d; });
    // a normal vem da malha CHEIA (soldada por posição): a simplificada guarda o volume da original
    const sp = new Map<string, number[]>(), kp = (v: number) => `${VP[v * 3]!.toFixed(4)},${VP[v * 3 + 1]!.toFixed(4)},${VP[v * 3 + 2]!.toFixed(4)}`;
    for (let t = 0; t < ind.length; t += 3) {
      const [a, c, d] = [ind[t]!, ind[t + 1]!, ind[t + 2]!], g = (v: number, k: number) => VP[v * 3 + k]!;
      const e = [0, 1, 2].map((k) => g(c, k) - g(a, k)), f = [0, 1, 2].map((k) => g(d, k) - g(a, k));
      const nn = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!];
      for (const v of [a, c, d]) { const s = sp.get(kp(v)) ?? [0, 0, 0]; nn.forEach((x, k) => (s[k]! += x)); sp.set(kp(v), s); }
    }
    const [fim, erro] = Simp.simplify(new Uint32Array(ind), VP, 3, alvo * 3, 0.05, parte === 2 || parte === 3 ? ['LockBorder'] : []);   // barra, punho e gola ficam inteiros
    const img = imgs[j.textures?.[j.materials[p.material].pbrMetallicRoughness?.baseColorTexture?.index]?.source];
    const usa = new Map<number, number>(), base = P.length / 3;
    for (const v of fim) {
      if (!usa.has(v)) {
        usa.set(v, usa.size);
        const k = rep[v]!, nn = sp.get(kp(v))!, l = Math.hypot(...nn) || 1;
        for (let a = 0; a < 3; a++) { P.push(VP[v * 3 + a]!); N.push(Math.round((nn[a]! / l) * 127)); }
        N.push(0);
        T.push(Math.round(Math.min(1, Math.max(0, uv[k * 2]!)) * 65535), Math.round(Math.min(1, Math.max(0, uv[k * 2 + 1]!)) * 65535));
        const soma = new Map<number, number>();
        for (let a = 0; a < 4; a++) { const w = jw[k * 4 + a]!; if (w > 0) { const o = mapa[ji[k * 4 + a]!]!; soma.set(o, (soma.get(o) ?? 0) + w); } }
        const top = [...soma].sort((x, y) => y[1] - x[1]).slice(0, 4), tt = top.reduce((s, x) => s + x[1], 0);
        const w8 = top.map((x) => Math.round((x[1] / tt) * 255)); w8[0]! += 255 - w8.reduce((s, x) => s + x, 0);
        for (let a = 0; a < 4; a++) { SI.push(top[a]?.[0] ?? 0); SW.push(w8[a] ?? 0); }
        let c = [255, 255, 255];
        if (img) { // média 9×9 ao redor (a cor por vértice não pode pegar um risco isolado)
          const x = Math.floor((uv[k * 2]! % 1) * img.w), y = Math.floor((uv[k * 2 + 1]! % 1) * img.h); c = [0, 0, 0]; let q = 0;
          for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const o = (Math.min(img.h - 1, Math.max(0, y + dy)) * img.w + Math.min(img.w - 1, Math.max(0, x + dx))) * 3; for (let a = 0; a < 3; a++) c[a]! += img.data[o + a]!; q++; }
          c = c.map((x) => Math.round(x / q));
        }
        COR.push(...c, parte);
        DE.push(cab ? k : 65535);   // o ponto da cabeça cheia: a forma de um rosto digital entra por ele, sem arquivo a mais
      }
      I.push(base + usa.get(v)!);
    }
    console.log(`  ${mat.padEnd(18)} ${idx.length / 3} → ${fim.length / 3} tri (erro ${(erro * 100).toFixed(1)}%)`);
    antes += idx.length / 3;
    if (cab) {
      // CABELO: casca em volta do couro cabeludo; o volume é por jogador (no shader). `N.w`/127 = quanto deste vértice sobe.
      let ymax = -9, zmin = 9, zmax = -9, ymin = 9;
      for (let v = 0; v < VP.length / 3; v++) { ymax = Math.max(ymax, VP[v * 3 + 1]!); ymin = Math.min(ymin, VP[v * 3 + 1]!); if (VP[v * 3 + 1]! > 1.55) { zmin = Math.min(zmin, VP[v * 3 + 2]!); zmax = Math.max(zmax, VP[v * 3 + 2]!); } }
      const prof = zmax - zmin;
      console.log('  cabeça y', ymin.toFixed(3), ymax.toFixed(3), 'z', zmin.toFixed(3), zmax.toFixed(3));
      // acima de uma linha inclinada: alta na testa, baixa na nuca
      const sobe = (v: number) => { const y = P[v * 3 + 1]!, z = P[v * 3 + 2]!, f = (z - zmin) / prof; const linha = ymax - 0.15 + 0.105 * Math.min(1, Math.max(0, (f - 0.42) / 0.45)); return (y - linha) / 0.075; };
      const cv = new Map<number, number>();
      const n0 = I.length;
      for (let t = n0 - fim.length; t < n0; t += 3) {
        const tri = [I[t]!, I[t + 1]!, I[t + 2]!];
        if (!tri.some((v) => sobe(v) > 0)) continue;
        for (const v of tri) {
          if (!cv.has(v)) {
            cv.set(v, P.length / 3);
            for (let a = 0; a < 3; a++) { P.push(P[v * 3 + a]!); N.push(N[v * 4 + a]!); }
            N.push(Math.round(Math.max(-0.1, Math.min(1, sobe(v))) * 127));
            T.push(T[v * 2]!, T[v * 2 + 1]!);
            for (let a = 0; a < 4; a++) { SI.push(SI[v * 4 + a]!); SW.push(SW[v * 4 + a]!); }
            COR.push(255, 255, 255, 7); DE.push(65535);
          }
          I.push(cv.get(v)!);
        }
      }
    }
   }
  }
  const blocos: [string, Buffer][] = [];
  const put = (k: string, a: ArrayBufferView) => blocos.push([k, Buffer.from(a.buffer, a.byteOffset, a.byteLength)]);
  put('pos', new Float32Array(P)); put('nor', new Int8Array(N)); put('uv', new Uint16Array(T)); put('osso', new Uint8Array(SI)); put('peso', new Uint8Array(SW)); put('cor', new Uint8Array(COR)); put('de', new Uint16Array(DE)); put('idx', new Uint16Array(I));
  const h: { ossos: string[]; blocos: Record<string, [number, number]> } = { ossos, blocos: {} };
  let o = 0;
  for (const [k, x] of blocos) { h.blocos[k] = [o, x.length]; o += Math.ceil(x.length / 4) * 4; }
  let js = JSON.stringify(h); js += ' '.repeat((4 - (Buffer.byteLength(js) % 4)) % 4);
  const out = Buffer.alloc(4 + js.length + o); out.writeUInt32LE(js.length, 0); out.write(js, 4);
  for (const [k, x] of blocos) x.copy(out, 4 + js.length + h.blocos[k]![0]);
  fs.writeFileSync(DIR + sai, out);
  console.log(`${sai}: ${antes} → ${I.length / 3} tri, ${P.length / 3} vértices, ${ossos.length} ossos, ${(out.length / 1024).toFixed(0)} KB`);
}
