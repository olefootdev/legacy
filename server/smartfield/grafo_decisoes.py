#!/usr/bin/env python3
"""
GRAFO DAS DECISÕES — Etapa 0 do roadmap (ideia do `player_state_transitions.dot` do open-football).

Conta, em N partidas, a ação que vem depois de cada ação dentro da posse (o motor de posses decide uma ação por vez)
e o jeito como cada posse começa e acaba. Escreve `bancada/grafo.dot` (abre no Graphviz) e lista:
  - ação que nunca acontece (o motor ofereceu e ninguém escolhe — peso morto);
  - ação sem saída (a posse sempre acaba nela, sem ser chute/perda/falta);
  - começo de posse que nunca aparece.

    python3 server/smartfield/grafo_decisoes.py --n 200
"""
import argparse
import collections
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from match_simulator import simulate  # noqa: E402
from test_cadeia_lances import entrada  # noqa: E402

# O vocabulário que o motor ESCREVE em `jogadas[].acoes`. As decisões `apoio`, `tabela`, `recuo` e `recuo_gk` existem no
# softmax (motor_posses.py, `pesos[...]`) mas saem gravadas como "passe" — não são peso morto; contá-las aqui dava alarme
# falso. O `desvio` (zagueiro manda pra escanteio) vai na `origem` da posse seguinte e na cadeia do lance, não em `acoes`.
ACOES = ("passe", "conducao", "drible", "lancamento", "cruzamento", "chute", "desarme", "falta",
         "escanteio", "cabeceio", "cobranca_falta")  # pênalti (`cobranca`) vive na cadeia do evento, não na posse
INICIOS = ("saida", "tiro_meta", "roubada", "lateral", "falta", "escanteio", "impedimento", "normal")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=200)
    a = ap.parse_args()
    trans = collections.Counter()
    cont = collections.Counter()
    inicios = collections.Counter()
    fins = collections.Counter()
    ultima = collections.Counter()
    for i in range(2000, 2000 + a.n):
        e = entrada(i)
        e.pop("mode", None)
        e.pop("first_half", None)
        p = simulate(e)
        for j in p.get("jogadas", []):
            inicios[j.get("inicio", "?")] += 1
            fins[j.get("fim", "?")] += 1
            seq = ["INICIO:" + j.get("inicio", "?")] + [ac["t"] for ac in j["acoes"]] + ["FIM:" + j.get("fim", "?")]
            for x in j["acoes"]:
                cont[x["t"]] += 1
            if j["acoes"]:
                ultima[j["acoes"][-1]["t"]] += 1
            for x, y in zip(seq, seq[1:]):
                trans[(x, y)] += 1
    pasta = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bancada")
    os.makedirs(pasta, exist_ok=True)
    tot = sum(trans.values())
    with open(os.path.join(pasta, "grafo.dot"), "w", encoding="utf-8") as fh:
        fh.write("digraph decisoes {\n  rankdir=LR; node [shape=box, fontname=Helvetica];\n")
        for (x, y), c in trans.most_common():
            if c / tot < 0.001:
                continue
            fh.write(f'  "{x}" -> "{y}" [label="{100 * c / tot:.1f}%", penwidth={1 + 6 * c / trans.most_common(1)[0][1]:.1f}];\n')
        fh.write("}\n")
    print(f"\nGRAFO DAS DECISÕES — {a.n} partidas, {sum(cont.values())} ações, {sum(inicios.values())} posses\n")
    print("ações:", ", ".join(f"{k} {100 * v / sum(cont.values()):.1f}%" for k, v in cont.most_common()))
    print("começos:", ", ".join(f"{k} {100 * v / sum(inicios.values()):.0f}%" for k, v in inicios.most_common()))
    print("fins:", ", ".join(f"{k} {100 * v / sum(fins.values()):.0f}%" for k, v in fins.most_common()))
    nunca = [x for x in ACOES if cont[x] == 0]
    print("ação que nunca acontece:", nunca or "nenhuma")
    print("começo que nunca aparece:", [x for x in INICIOS if inicios[x] == 0] or "nenhum")
    sem_saida = [x for x in cont if cont[x] and ultima[x] / cont[x] > 0.95 and x not in ("chute", "falta", "desarme", "cabeceio", "cobranca_falta", "desvio")]
    print("ação sem saída (a posse acaba nela em > 95% das vezes):", sem_saida or "nenhuma")
    print(f"grafo em {os.path.join(pasta, 'grafo.dot')}")


if __name__ == "__main__":
    main()
