"""Folha de conferência de um movimento: de cima e de lado, em volta do contato, com a bola do meta.json.

    blender -b <mov>.blend --python motion-lab/blender/ver_movimento.py --python motion-lab/blender/folha_gesto.py -- --saida <prefixo>

Roda depois do ver_movimento.py (que põe o chão e a bola). Grava <prefixo>_<vista>_<quadro>.png para os quadros
−12, −3, 0, +6, +18 em relação ao contato. É o que a gente olha antes de mostrar: o pé que bate, a parte do pé, a
cabeça olhando a bola e a bola saindo para onde o pé manda.
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
saida = argv[argv.index("--saida") + 1]
meta_p = os.path.join(os.path.dirname(bpy.data.filepath), "meta.json")
meta = json.load(open(meta_p, encoding="utf-8")) if os.path.exists(meta_p) else {}
contato = int(meta.get("contato_bola", {}).get("quadro", 53))

sc = bpy.context.scene
sc.render.engine = "BLENDER_WORKBENCH"
sc.render.resolution_x, sc.render.resolution_y = 520, 420
sc.display.shading.light = "STUDIO"
sc.display.shading.color_type = "MATERIAL"
for o in sc.objects:
    if o.type == "FONT":
        o.hide_render = True
cam = bpy.data.objects.new("cam_folha", bpy.data.cameras.new("cam_folha"))
sc.collection.objects.link(cam)
sc.camera = cam
arm = bpy.data.objects["Armature"]
quadril = next(b for b in arm.pose.bones if b.name.endswith("Hips"))

sc.frame_set(contato)
centro = arm.matrix_world @ quadril.head
centro = Vector((centro.x, centro.y, 0.0))
# vista de lado perpendicular à saída da bola (a bola cruza o quadro em vez de vir para a câmera)
bolas = [o for o in sc.objects if o.name.startswith("Sphere")]
lado = Vector((0, -1, 0))
if bolas:
    b0 = bolas[0].location.copy()
    sc.frame_set(sc.frame_end)
    rumo = bolas[0].location - b0
    rumo.z = 0
    if rumo.length > 1e-3:
        rumo.normalize()
        lado = Vector((rumo.y, -rumo.x, 0))
    sc.frame_set(contato)
for vista in ("cima", "lado"):
    for d in (-12, -3, 0, 6, 18):
        f = max(sc.frame_start, min(sc.frame_end, contato + d))
        sc.frame_set(f)
        if vista == "cima":
            cam.location = centro + Vector((0, 0, 6.5))
            cam.rotation_euler = (0, 0, 0)
        else:
            pos = centro + lado * 5.0 + Vector((0, 0, 1.1))
            cam.location = pos
            cam.rotation_euler = (centro + Vector((0, 0, 0.7)) - pos).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{saida}_{vista}_{d:+03d}.png"
        bpy.ops.render.render(write_still=True)
print("folha ok", saida)
