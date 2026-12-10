"""
psicologia.py — A CABEÇA DO JOGADOR (Etapa 7, docs/match-engine/ROADMAP.md: "O banco que pensa").

Três coisas, todas pela alavanca que o motor já tem (o atributo efetivo, `motor_posses._efetivo`, e o `mando` do duelo):

1. NERVOSISMO NO COMEÇO, QUE PASSA. No apito a EXECUÇÃO (passe, drible, finalização, cabeceio, bola parada) perde até
   `NERVOS_NO_APITO` (clássico: ×1,5); o nervosismo cai com o tempo, τ de 10 a 30 minutos pela compostura
   (`mentalidade`: 99 → 10 min, 1 → 30 min). Marcar e correr não: tirado de todos os atributos, o nervosismo dos dois
   lados se anulava no duelo (estudo_psicologia, 2.000 partidas, 07/12: +0,01 pp de erro no começo).
2. CONFIANÇA QUE ANDA COM O JOGO. Quem faz o gol: confiança ×(1 + `CONFIANCA_DO_GOL`). Quem perdeu a bola que virou o
   gol do rival: ×(1 + `CONFIANCA_DO_ERRO`). A confiança já pesa no xG de quem chuta e no goleiro.
3. O MOMENTO PÓS-GOL NO DUELO. O `momentum_shock` (±12–14 no gol, ×0,90 por minuto) já empurrava o domínio; agora
   também entra no duelo, como o mando: `CHOQUE_NO_DUELO` pontos de atributo por ponto de choque.
4. A MORAL DO INCENTIVO. O grito "incentivar" (do manager ou do técnico deles) levanta a EXECUÇÃO do time em
   `MORAL_DO_INCENTIVO` enquanto vale (os 10 minutos do grito). Antes ele só mexia no DNA (intensidade, vertical) e não
   rendia gol nenhum: o estudo_comandos reprovava "incentivar" desde a Fase 3 (GF −0,04, quer +0,04).

Chave: `psicologia: false` na entrada, ou OLEFOOT_PSICOLOGIA=0, desliga as quatro (o motor de antes).
"""
import math
from typing import Any, Dict, Optional

# −8% na execução no apito (6 pontos num atributo 80; cai à metade em 7 a 21 minutos). estudo_psicologia, 2.000, 07/12:
# 5% dava +0,50 pp de erro no começo; 8% dá +0,77 pp, e o equilíbrio fica igual (±1 pp).
NERVOS_NO_APITO = 0.08
NERVOS_NO_CLASSICO = 1.5
TAU_MIN, TAU_MAX = 10.0, 30.0
CONFIANCA_DO_GOL = 0.10
CONFIANCA_DO_ERRO = -0.20
# Choque de 14 (o gol) → 5,6 pontos no duelo (o mando de campo é 4), e cai ×0,90 por minuto: em 7 minutos é a metade.
# (0,10 dava 1,4 ponto e não se via: −0,05 pp de erro em quem marcou; 0,40 dá −0,59 pp. Estudo de 07/12.)
CHOQUE_NO_DUELO = 0.40
# +6% na execução por 10 minutos (4,8 pontos num atributo 80). estudo_comandos, 600 partidas, 07/12: 3% dava GF +0,02
# (ruído), 5% +0,03, 8% +0,13; a meta é +0,04 sem virar atalho (≤ +6 pp).
MORAL_DO_INCENTIVO = 0.06
DURACAO_DO_INCENTIVO = 10  # = comandos_ao_vivo.DURACAO_GRITO


def nervos(p: Dict[str, Any], minuto: int, classico: bool = False) -> float:
    """Fração tirada do atributo efetivo neste minuto (0 = calmo)."""
    comp = max(1.0, min(99.0, float(p.get("mentalidade", 60))))
    tau = TAU_MAX - (TAU_MAX - TAU_MIN) * (comp - 1.0) / 98.0
    n0 = NERVOS_NO_APITO * (NERVOS_NO_CLASSICO if classico else 1.0)
    return n0 * math.exp(-max(0, minuto - 1) / tau)


def depois_do_gol(autor: Optional[Dict[str, Any]], culpado: Optional[Dict[str, Any]]) -> None:
    """A confiança anda: quem marcou sobe, quem perdeu a bola do lance cai (in place, 1..99)."""
    if autor is not None:
        autor["confianca"] = max(1, min(99, round(autor["confianca"] * (1.0 + CONFIANCA_DO_GOL))))
    if culpado is not None and culpado is not autor:
        culpado["confianca"] = max(1, min(99, round(culpado["confianca"] * (1.0 + CONFIANCA_DO_ERRO))))


def moral(comandos, minuto: int) -> float:
    """Fator da execução pelo incentivo ativo neste minuto (1 = sem grito)."""
    ativo = any(c.get("tipo") == "incentivar" and c["minuto"] <= minuto < c["minuto"] + DURACAO_DO_INCENTIVO for c in comandos)
    return 1.0 + MORAL_DO_INCENTIVO if ativo else 1.0


def bonus_do_choque(choque: float) -> float:
    """Pontos de duelo a favor da CASA (negativo = do visitante) pelo momento pós-gol."""
    return CHOQUE_NO_DUELO * choque



# ── 5. PERSONALIDADE (LEGACY 5 · F7 inovar 3, 10/12) ───────────────────────────────────────────────────────────────────
# O jogador não é só atributo: o LÍDER (a cabeça mais forte do time em campo, mentalidade ≥ 88) segura o time depois do gol
# sofrido — o choque do gol contra eles cai `LIDER_SEGURA`; o ESQUENTADO (fair play ≤ 40) perde a cabeça nos 10 minutos
# depois do gol sofrido — derruba e leva amarelo `ESQUENTADO_FALTA` mais. Chave: `personalidade: false` ou
# OLEFOOT_PERSONALIDADE=0 (e desliga junto com a psicologia). Régua: estudo_psicologia.py (itens 6 e 7).
LIDER_MENTALIDADE = 88  # (as entradas do estudo: o melhor de cada time tem 81–92 — com 80 todo time tinha líder)
LIDER_SEGURA = 0.4
ESQUENTADO_FAIR = 40
ESQUENTADO_MINUTOS = 10
ESQUENTADO_FALTA = 0.6


def personalidade_ligada(input_data: Dict[str, Any]) -> bool:
    import os
    if input_data.get("personalidade") is False:
        return False
    return os.environ.get("OLEFOOT_PERSONALIDADE", "1") != "0"


def lider(lineup, fora) -> Optional[Dict[str, Any]]:
    """O líder em campo (o de maior mentalidade, se ≥ LIDER_MENTALIDADE)."""
    cands = [p for p in lineup if p["id"] not in fora and float(p.get("mentalidade", 0)) >= LIDER_MENTALIDADE]
    return max(cands, key=lambda p: (float(p.get("mentalidade", 0)), p["id"])) if cands else None


def choque_sofrido(choque: float, lineup_que_sofreu, fora) -> float:
    """O choque do gol (em módulo) que o time que sofreu sente: menor com o líder em campo."""
    return choque * (1.0 - LIDER_SEGURA) if lider(lineup_que_sofreu, fora) is not None else choque


def esquentado(p: Optional[Dict[str, Any]], minuto: int, sofreu_em: Optional[int]) -> float:
    """Fator da falta/amarelo de quem defende (1 = cabeça fria)."""
    if p is None or sofreu_em is None or float(p.get("fair_play", 60)) > ESQUENTADO_FAIR:
        return 1.0
    return 1.0 + ESQUENTADO_FALTA if 0 <= minuto - sofreu_em <= ESQUENTADO_MINUTOS else 1.0
