"""
posicao.py — O JOGADOR FORA DE POSIÇÃO (Etapa 7, docs/match-engine/ROADMAP.md).

O aparelho manda, além da posição do jogador (`pos`), a posição do LUGAR em que ele joga na escalação (`pos_slot`,
src/entities/lineup.ts PITCH_SLOT_ORDER). Antes o motor só via a do jogador: o zagueiro escalado de atacante jogava de
zagueiro, no lugar de zagueiro. Agora:

- ele OCUPA o lugar da escalação (a célula da grade é a de `pos_slot`);
- e rende menos ali: ×`OUTRA_POSICAO` numa posição da mesma linha (zagueiro de lateral, volante de meia), ×`OUTRA_LINHA`
  noutra linha (zagueiro de atacante) — valores do Openfoot Manager, só a ideia, sem código.

Sem `pos_slot` (o adversário da máquina, os testes), ou igual a `pos`: nada muda.
Chave: `fora_de_posicao: false` na entrada, ou OLEFOOT_POSICAO=0, desliga.
"""
from typing import Any, Dict, Optional

OUTRA_POSICAO = 0.967
OUTRA_LINHA = 0.90

LINHA: Dict[str, str] = {
    "GOL": "g", "GK": "g",
    "ZAG": "d", "CB": "d", "LAT": "d", "LE": "d", "LB": "d", "LD": "d", "RB": "d",
    "VOL": "m", "DM": "m", "MC": "m", "CM": "m", "MEI": "m", "AM": "m", "ME": "m", "MD": "m",
    "PE": "a", "LW": "a", "PD": "a", "RW": "a", "ATA": "a", "CA": "a", "SA": "a", "ST": "a",
}


def fator(pos: Optional[str], pos_slot: Optional[str]) -> float:
    """1 na posição dele; `OUTRA_POSICAO` na mesma linha; `OUTRA_LINHA` noutra (ou posição que o motor não conhece)."""
    a, b = str(pos or "").upper(), str(pos_slot or "").upper()
    if not b or a == b:
        return 1.0
    la, lb = LINHA.get(a), LINHA.get(b)
    if la is None or lb is None:
        return 1.0
    return OUTRA_POSICAO if la == lb else OUTRA_LINHA


def aplicar(p: Dict[str, Any]) -> float:
    """Escreve no jogador o fator (`_op`, lido por motor_posses._efetivo). Devolve o fator."""
    f = fator(p.get("pos"), p.get("pos_slot"))
    p["_op"] = f
    return f
