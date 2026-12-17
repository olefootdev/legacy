"""ETAPA 7 — BIOMECHANICAL CLEANUP, nos pontos 3D (antes do retarget), com medida antes × depois.

Ordem (cada passo resolve o que o anterior estragaria se viesse depois):
 1. tremor: suavização gaussiana por junta, MAIS LEVE no pé que bate perto do contato (o impacto fica seco);
 2. ossos constantes: cada segmento com o comprimento mediano da captura, esquerda = direita (anatomia);
 3. chão: nenhum ponto do pé abaixo de y=0;
 4. pé travado: em cada apoio o pé fica parado no ponto médio do apoio (entrada e saída misturadas em 3 quadros)
    e o joelho é refeito por IK de 2 ossos (coxa e canela com o comprimento certo, joelho no plano original);
 5. limites anatômicos: joelho e cotovelo entre 0° e 155° de flexão, sem hiperextensão;
 6. centro de gravidade (massas segmentares de Winter) e transferência de peso: medidos, não inventados.
Raiz: trajetória do quadril no chão (root motion) e a versão no lugar (in place) = a mesma pose sem o deslocamento.
"""
from __future__ import annotations

import numpy as np

from .v4_reconstrucao import PES

E, D = "E", "D"
# árvore usada para os comprimentos constantes (pai → filho), a partir do meio do quadril
CADEIAS = {
    "perna_E": [23, 25, 27], "perna_D": [24, 26, 28], "braco_E": [11, 13, 15], "braco_D": [12, 14, 16],
}
PE_OSSOS = [(27, 29), (27, 31), (28, 30), (28, 32), (15, 17), (15, 19), (16, 18), (16, 20)]
PARES_SIMETRICOS = [((23, 25), (24, 26)), ((25, 27), (26, 28)), ((11, 13), (12, 14)), ((13, 15), (14, 16)),
                    ((27, 29), (28, 30)), ((27, 31), (28, 32))]
# Winter (2009): fração da massa e posição do centro no segmento (do proximal)
SEGMENTOS = [((11, 13), .028, .436), ((12, 14), .028, .436), ((13, 15), .022, .682), ((14, 16), .022, .682),
             ((23, 25), .100, .433), ((24, 26), .100, .433), ((25, 27), .0465, .433), ((26, 28), .0465, .433),
             ((29, 31), .0145, .5), ((30, 32), .0145, .5)]
TRONCO_MASSA, CABECA_MASSA = 0.497, 0.081


def suavizar(X: np.ndarray, sigma: np.ndarray) -> np.ndarray:
    """Gaussiana com sigma por quadro (n,) — sigma 0 = não mexe."""
    n = len(X)
    out = np.empty_like(X)
    t = np.arange(n)
    for i in range(n):
        s = max(sigma[i], 1e-3)
        w = np.exp(-0.5 * ((t - i) / s) ** 2)
        w[np.abs(t - i) > 3 * s + 1] = 0
        out[i] = np.tensordot(w / w.sum(), X, axes=(0, 0))
    return out


def ik_2_ossos(A: np.ndarray, C: np.ndarray, a: float, b: float, dica: np.ndarray) -> np.ndarray:
    """Joelho B dado quadril A, tornozelo C, comprimentos a (coxa) e b (canela) e a dica de direção do joelho."""
    v = C - A
    d = np.clip(np.linalg.norm(v), abs(a - b) + 1e-4, a + b - 1e-4)
    u = v / (np.linalg.norm(v) + 1e-9)
    cos_a = np.clip((a * a + d * d - b * b) / (2 * a * d), -1, 1)
    p = dica - A
    p = p - (p @ u) * u
    p = p / (np.linalg.norm(p) + 1e-9)
    return A + a * (cos_a * u + np.sqrt(1 - cos_a ** 2) * p)


def angulo(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    """Flexão em b (0° = reto)."""
    u, v = a - b, c - b
    cos = np.sum(u * v, -1) / (np.linalg.norm(u, axis=-1) * np.linalg.norm(v, axis=-1) + 1e-9)
    return 180 - np.degrees(np.arccos(np.clip(cos, -1, 1)))


def detectar_apoios(M: np.ndarray, fps: float, alt: float = 0.05, vel: float = 0.6) -> dict[str, np.ndarray]:
    out = {}
    for lado, (cal, pon, tor) in PES.items():
        pe = M[:, [cal, pon]]
        h = pe[:, :, 1].min(1)
        v = np.r_[0, np.linalg.norm(np.diff(pe.mean(1)[:, [0, 2]], axis=0), axis=1)] * fps
        c = (h < alt) & (v < vel)
        # histerese: segura o apoio 1 quadro a mais se continua baixo
        for i in range(1, len(c)):
            if not c[i] and c[i - 1] and h[i] < alt * 1.5 and v[i] < vel * 1.6:
                c[i] = True
        out[lado] = c
    return out


def medir(M: np.ndarray, fps: float, apoios: dict[str, np.ndarray]) -> dict:
    """Patinação, tremor, penetração e limites — as mesmas contas antes e depois."""
    patina = []
    for lado, (cal, pon, tor) in PES.items():
        c = apoios[lado]
        i = 0
        while i < len(c):
            if c[i]:
                j = i
                while j < len(c) and c[j]:
                    j += 1
                if j - i >= 3:
                    pe = M[i:j, [cal, pon]].mean(1)[:, [0, 2]]
                    patina.append(float(np.linalg.norm(pe - pe[0], axis=1).max()))
                i = j
            else:
                i += 1
    acc = np.linalg.norm(np.diff(M, n=2, axis=0), axis=2) * fps * fps
    pes = M[:, [29, 30, 31, 32], 1]
    joelho = np.r_[angulo(M[:, 23], M[:, 25], M[:, 27]), angulo(M[:, 24], M[:, 26], M[:, 28])]
    cotovelo = np.r_[angulo(M[:, 11], M[:, 13], M[:, 15]), angulo(M[:, 12], M[:, 14], M[:, 16])]
    comp = lambda a, b: np.linalg.norm(M[:, a] - M[:, b], axis=1)
    cv = np.median([comp(a, b).std() / comp(a, b).mean() for a, b in [(23, 25), (25, 27), (24, 26), (26, 28), (11, 13), (13, 15)]])
    return {"patinacao_max_cm": round(max(patina) * 100, 1) if patina else 0.0,
            "patinacao_media_cm": round(float(np.mean(patina)) * 100, 1) if patina else 0.0,
            "tremor_acel_mediana_m_s2": round(float(np.median(acc)), 1),
            "penetracao_max_cm": round(float(max(0, -pes.min())) * 100, 1),
            "joelho_fora_do_limite": int(((joelho < -3) | (joelho > 155)).sum()),
            "cotovelo_fora_do_limite": int(((cotovelo < -3) | (cotovelo > 155)).sum()),
            "variacao_osso": round(float(cv), 4)}


def centro_de_gravidade(M: np.ndarray) -> np.ndarray:
    cg = np.zeros((len(M), 3))
    tot = 0.0
    for (a, b), m, f in SEGMENTOS:
        cg += m * (M[:, a] + f * (M[:, b] - M[:, a]))
        tot += m
    ombro, quad = M[:, [11, 12]].mean(1), M[:, [23, 24]].mean(1)
    cg += TRONCO_MASSA * (quad + 0.5 * (ombro - quad))
    cg += CABECA_MASSA * M[:, [7, 8]].mean(1)
    return cg / (tot + TRONCO_MASSA + CABECA_MASSA)


def limpar(rec: dict, lance: dict, corte: tuple[int, int]) -> dict:
    fps = rec["fps"]
    a, b = corte
    M0 = rec["mundo"][a:b].copy()
    contato = lance["quadro_contato"] - a
    n = len(M0)
    apoios0 = detectar_apoios(M0, fps)
    antes = medir(M0, fps, apoios0)

    # 1) tremor
    M = M0.copy()
    sig = np.full(n, fps * 0.035)
    lado_bate = lance["pe_que_bate"]
    cal, pon, tor = PES[lado_bate]
    perna = [24, 26, 28, 30, 32] if lado_bate == D else [23, 25, 27, 29, 31]
    sig_pe = sig.copy()
    perto = np.abs(np.arange(n) - contato) < fps * 0.08
    sig_pe[perto] = fps * 0.008
    resto = [j for j in range(33) if j not in perna]
    M[:, resto] = suavizar(M0[:, resto], sig)
    M[:, perna] = suavizar(M0[:, perna], sig_pe)

    # 2) ossos constantes e simétricos (refaz cada cadeia a partir da raiz dela, na direção suavizada)
    L = {}
    for (p1, p2), (q1, q2) in PARES_SIMETRICOS:
        m = 0.5 * (np.median(np.linalg.norm(M[:, p1] - M[:, p2], axis=1)) + np.median(np.linalg.norm(M[:, q1] - M[:, q2], axis=1)))
        L[(p1, p2)] = L[(q1, q2)] = m
    for cad in CADEIAS.values():
        for p, f in zip(cad, cad[1:]):
            L.setdefault((p, f), float(np.median(np.linalg.norm(M[:, p] - M[:, f], axis=1))))
    for p, f in PE_OSSOS:
        L.setdefault((p, f), float(np.median(np.linalg.norm(M[:, p] - M[:, f], axis=1))))
    def refazer(p: int, f: int) -> None:
        d = M[:, f] - M[:, p]
        delta = M[:, p] + d / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-9) * L[(p, f)] - M[:, f]
        M[:, f] += delta
        # leva junto os filhos (punho leva a mão, tornozelo leva o pé)
        for pp, ff in PE_OSSOS:
            if pp == f:
                M[:, ff] += delta
    for cad in CADEIAS.values():
        for p, f in zip(cad, cad[1:]):
            refazer(p, f)
    for p, f in PE_OSSOS:
        refazer(p, f)

    # 3) chão
    baixo = M[:, [29, 30, 31, 32], 1].min(1)
    M[:, :, 1] -= np.minimum(baixo, 0)[:, None]

    # 4) pé travado + IK do joelho
    apoios = detectar_apoios(M, fps)
    for lado, (c_, p_, t_) in PES.items():
        quad, joe = (23, 25) if lado == E else (24, 26)
        pontos = [t_, c_, p_]
        c = apoios[lado].copy()
        if lado == lado_bate:
            c[max(0, contato - 2): contato + 3] = False  # o pé que bate nunca está "plantado" no toque
        i = 0
        while i < n:
            if not c[i]:
                i += 1
                continue
            j = i
            while j < n and c[j]:
                j += 1
            if j - i >= 2:
                fixo = M[(i + j) // 2, pontos].copy()
                fixo[:, 1] -= min(0.0, fixo[:, 1].min())
                for k in range(max(0, i - 2), min(n, j + 2)):
                    w = 1.0 if i <= k < j else 1 - min(abs(k - i), abs(k - (j - 1))) / 3
                    alvo = (1 - w) * M[k, pontos] + w * fixo
                    desloc = alvo[0] - M[k, t_]
                    M[k, pontos] = alvo
                    M[k, joe] = ik_2_ossos(M[k, quad], M[k, t_], L[(quad, joe)], L[(joe, t_)], M[k, joe] + 0 * desloc)
            i = j

    # 5) limites anatômicos (joelho/cotovelo): IK refaz com a flexão dentro da faixa
    for quad, joe, tor_ in [(23, 25, 27), (24, 26, 28), (11, 13, 15), (12, 14, 16)]:
        f = angulo(M[:, quad], M[:, joe], M[:, tor_])
        for k in np.where(f > 155)[0]:
            a_, b_ = L[(quad, joe)], L[(joe, tor_)]
            dmin = np.sqrt(a_ ** 2 + b_ ** 2 - 2 * a_ * b_ * np.cos(np.radians(180 - 155)))
            v = M[k, tor_] - M[k, quad]
            M[k, tor_] = M[k, quad] + v / np.linalg.norm(v) * dmin
            M[k, joe] = ik_2_ossos(M[k, quad], M[k, tor_], a_, b_, M[k, joe])

    apoios_f = detectar_apoios(M, fps)
    # medir a patinação nos MESMOS apoios de antes (a comparação é justa)
    depois = medir(M, fps, apoios0)
    depois_proprio = medir(M, fps, apoios_f)

    # 6) centro de gravidade e transferência de peso
    cg = centro_de_gravidade(M)
    apoio_pe = lance["pe_apoio"]
    c_a, p_a, _ = PES[apoio_pe]
    base = M[:, [c_a, p_a]].mean(1)
    so_um = apoios_f[apoio_pe] & ~apoios_f[lado_bate]
    dist_cg = np.linalg.norm((cg - base)[:, [0, 2]], axis=1)
    peso = np.where(apoios_f[E] & apoios_f[D], 0.5, np.where(apoios_f[D], 1.0, np.where(apoios_f[E], 0.0, np.nan)))

    # raiz: quadril no chão
    quadril = M[:, [23, 24]].mean(1)
    traj = quadril.copy()
    traj[:, 1] = 0
    traj[:, [0, 2]] = suavizar(traj[:, [0, 2]], np.full(n, fps * 0.1))
    no_lugar = M - traj[:, None, :] * np.array([1, 0, 1])

    return {"fps": fps, "contato": contato, "mundo": M, "no_lugar": no_lugar, "trajetoria": traj, "apoios": {k: v.tolist() for k, v in apoios_f.items()},
            "comprimentos": {f"{p}-{f}": round(v, 4) for (p, f), v in L.items()},
            "medidas": {"antes": antes, "depois": depois, "depois_apoios_novos": depois_proprio},
            "equilibrio": {"cg_ate_pe_apoio_no_contato_cm": round(float(dist_cg[contato]) * 100, 1),
                           "cg_ate_pe_apoio_so_um_pe_media_cm": round(float(dist_cg[so_um].mean()) * 100, 1) if so_um.any() else None,
                           "peso_no_pe_direito": [None if np.isnan(x) else float(x) for x in peso]},
            "cg": cg}
