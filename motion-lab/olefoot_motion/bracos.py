"""POSTURA ATLÉTICA — tronco sobre a bola e braços que trabalham no gesto (depois da limpeza, antes do retarget).

Da TV vêm braços passivos (colados no corpo, sem reagir ao chute) e, muitas vezes, o tronco caindo para trás
no contato. No passe de chapa o atleta faz o contrário:

| parte | o que faz | por quê |
|---|---|---|
| tronco | inclinação para trás limitada a `TRONCO_MAX_TRAS` perto do contato | corpo sobre a bola: passe rasteiro e firme |
| braço de equilíbrio (lado oposto ao pé que bate) | abre para o lado e um pouco à frente, perto da altura do ombro; pico no contato | segura o corpo em um pé só enquanto a perna gira |
| braço do lado do chute | contrapeso: vai à frente no balanço para trás e volta para trás quando a perna passa | anula a rotação do quadril, como na corrida |

Fora do gesto, a BASE (18/12, o fundador: "não podemos fazer movimentos estilo zumbi"): o braço da TV costuma vir
escondido ou travado (os dois antebraços à frente, na altura do peito). O clipe inteiro ganha o balanço da corrida
— cada braço vai à frente quando a perna do OUTRO lado vai à frente (`BALANCO_GANHO` × a diferença de flexão das
coxas), aberto `BASE_ABDUCAO`°, cotovelo de `COTOVELO_PARADO`° (parado) a `COTOVELO_CORRENDO`° (correndo) — e fica
`BASE_PESO` dele contra a captura. O gesto do toque entra por cima, no envelope de sempre.

Só mexe da cintura para cima: quadril, pernas e pés ficam como a limpeza deixou (a trava dos pés vale igual).
Comprimento dos ossos do braço é mantido; a mão gira junto com o antebraço (o retarget lê a torção da mão).
Os alvos estão em graus no referencial do próprio tronco, então valem para qualquer direção do passe e para o
canhoto (espelhado antes). `intensidade` 0 = como foi captado; 1 = alvo inteiro.
"""
from __future__ import annotations

import numpy as np

OMBRO = {"E": 11, "D": 12}
COTOVELO = {"E": 13, "D": 14}
PUNHO = {"E": 15, "D": 16}
MAO = {"E": [17, 19, 21], "D": [18, 20, 22]}
SUPERIOR = list(range(0, 23))
TRONCO_MAX_TRAS = 8.0  # graus

# alvos (graus): abdução (0 = braço caído, 90 = na altura do ombro), flexão (+ à frente, − para trás),
# cotovelo (0 = esticado). Tempo em segundos em relação ao contato.
#                  t      abd  flex  cotovelo
ALVO_EQUILIBRIO = [(-0.60, 25, 10, 30), (-0.25, 55, 15, 35), (0.00, 78, 25, 30), (0.25, 62, 35, 40), (0.60, 35, 15, 35)]
ALVO_CHUTE = [(-0.60, 20, 0, 40), (-0.25, 32, 30, 55), (0.00, 40, -15, 55), (0.25, 35, -30, 60), (0.60, 22, -5, 45)]
# gesto forte (chute, cruzamento, lançamento): a perna gira mais, então o equilíbrio abre mais e o contrapeso é maior
ALVO_EQUILIBRIO_FORTE = [(-0.60, 30, 10, 30), (-0.25, 65, 20, 30), (0.00, 88, 30, 25), (0.25, 75, 40, 35), (0.60, 40, 15, 35)]
ALVO_CHUTE_FORTE = [(-0.60, 22, -5, 40), (-0.25, 38, 45, 60), (0.00, 45, -20, 60), (0.25, 40, -45, 65), (0.60, 25, -10, 45)]
BALANCO_GANHO = 0.8
BASE_FLEXAO = -8.0  # o braço da corrida fica um pouco para trás: as duas mãos juntas à frente do peito é "T-rex"
BASE_ABDUCAO = 14.0
COTOVELO_PARADO, COTOVELO_CORRENDO = 25.0, 80.0
VEL_PARADO, VEL_CORRENDO = 1.0, 4.5
BASE_PESO = 0.85
ALVOS = {"passe": (ALVO_EQUILIBRIO, ALVO_CHUTE), "forte": (ALVO_EQUILIBRIO_FORTE, ALVO_CHUTE_FORTE)}


def _suave(x: np.ndarray, sigma: float) -> np.ndarray:
    if sigma <= 0:
        return x
    r = int(3 * sigma) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    pad = np.pad(x, [(r, r)] + [(0, 0)] * (x.ndim - 1), mode="edge")
    return np.stack([np.tensordot(k, pad[i:i + 2 * r + 1], axes=1) for i in range(len(x))])


def _unit(v: np.ndarray) -> np.ndarray:
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


def _rot(eixo: np.ndarray, ang: float) -> np.ndarray:
    eixo = eixo / (np.linalg.norm(eixo) + 1e-9)
    K = np.array([[0, -eixo[2], eixo[1]], [eixo[2], 0, -eixo[0]], [-eixo[1], eixo[0], 0]])
    return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K


def _rot_entre(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    a, b = _unit(a), _unit(b)
    v = np.cross(a, b)
    s, c = np.linalg.norm(v), float(a @ b)
    if s < 1e-8:
        return np.eye(3)
    return _rot(v, np.arctan2(s, c))


def referencial(M: np.ndarray, fps: float) -> dict:
    """Eixos do tronco por quadro: cima (quadril → ombros), direita (ombro E → D), frente; e a frente no chão."""
    quad = M[:, [23, 24]].mean(1)
    ombros = M[:, [11, 12]].mean(1)
    cima = _unit(_suave(ombros - quad, fps * 0.04))
    dir_ = _suave(M[:, 12] - M[:, 11], fps * 0.04)
    dir_ = _unit(dir_ - (dir_ * cima).sum(1, keepdims=True) * cima)
    frente = _unit(np.cross(cima, dir_))
    # o sinal vem do rosto: o nariz fica à frente das orelhas
    rosto = M[:, 0] - M[:, [7, 8]].mean(1)
    if np.mean((rosto * frente).sum(1)) < 0:
        frente = -frente
    if np.mean(((M[:, 12] - M[:, 11]) * dir_).sum(1)) < 0:
        dir_ = -dir_
    fh = frente.copy()
    fh[:, 1] = 0
    return {"quad": quad, "cima": cima, "direita": dir_, "frente": frente, "frente_chao": _unit(fh)}


def inclinacao_tronco(M: np.ndarray, fps: float) -> np.ndarray:
    """Graus por quadro: + = tronco à frente, − = para trás."""
    r = referencial(M, fps)
    return np.degrees(np.arcsin(np.clip((r["cima"] * r["frente_chao"]).sum(1), -1, 1)))


def angulos_braco(M: np.ndarray, lado: str, fps: float) -> dict:
    r = referencial(M, fps)
    o, c, p = OMBRO[lado], COTOVELO[lado], PUNHO[lado]
    sup = _unit(M[:, c] - M[:, o])
    ant = _unit(M[:, p] - M[:, c])
    sg = 1 if lado == "D" else -1
    abd = np.degrees(np.arctan2((sup * r["direita"]).sum(1) * sg, -(sup * r["cima"]).sum(1)))
    flex = np.degrees(np.arctan2((sup * r["frente"]).sum(1), -(sup * r["cima"]).sum(1)))
    cot = np.degrees(np.arccos(np.clip((sup * ant).sum(1), -1, 1)))
    return {"abducao": abd, "flexao": flex, "cotovelo": cot}


def _curva(alvo: list, n: int, contato: int, fps: float) -> np.ndarray:
    t = (np.arange(n) - contato) / fps
    k = np.array(alvo, float)
    return np.stack([np.interp(t, k[:, 0], k[:, j]) for j in (1, 2, 3)], 1)


def _direcoes(r: dict, i: int, lado: str, abd: float, flex: float, cot: float) -> tuple[np.ndarray, np.ndarray]:
    sg = 1 if lado == "D" else -1
    a, f, e = np.radians([abd, flex, cot])
    lat = r["direita"][i] * sg
    # abdução no plano lateral; flexão leva o braço à frente (+) ou para trás (−)
    sup = _unit(-r["cima"][i] * np.cos(a) * np.cos(f) + lat * np.sin(a) + r["frente"][i] * np.cos(a) * np.sin(f))
    dobra = r["frente"][i] - (r["frente"][i] @ sup) * sup + 0.1 * r["cima"][i]
    dobra = _unit(dobra - (dobra @ sup) * sup)
    ant = _unit(np.cos(e) * sup + np.sin(e) * dobra)
    return sup, ant


def _nlerp(a: np.ndarray, b: np.ndarray, w: float) -> np.ndarray:
    return _unit((1 - w) * a + w * b)


def postura_atletica(M0: np.ndarray, contato: int, pe_que_bate: str, fps: float, intensidade: float = 1.0,
                     gesto: str = "passe") -> dict:
    M = np.array(M0, float).copy()
    n = len(M)
    if intensidade <= 0:
        return {"mundo": M, "medidas": {}}
    t = (np.arange(n) - contato) / fps
    # envelope: entra no preparo, cheio em volta do contato, sai devagar na finalização
    env = np.clip((t + 0.75) / 0.45, 0, 1) * np.clip(1 - (t - 0.35) / 0.6, 0.35, 1)
    env = _suave(env, fps * 0.05) * intensidade

    # 1) tronco sobre a bola: gira o corpo de cima em volta do quadril pelo eixo lateral
    inc0 = inclinacao_tronco(M, fps)
    r = referencial(M, fps)
    excesso = np.minimum(0.0, inc0 + TRONCO_MAX_TRAS)  # negativo quando passa do limite para trás
    corr = _suave(-excesso * env, fps * 0.05)
    for i in range(n):
        if abs(corr[i]) < 0.05:
            continue
        eixo = np.cross(r["cima"][i], r["frente_chao"][i])  # girar em volta dele leva o "cima" para a frente
        R = _rot(eixo, np.radians(corr[i]))
        M[i, SUPERIOR] = (M[i, SUPERIOR] - r["quad"][i]) @ R.T + r["quad"][i]

    # 2) braços: base de corrida (contraposição às pernas) no clipe inteiro + o gesto do toque por cima
    from .plausivel import flexao_quadril

    r = referencial(M, fps)
    apoio = "E" if pe_que_bate == "D" else "D"
    eq, ch = ALVOS[gesto]
    gestos = {apoio: _curva(eq, n, contato, fps), pe_que_bate: _curva(ch, n, contato, fps)}
    env0 = env / max(intensidade, 1e-9)
    fq = {l: _suave(flexao_quadril(M, l), fps * 0.06) for l in ("E", "D")}
    vel = np.r_[0.0, np.linalg.norm(np.diff(r["quad"][:, [0, 2]], axis=0), axis=1) * fps]
    vel = _suave(vel, fps * 0.15)
    cot_base = np.interp(vel, [VEL_PARADO, VEL_CORRENDO], [COTOVELO_PARADO, COTOVELO_CORRENDO])
    alvos, pesos = {}, {}
    for lado in ("E", "D"):
        outro = "D" if lado == "E" else "E"
        flex = np.clip(BASE_FLEXAO + BALANCO_GANHO * (fq[outro] - fq[lado]), -40, 45)
        base = np.stack([np.full(n, BASE_ABDUCAO), flex, cot_base], 1)
        alvos[lado] = base * (1 - env0)[:, None] + gestos[lado] * env0[:, None]
        pesos[lado] = intensidade * (BASE_PESO + (1 - BASE_PESO) * env0)
    antes = {l: angulos_braco(M0, l, fps) for l in ("E", "D")}
    for lado, alvo in alvos.items():
        o, c, p = OMBRO[lado], COTOVELO[lado], PUNHO[lado]
        L1 = float(np.median(np.linalg.norm(M0[:, c] - M0[:, o], axis=1)))
        L2 = float(np.median(np.linalg.norm(M0[:, p] - M0[:, c], axis=1)))
        sup_o = _unit(M[:, c] - M[:, o])
        ant_o = _unit(M[:, p] - M[:, c])
        for i in range(n):
            s_t, a_t = _direcoes(r, i, lado, *alvo[i])
            w = float(pesos[lado][i])
            s = _nlerp(sup_o[i], s_t, w)
            a = _nlerp(ant_o[i], a_t, w)
            Rm = _rot_entre(ant_o[i], a)
            novo_c = M[i, o] + s * L1
            novo_p = novo_c + a * L2
            M[i, MAO[lado]] = (M[i, MAO[lado]] - M[i, p]) @ Rm.T + novo_p
            M[i, c], M[i, p] = novo_c, novo_p
    # o braço não pode atravessar o tronco
    folga = _folga_tronco(M)
    depois = {l: angulos_braco(M, l, fps) for l in ("E", "D")}
    inc1 = inclinacao_tronco(M, fps)
    jan = slice(max(0, contato - int(0.25 * fps)), min(n, contato + int(0.25 * fps)))

    def resumo(ang: dict, inc: np.ndarray) -> dict:
        return {
            "tronco_no_contato_graus": round(float(inc[contato]), 1),
            "tronco_mais_para_tras_graus": round(float(inc[jan].min()), 1),
            "braco_equilibrio_abducao_contato_graus": round(float(ang[apoio]["abducao"][contato]), 1),
            "braco_chute_flexao_contato_graus": round(float(ang[pe_que_bate]["flexao"][contato]), 1),
            "amplitude_bracos_graus": round(float(np.mean([np.ptp(ang[l]["flexao"][jan]) + np.ptp(ang[l]["abducao"][jan]) for l in ("E", "D")])), 1),
        }

    return {"mundo": M, "medidas": {"antes": resumo(antes, inc0), "depois": resumo(depois, inc1),
                                    "folga_braco_tronco_min_cm": round(folga * 100, 1), "intensidade": intensidade}}


def _folga_tronco(M: np.ndarray) -> float:
    """Menor distância de cotovelo/punho ao eixo do tronco (quadril → ombros), menos o raio do tronco (~12 cm)."""
    q = M[:, [23, 24]].mean(1)
    s = M[:, [11, 12]].mean(1)
    eixo = s - q
    L = np.linalg.norm(eixo, axis=1, keepdims=True) + 1e-9
    u = eixo / L
    menor = np.inf
    for j in (13, 14, 15, 16):
        v = M[:, j] - q
        h = np.clip((v * u).sum(1, keepdims=True), 0, L)
        d = np.linalg.norm(v - h * u, axis=1)
        menor = min(menor, float(d.min()))
    return menor - 0.12
