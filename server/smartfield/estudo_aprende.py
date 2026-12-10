#!/usr/bin/env python3
"""
estudo_aprende.py — a régua do TÉCNICO QUE APRENDE (LEGACY 5 · F7 inovar 4, tecnico.habito).
    python server/smartfield/estudo_aprende.py --n 200

O manager joga como no aparelho (um estilo pedido aos 5', replan a partir do minuto seguinte e no intervalo), com o
técnico deles APRENDENDO e SEM aprender (`aprende: false`), nas mesmas sementes. Mede:
  1. ELE LÊ: segurando posse ou ataque, o técnico deles responde (a narração "leu a sua …") em ≥ 80% das partidas
     (o resto é o placar mandando: com a corrente ligada o hábito não entra).
  2. A RESPOSTA PESA pro lado que promete: contra a posse, a casa erra mais passe; contra o ataque, sofre mais gol;
     a retranca fica sem resposta (com posse dava +8 pp ao manager) — e ele não lê.
  3. NÃO VIRA ATALHO: a vitória da casa anda no máximo ±6 pp em cada estilo (nem castigo, nem presente).
  4. SEM HÁBITO, NADA: trocando de estilo a cada 10', ele nunca "lê"; sem comando, a partida é igual byte a byte.
  5. DETERMINISMO.
"""
import argparse
import copy
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from estudo_comandos import estado_em, placar_ate  # noqa: E402
from match_simulator import simulate  # noqa: E402
from test_cadeia_lances import entrada  # noqa: E402


def jogar(inp, politica):
    """Como estudo_comandos.jogar, mas devolve os eventos e as posses da partida montada."""
    plano = simulate(copy.deepcopy(inp))
    eventos, curva, jog, ini = list(plano["events"]), list(plano["momentum_curve"]), list(plano["jogadas"]), 1
    comandos = []

    def replan(mode, inicio):
        nonlocal eventos, curva, jog
        est = estado_em(eventos, curva, ini, inicio)
        corpo = {**copy.deepcopy(inp), "mode": mode, "comandos": list(comandos)}
        if mode == "second_half":
            corpo["first_half"] = est
        else:
            corpo["estado"] = est
            corpo["from_minute"] = inicio
        novo = simulate(corpo)
        eventos = [e for e in eventos if e["minute"] < inicio] + novo["events"]
        curva = curva[: max(0, inicio - ini)] + novo["momentum_curve"]
        jog = [j for j in jog if j["m"] < inicio] + novo["jogadas"]

    for m in range(1, 91):
        if m == 46:
            replan("second_half", 46)
        novos = politica(m)
        if not novos:
            continue
        comandos.extend({**c, "minuto": m} for c in novos)
        if m + 1 <= 90 and not (m <= 45 and m + 1 > 45):
            replan("from_minute", m + 1)
    return eventos, jog


def estilo(nome):
    return lambda m: [{"tipo": "estilo", "estilo": nome}] if m == 5 else []


def troca(m):
    ciclo = ["possession", "attack", "defend"]
    return [{"tipo": "estilo", "estilo": ciclo[(m // 10) % 3]}] if m >= 5 and m % 10 == 5 else []


def erro_casa(jog, desde):
    n = e = 0
    for j in jog:
        if j["lado"] != "h" or j["m"] < desde:
            continue
        for a in j["acoes"]:
            if a["t"] in ("passe", "lancamento"):
                n += 1
                e += a.get("ok") == 0
    return n, e


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=200)
    a = ap.parse_args()
    t0 = time.time()
    entradas = []
    for i in range(a.n):
        e = entrada(i)
        e.pop("mode", None)
        e.pop("first_half", None)
        entradas.append(e)
    ok = []
    print(f"TÉCNICO QUE APRENDE — {a.n} partidas por estilo, aprendendo × sem aprender")
    for nome, promessa in (("possession", "a casa erra mais passe"), ("attack", "a casa sofre mais gol"),
                           ("defend", "o rival fica mais com a bola")):
        leu = 0
        v = {"com": 0, "sem": 0}
        med = {"com": [0, 0], "sem": [0, 0]}
        for inp in entradas:
            for k in ("com", "sem"):
                ev, jog = jogar({**inp, "aprende": k == "com"}, estilo(nome))
                h, w = placar_ate(ev, 91)
                v[k] += h > w
                if k == "com" and any((e.get("tecnico") or {}).get("aprendeu") == nome for e in ev):
                    leu += 1
                if nome == "possession":
                    n, e = erro_casa(jog, 20)
                    med[k][0] += n
                    med[k][1] += e
                elif nome == "attack":
                    med[k][0] += 1
                    med[k][1] += w
                else:
                    med[k][0] += sum(1 for j in jog if j["m"] >= 20)
                    med[k][1] += sum(1 for j in jog if j["m"] >= 20 and j["lado"] == "a")
        taxa = lambda x: x[1] / max(1, x[0])  # noqa: E731
        dv = 100.0 * (v["com"] - v["sem"]) / a.n
        pesa = taxa(med["com"]) > taxa(med["sem"])
        print(f"  {nome:10s} leu em {100 * leu / a.n:.0f}% · {promessa}: {taxa(med['com']):.3f} com × {taxa(med['sem']):.3f} sem "
              f"({'✓' if pesa else '✗'}) · vitória da casa {100 * v['com'] / a.n:.1f}% × {100 * v['sem'] / a.n:.1f}% (Δ {dv:+.1f} pp, meta ±6)")
        ok += [(leu / a.n >= 0.8 and pesa) if nome != "defend" else leu == 0, abs(dv) <= 6]
    leu_troca = 0
    for inp in entradas[:50]:
        ev, _ = jogar({**inp, "aprende": True}, troca)
        leu_troca += any((e.get("tecnico") or {}).get("aprendeu") for e in ev)
    print(f"  trocando a cada 10': leu em {leu_troca} de 50 (meta 0)")
    ok.append(leu_troca == 0)
    iguais = all(jogar({**inp, "aprende": True}, lambda m: [])[0] == jogar({**inp, "aprende": False}, lambda m: [])[0] for inp in entradas[:30])
    print(f"  sem comando: {'igual' if iguais else 'DIFERENTE'} com e sem aprender (30 partidas)")
    ok.append(iguais)
    det = jogar(entradas[3], estilo("possession")) == jogar(entradas[3], estilo("possession"))
    print(f"  determinismo: {'ok' if det else 'FALHOU'} ({time.time() - t0:.0f} s)")
    ok.append(det)
    print("🟢 passou" if all(ok) else f"🔴 {ok.count(False)} item(ns) reprovado(s)")
    sys.exit(0 if all(ok) else 1)


if __name__ == "__main__":
    main()
