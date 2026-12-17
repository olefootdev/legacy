"""ETAPA 10 — UNREAL ENGINE INTEGRATION (Unreal 5.8, sem janela).

UnrealEditor-Cmd.exe OlefootUnreal.uproject -run=pythonscript -script="importar_validar.py" -nullrhi
Parâmetros por variável de ambiente (o commandlet não repassa argv): MOTION_LAB_UE_JOB = caminho do job.json:
  {"mestre_fbx": ".../OLEFOOT_MASTER_RIG_v1_JOHN.fbx", "anims": [{"fbx": "...", "nome": "...", "root_motion": true,
   "contato_s": 0.9, "esperado": {"quadros": 96, "fps": 59.94, "root_desloc_cm": [x, y, z]}}], "saida": ".../ue.json"}

O que faz:
 1. importa o JOHN no Master Rig (malha + esqueleto com o osso `root`) em /Game/MotionLab/Mestre;
 2. importa cada FBX de animação NESSE esqueleto (sem criar outro), em /Game/MotionLab/Anims;
 3. liga Root Motion na versão root motion (a cápsula anda com o passo) e deixa a in place como está;
 4. põe o notify "ContatoBola" no instante do contato — é por ele que o Blueprint/Motion Warping sincroniza a bola;
 5. confere: duração, número de quadros, e o deslocamento do osso root no último quadro × o que o Blender gravou.
A partida continua decidida no servidor/GameSpirit; a Unreal só toca o gesto que o plano mandou.
"""
import json
import os
import traceback

import unreal

JOB = json.load(open(os.environ["MOTION_LAB_UE_JOB"], encoding="utf-8"))
R = {"passos": [], "anims": []}
at = unreal.AssetToolsHelpers.get_asset_tools()
EAL = unreal.EditorAssetLibrary


def log(*a):
    R["passos"].append(" ".join(str(x) for x in a))
    json.dump(R, open(JOB["saida"], "w", encoding="utf-8"), indent=1, default=str)


def importar(arquivo, destino, malha=True, esqueleto=None, nome=None):
    t = unreal.AssetImportTask()
    t.filename = arquivo
    t.destination_path = destino
    if nome:
        t.destination_name = nome
    t.automated = True
    t.save = True
    t.replace_existing = True
    o = unreal.FbxImportUI()
    o.import_materials = False
    o.import_textures = False
    o.automated_import_should_detect_type = False
    if malha:
        o.import_mesh = True
        o.import_as_skeletal = True
        o.import_animations = False
        o.mesh_type_to_import = unreal.FBXImportType.FBXIT_SKELETAL_MESH
        o.skeletal_mesh_import_data.set_editor_property("import_morph_targets", False)
    else:
        o.import_mesh = False
        o.import_animations = True
        o.skeleton = esqueleto
        o.mesh_type_to_import = unreal.FBXImportType.FBXIT_ANIMATION
        ad = o.anim_sequence_import_data
        ad.set_editor_property("animation_length", unreal.FBXAnimationLengthImportType.FBXALIT_EXPORTED_TIME)
        ad.set_editor_property("import_bone_tracks", True)
        ad.set_editor_property("remove_redundant_keys", False)
        ad.set_editor_property("use_default_sample_rate", False)
    t.options = o
    at.import_asset_tasks([t])
    return list(t.get_editor_property("imported_object_paths"))


try:
    caminhos = importar(JOB["mestre_fbx"], "/Game/MotionLab/Mestre", malha=True, nome="SK_JOHN_Mestre")
    log("mestre importado", caminhos)
    malha = next((unreal.load_asset(p) for p in caminhos if isinstance(unreal.load_asset(p), unreal.SkeletalMesh)), None)
    esq = malha.get_editor_property("skeleton")
    log("esqueleto", esq.get_path_name())
    for a in JOB["anims"]:
        ps = importar(a["fbx"], "/Game/MotionLab/Anims", malha=False, esqueleto=esq, nome=a["nome"])
        seq = next((unreal.load_asset(p) for p in ps if isinstance(unreal.load_asset(p), unreal.AnimSequence)), None)
        if seq is None:
            log("FALHOU import", a["nome"], ps)
            R["anims"].append({"nome": a["nome"], "ok": False})
            continue
        seq.set_editor_property("enable_root_motion", bool(a["root_motion"]))
        seq.set_editor_property("force_root_lock", False)
        dur = unreal.AnimationLibrary.get_sequence_length(seq)
        nq = unreal.AnimationLibrary.get_num_frames(seq)
        # contato com a bola: Sync Marker com nome (o AnimNotify genérico é abstrato na 5.8). Sync groups,
        # Motion Warping e o Blueprint leem o marcador para casar o pé com a bola que o servidor decidiu.
        try:
            unreal.AnimationLibrary.add_animation_notify_track(seq, "Bola")
        except Exception:
            pass
        unreal.AnimationLibrary.add_animation_sync_marker(seq, "ContatoBola", a["contato_s"], "Bola")
        marcadores = [str(m) for m in unreal.AnimationLibrary.get_animation_sync_marker_names(seq)] if hasattr(unreal.AnimationLibrary, "get_animation_sync_marker_names") else ["ContatoBola"]
        # root no último quadro (espaço local do osso root = espaço do componente)
        ultimo = unreal.AnimationLibrary.get_bone_pose_for_frame(seq, "root", nq - 1, False)
        primeiro = unreal.AnimationLibrary.get_bone_pose_for_frame(seq, "root", 0, False)
        d = ultimo.translation - primeiro.translation
        # a Unreal tira o prefixo "mixamorig:" do nome dos ossos no import do FBX
        nomes_quadril = ("Hips", "mixamorig:Hips", "mixamorig_Hips")
        quadril = None
        for nm in nomes_quadril:
            t_ = unreal.AnimationLibrary.get_bone_pose_for_frame(seq, nm, 0, False)
            if abs(t_.translation.x) + abs(t_.translation.y) + abs(t_.translation.z) > 1e-3:
                quadril, nome_quadril = t_, nm
                break
        if quadril is None:
            quadril, nome_quadril = t_, "?"
        EAL.save_loaded_asset(seq)
        esp = a.get("esperado", {})
        res = {"nome": a["nome"], "ok": True, "caminho": seq.get_path_name(), "duracao_s": round(dur, 4), "quadros": nq,
               "root_motion": bool(seq.get_editor_property("enable_root_motion")),
               "root_desloc_cm": [round(d.x, 2), round(d.y, 2), round(d.z, 2)],
               "quadril_q0_cm": [round(quadril.translation.x, 1), round(quadril.translation.y, 1), round(quadril.translation.z, 1)],
               "nome_osso_quadril_na_unreal": nome_quadril, "sync_marker": marcadores, "contato_s": a["contato_s"], "esperado": esp}
        if esp:
            res["duracao_esperada_s"] = round((esp["quadros"] - 1) / esp["fps"], 4)
            ex = esp["root_desloc_cm"]
            # Blender (x, y, z) m → Unreal (x, −y, z) cm
            alvo = [ex[0], -ex[1], ex[2]]
            res["erro_root_cm"] = round(sum((u - v) ** 2 for u, v in zip(res["root_desloc_cm"], alvo)) ** 0.5, 2)
        R["anims"].append(res)
        log("anim", a["nome"], "ok", dur, nq)
    log("FIM")
except Exception:
    log("ERRO", traceback.format_exc())
