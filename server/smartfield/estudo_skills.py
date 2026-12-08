#!/usr/bin/env python3
"""
estudo_skills.py — a régua da SKILL NO DUELO (Etapa 7, skills.py).
    python3 server/smartfield/estudo_skills.py --n 1000

Mesmas sementes com a skill no duelo LIGADA e DESLIGADA (`skills_no_duelo: false`). Mede:
  1. DISPARA: skills por partida, por tipo (meta: 5 a 60 por partida, ~1 a cada 20 das ~900 ações — pequeno, não toda
     ação; era 5–40 no rascunho, sem fonte, e a 1ª medida deu 40,1).
  2. MEXE NO DUELO: o acerto das ações de quem TEM a skill sobe (com > sem); o de quem não tem não muda (±0,5 pp).
  3. NÃO VIRA ATALHO: casa/empate/fora não andam mais que ±2 pp e os gols ±0,15 (o roteiro da Etapa 7).
  4. DETERMINISMO.
"""
import argparse
import os
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from estudo_tecnico import base  # noqa: E402
from match_simulator import simulate  # noqa: E402
from skills import _nota  # noqa: E402

TIPOS = ("passe", "drible", "conducao", "lancamento")


def acertos(r, fichas):
    """{tem: [n, ok], nao: [n, ok]} nas ações de passe/drible/condução/lançamento."""
    out = {"tem": [0, 0], "nao": [0, 0]}
    for j in r["jogadas"]:
        for a in j["acoes"]:
            if a["t"] not in TIPOS:
                continue
            p = fichas.get(a["de"])
            if not p:
                continue
            k = "tem" if _nota(p, a["t"]) is not None else "nao"
            out[k][0] += 1
            out[k][1] += 0 if a.get("ok") == 0 else 1
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=1000)
    a = ap.parse_args()
    t0 = time.time()
    disparos = {}
    ac = {"com": {"tem": [0, 0], "nao": [0, 0]}, "sem": {"tem": [0, 0], "nao": [0, 0]}}
    res = {"com": [0, 0, 0, 0.0], "sem": [0, 0, 0, 0.0]}
    for i in range(a.n):
        d = base(i)
        fichas = {p["id"]: {**p} for t in ("home_team", "away_team") for p in d[t].get("lineup", [])}
        com = simulate(dict(d))
        sem = simulate({**d, "skills_no_duelo": False})
        for k, v in (com.get("skills_disparadas") or {}).items():
            disparos[k] = disparos.get(k, 0) + v
        for k, r in (("com", com), ("sem", sem)):
            h, w = r["home_score"], r["away_score"]
            res[k][0 if h > w else 1 if h == w else 2] += 1
            res[k][3] += h + w
            for q, (n, o) in acertos(r, fichas).items():
                ac[k][q][0] += n
                ac[k][q][1] += o
    n = a.n
    ok = []
    print(f"SKILL NO DUELO — {n} partidas, com × sem ({time.time() - t0:.0f} s)")
    tot = sum(disparos.values()) / n
    print(f"  1 disparos por partida: {tot:.1f} · {', '.join(f'{k} {v / n:.1f}' for k, v in sorted(disparos.items()))}  (meta 5–60: ~1 a cada 20 ações)")
    ok.append(5 <= tot <= 60)
    pct = lambda x: 100.0 * x[1] / max(1, x[0])  # noqa: E731
    dt = pct(ac["com"]["tem"]) - pct(ac["sem"]["tem"])
    dn = pct(ac["com"]["nao"]) - pct(ac["sem"]["nao"])
    print(f"  2 acerto de quem TEM a skill: {pct(ac['com']['tem']):.2f}% com × {pct(ac['sem']['tem']):.2f}% sem (Δ {dt:+.2f} pp, meta > 0) · "
          f"de quem não tem: Δ {dn:+.2f} pp (meta ±0,5)")
    ok.append(dt > 0 and abs(dn) <= 0.5)
    c, s = res["com"], res["sem"]
    p = lambda x: 100.0 * x / n  # noqa: E731
    dc, de, df, dg = p(c[0]) - p(s[0]), p(c[1]) - p(s[1]), p(c[2]) - p(s[2]), (c[3] - s[3]) / n
    print(f"  3 casa/empate/fora com: {p(c[0]):.1f}/{p(c[1]):.1f}/{p(c[2]):.1f}%  sem: {p(s[0]):.1f}/{p(s[1]):.1f}/{p(s[2]):.1f}% · gols {c[3] / n:.2f} × {s[3] / n:.2f} "
          f"(Δ {dc:+.1f}/{de:+.1f}/{df:+.1f} pp, {dg:+.2f}; meta ±2 pp, ±0,15)")
    ok.append(max(abs(dc), abs(de), abs(df)) <= 2 and abs(dg) <= 0.15)
    d = base(7)
    det = simulate(dict(d))["events"] == simulate(dict(d))["events"]
    print(f"  4 determinismo: {'ok' if det else 'FALHOU'}")
    ok.append(det)
    print("🟢 passou" if all(ok) else f"🔴 {ok.count(False)} item(ns) reprovado(s)")
    sys.exit(0 if all(ok) else 1)


if __name__ == "__main__":
    main()
