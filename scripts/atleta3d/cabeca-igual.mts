/**
 * O goleiro usa a MESMA cabeça da linha, ponto por ponto (o rosto digital e o corpo leve contam com isso; o exportador
 * do Blender muda a divisão dos pontos de um arquivo pro outro). npx tsx scripts/atleta3d/cabeca-igual.mts
 */
import fs from 'node:fs';
const D = 'public/partida3d/livre/';
const ler = (f: string) => { const b = fs.readFileSync(D + f), n = b.readUInt32LE(12); return { j: JSON.parse(b.subarray(20, 20 + n).toString()), bin: b.subarray(28 + n) }; };
const a = ler('linha.glb'), g = ler('goleiro.glb');
const osso = (x: typeof a) => x.j.skins[0].joints.map((k: number) => x.j.nodes[k].name).join();
if (osso(a) !== osso(g)) throw new Error('os esqueletos não têm a mesma ordem de ossos');
const prim = (x: typeof a) => { const m = x.j.materials.findIndex((k: { name: string }) => k.name.startsWith('livre_cabeca')); for (const me of x.j.meshes) for (const p of me.primitives) if (p.material === m) return { me, p }; throw new Error('sem cabeça'); };
// refaz o binário do goleiro só com o que ainda é usado
const partes: Buffer[] = [], views: Record<string, unknown>[] = [], acs: Record<string, unknown>[] = [];
let o = 0;
const view = (x: typeof a, i: number) => { const v = x.j.bufferViews[i], b = x.bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); partes.push(b, Buffer.alloc((4 - (b.length % 4)) % 4)); views.push({ ...v, buffer: 0, byteOffset: o }); o += b.length + ((4 - (b.length % 4)) % 4); return views.length - 1; };
const cache = new Map<string, number>();
const ac = (x: typeof a, i: number): number => {
  const k = (x === a ? 'a' : 'g') + i;
  if (!cache.has(k)) { const c = structuredClone(x.j.accessors[i]); if (c.bufferView !== undefined) c.bufferView = view(x, c.bufferView); if (c.sparse) { c.sparse.indices.bufferView = view(x, c.sparse.indices.bufferView); c.sparse.values.bufferView = view(x, c.sparse.values.bufferView); } acs.push(c); cache.set(k, acs.length - 1); }
  return cache.get(k)!;
};
const { me, p: pg } = prim(g), { me: ma, p: pa } = prim(a);
const refaz = (x: typeof a, p: typeof pa, material: number) => ({ ...p, material, attributes: Object.fromEntries(Object.entries(p.attributes as Record<string, number>).map(([k, v]) => [k, ac(x, v)])), indices: ac(x, p.indices), ...(p.targets ? { targets: p.targets.map((t: Record<string, number>) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, ac(x, v)]))) } : {}) });
for (const m of g.j.meshes) m.primitives = m.primitives.map((p: typeof pg) => (p === pg ? refaz(a, pa, pg.material) : refaz(g, p, p.material)));
me.extras = ma.extras; me.weights = ma.weights;
for (const s of g.j.skins) s.inverseBindMatrices = ac(g, s.inverseBindMatrices);
for (const im of g.j.images ?? []) im.bufferView = view(g, im.bufferView);
for (const m of g.j.materials) if (m.name.startsWith('livre_cabeca')) m.name = 'livre_cabeca';
Object.assign(g.j, { accessors: acs, bufferViews: views, buffers: [{ byteLength: o }] });
let js = JSON.stringify(g.j); js += ' '.repeat((4 - (Buffer.byteLength(js) % 4)) % 4);
const jb = Buffer.from(js), h = Buffer.alloc(20), h2 = Buffer.alloc(8);
h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + jb.length + o, 8); h.writeUInt32LE(jb.length, 12); h.write('JSON', 16);
h2.writeUInt32LE(o, 0); h2.write('BIN\0', 4);
fs.writeFileSync(D + 'goleiro.glb', Buffer.concat([h, jb, h2, ...partes]));
console.log('goleiro com a cabeça da linha:', g.j.accessors[prim(g).p.attributes.POSITION].count, 'pontos', ((28 + jb.length + o) / 1024).toFixed(0), 'KB');
