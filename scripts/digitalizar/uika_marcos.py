"""Pontos do rosto em 3D DE VERDADE, tirados da cabeça do UIKA (docs/ROSTO-JOGADOR-REAL.md), pro e5 deformar o JOHN.

O e5 deforma a cabeça do JOHN pelos 468 pontos do MediaPipe em 3D (`a3d`). Antes eles vinham da fusão de fotos
(fusao.mjs: a profundidade era estimada). Aqui a profundidade é medida na malha do UIKA:
  1) `frente`: renderiza a cabeça do UIKA (saída do splat_malha.py: topo +Z, rosto para -Y) de frente, ortográfica,
     só com a cor assada (sem luz) — o MediaPipe mede os pontos 2D nessa imagem (página med_uika.html);
  2) `pontos`: cada ponto 2D vira um raio da câmera até a malha → ponto 3D. Sai no referencial do a3d:
     x pra direita, y pra cima, z pra quem olha, em mm.

  blender -b -P scripts/digitalizar/uika_marcos.py -- frente CABECA.obj SAIDA.png
  blender -b -P scripts/digitalizar/uika_marcos.py -- pontos CABECA.obj SAIDA.png.json MEDIDAS.json CHAVE SAIDA_a3d.json
"""
import json
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

a = sys.argv[sys.argv.index('--') + 1:]
modo, obj = a[0], a[1]
LADO = 1024

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
bpy.ops.wm.obj_import(filepath=obj)
malha = next(o for o in bpy.data.objects if o.type == 'MESH')
dg = bpy.context.evaluated_depsgraph_get()
vs = [malha.matrix_world @ v.co for v in malha.data.vertices]
xs, zs = [v.x for v in vs], [v.z for v in vs]
# enquadra o rosto: largura da cabeça na altura dos olhos ≈ metade de cima da malha
topo, base = max(zs), min(zs)
cz = topo - 0.42 * (topo - base)
cx = (max(xs) + min(xs)) / 2
esc = 1.15 * (max(xs) - min(xs))   # largura do quadro (m)

if modo == 'frente':
    cena = bpy.context.scene
    cena.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
    cena.render.resolution_x = cena.render.resolution_y = LADO
    cena.view_settings.view_transform = 'Standard'
    cena.world = bpy.data.worlds.new('w'); cena.world.color = (0.5, 0.5, 0.5)
    # cor assada sem luz (emissão), pro MediaPipe ver a foto e não sombra de render
    for m in malha.data.materials:
        nt = m.node_tree; tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE'), None)
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        em = nt.nodes.new('ShaderNodeEmission')
        if tex: nt.links.new(tex.outputs['Color'], em.inputs['Color'])
        nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = esc
    co = bpy.data.objects.new('c', cam); cena.collection.objects.link(co); cena.camera = co
    co.location = (cx, min(v.y for v in vs) - 1.0, cz); co.rotation_euler = (1.5707963, 0, 0)
    cena.render.filepath = a[2]
    bpy.ops.render.render(write_still=True)
    json.dump({'cx': cx, 'cz': cz, 'esc': esc, 'lado': LADO, 'y0': min(v.y for v in vs) - 1.0}, open(a[2] + '.json', 'w'))
    print('frente ok', a[2])
else:
    q = json.load(open(a[2])); med = json.load(open(a[3]))[a[4]]
    bvh = BVHTree.FromPolygons(vs, [list(f.vertices) for f in malha.data.polygons])   # no espaço do mundo (o OBJ vem girado no objeto)
    P, falhou = [], 0
    for (px, py, _pz) in med['p'][:468]:
        x = q['cx'] + (px / q['lado'] - 0.5) * q['esc']
        z = q['cz'] - (py / q['lado'] - 0.5) * q['esc']
        hit = bvh.ray_cast(Vector((x, q['y0'], z)), Vector((0, 1, 0)))
        if hit[0] is None:
            falhou += 1; P.append(None); continue
        h = hit[0]
        P.append([h.x * 1000, h.z * 1000, -h.y * 1000])
    # ponto sem acerto (borda): vizinho mais perto em 2D
    for i, p in enumerate(P):
        if p is None:
            j = min((k for k in range(len(P)) if P[k] is not None), key=lambda k: (med['p'][k][0] - med['p'][i][0]) ** 2 + (med['p'][k][1] - med['p'][i][1]) ** 2)
            P[i] = P[j]
    json.dump([[round(c, 3) for c in p] for p in P], open(a[5], 'w'))
    print('pontos', len(P), 'sem acerto', falhou)
