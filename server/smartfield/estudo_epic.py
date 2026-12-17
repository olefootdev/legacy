"""OLEFOOT-EPIC-LAYER — a régua: quantas vezes por partida cada família de jogada chega ao terço final.

A coluna "real" vem das partidas assistidas quadro a quadro (docs/match-engine/EPIC-LAYER.md); é contagem de quem
assistiu, com quase metade dos lances em confiança baixa: serve de direção e ordem de grandeza, não de meta exata.

  python estudo_epic.py --n 200          (OLEFOOT_EPIC=0 = o motor sem a camada)
"""
from __future__ import annotations

import argparse
import collections
from typing import Any, Dict, List

from match_simulator import simulate
from test_motor_posses import entrada

# lances por partida nas 6 partidas completas (530 lances; a de melhores momentos fica fora da contagem)
REAL: Dict[str, float] = {
    "escanteio_area": 9.5, "escanteio_curto": 1.3, "falta_na_area": 9.2, "falta_direta": 2.7, "lateral_na_area": 1.3,
    "corta_pra_dentro": 2.8, "linha_de_fundo_rasteiro": 8.7, "cruzamento_alto": 6.8, "nas_costas": 9.0, "tabela": 2.6,
    "conduz_e_dribla": 13.9, "conduz": 16.3, "chute_de_fora": 1.0, "toque_curto": 1.6,
}
X, Z = 105.0, 68.0


def familia(j: Dict[str, Any]) -> str | None:
    """A mesma regra usada nas anotações das partidas reais, lida nas ações do motor. None = não chegou ao terço final."""
    casa = j["lado"] == "h"
    acs: List[Dict[str, Any]] = [a for a in j["acoes"] if a["t"] not in ("falta", "desarme", "desvio")]
    if not acs:
        return None
    xs = [a["x"] if casa else X - a["x"] for a in acs]
    if max(xs) < 70.0:
        return None
    ts = {a["t"] for a in acs}
    st = {a.get("st") for a in acs}
    if j["inicio"] == "escanteio":
        return "escanteio_curto" if "curto" in st else "escanteio_area"
    if j["inicio"] == "falta" and acs[0]["t"] == "cobranca_falta":
        return "falta_direta"
    if j["inicio"] == "falta" and acs[0]["t"] == "cruzamento":
        return "falta_na_area"
    if j["inicio"] == "lateral" and acs[0]["t"] == "cruzamento":
        return "lateral_na_area"
    for a, b in zip(acs, acs[1:]):
        if b["t"] in ("conducao", "drible") and b.get("ok", 1):
            xb = b["x"] if casa else X - b["x"]
            if xb >= 62 and abs(a["z"] - Z / 2) > 13 and abs(a["z"] - Z / 2) - abs(b["z"] - Z / 2) >= 5:
                return "corta_pra_dentro"
    if "atras" in st or "rasteiro" in st:
        return "linha_de_fundo_rasteiro"
    if "cruzamento" in ts:
        return "cruzamento_alto"
    if "enfiada" in st or any(a["t"] == "lancamento" and a.get("st") != "inversao" and x >= 70 for a, x in zip(acs, xs)):
        return "nas_costas"
    if "tabela" in st:
        return "tabela"
    if "drible" in ts:
        return "conduz_e_dribla"
    if "conducao" in ts:
        return "conduz"
    if "chute" in ts:
        return "chute_de_fora"
    return "toque_curto"


def medir(n: int, off: int = 0) -> Dict[str, Any]:
    fam: collections.Counter = collections.Counter()
    gols: collections.Counter = collections.Counter()
    eps: collections.Counter = collections.Counter()
    fim_ep: Dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    tot: collections.Counter = collections.Counter()
    for i in range(off, off + n):
        r = simulate(entrada(i))
        for j in r["jogadas"]:
            f = familia(j)
            if f:
                fam[f] += 1
                gols[f] += j["fim"] == "gol"
            if j.get("ep"):
                eps[j["ep"]] += 1
                fim_ep[j["ep"]][j["fim"]] += 1
                tot["completas"] += bool(j.get("epok"))
            for a in j["acoes"]:
                tot[a["t"]] += 1
        tot["gols"] += r["home_score"] + r["away_score"]
    return {"fam": fam, "gols": gols, "eps": eps, "fim_ep": fim_ep, "tot": tot, "n": n}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=200)
    n = ap.parse_args().n
    m = medir(n)
    print(f"OLEFOOT-EPIC-LAYER — {n} partidas\n{'família':<26}{'motor':>7}{'real':>7}   gols em 100")
    for k, real in REAL.items():
        v = m["fam"][k] / n
        print(f"{k:<26}{v:>7.1f}{real:>7.1f}   {100 * m['gols'][k] / max(1, m['fam'][k]):.1f}")
    print(f"{'TOTAL no terço final':<26}{sum(m['fam'].values()) / n:>7.1f}{sum(REAL.values()):>7.1f}")
    t = m["tot"]
    print("por partida:", {k: round(t[k] / n, 1) for k in ("gols", "chute", "cabeceio", "cruzamento", "escanteio", "cobranca_falta", "drible", "conducao", "passe", "lancamento", "falta")})
    if m["eps"]:
        print(f"jogadas da biblioteca: {sum(m['eps'].values()) / n:.1f} por partida, {100 * t['completas'] / sum(m['eps'].values()):.0f}% até o último passo")
        for k, v in m["eps"].most_common():
            print(f"  {k:<26}{v / n:>6.1f}   {dict(m['fim_ep'][k].most_common(5))}")


if __name__ == "__main__":
    main()
