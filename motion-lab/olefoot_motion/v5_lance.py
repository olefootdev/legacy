"""ETAPA 5 — classifica o gesto e acha o quadro do contato com a bola.

- Pé que bate: o de maior pico de velocidade no gramado.
- Contato: o quadro, perto do pico, em que a bola (detectada na etapa 2, no referencial estabilizado) está mais
  perto daquele pé e depois dispara. Sem bola visível: o pico de velocidade do pé (marca com confiança menor).
- Chapa × peito do pé: no contato, o eixo do pé (calcanhar → ponta) fica quase PERPENDICULAR ao balanço da perna
  e com a ponta virada para fora; no chute de peito do pé ele fica alinhado ao balanço.
- Passe × chute: velocidade da bola logo depois do toque (passe curto < ~18 m/s).
"""
from __future__ import annotations

import numpy as np

from .v4_reconstrucao import PES, QUADRIL_D, QUADRIL_E, aplicar_H


def analisar(rec: dict, rastreio: dict) -> dict:
    fps = rec["fps"]
    M = rec["mundo"]
    n = len(M)
    vel = {}
    for lado, (cal, pon, tor) in PES.items():
        pe = M[:, [cal, pon, tor]].mean(1)
        v = np.r_[[np.zeros(3)], np.diff(pe, axis=0)] * fps
        vel[lado] = v
    pico = {lado: np.linalg.norm(v[:, [0, 2]], axis=1) for lado, v in vel.items()}
    lado = max(pico, key=lambda k: pico[k].max())
    i_pico = int(pico[lado].argmax())
    cal, pon, tor = PES[lado]
    # bola no referencial estabilizado
    por_q = {f["q"]: f for f in rastreio["quadros"]}
    bola = np.full((n, 2), np.nan)
    for i, q in enumerate(rec["q"]):
        f = por_q.get(q)
        if f and f["bolas"]:
            pe2 = rec["p2"][i, [cal, pon]].mean(0)
            b = min(f["bolas"], key=lambda b: np.linalg.norm((np.array(b["caixa"][:2]) + b["caixa"][2:]) / 2 - pe2))
            c = (np.array(b["caixa"][:2]) + np.array(b["caixa"][2:])) / 2
            bola[i] = aplicar_H(np.array(f["H"]), c[None])[0]
    pe_est = rec["p2_estavel"][:, [cal, pon]].mean(1)
    dist = np.linalg.norm(bola - pe_est, axis=1) / rec["escala"]  # metros
    contato, fonte = i_pico, "pico_do_pe"
    # contato = a SAÍDA da bola: entre a última detecção com a bola parada perto do pé e a primeira com ela rápida
    det_i = [i for i in range(max(0, i_pico - int(fps * 0.35)), min(n, i_pico + int(fps * 0.3))) if not np.isnan(bola[i, 0])]
    for a_, b_ in zip(det_i, det_i[1:]):
        v_ab = np.linalg.norm(bola[b_] - bola[a_]) / rec["escala"][a_] / ((b_ - a_) / fps)
        if v_ab > 3.0 and dist[a_] < 0.8:
            contato, fonte = (a_ + b_ + 1) // 2, "bola"
            break
    else:
        cand = [i for i in det_i if abs(i - i_pico) <= fps * 0.15]
        if len(cand) >= 2:
            i_min = min(cand, key=lambda i: dist[i])
            if dist[i_min] < 0.45:
                contato, fonte = i_min, "bola_perto"
    # velocidade da bola depois do toque (m/s)
    # (a bola borrada logo depois do chute some do detector: procura até 0,4 s e mede da última posição parada)
    depois = [i for i in range(contato + 1, min(n, contato + int(fps * 0.4))) if not np.isnan(bola[i, 0])]
    antes_i = [i for i in range(max(0, contato - int(fps * 0.2)), contato + 1) if not np.isnan(bola[i, 0])]
    v_bola = None
    if depois and antes_i:
        i0 = antes_i[-1]
        d = np.linalg.norm(bola[depois[-1]] - bola[i0]) / rec["escala"][i0]
        v_bola = float(d / ((depois[-1] - i0) / fps))
    # orientação do pé no contato
    # pé no instante do toque: média dos 3 quadros antes do contato (depois dele o pé já começa a girar de volta)
    eixo = (M[max(0, contato - 3): contato + 1, pon] - M[max(0, contato - 3): contato + 1, cal]).mean(0)[[0, 2]]
    balanco = vel[lado][max(0, contato - 3): contato + 1].mean(0)[[0, 2]]
    cosang = abs(eixo @ balanco) / (np.linalg.norm(eixo) * np.linalg.norm(balanco) + 1e-9)
    ang = float(np.degrees(np.arccos(np.clip(cosang, 0, 1))))
    # ponta virada para fora: lado da ponta em relação ao balanço = lado do pé que bate
    direita = (M[contato, QUADRIL_D] - M[contato, QUADRIL_E])[[0, 2]]
    cruz = balanco[0] * eixo[1] - balanco[1] * eixo[0]
    lat = balanco[0] * direita[1] - balanco[1] * direita[0]
    para_fora = bool(np.sign(cruz) == np.sign(lat)) if lado == "D" else bool(np.sign(cruz) != np.sign(lat))
    # pé de apoio no contato
    apoio = "E" if lado == "D" else "D"
    plantado = bool(any(rec["contato"][apoio][max(0, contato - int(fps * 0.07)): contato + 1]))
    # chapa = pé aberto + ponta para fora + bola vista no toque + apoio plantado + bola saindo (senão é condução/drible)
    bola_saiu = v_bola is not None and v_bola > 2.5
    # câmera de lado: o balanço corre no plano da imagem e a abertura do pé fica na PROFUNDIDADE — justamente o eixo
    # que uma câmera só não resolve. Aí vale o ângulo pé × balanço (≥ 60°), sem exigir o lado da ponta.
    vista_lateral = abs(balanco[0]) > 2.0 * abs(balanco[1])
    chapa = ang >= 50 and (para_fora or (vista_lateral and ang >= 60)) and fonte == "bola" and plantado and bola_saiu
    if chapa:
        tipo = "passe_chapa"
    elif ang < 35 and fonte == "bola" and bola_saiu:
        tipo = "chute_peito_pe"
    elif fonte != "bola" and pico[lado].max() > 6:
        tipo = "conducao_ou_corrida"
    else:
        tipo = "toque_indefinido"
    if v_bola is not None and v_bola > 18:
        tipo = tipo.replace("passe", "chute")
    nota = (0.4 if fonte == "bola" else 0.15) + (0.35 if chapa else 0) + (0.25 if plantado else 0)
    return {"pe_que_bate": lado, "pe_apoio": apoio, "apoio_plantado_no_contato": plantado, "quadro_contato": contato,
            "fonte_contato": fonte, "pico_vel_pe_m_s": round(float(pico[lado].max()), 2), "vel_bola_m_s": None if v_bola is None else round(v_bola, 1),
            "angulo_pe_balanco_graus": round(ang, 1), "ponta_para_fora": para_fora, "vista_lateral": bool(vista_lateral), "tipo": tipo, "nota_classificacao": round(nota, 2)}


def recortar(rec: dict, lance: dict, antes: float = 0.9, depois: float = 0.7) -> tuple[int, int]:
    fps = rec["fps"]
    c = lance["quadro_contato"]
    return max(0, c - int(antes * fps)), min(len(rec["mundo"]), c + int(depois * fps) + 1)
