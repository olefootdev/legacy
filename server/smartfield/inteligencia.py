"""OLEFOOT-EPIC-LAYER · INTELIGÊNCIA (16/12) — o time que insiste, lembra, reage e se move com motivo.

Tirado das 628 jogadas anotadas em 8 partidas reais (docs/match-engine/EPIC-LAYER-REVISAO.md). Nove fases, cada uma
liga/desliga sozinha (OLEFOOT_INTEL_FASES="1,2,3") pra medir o que cada uma faz; OLEFOOT_INTEL=0 (ou `intel: false`
no pedido) = o motor sem nenhuma delas. A régua: estudo_inteligencia.py.

1 · a bola não morre: rebote do goleiro, bloqueio e corte da zaga caem numa zona e os dois times disputam a sobra
2 · o jogo lembra: placar de duelos (ponta × lateral); o time busca o lado onde ganha, a defesa dobra, o amarelado alivia
3 · o placar muda o jogo: quem ganha no fim faz cera, falta tática e chutão; quem perde sobe o zagueiro e cobra lateral longo
4 · corridas sem bola: 1º pau, 2º pau, infiltração, sobreposição e a isca que arrasta o zagueiro
5 · o goleiro joga: sai nos pés na bola enfiada (ou é driblado), encaixa ou soca o cruzamento
6 · bloco baixo: a bola roda em U, cada virada racha o bloco; o chute de fora é a válvula
7 · a área decide: o drible perdido na área pode virar queda — o árbitro dá amarelo por simulação ou manda seguir
8 · contra-ataque contado: perdeu a bola depois da própria bola parada (zagueiros lá na frente) = defesa exposta
9 · ações novas: cruzamento rasteiro, chute de primeira na sobra, corta-luz (o lateral longo e o drible no goleiro
    estão nas fases 3 e 5)

Tudo isto só muda PESOS, DUELOS e o caminho da posse: o gol continua saindo do chute do motor (decisivo, custódia).
"""
from __future__ import annotations

import os
from typing import Any, Dict, List, Optional, Set, Tuple

CAL_INT: Dict[str, float] = {
    # equilíbrio: quem ganha mais duelo (memória) sofre mais falta — cada duelo derruba um pouco menos
    "falta_k": 0.90,
    "xg_k": 0.98,          # com segunda bola há mais chutes por lance: cada um vale um pouco menos (gols e goleadas no real)
    # 1 · segunda bola
    "sobra_defesa": 0.24,     # defesa do goleiro que espirra (o goleiro fraco solta mais)
    "sobra_bloqueio": 0.60,   # chute bloqueado que fica na entrada da área
    "sobra_trave": 0.55,
    "sobra_corte": 0.40,      # cruzamento cortado pela zaga que cai na meia-lua (e não no alívio)
    "sobra_base": 0.42,       # o ataque chega primeiro (real: ~40% das sobras voltam pro ataque)
    # 2 · memória
    "mem_bonus": 2.5, "mem_max": 7.5, "dobra_apos": 3, "dobra_def": 6.0, "lado_peso": 0.18, "lado_max": 0.6,
    "amarelo_alivia": 4.0,
    # 3 · estado da partida
    "tira_pe": 0.20, "tira_pe_de": 45,  # quem vence por 2+ roda a bola e arrisca menos (por gol de diferença acima de 1)
    "fim_de": 70, "cera_s": 7.0, "tatica_k": 1.6, "longa_ganhando": 0.8, "zag_sobe": 1.6, "lateral_longo": 0.45,
    # 4 · corridas
    "corrida_p": 0.35, "pau_bonus": 5.0, "infiltra_bonus": 5.0, "sobrepor_cruz": 4.0, "isca_xg": 0.12,
    # 5 · goleiro
    # (16/12, as 10 partidas gravadas × as épicas: o goleiro decide 10 vezes por jogo nas épicas, aqui 3,8 → 5,3)
    "gk_sai": 0.55, "gk_cruz": 0.30, "gk_soca": 0.45, "gk_vazio_xg": 0.45,
    # 6 · bloco baixo
    "racha_k": 1.4, "racha_max": 7.0, "fora_cerco": 0.35, "bloco_solidez": 0.15,
    # 7 · área
    "simula_p": 0.35, "simula_amarelo": 0.20,
    # 8 · contra-ataque
    "exposto_bonus": 4.0, "exposto_bote": 0.6, "exposto_bola_parada": 0.35,
    # 9 · ações
    # (16/12: linha de fundo + rasteiro 8,7 por jogo nas épicas, aqui 2,0 → 4,3; 1.000 partidas: gols 2,95 → 2,84,
    #  goleada 4,5% → 4,4%, empate 28% → 24%)
    "rasteiro_p": 0.80, "rasteiro_prof": 0.74, "base_rasteiro": 0.50, "primeira_chute": 0.6, "primeira_xg": 0.8, "corta_luz_p": 0.10,
}
for _kv in filter(None, os.environ.get("OLEFOOT_INTEL_CAL", "").split(",")):
    _k, _v = _kv.split("=")
    CAL_INT[_k.strip()] = float(_v)


def fases(input_data: Dict[str, Any]) -> Set[int]:
    """As fases ligadas nesta partida (todas por padrão)."""
    if input_data.get("intel") is False or os.environ.get("OLEFOOT_INTEL") == "0":
        return set()
    txt = os.environ.get("OLEFOOT_INTEL_FASES")
    if txt is None:
        return set(range(1, 10))
    return {int(x) for x in txt.split(",") if x.strip()}


class Memoria:
    """O que a partida lembra: quem ganhou de quem (ponta × lateral, 9 × zagueiro) e em que corredor."""

    def __init__(self) -> None:
        self.duelos: Dict[Tuple[str, str], List[int]] = {}
        self.lado: Dict[str, List[List[int]]] = {"home": [[0, 0], [0, 0], [0, 0]], "away": [[0, 0], [0, 0], [0, 0]]}
        self.dobras: Set[Tuple[str, str]] = set()
        self.leitura: List[Dict[str, Any]] = []  # pro campo / narração: "o time achou o lado", "a defesa dobrou"
        self.achou: Set[Tuple[str, int]] = set()

    def registrar(self, side: str, atk: Optional[Dict[str, Any]], dfn: Optional[Dict[str, Any]], c: int, venceu: bool, minute: int) -> None:
        if atk is None or dfn is None:
            return
        d = self.duelos.setdefault((atk["id"], dfn["id"]), [0, 0])
        d[0 if venceu else 1] += 1
        ln = self.lado[side][c]
        ln[0 if venceu else 1] += 1
        if c != 1 and ln[0] - ln[1] >= 3 and (side, c) not in self.achou:
            self.achou.add((side, c))
            self.leitura.append({"m": minute, "tipo": "achou_o_lado", "lado": side, "corredor": c, "atk": atk["id"], "def": dfn["id"]})

    def saldo(self, atk: Optional[Dict[str, Any]], dfn: Optional[Dict[str, Any]]) -> int:
        if atk is None or dfn is None:
            return 0
        v, p = self.duelos.get((atk["id"], dfn["id"]), (0, 0))
        return v - p

    def bonus_atk(self, atk: Optional[Dict[str, Any]], dfn: Optional[Dict[str, Any]]) -> float:
        """Quem já ganhou do marcador entra no duelo mais confiante (e o marcador, mais inseguro)."""
        s = self.saldo(atk, dfn)
        return min(CAL_INT["mem_max"], CAL_INT["mem_bonus"] * s) if s > 0 else 0.0

    def dobra(self, side_def: str, atk: Optional[Dict[str, Any]], dfn: Optional[Dict[str, Any]], minute: int) -> float:
        """Perdeu o mesmo duelo vezes demais: o técnico manda dobrar (o volante cobre). Uma leitura por par."""
        if self.saldo(atk, dfn) < CAL_INT["dobra_apos"] or atk is None or dfn is None:
            return 0.0
        par = (atk["id"], dfn["id"])
        if par not in self.dobras:
            self.dobras.add(par)
            self.leitura.append({"m": minute, "tipo": "dobra", "lado": side_def, "atk": atk["id"], "def": dfn["id"]})
        return CAL_INT["dobra_def"]

    def saldo_lado(self, side: str, c: int) -> int:
        v, p = self.lado[side][c]
        return v - p


def estado(gd: int, minute: int) -> str:
    """'ganhando' / 'perdendo' só na reta final (a partir de `fim_de`); antes, 'jogo'."""
    if minute < CAL_INT["fim_de"] or gd == 0:
        return "jogo"
    return "ganhando" if gd > 0 else "perdendo"


CORRIDAS_POR_CLASSE = {
    "matador": ("1o_pau", "infiltra"), "pivo": ("isca", "1o_pau"), "velocista": ("infiltra", "2o_pau"),
    "ponta_driblador": ("2o_pau", "infiltra"), "falso_9": ("isca", "infiltra"), "meia_chegada": ("infiltra", "2o_pau"),
    "box_to_box": ("infiltra", "2o_pau"), "lateral_apoiador": ("sobrepor", "sobrepor"),
}


def corridas(rng: Any, jogadores: List[Dict[str, Any]], portador: Dict[str, Any], c: int, lateral_do_lado: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Até duas corridas sem bola quando a posse chega no terço final: quem corre e pra quê (pela classe e pela
    leitura de jogo). O lateral do lado da bola sobrepõe quando ela está aberta."""
    out: List[Dict[str, Any]] = []
    usados = {portador["id"]}
    if lateral_do_lado is not None and c != 1 and rng.random() < CAL_INT["corrida_p"] * (1.4 if lateral_do_lado.get("classe") == "lateral_apoiador" else 0.8):
        out.append({"p": lateral_do_lado, "t": "sobrepor"})
        usados.add(lateral_do_lado["id"])
    cands = [p for p in jogadores if p["id"] not in usados and p.get("role") in ("attack", "mid")]
    cands.sort(key=lambda p: -(p.get("tatico", 60) + (15 if p.get("role") == "attack" else 0) + rng.random() * 25))
    for p in cands:
        if len(out) >= 2:
            break
        if rng.random() > CAL_INT["corrida_p"] * (0.6 + p.get("tatico", 60) / 150.0):
            continue
        opcoes = CORRIDAS_POR_CLASSE.get(p.get("classe") or "", ("1o_pau", "2o_pau") if p.get("role") == "attack" else ("infiltra", "2o_pau"))
        tipo = opcoes[0] if rng.random() < 0.6 else opcoes[1]
        if any(o["t"] == tipo for o in out):
            continue
        out.append({"p": p, "t": tipo})
    return out


def novo_resumo() -> Dict[str, Any]:
    return {k: 0 for k in (
        "sobras", "sobras_ataque", "gols_de_sobra", "dobras", "achou_lado", "cera_s", "faltas_taticas", "laterais_longos",
        "zagueiro_na_area", "corridas", "gols_com_corrida", "gk_sai", "gk_sai_ganha", "gk_driblado", "gk_encaixa", "gk_soca",
        "cerco_rachas", "chutes_de_fora_cerco", "simulacoes", "amarelos_simulacao", "pedidos_penalti", "contras_expostos",
        "rasteiros", "rasteiros_ok", "primeira", "corta_luz")}
