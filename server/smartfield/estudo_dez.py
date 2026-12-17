"""As partidas gravadas × as partidas épicas: o motor visto lance a lance contra o que se anotou assistindo.

  python estudo_dez.py <pasta com os planos .json>          (as gravações: C:/projetors-dev/olefoot-epic/nossas)

Real = as 7 partidas completas anotadas quadro a quadro (olefoot-epic/jogos/*/lances.jsonl, fora do git; a de melhores
momentos fica fora). Um "lance" é o que chega ao terço final ou termina em chute/gol/bola parada perigosa — no motor,
a posse com `familia()` (a mesma regra da régua épica).

Nota de cada medida: 10 quando motor = real, 5 quando é metade ou o dobro, 0 com 4× de diferença (escala log).
"""
from __future__ import annotations

import collections
import json
import math
import pathlib
import sys
from typing import Any, Dict, List

from estudo_epic import REAL as REAL_FAMILIAS, familia
from estudo_inteligencia import REAL as REAL_INTEL

EPIC = pathlib.Path("C:/projetors-dev/olefoot-epic/jogos")
X = 105.0


def nota(motor: float, real: float) -> float:
    if real <= 0:
        return 10.0 if motor <= 0.5 else 5.0
    r = max(motor, 0.01) / real
    return round(max(0.0, 10.0 * (1.0 - abs(math.log2(r)) / 2.0)), 1)


def reais() -> Dict[str, float]:
    jogos = [d for d in EPIC.iterdir() if d.is_dir() and "melhores" not in d.name and (d / "lances.jsonl").exists()]
    ls: List[Dict[str, Any]] = []
    for d in jogos:
        ls += [json.loads(x) for x in (d / "lances.jsonl").read_text(encoding="utf-8").splitlines() if x.strip()]
    n, tot = len(jogos), len(ls)
    org = collections.Counter(l["origem"] for l in ls)
    des = collections.Counter(l["desfecho"] for l in ls)
    tem = lambda a: sum(1 for l in ls if a in l["acoes"]) / tot * 100  # noqa: E731
    return {
        "lances por partida": tot / n,
        "% ataque posicional": 100 * org["ataque_posicional"] / tot,
        "% roubada/contra-ataque": 100 * (org["roubada"] + org["contra_ataque"]) / tot,
        "% bola parada": 100 * (org["escanteio"] + org["falta"] + org["lateral"]) / tot,
        "% termina em finalização": 100 * (des["gol"] + des["defesa"] + des["fora"] + des["bloqueado"]) / tot,
        "% termina em perda": 100 * des["perda"] / tot,
        "% com drible": tem("drible"),
        "% com cruzamento": 100 * sum(1 for l in ls if {"cruzamento_alto", "cruzamento_rasteiro"} & set(l["acoes"])) / tot,
        "% com enfiada": tem("enfiada"),
        "% com tabela": tem("tabela"),
        "% com inversão": tem("inversao"),
        "segundos por lance": sum(float(l.get("segundos_aprox") or 0) for l in ls) / tot,
        "jogadores por lance": sum((len(l["jogadores"]) if isinstance(l.get("jogadores"), list) else l.get("jogadores") or 0) for l in ls) / tot,
    }


def do_motor(planos: List[Dict[str, Any]]) -> Dict[str, Any]:
    n = len(planos)
    ls, fam = [], collections.Counter()
    intel: collections.Counter = collections.Counter()
    gols = 0
    for p in planos:
        gols += p["home_score"] + p["away_score"]
        for k, v in ((p.get("inteligencia") or {}).get("resumo") or {}).items():
            intel[k] += v
        for j in p.get("jogadas") or []:
            f = familia(j)
            if not f:
                continue
            fam[f] += 1
            ls.append(j)
    tot = max(1, len(ls))
    # (a roubada que vira posse longa — mais de 12 s até o terço final — quem assiste anota como ataque posicional)
    org = collections.Counter("normal" if j["inicio"] == "roubada" and (j.get("t1") or 0) - (j.get("t0") or 0) > 12 else j["inicio"] for j in ls)
    st = lambda j: {a.get("st") for a in j["acoes"]}  # noqa: E731
    ts = lambda j: {a["t"] for a in j["acoes"]}  # noqa: E731
    fins = collections.Counter(j["fim"] for j in ls)
    finaliza = sum(1 for j in ls if ts(j) & {"chute", "cabeceio", "cobranca", "cobranca_falta"})
    seg = [j["t1"] - j["t0"] for j in ls if j.get("t1") is not None]
    jog = [len({a["de"] for a in j["acoes"] if a.get("de") and a["t"] not in ("falta", "desarme", "desvio")} | {a["para"] for a in j["acoes"] if a.get("para") and a["t"] in ("passe", "lancamento", "cruzamento")}) for j in ls]
    m = {
        "lances por partida": len(ls) / n,
        "% ataque posicional": 100 * (org["normal"] + org["saida"] + org["sobra"]) / tot,
        "% roubada/contra-ataque": 100 * org["roubada"] / tot,
        "% bola parada": 100 * (org["escanteio"] + org["falta"] + org["lateral"]) / tot,
        "% termina em finalização": 100 * finaliza / tot,
        "% termina em perda": 100 * fins["perda"] / tot,
        "% com drible": 100 * sum(1 for j in ls if "drible" in ts(j)) / tot,
        "% com cruzamento": 100 * sum(1 for j in ls if "cruzamento" in ts(j)) / tot,
        "% com enfiada": 100 * sum(1 for j in ls if "enfiada" in st(j)) / tot,
        "% com tabela": 100 * sum(1 for j in ls if "tabela" in st(j)) / tot,
        "% com inversão": 100 * sum(1 for j in ls if "inversao" in st(j)) / tot,
        "segundos por lance": sum(seg) / max(1, len(seg)),
        "jogadores por lance": sum(jog) / tot,
    }
    t = lambda k: intel[k] / n  # noqa: E731
    i = {
        "lances_no_terco_final": len(ls) / n,
        "segunda_bola_pct_dos_lances": 100 * intel["sobras"] / tot,
        "gols_de_sobra_pct": 100 * intel["gols_de_sobra"] / max(1, gols),
        "duelo_mais_repetido": t("max_duelo"),
        "dobras": t("dobras"),
        "posse_de_quem_perde_no_fim_pct": 100 * intel["posses_perdendo"] / max(1, intel["posses_perdendo"] + intel["posses_ganhando"]),
        "faltas_taticas": t("faltas_taticas"),
        "cera_s": t("cera_s"),
        "corridas_no_terco_final": t("corridas"),
        "goleiro_decide": (intel["gk_sai"] + intel["gk_encaixa"] + intel["gk_soca"]) / n,
        "simulacao_e_pedido": (intel["simulacoes"] + intel["pedidos_penalti"]) / n,
        "contra_exposto": t("contras_expostos"),
        "cruzamento_rasteiro": t("rasteiros"),
    }
    return {"lance": m, "fam": {k: fam[k] / n for k in REAL_FAMILIAS}, "intel": i, "n": n}


def tabela(titulo: str, motor: Dict[str, float], real: Dict[str, float]) -> float:
    print(f"\n## {titulo}\n\n| medida | motor | real | nota |\n|---|---|---|---|")
    ns = []
    for k, r in real.items():
        v = motor[k]
        ns.append(nota(v, r))
        print(f"| {k} | {v:.1f} | {r:.1f} | {ns[-1]} |")
    media = sum(ns) / len(ns)
    print(f"| **média** | | | **{media:.1f}** |")
    return media


def main() -> None:
    pasta = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "C:/projetors-dev/olefoot-epic/nossas")
    planos = []
    for f in sorted(pasta.glob("*.json")):
        p = json.loads(f.read_text(encoding="utf-8"))
        if p:
            planos.append(p)
    if not planos:
        sys.exit(f"nenhum plano em {pasta}")
    m = do_motor(planos)
    print(f"# {m['n']} partidas gravadas × as partidas épicas")
    print(f"\n(gols por partida: motor {sum(p['home_score'] + p['away_score'] for p in planos) / len(planos):.1f}; as épicas foram escolhidas por serem goleadas — 3,9 por jogo —, então o gol fica fora da nota)")
    a = tabela("O lance (o que chega ao terço final)", m["lance"], reais())
    b = tabela("As famílias de jogada (por partida)", m["fam"], REAL_FAMILIAS)
    c = tabela("A inteligência", m["intel"], {k: v[0] for k, v in REAL_INTEL.items()})
    print(f"\n**Notas:** lance {a:.1f} · famílias {b:.1f} · inteligência {c:.1f} · **motor {(a + b + c) / 3:.1f}**")


if __name__ == "__main__":
    main()
