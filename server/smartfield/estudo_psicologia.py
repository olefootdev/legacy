#!/usr/bin/env python3
"""
estudo_psicologia.py — a régua da CABEÇA DO JOGADOR (Etapa 7, psicologia.py).
    python3 server/smartfield/estudo_psicologia.py --n 600

Mesmas sementes com a psicologia LIGADA e DESLIGADA (`psicologia: false`). Mede, nas ações das posses (`jogadas`):
  1. NERVOSISMO QUE PASSA: o erro nos 10 primeiros minutos sobe (com > sem) e dos 50' aos 60' não muda (±0,5 pp).
  2. O MOMENTO PÓS-GOL: quem marcou erra menos nos 5 minutos seguintes (com < sem).
  4. NÃO VIRA ATALHO: casa/empate/fora e gols não andam mais que ±2 pp / ±0,15 gol.
  5. DETERMINISMO.
"""
import argparse
import os
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from estudo_tecnico import base  # noqa: E402
from match_simulator import simulate  # noqa: E402
from test_plano_salvo import gol_do_motor  # noqa: E402


def erros(r, filtro):
    """(ações, erradas) nas posses que passam no filtro(posse)."""
    n = e = 0
    for j in r["jogadas"]:
        if not filtro(j):
            continue
        for a in j["acoes"]:
            if a["t"] in ("passe", "drible", "conducao", "lancamento"):
                n += 1
                e += 1 if a.get("ok") == 0 else 0
    return n, e


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=600)
    a = ap.parse_args()
    t0 = time.time()
    acc = {k: [0, 0] for k in ("ini_com", "ini_sem", "meio_com", "meio_sem", "pos_com", "pos_sem")}
    res = {"com": [0, 0, 0, 0.0], "sem": [0, 0, 0, 0.0]}
    for i in range(a.n):
        d = base(i)
        com = simulate(dict(d))
        sem = simulate({**d, "psicologia": False})
        for k, r in (("com", com), ("sem", sem)):
            h, w = r["home_score"], r["away_score"]
            res[k][0 if h > w else 1 if h == w else 2] += 1
            res[k][3] += h + w
            for nome, filtro in (("ini", lambda j: j["m"] <= 10), ("meio", lambda j: 50 <= j["m"] <= 60)):
                n, e = erros(r, filtro)
                acc[f"{nome}_{k}"][0] += n
                acc[f"{nome}_{k}"][1] += e
            # depois de cada gol (da partida COM), o time que marcou nos 5 minutos seguintes
            for g in (x for x in com["events"] if gol_do_motor(x)):
                lado = "h" if g["kind"].endswith("_home") else "a"
                m = g["minute"]
                n, e = erros(r, lambda j: j["lado"] == lado and m < j["m"] <= m + 5)
                acc[f"pos_{k}"][0] += n
                acc[f"pos_{k}"][1] += e
    pct = lambda x: 100.0 * x[1] / max(1, x[0])  # noqa: E731
    ok = []
    print(f"PSICOLOGIA — {a.n} partidas, com × sem ({time.time() - t0:.0f} s)")
    ini = pct(acc["ini_com"]) - pct(acc["ini_sem"])
    meio = pct(acc["meio_com"]) - pct(acc["meio_sem"])
    print(f"  1 erro nos 10 primeiros: {pct(acc['ini_com']):.2f}% com × {pct(acc['ini_sem']):.2f}% sem (Δ {ini:+.2f} pp, meta > 0) · "
          f"dos 50' aos 60': Δ {meio:+.2f} pp (meta ±0,5)")
    ok.append(ini > 0 and abs(meio) <= 0.5)
    pos = pct(acc["pos_com"]) - pct(acc["pos_sem"])
    print(f"  2 quem marcou, 5' seguintes: erro {pct(acc['pos_com']):.2f}% com × {pct(acc['pos_sem']):.2f}% sem (Δ {pos:+.2f} pp, meta < 0)")
    ok.append(pos < 0)
    c, s = res["com"], res["sem"]
    n = a.n
    p = lambda x: 100.0 * x / n  # noqa: E731
    dc, de, df, dg = p(c[0]) - p(s[0]), p(c[1]) - p(s[1]), p(c[2]) - p(s[2]), (c[3] - s[3]) / n
    print(f"  4 casa/empate/fora com: {p(c[0]):.1f}/{p(c[1]):.1f}/{p(c[2]):.1f}%  sem: {p(s[0]):.1f}/{p(s[1]):.1f}/{p(s[2]):.1f}% · gols {c[3] / n:.2f} × {s[3] / n:.2f} "
          f"(Δ {dc:+.1f}/{de:+.1f}/{df:+.1f} pp, {dg:+.2f}; meta ±2 pp, ±0,15)")
    ok.append(max(abs(dc), abs(de), abs(df)) <= 2 and abs(dg) <= 0.15)
    d = base(7)
    det = simulate(dict(d))["events"] == simulate(dict(d))["events"]
    print(f"  5 determinismo: {'ok' if det else 'FALHOU'}")
    ok.append(det)
    print("🟢 passou" if all(ok) else f"🔴 {ok.count(False)} item(ns) reprovado(s)")
    sys.exit(0 if all(ok) else 1)


if __name__ == "__main__":
    main()
