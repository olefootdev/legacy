# Onda 2 (06/12): refaz FBX do pack que o FBXLoader do three nao abre (diagonais, tesoura, caido).
# Uso: blender -b --factory-startup --python scripts/atleta3d/refazer_fbx.py -- "<pasta do pack>" "<saida: public/partida3d/mixamo/novos/pack2>" "jog forward diagonal" ...
# A saida fica fora do git (licenca Mixamo: o FBX cru nao se distribui).
import bpy, sys, os
args = sys.argv[sys.argv.index('--')+1:]
src_dir, out_dir, names = args[0], args[1], args[2:]
for n in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.join(src_dir, n + '.fbx'), automatic_bone_orientation=False)
    acts=[a for a in bpy.data.actions]
    if acts:
        r=acts[0].frame_range; bpy.context.scene.frame_start=int(r[0]); bpy.context.scene.frame_end=int(r[1])
    out = os.path.join(out_dir, n.replace(' ', '_').replace('(', '').replace(')', '') + '.fbx')
    bpy.ops.export_scene.fbx(filepath=out, add_leaf_bones=False, bake_anim=True, bake_anim_use_all_actions=False, bake_anim_use_nla_strips=False, bake_anim_simplify_factor=0.0, apply_scale_options='FBX_SCALE_ALL')
    print('OK', out)
