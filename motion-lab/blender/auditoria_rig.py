"""AUDITORIA DO RIG — mede, quadro a quadro, o que o olho chama de "zumbi" ou "distorcido" na animação final.

    blender -b <movimento>.blend --python motion-lab/blender/auditoria_rig.py -- --saida auditoria.json [--contato 53]

Roda no esqueleto do JOHN já animado (o que vai para o jogo), não nos pontos da captura. Cada regra tem um limite
anatômico; a nota sai de 0 a 1 e o JSON lista os quadros que quebram cada regra.

| regra | o que pega | limite |
|---|---|---|
| joelho | dobra para trás / dobra demais | −5° … 150° |
| joelho_para_dentro | joelho que dobra de lado (perna "X", joelho para dentro) | giro do plano da dobra em volta da coxa ≤ 45° do neutro (rotação interna/externa do quadril humano: ~45°) |
| cotovelo | estica para trás / dobra demais | −5° … 150° |
| punho | mão em garra ou quebrada | ≤ 55° da linha do antebraço |
| pescoco | cabeça jogada para trás, para baixo ou torcida | inclinação −30° (para cima) … +55° (para baixo), giro ≤ 75°, tombo ≤ 30° |
| tronco | tronco torcido sobre o quadril | giro ≤ 50°, inclinação ≤ 45° |
| perna_alta | coxa acima da horizontal fora do chute | quadril ≤ 95° de flexão (chute/lançamento/cruzamento: livre no ±0,25 s do contato; na finalização, até 0,6 s depois, ≤ 130°) |
| flutua | nenhum pé no chão por tempo demais | ≥ 1 pé a ≤ 6 cm, exceto voo ≤ 0,15 s |
| afunda | pé dentro do chão | ≥ −3 cm |
| tranco | osso que gira rápido demais de um quadro para o outro | perna ≤ 1 600°/s, resto ≤ 1 200°/s (pé que bate no contato: 2 400°/s) |
| braco_parado | braço congelado enquanto o corpo se mexe | o braço gira ≥ 6° a cada 0,5 s |
"""
import json
import math
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(n, p=None):
    return argv[argv.index(n) + 1] if n in argv else p


arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
P = "mixamorig:" if any(b.name.startswith("mixamorig:") for b in arm.data.bones) else ""
cena = bpy.context.scene
acao = arm.animation_data.action
f0, f1 = (int(x) for x in acao.frame_range)
fps = cena.render.fps / cena.render.fps_base
import os

_meta = os.path.join(os.path.dirname(bpy.data.filepath), "meta.json")
META = json.load(open(_meta, encoding="utf-8")) if os.path.exists(_meta) else {}
CONTATO = int(arg("--contato", META.get("contato_bola", {}).get("quadro", (f0 + f1) // 2)))
PE = META.get("pe_dominante", "D")
GESTO = (META.get("bola") or {}).get("gesto", META.get("subtipo", ""))
CHUTE_LIVRE = GESTO in ("chute", "lancamento", "cruzamento")
FRENTE0, CIMA0 = Vector((0, -1, 0)), Vector((0, 0, 1))  # frente e cima do JOHN no repouso


def osso(n):
    return arm.pose.bones[P + n]


def D(n):
    """Rotação do osso no mundo em relação ao repouso."""
    pb = osso(n)
    return (arm.matrix_world.to_3x3() @ pb.matrix.to_3x3()) @ (arm.matrix_world.to_3x3() @ pb.bone.matrix_local.to_3x3()).inverted()


def pos(n, cauda=False):
    pb = osso(n)
    return arm.matrix_world @ (pb.tail if cauda else pb.head)


def ang(a, b):
    a, b = a.normalized(), b.normalized()
    return math.degrees(math.acos(max(-1.0, min(1.0, a.dot(b)))))


def ang_sinal(v, ref, eixo):
    """Ângulo de ref até v em torno de eixo (graus, com sinal)."""
    v = v - eixo * v.dot(eixo)
    ref = ref - eixo * ref.dot(eixo)
    if v.length < 1e-6 or ref.length < 1e-6:
        return 0.0
    return math.degrees(math.atan2(ref.cross(v).dot(eixo), ref.dot(v)))


OSSOS_TRANCO = ["Hips", "Spine2", "Neck", "Head", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm",
                "RightHand", "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot"]
quadros = []
anterior = None
for f in range(f0, f1 + 1):
    cena.frame_set(f)
    r = {"q": f}
    Dh, Ds2, Dhead = D("Hips"), D("Spine2"), D("Head")
    # referencial do quadril e do peito
    fq, cq = Dh @ FRENTE0, Dh @ CIMA0
    dq = fq.cross(cq).normalized()  # direita do jogador
    fp, cp = Ds2 @ FRENTE0, Ds2 @ CIMA0
    dp = fp.cross(cp).normalized()
    # joelhos e quadris
    for L in ("Left", "Right"):
        A, J, T = pos(L + "UpLeg"), pos(L + "Leg"), pos(L + "Foot")
        coxa, canela = J - A, T - J
        dobra = ang(coxa, canela)
        # dobra certa: a canela gira para trás em torno da direita do jogador → (coxa × canela) aponta para a esquerda
        n_ = coxa.cross(canela)
        para_tras = dobra > 8 and n_.normalized().dot(dq) > 0.5
        r[L + "_joelho"] = round(-dobra if para_tras else dobra, 1)
        if dobra > 20:
            # rotação do quadril de verdade: o plano da dobra girado EM VOLTA DA COXA em relação ao plano neutro
            # (o que contém a coxa e a frente da bacia). Perna aberta de lado ou coxa alta não contam como "joelho para dentro".
            # neutro = o eixo do joelho em pé (−direita da bacia) levado junto com a coxa pela menor rotação
            # (baixo → coxa): contínuo da perna parada à coxa no alto da finalização
            eixo = coxa.normalized()
            n0 = (-cq).rotation_difference(eixo) @ (-dq)
            n0 = n0 - eixo * n0.dot(eixo)
            nn = n_ - eixo * n_.dot(eixo)
            r[L + "_joelho_plano"] = round(ang(nn, n0), 1) if nn.length > 1e-6 else 0.0
        # flexão do quadril: 0 = coxa para baixo, 90 = horizontal à frente (para trás = negativo)
        r[L + "_quadril_flexao"] = round(ang(coxa, -cq) * (1 if coxa.dot(fq) >= 0 else -1), 1)
        # cotovelo e punho
        O, C, M = pos(L + "Arm"), pos(L + "ForeArm"), pos(L + "Hand")
        r[L + "_cotovelo"] = round(ang(C - O, M - C), 1)
        Dfa, Dha = D(L + "ForeArm"), D(L + "Hand")
        r[L + "_punho"] = round(math.degrees((Dfa.inverted() @ Dha).to_quaternion().angle), 1)
    # pescoço: cabeça em relação ao peito
    fh, ch = Dhead @ FRENTE0, Dhead @ CIMA0
    asin = lambda x: math.degrees(math.asin(max(-1.0, min(1.0, x))))
    r["cabeca_inclina"] = round(asin(-fh.dot(cp)), 1)  # + = olhando para baixo, em relação ao peito
    r["cabeca_gira"] = round(math.degrees(math.atan2(fh.dot(dp), fh.dot(fp))), 1)
    r["cabeca_tomba"] = round(asin(ch.dot(dp)), 1)
    r["tronco_gira"] = round(math.degrees(math.atan2(fp.dot(dq), fp.dot(fq))), 1)
    r["tronco_inclina"] = round(ang(cp, cq), 1)
    # pés no chão
    pts = []
    for L in ("Left", "Right"):
        pts += [pos(L + "Foot").z - 0.07, pos(L + "ToeBase").z - 0.02, pos(L + "ToeBase", True).z - 0.02]
    r["pe_mais_baixo"] = round(min(pts), 3)
    r["quadril_xy"] = [round(pos("Hips").x, 3), round(pos("Hips").y, 3)]
    # tranco
    atual = {n: D(n).to_quaternion() for n in OSSOS_TRANCO}
    if anterior:
        r["tranco"] = {n: round(math.degrees(2 * math.acos(min(1.0, abs(atual[n].dot(anterior[n]))))) * fps, 0) for n in OSSOS_TRANCO}
    anterior = atual
    r["braco_dir"] = {L: list(D(L + "Arm") @ Vector((0, 1, 0))) for L in ("Left", "Right")}
    quadros.append(r)

# ── regras ──
falhas = {}


def falha(regra, q, valor):
    falhas.setdefault(regra, []).append([q, valor])


perto_contato = lambda q, s: abs(q - CONTATO) <= s * fps
for r in quadros:
    q = r["q"]
    for L, lado in (("Left", "E"), ("Right", "D")):
        if not -5 <= r[L + "_joelho"] <= 150:
            falha("joelho", q, f"{L} {r[L + '_joelho']}")
        if r.get(L + "_joelho_plano", 0) > 45:
            falha("joelho_para_dentro", q, f"{L} {r[L + '_joelho_plano']}")
        if not -5 <= r[L + "_cotovelo"] <= 150:
            falha("cotovelo", q, f"{L} {r[L + '_cotovelo']}")
        if r[L + "_punho"] > 55:
            falha("punho", q, f"{L} {r[L + '_punho']}")
        # a perna do chute sobe na finalização (o corpo acompanha a bola): até 0,6 s depois do toque vale até 130°
        livre = CHUTE_LIVRE and lado == PE and (perto_contato(q, 0.25) or (0 <= q - CONTATO <= 0.6 * fps
                                                                           and r[L + "_quadril_flexao"] <= 130))
        if r[L + "_quadril_flexao"] > 95 and not livre:
            falha("perna_alta", q, f"{L} {r[L + '_quadril_flexao']}")
    if not (-30 <= r["cabeca_inclina"] <= 55 and abs(r["cabeca_gira"]) <= 75 and abs(r["cabeca_tomba"]) <= 30):
        falha("pescoco", q, f"incl {r['cabeca_inclina']} giro {r['cabeca_gira']} tombo {r['cabeca_tomba']}")
    if abs(r["tronco_gira"]) > 50 or r["tronco_inclina"] > 45:
        falha("tronco", q, f"giro {r['tronco_gira']} incl {r['tronco_inclina']}")
    if r["pe_mais_baixo"] < -0.03:
        falha("afunda", q, r["pe_mais_baixo"])
    for n, v in (r.get("tranco") or {}).items():
        lim = 2400 if (n.startswith("Left" if PE == "E" else "Right") and ("Leg" in n or "Foot" in n) and perto_contato(q, 0.15)) else (1600 if ("Leg" in n or "Foot" in n) else 1200)
        if v > lim:
            falha("tranco", q, f"{n} {v:.0f}°/s")
# flutua: sequências sem pé no chão mais longas que 0,15 s
seq = 0
for r in quadros:
    seq = seq + 1 if r["pe_mais_baixo"] > 0.06 else 0
    if seq > 0.15 * fps:
        falha("flutua", r["q"], r["pe_mais_baixo"])
# braço parado: janela de 0,5 s
jan = int(0.5 * fps)
for L in ("Left", "Right"):
    for i in range(0, len(quadros) - jan, jan // 2):
        a, b = Vector(quadros[i]["braco_dir"][L]), Vector(quadros[i + jan]["braco_dir"][L])
        mx = max(ang(Vector(quadros[i]["braco_dir"][L]), Vector(quadros[k]["braco_dir"][L])) for k in range(i, i + jan + 1))
        if mx < 6:
            falha("braco_parado", quadros[i]["q"], f"{L} {mx:.1f}°")

n = len(quadros)
PESO = {"joelho": 3, "joelho_para_dentro": 2, "cotovelo": 2, "punho": 1, "pescoco": 2, "tronco": 1, "perna_alta": 3,
        "flutua": 3, "afunda": 2, "tranco": 2, "braco_parado": 1}
taxa = {k: round(len({q for q, _ in v}) / n, 3) for k, v in falhas.items()}
nota = max(0.0, 1 - sum(PESO[k] * t for k, t in taxa.items()) / 4)
extremos = {
    "joelho": [min(min(r["Left_joelho"], r["Right_joelho"]) for r in quadros), max(max(r["Left_joelho"], r["Right_joelho"]) for r in quadros)],
    "punho_max": max(max(r["Left_punho"], r["Right_punho"]) for r in quadros),
    "cabeca_inclina": [min(r["cabeca_inclina"] for r in quadros), max(r["cabeca_inclina"] for r in quadros)],
    "cabeca_gira_max": max(abs(r["cabeca_gira"]) for r in quadros),
    "quadril_flexao_max": max(max(r["Left_quadril_flexao"], r["Right_quadril_flexao"]) for r in quadros),
    "pe_mais_baixo": [min(r["pe_mais_baixo"] for r in quadros), max(r["pe_mais_baixo"] for r in quadros)],
    "tranco_max": max((max(r["tranco"].values()) for r in quadros if "tranco" in r), default=0),
}
saida = {"id": META.get("id"), "versao": META.get("versao"), "quadros": n, "contato": CONTATO, "gesto": GESTO,
         "nota": round(nota, 3), "taxa_de_quadros_com_falha": taxa, "extremos": extremos,
         "falhas": {k: v[:12] for k, v in falhas.items()}}
caminho = arg("--saida")
if caminho:
    json.dump(saida, open(caminho, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("AUDITORIA", json.dumps({k: saida[k] for k in ("id", "nota", "taxa_de_quadros_com_falha", "extremos")}, ensure_ascii=False))
