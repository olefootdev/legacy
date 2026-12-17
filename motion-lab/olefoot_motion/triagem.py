"""Triagem visual dos candidatos do olheiro: uma folha por jogo, uma linha por trecho (6 quadros, caixa do alvo).

É o passo humano do aprendizado contínuo: olhar a folha e dizer quais trechos são o gesto procurado, antes de
gastar a captura (a parte cara) neles. Uso: python -m olefoot_motion.triagem <jogo> [--n 12] [--so-bola]
Saída: TRABALHO/<jogo>/triagem.jpg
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


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("jogo")
    ap.add_argument("--n", type=int, default=12)
    ap.add_argument("--so-bola", action="store_true")
    a = ap.parse_args()
    print(folha(a.jogo, a.n, a.so_bola))
