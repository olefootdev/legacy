"""
skills.py — A SKILL NO DUELO (Etapa 7, docs/match-engine/ROADMAP.md: o item "módulo solto" do prompt).

Antes, a skill só dava NOME à ação depois do fato (cadeia_lances.nomear_skills): o "elástico" saía na narração, mas o
duelo do drible era o mesmo de um jogador sem ele. Agora a skill PODE DISPARAR no duelo da ação certa e, quando
dispara, dá um bônus pequeno (`BONUS`, ±3 pontos de atributo) a quem a tem — no ataque (passe, drible, condução,
lançamento, cruzamento, cabeceio) ou na defesa (o desarme limpo).

- QUEM TEM: os mesmos limiares que dão nome à skill (cadeia_lances._skill), sem o contexto da jogada.
- QUANDO DISPARA: a `triggerChance` do skillEngine do app (src/skills/skillEngine.ts) — atributo/100 × 0,5, ×1,3 no
  terço final, ×0,6 no próprio terço; 2% a 95% — e uma recarga de `RECARGA_MIN` minutos por jogador e tipo.
- O DADO É PRÓPRIO: um hash de (semente, minuto, ação, jogador), não o sorteio do minuto — a skill não muda os outros
  dados da partida, só o duelo em que dispara.

Chave: `skills_no_duelo: false` na entrada, ou OLEFOOT_SKILLS=0, desliga (a skill volta a só dar nome).
"""
import hashlib
from typing import Any, Dict, Optional, Tuple

BONUS = 3.0
RECARGA_MIN = 5

# tipo da ação → (atributo, limiar). O cruzamento usa o melhor entre passe−4 e bola parada (como no nome).
QUEM_TEM: Dict[str, Tuple[str, int]] = {
    "drible": ("drible", 78),
    "conducao": ("velocidade", 85),
    "passe": ("passe", 80),
    "lancamento": ("passe", 80),
    "cruzamento": ("passe", 84),
    "cabeceio": ("cabeceio", 82),
    "desarme": ("marcacao", 82),
}


def _nota(p: Dict[str, Any], tipo: str) -> Optional[float]:
    attr, limiar = QUEM_TEM[tipo]
    v = float(p.get(attr, 60))
    if tipo == "cruzamento":
        v = max(v - 4, float(p.get("bola_parada", 55)))
    return v if v >= limiar else None


def _sorteio(*partes: Any) -> float:
    h = hashlib.md5("|".join(str(x) for x in partes).encode()).digest()
    return int.from_bytes(h[:6], "big") / float(1 << 48)


class Skills:
    """As skills de uma partida: o dado próprio, a recarga e a contagem (pra régua)."""

    def __init__(self, seed: str) -> None:
        self.seed = seed
        self.recarga: Dict[Tuple[str, str], int] = {}
        self.disparos: Dict[str, int] = {}

    def bonus(self, p: Optional[Dict[str, Any]], tipo: str, minuto: int, n_acao: int, terco: int) -> float:
        """+`BONUS` se a skill de `p` pra `tipo` dispara agora; senão 0. `terco`: 0 = o próprio, 2 = o final (de quem age)."""
        if p is None or tipo not in QUEM_TEM:
            return 0.0
        nota = _nota(p, tipo)
        if nota is None:
            return 0.0
        chave = (p["id"], tipo)
        if minuto - self.recarga.get(chave, -999) < RECARGA_MIN:
            return 0.0
        chance = (nota / 100.0) * 0.5 * (1.3 if terco >= 2 else 0.6 if terco <= 0 else 1.0)
        chance = max(0.02, min(0.95, chance))
        if _sorteio(self.seed, "skill", minuto, n_acao, p["id"], tipo) >= chance:
            return 0.0
        self.recarga[chave] = minuto
        self.disparos[tipo] = self.disparos.get(tipo, 0) + 1
        return BONUS
