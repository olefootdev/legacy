#!/usr/bin/env python3
"""
estudo_psicologia.py — a régua da CABEÇA DO JOGADOR (Etapa 7, psicologia.py).
    python3 server/smartfield/estudo_psicologia.py --n 600

Mesmas sementes com a psicologia LIGADA e DESLIGADA (`psicologia: false`). Mede, nas ações das posses (`jogadas`):
  1. NERVOSISMO QUE PASSA: o erro nos 10 primeiros minutos sobe (com > sem) e dos 50' aos 60' não muda (±0,5 pp).
  2. O MOMENTO PÓS-GOL: quem marcou erra menos nos 5 minutos seguintes (com < sem).
  4. NÃO VIRA ATALHO: casa/empate/fora e gols não andam mais que ±2 pp / ±0,15 gol.
  5. DETERMINISMO.
  6. O LÍDER (F7 inovar 3): o time com líder em campo que sofreu o gol erra menos nos 5' seguintes (com < sem personalidade).
  7. O ESQUENTADO: quem tem fair play ≤ 40 derruba mais nos 10' depois do gol sofrido (com > sem) — e fora dessa janela, igual.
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
import psicologia  # noqa: E402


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
    res = {"com": [0, 0, 0, 0.0], "sem": [0, 0, 0, 0.0], "semp": [0, 0, 0, 0.0]}
    lid = {"com": [0, 0], "semp": [0, 0]}
    qte = {"com": [0, 0], "semp": [0, 0]}  # [faltas na janela, faltas fora dela] dos esquentados
    for i in range(a.n):
        d = base(i)
        com = simulate(dict(d))
        sem = simulate({**d, "psicologia": False})
        semp = simulate({**d, "personalidade": False})
        lu = {"h": d["home_team"]["lineup"], "a": d["away_team"]["lineup"]}
        quentes = {p["id"] for x in lu.values() for p in x if float(p.get("fair_play", 60)) <= psicologia.ESQUENTADO_FAIR}
        for k, r in (("com", com), ("semp", semp)):
            h, w = r["home_score"], r["away_score"]
            if k == "semp":
                res[k][0 if h > w else 1 if h == w else 2] += 1
                res[k][3] += h + w
            sofridos = [("a" if g["kind"].endswith("_home") else "h", g["minute"]) for g in r["events"] if gol_do_motor(g)]
            for lado, m in sofridos:
                if psicologia.lider(lu[lado], set()) is None:
                    continue
                n, e = erros(r, lambda j: j["lado"] == lado and m < j["m"] <= m + 5)
                lid[k][0] += n
                lid[k][1] += e
            for j in r["jogadas"]:
                for ac in j["acoes"]:
                    if ac["t"] != "falta" or ac["de"] not in quentes:
                        continue
                    lado_q = "h" if any(p["id"] == ac["de"] for p in lu["h"]) else "a"
                    na = any(l == lado_q and 0 <= j["m"] - m <= psicologia.ESQUENTADO_MINUTOS for l, m in sofridos)
                    qte[k][0 if na else 1] += 1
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
    dl = pct(lid["com"]) - pct(lid["semp"])
    print(f"  6 líder em campo, 5' depois do gol sofrido: erro {pct(lid['com']):.2f}% com × {pct(lid['semp']):.2f}% sem personalidade (Δ {dl:+.2f} pp, meta < 0)")
    ok.append(dl < 0)
    print(f"  7 esquentados: faltas nos 10' depois do gol sofrido {qte['com'][0]} com × {qte['semp'][0]} sem · fora da janela {qte['com'][1]} × {qte['semp'][1]} (meta: na janela com > sem)")
    ok.append(qte["com"][0] > qte["semp"][0])
    sp = res["semp"]
    dp = max(abs(p(c[0]) - p(sp[0])), abs(p(c[1]) - p(sp[1])), abs(p(c[2]) - p(sp[2])))
    print(f"  8 personalidade não vira atalho: casa/empate/fora sem ela {p(sp[0]):.1f}/{p(sp[1]):.1f}/{p(sp[2]):.1f}% (maior Δ {dp:.1f} pp; meta ±2) · gols {sp[3] / n:.2f}")
    ok.append(dp <= 2 and abs(c[3] - sp[3]) / n <= 0.15)
    d = base(7)
    det = simulate(dict(d))["events"] == simulate(dict(d))["events"]
    print(f"  5 determinismo: {'ok' if det else 'FALHOU'}")
    ok.append(det)
    print("🟢 passou" if all(ok) else f"🔴 {ok.count(False)} item(ns) reprovado(s)")
    sys.exit(0 if all(ok) else 1)


if __name__ == "__main__":
    main()
