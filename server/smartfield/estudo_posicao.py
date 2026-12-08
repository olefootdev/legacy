#!/usr/bin/env python3
"""
estudo_posicao.py — a régua do JOGADOR FORA DE POSIÇÃO (Etapa 7, posicao.py).
    python3 server/smartfield/estudo_posicao.py --n 600

  1. NA POSIÇÃO DELE NADA MUDA: com `pos_slot` = `pos` em todos, a partida é idêntica à sem `pos_slot` (100%).
  2. FORA DE POSIÇÃO CUSTA: trocar o zagueiro e o atacante da casa de lugar (outra linha) derruba a vitória da casa
     contra a mesma troca sem a cobrança (`fora_de_posicao: false`): Δ < 0.
  3. NA MESMA LINHA CUSTA MENOS: trocar o lateral esquerdo e o direito custa menos que a troca de linha.
  4. DETERMINISMO.
"""
import argparse
import copy
import os
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from estudo_tecnico import base  # noqa: E402
from match_simulator import simulate  # noqa: E402


def com_lugar(d, troca=None):
    """Cada jogador da casa no lugar dele (`pos_slot` = `pos`); `troca` = (pos_a, pos_b) troca o lugar dos dois primeiros."""
    d = copy.deepcopy(d)
    lu = d["home_team"]["lineup"]
    for p in lu:
        p["pos_slot"] = p.get("pos", "MC")
    if troca:
        a = next((p for p in lu if p.get("pos") == troca[0]), None)
        b = next((p for p in lu if p.get("pos") == troca[1]), None)
        if a and b:
            a["pos_slot"], b["pos_slot"] = troca[1], troca[0]
    return d


def vitoria(r):
    return 1 if r["home_score"] > r["away_score"] else 0


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=600)
    a = ap.parse_args()
    t0 = time.time()
    iguais = 0
    v = {"linha": 0, "linha_sem": 0, "lado": 0, "lado_sem": 0}
    gols = {"linha": 0, "linha_sem": 0}
    for i in range(a.n):
        d = base(i)
        iguais += simulate(dict(d))["events"] == simulate(com_lugar(d))["events"]
        for nome, troca in (("linha", ("ZAG", "ATA")), ("lado", ("LE", "LD"))):
            com = simulate(com_lugar(d, troca))
            sem = simulate({**com_lugar(d, troca), "fora_de_posicao": False})
            v[nome] += vitoria(com)
            v[nome + "_sem"] += vitoria(sem)
            if nome == "linha":
                gols["linha"] += com["home_score"]
                gols["linha_sem"] += sem["home_score"]
    n = a.n
    p = lambda x: 100.0 * x / n  # noqa: E731
    ok = []
    print(f"FORA DE POSIÇÃO — {n} partidas ({time.time() - t0:.0f} s)")
    print(f"  1 na posição dele: {iguais}/{n} partidas idênticas às sem pos_slot (meta 100%)")
    ok.append(iguais == n)
    dl = p(v["linha"]) - p(v["linha_sem"])
    print(f"  2 zagueiro × atacante trocados: vitória da casa {p(v['linha']):.1f}% com a cobrança × {p(v['linha_sem']):.1f}% sem (Δ {dl:+.1f} pp, meta < 0) "
          f"· gols da casa {gols['linha'] / n:.2f} × {gols['linha_sem'] / n:.2f}")
    ok.append(dl < 0)
    dd = p(v["lado"]) - p(v["lado_sem"])
    print(f"  3 lateral esquerdo × direito: Δ {dd:+.1f} pp (meta: custa menos que a troca de linha, > {dl:+.1f})")
    ok.append(dd > dl)
    d = com_lugar(base(7), ("ZAG", "ATA"))
    det = simulate(copy.deepcopy(d))["events"] == simulate(copy.deepcopy(d))["events"]
    print(f"  4 determinismo: {'ok' if det else 'FALHOU'}")
    ok.append(det)
    print("🟢 passou" if all(ok) else f"🔴 {ok.count(False)} item(ns) reprovado(s)")
    sys.exit(0 if all(ok) else 1)


if __name__ == "__main__":
    main()
