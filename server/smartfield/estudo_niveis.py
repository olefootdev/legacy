#!/usr/bin/env python3
"""
estudo_niveis.py — a régua dos TRÊS NÍVEIS DE SIMULAÇÃO (Etapa 8, niveis.py).
    python3 server/smartfield/estudo_niveis.py --n 200          # a instantânea contra a completa
    python3 server/smartfield/estudo_niveis.py --curva 400      # mede de novo a curva do motor (niveis_curva.json)

INSTANTÂNEA × COMPLETA, nas mesmas partidas (forças sorteadas de 55 a 90, titulares em volta da força):
  1. MESMO PLACAR: o placar e os eventos que contam (gol, pênalti, cartão, lesão) são os da completa (meta 100%).
  2. MAIS LEVE: o tamanho do plano (KB) — a completa leva as jogadas do 3D; a instantânea, o que a rodada guarda.
  3. TEMPO: p50 e p95 de cada uma. Meta do roteiro < 5 ms — medido aqui, sem esconder (ver niveis.py).
  4. DETERMINISMO.

A CURVA (`--curva`): vitória/empate/gols por diferença de força no motor completo. É o que o SÓ PLACAR
(server/src/lib/partida/soPlacar.ts) copia, e o que scripts/test-so-placar.ts confere.
"""
import argparse
import json
import os
import random
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from match_simulator import simulate  # noqa: E402
from niveis import BASES, DIFERENCAS, EVENTOS_QUE_CONTAM, partida  # noqa: E402

CURVA = os.path.join(AQUI, "niveis_curva.json")


def contam(plano):
    return [(e["minute"], e["kind"], e.get("actor_id")) for e in plano["events"] if str(e["kind"]).startswith(EVENTOS_QUE_CONTAM)]


def instantanea(n: int) -> bool:
    t0 = time.time()
    iguais = 0
    kb = {"completa": 0, "instantanea": 0}
    ms = {"completa": [], "instantanea": []}
    for i in range(n):
        r = random.Random(f"estudo-niveis|{i}")
        e = partida(f"estudo-{i}", r.randint(55, 90), r.randint(55, 90))
        planos = {}
        for nivel in ("completa", "instantanea"):
            pedido = dict(e) if nivel == "completa" else {**e, "nivel": "instantanea"}
            t = time.perf_counter()
            planos[nivel] = simulate(pedido)
            ms[nivel].append((time.perf_counter() - t) * 1000)
            kb[nivel] += len(json.dumps(planos[nivel])) / 1024
        c, s = planos["completa"], planos["instantanea"]
        iguais += (c["home_score"], c["away_score"], contam(c)) == (s["home_score"], s["away_score"], contam(s))
    ok = []
    print(f"INSTANTÂNEA × COMPLETA — {n} partidas ({time.time() - t0:.0f} s)")
    print(f"  1 mesmo placar e mesmos eventos que contam: {iguais}/{n} (meta 100%)")
    ok.append(iguais == n)
    print(f"  2 tamanho do plano: completa {kb['completa'] / n:.0f} KB × instantânea {kb['instantanea'] / n:.1f} KB")
    ok.append(kb["instantanea"] < kb["completa"] / 10)
    q = lambda v, f: sorted(v)[min(len(v) - 1, int(len(v) * f))]  # noqa: E731
    for nivel in ("completa", "instantanea"):
        print(f"  3 tempo {nivel}: p50 {q(ms[nivel], .5):.1f} ms · p95 {q(ms[nivel], .95):.1f} ms")
    print(f"    (meta do roteiro < 5 ms: {'✓' if q(ms['instantanea'], .95) < 5 else '✗ não sai cortando peças — o custo é o miolo das posses (niveis.py)'})")
    e = {**partida("det", 70, 66), "nivel": "instantanea"}
    det = simulate(dict(e)) == simulate(dict(e))
    print(f"  4 determinismo: {'ok' if det else 'FALHOU'}")
    ok.append(det)
    print("🟢 passou" if all(ok) else f"🔴 {ok.count(False)} item(ns) reprovado(s)")
    return all(ok)


def curva(n: int) -> None:
    t0 = time.time()
    out = {}
    for d in DIFERENCAS:
        v = em = gh = ga = 0
        for b in BASES:
            for i in range(n):
                r = simulate(partida(f"{b}|{d}|{i}", b + d // 2, b - (d - d // 2)))
                h, a = r["home_score"], r["away_score"]
                v += h > a; em += h == a; gh += h; ga += a  # noqa: E702
        m = n * len(BASES)
        out[str(d)] = {"vitoria_casa": round(100 * v / m, 1), "empate": round(100 * em / m, 1),
                       "gols_casa": round(gh / m, 2), "gols_fora": round(ga / m, 2)}
        print(d, out[str(d)], flush=True)
    doc = {"fonte": f"server/smartfield/estudo_niveis.py --curva {n} (motor de posses, niveis.partida: titulares ~ força ± 6, "
                    f"forças de base {BASES[0]} e {BASES[1]}, {n} partidas por base e diferença), {time.strftime('%d/%m')}",
           "partidas_por_diferenca": n * len(BASES), "curva": out}
    with open(CURVA, "w", encoding="utf-8") as f:
        f.write(json.dumps(doc, ensure_ascii=False, indent=1) + "\n")
    print(f"curva gravada em {CURVA} ({time.time() - t0:.0f} s)")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=200)
    ap.add_argument("--curva", type=int, default=0, help="mede a curva do motor com N partidas por base e diferença")
    a = ap.parse_args()
    if a.curva:
        curva(a.curva)
        return
    sys.exit(0 if instantanea(a.n) else 1)


if __name__ == "__main__":
    main()
