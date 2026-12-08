"""
niveis.py — OS TRÊS NÍVEIS DE SIMULAÇÃO (Etapa 8, docs/match-engine/ROADMAP.md: "Liga Global").

- COMPLETA: o motor de posses inteiro (`motor_posses.simular`), para a partida que o jogador vê ou comanda.
- INSTANTÂNEA: o mesmo motor, uma posse por minuto e sem o que só serve para assistir (cadeia de lance, momento
  decisivo, beats do analista, narração). Para as outras partidas da rodada. Entrada: `nivel: "instantanea"`.
- SÓ PLACAR: Poisson pela força (`server/src/lib/partida/soPlacar.ts`, o mesmo arquivo no aparelho e no servidor),
  para ligas fora do foco. Cada partida tem o seu fio de sorteio (competição|casa|fora|data): não depende da ordem.

Este arquivo tem o que as réguas dos três níveis usam: o time gerado em volta de uma força (os atributos dos titulares
~ força ± 6, para a força do time e a dos jogadores contarem a mesma história) e a entrada de uma partida.
"""
import random
from typing import Any, Dict, List

POS = [("GOL", "gk"), ("LD", "def"), ("ZAG", "def"), ("ZAG", "def"), ("LE", "def"), ("VOL", "mid"), ("MC", "mid"),
       ("MEI", "mid"), ("PD", "attack"), ("ATA", "attack"), ("PE", "attack")]
ATRIBUTOS = ("finalizacao", "passe", "marcacao", "velocidade", "fisico", "confianca", "drible", "tatico",
             "mentalidade", "cabeceio", "bola_parada", "penalti")
DESVIO = 6


def time_da_forca(r: random.Random, lado: str, forca: int) -> List[Dict[str, Any]]:
    """Onze titulares com os atributos em volta da força do time."""
    out = []
    for i, (pos, role) in enumerate(POS):
        p = {"id": f"{lado}-{i}", "name": f"{lado.upper()} {i}", "pos": pos, "role": role, "fair_play": 70,
             "fatigue": r.randint(0, 30), "pe": r.choice(["left", "right"])}
        for k in ATRIBUTOS:
            p[k] = max(30, min(99, round(r.gauss(forca, DESVIO))))
        out.append(p)
    return out


def partida(semente: str, forca_casa: int, forca_fora: int) -> Dict[str, Any]:
    """A entrada de uma partida de liga entre duas forças (sem DNA, sem comando, sem plano salvo)."""
    r = random.Random(f"niveis|{semente}")
    return {
        "seed": f"niveis-{semente}", "home_short": "CAS", "away_short": "VIS",
        "home_team": {"strength": forca_casa, "lineup": time_da_forca(r, "home", forca_casa)},
        "away_team": {"strength": forca_fora, "lineup": time_da_forca(r, "away", forca_fora)},
    }


# As diferenças de força medidas (casa − fora) e as forças de base (a liga mais fraca e a mais forte).
DIFERENCAS = (-20, -10, -5, 0, 5, 10, 20)
BASES = (62, 78)


# ── INSTANTÂNEA ──────────────────────────────────────────────────────────────────────────────────────────────────────
# Medido em 07/12 (20 partidas, cProfile): cadeia de lance, momento decisivo, beats do analista, nomes de skill e
# narração somam < 2% do tempo do motor. A meta do roteiro (< 5 ms) não sai de cortar peças: o custo (~50 ms) é o
# miolo das posses. O que a instantânea ganha é o TAMANHO: o plano completo tem ~175 KB (118 KB são as jogadas do 3D);
# o instantâneo, o placar, os eventos que contam e os números. E o placar é o MESMO da completa na mesma semente.
EVENTOS_QUE_CONTAM = ("goal_", "penalty_", "yellow_", "red_", "injury_")
CAMPOS_DO_EVENTO = ("minute", "kind", "actor_id", "actor_name", "actor_side", "xg", "assist_id", "text")


def enxuto(plano: Dict[str, Any]) -> Dict[str, Any]:
    """O plano da partida instantânea: placar, eventos que contam, números do jogo e o melhor em campo."""
    return {
        "version": plano.get("version"), "motor": plano.get("motor"), "nivel": "instantanea",
        "seed": plano.get("seed"), "mode": plano.get("mode"), "start_minute": plano.get("start_minute"),
        "home_score": plano["home_score"], "away_score": plano["away_score"],
        "events": [{k: e[k] for k in CAMPOS_DO_EVENTO if k in e} for e in plano.get("events", [])
                   if str(e.get("kind", "")).startswith(EVENTOS_QUE_CONTAM)],
        "possession_home_pct": plano.get("possession_home_pct"),
        "team_stats": plano.get("team_stats"),
        "mvp_projection": plano.get("mvp_projection"),
    }
