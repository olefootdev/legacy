"""ETAPA 9 — PROCEDURAL MOTION VARIATIONS a partir dos atributos do jogador.

Trabalha nos pontos 3D limpos (antes do retarget), então cada variação passa pelo MESMO retarget e herda a trava
dos pés. Atributos de 0 a 1 (0,5 = o gesto como foi capturado); `lado` troca o pé (canhoto).

| atributo    | o que muda no corpo                                                                 |
|-------------|--------------------------------------------------------------------------------------|
| altura      | nada aqui: o retarget já escala para o corpo do atleta (k = perna do rig ÷ perna captada) |
| peso        | base mais aberta (pé de apoio ±3 cm para fora) e quadril 2 cm mais baixo            |
| velocidade  | relógio: preparo e finalização mais curtos (o contato fica no mesmo quadro relativo) |
| forca       | amplitude do pé que bate no balanço para trás e na finalização (±35%)              |
| tecnica     | pé mais aberto no contato (±12°) — chapa mais limpa                                 |
| fadiga      | tronco 8° à frente, braços mais baixos, gesto 15% mais lento                       |
| confianca   | cabeça e peito abertos (±6°), braços mais afastados para o equilíbrio               |
O pé de apoio continua travado: depois de mexer no quadril, a perna de apoio é refeita por IK até o pé fixo.
O jogo no navegador já faz parte disto em tempo real (jeito.ts, espelhar.ts); aqui é a versão de estúdio,
que vai para a biblioteca e para a Unreal.
"""
from __future__ import annotations

import numpy as np

from .biblioteca import ESPELHO
from .v4_reconstrucao import PES
from .v7_limpeza import ik_2_ossos

PADRAO = {"peso": 0.5, "velocidade": 0.5, "forca": 0.5, "tecnica": 0.5, "fadiga": 0.0, "confianca": 0.5}
SUPERIOR = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]
CABECA = list(range(0, 11))


def _rot(eixo: np.ndarray, ang: float) -> np.ndarray:
    eixo = eixo / (np.linalg.norm(eixo) + 1e-9)
    K = np.array([[0, -eixo[2], eixo[1]], [eixo[2], 0, -eixo[0]], [-eixo[1], eixo[0], 0]])
    return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K


def _girar(M: np.ndarray, idx: list[int], centro: np.ndarray, R: np.ndarray, w: np.ndarray | float = 1.0) -> None:
    """Gira os pontos idx em torno de centro (por quadro), com peso w por quadro."""
    w = np.broadcast_to(np.asarray(w, float), (len(M),))
    for i in range(len(M)):
        if w[i] == 0:
            continue
        Ri = _rot_parcial(R[i] if R.ndim == 3 else R, w[i])
        M[i, idx] = (M[i, idx] - centro[i]) @ Ri.T + centro[i]


def _rot_parcial(R: np.ndarray, w: float) -> np.ndarray:
    ang = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))
    if ang < 1e-6:
        return np.eye(3)
    eixo = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]) / (2 * np.sin(ang))
    return _rot(eixo, ang * w)


def espelhar(M: np.ndarray) -> np.ndarray:
    return M[:, ESPELHO] * np.array([-1, 1, 1])


def reamostrar(M: np.ndarray, contato: int, f_antes: float, f_depois: float) -> tuple[np.ndarray, int]:
    """Muda o relógio antes/depois do contato; devolve a nova sequência e o novo quadro do contato."""
    na = max(2, int(round(contato * f_antes)))
    nd = max(2, int(round((len(M) - 1 - contato) * f_depois)))
    t = np.r_[np.linspace(0, contato, na, endpoint=False), np.linspace(contato, len(M) - 1, nd + 1)]
    i0 = np.floor(t).astype(int)
    i1 = np.minimum(i0 + 1, len(M) - 1)
    w = (t - i0)[:, None, None]
    return (1 - w) * M[i0] + w * M[i1], na


def variar(M0: np.ndarray, contato: int, pe_que_bate: str, apoios: dict, atributos: dict, lado: str | None = None) -> dict:
    a = {**PADRAO, **atributos}
    M = M0.copy()
    bate, apoio = pe_que_bate, ("E" if pe_que_bate == "D" else "D")
    apo = {k: np.array(v, bool) for k, v in apoios.items()}
    if lado and lado != pe_que_bate:
        M = espelhar(M)
        bate, apoio = apoio, bate
        apo = {"E": apo["D"], "D": apo["E"]}
    n = len(M)
    quad = M[:, [23, 24]].mean(1)
    direita = M[:, 24] - M[:, 23]
    direita[:, 1] = 0
    direita /= np.linalg.norm(direita, axis=1, keepdims=True) + 1e-9
    cima = np.array([0, 1.0, 0])
    frente = np.cross(cima, direita)
    t = np.arange(n)
    # pé que bate: força (amplitude em volta da pose do contato)
    cb, pb, tb = PES[bate]
    qb, jb = (24, 26) if bate == "D" else (23, 25)
    ganho = 1 + 0.7 * (a["forca"] - 0.5) - 0.3 * a["fadiga"]
    perna_b = [jb, tb, cb, pb]
    ref = M[contato, perna_b] - quad[contato]
    # só no balanço: enquanto o pé que bate está plantado, a amplitude não mexe nele (senão ele patina)
    livre = 1 - np.convolve(np.pad(apo[bate].astype(float), 3, mode="edge"), np.ones(7) / 7, "valid")
    for i in range(n):
        if i == contato:
            continue
        rel = M[i, perna_b] - quad[i]
        M[i, perna_b] = quad[i] + ref + (rel - ref) * (1 + (ganho - 1) * livre[i])
    # técnica: abre o pé que bate em volta do tornozelo, mais perto do contato
    ang = np.radians(24 * (a["tecnica"] - 0.5)) * (1 if bate == "D" else -1)
    w_t = np.exp(-0.5 * ((t - contato) / max(2, n * 0.06)) ** 2)
    _girar(M, [cb, pb], M[:, tb], _rot(cima, ang), w_t)
    # fadiga e confiança: tronco/cabeça em volta do quadril, eixo lateral
    flex = np.radians(8 * a["fadiga"] - 6 * (a["confianca"] - 0.5))
    R_tronco = np.stack([_rot(direita[i], -flex) for i in range(n)])
    _girar(M, SUPERIOR, quad, R_tronco)
    if a["confianca"] != 0.5 or a["fadiga"]:
        R_cab = np.stack([_rot(direita[i], np.radians(6 * (a["confianca"] - 0.5))) for i in range(n)])
        _girar(M, CABECA, M[:, [11, 12]].mean(1), R_cab)
        abre = 1 + 0.25 * (a["confianca"] - 0.5) - 0.2 * a["fadiga"]
        for o, c, p in ((11, 13, 15), (12, 14, 16)):
            for j in (c, p, 17 if o == 11 else 18, 19 if o == 11 else 20):
                lat = (M[:, j] - M[:, o]) @ np.eye(3)
                M[:, j] = M[:, o] + lat * np.array([abre, 1, abre])
    # peso: quadril mais baixo e pé de apoio mais aberto
    desce = 0.04 * (a["peso"] - 0.5) + 0.02 * a["fadiga"]
    M[:, :25] -= np.array([0, desce, 0])  # tronco, braços e joelhos descem; os pés não
    ca, pa, ta = PES[apoio]
    qa, ja = (24, 26) if apoio == "D" else (23, 25)
    sinal = 1 if apoio == "D" else -1
    M[:, [ca, pa, ta]] += (direita * sinal * 0.06 * (a["peso"] - 0.5))[:, None, :]
    # pernas refeitas por IK com os comprimentos da captura (o pé de apoio fica onde está)
    for q_, j_, t_ in ((qa, ja, ta), (qb, jb, tb)):
        a_ = np.median(np.linalg.norm(M0[:, q_] - M0[:, j_], axis=1))
        b_ = np.median(np.linalg.norm(M0[:, j_] - M0[:, t_], axis=1))
        for i in range(n):
            M[i, j_] = ik_2_ossos(M[i, q_], M[i, t_], a_, b_, M[i, j_] + frente[i] * 0.05)
    # relógio
    f = (1 + 0.15 * a["fadiga"]) / (0.8 + 0.4 * a["velocidade"])
    M, c_novo = reamostrar(M, contato, f, f)
    apo_n = {}
    for k, v in apo.items():
        vv, _ = reamostrar(np.asarray(v, float)[:, None, None], contato, f, f)
        apo_n[k] = (vv[:, 0, 0] > 0.5).tolist()
    M[:, :, 1] -= min(0.0, M[:, [29, 30, 31, 32], 1].min())
    return {"mundo": M, "contato": c_novo, "pe_que_bate": bate, "apoios": apo_n, "atributos": a, "fator_tempo": round(f, 3)}
