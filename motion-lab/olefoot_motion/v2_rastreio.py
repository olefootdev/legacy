"""ETAPA 2 — PLAYER TRACKING com compensação de câmera.

- Detecção: YOLOX-M (comum.Detector), pessoas e bola, quadro a quadro.
- Rastreio: associação no estilo ByteTrack (MIT), escrita aqui em ~60 linhas: primeiro casa as detecções fortes
  com os rastros pelo IoU da caixa prevista (velocidade constante), depois tenta as fracas nos rastros que
  sobraram — é isso que segura o jogador quando ele se cruza com outro e a nota da detecção cai.
- Câmera: homografia quadro a quadro (ORB + RANSAC) só no FUNDO (máscara tira os jogadores e o placar da TV),
  acumulada até o 1º quadro. Com ela o movimento do jogador fica no referencial do gramado — panorâmica e zoom da
  transmissão saem da trajetória.

Saída: TRABALHO/<jogo>/<id>/rastreio.json
"""
from __future__ import annotations

import cv2
import numpy as np

from .comum import Detector, Video
from .v1_olheiro import corte_de_cena


def iou(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """IoU de cada caixa de a (N,4) com cada de b (M,4)."""
    if not len(a) or not len(b):
        return np.zeros((len(a), len(b)))
    x1 = np.maximum(a[:, None, 0], b[None, :, 0])
    y1 = np.maximum(a[:, None, 1], b[None, :, 1])
    x2 = np.minimum(a[:, None, 2], b[None, :, 2])
    y2 = np.minimum(a[:, None, 3], b[None, :, 3])
    inter = np.clip(x2 - x1, 0, None) * np.clip(y2 - y1, 0, None)
    area = lambda c: (c[:, 2] - c[:, 0]) * (c[:, 3] - c[:, 1])
    return inter / (area(a)[:, None] + area(b)[None, :] - inter + 1e-9)


class Rastro:
    _prox = 1

    def __init__(self, caixa: np.ndarray, q: int):
        self.id = Rastro._prox
        Rastro._prox += 1
        self.caixa = caixa.astype(float)
        self.vel = np.zeros(4)
        self.ult = q
        self.hist: dict[int, list[float]] = {q: caixa.tolist()}

    def prever(self) -> np.ndarray:
        return self.caixa + self.vel

    def atualizar(self, caixa: np.ndarray, q: int) -> None:
        dt = max(1, q - self.ult)
        self.vel = 0.6 * self.vel + 0.4 * (caixa - self.caixa) / dt
        self.caixa = caixa.astype(float)
        self.ult = q
        self.hist[q] = caixa.tolist()


class ByteTrackLeve:
    def __init__(self, forte: float = 0.6, iou_min: float = 0.3, vida: int = 30):
        self.forte, self.iou_min, self.vida = forte, iou_min, vida
        self.rastros: list[Rastro] = []

    def passo(self, caixas: np.ndarray, notas: np.ndarray, q: int) -> list[Rastro]:
        self.rastros = [r for r in self.rastros if q - r.ult <= self.vida]
        livres = list(self.rastros)
        sobra_fortes: list[int] = []
        for forte in (True, False):
            idx = [i for i in range(len(notas)) if (notas[i] >= self.forte) == forte]
            casadas: set[int] = set()
            if idx and livres:
                m = iou(np.array([r.prever() for r in livres]), caixas[idx])
                usados: set[int] = set()
                while m.size and m.max() >= self.iou_min:
                    r, d = np.unravel_index(m.argmax(), m.shape)
                    livres[r].atualizar(caixas[idx[d]], q)
                    usados.add(r)
                    casadas.add(d)
                    m[r, :] = -1
                    m[:, d] = -1
                livres = [r for k, r in enumerate(livres) if k not in usados]
            if forte:
                sobra_fortes = [idx[k] for k in range(len(idx)) if k not in casadas]
        for d in sobra_fortes:  # só detecção forte abre rastro novo
            self.rastros.append(Rastro(caixas[d], q))
        return self.rastros


def homografia(a: np.ndarray, b: np.ndarray, mascara: np.ndarray, orb) -> np.ndarray | None:
    """H que leva pontos do quadro b para o quadro a, usando só o fundo."""
    ga, gb = cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), cv2.cvtColor(b, cv2.COLOR_BGR2GRAY)
    ka, da = orb.detectAndCompute(ga, mascara)
    kb, db = orb.detectAndCompute(gb, mascara)
    if da is None or db is None or len(ka) < 20 or len(kb) < 20:
        return None
    pares = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True).match(db, da)
    if len(pares) < 20:
        return None
    pb = np.float32([kb[m.queryIdx].pt for m in pares])
    pa = np.float32([ka[m.trainIdx].pt for m in pares])
    H, ok = cv2.findHomography(pb, pa, cv2.RANSAC, 3.0)
    if H is None or ok.sum() < 15:
        return None
    return H


def rastrear(video: Video, ini: float, fim: float, caixa_dica: list[float] | None, det: Detector | None = None) -> dict:
    det = det or Detector(limiar=0.2)
    orb = cv2.ORB_create(1500)
    bt = ByteTrackLeve()
    q0, q1 = int(ini * video.fps), int(fim * video.fps)
    alvo_id, quadros, anterior, H_acum, img_ant = None, [], None, np.eye(3), None
    passo_det = max(1, round(video.fps / 20))  # detector a ~20 Hz; entre um e outro a caixa é interpolada
    ds = []
    for q, img in video.quadros(q0, q1):
        detectou = (q - q0) % passo_det == 0 or q == q1 - 1
        if detectou:
            ds = det(img)
        pes = [d for d in ds if d.classe == Detector.PESSOA]
        caixas = np.array([d.caixa for d in pes]) if pes else np.zeros((0, 4))
        notas = np.array([d.nota for d in pes]) if pes else np.zeros(0)
        rastros = bt.passo(caixas, notas, q) if detectou else bt.rastros
        # corte de cena: antes de achar o alvo, só pula; depois, o trecho acaba ali (outro plano, outra câmera)
        if anterior is not None and corte_de_cena(cv2.resize(img_ant, (160, 90)), cv2.resize(img, (160, 90))):
            if alvo_id is not None:
                break
            H_acum = np.eye(3)
            bt = ByteTrackLeve()
            rastros = bt.passo(caixas, notas, q) if detectou else []
        img_ant = img
        if alvo_id is None and detectou:
            # o alvo é quem bate com a caixa que o olheiro viu (IoU ≥ 0,3); sem dica, o maior do quadro
            cand = [r for r in rastros if r.ult == q]
            if cand and caixa_dica:
                m = iou(np.array(caixa_dica, float)[None], np.array([r.caixa for r in cand]))[0]
                if m.max() >= 0.3:
                    alvo_id = cand[int(m.argmax())].id
            elif cand:
                alvo_id = max(cand, key=lambda r: r.caixa[3] - r.caixa[1]).id
        # câmera
        mascara = np.full(img.shape[:2], 255, np.uint8)
        mascara[: int(img.shape[0] * 0.14)] = 0  # placar/logo da TV
        for c in caixas:
            x1, y1, x2, y2 = c.astype(int)
            mascara[max(0, y1 - 10): y2 + 10, max(0, x1 - 10): x2 + 10] = 0
        H_ok = True
        if anterior is not None:
            img_cam = cv2.resize(img, None, fx=0.5, fy=0.5)
            masc_cam = cv2.resize(mascara, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_NEAREST)
            H = homografia(anterior, img_cam, masc_cam, orb)
            if H is None:
                H_ok = False
            else:
                S = np.diag([2.0, 2.0, 1.0])
                H_acum = H_acum @ (S @ H @ np.linalg.inv(S))
        anterior = cv2.resize(img, None, fx=0.5, fy=0.5)
        alvo = next((r for r in rastros if r.id == alvo_id), None)
        caixa = alvo.hist.get(q) if alvo else None
        bolas = [{"caixa": d.caixa.round(1).tolist(), "nota": round(d.nota, 2)} for d in ds if d.classe == Detector.BOLA] if detectou else []
        quadros.append({"q": q, "caixa": [round(v, 1) for v in caixa] if caixa else None, "H": H_acum.round(6).tolist(),
                        "cam_ok": H_ok, "bolas": bolas, "pessoas": len(pes)})
    alvo = next((r for r in bt.rastros if r.id == alvo_id), None)
    if alvo is not None:
        qs = sorted(alvo.hist)
        for f in quadros:
            if f["caixa"] is None and qs[0] < f["q"] < qs[-1]:
                k = int(np.searchsorted(qs, f["q"]))
                a, b = qs[k - 1], qs[k]
                if b - a <= passo_det * 3:
                    t = (f["q"] - a) / (b - a)
                    f["caixa"] = [round(v, 1) for v in ((1 - t) * np.array(alvo.hist[a]) + t * np.array(alvo.hist[b])).tolist()]
    perdidos = sum(1 for f in quadros if f["caixa"] is None)
    q1 = quadros[-1]["q"] + 1 if quadros else q0
    return {"fps": video.fps, "q0": q0, "q1": q1, "res": [video.w, video.h], "alvo": alvo_id,
            "perdidos": perdidos, "cam_falhas": sum(1 for f in quadros if not f["cam_ok"]), "quadros": quadros}
