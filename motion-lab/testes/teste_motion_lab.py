"""Autoteste do Motion Lab sem vídeo (esqueleto sintético). Rodar: python -m testes.teste_motion_lab (em motion-lab/)."""
from __future__ import annotations

import sys

import numpy as np

sys.path.insert(0, ".")
from olefoot_motion.biblioteca import DUPLICADO, assinatura, distancia  # noqa: E402
from olefoot_motion.v7_limpeza import limpar  # noqa: E402
from olefoot_motion.variacoes import espelhar, variar  # noqa: E402

FPS = 60.0
ok_total = []


def conferir(nome: str, cond: bool, detalhe: str = "") -> None:
    ok_total.append(cond)
    print(f"  {'OK ' if cond else 'FALHOU'} {nome} {detalhe}")


def pose_base() -> np.ndarray:
    """33 pontos de uma pessoa em pé olhando para +z (x direita, y cima), metros, pés no chão."""
    P = np.zeros((33, 3))
    P[0] = [0, 1.62, 0.08]
    for i, x in ((1, -.03), (2, -.035), (3, -.04), (4, .03), (5, .035), (6, .04)):
        P[i] = [x, 1.66, 0.07]
    P[7], P[8] = [-.07, 1.63, 0], [.07, 1.63, 0]
    P[9], P[10] = [-.02, 1.57, .07], [.02, 1.57, .07]
    P[11], P[12] = [-.19, 1.40, 0], [.19, 1.40, 0]
    P[13], P[14] = [-.22, 1.12, 0], [.22, 1.12, 0]
    P[15], P[16] = [-.23, 0.86, .02], [.23, 0.86, .02]
    for i, s in ((17, -1), (19, -1), (21, -1), (18, 1), (20, 1), (22, 1)):
        P[i] = [s * .24, 0.78, .03]
    P[23], P[24] = [-.10, 0.95, 0], [.10, 0.95, 0]
    P[25], P[26] = [-.11, 0.52, .02], [.11, 0.52, .02]
    P[27], P[28] = [-.11, 0.09, 0], [.11, 0.09, 0]
    P[29], P[30] = [-.11, 0.02, -.05], [.11, 0.02, -.05]
    P[31], P[32] = [-.12, 0.01, .15], [.12, 0.01, .15]
    return P


def passe_sintetico(chapa: bool = True, ruido: float = 0.0, patina: float = 0.0, seed: int = 0) -> tuple[np.ndarray, int]:
    """Pé direito bate: balanço para trás e para frente; no contato o pé gira 80° para fora (chapa)."""
    rng = np.random.default_rng(seed)
    n, contato = 90, 54
    M = np.repeat(pose_base()[None], n, 0)
    t = np.arange(n)
    fase = np.clip((t - 25) / (contato - 25), 0, 1.6)
    balanco = -0.45 * np.sin(np.pi * np.clip(fase, 0, 1)) * (fase < 1) + 0.6 * np.clip(fase - 0.7, 0, 0.9)
    perna = [26, 28, 30, 32]
    for i in range(n):
        lev = 0.12 * np.sin(np.pi * np.clip((i - 25) / 45, 0, 1))
        M[i, perna, 2] += balanco[i] * np.array([0.4, 1, 1, 1])
        M[i, perna[1:], 1] += lev
        if chapa and abs(i - contato) < 10:
            ang = np.radians(80) * (1 - abs(i - contato) / 10)
            c, s = np.cos(ang), np.sin(ang)
            for j in (30, 32):
                d = M[i, j] - M[i, 28]
                M[i, j] = M[i, 28] + np.array([d[0] * c + d[2] * s, d[1], -d[0] * s + d[2] * c])
    M[:, [27, 29, 31], 0] += np.linspace(0, patina, n)[:, None]  # pé de apoio patinando
    M += rng.normal(0, ruido, M.shape)
    return M, contato


def rec_falso(M: np.ndarray) -> dict:
    return {"fps": FPS, "mundo": M, "q": list(range(len(M)))}


print("limpeza")
M, c = passe_sintetico(ruido=0.008, patina=0.06)
lance = {"quadro_contato": c, "pe_que_bate": "D", "pe_apoio": "E"}
lim = limpar(rec_falso(M), lance, (0, len(M)))
a, d = lim["medidas"]["antes"], lim["medidas"]["depois"]
from olefoot_motion.v7_limpeza import detectar_apoios, medir  # noqa: E402
so_apoio = {"E": detectar_apoios(M, FPS)["E"], "D": np.zeros(len(M), bool)}
pa, pd = medir(M, FPS, so_apoio)["patinacao_max_cm"], medir(lim["mundo"], FPS, so_apoio)["patinacao_max_cm"]
conferir("patinação do pé de apoio cai", pd < 0.5 and pa > 1.5, f"{pa} → {pd} cm")
conferir("tremor cai", d["tremor_acel_mediana_m_s2"] < a["tremor_acel_mediana_m_s2"] * 0.5,
         f"{a['tremor_acel_mediana_m_s2']} → {d['tremor_acel_mediana_m_s2']} m/s²")
conferir("osso constante", d["variacao_osso"] < 0.005, f"{a['variacao_osso']} → {d['variacao_osso']}")
conferir("sem penetração no chão", d["penetracao_max_cm"] == 0.0)
vel = lambda X: np.linalg.norm(np.diff(X[:, [28, 30, 32]].mean(1), axis=0), axis=1) * FPS
v_bruto = np.convolve(vel(M), np.ones(3) / 3, "same")
v_limpo = vel(lim["mundo"])
conferir("impacto preservado (pico do pé no mesmo quadro, ≥ 85% da força)",
         abs(int(v_limpo.argmax()) - int(v_bruto.argmax())) <= 2 and v_limpo.max() >= 0.85 * v_bruto.max(),
         f"pico {v_bruto.max():.1f} → {v_limpo.max():.1f} m/s, quadro {v_bruto.argmax()} → {v_limpo.argmax()}")

print("biblioteca")
s1 = assinatura(lim["mundo"], c, "D")
s_esp = assinatura(espelhar(lim["mundo"]), c, "E")
conferir("canhoto espelhado = mesmo gesto", distancia(s1, s_esp) < DUPLICADO, f"{distancia(s1, s_esp):.4f} m")
M2, c2 = passe_sintetico(chapa=False)
s2 = assinatura(limpar(rec_falso(M2), lance, (0, len(M2)))["mundo"], c2, "D")
conferir("chapa × peito do pé são diferentes", distancia(s1, s2) > distancia(s1, s_esp), f"{distancia(s1, s2):.4f} m")

print("variações")
v = variar(lim["mundo"], c, "D", lim["apoios"], {}, lado="E")
conferir("canhoto troca o pé", v["pe_que_bate"] == "E")
v2 = variar(lim["mundo"], c, "D", lim["apoios"], {"fadiga": 1.0, "velocidade": 0.3})
conferir("cansado fica mais lento", len(v2["mundo"]) > len(lim["mundo"]), f"{len(lim['mundo'])} → {len(v2['mundo'])} quadros")
for nome, at in (("craque", {"tecnica": 1, "forca": 0.8}), ("forte", {"peso": 1, "forca": 1})):
    vv = variar(lim["mundo"], c, "D", lim["apoios"], at)
    ap = np.array(vv["apoios"]["E"])
    pe = vv["mundo"][:, [29, 31]].mean(1)[ap][:, [0, 2]]
    desl = float(np.linalg.norm(pe - pe[0], axis=1).max() * 100) if len(pe) else 0
    conferir(f"{nome}: pé de apoio continua travado", desl < 1.5, f"{desl:.2f} cm")

print("3D pelo 2D (Taylor)")
from olefoot_motion.v4_reconstrucao import ARVORE, refinar_taylor  # noqa: E402
Mv, _ = passe_sintetico()
quad = Mv[:, [23, 24]].mean(1, keepdims=True)
Prel = Mv - quad
esc = 400.0  # px/m
p2 = np.stack([Prel[..., 0] * esc + 640, -Prel[..., 1] * esc + 360], -1)  # 2D exato (projeção fraca)
rng = np.random.default_rng(3)
P_ruim = Prel.copy()
P_ruim[..., 2] += rng.normal(0, 0.06, P_ruim[..., 2].shape)  # profundidade do "MediaPipe" com 6 cm de erro
Q, info = refinar_taylor(P_ruim, p2, np.ones(p2.shape[:2]))
cv = lambda X: np.median([np.std(np.linalg.norm(X[:, a] - X[:, b], axis=1)) / np.mean(np.linalg.norm(X[:, a] - X[:, b], axis=1)) for a, b in ARVORE])
conferir("ossos constantes depois do Taylor", cv(Q) < 0.01, f"{cv(P_ruim):.3f} → {cv(Q):.4f}")
q2 = np.stack([Q[..., 0] * esc + 640, -Q[..., 1] * esc + 360], -1)
membros = sorted({b for _, b in ARVORE})
erro2d = float(np.abs(q2[:, membros] - p2[:, membros]).max())
alt_px = float((p2[..., 1].max(1) - p2[..., 1].min(1)).mean())
conferir("2D dos membros fiel ao medido (< 4% da altura)", erro2d < 0.04 * alt_px, f"{erro2d:.1f} px de {alt_px:.0f}")

print(f"\n{sum(ok_total)}/{len(ok_total)} ok")
sys.exit(0 if all(ok_total) else 1)
