"""CABEÇA — olho na bola (depois dos braços e do pé, antes do retarget).

Da TV a cabeça vem quase sempre mal resolvida: rosto pequeno, de costas, borrado, e a pose chuta para onde ele olha.
Jogador bom olha a bola no toque e depois acompanha o passe. A camada gira os pontos do rosto (nariz, olhos, orelhas,
boca) em volta do pescoço para o olhar apontar para a bola:

| fase (s do contato) | para onde olha | peso |
|---|---|---|
| −0,80 → −0,35 | entra aos poucos, olhando o ponto do toque | 0 → 0,8 |
| −0,35 → +0,10 | o ponto do toque ("olho na bola") | 1 |
| +0,10 → +0,60 | acompanha a bola saindo (o queixo sobe junto) | 1 |
| +0,60 → +0,90 | sai aos poucos | 1 → 0 |

O giro é dividido: metade no pescoço (em volta do meio dos ombros), metade na cabeça (em volta do meio das
orelhas), como o retarget lê (Neck = orelhas − pescoço; Head = o mesmo + nariz). Limites em relação ao tronco:
virar até 70° para cada lado, baixar até 60°, levantar até 25°. O rosto não muda de tamanho.
"""
from __future__ import annotations

import numpy as np

from .bracos import _rot, _unit, referencial

ROSTO = list(range(0, 11))
OLHO_ABAIXO_DO_NARIZ = 15.0  # graus: a linha orelha → nariz aponta ~15° abaixo do olhar
LIM_GIRO, LIM_BAIXO, LIM_CIMA = 70.0, 60.0, 25.0


def _env(t: np.ndarray) -> np.ndarray:
    s = lambda x: x * x * (3 - 2 * x)
    sobe = 0.8 * s(np.clip((t + 0.80) / 0.45, 0, 1)) + 0.2 * s(np.clip((t + 0.35) / 0.25, 0, 1))
    desce = 1 - s(np.clip((t - 0.60) / 0.30, 0, 1))
    return sobe * desce


def _olhar(M: np.ndarray, i: int) -> np.ndarray:
    """Direção do olhar: orelhas → nariz, levantada pelo ângulo do nariz."""
    orelhas = M[i, [7, 8]].mean(0)
    f = _unit(M[i, 0] - orelhas)
    lat = np.cross(f, np.array([0.0, 1.0, 0.0]))
    if np.linalg.norm(lat) < 1e-6:
        return f
    return _rot(lat, np.radians(OLHO_ABAIXO_DO_NARIZ)) @ f


def _limitar(alvo: np.ndarray, frente: np.ndarray, cima: np.ndarray) -> np.ndarray:
    """Mantém o olhar dentro do que o pescoço alcança, no referencial do tronco."""
    fh = _unit(frente - (frente @ cima) * cima)
    lat = np.cross(cima, fh)
    x, y, z = alvo @ fh, alvo @ lat, alvo @ cima
    giro = np.degrees(np.arctan2(y, x))
    elev = np.degrees(np.arctan2(z, np.hypot(x, y)))
    giro = np.clip(giro, -LIM_GIRO, LIM_GIRO)
    elev = np.clip(elev, -LIM_BAIXO, LIM_CIMA)
    g, e = np.radians(giro), np.radians(elev)
    return _unit(np.cos(e) * (np.cos(g) * fh + np.sin(g) * lat) + np.sin(e) * cima)


def olho_na_bola(M0: np.ndarray, contato: int, fps: float, bola: np.ndarray, intensidade: float = 1.0) -> dict:
    M = M0.copy()
    n = len(M)
    t = (np.arange(n) - contato) / fps
    w = _env(t) * intensidade
    r = referencial(M0, fps)
    erro_antes, erro_depois = [], []
    for i in range(n):
        orelhas = M[i, [7, 8]].mean(0)
        if t[i] <= 0.10:
            ponto = bola[contato]
        else:
            ponto = bola[min(n - 1, i + int(0.08 * fps))]  # um pouco à frente: o olhar antecipa
        alvo = _limitar(_unit(ponto - orelhas), r["frente"][i], r["cima"][i])
        olhar = _olhar(M, i)
        if abs(t[i]) < 0.05:
            erro_antes.append(float(np.degrees(np.arccos(np.clip(olhar @ _unit(bola[contato] - orelhas), -1, 1)))))
        if w[i] < 1e-3:
            continue
        eixo = np.cross(olhar, alvo)
        ang = np.arctan2(np.linalg.norm(eixo), olhar @ alvo) * w[i]
        if np.linalg.norm(eixo) < 1e-8 or ang < 1e-4:
            continue
        ombros = M[i, [11, 12]].mean(0)
        R2 = _rot(eixo, ang / 2)
        M[i, ROSTO] = (M[i, ROSTO] - ombros) @ R2.T + ombros  # metade no pescoço
        orelhas = M[i, [7, 8]].mean(0)
        M[i, ROSTO] = (M[i, ROSTO] - orelhas) @ R2.T + orelhas  # metade na cabeça
    for i in range(n):
        if abs(t[i]) < 0.05:
            orelhas = M[i, [7, 8]].mean(0)
            erro_depois.append(float(np.degrees(np.arccos(np.clip(_olhar(M, i) @ _unit(bola[contato] - orelhas), -1, 1)))))
    return {"mundo": M, "medidas": {"olhar_x_bola_no_contato_graus": {"antes": round(float(np.mean(erro_antes)), 1) if erro_antes else None,
                                                                     "depois": round(float(np.mean(erro_depois)), 1) if erro_depois else None},
                                    "intensidade": intensidade}}
