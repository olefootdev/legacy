"""
CORPO LIVRE — o atleta MakeHuman (só material com CC0 escrito no próprio arquivo) na forma que o jogo usa, no lugar do
corpo comprado. Nada aqui lê arquivo comprado: malha, textura, olho, barba e cabelo pintado saem do gerador e daqui.

    B=/Applications/Blender.app/Contents/MacOS/Blender; C=short01,short04,afro01
    $B -b --python scripts/atleta3d/gerar_atleta.py -- --tipo medio --cabelo short04 --cabelos $C --saida $T/linha.gltf
    $B -b --python scripts/atleta3d/gerar_atleta.py -- --tipo medio --cabelo short04 --cabelos $C --goleiro --saida $T/goleiro.gltf
    $B -b --python scripts/atleta3d/corpo_livre.py -- $T/linha.gltf public/partida3d/livre/linha.glb $T
    $B -b --python scripts/atleta3d/corpo_livre.py -- $T/goleiro.gltf public/partida3d/livre/goleiro.glb $T
    npx tsx scripts/atleta3d/cabeca-igual.mts && npx tsx scripts/atleta3d/corpo-leve.mts livre

A ordem: gerar → corpo_livre (mede a pintura) → pintar_livre → corpo_livre de novo (OLE_SO_MALHA=1, com a textura).

A cabeça vira UMA casca (olho, sobrancelha, barba e raspado pintados), com textura própria em cilindro; os 64 controles
de rosto do Player Lab são os do MakeHuman. Saem também cabeca_lisa.png/cabeca_cheia.png (2048) em $T.
"""
import bpy, bmesh, sys, os, math, json
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
a = sys.argv[sys.argv.index("--") + 1:]
ENTRA, SAI, TMP = a[:3]
PELE_PNG = os.path.expanduser("~/Library/Application Support/Blender/4.5/extensions/.user/user_default/mpfb/data/skins/young_caucasian_male/young_lightskinned_male_diffuse.png")
TRI = {"cabeca": 4600, "braco": 1700, "perna": 420, "meiao": 1400, "chuteira": 2400, "luva": 2600}

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=ENTRA)
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
M = {}
for o in list(bpy.data.objects):
    if o.type != "MESH":
        continue
    nome = (o.data.materials[0].name if o.data.materials and o.data.materials[0] else o.name).split(".")[0].lower()
    if o.name.startswith("Icosphere"):
        bpy.data.objects.remove(o)
        continue
    M[nome] = o
MUNDO = lambda o: [o.matrix_world @ v.co for v in o.data.vertices]
olhos_p = MUNDO(M["olhos"])
_d = [p for p in olhos_p if p.x > 0]
RO = (max(p.z for p in _d) - min(p.z for p in _d)) / 2
E = Vector(((max(p.x for p in _d) + min(p.x for p in _d)) / 2, min(p.y for p in _d) + RO, (max(p.z for p in _d) + min(p.z for p in _d)) / 2))
print("LIVRE olho", [round(x, 4) for x in E], "raio", round(RO, 4), [round(min(p.y for p in olhos_p), 4), round(max(p.y for p in olhos_p), 4)])
BOCA_Z = 0.0
den = MUNDO(M["dentes"])
BOCA_Z = (max(p.z for p in den) + min(p.z for p in den)) / 2


def ativo(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def solda(o, d=1e-5):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=d)
    bm.to_mesh(o.data)
    bm.free()


def reduz(o, alvo, simetria=False):
    """Colapso de arestas até `alvo` triângulos, antes da armadura (os pesos e as UVs vão junto)."""
    n = sum(len(f.vertices) - 2 for f in o.data.polygons)
    if n <= alvo:
        return
    ativo(o)
    m = o.modifiers.new("Menos", "DECIMATE")
    m.ratio = alvo / n
    m.use_symmetry, m.symmetry_axis = simetria, "X"
    bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
    bpy.ops.object.modifier_apply(modifier=m.name)
    print("LIVRE reduz", o.name, n, "→", sum(len(f.vertices) - 2 for f in o.data.polygons))


# ── a pele em três: cabeça, braços, pernas ──────────────────────────────────
pele = M.pop("pele")
mw = pele.matrix_world.copy()
partes = {}
for nome, dentro in (("cabeca", lambda p: abs(p.x) < 0.2 and p.z > 1.3), ("braco", lambda p: abs(p.x) > 0.25 and p.z > 1.2), ("perna", lambda p: p.z < 1.0)):
    c = pele.copy()
    c.data = pele.data.copy()
    c.name = nome
    bpy.context.collection.objects.link(c)
    bm = bmesh.new()
    bm.from_mesh(c.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not dentro(mw @ v.co)], context="VERTS")
    bm.to_mesh(c.data)
    bm.free()
    partes[nome] = c
bpy.data.objects.remove(pele)
cab = partes["cabeca"]

# ── CABEÇA: uma casca ───────────────────────────────────────────────────────
solda(cab)
ref = cab.data.copy()   # a cabeça cheia, com os controles: depois da redução eles voltam por proximidade
chaves = {k.name: [mw.to_3x3() @ (k.data[i].co - ref.shape_keys.key_blocks[0].data[i].co) for i in range(len(ref.vertices))] for k in ref.shape_keys.key_blocks if k.name.startswith("f_")}
ref_p = [mw @ v.co for v in ref.vertices]
cab.shape_key_clear()
bm = bmesh.new()
bm.from_mesh(cab.data)
bm.transform(mw)
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.normal_update()
TOPO = max(v.co.z for v in bm.verts)
# 1. abre o olho: tudo o que fica atrás da pálpebra (no globo ou no saco da órbita) sai e a boca do furo vira tampa
fora = set()
for f in bm.faces:
    c = f.calc_center_median()
    e = Vector((math.copysign(E.x, c.x), E.y, E.z))
    if abs(c.x - e.x) < 0.028 and abs(c.z - e.z) < 0.02 and c.y < E.y + 0.06 and (c.y > E.y + RO * 0.3 and (c - e).length < RO * 2.2 and c.y < E.y + RO * 2.4 or (c - e).length < RO * 1.0):
        fora.add(f)
# 2. o que não se vê de fora (saco da boca, narina, fundo da órbita): nenhum raio escapa
tree = BVHTree.FromBMesh(bm)
DIRS = []
for i in range(80):
    z = 1 - 2 * (i + 0.5) / 80
    t = i * 2.399963
    DIRS.append(Vector((math.sqrt(1 - z * z) * math.cos(t), math.sqrt(1 - z * z) * math.sin(t), z)))
for f in bm.faces:
    c = f.calc_center_median()
    if c.z < 1.54 or f in fora or abs(c.x) > 0.06 or c.y > -0.02:
        continue
    esc = tot = 0
    for d in DIRS:
        if d.dot(f.normal) > 0.1:
            tot += 1
            if tree.ray_cast(c + f.normal * 2e-4, d)[0] is None:
                esc += 1
    if tot and esc / tot < (0.10 if abs(c.x) < 0.035 and c.z < E.z - 0.02 else 0.03):
        fora.add(f)
print("LIVRE faces escondidas", len(fora), "de", len(bm.faces))
bmesh.ops.delete(bm, geom=list(fora), context="FACES")
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")


def lacos():
    resta = {e for e in bm.edges if e.is_boundary}
    out = []
    while resta:
        st = [resta.pop()]
        g = []
        while st:
            e = st.pop()
            g.append(e)
            for v in e.verts:
                for x in v.link_edges:
                    if x in resta:
                        resta.discard(x)
                        st.append(x)
        out.append(g)
    return out


# ilhas soltas pequenas (sobras da órbita) saem
resta = set(bm.faces)
while resta:
    st = [resta.pop()]
    g = []
    while st:
        f = st.pop()
        g.append(f)
        for e in f.edges:
            for x in e.link_faces:
                if x in resta:
                    resta.discard(x)
                    st.append(x)
    if len(g) < 400:
        bmesh.ops.delete(bm, geom=g, context="FACES")
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
OLHO_BORDA = {}
for g in lacos():
    vs = {v for e in g for v in e.verts}
    c = sum((v.co for v in vs), Vector()) / len(vs)
    ext = [max(v.co[k] for v in vs) - min(v.co[k] for v in vs) for k in range(3)]
    print("LIVRE laço", len(g), [round(x, 3) for x in c], [round(x, 3) for x in ext])
    if c.z < 1.50:
        continue
    if abs(abs(c.x) - E.x) < 0.02 and abs(c.z - E.z) < 0.02 and ext[0] > 0.012:
        # tampa do olho: dois anéis e o centro, na superfície do globo
        e0 = Vector((math.copysign(E.x, c.x), E.y, E.z))
        OLHO_BORDA[1 if c.x > 0 else -1] = [v.co.copy() for v in vs]
        ordem = [g[0].verts[0]]
        usados = {g[0]}
        atual = g[0].verts[1]
        while atual is not ordem[0]:
            ordem.append(atual)
            prox = next((x for x in atual.link_edges if x in set(g) and x not in usados), None)
            if not prox:
                break
            usados.add(prox)
            atual = prox.other_vert(atual)
        def no_globo(p):
            d = p - e0
            y2 = RO * RO - d.x * d.x - d.z * d.z
            return Vector((p.x, e0.y - math.sqrt(max(1e-8, y2)), p.z)) if y2 > 0 else p.copy()
        anel = ordem
        for t in (0.12, 0.45, 0.72):
            novo = []
            for v in ordem:
                novo.append(bm.verts.new(no_globo(v.co.lerp(c, t))))
            for i in range(len(ordem)):
                j = (i + 1) % len(ordem)
                bm.faces.new((anel[i], anel[j], novo[j], novo[i]))
            anel = novo
        meio = bm.verts.new(no_globo(c))
        for i in range(len(anel)):
            bm.faces.new((anel[i], anel[(i + 1) % len(anel)], meio))
    else:
        bmesh.ops.holes_fill(bm, edges=g, sides=0)
# o peito por baixo da gola sai (com o porte magro a camisa encolhe e a pele furava o pano)
VF, PY = rig["v_fundo"], rig["pescoco_y"]
bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.z < (VF + 0.004 + 0.45 * abs(v.co.x) if v.co.y < 0.0 else PY - 0.06) or (abs(v.co.x) > 0.088 and v.co.z < PY - 0.025) for v in f.verts)], context="FACES")
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
bmesh.ops.triangulate(bm, faces=bm.faces)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.normal_update()
if sum(f.normal.y * (1 if f.calc_center_median().y > 0 else -1) for f in bm.faces) < 0 and sum(1 for f in bm.faces if f.normal.dot(f.calc_center_median() - Vector((0, -0.05, 1.65))) < 0) > len(bm.faces) / 2:
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
bm.to_mesh(cab.data)
bm.free()
cab.parent, cab.matrix_world = rig, __import__("mathutils").Matrix.Identity(4)
# pesos dos pontos novos (tampa do olho): da cabeça
gh = cab.vertex_groups.get("mixamorig:Head")
for v in cab.data.vertices:
    if sum(x.weight for x in v.groups) < 0.01:
        gh.add([v.index], 1.0, "REPLACE")
reduz(cab, TRI["cabeca"], True)
solda(cab, 1e-6)

# ── UV em cilindro: olhos em y 552, boca em y 668 de 1024; verso da orelha numa ilha embaixo ──
me = cab.data
P = [v.co.copy() for v in me.vertices]
NAR = min((p for p in P if abs(p.x) < 0.012 and BOCA_Z < p.z < E.z), key=lambda p: p.y)
CEN_Y = (NAR.y + 0.02 + max(p.y for p in P if p.z > E.z)) / 2 + 0.005
EIXO = Vector((0, CEN_Y, 0))
KU = 1008 / (2 * math.pi)
KV = 116 / (E.z - BOCA_Z)
U0 = 512.0
while me.uv_layers:
    me.uv_layers.remove(me.uv_layers[0])
uv = me.uv_layers.new(name="UVMap")
nao_orelha = lambda c, n: not (abs(c.x) > 0.062 and E.z - 0.06 < c.z < E.z + 0.04 and (n.x * math.copysign(1, c.x) < 0.12 or n.y > 0.72) and c.y > CEN_Y - 0.03)
n_or = 0
for f in me.polygons:
    c = f.center
    if not nao_orelha(c, f.normal):
        n_or += 1
        s = math.copysign(1, c.x)
        for li in f.loop_indices:
            p = P[me.loops[li].vertex_index]
            uv.data[li].uv = ((512 + s * (300 + (p.y - CEN_Y) * 1500)) / 1024, 1 - (925 + (E.z - p.z) * 1150) / 1024)
        continue
    for li in f.loop_indices:
        p = P[me.loops[li].vertex_index]
        ang = math.atan2(p.x, -(p.y - CEN_Y))
        if math.hypot(p.x, p.y - CEN_Y) < 0.004:
            ang = math.atan2(c.x, -(c.y - CEN_Y))
        elif abs(ang) > math.pi - 0.6 and ang * c.x < 0:
            ang = math.copysign(math.pi if abs(p.x) < 0.002 else 2 * math.pi - abs(ang), c.x)
        x, y = U0 + ang * KU, 552 + (E.z - p.z) * KV
        uv.data[li].uv = (min(1023.5, max(0.5, x)) / 1024, 1 - y / 1024)
PX = lambda p: (U0 + math.atan2(p.x, -(p.y - CEN_Y)) * KU, 552 + (E.z - p.z) * KV)
IRIS = PX(Vector((E.x, E.y - RO, E.z)))
print("LIVRE marcos da textura: íris", [round(x, 1) for x in IRIS], "boca", round(PX(Vector((0, -1, BOCA_Z)))[1], 1), "nariz", [round(x, 3) for x in NAR], "topo", round(TOPO, 3), "px/mm", round(KU / 1000 / 0.09, 2), round(KV / 1000, 2), "verso da orelha", n_or)

# ── PINTURA 2048: pele CC0 + olho + sobrancelha + raspado, com barba (cheia) e sem (lisa) ──
if not os.environ.get("OLE_SO_MALHA"):
    L = 2048
    im = bpy.data.images.load(PELE_PNG)
    W, H = im.size
    px = np.array(im.pixels[:], dtype=np.float32).reshape(H, W, -1)[..., :3]
    luv = ref.uv_layers.active.data
    ref.calc_loop_triangles()
    tris = [t for t in ref.loop_triangles]
    bvh = BVHTree.FromPolygons(ref_p, [tuple(t.vertices) for t in tris])
    pos = np.full((L, L, 3), np.nan, np.float32)
    nor = np.zeros((L, L, 3), np.float32)
    me.calc_loop_triangles()
    for t in me.loop_triangles:
        q = [np.array((uv.data[l].uv[0] * L, (1 - uv.data[l].uv[1]) * L)) for l in t.loops]
        v = [np.array(P[i]) for i in t.vertices]
        x0, x1 = max(0, int(min(k[0] for k in q)) - 3), min(L - 1, int(max(k[0] for k in q)) + 3)
        y0, y1 = max(0, int(min(k[1] for k in q)) - 3), min(L - 1, int(max(k[1] for k in q)) + 3)
        d = (q[1][1] - q[2][1]) * (q[0][0] - q[2][0]) + (q[2][0] - q[1][0]) * (q[0][1] - q[2][1])
        if abs(d) < 1e-9 or x1 <= x0 or y1 <= y0:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        w0 = ((q[1][1] - q[2][1]) * (X - q[2][0]) + (q[2][0] - q[1][0]) * (Y - q[2][1])) / d
        w1 = ((q[2][1] - q[0][1]) * (X - q[2][0]) + (q[0][0] - q[2][0]) * (Y - q[2][1])) / d
        w2 = 1 - w0 - w1
        m = np.minimum(np.minimum(w0, w1), w2)
        bloco = pos[y0:y1 + 1, x0:x1 + 1]
        bn = nor[y0:y1 + 1, x0:x1 + 1]
        ok = (m >= -1e-4) | ((m > -0.35) & np.isnan(bloco[..., 0]))
        p3 = w0[..., None] * v[0] + w1[..., None] * v[1] + w2[..., None] * v[2]
        bloco[ok] = p3[ok]
        bn[ok] = np.array(me.polygons[t.polygon_index].normal)
    ys, xs = np.where(~np.isnan(pos[..., 0]))
    cor = np.zeros((L, L, 3), np.float32)
    lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)
    pl = lin(px)
    sob = M["sobrancelha"]
    sob_p = MUNDO(sob)
    sob.data.calc_loop_triangles()
    sob_t = [t for t in sob.data.loop_triangles]
    sob_b = BVHTree.FromPolygons(sob_p, [tuple(t.vertices) for t in sob_t])
    sob_im = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(ENTRA)), "texturas", "sobrancelha.png"))
    sw, sh = sob_im.size
    sob_px = np.array(sob_im.pixels[:], dtype=np.float32).reshape(sh, sw, 4)
    sob_uv = sob.data.uv_layers.active.data
    sobr = np.zeros((L, L), np.float32)

    def bar(p, A):
        e0, e1, e2 = A[1] - A[0], A[2] - A[0], p - A[0]
        d00, d01, d11, d20, d21 = e0.dot(e0), e0.dot(e1), e1.dot(e1), e2.dot(e0), e2.dot(e1)
        den_ = d00 * d11 - d01 * d01 or 1e-12
        v_, w_ = (d11 * d20 - d01 * d21) / den_, (d00 * d21 - d01 * d20) / den_
        return 1 - v_ - w_, v_, w_
    for y, x in zip(ys, xs):
        p = Vector(pos[y, x])
        loc, _, i, _ = bvh.find_nearest(p)
        t = tris[i]
        b = bar(loc, [ref_p[k] for k in t.vertices])
        u = sum(luv[l].uv[0] * w for l, w in zip(t.loops, b)) % 1
        vv = sum(luv[l].uv[1] * w for l, w in zip(t.loops, b)) % 1
        fx, fy = u * (W - 1.01), vv * (H - 1.01)
        ix, iy = int(fx), int(fy)
        gx, gy = fx - ix, fy - iy
        cor[y, x] = (pl[iy, ix] * (1 - gx) + pl[iy, ix + 1] * gx) * (1 - gy) + (pl[iy + 1, ix] * (1 - gx) + pl[iy + 1, ix + 1] * gx) * gy
        if E.z - 0.005 < p.z < E.z + 0.04 and p.y < E.y + 0.02:
            loc, _, i, d = sob_b.find_nearest(p, 0.006)
            if loc is not None:
                t = sob_t[i]
                b = bar(loc, [sob_p[k] for k in t.vertices])
                if min(b) > -0.01:
                    u = sum(sob_uv[l].uv[0] * w for l, w in zip(t.loops, b)) % 1
                    vv = sum(sob_uv[l].uv[1] * w for l, w in zip(t.loops, b)) % 1
                    sobr[y, x] = sob_px[int(vv * (sh - 1)), int(u * (sw - 1)), 3]
    np.savez(os.path.join(TMP, "pintura.npz"), pos=pos, nor=nor, cor=cor, sobr=sobr)
    json.dump({"E": list(E), "RO": RO, "boca": BOCA_Z, "topo": TOPO, "nariz": list(NAR), "cy": CEN_Y, "borda": {str(k): [list(p) for p in v] for k, v in OLHO_BORDA.items()}}, open(os.path.join(TMP, "pintura.json"), "w"))
    print("LIVRE pintura: texels", len(ys))
print("LIVRE cabeça", len(me.vertices), "pontos", len(me.polygons), "faces")

# ── os 64 controles de volta, por proximidade ──
kd = KDTree(len(ref_p))
for i, p in enumerate(ref_p):
    kd.insert(p, i)
kd.balance()
viz = []
for p in P:
    q = kd.find_n(p, 4)
    w = [1 / (d + 1e-4) ** 2 for _, _, d in q]
    viz.append([(i, x / sum(w)) for (_, i, _), x in zip(q, w)])
cab.shape_key_add(name="Basis")
nk = 0
for nome, d in chaves.items():
    des = [sum((d[i] * w for i, w in vz), Vector()) for vz in viz]
    if max(x.length for x in des) < 1.5e-4:
        continue
    k = cab.shape_key_add(name=nome)
    for i, x in enumerate(des):
        if x.length > 1.5e-4:
            k.data[i].co = P[i] + x
    k.value = 0
    nk += 1
print("LIVRE controles de rosto", nk)

# ── materiais e peças ───────────────────────────────────────────────────────
def mat(nome, img=None, rug=0.8):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    n = m.node_tree.nodes["Principled BSDF"]
    n.inputs["Roughness"].default_value = rug
    if img:
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = img
        m.node_tree.links.new(t.outputs[0], n.inputs["Base Color"])
    return m


def veste(o, m):
    while o.data.materials:
        o.data.materials.pop()
    o.data.materials.append(m)
    for f in o.data.polygons:
        f.material_index = 0


BARRA, GANCHO, BARRA_C, COS = rig["barra_y"], rig["gancho_y"], rig["barra_calcao_y"], rig["cos_y"]
NOVA_BARRA = BARRA_C - 0.045
_sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))


def caimento(o, nome):
    """Camisa solta na barra; calção mais comprido, reto e por dentro da camisa."""
    inv = o.matrix_world.inverted()
    for v in o.data.vertices:
        p = o.matrix_world @ v.co
        if nome == "camisa":
            k = _sm(BARRA + 0.22, BARRA + 0.02, p.z) * (1 - _sm(0.24, 0.30, abs(p.x)))
            c = Vector((0, 0.5 * (-0.045 - 0.02), 0))
            p.x *= 1 + 0.01 * k
            p.y = c.y + (p.y - c.y) * (1 + 0.06 * k)
        else:
            k = _sm(BARRA - 0.02, BARRA + 0.06, p.z)
            p.x *= 1 - 0.13 * k
            p.y = -0.03 + (p.y + 0.03) * (1 - 0.13 * k)
            d = _sm(GANCHO + 0.01, BARRA_C, p.z)
            s = math.copysign(1, p.x)
            e = Vector((s * 0.102, -0.005, 0))
            if p.z < GANCHO + 0.01:
                p.x = e.x + (p.x - e.x) * (1 + 0.10 * d)
                p.y = e.y + (p.y - e.y) * (1 + 0.10 * d)
                p.z -= 0.045 * (GANCHO + 0.01 - p.z) / (GANCHO + 0.01 - BARRA_C)
        v.co = inv @ p


    if nome == "calcao":   # o que a camisa cobre sai: furava o pano no quadril quando o tronco girava
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if all((o.matrix_world @ v.co).z > BARRA + 0.075 for v in f.verts)], context="FACES")
        bm.to_mesh(o.data)
        bm.free()


rig["barra_calcao_y"] = NOVA_BARRA
for nome in ("braco", "perna"):
    partes[nome].shape_key_clear()
    solda(partes[nome])
    reduz(partes[nome], TRI[nome] * 2, True)
cheia = bpy.data.images.load(os.path.join(TMP, "cabeca_cheia.jpg")) if os.path.exists(os.path.join(TMP, "cabeca_cheia.jpg")) else None
corpo_im = bpy.data.images.load(os.path.join(TMP, "corpo.jpg")) if os.path.exists(os.path.join(TMP, "corpo.jpg")) else None
veste(cab, mat("livre_cabeca", cheia, 0.55))
cab.data.materials[0].name = "livre_cabeca"
veste(partes["braco"], mat("livre_braco", corpo_im, 0.55))
veste(partes["perna"], mat("livre_perna", corpo_im, 0.55))
for nome in ("camisa", "calcao", "meiao", "chuteira", "luva"):
    if nome in M:
        o = M[nome]
        solda(o)
        if nome in ("camisa", "calcao"):
            caimento(o, nome)
            # (camisa e calção ficam com a malha inteira: reduzidos, a gola e o punho serrilham e o pano enruga)
        else:
            reduz(o, TRI[nome], True)
        if nome != "chuteira":
            veste(o, mat(nome + "_l"))
            o.data.materials[0].name = nome
        o.name = nome
for nome in ("cilios", "dentes", "olhos", "sobrancelha"):
    if nome in M:
        bpy.data.objects.remove(M.pop(nome))
for nome, o in list(M.items()):
    if nome.startswith("cabelo_"):
        if nome[7:] not in ("short01", "short04", "afro01"):
            bpy.data.objects.remove(o)
            continue
        for m in o.data.materials:
            m.name = "ref"
        veste(o, mat(nome))
# conta as peças lisas
for o in bpy.data.objects:
    if o.type == "MESH":
        for f in o.data.polygons:
            f.use_smooth = True
        for k in list(o.data.color_attributes):
            o.data.color_attributes.remove(k)
rig["cortes"] = "short01,short04,afro01"
rig["cabelo_padrao"] = "careca"
os.makedirs(os.path.dirname(os.path.abspath(SAI)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=SAI, export_format="GLB", export_animations=False, export_skins=True, export_yup=True, export_image_format="JPEG",
                          export_image_quality=88, export_extras=True, export_morph=True, export_morph_normal=False, export_try_sparse_sk=True)
print("LIVRE OK", SAI, os.path.getsize(SAI), {o.name: sum(len(f.vertices) - 2 for f in o.data.polygons) for o in bpy.data.objects if o.type == "MESH"})
