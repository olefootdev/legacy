"""OLEFOOT MOTION LAB — peças comuns: caminhos, leitura de vídeo, detector de pessoas e bola.

Tudo roda no processador desta máquina (sem placa CUDA). Os dados (vídeos, capturas, FBX) ficam FORA do git,
em DADOS (padrão C:/projetors-dev/motion-lab-dados): o repositório é público.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

DADOS = Path(os.environ.get("MOTION_LAB_DADOS", "C:/projetors-dev/motion-lab-dados"))
MODELOS = DADOS / "modelos"
TRABALHO = DADOS / "trabalho"
BIBLIOTECA = DADOS / "biblioteca"
JOGOS = Path(os.environ.get("OLEFOOT_EPIC", "C:/projetors-dev/olefoot-epic")) / "jogos"
REPO = Path(__file__).resolve().parents[2]
BLENDER = Path(os.environ.get("BLENDER", "C:/Program Files/Blender Foundation/Blender 4.5/blender.exe"))
UNREAL_CMD = Path(os.environ.get("UNREAL_CMD", str(Path.home() / "Epic Games/UE_5.8/Engine/Binaries/Win64/UnrealEditor-Cmd.exe")))
UNREAL_PROJETO = Path(os.environ.get("UNREAL_PROJETO", "C:/projetors-dev/OlefootUnreal/OlefootUnreal.uproject"))


def gravar_json(caminho: Path, obj) -> None:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(json.dumps(obj, ensure_ascii=False, indent=1, default=_np), encoding="utf-8")


def ler_json(caminho: Path):
    return json.loads(Path(caminho).read_text(encoding="utf-8"))


def _np(o):
    if isinstance(o, (np.floating,)):
        return float(o)
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, np.ndarray):
        return o.tolist()
    raise TypeError(type(o))


def tempo_para_s(t: str) -> float:
    p = [float(x) for x in t.split(":")]
    while len(p) < 3:
        p.insert(0, 0.0)
    return p[0] * 3600 + p[1] * 60 + p[2]


def s_para_tempo(s: float) -> str:
    s = max(0.0, s)
    return f"{int(s // 3600):02d}:{int(s % 3600 // 60):02d}:{s % 60:05.2f}"


class Video:
    """Leitura sequencial (grab é bem mais barato que buscar quadro a quadro no mp4)."""

    def __init__(self, caminho: Path):
        self.caminho = Path(caminho)
        self.cap = cv2.VideoCapture(str(caminho))
        if not self.cap.isOpened():
            raise FileNotFoundError(caminho)
        self.fps = self.cap.get(cv2.CAP_PROP_FPS) or 30.0
        self.n = int(self.cap.get(cv2.CAP_PROP_FRAME_COUNT))
        self.w = int(self.cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        self.h = int(self.cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    def ir(self, quadro: int) -> None:
        self.cap.set(cv2.CAP_PROP_POS_FRAMES, quadro)

    def quadros(self, inicio: int, fim: int, passo: int = 1):
        """Gera (índice, imagem BGR) de inicio a fim (exclusivo) pulando `passo`."""
        self.ir(inicio)
        i = inicio
        while i < fim:
            ok, img = self.cap.read()
            if not ok:
                return
            yield i, img
            for _ in range(passo - 1):
                if not self.cap.grab():
                    return
            i += passo


@dataclass
class Deteccao:
    caixa: np.ndarray  # x1, y1, x2, y2 (pixels)
    nota: float
    classe: int  # 0 = pessoa, 32 = bola


class Detector:
    """YOLOX-M oficial da Megvii (Apache-2.0, pesos COCO) via onnxruntime. Só pessoa (0) e bola (32).

    Escolhido no lugar do YOLO da Ultralytics (AGPL-3.0: obriga abrir o código de quem usa sem licença paga).
    """

    PESSOA, BOLA = 0, 32

    def __init__(self, modelo: Path | None = None, limiar: float = 0.35):
        import onnxruntime as ort

        so = ort.SessionOptions()
        so.intra_op_num_threads = max(1, (os.cpu_count() or 4) - 2)
        self.ses = ort.InferenceSession(str(modelo or MODELOS / "yolox_m.onnx"), so, providers=["CPUExecutionProvider"])
        self.entrada = self.ses.get_inputs()[0].name
        self.tam = self.ses.get_inputs()[0].shape[2]
        self.limiar = limiar
        self.limiar_bola = 0.15
        self._grade = None

    def __call__(self, img: np.ndarray) -> list[Deteccao]:
        t = self.tam
        r = min(t / img.shape[0], t / img.shape[1])
        red = cv2.resize(img, (int(img.shape[1] * r), int(img.shape[0] * r)), interpolation=cv2.INTER_LINEAR)
        pad = np.full((t, t, 3), 114, np.uint8)
        pad[: red.shape[0], : red.shape[1]] = red
        x = pad.transpose(2, 0, 1)[None].astype(np.float32)
        out = self.ses.run(None, {self.entrada: x})[0][0]
        if self._grade is None:
            g, e = [], []
            for s in (8, 16, 32):
                n = t // s
                xv, yv = np.meshgrid(np.arange(n), np.arange(n))
                g.append(np.stack((xv, yv), 2).reshape(-1, 2))
                e.append(np.full((n * n, 1), s))
            self._grade = (np.concatenate(g), np.concatenate(e))
        g, e = self._grade
        xy = (out[:, :2] + g) * e
        wh = np.exp(out[:, 2:4]) * e
        caixas = np.concatenate([xy - wh / 2, xy + wh / 2], 1) / r
        res: list[Deteccao] = []
        for cls in (self.PESSOA, self.BOLA):
            nota = out[:, 4] * out[:, 5 + cls]
            lim = self.limiar if cls == self.PESSOA else self.limiar_bola
            idx = np.where(nota > lim)[0]
            if not len(idx):
                continue
            b = caixas[idx]
            keep = cv2.dnn.NMSBoxes([[bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]] for bb in b.tolist()], nota[idx].tolist(), lim, 0.45)
            for k in np.array(keep).reshape(-1):
                res.append(Deteccao(b[k], float(nota[idx][k]), cls))
        return res
