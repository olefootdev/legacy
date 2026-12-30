"""Roda uma lista de partidas (stdin: JSON) em paralelo. Usado por scripts/escolher-sementes.mts."""
import json
import os
import sys
from multiprocessing import Pool

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from match_simulator import simulate  # noqa: E402


def um(e):
    p = simulate(e)
    return {"events": [{k: x.get(k) for k in ("minute", "kind", "actor_id", "decisivo", "penalti") if x.get(k) is not None} for x in p["events"]], "momentum_curve": p["momentum_curve"]}


if __name__ == "__main__":
    with Pool(min(4, os.cpu_count() or 1)) as pool:
        json.dump(pool.map(um, json.load(sys.stdin), chunksize=8), sys.stdout)
