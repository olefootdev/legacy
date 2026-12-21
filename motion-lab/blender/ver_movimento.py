"""Abre um movimento da biblioteca no Blender (com janela) para olhar e opinar.

    blender <v_nova>.blend --python motion-lab/blender/ver_movimento.py -- [--comparar <v_antiga>.blend] [--contato 53]
           [--rotulo "v002" --rotulo-comparar "v001"] [--lento] [--pe E|D] [--galeria b.blend,c.blend,...]
O pé que bate e o quadro do contato vêm do meta.json ao lado do .blend (a biblioteca grava um por versão).

Lado a lado (a versão comparada fica 1,6 m à esquerda), uma bola que sai do pé no quadro do contato, marcador
CONTATO na linha do tempo e a animação tocando em loop. Com --galeria, os outros movimentos entram em fila à direita
(2,5 m entre eles), cada um com a sua bola e o seu nome, todos deslocados no tempo para tocar na bola no mesmo quadro. Nada é gravado: fechar sem salvar.
Teclas: espaço toca/pausa · ←/→ quadro a quadro · roda do meio gira a câmera · Shift+roda arrasta · roda dá zoom.
"""
import math
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(nome, padrao=None):
    return argv[argv.index(nome) + 1] if nome in argv else padrao


COMPARAR = arg("--comparar")
import json
import os

_meta = os.path.join(os.path.dirname(bpy.data.filepath), "meta.json")
META = json.load(open(_meta, encoding="utf-8")) if os.path.exists(_meta) else {}
CONTATO = int(arg("--contato", META.get("contato_bola", {}).get("quadro", 53)))
PE = arg("--pe", META.get("pe_dominante", "D"))
OSSO_PE = "LeftToeBase" if PE == "E" else "RightToeBase"
ROTULO = arg("--rotulo", "NOVO")
ROTULO_CMP = arg("--rotulo-comparar", "ANTES")
LENTO = "--lento" in argv
GALERIA = [p for p in (arg("--galeria") or "").split(",") if p]
DX = 1.6
DXG = 2.5

cena = bpy.context.scene
arm = bpy.data.objects["Armature"]
for o in bpy.data.objects:
    if o.name.startswith("Icosphere"):
        o.hide_set(True)
        o.hide_render = True


def osso_mundo(a, nome):
    pb = a.pose.bones.get(nome) or a.pose.bones.get("mixamorig:" + nome)
    return a.matrix_world @ pb.head


def rotulo(texto, x, cor):
    bpy.ops.object.text_add(location=(x, 0, 2.15))
    t = bpy.context.object
    t.data.body = texto
    t.data.size = 0.22
    t.data.align_x = "CENTER"
    t.rotation_euler = (1.5708, 0, 0)
    m = bpy.data.materials.new("rot_" + texto)
    m.diffuse_color = cor
    t.data.materials.append(m)
    return t


# versão comparada, à esquerda
if COMPARAR:
    with bpy.data.libraries.load(COMPARAR, link=False) as (src, dst):
        dst.objects = list(src.objects)
    novos = [o for o in dst.objects if o is not None]
    for o in novos:
        if o.name.startswith("Icosphere"):
            continue
        cena.collection.objects.link(o)
    arm_c = next(o for o in novos if o.type == "ARMATURE")
    arm_c.location.x -= DX
    rotulo(ROTULO_CMP, -DX, (0.75, 0.75, 0.75, 1))
rotulo(ROTULO if not GALERIA else META.get("id", ROTULO).replace("ole_", ""), 0, (1.0, 0.85, 0.2, 1))


def _desloca_no_tempo(a, d):
    """Empurra a animação do boneco d quadros (cópia carregada só para ver; nada é gravado)."""
    for fc in a.animation_data.action.fcurves:
        for k in fc.keyframe_points:
            k.co.x += d
            k.handle_left.x += d
            k.handle_right.x += d


# galeria: cada movimento em fila à direita, com o toque alinhado ao do primeiro
galeria = []
for n, caminho in enumerate(GALERIA, 1):
    with bpy.data.libraries.load(caminho, link=False) as (src, dst):
        dst.objects = list(src.objects)
    novos = [o for o in dst.objects if o is not None]
    for o in novos:
        if not o.name.startswith("Icosphere"):
            cena.collection.objects.link(o)
    arm_g = next(o for o in novos if o.type == "ARMATURE")
    arm_g.location.x += n * DXG
    mg_ = json.load(open(os.path.join(os.path.dirname(caminho), "meta.json"), encoding="utf-8"))
    c_g = int(mg_.get("contato_bola", {}).get("quadro", CONTATO))
    _desloca_no_tempo(arm_g, CONTATO - c_g)
    ini_g, fim_g = arm_g.animation_data.action.frame_range
    cena.frame_start, cena.frame_end = min(cena.frame_start, int(ini_g)), max(cena.frame_end, int(fim_g))
    rotulo(mg_.get("id", os.path.basename(caminho)).replace("ole_", ""), n * DXG, (0.85, 0.85, 0.85, 1))
    galeria.append((arm_g, mg_, n * DXG))

# na galeria cada boneco fica no seu lugar da fila: quadril em (x do lugar, 0) no quadro do toque
if GALERIA:
    for a_, x_ in [(arm, 0.0)] + [(g[0], g[2]) for g in galeria]:
        cena.frame_set(CONTATO)
        q = osso_mundo(a_, "Hips")
        a_.location.x += x_ - q.x
        a_.location.y -= q.y

# chão
bpy.ops.mesh.primitive_plane_add(size=30 + 6 * len(GALERIA), location=(len(GALERIA) * DXG / 2, 0, 0))
chao = bpy.context.object
mg = bpy.data.materials.new("gramado")
mg.diffuse_color = (0.16, 0.3, 0.14, 1)
chao.data.materials.append(mg)

# bola: parada até o contato, depois sai para onde a parte do pé que bateu manda:
#   peito do pé → na linha do pé (para onde a ponta aponta); chapa → para o lado de dentro do pé, perpendicular a ele.
# Cada boneco tem a sua bola, lida do seu próprio meta.json.
def _meta_de(caminho_blend):
    m = os.path.join(os.path.dirname(caminho_blend), "meta.json")
    return json.load(open(m, encoding="utf-8")) if os.path.exists(m) else {}


def bola_do(a, meta, dx, contato=None):
    pe = meta.get("pe_dominante", PE)
    lado = "Left" if pe == "E" else "Right"
    contato = contato if contato is not None else int(meta.get("contato_bola", {}).get("quadro", CONTATO))
    mb_ = meta.get("bola") or {}
    parte = mb_.get("parte_do_pe") or (meta.get("contato_pe") or {}).get("parte") or ("chapa" if "chapa" in meta.get("subtipo", "") else "peito")
    elev = math.radians(mb_.get("elevacao_graus", 0.0))
    vel = mb_.get("velocidade_m_s", 6.0) * (0.35 if LENTO else 1.0) * 0.5  # meia força: a bola fica no quadro
    cena.frame_set(contato)
    tornozelo, ponta = osso_mundo(a, lado + "Foot"), osso_mundo(a, lado + "ToeBase")
    rumo = Vector((ponta.x - tornozelo.x, ponta.y - tornozelo.y, 0))
    rumo = rumo.normalized() if rumo.length > 1e-4 else Vector((0, -1, 0))
    if parte == "peito":
        direcao = rumo
    else:  # lado de dentro: à direita do pé esquerdo, à esquerda do direito (visto de cima, Z para cima)
        direcao = Vector((rumo.y, -rumo.x, 0)) if pe == "E" else Vector((-rumo.y, rumo.x, 0))
    r = 0.11
    meio = (tornozelo + ponta) / 2
    inicio = Vector((meio.x, meio.y, r)) + direcao * (r + 0.04)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=inicio)
    bola = bpy.context.object
    mb = bpy.data.materials.new("bola")
    mb.diffuse_color = (0.95, 0.95, 0.95, 1)
    bola.data.materials.append(mb)
    for f in range(cena.frame_start, cena.frame_end + 1):
        tt = max(0, f - contato) / 60.0
        bola.location = inicio + direcao * (vel * math.cos(elev) * tt) + Vector((0, 0, max(0.0, vel * math.sin(elev) * tt - 4.9 * tt * tt)))
        bola.keyframe_insert("location", frame=f)
    for fc in bola.animation_data.action.fcurves:
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"
    print(f"bola {dx:+.1f}: parte {parte}, pé {pe}, contato {contato}, direção {tuple(round(x, 2) for x in direcao)}")


bola_do(arm, META, 0.0)
if COMPARAR:
    bola_do(arm_c, _meta_de(COMPARAR), -DX)
for arm_g, mg_, xg in galeria:
    bola_do(arm_g, mg_, xg, contato=CONTATO)

cena.timeline_markers.new("CONTATO", frame=CONTATO)
cena.frame_set(cena.frame_start)
cena.sync_mode = "FRAME_DROP"  # tempo real mesmo com a placa fraca (pula quadro em vez de ficar em câmera lenta)
if LENTO:
    cena.render.fps = 30  # meia velocidade
cena.render.fps_base = 1.0
for o in bpy.data.objects:
    o.select_set(False)
bpy.context.view_layer.objects.active = None

# arruma a janela: sólido com cor do material, vista de 3/4, toca em loop
def arrumar():
    for janela in bpy.context.window_manager.windows:
        for area in janela.screen.areas:
            if area.type != "VIEW_3D":
                continue
            esp = area.spaces.active
            esp.shading.type = "SOLID"
            esp.shading.color_type = "MATERIAL"
            esp.overlay.show_floor = False
            if hasattr(esp.overlay, "show_bones"):
                esp.overlay.show_bones = False
            r3 = esp.region_3d
            r3.view_location = Vector((len(GALERIA) * DXG / 2 if GALERIA else (-DX / 2 if COMPARAR else 0), 0, 0.9))
            r3.view_distance = (6 + 2.2 * len(GALERIA)) if GALERIA else (4.6 if COMPARAR else 3.4)
            from mathutils import Euler

            r3.view_rotation = Euler((1.30, 0, -0.55)).to_quaternion()
            r3.view_perspective = "PERSP"
            with bpy.context.temp_override(window=janela, area=area):
                if not bpy.context.screen.is_animation_playing:
                    bpy.ops.screen.animation_play()
            return None
    return 0.5


bpy.app.timers.register(arrumar, first_interval=1.0)
