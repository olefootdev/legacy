"""
ATLETA COMPRADO → padrão do jogo.

Pega o FBX com esqueleto de um modelo comprado (esqueleto no padrão Auto-Rig Pro: root.x, spine_01.x,
arm_stretch.l…) e devolve um .glb em metros, com os ossos no nome das nossas animações (mixamorig:*),
sem os ossos de torção (o peso deles vai pro osso principal: as nossas animações não os movem).

    B=/Applications/Blender.app/Contents/MacOS/Blender
    $B -b -Y --python scripts/atleta3d/converter_comprado.py -- "arte-comprada/<pasta>/UNITY RIG.fbx" public/partida3d/comprado/jogador01.glb [lado_da_textura] [altura_da_boca_do_meiao] [atleta_de_referencia.gltf] [--goleiro]

O arquivo original NÃO entra no git nem no deploy (licença de quem comprou; 288 MB).
"""
import bpy, sys, os, math
from mathutils import Vector
a = sys.argv[sys.argv.index("--") + 1:]
GOLEIRO = "--goleiro" in a     # manga longa + luvas (sai outro arquivo: jogador01_goleiro.glb)
a = [x for x in a if not x.startswith("--")]
ORIGEM, SAIDA = a[0], a[1]
LADO = int(a[2]) if len(a) > 2 else 1024

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
bpy.ops.import_scene.fbx(filepath=ORIGEM)
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
malhas = [o for o in bpy.data.objects if o.type == "MESH"]

# metros, sem escala no esqueleto
bpy.ops.object.select_all(action="DESELECT")
for o in [rig] + malhas:
    o.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

LADOS = {"l": "Left", "r": "Right"}
NOMES = {"root.x": "Hips", "spine_01.x": "Spine", "spine_02.x": "Spine1", "spine_03.x": "Spine2", "neck.x": "Neck", "head.x": "Head"}
for s, L in LADOS.items():
    NOMES.update({
        f"shoulder.{s}": f"{L}Shoulder", f"arm_stretch.{s}": f"{L}Arm", f"forearm_stretch.{s}": f"{L}ForeArm", f"hand.{s}": f"{L}Hand",
        f"thigh_stretch.{s}": f"{L}UpLeg", f"leg_stretch.{s}": f"{L}Leg", f"foot.{s}": f"{L}Foot", f"toes_01.{s}": f"{L}ToeBase",
    })
    for dedo, D in (("thumb", "Thumb"), ("index", "Index"), ("middle", "Middle"), ("ring", "Ring"), ("pinky", "Pinky")):
        for n in (1, 2, 3):
            NOMES[f"c_{dedo}{n}.{s}"] = f"{L}Hand{D}{n}"
TORCAO = {}
for s in LADOS:
    TORCAO.update({f"arm_twist.{s}": f"arm_stretch.{s}", f"forearm_twist.{s}": f"forearm_stretch.{s}",
                   f"thigh_twist.{s}": f"thigh_stretch.{s}", f"leg_twist.{s}": f"leg_stretch.{s}"})

print("COMPRADO pais:", {b.name: (b.parent.name if b.parent else None) for b in rig.data.bones if "twist" in b.name or "stretch" in b.name})

# peso dos ossos de torção → osso principal
for o in malhas:
    for tw, alvo in TORCAO.items():
        g = o.vertex_groups.get(tw)
        if not g:
            continue
        d = o.vertex_groups.get(alvo) or o.vertex_groups.new(name=alvo)
        for v in o.data.vertices:
            for ge in v.groups:
                if ge.group == g.index and ge.weight > 0:
                    d.add([v.index], ge.weight, "ADD")
        o.vertex_groups.remove(g)

bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for tw in TORCAO:
    eb = rig.data.edit_bones.get(tw)
    if eb:
        for f in list(eb.children):
            f.parent = eb.parent
        rig.data.edit_bones.remove(eb)
bpy.ops.object.mode_set(mode="OBJECT")

faltam = [b.name for b in rig.data.bones if b.name not in NOMES]
for b in rig.data.bones:
    if b.name in NOMES:
        novo = "mixamorig:" + NOMES[b.name]
        for o in malhas:
            g = o.vertex_groups.get(b.name)
            if g:
                g.name = novo
        b.name = novo
print("COMPRADO ossos sem par:", faltam)

# nomes de peça estáveis e texturas no tamanho pedido
PECAS = {"HEAD": "cabeca", "TSHIRT": "camisa", "SHORT": "calcao", "LEFT LEG": "perna_e", "RIGHT LEG": "perna_d",
         "LEFT SHOE": "chuteira_e", "RIGHT SHOE": "chuteira_d", "LEFT HAND": "braco_e", "LEFT HAND.001": "braco_d"}
for o in malhas:
    o.name = PECAS.get(o.name, o.name.lower().replace(" ", "_"))
    for m in o.data.materials:
        if m:
            m.name = "comprado_" + o.name.split("_")[0]
            # OPACO de verdade: o arquivo liga o alfa da textura no material e o glTF sai "transparente" —
            # no navegador as faces são desenhadas fora de ordem (rasgos no rosto, retalhos na manga).
            if m.use_nodes:
                for n in m.node_tree.nodes:
                    if n.type == "BSDF_PRINCIPLED":
                        for l in list(n.inputs["Alpha"].links):
                            m.node_tree.links.remove(l)
                        n.inputs["Alpha"].default_value = 1.0
            if hasattr(m, "blend_method"):
                m.blend_method = "OPAQUE"
for im in bpy.data.images:
    if im.size[0] > LADO:
        im.scale(LADO, LADO)

# Pontos SEM peso (o arquivo traz alguns em toda peça): ficavam parados na pose T enquanto o resto
# andava — rasgos no rosto, retalhos na manga. Cada um herda os pesos do vizinho com peso mais próximo.
from mathutils import kdtree
_ossos = {b.name for b in rig.data.bones}
for o in malhas:
    val = {g.index for g in o.vertex_groups if g.name in _ossos}
    com = [v for v in o.data.vertices if sum(ge.weight for ge in v.groups if ge.group in val) > 1e-4]
    sem = [v for v in o.data.vertices if sum(ge.weight for ge in v.groups if ge.group in val) <= 1e-4]
    print("COMPRADO pesos", o.name, "sem peso", len(sem), "de", len(o.data.vertices), "grupos fora do esqueleto", [g.name for g in o.vertex_groups if g.name not in _ossos])
    if not sem or not com:
        continue
    kd = kdtree.KDTree(len(com))
    for i, v in enumerate(com):
        kd.insert(v.co, i)
    kd.balance()
    for v in sem:
        viz = com[kd.find(v.co)[1]]
        for ge in viz.groups:
            if ge.group in val and ge.weight > 0:
                o.vertex_groups[ge.group].add([v.index], ge.weight, "REPLACE")

# O que a roupa cobre sai: o braço por dentro da manga e a coxa por dentro do calção furavam o pano
# quando o braço descia ou a perna subia (as peças vêm inteiras, sem recorte).
import bmesh
_por = {o.name: o for o in malhas}
if "camisa" in _por and "calcao" in _por:
    _boca_manga = max(abs((_por["camisa"].matrix_world @ v.co).x) for v in _por["camisa"].data.vertices)
    _barra = min((_por["calcao"].matrix_world @ v.co).z for v in _por["calcao"].data.vertices)
    for nome, teste in (("braco_e", lambda p: abs(p.x) < _boca_manga - 0.035), ("braco_d", lambda p: abs(p.x) < _boca_manga - 0.035),
                        ("perna_e", lambda p: p.z > _barra + 0.06), ("perna_d", lambda p: p.z > _barra + 0.06)):
        o = _por.get(nome)
        if not o:
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        fora = [f for f in bm.faces if all(teste(o.matrix_world @ v.co) for v in f.verts)]
        bmesh.ops.delete(bm, geom=fora, context="FACES")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        bm.to_mesh(o.data)
        bm.free()
        print("COMPRADO recorte", nome, "faces fora", len(fora))

# ── ROSTO EDITÁVEL ────────────────────────────────────────────────────────
# A cabeça comprada não tem controles de rosto. Os 64 do Player Lab (f_<controle>_p/_n) vivem na cabeça
# dos nossos atletas gerados; aqui são TRANSFERIDOS: as duas cabeças são alinhadas por três medidas
# (topo, ponta do nariz, largura nas orelhas) e cada ponto desta malha herda o deslocamento dos 4 pontos
# mais próximos da nossa. Muda a estrutura óssea; a pele, a barba e o cabelo (pintados) vão junto.
# (o medio.gltf de referência foi apagado em 05/12; pra reconverter: git show cdda905:public/partida3d/atletas/medio.gltf > ref.gltf, e .bin)
REF = a[4] if len(a) > 4 else "public/partida3d/atletas/medio.gltf"
CORTES_TRAZIDOS, ESCALAS_CABELO, EXTRAS_CABELO = [], {}, {}
# Só os cortes que assentam na cabeça dele (julgados de perto em 21/11). Ficaram de fora: short02 (capacete,
# franja serrilhada), short03 (franja no olho), long01 e ponytail01 (leem como peruca).
CORTES_BONS = os.environ.get("OLE_CORTES", "short01,short04,afro01,culturalibre_hair_02").split(",")
if os.path.exists(REF) and "cabeca" in _por:
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=REF)
    novos = [o for o in bpy.data.objects if o not in antes]
    # a PELE (sobrancelha, cílios e olhos também trazem os controles: a pele é a maior)
    _cands = [o for o in novos if o.type == "MESH" and o.data.shape_keys and any(k.name.startswith("f_") for k in o.data.shape_keys.key_blocks)]
    ref = max(_cands, key=lambda o: len(o.data.vertices)) if _cands else None
    if ref:
        mwr = ref.matrix_world
        base_r = [mwr @ v.co for v in ref.data.vertices]
        def medidas(pts):
            topo = max(p.z for p in pts)
            cab = [p for p in pts if p.z > topo - 0.26]
            nariz = min((p for p in cab if abs(p.x) < 0.02 and topo - 0.20 < p.z < topo - 0.07), key=lambda p: p.y)
            faixa = [p for p in cab if topo - 0.17 < p.z < topo - 0.07]
            return topo, nariz, max(abs(p.x) for p in faixa), max(p.y for p in faixa)
        cab_o = _por["cabeca"]
        mwc = cab_o.matrix_world
        pts_j = [mwc @ v.co for v in cab_o.data.vertices]
        tj, nj, lj, fj = medidas(pts_j)
        tr, nr, lr, fr = medidas(base_r)
        esc = Vector((lj / lr, (fj - nj.y) / (fr - nr.y), (tj - nj.z) / (tr - nr.z)))
        print("COMPRADO rosto: escala da nossa cabeça pra esta", [round(x, 3) for x in esc], "| nariz", round(nj.z, 3), "topo", round(tj, 3))
        cabeca_r = [i for i, p in enumerate(base_r) if p.z > tr - 0.30]
        kd = kdtree.KDTree(len(cabeca_r))
        for k, i in enumerate(cabeca_r):
            kd.insert(base_r[i], k)
        kd.balance()
        # ponto desta cabeça → onde ele cai na nossa
        la_na_nossa = [Vector((p.x / esc.x, nr.y + (p.y - nj.y) / esc.y, tr + (p.z - tj) / esc.z)) for p in pts_j]
        viz = []
        for q in la_na_nossa:
            achados = kd.find_n(q, 4)
            pesos = [1.0 / (d + 1e-4) for _, _, d in achados]
            soma = sum(pesos)
            viz.append([(cabeca_r[k], w / soma) for (_, k, _), w in zip(achados, pesos)])
        base_k = ref.data.shape_keys.key_blocks[0]
        inv3 = mwc.inverted().to_3x3()
        rot_r = mwr.to_3x3()
        cab_o.shape_key_add(name="Basis")
        n_chaves = 0
        for kb in ref.data.shape_keys.key_blocks:
            if not kb.name.startswith("f_"):
                continue
            d_r = {i: rot_r @ (kb.data[i].co - base_k.data[i].co) for i in cabeca_r}
            d_r = {i: d for i, d in d_r.items() if d.length > 2e-5}
            if not d_r:
                continue
            desl = []
            for vz in viz:
                d = Vector((0, 0, 0))
                for i, w in vz:
                    if i in d_r:
                        d += d_r[i] * w
                desl.append(Vector((d.x * esc.x, d.y * esc.y, d.z * esc.z)))
            if max(d.length for d in desl) < 1.5e-4:
                continue
            nk = cab_o.shape_key_add(name=kb.name)
            for i, d in enumerate(desl):
                if d.length > 1.5e-4:
                    nk.data[i].co = cab_o.data.vertices[i].co + inv3 @ d
            nk.value = 0.0
            n_chaves += 1
        print("COMPRADO rosto: controles transferidos", n_chaves)

        # ── CORTES DE CABELO ──────────────────────────────────────────────
        # O cabelo dele vem PINTADO na cabeça (raspado). Os cortes em peça dos nossos atletas gerados
        # (malhas `cabelo_<corte>`) são trazidos pelo mesmo alinhamento do rosto, colados no osso da cabeça
        # e empurrados pra fora do couro dele. A textura do fio NÃO entra no arquivo: o jogo carrega a
        # compartilhada (`atletas/texturas/cabelo_<corte>.png`). O pintado fica por baixo, como couro.
        pra_ca = lambda q: Vector((q.x * esc.x, nj.y + (q.y - nr.y) * esc.y, tj + (q.z - tr) * esc.z))
        cab_o.data.calc_loop_triangles() if hasattr(cab_o.data, "calc_loop_triangles") else None
        nrm_j = [(mwc.to_3x3() @ v.normal).normalized() for v in cab_o.data.vertices]
        kd_j = kdtree.KDTree(len(pts_j))
        for i, p in enumerate(pts_j):
            kd_j.insert(p, i)
        kd_j.balance()
        FOLGA_CABELO = 0.003
        APERTO = float(os.environ.get('OLE_APERTO', '0.55'))
        for o in novos:
            nome_mat = (o.data.materials[0].name if o.type == "MESH" and o.data.materials and o.data.materials[0] else "").lower()
            if not nome_mat.startswith("cabelo_"):
                continue
            corte = nome_mat[7:].split(".")[0]
            if corte not in CORTES_BONS:
                continue
            mwo = o.matrix_world
            me = o.data.copy()
            c = bpy.data.objects.new("cabelo_" + corte, me)
            bpy.context.collection.objects.link(c)
            if me.shape_keys:
                c.shape_key_clear()
            empurrados = 0
            for v in me.vertices:
                p = pra_ca(mwo @ v.co)
                _, i, d = kd_j.find(p)
                # VOLUME: os cortes do MakeHuman são altos (liam como capacete na cabeça dele). A distância ao
                # couro é comprimida (× APERTO) de forma contínua; o que estava por dentro assenta no couro.
                # Só perto do crânio: mecha solta (rabo, cabelo comprido) fica como veio.
                if d < 0.07:
                    fora = (p - pts_j[i]).dot(nrm_j[i])
                    alvo = FOLGA_CABELO + max(0.0, fora) * APERTO
                    peso = 1.0 - max(0.0, min(1.0, (d - 0.045) / 0.025))
                    p = p + nrm_j[i] * (alvo - fora) * peso
                    empurrados += 1
                v.co = p
            me.update()
            g = c.vertex_groups.new(name="mixamorig:Head")
            g.add(list(range(len(me.vertices))), 1.0, "REPLACE")
            c.parent = rig
            c.modifiers.new("Armature", "ARMATURE").object = rig
            for m_ref in list(me.materials):
                if m_ref:
                    m_ref.name = "ref_" + m_ref.name   # libera o nome (senão sai cabelo_<corte>.001)
            me.materials.clear()
            mat = bpy.data.materials.new("cabelo_" + corte)
            mat.use_nodes = True
            me.materials.append(mat)
            malhas.append(c)
            CORTES_TRAZIDOS.append(corte)
            print("COMPRADO cabelo", corte, "pontos", len(me.vertices), "faces", len(me.polygons), "empurrados pra fora do couro", empurrados)
        # o cabelo acompanha o rosto editado por ESCALA em volta do centro do crânio (o jogo aplica na
        # bindMatrix do corte): por controle, quanto o couro cabeludo cresce em cada eixo
        if cab_o.data.shape_keys:
            import json as _json
            couro = [i for i, p in enumerate(pts_j) if p.z > tj - 0.13]
            centro = sum((pts_j[i] for i in couro), Vector((0, 0, 0))) / len(couro)
            ext = lambda pts, e: max(p[e] for p in pts) - min(p[e] for p in pts)
            base_pts = [pts_j[i] for i in couro]
            kb0 = cab_o.data.shape_keys.key_blocks[0]
            rot_c = mwc.to_3x3()
            for kb in cab_o.data.shape_keys.key_blocks[1:]:
                pts = [pts_j[i] + rot_c @ (kb.data[i].co - kb0.data[i].co) for i in couro]
                e3 = [round(ext(pts, e) / ext(base_pts, e) - 1.0, 4) for e in range(3)]
                if max(abs(x) for x in e3) > 0.002:
                    ESCALAS_CABELO[kb.name] = [e3[0], e3[2], e3[1]]   # glTF: X largura, Y altura, Z frente
            EXTRAS_CABELO["cabelo_escalas"] = _json.dumps(ESCALAS_CABELO)
            EXTRAS_CABELO["cranio_centro"] = _json.dumps([round(centro.x, 4), round(centro.z, 4), round(-centro.y, 4)])
    for o in novos:
        bpy.data.objects.remove(o)

# ── UNIFORME PINTÁVEL ─────────────────────────────────────────────────────
# Camisa, calção e meião perdem a textura e ganham os nomes de material do jogo (camisa, calcao, meiao):
# o shader de uniforme (src/partida3d/uniforme3d.ts) pinta cor, listra, número, nome e escudo pela posição.
# O meião vem pintado na textura da perna: a perna é cortada na boca do meião e a parte de baixo vira peça.
MEIAO_TOPO = float(a[3]) if len(a) > 3 else 0.476
def _liso(nome):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.8
    return m
for nome in ("camisa", "calcao"):
    o = _por.get(nome)
    if o:
        o.data.materials.clear()
        o.data.materials.append(_liso(nome))
_meias = []
for nome in ("perna_e", "perna_d"):
    o = _por.get(nome)
    if not o:
        continue
    bm = bmesh.new()
    bm.from_mesh(o.data)
    inv = o.matrix_world.inverted()
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=inv @ Vector((0, 0, MEIAO_TOPO)), plane_no=inv.to_3x3() @ Vector((0, 0, 1)))
    bm.to_mesh(o.data)
    bm.free()
    o.data.materials.append(_liso("meiao"))
    n_meia = 0
    for f in o.data.polygons:
        if (o.matrix_world @ f.center).z < MEIAO_TOPO:
            f.material_index = 1
            n_meia += 1
    print("COMPRADO meiao", nome, "faces", n_meia, "de", len(o.data.polygons))

# Marcos do corpo pro shader (glTF: Y = altura, Z = frente; Blender: frente = −Y).
_ob = lambda n: rig.matrix_world @ rig.data.bones["mixamorig:" + n].head_local
_ombro, _pesc, _quadril = _ob("LeftArm"), _ob("Neck"), _ob("Hips")
_cam = [_por["camisa"].matrix_world @ v.co for v in _por["camisa"].data.vertices]
_cal = [_por["calcao"].matrix_world @ v.co for v in _por["calcao"].data.vertices]
_frente = [p for p in _cam if p.y < _pesc.y]
_topo_em = lambda pts, x0, x1: max((p.z for p in pts if x0 <= abs(p.x) < x1), default=None)
_v0, _v1 = _topo_em(_frente, 0.0, 0.012), _topo_em(_frente, 0.04, 0.055)
_nuca = _topo_em([p for p in _cam if p.y > _pesc.y + 0.02], 0.0, 0.03)
# a boca da gola do shader passa 6 mm ACIMA da borda da malha: nada é recortado (não há peito por baixo
# da camisa), e a faixa da gola cai em cima da gola do modelo
V_FUNDO = _v0 + 0.012
V_INCL = max(0.6, min(2.2, (_v1 - _v0) / 0.0475)) if _v1 else 1.25
PESCOCO = (_nuca + 0.042) if _nuca else _pesc.z
marcos = {
    "pescoco_y": PESCOCO, "ombro_x": abs(_ombro.x), "ombro_y": _ombro.z, "axila_y": _ombro.z - 0.105,
    "barra_y": min(p.z for p in _cam), "punho_x": max(abs(p.x) for p in _cam), "cos_y": max(p.z for p in _cal),
    # gancho: o ponto mais baixo do meio do calção do JOHN é a "teia" entre as pernas (0,742 m), não a virilha; com ele o número
    # do calção caía na barra e as dobras/costura do fundilho saíam do lugar (11/12). Virilha = 18,7 cm abaixo do cós (medida do corpo livre).
    "gancho_y": max(min((p.z for p in _cal if abs(p.x) < 0.012), default=_quadril.z - 0.1), max(p.z for p in _cal) - 0.187), "barra_calcao_y": min(p.z for p in _cal),
    "meiao_topo_y": MEIAO_TOPO, "tronco_z": -sum(p.y for p in _cam) / len(_cam), "v_fundo": V_FUNDO, "v_incl": V_INCL,
    "frente_pescoco_z": -(_pesc.y + 0.005), "luva_x": 0.0, "nariz_y": 0.0, "nariz_z": 0.0,
}
if GOLEIRO:
    # GOLEIRO: o braço inteiro vira roupa. Do que sobrou do braço (da boca da manga curta pra fora), a parte
    # até o punho é copiada 6 mm pra fora e vira MANGA LONGA (material camisa); a mão, 8 mm pra fora, vira
    # LUVA (material luva). A pele do braço sai — fica toda coberta.
    _mao = abs(_ob("LeftHand").x)
    PUNHO, LUVA_X = _mao - 0.005, _mao - 0.04
    for nome in ("braco_e", "braco_d"):
        o = _por.get(nome)
        if not o:
            continue
        for peca, mat, folga, dentro in (("manga", "camisa", 0.006, lambda x: x < PUNHO), ("luva", "luva", 0.008, lambda x: x > LUVA_X)):
            c = o.copy()
            c.data = o.data.copy()
            c.name = peca + nome[-2:]
            bpy.context.collection.objects.link(c)
            bm = bmesh.new()
            bm.from_mesh(c.data)
            mw = c.matrix_world
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if not any(dentro(abs((mw @ v.co).x)) for v in f.verts)], context="FACES")
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
            bm.normal_update()
            inv = mw.inverted()
            for v in bm.verts:
                w = mw @ (v.co + v.normal * folga)
                # a borda fica reta: o que passa do punho (manga) ou não chega na boca da luva é achatado ali
                if peca == "manga" and abs(w.x) > PUNHO:
                    w.x = math.copysign(PUNHO, w.x)
                if peca == "luva" and abs(w.x) < LUVA_X:
                    w.x = math.copysign(LUVA_X, w.x)
                v.co = inv @ w
            bm.to_mesh(c.data)
            bm.free()
            c.data.materials.clear()
            c.data.materials.append(_liso(mat))
            malhas.append(c)
            print("COMPRADO goleiro", c.name, "faces", len(c.data.polygons))
        malhas.remove(o)
        bpy.data.objects.remove(o)
    marcos.update({"punho_x": PUNHO, "luva_x": LUVA_X})
for k, v in marcos.items():
    rig[k] = round(v, 4)
rig["cortes"] = ",".join(CORTES_TRAZIDOS)
for k, v in EXTRAS_CABELO.items():
    rig[k] = v
rig["cabelo_padrao"] = "careca"
print("COMPRADO marcos", {k: round(v, 3) for k, v in marcos.items()})

os.makedirs(os.path.dirname(os.path.abspath(SAIDA)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=SAIDA, export_format="GLB", export_animations=False, export_skins=True, export_yup=True,
                          export_image_format="JPEG", export_image_quality=88, use_selection=False, export_extras=True,
                          export_morph=True, export_morph_normal=False, export_try_sparse_sk=True)
alt = max((o.matrix_world @ v.co).z for o in malhas for v in o.data.vertices)
print("COMPRADO OK", SAIDA, "altura", round(alt, 3), "ossos", len(rig.data.bones),
      {o.name: len(o.data.polygons) for o in malhas}, "bytes", os.path.getsize(SAIDA))
