"""
FOTO DE PERTO — confere a geometria da roupa (calção, luva, meião, chuteira) sem abrir o jogo.

    $B -b --python scripts/atleta3d/foto_perto.py -- atleta.gltf saida_prefixo [vista ...] [--pose]
    vista = nome:azimute_graus:altura_m:escala_m[:elevacao_graus]   ex.: calcao:0:0.85:0.6  pe:60:0.08:0.45:15
    --ao    mostra a cor por vértice (sombra de contato + definição muscular) em vez da cor da peça.
    --pose  abre as pernas 9° e desce os braços 65° (o parado do jogo), pra ver fenda e axila.
"""
import bpy, sys, math
from mathutils import Matrix, Vector
a = sys.argv[sys.argv.index("--") + 1:]
pose = "--pose" in a
a = [x for x in a if x not in ("--pose", "--ao")]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=a[0])
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
if pose:
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="POSE")
    mw = rig.matrix_world
    def gira(nome, eixo, graus):
        pb = next((b for b in rig.pose.bones if b.name.endswith(nome)), None)
        if not pb:
            return
        bpy.context.view_layer.update()
        c = mw @ pb.head
        g = Matrix.Rotation(math.radians(graus), 4, eixo)
        pb.matrix = mw.inverted() @ (Matrix.Translation(c) @ g @ Matrix.Translation(-c) @ (mw @ pb.matrix))
    gira("LeftUpLeg", "Y", -9); gira("RightUpLeg", "Y", 9)
    gira("LeftArm", "Y", 65); gira("RightArm", "Y", -65)
    bpy.ops.object.mode_set(mode="OBJECT")
sc = bpy.context.scene
sc.render.engine = "BLENDER_WORKBENCH"
sh = sc.display.shading
sh.light = "MATCAP"; sh.color_type = "VERTEX" if "--ao" in sys.argv else "MATERIAL"; sh.show_cavity = True; sh.cavity_type = "BOTH"
CORES = {"pele": (0.78, 0.6, 0.5, 1), "camisa": (0.85, 0.85, 0.9, 1), "calcao": (0.3, 0.35, 0.6, 1), "meiao": (0.9, 0.9, 0.9, 1),
         "chuteira": (0.15, 0.15, 0.15, 1), "luva": (0.9, 0.75, 0.3, 1)}
for m in bpy.data.materials:
    for k, c in CORES.items():
        if m.name.startswith(k):
            m.diffuse_color = c
sc.render.resolution_x = 700; sc.render.resolution_y = 700
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = "ORTHO"
for v in a[2:] or ["corpo:0:0.95:2.05"]:
    p = v.split(":")
    nome, az, cz, esc = p[0], math.radians(float(p[1])), float(p[2]), float(p[3])
    el = math.radians(float(p[4])) if len(p) > 4 else 0.0
    cx = float(p[5]) if len(p) > 5 else 0.0
    cam.data.ortho_scale = esc
    d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
    alvo = Vector((cx, 0, cz))
    cam.location = alvo + d * 5
    cam.rotation_euler = (alvo - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = a[1] + "_" + nome + ".png"
    bpy.ops.render.render(write_still=True)
