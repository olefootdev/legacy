"""
tecnico.py — O BANCO QUE PENSA (Etapa 7, docs/match-engine/ROADMAP.md): o técnico do adversário com POSTURA CONTÍNUA.

O time de fora sem plano salvo (o adversário da máquina) jogava o jogo inteiro no DNA, sem reagir ao placar. Agora
um técnico lê o jogo nos MOMENTOS DE REAÇÃO (a cada 5', no intervalo, aos 60', 70', 80', depois de um gol e de uma
expulsão — a ideia do Openfoot Manager) e decide uma POSTURA de −1 (segurar) a +1 (ir pra cima).

A postura (ideia do open-football, sem código): o RESTO DO JOGO é um Poisson por time (gols esperados por minuto pela
força de cada um, com o expulso contado). Com ele, os pontos esperados (3·vitória + empate) do placar de agora, de
um gol a mais e de um gol a menos:
    ganho = PE(+1) − PE(agora)   ·   perda = PE(agora) − PE(−1)   ·   postura = (ganho − perda) / (ganho + perda)
Perdendo no fim, um gol vale muito e sofrer outro quase nada → +1. Ganhando por um no fim → −1. Empate entre iguais → 0.

Os BOTÕES em corrente (ideia do OFM, nos estilos que o motor já tem — comandos_ao_vivo.ESTILOS):
  - atrás:   a bola no pé (`possession`) → todo mundo à frente (`attack`) + `incentivar`;
    (o OFM começa pela linha alta; aqui a `press` no 1º degrau passava a média de gols do intervalo travado do motor —
    3,14 contra o teto de 3,123 no test_motor_posses, 07/12 — e a posse no 1º degrau dá 3,10)
  - à frente: linha baixa (`counter`) → compacto (`defend`) + `acalmar`.
Degrau 1 com |postura| ≥ `DEGRAU_1`, degrau 2 com |postura| ≥ `DEGRAU_2`.

HISTERESE: o técnico nunca desfaz um comando — na corrente ele só sobe de degrau. Troca de corrente só quando a
postura vira de sinal e passa do degrau 1 (o rival virou o jogo): é um comando novo, não a volta do anterior.

Os comandos saem no mesmo formato dos do manager (minuto, tipo, estilo) e passam pela mesma régua
(dna_no_minuto: teto ±0,15 por eixo; recarga do grito). Determinístico: só o minuto, o placar e a força.
"""
import math
from typing import Any, Dict, List, Optional

from comandos_ao_vivo import RECARGA_GRITO

# Gols por time por minuto numa partida equilibrada: 1,35 por time em 90' (média do motor na bancada, 2,7 por jogo).
GOLS_POR_MINUTO = 1.35 / 90.0
# Quanto a diferença de força (−1..+1, a mesma escala do `diff` do motor: pontos de força ÷ 25) muda a taxa: e^(±0,9).
PESO_DA_FORCA = 0.9
DEGRAU_1 = 0.45  # 07/12, estudo_tecnico (300): 0,35 virava atalho (+6,3 pp de vitória fora); 0,45 = +3,0 pp
DEGRAU_2 = 0.70
# Antes disso o técnico não mexe (o jogo ainda não disse nada).
PRIMEIRO_MINUTO = 10
MOMENTOS = {46, 60, 70, 80}
CORRENTES: Dict[int, List[Dict[str, str]]] = {
    1: [{"estilo": "possession"}, {"estilo": "attack", "grito": "incentivar"}],
    -1: [{"estilo": "counter"}, {"estilo": "defend", "grito": "acalmar"}],
}
# Chave: `tecnico_fora: false` na entrada, ou OLEFOOT_TECNICO=0, desliga (o adversário volta a jogar só no DNA).

# ── O TÉCNICO QUE APRENDE (LEGACY 5 · F7 inovar 4, 10/12) ──
# Ele lê o histórico de comandos do manager (a lista `comandos` inteira, por isso o replan não apaga o que ele viu):
# o estilo que o manager SEGURA há `APRENDE_MIN` minutos ganha a resposta — quem sempre pede posse leva pressão alta;
# quem vai pra cima leva contra-ataque nas costas.
# Só com a postura neutra (o placar manda mais que o hábito: com a corrente ligada, o técnico segue o placar).
# Chave: `aprende: false` ou OLEFOOT_APRENDE=0. Régua: estudo_aprende.py.
APRENDE_MIN = 15
RESPOSTA_AO_HABITO = {"possession": "press", "attack": "counter"}
# (a retranca respondida com posse dava +8 pp de vitória ao MANAGER — estudo_aprende, 200, 10/12: atalho; fica sem resposta)


def habito(comandos_casa, minuto: int) -> Optional[str]:
    """O estilo que o manager segura há APRENDE_MIN minutos (ou None)."""
    est = next((c for c in reversed(comandos_casa or []) if c.get("tipo") == "estilo" and c["minuto"] <= minuto), None)
    if est is None or minuto - est["minuto"] < APRENDE_MIN:
        return None
    return est.get("estilo")
MAX_GOLS = 10


def _poisson(lam: float) -> List[float]:
    p = [math.exp(-lam)]
    for k in range(1, MAX_GOLS + 1):
        p.append(p[-1] * lam / k)
    return p


def pontos_esperados(dele: int, outro: int, lam_dele: float, lam_outro: float) -> float:
    """3·P(vitória) + P(empate) com o resto do jogo em Poisson."""
    a, b = _poisson(lam_dele), _poisson(lam_outro)
    pe = 0.0
    for i, pa in enumerate(a):
        for j, pb in enumerate(b):
            d = dele + i - outro - j
            pe += pa * pb * (3.0 if d > 0 else 1.0 if d == 0 else 0.0)
    return pe


def postura(minuto: int, dele: int, outro: int, diff_dele: float) -> float:
    """−1 (segurar) a +1 (ir pra cima). `diff_dele`: força dele − do outro, na escala −1..+1."""
    resto = max(0.5, 90.0 - minuto)
    d = max(-1.0, min(1.0, diff_dele))
    lam_dele = GOLS_POR_MINUTO * math.exp(PESO_DA_FORCA * d) * resto
    lam_outro = GOLS_POR_MINUTO * math.exp(-PESO_DA_FORCA * d) * resto
    agora = pontos_esperados(dele, outro, lam_dele, lam_outro)
    ganho = pontos_esperados(dele + 1, outro, lam_dele, lam_outro) - agora
    perda = agora - pontos_esperados(dele, outro + 1, lam_dele, lam_outro)
    return 0.0 if ganho + perda <= 1e-9 else (ganho - perda) / (ganho + perda)


class Tecnico:
    """O técnico de um lado. `no_minuto` devolve os comandos novos (e guarda todos em `comandos`)."""

    def __init__(self, primeira_leitura: int = 0) -> None:
        # No replan (o motor refaz o futuro a partir de um minuto) o técnico lê o jogo já no 1º minuto: sem isso o time
        # ficava sem o estilo dele até o próximo múltiplo de 5. (A história de antes do replan não volta: o degrau é o
        # da postura de agora — medido em 07/12, o técnico não mexe no "replan vazio" do estudo_comandos: −0,1 pp.)
        self.primeira_leitura = primeira_leitura
        self.comandos: List[Dict[str, Any]] = []
        self.leituras: List[Dict[str, Any]] = []
        self.corrente = 0
        self.degrau = 0
        self._placar: Optional[tuple] = None
        self._expulsos: Optional[tuple] = None
        self.aprendido: Optional[str] = None

    def momento(self, minuto: int, placar: tuple, expulsos: tuple) -> bool:
        mudou = self._placar is not None and (placar != self._placar or expulsos != self._expulsos)
        self._placar, self._expulsos = placar, expulsos
        return minuto >= PRIMEIRO_MINUTO and (minuto % 5 == 0 or minuto in MOMENTOS or mudou or minuto == self.primeira_leitura)

    def no_minuto(self, minuto: int, dele: int, outro: int, diff_dele: float, expulsos: tuple = (0, 0),
                  comandos_casa: Optional[List[Dict[str, Any]]] = None) -> List[Dict[str, Any]]:
        if not self.momento(minuto, (dele, outro), expulsos):
            return []
        p = postura(minuto, dele, outro, diff_dele)
        self.leituras.append({"minuto": minuto, "postura": round(p, 3)})
        sinal = 1 if p > 0 else -1
        alvo = 2 if abs(p) >= DEGRAU_2 else 1 if abs(p) >= DEGRAU_1 else 0
        if not alvo:
            # postura neutra: o hábito do manager (o técnico que aprende)
            h = habito(comandos_casa, minuto) if comandos_casa is not None and self.degrau == 0 else None
            r = RESPOSTA_AO_HABITO.get(h or "")
            if r and h != self.aprendido:
                self.aprendido = h
                c = {"minuto": minuto, "tipo": "estilo", "estilo": r, "postura": round(p, 3), "aprendeu": h}
                # no replan o técnico nasce de novo: se o hábito já era firme antes, ele só reaplica (sem narrar de novo)
                # (o plano de antes narrou no 1º momento de reação — múltiplo de 5 — depois do hábito firme; se esse momento
                # ainda não passou, quem narra é este plano)
                if 0 < self.primeira_leitura == minuto:
                    firme = next(x["minuto"] for x in reversed(comandos_casa) if x.get("tipo") == "estilo" and x["minuto"] <= minuto) + APRENDE_MIN
                    narrou = max(PRIMEIRO_MINUTO, -(-firme // 5) * 5)
                    if narrou < minuto:
                        c["ja_lido"] = True
                self.comandos.append(c)
                return [c]
            return []
        if sinal != self.corrente:
            self.corrente, self.degrau = sinal, 0  # o jogo virou: a outra corrente, do começo
        if alvo <= self.degrau:
            return []  # histerese: nunca desce, nunca repete
        novos: List[Dict[str, Any]] = []
        for k in range(self.degrau, alvo):
            botao = CORRENTES[sinal][k]
            novos.append({"minuto": minuto, "tipo": "estilo", "estilo": botao["estilo"], "postura": round(p, 3)})
            g = botao.get("grito")
            if g:
                ultimo = next((c for c in reversed(self.comandos) if c["tipo"] in ("incentivar", "cobrar", "acalmar")), None)
                if not ultimo or minuto - ultimo["minuto"] >= RECARGA_GRITO:
                    novos.append({"minuto": minuto, "tipo": g, "postura": round(p, 3)})
        self.degrau = alvo
        # (dois degraus de uma vez: só o último estilo vale — o de cima — mas os dois ficam na história)
        self.comandos.extend(novos)
        return novos

