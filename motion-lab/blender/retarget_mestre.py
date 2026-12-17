"""ETAPA 5+6 — OLEFOOT MASTER RIG + AUTOMATIC RETARGETING (roda dentro do Blender 4.5, sem janela).

blender -b -P retarget_mestre.py -- --entrada limpo.json --john jogador01.glb --saida <pasta> [--render]

MASTER RIG v1 = o esqueleto que o jogo já usa (52 ossos `mixamorig:*`, o do JOHN e dos 59 clipes) + o osso `root`
no chão, pai do quadril. Regra (PLAYER-FACTORY §3): osso novo entra a mais, nunca renomeia. O `root` é o que a
Unreal pede para Root Motion; o jogo no navegador ignora ele (o empacotador só lê o quadril).

Retarget analítico, sem constraint para assar:
- cada osso aponta do joelho para o tornozelo da captura (direção) e gira em torno do próprio eixo até o eixo da
  dobradiça (joelho, cotovelo), a linha dos quadris/ombros ou a mão bater com a captura;
- as pernas são refeitas na PROPORÇÃO DO JOHN: o tornozelo vai ao ponto da captura escalado (já travado no chão
  pela limpeza) por IK de 2 ossos com as medidas do JOHN — sem isso, coxa e canela de tamanhos diferentes
  fariam o pé patinar de novo;
- a matriz local sai de basis = (pose_pai · repouso_pai⁻¹ · repouso_osso)⁻¹ · alvo, sem depender do depsgraph.
"""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ap = argparse.ArgumentParser()
ap.add_argument("--entrada", required=True)
ap.add_argument("--john", required=True)
ap.add_argument("--saida", required=True)
ap.add_argument("--render", action="store_true")
ap.add_argument("--so-mestre", action="store_true", help="só grava o JOHN no Master Rig (FBX para a Unreal)")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
SAIDA = Path(args.saida)
SAIDA.mkdir(parents=True, exist_ok=True)

P = "mixamorig:"


def montar_mestre():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=args.john)
    arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    arm.name = "Armature"  # o FBX não vira osso extra na Unreal com esse nome
    arm.data.name = "OLEFOOT_MASTER_RIG_v1"
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones
    if "root" not in eb:
        r = eb.new("root")
        r.head, r.tail = (0, 0, 0), (0, 0.25, 0)  # deitado para a frente, no chão (convenção da Unreal)
        eb[P + "Hips"].parent = r
        eb[P + "Hips"].use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in bpy.context.scene.objects:
        o.animation_data_clear() if o.animation_data else None
    return arm


def exportar_fbx(caminho, objs, com_anim):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.fbx(filepath=str(caminho), use_selection=True, object_types={"ARMATURE", "MESH"},
                             add_leaf_bones=False, bake_anim=com_anim, bake_anim_use_all_actions=False,
                             bake_anim_use_nla_strips=False, bake_anim_force_startend_keying=True, bake_anim_simplify_factor=0.0,
                             primary_bone_axis="Y", secondary_bone_axis="X", armature_nodetype="NULL",
                             apply_unit_scale=True, apply_scale_options="FBX_SCALE_NONE", mesh_smooth_type="FACE")


arm = montar_mestre()
malhas = [o for o in bpy.context.scene.objects if o.type == "MESH"]
if args.so_mestre:
    exportar_fbx(SAIDA / "OLEFOOT_MASTER_RIG_v1_JOHN.fbx", [arm] + malhas, False)
    json.dump({"ossos": [b.name for b in arm.data.bones]}, open(SAIDA / "OLEFOOT_MASTER_RIG_v1.json", "w"), indent=1)
    print("MESTRE OK", len(arm.data.bones))
    sys.exit(0)

dados = json.load(open(args.entrada, encoding="utf-8"))
fps = dados["fps"]
quadros = dados["quadros"]  # lista de 33×3 (x direita, y cima, z para a câmera), metros, chão em y=0
n = len(quadros)

# ---------- repouso do rig ----------
B = arm.data.bones
REP = {b.name: b.matrix_local.copy() for b in B}
cab = lambda nome: REP[P + nome].translation.copy()
cauda = lambda nome: (B[P + nome].tail_local).copy()

perna_rig = ((cab("LeftLeg") - cab("LeftUpLeg")).length + (cab("LeftFoot") - cab("LeftLeg")).length)
coxa_rig = (cab("LeftLeg") - cab("LeftUpLeg")).length
canela_rig = (cab("LeftFoot") - cab("LeftLeg")).length


def C2B(p):
    return Vector((p[0], -p[2], p[1]))


J = [[C2B(p) for p in q] for q in quadros]
# padroniza a direção: no 1º quadro o corpo olha para −Y (a frente do JOHN). A câmera da prévia gira junto.
_f0 = Vector((0, 0, 1)).cross(J[0][24] - J[0][23]); _f0.z = 0; _f0.normalize()
YAW = math.atan2(_f0.x, -_f0.y)  # ângulo de −Y até a frente da captura
_Rz = Matrix.Rotation(-YAW, 3, "Z")
J = [[_Rz @ p for p in q] for q in J]
media = lambda a, b: (a + b) * 0.5
perna_cap = sorted(((q[23] - q[25]).length + (q[25] - q[27]).length + (q[24] - q[26]).length + (q[26] - q[28]).length) / 2 for q in J)[n // 2]
K = perna_rig / perna_cap
DIRETA_REP = cab("RightUpLeg") - cab("LeftUpLeg")  # "direita" do personagem (−X no JOHN)
CIMA_REP = Vector((0, 0, 1))
FRENTE_REP = CIMA_REP.cross(DIRETA_REP).normalized()  # −Y


def base(y, ref):
    y = y.normalized()
    x = (ref - y * ref.dot(y))
    if x.length < 1e-6:
        x = Vector((1, 0, 0)) - y * y.x
    x.normalize()
    z = x.cross(y)
    return Matrix((x, y, z)).transposed()  # colunas x, y, z


def rot_alvo(nome, dir_rep, ref_rep, dir_t, ref_t):
    D = base(dir_t, ref_t) @ base(dir_rep, ref_rep).transposed()
    return D @ REP[P + nome].to_3x3()


def dobradica(a, b, c, padrao):
    """Eixo da dobra em b, com o sinal de `padrao`; perto de reto, cai no padrão."""
    h = (b - a).cross(c - b)
    s = h.length / ((b - a).length * (c - b).length + 1e-9)
    if h.dot(padrao) < 0:
        h = -h
    w = min(1.0, s / 0.25)
    return (h.normalized() * w + padrao.normalized() * (1 - w)).normalized()


def ik(A, C, a, b, dica):
    v = C - A
    d = min(max(v.length, abs(a - b) + 1e-4), a + b - 1e-4)
    u = v.normalized()
    cos_a = max(-1, min(1, (a * a + d * d - b * b) / (2 * a * d)))
    p = dica - A
    p = (p - u * p.dot(u)).normalized()
    return A + (u * cos_a + p * math.sqrt(1 - cos_a * cos_a)) * a


# repouso: direções e referências de cada osso
REP_DIR = {
    "Hips": (cab("Spine2") - cab("Hips"), DIRETA_REP),
    "Spine": (cab("Spine2") - cab("Hips"), DIRETA_REP),
    "Spine1": (cab("Neck") - cab("Hips"), DIRETA_REP),
    "Spine2": (cab("Neck") - cab("Spine1"), cab("RightArm") - cab("LeftArm")),
    "Neck": (cab("Head") - cab("Neck"), cab("RightArm") - cab("LeftArm")),
    "Head": (cab("Head") - cab("Neck"), cab("RightArm") - cab("LeftArm")),
}
for L, sinal in (("Left", 1), ("Right", -1)):
    REP_DIR[L + "Arm"] = (cab(L + "ForeArm") - cab(L + "Arm"), (cab(L + "ForeArm") - cab(L + "Arm")).cross(FRENTE_REP))
    REP_DIR[L + "ForeArm"] = (cab(L + "Hand") - cab(L + "ForeArm"), (cab(L + "Hand") - cab(L + "ForeArm")).cross(FRENTE_REP))
    REP_DIR[L + "Hand"] = (media(cab(L + "HandIndex1"), cab(L + "HandPinky1")) - cab(L + "Hand"), cab(L + "HandIndex1") - cab(L + "HandPinky1"))
    REP_DIR[L + "UpLeg"] = (cab(L + "Leg") - cab(L + "UpLeg"), -DIRETA_REP)
    REP_DIR[L + "Leg"] = (cab(L + "Foot") - cab(L + "Leg"), -DIRETA_REP)
    pe = cauda(L + "ToeBase") - cab(L + "Foot")
    REP_DIR[L + "Foot"] = (pe, pe.cross(CIMA_REP))

ORDEM = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
         "RightShoulder", "RightArm", "RightForeArm", "RightHand", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase",
         "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"]
DEDOS = [b.name[len(P):] for b in B if any(k in b.name for k in ("Thumb", "Index", "Middle", "Ring", "Pinky"))]

acao_rm = bpy.data.actions.new(dados["id"] + "_rootmotion")
arm.animation_data_create()
arm.animation_data.action = acao_rm
bpy.context.scene.render.fps = int(round(fps)) if abs(fps - round(fps)) < 0.01 else int(round(fps))
bpy.context.scene.render.fps_base = round(fps) / fps if abs(fps - round(fps)) > 0.01 else 1
bpy.context.scene.frame_start, bpy.context.scene.frame_end = 0, n - 1
pbs = arm.pose.bones
for pb in pbs:
    pb.rotation_mode = "QUATERNION"

traj = [_Rz @ C2B(p) for p in dados["trajetoria"]]
pes_finais = {"E": [], "D": []}
erro_tornozelo = []
for f in range(n):
    q = J[f]
    pelv = media(q[23], q[24]) * K
    direita_q = q[24] - q[23]
    direita_o = q[12] - q[11]
    pesc = media(q[11], q[12])
    cima = (pesc - media(q[23], q[24]))
    frente = cima.cross(direita_q).normalized()
    alvo = {}  # nome → matriz de pose no espaço da armadura

    def por(nome, R, loc=None):
        pai = B[P + nome].parent
        if loc is None:
            Mp = alvo.get(pai.name[len(P):]) if pai and pai.name.startswith(P) else None
            if Mp is None:
                Mp = alvo["__root"] if pai and pai.name == "root" else REP[pai.name] if pai else Matrix()
            loc = (Mp @ REP[pai.name].inverted() @ REP[P + nome]).translation if pai else REP[P + nome].translation
        alvo[nome] = Matrix.Translation(loc) @ R.to_4x4()

    # root: no chão, sob o quadril (Root Motion)
    alvo["__root"] = Matrix.Translation(Vector((traj[f].x * K, traj[f].y * K, 0)))
    R_h = rot_alvo("Hips", *REP_DIR["Hips"], cima, direita_q)
    hips_rep_off = cab("Hips") - media(cab("LeftUpLeg"), cab("RightUpLeg"))
    por("Hips", R_h, pelv + R_h @ REP[P + "Hips"].to_3x3().inverted() @ hips_rep_off)
    por("Spine", rot_alvo("Spine", *REP_DIR["Spine"], cima, direita_q))
    por("Spine1", rot_alvo("Spine1", *REP_DIR["Spine1"], cima, (direita_q + direita_o) * 0.5))
    por("Spine2", rot_alvo("Spine2", *REP_DIR["Spine2"], cima, direita_o))
    orelhas = media(q[7], q[8])
    por("Neck", rot_alvo("Neck", *REP_DIR["Neck"], orelhas - pesc, q[8] - q[7]))
    por("Head", rot_alvo("Head", *REP_DIR["Head"], orelhas - pesc + (q[0] - orelhas) * 0.3, q[8] - q[7]))
    D_sp2 = alvo["Spine2"].to_3x3() @ REP[P + "Spine2"].to_3x3().inverted()
    for L, (o, c, p_, ind, mind) in (("Left", (11, 13, 15, 19, 17)), ("Right", (12, 14, 16, 20, 18))):
        por(L + "Shoulder", D_sp2 @ REP[P + L + "Shoulder"].to_3x3())
        h = dobradica(q[o], q[c], q[p_], (q[c] - q[o]).cross(frente))
        por(L + "Arm", rot_alvo(L + "Arm", *REP_DIR[L + "Arm"], q[c] - q[o], h))
        por(L + "ForeArm", rot_alvo(L + "ForeArm", *REP_DIR[L + "ForeArm"], q[p_] - q[c], h))
        por(L + "Hand", rot_alvo(L + "Hand", *REP_DIR[L + "Hand"], media(q[ind], q[mind]) - q[p_], q[ind] - q[mind]))
    for L, lado, (qd, jo, to, ca, po) in (("Left", "E", (23, 25, 27, 29, 31)), ("Right", "D", (24, 26, 28, 30, 32))):
        # quadril do JOHN já posto → IK com as medidas do JOHN até o tornozelo escalado da captura
        A = (alvo["Hips"] @ REP[P + "Hips"].inverted() @ REP[P + L + "UpLeg"]).translation
        C = q[to] * K
        joelho = ik(A, C, coxa_rig, canela_rig, q[jo] * K + frente * 0.05)
        h = dobradica(A, joelho, C, -direita_q)
        por(L + "UpLeg", rot_alvo(L + "UpLeg", *REP_DIR[L + "UpLeg"], joelho - A, h))
        por(L + "Leg", rot_alvo(L + "Leg", *REP_DIR[L + "Leg"], C - joelho, h))
        eixo_pe = q[po] - q[ca]
        por(L + "Foot", rot_alvo(L + "Foot", *REP_DIR[L + "Foot"], q[po] - q[to], eixo_pe.cross(q[to] - q[ca])))
        D_pe = alvo[L + "Foot"].to_3x3() @ REP[P + L + "Foot"].to_3x3().inverted()
        por(L + "ToeBase", D_pe @ REP[P + L + "ToeBase"].to_3x3())
        erro_tornozelo.append((alvo[L + "Foot"].translation - C).length)
        pes_finais[lado].append([list(alvo[L + "Foot"].translation), list((alvo[L + "ToeBase"]).translation)])

    # matriz local (basis) de cada osso
    pose_arm = {"root": alvo["__root"]}
    def basis(nome_completo, alvo_m):
        pai = B[nome_completo].parent
        Mp = pose_arm.get(pai.name) if pai else Matrix()
        rel = (REP[pai.name].inverted() @ REP[nome_completo]) if pai else REP[nome_completo]
        return (Mp @ rel).inverted() @ alvo_m
    pbs["root"].matrix_basis = Matrix.Translation(REP["root"].to_3x3().inverted() @ alvo["__root"].translation)
    pose_arm["root"] = REP["root"] @ pbs["root"].matrix_basis
    for nome in ORDEM:
        nc = P + nome
        mb = basis(nc, alvo[nome])
        pbs[nc].matrix_basis = mb
        pose_arm[nc] = alvo[nome]
    for nome in DEDOS:  # dedos no repouso, presos à mão
        pbs[P + nome].matrix_basis = Matrix()
    for pb in pbs:
        pb.keyframe_insert("rotation_quaternion", frame=f, group=pb.name)
        if pb.name in ("root", P + "Hips"):
            pb.keyframe_insert("location", frame=f, group=pb.name)

# quaternions contínuos (sem pulo de sinal) e interpolação linear (60 quadros já é denso)
for fc in acao_rm.fcurves:
    for k in fc.keyframe_points:
        k.interpolation = "LINEAR"


def conferir_pes():
    """Mede no RIG (a verdade final): patinação do pé de apoio e erro do IK."""
    bpy.context.view_layer.update()
    res = {}
    for lado, nome in (("E", "LeftFoot"), ("D", "RightFoot")):
        apo = dados["apoios"][lado]
        pos = []
        for f in range(n):
            bpy.context.scene.frame_set(f)
            pos.append((arm.matrix_world @ arm.pose.bones[P + nome].head).copy())
        pat, i = [], 0
        while i < n:
            if apo[i]:
                j = i
                while j < n and apo[j]:
                    j += 1
                if j - i >= 3:
                    pat.append(max(((pos[k] - pos[i]).xy).length for k in range(i, j)))
                i = j
            else:
                i += 1
        res[lado] = round(max(pat) * 100, 2) if pat else 0.0
    return res


rig_pes = conferir_pes()

# versão NO LUGAR: o root parado, o resto igual
acao_il = acao_rm.copy()
acao_il.name = dados["id"] + "_inplace"
for fc in acao_il.fcurves:
    if fc.data_path == 'pose.bones["root"].location':
        for k in fc.keyframe_points:
            k.co[1] = 0.0
acao_rm.use_fake_user = True
acao_il.use_fake_user = True

# exporta: root motion, no lugar, .blend com as duas ações
arm.animation_data.action = acao_rm
exportar_fbx(SAIDA / f"{dados['id']}_rootmotion.fbx", [arm], True)
arm.animation_data.action = acao_il
exportar_fbx(SAIDA / f"{dados['id']}_inplace.fbx", [arm], True)
arm.animation_data.action = acao_rm
# trilha do pé para o jogo (contato com a bola no espaço do personagem)
c = dados["contato"]
bpy.context.scene.frame_set(c)
lado_bate = "RightFoot" if dados["pe_que_bate"] == "D" else "LeftFoot"
pe_contato = arm.matrix_world @ arm.pose.bones[P + lado_bate].head
raiz_contato = arm.matrix_world @ arm.pose.bones["root"].head
bpy.ops.wm.save_as_mainfile(filepath=str(SAIDA / f"{dados['id']}.blend"), compress=True)

info = {"yaw_padronizacao_graus": round(math.degrees(YAW), 1), "k_escala": round(K, 4), "perna_rig_m": round(perna_rig, 4), "perna_captura_m": round(perna_cap, 4),
        "patinacao_no_rig_cm": rig_pes, "erro_tornozelo_ik_cm_max": round(max(erro_tornozelo) * 100, 3),
        "pe_no_contato_rel_root_m": [round(v, 3) for v in (pe_contato - raiz_contato)],
        "deslocamento_root_m": [round(v, 3) for v in (traj[-1] - traj[0]) * K], "quadros": n, "fps": fps}
json.dump(info, open(SAIDA / "retarget.json", "w"), indent=1)
print("RETARGET OK", json.dumps(info))

if args.render:
    # prévia: JOHN com o clipe, câmera na direção da câmera da TV (a captura está no referencial dela)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.render.resolution_x, sc.render.resolution_y = 540, 720
    sc.render.image_settings.file_format = "PNG"
    cam_d = bpy.data.cameras.new("cam")
    cam_d.lens = 70
    cam = bpy.data.objects.new("cam", cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam
    chao = bpy.data.meshes.new("chao")
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=40, y_segments=40, size=40)
    bm.to_mesh(chao)
    o_chao = bpy.data.objects.new("chao", chao)
    sc.collection.objects.link(o_chao)
    o_chao.display_type = "WIRE"
    mat = bpy.data.materials.new("grama")
    mat.diffuse_color = (0.25, 0.45, 0.2, 1)
    o_chao.data.materials.append(mat)
    o_chao.show_wire = True
    centro = Vector((sum(t.x for t in traj) / n * K, sum(t.y for t in traj) / n * K, 0.9))
    # a câmera da TV estava em −Y antes de girar a captura: gira ela pelo mesmo ângulo
    off = Matrix.Rotation(-YAW, 3, "Z") @ Vector((0, -6.5, 0.6))
    cam.location = centro + off
    cam.rotation_euler = (math.radians(87), 0, -YAW)
    pasta = SAIDA / "render"
    pasta.mkdir(exist_ok=True)
    for f in range(n):
        # a câmera acompanha o root (o jogador não sai do quadro)
        cam.location = Vector((traj[f].x * K, traj[f].y * K, 0.9)) + off
        sc.frame_set(f)
        sc.render.filepath = str(pasta / f"{f:04d}.png")
        bpy.ops.render.render(write_still=True)
    print("RENDER OK", n)
