#!/usr/bin/env python3
"""
match_simulator.py — Pré-computa uma Partida Rápida (90') do Olefoot.

Lê JSON via stdin com:
  {
    "seed": "abc123",
    "home_short": "FLA",
    "away_short": "PAL",
    "home_team": {"strength": 78, "intensity": "balanced", "lineup": [{...}, ...]},
    "away_team": {"strength": 75, "lineup": [{...}, ...]},

    // Fase A (Quick Match 2.0) — opcionais:
    "mode": "full" | "second_half",
    "first_half": {"home_score": 1, "away_score": 0, "momentum_end": 62,
                   "cards_home": 1, "cards_away": 2,
                   "sent_off_home": 0, "sent_off_away": 0},
    "decisions": [{"beat_id": "...", "choice_id": "...",
                   "channel": "corredor_esquerdo", "target_side": "home",
                   "weight": 0.18}]
  }

Escreve JSON via stdout com o MatchPlan (schema espelhado em
src/match/quickPlanTypes.ts, versão 1.1).

Filosofia:
- Resultado determinístico por seed (mesmo input → mesma simulação)
- Dados POR MINUTO (`seed|minuto`): o replan do intervalo ou de um comando
  reusa os mesmos dados e só muda os pesos — comando é causa, não sorteio
- UMA VERDADE SÓ (Fase 0): o momento decisivo e o pênalti vêm decididos daqui
  (`decisivo` por opção, `penalti` por batedor); o aparelho só escolhe o que
  mostrar e o servidor recalcula o placar das escolhas (ver decisivo.py)
- 90 minutos simulados em <200ms
- MATCHUP MATRIX: gol não nasce de canal dominado pelo adversário — canais
  com edge muito negativo exigem momento de brilho (confiança >= 80, raro)
- Cada evento de chute/gol carrega channel + reason
- Sem numpy/scipy — random stdlib basta pra esse uso

Use:
  echo '{"seed":"x",...}' | python3 match_simulator.py
"""

import json
import math
import os
import random
import sys
import time
from typing import Any, Dict, List, Optional

from xg_model import shot_outcome_weights, xg_from_context
from narrative_weighter import classify_event_weight, detect_narrative_arc
from matchup_matrix import (
    ATTACK_CHANNELS,
    channel_reason,
    compute_matchup_matrix,
)
from cadeia_lances import anexar_cadeias
import idioma
from comandos_ao_vivo import aplicar_ordens, dna_no_minuto, limpar_comandos
from decisivo import momento_decisivo, penalti_da_casa, penalti_de_fora
from analyst_beats import (
    BEAT_MINUTES_FULL,
    BEAT_MINUTES_SECOND_HALF,
    build_beat,
    build_decision_modifiers,
)

BRILLIANCE_MIN_CONFIDENCE = 80
BRILLIANCE_PROB = 0.35
SENT_OFF_STRENGTH_PENALTY = 6.0

# Vantagem do MANAGER ATIVO (online) contra um adversário no AUTOMÁTICO: quem
# decide o jogo merece um empurrão no ataque (nivela o fato de só ele "sofrer"
# com decisões ruins, já que o outro lado nunca erra uma escolha). Moderado de
# propósito — respeita os números do Python e não vira goleada injusta. Empate
# segue indo pros pênaltis. Aplicado ao xG do home.
HOME_ACTIVE_XG = 1.18


def fadiga_ate_o_replan(lineup: List[Dict[str, Any]], taxa: float, desde: int, inicio: int) -> None:
    """Fôlego gasto até o replan. Quem entrou do banco (LEGACY, Fase 4c) só gasta
    desde que entrou — no máximo 5 trocas valem (o teto da Rápida)."""
    entraram = 0
    for p in lineup:
        ini = desde
        e = p.get("entrou_em")
        if e is not None and entraram < 5 and desde <= e <= inicio:
            ini = e
            entraram += 1
        p["fatigue"] = min(100, p["fatigue"] + taxa * (inicio - ini))

def _minuto_ou_none(v: Any) -> Optional[int]:
    try:
        m = int(v)
    except (TypeError, ValueError):
        return None
    return m if 1 <= m <= 90 else None


def _jogador(p: Dict[str, Any], indice: int) -> Dict[str, Any]:
    """Um jogador com os campos mínimos que o motor lê."""
    return {
        "id": p.get("id", f"unk-{indice}"),
        "name": p.get("name", "Jogador"),
        "pos": p.get("pos", "MC"),
        "role": p.get("role", "mid"),
        "finalizacao": int(p.get("finalizacao", 60)),
        "passe": int(p.get("passe", 60)),
        "marcacao": int(p.get("marcacao", 60)),
        "velocidade": int(p.get("velocidade", 60)),
        "fisico": int(p.get("fisico", 60)),
        "confianca": int(p.get("confianca", 60)),
        # Ponte #1: atributos antes ignorados pelo motor.
        "drible": int(p.get("drible", 60)),
        "tatico": int(p.get("tatico", 60)),
        "mentalidade": int(p.get("mentalidade", 60)),
        "fair_play": int(p.get("fair_play", 70)),
        "fatigue": float(p.get("fatigue", 0)),
        # LEGACY (Fase 4c): minuto em que entrou do banco (só o replan from_minute lê).
        "entrou_em": _minuto_ou_none(p.get("entrou_em")),
        # PARTIDA VIVA (Fase 2): especialistas — só a cadeia de lances lê
        # (quem cobra, quem cabeceia, pra que lado corta). O placar não.
        "cabeceio": int(p.get("cabeceio", 55)),
        "bola_parada": int(p.get("bola_parada", 55)),
        "penalti": int(p.get("penalti", 55)),
        "pe": p.get("pe") if p.get("pe") in ("left", "right", "both") else None,
        # Etapa 7: o lugar em que ele joga na escalação (posicao.py cobra o fora de posição).
        **({"pos_slot": str(p["pos_slot"]).upper()} if p.get("pos_slot") else {}),
        # FASE 1b: atributo próprio do goleiro, quando a ficha tiver (senão o motor deriva).
        **({"goleiro": int(p["goleiro"])} if isinstance(p.get("goleiro"), (int, float)) else {}),
    }


def normalize_lineup(team: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Garante 11 jogadores com campos mínimos."""
    out = []
    for p in team.get("lineup", [])[:11]:
        out.append(_jogador(p, len(out)))
    while len(out) < 11:
        out.append({
            "id": f"filler-{len(out)}",
            "name": "Reserva",
            "pos": "MC", "role": "mid",
            "finalizacao": 55, "passe": 55, "marcacao": 55,
            "velocidade": 55, "fisico": 55, "confianca": 55,
            "drible": 55, "tatico": 55, "mentalidade": 55, "fair_play": 70, "fatigue": 0,
        })
    return out


def normalize_banco(team: Dict[str, Any]) -> List[Dict[str, Any]]:
    """O banco (até 12), só pros desfechos de pênalti por batedor. Não joga."""
    raw = team.get("banco")
    if not isinstance(raw, list):
        return []
    return [_jogador(p, 100 + i) for i, p in enumerate(raw[:12]) if isinstance(p, dict)]


def team_strength(team_lineup: List[Dict[str, Any]], base_strength: int) -> float:
    """Força efetiva: média ponderada da lineup × base_strength do clube (50% cada)."""
    if not team_lineup:
        return float(base_strength)
    # Ponderado por role: atacante pesa finalização; meio pesa passe; def pesa marcação.
    total = 0.0
    for p in team_lineup:
        role = p["role"]
        if role == "attack":
            total += p["finalizacao"] * 0.5 + p["velocidade"] * 0.3 + p["confianca"] * 0.2
        elif role == "mid":
            total += p["passe"] * 0.5 + p["confianca"] * 0.25 + p["velocidade"] * 0.25
        elif role == "def":
            total += p["marcacao"] * 0.55 + p["fisico"] * 0.3 + p["passe"] * 0.15
        else:  # gk
            total += p["marcacao"] * 0.6 + p["confianca"] * 0.4
    avg = total / len(team_lineup)
    # Fadiga corta força (cada 10% de fadiga média = -2 pontos)
    avg_fatigue = sum(p["fatigue"] for p in team_lineup) / len(team_lineup)
    avg -= avg_fatigue * 0.2
    return 0.5 * avg + 0.5 * base_strength


def pick_zone(rng: random.Random, possession: str, shift: float = 0.0) -> str:
    """Distribui posse em 3 zonas (def/mid/att). Mais presença no terço
    ofensivo = mais lances de construção e chances (jogo com ritmo).
    `shift` (DNA) empurra a bola pro ataque (>0) ou segura atrás (<0); com 0
    é exatamente a distribuição de sempre (mesmo sorteio, mesmos cortes)."""
    r = rng.random()
    if r < 0.26 - shift * 0.5:
        return "def"
    if r < 0.66 - shift:
        return "mid"
    return "att"


# ── DNA DO CLUBE (fundação, 2026-10) ────────────────────────────────────────
# 7 eixos 0–1, 0.5 = neutro. Vem do onboarding "Fundação do Clube" (100 pontos,
# estilo, técnico, time histórico, treino) já resumido num vetor só. Cada eixo
# vira um desvio dz ∈ [-0.5, +0.5]; sem DNA, dz = 0 e TODO multiplicador é 1 —
# o plano sai idêntico ao de antes (mesmo seed, mesmo resultado).
DNA_EIXOS = ("posse", "pressao", "vertical", "criatividade", "solidez", "disciplina", "intensidade")
DNA_GANHO = 1.5


def read_dna(team: Dict[str, Any]) -> Optional[Dict[str, float]]:
    raw = team.get("dna")
    if not isinstance(raw, dict):
        return None
    vals = {}
    for k in DNA_EIXOS:
        try:
            v = float(raw.get(k, 0.5))
        except (TypeError, ValueError):
            v = 0.5
        vals[k] = max(0.0, min(1.0, v))
    # DNA é ORÇAMENTO (igual ao `centrarDna` do TS): média dos eixos = 0.5.
    # Especializar custa em outro eixo; tudo em 0.9 vira neutro. Teto 0.12–0.88.
    # DNA_GANHO: o cliente manda a FORMA do DNA comprimida (×0.5, `centrarDna`);
    # aqui ela ganha o tamanho calibrado — o time mostra a cara dele (posse,
    # empates, roubadas) e nenhum estilo vira atalho: em 500 partidas por
    # perfil, os 8 perfis de técnico ficam entre −1 e +8pp de vitória de um time sem DNA.
    media = sum(vals.values()) / len(DNA_EIXOS)
    return {k: max(0.12, min(0.88, 0.5 + (v - media) * DNA_GANHO)) for k, v in vals.items()}


def dz(dna: Optional[Dict[str, float]], eixo: str) -> float:
    """Desvio do neutro: -0.5 … +0.5 (0 sem DNA)."""
    if dna is None:
        return 0.0
    return dna[eixo] - 0.5


def pick_actor(rng: random.Random, lineup: List[Dict[str, Any]], zone: str, prev_actor_id: Optional[str]) -> dict:
    """Escolhe ator do tick com viés por zona + role (espelha pickBallCarrier do TS)."""
    weights = []
    for p in lineup:
        w = 1.0
        if zone == "att":
            w *= {"attack": 3.0, "mid": 1.6, "def": 0.3, "gk": 0.05}[p["role"]]
            w *= 0.78 + (p["finalizacao"] - 30) / 60 * 0.55
        elif zone == "mid":
            w *= {"attack": 1.6, "mid": 3.0, "def": 1.2, "gk": 0.05}[p["role"]]
            w *= 0.78 + (p["passe"] - 30) / 60 * 0.55
        else:
            w *= {"attack": 0.4, "mid": 1.6, "def": 3.0, "gk": 1.5}[p["role"]]
            w *= 0.78 + (p["marcacao"] - 30) / 60 * 0.55
        # Fadiga reduz peso
        if p["fatigue"] > 70:
            w *= 0.6
        if p["id"] == prev_actor_id:
            w *= 0.32  # anti-repeat
        weights.append(max(0.01, w))
    total = sum(weights)
    pick_r = rng.random() * total
    cumulative = 0.0
    for p, w in zip(lineup, weights):
        cumulative += w
        if cumulative >= pick_r:
            return p
    return lineup[-1]


def pick_channel(rng: random.Random, matrix: Dict[str, Dict[str, Any]]) -> str:
    """Escolhe o canal de origem da jogada — edges positivos pesam mais (exp)."""
    weights = []
    total = 0.0
    for ch in ATTACK_CHANNELS:
        # Expoente 2.0: o canal dominante puxa o jogo pra si — o perigo flui por
        # um setor (textura), em vez de distribuição quase uniforme entre canais.
        w = math.exp(matrix[ch]["edge"] * 2.0)
        if ch == "bola_parada":
            w *= 0.45  # bola parada é evento menos frequente
        weights.append((ch, w))
        total += w
    r = rng.random() * total
    cumulative = 0.0
    for ch, w in weights:
        cumulative += w
        if cumulative >= r:
            return ch
    return ATTACK_CHANNELS[0]


def _seeded_pick(options: List[str], minute: int, salt: int) -> str:
    """Escolha estável (sem rng global) pra variar texto sem quebrar determinismo."""
    return options[(minute * 7 + salt) % len(options)]


def event_text(kind: str, actor_name: str, zone: str, minute: int, xg: float, tier: str) -> str:
    """Narração de resenha — direta, brasileira, com personalidade.

    Frases curtas, voz de quem está vendo o jogo. Cada tipo de evento constrói
    o ambiente: construção, chance clara, defensaça, trave, gol.
    Em inglês (idioma.en()), o mesmo lance com a mesma escolha de variação.
    """
    if idioma.en():
        return event_text_en(kind, actor_name, minute, tier)
    n = actor_name

    if kind == "goal_home":
        if tier == "epic":
            return _seeded_pick([
                f"GOLAÇO! {n} decide no detalhe — pra história!",
                f"{n} no ângulo! Que pintura, virou jogo!",
                f"NÃO ACREDITO! {n} resolve no sufoco!",
            ], minute, 1)
        return _seeded_pick([
            f"GOL! {n} empurrou pra rede, sem dó.",
            f"{n} apareceu na hora certa. É gol!",
            f"Pode comemorar — {n} fez o dele.",
        ], minute, 2)
    if kind == "goal_away":
        return _seeded_pick([
            "Calou o estádio. O adversário balançou a rede.",
            "Levou. O outro lado aproveitou a brecha.",
            "Gol do adversário, no contra-pé. Dói.",
        ], minute, 3)

    if kind == "chance_home":
        return _seeded_pick([
            f"CARA A CARA! {n} mandou por cima — era o gol feito.",
            f"{n} perdeu o impossível! Faltou o capricho.",
            f"Na cara do gol, {n} isolou. Que desperdício.",
        ], minute, 4)
    if kind == "chance_away":
        return "O adversário perdeu cara a cara. Respira, torcida."

    if kind == "save_home":
        return _seeded_pick([
            f"QUE DEFESA! {n} carimbou e o goleiro voou pra espalmar.",
            f"{n} obrigou o goleiro a fazer um milagre.",
            f"Que bomba do {n}! O goleiro pegou no susto.",
        ], minute, 5)
    if kind == "save_away":
        return "Chegou o adversário, mas o nosso goleiro garantiu."

    if kind == "woodwork_home":
        return _seeded_pick([
            f"NA TRAVE! {n} carimbou o travessão, que azar!",
            f"Quase! {n} acertou o pau. Faltou um nada.",
        ], minute, 6)
    if kind == "woodwork_away":
        return "UFA! O adversário acertou a trave. Sobrou pra nós."

    if kind == "counter_home":
        return f"Contra-ataque puxado por {n} — o time voou!"
    if kind == "counter_away":
        return "Cuidado! Adversário saiu em velocidade no contra-ataque."

    if kind == "corner_home":
        return f"Escanteio. {n} cobra e a área vira fervura."
    if kind == "corner_away":
        return "Escanteio pro adversário. Atenção na bola parada."

    if kind == "buildup_home":
        return _seeded_pick([
            f"{n} comanda o meio, time todo no toque.",
            f"Posse trabalhada, {n} pedindo paciência.",
            f"{n} segura a bola e organiza a saída.",
        ], minute, 7)
    if kind == "buildup_away":
        return "Adversário com a bola, tentando montar o ataque."

    if kind == "shot_home":
        return _seeded_pick([
            f"{n} arriscou de longe — passou raspando.",
            f"Chute de fora do {n}, sem perigo real.",
        ], minute, 8)
    if kind == "shot_away":
        return "Adversário tentou de longe, o goleiro tranquilo."

    if kind == "yellow_home":
        return f"Amarelo pra {n}. Entrada dura, tem que segurar."
    if kind == "yellow_away":
        return "Amarelo pro adversário. Faltou e levou."
    if kind == "red_home":
        return f"VERMELHO pra {n}! Saiu mais cedo, time com um a menos."
    if kind == "red_away":
        return "EXPULSO! O adversário ficou com dez. Vantagem nossa!"
    if kind == "injury_home":
        return f"{n} sentiu e caiu. Atenção no departamento médico."
    if kind == "penalty_home":
        return f"PÊNALTI PRA GENTE! {n} já pega a bola pra bater."
    if kind == "penalty_away":
        return "Pênalti pro adversário. Prende a respiração."

    return f"{n} aparece na jogada."


def event_text_en(kind: str, n: str, minute: int, tier: str) -> str:
    """English commentary — same events, same seeded variant index as the PT path."""
    if kind == "goal_home":
        if tier == "epic":
            return _seeded_pick([
                f"WHAT A GOAL! {n} settles it with pure class!",
                f"{n} into the top corner! What a strike!",
                f"UNBELIEVABLE! {n} wins it at the death!",
            ], minute, 1)
        return _seeded_pick([
            f"GOAL! {n} buries it, no mercy.",
            f"{n} arrives at the perfect moment. Goal!",
            f"Celebrate — {n} gets his name on the scoresheet.",
        ], minute, 2)
    if kind == "goal_away":
        return _seeded_pick([
            "Silence in the stands. They've scored.",
            "Conceded. They found the gap.",
            "Their goal, caught on the wrong foot. That hurts.",
        ], minute, 3)
    if kind == "chance_home":
        return _seeded_pick([
            f"ONE-ON-ONE! {n} blazes it over — that had to go in.",
            f"{n} misses the unmissable! No composure.",
            f"Right in front of goal, {n} skies it. What a waste.",
        ], minute, 4)
    if kind == "chance_away":
        return "They miss one-on-one. Breathe, everyone."
    if kind == "save_home":
        return _seeded_pick([
            f"WHAT A SAVE! {n} hits it hard and the keeper flies.",
            f"{n} forces the keeper into a miracle.",
            f"What a shot from {n}! The keeper just gets there.",
        ], minute, 5)
    if kind == "save_away":
        return "They get through, but our keeper stands tall."
    if kind == "woodwork_home":
        return _seeded_pick([
            f"OFF THE BAR! {n} rattles the woodwork, so unlucky!",
            f"So close! {n} hits the post. Inches away.",
        ], minute, 6)
    if kind == "woodwork_away":
        return "PHEW! They hit the post. We got away with it."
    if kind == "counter_home":
        return f"Counter-attack led by {n} — the team flies forward!"
    if kind == "counter_away":
        return "Careful! They break at pace on the counter."
    if kind == "corner_home":
        return f"Corner. {n} swings it in and the box is boiling."
    if kind == "corner_away":
        return "Corner to them. Watch the set piece."
    if kind == "buildup_home":
        return _seeded_pick([
            f"{n} runs the midfield, the whole team passing it around.",
            f"Patient possession, {n} asking for calm.",
            f"{n} holds the ball and organises the build-up.",
        ], minute, 7)
    if kind == "buildup_away":
        return "They have the ball, trying to build an attack."
    if kind == "shot_home":
        return _seeded_pick([
            f"{n} tries from distance — just wide.",
            f"Long-range effort from {n}, no real danger.",
        ], minute, 8)
    if kind == "shot_away":
        return "They try from distance, the keeper is comfortable."
    if kind == "yellow_home":
        return f"Yellow for {n}. A rough challenge, needs to calm down."
    if kind == "yellow_away":
        return "Yellow for them. Fouled and booked."
    if kind == "red_home":
        return f"RED for {n}! Off early, we're down to ten."
    if kind == "red_away":
        return "SENT OFF! They're down to ten. Advantage us!"
    if kind == "injury_home":
        return f"{n} goes down hurt. The medical team is on."
    if kind == "penalty_home":
        return f"PENALTY TO US! {n} already has the ball to take it."
    if kind == "penalty_away":
        return "Penalty to them. Hold your breath."
    return f"{n} gets involved."


def simulate(input_data: Dict[str, Any]) -> Dict[str, Any]:
    """O plano da partida. MOTOR DE POSSES (Fase 1, motor_posses.py) por padrão;
    `motor: "minutos"` no pedido ou OLEFOOT_MOTOR=minutos no ambiente volta ao
    motor por minutos (abaixo) — a chave de retorno sem redeploy."""
    motor = input_data.get("motor") or os.environ.get("OLEFOOT_MOTOR", "posses")
    if motor != "minutos":
        from motor_posses import simular
        return simular(input_data)
    return simulate_minutos(input_data)


def simulate_minutos(input_data: Dict[str, Any]) -> Dict[str, Any]:
    idioma.definir(input_data.get("lang"))
    started = time.time()
    seed = str(input_data.get("seed", "default"))
    mode = input_data.get("mode", "full")
    if mode not in ("full", "second_half", "from_minute"):
        mode = "full"
    decisions = input_data.get("decisions") or []
    # Comandos do manager (gritos, ordens, estilo, lenda). Só existem depois do
    # apito, então o plano "full" nunca os lê. Vazio = motor idêntico ao de antes.
    comandos = limpar_comandos(input_data.get("comandos")) if mode != "full" else []
    try:
        from_minute = max(2, min(90, int(input_data.get("from_minute", 2))))
    except (TypeError, ValueError):
        from_minute = 2

    # UMA VERDADE SÓ (Fase 0): os DADOS são por minuto — `seed|minuto` — nos três
    # modos. Um replan (intervalo ou comando) não sorteia o futuro de novo: ele
    # reusa os mesmos dados de cada minuto e só os PESOS mudam (decisões,
    # comandos, escalação, estado). É o que deixa o comando ser causa, não
    # sorteio — e o que a Prova de Causa (docs/MOTOR-DE-POSSES.md) vai explorar.
    def dados_do_minuto(minute: int) -> random.Random:
        return random.Random(f"{seed}|{minute}")

    home_team = input_data.get("home_team", {})
    away_team = input_data.get("away_team", {})
    home_lineup = normalize_lineup(home_team)
    away_lineup = normalize_lineup(away_team)
    # O banco da casa: só pros desfechos de pênalti por batedor (quem entra do
    # banco também pode bater). Não entra em força, posse nem chute.
    home_banco = normalize_banco(home_team)
    home_base = int(home_team.get("strength", 70))
    away_base = int(away_team.get("strength", 70))
    home_strength = team_strength(home_lineup, home_base)
    away_strength = team_strength(away_lineup, away_base)

    # FABLE — DERBY/CLÁSSICO (revanche contra o nêmesis): o caldeirão esquenta
    # o jogo TODO, simetricamente — mais finalização e xG dos DOIS lados, mais
    # pênalti nascendo do cerco e mais cartão. Clássico não favorece ninguém;
    # ele AMPLIFICA. Espelha o derbyIntensity 1.15× do contextFactors (TS).
    is_derby = bool(input_data.get("is_derby", False))
    derby_mult = 1.12 if is_derby else 1.0

    # MATCHUP MATRIX — cruzamento setorial dos 22 jogadores (Fase A).
    # Toda jogada de chute nasce de um canal; gol exige edge positivo.
    home_matrix = compute_matchup_matrix(home_lineup, away_lineup)
    away_matrix = compute_matchup_matrix(away_lineup, home_lineup)

    # Peso das decisões do manager → multiplicadores de xG por canal + BUFFER global
    home_mult, away_mult, away_global, home_global, away_suppress = build_decision_modifiers(decisions)

    # Edge ofensivo MÉDIO de cada time (estático no jogo) — alimenta o build-up
    # de pressão: quem tem vantagem setorial constrói cerco mais rápido.
    home_atk_edge = sum(home_matrix[ch]["edge"] for ch in ATTACK_CHANNELS) / len(ATTACK_CHANNELS)
    away_atk_edge = sum(away_matrix[ch]["edge"] for ch in ATTACK_CHANNELS) / len(ATTACK_CHANNELS)

    # Controle de MEIO-CAMPO (#5) → posse: quem domina o meio perde menos a bola.
    def _mid_quality(team_lineup: List[Dict[str, Any]]) -> float:
        mids = [p for p in team_lineup if p["role"] == "mid"]
        if not mids:
            return 60.0
        # Ponte #1: o tático pesa no controle de meio (leitura, menos perda de bola).
        return sum(p["passe"] * 0.42 + p["tatico"] * 0.25 + p["confianca"] * 0.18 + p["velocidade"] * 0.15 for p in mids) / len(mids)
    mid_adv_home = _mid_quality(home_lineup) - _mid_quality(away_lineup)  # >0 = casa controla o meio

    # Mentalidade média (#1): pesa no clutch (urgência por placar) e no pênalti.
    def _avg_mentality(team_lineup: List[Dict[str, Any]]) -> float:
        if not team_lineup:
            return 60.0
        return sum(p["mentalidade"] for p in team_lineup) / len(team_lineup)
    home_mentality = _avg_mentality(home_lineup)
    away_mentality = _avg_mentality(away_lineup)

    # Estado herdado do 1º tempo (replan)
    first_half = input_data.get("first_half") or {}
    if mode == "from_minute":
        # Estado no minuto do comando (mesmo formato do intervalo).
        first_half = input_data.get("estado") or first_half
    if mode in ("second_half", "from_minute"):
        start_minute = 46 if mode == "second_half" else from_minute
        home_score = int(first_half.get("home_score", 0))
        away_score = int(first_half.get("away_score", 0))
        momentum_home = float(first_half.get("momentum_end", 50.0))
        momentum_home = max(5.0, min(95.0, momentum_home))
        cards_home = int(first_half.get("cards_home", 0))
        cards_away = int(first_half.get("cards_away", 0))
        sent_off_home = int(first_half.get("sent_off_home", 0))
        sent_off_away = int(first_half.get("sent_off_away", 0))
        beat_minutes = BEAT_MINUTES_SECOND_HALF if mode == "second_half" else [
            b for b in (BEAT_MINUTES_SECOND_HALF if from_minute >= 46 else BEAT_MINUTES_FULL) if b >= from_minute]
    else:
        start_minute = 1
        home_score = 0
        away_score = 0
        momentum_home = 50.0  # 0–100
        cards_home = 0
        cards_away = 0
        sent_off_home = 0
        sent_off_away = 0
        beat_minutes = BEAT_MINUTES_FULL

    # Jogar com um a menos pesa na força coletiva
    home_strength -= SENT_OFF_STRENGTH_PENALTY * sent_off_home
    away_strength -= SENT_OFF_STRENGTH_PENALTY * sent_off_away

    # Diferença normalizada: -1 (away muito forte) .. +1 (home muito forte)
    diff = (home_strength - away_strength) / 25.0
    diff = max(-1.0, min(1.0, diff))

    home_intensity = home_team.get("intensity", "balanced")
    away_intensity = away_team.get("intensity", "balanced")

    # DNA da fundação (ausente = neutro). Lido uma vez; afeta posse, zona,
    # finalização, xG, pênalti, faltas, fôlego, cerco e reação no fim.
    home_dna = read_dna(home_team)
    home_dna_base = home_dna
    away_dna = read_dna(away_team)
    intensity_mul = {"defensive": 0.85, "balanced": 1.0, "offensive": 1.18}
    # Exposição defensiva (#3): quem defende "ofensivo" se abre e concede mais;
    # "defensivo" se fecha e concede menos. Torna o estilo um risco/recompensa real.
    DEF_EXPOSURE = {"defensive": 0.85, "balanced": 1.0, "offensive": 1.16}

    events: List[Dict[str, Any]] = []
    momentum_curve = []
    analyst_beats: List[Dict[str, Any]] = []
    # PRESSÃO ACUMULADA (0–100 por lado) — o coração do momento lógico. Constrói
    # quando um time cerca (posse no ataque, chutes, quase-gols) e descarrega no
    # gol/pênalti. O momento ESPELHA a diferença de pressão, então a barra se move
    # de acordo com os dados, não por random walk. No 2º tempo, herda do momento.
    pressure_home = max(0.0, (momentum_home - 50.0)) * 1.1
    pressure_away = max(0.0, (50.0 - momentum_home)) * 1.1
    possession = "home" if diff >= 0 else "away"
    prev_actor_id = None
    prev_actor_id_away = None

    # ── ASSIMETRIA PRÉ-JOGO (#3) ────────────────────────────────────────────
    # Futebol é decidido por pequenas vantagens AMPLIFICADAS. Mesmo com OVRs
    # próximos, o jogo TENDE pra quem tem: mando de campo, força, melhor leitura
    # setorial (edges) e um jogador "quente". Sem isso a barra fica colada no 50.
    HOME_ADVANTAGE = 4.0
    hot_home = max((p.get("finalizacao", 60) for p in home_lineup), default=60)
    hot_away = max((p.get("finalizacao", 60) for p in away_lineup), default=60)
    hot_tilt = max(-3.0, min(3.0, (hot_home - hot_away) * 0.12))   # craque inclina o jogo
    edge_tilt = (home_atk_edge - away_atk_edge) * 22.0             # vantagem setorial pesa
    form_tilt = (float(home_team.get("form", 0)) - float(away_team.get("form", 0))) * 1.5
    base_tilt = HOME_ADVANTAGE + diff * 9.0 + edge_tilt + hot_tilt + form_tilt
    base_tilt = max(-16.0, min(16.0, base_tilt))
    if mode == "second_half" or (mode == "from_minute" and from_minute >= 46):
        base_tilt *= 0.85  # no 2º tempo o mando pesa um pouco menos

    # ── CHOQUES DE EVENTO (#2) ──────────────────────────────────────────────
    # Gol/pênalti perdido empurram FORTE e o efeito PERSISTE (decai devagar), em
    # vez de ser engolido pelo retorno ao 50. man_down e fadiga são bias vivos.
    momentum_shock = 0.0
    fat_im = {"defensive": 0.85, "balanced": 1.0, "offensive": 1.2}

    def fatigue_rate(intensity_key: str, strength: float) -> float:
        # press/ataque cansam mais; time mais fraco corre mais atrás.
        return 0.5 * fat_im.get(intensity_key, 1.0) * (1 + max(0.0, (72 - strength)) / 160.0)
    # DNA: intensidade e pressão cobram fôlego (pressionar o jogo todo cansa).
    home_fat_rate = fatigue_rate(home_intensity, home_strength) * (1 + dz(home_dna, "intensidade") * 0.5 + dz(home_dna, "pressao") * 0.3)
    away_fat_rate = fatigue_rate(away_intensity, away_strength) * (1 + dz(away_dna, "intensidade") * 0.5 + dz(away_dna, "pressao") * 0.3)

    # Estatísticas de identidade (Relatório "pedido × entregue" da fundação).
    id_stats = {side: {"recoveries": 0, "high_recoveries": 0, "shots": 0, "xg": 0.0,
                    "fouls": 0, "chances_created": 0} for side in ("home", "away")}

    # Goal scorers tracking
    scorer_counts: Dict[str, Dict[str, Any]] = {}
    # Posse REAL: minutos de controle de bola por lado (não o proxy de momento).
    possession_minutes = {"home": 0, "away": 0}
    # PARTIDA VIVA (Fase 12): o FLUXO do jogo minuto a minuto — quem tem a bola,
    # em que terço, se acabou de roubar e QUEM carrega. Só registro (nenhum
    # sorteio a mais): o campo joga a posse de verdade entre os lances.
    fluxo: List[List[Any]] = []

    # Replan no meio do tempo: o fôlego já gasto desde o apito (ou do intervalo).
    if mode == "from_minute":
        desde = 46 if start_minute >= 46 else 1
        fadiga_ate_o_replan(home_lineup, home_fat_rate, desde, start_minute)
        for p in away_lineup:
            p["fatigue"] = min(100, p["fatigue"] + away_fat_rate * (start_minute - desde))

    for minute in range(start_minute, 91):
        rng = dados_do_minuto(minute)
        if comandos:
            # Grito ativo = DNA da casa empurrado neste minuto; o fôlego acompanha.
            home_dna = dna_no_minuto(home_dna_base, comandos, minute)
            home_fat_rate = fatigue_rate(home_intensity, home_strength) * (1 + dz(home_dna, "intensidade") * 0.5 + dz(home_dna, "pressao") * 0.3)
            aplicar_ordens(home_lineup, comandos, minute)
        # Possession flip (depende de força e momentum)
        flip_prob = 0.42 - diff * 0.08 - (momentum_home - 50) / 250
        # Meio-campo (#5): quem controla o meio segura mais a bola (perde menos posse).
        flip_prob -= (mid_adv_home if possession == "home" else -mid_adv_home) / 400.0
        # DNA: quem tem posse no DNA segura a bola; quem pressiona rouba mais;
        # time vertical/criativo arrisca e devolve mais.
        keeper_dna = home_dna if possession == "home" else away_dna
        presser_dna = away_dna if possession == "home" else home_dna
        flip_prob += (-dz(keeper_dna, "posse") * 0.16 + dz(presser_dna, "pressao") * 0.14
                      + dz(keeper_dna, "vertical") * 0.06 + dz(keeper_dna, "criatividade") * 0.04)
        flip_prob = max(0.18, min(0.62, flip_prob))
        recovered = False
        if rng.random() < flip_prob:
            possession = "away" if possession == "home" else "home"
            recovered = True
            id_stats[possession]["recoveries"] += 1
        possession_minutes[possession] += 1

        # DNA: vertical leva a bola pro ataque; posse constrói mais atrás; roubada
        # de quem pressiona alto já nasce no campo do adversário.
        side_dna = home_dna if possession == "home" else away_dna
        zone_shift = dz(side_dna, "vertical") * 0.16 - dz(side_dna, "posse") * 0.04
        if recovered:
            zone_shift += dz(side_dna, "pressao") * 0.30
        zone = pick_zone(rng, possession, zone_shift)
        if recovered and zone == "att":
            id_stats[possession]["high_recoveries"] += 1
        lineup_active = home_lineup if possession == "home" else away_lineup
        prev_id = prev_actor_id if possession == "home" else prev_actor_id_away
        actor = pick_actor(rng, lineup_active, zone, prev_id)
        if possession == "home":
            prev_actor_id = actor["id"]
        else:
            prev_actor_id_away = actor["id"]
        fluxo.append([minute, "h" if possession == "home" else "a", zone, 1 if recovered else 0, actor["id"]])

        # Força EFETIVA do minuto (#1): recalcula com a fadiga ACUMULADA — time
        # fundo/fresco atropela no fim; quem não rodou o elenco murcha. Inclui a
        # penalidade de expulsão. (A assimetria pré-jogo `base_tilt` segue estática.)
        home_eff = team_strength(home_lineup, home_base) - SENT_OFF_STRENGTH_PENALTY * sent_off_home
        away_eff = team_strength(away_lineup, away_base) - SENT_OFF_STRENGTH_PENALTY * sent_off_away
        side_strength = home_eff if possession == "home" else away_eff
        opp_strength = away_eff if possession == "home" else home_eff
        side_intensity = home_intensity if possession == "home" else away_intensity
        def_intensity = away_intensity if possession == "home" else home_intensity

        # PÊNALTI — MARCADOR (o placar NÃO muda aqui; o cliente resolve). Agora é
        # CONQUISTADO: só nasce de CERCO real (pressão acumulada alta), nunca do
        # nada num meio-campo equilibrado. Antes do pênalti, o build-up de pressão
        # já moveu a barra e gerou lances — a jogada tem construção e emoção.
        atk_pressure = pressure_home if possession == "home" else pressure_away
        pen_chance = 0.0
        if zone == "att" and minute > start_minute and atk_pressure > 28:
            # Derby: caldeirão gera mais lance capital na área (×1.12).
            pen_chance = (0.020 + (atk_pressure - 28) / 60.0 * 0.05) * derby_mult  # ~2%→~6% conforme o cerco aperta
            # DNA de quem defende: solidez fecha a área; indisciplina dá pênalti.
            def_dna = away_dna if possession == "home" else home_dna
            pen_chance *= max(0.4, 1 - dz(def_dna, "solidez") * 0.4 - dz(def_dna, "disciplina") * 0.4)
        penalty_awarded = pen_chance > 0 and rng.random() < pen_chance

        # Decide se houve TIRO (depende de zona, força ofensiva, momentum)
        shot_prob = 0.0
        if zone == "att":
            # Derby amplifica a agressividade dos DOIS lados (simétrico).
            shot_prob = 0.42 * intensity_mul.get(side_intensity, 1.0) * derby_mult
            shot_prob *= 1 + (side_strength - 70) / 100
            mom_factor = (momentum_home - 50) if possession == "home" else (50 - momentum_home)
            shot_prob *= 1 + mom_factor / 200
            # Exposição do adversário (#3): defesa ofensiva concede mais chances.
            shot_prob *= DEF_EXPOSURE.get(def_intensity, 1.0)
            # DNA: vertical finaliza mais (e pior); posse finaliza menos (e melhor);
            # solidez de quem defende fecha; linha alta de quem pressiona expõe.
            atk_dna = home_dna if possession == "home" else away_dna
            dfn_dna = away_dna if possession == "home" else home_dna
            shot_prob *= max(0.5, 1 + dz(atk_dna, "vertical") * 0.3 - dz(atk_dna, "posse") * 0.2
                             - dz(atk_dna, "solidez") * 0.12)
            shot_prob *= max(0.5, 1 - dz(dfn_dna, "solidez") * 0.4 + dz(dfn_dna, "pressao") * 0.12)
            # Urgência por placar (#4): no fim, quem perde empurra; quem ganha administra.
            if minute >= 65:
                my_score = home_score if possession == "home" else away_score
                their_score = away_score if possession == "home" else home_score
                gd = my_score - their_score
                urgency = (minute - 65) / 25.0
                # Clutch (#1): mentalidade amplifica a reação de quem corre atrás.
                my_ment = home_mentality if possession == "home" else away_mentality
                ment_clutch = 1 + (my_ment - 60) / 160.0
                # DNA: intensidade é o fôlego da virada.
                ment_clutch *= 1 + dz(home_dna if possession == "home" else away_dna, "intensidade") * 0.6
                if gd < 0:
                    shot_prob *= 1 + 0.35 * urgency * min(2, -gd) * ment_clutch
                elif gd > 0:
                    shot_prob *= 1 - 0.18 * urgency

        if penalty_awarded:
            # Batedor sugerido = melhor finalizador em campo (cliente pode trocar).
            pen_actor = max(lineup_active, key=lambda p: p["finalizacao"])
            kind = "penalty_" + possession
            # Pênalti (#1): mentalidade do batedor calibra a conversão (frieza).
            pen_xg = max(0.58, min(0.90, 0.76 + (pen_actor["mentalidade"] - 60) / 380.0))
            # UMA VERDADE SÓ: o desfecho já vem decidido do motor. Casa: um
            # desfecho por batedor possível (o manager escolhe quem bate e vê o
            # resultado dele). Fora: o motor decide. O placar do motor CONTA o
            # pênalti (pelo batedor sugerido, na casa).
            if possession == "home":
                penalti = penalti_da_casa(seed, minute, pen_actor, home_lineup + home_banco)
                pen_gol = penalti["por_batedor"][pen_actor["id"]]
            else:
                penalti = penalti_de_fora(seed, minute, pen_actor)
                pen_gol = penalti["gol"]
            events.append({
                "minute": minute,
                "kind": kind,
                "actor_id": pen_actor["id"],
                "actor_name": pen_actor["name"],
                "actor_side": possession,
                "xg": pen_xg,
                "weight_tier": "epic",
                "zone": "att",
                "channel": "finalizacao_vs_gk",
                "reason": "penalty" if idioma.en() else "pênalti",
                "text": event_text(kind, pen_actor["name"], zone, minute, 0, "epic"),
                "penalti": penalti,
            })
            if pen_gol:
                # Gol de pênalti: o mesmo choque de um gol (placar, pressão, momento).
                if possession == "home":
                    home_score += 1
                    pressure_home *= 0.6
                    pressure_away *= 0.72
                    momentum_home = min(95, momentum_home + 16)
                    momentum_shock += 14
                else:
                    away_score += 1
                    pressure_away *= 0.6
                    pressure_home *= 0.72
                    momentum_home = max(5, momentum_home - 16)
                    momentum_shock -= 14
                stats = scorer_counts.setdefault(pen_actor["id"], {"goals": 0, "assists": 0, "name": pen_actor["name"]})
                stats["goals"] += 1
            else:
                # Perdeu: o cerco culminou no pênalti e descarrega a pressão.
                if possession == "home":
                    pressure_home *= 0.55
                else:
                    pressure_away *= 0.55
        elif rng.random() < shot_prob:
            # Canal de origem da jogada — vem da matchup matrix
            matrix_side = home_matrix if possession == "home" else away_matrix
            channel = pick_channel(rng, matrix_side)
            edge = matrix_side[channel]["edge"]
            gk_edge = matrix_side["finalizacao_vs_gk"]["edge"]

            # Calcula xG base e aplica o cruzamento setorial
            xg = xg_from_context(
                shooter_finishing=actor["finalizacao"],
                shooter_confidence=actor["confianca"],
                team_strength=side_strength,
                opponent_strength=opp_strength,
                zone=zone,
                intensity=side_intensity,
            )
            xg *= (1 + edge * 0.35) * (1 + gk_edge * 0.15)
            # Peso das decisões: canal a canal + BUFFER global (boas leituras
            # levantam o ataque inteiro / seguram a defesa inteira no 2º tempo).
            # Home ainda ganha a vantagem do manager ativo (HOME_ACTIVE_XG).
            if possession == "home":
                xg *= home_mult.get(channel, 1.0) * home_global * HOME_ACTIVE_XG
            else:
                xg *= away_mult.get(channel, 1.0) * away_global * away_suppress
            # Goleiro de verdade (#2): a qualidade do GK adversário abate o xG.
            # GK 62 = neutro; ~90 → -12%, ~40 → +9%. Clamp pra não zerar/explodir.
            def_lineup = away_lineup if possession == "home" else home_lineup
            gk = next((p for p in def_lineup if p["role"] == "gk"), None)
            if gk:
                gk_q = gk["marcacao"] * 0.6 + gk["confianca"] * 0.4
                xg *= max(0.6, min(1.12, 1 - (gk_q - 62) / 240.0))
            # Drible (#1): driblador cria chance melhor (rompe a marcação).
            xg *= 1 + (actor["drible"] - 60) / 300.0
            # DNA: posse e criação trabalham a chance (xG melhor); vertical chuta
            # antes. Time sólido que abre mão da bola vive de CONTRA-ATAQUE: chega
            # pouco, mas chega com espaço (xG melhor quando solidez > posse).
            shot_dna = home_dna if possession == "home" else away_dna
            contra = max(0.0, dz(shot_dna, "solidez") - dz(shot_dna, "posse"))
            xg *= max(0.6, 1 + dz(shot_dna, "posse") * 0.32 + dz(shot_dna, "criatividade") * 0.2
                      - dz(shot_dna, "vertical") * 0.1 + contra * 0.2)
            # Derby: chance em clássico carrega mais perigo (metade do mult, ~+6%).
            xg *= 1.0 + (derby_mult - 1.0) * 0.5
            xg = max(0.02, min(0.65, xg))

            # Resolve outcome
            outcome_weights = shot_outcome_weights(xg)
            roll = rng.random()
            cumulative = 0.0
            outcome = "wide"
            for o, w in outcome_weights.items():
                cumulative += w
                if roll <= cumulative:
                    outcome = o
                    break

            # REGRA DE OURO: gol não nasce de canal dominado pelo adversário.
            # Canal neutro (edge ~0) é futebol normal; quanto mais negativo o
            # edge, mais raro o gol — abaixo de ~-0.45 só com momento de brilho
            # (confiança alta), pra zebra existir.
            brilliance = False
            if outcome == "goal" and edge <= 0:
                allow_prob = max(0.0, 1.0 + edge * 2.2)
                if rng.random() < allow_prob:
                    pass  # canal disputado — gol possível, sem domínio adversário
                elif actor["confianca"] >= BRILLIANCE_MIN_CONFIDENCE and rng.random() < BRILLIANCE_PROB:
                    brilliance = True
                else:
                    outcome = "save"

            is_goal = outcome == "goal"
            id_stats[possession]["shots"] += 1
            id_stats[possession]["xg"] += xg

            # Mapeia o desfecho do chute em um EVENTO RICO (constrói ambiente):
            #   goal → gol | save → defensaça do goleiro | block→ cara a cara
            #   bloqueado ou escanteio | wide → cara a cara perdido ou chute fora
            # Trave (woodwork) entra como drama em chutes de boa chance.
            suffix = possession
            if is_goal:
                base = "goal"
            elif outcome == "save":
                base = "save"
            elif outcome == "block":
                base = "chance" if xg > 0.22 else "corner"
            elif outcome == "wide":
                base = "chance" if xg > 0.30 else "shot"
            else:  # miss_far
                base = "shot"
            # Bola na trave: drama extra em chutes perigosos que não viraram gol
            if not is_goal and xg > 0.25 and rng.random() < 0.10:
                base = "woodwork"

            kind = f"{base}_{suffix}"
            tier = classify_event_weight(
                kind=kind,
                minute=minute,
                home_score=home_score,
                away_score=away_score,
                xg=xg,
            )
            text = event_text(kind, actor["name"], zone, minute, xg, tier)
            events.append({
                "minute": minute,
                "kind": kind,
                "actor_id": actor["id"],
                "actor_name": actor["name"],
                "actor_side": possession,
                "xg": round(xg, 3),
                "weight_tier": tier,
                "zone": zone,
                "channel": channel,
                "reason": channel_reason(channel, edge, brilliance),
                "text": text,
            })
            if is_goal:
                # UMA VERDADE SÓ: todo gol natural é um momento decisivo, e os
                # desfechos de cada opção já vêm decididos daqui. O motor segue
                # como se o gol tivesse saído (urgência, momento); o placar que
                # vale é recalculado das escolhas (server/src/lib/partida/placar.ts).
                events[-1]["decisivo"] = momento_decisivo(seed, minute, kind, actor, home_lineup, away_lineup)
                if possession == "home":
                    home_score += 1
                    pressure_home *= 0.6     # descarregou, mas a confiança fica
                    pressure_away *= 0.72     # adversário abalado
                    momentum_home = min(95, momentum_home + 16)
                    momentum_shock += 14      # ONDA: empurra forte e PERSISTE (#2)
                else:
                    away_score += 1
                    pressure_away *= 0.6
                    pressure_home *= 0.72
                    momentum_home = max(5, momentum_home - 16)
                    momentum_shock -= 14
                stats = scorer_counts.setdefault(actor["id"], {"goals": 0, "assists": 0, "name": actor["name"]})
                stats["goals"] += 1
                # ASSIST: o último a tocar antes do autor (mesmo lado), se diferente.
                if prev_id and prev_id != actor["id"]:
                    assister = next((p for p in lineup_active if p["id"] == prev_id), None)
                    if assister:
                        ast = scorer_counts.setdefault(prev_id, {"goals": 0, "assists": 0, "name": assister["name"]})
                        ast["assists"] += 1
                        # PARTIDA VIVA: a cadeia do gol termina com o passe de quem levou a assistência.
                        events[-1]["assist_id"] = prev_id
            elif base in ("chance", "save", "woodwork"):
                # Quase-gol INTENSIFICA o cerco — a pressão sobe de verdade.
                if possession == "home":
                    pressure_home = min(100.0, pressure_home + 11)
                else:
                    pressure_away = min(100.0, pressure_away + 11)
            elif base == "shot":
                # Finalização de longe: cerco leve.
                if possession == "home":
                    pressure_home = min(100.0, pressure_home + 5)
                else:
                    pressure_away = min(100.0, pressure_away + 5)
        else:
            # SEM chute neste minuto: emite evento de CONSTRUÇÃO pra dar ritmo.
            # Contra-ataque, escanteio ou posse trabalhada — o jogo "respira".
            # Densidade reduzida (anti-frenético): o jogo respira pela barra de
            # momento; construção aparece com parcimônia pra cada lance pesar.
            build_prob = 0.0
            if zone == "att":
                build_prob = 0.30
            elif zone == "mid":
                build_prob = 0.16
            # Sob CERCO (pressão alta), o jogo respira mais: escanteios e sufoco
            # aparecem com frequência, dando construção VISÍVEL antes do clímax
            # (pênalti/gol não saem "do nada" — vêm de um cerco que a barra mostra).
            siege = atk_pressure > 34
            if siege:
                build_prob += 0.22
            if rng.random() < build_prob:
                matrix_side = home_matrix if possession == "home" else away_matrix
                channel = pick_channel(rng, matrix_side)
                edge = matrix_side[channel]["edge"]
                mom_for_side = (momentum_home - 50) if possession == "home" else (50 - momentum_home)
                r = rng.random()
                if zone == "att" and r < (0.55 if siege else 0.34):
                    base = "corner"
                elif mom_for_side > 8 and r < 0.6:
                    base = "counter"
                else:
                    base = "buildup"
                kind = f"{base}_{possession}"
                id_stats[possession]["chances_created"] += 1
                tier = classify_event_weight(kind, minute, home_score, away_score, 0.0)
                events.append({
                    "minute": minute,
                    "kind": kind,
                    "actor_id": actor["id"],
                    "actor_name": actor["name"],
                    "actor_side": possession,
                    "xg": 0,
                    "weight_tier": tier,
                    "zone": zone,
                    "channel": channel,
                    "reason": channel_reason(channel, edge, False),
                    "text": event_text(kind, actor["name"], zone, minute, 0, tier),
                })

        # Eventos disciplinares (raros) — derby esquenta a marcação (mais falta).
        # DNA de quem pode cometer a falta (o lado SEM a bola): disciplina limpa,
        # pressão alta derruba mais.
        _foul_dna = away_dna if possession == "home" else home_dna
        foul_mult = max(0.3, 1 - dz(_foul_dna, "disciplina") * 1.2 + dz(_foul_dna, "pressao") * 0.4)
        if rng.random() < 0.025 * derby_mult * foul_mult and zone != "att":
            side = possession  # quem comete falta = quem está defendendo? simplificação
            # Inverte: quem perde a bola comete falta
            foul_side = "away" if possession == "home" else "home"
            foul_lineup = away_lineup if foul_side == "away" else home_lineup
            # Fair play (#1): quem comete a falta tende a ser o menos disciplinado
            # (sorteia 2, fica com o de menor fair_play); e o vermelho sai mais fácil.
            _foul_pool = [p for p in foul_lineup if p["role"] != "gk"]
            foul_actor = min(rng.sample(_foul_pool, min(2, len(_foul_pool))), key=lambda p: p["fair_play"]) if _foul_pool else rng.choice(foul_lineup)
            red_prob = 0.18 * (1 + max(0, 60 - foul_actor["fair_play"]) / 45.0)
            red_prob *= max(0.3, 1 - dz(_foul_dna, "disciplina") * 0.8)
            id_stats[foul_side]["fouls"] += 1
            yellow_kind = "yellow_" + foul_side
            tier = classify_event_weight(yellow_kind, minute, home_score, away_score, 0.0)
            events.append({
                "minute": minute,
                "kind": yellow_kind,
                "actor_id": foul_actor["id"],
                "actor_side": foul_side,
                "xg": 0,
                "weight_tier": tier,
                "zone": zone,
                "text": event_text(yellow_kind, foul_actor["name"], zone, minute, 0, tier),
            })
            if foul_side == "home":
                cards_home += 1
                if cards_home > 4 and rng.random() < red_prob and sent_off_home == 0:
                    sent_off_home = 1
                    home_strength -= SENT_OFF_STRENGTH_PENALTY  # um a menos pesa JÁ
                    momentum_shock -= 12                        # e empurra o jogo pro adversário
                    red_text = event_text("red_home", foul_actor["name"], zone, minute, 0, "epic")
                    events.append({
                        "minute": minute,
                        "kind": "red_home", "actor_id": foul_actor["id"],
                        "actor_side": "home", "xg": 0, "weight_tier": "epic",
                        "zone": zone, "text": red_text,
                    })
            else:
                cards_away += 1
                if cards_away > 4 and rng.random() < red_prob and sent_off_away == 0:
                    sent_off_away = 1
                    away_strength -= SENT_OFF_STRENGTH_PENALTY
                    momentum_shock += 12                        # vantagem numérica pra casa
                    red_text = event_text("red_away", foul_actor["name"], zone, minute, 0, "epic")
                    events.append({
                        "minute": minute,
                        "kind": "red_away", "actor_id": foul_actor["id"],
                        "actor_side": "away", "xg": 0, "weight_tier": "epic",
                        "zone": zone, "text": red_text,
                    })

        # Lesão (rara)
        if rng.random() < 0.012 and possession == "home":
            inj_actor = rng.choice([p for p in home_lineup if p["fatigue"] > 55] or home_lineup)
            tier = classify_event_weight("injury_home", minute, home_score, away_score, 0.0)
            events.append({
                "minute": minute,
                "kind": "injury_home",
                "actor_id": inj_actor["id"],
                "actor_side": "home",
                "xg": 0,
                "weight_tier": tier,
                "zone": zone,
                "text": event_text("injury_home", inj_actor["name"], zone, minute, 0, tier),
            })

        # Atualiza fatigue por minuto (in-place) — DIVERGENTE: press/ataque e o time
        # mais fraco cansam mais. Vira "abafa"/"blitz final" no 2º tempo (#2).
        for p in home_lineup:
            p["fatigue"] = min(100, p["fatigue"] + home_fat_rate)
        for p in away_lineup:
            p["fatigue"] = min(100, p["fatigue"] + away_fat_rate)

        # ── PRESSÃO & MOMENTO ───────────────────────────────────────────────
        # Decaimento natural do cerco (o ímpeto esfria se o time não insiste).
        pressure_home *= 0.90
        pressure_away *= 0.90
        # Build-up do lado com a posse, conforme a zona (terço ofensivo = cerco).
        # Edge setorial + força + intensidade + BUFFER de decisão aceleram o cerco.
        side_imul = intensity_mul.get(side_intensity, 1.0)
        # DNA: intensidade e verticalidade aceleram o cerco.
        _press_dna = home_dna if possession == "home" else away_dna
        side_imul *= 1 + dz(_press_dna, "intensidade") * 0.4 + dz(_press_dna, "vertical") * 0.2
        build = 8.5 if zone == "att" else 2.6 if zone == "mid" else 0.0
        if build > 0:
            if possession == "home":
                pressure_home = min(100.0, pressure_home
                    + build * side_imul * (1 + home_atk_edge * 0.8)
                    * (1 + (home_strength - 70) / 130) * home_global)
            else:
                pressure_away = min(100.0, pressure_away
                    + build * side_imul * (1 + away_atk_edge * 0.8)
                    * (1 + (away_strength - 70) / 130) * away_global * away_suppress)
        # O MOMENTO ESPELHA a diferença de pressão + os DESEQUILÍBRIOS reais:
        # assimetria pré-jogo (#3), choque de gol/cartão que persiste (#2),
        # um-a-menos o jogo todo (#2) e fadiga divergente no fim (#2).
        momentum_shock *= 0.90  # a onda do gol/cartão dura ~8-10 min
        man_down_bias = (sent_off_away - sent_off_home) * 13.0
        if minute >= 60:
            home_fat = sum(p["fatigue"] for p in home_lineup) / max(1, len(home_lineup))
            away_fat = sum(p["fatigue"] for p in away_lineup) / max(1, len(away_lineup))
            fatigue_bias = (away_fat - home_fat) * 0.5 * ((minute - 60) / 30.0)
        else:
            fatigue_bias = 0.0
        target = (50.0 + (pressure_home - pressure_away) * 0.5
                  + base_tilt + momentum_shock + man_down_bias + fatigue_bias)
        target = max(8.0, min(92.0, target))
        momentum_home += (target - momentum_home) * 0.24
        momentum_home = max(5.0, min(95.0, momentum_home))

        momentum_curve.append(round(momentum_home, 1))

        # Analyst beat — leitura do cenário + decisão pesada (Fase A)
        if minute in beat_minutes:
            analyst_beats.append(build_beat(
                rng=rng,
                minute=minute,
                half=1 if minute <= 45 else 2,
                home_matrix=home_matrix,
                away_matrix=away_matrix,
                home_short=input_data.get("home_short", "HOM"),
                away_short=input_data.get("away_short", "AWA"),
                momentum_curve=momentum_curve,
                home_score=home_score,
                away_score=away_score,
            ))

    # MVP projection — home apenas
    mvp = None
    if scorer_counts:
        # Melhor por participação direta (gol vale mais que assist).
        best_id = max(scorer_counts, key=lambda k: scorer_counts[k]["goals"] * 3 + scorer_counts[k].get("assists", 0))
        g = scorer_counts[best_id]["goals"]
        a = scorer_counts[best_id].get("assists", 0)
        mvp = {
            "player_id": best_id,
            "name": scorer_counts[best_id]["name"],
            "rating": round(6.5 + g * 0.8 + a * 0.4, 1),
            "goals": g,
            "assists": a,
        }

    arc = detect_narrative_arc(
        home_score=home_score,
        away_score=away_score,
        momentum_curve=momentum_curve,
        events=events,
    )

    # PARTIDA VIVA (Fase 2): conta COMO cada lance aconteceu. RNG próprio, depois
    # de tudo decidido — não mexe em placar, autor, xG nem texto.
    if not input_data.get("sem_cadeia"):
        anexar_cadeias(events, home_lineup, away_lineup, str(seed), mode)

    total_poss = possession_minutes["home"] + possession_minutes["away"]
    possession_home_pct = (
        round(100.0 * possession_minutes["home"] / total_poss, 1) if total_poss else 50.0
    )

    return {
        "version": "1.1",
        "seed": seed,
        "mode": mode,
        "start_minute": start_minute,
        "home_short": input_data.get("home_short", "HOM"),
        "away_short": input_data.get("away_short", "AWA"),
        "home_score": home_score,
        "away_score": away_score,
        "events": events,
        "momentum_curve": momentum_curve,
        "matchup_matrix": {"home": home_matrix, "away": away_matrix},
        "analyst_beats": analyst_beats,
        "mvp_projection": mvp,
        "possession_home_pct": possession_home_pct,
        "fluxo": fluxo,
        "narrative_arc": arc,
        # Relatório de identidade (fundação): o que o time ENTREGOU em campo.
        "team_stats": {
            side: {
                "possession_pct": possession_home_pct if side == "home" else round(100.0 - possession_home_pct, 1),
                "recoveries": id_stats[side]["recoveries"],
                "high_recoveries": id_stats[side]["high_recoveries"],
                "shots": id_stats[side]["shots"],
                "xg": round(id_stats[side]["xg"], 2),
                "fouls": id_stats[side]["fouls"],
                "cards": cards_home if side == "home" else cards_away,
                "chances_created": id_stats[side]["chances_created"],
            }
            for side in ("home", "away")
        },
        # Eco do DNA que o motor USOU (prova de que chegou; null = neutro).
        "dna_applied": {"home": home_dna_base, "away": away_dna},
        "comandos_aplicados": len(comandos),
        "generated_at_ms": int(time.time() * 1000),
        "duration_ms": int((time.time() - started) * 1000),
    }


# ── Relatório de Identidade (Fundação do Clube, Fase 3) ──────────────────────
# Um jogo só é amostra: o efeito típico do DNA (±2–4 pp de posse) some no ruído
# de UMA partida (desvio ~7 pp). A análise roda o MESMO confronto em N seeds,
# com e sem o DNA da casa (pareado: mesma seed, mesmos elencos, mesmo rival), e
# devolve a média de cada métrica — o efeito do DNA, isolado.
# Métrica de cada eixo = a mesma que o test_dna.py prova; sinal = pra onde o
# eixo ALTO empurra (solidez → menos chute sofrido; disciplina → menos falta).
EIXO_METRICA = {
    "posse": ("possession_pct", 1),
    "pressao": ("high_recoveries", 1),
    "vertical": ("shots", 1),
    "criatividade": ("xg_per_shot", 1),
    "solidez": ("conceded_shots", -1),
    "disciplina": ("fouls", -1),
    # Intensidade no motor é RITMO: acelera o cerco (pressão → momento), gasta
    # fôlego e empurra a virada. A prova direta é o momento médio da casa.
    "intensidade": ("momentum", 1),
}


def _metricas(plan: Dict[str, Any]) -> Dict[str, float]:
    h = plan["team_stats"]["home"]
    a = plan["team_stats"]["away"]
    return {
        "possession_pct": float(h["possession_pct"]),
        "high_recoveries": float(h["high_recoveries"]),
        "shots": float(h["shots"]),
        "xg_per_shot": (h["xg"] / h["shots"]) if h["shots"] else 0.0,
        "conceded_shots": float(a["shots"]),
        "fouls": float(h["fouls"] + h["cards"] * 3),
        "chances_created": float(h["chances_created"]),
        "momentum": (sum(plan["momentum_curve"]) / len(plan["momentum_curve"])) if plan.get("momentum_curve") else 50.0,
    }


def analisar_identidade(input_data: Dict[str, Any], n: int) -> Dict[str, Any]:
    n = max(10, min(300, int(n)))
    base = str(input_data.get("seed", "identidade"))
    sem_dna = json.loads(json.dumps(input_data))
    sem_dna["home_team"].pop("dna", None)
    soma_com = {m: 0.0 for m, _ in EIXO_METRICA.values()}
    soma_sem = dict(soma_com)
    certo = {k: 0 for k in EIXO_METRICA}
    vitorias = {"com": 0, "sem": 0}
    for i in range(n):
        seed = f"{base}#{i}"
        p_com = simulate({**input_data, "seed": seed})
        p_sem = simulate({**sem_dna, "seed": seed})
        m_com, m_sem = _metricas(p_com), _metricas(p_sem)
        for k, (m, sinal) in EIXO_METRICA.items():
            soma_com[m] += m_com[m]
            soma_sem[m] += m_sem[m]
            if (m_com[m] - m_sem[m]) * sinal > 0:
                certo[k] += 1
        vitorias["com"] += 1 if p_com["home_score"] > p_com["away_score"] else 0
        vitorias["sem"] += 1 if p_sem["home_score"] > p_sem["away_score"] else 0
    return {
        "analise": {
            "n": n,
            "dna_applied": read_dna(input_data["home_team"]),
            "eixos": {
                k: {
                    "metrica": m,
                    "sinal": sinal,
                    "com": round(soma_com[m] / n, 3),
                    "sem": round(soma_sem[m] / n, 3),
                    # % das partidas pareadas em que o DNA empurrou pro lado do eixo alto.
                    "pareadas_pro_alto": round(certo[k] / n, 3),
                }
                for k, (m, sinal) in EIXO_METRICA.items()
            },
            "vitorias_pct": {"com": round(vitorias["com"] / n, 3), "sem": round(vitorias["sem"] / n, 3)},
        }
    }


def main():
    raw = sys.stdin.read()
    try:
        input_data = json.loads(raw)
    except json.JSONDecodeError as e:
        print(json.dumps({"error": f"invalid_json: {e}"}), file=sys.stderr)
        sys.exit(1)
    if input_data.get("analise_identidade"):
        sys.stdout.write(json.dumps(analisar_identidade(input_data, input_data["analise_identidade"]), ensure_ascii=False))
        return
    if isinstance(input_data.get("arena"), dict):
        # Fase 4 — o filme como arena: assumir o lance (arena.py).
        from arena import assumir
        sys.stdout.write(json.dumps(assumir(input_data), ensure_ascii=False))
        return
    plan = simulate(input_data)
    sys.stdout.write(json.dumps(plan, ensure_ascii=False))


if __name__ == "__main__":
    main()
