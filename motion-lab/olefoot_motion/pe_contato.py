"""PÉ NO CONTATO — que parte do pé bate na bola (depois da limpeza, junto com a postura atlética).

Da TV o pé chega quase sempre mal resolvido: a pose acha o calcanhar e a ponta, mas no contato (borrão, bola na
frente, pé de lado para a câmera) o pé sai chato e, na finalização, com a ponta para cima, sem dizer que parte bateu.
A regra que amarra tudo é física: **a bola sai na direção do balanço da perna**. A parte do pé só muda como o pé
está virado em relação a esse balanço:

| parte | pé em relação ao balanço | inclinação (ponta) | gesto |
|---|---|---|---|
| peito | na linha do balanço, ponta à frente | para baixo (até −55°) | chute, cruzamento, lançamento, passe firme |
| chapa | girado ~80° para fora; o lado de dentro encara o balanço | quase reta, ponta levemente para cima (+6°) | passe curto de lado |

O peso entra de −0,45 a −0,25 s e sai de +0,25 a +0,50 s do contato. Para o pé não entrar no chão, o tornozelo sobe o
que falta (o joelho dobra mais; coxa e canela mantêm o comprimento e o plano da perna). Só mexe na perna que bate.
"""
from __future__ import annotations

import numpy as np

from .bracos import _rot_entre, _unit

PERNA = {"E": (23, 25, 27, 29, 31), "D": (24, 26, 28, 30, 32)}  # quadril, joelho, tornozelo, calcanhar, ponta
# inclinação da linha calcanhar → ponta (graus, negativo = ponta para baixo), por tempo em relação ao contato
INCLINACAO = {
    "peito": [(-0.30, -35.0), (-0.10, -50.0), (0.00, -55.0), (0.15, -45.0), (0.35, -25.0), (0.50, -15.0)],
    "chapa": [(-0.30, -5.0), (-0.10, 4.0), (0.00, 6.0), (0.15, 6.0), (0.35, 0.0), (0.50, -5.0)],
}
GIRO_CHAPA = 80.0  # graus do pé para fora do balanço
FOLGA_CHAO = 0.015  # m entre o pé e o chão


def _env(t: np.ndarray) -> np.ndarray:
    s = lambda x: x * x * (3 - 2 * x)
    sobe = s(np.clip((t + 0.45) / 0.20, 0, 1))
    desce = 1 - s(np.clip((t - 0.25) / 0.25, 0, 1))
    return sobe * desce


def direcao_do_balanco(M: np.ndarray, contato: int, pe: str, fps: float) -> np.ndarray:
    """Direção horizontal do tornozelo que bate no último décimo de segundo antes do contato = para onde a bola vai."""
    A = PERNA[pe][2]
    a, b = max(0, contato - int(0.10 * fps)), min(len(M) - 1, contato + 1)
    bal = M[b, A] - M[a, A]
    bal[1] = 0
    if np.linalg.norm(bal) < 1e-4:
        bal = M[contato, PERNA[pe][4]] - M[contato, PERNA[pe][3]]
        bal[1] = 0
    return _unit(bal)


def _para_fora(M: np.ndarray, i: int, pe: str, bal: np.ndarray) -> np.ndarray:
    """Horizontal, perpendicular ao balanço, do lado do pé que bate (para fora do corpo)."""
    lado = M[i, 23] - M[i, 24] if pe == "E" else M[i, 24] - M[i, 23]
    per = np.cross(np.array([0.0, 1.0, 0.0]), bal)
    return _unit(per if per @ lado > 0 else -per)


def direcao_do_corpo(M: np.ndarray, contato: int, fps: float, janela: float = 0.4) -> np.ndarray | None:
    """Para onde o quadril vai logo depois do toque (na condução e no drible a bola vai para onde o jogador segue)."""
    q = M[:, [23, 24]].mean(1)
    b = min(len(M) - 1, contato + int(janela * fps))
    d = q[b] - q[contato]
    d[1] = 0
    return _unit(d) if np.linalg.norm(d) > 0.15 else None


def pe_no_contato(M0: np.ndarray, contato: int, pe: str, fps: float, parte: str = "peito", intensidade: float = 1.0,
                  direcao: np.ndarray | None = None) -> dict:
    M = M0.copy()
    H, K, A, C, P = PERNA[pe]
    n = len(M)
    t = (np.arange(n) - contato) / fps
    w = _env(t) * intensidade
    bal = direcao if direcao is not None else direcao_do_balanco(M0, contato, pe, fps)
    if parte == "chapa":
        fora = _para_fora(M0, contato, pe, bal)
        g = np.radians(GIRO_CHAPA)
        rumo = _unit(np.cos(g) * bal + np.sin(g) * fora)
    else:
        rumo = bal
    k = INCLINACAO[parte]
    incl = np.interp(t, [x[0] for x in k], [x[1] for x in k])
    antes = _medir(M0, contato, pe, bal, rumo)
    subida_max = 0.0
    for i in np.where(w > 1e-3)[0]:
        calc, ponta, torn = M[i, C], M[i, P], M[i, A]
        f = ponta - calc
        alvo = _unit(np.cos(np.radians(incl[i])) * rumo + np.array([0.0, np.sin(np.radians(incl[i])), 0.0]))
        alvo = _unit((1 - w[i]) * _unit(f) + w[i] * alvo)
        R = _rot_entre(f, alvo)
        novo_calc = torn + R @ (calc - torn)
        novo_ponta = torn + R @ (ponta - torn)
        falta = FOLGA_CHAO - min(novo_ponta[1], novo_calc[1])
        if falta > 0:
            subida_max = max(subida_max, float(falta))
            novo_torn = torn + np.array([0.0, falta, 0.0])
            M[i, K] = _joelho(M[i, H], M[i, K], torn, novo_torn)
            novo_calc, novo_ponta = novo_calc + [0, falta, 0], novo_ponta + [0, falta, 0]
            M[i, A] = novo_torn
        M[i, C], M[i, P] = novo_calc, novo_ponta
    depois = _medir(M, contato, pe, bal, rumo)
    return {"mundo": M, "medidas": {"parte": parte, "antes": antes, "depois": depois,
                                    "tornozelo_subiu_max_m": round(subida_max, 3), "intensidade": intensidade},
            "balanco": bal}


def peito_do_pe(M0: np.ndarray, contato: int, pe: str, fps: float, intensidade: float = 1.0) -> dict:
    return pe_no_contato(M0, contato, pe, fps, "peito", intensidade)


def _joelho(quad: np.ndarray, joelho: np.ndarray, torn: np.ndarray, novo_torn: np.ndarray) -> np.ndarray:
    l1, l2 = np.linalg.norm(joelho - quad), np.linalg.norm(torn - joelho)
    d_vec = novo_torn - quad
    d = min(np.linalg.norm(d_vec), l1 + l2 - 1e-4)
    u = _unit(d_vec)
    a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h = np.sqrt(max(l1 * l1 - a * a, 0.0))
    kv = joelho - quad
    perp = kv - (kv @ u) * u
    if np.linalg.norm(perp) < 1e-6:
        return joelho
    return quad + a * u + h * _unit(perp)


def _ang(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.degrees(np.arccos(np.clip(_unit(a) @ _unit(b), -1, 1))))


def _medir(M: np.ndarray, contato: int, pe: str, bal: np.ndarray, rumo: np.ndarray) -> dict:
    H, K, A, C, P = PERNA[pe]
    f = M[contato, P] - M[contato, C]
    fh = f.copy()
    fh[1] = 0
    j = min(len(M) - 1, contato + 6)
    fin = M[j, P] - M[j, C]
    return {"inclinacao_pe_contato_graus": round(float(np.degrees(np.arcsin(_unit(f)[1]))), 1),
            "pe_x_balanco_graus": round(_ang(fh, bal), 1),
            "pe_x_rumo_da_parte_graus": round(_ang(fh, rumo), 1),
            "inclinacao_pe_finalizacao_graus": round(float(np.degrees(np.arcsin(_unit(fin)[1]))), 1),
            "ponta_y_contato_m": round(float(M[contato, P, 1]), 3)}
