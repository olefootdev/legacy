"""ESTUDO — os chefes do 9 de Respeito (src/historia/chefes.ts): quem vence cada um, com que clube.
Lê os confrontos do stdin (scripts/estudo-historia.mts). Vitória = tempo normal + metade dos empates (pênaltis)."""
import copy
import json
import os
import sys
from multiprocessing import Pool

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from match_simulator import simulate  # noqa: E402


def um(a):
    entrada, i = a
    e = copy.deepcopy(entrada)
    e["seed"] = f"historia-{i}"
    p = simulate(e)
    return p["home_score"], p["away_score"]


if __name__ == "__main__":
    d = json.load(sys.stdin)
    with Pool(min(4, os.cpu_count() or 1)) as pool:
        n, cs = d["n"], d["confrontos"]
        todos = pool.map(um, [(c["entrada"], i) for c in cs for i in range(n)], chunksize=10)
    out = []
    for k, c in enumerate(cs):
        r = todos[k * n:(k + 1) * n]
        v = sum(1 for h, a in r if h > a) + sum(0.5 for h, a in r if h == a)
        out.append({"cap": c["cap"], "clube": c["clube"], "v": v / n, "gf": sum(h for h, _ in r) / n, "gc": sum(a for _, a in r) / n})
    json.dump(out, sys.stdout)
