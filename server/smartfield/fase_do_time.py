"""
A FASE DO TIME — Etapa 2 do roadmap (docs/match-engine/ROADMAP.md). As 8 fases do open-football (só a ideia e o
limiar; nenhum código), calculadas UMA vez por posse no motor e entregues ao campo no plano (`jogadas[].fase`), pra que
o 2D não precise adivinhar o que o time está fazendo:

  com a bola    saida (terço de trás) · progressao (meio) · ataque (terço final) · transicao_ofensiva (logo depois do roubo)
  sem a bola    transicao_defensiva (logo depois de perder) · pressao_alta · bloco_medio · bloco_baixo

A postura sem a bola vem do ESTILO vigente (comando do técnico) e, sem estilo, do DNA + intensidade, com o limiar do
open-football: `pressao + 0,5·postura ≥ 0,8` → pressão alta; `≤ 0,45` → bloco baixo. Função pura: não sorteia nada, não
mexe em número nenhum do motor (a régua confere o plano byte a byte, fora o campo `fase`).
"""
from typing import Dict, Optional

FASES_COM_BOLA = ("saida", "progressao", "ataque")
#: até quantas ações depois do roubo a posse ainda é transição (a mesma janela do contra-ataque do motor)
JANELA_DA_TRANSICAO = 3
POSTURA = {"offensive": 1.0, "balanced": 0.5, "neutral": 0.5, "defensive": 0.0}
ESTILO_PARA_BLOCO = {"press": "pressao_alta", "defend": "bloco_baixo", "counter": "bloco_baixo"}


def em_transicao(roubou: bool, passo: int) -> bool:
    """Logo depois do roubo: quem roubou ataca a defesa desarrumada; quem perdeu corre de volta."""
    return roubou and passo <= JANELA_DA_TRANSICAO


def fase_com_bola(terco: int, roubou: bool, passo: int) -> str:
    if em_transicao(roubou, passo):
        return "transicao_ofensiva"
    return FASES_COM_BOLA[max(0, min(2, terco))]


def bloco_sem_bola(estilo: Optional[str], dna: Optional[Dict[str, float]], intensidade: Optional[str]) -> str:
    """A postura de quem defende (sem a transição): o estilo manda; sem estilo, DNA + intensidade."""
    if estilo in ESTILO_PARA_BLOCO:
        return ESTILO_PARA_BLOCO[estilo]
    pressao = dna["pressao"] if dna else 0.5
    v = pressao + 0.5 * POSTURA.get(intensidade or "balanced", 0.5)
    if v >= 0.8:
        return "pressao_alta"
    if v <= 0.45:
        return "bloco_baixo"
    return "bloco_medio"


def fase_sem_bola(roubou: bool, passo: int, estilo: Optional[str], dna: Optional[Dict[str, float]], intensidade: Optional[str]) -> str:
    if em_transicao(roubou, passo):
        return "transicao_defensiva"
    return bloco_sem_bola(estilo, dna, intensidade)
