"""ETAPA 1b — DETECTOR DE PASSE (depois do olheiro rodar o jogo inteiro).

O olheiro acha planos fechados de corpo inteiro. Aqui cada um é revisto em ~8 quadros/s procurando o PASSE: a bola
está no pé do jogador e, em menos de 0,6 s, se afasta mais de uma altura de corpo (medido na imagem em relação ao
próprio jogador, então a câmera que acompanha não engana). Condução (bola que vai e volta) e drible (bola que
fica perto) não passam.

Uso: python -m olefoot_motion.passes <jogo> [--entrada candidatos_inteiro.json] [--max 400]
Saída: TRABALHO/<jogo>/passes.json  (lista de lances: tempo do toque, altura do jogador, velocidade da bola)
"""
from __future__ import annotations

import argparse
import time

import numpy as np

from .comum import JOGOS, TRABALHO, Detector, Video, gravar_json, ler_json, s_para_tempo
from .v1_olheiro import corte_de_cena

FPS_REVISTA = 8.0
ANTES, DEPOIS = 1.5, 2.5  # s em volta do trecho achado
PERTO = 0.30  # bola a ≤ 0.30 altura de corpo dos pés = no pé
LONGE = 1.0  # bola a ≥ 1 altura de corpo dos pés = saiu
JANELA_SAIDA = 0.6  # s


def _iou(a, b) -> float:
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    i = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i + 1e-9)


def _rel_pes(c, b) -> np.ndarray:
    """Bola em relação aos pés, em alturas de corpo. Na horizontal conta só o que passa da caixa (o pé que bate
    sai para o lado); na vertical, a partir da linha dos pés."""
    h = c[3] - c[1]
    bx, by = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
    dx = c[0] - bx if bx < c[0] else (bx - c[2] if bx > c[2] else 0.0)
    return np.array([dx, by - c[3]]) / h


def rever(v: Video, det: Detector, ini: float, fim: float) -> list[dict]:
    passo = max(1, round(v.fps / FPS_REVISTA))
    q0, q1 = int(max(0, ini - ANTES) * v.fps), min(v.n, int((fim + DEPOIS) * v.fps))
    meio = int((ini + 0.2) * v.fps)
    serie, cena, anterior = [], 0, None
    for i, img in v.quadros(q0, q1, passo):
        if corte_de_cena(anterior, img):
            cena += 1
        anterior = img
        ds = det(img)
        serie.append({"q": i, "cena": cena, "p": [d.caixa for d in ds if d.classe == Detector.PESSOA],
                      "b": [(d.caixa, d.nota) for d in ds if d.classe == Detector.BOLA], "H": img.shape[0]})
    if not serie:
        return []
    # só a cena em que o olheiro viu o plano fechado
    alvo = min(serie, key=lambda s: abs(s["q"] - meio))["cena"]
    serie = [s for s in serie if s["cena"] == alvo]
    # segue o jogador principal: o maior no quadro do meio, depois por sobreposição
    k0 = min(range(len(serie)), key=lambda k: abs(serie[k]["q"] - meio))
    if not serie[k0]["p"]:
        return []
    caixa = max(serie[k0]["p"], key=lambda c: c[3] - c[1])
    jog = [None] * len(serie)
    jog[k0] = caixa
    for ordem in (range(k0 + 1, len(serie)), range(k0 - 1, -1, -1)):
        c = caixa
        for k in ordem:
            cand = [(p, _iou(c, p)) for p in serie[k]["p"]]
            cand = [x for x in cand if x[1] > 0.3]
            if cand:
                c = max(cand, key=lambda x: x[1])[0]
                jog[k] = c
    # bola em coordenadas do jogador: (bola - pés) / altura
    rel = []
    for s, c in zip(serie, jog):
        if c is None or not s["b"]:
            rel.append(None)
            continue
        rel.append(min((_rel_pes(c, bn[0]) for bn in s["b"]), key=lambda r: np.linalg.norm(r)))
    eventos = []
    n_janela = max(2, int(JANELA_SAIDA * FPS_REVISTA))
    k = 0
    while k < len(serie):
        r = rel[k]
        if r is None or np.linalg.norm(r) > PERTO:
            k += 1
            continue
        # último quadro com a bola no pé antes de ela sair
        fim_k, j = None, k + 1
        while j < len(serie) and j - k <= n_janela:
            if rel[j] is not None and np.linalg.norm(rel[j]) <= PERTO:
                k = j  # a bola ainda está no pé: a janela de saída recomeça daqui
            elif rel[j] is not None and np.linalg.norm(rel[j]) >= LONGE:
                fim_k = j
                break
            j += 1
        if fim_k is None:
            k = j
            continue
        # a bola não pode voltar para o pé logo depois (condução)
        volta = any(rel[j] is not None and np.linalg.norm(rel[j]) <= PERTO for j in range(fim_k + 1, min(len(serie), fim_k + 1 + n_janela)))
        c = jog[k]
        h = (c[3] - c[1]) / serie[k]["H"]
        dt = (serie[fim_k]["q"] - serie[k]["q"]) / v.fps
        vel = float(np.linalg.norm(rel[fim_k] - rel[k]) / max(dt, 1e-3))  # alturas de corpo por segundo
        visto = sum(1 for x in jog if x is not None) / len(jog)
        if not volta:
            eventos.append({"s_toque": round(serie[k]["q"] / v.fps, 2), "tempo": s_para_tempo(serie[k]["q"] / v.fps),
                            "alt": round(float(h), 3), "vel_bola_alturas_s": round(vel, 2),
                            "direcao_bola": [round(float(x), 2) for x in (rel[fim_k] - rel[k])],
                            "caixa": [round(float(x)) for x in c], "jogador_seguido": round(visto, 2),
                            "cena_s": [round(serie[0]["q"] / v.fps, 2), round(serie[-1]["q"] / v.fps, 2)]})
        k = fim_k + 1
    return eventos


def varrer_passes(jogo: str, entrada: str = "candidatos_inteiro.json", maximo: int = 400) -> dict:
    cand = ler_json(TRABALHO / jogo / entrada)["trechos"]
    cand = sorted(cand, key=lambda t: (-t["bola"], -t["nota"]))[:maximo]
    v = Video(JOGOS / jogo / "video.mp4")
    det = Detector()
    t0, eventos, vistos = time.time(), [], set()
    for n, t in enumerate(sorted(cand, key=lambda t: t["ini"])):
        for e in rever(v, det, t["ini"], t["fim"]):
            chave = round(e["s_toque"])
            if chave not in vistos:
                vistos.add(chave)
                eventos.append(e)
        if (n + 1) % 20 == 0:
            print(f"  {n + 1}/{len(cand)} trechos  {len(eventos)} passes  {(time.time() - t0) / (n + 1):.1f} s/trecho", flush=True)
    # nota: jogador grande, bola saindo firme mas não chute (chute sai a > ~12 alturas/s), jogador seguido o tempo todo
    for e in eventos:
        e["nota"] = round(min(e["alt"], 0.7) / 0.7 * 0.5 + (1 - min(abs(e["vel_bola_alturas_s"] - 5) / 7, 1)) * 0.3 + e["jogador_seguido"] * 0.2, 3)
    eventos.sort(key=lambda e: -e["nota"])
    res = {"jogo": jogo, "trechos_revistos": len(cand), "seg": round(time.time() - t0), "passes": eventos}
    gravar_json(TRABALHO / jogo / "passes.json", res)
    return res


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("jogo")
    ap.add_argument("--entrada", default="candidatos_inteiro.json")
    ap.add_argument("--max", type=int, default=400)
    a = ap.parse_args()
    r = varrer_passes(a.jogo, a.entrada, a.max)
    print(f"{len(r['passes'])} passes em {r['trechos_revistos']} trechos ({r['seg']} s)")
    for e in r["passes"][:15]:
        print(f"  {e['tempo']}  alt {e['alt']}  bola {e['vel_bola_alturas_s']} alt/s  nota {e['nota']}")
