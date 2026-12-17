"""OLEFOOT-EPIC-LAYER (16/12) — a biblioteca de jogadas, tirada de partidas reais assistidas quadro a quadro.

O motor de posses escolhe um toque de cada vez. Esta camada dá INTENÇÃO à posse: quando a bola chega num lugar que pede
uma jogada conhecida (o ponta aberto, o lateral que passa por fora, a arrancada depois da roubada), o time escolhe uma e
os próximos toques vão atrás dela. Ela só EMPURRA a escolha e dá a direção do toque: quem ganha cada duelo, o xG e o
placar continuam saindo das mesmas contas do motor. Falhou um passo ou o portador preferiu outra coisa, a jogada morre ali.

Como cada jogada foi contada nas partidas reais: docs/match-engine/EPIC-LAYER.md. A régua: estudo_epic.py.
OLEFOOT_EPIC=0 = o motor sem a camada.
"""
from __future__ import annotations

import os
import random
from typing import Any, Dict, List, Optional, Tuple

Passo = Tuple[str, str]  # (ação do motor, direção: "" | "dentro" | "fundo" | "por_fora" | "gol")

# Calibração da camada (medida em estudo_epic.py e travada em test_motor_posses.py).
CAL_EPIC: Dict[str, float] = {
    "chance": 0.55,        # chance de o portador ver uma jogada quando a situação pede (vezes a afinidade)
    "forca": 2.2,          # quanto a jogada puxa a próxima ação (o sorteio do motor tem temperatura ~0,5)
    "freia_costas": 0.60,  # a bola nas costas saía 2× mais que no real: pesa menos quando não é a jogada escolhida
    "escanteio_curto": 0.13,
    "falta_longa": 0.20,   # falta do meio-campo ofensivo levantada na área
    "espaco_arrancada": 1.3,  # só arranca com campo livre à frente (em desvios do normal)
    "attr_div": 120.0,     # quanto o atributo pesa em ver a jogada (45 = o craque vê muito mais: goleadas 6 → 8%)
    "falta_k": 0.72,       # com a bola mais conduzida, cada condução derruba menos: faltas e cartões ficam no real
}
# Régua: OLEFOOT_EPIC_CAL="falta_k=0.7,chance=0.7" testa um ajuste sem mexer no padrão.
for _kv in filter(None, os.environ.get("OLEFOOT_EPIC_CAL", "").split(",")):
    _k, _v = _kv.split("=")
    CAL_EPIC[_k.strip()] = float(_v)


class Jogada:
    __slots__ = ("id", "nome", "passos", "peso", "classes", "dna", "attr")

    def __init__(self, id: str, nome: str, passos: List[Passo], peso: float, classes: Dict[str, float], dna: Dict[str, float], attr: str) -> None:
        self.id, self.nome, self.passos, self.peso, self.classes, self.dna, self.attr = id, nome, passos, peso, classes, dna, attr


BIBLIOTECA: Dict[str, Jogada] = {j.id: j for j in [
    # Robben, Messi e Ronaldinho: aberto, conduz em diagonal pra dentro, passa pelo marcador e bate.
    Jogada("corta_pra_dentro", "ponta corta pra dentro e bate", [("conducao", "dentro"), ("drible", "dentro"), ("chute", "")], 1.0,
           {"ponta_driblador": 1.8, "velocista": 1.3, "matador": 1.3}, {"vertical": 0.4}, "drible"),
    # Neymar e Iniesta contra o PSG, Racing 1992: leva no fundo e rola rasteiro pra quem chega.
    Jogada("linha_de_fundo", "vai à linha de fundo e rola pra trás", [("conducao", "fundo"), ("atras", "")], 1.8,
           {"velocista": 1.6, "ponta_driblador": 1.3, "lateral_apoiador": 1.5}, {"vertical": 0.3}, "velocidade"),
    Jogada("encara_e_fundo", "encara o lateral, ganha o fundo e rola pra trás", [("drible", "fundo"), ("atras", "")], 1.3,
           {"ponta_driblador": 1.8, "velocista": 1.2}, {"vertical": 0.2}, "drible"),
    # Alaba, Marcelo, Daniel Alves: o ponta segura e o lateral passa por fora.
    Jogada("lateral_por_fora", "o lateral passa por fora e cruza", [("passe", "por_fora"), ("conducao", "fundo"), ("cruzamento", "")], 0.8,
           {"maestro": 1.3, "falso_9": 1.2, "lateral_apoiador": 1.2}, {"posse": 0.5}, "passe"),
    # Cristiano e Marcelo na prorrogação, Messi contra o City: roubou, arranca com a bola até a área.
    Jogada("arrancada", "rouba e arranca com a bola", [("conducao", "gol"), ("conducao", "gol")], 1.0,
           {"velocista": 1.8, "box_to_box": 1.4, "ponta_driblador": 1.3}, {"vertical": 0.8, "posse": -0.3}, "velocidade"),
    # Messi até a meia-lua, Kléberson e Rivaldo em 2002: o meia conduz por dentro, dribla e resolve.
    Jogada("conduz_por_dentro", "o meia conduz por dentro e dribla na entrada da área", [("conducao", "gol"), ("drible", "gol")], 1.3,
           {"maestro": 1.3, "meia_chegada": 1.6, "falso_9": 1.5, "box_to_box": 1.2}, {"vertical": 0.2}, "drible"),
    # O toque e devolve que fura o bloco baixo.
    Jogada("tabela_e_entra", "tabela e entra na área", [("tabela", ""), ("conducao", "gol")], 0.5,
           {"maestro": 1.5, "falso_9": 1.6, "pivo": 1.5}, {"posse": 0.8}, "passe"),
]}


def ligada(input_data: Dict[str, Any]) -> bool:
    if input_data.get("epic") is False:
        return False
    return os.environ.get("OLEFOOT_EPIC", "1") != "0"


def _cabem(t: int, c: int, bp: Tuple[float, float], transicao: bool, espaco: float) -> List[str]:
    """As jogadas que a situação pede (a bola em bp: prof 0 = o próprio gol, 1 = o deles; `espaco` = a sobra à frente)."""
    prof = bp[0]
    if transicao:
        return ["arrancada"] if 0.30 <= prof <= 0.70 and espaco >= CAL_EPIC["espaco_arrancada"] else []
    if c != 1:
        if 0.52 <= prof < 0.88:
            return ["corta_pra_dentro", "linha_de_fundo", "encara_e_fundo", "lateral_por_fora"]
        return []
    if 0.55 <= prof < 0.84:
        return ["conduz_por_dentro", "tabela_e_entra"]
    return []


def escolher(rng: random.Random, portador: Dict[str, Any], t: int, c: int, bp: Tuple[float, float], transicao: bool,
             dna: Dict[str, float], urg: float, tem_lateral: bool, espaco: float) -> Optional[Jogada]:
    """A jogada que o portador vê agora, ou nenhuma. `dna` = os desvios do time (posse, vertical…, −0,5 a +0,5)."""
    cands: List[Tuple[Jogada, float]] = []
    for k in _cabem(t, c, bp, transicao, espaco):
        if k == "lateral_por_fora" and (not tem_lateral or portador.get("role") == "def"):
            continue
        if k == "corta_pra_dentro" and portador.get("role") == "def":
            continue
        j = BIBLIOTECA[k]
        w = j.peso * j.classes.get(portador.get("classe") or "", 1.0)
        w *= max(0.3, 1.0 + (float(portador.get(j.attr, 60)) - 65.0) / CAL_EPIC["attr_div"])
        w *= max(0.3, 1.0 + sum(v * dna.get(d, 0.0) for d, v in j.dna.items()))
        if k == "corta_pra_dentro":  # o pé trocado: o canhoto na direita e o destro na esquerda cortam mais
            pe = portador.get("pe")
            w *= 1.6 if (pe == "left" and c == 2) or (pe == "right" and c == 0) else 1.0
        cands.append((j, w))
    if not cands:
        return None
    total = sum(w for _, w in cands)
    media = total / len(cands)
    if rng.random() >= min(0.9, CAL_EPIC["chance"] * (0.5 + 0.5 * media) * (1.0 + 0.5 * max(0.0, urg))):
        return None
    r = rng.random() * total
    for j, w in cands:
        r -= w
        if r <= 0:
            return j
    return cands[-1][0]


def direcao(dire: str, bp: Tuple[float, float], avanco: float, r: float) -> Optional[Tuple[float, float]]:
    """Pra onde a condução/drible leva a bola, quando a jogada tem direção. `avanco` é o do motor; `r` ∈ [0, 1)."""
    x, z = bp
    lado = -1.0 if z < 0.5 else 1.0
    if dire == "dentro":
        return (min(0.90, x + 0.65 * avanco), z - lado * min(abs(z - 0.5), 0.11 + 0.07 * r))
    if dire == "fundo":
        return (min(0.94, x + 1.15 * avanco), max(0.07, min(0.93, 0.5 + lado * max(0.335, abs(z - 0.5)))))
    if dire == "gol":
        return (min(0.92, x + 1.1 * avanco), z + (0.5 - z) * 0.22)
    return None


def lateral_do_lado(of_tab: Dict[Tuple[int, int], List[Tuple[Dict[str, Any], float]]], c: int, excluir: str) -> Optional[Dict[str, Any]]:
    """O lateral (defensor) que ocupa o corredor no ataque, pra passar por fora."""
    melhor, peso = None, 0.04
    for t in (1, 2):
        for p, w in of_tab[(t, c)]:
            if p.get("role") == "def" and p["id"] != excluir and w > peso:
                melhor, peso = p, w
    return melhor
