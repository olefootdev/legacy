"""
FOTO DO CORPO — confere a anatomia antes de vestir (frente, lado, costas, luz de bancada).

    B=/Applications/Blender.app/Contents/MacOS/Blender
    $B -b --python scripts/atleta3d/gerar_atleta.py -- --tipo medio --nu --sem-morfos --cabelo careca --saida /tmp/nu/medio.gltf
    $B -b --python scripts/atleta3d/foto_corpo.py -- /tmp/nu/medio.gltf /tmp/nu/medio   # sai medio_frente.png, _lado.png, _costas.png
"""
import bpy, sys, math
a = sys.argv[sys.argv.index("--")+1:]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=a[0])
sc = bpy.context.scene
sc.render.engine = "BLENDER_WORKBENCH"; sc.display.shading.light = "MATCAP"; sc.display.shading.color_type = "SINGLE"; sc.display.shading.single_color = (0.75, 0.72, 0.7)
sc.display.shading.show_cavity = True; sc.display.shading.cavity_type = "BOTH"
sc.render.resolution_x = 500; sc.render.resolution_y = 1000; sc.render.film_transparent = False
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = "ORTHO"; cam.data.ortho_scale = 2.05
for nome, pos, rot in (("frente", (0, -5, 0.95), (math.pi/2, 0, 0)), ("lado", (5, 0, 0.95), (math.pi/2, 0, math.pi/2)), ("costas", (0, 5, 0.95), (math.pi/2, 0, math.pi))):
    cam.location = pos; cam.rotation_euler = rot
    sc.render.filepath = a[1] + "_" + nome + ".png"; bpy.ops.render.render(write_still=True)
