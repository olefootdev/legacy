"""Kit da cabeça Premium (docs/ATLETA-PREMIUM.md): o corpo livre em repouso, com esqueleto e cabeça-base, pro escultor
trabalhar em cima. Sai em .glb e .blend. Uso:
  Blender -b --python scripts/atleta3d/kit_premium.py -- public/partida3d/livre/linha.glb SAIDA_SEM_EXTENSAO"""
import bpy, sys
a = sys.argv[sys.argv.index("--") + 1:]
entrada, saida = a[0], a[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=entrada)
for o in list(bpy.data.objects):
    if o.type == "MESH":
        mat = o.material_slots[0].material.name if o.material_slots and o.material_slots[0].material else ""
        if mat.startswith("cabelo_"):
            bpy.data.objects.remove(o)          # cabelos genéricos não entram no kit
        elif mat.startswith("livre_cabeca"):
            o.name = "CABECA_BASE (substituir; manter o anel do pescoço)"
            o.data.shape_keys and [setattr(k, "value", 0) for k in o.data.shape_keys.key_blocks]
for o in bpy.data.objects:
    if o.type == "ARMATURE":
        o.data.pose_position = "REST"
bpy.ops.export_scene.gltf(filepath=saida + ".glb", export_format="GLB", export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath=saida + ".blend")
print("KIT ok", saida)
