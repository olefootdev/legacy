"""ESTUDO — DECISÃO COM ESPAÇO (25/11): o portador enxerga onde a marcação está frouxa?

Roda as mesmas partidas com a visão DESLIGADA (os `espaco_*` em zero = o sorteio de antes) e LIGADA,
e mostra o que mudou na decisão e no jogo.

    python3 server/smartfield/estudo_espaco.py --n 400
"""
import argparse
import copy
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import motor_posses  # noqa: E402
from match_simulator import simulate  # noqa: E402
from test_cadeia_lances import entrada  # noqa: E402

CHAVES = ("espaco_passe", "espaco_conducao", "espaco_chute", "espaco_receptor", "espaco_diagonal")


def rodar(n: int):
    s = {"gols": 0, "chutes": 0, "no_alvo": 0, "escolha": 0, "no_espaco": 0, "passes": 0, "passes_ok": 0, "frente": 0, "diag": 0,
         "cond": 0, "cond_ok": 0, "xg": 0.0, "posses": 0, "terco": 0}
    for i in range(n):
        p = simulate(copy.deepcopy(entrada(i)))
        s["gols"] += p["home_score"] + p["away_score"]
        ts = p["team_stats"]
        s["chutes"] += ts["home"]["shots"] + ts["away"]["shots"]
        s["no_alvo"] += 0
        s["xg"] += ts["home"]["xg"] + ts["away"]["xg"]
        s["escolha"] += p["posses"]["passes_com_escolha"]
        s["no_espaco"] += p["posses"]["passes_no_espaco"]
        s["posses"] += p["posses"]["home"] + p["posses"]["away"]
        for j in p.get("jogadas") or []:
            for a in j.get("acoes") or []:
                if a.get("t") in ("passe", "lancamento"):
                    s["passes"] += 1
                    s["passes_ok"] += 0 if a.get("ok") == 0 else 1
                if a.get("t") == "conducao":
                    s["cond"] += 1
                    s["cond_ok"] += 0 if a.get("ok") == 0 else 1
    return s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=400)
    n = ap.parse_args().n
    ligado = {k: motor_posses.CAL[k] for k in CHAVES}
    for k in CHAVES:
        motor_posses.CAL[k] = 0.0
    antes = rodar(n)
    motor_posses.CAL.update(ligado)
    depois = rodar(n)

    def linha(nome, f, fmt="{:.2f}"):
        print(f"{nome:<46}{fmt.format(f(antes)):>9}{fmt.format(f(depois)):>9}")

    print(f"\n{n} partidas{'':<36}{'sem ver':>9}{'vendo':>9}")
    linha("passe que foi pra célula mais livre (%)", lambda s: 100 * s["no_espaco"] / max(1, s["escolha"]), "{:.1f}")
    linha("passes certos (%)", lambda s: 100 * s["passes_ok"] / max(1, s["passes"]), "{:.1f}")
    linha("passes na tela por partida", lambda s: s["passes"] / n, "{:.1f}")
    linha("conduções certas (%)", lambda s: 100 * s["cond_ok"] / max(1, s["cond"]), "{:.1f}")
    linha("conduções por partida", lambda s: s["cond"] / n, "{:.1f}")
    linha("chutes por partida", lambda s: s["chutes"] / n)
    linha("xG por chute", lambda s: s["xg"] / max(1, s["chutes"]), "{:.3f}")
    linha("gols por partida", lambda s: s["gols"] / n)


if __name__ == "__main__":
    main()
