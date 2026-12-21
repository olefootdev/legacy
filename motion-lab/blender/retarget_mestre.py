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
- CORPO PLAUSÍVEL (18/12, o fundador: "não podemos fazer movimentos estilo zumbi"): pé de apoio chato no chão
  (tornozelo na altura do repouso do JOHN, sola rente), nenhum ponto da sola abaixo do chão, tornozelo dentro da
  faixa do corpo (25° para cima, 50° para baixo do repouso), pé e joelho no mesmo rumo (o joelho aponta para onde
  o pé aponta, giro da perna até 35°, 70° na perna que bate perto do toque), quadril que desce quando a perna de
  apoio não alcança o chão; cabeça presa ao peito (inclina −25°…+50°, gira ±70°, tomba ±20°; 40% no pescoço);
  punho neutro, seguindo o antebraço (o ponto da mão da TV é ruído) e dedos soltos, meio fechados;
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

from mathutils import Euler, Quaternion  # noqa: E402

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

# corpo plausível: medidas do JOHN
ALT_TORNOZELO = cab("LeftFoot").z
MEIA_BACIA = (cab("RightUpLeg") - cab("LeftUpLeg")).length / 2
SOLA = {}
for L in ("Left", "Right"):
    FH = cab(L + "Foot")
    SOLA[L] = [Vector((FH.x, FH.y + 0.035, 0)) - FH, Vector((cab(L + "ToeBase").x, cab(L + "ToeBase").y, 0)) - FH,
               Vector((cauda(L + "ToeBase").x, cauda(L + "ToeBase").y, 0)) - FH]
PE_REP = {L: cauda(L + "ToeBase") - cab(L + "Foot") for L in ("Left", "Right")}
CANELA_REP = {L: cab(L + "Foot") - cab(L + "Leg") for L in ("Left", "Right")}
LADO_BATE = "Left" if dados.get("pe_que_bate") == "E" else "Right"
CONTATO_Q = int(dados.get("contato", -999))
CAB_LIM = {"inclina": (-25.0, 50.0), "gira": 70.0, "tomba": 20.0}


def _ang(a, b):
    return math.degrees(math.acos(max(-1.0, min(1.0, a.normalized().dot(b.normalized())))))


def _gira_z(v, graus):
    return Matrix.Rotation(math.radians(graus), 3, "Z") @ v


def _yaw(v, ref):
    """Ângulo (graus, com sinal, em torno de Z) de ref até v, no plano do chão."""
    return math.degrees(math.atan2(ref.x * v.y - ref.y * v.x, ref.x * v.x + ref.y * v.y))


def _rampa(b, r=4):
    """Apoio booleano → peso 0..1 com rampas de r quadros (o pé desce e sobe sem estalo)."""
    w = [1.0 if x else 0.0 for x in b]
    out = []
    for i in range(len(w)):
        lo, hi = max(0, i - r), min(len(w), i + r + 1)
        out.append(sum(w[lo:hi]) / (hi - lo))
    return [max(0.0, min(1.0, (x - 0.25) / 0.5)) for x in out]


APOIO = {"Left": _rampa(dados["apoios"]["E"]), "Right": _rampa(dados["apoios"]["D"])}
H_ANT = {}


def dobradica_continua(chave, a, b, c, padrao):
    """Eixo da dobra: o sentido real (cotovelo e joelho só dobram para um lado) quando dobrado; quase reto, o eixo do
    quadro anterior (o ruído não decide). Sem virar 180° de um quadro para o outro."""
    ant = H_ANT.get(chave)
    dobra = _ang(b - a, c - b)
    cr = (b - a).cross(c - b)
    if ant is None:
        h = cr.normalized() if dobra >= 20 and cr.length > 1e-6 else dobradica(a, b, c, padrao)
    else:
        w = max(0.0, min(1.0, (dobra - 10.0) / 20.0))
        alvo_h = cr.normalized() if cr.length > 1e-6 else ant
        mix = alvo_h * w + ant * (1 - w)
        h = mix.normalized() if mix.length > 1e-6 else ant
        u = (b - a).normalized()
        h = (h - u * h.dot(u))
        h = h.normalized() if h.length > 1e-6 else ant
    H_ANT[chave] = h.copy()
    return h

ORDEM = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
         "RightShoulder", "RightArm", "RightForeArm", "RightHand", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase",
         "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"]
DEDOS = [b.name[len(P):] for b in B if any(k in b.name for k in ("Thumb", "Index", "Middle", "Ring", "Pinky"))]

def DEDO_SOLTO(nome):
    """Curva natural de mão relaxada: polegar no repouso, os outros mais fechados na ponta."""
    if "Thumb" in nome:
        return Matrix()
    else:
        g = {"1": 18.0, "2": 28.0, "3": 22.0}.get(nome[-1], 0.0) + (6.0 if "Pinky" in nome or "Ring" in nome else 0.0)
    return Matrix.Rotation(math.radians(g * DEDO_SINAL), 4, "X")


DEDO_SINAL = -1.0  # conferido de perto nas duas mãos do JOHN: X negativo fecha para a palma (18/12)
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

# pé de apoio travado: em cada apoio, o tornozelo fica no mesmo ponto do chão (o meio do apoio)
TRAVA = {"Left": [None] * n, "Right": [None] * n}
for L, to in (("Left", 27), ("Right", 28)):
    i = 0
    while i < n:
        if APOIO[L][i] < 0.5:
            i += 1
            continue
        j = i
        while j < n and APOIO[L][j] >= 0.5:
            j += 1
        if j - i >= 3:
            meio_ = (J[(i + j) // 2][to] * K)
            for k in range(max(0, i - 4), min(n, j + 4)):
                TRAVA[L][k] = Vector((meio_.x, meio_.y))
        i = j

# o quadril desce quando a perna de apoio não alcança o chão (senão o pé flutua): passo prévio, suavizado
_desce = []
for f in range(n):
    q = J[f]
    pelv = media(q[23], q[24]) * K
    dq_ = (q[24] - q[23]).normalized()
    falta = 0.0
    for L, lado_i, to in (("Left", -1, 27), ("Right", 1, 28)):
        if APOIO[L][f] < 0.5:
            continue
        A_ = pelv + dq_ * (MEIA_BACIA * lado_i)
        C_ = q[to] * K
        C_.z = ALT_TORNOZELO
        d_ = (C_ - A_).length - 0.985 * perna_rig
        if d_ > 0:
            falta = max(falta, d_ / max(0.5, (A_ - C_).normalized().z))
    _desce.append(falta)
DESCE = [sum(_desce[max(0, i - 4): i + 5]) / len(_desce[max(0, i - 4): i + 5]) for i in range(n)]
DESCE = [min(0.10, max(a_, b_) * 0.5 + a_ * 0.5) for a_, b_ in zip(DESCE, _desce)]


import os as _os
DEPURA = bool(_os.environ.get("OLEFOOT_DEPURA"))


def dobra_para_tras(A, J, C, direita):
    """O joelho dobra ao contrário (a mesma regra da auditoria)."""
    coxa, canela = J - A, C - J
    n_ = coxa.cross(canela)
    return _ang(coxa, canela) > 8 and n_.length > 1e-9 and n_.normalized().dot(direita) > 0.5


def giro_do_quadril(A, J, C, frente, direita):
    """Graus que o plano da dobra do joelho gira em volta da coxa, contra o neutro (o eixo do joelho em pé levado
    junto com a coxa pela menor rotação). A mesma medida da auditoria."""
    coxa, canela = J - A, C - J
    n_ = coxa.cross(canela)
    e = coxa.normalized()
    cima_b = direita.cross(frente).normalized()  # cima da bacia
    n0 = (-cima_b).rotation_difference(e) @ (-direita)
    n0 = n0 - e * n0.dot(e)
    nn = n_ - e * n_.dot(e)
    if nn.length < 1e-6 or n0.length < 1e-6:
        return 0.0
    if _ang(coxa, canela) <= 20:
        return 0.0
    return _ang(nn, n0)


def perna_plausivel(f, L, A, q, idx, frente, direita_q, bacia=None):
    """Joelho, tornozelo e pé do JOHN: plausíveis e no chão. Devolve (joelho, C, dir_pe, ref_pe)."""
    qd, jo, to, ca, po = idx
    w = APOIO[L][f]
    bate_agora = L == LADO_BATE and abs(f - CONTATO_Q) <= 0.3 * fps
    giro_max = 70.0 if bate_agora else 35.0
    frente_h = Vector((frente.x, frente.y, 0))
    frente_h = frente_h.normalized() if frente_h.length > 1e-4 else Vector((0, -1, 0))
    fw = q[po] - q[ca]
    fw.z = 0
    fw = fw.normalized() if fw.length > 1e-4 else frente_h
    g = _yaw(fw, frente_h)
    if abs(g) > giro_max:
        fw = _gira_z(frente_h, math.copysign(giro_max, g))
    C = q[to] * K
    if TRAVA[L][f] is not None:
        C.x = (1 - w) * C.x + w * TRAVA[L][f].x
        C.y = (1 - w) * C.y + w * TRAVA[L][f].y
    C.z = (1 - w) * C.z + w * ALT_TORNOZELO
    for _ in range(3):
        # joelho na direção do pé (60%) e da captura (40%)
        meio = (A + C) / 2
        u = (C - A).normalized()
        jc = q[jo] * K - meio
        jc = jc - u * jc.dot(u)
        pf = fw - u * fw.dot(u)
        pol = (jc.normalized() * 0.2 if jc.length > 1e-4 else Vector()) + (pf.normalized() * 0.8 if pf.length > 1e-4 else Vector())
        if pol.length < 1e-4:
            pol = frente_h
        # o joelho segue o pé só até a rotação do quadril humano: medida EM VOLTA do eixo quadril→tornozelo,
        # contra o plano neutro (o que contém a perna e a frente da bacia). O resto do giro do pé é da canela/tornozelo.
        pol = pol - u * pol.dot(u)
        neutro = frente - u * frente.dot(u)
        if neutro.length < 0.2:
            neutro = frente_h - u * frente_h.dot(u)
        if pol.length > 1e-4 and neutro.length > 1e-4:
            pol, neutro = pol.normalized(), neutro.normalized()
            gr = math.degrees(math.atan2(neutro.cross(pol).dot(u), neutro.dot(pol)))
            if abs(gr) > 35.0:
                pol = Matrix.Rotation(math.radians(math.copysign(35.0, gr)), 3, u) @ neutro
        joelho = ik(A, C, coxa_rig, canela_rig, meio + pol.normalized() * 0.5)
        # conferência com a mesma medida da auditoria (giro em volta da COXA): passou de 34°, gira o joelho em volta
        # do eixo quadril→tornozelo (o pé não sai do lugar) para o lado que desfaz
        dir_b = (bacia or (frente, direita_q))[1].normalized()
        for _ in range(6):
            g0 = giro_do_quadril(A, joelho, C, *(bacia or (frente, direita_q)))
            if g0 <= 34.0:
                break
            melhor = None
            for sgn in (1, -1):
                jt = meio + Matrix.Rotation(math.radians(sgn * min(g0 - 32.0, 60.0)), 3, u) @ (joelho - meio)
                if dobra_para_tras(A, jt, C, dir_b):
                    continue
                gt = giro_do_quadril(A, jt, C, *(bacia or (frente, direita_q)))
                if melhor is None or gt < melhor[0]:
                    melhor = (gt, jt)
            if melhor is None or melhor[0] >= g0:
                break
            joelho = melhor[1]
        # joelho nunca dobra para trás: se a captura mandou, desvira (meia volta em volta do eixo quadril→tornozelo)
        if dobra_para_tras(A, joelho, C, dir_b):
            jt = meio + Matrix.Rotation(math.pi, 3, u) @ (joelho - meio)
            if not dobra_para_tras(A, jt, C, dir_b):
                joelho = jt
        if DEPURA and L == "Right" and 50 <= f <= 60:
            print("DEP", f, round(giro_do_quadril(A, joelho, C, *(bacia or (frente, direita_q))), 1), dobra_para_tras(A, joelho, C, dir_b),
                  round(_ang(joelho - A, C - joelho), 1), "dot", round((joelho - A).cross(C - joelho).normalized().dot(dir_b), 2),
                  "fq", [round(x, 2) for x in (bacia[0] if bacia else frente)], "A", [round(x, 2) for x in A], "J", [round(x, 2) for x in joelho])
        canela = C - joelho
        # pé: da captura no ar, chato no apoio
        dcap = (q[po] - q[to]).normalized()
        pr = PE_REP[L]
        dflat = fw * Vector((pr.x, pr.y, 0)).length + Vector((0, 0, pr.z))
        dpe = (dcap * (1 - w) + dflat.normalized() * w).normalized()
        # rumo do pé preso ao do joelho
        dh = Vector((dpe.x, dpe.y, 0))
        if dh.length > 1e-3:
            gy = _yaw(dh, fw)
            if abs(gy) > 25:
                dpe = _gira_z(dpe, math.copysign(abs(gy) - 25, -gy))
        # tornozelo dentro da faixa: 25° para cima, 50° para baixo do repouso
        a0 = _ang(CANELA_REP[L], pr)
        a = _ang(canela, dpe)
        lim = None
        if a < a0 - 25:
            lim = a0 - 25
        elif a > a0 + 50:
            lim = a0 + 50
        if lim is not None:
            eixo = canela.cross(dpe)
            if eixo.length > 1e-6:
                dpe = Matrix.Rotation(math.radians(lim - a), 3, eixo.normalized()) @ dpe
        ref = dpe.cross(Vector((0, 0, 1)))
        if ref.length < 1e-4:
            ref = direita_q.copy()
        # sola no chão: nada abaixo; no apoio, encostada
        Rpe = rot_alvo(L + "Foot", *REP_DIR[L + "Foot"], dpe, ref)
        Dpe = Rpe @ REP[P + L + "Foot"].to_3x3().inverted()
        baixo = min((C + Dpe @ s_).z for s_ in SOLA[L])
        ajuste = -baixo if baixo < 0 else (-baixo * w if w > 0.5 else 0.0)
        if abs(ajuste) < 0.002:
            break
        C = C + Vector((0, 0, ajuste))
    return joelho, C, dpe, ref


def cabeca_presa(R_neck, R_head, D_sp2):
    """Cabeça e pescoço dentro da faixa do corpo, em relação ao peito."""
    D_h = R_head @ REP[P + "Head"].to_3x3().inverted()
    rel = D_sp2.inverted() @ D_h
    e = rel.to_euler("ZXY")
    lo, hi = CAB_LIM["inclina"]
    x = max(math.radians(lo), min(math.radians(hi), e.x))
    y = max(-math.radians(CAB_LIM["tomba"]), min(math.radians(CAB_LIM["tomba"]), e.y))
    z = max(-math.radians(CAB_LIM["gira"]), min(math.radians(CAB_LIM["gira"]), e.z))
    rel_c = Euler((x, y, z), "ZXY").to_quaternion()
    rel_n = Quaternion().slerp(rel_c, 0.4)
    return (D_sp2 @ rel_n.to_matrix()) @ REP[P + "Neck"].to_3x3(), (D_sp2 @ rel_c.to_matrix()) @ REP[P + "Head"].to_3x3()
pes_finais = {"E": [], "D": []}
ALVOS = []  # pose de cada quadro (espaço da armadura), antes de virar rotação local
erro_tornozelo = []
for f in range(n):
    q = J[f]
    pelv = media(q[23], q[24]) * K - Vector((0, 0, DESCE[f]))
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
    D_sp2 = alvo["Spine2"].to_3x3() @ REP[P + "Spine2"].to_3x3().inverted()
    R_nk, R_hd = cabeca_presa(rot_alvo("Neck", *REP_DIR["Neck"], orelhas - pesc, q[8] - q[7]),
                              rot_alvo("Head", *REP_DIR["Head"], orelhas - pesc + (q[0] - orelhas) * 0.3, q[8] - q[7]), D_sp2)
    por("Neck", R_nk)
    por("Head", R_hd)
    for L, (o, c, p_, ind, mind) in (("Left", (11, 13, 15, 19, 17)), ("Right", (12, 14, 16, 20, 18))):
        por(L + "Shoulder", D_sp2 @ REP[P + L + "Shoulder"].to_3x3())
        h = dobradica_continua(L + "braco", q[o], q[c], q[p_], (q[c] - q[o]).cross(frente))
        por(L + "Arm", rot_alvo(L + "Arm", *REP_DIR[L + "Arm"], q[c] - q[o], h))
        por(L + "ForeArm", rot_alvo(L + "ForeArm", *REP_DIR[L + "ForeArm"], q[p_] - q[c], h))
        # punho neutro: a mão segue o antebraço (o ponto da mão da TV é só ruído)
        D_fa = alvo[L + "ForeArm"].to_3x3() @ REP[P + L + "ForeArm"].to_3x3().inverted()
        por(L + "Hand", D_fa @ REP[P + L + "Hand"].to_3x3())
    for L, lado, (qd, jo, to, ca, po) in (("Left", "E", (23, 25, 27, 29, 31)), ("Right", "D", (24, 26, 28, 30, 32))):
        # quadril do JOHN já posto → IK com as medidas do JOHN até o tornozelo escalado da captura
        A = (alvo["Hips"] @ REP[P + "Hips"].inverted() @ REP[P + L + "UpLeg"]).translation
        # a bacia do RIG (a mesma que a auditoria lê) dá o neutro do joelho
        Dh_ = alvo["Hips"].to_3x3() @ REP[P + "Hips"].to_3x3().inverted()
        fq_, cq_ = Dh_ @ Vector((0, -1, 0)), Dh_ @ Vector((0, 0, 1))
        joelho, C, dpe, ref_pe = perna_plausivel(f, L, A, q, (qd, jo, to, ca, po), frente, direita_q,
                                                 (fq_, fq_.cross(cq_).normalized()))
        h = dobradica_continua(L + "perna", A, joelho, C, -direita_q)
        por(L + "UpLeg", rot_alvo(L + "UpLeg", *REP_DIR[L + "UpLeg"], joelho - A, h))
        por(L + "Leg", rot_alvo(L + "Leg", *REP_DIR[L + "Leg"], C - joelho, h))
        por(L + "Foot", rot_alvo(L + "Foot", *REP_DIR[L + "Foot"], dpe, ref_pe))
        D_pe = alvo[L + "Foot"].to_3x3() @ REP[P + L + "Foot"].to_3x3().inverted()
        por(L + "ToeBase", D_pe @ REP[P + L + "ToeBase"].to_3x3())
        erro_tornozelo.append((alvo[L + "Foot"].translation - C).length)
        pes_finais[lado].append([list(alvo[L + "Foot"].translation), list((alvo[L + "ToeBase"]).translation)])

    ALVOS.append(dict(alvo))


# sem tranco: nenhum osso gira NO MUNDO mais rápido que o corpo humano consegue entre dois quadros (°/s).
# Perna 1 500, o resto 1 100 (a auditoria aceita 1 600 / 1 200); a perna que bate, perto do toque, até 2 400.
# Feito na pose do mundo, osso a osso, ANTES de virar rotação local: alisar a coxa "local" enquanto a bacia gira
# de verdade movia a perna inteira (joelho virado ao contrário). O quadro que passa vira a média dos vizinhos.
def _limite_giro(nome, f):
    if any(k in nome for k in ("Hand", "Thumb", "Index", "Middle", "Ring", "Pinky")) or nome.startswith("__"):
        return None
    if any(k in nome for k in ("UpLeg", "Leg", "Foot", "Toe")):
        if nome.startswith(LADO_BATE) and abs(f - CONTATO_Q) <= 0.15 * fps:
            return 2300.0
        return 1500.0
    return 1100.0


GIROS_SUAVIZADOS = 0
for nome in ORDEM:
    if _limite_giro(nome, -9999) is None:
        continue
    Q = [ALVOS[f][nome].to_quaternion() for f in range(n)]
    for i in range(1, n):
        if Q[i].dot(Q[i - 1]) < 0:
            Q[i] = -Q[i]
    orig = [q.copy() for q in Q]
    for _ in range(25):
        trocou = False
        for i in range(1, n - 1):
            lim = _limite_giro(nome, i)
            a1 = math.degrees(Q[i - 1].rotation_difference(Q[i]).angle) * fps
            a2 = math.degrees(Q[i].rotation_difference(Q[i + 1]).angle) * fps
            if max(a1, a2) > lim:
                novo = Q[i - 1].slerp(Q[i + 1], 0.5)
                if novo.rotation_difference(Q[i]).angle > 1e-4:
                    Q[i] = novo
                    trocou = True
        if not trocou:
            break
    for f in range(n):
        if Q[f].rotation_difference(orig[f]).angle > 1e-5:
            GIROS_SUAVIZADOS += 1
            t = ALVOS[f][nome].translation.copy()
            ALVOS[f][nome] = Matrix.Translation(t) @ Q[f].to_matrix().to_4x4()
print("GIROS_SUAVIZADOS", GIROS_SUAVIZADOS)

for f in range(n):
    alvo = ALVOS[f]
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
    for nome in DEDOS:  # dedos soltos, meio fechados (mão aberta e dura é boneco)
        pbs[P + nome].matrix_basis = DEDO_SOLTO(nome)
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
