"""blender -b -P previa_obj.py -- ARQ.obj SAIDA_PREFIXO : renderiza frente / 45° / perfil (Eevee) para conferir a malha."""
import sys, math, bpy
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=a[0])
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
cen = sum(bb, Vector()) / 8; tam = max((max(v[i] for v in bb) - min(v[i] for v in bb)) for i in range(3))
print('centro', tuple(round(x, 3) for x in cen), 'tam', round(tam, 3), 'dims', tuple(round(x, 3) for x in ob.dimensions))
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'TEXTURE'; sc.display.shading.light = 'FLAT'; sc.render.resolution_x = sc.render.resolution_y = 600
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = tam * 1.1
import math as M
# câmeras fixas do Blender: frente = vista "1" (olha +Y), lado = vista "3" (olha -X), topo = vista "7"
vistas = {'frente': ((0,-1,0),(M.pi/2,0,0)), 'q45': ((.7,-.7,0),(M.pi/2,0,M.pi/4)), 'lado': ((1,0,0),(M.pi/2,0,M.pi/2)), 'topo': ((0,0,1),(0,0,0))}
for nome, (d, rot) in vistas.items():
    cam.location = cen + Vector(d) * tam * 3; cam.rotation_euler = rot
    sc.render.filepath = f'{a[1]}_{nome}.png'; bpy.ops.render.render(write_still=True)
