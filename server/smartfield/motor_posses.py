"""
motor_posses.py — O MOTOR DE POSSES (Partida Viva, Fase 1; docs/MOTOR-DE-POSSES.md).

A partida é uma sequência de POSSES de bola (uma por minuto, 90 por jogo).
Cada posse é uma cadeia de ações decididas por quem tem a bola, cada ação um
DUELO de atributo com lugar no campo (grade 3×3: terço × corredor), contra o
ocupante da célula — quem marca é quem está lá, pela formação, não um sorteio.

O que decide o resultado:
  - o portador escolhe (passe, condução, drible, lançamento, cruzamento, chute,
    recuo) por pesos: atributos, célula, DNA, intensidade, comandos, urgência;
  - cada ação é um duelo: drible × marcação, passe × linha de passe, lançamento ×
    leitura, cruzamento × físico do zagueiro e cabeceio × marcação, chute × goleiro
    (atributo próprio: 0,55·marcação + 0,25·velocidade + 0,20·confiança);
  - perdeu o duelo, a bola muda de lado ALI (o contra-ataque nasce onde roubou);
  - a posse acaba em gol, defesa, fora, escanteio, falta (cartão PESSOAL; segundo
    amarelo é vermelho; o expulso sai do mapa), pênalti ou perda;
  - o cansaço é por ação e abate o atributo de quem joga.

O que NÃO muda em relação ao motor por minutos (match_simulator.py):
  - os DADOS são por minuto (`seed|minuto`), nos três modos: replan reusa os dados;
  - a saída é o MESMO MatchPlan v1.1 (events, momentum_curve, matchup_matrix,
    analyst_beats, fluxo, team_stats, cadeia, decisivo, penalti, assist_id);
  - momento decisivo e pênalti vêm de decisivo.py; comandos de comandos_ao_vivo.py;
    narração de match_simulator.event_text; skills com nome de cadeia_lances.

A CADEIA do lance é a posse de verdade (não é desenhada depois do resultado).
Calibração: todas as constantes em CAL; a bateria é test_motor_posses.py.
"""
from __future__ import annotations


import hashlib
import math
import os
import random
import time
from typing import Any, Dict, List, Optional, Set, Tuple

import idioma
from analyst_beats import BEAT_MINUTES_FULL, BEAT_MINUTES_SECOND_HALF, build_beat, build_decision_modifiers
from cadeia_lances import nomear_skills
from comandos_ao_vivo import (BLOCO_DO_ESTILO, OCUPA_DA_ORDEM_ATQ, OCUPA_DA_ORDEM_DEF, aplicar_ordens, dna_no_minuto,
                              estilo_no_minuto, limpar_comandos, marcacoes, ordens_no_minuto)
import epic_layer
import inteligencia
from fase_do_time import em_transicao, fase_com_bola, fase_sem_bola
from prova_de_causa import comparar, sem_a_causa
from decisivo import momento_decisivo, penalti_da_casa, penalti_de_fora, penalti_de_fora_no_duelo
from plano_salvo import PlanoDoAusente, limpar_plano
from tecnico import Tecnico
import psicologia
from skills import Skills
import posicao
from niveis import enxuto
from matchup_matrix import ATTACK_CHANNELS, channel_reason, compute_matchup_matrix
from narrative_weighter import classify_event_weight, detect_narrative_arc
from xg_model import shot_outcome_weights

# ── CALIBRAÇÃO (ponto de partida: docs/MOTOR-DE-POSSES.md §2) ───────────────
CAL: Dict[str, float] = {
    # decisão do portador (§2.2)
    "temperatura": 0.55,
    "w_passe": 1.00, "w_conducao": 0.40, "w_drible": 0.25, "w_lancamento": 0.20,
    "w_cruzamento": 0.30, "w_chute": 0.30, "w_chute_centro": 0.50, "w_recuo": 0.15, "w_recuo_gk": 0.25,
    "chute_mid_min_fin": 78,
    # duelos (§2.3): base + 0,38·σ(d/0,12) − 0,19
    "base_passe": 0.89, "base_conducao": 0.82, "base_lancamento": 0.62,
    "base_cruzamento": 0.58, "base_drible": 0.46, "base_cabeceio": 0.40,
    "duelo_escala": 0.12, "duelo_ganho": 0.38,
    # faltas e cartões (§2.4): o duelo físico (condução/drible) pode virar falta,
    # ganho ou perdido; o passe interceptado sob pressão também (o bote atrasado).
    "falta_base": 0.40, "falta_fair": 0.22, "falta_duelo_perdido": 0.7, "falta_no_passe": 0.20,
    "amarelo_base": 0.07, "amarelo_fair": 0.16, "amarelo_terco": 0.05, "amarelo_drible": 0.08,
    # (06/12: 0,010 + 0,02·fair dava 0,52 vermelho por jogo — 3× o futebol de verdade, 0,12–0,2; o 2º amarelo fica)
    "vermelho_direto": 0.004, "vermelho_fair": 0.008, "pendurado_amarelo": 0.45, "penalti_na_area": 0.04,
    # chute × goleiro (§2.5)
    "xg_centro": 0.168, "xg_corredor": 0.08, "xg_meio": 0.035, "xg_cabeceio": 0.11, "xg_falta_direta": 0.06,
    "xg_pressao": 0.45, "xg_goleiro": 0.25, "xg_livre": 1.25,
    # mando de campo: confiança, um empurrão nos duelos e no xG (calibrado pra 42–48% no confronto igual)
    "mando_confianca": 2.0, "mando_peso": 0.06, "mando_duelo": 4.0, "mando_xg": 0.12,
    # fadiga (§2.6)
    # lesão (25/11): chance por minuto com a bola — base + o quanto do time está cansado; uma por plano
    "lesao_base": 0.0022, "lesao_cansaco": 0.0090,
    "fad_base_min": 0.30, "fad_agir": 0.12, "fad_marcar": 0.08, "fad_conduzir": 0.20, "fad_pressao_alta": 0.05,
    "fad_limiar": 55.0, "fad_escala": 300.0,
    # atmosfera (eventos de construção, como no motor antigo)
    "p_buildup": 0.35, "p_counter": 0.60, "max_acoes": 7,
    # reinícios de verdade (Fase 2): bola errada no corredor sai pela lateral; lançamento
    # errado pro terço de ataque às vezes é impedimento.
    "p_lateral": 0.40, "p_impedimento": 0.35,
    # JOGO COMBINADO (24/11, "tem que ter um jogo"): o toque de apoio (curto, na mesma faixa — a troca de
    # passes que mexe a defesa) e a tabela (um-dois que passa pelo marcador). Duas trocas seguidas abrem a
    # linha: o próximo passe pra frente, condução ou tabela ganha `bonus_troca` no duelo.
    "w_apoio": 1.40, "base_apoio": 0.975, "w_tabela": 0.15, "base_tabela": 0.60, "bonus_troca": 5.0, "max_apoios": 4,
    # DECISÃO COM ESPAÇO (25/11, "inteligência 5 de 10"): o portador ENXERGA onde a marcação está frouxa.
    # `espaco` de uma célula = a parte do peso ali que é NOSSA (superioridade numérica na faixa), medida contra
    # o normal daquele passe (`ESPACO_NORMAL`), em desvios. Quem tem mais `tatico` enxerga mais.
    #  · passe: a célula-alvo deixa de ser sorteio (frente ou lado) e pesa pelo espaço (também a diagonal);
    #  · condução: sobe com o caminho aberto à frente, cai com ele fechado;
    #  · chute apertado com companheiro mais livre ao lado no último terço: o passe a mais ganha do chute;
    #  · quem recebe: o que se desmarca melhor (tatico + velocidade) é mais procurado.
    "espaco_passe": 1.6, "espaco_diagonal": 0.25, "espaco_conducao": 0.20, "espaco_chute": 0.15, "espaco_receptor": 0.5,
    # a recompensa de achar o espaço: o passe pra faixa aberta passa mais (pontos no duelo por desvio) e
    # o chute de quem recebeu com superioridade na faixa vale mais (fração do xG por desvio).
    "espaco_duelo": 2.5, "posse_circula": 40.0, "espaco_xg": 0.05,
    # 06/12 — comandos com efeito próprio: o contra-ataque ganha a transição (duelo pra frente logo depois do
    # roubo); o bloco baixo (fechar, contra-ataque) concede chute pior dentro da área.
    "contra_transicao": 6.0, "bloco_baixo_xg": 0.95,
    # ETAPA 3 (06/12) — o minuto com tempo: a cobrança do escanteio/falta alçada em si (a espera vai em BOLA_PARADA_S).
    # Só vale com a chave (desligada, a bola parada que abre a posse "gasta" 25 s, como antes).
    "cobranca_s": 6.0,
    # segundos de jogo do passe e do toque de apoio (o tempo da bola + o domínio de quem recebe)
    "s_passe": 4.0, "s_apoio": 2.0,
    "urg_escala": 1.0, "forca_circula": 0.0,
}

# ── ETAPA 3 — O MINUTO COM TEMPO (docs/match-engine/ROADMAP.md, ⚑2) ─────────────────────────────────────────────
# Chave LIGADA POR PADRÃO (06/12). Desliga com OLEFOOT_MINUTO=posse (ambiente) ou `entrada["minuto"] == "posse"`: o motor de antes.
# Bola parada depois da posse, em segundos de jogo, pelo reinício que vem (ROADMAP §3.1): tiro de meta 20, lateral 10,
# falta 25, escanteio 30, impedimento 15; perda/roubada e a mesma bola seguindo, 0. O gol come o resto do minuto.
BOLA_PARADA_S: Dict[str, float] = {"tiro_meta": 20.0, "lateral": 10.0, "falta": 25.0, "escanteio": 30.0, "impedimento": 15.0,
                                   "roubada": 0.0, "normal": 0.0, "saida": 60.0}
MAX_POSSES_NO_MINUTO = 3  # 1 a 3 posses por minuto
MIN_POSSE_S = 8.0  # sobrando menos que isso no minuto, a próxima posse fica pro minuto seguinte


# 3.3 — RECALIBRAÇÃO (só com a chave). Com 2–3 posses por minuto, cada posse tinha o "perigo" calibrado pra UMA por
# minuto: 44 chutes, 43 faltas, 5,6 gols e 0,8 vermelho por jogo (bancada 200, 06/12). Real: ~200 posses por jogo e
# ~12% delas com chute. Os valores abaixo substituem os do CAL na partida com a chave; calibrados em 06/12 pela bancada.
CAL_MINUTO: Dict[str, float] = {
    # faltas e cartões: ~metade por posse (eram 43 faltas, 6,8 amarelos e 0,8 vermelho por jogo)
    "falta_base": 0.25, "falta_fair": 0.12, "falta_no_passe": 0.10, "amarelo_base": 0.10,
    "vermelho_direto": 0.003, "vermelho_fair": 0.006, "pendurado_amarelo": 0.30,
    # a posse mais longa e com mais toque: o passe e o toque de lado erram mais (passes certos ≤ 88%), o time roda
    # mais a bola (mais apoio, até 8 por posse, 9 ações) e chuta menos de primeira (eram 44 chutes por jogo)
    "base_passe": 0.79, "base_apoio": 0.86, "w_apoio": 1.9, "max_apoios": 8, "max_acoes": 9,
    "w_chute": 0.15, "w_chute_centro": 0.40, "w_drible": 0.15, "base_conducao": 0.88,
    # mais cruzamento (a bola na área, os escanteios do desvio: eram 7,9 por jogo)
    "w_cruzamento": 0.9,  # ciclo 2 (09/12): 0,45 → 0,9 com a cabeçada 0,40 e a chegada 0,58 — cruzamento 4,7 → 6,1 por time nas posses; bateria de 1.000 e plano salvo dentro (1,2 desequilibrava o plano salvo: casa 46 → 51%)
    # o toque de lado leva 2,9 s (bola + domínio): bola rolando 55–58 min [OPTA]
    "s_apoio": 2.9,
    # mando de campo e urgência valem por posse: com 2–3 posses por minuto, o mando dava 54% de vitória da casa
    # (e 53–55% de posse da casa no confronto igual), e a urgência de quem perde empatava jogo demais
    "mando_duelo": 2.0, "mando_xg": 0.16, "urg_escala": 0.5,
    # O DUELO PESA MENOS POR POSSE: com 2,4× mais posses (mais "sorteios" por jogo) a vantagem de atributo se acumula
    # e o time 10 pontos pior só vencia 5–9% (era 17,6%; intervalo travado 15–25%). 0,38 → 0,18 devolve ~16%.
    # BRAIN-GAME (08/12): o jogo novo tem mais duelos de progressão por posse (menos toque de lado parado) — 0,18 → 0,15.
    "duelo_ganho": 0.15,
    # (testado 06/12: `forca_circula` — o mais forte segura a bola no toque de lado — levava a posse do melhor com 20+
    # de força a 57%, mas derrubava o time 10 pontos pior pra 6% de vitórias; fica em 0, a posse por força é a Etapa 7)
    # lances de atmosfera (construção, contra-ataque) por posse: com 2–3 posses por minuto eram 18 e 14 por jogo
    # (hoje 8 e 2): o mesmo tanto de lance na tela, não o dobro
    "p_buildup": 0.13, "p_counter": 0.11,
}


# ── BRAIN-GAME (08/12) — a calibração do cérebro novo (docs/match-engine/BRAIN-GAME-PLANO.md; régua: regua_cerebro.py) ──

# Estudo da cronologia · C1 (15/12): a construção sobe por linhas (construcao_ligada).
BG_CONSTRUCAO: Dict[str, float] = {
    "frente_t0": 0.0,    # o passe do zagueiro/goleiro no terço de trás procura mais a frente
    "apoio_t0": 0.40,    # menos toque de lado entre zagueiros no terço de trás
    "mando_k": 0.80,     # mais passes na construção = mais duelos com o mando: o mando por duelo desce pra vitória da casa ficar igual
    "penalti_k": 1.35,   # menos pingue-pongue = menos posses que chegam na falta da área: o pênalti volta ao intervalo travado
}

BG: Dict[str, float] = {
    # B2 — xG do lugar: fator sobre o modelo de distância + ângulo (os multiplicadores de finalização, pressão e goleiro
    # continuam por cima). Cabeçada e falta direta têm o seu.
    "xg_k": 1.7, "xg_cabeca_k": 1.8, "xg_falta_k": 0.55,
    # o chute é uma DECISÃO pelo valor do lugar: peso = base + k·xG que o jogador enxerga dali
    "chute_base": 5.45, "chute_k": 1.03, "q_k": 1.3, "chute_longe_fin": 80, "chute_longe_bonus": 0.25,
    # 08/12 — de longe o time chega mais perto antes de bater (1 em 4 chutes saía de > 25 m; no futebol ~1 em 10)
    "chute_longe_d": 24.0, "chute_longe_pen": 0.6, "chute_perto_d": 18.0, "chute_perto_bonus": 0.5,
    # passe: quanto mais longo, mais erra (por metro acima de 18 m; quem passa bem erra menos)
    "passe_dist": 0.016,
    # B3 — temperatura da escolha pela decisão (tático + mentalidade): o frio escolhe a melhor, o ruim erra mais
    "temp_a": 1.3, "temp_b": 0.6,
    # opções novas: enfiada (bola nas costas da linha), inversão, passe pra trás da linha de fundo
    "w_enfiada": -0.35, "base_enfiada": 0.40, "w_inversao": -0.25, "base_inversao": 0.70, "w_atras": 0.55, "base_atras": 0.74,
    # B4 — saída do goleiro: curta (zagueiro/lateral), volante, longa no pivô (duelo aéreo + segunda bola)
    "gk_curta": 1.0, "gk_volante": 0.45, "gk_longa": 0.75, "gk_temp": 0.5,
    "base_gk_curta": 0.985, "base_gk_volante": 0.88, "base_aereo": 0.42, "base_segunda": 0.25,
    # B5 — pressão: chance do bote por ação no terço do atacante (0 = a saída dele, a pressão alta)
    "bote_t0": 0.05, "bote_t1": 0.09, "bote_t2": 0.11, "base_bote": 0.37, "bote_falta": 0.45, "carrinho": 0.17,
    "contrapressao": 1.4, "press_k": 1.2,
    # pênalti: falta dentro da área
    "penalti_na_area": 0.30,
    # passe pela zona (atrás seguro, na frente apertado) e pela pressão do rival; parte das bolas perdidas que é interceptação
    "passe_t": (0.06, 0.03, 0.0), "passe_press_k": 0.03, "intercepta": 0.27,
    # no terço final o toque de lado perde valor: a jogada procura o gol (antes o apoio ganhava de tudo, 70% das escolhas a 22–35 m)
    "apoio_t2": -1.3, "apoio_t1": -0.35, "passe_de_tras": 0.13, "teto_atras": 0.99, "lanc_k": -0.06, "bote_gatilho": 0.06, "forcado_k": 1.5, "bote_attr": 0.5, "mando_xg": 0.30, "mando_chute": 0.25, "chute_1o_toque": 2.6, "solidez_k": 1.2, "bote_espirra": 0.35, "conducao_livre": 0.08, "conducao_t2": 0.30, "falta_na_area": 0.5, "falta_k": 0.88,
    # 08/12 — estilos sem atalho (estudo_comandos): força das sequências do estilo e da pressão do estilo
    "estilo_k": 0.25, "press_estilo": 1.15, "solidez_neg": 0, "contrapressao_base": 1.25, "atk_exposto": 0.35, "posse_protege": 0.12, "press_exposto": 0.30, "marca_peso": 1.05, "marca_ausente": 0.3, "contra_k": 1.0, "contra_bloco": 0.5, "contra_press": 0.2,
    # 08/12 (2ª rodada, depois do chute de longe): 4 comandos passaram do teto de +6 pp — marcar o 10 1,25/0,4 → 1,05/0,3;
    # o contra-ataque fecha a área pela metade do "fechar" e pressiona menos (0,35 → 0,2: roubada no meio virava transição)
}


def _cal_da_partida(ligado: bool) -> Dict[str, float]:
    cal = {**CAL, **CAL_MINUTO} if ligado and CAL_MINUTO else CAL
    # Régua/calibração (09/12): OLEFOOT_CAL="w_cruzamento=0.6,base_cabeceio=0.5" testa um ajuste sem mexer no padrão.
    extra = os.environ.get("OLEFOOT_CAL", "").strip()
    if extra:
        cal = {**cal, **{k.strip(): float(v) for k, v in (p.split("=") for p in extra.split(",") if "=" in p)}}
    return cal


def _desfechos_minuto_inteiro(xg: float) -> Dict[str, float]:
    """Desfecho do chute com a chave (Etapa 3.3). O `shot_outcome_weights` de sempre dá no alvo 0,25 + 0,7·xG: com o xG
    médio de verdade (~0,11) são 33%, e o real é 45–50% [PL]. Aqui a defesa do goleiro pesa mais (o gol continua = xG):
    xG 0,11 → 46% no alvo; e o chute travado (bloqueio) fica perto dos ~17–19% medidos na Premier League (o bloqueio dá escanteio)."""
    goal = xg
    save = max(0.10, CAL_DESFECHO["save"] - 0.2 * xg)
    block = max(0.05, CAL_DESFECHO["block"] - 0.15 * xg)
    wide = max(0.06, CAL_DESFECHO["wide"] - 0.4 * xg)
    miss_far = max(0.02, 1.0 - (goal + save + block + wide))
    tot = goal + save + block + wide + miss_far
    return {"goal": goal / tot, "save": save / tot, "block": block / tot, "wide": wide / tot, "miss_far": miss_far / tot}


CAL_DESFECHO: Dict[str, float] = {"save": 0.38, "block": 0.19, "wide": 0.24}  # calibrado em 06/12 pela bancada


def minuto_inteiro_ligado(input_data: Dict[str, Any]) -> bool:
    """A chave da Etapa 3, LIGADA POR PADRÃO desde 06/12 (fundador: "Sim, 2,5× e padrão"; ⚑2, a bancada ficou verde).
    O motor de antes (uma posse por minuto) volta com `minuto: "posse"` no pedido ou OLEFOOT_MINUTO=posse no servidor."""
    if input_data.get("minuto") == "posse":
        return False
    if input_data.get("minuto") == "inteiro":
        return True
    return os.environ.get("OLEFOOT_MINUTO", "").strip().lower() != "posse"

C, L = 105.0, 68.0
# O espaço NORMAL de cada passe — (terço de onde sai, quanto avança, vai pro meio?) → (média, desvio) —,
# medido em 250 partidas. Sem isso o time só rodaria a bola atrás e pela ponta, onde sempre sobra gente nossa:
# o meio do último terço é fechado por natureza, e é contra o normal DELE que a brecha se mede.
ESPACO_NORMAL = {
    (0, 0, 0): (0.633, 0.104), (0, 0, 1): (0.669, 0.047), (0, 1, 0): (0.487, 0.025), (0, 1, 1): (0.547, 0.030),
    (1, 0, 0): (0.488, 0.024), (1, 0, 1): (0.550, 0.029), (1, 1, 0): (0.489, 0.040), (1, 1, 1): (0.409, 0.023),
    (2, 0, 0): (0.491, 0.047), (2, 0, 1): (0.411, 0.025),
}
PROF = {0: 0.22, 1: 0.52, 2: 0.80}
ZREL = {0: 0.17, 1: 0.50, 2: 0.83}
INTENSITY_MUL = {"defensive": 0.85, "balanced": 1.0, "offensive": 1.18}
DEF_EXPOSURE = {"defensive": 1.08, "balanced": 1.0, "offensive": 0.92}
FAT_IM = {"defensive": 0.85, "balanced": 1.0, "offensive": 1.2}
SENT_OFF_STRENGTH_PENALTY = 6.0
HOME_ADVANTAGE_TILT = 2.0

CASA_DA_POS: Dict[str, Tuple[int, int]] = {
    "GOL": (0, 1), "GK": (0, 1), "ZAG": (0, 1), "CB": (0, 1), "LAT": (0, 0), "LE": (0, 0), "LB": (0, 0), "LD": (0, 2), "RB": (0, 2),
    "VOL": (1, 1), "DM": (1, 1), "MC": (1, 1), "CM": (1, 1), "MEI": (1, 1), "AM": (1, 1), "ME": (1, 0), "MD": (1, 2),
    "PE": (2, 0), "LW": (2, 0), "PD": (2, 2), "RW": (2, 2), "ATA": (2, 1), "CA": (2, 1), "SA": (2, 1), "ST": (2, 1),
}
CASA_DO_ROLE = {"gk": (0, 1), "def": (0, 1), "mid": (1, 1), "attack": (2, 1)}

Jogador = Dict[str, Any]
Celula = Tuple[int, int]


def _rng(chave: str) -> random.Random:
    """Random determinístico por chave de texto, sem o sha512 do Random(str) (10× mais rápido)."""
    return random.Random(int.from_bytes(hashlib.blake2b(chave.encode("utf-8"), digest_size=8).digest(), "big"))


def _sig(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-max(-30.0, min(30.0, x))))


def _celula_base(p: Jogador) -> Celula:
    # (Etapa 7: ele ocupa o LUGAR da escalação, `pos_slot`, quando o aparelho manda — posicao.py)
    pos = str(p.get("pos_slot") or p.get("pos", "")).upper()
    return CASA_DA_POS.get(pos) or CASA_DA_POS.get(str(p.get("pos", "")).upper()) or CASA_DO_ROLE.get(p.get("role", "mid"), (1, 1))


def _efetivo(p: Jogador, k: str, padrao: int = 60) -> float:
    """Atributo abatido pelo cansaço (§2.6): `_fx` é o fator do minuto (ver `fator_do_minuto`)."""
    v = p.get(k)
    if v is None:
        v = padrao
    # (Etapa 7: o nervosismo do começo é erro de EXECUÇÃO — `_nv`, psicologia.py — e não mexe em marcar nem correr)
    # (Etapa 7: e o fora de posição — `_op`, posicao.py: ×0,967 na mesma linha, ×0,90 noutra)
    return v * p.get("_fx", 1.0) * p.get("_op", 1.0) * (p.get("_nv", 1.0) if k in _EXECUCAO else 1.0)


_EXECUCAO = frozenset(("passe", "drible", "finalizacao", "cabeceio", "bola_parada"))


def fator_do_minuto(p: Jogador) -> None:
    """Escreve no jogador os fatores do cansaço deste minuto: atributo (`_fx`) e peso de ocupação (`_wf`)."""
    f = float(p.get("fatigue", 0.0))
    p["_fx"] = 1.0 - max(0.0, f - CAL["fad_limiar"]) / CAL["fad_escala"]
    p["_wf"] = 1.0 - max(0.0, f - CAL["fad_limiar"]) / 400.0


def _goleiro_attr(gk: Optional[Jogador]) -> float:
    """Atributo próprio (`goleiro` na ficha) quando existir; senão derivado (§2.5)."""
    if not gk:
        return 60.0
    proprio = gk.get("goleiro")
    if isinstance(proprio, (int, float)) and 1 <= proprio <= 99:
        return float(proprio) * gk.get("_fx", 1.0)
    return 0.55 * _efetivo(gk, "marcacao") + 0.25 * _efetivo(gk, "velocidade") + 0.20 * _efetivo(gk, "confianca")


# FASE 1b — a classe do SMART-PROFILE muda ONDE o jogador pesa (§1.3) e O QUE ele
# prefere fazer com a bola (§2.2). Vem da rota (classesDaPartida, o classificador oficial).
CLASSES_CONHECIDAS = {
    "paredao", "goleiro_libero", "xerife", "zagueiro_construtor", "lateral_apoiador", "lateral_marcador",
    "volante_destruidor", "regista", "box_to_box", "maestro", "meia_chegada",
    "ponta_driblador", "velocista", "pivo", "falso_9", "matador",
}
# (fase, Δterço, Δcorredor relativo: 0 = mesmo, "centro" = c=1) → peso extra
CLASSE_OCUPA: Dict[str, List[Tuple[str, int, str, float]]] = {
    "regista": [("of", -1, "mesmo", 0.55)],
    "falso_9": [("of", -1, "centro", 0.6)],
    "ponta_driblador": [("of", 0, "mesmo", 0.2)],
    "velocista": [("of", 0, "mesmo", 0.2)],
    "matador": [("of", 0, "centro", 0.3)],
    "pivo": [("of", 0, "centro", 0.2)],
    "meia_chegada": [("of", 1, "centro", 0.3)],
    "box_to_box": [("of", 1, "centro", 0.3), ("def", -1, "centro", 0.3)],
    "lateral_apoiador": [("of", 2, "mesmo", 0.25)],
    "volante_destruidor": [("def", 0, "mesmo", 0.3)],
    "xerife": [("def", 0, "mesmo", 0.2)],
}
CLASSE_DECIDE: Dict[str, Dict[str, float]] = {
    "velocista": {"conducao": 0.30},
    "ponta_driblador": {"drible": 0.50},
    "regista": {"lancamento": 0.40},
    "maestro": {"lancamento": 0.25, "passe": 0.15, "apoio": 0.15, "tabela": 0.15},
    "matador": {"chute": 0.40},
    "meia_chegada": {"chute": 0.20},
    "falso_9": {"passe": 0.20, "tabela": 0.25},
    "zagueiro_construtor": {"passe": 0.15, "recuo": -0.10, "apoio": 0.10},
    "lateral_apoiador": {"cruzamento": 0.20, "conducao": 0.15},
}


def _espalhar(p: Jogador, fase: str, ajuste: float) -> List[Tuple[Celula, float]]:
    """Onde o jogador pesa, na fase ofensiva ('of') ou defensiva ('def') do SEU time.
    `ajuste` empurra o bloco pra frente (>0: pressão/vertical) ou pra trás (<0: solidez)."""
    t0, c0 = _celula_base(p)
    role = p.get("role", "mid")
    out: List[Tuple[Celula, float]] = []

    def add(t: int, c: int, w: float) -> None:
        if 0 <= t <= 2 and 0 <= c <= 2 and w > 0.02:
            out.append(((t, c), w))

    lateral = c0 != 1 and t0 == 0
    if fase == "of":
        add(t0, c0, 1.0)
        if role == "def":
            add(t0 + 1, c0, 0.5 if lateral else 0.25 + ajuste)
            if lateral:
                add(t0 + 2, c0, 0.2 + ajuste)
        elif role == "mid":
            add(t0 + 1, c0, 0.4 + ajuste)
            add(t0, 0 if c0 == 1 else 1, 0.3)
            add(t0, 2 if c0 == 1 else 1, 0.3 if c0 == 1 else 0.0)
        else:  # attack
            if c0 == 1:
                add(2, 0, 0.3)
                add(2, 2, 0.3)
            else:
                add(2, 1, 0.35)
                add(1, c0, 0.3 - ajuste)
    else:
        if role == "def":
            add(t0, c0, 1.0)
            add(t0, 0 if c0 == 1 else 1, 0.3)
            add(t0, 2 if c0 == 1 else 1, 0.3 if c0 == 1 else 0.0)
            if lateral:
                add(1, c0, 0.4 + ajuste)
        elif role == "mid":
            add(t0, c0, 0.8)
            add(t0 - 1, c0, 0.55 - ajuste)
            add(t0, 0 if c0 == 1 else 1, 0.3)
            add(t0, 2 if c0 == 1 else 1, 0.3 if c0 == 1 else 0.0)
            add(t0 + 1, c0, 0.15 + ajuste)
        else:
            add(t0, c0, 0.55 + ajuste)
            add(t0 - 1, c0, 0.5 - ajuste)
    for f, dt, onde, w in CLASSE_OCUPA.get(p.get("classe") or "", []):
        if f == fase:
            add(t0 + dt, 1 if onde == "centro" else c0, w)
    return out


def _ocupacao_estatica(lineup: List[Jogador], fase: str, ajuste: float,
                       cache: Dict[Tuple[str, str, float], Dict[Celula, List[Tuple[Jogador, float]]]], chave_time: str) -> Dict[Celula, List[Tuple[Jogador, float]]]:
    """Quem pesa em cada célula, pela formação (sem cansaço/cartão/expulsão, que entram na hora)."""
    chave = (chave_time, fase, round(ajuste, 2))
    tab = cache.get(chave)
    if tab is not None:
        return tab
    tab = {(t, c): [] for t in range(3) for c in range(3)}
    for p in lineup:
        if p.get("role") == "gk":
            continue
        for cell, w in _espalhar(p, fase, round(ajuste, 2)):
            tab[cell].append((p, w))
    cache[chave] = tab
    return tab


def _espelho(cell: Celula) -> Celula:
    """A célula do atacante vista pelo defensor (terço e corredor invertidos)."""
    return (2 - cell[0], 2 - cell[1])


def _pick(rng: random.Random, itens: List[Tuple[Jogador, float]], expo: float = 2.0) -> Optional[Jogador]:
    if not itens:
        return None
    pesos = [max(0.01, w) ** expo for _, w in itens]
    r = rng.random() * sum(pesos)
    acc = 0.0
    for (p, _), w in zip(itens, pesos):
        acc += w
        if acc >= r:
            return p
    return itens[-1][0]


def _duelo(rng: random.Random, base: float, a: float, d: float, mando: float = 0.0, teto: float = 0.97) -> bool:
    """`mando` > 0: a casa ataca (soma ao nosso); < 0: a casa defende (soma ao deles). `teto`: a chance máxima (o toque
    curto atrás, sem pressão, passa de 97%: BRAIN-GAME B4)."""
    a += max(0.0, mando)
    d += max(0.0, -mando)
    p = base + CAL["duelo_ganho"] * _sig(((a - d) / 100.0) / CAL["duelo_escala"]) - CAL["duelo_ganho"] / 2.0
    return rng.random() < max(0.03, min(teto, p))


def _duelo_com(cal: Dict[str, float]):
    """O duelo com a calibração da partida. Com o CAL de sempre, o próprio `_duelo` (o motor de antes, byte a byte)."""
    if cal is CAL:
        return _duelo

    def duelo(rng: random.Random, base: float, a: float, d: float, mando: float = 0.0, teto: float = 0.97) -> bool:
        a += max(0.0, mando)
        d += max(0.0, -mando)
        p = base + cal["duelo_ganho"] * _sig(((a - d) / 100.0) / cal["duelo_escala"]) - cal["duelo_ganho"] / 2.0
        return rng.random() < max(0.03, min(teto, p))
    return duelo


# A faixa de cada célula da grade (em fração do campo): o ponto de uma ação fica DENTRO da célula dela.
_FAIXA_PROF = {0: (0.07, 0.36), 1: (0.38, 0.65), 2: (0.67, 0.93)}
_FAIXA_Z = {0: (0.04, 0.32), 1: (0.35, 0.65), 2: (0.68, 0.96)}


def _pontuar(acs: List[Dict[str, Any]], geo: "_Lado", rng_c: random.Random, ant_abs: Optional[Tuple[float, float]],
             pontos: Dict[int, Tuple[float, float]]) -> Optional[Tuple[float, float]]:
    """Ações da posse (célula da grade) → pontos em metros no referencial do campo, guardados em `pontos` (por ação).

    GEOMETRIA ENCADEADA (24/11): antes cada ponto era o CENTRO da célula (35 m de lado) — passe entre
    células vizinhas saía com 30–60 m, em zigue-zague. Agora o ponto fica dentro da célula da ação, mas o
    mais perto que der de onde a bola estava: toque na mesma faixa tem 6–12 m, passe pra faixa vizinha
    10–20 m. Bola longa (lançamento, cruzamento) e ponto explícito continuam indo aonde o motor mandou.

    POSSE ENCADEADA (26/11): "onde a bola estava" atravessa a troca de posse (`ant_abs`, em metros): a
    roubada, a falta e o lateral começam onde a posse anterior acabou. E cada ação tem UM ponto só — a
    cadeia do lance e a posse do minuto leem do mesmo lugar (antes eram sorteadas duas vezes).
    Devolve onde a bola ficou."""
    ant = geo.relativo(*ant_abs) if ant_abs else None
    ultimo = ant_abs
    for a in acs:
        if id(a) in pontos:
            ultimo = pontos[id(a)]
            ant = geo.relativo(*ultimo)
            continue
        t, c = a["cell"]
        if a["t"] in ("chute", "cabeceio", "cobranca", "cobranca_falta"):
            prof, zr = 1.0, 0.5
        elif a["t"] == "desvio":
            prof, zr = 1.0, a["zr"] if a["zr"] is not None else (0.0 if rng_c.random() < 0.5 else 1.0)
        elif a["t"] == "escanteio":
            prof, zr = 0.91, 0.45 + rng_c.random() * 0.1
        elif a.get("exato") and a["prof"] is not None and a["zr"] is not None:
            # BRAIN-GAME B1 (08/12): o ponto que o MOTOR decidiu (a bola tem lugar dentro do terço) — sem sorteio
            prof, zr = a["prof"], a["zr"]
            ant = (prof, zr)
        else:
            j1, j2 = rng_c.random() - 0.5, rng_c.random() - 0.5
            explicito = a["prof"] is not None or a["zr"] is not None
            if ant is None or explicito or a["t"] in ("lancamento", "cruzamento"):
                prof = (a["prof"] if a["prof"] is not None else PROF[t]) + j1 * 0.08
                zr = (a["zr"] if a["zr"] is not None else ZREL[c]) + j2 * 0.12
            else:
                (p0, p1), (z0, z1) = _FAIXA_PROF[t], _FAIXA_Z[c]
                prof = max(p0, min(p1, ant[0] + j1 * 0.14))
                zr = max(z0, min(z1, ant[1] + j2 * 0.24))
                # passe que não sai do lugar não é passe: abre pelo menos ~6 m pro lado
                if a["t"] == "passe" and abs(prof - ant[0]) * C + abs(zr - ant[1]) * L < 6.0:
                    zr = max(z0, min(z1, ant[1] + (0.10 if j2 >= 0 else -0.10)))
                    if abs(zr - ant[1]) * L < 4.0:
                        zr = max(z0, min(z1, ant[1] - (0.10 if j2 >= 0 else -0.10)))
            if a["t"] not in ("chute", "cabeceio", "cobranca", "cobranca_falta", "desvio"):
                ant = (prof, zr)
        x, z = geo.ponto(prof, zr)
        pontos[id(a)] = (x, z)
        if a.get("oprof") is not None:
            # B6: de onde o chute saiu (o 2D/3D põe o chutador ali; a régua mede a distância)
            pontos[-id(a)] = geo.ponto(a["oprof"], a["ozr"])
        ultimo = (x, z)
    return ultimo


def _saida(acs: List[Dict[str, Any]], pontos: Dict[int, Tuple[float, float]]) -> List[Dict[str, Any]]:
    saida: List[Dict[str, Any]] = []
    for a in acs:
        x, z = pontos[id(a)]
        o = pontos.get(-id(a))
        saida.append({"t": a["t"], "de": a["de"]["id"], "para": a["para"]["id"] if a["para"] else None, "x": x, "z": z,
                      **({} if a["ok"] else {"ok": 0}), **({"e": a["e"]} if a.get("e") else {}),
                      # B6: como a bola foi roubada (desarme em pé, carrinho, interceptação, sobra) e de onde o chute saiu
                      **({"c": a["c"]} if a.get("c") else {}), **({"ox": o[0], "oz": o[1]} if o else {}),
                      # B6: na ação perdida, QUEM tirou a bola (o campo não inventa mais o "mais perto") e como
                      **({"r": a["r"]["id"]} if a.get("r") else {}),
                      # LEGACY BETA · FASE 3: o cruzamento no ar — "z" a zaga cortou, "d" o atacante perdeu a disputa (só visual)
                      **({"ar": a["ar"]} if a.get("ar") else {}),
                      # LEGACY BETA · FASE 4: o subtipo do passe (enfiada, tabela, inversao, recuo, apoio, atras) — só visual
                      **({"st": a["st"]} if a.get("st") else {})})
    return saida


# ── BRAIN-GAME (08/12, docs/match-engine/BRAIN-GAME-PLANO.md) ─────────────────────────────────────────────────────
# B1: a bola tem LUGAR (profundidade e largura, no referencial de quem ataca: prof 0 = o próprio gol, 1 = o gol
# deles), e a grade 3×3 é a camada tática (ocupação, formação). O terço final se divide em entrada (25–35 m do gol),
# meia-lua (16,5–25 m) e área. B2: o xG é da distância e do ângulo do ponto do chute.
AREA_PROF = 1.0 - 16.5 / C     # 0,843
MEIA_LUA_PROF = 1.0 - 25.0 / C  # 0,762
AREA_MEIA_LARG = 20.16 / L      # metade da largura da área, em fração da largura (0,296)


def _cel(bp: Tuple[float, float]) -> Celula:
    prof, zr = bp
    return (0 if prof < 0.37 else 1 if prof < 0.66 else 2, 0 if zr < 0.335 else 1 if zr < 0.665 else 2)


def _na_area(bp: Tuple[float, float]) -> bool:
    return bp[0] >= AREA_PROF and abs(bp[1] - 0.5) <= AREA_MEIA_LARG


def _dist_ang(bp: Tuple[float, float]) -> Tuple[float, float]:
    """Distância ao centro do gol (m) e o ângulo que a boca do gol (7,32 m) faz visto dali (rad)."""
    dx = max(0.3, (1.0 - bp[0]) * C)
    dz = (bp[1] - 0.5) * L
    ang = math.atan2(7.32 * dx, dx * dx + dz * dz - 3.66 * 3.66)
    if ang < 0:
        ang += math.pi
    return math.hypot(dx, dz), ang


def xg_geo(bp: Tuple[float, float], cabeca: bool = False) -> float:
    """xG só pelo lugar (o modelo público de distância + ângulo): marca do pênalti ~0,14, meia-lua ~0,05, 25 m ~0,02,
    área pequena ~0,33. A cabeça vale ~60% do pé (StatsBomb: cabeçada na área ~0,10)."""
    d, a = _dist_ang(bp)
    xg = 1.0 / (1.0 + math.exp(-(-1.5 + 1.34 * a - 0.11 * d)))
    return min(0.38, xg * 0.6) if cabeca else xg


def _faixa_prof(t: int) -> Tuple[float, float]:
    return {0: (0.04, 0.365), 1: (0.375, 0.655), 2: (0.665, 0.965)}[t]


def _faixa_z(c: int) -> Tuple[float, float]:
    return {0: (0.03, 0.33), 1: (0.34, 0.66), 2: (0.67, 0.97)}[c]


def _ponto_em(rng: random.Random, cel: Celula, de: Tuple[float, float], avanco: Tuple[float, float], abre: float = 0.12) -> Tuple[float, float]:
    """Um ponto dentro da célula `cel`, perto de `de`: anda `avanco` (fração do campo) pra frente e abre até `abre`
    pro lado (o passe tem tamanho de passe: 8–20 m, não o centro de uma célula de 35 m)."""
    (p0, p1), (z0, z1) = _faixa_prof(cel[0]), _faixa_z(cel[1])
    prof = de[0] + avanco[0] + rng.random() * (avanco[1] - avanco[0])
    prof = max(p0, min(p1, prof))
    if not (z0 <= de[1] <= z1):
        zr = z0 + 0.15 * (z1 - z0) + rng.random() * 0.7 * (z1 - z0)
    else:
        zr = de[1] + (rng.random() - 0.5) * 2 * abre
    zr = max(z0, min(z1, zr))
    return (round(prof, 4), round(zr, 4))


def _quem_fica(a: Dict[str, Any]) -> Optional[str]:
    """Quem fica com a bola depois da ação (a ponte do campo passa por ele)."""
    if a["t"] in ("passe", "lancamento", "cruzamento", "escanteio"):
        return a["para"]["id"] if a["ok"] and a["para"] else None
    if a["t"] in ("conducao", "drible"):
        return a["de"]["id"] if a["ok"] else (a["para"]["id"] if a["para"] else None)
    if a["t"] == "desarme":
        return a["de"]["id"]
    return None


def _em_metros(acs: List[Dict[str, Any]], geo: "_Lado", rng_c: random.Random) -> List[Dict[str, Any]]:
    """Pontos de uma lista avulsa de ações (sem posse encadeada)."""
    pontos: Dict[int, Tuple[float, float]] = {}
    _pontuar(acs, geo, rng_c, None, pontos)
    return _saida(acs, pontos)


class _Lado:
    def __init__(self, lado: str):
        self.casa = lado == "home"

    def ponto(self, prof: float, z_rel: float) -> Tuple[float, float]:
        x = prof * C if self.casa else (1 - prof) * C
        z = z_rel * L if self.casa else (1 - z_rel) * L
        return round(max(0.5, min(C - 0.5, x)), 1), round(max(0.5, min(L - 0.5, z)), 1)

    def relativo(self, x: float, z: float) -> Tuple[float, float]:
        """O inverso de `ponto`: metros → (profundidade, z relativo) no referencial deste time."""
        return (x / C, z / L) if self.casa else (1 - x / C, 1 - z / L)


def simular(input_data: Dict[str, Any]) -> Dict[str, Any]:
    """O plano. Com `prova_de_causa` num replan de comando/decisão, também a PROVA:
    as próximas 10 posses com e sem a causa, com os mesmos dados (prova_de_causa.py).
    Etapa 8: `nivel: "instantanea"` = o mesmo motor sem cadeia e sem prova, devolvendo só o que a rodada guarda
    (niveis.enxuto). O placar é o da completa na mesma semente."""
    if input_data.get("nivel") == "instantanea":
        return enxuto(_simular({**input_data, "sem_cadeia": True, "prova_de_causa": None}))
    plano = _simular(input_data)
    causa = input_data.get("prova_de_causa")
    if isinstance(causa, dict) and plano.get("mode") == "from_minute" and not input_data.get("sem_cadeia"):
        pedido_sem = sem_a_causa(input_data, causa)
        if pedido_sem is not None:
            sem = _simular({**pedido_sem, "prova_de_causa": None})
            casa_ids = [p.get("id") for p in (input_data.get("home_team") or {}).get("lineup", []) if isinstance(p, dict)]
            plano["prova"] = comparar(plano, sem, int(plano["start_minute"]), causa, [i for i in casa_ids if isinstance(i, str)])
    return plano


_ACAO_DO_ESTILO = {
    "defend": ("fecha o time", "shuts up shop"), "counter": ("joga no contra-ataque", "sits back to counter"),
    "possession": ("pede a bola no pé", "asks to keep the ball"), "press": ("manda pressionar", "orders the press"),
    "attack": ("manda o time pro ataque", "sends the team forward"),
}
_ACAO_DO_GRITO = {"incentivar": ("incentiva o time", "fires the team up"), "cobrar": ("cobra o time", "demands more"),
                  "acalmar": ("pede calma", "calls for calm")}
_SITUACAO = {"ganhando": ("ganhando", "winning"), "empatando": ("empatando", "level"), "perdendo": ("perdendo", "losing"),
             "qualquer": ("como sempre", "as always")}


def _evento_do_plano_salvo(minute: int, regra: Dict[str, Any], dele: int, outro: int) -> Dict[str, Any]:
    """A narração do plano salvo disparando (o adversário ausente "comandando" pelo que fez de verdade)."""
    from plano_salvo import situacao
    i = 1 if idioma.en() else 0
    acoes = [a[i] for a in (_ACAO_DO_ESTILO.get(regra.get("estilo", "")), _ACAO_DO_GRITO.get(regra.get("grito", ""))) if a]
    sit = _SITUACAO[situacao(dele, outro)][i]
    texto = (f"Plano salvo do técnico deles ({sit}): {' e '.join(acoes)}." if i == 0
             else f"Their manager's saved plan ({sit}): {' and '.join(acoes)}.")
    return {"minute": minute, "kind": "narrative", "actor_side": "away", "xg": 0, "weight_tier": "minor", "zone": "mid",
            "text": texto, "plano_salvo": {k: regra[k] for k in ("depois", "quando", "estilo", "grito") if k in regra}}


def _evento_do_tecnico(minute: int, c: Dict[str, Any], dele: int, outro: int) -> Dict[str, Any]:
    """A narração do técnico deles mexendo no time (Etapa 7 — tecnico.py)."""
    from plano_salvo import situacao
    i = 1 if idioma.en() else 0
    acao = (_ACAO_DO_ESTILO.get(c.get("estilo", "")) or _ACAO_DO_GRITO.get(c["tipo"]) or ("mexe no time", "makes a change"))[i]
    sit = _SITUACAO[situacao(dele, outro)][i]
    texto = f"O técnico deles ({sit}) {acao}." if i == 0 else f"Their manager ({sit}) {acao}."
    leu = {"possession": ("a sua posse", "your possession"), "attack": ("o seu ataque", "your attack"), "defend": ("a sua retranca", "your low block")}.get(c.get("aprendeu", ""))
    if leu:
        texto = f"O técnico deles leu {leu[0]} e {acao}." if i == 0 else f"Their manager read {leu[1]} and {acao}."
    return {"minute": minute, "kind": "narrative", "actor_side": "away", "xg": 0, "weight_tier": "minor", "zone": "mid",
            "text": texto, "tecnico": {k: c[k] for k in ("tipo", "estilo", "postura", "aprendeu") if k in c}}


def tecnico_ligado(input_data: Dict[str, Any]) -> bool:
    """Etapa 7: o técnico do adversário (tecnico.py) é o padrão; `tecnico_fora: false` ou OLEFOOT_TECNICO=0 desliga."""
    if input_data.get("tecnico_fora") is False:
        return False
    return os.environ.get("OLEFOOT_TECNICO", "1") != "0"


def skills_ligadas(input_data: Dict[str, Any]) -> bool:
    """Etapa 7: a skill no duelo (skills.py) é o padrão; `skills_no_duelo: false` ou OLEFOOT_SKILLS=0 desliga."""
    if input_data.get("skills_no_duelo") is False:
        return False
    return os.environ.get("OLEFOOT_SKILLS", "1") != "0"


def psicologia_ligada(input_data: Dict[str, Any]) -> bool:
    """Etapa 7: a cabeça do jogador (psicologia.py) é o padrão; `psicologia: false` ou OLEFOOT_PSICOLOGIA=0 desliga."""
    if input_data.get("psicologia") is False:
        return False
    return os.environ.get("OLEFOOT_PSICOLOGIA", "1") != "0"


def construcao_ligada() -> bool:
    """Estudo da cronologia · C1 (15/12): a construção sobe por linhas — quem acabou de passar não recebe de volta (sem
    pingue-pongue zag↔zag) e o zagueiro com a bola no terço de trás procura mais a frente. OLEFOOT_CONSTRUCAO=0 = antes."""
    return os.environ.get("OLEFOOT_CONSTRUCAO", "1") != "0"


def posicao_ligada(input_data: Dict[str, Any]) -> bool:
    """Etapa 7: cobrar o fora de posição (posicao.py) é o padrão; `fora_de_posicao: false` ou OLEFOOT_POSICAO=0 desliga
    (ele continua no lugar da escalação, só não rende menos)."""
    if input_data.get("fora_de_posicao") is False:
        return False
    return os.environ.get("OLEFOOT_POSICAO", "1") != "0"


def _simular(input_data: Dict[str, Any]) -> Dict[str, Any]:
    # Importa aqui pra não criar ciclo (match_simulator despacha pra cá).
    from match_simulator import event_text, fadiga_ate_o_replan, normalize_banco, normalize_lineup, read_dna, dz, team_strength

    idioma.definir(input_data.get("lang"))
    started = time.time()
    seed = str(input_data.get("seed", "default"))
    mode = input_data.get("mode", "full")
    if mode not in ("full", "second_half", "from_minute"):
        mode = "full"
    decisions = input_data.get("decisions") or []
    comandos = limpar_comandos(input_data.get("comandos")) if mode != "full" else []
    try:
        from_minute = max(2, min(90, int(input_data.get("from_minute", 2))))
    except (TypeError, ValueError):
        from_minute = 2
    sem_cadeia = bool(input_data.get("sem_cadeia"))
    minuto_inteiro = minuto_inteiro_ligado(input_data)
    # A calibração da partida: com o minuto inteiro, a recalibrada (Etapa 3.3); desligada, o CAL de sempre (o MESMO objeto).
    CAL = _cal_da_partida(minuto_inteiro)
    _duelo = _duelo_com(CAL)  # noqa: F811 — o duelo lê a mesma calibração
    # Fase 4 — LENDA COMO AGENTE: id → contagem das escolhas do atleta (decisivo.py).
    agentes = input_data.get("agentes") if isinstance(input_data.get("agentes"), dict) else None
    # CRIAR PARTIDA (14/12): duelo entre dois managers — quem ataca decide (decisivo.py), os dois escolhem batedor.
    pvp = input_data.get("pvp") is True
    # Fase 4 — o adversário AUSENTE joga pelo plano salvo (plano_salvo.py): regras por situação.
    plano_fora = PlanoDoAusente(limpar_plano(input_data.get("plano_fora")))
    # Etapa 7 — sem plano salvo, o adversário tem um TÉCNICO que lê o placar (tecnico.py: postura contínua, histerese).
    tecnico_fora = Tecnico(from_minute if mode == "from_minute" else 46 if mode == "second_half" else 0) if not plano_fora.regras and tecnico_ligado(input_data) else None
    psico = psicologia_ligada(input_data)
    # F7 inovar 4 (10/12): o técnico deles lê o hábito do manager (tecnico.habito).
    aprende = input_data.get("aprende") is not False and os.environ.get("OLEFOOT_APRENDE", "1") != "0"
    # F7 inovar 3 (10/12): a personalidade (o líder e o esquentado — psicologia.py §5) só com a psicologia ligada.
    perso = psico and psicologia.personalidade_ligada(input_data)
    sofreu_em: Dict[str, Optional[int]] = {"home": None, "away": None}
    skills_da_partida = Skills(f"{seed}|{mode}|{from_minute if mode == 'from_minute' else 0}") if skills_ligadas(input_data) else None
    comandos_fora = lambda: plano_fora.comandos if plano_fora.regras else (tecnico_fora.comandos if tecnico_fora else [])  # noqa: E731

    home_team = input_data.get("home_team", {})
    away_team = input_data.get("away_team", {})
    home_lineup = normalize_lineup(home_team)
    away_lineup = normalize_lineup(away_team)
    home_banco = normalize_banco(home_team)
    lineups = {"home": home_lineup, "away": away_lineup}
    classes = input_data.get("classes") if isinstance(input_data.get("classes"), dict) else {}
    cobra_posicao = posicao_ligada(input_data)
    CONSTRUCAO = construcao_ligada()
    EPIC = epic_layer.ligada(input_data)  # OLEFOOT-EPIC-LAYER (16/12): a biblioteca de jogadas (epic_layer.py)
    ep_cal = epic_layer.CAL_EPIC
    # OLEFOOT-EPIC-LAYER · INTELIGÊNCIA (16/12): as 9 fases (inteligencia.py) — quais estão ligadas, a memória da partida
    # e o resumo que a régua lê (estudo_inteligencia.py). O sorteio é próprio (`seed|intel|…`): não gasta o do motor.
    IF = inteligencia.fases(input_data)
    ic = inteligencia.CAL_INT
    memoria = inteligencia.Memoria()
    intel = inteligencia.novo_resumo()
    for p in home_lineup + away_lineup + home_banco:
        c = classes.get(p["id"])
        p["classe"] = c if c in CLASSES_CONHECIDAS else None
        if cobra_posicao:
            posicao.aplicar(p)
    home_base = int(home_team.get("strength", 70))
    away_base = int(away_team.get("strength", 70))
    is_derby = bool(input_data.get("is_derby", False))
    derby_mult = 1.12 if is_derby else 1.0

    home_matrix = compute_matchup_matrix(home_lineup, away_lineup)
    away_matrix = compute_matchup_matrix(away_lineup, home_lineup)
    matrices = {"home": home_matrix, "away": away_matrix}
    home_mult, away_mult, away_global, home_global, away_suppress = build_decision_modifiers(decisions)
    home_atk_edge = sum(home_matrix[ch]["edge"] for ch in ATTACK_CHANNELS) / len(ATTACK_CHANNELS)
    away_atk_edge = sum(away_matrix[ch]["edge"] for ch in ATTACK_CHANNELS) / len(ATTACK_CHANNELS)

    home_dna_base = read_dna(home_team)
    home_dna = home_dna_base
    away_dna = read_dna(away_team)
    dnas = {"home": home_dna, "away": away_dna}
    intensities = {"home": home_team.get("intensity", "balanced"), "away": away_team.get("intensity", "balanced")}

    # Mando de campo (§2.5): confiança, não multiplicador de xG.
    for p in home_lineup:
        p["confianca"] = min(99, p["confianca"] + CAL["mando_confianca"])

    # ── estado herdado (replan) ──────────────────────────────────────────────
    first_half = input_data.get("first_half") or {}
    if mode == "from_minute":
        first_half = input_data.get("estado") or first_half
    if mode in ("second_half", "from_minute"):
        start_minute = 46 if mode == "second_half" else from_minute
        home_score = int(first_half.get("home_score", 0))
        away_score = int(first_half.get("away_score", 0))
        momentum_home = max(5.0, min(95.0, float(first_half.get("momentum_end", 50.0))))
        cards = {"home": int(first_half.get("cards_home", 0)), "away": int(first_half.get("cards_away", 0))}
        sent_off = {"home": int(first_half.get("sent_off_home", 0)), "away": int(first_half.get("sent_off_away", 0))}
        beat_minutes = BEAT_MINUTES_SECOND_HALF if mode == "second_half" else [
            b for b in (BEAT_MINUTES_SECOND_HALF if from_minute >= 46 else BEAT_MINUTES_FULL) if b >= from_minute]
    else:
        start_minute = 1
        home_score = away_score = 0
        momentum_home = 50.0
        cards = {"home": 0, "away": 0}
        sent_off = {"home": 0, "away": 0}
        beat_minutes = BEAT_MINUTES_FULL

    def fatigue_rate(side: str) -> float:
        base = CAL["fad_base_min"] * FAT_IM.get(intensities[side], 1.0)
        return base * (1 + dz(dnas[side], "intensidade") * 0.5 + dz(dnas[side], "pressao") * 0.3)

    # Replan: o fôlego gasto desde o APITO (o reserva só desde que entrou) — o intervalo não zera.
    if mode in ("second_half", "from_minute"):
        taxa_media = 0.46  # por minuto, medido na bateria (base + ações)
        fadiga_ate_o_replan(home_lineup, taxa_media * FAT_IM.get(intensities["home"], 1.0), 1, start_minute)
        for p in away_lineup:
            p["fatigue"] = min(100, p["fatigue"] + taxa_media * FAT_IM.get(intensities["away"], 1.0) * (start_minute - 1))

    # Expulsos herdados de um replan não têm id: o time joga com um a menos pela força e pela ocupação (peso).
    fora: Dict[str, Set[str]] = {"home": set(), "away": set()}
    amarelos: Dict[str, int] = {}
    # Replan (Fase 3): quem foi expulso continua fora do mapa; quem tem amarelo, o 2º é vermelho.
    if mode in ("second_half", "from_minute"):
        ids_casa = {p["id"] for p in home_lineup}
        for pid in (first_half.get("expulsos") or [])[:22]:
            if isinstance(pid, str):
                fora["home" if pid in ids_casa else "away"].add(pid)
        for pid in (first_half.get("amarelados") or [])[:22]:
            if isinstance(pid, str):
                amarelos[pid] = 1

    events: List[Dict[str, Any]] = []
    lesao_no_plano = False
    momentum_curve: List[float] = []
    analyst_beats: List[Dict[str, Any]] = []
    fluxo: List[List[Any]] = []
    jogadas_brutas: List[Dict[str, Any]] = []
    folego: List[List[Any]] = []
    pressure = {"home": max(0.0, momentum_home - 50.0) * 1.1, "away": max(0.0, 50.0 - momentum_home) * 1.1}
    # (Etapa 7: no replan o choque continua — o estado traz o que sobrou dele, placar.ts `ContaDaPartida.choque`)
    try:
        momentum_shock = max(-40.0, min(40.0, float(first_half.get("choque", 0.0)))) if mode in ("second_half", "from_minute") else 0.0
    except (TypeError, ValueError):
        momentum_shock = 0.0
    id_stats = {s: {"recoveries": 0, "high_recoveries": 0, "shots": 0, "xg": 0.0, "fouls": 0, "chances_created": 0} for s in ("home", "away")}
    posses = {"home": 0, "away": 0, "acoes": 0, "passes_com_escolha": 0, "passes_no_espaco": 0}
    posse_s = {"home": 0.0, "away": 0.0}  # Etapa 3: segundos com a bola (a posse de verdade é tempo, não contagem)
    scorer_counts: Dict[str, Dict[str, Any]] = {}

    def strength_eff(side: str) -> float:
        base = home_base if side == "home" else away_base
        return team_strength(lineups[side], base) - SENT_OFF_STRENGTH_PENALTY * sent_off[side]

    diff = max(-1.0, min(1.0, (strength_eff("home") - strength_eff("away")) / 25.0))
    hot_home = max((p.get("finalizacao", 60) for p in home_lineup), default=60)
    hot_away = max((p.get("finalizacao", 60) for p in away_lineup), default=60)
    base_tilt = HOME_ADVANTAGE_TILT + diff * 9.0 + (home_atk_edge - away_atk_edge) * 22.0 + max(-3.0, min(3.0, (hot_home - hot_away) * 0.12))
    base_tilt += (float(home_team.get("form", 0)) - float(away_team.get("form", 0))) * 1.5
    base_tilt = max(-16.0, min(16.0, base_tilt))
    if start_minute >= 46:
        base_tilt *= 0.85

    def mentalidade(side: str) -> float:
        lu = lineups[side]
        return sum(p["mentalidade"] for p in lu) / max(1, len(lu))

    cache_ocupacao: Dict[Tuple[str, str, float], Dict[Celula, List[Tuple[Jogador, float]]]] = {}
    # A próxima posse: quem, onde, como começa.
    proximo: Dict[str, Any] = {"lado": "home" if diff >= 0 else "away", "cell": (1, 1), "tipo": "saida", "roubou": False, "origem": [], "vitima": None, "recuperador": None, "zr": None}

    # ── a posse ──────────────────────────────────────────────────────────────
    # ETAPA 3 (06/12) — o atraso que a bola parada do fim de um minuto empurra pro começo do seguinte (s de jogo).
    atraso = 0.0
    for minute in range(start_minute, 91):
        # O dado do minuto (`seed|minuto`) é o da 1ª posse e de tudo que é DO MINUTO (lesão, analista): as posses extras
        # têm dado próprio (`seed|minuto|k`), e por isso a 1ª posse e o minuto não mudam de sorteio se a 2ª mudar.
        rng_minuto = _rng(f"{seed}|{minute}")
        rng = rng_minuto
        ev_do_minuto = len(events)
        if comandos:
            home_dna = dna_no_minuto(home_dna_base, comandos, minute)
            dnas["home"] = home_dna
            aplicar_ordens(home_lineup, comandos, minute)
        if plano_fora.regras:
            for regra in plano_fora.no_minuto(minute, away_score, home_score):
                events.append(_evento_do_plano_salvo(minute, regra, away_score, home_score))
            if plano_fora.comandos:
                dnas["away"] = dna_no_minuto(away_dna, plano_fora.comandos, minute)
        elif tecnico_fora:
            diff_fora = max(-1.0, min(1.0, (strength_eff("away") - strength_eff("home")) / 25.0))
            for c in tecnico_fora.no_minuto(minute, away_score, home_score, diff_fora, (sent_off["away"], sent_off["home"]),
                                            comandos if aprende else None):
                if not c.get("ja_lido"):
                    events.append(_evento_do_tecnico(minute, c, away_score, home_score))
            if tecnico_fora.comandos:
                dnas["away"] = dna_no_minuto(away_dna, tecnico_fora.comandos, minute)
        # ETAPA 3 — O MINUTO COM TEMPO: o minuto tem 60 s de jogo. A posse gasta os segundos das ações; depois dela,
        # a bola parada (`BOLA_PARADA_S`). Sobrando ≥ `MIN_POSSE_S` no minuto, outra posse joga no MESMO minuto (até 3).
        # Desligada a chave: uma posse por minuto, o motor de antes byte a byte.
        relogio = min(atraso, 60.0 - MIN_POSSE_S) if minuto_inteiro else 0.0
        atraso = 0.0
        do_minuto: List[Dict[str, Any]] = []  # o que cada posse deixa pro que é do minuto (fôlego, fluxo, momento)
        for k_posse in range(MAX_POSSES_NO_MINUTO if minuto_inteiro else 1):
            if k_posse > 0:
                rng = _rng(f"{seed}|{minute}|{k_posse}")
            ev_da_posse = len(events)
            lado = proximo["lado"]
            outro = "away" if lado == "home" else "home"
            meu = lineups[lado]
            deles = lineups[outro]
            dna_a = dnas[lado]
            dna_d = dnas[outro]
            int_a = intensities[lado]
            int_d = intensities[outro]
            posses[lado] += 1
            casa = lado == "home"
            # 06/12 — o estilo e as ordens vigentes mexem na OCUPAÇÃO (ver comandos_ao_vivo.BLOCO_DO_ESTILO).
            estilo_de = {"home": estilo_no_minuto(comandos, minute) if comandos else None,
                         "away": estilo_no_minuto(comandos_fora(), minute) if comandos_fora() else None}
            ordens_casa = ordens_no_minuto(comandos, minute) if comandos else {}
            bloco_def = BLOCO_DO_ESTILO.get(estilo_de[outro] or "")

            # Ocupação da posse: ataque de quem tem a bola, defesa de quem não tem.
            ajuste_of = 0.12 * dz(dna_a, "vertical") + 0.08 * dz(dna_a, "pressao") - 0.10 * dz(dna_a, "solidez")
            ajuste_def = 0.15 * dz(dna_d, "pressao") - 0.15 * dz(dna_d, "solidez") + (0.05 if int_d == "offensive" else -0.05 if int_d == "defensive" else 0.0)
            # O fator do cansaço é DO MINUTO (Etapa 3): a 2ª e a 3ª posse jogam com o mesmo fator da 1ª.
            if k_posse == 0:
                for p in meu:
                    fator_do_minuto(p)
                for p in deles:
                    fator_do_minuto(p)
                # Etapa 7 — o nervosismo do começo, que passa (psicologia.py): tira uma fração da EXECUÇÃO (`_efetivo`).
                # E a moral do incentivo (o grito ativo do lado levanta a execução dele).
                if psico:
                    for s, grupo in ((lado, meu), (outro, deles)):
                        mo = psicologia.moral(comandos if s == "home" else comandos_fora(), minute)
                        for p in grupo:
                            p["_nv"] = (1.0 - psicologia.nervos(p, minute, is_derby) if minute <= 60 else 1.0) * mo
            of_est = _ocupacao_estatica(meu, "of", ajuste_of, cache_ocupacao, lado)
            def_est = _ocupacao_estatica(deles, "def", ajuste_def, cache_ocupacao, outro)
            exposicao = DEF_EXPOSURE.get(int_d, 1.0)
            fora_a, fora_d = fora[lado], fora[outro]
            # Por célula do ATACANTE: os defensores (já espelhados, com cansaço, cartão e exposição),
            # a pressão e a linha de passe — uma vez por minuto.
            of_tab: Dict[Celula, List[Tuple[Jogador, float]]] = {}
            def_atk: Dict[Celula, List[Tuple[Jogador, float]]] = {}
            pressao_cel: Dict[Celula, float] = {}
            linha_cel: Dict[Celula, float] = {}
            espaco_cel: Dict[Celula, float] = {}
            # FASE 3 — "marcar o 10": quem recebeu a ordem é o ocupante PRIORITÁRIO das células
            # onde o alvo joga (todo duelo do alvo passa a ser contra ele).
            marca: Dict[Celula, List[Jogador]] = {}
            marcados: Set[str] = set()
            if comandos and lado == "away":
                por_id_casa = {p["id"]: p for p in home_lineup if p["id"] not in fora["home"]}
                por_id_fora = {p["id"]: p for p in away_lineup if p["id"] not in fora["away"]}
                for jid, aid in marcacoes(comandos, minute).items():
                    marcador, alvo_m = por_id_casa.get(jid), por_id_fora.get(aid)
                    if not marcador or not alvo_m or marcador.get("role") == "gk":
                        continue
                    marcados.add(aid)
                    for cell_a, w_a in _espalhar(alvo_m, "of", round(ajuste_of, 2)):
                        if w_a >= 0.2:
                            marca.setdefault(cell_a, []).append(marcador)
            marcadores_set = {mk["id"] for lst in marca.values() for mk in lst}
            for t in range(3):
                for c in range(3):
                    cell = (t, c)
                    of_tab[cell] = [(p, w * p["_wf"]) for p, w in of_est[cell] if p["id"] not in fora_a]
                    ds = [(p, w * p["_wf"] * exposicao * (0.85 if amarelos.get(p["id"], 0) >= 1 else 1.0)) for p, w in def_est[_espelho(cell)] if p["id"] not in fora_d]
                    if ordens_casa:
                        if casa:
                            of_tab[cell] = [(p, w * OCUPA_DA_ORDEM_ATQ.get(ordens_casa.get(p["id"], ""), (1.0, 1.0, 1.0))[t]) for p, w in of_tab[cell]]
                        else:
                            ds = [(p, w * OCUPA_DA_ORDEM_DEF.get(ordens_casa.get(p["id"], ""), (1.0, 1.0, 1.0))[t]) for p, w in ds]
                    if bloco_def:
                        ds = [(p, w * bloco_def[t]) for p, w in ds]
                    # 08/12 — quem marca o 10 SAI DA ZONA dele: onde o alvo não está, ele vale menos (o custo da ordem)
                    if marcadores_set:
                        aqui = marca.get(cell, [])
                        ds = [(p, w * BG["marca_ausente"]) if (p["id"] in marcadores_set and p not in aqui) else (p, w) for p, w in ds]
                    for mk in marca.get(cell, []):
                        ds = [(p, w) for p, w in ds if p is not mk] + [(mk, BG["marca_peso"] * mk["_wf"] * exposicao)]
                    def_atk[cell] = ds
                    tot = 0.0
                    soma = 0.0
                    for p, w in ds:
                        tot += w
                        soma += w * (0.6 * p["marcacao"] + 0.4 * p["tatico"]) * p["_fx"]
                    pressao_cel[cell] = min(1.8, tot)
                    # ESPAÇO: quanto do peso na célula é NOSSO (superioridade numérica). A pressão satura em 1,8
                    # quase no campo todo; a razão ataque/defesa é que separa a faixa aberta da fechada.
                    nosso = sum(w for _, w in of_tab[cell])
                    espaco_cel[cell] = nosso / (nosso + tot) if (nosso + tot) > 0 else 0.5
                    linha_cel[cell] = (soma / tot + (6.0 if tot > 1.2 else 0.0)) if tot > 0 else 35.0

            def defensores_em(cell: Celula) -> List[Tuple[Jogador, float]]:
                return def_atk[cell]

            def pressao_em(cell: Celula) -> float:
                return pressao_cel[cell]

            def linha_de_passe(cell: Celula) -> float:
                return linha_cel[cell]

            def marcador_em(cell: Celula) -> Optional[Jogador]:
                return _pick(rng, def_atk[cell])

            def receptor_em(cell: Celula, excluir: str) -> Optional[Jogador]:
                # Marcado de perto, o colega procura menos (a linha de passe dele está fechada).
                # E quem se desmarca melhor (lê o jogo e tem perna pra sair do marcador) aparece mais pra bola.
                kr = CAL["espaco_receptor"]
                cands = [(p, w * (0.45 if p["id"] in marcados else 1.0)
                          * max(0.4, 1.0 + kr * ((0.6 * p["tatico"] + 0.4 * p["velocidade"]) * p["_fx"] - 60.0) / 100.0))
                         for p, w in of_tab[cell] if p["id"] != excluir]
                return _pick(rng, cands, 1.5)

            def espaco_em(cell: Celula) -> float:
                """0 = célula fechada pela marcação, 1 = só nossa (superioridade numérica na faixa)."""
                return espaco_cel[cell]

            def sobra(alvo: Celula, de_t: int) -> float:
                """Espaço da célula-alvo acima (+) ou abaixo (−) do normal daquele passe, em desvios (limitado a ±2,5)."""
                ref, dp = ESPACO_NORMAL.get((de_t, alvo[0] - de_t, 1 if alvo[1] == 1 else 0), (0.5, 0.04))
                return max(-2.5, min(2.5, (espaco_cel[alvo] - ref) / dp))

            def tem_quem_receba(cell: Celula, excluir: str) -> bool:
                return any(p["id"] != excluir for p, _ in of_tab[cell])

            def alvo_do_passe(de: Jogador, t: int, c: int) -> Celula:
                """Pra onde vai o passe: a mesma vontade de antes (frente, mais com DNA vertical; senão o lado),
                mas pesada pelo ESPAÇO de cada célula — e só entra célula com alguém pra receber."""
                pf = 0.55 + 0.3 * dz(dna_a, "vertical") if t < 2 else 0.0
                if CONSTRUCAO and t == 0 and de.get("role") in ("def", "gk"):
                    pf = min(0.9, pf + BG_CONSTRUCAO["frente_t0"])  # C1: de trás, a bola sobe (o lado fica pra quando a frente fecha)
                cands: List[Tuple[Celula, float]] = []
                if t < 2:
                    diag = [(t + 1, c2) for c2 in (c - 1, c + 1) if 0 <= c2 <= 2]
                    cands.append(((t + 1, c), pf * (1.0 - CAL["espaco_diagonal"])))
                    cands.extend((d, pf * CAL["espaco_diagonal"] / len(diag)) for d in diag)
                lados = [(t, c2) for c2 in (0, 1, 2) if c2 != c]
                cands.extend((l, (1.0 - pf) / len(lados)) for l in lados)
                visao = CAL["espaco_passe"] * (0.8 + 0.4 * _efetivo(de, "tatico") / 100.0)
                vivos = [(a, max(0.0, w) * math.exp(visao * sobra(a, t))) for a, w in cands if tem_quem_receba(a, de["id"])]
                r = rng.random() * sum(w for _, w in vivos)
                if not vivos:
                    return (t, c)
                escolhido = vivos[-1][0]
                acc = 0.0
                for a, w in vivos:
                    acc += w
                    if acc >= r:
                        escolhido = a
                        break
                if len(vivos) >= 2:
                    posses["passes_com_escolha"] += 1
                    if sobra(escolhido, t) >= max(sobra(a, t) for a, _ in vivos) - 1e-9:
                        posses["passes_no_espaco"] += 1
                return escolhido

            def goleiro(side: str) -> Optional[Jogador]:
                return next((p for p in lineups[side] if p.get("role") == "gk" and p["id"] not in fora[side]), None)

            gk_deles = goleiro(outro)
            gk_attr = _goleiro_attr(gk_deles)
            # (Etapa 7: o momento pós-gol entra no duelo como o mando — psicologia.bonus_do_choque, a favor da casa)
            mando_casa = CAL["mando_duelo"] * (BG_CONSTRUCAO["mando_k"] if CONSTRUCAO else 1.0) + (psicologia.bonus_do_choque(momentum_shock) if psico else 0.0)
            mando = mando_casa if casa else -mando_casa
            # Etapa 7 — a skill no duelo (skills.py): +3 a quem a tem, se dispara (dado próprio, não o do minuto).
            def sk(p: Optional[Jogador], tipo: str, terco: int) -> float:
                return skills_da_partida.bonus(p, tipo, minute, posses["acoes"], terco) if skills_da_partida else 0.0
            # Etapa 3.3 (só com a chave): o time mais forte segura a bola no toque de lado — pontos de duelo por ponto de
            # força de diferença. Sem isso a posse do melhor com 20+ de força ficava em 51% (bancada).
            circula_forca = CAL["forca_circula"] * (strength_eff(lado) - strength_eff(outro)) if CAL["forca_circula"] else 0.0

            # estado da posse
            proximo_antes = proximo  # (a posse como começou: o reinício `sobra` leva o tipo da segunda bola)
            cell: Celula = tuple(proximo["cell"])  # type: ignore[assignment]
            # B1 — onde a bola está (prof, zr no referencial de quem ataca). Sem lugar herdado, o centro da célula.
            bp: Tuple[float, float] = tuple(proximo.get("bp") or (PROF[cell[0]], ZREL[cell[1]]))  # type: ignore[assignment]
            cell = _cel(bp) if proximo.get("bp") and proximo.get("tipo") != "escanteio" else cell
            cell_inicio = cell
            acoes: List[Dict[str, Any]] = []
            cartoes_do_minuto: List[Dict[str, Any]] = []
            roubou = bool(proximo["roubou"])
            tipo_inicio = proximo["tipo"]
            livre = False
            passes = 0
            veio_de: Optional[str] = None  # quem deu o último toque de apoio
            apoios = 0  # toques de apoio nesta posse (teto: CAL["max_apoios"])
            gk_tocou = False  # o goleiro já entrou na construção desta posse (uma vez só: sem pingue-pongue com ele)
            trocas = 0  # toques de apoio seguidos (2 = a defesa mexeu: bônus no próximo duelo pra frente)
            segundos = 0.0
            fim: Optional[str] = None
            fim_info: Dict[str, Any] = {}
            terco_max = cell[0]

            def p_falta_de(marc: Optional[Jogador]) -> float:
                if marc is None:
                    return 0.0
                # DNA de quem defende (e o grito "cobrar", que baixa a disciplina): indisciplina derruba mais, pressão alta também.
                dna_mult = max(0.3, 1 - dz(dna_d, "disciplina") * 1.2 + dz(dna_d, "pressao") * 0.15)
                quente = psicologia.esquentado(marc, minute, sofreu_em[outro]) if perso else 1.0
                if est_jogo == "perdendo" and roubou and passo <= 3:
                    # Fase 3 — quem está ganhando no fim para o contra-ataque com falta (a falta tática)
                    quente *= ic["tatica_k"]
                return (CAL["falta_base"] + CAL["falta_fair"] * (100 - marc["fair_play"]) / 100.0) * dna_mult * derby_mult * BG["falta_k"] * quente * (ep_cal["falta_k"] if EPIC else 1.0) * (ic["falta_k"] if IF else 1.0)

            def cansa(p: Optional[Jogador], quanto: float) -> None:
                if p is not None:
                    p["fatigue"] = min(100.0, float(p.get("fatigue", 0.0)) + quanto)

            def registrar(t: str, de: Jogador, para: Optional[Jogador], onde: Celula, ok: bool = True, prof: Optional[float] = None, zr: Optional[float] = None, e: int = 0,
                          bp_: Optional[Tuple[float, float]] = None, c: Optional[str] = None, st: Optional[str] = None) -> None:
                a = {"t": t, "de": de, "para": para, "cell": onde, "ok": ok, "prof": prof, "zr": zr, "e": e}
                if st:  # LEGACY BETA · FASE 4 (09/12): o subtipo do passe, só pro campo desenhar (não sorteia nada)
                    a["st"] = st
                if bp_ is not None:  # B1: o ponto exato que o motor decidiu
                    a.update({"prof": bp_[0], "zr": bp_[1], "exato": True})
                if c:
                    a["c"] = c
                acoes.append(a)

            def brecha(alvo: Celula, de_t: int) -> int:
                """O espaço que o motor viu, pro campo desenhar: 1 = quem recebe está solto, −1 = marcado em cima."""
                sb = sobra(alvo, de_t)
                return 1 if sb >= 0.4 else (-1 if sb <= -0.4 else 0)

            # Portador inicial: quem roubou (a cadeia do contra-ataque começa no desarme
            # de verdade), o goleiro no tiro de meta, ou o ocupante da célula.
            portador: Optional[Jogador] = None
            # (Etapa 7: quem perdeu a bola que começa esta posse — se ela virar gol, a confiança dele cai)
            vitima_da_posse = proximo.get("vitima") if tipo_inicio == "roubada" else None
            if tipo_inicio == "roubada" and proximo.get("recuperador") and proximo.get("vitima"):
                rec, vit = proximo["recuperador"], proximo["vitima"]
                if rec["id"] not in fora[lado] and vit["id"] not in fora[outro] and rec.get("role") != "gk":
                    registrar("desarme", rec, vit, cell, bp_=bp, c=proximo.get("como") or "desarme")
                    portador = rec
            segue = proximo.get("com") if tipo_inicio in ("normal", "sobra") else None
            if portador is None and segue is not None and segue["id"] not in fora[lado]:
                portador = segue
            if portador is None:
                portador = _pick(rng, of_tab[cell], 1.5) or _pick(rng, [(p, 1.0) for p in meu if p["id"] not in fora[lado] and p.get("role") != "gk"]) or meu[0]
            if tipo_inicio == "tiro_meta":
                gk_meu = goleiro(lado)
                if gk_meu:
                    portador = gk_meu

            urg = 0.0
            if minute >= 65:
                gd = (home_score - away_score) if casa else (away_score - home_score)
                if gd < 0:
                    urg = 0.35 * ((minute - 65) / 25.0) * min(2, -gd) * (1 + (mentalidade(lado) - 60) / 160.0)
                elif gd > 0:
                    urg = -0.18 * ((minute - 65) / 25.0)
                urg *= CAL["urg_escala"]  # Etapa 3: a urgência vale por POSSE — com 2–3 por minuto ela empatava jogo demais

            # INTELIGÊNCIA (inteligencia.py): o dado próprio da posse, o estado da partida pra quem ataca (fase 3)
            rng_i = _rng(f"{seed}|intel|{minute}|{k_posse}") if IF else None
            gd_lado = (home_score - away_score) if casa else (away_score - home_score)
            est_real = inteligencia.estado(gd_lado, minute)
            est_jogo = est_real if 3 in IF else "jogo"
            if IF and est_real != "jogo":
                intel["posses_" + est_real] = intel.get("posses_" + est_real, 0) + 1
            corr: List[Dict[str, Any]] = []  # fase 4: as corridas sem bola desta posse
            corr_ids: Dict[str, str] = {}
            gk_vazio = [False]  # fase 5: o goleiro foi driblado (o próximo chute é com o gol quase vazio)
            racha = 0  # fase 6: viradas da bola contra o bloco baixo nesta posse
            exposto = 8 in IF and bool(proximo.get("exposto"))  # fase 8: roubou contra a defesa que estava lá na frente
            if exposto:
                intel["contras_expostos"] += 1

            def corrida_de(p: Optional[Jogador]) -> str:
                return corr_ids.get(p["id"], "") if p is not None else ""

            corr_armadas = [False]

            def armar_corridas(c_: int) -> None:
                """Fase 4 — a posse chegou no terço final (ou vai pra área na bola parada): quem corre sem a bola, e pra quê."""
                if 4 not in IF or corr_armadas[0]:
                    return
                corr_armadas[0] = True
                vivos = [p for p in meu if p["id"] not in fora[lado] and p.get("role") != "gk"]
                corr.extend(inteligencia.corridas(rng_i, vivos, portador, c_, epic_layer.lateral_do_lado(of_tab, c_, portador["id"]) if c_ != 1 else None))
                for x in corr:
                    corr_ids[x["p"]["id"]] = x["t"]
                intel["corridas"] += len(corr)

            def simulacao(quem: Jogador) -> None:
                """Fase 7 — caiu na área depois de perder o drible: pede pênalti; o árbitro manda seguir ou dá amarelo por simulação."""
                intel["pedidos_penalti"] += 1
                acoes[-1]["c"] = "pede_penalti"
                if rng_i.random() >= ic["simula_amarelo"]:
                    return
                intel["simulacoes"] += 1
                intel["amarelos_simulacao"] += 1
                acoes[-1]["c"] = "simulacao"
                segundo = amarelos.get(quem["id"], 0) >= 1
                amarelos[quem["id"]] = amarelos.get(quem["id"], 0) + 1
                cards[lado] += 1
                for k in (["yellow"] if not segundo else ["yellow", "red"]):
                    kind = f"{k}_{lado}"
                    tier_s = classify_event_weight(kind, minute, home_score, away_score, 0.0)
                    cartoes_do_minuto.append({
                        "minute": minute, "kind": kind, "actor_id": quem["id"], "actor_name": quem["name"], "actor_side": lado,
                        "xg": 0, "weight_tier": tier_s, "zone": "att",
                        "text": event_text(kind, quem["name"], "att", minute, 0, tier_s), "simulacao": True,
                    })
                if segundo:
                    fora[lado].add(quem["id"])
                    sent_off[lado] += 1

            def mem_duelo(atk: Optional[Jogador], dfn: Optional[Jogador]) -> Tuple[float, float]:
                """Fase 2 — o que o duelo lembra: quem já ganhou entra confiante; perdeu demais, a defesa dobra (o volante
                cobre); o marcador amarelado chega mais leve."""
                if 2 not in IF or dfn is None:
                    return 0.0, 0.0
                d_m = memoria.dobra(outro, atk, dfn, minute)
                if amarelos.get(dfn["id"], 0) >= 1:
                    d_m -= ic["amarelo_alivia"]
                return memoria.bonus_atk(atk, dfn), d_m

            def memo(atk: Optional[Jogador], dfn: Optional[Jogador], c_: int, ok: bool) -> None:
                if 2 in IF:
                    memoria.registrar(lado, atk, dfn, c_, ok, minute)

            def disputa_sobra(onde_bp: Tuple[float, float], tipo: str, saida: str) -> Optional[Jogador]:
                """Fase 1 — a bola espirrou em `onde_bp`: quem chega primeiro (leitura + perna, e quem já vinha correndo).
                Ganhou o ataque: a posse segue dali (`fim = "sobra"`, reinício `sobra`). Ganhou a defesa: devolve quem afastou."""
                nonlocal fim
                cel_s = _cel(onde_bp)
                ataque = [(p, w * (0.5 + (0.5 * _efetivo(p, "tatico") + 0.5 * _efetivo(p, "velocidade")) / 100.0) * (1.6 if corrida_de(p) else 1.0))
                          for p, w in of_tab[cel_s] + of_tab[(2, 1)] if p.get("role") != "gk"]
                quem = _pick(rng_i, ataque, 1.2)
                marc = _pick(rng_i, def_atk[cel_s] + def_atk[(2, 1)], 1.2)
                intel["sobras"] += 1
                if quem is None:
                    return marc
                a_s = 0.5 * _efetivo(quem, "tatico") + 0.5 * _efetivo(quem, "velocidade") + (3.0 if corrida_de(quem) else 0.0)
                d_s = (0.5 * _efetivo(marc, "tatico") + 0.5 * _efetivo(marc, "velocidade")) if marc else 45.0
                if _duelo(rng_i, ic["sobra_base"] + (0.04 if est_jogo == "perdendo" else 0.0), a_s, d_s, mando):
                    intel["sobras_ataque"] += 1
                    fim = "sobra"
                    fim_info.clear()
                    fim_info.update({"sobra_com": quem, "bp": onde_bp, "sobra_tipo": tipo, "fim_saida": saida})
                    return None
                return marc

            # ── bola parada herdada: escanteio / falta perto da área ────────────
            def cabecear(cobrador: Jogador, origem_t: str, de_onde: Celula, canal: Optional[str], st_: Optional[str] = None) -> None:
                """Cruzamento/escanteio/falta alçada: a bola no ar, o melhor cabeceador × o zagueiro."""
                nonlocal fim, livre, bp
                area = (2, 1)
                cands = [(p, w * (0.5 + _efetivo(p, "cabeceio", 55) / 100.0)) for p, w in of_tab[area] if p["id"] != cobrador["id"]]
                if est_jogo == "perdendo" and canal == "bola_parada":
                    # Fase 3 — perdendo no fim, o zagueiro sobe pra bola parada
                    cands += [(p, ic["zag_sobe"] * 0.5 * (0.5 + _efetivo(p, "cabeceio", 55) / 100.0)) for p in meu
                              if p.get("role") == "def" and p["id"] not in fora[lado] and p["id"] != cobrador["id"] and all(p is not q for q, _ in cands)]
                armar_corridas(de_onde[1])
                if corr:
                    # Fase 4 — quem atacou o 1º ou o 2º pau chega na bola (o Klose no 1º pau, o Lautaro no 2º)
                    pau = [x["p"] for x in corr if x["t"] in ("1o_pau", "2o_pau") and x["p"]["id"] != cobrador["id"]]
                    cands = [(p, w * (2.5 if p in pau else 1.0)) for p, w in cands] + [(p, 0.8) for p in pau if all(p is not q for q, _ in cands)]
                cabeca = _pick(rng, cands) or receptor_em(area, cobrador["id"]) or portador
                if est_jogo == "perdendo" and canal == "bola_parada" and cabeca.get("role") == "def":
                    intel["zagueiro_na_area"] += 1
                zag = marcador_em(area)
                d_fis = _efetivo(zag, "fisico") if zag else 40.0
                d_mar = _efetivo(zag, "marcacao") if zag else 40.0
                pe = cobrador.get("pe")
                pe_bom = 4 if (pe == "left" and de_onde[1] == 0) or (pe == "right" and de_onde[1] == 2) else 0
                # O cruzamento/escanteio termina na área (onde a bola cai), vindo do corredor.
                zr_corredor = ZREL[de_onde[1]] if de_onde[1] != 1 else (0.17 if rng.random() < 0.5 else 0.83)
                if origem_t == "escanteio" and acoes and acoes[-1]["t"] == "desvio" and acoes[-1]["zr"] is not None:
                    zr_corredor = 0.17 if acoes[-1]["zr"] < 0.5 else 0.83
                # B1: onde a bola cai (a cabeça é ali) — entre a marca do pênalti e a pequena área
                cai = ((0.88 + rng.random() * 0.06) if origem_t == "cruzamento" else 0.90 + rng.random() * 0.04,
                       (0.5 + (zr_corredor - 0.5) * (0.15 + rng.random() * 0.35)) if origem_t == "cruzamento" else 0.42 + rng.random() * 0.16)
                linha_de_fundo = 3 if origem_t == "cruzamento" and bp[0] >= 0.88 else 0  # B4: cruzar da linha de fundo é melhor
                registrar(origem_t, cobrador, cabeca, (2, de_onde[1]) if origem_t == "cruzamento" else area, True, bp_=cai, st=st_)
                fim_info["zr_canto"] = 0.0 if zr_corredor < 0.5 else 1.0
                if 5 in IF and gk_deles is not None and rng_i.random() < ic["gk_cruz"] * (gk_attr / 70.0) * (1.4 if origem_t == "escanteio" else 1.0):
                    # Fase 5 — o goleiro sai no cruzamento: encaixa (acabou) ou soca (a bola volta pra meia-lua: segunda bola)
                    bp = cai
                    cruz_g = acoes[-1]
                    cruz_g["ar"], cruz_g["r"] = "z", gk_deles
                    if rng_i.random() < ic["gk_soca"]:
                        cruz_g["c"] = "soca"
                        intel["gk_soca"] += 1
                        if 1 in IF:
                            cai2 = (0.72 + rng_i.random() * 0.08, 0.5 + (rng_i.random() - 0.5) * 0.4)
                            quem_af = disputa_sobra(cai2, "soco", "continua")
                            if fim == "sobra":
                                return
                            fim = "perda"
                            fim_info.update({"recuperador": quem_af or zag, "cell": _cel(cai2), "bp": cai2, "como": "recupera"})
                            return
                        fim = "perda"
                        fim_info.update({"recuperador": zag, "cell": area, "bp": cai, "como": "recupera"})
                        return
                    cruz_g["c"] = "encaixa"
                    intel["gk_encaixa"] += 1
                    fim = "defesa"
                    return
                sobrepos = 4 in IF and corrida_de(cobrador) == "sobrepor"
                chegou = _duelo(rng, CAL["base_cruzamento"], _efetivo(cobrador, "passe") + sk(cobrador, "cruzamento", 2) + pe_bom + linha_de_fundo + (4 if origem_t == "escanteio" else 0)
                                + (ic["sobrepor_cruz"] if sobrepos else 0.0), d_fis, mando)
                bp = cai
                # LEGACY BETA · FASE 3 (09/12): o RESULTADO no ar, só pro campo desenhar (`ar` na saída) — antes o cruzamento
                # saía "certo" e, quando a zaga ganhava, a bola sumia. Nada aqui sorteia nem muda a lista de ações: o motor lê
                # `len(acoes)`/`para` adiante (construção, autor do lance) e o placar tem de ficar idêntico (test:uma-verdade).
                cruz = acoes[-1]
                if not chegou:
                    cruz["ar"] = "z"  # a zaga cortou pelo alto antes de chegar
                    if zag is not None:
                        cruz["r"] = zag
                    # A zaga afasta: pra fora (escanteio, o desvio entra na próxima posse) ou alívio.
                    if rng.random() < 0.30:
                        fim = "escanteio"
                    else:
                        fim = "perda"
                        # (fase 1: o alívio que não vai longe — a bola cortada cai na meia-lua e os dois times disputam a sobra)
                        if 1 in IF and rng_i.random() < ic["sobra_corte"]:
                            cai2 = (0.70 + rng_i.random() * 0.08, 0.5 + (rng_i.random() - 0.5) * 0.4)
                            if disputa_sobra(cai2, "corte", "continua") is None and fim == "sobra":
                                return
                    fim_info.update({"recuperador": zag, "cell": area, "bp": cai, "como": "recupera"})
                    return
                if _duelo(rng, CAL["base_cabeceio"], _efetivo(cabeca, "cabeceio", 55) + sk(cabeca, "cabeceio", 2) + (ic["pau_bonus"] if corrida_de(cabeca) in ("1o_pau", "2o_pau") else 0.0), d_mar, mando):
                    chutar(cabeca, "cabeceio", canal)
                else:
                    cruz["ar"] = "d"  # chegou, o atacante subiu e perdeu a disputa aérea
                    if zag is not None:
                        cruz["r"] = zag
                    fim = "escanteio" if rng.random() < 0.35 else "perda"
                    if fim == "perda" and 1 in IF and rng_i.random() < ic["sobra_corte"]:
                        cai2 = (0.70 + rng_i.random() * 0.08, 0.5 + (rng_i.random() - 0.5) * 0.4)
                        if disputa_sobra(cai2, "corte", "continua") is None and fim == "sobra":
                            return
                    fim_info.update({"recuperador": zag, "cell": area, "bp": cai, "como": "recupera"})

            def chutar(quem: Jogador, como: str, canal_forcado: Optional[str] = None) -> None:
                """Chute × goleiro: xG, desfecho e o evento."""
                nonlocal fim, home_score, away_score, momentum_home, momentum_shock
                onde = cell if como != "cabeceio" else (2, 1)
                # B2 (08/12): o xG é do LUGAR do chute (distância + ângulo), não mais da célula de 35 m
                if como == "cabeceio":
                    xg = xg_geo(bp, cabeca=True) * BG["xg_cabeca_k"]
                elif como == "cobranca_falta":
                    xg = BG["xg_falta_k"] * xg_geo(bp) + max(0.0, _efetivo(quem, "bola_parada", 55) - 60) / 400.0
                else:
                    xg = xg_geo(bp) * BG["xg_k"]
                xg *= 0.55 + 0.9 * _efetivo(quem, "finalizacao") / 100.0 + 0.2 * _efetivo(quem, "confianca") / 100.0
                xg *= 1.0 - CAL["xg_pressao"] * (pressao_em(onde) / 1.8) * (0.4 if como in ("cabeceio", "cobranca_falta") else 1.0)
                xg *= 1.0 - CAL["xg_goleiro"] * (gk_attr - 60.0) / 40.0
                xg *= 1.0 + 0.30 * dz(dna_a, "criatividade") + 0.15 * dz(dna_a, "posse") - 0.10 * dz(dna_a, "vertical")
                # 26/11 — o comando interfere: time SÓLIDO (fechar, contra-ataque) concede chance pior; time que
                # pressiona alto finaliza um pouco melhor (rouba perto do gol). Sem DNA, dz = 0: nada muda.
                xg *= 1.0 - 0.45 * dz(dna_d, "solidez") + 0.20 * dz(dna_a, "pressao")
                if estilo_de[outro] in ("defend", "counter") and onde[0] == 2:
                    # 08/12 — o contra-ataque fecha a área menos que o "fechar" (contra_bloco < 1 = metade do caminho)
                    xg *= CAL["bloco_baixo_xg"] if estilo_de[outro] == "defend" else 1.0 - (1.0 - CAL["bloco_baixo_xg"]) * BG["contra_bloco"]  # 06/12: área cheia — o chute sai travado
                # 08/12 — cada estilo paga: quem ATACA deixa as costas (o rival acha a chance mais limpa); quem tem a
                # POSSE perde a bola já organizado (a chance do rival sai pior)
                if estilo_de[outro] == "attack":
                    xg *= 1.0 + BG["atk_exposto"]
                elif estilo_de[outro] == "press":
                    xg *= 1.0 + BG["press_exposto"]  # a linha alta deixa espaço nas costas
                elif estilo_de[outro] == "possession":
                    xg *= 1.0 - BG["posse_protege"]
                if livre:
                    xg *= CAL["xg_livre"]
                if como == "chute":
                    xg *= 1.0 + CAL["espaco_xg"] * sobra(onde, onde[0])
                    if any(x["t"] == "isca" and x["p"] is not quem for x in corr):
                        xg *= 1.0 + ic["isca_xg"]  # Fase 4 — o pivô arrastou o zagueiro: quem chega de trás bate com espaço
                if gk_vazio[0]:
                    xg = max(xg, ic["gk_vazio_xg"])
                primeira = 9 in IF and tipo_inicio == "sobra" and len(acoes) == herdadas and como == "chute"
                if primeira:
                    xg *= ic["primeira_xg"]
                    intel["primeira"] += 1  # Fase 5 — driblou o goleiro: o gol está quase vazio
                xg *= 1.0 + max(0.0, urg) * 0.5
                xg *= 1.0 + (derby_mult - 1.0) * 0.5
                if casa:
                    xg *= 1.0 + CAL["mando_xg"] + BG["mando_xg"]
                # canal e leitura do analista (pesos por canal + fôlego global)
                if canal_forcado:
                    canal = canal_forcado
                elif acoes and acoes[-1]["t"] in ("cruzamento",):
                    canal = "corredor_esquerdo" if acoes[-1]["cell"][1] == 0 else "corredor_direito"
                elif onde[1] != 1:
                    canal = "corredor_esquerdo" if onde[1] == 0 else "corredor_direito"
                elif passes >= 3:
                    canal = "criacao"
                else:
                    canal = "ataque_central"
                if casa:
                    xg *= home_mult.get(canal, 1.0) * home_global
                else:
                    xg *= away_mult.get(canal, 1.0) * away_global * away_suppress
                if IF:
                    # INTELIGÊNCIA — o xG foi calibrado com UM chute por posse; com rebote, sobra e chute de primeira o time
                    # finaliza mais vezes no mesmo lance. O total de gols tem de continuar o do futebol real: cada chute vale um
                    # pouco menos (a sobra troca gols, não soma).
                    xg *= ic["xg_k"]
                xg = max(0.02, min(0.65, xg))
                outcome_weights = _desfechos_minuto_inteiro(xg) if minuto_inteiro else shot_outcome_weights(xg)
                roll = rng.random()
                acc = 0.0
                outcome = "wide"
                for o, w in outcome_weights.items():
                    acc += w
                    if roll <= acc:
                        outcome = o
                        break
                is_goal = outcome == "goal"
                id_stats[lado]["shots"] += 1
                id_stats[lado]["xg"] += xg
                if is_goal:
                    base = "goal"
                elif outcome == "save":
                    base = "save"
                elif outcome == "block":
                    # O bloqueio é um chute (a cadeia acaba no chute); o escanteio que
                    # ele pode dar é a posse SEGUINTE (com a cobrança de verdade).
                    base = "chance" if xg > 0.22 else "shot"
                elif outcome == "wide":
                    base = "chance" if xg > 0.30 else "shot"
                else:
                    base = "shot"
                if not is_goal and xg > 0.25 and rng.random() < 0.10:
                    base = "woodwork"
                registrar("chute" if como != "cabeceio" else "cabeceio", quem, None, onde, is_goal, 1.0, 0.5, st="primeira" if primeira else ("vazio" if gk_vazio[0] else None))
                acoes[-1]["oprof"], acoes[-1]["ozr"] = bp  # B6: de onde saiu
                if como == "cobranca_falta":
                    acoes[-1]["t"] = "cobranca_falta"
                kind = f"{base}_{lado}"
                tier = classify_event_weight(kind=kind, minute=minute, home_score=home_score, away_score=away_score, xg=xg)
                zona = "att" if onde[0] == 2 else "mid"
                edge = matrices[lado][canal]["edge"] if canal in matrices[lado] else 0.0
                ev: Dict[str, Any] = {
                    "minute": minute, "kind": kind, "actor_id": quem["id"], "actor_name": quem["name"], "actor_side": lado,
                    "xg": round(xg, 3), "weight_tier": tier, "zone": zona, "channel": canal,
                    "reason": channel_reason(canal, edge, False),
                    "text": event_text(kind, quem["name"], zona, minute, xg, tier),
                }
                # Assistência: o último passe pro autor.
                assist = next((a for a in reversed(acoes[:-1]) if a["t"] in ("passe", "lancamento", "cruzamento", "escanteio") and a["para"] is not None and a["para"]["id"] == quem["id"]), None)
                if is_goal:
                    ev["decisivo"] = momento_decisivo(seed, minute, kind, quem, home_lineup, away_lineup, agentes, pvp)
                    if assist and assist["de"]["id"] != quem["id"]:
                        ev["assist_id"] = assist["de"]["id"]
                        ast = scorer_counts.setdefault(assist["de"]["id"], {"goals": 0, "assists": 0, "name": assist["de"]["name"]})
                        ast["assists"] += 1
                    st = scorer_counts.setdefault(quem["id"], {"goals": 0, "assists": 0, "name": quem["name"]})
                    st["goals"] += 1
                    if psico:
                        psicologia.depois_do_gol(quem, vitima_da_posse)
                    if casa:
                        home_score += 1
                        momentum_home = min(95, momentum_home + 16)
                        momentum_shock += psicologia.choque_sofrido(14, lineups["away"], fora["away"]) if perso else 14
                        sofreu_em["away"] = minute
                    else:
                        away_score += 1
                        momentum_home = max(5, momentum_home - 16)
                        momentum_shock -= psicologia.choque_sofrido(14, lineups["home"], fora["home"]) if perso else 14
                        sofreu_em["home"] = minute
                    pressure[lado] *= 0.6
                    pressure[outro] *= 0.72
                    fim = "gol"
                else:
                    if base in ("chance", "save", "woodwork"):
                        pressure[lado] = min(100.0, pressure[lado] + 11)
                    elif base == "shot":
                        pressure[lado] = min(100.0, pressure[lado] + 5)
                    if base == "save":
                        fim = "defesa"
                    elif outcome == "block" and rng.random() < 0.5:
                        fim = "escanteio"
                    elif outcome == "block":
                        fim = "perda"
                        fim_info.update({"recuperador": marcador_em(onde), "cell": onde})
                    else:
                        fim = "fora"
                    # Fase 1 — o rebote: a defesa que espirra (o goleiro fraco solta mais), a trave, o bloqueio na entrada da área
                    if 1 in IF:
                        p_s = 0.0
                        if base == "woodwork":
                            p_s = ic["sobra_trave"]
                        elif base == "save":
                            p_s = ic["sobra_defesa"] * (1.3 - 0.6 * gk_attr / 100.0)
                        elif outcome == "block" and fim == "perda":
                            p_s = ic["sobra_bloqueio"]
                        if p_s and rng_i.random() < p_s:
                            perto = base == "save"
                            drop = ((0.92 + rng_i.random() * 0.04, 0.5 + (rng_i.random() - 0.5) * 0.3) if perto
                                    else (0.72 + rng_i.random() * 0.10, 0.5 + (rng_i.random() - 0.5) * 0.45))
                            tipo_s = "rebote" if perto else ("trave" if base == "woodwork" else "bloqueio")
                            quem_afasta = disputa_sobra(drop, tipo_s, "defesa")
                            # (o lance do chute leva a sobra: o campo mostra a bola espirrando ali mesmo — rebote, trave,
                            # bloqueio — e quem chega nela; `ataque` = quem chutou ficou com ela, senão a zaga afastou)
                            quem_s = fim_info.get("sobra_com") if fim == "sobra" else quem_afasta
                            ev["sobra"] = {"tipo": tipo_s, "ataque": 1 if fim == "sobra" else 0, **({"com": quem_s["id"]} if quem_s else {})}
                            if fim != "sobra" and perto:
                                fim = "perda"  # o zagueiro chegou antes no rebote e afastou
                                fim_info.update({"recuperador": quem_afasta, "cell": _cel(drop), "bp": drop, "como": "recupera"})
                if is_goal and tipo_inicio == "sobra":
                    intel["gols_de_sobra"] += 1
                if is_goal and (corrida_de(quem) or (assist is not None and corrida_de(assist["de"]))):
                    intel["gols_com_corrida"] += 1
                ev["_acoes"] = list(acoes)
                events.append(ev)

            def falta_sofrida(vitima: Jogador, zag: Jogador, onde: Celula, drible_vencido: bool, como: str = "desarme") -> None:
                """O defensor derrubou: cartão pessoal, pênalti na área, ou bola parada."""
                nonlocal fim, home_score, away_score, momentum_home, momentum_shock
                id_stats[outro]["fouls"] += 1
                if est_jogo == "perdendo" and roubou and passo <= 3 and onde[0] <= 1:
                    intel["faltas_taticas"] += 1
                terco_dele = onde[0] == 2  # terço de defesa DELE (nosso ataque)
                p_amarelo = CAL["amarelo_base"] + CAL["amarelo_fair"] * (100 - zag["fair_play"]) / 100.0 \
                    + (CAL["amarelo_terco"] if terco_dele else 0.0) + (CAL["amarelo_drible"] if drible_vencido else 0.0)
                p_amarelo *= max(0.3, 1 - dz(dna_d, "disciplina") * 0.8) * derby_mult
                if perso:
                    p_amarelo *= psicologia.esquentado(zag, minute, sofreu_em[outro])
                # PENDURADO (06/12): quem já tem amarelo chega mais leve no lance (o 2º amarelo era quase metade dos vermelhos).
                if amarelos.get(zag["id"], 0) >= 1:
                    p_amarelo *= CAL["pendurado_amarelo"]
                p_vermelho = (CAL["vermelho_direto"] + CAL["vermelho_fair"] * (100 - zag["fair_play"]) / 100.0) if terco_dele else 0.0
                # FORÇA DA FALTA e PERIGO DE GOL (10/12, anotação do fundador: "a potência da falta, situações de perigo de
                # gol, pra ter cartão amarelo e vermelho"). A FORÇA (0–1) vem do jeito (carrinho pesa), de quem foi
                # driblado e chegou atrasado, do fair play do zagueiro e de um dado próprio (`seed|falta|…`: não mexe no
                # dado da posse). Mais forte = mais amarelo; muito forte (≥ 0,92) = pode ser vermelho direto (jogo brusco).
                # PERIGO DE GOL (o "último homem"): no terço dele, pelo meio, fora da área, depois de vencido no drible
                # (ou no carrinho por trás) — o atacante ia sozinho: vermelho em 20%.
                forca, perigo = 0.0, False
                if not CAL.get("sem_forca"):
                    rf = _rng(f"{seed}|falta|{minute}|{zag['id']}|{vitima['id']}")
                    forca = min(1.0, 0.22 + (0.30 if como == "carrinho" else 0.0) + (0.12 if drible_vencido else 0.0)
                                + 0.20 * (100 - zag["fair_play"]) / 100.0 + 0.26 * rf.random())
                    perigo = terco_dele and onde[1] == 1 and not _na_area(bp) and drible_vencido
                    p_amarelo *= CAL.get("amarelo_forca_a", 1.0) + CAL.get("amarelo_forca_b", 0.0) * forca  # (0: a quantidade de amarelos é a de sempre — qualquer peso tirava a bateria travada do intervalo; a força decide o vermelho e o motivo)
                    # (o vermelho direto ganha MOTIVO: o brusco e o perigo de gol, além do de sempre)
                    if forca >= 0.92 and terco_dele:
                        p_vermelho = max(p_vermelho, CAL.get("vermelho_brusco", 0.15))
                    if perigo:
                        p_vermelho = max(p_vermelho, CAL.get("vermelho_perigo", 0.2))
                        p_amarelo = max(p_amarelo, CAL.get("amarelo_perigo", 0.0) - p_vermelho)
                r = rng.random()
                cartao: Optional[str] = None
                if r < p_vermelho:
                    cartao = "red"
                elif r < p_vermelho + p_amarelo:
                    cartao = "yellow"
                if cartao:
                    segundo = cartao == "yellow" and amarelos.get(zag["id"], 0) >= 1
                    if cartao == "yellow":
                        amarelos[zag["id"]] = amarelos.get(zag["id"], 0) + 1
                        cards[outro] += 1
                    cadeia_cartao = [{"t": "conducao", "de": vitima, "para": None, "cell": onde, "ok": True, "prof": None, "zr": None},
                                     {"t": "falta", "de": zag, "para": vitima, "cell": onde, "ok": False, "prof": None, "zr": None}]
                    # Os cartões entram DEPOIS dos lances do minuto (como no motor antigo): o
                    # vermelho não tem cadeia, e ninguém age em cadeia depois de expulso.
                    for k in ([cartao] if not segundo else ["yellow", "red"]):
                        kind = f"{k}_{outro}"
                        tier = classify_event_weight(kind, minute, home_score, away_score, 0.0)
                        cartoes_do_minuto.append({
                            "minute": minute, "kind": kind, "actor_id": zag["id"], "actor_name": zag["name"], "actor_side": outro,
                            "xg": 0, "weight_tier": tier, "zone": "def" if terco_dele else "mid",
                            "text": event_text(kind, zag["name"], "def", minute, 0, tier),
                            **({"_acoes": cadeia_cartao, "_cartao": True} if k == "yellow" else {}),
                            **({"falta": {"forca": round(forca, 2), "perigo": perigo, "como": como}} if not CAL.get("sem_forca") else {}),
                        })
                    if cartao == "red" or segundo:
                        fora[outro].add(zag["id"])
                        sent_off[outro] += 1
                        momentum_shock += 12 if outro == "away" else -12
                # Pênalti ou bola parada.
                # B1: pênalti é falta DENTRO DA ÁREA (o lugar da bola), não "no terço central"
                if _na_area(bp) and rng.random() < BG["penalti_na_area"] * derby_mult * (BG_CONSTRUCAO["penalti_k"] if CONSTRUCAO else 1.0):
                    batedor = max((p for p in meu if p["id"] not in fora[lado]), key=lambda p: p["finalizacao"])
                    if casa:
                        penalti = penalti_da_casa(seed, minute, batedor, home_lineup + home_banco)
                        gol = penalti["por_batedor"][batedor["id"]]
                    elif pvp:
                        penalti = penalti_de_fora_no_duelo(seed, minute, batedor, away_lineup)
                        gol = penalti["gol"]
                    else:
                        penalti = penalti_de_fora(seed, minute, batedor)
                        gol = penalti["gol"]
                    kind = f"penalty_{lado}"
                    pen_xg = max(0.58, min(0.90, 0.76 + (batedor["mentalidade"] - 60) / 380.0))
                    acoes_pen = [{"t": "conducao", "de": vitima, "para": None, "cell": (2, 1), "ok": True, "prof": 0.86, "zr": None},
                                 {"t": "falta", "de": zag, "para": vitima, "cell": (2, 1), "ok": False, "prof": 0.87, "zr": None},
                                 {"t": "cobranca", "de": batedor, "para": None, "cell": (2, 1), "ok": gol, "prof": 1.0, "zr": 0.5}]
                    events.append({
                        "minute": minute, "kind": kind, "actor_id": batedor["id"], "actor_name": batedor["name"], "actor_side": lado,
                        "xg": pen_xg, "weight_tier": "epic", "zone": "att", "channel": "finalizacao_vs_gk",
                        "reason": "penalty" if idioma.en() else "pênalti",
                        "text": event_text(kind, batedor["name"], "att", minute, 0, "epic"), "penalti": penalti, "_acoes": acoes_pen,
                    })
                    if gol:
                        if casa:
                            home_score += 1
                            momentum_home = min(95, momentum_home + 16)
                            momentum_shock += psicologia.choque_sofrido(14, lineups["away"], fora["away"]) if perso else 14
                            sofreu_em["away"] = minute
                        else:
                            away_score += 1
                            momentum_home = max(5, momentum_home - 16)
                            momentum_shock -= psicologia.choque_sofrido(14, lineups["home"], fora["home"]) if perso else 14
                            sofreu_em["home"] = minute
                        pressure[lado] *= 0.6
                        pressure[outro] *= 0.72
                        st = scorer_counts.setdefault(batedor["id"], {"goals": 0, "assists": 0, "name": batedor["name"]})
                        st["goals"] += 1
                        fim = "gol"
                    else:
                        pressure[lado] *= 0.55
                        fim = "defesa"
                    return
                registrar("falta", zag, vitima, onde, False, bp_=bp, c=como)
                fim = "falta"
                fim_info.update({"cell": onde, "bp": bp})

            # ── a bola parada que começa esta posse ──────────────────────────────
            rng_ep = _rng(f"{seed}|epic|{minute}|{k_posse}") if EPIC else None  # sorteio próprio da camada: não mexe no do motor
            herdadas = 0  # ações da posse anterior repetidas como contexto do lance (não entram na jogada)
            if tipo_inicio == "sobra":
                # Fase 1 — a segunda bola herda o lance que a soltou (o cruzamento, o chute defendido): o gol de rebote tem história
                acoes.extend(proximo.get("origem") or [])
                herdadas = len(acoes)
            if tipo_inicio == "escanteio":
                cobrador = max((p for p in meu if p["id"] not in fora[lado] and p.get("role") != "gk"), key=lambda p: p.get("bola_parada", 55)) if meu else portador
                # a jogada que deu o escanteio (da posse anterior) entra na cadeia
                acoes.extend(proximo.get("origem") or [])
                herdadas = len(acoes)
                canto = tuple(proximo["cell"])
                cell = (2, 1)
                zr_bandeira = acoes[-1]["zr"] if acoes and acoes[-1]["t"] == "desvio" and acoes[-1]["zr"] is not None else (0.0 if canto[1] == 0 else 1.0)
                perto = receptor_em((2, 0 if zr_bandeira < 0.5 else 2), cobrador["id"]) if rng_ep is not None and rng_ep.random() < ep_cal["escanteio_curto"] else None
                if perto is not None:
                    # OLEFOOT-EPIC-LAYER: o escanteio curto — toca no companheiro perto da bandeira e a jogada segue corrida
                    cell, bp = (2, 0 if zr_bandeira < 0.5 else 2), (0.89, 0.13 if zr_bandeira < 0.5 else 0.87)
                    registrar("passe", cobrador, perto, cell, bp_=bp, st="curto")
                    portador = perto
                    passes += 1
                else:
                    cabecear(cobrador, "escanteio", canto, "bola_parada")  # type: ignore[arg-type]
                if acoes and acoes[-1]["t"] == "desvio":
                    pass
                segundos = CAL["cobranca_s"] if minuto_inteiro else 25.0
                terco_max = 2
                posses["acoes"] += 2
            elif tipo_inicio == "falta" and cell[0] == 2:
                acoes.extend(proximo.get("origem") or [])
                herdadas = len(acoes)
                cobrador = max((p for p in meu if p["id"] not in fora[lado] and p.get("role") != "gk"), key=lambda p: max(p.get("bola_parada", 55), p.get("finalizacao", 60) - 6)) if meu else portador
                direta = cell[1] == 1 and max(_efetivo(cobrador, "bola_parada", 55), _efetivo(cobrador, "finalizacao")) >= 62 and rng.random() < 0.45
                if direta:
                    chutar(cobrador, "cobranca_falta", "bola_parada")
                else:
                    cabecear(cobrador, "cruzamento", cell, "bola_parada")
                segundos = CAL["cobranca_s"] if minuto_inteiro else 25.0
                terco_max = 2
                posses["acoes"] += 2

            elif 3 in IF and tipo_inicio == "lateral" and bp[0] >= 0.70 and rng_i.random() < ic["lateral_longo"] * (1.0 if est_jogo == "perdendo" else 0.15):
                # Fase 3 — o lateral longo na área (Konsa nos acréscimos, Abramovich em 1992): quem tem braço joga na área
                cobrador = max((p for p in meu if p["id"] not in fora[lado] and p.get("role") != "gk"), key=lambda p: p.get("fisico", 60)) if meu else portador
                intel["laterais_longos"] += 1
                cabecear(cobrador, "cruzamento", cell, "bola_parada", "lateral_longo")
                segundos = CAL["cobranca_s"] if minuto_inteiro else 15.0
                terco_max = 2
                posses["acoes"] += 1

            elif rng_ep is not None and tipo_inicio == "falta" and cell[0] == 1 and bp[0] >= 0.52 and rng_ep.random() < ep_cal["falta_longa"]:
                # OLEFOOT-EPIC-LAYER: a falta do meio-campo ofensivo levantada na área (a jogada mais repetida de Barcelona × PSG)
                cobrador = max((p for p in meu if p["id"] not in fora[lado] and p.get("role") != "gk"), key=lambda p: p.get("bola_parada", 55)) if meu else portador
                cabecear(cobrador, "cruzamento", cell, "bola_parada")
                segundos = CAL["cobranca_s"] if minuto_inteiro else 25.0
                terco_max = 2
                posses["acoes"] += 1

            # ── jogo corrido ──────────────────────────────────────────────────────
            # BRAIN-GAME (08/12, docs/match-engine/BRAIN-GAME-PLANO.md): a bola tem lugar (B1) e cada opção vale pelo
            # lugar onde deixa a bola (B2: xG do ponto); o portador escolhe com a cabeça dele (B3: temperatura pela
            # decisão, visão pelo tático, ousadia pela mentalidade, a classe com contexto); o time sem a bola dá o bote
            # com gatilhos (B5); o goleiro tem uma saída de bola própria (B4); o estilo vira sequência (B4).
            jog: Any = None  # OLEFOOT-EPIC-LAYER: a jogada em curso, o passo dela e onde a bola estava na última escolha
            jog_i = 0
            jog_ok = False
            jog_id: Optional[str] = None
            jog_visto: Optional[Celula] = None
            passo = 0
            escapou = 0.0  # passou do bote: a próxima ação ganha no duelo
            ultimo_recuo = False  # a última bola voltou (passe pra trás): gatilho de pressão

            def press_zona(t_: int) -> float:
                """Chance do bote por ação, com o portador no terço t_ (do atacante; 0 = a saída dele = a pressão alta)."""
                base = (BG["bote_t0"], BG["bote_t1"], BG["bote_t2"])[t_]
                pz, so = dz(dna_d, "pressao"), dz(dna_d, "solidez")
                est = estilo_de[outro]
                if t_ <= 1:
                    m = 1.0 + BG["press_k"] * pz - BG["solidez_k"] * (so if BG["solidez_neg"] else max(0.0, so))  # quem pressiona sobe; o bloco baixo não sai
                    if est == "press":
                        m *= BG["press_estilo"]
                    elif est in ("defend", "counter"):
                        m *= 0.35 if est == "defend" else BG["contra_press"]  # o contra-ataque espera no meio, não na área
                else:
                    m = 1.0 + 1.2 * so + 0.6 * pz  # no próprio terço todo mundo dá bote
                    if est == "defend":
                        m *= 1.3
                if int_d == "offensive":
                    m *= 1.15
                elif int_d == "defensive":
                    m *= 0.9 if t_ <= 1 else 1.1
                return base * max(0.15, m)

            def pressionador(cel: Celula) -> Optional[Jogador]:
                """Quem dá o bote: o que está ali e chega (velocidade + marcação), não um sorteio da ocupação."""
                cands = [(p, w * w * (0.4 + (0.5 * _efetivo(p, "velocidade") + 0.5 * _efetivo(p, "marcacao")) / 100.0)
                          * (1.4 if p.get("classe") in ("volante_destruidor", "xerife", "box_to_box") else 1.0)) for p, w in def_atk[cel]]
                return _pick(rng, cands, 1.0)

            def como_rouba(marc: Optional[Jogador], tipo: str, onde_bp: Optional[Tuple[float, float]] = None) -> str:
                """Como a bola trocou de dono, pro campo mostrar (B6): desarme em pé, carrinho, interceptação, sobra.
                Sob pressão alta, o passe perdido é mais o erro forçado (a bola espirrada, o passe na fogueira) que a
                interceptação limpa."""
                if tipo in ("conducao", "drible"):
                    atrasado = marc is not None and _efetivo(marc, "velocidade") < _efetivo(portador, "velocidade") - 6
                    return "carrinho" if rng.random() < BG["carrinho"] + (0.18 if atrasado else 0.0) else "desarme"
                if tipo in ("lancamento", "inversao"):
                    return "recupera" if rng.random() < 0.6 else "intercepta"
                if tipo == "passe":
                    pi = BG["intercepta"]
                    if onde_bp is not None:
                        tz = _cel(onde_bp)[0]
                        ap = press_zona(tz) / (BG["bote_t0"], BG["bote_t1"], BG["bote_t2"])[tz] - 1.0
                        if ap > 0:
                            pi /= 1.0 + BG["forcado_k"] * ap
                    return "intercepta" if rng.random() < pi else "recupera"
                return "intercepta" if rng.random() < BG["intercepta"] + 0.2 else "recupera"

            def perdeu(marc: Optional[Jogador], vitima: Jogador, onde_c: Celula, onde_bp: Tuple[float, float], tipo: str) -> None:
                nonlocal fim
                fim = "perda"
                fim_info.update({"recuperador": marc, "vitima": vitima, "cell": onde_c, "bp": onde_bp, "como": como_rouba(marc, tipo, onde_bp)})
                if acoes and marc is not None and not acoes[-1]["ok"]:
                    acoes[-1]["r"] = marc
                    acoes[-1]["c"] = fim_info["como"]

            def base_do_passe(base: float, de_bp: Tuple[float, float], para_bp: Tuple[float, float], quem: Jogador) -> float:
                base += BG["passe_de_tras"] if de_bp[0] < 0.37 else 0.0
                """O passe longo erra mais (por metro acima de 18 m); quem passa bem erra menos (B3). Atrás, sem pressão,
                o passe é seguro; no terço final, apertado — e o rival que pressiona alto fecha as linhas de trás (B5)."""
                metros = math.hypot((para_bp[0] - de_bp[0]) * C, (para_bp[1] - de_bp[1]) * L)
                tz = _cel(para_bp)[0]
                aperto = press_zona(tz) / (BG["bote_t0"], BG["bote_t1"], BG["bote_t2"])[tz] - 1.0
                aperto *= BG["passe_press_k"] if aperto > 0 else 0.05  # o bloco baixo deixa tocar atrás
                return (base + BG["passe_t"][tz] - aperto
                        - BG["passe_dist"] * max(0.0, metros - 18.0) * max(0.3, 1.1 - 0.5 * _efetivo(quem, "passe") / 100.0))

            def saida_do_goleiro() -> None:
                """B4 — a saída de bola do goleiro: curta (zagueiro/lateral), no volante, ou longa no pivô (duelo aéreo e
                segunda bola). Pelo estilo, pela pressão alta do rival e pelo pé do goleiro."""
                nonlocal portador, cell, bp, segundos, passes, livre
                gk = portador
                press_alto = min(1.5, press_zona(0) / max(1e-6, BG["bote_t0"]) - 1.0)  # >0: o rival pressiona alto
                gp = _efetivo(gk, "passe")
                est = estilo_de[lado]
                w = {"curta": BG["gk_curta"] + 1.6 * dz(dna_a, "posse") + (gp - 60.0) / 50.0 - 0.9 * max(0.0, press_alto)
                     + (0.4 if gk.get("classe") == "goleiro_libero" else 0.0) + (0.3 if est == "possession" else 0.0),
                     "volante": BG["gk_volante"] + 0.8 * dz(dna_a, "posse") - 0.5 * max(0.0, press_alto),
                     "longa": BG["gk_longa"] + 2.2 * dz(dna_a, "vertical") - 1.0 * dz(dna_a, "posse") + 0.8 * max(0.0, press_alto)
                     + (0.5 if est == "counter" else 0.0) - (0.3 if est == "possession" else 0.0)
                     + (ic["longa_ganhando"] if est_jogo == "ganhando" else 0.0)}
                ks = list(w)
                ex = [math.exp(w[k] / BG["gk_temp"]) for k in ks]
                r = rng.random() * sum(ex)
                escolha = ks[-1]
                for k, e_ in zip(ks, ex):
                    r -= e_
                    if r <= 0:
                        escolha = k
                        break
                if escolha == "curta":
                    # o zagueiro abre na ponta da área, o lateral sobe: o goleiro toca pro lado com mais espaço
                    opcoes = [(c2, math.exp(1.2 * sobra((0, c2), 0))) for c2 in (0, 1, 2)
                              if any(p.get("role") == "def" for p, _ in of_tab[(0, c2)])]
                    if not opcoes:
                        escolha = "volante"
                    else:
                        r = rng.random() * sum(x for _, x in opcoes)
                        c2 = opcoes[-1][0]
                        for cc, x in opcoes:
                            r -= x
                            if r <= 0:
                                c2 = cc
                                break
                        alvo = (0, c2)
                        recs = [(p, w_ * (2.0 if p.get("role") == "def" else 0.6)) for p, w_ in of_tab[alvo] if p.get("role") != "gk"]
                        rec = _pick(rng, recs, 1.0)
                        if rec is None:
                            escolha = "volante"
                        else:
                            ponto = (0.10 + rng.random() * 0.12, {0: 0.10, 1: 0.5 + (rng.random() - 0.5) * 0.4, 2: 0.90}[c2] + (rng.random() - 0.5) * 0.06)
                            marc = marcador_em(alvo)
                            segundos += CAL["s_passe"]
                            passes += 1
                            p_ok = BG["base_gk_curta"] - 0.10 * max(0.0, press_alto) + (gp - 60.0) / 1000.0
                            if rng.random() < p_ok:
                                registrar("passe", gk, rec, alvo, bp_=ponto, e=brecha(alvo, 0))
                                portador, cell, bp = rec, alvo, ponto
                            else:
                                registrar("passe", gk, rec, alvo, False, bp_=ponto)
                                perdeu(marc, gk, alvo, ponto, "passe")
                            return
                if escolha == "volante":
                    alvo = (1, 1)
                    rec = receptor_em(alvo, gk["id"])
                    if rec is None:
                        escolha = "longa"
                    else:
                        ponto = (0.38 + rng.random() * 0.08, 0.40 + rng.random() * 0.20)
                        marc = marcador_em(alvo)
                        segundos += CAL["s_passe"]
                        passes += 1
                        if _duelo(rng, base_do_passe(BG["base_gk_volante"] - 0.08 * max(0.0, press_alto), bp, ponto, gk), gp, linha_de_passe(alvo), mando):
                            registrar("passe", gk, rec, alvo, bp_=ponto, e=brecha(alvo, 0))
                            portador, cell, bp = rec, alvo, ponto
                        else:
                            registrar("passe", gk, rec, alvo, False, bp_=ponto)
                            perdeu(marc, gk, alvo, ponto, "passe")
                        return
                # longa: no pivô, no terço do meio (não no ataque a 84 m) — o alvo é quem ganha pelo alto
                c2 = 1 if rng.random() < 0.5 else (0 if rng.random() < 0.5 else 2)
                alvo = (1, c2)
                cands = [(p, w_ * (0.4 + (0.6 * _efetivo(p, "cabeceio", 55) + 0.4 * _efetivo(p, "fisico")) / 100.0) * (2.0 if p.get("classe") == "pivo" else 1.0))
                         for p, w_ in of_tab[alvo] + of_tab[(2, c2)] if p.get("role") in ("attack", "mid")]
                rec = _pick(rng, cands, 1.5) or receptor_em(alvo, gk["id"])
                if rec is None:
                    registrar("conducao", gk, None, cell, bp_=bp)
                    return
                ponto = (0.50 + rng.random() * 0.12, {0: 0.18, 1: 0.5, 2: 0.82}[c2] + (rng.random() - 0.5) * 0.14)
                zag = marcador_em(alvo)
                segundos += 6
                passes += 1
                a_ar = 0.6 * _efetivo(rec, "cabeceio", 55) + 0.4 * _efetivo(rec, "fisico") + (gp - 60.0) / 4.0
                d_ar = (0.5 * _efetivo(zag, "cabeceio", 55) + 0.5 * _efetivo(zag, "fisico")) if zag else 40.0
                if _duelo(rng, BG["base_aereo"], a_ar, d_ar, mando):
                    registrar("lancamento", gk, rec, alvo, bp_=ponto)
                    portador, cell, bp = rec, alvo, ponto
                    return
                # a segunda bola: quem chega primeiro na sobra (tático + velocidade dos meias)
                nosso = _pick(rng, [(p, w_ * (_efetivo(p, "tatico") + _efetivo(p, "velocidade")) / 120.0) for p, w_ in of_tab[alvo] if p.get("role") != "gk" and p is not rec], 1.0)
                if nosso is not None and _duelo(rng, BG["base_segunda"], 0.5 * _efetivo(nosso, "tatico") + 0.5 * _efetivo(nosso, "velocidade"),
                                                (0.5 * _efetivo(zag, "tatico") + 0.5 * _efetivo(zag, "velocidade")) if zag else 45.0, mando):
                    registrar("lancamento", gk, nosso, alvo, bp_=ponto, e=1)
                    portador, cell, bp = nosso, alvo, ponto
                    return
                registrar("lancamento", gk, rec, alvo, False, bp_=ponto)
                cansa(zag, CAL["fad_marcar"])
                perdeu(zag, gk, alvo, ponto, "lancamento")

            def bonus_da_classe(cl: str, pesos_: Dict[str, float], t_: int, c_: int, sobra_frente: float, q_: float) -> None:
                """B3 — a classe vira jeito de jogar COM CONTEXTO (o regista inverte de trás com espaço; o ponta encara o 1×1
                aberto no ataque; o matador chuta da área, não de longe)."""
                def add(k: str, v: float) -> None:
                    if k in pesos_:
                        pesos_[k] += v
                if cl == "regista":
                    if t_ <= 1:
                        add("lancamento", 0.45 if sobra_frente > -0.5 else 0.15)
                        add("inversao", 0.55)
                    add("passe", 0.10)
                elif cl == "maestro":
                    for k in ("passe", "apoio", "tabela"):
                        add(k, 0.18)
                    add("enfiada", 0.45)
                    add("lancamento", 0.20)
                elif cl == "velocista":
                    add("conducao", 0.30 + (0.20 if sobra_frente > 0 else 0.0))
                elif cl == "ponta_driblador":
                    add("drible", 0.70 if (t_ == 2 and c_ != 1) else 0.35)
                elif cl == "matador":
                    add("chute", 0.55 if q_ >= 0.07 else -0.10)
                elif cl == "meia_chegada":
                    add("chute", 0.35 if t_ == 2 else 0.0)
                    add("conducao", 0.15)
                elif cl == "falso_9":
                    add("passe", 0.20)
                    add("tabela", 0.30)
                    add("enfiada", 0.20)
                elif cl == "pivo":
                    add("tabela", 0.25)
                    add("apoio", 0.15)
                elif cl == "zagueiro_construtor":
                    add("passe", 0.20)
                    add("recuo", -0.10)
                    add("apoio", 0.10)
                    if t_ == 0:
                        add("lancamento", 0.20)
                elif cl == "lateral_apoiador":
                    add("cruzamento", 0.40)
                    add("conducao", 0.25 if c_ != 1 else 0.10)
                elif cl == "box_to_box":
                    add("conducao", 0.20)
                    add("chute", 0.10 if t_ == 2 else 0.0)

            while fim is None and passo < int(CAL["max_acoes"]) and relogio + segundos < 55.0:
                passo += 1
                cell = _cel(bp)
                t, c = cell
                P = pressao_em(cell)
                if t == 2 and IF:
                    armar_corridas(c)
                bloco_d = 6 in IF and t >= 1 and (estilo_de[outro] == "defend" or est_jogo == "perdendo" or dz(dna_d, "solidez") > ic["bloco_solidez"])
                fad = float(portador.get("fatigue", 0.0))
                terco_max = max(terco_max, t)

                # ── o goleiro com a bola: a saída de bola dele ──
                if portador.get("role") == "gk":
                    cansa(portador, CAL["fad_agir"] * FAT_IM.get(int_a, 1.0))
                    posses["acoes"] += 1
                    saida_do_goleiro()
                    ultimo_recuo = False
                    trocas = 0
                    continue

                # ── B5: o bote (o time sem a bola decide pressionar, com gatilhos) ──
                gat = 1.0
                if ultimo_recuo:
                    gat *= 1.7  # a bola voltou: a linha sobe
                if acoes and acoes[-1].get("e") == -1 and acoes[-1]["para"] is portador:
                    gat *= 1.5  # recebeu marcado em cima
                if bp[1] < 0.08 or bp[1] > 0.92:
                    gat *= 1.4  # encostado na lateral
                if t == 0 and portador.get("role") == "def" and _efetivo(portador, "passe") < 62:
                    gat *= 1.3  # zagueiro que não sabe sair jogando
                if roubou and passo <= 2:
                    # CONTRAPRESSÃO: perdeu a bola agora; o time de pressão ataca a bola nos 5 s seguintes
                    gat *= BG["contrapressao"] if (estilo_de[outro] == "press" or dz(dna_d, "pressao") > 0.12) else BG["contrapressao_base"]
                p_bote = press_zona(t) * gat * (0.6 + 0.4 * min(1.8, P) / 1.8)
                if exposto and passo <= 3:
                    p_bote *= ic["exposto_bote"]  # Fase 8 — quem ia marcar ainda está voltando
                if rng.random() < p_bote:
                    quem = pressionador(cell)
                    if quem is not None:
                        id_stats[outro]["botes"] = id_stats[outro].get("botes", 0) + 1
                        cansa(quem, CAL["fad_marcar"])
                        segundos += 2.0
                        a_def = (0.55 * _efetivo(quem, "marcacao") + 0.30 * _efetivo(quem, "velocidade") + 0.15 * _efetivo(quem, "fisico")
                                 + sk(quem, "desarme", 2 - t) + (3.0 if quem.get("classe") in ("xerife", "volante_destruidor") else 0.0))
                        a_atq = 0.45 * _efetivo(portador, "drible") + 0.30 * _efetivo(portador, "confianca") + 0.25 * _efetivo(portador, "passe")
                        a_def = a_atq + BG["bote_attr"] * (a_def - a_atq)  # o bote é mais posição e momento que atributo
                        # o bote no gatilho (bola que voltou, recepção de costas, lateral, contrapressão) chega mais inteiro
                        m_a, m_d = mem_duelo(portador, quem)
                        ganhou_b = _duelo(rng, BG["base_bote"] + (BG["bote_gatilho"] if gat >= 1.4 else 0.0), a_def + m_d, a_atq + m_a, -mando)
                        if t >= 1:
                            memo(portador, quem, c, not ganhou_b)
                        if ganhou_b:
                            registrar("conducao", portador, None, cell, False, bp_=bp)
                            fim = "perda"
                            atrasado = _efetivo(quem, "velocidade") < _efetivo(portador, "velocidade") - 6
                            r_c = rng.random()
                            # no campo dele, apertado, a bola muitas vezes espirra (toque ruim forçado) e sobra pra quem pressiona
                            como_b = ("recupera" if t <= 1 and r_c < BG["bote_espirra"] else
                                      "carrinho" if rng.random() < BG["carrinho"] + (0.18 if atrasado else 0.0) else "desarme")
                            fim_info.update({"recuperador": quem, "vitima": portador, "cell": cell, "bp": bp, "como": como_b})
                            acoes[-1]["r"], acoes[-1]["c"] = quem, como_b
                            continue
                        if rng.random() < p_falta_de(quem) * BG["bote_falta"]:
                            registrar("conducao", portador, None, cell, bp_=bp)
                            falta_sofrida(portador, quem, cell, False, "carrinho" if rng.random() < 0.45 else "desarme")
                            continue
                        escapou = 4.0  # passou do bote: a defesa saiu do lugar

                # ── B2/B3: as opções e o valor de cada uma ──
                pesos: Dict[str, float] = {}
                im = INTENSITY_MUL.get(int_a, 1.0)
                na_area = _na_area(bp)
                q_aqui = xg_geo(bp) * BG["q_k"] * (0.85 + 0.5 * _efetivo(portador, "finalizacao") / 100.0)  # o que ele vê de chance dali
                visao = max(0.2, min(1.3, (_efetivo(portador, "tatico") - 40.0) / 35.0))
                ousadia = (_efetivo(portador, "mentalidade") - 60.0) / 40.0
                sobra_frente = sobra((min(2, t + 1), c), t)
                linha_fundo = bp[0] >= 0.88 and c != 1
                tem_atacante = any(p.get("role") == "attack" and p["id"] != portador["id"] for cc in (0, 1, 2) for p, _ in of_tab[(2, cc)])
                pesos["passe"] = CAL["w_passe"] + _efetivo(portador, "passe") / 100.0 + 0.40 * dz(dna_a, "posse") - 0.30 * P - (0.6 if na_area else 0.0)
                if bp[0] < 0.93:
                    # B1: a condução existe no terço final (antes, proibida — ninguém entrava na área)
                    pesos["conducao"] = (CAL["w_conducao"] + _efetivo(portador, "velocidade") / 120.0 + 0.20 * dz(dna_a, "vertical")
                                         + CAL["espaco_conducao"] * sobra_frente + (BG["conducao_t2"] if t == 2 and not na_area else 0.0) - (0.40 if na_area else 0.0))
                if t >= 1 and P > 0.15:
                    pesos["drible"] = CAL["w_drible"] + 1.20 * _efetivo(portador, "drible") / 100.0 - 0.20 * fad / 100.0 + 0.25 * ousadia
                if t <= 1:
                    pesos["lancamento"] = CAL["w_lancamento"] + _efetivo(portador, "passe") / 120.0 + 0.40 * dz(dna_a, "vertical")
                if t >= 1 and bp[0] < AREA_PROF - 0.02 and tem_atacante:
                    pesos["enfiada"] = BG["w_enfiada"] + 0.55 * visao + 0.25 * ousadia + 0.35 * dz(dna_a, "vertical") + 0.25 * max(0.0, sobra((2, 1), t))
                if t >= 1 and c != 1:
                    pesos["inversao"] = BG["w_inversao"] + 0.45 * visao + 0.55 * dz(dna_a, "posse") + 0.25 * max(0.0, -sobra(cell, t))
                if t == 2 and c != 1:
                    melhor_cabeca = max((_efetivo(p, "cabeceio", 55) for p, _ in of_tab[(2, 1)]), default=55.0)
                    pesos["cruzamento"] = (CAL["w_cruzamento"] + _efetivo(portador, "passe") / 100.0 + 0.05 * max(0.0, (melhor_cabeca - 60.0)) / 10.0
                                           + 2.5 * max(0.0, bp[0] - 0.78)) * im
                if linha_fundo:
                    pesos["atras"] = BG["w_atras"] + 0.5 * visao
                if bp[0] >= 0.62:
                    d_gol, _ = _dist_ang(bp)
                    pesos["chute"] = (BG["chute_base"] + BG["chute_k"] * math.log(max(1e-3, q_aqui)) + urg + ((CAL["mando_peso"] + BG["mando_chute"]) if casa else 0.0) + (0.6 if livre else 0.0)) * im
                    if _efetivo(portador, "finalizacao") >= BG["chute_longe_fin"] and 18.0 <= d_gol <= 28.0:
                        pesos["chute"] += BG["chute_longe_bonus"]  # o chutador de longe (finalização de elite)
                    if d_gol > BG["chute_longe_d"]:
                        pesos["chute"] -= BG["chute_longe_pen"] * (d_gol - BG["chute_longe_d"]) / 6.0  # −0,6 a 30 m, −1,2 a 36 m
                    elif d_gol <= BG["chute_perto_d"]:
                        pesos["chute"] += BG["chute_perto_bonus"]  # chegou perto: bate
                    if passo == 1 and tipo_inicio in ("roubada", "normal"):
                        pesos["chute"] -= BG["chute_1o_toque"]  # quem acabou de roubar (ou segue a bola) ajeita antes de bater
                if t > 0:
                    pesos["recuo"] = CAL["w_recuo"] + 0.40 * P + 0.20 * dz(dna_a, "solidez") - 0.20 * dz(dna_a, "vertical") + (0.2 if urg < 0 else 0.0)
                    if int_a == "defensive":
                        pesos["recuo"] += 0.15
                if t == 0 and not gk_tocou and goleiro(lado) is not None:
                    pesos["recuo_gk"] = CAL["w_recuo_gk"] + 0.60 * P + 0.25 * dz(dna_a, "posse") - 0.25 * dz(dna_a, "vertical") - max(0.0, urg)
                # (C1: o único do lado é quem acabou de passar — o toque de lado viraria pingue-pongue; ele joga pra frente.
                #  Rodar pra faixa vizinha foi testado e saiu: o lance começava longe da bola no campo, 16% → 23% acima de 25 m)
                tem_apoio = any(p["id"] != portador["id"] and p.get("role") != "gk" and not (CONSTRUCAO and p["id"] == veio_de) for p, _ in of_tab[cell])
                if tem_apoio and apoios < int(CAL["max_apoios"]):
                    pesos["apoio"] = (CAL["w_apoio"] + _efetivo(portador, "passe") / 200.0 + 0.50 * dz(dna_a, "posse") + 0.25 * P
                                      - 0.30 * dz(dna_a, "vertical") - max(0.0, urg) - (0.6 if na_area else 0.0) + (BG["apoio_t2"] if t == 2 else BG["apoio_t1"] if t == 1 else 0.0))
                    if P > 0.15:
                        pesos["tabela"] = CAL["w_tabela"] + _efetivo(portador, "passe") / 160.0 + 0.30 * dz(dna_a, "posse") + 0.10 * dz(dna_a, "vertical")
                if CONSTRUCAO and t == 0 and portador.get("role") == "def" and "apoio" in pesos:
                    pesos["apoio"] -= BG_CONSTRUCAO["apoio_t0"]  # C1: zagueiro↔zagueiro rodando sem sair do lugar
                if bloco_d and racha >= 3 and "chute" in pesos and 18.0 <= _dist_ang(bp)[0] <= 28.0:
                    pesos["chute"] += ic["fora_cerco"]  # Fase 6 — a válvula: o meia chega e bate de fora
                if 9 in IF and tipo_inicio == "sobra" and passo == 1 and "chute" in pesos:
                    pesos["chute"] += ic["primeira_chute"]  # Fase 9 — a sobra na meia-lua: bate de primeira
                if t == 2 and "chute" in pesos:
                    folga = max((sobra((2, c2), 2) for c2 in (0, 1, 2) if abs(c2 - c) == 1 and tem_quem_receba((2, c2), portador["id"])), default=-9.0) - sobra(cell, 2)
                    if folga > 1.0 and sobra(cell, 2) < 0 and not livre:
                        olho = CAL["espaco_chute"] * min(2.5, folga - 1.0) * (0.5 + _efetivo(portador, "tatico") / 100.0)
                        pesos["chute"] -= olho
                        pesos["passe"] += olho
                if urg > 0:
                    for k, extra in (("cruzamento", 0.5), ("lancamento", 0.5), ("chute", 0.6), ("enfiada", 0.4), ("recuo", -0.6), ("recuo_gk", -0.6), ("apoio", -0.3)):
                        if k in pesos:
                            pesos[k] += extra * urg
                elif urg < 0:
                    for k, extra in (("drible", -2.0), ("lancamento", -1.6), ("enfiada", -1.2), ("apoio", 1.6), ("recuo", 1.2), ("cruzamento", -1.0)):
                        if k in pesos:
                            pesos[k] += extra * -urg
                if 3 in IF and gd_lado >= 2 and minute >= ic["tira_pe_de"]:
                    # Fase 3 — quem já vence por 2 ou mais tira o pé: roda a bola, arrisca menos (o Barça no 4×0, o Racing no 1×0)
                    tp = ic["tira_pe"] * min(2, gd_lado - 1)
                    for k, v in (("apoio", 1.0), ("recuo", 0.8), ("chute", -0.8), ("enfiada", -0.8), ("drible", -0.6), ("lancamento", -0.5)):
                        if k in pesos:
                            pesos[k] += v * tp
                abriu = (CAL["bonus_troca"] if trocas >= 2 else 0.0) + escapou
                if bloco_d and racha:
                    abriu += min(ic["racha_max"], ic["racha_k"] * racha)  # Fase 6 — cada virada desloca o bloco: a brecha aparece
                if exposto and passo <= 3:
                    abriu += ic["exposto_bonus"]
                escapou = 0.0
                # B4 — o ESTILO vira sequência (o mesmo gerador de opções, com pesos e gatilhos diferentes)
                est = estilo_de[lado]
                ek = BG["estilo_k"]
                transicao = em_transicao(roubou, passo)
                if est == "possession" or dz(dna_a, "posse") > 0.15:
                    for k, v in (("apoio", 0.30), ("inversao", 0.30), ("lancamento", -0.30), ("enfiada", -0.10)):
                        if k in pesos:
                            pesos[k] += v * ek
                    if "chute" in pesos and q_aqui < 0.08:
                        pesos["chute"] -= 0.40 * ek  # paciência: espera a chance boa
                if transicao and (est == "counter" or dz(dna_a, "vertical") > 0.15):
                    abriu += CAL["contra_transicao"] * ek * BG["contra_k"] if est == "counter" else 0.0
                    for k, v in (("enfiada", 0.80), ("conducao", 0.60), ("lancamento", 0.40), ("apoio", -0.80), ("recuo", -0.80), ("recuo_gk", -0.80)):
                        if k in pesos:
                            pesos[k] += v * ek
                if est == "attack":
                    for k, v in (("cruzamento", 0.50), ("atras", 0.30)):
                        if k in pesos:
                            pesos[k] += v * ek
                    if c != 1 and "conducao" in pesos:
                        pesos["conducao"] += 0.30 * ek
                if est == "defend":
                    for k, v in (("recuo", 0.30), ("lancamento", 0.20)):
                        if k in pesos:
                            pesos[k] += v * ek
                bonus_da_classe(portador.get("classe") or "", pesos, t, c, sobra_frente, q_aqui)
                if 2 in IF and t >= 1:
                    # Fase 2 — o time descobre onde ganha: encara mais no corredor do saldo bom, vira o jogo pro outro se aqui perde
                    lm = ic["lado_max"]
                    aqui_s = max(-lm, min(lm, ic["lado_peso"] * memoria.saldo_lado(lado, c)))
                    for k in ("drible", "conducao"):
                        if k in pesos and c != 1:
                            pesos[k] += aqui_s
                    if "inversao" in pesos:
                        pesos["inversao"] += max(-lm, min(lm, ic["lado_peso"] * (memoria.saldo_lado(lado, 2 - c) - memoria.saldo_lado(lado, c))))
                # OLEFOOT-EPIC-LAYER: a jogada da biblioteca puxa a próxima ação e dá a direção dela (o duelo é o de sempre)
                dire = ""
                if rng_ep is not None:
                    for k in ("enfiada", "lancamento"):
                        if k in pesos:
                            pesos[k] -= ep_cal["freia_costas"]
                    if jog is None and jog_id is None and cell != jog_visto:
                        jog_visto = cell
                        jog = epic_layer.escolher(rng_ep, portador, t, c, bp, transicao, {k: dz(dna_a, k) for k in ("posse", "vertical")}, urg,
                                                  c != 1 and epic_layer.lateral_do_lado(of_tab, c, portador["id"]) is not None, sobra_frente)
                        jog_i = 0
                    if jog is not None:
                        acao_ep, dire = jog.passos[jog_i]
                        if acao_ep in pesos:
                            pesos[acao_ep] = max(pesos[acao_ep], max(pesos.values()) - 0.6) + ep_cal["forca"]
                        elif acao_ep == "atras" and "cruzamento" in pesos:
                            acao_ep = "cruzamento"  # não chegou ao fundo: cruza de onde está
                            pesos["cruzamento"] = max(pesos["cruzamento"], max(pesos.values()) - 0.6) + ep_cal["forca"]
                        elif acao_ep == "drible" and "conducao" in pesos:
                            acao_ep = "conducao"  # sem marcador em cima não há drible: segue com a bola na mesma direção
                            pesos["conducao"] += ep_cal["forca"]
                # softmax com a temperatura DELE (B3): decisão = tático + mentalidade. Peso negativo é chance quase nula
                # (antes, `max(0, w)` dava a uma opção "proibida" a mesma chance de uma neutra).
                decisao = 0.5 * _efetivo(portador, "tatico") + 0.5 * _efetivo(portador, "mentalidade")
                temp = CAL["temperatura"] * max(0.7, min(1.2, BG["temp_a"] - BG["temp_b"] * decisao / 100.0))
                chaves = list(pesos.keys())
                exps = [math.exp(max(-12.0, min(12.0, pesos[k] / temp))) for k in chaves]
                r = rng.random() * sum(exps)
                acc = 0.0
                acao = chaves[-1]
                for k, e in zip(chaves, exps):
                    acc += e
                    if acc >= r:
                        acao = k
                        break
                if jog is not None:
                    if acao == acao_ep:
                        jog_id = jog.id
                        jog_i += 1
                        if jog_i >= len(jog.passos):
                            jog, jog_ok = None, True
                    else:
                        jog, dire = None, ""  # preferiu outra coisa: a jogada morreu

                if bloco_d and acao in ("apoio", "inversao", "recuo"):
                    racha += 1
                    if racha == 3:
                        intel["cerco_rachas"] += 1
                if bloco_d and racha >= 3 and acao == "chute" and _dist_ang(bp)[0] >= 18.0:
                    intel["chutes_de_fora_cerco"] += 1
                cansa(portador, CAL["fad_agir"] * FAT_IM.get(int_a, 1.0))
                posses["acoes"] += 1
                ultimo_recuo = False
                if acao == "passe":
                    segundos += CAL["s_passe"]
                    passes += 1
                    alvo = alvo_do_passe(portador, t, c)
                    receptor = receptor_em(alvo, portador["id"])
                    if receptor is None:
                        alvo = (t, c)
                        receptor = receptor_em(alvo, portador["id"])
                    if CONSTRUCAO and receptor is not None and veio_de is not None and receptor["id"] == veio_de:
                        # C1: não devolve pra quem acabou de passar (o pingue-pongue zag↔zag): outro da mesma célula, se houver
                        outro_r = _pick(rng, [(p, w) for p, w in of_tab[alvo] if p["id"] not in (portador["id"], veio_de) and p.get("role") != "gk"], 1.5)
                        receptor = outro_r or receptor
                    if receptor is None:
                        registrar("conducao", portador, None, cell, bp_=bp)
                        continue
                    ponto = _ponto_em(rng, alvo, bp, (0.08, 0.18) if alvo[0] > t else (0.03, 0.11) if t == 2 else (-0.05, 0.05), 0.20)  # no terço final o passe procura a área
                    if dire == "por_fora":
                        por_fora = epic_layer.lateral_do_lado(of_tab, c, portador["id"])
                        if por_fora is not None:
                            receptor, ponto = por_fora, (min(0.88, bp[0] + 0.09 + 0.04 * rng.random()), 0.09 if c == 0 else 0.91)
                            alvo = _cel(ponto)
                    st_passe = None
                    abriu_cl = 0.0
                    if 9 in IF and alvo == (2, 1) and t >= 1 and receptor is not None and rng_i.random() < ic["corta_luz_p"]:
                        segundo = receptor_em(alvo, receptor["id"])
                        if segundo is not None and segundo is not portador and segundo.get("role") != "gk":
                            # Fase 9 — o corta-luz: o primeiro deixa passar, o zagueiro vai nele, a bola chega no de trás
                            receptor, st_passe, abriu_cl = segundo, "corta_luz", 5.0
                            intel["corta_luz"] += 1
                    sob = next((x["p"] for x in corr if x["t"] == "sobrepor" and x["p"] is not portador), None) if dire != "por_fora" else None
                    if sob is not None and c != 1 and t >= 1 and rng_i.random() < 0.35:
                        # Fase 4 — o lateral que passou por fora recebe na frente (Alaba, Marcelo, Daniel Alves)
                        receptor, ponto = sob, (min(0.88, bp[0] + 0.09 + 0.04 * rng_i.random()), 0.09 if c == 0 else 0.91)
                        alvo = _cel(ponto)
                    if alvo[0] < t:
                        ultimo_recuo = True
                    marc = marcador_em(alvo)
                    circula = CAL["posse_circula"] * dz(dna_a, "posse") + circula_forca if alvo[0] <= t else 0.0
                    if _duelo(rng, base_do_passe(CAL["base_passe"], bp, ponto, portador), _efetivo(portador, "passe") + sk(portador, "passe", alvo[0]) + (abriu if alvo[0] > t else 0.0) + abriu_cl + CAL["espaco_duelo"] * sobra(alvo, t) + circula, linha_de_passe(alvo) + sk(marc, "desarme", 2 - alvo[0]), mando, BG["teto_atras"] if t == 0 else 0.97):
                        registrar("passe", portador, receptor, alvo, e=brecha(alvo, t), bp_=ponto, st=st_passe)
                        if st_passe == "corta_luz" and rng_i.random() < 0.5:
                            livre = True
                        if CONSTRUCAO:
                            veio_de = portador["id"]
                        portador, bp = receptor, ponto
                        livre = False
                    elif marc and pressao_em(alvo) > 0.6 and rng.random() < CAL["falta_no_passe"]:
                        registrar("passe", portador, receptor, alvo, False, e=brecha(alvo, t), bp_=ponto)
                        cansa(marc, CAL["fad_marcar"])
                        bp = ponto
                        falta_sofrida(receptor, marc, alvo, False)
                    else:
                        registrar("passe", portador, receptor, alvo, False, e=brecha(alvo, t), bp_=ponto)
                        cansa(marc, CAL["fad_marcar"])
                        perdeu(marc, portador, alvo, ponto, "passe")
                elif acao == "conducao":
                    segundos += 5
                    ponto = (min(0.93, bp[0] + 0.06 + rng.random() * 0.06),
                             bp[1] + ((0.5 - bp[1]) * 0.25 if t == 2 and c == 1 else (rng.random() - 0.5) * 0.06))
                    if dire and rng_ep is not None:
                        ponto = epic_layer.direcao(dire, bp, ponto[0] - bp[0], rng_ep.random()) or ponto
                    alvo = _cel(ponto)
                    marc = marcador_em(alvo)
                    cansa(portador, CAL["fad_conduzir"] - CAL["fad_agir"])
                    cansa(marc, CAL["fad_marcar"])
                    # B5: o marcador também marca (antes, condução era só velocidade × velocidade)
                    d = (0.7 * _efetivo(marc, "velocidade") + 0.3 * _efetivo(marc, "marcacao")) if marc else 40.0
                    p_falta = p_falta_de(marc) * (BG["falta_na_area"] if _na_area(ponto) else 1.0)  # na área o zagueiro segura o bote (o pênalti custa caro)
                    m_a, m_d = mem_duelo(portador, marc)
                    ganhou_c = _duelo(rng, CAL["base_conducao"] + BG["conducao_livre"] * (1.0 - min(1.8, pressao_em(alvo)) / 1.8), _efetivo(portador, "velocidade") + abriu + sk(portador, "conducao", t) + m_a, d + sk(marc, "desarme", 2 - t) + m_d, mando)
                    if t >= 1:
                        memo(portador, marc, alvo[1], ganhou_c)
                    if ganhou_c:
                        registrar("conducao", portador, None, alvo, bp_=ponto)
                        bp = ponto
                        if marc and rng.random() < p_falta:
                            falta_sofrida(portador, marc, alvo, False, "carrinho" if rng.random() < 0.35 else "desarme")
                    elif marc and rng.random() < p_falta * CAL["falta_duelo_perdido"]:
                        registrar("conducao", portador, None, alvo, False, bp_=ponto)
                        bp = ponto
                        falta_sofrida(portador, marc, alvo, False, "carrinho" if rng.random() < 0.5 else "desarme")
                    else:
                        registrar("conducao", portador, None, alvo, False, bp_=ponto)
                        perdeu(marc, portador, alvo, ponto, "conducao")
                        if 7 in IF and _na_area(ponto) and rng_i.random() < ic["simula_p"] * (1.6 if portador.get("classe") == "ponta_driblador" else 1.0) * (1.4 - portador.get("fair_play", 70) / 100.0):
                            simulacao(portador)
                elif acao == "drible":
                    segundos += 4
                    marc = marcador_em(cell)
                    cansa(portador, CAL["fad_conduzir"] - CAL["fad_agir"])
                    cansa(marc, CAL["fad_marcar"])
                    d = (_efetivo(marc, "marcacao") + _efetivo(marc, "fisico") / 4.0) if marc else 45.0
                    p_falta = p_falta_de(marc) * (BG["falta_na_area"] if na_area else 1.0)
                    ponto = (min(0.94, bp[0] + 0.03 + rng.random() * 0.05), bp[1] + ((0.5 - bp[1]) * 0.2 if t == 2 else (rng.random() - 0.5) * 0.08))
                    if dire and rng_ep is not None:
                        ponto = epic_layer.direcao(dire, bp, ponto[0] - bp[0], rng_ep.random()) or ponto
                    m_a, m_d = mem_duelo(portador, marc)
                    ganhou_d = _duelo(rng, CAL["base_drible"], _efetivo(portador, "drible") + _efetivo(portador, "velocidade") / 4.0 + sk(portador, "drible", t) + m_a, d + sk(marc, "desarme", 2 - t) + m_d, mando)
                    memo(portador, marc, c, ganhou_d)
                    if ganhou_d:
                        alvo = _cel(ponto)
                        registrar("drible", portador, marc, alvo, bp_=ponto)
                        bp = ponto
                        if marc and rng.random() < p_falta:
                            falta_sofrida(portador, marc, alvo, True, "carrinho" if rng.random() < 0.5 else "desarme")
                            continue
                        if t == 2:
                            livre = True
                    elif marc and rng.random() < p_falta * CAL["falta_duelo_perdido"]:
                        registrar("drible", portador, marc, cell, False, bp_=bp)
                        falta_sofrida(portador, marc, cell, False, "carrinho" if rng.random() < 0.5 else "desarme")
                    else:
                        registrar("drible", portador, marc, cell, False, bp_=bp)
                        perdeu(marc, portador, cell, bp, "drible")
                        if 7 in IF and na_area and rng_i.random() < ic["simula_p"] * (1.6 if portador.get("classe") == "ponta_driblador" else 1.0) * (1.4 - portador.get("fair_play", 70) / 100.0):
                            simulacao(portador)
                elif acao in ("lancamento", "inversao"):
                    segundos += 6
                    if acao == "inversao":
                        alvo = (t, 2 - c)
                        ponto = (max(_faixa_prof(t)[0], min(_faixa_prof(t)[1], bp[0] + (rng.random() - 0.3) * 0.08)), 0.12 if c == 2 else 0.88)
                        base = BG["base_inversao"]
                    else:
                        alvo = (min(2, t + 2), c if rng.random() < 0.6 else rng.choice([0, 1, 2])) if t == 0 else (2, c if rng.random() < 0.6 else rng.choice([0, 1, 2]))
                        ponto = _ponto_em(rng, alvo, bp, (0.25, 0.40), 0.25)
                        base = base_do_passe(CAL["base_lancamento"] + BG["lanc_k"], bp, ponto, portador)
                    receptor = receptor_em(alvo, portador["id"])
                    if receptor is None:
                        alvo = (min(2, t + 1), c)
                        ponto = _ponto_em(rng, alvo, bp, (0.12, 0.25), 0.15)
                        receptor = receptor_em(alvo, portador["id"])
                    if receptor is None:
                        registrar("conducao", portador, None, cell, bp_=bp)
                        continue
                    marc = marcador_em(alvo)
                    d = (0.4 * _efetivo(marc, "marcacao") + 0.6 * _efetivo(marc, "tatico")) if marc else 35.0
                    if _duelo(rng, base, _efetivo(portador, "passe") + _efetivo(portador, "tatico") / 4.0 - 10.0 + sk(portador, "lancamento", t), d, mando):
                        registrar("lancamento", portador, receptor, alvo, bp_=ponto, st="inversao" if acao == "inversao" else None)
                        portador, bp = receptor, ponto
                        passes += 1
                    else:
                        registrar("lancamento", portador, receptor, alvo, False, bp_=ponto, st="inversao" if acao == "inversao" else None)
                        cansa(marc, CAL["fad_marcar"])
                        perdeu(marc, portador, alvo, ponto, acao)
                elif acao == "enfiada":
                    # A bola nas costas da linha: o atacante que ataca o espaço (velocidade) contra a linha (tático).
                    segundos += 4
                    passes += 1
                    cands = [(p, w * (0.4 + _efetivo(p, "velocidade") / 100.0) * (1.8 if p.get("classe") == "velocista" else 1.0) * (2.5 if corrida_de(p) == "infiltra" else 1.0))
                             for cc in (0, 1, 2) for p, w in of_tab[(2, cc)] if p.get("role") in ("attack", "mid") and p["id"] != portador["id"]]
                    receptor = _pick(rng, cands, 1.5)
                    if receptor is None:
                        registrar("conducao", portador, None, cell, bp_=bp)
                        continue
                    ponto = (0.86 + rng.random() * 0.06, 0.36 + rng.random() * 0.28)
                    alvo = _cel(ponto)
                    marc = marcador_em(alvo)
                    a_enf = 0.6 * _efetivo(portador, "passe") + 0.25 * _efetivo(portador, "tatico") + 0.15 * _efetivo(receptor, "velocidade") + sk(portador, "lancamento", t) + abriu
                    if corrida_de(receptor) == "infiltra":
                        a_enf += ic["infiltra_bonus"]  # Fase 4 — ele já vinha correndo nas costas
                    d_enf = 0.6 * linha_de_passe((2, 1)) + 0.4 * ((0.5 * _efetivo(marc, "tatico") + 0.5 * _efetivo(marc, "velocidade")) if marc else 45.0)
                    if _duelo(rng, BG["base_enfiada"] + 0.04 * max(0.0, sobra((2, 1), t)), a_enf, d_enf, mando):
                        registrar("passe", portador, receptor, alvo, e=1, bp_=ponto, st="enfiada")
                        portador, bp = receptor, ponto
                        livre = True  # rompeu a linha: cara a cara
                        if 5 in IF and gk_deles is not None and rng_i.random() < ic["gk_sai"] * (0.6 + gk_attr / 150.0):
                            # Fase 5 — o goleiro sai nos pés (ter Stegen, Martínez): ou fica com a bola, ou é driblado
                            intel["gk_sai"] += 1
                            segundos += 2.0
                            if _duelo(rng_i, 0.52, gk_attr, 0.5 * _efetivo(portador, "drible") + 0.5 * _efetivo(portador, "velocidade"), -mando):
                                intel["gk_sai_ganha"] += 1
                                registrar("conducao", portador, None, alvo, False, bp_=ponto)
                                acoes[-1]["r"], acoes[-1]["c"] = gk_deles, "goleiro_sai"
                                fim = "defesa"
                                continue
                            intel["gk_driblado"] += 1
                            dr = (min(0.96, ponto[0] + 0.04), ponto[1] + (0.08 if ponto[1] < 0.5 else -0.08))
                            registrar("drible", portador, gk_deles, _cel(dr), bp_=dr, st="goleiro")
                            bp = dr
                            gk_vazio[0] = True
                            segundos += 2.0
                            chutar(portador, "chute")
                            continue
                    else:
                        registrar("passe", portador, receptor, alvo, False, e=1, bp_=ponto, st="enfiada")
                        cansa(marc, CAL["fad_marcar"])
                        perdeu(marc, portador, alvo, ponto, "passe")
                        fim_info["como"] = acoes[-1]["c"] = "intercepta"
                        if rng.random() < 0.30:
                            fim_info["impedimento"] = True
                elif acao == "atras":
                    # Da linha de fundo, o passe pra trás na marca do pênalti: quem chega de frente chuta livre.
                    segundos += 3
                    passes += 1
                    receptor = receptor_em((2, 1), portador["id"])
                    if receptor is None:
                        registrar("conducao", portador, None, cell, bp_=bp)
                        continue
                    ponto = (0.86 + rng.random() * 0.03, 0.42 + rng.random() * 0.16)
                    marc = marcador_em((2, 1))
                    if _duelo(rng, BG["base_atras"], _efetivo(portador, "passe") + 0.3 * _efetivo(portador, "tatico") - 18.0, 0.8 * linha_de_passe((2, 1)), mando):
                        registrar("passe", portador, receptor, (2, 1), e=1, bp_=ponto, st="atras")
                        portador, bp = receptor, ponto
                        livre = True
                    else:
                        registrar("passe", portador, receptor, (2, 1), False, bp_=ponto, st="atras")
                        perdeu(marc, portador, (2, 1), ponto, "passe")
                elif acao == "cruzamento":
                    segundos += 5
                    rec_r = None
                    if 9 in IF and bp[0] >= ic["rasteiro_prof"]:
                        # Fase 9 — da linha de fundo, o cruzamento RASTEIRO pra quem chega (o gol do Racing, o 2º do Barça no PSG)
                        armar_corridas(c)
                        cands_r = [(p, w * (0.5 + _efetivo(p, "finalizacao") / 100.0) * (2.0 if corrida_de(p) else 1.0)) for p, w in of_tab[(2, 1)] if p is not portador and p.get("role") != "gk"]
                        rec_r = _pick(rng_i, cands_r, 1.3) if rng_i.random() < ic["rasteiro_p"] else None
                    if rec_r is not None:
                        intel["rasteiros"] += 1
                        # (na marca do pênalti, com a zaga em volta — não na pequena área: o chute de 6 m dava goleada)
                        ponto = (0.83 + rng_i.random() * 0.05, 0.40 + rng_i.random() * 0.20)
                        marc = marcador_em((2, 1))
                        if _duelo(rng, ic["base_rasteiro"], _efetivo(portador, "passe") + (ic["sobrepor_cruz"] if corrida_de(portador) == "sobrepor" else 0.0), linha_de_passe((2, 1)), mando):
                            intel["rasteiros_ok"] += 1
                            registrar("cruzamento", portador, rec_r, (2, c), e=1, bp_=ponto, st="rasteiro")
                            portador, bp = rec_r, ponto
                            segundos += 1.0
                            chutar(rec_r, "chute")
                        else:
                            registrar("cruzamento", portador, rec_r, (2, c), False, bp_=ponto, st="rasteiro")
                            if 1 in IF and rng_i.random() < ic["sobra_corte"]:
                                q_af = disputa_sobra((0.72 + rng_i.random() * 0.08, 0.5 + (rng_i.random() - 0.5) * 0.4), "corte", "continua")
                                if fim != "sobra":
                                    perdeu(q_af or marc, portador, (2, 1), ponto, "passe")
                            else:
                                perdeu(marc, portador, (2, 1), ponto, "passe")
                    else:
                        cabecear(portador, "cruzamento", cell, None)
                    if fim is None:
                        fim = "perda"
                elif acao == "chute":
                    segundos += 3
                    chutar(portador, "chute")
                elif acao == "apoio":
                    # Toque curto pro companheiro da mesma faixa: não avança, roda a bola e mexe a defesa.
                    segundos += CAL["s_apoio"]
                    passes += 1
                    apoios += 1
                    passo -= 1
                    receptor = receptor_em(cell, portador["id"])
                    if receptor is not None and veio_de is not None and receptor["id"] == veio_de:
                        outro_r = _pick(rng, [(p, w) for p, w in of_tab[cell] if p["id"] not in (portador["id"], veio_de) and p.get("role") != "gk"], 1.5)
                        receptor = outro_r or receptor
                    if receptor is None or receptor.get("role") == "gk":
                        registrar("conducao", portador, None, cell, bp_=bp)
                        continue
                    ponto = _ponto_em(rng, cell, bp, (-0.04, 0.05), 0.15)
                    if math.hypot((ponto[0] - bp[0]) * C, (ponto[1] - bp[1]) * L) < 6.0:
                        (z0, z1) = _faixa_z(c)
                        ponto = (ponto[0], max(z0, min(z1, bp[1] + (0.12 if bp[1] < 0.5 else -0.12))))
                    marc = marcador_em(cell)
                    circula = CAL["posse_circula"] * dz(dna_a, "posse") + circula_forca
                    if _duelo(rng, CAL["base_apoio"] + BG["passe_t"][t] + (BG["passe_de_tras"] if t == 0 else 0.0) - BG["passe_press_k"] * (press_zona(t) / (BG["bote_t0"], BG["bote_t1"], BG["bote_t2"])[t] - 1.0),
                              _efetivo(portador, "passe") + circula, 0.8 * linha_de_passe(cell), mando, BG["teto_atras"] if t == 0 else 0.97):
                        registrar("passe", portador, receptor, cell, e=brecha(cell, t), bp_=ponto, st="apoio")
                        veio_de = portador["id"]
                        portador, bp = receptor, ponto
                        livre = False
                        trocas += 1
                        terco_max = max(terco_max, cell[0])
                        continue  # (o `continue` preserva `trocas`)
                    registrar("passe", portador, receptor, cell, False, bp_=ponto, st="apoio")
                    cansa(marc, CAL["fad_marcar"])
                    perdeu(marc, portador, cell, ponto, "apoio")
                elif acao == "tabela":
                    segundos += 5
                    posses["acoes"] += 1
                    parede = receptor_em(cell, portador["id"])
                    if parede is None or parede.get("role") == "gk":
                        registrar("conducao", portador, None, cell, bp_=bp)
                        continue
                    marc = marcador_em(cell)
                    cansa(marc, CAL["fad_marcar"])
                    d = (0.6 * _efetivo(marc, "marcacao") + 0.4 * _efetivo(marc, "tatico")) if marc else 40.0
                    a_tab = (_efetivo(portador, "passe") + _efetivo(parede, "passe")) / 2.0 + _efetivo(portador, "tatico") / 4.0 - 8.0
                    a_tab = d + 0.6 * (a_tab - d) + abriu
                    parede_bp = _ponto_em(rng, cell, bp, (0.0, 0.05), 0.15)
                    registrar("passe", portador, parede, cell, bp_=parede_bp, st="tabela")
                    passes += 1
                    volta = (min(0.93, bp[0] + 0.06 + rng.random() * 0.06), bp[1] + (rng.random() - 0.5) * 0.08)
                    if _duelo(rng, CAL["base_tabela"], a_tab, d, mando):
                        registrar("passe", parede, portador, _cel(volta), bp_=volta, st="tabela")
                        passes += 1
                        bp = volta
                        if t == 2:
                            livre = True
                    elif marc and rng.random() < p_falta_de(marc) * CAL["falta_duelo_perdido"]:
                        registrar("passe", parede, portador, cell, False, bp_=volta, st="tabela")
                        falta_sofrida(portador, marc, cell, False)
                    else:
                        registrar("passe", parede, portador, cell, False, bp_=volta, st="tabela")
                        perdeu(marc, parede, cell, volta, "tabela")
                elif acao == "recuo_gk":
                    segundos += 3
                    passes += 1
                    passo -= 1
                    gk_tocou = True
                    gk = goleiro(lado)
                    ponto = (0.05 + rng.random() * 0.03, 0.44 + rng.random() * 0.12)
                    registrar("passe", portador, gk, (0, 1), bp_=ponto, st="recuo")
                    veio_de = portador["id"]
                    portador, bp = gk, ponto  # type: ignore[assignment]
                    livre = False
                    ultimo_recuo = True
                elif acao == "recuo":
                    segundos += 4
                    alvo = (t - 1, c if rng.random() < 0.5 else 1)
                    receptor = receptor_em(alvo, portador["id"])
                    if CONSTRUCAO and receptor is not None and veio_de is not None and receptor["id"] == veio_de:
                        outro_r = _pick(rng, [(p, w) for p, w in of_tab[alvo] if p["id"] not in (portador["id"], veio_de) and p.get("role") != "gk"], 1.5)
                        receptor = outro_r or receptor
                    if receptor is None:
                        registrar("conducao", portador, None, cell, bp_=bp)
                        continue
                    p_hi = _faixa_prof(alvo[0])[1]
                    ponto = _ponto_em(rng, alvo, (min(bp[0], p_hi), bp[1]), (-0.12, -0.02), 0.15)
                    registrar("passe", portador, receptor, alvo, bp_=ponto, st="recuo")
                    if CONSTRUCAO:
                        veio_de = portador["id"]
                    portador, bp = receptor, ponto
                    livre = False
                    passes += 1
                    ultimo_recuo = True
                trocas = 0
                cell = _cel(bp)
                terco_max = max(terco_max, cell[0])
            if fim is None:
                fim = "continua"

            # ── eventos de atmosfera: escanteio sem finalização, contra-ataque, construção ──
            # (com o minuto inteiro, só os eventos DESTA posse: a do rival no mesmo minuto não apaga a atmosfera desta)
            teve_evento = any(e["minute"] == minute and e["actor_side"] == lado and not e.get("_cartao")
                              for e in (events[ev_da_posse:] if minuto_inteiro else events))
            if not teve_evento and terco_max == 2 and fim not in ("gol", "defesa"):
                contra = roubou and tipo_inicio == "roubada" and proximo["cell"][0] >= 1 and passo <= 3
                if tipo_inicio == "escanteio" and any(a["t"] == "escanteio" for a in acoes):
                    base = "corner"
                elif contra and rng.random() < CAL["p_counter"]:
                    base = "counter"
                elif len(acoes) >= 3 and rng.random() < CAL["p_buildup"]:
                    base = "buildup"
                else:
                    base = None
                if base:
                    autor = portador
                    if base == "corner":
                        cobranca = next(a for a in acoes if a["t"] == "escanteio")
                        autor = cobranca["para"] or cobranca["de"]
                    else:
                        for a in reversed(acoes):
                            if a["t"] not in ("falta", "desvio"):
                                autor = a["de"]
                                break
                    canal = "bola_parada" if base == "corner" else ("corredor_esquerdo" if cell[1] == 0 else "corredor_direito" if cell[1] == 2 else ("criacao" if passes >= 3 else "ataque_central"))
                    kind = f"{base}_{lado}"
                    id_stats[lado]["chances_created"] += 1
                    tier = classify_event_weight(kind, minute, home_score, away_score, 0.0)
                    edge = matrices[lado][canal]["edge"]
                    events.append({
                        "minute": minute, "kind": kind, "actor_id": autor["id"], "actor_name": autor["name"], "actor_side": lado,
                        "xg": 0, "weight_tier": tier, "zone": "att", "channel": canal, "reason": channel_reason(canal, edge, False),
                        "text": event_text(kind, autor["name"], "att", minute, 0, tier), "_acoes": list(acoes), "_corner_sem_cobranca": base == "corner",
                    })

            events.extend(cartoes_do_minuto)

            def em_campo(a: Dict[str, Any], lado_a: str) -> bool:
                """A ação ainda vale na cadeia da próxima posse? (ninguém expulso em `de`/`para`)."""
                outro_a = "away" if lado_a == "home" else "home"
                lado_de = outro_a if a["t"] in ("falta", "desvio") else lado_a
                lado_para = outro_a if a["t"] in ("drible", "desarme", "falta") else lado_a
                if a["t"] == "falta":
                    lado_para = lado_a
                if a["de"]["id"] in fora[lado_de]:
                    return False
                return a["para"] is None or a["para"]["id"] not in fora[lado_para]

            # ── a próxima posse ──────────────────────────────────────────────────
            if fim == "gol":
                proximo = {"lado": outro, "cell": (1, 1), "tipo": "saida", "roubou": False, "origem": [], "recuperador": None, "bp": (0.5, 0.5)}
            elif fim == "defesa":
                proximo = {"lado": outro, "cell": (0, 1), "tipo": "tiro_meta", "roubou": False, "origem": [], "recuperador": None, "bp": (0.05, 0.5)}
            elif fim == "fora":
                proximo = {"lado": outro, "cell": (0, 1), "tipo": "tiro_meta", "roubou": False, "origem": [], "recuperador": None, "bp": (0.05, 0.5)}
            elif fim == "escanteio":
                # A jogada que deu o escanteio, só o que aconteceu perto da área (um passe lá
                # atrás faria o time inteiro correr pra longe da bandeirinha antes da cobrança).
                ultimas = [a for a in acoes if a["t"] in ("conducao", "cruzamento", "passe", "drible") and a["cell"][0] == 2 and em_campo(a, lado)][-2:]
                if tipo_inicio == "escanteio":
                    ultimas = []  # escanteio em cima de escanteio: a bola saiu de novo, a cadeia começa no desvio
                elif not ultimas:
                    quem_levou = next((a["de"] for a in reversed(acoes) if a["t"] not in ("falta", "desvio", "escanteio") and a["de"]["id"] not in fora[lado]), portador)
                    ultimas = [{"t": "conducao", "de": quem_levou, "para": None, "cell": (2, cell[1] if cell[0] == 2 else 1), "ok": True, "prof": 0.80, "zr": None}]
                quem = fim_info.get("recuperador") or marcador_em(cell)
                zr_canto = fim_info.get("zr_canto")
                if zr_canto is None:
                    zr_canto = 0.0 if cell[1] == 0 else 1.0 if cell[1] == 2 else (0.0 if rng.random() < 0.5 else 1.0)
                desvio = ([{"t": "desvio", "de": quem, "para": None, "cell": (2, 1), "ok": False, "prof": 1.0, "zr": zr_canto}]
                          if quem and quem["id"] not in fora[outro] else [])
                canto = (2, 0 if zr_canto < 0.5 else 2)
                proximo = {"lado": lado, "cell": canto, "tipo": "escanteio", "roubou": False, "origem": ultimas + desvio, "recuperador": None}
            elif fim == "falta":
                origem = [a for a in acoes if a["t"] in ("conducao", "drible", "falta") and em_campo(a, lado)][-2:]
                fbp = fim_info.get("bp") or bp
                proximo = {"lado": lado, "cell": _cel(fbp), "tipo": "falta", "roubou": False, "origem": origem, "recuperador": None, "bp": fbp}
            elif fim == "sobra":  # INTELIGÊNCIA fase 1: o ataque ficou com a segunda bola — a posse segue dali, sem parar o jogo
                sbp = fim_info["bp"]
                proximo = {"lado": lado, "cell": _cel(sbp), "tipo": "sobra", "roubou": False, "origem": [a for a in acoes if em_campo(a, lado)][-3:], "recuperador": None,
                           "com": fim_info["sobra_com"], "bp": sbp, "sb": fim_info.get("sobra_tipo")}
            elif fim == "perda":
                onde = tuple(fim_info.get("cell", cell))
                pbp = fim_info.get("bp") or bp
                ebp = (round(1.0 - pbp[0], 4), round(1.0 - pbp[1], 4))  # B1: o lugar da bola, no campo de quem roubou
                onde = _cel(pbp)
                rec = fim_info.get("recuperador")
                ultima = acoes[-1] if acoes else None
                errou_bola = ultima is not None and not ultima["ok"] and ultima["t"] in ("passe", "lancamento")
                # FASE 2 — o reinício que aconteceu: o lançamento que pega o atacante adiantado
                # é IMPEDIMENTO (falta pra defesa, lá atrás); a bola errada pela lateral é LATERAL.
                if fim_info.get("impedimento") or (errou_bola and ultima["t"] == "lancamento" and onde[0] == 2 and rng.random() < CAL["p_impedimento"]):
                    ibp = (0.15, ebp[1])
                    proximo = {"lado": outro, "cell": _cel(ibp), "tipo": "impedimento", "roubou": False, "origem": [], "recuperador": None, "bp": ibp}
                    fim = "impedimento"
                elif errou_bola and onde[1] != 1 and rng.random() < CAL["p_lateral"]:
                    lbp = (ebp[0], 0.02 if ebp[1] < 0.5 else 0.98)
                    proximo = {"lado": outro, "cell": _cel(lbp), "tipo": "lateral", "roubou": False, "origem": [], "recuperador": None, "bp": lbp}
                    fim = "lateral"
                else:
                    proximo = {"lado": outro, "cell": _cel(ebp), "tipo": "roubada", "roubou": True, "origem": [], "recuperador": rec, "vitima": fim_info.get("vitima"),
                               "bp": ebp, "como": fim_info.get("como") or "desarme",
                               # Fase 8 — a defesa de quem perdeu estava lá na frente (zagueiros na bola parada, o abafa do fim)
                               "exposto": 8 in IF and ebp[0] <= 0.45 and tipo_inicio in ("escanteio", "falta") and rng_i.random() < ic["exposto_bola_parada"]}
                    id_stats[outro]["recoveries"] += 1
                    if ebp[0] >= 0.62:  # roubada no terço de ataque (os 40 m finais)
                        id_stats[outro]["high_recoveries"] += 1
            else:  # continua: a mesma bola, nos mesmos pés, no minuto seguinte
                proximo = {"lado": lado, "cell": _cel(bp), "tipo": "normal", "roubou": False, "origem": [], "recuperador": None, "com": portador, "bp": bp}

            # FASE 2 — a posse inteira, pro campo encenar o que aconteceu de verdade. Etapa 3: com o minuto inteiro,
            # `k` (a posse no minuto) e `t0`/`t1` (segundos de jogo, absolutos) — o campo toca as posses na hora delas.
            bruta: Dict[str, Any] = {"m": minute, "k": k_posse, "lado": lado, "acoes": acoes[herdadas:], "origem": acoes[:herdadas], "fim": fim_info.get("fim_saida", "continua") if fim == "sobra" else fim,
                                     "inicio": tipo_inicio, "portador": portador, "cell": cell, "reinicio": proximo["tipo"],
                                     "ep": jog_id, "epok": jog_ok, "sb": proximo_antes.get("sb") if tipo_inicio == "sobra" else None,
                                     "corr": [{"id": x["p"]["id"], "t": x["t"]} for x in corr] or None,
                                     # Etapa 2: a fase de cada time no começo da posse (quem ataca, quem defende) — o campo lê
                                     "fase": [fase_com_bola(cell_inicio[0], roubou, 1), fase_sem_bola(roubou, 1, estilo_de[outro], dna_d, int_d)]}
            if minuto_inteiro:
                bruta["t0"] = round((minute - 1) * 60.0 + relogio, 1)
                bruta["t1"] = round((minute - 1) * 60.0 + relogio + segundos, 1)
                posse_s[lado] += segundos
                for e in events[ev_da_posse:]:
                    e["_k"] = k_posse
            if corr:  # INTELIGÊNCIA fase 4: o lance da posse leva as corridas sem bola (o campo encena quem ataca o espaço)
                for e in events[ev_da_posse:]:
                    e["_corr"] = bruta["corr"]
            jogadas_brutas.append(bruta)
            do_minuto.append({"lado": lado, "outro": outro, "dna_a": dna_a, "dna_d": dna_d, "int_a": int_a, "casa": casa,
                              "terco_max": terco_max, "roubou": roubou, "segundos": segundos,
                              "carregou": (acoes[0]["de"] if acoes else portador)["id"]})
            if not minuto_inteiro:
                break
            # O relógio do minuto: a posse e a bola parada que vem depois dela. O gol come o resto do minuto (comemoração
            # e saída); a bola parada que passa do minuto empurra o começo do seguinte (`atraso`).
            if fim == "gol":
                break
            cera = 0.0
            if 3 in IF and proximo["tipo"] in ("tiro_meta", "lateral", "falta", "escanteio", "impedimento"):
                # Fase 3 — a cera: quem ganha no fim demora em cada reinício (o Racing de 1992, a Argentina nos acréscimos)
                gd_p = (home_score - away_score) * (1 if proximo["lado"] == "home" else -1)
                if inteligencia.estado(gd_p, minute) == "ganhando":
                    cera = ic["cera_s"]
                    intel["cera_s"] += cera
            relogio += segundos + BOLA_PARADA_S.get(proximo["tipo"], 0.0) + cera
            if relogio >= 60.0:
                atraso = relogio - 60.0
                break
            if 60.0 - relogio < MIN_POSSE_S:
                break

        # LESÃO (Fase 1b): rara, só a casa (o adversário não tem banco), mais provável
        # em quem está cansado — e o lesionado SAI DO MAPA: o time joga com um a menos
        # até o replan da substituição trazer quem entra. Goleiro não se machuca aqui.
        # 25/11: era 1,2% fixo por minuto = 0,53 lesão por partida (40% das partidas com lesão, 11% com duas ou
        # mais), e cada uma para o jogo. Agora a chance cresce com o cansaço do time e só há UMA por plano.
        linha = [p for p in home_lineup if p["id"] not in fora["home"] and p.get("role") != "gk"]
        cansados = [p for p in linha if p["fatigue"] > 55]
        rng = rng_minuto  # a lesão e o analista sorteiam no dado do minuto, depois da 1ª posse (como sempre)
        sorteio_lesao = rng.random()  # sorteado todo minuto (mantém a sequência dos dados)
        p_lesao = CAL["lesao_base"] + CAL["lesao_cansaco"] * (len(cansados) / max(1, len(linha)))
        casa_com_bola = any(d["lado"] == "home" for d in do_minuto)
        if sorteio_lesao < p_lesao and casa_com_bola and linha and not lesao_no_plano:
            lesao_no_plano = True
            inj_actor = rng.choice(cansados or linha)
            fora["home"].add(inj_actor["id"])
            # A próxima posse já estava montada: o lesionado sai dela também.
            fora_id = inj_actor["id"]
            for chave in ("com", "recuperador", "vitima"):
                if (proximo.get(chave) or {}).get("id") == fora_id:
                    proximo[chave] = None
            if proximo.get("origem"):
                proximo["origem"] = [a for a in proximo["origem"]
                                     if a["de"]["id"] != fora_id and (a["para"] is None or a["para"]["id"] != fora_id)]
            tier = classify_event_weight("injury_home", minute, home_score, away_score, 0.0)
            events.append({
                "minute": minute, "kind": "injury_home", "actor_id": inj_actor["id"], "actor_side": "home", "xg": 0,
                "weight_tier": tier, "zone": "mid", "text": event_text("injury_home", inj_actor["name"], "mid", minute, 0, tier),
            })

        # Fôlego do minuto (todo mundo corre) + pressão alta cobra de quem pressiona.
        for side in ("home", "away"):
            taxa = fatigue_rate(side)
            for p in lineups[side]:
                if p["id"] in fora[side]:
                    continue
                p["fatigue"] = min(100.0, p["fatigue"] + taxa)
        # (uma vez por minuto pra cada time que defendeu nele: 2 posses sem a bola não cobram a pressão 2 vezes)
        cobrou: Set[str] = set()
        for d in do_minuto:
            if d["outro"] in cobrou:
                continue
            cobrou.add(d["outro"])
            if dz(d["dna_d"], "pressao") > 0.05:
                for p in lineups[d["outro"]]:
                    if p.get("role") in ("mid", "attack") and p["id"] not in fora[d["outro"]]:
                        p["fatigue"] = min(100.0, p["fatigue"] + CAL["fad_pressao_alta"])

        # Fluxo do minuto: quem teve a bola, em que terço, se roubou, quem carregou. Com o minuto inteiro, a posse
        # mais longa do minuto (o fluxo é um por minuto; as posses estão em `jogadas`).
        dono = max(do_minuto, key=lambda d: d["segundos"]) if len(do_minuto) > 1 else do_minuto[0]
        fluxo.append([minute, "h" if dono["lado"] == "home" else "a", ("def", "mid", "att")[dono["terco_max"]], 1 if dono["roubou"] else 0, dono["carregou"]])
        if minuto_inteiro:
            for e in events[ev_do_minuto:]:
                e.setdefault("_k", len(do_minuto) - 1 if e["kind"] == "injury_home" else 0)
        if minute % 5 == 0 or minute == 90:
            folego.append([minute, {p["id"]: int(round(p["fatigue"])) for p in home_lineup + away_lineup}])

        # ── pressão e momento (mesma mecânica do motor antigo) ──────────────
        pressure["home"] *= 0.90
        pressure["away"] *= 0.90
        # (o momento é DO MINUTO: cada time que atacou nele soma uma vez, pelo terço mais alto a que chegou)
        atacou: Dict[str, Dict[str, Any]] = {}
        for d in do_minuto:
            if d["lado"] not in atacou or d["terco_max"] > atacou[d["lado"]]["terco_max"]:
                atacou[d["lado"]] = d
        for d in atacou.values():
            lado_m, casa_m, dna_m = d["lado"], d["casa"], d["dna_a"]
            side_imul = INTENSITY_MUL.get(d["int_a"], 1.0) * (1 + dz(dna_m, "intensidade") * 0.4 + dz(dna_m, "vertical") * 0.2)
            build = 8.5 if d["terco_max"] == 2 else 2.6 if d["terco_max"] == 1 else 0.0
            if build > 0:
                edge_a = home_atk_edge if casa_m else away_atk_edge
                glob = home_global if casa_m else away_global * away_suppress
                pressure[lado_m] = min(100.0, pressure[lado_m] + build * side_imul * (1 + edge_a * 0.8) * (1 + (strength_eff(lado_m) - 70) / 130) * glob)
        momentum_shock *= 0.90
        man_down_bias = (sent_off["away"] - sent_off["home"]) * 13.0
        if minute >= 60:
            hf = sum(p["fatigue"] for p in home_lineup) / max(1, len(home_lineup))
            af = sum(p["fatigue"] for p in away_lineup) / max(1, len(away_lineup))
            fatigue_bias = (af - hf) * 0.5 * ((minute - 60) / 30.0)
        else:
            fatigue_bias = 0.0
        target = max(8.0, min(92.0, 50.0 + (pressure["home"] - pressure["away"]) * 0.5 + base_tilt + momentum_shock + man_down_bias + fatigue_bias))
        momentum_home += (target - momentum_home) * 0.24
        momentum_home = max(5.0, min(95.0, momentum_home))
        momentum_curve.append(round(momentum_home, 1))

        if minute in beat_minutes:
            analyst_beats.append(build_beat(
                rng=rng, minute=minute, half=1 if minute <= 45 else 2, home_matrix=home_matrix, away_matrix=away_matrix,
                home_short=input_data.get("home_short", "HOM"), away_short=input_data.get("away_short", "AWA"),
                momentum_curve=momentum_curve, home_score=home_score, away_score=away_score,
            ))

    # ── POSSE ENCADEADA (26/11): um ponto por ação, a partida inteira em ordem ──────
    # Cada posse começa onde a anterior acabou (roubada, falta, lateral, a mesma bola); saída de bola, tiro
    # de meta e impedimento recomeçam do lugar da regra. A cadeia do lance e a posse do minuto usam os
    # MESMOS pontos — o campo não sorteia o lance de novo.
    pontos: Dict[int, Tuple[float, float]] = {}
    # (Etapa 3: a posse é (minuto, k) — com a chave desligada, k = 0 sempre e as chaves dão no mesmo)
    antes_da_posse: Dict[Tuple[int, int], Optional[Tuple[float, float]]] = {}
    posse_do_minuto: Dict[Tuple[int, int], List[Dict[str, Any]]] = {}
    if not sem_cadeia:
        ant_abs: Optional[Tuple[float, float]] = None
        for j in jogadas_brutas:
            if j["inicio"] in ("saida", "tiro_meta", "impedimento"):
                ant_abs = None
            mk = (j["m"], j["k"])
            antes_da_posse[mk] = ant_abs
            seq = list(j.get("origem") or []) + list(j["acoes"])
            posse_do_minuto[mk] = seq
            ant_abs = _pontuar(seq, _Lado(j["lado"]), _rng(f"{seed}|jogada|{j['m']}" + (f"|{j['k']}" if j["k"] else "")), ant_abs, pontos)
            if not seq and j.get("portador") is not None:
                ant_abs = _Lado(j["lado"]).ponto(PROF[j["cell"][0]], ZREL[j["cell"][1]])

    def do_jogo(a: Dict[str, Any], minuto: Tuple[int, int]) -> None:
        """Ação montada à parte (cadeia de cartão, pênalti): o ponto da MESMA ação na posse do minuto."""
        if id(a) in pontos:
            return
        chave = (a["t"], a["de"]["id"], a["para"]["id"] if a["para"] else None)
        for b in posse_do_minuto.get(minuto, []):
            if (b["t"], b["de"]["id"], b["para"]["id"] if b["para"] else None) == chave and id(b) in pontos:
                pontos[id(a)] = pontos[id(b)]
                return

    # ── cadeias (a posse de verdade), em metros ──────────────────────────────
    for ev in events:
        acs = ev.pop("_acoes", None)
        cartao = ev.pop("_cartao", False)
        corner_sem = ev.pop("_corner_sem_cobranca", False)
        ev.pop("_roubada_anexada", None)
        k_ev = ev.pop("_k", 0)
        corr_ev = ev.pop("_corr", None)
        if minuto_inteiro:
            ev["k"] = k_ev  # Etapa 3: a posse do minuto em que o lance aconteceu (jogadas[].k)
        if sem_cadeia or acs is None:
            continue
        mk_ev = (ev["minute"], k_ev)
        rng_c = _rng(f"{seed}|cadeia|{ev['minute']}|{ev['kind']}" + (f"|{k_ev}" if k_ev else ""))
        lado_ev = ev["actor_side"]
        outro_ev = "away" if lado_ev == "home" else "home"
        geo = _Lado(outro_ev if cartao else lado_ev)
        base = ev["kind"].rsplit("_", 1)[0]
        finaliza = base in ("goal", "shot", "chance", "save", "woodwork", "penalty")
        completas = list(acs)
        # Comprimento: as últimas ações antes da finalização (gol = 3–6 ações).
        # ETAPA 3.2 — O LANCE NASCE DA BOLA: com o minuto inteiro, a cadeia é a posse INTEIRA e começa onde a posse
        # anterior deixou a bola (o campo já a comprime na tela — compressao.ts —, sem tirar a bola do lugar).
        if minuto_inteiro:
            pass
        elif finaliza and len(acs) > 6:
            acs = acs[-6:]
        elif len(acs) > 7:
            acs = acs[-7:]
        if not acs:
            continue
        for a in completas:
            do_jogo(a, mk_ev)
        # O que sobrou sem ponto (pênalti, cartão fora da posse) continua de onde a bola estava.
        ant_ev = antes_da_posse.get(mk_ev)
        _pontuar(completas, geo, rng_c, ant_ev, pontos)
        saida = _saida(acs, pontos)
        if corner_sem and saida[-1]["t"] != "escanteio":
            pass
        # Onde a bola estava antes da 1ª ação da cadeia: a ação anterior da posse, ou o fim da posse anterior.
        k = len(completas) - len(acs)
        if k > 0:
            inicio = pontos[id(completas[k - 1])]
        elif ant_ev is not None:
            inicio = ant_ev
        else:
            p0 = saida[0]
            inicio = (p0["x"] - (4.0 if geo.casa else -4.0), p0["z"])
        fim_t = saida[-1]["t"] if finaliza and saida[-1]["t"] in ("chute", "cabeceio", "cobranca", "cobranca_falta") else None
        ev["cadeia"] = {"inicio": {"x": round(max(0.5, min(C - 0.5, inicio[0])), 1), "z": round(inicio[1], 1)}, "acoes": saida, "finalizacao": fim_t}
        if corr_ev:
            ev["cadeia"]["corridas"] = corr_ev
        # A PONTE (26/11): os toques da posse antes da cadeia — o campo leva a bola por eles até o início do lance,
        # em vez de cortar (a bola "aparecia" no começo da jogada).
        if k > 1:
            ev["cadeia"]["ponte"] = [{"x": pontos[id(a)][0], "z": pontos[id(a)][1], "de": _quem_fica(a)} for a in completas[:k - 1]]
        nomear_skills(ev["cadeia"], ev, home_lineup + away_lineup)

    # FASE 2 — as jogadas de cada minuto (o campo encena as posses sem lance também).
    # Formato: {m, lado: 'h'|'a', inicio: como a posse começou, acoes: [{t,de,para,x,z,ok?}],
    # fim: como acabou, reinicio: como a próxima começa}. `ok: 0` = a ação falhou ali.
    jogadas: List[Dict[str, Any]] = []
    if not sem_cadeia:
        for j in jogadas_brutas:
            geo = _Lado(j["lado"])
            # (Etapa 3: com o minuto inteiro a posse vai inteira — cortar o começo tirava a bola de onde ela estava)
            acs = j["acoes"] if minuto_inteiro else j["acoes"][-8:]
            item: Dict[str, Any] = {"m": j["m"], "lado": "h" if j["lado"] == "home" else "a", "inicio": j["inicio"],
                                    "acoes": _saida(acs, pontos), "fim": j["fim"], "reinicio": j["reinicio"], "fase": j["fase"]}
            if j.get("sb"):  # INTELIGÊNCIA fase 1: a posse que nasceu de uma segunda bola (rebote, bloqueio, corte)
                item["sb"] = j["sb"]
            if j.get("corr"):  # fase 4: as corridas sem bola (quem e pra quê) — o campo encena (jogadaReal/encenacao)
                item["corridas"] = j["corr"]
            if j["ep"]:  # OLEFOOT-EPIC-LAYER: a jogada da biblioteca que a posse jogou (epok = até o último passo)
                item["ep"] = j["ep"]
                if j["epok"]:
                    item["epok"] = 1
            if minuto_inteiro:
                item.update({"k": j["k"], "t0": j["t0"], "t1": j["t1"]})
            if not acs:
                x, z = geo.ponto(PROF[j["cell"][0]], ZREL[j["cell"][1]])
                item["portador"] = {"id": j["portador"]["id"], "x": x, "z": z}
            jogadas.append(item)

    mvp = None
    if scorer_counts:
        best_id = max(scorer_counts, key=lambda k: scorer_counts[k]["goals"] * 3 + scorer_counts[k].get("assists", 0))
        g = scorer_counts[best_id]["goals"]
        a = scorer_counts[best_id].get("assists", 0)
        mvp = {"player_id": best_id, "name": scorer_counts[best_id]["name"], "rating": round(6.5 + g * 0.8 + a * 0.4, 1), "goals": g, "assists": a}

    arc = detect_narrative_arc(home_score=home_score, away_score=away_score, momentum_curve=momentum_curve, events=events)
    total_poss = posses["home"] + posses["away"]
    possession_home_pct = round(100.0 * posses["home"] / total_poss, 1) if total_poss else 50.0
    if minuto_inteiro and posse_s["home"] + posse_s["away"] > 0:
        # Com o minuto inteiro há posses de 2 s e de 50 s: a posse do jogo é o TEMPO com a bola (como a Opta mede).
        possession_home_pct = round(100.0 * posse_s["home"] / (posse_s["home"] + posse_s["away"]), 1)

    return {
        "version": "1.1",
        "motor": "posses",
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
        "jogadas": jogadas,
        "folego": folego,
        "narrative_arc": arc,
        "team_stats": {
            side: {
                "possession_pct": possession_home_pct if side == "home" else round(100.0 - possession_home_pct, 1),
                "recoveries": id_stats[side]["recoveries"],
                "high_recoveries": id_stats[side]["high_recoveries"],
                "shots": id_stats[side]["shots"],
                "xg": round(id_stats[side]["xg"], 2),
                "fouls": id_stats[side]["fouls"],
                "cards": cards[side],
                "chances_created": id_stats[side]["chances_created"],
            }
            for side in ("home", "away")
        },
        "posses": dict(posses),
        # INTELIGÊNCIA (inteligencia.py): o que a partida lembrou (o lado achado, a dobra) e o resumo das 9 fases (régua)
        **({"inteligencia": {"leitura": memoria.leitura[:12], "resumo": {**intel, "dobras": len(memoria.dobras), "achou_lado": len(memoria.achou),
                                                                          "max_duelo": max((v + p_ for v, p_ in memoria.duelos.values()), default=0)}}} if IF else {}),
        "dna_applied": {"home": home_dna_base, "away": away_dna},
        "comandos_aplicados": len(comandos),
        "skills_disparadas": dict(skills_da_partida.disparos) if skills_da_partida else None,
        "tecnico_fora": {"comandos": tecnico_fora.comandos, "leituras": tecnico_fora.leituras} if tecnico_fora else None,
        "generated_at_ms": int(time.time() * 1000),
        "duration_ms": int((time.time() - started) * 1000),
    }
