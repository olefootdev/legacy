"""INTELIGÊNCIA — a régua (16/12): o motor se COMPORTA como os 8 jogos reais assistidos?

Não conta só jogada: conta o que faz um time parecer pensante — a bola que não morre (segunda bola), o jogo que lembra
(o lado achado, a dobra), o placar que muda o jogo, as corridas sem bola, o goleiro que decide, o cerco ao bloco baixo,
a queda na área, o contra-ataque contra a defesa exposta e as ações novas. A coluna "real" sai das 628 jogadas
anotadas (docs/match-engine/EPIC-LAYER-REVISAO.md); é ordem de grandeza (quase metade em confiança baixa).

  python estudo_inteligencia.py --n 200        OLEFOOT_INTEL_FASES="1,2" mede só essas fases; OLEFOOT_INTEL=0 = sem nenhuma
"""
from __future__ import annotations

import argparse
import collections
from typing import Any, Dict

from match_simulator import simulate
from test_motor_posses import entrada
from estudo_epic import familia

# (por partida, salvo "%"; a faixa aceita, em ordem de grandeza)
REAL: Dict[str, tuple] = {
    "lances_no_terco_final": (78.5, "por partida"),
    "segunda_bola_pct_dos_lances": (19.0, "% (118 de 628)"),
    "gols_de_sobra_pct": (13.0, "% dos gols (≈4 de 30)"),
    "duelo_mais_repetido": (5.0, "vezes o mesmo par (Ronaldinho×Ramos 4, Sterling×Mathieu 5)"),
    "dobras": (1.0, "a defesa reage ao duelo perdido"),
    "posse_de_quem_perde_no_fim_pct": (60.0, "% das posses nos 20 finais (Fla, Argentina)"),
    "faltas_taticas": (3.0, "por partida (24 em 8 jogos, contando as do fim)"),
    "cera_s": (60.0, "s gastos por quem ganha no fim"),
    "corridas_no_terco_final": (58.0, "por partida (468 lances com movimento sem bola)"),
    "goleiro_decide": (10.0, "por partida (83 em 8 jogos)"),
    "simulacao_e_pedido": (5.6, "por partida (45 em 8 jogos)"),
    "contra_exposto": (3.0, "por partida"),
    "cruzamento_rasteiro": (11.0, "por partida (91 menções)"),
}


def medir(n: int) -> Dict[str, Any]:
    tot: collections.Counter = collections.Counter()
    for i in range(n):
        r = simulate(entrada(i))
        res = (r.get("inteligencia") or {}).get("resumo") or {}
        for k, v in res.items():
            tot[k] += v
        tot["gols"] += r["home_score"] + r["away_score"]
        lances = [j for j in r["jogadas"] if familia(j)]
        tot["lances"] += len(lances)
        tot["lances_sobra"] += sum(1 for j in r["jogadas"] if j["inicio"] == "sobra" or j.get("sb"))
        tot["rasteiro_st"] += sum(1 for j in r["jogadas"] for a in j["acoes"] if a.get("st") == "rasteiro")
        tot["faltas"] += sum(s["fouls"] for s in r["team_stats"].values())
        tot["cartoes"] += sum(s["cards"] for s in r["team_stats"].values())
        tot["leituras"] += len((r.get("inteligencia") or {}).get("leitura") or [])
        tot["max_duelo"] += res.get("max_duelo", 0)
    return {"t": tot, "n": n}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=200)
    n = ap.parse_args().n
    t, n = medir(n)["t"], n
    pm = lambda k: t[k] / n  # noqa: E731
    sobras_disputadas = t["sobras"]
    linhas = {
        "lances_no_terco_final": pm("lances"),
        "segunda_bola_pct_dos_lances": 100 * sobras_disputadas / max(1, t["lances"]),
        "gols_de_sobra_pct": 100 * t["gols_de_sobra"] / max(1, t["gols"]),
        "duelo_mais_repetido": pm("max_duelo"),
        "dobras": pm("dobras"),
        "posse_de_quem_perde_no_fim_pct": 100 * t["posses_perdendo"] / max(1, t["posses_perdendo"] + t["posses_ganhando"]),
        "faltas_taticas": pm("faltas_taticas"),
        "cera_s": pm("cera_s"),
        "corridas_no_terco_final": pm("corridas"),
        "goleiro_decide": (t["gk_sai"] + t["gk_encaixa"] + t["gk_soca"]) / n,
        "simulacao_e_pedido": (t["simulacoes"] + t["pedidos_penalti"]) / n,
        "contra_exposto": pm("contras_expostos"),
        "cruzamento_rasteiro": pm("rasteiros"),
    }
    print(f"INTELIGÊNCIA — {n} partidas\n{'medida':<34}{'motor':>8}{'real':>8}   ")
    for k, (real, nota) in REAL.items():
        print(f"{k:<34}{linhas[k]:>8.1f}{real:>8.1f}   {nota}")
    print("por partida:", {k: round(t[k] / n, 2) for k in sorted(t) if k not in ("lances",)})


if __name__ == "__main__":
    main()
