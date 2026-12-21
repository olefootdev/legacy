"""PARA ONDE A BOLA VAI — o modelo da bola de cada movimento (vai no meta.json e guia a cabeça e o visualizador).

A bola sai na direção do balanço da perna no contato (`pe_contato.direcao_do_balanco`) — na condução e no drible,
para onde o corpo segue logo depois do toque se isso pedir menos giro do pé que o balanço; o gesto dá a altura e a força. É um modelo de referência, não física da partida: quem decide o lance no jogo continua sendo o servidor
(GameSpirit) — a animação só precisa ser coerente com ele (o jogo escolhe o clipe pela direção e pela altura).

| gesto | elevação | velocidade | parte do pé |
|---|---|---|---|
| passe (curto, de lado) | 0° (rasteiro) | 9 m/s | chapa |
| passe firme | 3° | 13 m/s | peito |
| lançamento | 28° | 22 m/s | peito |
| cruzamento | 20° | 20 m/s | peito |
| chute | 8° | 26 m/s | peito |
| condução | 0° | 4 m/s | peito (toque leve) |
"""
from __future__ import annotations

import numpy as np

from .pe_contato import PERNA, direcao_do_balanco, direcao_do_corpo

RAIO = 0.11
GESTOS = {
    "passe_chapa": {"elevacao": 0.0, "vel": 9.0, "parte": "chapa", "bracos": "passe"},
    "passe_peito_pe": {"elevacao": 3.0, "vel": 13.0, "parte": "peito", "bracos": "passe"},
    "lancamento": {"elevacao": 28.0, "vel": 22.0, "parte": "peito", "bracos": "forte"},
    "cruzamento": {"elevacao": 20.0, "vel": 20.0, "parte": "peito", "bracos": "forte"},
    "chute": {"elevacao": 8.0, "vel": 26.0, "parte": "peito", "bracos": "forte"},
    "conducao": {"elevacao": 0.0, "vel": 4.0, "parte": "peito", "bracos": "passe"},
}


def gesto_de(tipo: str) -> str:
    for g in GESTOS:
        if tipo == g or tipo.startswith(g):
            return g
    if "chute" in tipo:
        return "chute"
    if "chapa" in tipo:
        return "passe_chapa"
    return "passe_peito_pe"


def direcao_da_bola(M: np.ndarray, contato: int, pe: str, fps: float, gesto: str) -> tuple[np.ndarray, str]:
    """Chute, passe, cruzamento: o balanço da perna. Condução e drible: para onde o corpo segue (o jogador vai atrás)."""
    bal = direcao_do_balanco(M, contato, pe, fps)
    if gesto == "conducao":
        d = direcao_do_corpo(M, contato, fps)
        if d is not None:
            # entre o rumo do corpo e o balanço, o que pede menos giro do pé (pé girado 135°+ = pé para trás, 17/12)
            pe_frente = M[contato, PERNA[pe][4]] - M[contato, PERNA[pe][3]]
            pe_frente[1] = 0
            pe_frente = pe_frente / (np.linalg.norm(pe_frente) + 1e-9)
            if float(d @ pe_frente) > float(bal @ pe_frente):
                return d, "corpo_depois_do_toque"
    return bal, "balanco_da_perna"


def modelo(M: np.ndarray, contato: int, pe: str, fps: float, gesto: str) -> dict:
    """Posição da bola por quadro (mundo do clipe, Y para cima): parada no ponto de contato até o toque, depois sai."""
    g = GESTOS[gesto]
    bal, fonte = direcao_da_bola(M, contato, pe, fps, gesto)
    A, C, P = PERNA[pe][2], PERNA[pe][3], PERNA[pe][4]
    meio = (M[contato, A] + M[contato, P]) / 2
    inicio = np.array([meio[0], RAIO, meio[2]]) + bal * (RAIO + 0.04)
    e = np.radians(g["elevacao"])
    v = g["vel"] * np.array([np.cos(e) * bal[0], np.sin(e), np.cos(e) * bal[2]])
    n = len(M)
    pos = np.repeat(inicio[None], n, 0)
    for i in range(contato + 1, n):
        t = (i - contato) / fps
        p = inicio + v * t + np.array([0.0, -4.9 * t * t, 0.0])
        p[1] = max(p[1], RAIO)
        pos[i] = p
    return {"gesto": gesto, "parte_do_pe": g["parte"], "direcao": [round(float(x), 3) for x in bal], "direcao_vem_de": fonte,
            "elevacao_graus": g["elevacao"], "velocidade_m_s": g["vel"], "inicio": [round(float(x), 3) for x in inicio],
            "posicoes": pos}
