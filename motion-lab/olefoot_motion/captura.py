"""Etapas 2→5 num trecho: rastreio → pose → 3D → lance. Grava tudo em TRABALHO/<jogo>/<id>/.

Uso:
  python -m olefoot_motion.captura <jogo> --ini 734.0 --fim 737.5 [--caixa x1,y1,x2,y2]
  python -m olefoot_motion.captura <jogo> --melhores 12        (os 12 melhores trechos do olheiro)
"""
from __future__ import annotations

import argparse
import pickle
import time

import cv2
import numpy as np

from .comum import TRABALHO, JOGOS, Detector, Video, gravar_json, ler_json, s_para_tempo
from .v2_rastreio import rastrear
from .v3_pose import estimar
from .v4_reconstrucao import OSSOS, reconstruir
from .v5_lance import analisar, recortar


def capturar(jogo: str, ini: float, fim: float, caixa: list[float] | None = None, det: Detector | None = None,
             com_video: bool = True) -> dict:
    cid = f"{jogo}@{ini:08.2f}"
    pasta = TRABALHO / jogo / f"{ini:08.2f}"
    pasta.mkdir(parents=True, exist_ok=True)
    v = Video(JOGOS / jogo / "video.mp4")
    t = {"inicio": time.time()}
    r = rastrear(v, ini, fim, caixa, det)
    t["rastreio"] = time.time()
    poses = estimar(v, r)
    t["pose"] = time.time()
    with open(pasta / "bruto.pkl", "wb") as f:  # rastreio + poses: refazer 4→5 sem repetir o caro
        pickle.dump({"rastreio": r, "poses": poses}, f)
    rec = reconstruir(poses, r)
    t["3d"] = time.time()
    res = {"id": cid, "jogo": jogo, "ini": ini, "fim": fim, "tempo": s_para_tempo(ini), "fps": v.fps,
           "rastreio": {"perdidos": r["perdidos"], "cam_falhas": r["cam_falhas"], "quadros": len(r["quadros"])}}
    if not rec["ok"]:
        res.update(ok=False, motivo=rec["motivo"])
    else:
        lance = analisar(rec, r)
        a, b = recortar(rec, lance)
        res.update(ok=True, confianca=rec["confianca"], lance=lance, corte=[a, b], quadros_validos=len(rec["mundo"]))
        with open(pasta / "captura.pkl", "wb") as f:
            pickle.dump({"rec": rec, "lance": lance, "corte": [a, b], "rastreio": r}, f)
        if com_video:
            sobrepor(v, rec, r, lance, pasta / "referencia.mp4")
    seg = len(r["quadros"]) / v.fps
    res["custo_s"] = {k: round(t[k] - t[p], 1) for p, k in zip(["inicio", "rastreio", "pose"], ["rastreio", "pose", "3d"])}
    res["custo_s_por_s_de_video"] = round((t["3d"] - t["inicio"]) / max(seg, 1e-6), 1)
    gravar_json(pasta / "captura.json", res)
    return res


def refazer_3d(pasta, com_video: bool = False) -> dict:
    """Etapas 4→5 de novo a partir do bruto.pkl (depois de mexer na reconstrução ou no classificador)."""
    from pathlib import Path

    pasta = Path(pasta)
    b = pickle.load(open(pasta / "bruto.pkl", "rb"))
    res = ler_json(pasta / "captura.json")
    r, poses = b["rastreio"], b["poses"]
    rec = reconstruir(poses, r)
    if not rec["ok"]:
        res.update(ok=False, motivo=rec["motivo"])
    else:
        lance = analisar(rec, r)
        a, bb = recortar(rec, lance)
        res.update(ok=True, motivo=None, confianca=rec["confianca"], lance=lance, corte=[a, bb], quadros_validos=len(rec["mundo"]))
        with open(pasta / "captura.pkl", "wb") as f:
            pickle.dump({"rec": rec, "lance": lance, "corte": [a, bb], "rastreio": r}, f)
        if com_video:
            sobrepor(Video(JOGOS / res["jogo"] / "video.mp4"), rec, r, lance, pasta / "referencia.mp4")
    gravar_json(pasta / "captura.json", res)
    return res


def sobrepor(v: Video, rec: dict, r: dict, lance: dict, saida) -> None:
    """Vídeo de conferência: a referência com o esqueleto 2D, o pé de apoio aceso e o quadro do contato marcado."""
    por_q = {q: i for i, q in enumerate(rec["q"])}
    saida.parent.mkdir(parents=True, exist_ok=True)
    w = cv2.VideoWriter(str(saida), cv2.VideoWriter_fourcc(*"mp4v"), v.fps, (v.w, v.h))
    for q, img in v.quadros(rec["q"][0], rec["q"][-1] + 1):
        i = por_q.get(q)
        if i is not None:
            p = rec["p2"][i]
            for a, b in OSSOS:
                cv2.line(img, tuple(p[a].astype(int)), tuple(p[b].astype(int)), (0, 255, 255), 2, cv2.LINE_AA)
            for lado, (cal, pon) in {"E": (29, 31), "D": (30, 32)}.items():
                cor = (0, 200, 0) if rec["contato"][lado][i] else (80, 80, 255)
                for k in (cal, pon):
                    cv2.circle(img, tuple(p[k].astype(int)), 5, cor, -1, cv2.LINE_AA)
            if i == lance["quadro_contato"]:
                cv2.putText(img, "CONTATO", (30, v.h - 40), cv2.FONT_HERSHEY_SIMPLEX, 1.4, (0, 0, 255), 3)
            cv2.putText(img, f"q{q} vis {rec['vis'][i].mean():.2f}", (30, v.h - 90), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
        w.write(img)
    w.release()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("jogo")
    ap.add_argument("--ini", type=float)
    ap.add_argument("--fim", type=float)
    ap.add_argument("--caixa")
    ap.add_argument("--melhores", type=int)
    ap.add_argument("--sem-video", action="store_true")
    ap.add_argument("--refazer", help="pasta de uma captura: refaz só 3D + lance a partir do bruto.pkl")
    a = ap.parse_args()
    if a.refazer:
        r = refazer_3d(a.refazer, not a.sem_video)
        print({k: r.get(k) for k in ("ok", "motivo", "confianca", "lance")})
    elif a.melhores:
        cands = ler_json(TRABALHO / a.jogo / "candidatos.json")["trechos"]
        cands = [c for c in cands if c["bola"] > 0][: a.melhores]
        det = Detector(limiar=0.2)
        resumo = []
        for c in cands:
            ini, fim = c["ini"], c["fim"] + 0.5  # começa no plano fechado (antes dele vem o corte)
            try:
                r = capturar(a.jogo, ini, fim, c["caixa_ini"], det, com_video=not a.sem_video)
            except Exception as e:  # um trecho ruim não derruba a varredura
                r = {"tempo": c["tempo"], "ok": False, "motivo": repr(e)}
            linha = {"tempo": r["tempo"], "ok": r["ok"], "motivo": r.get("motivo"),
                     "conf": r.get("confianca", {}).get("nota"), "aceita": r.get("confianca", {}).get("aceita"),
                     "tipo": r.get("lance", {}).get("tipo"), "nota_lance": r.get("lance", {}).get("nota_classificacao"),
                     "ini": ini}
            resumo.append(linha)
            print(linha, flush=True)
        gravar_json(TRABALHO / a.jogo / "capturas-resumo.json", resumo)
    else:
        print(capturar(a.jogo, a.ini, a.fim, [float(x) for x in a.caixa.split(",")] if a.caixa else None, com_video=not a.sem_video))
