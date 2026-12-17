"""ETAPA 3 — HUMAN POSE ESTIMATION, quadro a quadro, no recorte do jogador rastreado.

Dois estimadores, papéis diferentes:
- MediaPipe Pose Landmarker HEAVY (Google, Apache-2.0, código e pesos): 33 pontos em 2D E em 3D métrico
  (centro no quadril), com calcanhar e ponta do pé — é ele que gera o movimento. Roda no processador.
- RTMPose-m Halpe26 (OpenMMLab, código Apache-2.0): só SEGUNDA OPINIÃO em 2D, para a nota de confiança.
  Os pesos dele foram treinados em conjuntos de dados com termos mistos — por isso ele não gera dado que vai para
  a biblioteca, só vota se o MediaPipe acertou.

Por que não ViTPose/Sapiens: ViTPose (Apache) é mais preciso em 2D, mas não dá 3D e custa ~4× mais no processador;
Sapiens é CC BY-NC (não comercial).
"""
from __future__ import annotations

import cv2
import numpy as np

from .comum import MODELOS, Video

# MediaPipe → Halpe26 (para comparar os dois em 2D)
MP_HALPE = {11: 5, 12: 6, 13: 7, 14: 8, 15: 9, 16: 10, 23: 11, 24: 12, 25: 13, 26: 14, 27: 15, 28: 16, 29: 24, 30: 25, 31: 20, 32: 21}
RTMPOSE_URL = ("https://download.openmmlab.com/mmpose/v1/projects/rtmposev1/onnx_sdk/"
               "rtmpose-m_simcc-body7_pt-body7-halpe26_700e-256x192-4d3e73dd_20230605.zip")


class Estimador:
    def __init__(self, com_rtmpose: bool = True):
        import mediapipe as mp
        from mediapipe.tasks.python import BaseOptions, vision

        self.mp = mp
        op = vision.PoseLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(MODELOS / "pose_landmarker_heavy.task")),
            running_mode=vision.RunningMode.VIDEO, num_poses=1,
            min_pose_detection_confidence=0.4, min_pose_presence_confidence=0.4, min_tracking_confidence=0.4)
        self.lm = vision.PoseLandmarker.create_from_options(op)
        self.rtm = None
        if com_rtmpose:
            from rtmlib import RTMPose

            self.rtm = RTMPose(RTMPOSE_URL, model_input_size=(192, 256), backend="onnxruntime", device="cpu")

    def __call__(self, img: np.ndarray, caixa: list[float], t_ms: int, centro_suave: np.ndarray, lado_suave: float) -> dict | None:
        H, W = img.shape[:2]
        cx, cy = centro_suave
        s = lado_suave
        x0, y0 = int(round(cx - s / 2)), int(round(cy - s / 2))
        # recorte quadrado com borda preta fora da imagem (o jogador perto da borda não deforma)
        rec = np.zeros((int(s), int(s), 3), np.uint8)
        sx0, sy0, sx1, sy1 = max(0, x0), max(0, y0), min(W, x0 + int(s)), min(H, y0 + int(s))
        if sx1 <= sx0 or sy1 <= sy0:
            return None
        rec[sy0 - y0: sy1 - y0, sx0 - x0: sx1 - x0] = img[sy0:sy1, sx0:sx1]
        T = 512
        rec_t = cv2.resize(rec, (T, T), interpolation=cv2.INTER_CUBIC if s < T else cv2.INTER_AREA)
        im = self.mp.Image(image_format=self.mp.ImageFormat.SRGB, data=cv2.cvtColor(rec_t, cv2.COLOR_BGR2RGB))
        r = self.lm.detect_for_video(im, t_ms)
        if not r.pose_landmarks:
            return None
        n = r.pose_landmarks[0]
        w = r.pose_world_landmarks[0]
        p2 = np.array([[x0 + l.x * s, y0 + l.y * s] for l in n])
        vis = np.array([min(l.visibility or 0, l.presence or 0) for l in n])
        p3 = np.array([[l.x, l.y, l.z] for l in w])
        out = {"p2": p2, "vis": vis, "p3": p3}
        if self.rtm is not None:
            k, sc = self.rtm(img, bboxes=[caixa])
            k, sc = k[0], sc[0]
            tronco = np.linalg.norm(p2[[11, 12]].mean(0) - p2[[23, 24]].mean(0)) + 1e-6
            dif = [np.linalg.norm(p2[a] - k[b]) / tronco for a, b in MP_HALPE.items() if sc[b] > 0.3]
            out["concordancia"] = float(np.median(dif)) if dif else None  # erro mediano em "troncos"
            out["rtm"] = k
            out["rtm_nota"] = sc
        return out


def estimar(video: Video, rastreio: dict, com_rtmpose: bool = True) -> list[dict | None]:
    est = Estimador(com_rtmpose)
    por_q = {f["q"]: f for f in rastreio["quadros"]}
    caixas = {q: f["caixa"] for q, f in por_q.items() if f["caixa"]}
    if not caixas:
        return []
    # centro e tamanho do recorte suavizados (o recorte pulando faz a pose tremer)
    qs = sorted(caixas)
    c = np.array([[(caixas[q][0] + caixas[q][2]) / 2, (caixas[q][1] + caixas[q][3]) / 2] for q in qs])
    l = np.array([max(caixas[q][2] - caixas[q][0], caixas[q][3] - caixas[q][1]) * 1.35 for q in qs])
    k = max(1, int(video.fps * 0.15)) | 1
    pad = lambda a: np.pad(a, [(k // 2, k // 2)] + [(0, 0)] * (a.ndim - 1), mode="edge")
    ker = np.ones(k) / k
    c_s = np.stack([np.convolve(pad(c[:, i]), ker, "valid") for i in range(2)], 1)
    l_s = np.convolve(pad(l), ker, "valid")
    suave = {q: (c_s[i], l_s[i]) for i, q in enumerate(qs)}
    res: list[dict | None] = []
    for q, img in video.quadros(rastreio["q0"], rastreio["q1"]):
        if q not in caixas:
            res.append(None)
            continue
        r = est(img, caixas[q], int(round((q - rastreio["q0"]) / video.fps * 1000)), *suave[q])
        if r is not None:
            r["q"] = q
        res.append(r)
    return res
