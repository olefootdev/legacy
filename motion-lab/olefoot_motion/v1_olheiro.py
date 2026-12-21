"""ETAPA 1 — VIDEO INTELLIGENCE ("o olheiro").

Varre um jogo do olefoot-epic (o mesmo acervo que a gente assiste e anota em lances.jsonl) e acha os PLANOS
FECHADOS em que um jogador aparece de corpo inteiro, grande, com a bola perto dos pés — o único tipo de imagem de
TV que serve para capturar movimento. A câmera aberta de transmissão (jogador com ~60 px) não serve: a pose sai
chutada. Cada trecho recebe uma nota e, se cair perto de um lance anotado, a etiqueta do lance (ex.: passe_curto).

Uso: python -m olefoot_motion.v1_olheiro <jogo> [--fps 1] [--de 00:00:00] [--ate 01:40:00]
     jogo inteiro, ralo: --fps 0.5 --min-amostras 1 --saida candidatos_inteiro.json (depois: olefoot_motion.passes)
Saída: TRABALHO/<jogo>/candidatos.json
"""
from __future__ import annotations

import argparse
import time

import cv2
import numpy as np

from .comum import JOGOS, TRABALHO, Detector, Video, gravar_json, s_para_tempo, tempo_para_s

ALTURA_MIN = 0.38  # o jogador ocupa ≥ 38% da altura do quadro
MARGEM = 0.01  # a caixa não encosta na borda (corpo inteiro)


def medir_quadro(det: Detector, img: np.ndarray) -> dict:
    H, W = img.shape[:2]
    ds = det(img)
    pessoas = [d for d in ds if d.classe == Detector.PESSOA]
    bolas = [d for d in ds if d.classe == Detector.BOLA]
    if not pessoas:
        return {"ok": False}
    p = max(pessoas, key=lambda d: d.caixa[3] - d.caixa[1])
    x1, y1, x2, y2 = p.caixa
    alt = (y2 - y1) / H
    # corpo inteiro: não encosta na borda e tem proporção de gente em pé (rosto em close não passa)
    inteiro = (y2 - y1) > 1.6 * (x2 - x1) * 0.8 and x1 > MARGEM * W and x2 < (1 - MARGEM) * W and y1 > MARGEM * H and y2 < (1 - MARGEM) * H
    # bola perto dos pés: centro da bola dentro de 1 altura de corpo abaixo da cintura e ao lado
    perto = False
    for b in bolas:
        bx, by = (b.caixa[:2] + b.caixa[2:]) / 2
        if abs(bx - (x1 + x2) / 2) < (y2 - y1) * 0.9 and y1 + (y2 - y1) * 0.55 < by < y2 + (y2 - y1) * 0.25:
            perto = True
    # quantos outros jogadores "grandes" disputam o quadro (oclusão)
    rivais = sum(1 for d in pessoas if d is not p and (d.caixa[3] - d.caixa[1]) / H > alt * 0.6)
    return {"ok": True, "alt": round(float(alt), 3), "inteiro": bool(inteiro), "bola": perto, "rivais": rivais,
            "caixa": [round(float(v)) for v in p.caixa], "nota_det": round(p.nota, 2)}


def corte_de_cena(a: np.ndarray | None, b: np.ndarray) -> bool:
    if a is None:
        return True
    ha = cv2.calcHist([cv2.cvtColor(a, cv2.COLOR_BGR2HSV)], [0, 1], None, [16, 16], [0, 180, 0, 256])
    hb = cv2.calcHist([cv2.cvtColor(b, cv2.COLOR_BGR2HSV)], [0, 1], None, [16, 16], [0, 180, 0, 256])
    return cv2.compareHist(cv2.normalize(ha, ha), cv2.normalize(hb, hb), cv2.HISTCMP_CORREL) < 0.6


def janelas_de_gol(jogo: str, antes: float = 5, depois: float = 110) -> list[tuple[float, float]]:
    """Os replays da TV vêm logo depois do gol: é lá que o passe decisivo aparece de perto e em câmera lenta."""
    js = sorted((l["s"] - antes, l["s"] + depois) for l in _lances(jogo) if l.get("desfecho") == "gol")
    out: list[tuple[float, float]] = []
    for a, b in js:
        if out and a <= out[-1][1]:
            out[-1] = (out[-1][0], max(out[-1][1], b))
        else:
            out.append((a, b))
    return out


def varrer(jogo: str, fps_amostra: float = 1.0, de: str | None = None, ate: str | None = None, so_gols: bool = False,
           min_amostras: int = 2, saida_nome: str = "candidatos.json") -> dict:
    v = Video(JOGOS / jogo / "video.mp4")
    det = Detector()
    passo = max(1, round(v.fps / fps_amostra))
    if so_gols:
        faixas = [(int(max(0, a) * v.fps), min(v.n, int(b * v.fps))) for a, b in janelas_de_gol(jogo)]
    else:
        faixas = [(int(tempo_para_s(de) * v.fps) if de else 0, min(v.n, int(tempo_para_s(ate) * v.fps)) if ate else v.n)]
    amostras, anterior, cena = [], None, 0
    t0 = time.time()
    gerador = (x for i0, i1 in faixas for x in v.quadros(i0, i1, passo))
    for i, img in gerador:
        if corte_de_cena(anterior, img):
            cena += 1
        anterior = img
        m = medir_quadro(det, img)
        m.update(q=i, s=round(i / v.fps, 2), cena=cena)
        amostras.append(m)
        if len(amostras) % 200 == 0:
            el = time.time() - t0
            print(f"  {s_para_tempo(i / v.fps)}  {len(amostras)} amostras  {el / len(amostras) * 1000:.0f} ms/amostra", flush=True)
    # junta amostras boas e seguidas da mesma cena num trecho
    boas = lambda a: a["ok"] and a["alt"] >= ALTURA_MIN and a["inteiro"]
    trechos, atual = [], []
    for a in amostras:
        if boas(a) and (not atual or (a["cena"] == atual[-1]["cena"] and a["q"] - atual[-1]["q"] <= passo)):
            atual.append(a)
            continue
        if len(atual) >= min_amostras:
            trechos.append(atual)
        atual = [a] if boas(a) else []
    if len(atual) >= min_amostras:
        trechos.append(atual)
    lances = _lances(jogo)
    saida = []
    for t in trechos:
        ini, fim = t[0]["s"], t[-1]["s"] + 1 / fps_amostra
        bola = sum(a["bola"] for a in t) / len(t)
        alt = float(np.mean([a["alt"] for a in t]))
        rivais = float(np.mean([a["rivais"] for a in t]))
        dur = fim - ini
        nota = round(min(dur, 4) / 4 * 0.3 + bola * 0.35 + min(alt, 0.8) / 0.8 * 0.25 + (1 - min(rivais, 2) / 2) * 0.1, 3)
        perto = [l for l in lances if -20 <= ini - l["s"] <= 90]  # o replay vem logo depois do lance
        saida.append({"ini": round(ini, 2), "fim": round(fim, 2), "tempo": s_para_tempo(ini), "dur": round(dur, 1),
                      "alt_media": round(alt, 3), "bola": round(bola, 2), "rivais": round(rivais, 2), "nota": nota,
                      "caixa_ini": t[0]["caixa"], "lances": [{"tempo": l["tempo_video"], "acoes": l.get("acoes", [])} for l in perto]})
    saida.sort(key=lambda x: -x["nota"])
    res = {"jogo": jogo, "fps_video": v.fps, "res": [v.w, v.h], "amostras": len(amostras),
           "seg_por_amostra": round((time.time() - t0) / max(1, len(amostras)), 3), "trechos": saida}
    gravar_json(TRABALHO / jogo / saida_nome, res)
    return res


def _lances(jogo: str) -> list[dict]:
    import json

    f = JOGOS / jogo / "lances.jsonl"
    if not f.exists():
        return []
    out = []
    for linha in f.read_text(encoding="utf-8").splitlines():
        try:
            l = json.loads(linha)
            l["s"] = tempo_para_s(l["tempo_video"])
            out.append(l)
        except Exception:
            pass
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("jogo")
    ap.add_argument("--fps", type=float, default=1.0)
    ap.add_argument("--de")
    ap.add_argument("--ate")
    ap.add_argument("--so-gols", action="store_true", help="só os replays depois de cada gol anotado")
    ap.add_argument("--min-amostras", type=int, default=2, help="1 = aceita plano fechado visto numa amostra só (varredura rala)")
    ap.add_argument("--saida", default="candidatos.json")
    a = ap.parse_args()
    r = varrer(a.jogo, a.fps, a.de, a.ate, a.so_gols, a.min_amostras, a.saida)
    print(f"{len(r['trechos'])} trechos de plano fechado; {r['seg_por_amostra']} s/amostra")
    for t in r["trechos"][:15]:
        print(f"  {t['tempo']}  {t['dur']:>4}s  alt {t['alt_media']}  bola {t['bola']}  nota {t['nota']}  {[l['acoes'][:3] for l in t['lances']][:2]}")
