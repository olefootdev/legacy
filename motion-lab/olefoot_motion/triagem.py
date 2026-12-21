"""Triagem visual dos candidatos do olheiro: uma folha por jogo, uma linha por trecho (6 quadros, caixa do alvo).

É o passo humano do aprendizado contínuo: olhar a folha e dizer quais trechos são o gesto procurado, antes de
gastar a captura (a parte cara) neles. Uso: python -m olefoot_motion.triagem <jogo> [--n 12] [--so-bola]
Saída: TRABALHO/<jogo>/triagem.jpg

Passes achados pelo detector (olefoot_motion.passes) em vários jogos: python -m olefoot_motion.triagem --passes
<pasta> [jogos...] → folhas pNN.jpg (recorte em volta do jogador, do preparo à saída da bola) + indice.json.
"""
from __future__ import annotations

import argparse

import cv2
import numpy as np

from .comum import JOGOS, TRABALHO, ler_json


def folha(jogo: str, n: int = 12, so_bola: bool = False) -> str:
    c = ler_json(TRABALHO / jogo / "candidatos.json")["trechos"]
    if so_bola:
        c = [t for t in c if t["bola"] > 0]
    c = c[:n]
    cap = cv2.VideoCapture(str(JOGOS / jogo / "video.mp4"))
    fps = cap.get(cv2.CAP_PROP_FPS)
    linhas = []
    for k, t in enumerate(c):
        ims = []
        for s in np.linspace(t["ini"], t["fim"] - 0.05, 6):
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(s * fps))
            ok, im = cap.read()
            if not ok:
                im = np.zeros((720, 1280, 3), np.uint8)
            im = cv2.resize(im, (320, 180))
            ims.append(im)
        linha = np.hstack(ims)
        cv2.putText(linha, f"#{k} {t['tempo']} {t['dur']}s bola {t['bola']} nota {t['nota']}", (6, 172),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 255), 1, cv2.LINE_AA)
        linhas.append(linha)
    saida = TRABALHO / jogo / "triagem.jpg"
    if linhas:
        cv2.imwrite(str(saida), np.vstack(linhas), [cv2.IMWRITE_JPEG_QUALITY, 80])
    return str(saida)


def folhas_passes(jogos: list[str], pasta, por_folha: int = 9, nota_min: float = 0.0) -> list[str]:
    import json
    from pathlib import Path

    pasta = Path(pasta)
    pasta.mkdir(parents=True, exist_ok=True)
    todos = []
    for j in jogos:
        f = TRABALHO / j / "passes.json"
        if f.exists():
            todos += [(j, e) for e in ler_json(f)["passes"] if e["nota"] >= nota_min]
    todos.sort(key=lambda x: -x[1]["nota"])
    caps, linhas, saidas = {}, [], []
    for n, (j, e) in enumerate(todos):
        cap = caps.setdefault(j, cv2.VideoCapture(str(JOGOS / j / "video.mp4")))
        fps = cap.get(cv2.CAP_PROP_FPS)
        x1, y1, x2, y2 = e["caixa"]
        h = y2 - y1
        cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
        ims = []
        for d in (-0.8, -0.45, -0.2, 0.0, 0.2, 0.5):
            cap.set(cv2.CAP_PROP_POS_FRAMES, int((e["s_toque"] + d) * fps))
            ok, im = cap.read()
            if not ok:
                im = np.zeros((720, 1280, 3), np.uint8)
            H, W = im.shape[:2]
            m = int(h * 0.85)
            a, b = int(max(0, cy - m)), int(min(H, cy + m))
            c0, c1 = int(max(0, cx - m * 1.2)), int(min(W, cx + m * 1.2))
            ims.append(cv2.resize(im[a:b, c0:c1], (240, 200)))
        linha = np.hstack(ims)
        cv2.putText(linha, f"{n} {j[:12]} {e['tempo']} alt {e['alt']} v {e['vel_bola_alturas_s']}", (4, 16),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 255), 1, cv2.LINE_AA)
        linhas.append(linha)
        if len(linhas) == por_folha or n == len(todos) - 1:
            saida = pasta / f"p{len(saidas):02d}.jpg"
            cv2.imwrite(str(saida), np.vstack(linhas), [cv2.IMWRITE_JPEG_QUALITY, 82])
            saidas.append(str(saida))
            linhas = []
    (pasta / "indice.json").write_text(json.dumps([[j, e] for j, e in todos], ensure_ascii=False), encoding="utf-8")
    return saidas


if __name__ == "__main__":
    import sys

    if "--passes" in sys.argv:
        i = sys.argv.index("--passes")
        print(folhas_passes(sys.argv[i + 2:], sys.argv[i + 1]))
        raise SystemExit
    ap = argparse.ArgumentParser()
    ap.add_argument("jogo")
    ap.add_argument("--n", type=int, default=12)
    ap.add_argument("--so-bola", action="store_true")
    a = ap.parse_args()
    print(folha(a.jogo, a.n, a.so_bola))
