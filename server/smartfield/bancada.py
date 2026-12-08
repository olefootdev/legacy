#!/usr/bin/env python3
"""
BANCADA — Etapa 0 do roadmap (docs/match-engine/ROADMAP.md).

N partidas com sementes fixas (`entrada(2000…)` de test_cadeia_lances), a tabela do diagnóstico e uma meta para cada
número, com a PROVENIÊNCIA da meta (ideia do sim-bench do Openfoot Manager — só a ideia, nenhum código):
  - medida   : número medido em fonte aberta (reprova a bancada se sair da faixa);
  - citada   : número citado de fonte conhecida (reprova);
  - orientação: faixa sem fonte verificável (só avisa — "não calibrar contra isto").

    python3 server/smartfield/bancada.py --n 200
    python3 server/smartfield/bancada.py --n 200 --salvar-base      # grava bancada/base-200.json
    python3 server/smartfield/bancada.py --n 200 --base             # compara com a base salva
    python3 server/smartfield/bancada.py --n 200 --html saida.html  # relatório em HTML
    python3 server/smartfield/bancada.py --varredura                # cada comando isolado (estudo_comandos)
    python3 server/smartfield/bancada.py --n 200 --minuto posse     # Etapa 3: o motor de antes (o minuto com tempo é o padrão desde 06/12)

Fontes:
  [OF]  openfootball/football.json (CC0), Big 5 2014–24 sem 19/20 e 20/21, 14.534 jogos; faixa P10–P90 por liga-temporada
        (compilado pelo sim-bench do Openfoot Manager).
  [PL]  premierleague.com, "Season trends: Clinical finishing key to record goals total", 27/05/2024 (chutes no alvo).
  [CIES] CIES Football Observatory, Monthly Report n.57 (Poli, Ravenel & Besson, set/2020): cartões nas 5 grandes ligas.
  [OPTA] The Analyst (Opta), bola rolando na Premier League 2023–2027: 55–58 min.
  [OFB]  open-football (Apache 2.0), bandas de aceitação em calibration.rs (orientação: sem fonte primária).
"""
import argparse
import collections
import json
import os
import statistics as st
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from match_simulator import simulate  # noqa: E402
from test_cadeia_lances import entrada  # noqa: E402

PASSES = ("passe", "lancamento", "cruzamento", "apoio", "tabela", "recuo")

# nome: (mín, máx, proveniência, fonte, rótulo)
METAS = {
    "gols":            (2.555, 3.123, "medida", "OF", "gols por partida"),
    "casa_vence":      (41.8, 48.4, "medida", "OF", "vitória da casa (%)"),
    "no_alvo":         (45.0, 50.0, "citada", "PL", "chutes no alvo, sem bloqueados (%)"),
    "amarelos":        (3.39, 5.27, "citada", "CIES", "amarelos por partida"),
    "vermelhos":       (0.12, 0.27, "citada", "CIES", "vermelhos por partida"),
    "bola_rolando":    (55.0, 58.0, "citada", "OPTA", "bola rolando (min)"),
    "chutes":          (18.0, 32.0, "orientacao", "OFB", "chutes por partida"),
    "passes_ok":       (75.0, 88.0, "orientacao", "OFB", "passes certos (%)"),
    "passes":          (600.0, 1100.0, "orientacao", "-", "passes por partida (ambos)"),
    "faltas":          (18.0, 28.0, "orientacao", "OFB", "faltas por partida"),
    "escanteios":      (8.0, 14.0, "orientacao", "OFB", "escanteios por partida"),
    "penaltis":        (0.18, 0.35, "orientacao", "OFB", "pênaltis por partida"),
    "empates":         (22.0, 30.0, "orientacao", "-", "empates (%)"),
    "posse_dif20":     (55.0, 65.0, "orientacao", "-", "posse do melhor com 20+ de força (%)"),
    "sim_ms_p95":      (0.0, 1000.0, "orientacao", "prompt", "simulação de 90' headless, P95 (ms)"),
}
QUARTOS_REAL = [11, 14, 16, 15, 18, 26]  # % dos gols por quarto de hora (open-football, orientação)


def medir(n: int, base: int = 2000) -> dict:
    R = collections.defaultdict(list)
    res = collections.Counter()
    quartos = [0] * 6
    ms = []
    for i in range(base, base + n):
        e = entrada(i)
        e.pop("mode", None)
        e.pop("first_half", None)
        t = time.perf_counter()
        p = simulate(e)
        ms.append((time.perf_counter() - t) * 1000)
        h, a = p["home_score"], p["away_score"]
        ts = p["team_stats"]
        res["casa" if h > a else "fora" if a > h else "empate"] += 1
        R["gols"].append(h + a)
        sh = ts["home"]["shots"] + ts["away"]["shots"]
        R["chutes"].append(sh)
        k = collections.Counter(ev["kind"].rsplit("_", 1)[0] for ev in p["events"])
        R["no_alvo"].append(100 * (k["goal"] + k["save"] + k["penalty"]) / max(1, sh))
        R["amarelos"].append(k["yellow"])
        R["vermelhos"].append(k["red"])
        R["penaltis"].append(k["penalty"])
        for ev in p["events"]:
            if ev["kind"].startswith("goal"):
                quartos[min(5, (ev["minute"] - 1) // 15)] += 1
        fh, fa = e["home_team"]["strength"], e["away_team"]["strength"]
        dif = abs(fh - fa)
        melhor = ts["home"]["possession_pct"] if fh >= fa else ts["away"]["possession_pct"]
        if dif >= 20:
            R["posse_dif20"].append(melhor)
        # posse do melhor por faixa de diferença de força (0 / 5 / 10 / 20): tem de subir com a diferença
        R[f"posse_faixa{0 if dif < 5 else 5 if dif < 10 else 10 if dif < 20 else 20}"].append(melhor)
        ok = tot = 0
        for j in p.get("jogadas", []):
            for ac in j["acoes"]:
                if ac["t"] in PASSES:
                    tot += 1
                    ok += 0 if ac.get("ok") == 0 else 1
        R["passes_ok"].append(100 * ok / max(1, tot))
        R["passes"].append(tot)
        R["faltas"].append(ts["home"]["fouls"] + ts["away"]["fouls"])
        R["escanteios"].append(sum(1 for j in p.get("jogadas", []) if j.get("inicio") == "escanteio"))
        # Bola rolando: só existe com a linha do tempo (Etapa 3: `jogadas[].t0/t1` em segundos de jogo).
        rol = sum(max(0.0, j["t1"] - j["t0"]) for j in p.get("jogadas", []) if "t0" in j and "t1" in j)
        if rol:
            R["bola_rolando"].append(rol / 60.0)
    out = {k: st.mean(v) for k, v in R.items() if v}
    out["casa_vence"] = 100 * res["casa"] / n
    out["empates"] = 100 * res["empate"] / n
    out["fora_vence"] = 100 * res["fora"] / n
    out["sim_ms_p95"] = sorted(ms)[int(0.95 * (len(ms) - 1))]
    out["posse_por_forca"] = {k[11:]: round(st.mean(v), 1) for k, v in sorted(R.items(), key=lambda kv: int(kv[0][11:]) if kv[0].startswith("posse_faixa") else -1) if k.startswith("posse_faixa")}
    tg = max(1, sum(quartos))
    out["quartos"] = [round(100 * q / tg) for q in quartos]
    out["n"] = n
    return out


def determinismo(sementes=(2000, 2001, 2002)) -> bool:
    """A mesma semente dá o mesmo plano, byte a byte (o servidor recalcula a custódia: se isto quebra, tudo quebra)."""
    for i in sementes:
        a, b = entrada(i), entrada(i)
        for e in (a, b):
            e.pop("mode", None)
            e.pop("first_half", None)
        pa, pb = simulate(a), simulate(b)
        for p in (pa, pb):  # carimbo de relógio, não é jogo
            p.pop("generated_at_ms", None)
            p.pop("duration_ms", None)
        if json.dumps(pa, sort_keys=True) != json.dumps(pb, sort_keys=True):
            return False
    return True


def julgar(out: dict) -> list:
    linhas = []
    for k, (lo, hi, prov, fonte, rot) in METAS.items():
        v = out.get(k)
        if v is None:
            linhas.append((k, rot, None, lo, hi, prov, fonte, "—"))
            continue
        dentro = lo <= v <= hi
        sinal = "✓" if dentro else ("✗" if prov in ("medida", "citada") else "~")
        linhas.append((k, rot, v, lo, hi, prov, fonte, sinal))
    return linhas


def imprimir(out: dict, base: dict = None) -> int:
    linhas = julgar(out)
    print(f"\nBANCADA — {out['n']} partidas (sementes entrada(2000…))\n")
    print(f"{'':2}{'métrica':42}{'hoje':>9}{'base':>9}  {'meta':>13}  proveniência")
    reprova = 0
    for k, rot, v, lo, hi, prov, fonte, sinal in linhas:
        b = base.get(k) if base else None
        vs = f"{v:9.2f}" if v is not None else f"{'—':>9}"
        bs = f"{b:9.2f}" if isinstance(b, (int, float)) else f"{'':>9}"
        print(f"{sinal:2}{rot:42}{vs}{bs}  {lo:>6g}–{hi:<6g}  {prov} [{fonte}]")
        if sinal == "✗":
            reprova += 1
    print(f"\ngols por quarto de hora: {out['quartos']} (orientação: {QUARTOS_REAL})")
    print(f"posse do melhor por diferença de força (0/5/10/20+): {out.get('posse_por_forca')}")
    print(f"casa / empate / fora: {out['casa_vence']:.0f} / {out['empates']:.0f} / {out['fora_vence']:.0f} %")
    med = sum(1 for l in linhas if l[5] in ("medida", "citada") and l[2] is not None)
    print(f"\nmetas com fonte: {med - reprova}/{med} dentro · orientação: "
          f"{sum(1 for l in linhas if l[5] == 'orientacao' and l[7] == '✓')}/{sum(1 for l in linhas if l[5] == 'orientacao' and l[2] is not None)} dentro")
    return reprova


def html(out: dict, caminho: str) -> None:
    lin = "".join(
        f"<tr class='{s}'><td>{r}</td><td>{'—' if v is None else f'{v:.2f}'}</td><td>{lo:g}–{hi:g}</td><td>{p} [{f}]</td><td>{s}</td></tr>"
        for _, r, v, lo, hi, p, f, s in julgar(out))
    doc = f"""<!doctype html><meta charset=utf-8><title>Bancada OLEFOOT</title>
<style>body{{font:14px system-ui;margin:24px;background:#0b0d12;color:#eee}}td,th{{padding:6px 10px;border-bottom:1px solid #333}}
tr.✗ td{{color:#ff8a8a}}tr.✓ td:last-child{{color:#7be07b}}tr.~ td{{color:#e8c66a}}</style>
<h1>Bancada — {out['n']} partidas</h1><table><tr><th>métrica</th><th>hoje</th><th>meta</th><th>proveniência</th><th></th></tr>{lin}</table>
<p>gols por quarto de hora: {out['quartos']} · casa/empate/fora: {out['casa_vence']:.0f}/{out['empates']:.0f}/{out['fora_vence']:.0f}%</p>"""
    with open(caminho, "w", encoding="utf-8") as fh:
        fh.write(doc)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=200)
    ap.add_argument("--salvar-base", action="store_true")
    ap.add_argument("--base", action="store_true")
    ap.add_argument("--html")
    ap.add_argument("--varredura", action="store_true")
    ap.add_argument("--estrito", action="store_true", help="sai com erro se uma meta com fonte reprovar")
    ap.add_argument("--minuto", choices=["inteiro", "posse"], help="Etapa 3: o minuto com tempo é o padrão; 'posse' = o motor de antes (OLEFOOT_MINUTO=posse)")
    a = ap.parse_args()
    if a.minuto:
        os.environ["OLEFOOT_MINUTO"] = a.minuto
    if a.varredura:
        os.execv(sys.executable, [sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "estudo_comandos.py"), "--n", str(max(a.n, 1000))])
    out = medir(a.n)
    pasta = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bancada")
    arq = os.path.join(pasta, f"base-{a.n}.json")
    base = None
    if a.base and os.path.exists(arq):
        with open(arq, encoding="utf-8") as fh:
            base = json.load(fh)
    reprova = imprimir(out, base)
    det = determinismo()
    print(f"determinismo (mesma semente = mesmo plano): {'✓' if det else '✗ QUEBROU'}")
    if a.salvar_base:
        os.makedirs(pasta, exist_ok=True)
        with open(arq, "w", encoding="utf-8") as fh:
            json.dump(out, fh, indent=1)
        print(f"base salva em {arq}")
    if a.html:
        html(out, a.html)
        print(f"relatório em {a.html}")
    if not det or (a.estrito and reprova):
        sys.exit(1)


if __name__ == "__main__":
    main()
