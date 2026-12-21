"""PERNA À FRENTE OU ATRÁS? — a ambiguidade de profundidade da câmera única, resolvida pelo corpo.

A TV dá o 2D com precisão e o tamanho do osso dá |Δz| (Taylor); o SINAL de Δz (o joelho está à frente ou atrás do
quadril, visto da câmera) vem do MediaPipe, que erra. Com o sinal trocado nasce o que nenhum jogador faz: a perna
de trás vira "perna à frente" (espacate, coxa na horizontal na condução), o joelho dobra ao contrário.

Aqui, para cada perna, as 4 combinações de sinal (coxa, canela) em cada quadro — todas com o MESMO 2D e os
mesmos ossos — são pesadas por:
  · plausibilidade: joelho dobrando para trás (hiperextensão) e coxa acima de 80° fora do chute custam caro;
  · fidelidade: trocar o sinal que a captura escolheu custa um pouco (na dúvida, fica o que veio);
  · continuidade: joelho e tornozelo não pulam de um quadro para o outro.
O caminho mais barato pela sequência inteira (Viterbi) decide. O pé (calcanhar, ponta) vai junto com o tornozelo.
Trabalha no mundo da captura (Y para cima, Z para a câmera), antes da limpeza.
"""
from __future__ import annotations

import numpy as np

PERNAS = {"E": (23, 25, 27, (29, 31)), "D": (24, 26, 28, (30, 32))}
SINAIS = [(1, 1), (1, -1), (-1, 1), (-1, -1)]
CUSTO_TROCA = 0.4
CUSTO_HIPER = 6.0
FLEXAO_MAX = 80.0


def _frente(M: np.ndarray) -> np.ndarray:
    q = (M[:, 23] + M[:, 24]) / 2
    cima = (M[:, 11] + M[:, 12]) / 2 - q
    cima /= np.linalg.norm(cima, axis=1, keepdims=True) + 1e-9
    direita = M[:, 24] - M[:, 23]
    fr = np.cross(cima, direita)
    fr /= np.linalg.norm(fr, axis=1, keepdims=True) + 1e-9
    nariz = M[:, 0] - (M[:, 11] + M[:, 12]) / 2
    s = np.sign(np.median((nariz * fr).sum(1))) or 1.0
    return fr * s, cima


def _candidato(M: np.ndarray, idx, s1: int, s2: int) -> tuple[np.ndarray, np.ndarray]:
    qd, jo, to, _ = idx
    j = M[:, jo].copy()
    t = M[:, to].copy()
    dz1 = M[:, jo, 2] - M[:, qd, 2]
    dz2 = M[:, to, 2] - M[:, jo, 2]
    j[:, 2] = M[:, qd, 2] + s1 * dz1
    t[:, 2] = j[:, 2] + s2 * dz2
    return j, t


def _custos(M: np.ndarray, idx, j: np.ndarray, t: np.ndarray, frente: np.ndarray, cima: np.ndarray, livre: np.ndarray) -> np.ndarray:
    qd = idx[0]
    coxa = j - M[:, qd]
    canela = t - j
    cu = coxa / (np.linalg.norm(coxa, axis=1, keepdims=True) + 1e-9)
    ca = canela / (np.linalg.norm(canela, axis=1, keepdims=True) + 1e-9)
    dobra = np.degrees(np.arccos(np.clip((cu * ca).sum(1), -1, 1)))
    # joelho que dobra para a frente (a canela vai mais para a frente que a coxa) = hiperextensão
    hiper = ((ca - cu) * frente).sum(1)
    c = np.where((dobra > 12) & (hiper > 0.12), CUSTO_HIPER * np.clip(hiper / 0.3, 0.5, 2.0), 0.0)
    flex = np.degrees(np.arccos(np.clip((cu * -cima).sum(1), -1, 1))) * np.where((cu * frente).sum(1) >= 0, 1, -1)
    c += np.where(~livre & (flex > FLEXAO_MAX), ((flex - FLEXAO_MAX) / 10.0) ** 2, 0.0)
    return c


def escolher(M0: np.ndarray, fps: float, contato: int, pe_que_bate: str, gesto: str) -> dict:
    M = M0.copy()
    n = len(M)
    frente, cima = _frente(M)
    t_ = np.arange(n)
    medidas = {}
    for lado, idx in PERNAS.items():
        livre = (np.abs(t_ - contato) <= 0.3 * fps) if (lado == pe_que_bate and gesto in ("chute", "lancamento", "cruzamento")) \
            else np.zeros(n, bool)
        cands = [_candidato(M, idx, s1, s2) for s1, s2 in SINAIS]
        U = np.stack([_custos(M, idx, j, t, frente, cima, livre) + (CUSTO_TROCA * ((s1 < 0) + (s2 < 0)))
                      for (j, t), (s1, s2) in zip(cands, SINAIS)], 1)  # (n, 4)
        # continuidade: deslocamento de joelho e tornozelo, na escala do passo normal de um quadro
        passo = 0.9 / fps * 3  # ~2,7 m/s de folga por quadro antes de custar
        V = np.zeros((n, 4, 4))
        for a in range(4):
            for b in range(4):
                dj = np.linalg.norm(cands[b][0][1:] - cands[a][0][:-1], axis=1)
                dt = np.linalg.norm(cands[b][1][1:] - cands[a][1][:-1], axis=1)
                V[1:, a, b] = ((dj + dt) / passo) ** 2 * 0.5
        # Viterbi
        custo = U[0].copy()
        volta = np.zeros((n, 4), int)
        for i in range(1, n):
            tot = custo[:, None] + V[i]
            volta[i] = tot.argmin(0)
            custo = tot.min(0) + U[i]
        est = np.zeros(n, int)
        est[-1] = int(custo.argmin())
        for i in range(n - 1, 0, -1):
            est[i - 1] = volta[i, est[i]]
        qd, jo, to, pes = idx
        for i in range(n):
            j, t = cands[est[i]][0][i], cands[est[i]][1][i]
            dpe = t - M[i, to]
            M[i, jo] = j
            M[i, to] = t
            for p in pes:
                M[i, p] = M[i, p] + dpe
        antes = U[:, 0]
        depois = U[np.arange(n), est] - CUSTO_TROCA * np.array([(SINAIS[e][0] < 0) + (SINAIS[e][1] < 0) for e in est])
        medidas[lado] = {"quadros_trocados": int((est != 0).sum()), "implausivel_antes": int((antes > 0.5).sum()),
                         "implausivel_depois": int((depois > 0.5).sum())}
    return {"mundo": M, "medidas": medidas}
