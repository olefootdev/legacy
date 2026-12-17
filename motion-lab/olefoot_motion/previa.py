"""Preview comparativo: referência (com o esqueleto captado) | JOHN tocando o clipe no Master Rig.

Grava previa.mp4 (60 fps, o tempo da biblioteca) e folha.jpg (6 quadros, o do contato no meio).
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np

from .comum import JOGOS, Video
from .v4_reconstrucao import OSSOS

ALT = 720


def compor(pasta_cap: Path, saida: Path, rec: dict, rastreio: dict, corte: tuple[int, int], lance: dict, fps_ref: float) -> None:
    renders = sorted((saida / "render").glob("*.png"))
    if not renders:
        return
    jogo = pasta_cap.parent.name
    v = Video(JOGOS / jogo / "video.mp4")
    a, b = corte
    qs = rec["q"][a:b]
    ref = {}
    for q, img in v.quadros(qs[0], qs[-1] + 1):
        ref[q] = img
    # recorte quadrado que segue o jogador (suavizado)
    p2 = rec["p2"][a:b]
    cx = np.convolve(np.pad(p2[:, :, 0].mean(1), 4, mode="edge"), np.ones(9) / 9, "valid")
    cy = np.convolve(np.pad(p2[:, :, 1].mean(1), 4, mode="edge"), np.ones(9) / 9, "valid")
    alt = (p2[:, :, 1].max(1) - p2[:, :, 1].min(1)).max() * 1.5
    w = cv2.VideoWriter(str(saida / "previa.mp4"), cv2.VideoWriter_fourcc(*"mp4v"), 60, (int(ALT * 0.75) * 2, ALT))
    contato60 = int(round((lance["quadro_contato"] - a) / fps_ref * 60))
    folha = []
    marcas = [max(0, contato60 + k) for k in (-40, -20, -8, 0, 10, 30)]
    for f, rpath in enumerate(renders):
        i = min(len(qs) - 1, int(round(f / 60 * fps_ref)))
        img = ref[qs[i]].copy()
        for x, y in OSSOS:
            cv2.line(img, tuple(p2[i, x].astype(int)), tuple(p2[i, y].astype(int)), (0, 255, 255), 2, cv2.LINE_AA)
        s = int(alt)
        x0, y0 = int(cx[i] - s * 0.375), int(cy[i] - s / 2)
        pad = cv2.copyMakeBorder(img, s, s, s, s, cv2.BORDER_CONSTANT)
        crop = pad[y0 + s: y0 + 2 * s, x0 + s: x0 + s + int(s * 0.75)]
        esq = cv2.resize(crop, (int(ALT * 0.75), ALT))
        dir_ = cv2.resize(cv2.imread(str(rpath)), (int(ALT * 0.75), ALT))
        quadro = np.hstack([esq, dir_])
        cv2.putText(quadro, "REFERENCIA (TV - so estudo)", (12, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        cv2.putText(quadro, "JOHN - OLEFOOT MASTER RIG v1", (int(ALT * 0.75) + 12, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        cv2.putText(quadro, f"{f / 60:.2f}s", (12, ALT - 20), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
        if abs(f - contato60) <= 1:
            cv2.putText(quadro, "CONTATO COM A BOLA", (int(ALT * 0.75) - 150, ALT - 20), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 255), 3)
        w.write(quadro)
        if f in marcas:
            folha.append(cv2.resize(quadro, (quadro.shape[1] // 2, quadro.shape[0] // 2)))
    w.release()
    if folha:
        while len(folha) % 3:
            folha.append(np.zeros_like(folha[0]))
        linhas = [np.hstack(folha[k:k + 3]) for k in range(0, len(folha), 3)]
        cv2.imwrite(str(saida / "folha.jpg"), np.vstack(linhas), [cv2.IMWRITE_JPEG_QUALITY, 85])
