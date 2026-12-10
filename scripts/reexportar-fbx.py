# LEGACY 5 · F5 — FBX do Mixamo que o FBXLoader do three nao abre ("Unknown property type"): o Blender importa e exporta
# de novo, so o trecho da animacao. blender -b --factory-startup -P scripts/reexportar-fbx.py -- entrada.fbx saida.fbx
# (saida em public/partida3d/mixamo/novos/pack3/, fora do git; a lista em src/partida3d/clipesMixamo.ts)
import bpy, sys
args = sys.argv[sys.argv.index('--')+1:]
src, dst = args
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src, automatic_bone_orientation=False)
a=[o.animation_data.action for o in bpy.data.objects if o.animation_data and o.animation_data.action]
fr=a[0].frame_range; bpy.context.scene.frame_start=int(fr[0]); bpy.context.scene.frame_end=int(fr[1]); print('RANGE',fr)
bpy.ops.export_scene.fbx(filepath=dst, use_selection=False, bake_anim=True, bake_anim_use_all_actions=False, bake_anim_use_nla_strips=False, add_leaf_bones=False, armature_nodetype='NULL', bake_anim_simplify_factor=0.0)
print('OK', dst)
