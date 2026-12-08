#!/usr/bin/env python3
"""
regua_cerebro.py — A RÉGUA DO CÉREBRO (Brain-game, Etapa B0 — docs/match-engine/BRAIN-GAME-PLANO.md).

    python server/smartfield/regua_cerebro.py --n 200            # partidas por perfil (neutro + 5 estilos de DNA)

Mede, direto do plano (as `jogadas` com os pontos em metros), o que o fundador viu na partida de 08/12:
  1. DE ONDE SAEM OS CHUTES E OS GOLS: dentro da área, de 16,5–25 m, de mais de 25 m.
  2. A SAÍDA DO GOLEIRO: bola perdida nos 2 primeiros toques da posse que começa nele, parte de bolas longas
     (o alvo a ≥ 40 m do próprio gol), lançamento do goleiro retido.
  3. A PRESSÃO: PPDA (passes do rival no campo dele ÷ ações defensivas ali) e roubadas no terço de ataque, por estilo.
  4. A DEFESA: desarmes (em pé, carrinho) e interceptações por time, quando o plano diz como foi (`c` na ação).
  5. O PASSE: acerto por distância (curto < 15 m, médio 15–30 m, longo > 30 m).

Cada número tem meta (BRAIN-GAME-PLANO.md §4, B0; fontes no §3). Sai com erro se alguma meta reprovar (--estrito).
"""
import argparse
import collections
import math
import os
import statistics as st
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from match_simulator import simulate  # noqa: E402
from niveis import partida  # noqa: E402

C, L = 105.0, 68.0
AREA_PROF, AREA_LARG = 16.5, 40.32
PASSES = ("passe", "lancamento", "cruzamento", "escanteio")
NEUTRO = {e: 0.5 for e in ("posse", "pressao", "vertical", "criatividade", "solidez", "disciplina", "intensidade")}
PERFIS = {
    "neutro": None,
    "posse": {**NEUTRO, "posse": 0.95, "vertical": 0.2, "solidez": 0.6},
    "direto": {**NEUTRO, "vertical": 0.95, "posse": 0.15, "pressao": 0.6},
    "pressao": {**NEUTRO, "pressao": 0.95, "intensidade": 0.8, "solidez": 0.2},
    "retranca": {**NEUTRO, "solidez": 0.95, "pressao": 0.15, "posse": 0.3},
    "lados": {**NEUTRO, "criatividade": 0.3, "vertical": 0.7, "posse": 0.45},
}

# nome: (mín, máx, rótulo)
METAS = {
    "gols_na_area": (82.0, 92.0, "gols de dentro da área (%)"),
    "gols_longe": (0.0, 5.0, "gols de mais de 25 m (%)"),
    "chutes_na_area": (55.0, 68.0, "chutes de dentro da área (%)"),
    "chutes_longe": (0.0, 22.0, "chutes de mais de 25 m (%)"),
    "gk_perde_2": (0.0, 12.0, "saída curta do goleiro perdida atrás, nos 2 primeiros toques (%)"),
    "gk_longas": (30.0, 55.0, "bolas longas do goleiro, alvo ≥ 40 m (%)"),
    "gk_lanc_retido": (40.0, 60.0, "lançamento do goleiro retido (%)"),
    "passe_curto": (86.0, 94.0, "passe curto certo, < 15 m (%)"),
    "passe_medio": (76.0, 88.0, "passe médio certo, 15–30 m (%)"),
    "passe_longo": (45.0, 65.0, "passe longo certo, > 30 m (%)"),
    "desarmes": (12.0, 22.0, "desarmes por time"),
    "intercepta": (6.0, 14.0, "interceptações por time"),
    "carrinhos": (1.5, 6.0, "carrinhos por time"),
    "ppda_pressao": (5.5, 10.0, "PPDA da pressão alta"),
    "ppda_neutro": (8.5, 14.0, "PPDA do time neutro"),
    "ppda_retranca": (12.0, 30.0, "PPDA da retranca"),
    "roubo_alto_pressao_x_neutro": (1.3, 4.0, "roubadas no ataque: pressão ÷ neutro"),
    "roubo_alto_retranca_x_neutro": (0.0, 0.85, "roubadas no ataque: retranca ÷ neutro"),
}


def _dist_gol(x: float, z: float, lado: str) -> float:
    gx = C if lado == "h" else 0.0
    return math.hypot(gx - x, L / 2 - z)


def _na_area(x: float, z: float, lado: str) -> bool:
    prof = (C - x) if lado == "h" else x
    return prof <= AREA_PROF and abs(z - L / 2) <= AREA_LARG / 2


def _origem_do_chute(acs, i, j):
    """Onde o chute saiu: `ox/oz` quando o plano diz; senão, o ponto da ação anterior (ou da origem da jogada)."""
    a = acs[i]
    if "ox" in a and "oz" in a:
        return a["ox"], a["oz"]
    if i > 0:
        return acs[i - 1]["x"], acs[i - 1]["z"]
    org = j.get("origem") or []
    if org:
        return org[-1]["x"], org[-1]["z"]
    return None


def medir_plano(p, gk_ids, R, por_time):
    for j in p.get("jogadas", []):
        lado = j["lado"]
        outro = "a" if lado == "h" else "h"
        acs = j.get("acoes") or []
        # ── chutes ──
        for i, a in enumerate(acs):
            if a["t"] in ("chute", "cabeceio"):
                o = _origem_do_chute(acs, i, j)
                if not o:
                    continue
                d = _dist_gol(o[0], o[1], lado)
                area = _na_area(o[0], o[1], lado)
                gol = a.get("ok", 1) != 0
                R["chutes"] += 1
                R["chutes_area"] += area
                R["chutes_longe"] += d > 25
                if gol:
                    R["gols"] += 1
                    R["gols_area"] += area
                    R["gols_longe"] += d > 25
        # ── goleiro ──
        if acs and acs[0]["de"] in gk_ids and acs[0]["t"] in PASSES:
            # a SAÍDA CURTA do goleiro (o primeiro passe a < 40 m do gol dele) perdida nos 2 primeiros toques — o que o
            # fundador viu: "o goleiro toca e a bola vai direto pro rival". A bola longa disputada no alto é outra conta.
            prof0 = acs[0]["x"] if lado == "h" else C - acs[0]["x"]
            if prof0 < 40:
                R["gk_posses"] += 1
                # perdida NO CAMPO DE DEFESA (a < 40 m do gol): o lançamento disputado lá na frente é outra conta
                perdeu = next((a for a in acs[:2] if a.get("ok", 1) == 0), None)
                if perdeu is not None:
                    prof_p = perdeu["x"] if lado == "h" else C - perdeu["x"]
                    R["gk_perde_2"] += prof_p < 40
                    R["gk_perde_2_longe"] += prof_p >= 40
        for i, a in enumerate(acs):
            if a["de"] in gk_ids and a["t"] in PASSES:
                R["gk_passes"] += 1
                prof_alvo = a["x"] if lado == "h" else C - a["x"]
                R["gk_longas"] += prof_alvo >= 40
                if a["t"] == "lancamento":
                    R["gk_lanc"] += 1
                    R["gk_lanc_ok"] += a.get("ok", 1) != 0
        # ── passe por distância ──
        ant = None
        org = j.get("origem") or []
        if org:
            ant = (org[-1]["x"], org[-1]["z"])
        for i, a in enumerate(acs):
            if a["t"] in PASSES and ant is not None:
                d = math.hypot(a["x"] - ant[0], a["z"] - ant[1])
                faixa = "curto" if d < 15 else "medio" if d <= 30 else "longo"
                R[f"p_{faixa}"] += 1
                if a["t"] in ("cruzamento", "escanteio"):
                    # o plano marca a bola alçada como "saiu"; chegou se alguém do time tocou depois (a cabeçada)
                    ok = i + 1 < len(acs) and acs[i + 1]["t"] in ("cabeceio", "chute")
                else:
                    ok = a.get("ok", 1) != 0
                R[f"p_{faixa}_ok"] += ok
            ant = (a["x"], a["z"])
        # ── defesa: desarme (quem roubou abre a jogada), falta, como foi ──
        for a in acs:
            if a["t"] == "desarme":
                como = a.get("c", "desarme")
                if como == "recupera":
                    continue  # a sobra não é ação defensiva (PPDA conta desarme, carrinho, interceptação e falta)
                por_time[lado]["desarmes" if como in ("desarme", "carrinho") else "intercepta"] += 1
                por_time[lado]["carrinhos"] += como == "carrinho"
                x_def = a["x"] if lado == "h" else C - a["x"]  # profundidade no ataque de quem roubou
                if x_def >= C * 0.4:  # no campo do rival (os 60% dele)
                    por_time[lado]["def_campo_rival"] += 1
            if a["t"] == "falta":
                x_def = a["x"] if outro == "h" else C - a["x"]
                if x_def >= C * 0.4:
                    por_time[outro]["def_campo_rival"] += 1
            # passes do rival no campo dele (os 60% de trás dele = o nosso campo de ataque, x_def ≥ 42)
            if a["t"] in PASSES + ("apoio",):
                x_def = a["x"] if outro == "h" else C - a["x"]
                if x_def >= C * 0.4:
                    por_time[outro]["passes_rival_la"] += 1


def rodar_perfil(nome, dna, n, forca=75):
    R = collections.Counter()
    times = {"h": collections.Counter(), "a": collections.Counter()}
    high = []
    for i in range(n):
        e = partida(f"cerebro-{nome}-{i}", forca, forca)
        if dna:
            e["home_team"]["dna"] = dna
        gk_ids = {p["id"] for t in ("home_team", "away_team") for p in e[t]["lineup"] if p.get("role") == "gk"}
        p = simulate(e)
        medir_plano(p, gk_ids, R, times)
        high.append(p["team_stats"]["home"]["high_recoveries"])
    return R, times, st.mean(high)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=200)
    ap.add_argument("--estrito", action="store_true")
    a = ap.parse_args()
    pct = lambda x, y: 100.0 * x / max(1, y)  # noqa: E731
    tudo = collections.Counter()
    def_tot = collections.Counter()
    ppda = {}
    high = {}
    for nome, dna in PERFIS.items():
        R, times, hi = rodar_perfil(nome, dna, a.n if nome == "neutro" else max(60, a.n // 2))
        high[nome] = hi
        casa = times["h"]
        ppda[nome] = casa["passes_rival_la"] / max(1, casa["def_campo_rival"])
        if nome == "neutro":
            tudo = R
            for t in ("h", "a"):
                def_tot += times[t]
            n_neutro = a.n
    out = {
        "gols_na_area": pct(tudo["gols_area"], tudo["gols"]),
        "gols_longe": pct(tudo["gols_longe"], tudo["gols"]),
        "chutes_na_area": pct(tudo["chutes_area"], tudo["chutes"]),
        "chutes_longe": pct(tudo["chutes_longe"], tudo["chutes"]),
        "gk_perde_2": pct(tudo["gk_perde_2"], tudo["gk_posses"]),
        "gk_longas": pct(tudo["gk_longas"], tudo["gk_passes"]),
        "gk_lanc_retido": pct(tudo["gk_lanc_ok"], tudo["gk_lanc"]),
        "passe_curto": pct(tudo["p_curto_ok"], tudo["p_curto"]),
        "passe_medio": pct(tudo["p_medio_ok"], tudo["p_medio"]),
        "passe_longo": pct(tudo["p_longo_ok"], tudo["p_longo"]),
        "desarmes": def_tot["desarmes"] / (2 * n_neutro),
        "intercepta": def_tot["intercepta"] / (2 * n_neutro),
        "carrinhos": def_tot["carrinhos"] / (2 * n_neutro),
        "ppda_pressao": ppda["pressao"],
        "ppda_neutro": ppda["neutro"],
        "ppda_retranca": ppda["retranca"],
        "roubo_alto_pressao_x_neutro": high["pressao"] / max(0.01, high["neutro"]),
        "roubo_alto_retranca_x_neutro": high["retranca"] / max(0.01, high["neutro"]),
    }
    print(f"RÉGUA DO CÉREBRO — {a.n} partidas neutras + {max(60, a.n // 2)} por estilo (75 × 75)")
    print(f"  gols/jogo {tudo['gols'] / n_neutro:.2f} · chutes por time {tudo['chutes'] / (2 * n_neutro):.1f} · saídas curtas do goleiro {tudo['gk_posses']}")
    reprova = 0
    for k, (lo, hi_, rot) in METAS.items():
        v = out[k]
        ok = lo <= v <= hi_
        reprova += not ok
        print(f"  {'✓' if ok else '✗'} {rot:52s} {v:7.2f}   meta {lo:g}–{hi_:g}")
    print("  roubadas no terço de ataque por jogo: " + " · ".join(f"{k} {v:.1f}" for k, v in high.items()))
    print("  PPDA: " + " · ".join(f"{k} {v:.1f}" for k, v in ppda.items()))
    print(f"  saída curta do goleiro perdida lá na frente (lançamento no 2º toque): {pct(tudo['gk_perde_2_longe'], tudo['gk_posses']):.1f}%")
    print(f"\n{'🟢 passou' if not reprova else f'🔴 {reprova} meta(s) fora'}")
    if a.estrito and reprova:
        sys.exit(1)


if __name__ == "__main__":
    main()
