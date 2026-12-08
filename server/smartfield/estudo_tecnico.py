#!/usr/bin/env python3
"""
estudo_tecnico.py — a régua do TÉCNICO DO ADVERSÁRIO (Etapa 7, tecnico.py).
    python3 server/smartfield/estudo_tecnico.py --n 400

Mesmas sementes com o técnico LIGADO e DESLIGADO (`tecnico_fora: false`). Mede:
  1. O ADVERSÁRIO REAGE: % de partidas com pelo menos um comando; comandos por partida (meta: 60–95%; 1–4).
  2. HISTERESE: nenhum comando desfeito — na mesma corrente o degrau só sobe; nenhum estilo repetido em seguida.
  3. A REAÇÃO FAZ SENTIDO: perdendo depois dos 60', % das partidas em que ele foi pra frente (meta ≥ 80%);
     ganhando depois dos 60', % em que ele fechou (meta ≥ 80%).
  4. A REAÇÃO PESA: perdendo, as finalizações dele do comando em diante sobem (contra a mesma partida sem técnico).
  5. NÃO VIRA ATALHO: vitória do adversário, empate e média de gols não andam mais que ±6 pp / ±0,3 gol.
  6. DETERMINISMO: a mesma semente dá o mesmo jogo.
"""
import argparse
import os
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from match_simulator import simulate  # noqa: E402
from tecnico import CORRENTES  # noqa: E402
from test_cadeia_lances import entrada  # noqa: E402
from test_plano_salvo import gol_do_motor  # noqa: E402

FRENTE = {b["estilo"] for b in CORRENTES[1]}
TRAS = {b["estilo"] for b in CORRENTES[-1]}


def base(i):
    d = entrada(i)
    d.pop("mode", None)
    d.pop("first_half", None)
    return d


def placar_no(ev, minuto):
    """Placar (casa, fora) ANTES do minuto (gols de minutos anteriores)."""
    gols = [e for e in ev if e["minute"] < minuto and gol_do_motor(e)]
    h = sum(1 for e in gols if e["kind"].endswith("_home"))
    a = sum(1 for e in gols if e["kind"].endswith("_away"))
    return h, a


def finalizacoes_fora(ev, desde):
    return sum(1 for e in ev if e["minute"] >= desde and e.get("actor_side") == "away" and e.get("xg", 0) > 0)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=400)
    a = ap.parse_args()
    t0 = time.time()
    reagiu = n_cmd = 0
    desfeito = 0
    perdendo60 = perdendo60_frente = ganhando60 = ganhando60_fecha = 0
    fin_com = fin_sem = 0
    res = {"com": [0, 0, 0, 0.0], "sem": [0, 0, 0, 0.0]}  # casa, empate, fora, gols
    for i in range(a.n):
        d = base(i)
        com = simulate(dict(d))
        sem = simulate({**d, "tecnico_fora": False})
        for k, r in (("com", com), ("sem", sem)):
            h, w = r["home_score"], r["away_score"]
            res[k][0 if h > w else 1 if h == w else 2] += 1
            res[k][3] += h + w
        tec = com.get("tecnico_fora") or {}
        cmds = tec.get("comandos") or []
        if cmds:
            reagiu += 1
        n_cmd += len(cmds)
        # histerese: estilos em ordem; dentro da corrente, o índice só sobe; nunca o mesmo estilo duas vezes seguidas
        estilos = [c["estilo"] for c in cmds if c["tipo"] == "estilo"]
        for x, y in zip(estilos, estilos[1:]):
            if x == y:
                desfeito += 1
            for corr in CORRENTES.values():
                ordem = [b["estilo"] for b in corr]
                if x in ordem and y in ordem and ordem.index(y) < ordem.index(x):
                    desfeito += 1
        # reação com sentido: o placar no minuto 61 (do ponto de vista dele)
        ev = com["events"]
        h61, a61 = placar_no(ev, 61)
        depois60 = [c for c in cmds if c["minuto"] >= 60 and c["tipo"] == "estilo"]
        antes = [c for c in cmds if c["tipo"] == "estilo" and c["minuto"] < 61]
        vigente = antes[-1]["estilo"] if antes else None
        if a61 < h61:
            perdendo60 += 1
            if (vigente in FRENTE) or any(c["estilo"] in FRENTE for c in depois60):
                perdendo60_frente += 1
            # pesa: finalizações dele dos 60' em diante, com × sem
            fin_com += finalizacoes_fora(ev, 60)
            fin_sem += finalizacoes_fora(sem["events"], 60)
        elif a61 > h61:
            ganhando60 += 1
            if (vigente in TRAS) or any(c["estilo"] in TRAS for c in depois60):
                ganhando60_fecha += 1
    n = a.n
    pct = lambda x, t: 100.0 * x / max(1, t)  # noqa: E731
    ok = []
    print(f"TÉCNICO DO ADVERSÁRIO — {n} partidas, com × sem ({time.time() - t0:.0f} s)")
    p_reagiu = pct(reagiu, n)
    print(f"  1 reage: {p_reagiu:.0f}% das partidas · {n_cmd / n:.2f} comandos por partida  (meta 60–95% · 1–4)")
    ok.append(60 <= p_reagiu <= 95 and 1 <= n_cmd / n <= 4)
    print(f"  2 histerese: {desfeito} comandos desfeitos  (meta 0)")
    ok.append(desfeito == 0)
    pf, pg = pct(perdendo60_frente, perdendo60), pct(ganhando60_fecha, ganhando60)
    print(f"  3 perdendo aos 60': foi pra frente em {pf:.0f}% ({perdendo60}) · ganhando: fechou em {pg:.0f}% ({ganhando60})  (meta ≥ 80%)")
    ok.append(pf >= 80 and pg >= 80)
    print(f"  4 perdendo, finalizações dele dos 60' em diante: {fin_com} com × {fin_sem} sem  (meta: com > sem)")
    ok.append(fin_com > fin_sem)
    c, s = res["com"], res["sem"]
    d_fora, d_emp, d_gols = pct(c[2], n) - pct(s[2], n), pct(c[1], n) - pct(s[1], n), (c[3] - s[3]) / n
    print(f"  5 casa/empate/fora com: {pct(c[0], n):.1f}/{pct(c[1], n):.1f}/{pct(c[2], n):.1f}%  sem: {pct(s[0], n):.1f}/{pct(s[1], n):.1f}/{pct(s[2], n):.1f}%  "
          f"· gols {c[3] / n:.2f} × {s[3] / n:.2f}  (Δ fora {d_fora:+.1f} pp, Δ empate {d_emp:+.1f} pp, Δ gols {d_gols:+.2f}; meta ±6 pp, ±0,3)")
    ok.append(abs(d_fora) <= 6 and abs(d_emp) <= 6 and abs(d_gols) <= 0.3)
    d = base(7)
    det = simulate(dict(d))["events"] == simulate(dict(d))["events"]
    print(f"  6 determinismo: {'ok' if det else 'FALHOU'}")
    ok.append(det)
    print("🟢 passou" if all(ok) else f"🔴 {ok.count(False)} item(ns) reprovado(s)")
    sys.exit(0 if all(ok) else 1)


if __name__ == "__main__":
    main()
