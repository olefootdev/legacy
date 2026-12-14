"""Blender (headless): splats do UIKA (cabeca_canonica.ply) -> cabeça em malha com textura, para o Mesh to MetaHuman.
Uso: blender -b -P splat_malha.py -- ENTRADA.ply SAIDA_SEM_EXTENSAO [voxel_mm=0.9]
Sai: SAIDA.obj/.mtl + SAIDA_cor.png (4096) + SAIDA.fbx + SAIDA_previa_*.png
"""
import sys, math
import bpy, bmesh
import numpy as np

arg = sys.argv[sys.argv.index('--') + 1:]
ENT, SAI = arg[0], arg[1]
VOX = float(arg[2]) / 1000 if len(arg) > 2 else 0.0009

# --- lê os splats
raw = open(ENT, 'rb').read()
fim = raw.index(b'end_header') + len(b'end_header\n')
hdr = raw[:fim].decode()
n = int([l for l in hdr.splitlines() if l.startswith('element vertex')][0].split()[-1])
props = [l.split()[-1] for l in hdr.splitlines() if l.startswith('property')]
a = np.frombuffer(raw[fim:fim + n * 4 * len(props)], dtype='<f4').reshape(n, len(props))
c = {p: a[:, i] for i, p in enumerate(props)}
op = 1 / (1 + np.exp(-c['opacity']))
esc = np.exp(np.stack([c['scale_0'], c['scale_1'], c['scale_2']], 1)).max(1)
ok = (op > 0.35) & (esc < 0.02)
xyz = np.stack([c['x'], c['y'], c['z']], 1)[ok]
rgb = np.clip(0.5 + 0.28209479 * np.stack([c['f_dc_0'], c['f_dc_1'], c['f_dc_2']], 1)[ok], 0, 1)
# em pé no Blender: topo +Z, rosto para -Y (vista de frente = tecla 1); só cabeça + pescoço
xyz = np.stack([xyz[:, 0], -xyz[:, 2], xyz[:, 1]], 1)
corte = xyz[:, 2] > xyz[:, 2].max() - 0.29
xyz, rgb = xyz[corte], rgb[corte]
xyz = xyz - np.array([np.median(xyz[:, 0]), np.median(xyz[:, 1]), xyz[:, 2].min()])
print('splats', n, 'usados', len(xyz), 'caixa', xyz.min(0).round(3), xyz.max(0).round(3))

bpy.ops.wm.read_factory_settings(use_empty=True)
# pontos (com cor)
me = bpy.data.meshes.new('pontos'); me.vertices.add(len(xyz)); me.vertices.foreach_set('co', xyz.ravel())
at = me.color_attributes.new('cor', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[rgb, np.ones(len(rgb))].ravel())
me.update(); pts = bpy.data.objects.new('pontos', me); bpy.context.scene.collection.objects.link(pts)

# superfície: pontos -> volume -> malha (geometry nodes)
sup = bpy.data.objects.new('cabeca', bpy.data.meshes.new('cabeca')); bpy.context.scene.collection.objects.link(sup)
gn = sup.modifiers.new('gn', 'NODES'); ng = bpy.data.node_groups.new('sup', 'GeometryNodeTree'); gn.node_group = ng
ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
N = ng.nodes; L = ng.links
oi = N.new('GeometryNodeObjectInfo'); oi.inputs['Object'].default_value = pts
m2p = N.new('GeometryNodeMeshToPoints'); m2p.inputs['Radius'].default_value = VOX * 2.2
p2v = N.new('GeometryNodePointsToVolume'); p2v.inputs['Density'].default_value = 1.0
p2v.resolution_mode = 'VOXEL_SIZE'; p2v.inputs['Voxel Size'].default_value = VOX; p2v.inputs['Radius'].default_value = VOX * 2.2
v2m = N.new('GeometryNodeVolumeToMesh'); v2m.inputs['Threshold'].default_value = 0.3
out = N.new('NodeGroupOutput')
L.new(oi.outputs['Geometry'], m2p.inputs['Mesh']); L.new(m2p.outputs['Points'], p2v.inputs['Points'])
L.new(p2v.outputs['Volume'], v2m.inputs['Volume']); L.new(v2m.outputs['Mesh'], out.inputs['Geometry'])
bpy.context.view_layer.objects.active = sup; sup.select_set(True)
bpy.ops.object.modifier_apply(modifier='gn')
sm = sup.modifiers.new('liso', 'SMOOTH'); sm.factor = 0.6; sm.iterations = 6; bpy.ops.object.modifier_apply(modifier='liso')
rm = sup.modifiers.new('rm', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = 0.0022; bpy.ops.object.modifier_apply(modifier='rm')
sm = sup.modifiers.new('liso2', 'SMOOTH'); sm.factor = 0.5; sm.iterations = 3; bpy.ops.object.modifier_apply(modifier='liso2')
dc = sup.modifiers.new('dec', 'DECIMATE'); dc.ratio = min(1.0, 40000 / max(1, len(sup.data.polygons))); bpy.ops.object.modifier_apply(modifier='dec')
print('malha tri', len(sup.data.polygons))

# cor por vizinho mais próximo (kdtree do Blender, média dos 6 splats mais perto)
from mathutils import kdtree, Vector
kd = kdtree.KDTree(len(xyz))
for k, v in enumerate(xyz): kd.insert(v, k)
kd.balance()
mv = sup.data
vc = np.zeros((len(mv.vertices), 4), dtype=np.float32); vc[:, 3] = 1
for v in mv.vertices:
    viz = kd.find_n(v.co, 6)
    vc[v.index, :3] = np.mean([rgb[k] for _, k, _ in viz], 0) ** 2.2  # sRGB -> linear (o bake volta para sRGB)
cl = mv.color_attributes.new('cor', 'FLOAT_COLOR', 'POINT'); cl.data.foreach_set('color', vc.ravel())
# UV + baking da cor numa textura 4096
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(80), island_margin=0.006); bpy.ops.object.mode_set(mode='OBJECT')
img = bpy.data.images.new('cor', 4096, 4096); mat = bpy.data.materials.new('pele'); mat.use_nodes = True
nt = mat.node_tree; att = nt.nodes.new('ShaderNodeVertexColor'); att.layer_name = 'cor'
em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(att.outputs['Color'], em.inputs['Color'])
nt.links.new(em.outputs['Emission'], nt.nodes['Material Output'].inputs['Surface'])
tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = img; nt.nodes.active = tx
sup.data.materials.clear(); sup.data.materials.append(mat)
for pg in sup.data.polygons: pg.material_index = 0
for o in bpy.context.scene.objects: o.select_set(o is sup)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
bpy.ops.object.bake(type='EMIT', margin=24)
img.filepath_raw = SAI + '_cor.png'; img.file_format = 'PNG'; img.save()
# material final: textura
for k in list(nt.nodes):
    if k not in (tx, nt.nodes['Material Output']): nt.nodes.remove(k)
bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(tx.outputs['Color'], bs.inputs['Base Color'])
nt.links.new(bs.outputs['BSDF'], nt.nodes['Material Output'].inputs['Surface'])
bpy.data.objects.remove(pts)
bpy.ops.wm.obj_export(filepath=SAI + '.obj', export_selected_objects=False, export_materials=True, path_mode='RELATIVE')
bpy.ops.export_scene.fbx(filepath=SAI + '.fbx', path_mode='COPY', embed_textures=True)
print('ok', SAI)
