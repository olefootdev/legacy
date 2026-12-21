"""CORPO PLAUSÍVEL — tira das pernas os quadros que nenhum jogador faria (erro da captura, não movimento).

A TV às vezes troca a perna, perde o joelho atrás do corpo ou estica a profundidade: na animação isso vira um
"chute de caratê" no meio de uma condução, ou uma perna que dá um tranco. Aqui cada perna é conferida quadro a
quadro contra o que o corpo consegue fazer, e o trecho que falha é refeito pela trajetória dos quadros bons ao
redor, relativa ao quadril (o corpo continua andando; só a perna errada é trocada pela vizinhança).

| sinal de erro | limite | exceção |
|---|---|---|
| coxa alta à frente (flexão do quadril) | ≤ 80° | perna que bate em chute/lançamento/cruzamento, ±0,3 s do contato |
| velocidade do tornozelo | ≤ 14 m/s | perna que bate, ±0,15 s do contato (o chute passa de 20 m/s) |
| aceleração do tornozelo | ≤ 400 m/s² | idem |
| bacia torcida contra o peito (giro da coluna) | ≤ 40° | — (a TV troca o quadril E pelo D quando o jogador vira de costas: bacia a 170° do peito) |

A bacia vem primeiro: os ombros (confirmados pelo rosto) mandam, e a linha dos quadris gira em volta do meio
dela até ficar a 40° deles — só os dois pontos do quadril, o resto da perna se ajusta no retarget.

Trabalha nos pontos 3D (Y para cima), depois de todas as camadas e antes do retarget.
"""
from __future__ import annotations

import numpy as np

from .v7_limpeza import ik_2_ossos, suavizar

PERNAS = {"E": (23, 25, 27, 29, 31), "D": (24, 26, 28, 30, 32)}
FLEXAO_MAX = 80.0
TORCAO_MAX = 40.0
VEL_MAX = 14.0
ACEL_MAX = 400.0


def _referencial(M: np.ndarray):
    """Frente, cima e direita do quadril por quadro."""
    q = (M[:, 23] + M[:, 24]) / 2
    pesc = (M[:, 11] + M[:, 12]) / 2
    cima = pesc - q
    cima /= np.linalg.norm(cima, axis=1, keepdims=True) + 1e-9
    direita = M[:, 24] - M[:, 23]
    direita -= cima * (direita * cima).sum(1, keepdims=True)
    direita /= np.linalg.norm(direita, axis=1, keepdims=True) + 1e-9
    frente = np.cross(cima, direita)  # Y cima, direita → frente (regra da mão direita com a captura: confere no teste)
    return q, cima, direita, frente


def flexao_quadril(M: np.ndarray, lado: str) -> np.ndarray:
    """Graus: 0 = coxa para baixo, 90 = horizontal à frente, negativo = para trás."""
    q, cima, direita, frente = _referencial(M)
    qd, jo = PERNAS[lado][0], PERNAS[lado][1]
    coxa = M[:, jo] - M[:, qd]
    coxa /= np.linalg.norm(coxa, axis=1, keepdims=True) + 1e-9
    a = np.degrees(np.arccos(np.clip((coxa * -cima).sum(1), -1, 1)))
    # o sinal pela frente do quadril; a "frente" da captura se confirma pelo nariz (o rosto aponta para a frente)
    nariz = M[:, 0] - (M[:, 11] + M[:, 12]) / 2
    s_frente = np.sign(np.median((nariz * frente).sum(1))) or 1.0
    return np.where((coxa * frente * s_frente).sum(1) >= 0, a, -a)


def quadros_ruins(M: np.ndarray, fps: float, contato: int, pe_que_bate: str, gesto: str) -> dict[str, np.ndarray]:
    n = len(M)
    t = np.arange(n)
    ruins = {}
    for lado, (qd, jo, to, ca, po) in PERNAS.items():
        bate = lado == pe_que_bate
        livre_flexao = bate and gesto in ("chute", "lancamento", "cruzamento") and True
        janela_flexao = np.abs(t - contato) <= 0.3 * fps if livre_flexao else np.zeros(n, bool)
        janela_vel = np.abs(t - contato) <= 0.15 * fps if bate else np.zeros(n, bool)
        flex = flexao_quadril(M, lado)
        v = np.zeros(n)
        v[1:] = np.linalg.norm(np.diff(M[:, to], axis=0), axis=1) * fps
        a = np.zeros(n)
        a[1:-1] = np.linalg.norm(M[2:, to] - 2 * M[1:-1, to] + M[:-2, to], axis=1) * fps * fps
        r = ((flex > FLEXAO_MAX) & ~janela_flexao) | (((v > VEL_MAX) | (a > ACEL_MAX)) & ~janela_vel)
        # alarga 2 quadros para os dois lados (a borda do erro também está torta)
        k = int(round(2 * fps / 60))
        r2 = r.copy()
        for d in range(1, k + 1):
            r2[d:] |= r[:-d]
            r2[:-d] |= r[d:]
        ruins[lado] = r2
    return ruins


def torcao(M: np.ndarray) -> np.ndarray:
    """Graus (com sinal) da linha dos quadris contra a dos ombros, no chão."""
    a = M[:, 24, [0, 2]] - M[:, 23, [0, 2]]
    b = M[:, 12, [0, 2]] - M[:, 11, [0, 2]]
    return np.degrees(np.arctan2(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0], (a * b).sum(1)))


def bacia_no_peito(M: np.ndarray, fps: float) -> tuple[np.ndarray, int]:
    """Gira os pontos do quadril (em volta do meio deles, eixo vertical) até a torção caber em TORCAO_MAX."""
    M = M.copy()
    tw = torcao(M)
    exc = np.sign(tw) * np.maximum(np.abs(tw) - TORCAO_MAX, 0.0)
    if not np.any(exc):
        return M, 0
    for i in np.where(np.abs(exc) > 0.5)[0]:
        g = np.radians(exc[i])  # gira a linha dos quadris na direção dos ombros
        c, s_ = np.cos(g), np.sin(g)
        meio = (M[i, 23] + M[i, 24]) / 2
        for j in (23, 24):
            d = M[i, j] - meio
            # rotação em volta de Y que leva o vetor (x, z) no sentido de a → b do arctan2 acima
            M[i, j] = meio + np.array([d[0] * c - d[2] * s_, d[1], d[0] * s_ + d[2] * c])
    return M, int((np.abs(exc) > 0.5).sum())


def consertar(M0: np.ndarray, fps: float, contato: int, pe_que_bate: str, gesto: str) -> dict:
    M, torcidos = bacia_no_peito(M0, fps)
    n = len(M)
    ruins = quadros_ruins(M, fps, contato, pe_que_bate, gesto)
    q, cima, direita, frente = _referencial(M)
    feitos = {}
    for lado, idx in PERNAS.items():
        r = ruins[lado]
        feitos[lado] = int(r.sum())
        if not r.any() or r.all():
            continue
        bons = np.where(~r)[0]
        # pontos da perna no referencial do quadril (o corpo segue; a perna vem da vizinhança boa)
        for j in idx[1:]:
            rel = M[:, j] - q
            loc = np.stack([(rel * direita).sum(1), (rel * cima).sum(1), (rel * frente).sum(1)], 1)
            for c in range(3):
                loc[r, c] = np.interp(np.where(r)[0], bons, loc[bons, c])
            novo = q + loc[:, :1] * direita + loc[:, 1:2] * cima + loc[:, 2:] * frente
            M[r, j] = novo[r]
        # costura macia na borda e o joelho refeito com o comprimento certo
        sig = np.where(r, fps * 0.02, 0.0)
        M[:, list(idx[1:])] = suavizar(M[:, list(idx[1:])], sig)
        qd, jo, to = idx[0], idx[1], idx[2]
        a_ = float(np.median(np.linalg.norm(M0[:, jo] - M0[:, qd], axis=1)))
        b_ = float(np.median(np.linalg.norm(M0[:, to] - M0[:, jo], axis=1)))
        for k in np.where(r)[0]:
            M[k, jo] = ik_2_ossos(M[k, qd], M[k, to], a_, b_, M[k, jo])
    # nada abaixo do chão depois da troca
    baixo = M[:, [29, 30, 31, 32], 1].min(1)
    M[:, :, 1] -= np.minimum(baixo, 0)[:, None]
    depois = quadros_ruins(M, fps, contato, pe_que_bate, gesto)
    return {"mundo": M, "medidas": {"quadros_refeitos": feitos, "bacia_destorcida_quadros": torcidos, "flexao_max_antes": {l: round(float(flexao_quadril(M0, l).max()), 1) for l in PERNAS},
                                     "flexao_max_depois": {l: round(float(flexao_quadril(M, l).max()), 1) for l in PERNAS},
                                     "ruins_depois": {l: int(v.sum()) for l, v in depois.items()}}}
