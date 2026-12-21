"""Etapas 6→9 de uma captura aceita: limpeza → 60 fps → retarget no Master Rig (Blender) → biblioteca → variações.

Uso: python -m olefoot_motion.producao <pasta da captura> [--id ole_passe_chapa_e_001] [--variacoes] [--forcar]
`--forcar` deixa passar captura rejeitada pelo portão (fica marcada; serve para depurar, nunca para produção).
"""
from __future__ import annotations

import argparse
import pickle
import subprocess
import time
from pathlib import Path

import numpy as np

from . import biblioteca
from .comum import BIBLIOTECA, BLENDER, DADOS, REPO, UNREAL_CMD, UNREAL_PROJETO, gravar_json, ler_json
from .v7_limpeza import centro_de_gravidade, limpar, medir
from .variacoes import variar
from .bracos import postura_atletica
from .bola import GESTOS, direcao_da_bola, gesto_de, modelo as modelo_bola
from .cabeca import olho_na_bola
from .pe_contato import pe_no_contato

FPS = 60.0  # padrão da biblioteca (a Unreal recusa 59,94 fora da grade de quadros)
JOHN = REPO / "public/partida3d/comprado/jogador01.glb"
SCRIPT_BLENDER = REPO / "motion-lab/blender/retarget_mestre.py"
VERSOES = {"mediapipe_pose_landmarker": "heavy float16", "rtmpose": "m halpe26 (só voto)", "detector": "YOLOX-M COCO",
           "blender": "4.5 LTS", "master_rig": "OLEFOOT_MASTER_RIG_v1"}


def para_60(M: np.ndarray, fps: float, contato: int, apoios: dict) -> tuple[np.ndarray, int, dict, np.ndarray]:
    dur = (len(M) - 1) / fps
    n = int(round(dur * FPS)) + 1
    t = np.arange(n) / FPS * fps
    i0 = np.clip(np.floor(t).astype(int), 0, len(M) - 1)
    i1 = np.minimum(i0 + 1, len(M) - 1)
    w = (t - i0)[:, None, None]
    M2 = (1 - w) * M[i0] + w * M[i1]
    ap = {k: [bool(np.asarray(v)[min(int(round(x)), len(v) - 1)]) for x in t] for k, v in apoios.items()}
    return M2, int(round(contato / fps * FPS)), ap, t


def rodar_blender(limpo: Path, saida: Path, render: bool) -> dict:
    cmd = [str(BLENDER), "-b", "--python-exit-code", "1", "-P", str(SCRIPT_BLENDER), "--", "--entrada", str(limpo),
           "--john", str(JOHN), "--saida", str(saida)] + (["--render"] if render else [])
    t = time.time()
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0 or "RETARGET OK" not in r.stdout:
        raise RuntimeError("Blender falhou:\n" + r.stdout[-3000:] + r.stderr[-2000:])
    info = ler_json(saida / "retarget.json")
    info["custo_s"] = round(time.time() - t, 1)
    return info


def rodar_unreal(mid: str, saida: Path, meta: dict) -> dict:
    """Importa o clipe no JOHN da Unreal (Master Rig), liga Root Motion, marca o contato e confere."""
    import os

    mestre = DADOS / "mestre" / "OLEFOOT_MASTER_RIG_v1_JOHN.fbx"
    if not mestre.exists():
        subprocess.run([str(BLENDER), "-b", "-P", str(SCRIPT_BLENDER), "--", "--entrada", "x", "--john", str(JOHN),
                        "--saida", str(mestre.parent), "--so-mestre"], capture_output=True)
    desloc = [round(v * 100, 2) for v in meta["deslocamento_m"]]
    job = {"mestre_fbx": str(mestre), "saida": str(saida / "unreal.json"), "anims": [
        {"fbx": str(saida / f"{mid}_rootmotion.fbx"), "nome": f"A_{mid}_rootmotion", "root_motion": True,
         "contato_s": meta["contato_bola"]["tempo_s"], "esperado": {"quadros": meta["quadros"], "fps": FPS, "root_desloc_cm": desloc}},
        {"fbx": str(saida / f"{mid}_inplace.fbx"), "nome": f"A_{mid}_inplace", "root_motion": False,
         "contato_s": meta["contato_bola"]["tempo_s"], "esperado": {"quadros": meta["quadros"], "fps": FPS, "root_desloc_cm": [0, 0, 0]}}]}
    gravar_json(saida / "unreal_job.json", job)
    t = time.time()
    env = {**os.environ, "MOTION_LAB_UE_JOB": str(saida / "unreal_job.json")}
    with open(saida / "unreal.log", "w", encoding="utf-8", errors="replace") as log:
        subprocess.run([str(UNREAL_CMD), str(UNREAL_PROJETO), "-run=pythonscript",
                        f"-script={REPO / 'motion-lab/unreal/importar_validar.py'}", "-nullrhi", "-unattended", "-nosplash"],
                       stdout=log, stderr=subprocess.STDOUT, env=env)
    r = ler_json(saida / "unreal.json") if (saida / "unreal.json").exists() else {"passos": ["sem resposta da Unreal"], "anims": []}
    r["custo_s"] = round(time.time() - t, 1)
    gravar_json(saida / "unreal.json", r)
    return r


def estado(v: float) -> str:
    return "parado" if v < 0.4 else "andando" if v < 2.2 else "trotando" if v < 4.5 else "correndo"


def metadados(mid: str, cap: dict, lim: dict, lance: dict, ret: dict, n: int, contato: int, apoios: dict, custo: dict) -> dict:
    traj = lim["trajetoria_60"]
    v_raiz = np.linalg.norm(np.diff(traj[:, [0, 2]], axis=0), axis=1) * FPS
    v_raiz = np.r_[v_raiz[:1], v_raiz]
    janela = slice(max(0, contato - int(0.5 * FPS)), contato)
    aprox = float(v_raiz[janela].mean()) if contato > 0 else 0.0
    ini_v, fim_v = float(v_raiz[: int(0.15 * FPS)].mean()), float(v_raiz[-int(0.15 * FPS):].mean())
    conf = cap["confianca"]
    mr = lim["medidas"]
    q_limp = max(0.0, 1 - ret["patinacao_no_rig_cm"][lance["pe_apoio"]] / 3) * 0.5 + max(0.0, 1 - ret["erro_tornozelo_ik_cm_max"] / 5) * 0.5
    nota = round(0.45 * conf["nota"] + 0.25 * lance["nota_classificacao"] / 1.0 + 0.30 * q_limp, 3)
    # dificuldade 1–5: chegar rápido, pé de apoio sozinho, balanço longo e pé aberto quase 90° somam
    dif = 1 + min(1.5, aprox / 3) + (0.8 if lance["apoio_plantado_no_contato"] else 0) + min(1.0, lance["pico_vel_pe_m_s"] / 15) \
        + (0.7 if lance["angulo_pe_balanco_graus"] > 70 else 0)
    jogo, tempo = cap["jogo"], cap["tempo"]
    return {
        "id": mid, "categoria": {"chute": "chute", "conducao": "conducao"}.get(gesto_de(lance["tipo"]), "passe"),
        "subtipo": "chapa" if lance["tipo"].endswith("chapa") else lance["tipo"],
        "esqueleto": "OLEFOOT_MASTER_RIG_v1", "fps": FPS, "quadros": n, "duracao_s": round((n - 1) / FPS, 3),
        "velocidade": {"aproximacao_m_s": round(aprox, 2), "pico_pe_m_s": lance["pico_vel_pe_m_s"], "bola_m_s": lance["vel_bola_m_s"]},
        "direcao": {"passe_rel_corpo_graus": None, "yaw_padronizado_graus": ret["yaw_padronizacao_graus"],
                    "nota": "o clipe começa olhando para −Y (frente do JOHN); a direção do passe vem do balanço do pé"},
        "pe_dominante": lance["pe_que_bate"], "pe_apoio": lance["pe_apoio"],
        "posicao_inicial": {"estado": estado(ini_v), "vel_m_s": round(ini_v, 2), "apoio": {k: v[0] for k, v in apoios.items()}},
        "posicao_final": {"estado": estado(fim_v), "vel_m_s": round(fim_v, 2), "apoio": {k: v[-1] for k, v in apoios.items()}},
        "deslocamento_m": ret["deslocamento_root_m"],
        "contato_bola": {"quadro": contato, "tempo_s": round(contato / FPS, 3), "pe": lance["pe_que_bate"],
                         "pe_rel_root_m": ret["pe_no_contato_rel_root_m"], "fonte": lance["fonte_contato"],
                         "unreal_notify": "ContatoBola"},
        "dificuldade_tecnica": round(min(5.0, dif), 1),
        "qualidade": {"nota": nota, "captura": conf["nota"], "classificacao": lance["nota_classificacao"], "limpeza": round(q_limp, 3),
                      "medidas_captura": conf["medidas"], "limpeza_antes": mr["antes"], "limpeza_depois": mr["depois"],
                      "rig": {"patinacao_cm": ret["patinacao_no_rig_cm"], "erro_tornozelo_ik_cm_max": ret["erro_tornozelo_ik_cm_max"]},
                      "equilibrio": {k: v for k, v in lim["equilibrio"].items() if k != "peso_no_pe_direito"}},
        "origem": {"tipo": "transmissao_tv", "jogo": jogo, "tempo_video": tempo, "quadros_video": cap.get("corte_q"),
                   "ferramentas": VERSOES},
        "licenciamento": {"producao": False, "uso": "estudo e referência interna",
                          "motivo": "imagem de transmissão de TV sem autorização: o movimento não vai ao site nem a produto. "
                                    "Recapturar com vídeo autorizado para promover.",
                          "codigo_e_modelos": "OpenCV Apache-2.0 · MediaPipe Apache-2.0 · YOLOX Apache-2.0 · ByteTrack (reimplementado) MIT · "
                                              "RTMPose Apache-2.0 (pesos só como voto)"},
        "compatibilidade_transicao": {
            "entra_de": [estado(ini_v)] + (["parado"] if ini_v < 1.0 and estado(ini_v) != "parado" else []),
            "sai_para": [estado(fim_v), "parado"] if estado(fim_v) != "parado" else ["parado", "andando"],
            "fallback_mixamo": {"chute": "chute", "cruzamento": "chuteCorrendo", "lancamento": "chutao", "conducao": "conduz",
                                "passe_chapa": "passe2"}.get(gesto_de(lance["tipo"]), "passe"),
            "espelhavel": True},
        "arquivos": {"fbx_root_motion": f"{mid}_rootmotion.fbx", "fbx_in_place": f"{mid}_inplace.fbx", "blend": f"{mid}.blend",
                     "previa": "previa.mp4"},
        "custo_computacional_s": custo,
    }


PLANTADO_VEL = 1.5  # m/s: acima disso o pé que bate está andando, não plantado (17/12)


def coerencia_pe(rec: dict, lance: dict) -> dict:
    """O pé que bate não pode estar plantado no toque, e na finalização sobe mais que o de apoio."""
    fps, c = rec["fps"], lance["quadro_contato"]
    bate, apoio = lance["pe_que_bate"], lance["pe_apoio"]
    from .v4_reconstrucao import PES

    M = rec["mundo"]
    fim = min(len(M), c + int(fps * 0.4))
    sobe = {k: float(M[c:fim, PES[k][2], 1].max() - M[:, PES[k][2], 1].min()) for k in (bate, apoio)}
    # plantado = marcado no chão E parado: no toque baixo (passe curto, condução) o pé passa rente ao chão andando
    ponta = M[max(0, c - 3): c + 1, PES[bate][1]]
    vel_ponta = float(np.linalg.norm(np.diff(ponta, axis=0), axis=1).mean() * fps) if len(ponta) > 1 else 0.0
    preso = bool(all(rec["contato"][bate][max(0, c - 2): c + 1])) and vel_ponta < PLANTADO_VEL
    motivos = []
    if preso:
        motivos.append(f"o pé que bate ({bate}) está plantado no toque")
    # na condução o próximo passo levanta o outro pé: a regra da finalização vale só para chute, passe e cruzamento
    if sobe[bate] + 0.05 < sobe[apoio] and not lance.get("tipo", "").startswith("conducao"):
        motivos.append(f"na finalização quem sobe é o pé {apoio} ({sobe[apoio]:.2f} m × {sobe[bate]:.2f} m)")
    return {"ok": not motivos, "motivos": motivos, "vel_pe_no_toque_m_s": round(vel_ponta, 2), "sobe_na_finalizacao_m": {k: round(x, 2) for k, x in sobe.items()},
            "certeza_do_voto": lance.get("pe_evidencias", {}).get("certeza")}


def produzir(pasta: Path, mid: str, com_variacoes: bool = False, forcar: bool = False, render: bool = True,
             registrar: bool = True, unreal: bool = False, validacao: dict | None = None, bracos: float = 1.0,
             contato_pe: str | None = None, cabeca: float = 1.0) -> dict:
    cap = ler_json(pasta / "captura.json")
    if not cap.get("ok"):
        raise SystemExit(f"captura sem dados: {cap.get('motivo')}")
    if not cap["confianca"]["aceita"] and not forcar:
        raise SystemExit(f"REJEITADA pelo portão de confiança: {cap['confianca']['motivos_rejeicao']} (nota {cap['confianca']['nota']})")
    d = pickle.load(open(pasta / "captura.pkl", "rb"))
    rec = d["rec"]
    from .v5_lance import analisar, recortar

    # classificação refeita com o classificador atual (a captura guarda a da época); a validação humana manda
    v = validacao or {}
    lance = analisar(rec, d["rastreio"], v.get("pe"), v.get("quadro_contato"))
    lance["tipo_automatico"] = analisar(rec, d["rastreio"])["tipo"]
    if validacao:
        lance["tipo"] = validacao["tipo"]
        lance["nota_classificacao"] = max(lance["nota_classificacao"], 0.75)
    corte = recortar(rec, lance)
    coer = coerencia_pe(rec, lance)  # depois da validação: o tipo validado decide que regras valem
    if not coer["ok"] and not forcar:
        raise SystemExit(f"PÉ INCOERENTE: {coer['motivos']} — conferir o vídeo e validar com --pe-validado")
    t0 = time.time()
    # perna à frente ou atrás: o sinal da profundidade escolhido pelo corpo (Viterbi), antes de limpar
    from .profundidade import escolher as escolher_profundidade

    gesto = gesto_de(lance["tipo"])
    prof = escolher_profundidade(rec["mundo"], rec["fps"], lance["quadro_contato"], lance["pe_que_bate"], gesto)
    rec = dict(rec, mundo=prof["mundo"])
    lim = limpar(rec, lance, corte)
    M60, c60, ap60, _ = para_60(lim["mundo"], rec["fps"], lim["contato"], lim["apoios"])
    T60, _, _, _ = para_60(lim["trajetoria"][:, None, :], rec["fps"], lim["contato"], lim["apoios"])
    lim["trajetoria_60"] = T60[:, 0]
    # postura atlética: tronco sobre a bola e braços que trabalham (só da cintura para cima; pés intactos)
    G = GESTOS[gesto]
    pa = postura_atletica(M60, c60, lance["pe_que_bate"], FPS, bracos, G["bracos"])
    M60 = pa["mundo"]
    # que parte do pé bate (o gesto diz; --contato-pe manda): o pé fica coerente com o balanço, que é para onde a bola vai
    contato_pe = contato_pe or G["parte"]
    rumo_bola, _ = direcao_da_bola(M60, c60, lance["pe_que_bate"], FPS, gesto)
    pc = pe_no_contato(M60, c60, lance["pe_que_bate"], FPS, contato_pe, direcao=rumo_bola) if contato_pe in ("peito", "chapa") else None
    if pc:
        M60 = pc["mundo"]
    # para onde a bola vai, e a cabeça olhando para ela (no toque e depois, acompanhando)
    bm = modelo_bola(M60, c60, lance["pe_que_bate"], FPS, gesto)
    if contato_pe not in ("peito", "chapa"):
        bm["parte_do_pe"] = contato_pe
    ch = olho_na_bola(M60, c60, FPS, bm["posicoes"]) if cabeca > 0 else None
    if ch:
        M60 = ch["mundo"]
    # corpo plausível: a perna que ainda fizer o impossível é refeita pela vizinhança
    from .plausivel import consertar as corpo_plausivel

    cp_ = corpo_plausivel(M60, FPS, c60, lance["pe_que_bate"], gesto)
    M60 = cp_["mundo"]
    custo = {"captura": cap["custo_s"], "limpeza": round(time.time() - t0, 2)}
    cap["corte_q"] = [rec["q"][corte[0]], rec["q"][corte[1] - 1]]
    saida = pasta / "producao" / mid
    limpo = saida / "limpo.json"
    gravar_json(limpo, {"id": mid, "fps": FPS, "contato": c60, "pe_que_bate": lance["pe_que_bate"], "quadros": M60,
                        "trajetoria": lim["trajetoria_60"], "apoios": ap60})
    ret = rodar_blender(limpo, saida, render)
    custo["blender"] = ret["custo_s"]
    if render:
        from .previa import compor

        compor(pasta, saida, rec, d["rastreio"], corte, lance, rec["fps"])
    meta = metadados(mid, cap, lim, lance, ret, len(M60), c60, ap60, custo)
    meta["postura_atletica"] = pa["medidas"]
    meta["coerencia_pe"] = coer
    meta["contato_pe"] = {"parte": contato_pe, "medidas": pc["medidas"] if pc else None}
    meta["bola"] = {k: v for k, v in bm.items() if k != "posicoes"}
    meta["bola"]["referencia"] = "mundo do clipe (Y para cima), direção = balanço da perna no contato; o servidor decide o lance"
    meta["cabeca"] = ch["medidas"] if ch else None
    if bracos > 0:
        meta["motivo_versao"] = "postura atlética: braço de equilíbrio aberto, braço do chute em contrapeso, tronco sobre a bola"
    if pc:
        meta["motivo_versao"] = meta.get("motivo_versao", "") + f"; contato com {'o peito do pé' if contato_pe == 'peito' else 'a chapa'} coerente com o balanço"
    if ch:
        meta["motivo_versao"] = meta.get("motivo_versao", "") + "; cabeça olhando a bola"
    meta["corpo_plausivel"] = {"profundidade": prof["medidas"], "pernas_refeitas": cp_["medidas"]["quadros_refeitos"],
                               "regras": "perna à frente/atrás pelo corpo (Viterbi); joelho só dobra para trás; coxa ≤ 80° fora do chute; "
                                         "no rig: pé de apoio chato e travado, sola nunca no chão, tornozelo e cabeça na faixa do corpo, punho neutro"}
    meta["motivo_versao"] = meta.get("motivo_versao", "") + "; corpo plausível (18/12): sem perna invertida, pé no chão, cabeça e punho na faixa do corpo"
    meta["captura_forcada"] = forcar and not cap["confianca"]["aceita"]
    meta["classificacao"] = {"automatica": lance["tipo_automatico"], "final": lance["tipo"],
                             "validado_por": (validacao or {}).get("por"), "nota_validacao": (validacao or {}).get("nota"),
                             "lance_automatico": {k: v for k, v in lance.items() if k not in ("tipo", "tipo_automatico")}}
    if unreal:
        ue = rodar_unreal(mid, saida, meta)
        custo["unreal"] = ue["custo_s"]
        meta["unreal"] = {"anims": ue.get("anims"), "ok": all(a.get("ok") for a in ue.get("anims", [])) and bool(ue.get("anims"))}
        arq_ue = saida / "unreal.json"
    else:
        arq_ue = None
    assin = biblioteca.assinatura(M60, c60, lance["pe_que_bate"])
    arq = {f"{mid}_rootmotion.fbx": saida / f"{mid}_rootmotion.fbx", f"{mid}_inplace.fbx": saida / f"{mid}_inplace.fbx",
           f"{mid}.blend": saida / f"{mid}.blend", "previa.mp4": saida / "previa.mp4", "retarget.json": saida / "retarget.json", "unreal.json": arq_ue}
    dec = biblioteca.registrar(meta, arq, assin, {"mundo_60": M60, "cg": centro_de_gravidade(M60)}) if registrar \
        else {"acao": "diagnostico (fora da biblioteca)"}
    gravar_json(saida / "meta.json", meta)
    out = {"id": mid, "decisao": dec, "qualidade": meta["qualidade"]["nota"], "retarget": ret, "limpeza": lim["medidas"], "postura_atletica": pa["medidas"],
           "contato_pe": meta["contato_pe"], "bola": meta["bola"], "cabeca": meta["cabeca"]}
    if com_variacoes:
        out["variacoes"] = gerar_variacoes(mid, M60, c60, lance, ap60, saida, cap, lim)
    gravar_json(saida / "producao.json", out)
    return out


PERFIS = {
    "canhoto": ({}, "outro"),
    "cansado": ({"fadiga": 0.9, "velocidade": 0.35, "confianca": 0.35}, None),
    "craque": ({"tecnica": 0.9, "forca": 0.7, "confianca": 0.85, "velocidade": 0.7}, None),
    "forte_pesado": ({"peso": 0.9, "forca": 0.85, "velocidade": 0.4}, None),
}


def gerar_variacoes(mid: str, M: np.ndarray, contato: int, lance: dict, apoios: dict, saida: Path, cap: dict, lim: dict) -> list[dict]:
    res = []
    for nome, (attrs, lado) in PERFIS.items():
        lado_v = ("E" if lance["pe_que_bate"] == "D" else "D") if lado == "outro" else None
        v = variar(M, contato, lance["pe_que_bate"], apoios, attrs, lado_v)
        vid = f"{mid}__{nome}"
        pasta_v = saida / "variacoes" / nome
        quad = v["mundo"][:, [23, 24]].mean(1)
        traj = quad.copy()
        traj[:, 1] = 0
        gravar_json(pasta_v / "limpo.json", {"id": vid, "fps": FPS, "contato": v["contato"], "pe_que_bate": v["pe_que_bate"],
                                              "quadros": v["mundo"], "trajetoria": traj, "apoios": v["apoios"]})
        ret = rodar_blender(pasta_v / "limpo.json", pasta_v, render=False)
        med = medir(v["mundo"], FPS, {k: np.array(x) for k, x in v["apoios"].items()})
        res.append({"perfil": nome, "atributos": v["atributos"], "pe": v["pe_que_bate"], "quadros": len(v["mundo"]),
                    "fator_tempo": v["fator_tempo"], "patinacao_rig_cm": ret["patinacao_no_rig_cm"], "medidas": med,
                    "fbx": str(pasta_v / f"{vid}_inplace.fbx")})
    return res


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("pasta")
    ap.add_argument("--id", default="ole_passe_chapa_001")
    ap.add_argument("--variacoes", action="store_true")
    ap.add_argument("--forcar", action="store_true")
    ap.add_argument("--sem-render", action="store_true")
    ap.add_argument("--diagnostico", action="store_true", help="roda tudo e não grava na biblioteca (implica --forcar)")
    ap.add_argument("--unreal", action="store_true", help="importa e confere na Unreal 5.8 (sem janela, ~7 min)")
    ap.add_argument("--tipo-validado", help="tipo conferido por uma pessoa (ex.: passe_chapa)")
    ap.add_argument("--contato-validado", type=int, help="quadro do contato conferido (índice da captura)")
    ap.add_argument("--validado-por")
    ap.add_argument("--pe-validado", choices=["E", "D"], help="pé que bate conferido no vídeo (atenção: jogador de costas inverte a tela)")
    ap.add_argument("--bracos", type=float, default=1.0, help="postura atlética: 0 = braços como captados, 1 = alvo inteiro")
    ap.add_argument("--nota-validacao")
    ap.add_argument("--cabeca", type=float, default=1.0, help="olho na bola: 0 = cabeça como captada, 1 = inteira")
    ap.add_argument("--contato-pe", choices=["peito", "chapa", "como_captado"], help="parte do pé no contato (padrão: peito se o tipo for de peito do pé)")
    a = ap.parse_args()
    import json

    print(json.dumps(produzir(Path(a.pasta), a.id, a.variacoes, a.forcar or a.diagnostico, not a.sem_render, not a.diagnostico, a.unreal,
                                {"tipo": a.tipo_validado, "quadro_contato": a.contato_validado, "pe": a.pe_validado, "por": a.validado_por, "nota": a.nota_validacao}
                                if a.tipo_validado else None, a.bracos, a.contato_pe, a.cabeca), ensure_ascii=False, indent=1, default=str))
