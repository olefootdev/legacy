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

print("Postura atlética (braços e tronco)")
from olefoot_motion.bracos import angulos_braco, inclinacao_tronco, postura_atletica  # noqa: E402
Mb, cb = passe_sintetico()
# tronco caído 20° para trás (gira o corpo de cima em volta do quadril, eixo x)
Mt = Mb.copy()
a20 = np.radians(-20)
R20 = np.array([[1, 0, 0], [0, np.cos(a20), -np.sin(a20)], [0, np.sin(a20), np.cos(a20)]])
qd = Mt[:, [23, 24]].mean(1, keepdims=True)
Mt[:, :23] = (Mt[:, :23] - qd) @ R20.T + qd
pa = postura_atletica(Mt, cb, "D", 60.0)
Na = pa["mundo"]
conferir("braço de equilíbrio (E) abre no contato", angulos_braco(Na, "E", 60.0)["abducao"][cb] > 60,
         f"{angulos_braco(Mt, 'E', 60.0)['abducao'][cb]:.0f}° → {angulos_braco(Na, 'E', 60.0)['abducao'][cb]:.0f}°")
conferir("braço do chute vai para trás quando a perna passa", angulos_braco(Na, "D", 60.0)["flexao"][cb + 15] < -10,
         f"flexão {angulos_braco(Na, 'D', 60.0)['flexao'][cb + 15]:.0f}°")
inc_a, inc_d = inclinacao_tronco(Mt, 60.0)[cb], inclinacao_tronco(Na, 60.0)[cb]
conferir("tronco volta para cima da bola (≤ 8° para trás)", inc_d >= -8.5, f"{inc_a:.0f}° → {inc_d:.0f}°")
oss = max(np.ptp(np.linalg.norm(Na[:, b] - Na[:, a], axis=1)) for a, b in ((11, 13), (13, 15), (12, 14), (14, 16)))
conferir("braços sem esticar osso, pernas e pés intactos", oss < 1e-6 and np.abs(Na[:, 23:] - Mt[:, 23:]).max() == 0,
         f"osso {oss:.1e} m")
conferir("sem atravessar o tronco", pa["medidas"]["folga_braco_tronco_min_cm"] > 0, f"folga {pa['medidas']['folga_braco_tronco_min_cm']} cm")
pc = postura_atletica(espelhar(Mb), cb, "E", 60.0)["mundo"]
conferir("canhoto: o braço de equilíbrio é o direito", angulos_braco(pc, "D", 60.0)["abducao"][cb] > 60,
         f"{angulos_braco(pc, 'D', 60.0)['abducao'][cb]:.0f}°")
conferir("intensidade 0 = como foi captado", np.array_equal(postura_atletica(Mb, cb, "D", 60.0, 0.0)["mundo"], Mb))

print("Contato com o peito do pé")
from olefoot_motion.pe_contato import PERNA, peito_do_pe  # noqa: E402
Mp, cp = passe_sintetico()
pp = peito_do_pe(Mp, cp, "D", 60.0)
Np, md = pp["mundo"], pp["medidas"]["depois"]
conferir("ponta para baixo no contato", md["inclinacao_pe_contato_graus"] < -40, f"{pp['medidas']['antes']['inclinacao_pe_contato_graus']}° → {md['inclinacao_pe_contato_graus']}°")
conferir("pé na linha do balanço (a bola vai para onde o pé aponta)", md["pe_x_balanco_graus"] < 10, f"{md['pe_x_balanco_graus']}°")
conferir("ponta não entra no chão", Np[:, 32, 1].min() >= 0.0, f"{Np[:, 32, 1].min():.3f} m")
H_, K_, A_, C_, P_ = PERNA["D"]
oss = max(np.abs(np.linalg.norm(Np[:, a] - Np[:, b], axis=1) - np.linalg.norm(Mp[:, a] - Mp[:, b], axis=1)).max()
          for a, b in ((H_, K_), (K_, A_), (A_, C_), (A_, P_)))
conferir("coxa, canela e pé mantêm o tamanho; resto do corpo intacto",
         oss < 1e-6 and np.array_equal(np.delete(Np, [K_, A_, C_, P_], 1), np.delete(Mp, [K_, A_, C_, P_], 1)), f"{oss:.1e} m")
conferir("longe do contato nada muda", np.array_equal(Np[: max(0, cp - 40)], Mp[: max(0, cp - 40)]))
conferir("intensidade 0 = como foi captado", np.array_equal(peito_do_pe(Mp, cp, "D", 60.0, 0.0)["mundo"], Mp))

print("Chapa, bola e cabeça")
from olefoot_motion.bola import modelo as modelo_bola  # noqa: E402
from olefoot_motion.cabeca import olho_na_bola  # noqa: E402
from olefoot_motion.pe_contato import direcao_do_balanco, pe_no_contato  # noqa: E402
pch = pe_no_contato(Mp, cp, "D", 60.0, "chapa")
mc = pch["medidas"]["depois"]
conferir("chapa: pé girado ~80° do balanço, lado de dentro encarando a bola", 70 < mc["pe_x_balanco_graus"] < 90 and mc["pe_x_rumo_da_parte_graus"] < 5,
         f"{mc['pe_x_balanco_graus']}°")
conferir("chapa: ponta para fora do corpo (pé direito → lado direito)",
         (pch["mundo"][cp, 32] - pch["mundo"][cp, 30]) @ (Mp[cp, 24] - Mp[cp, 23]) > 0)
bm = modelo_bola(Mp, cp, "D", 60.0, "lancamento")
bal = direcao_do_balanco(Mp, cp, "D", 60.0)
saida = bm["posicoes"][cp + 12] - bm["posicoes"][cp]
conferir("a bola sai na direção do balanço da perna", np.degrees(np.arccos(np.clip(saida[[0, 2]] @ bal[[0, 2]] / np.linalg.norm(saida[[0, 2]]), -1, 1))) < 1)
conferir("lançamento sobe, passe de chapa vai rasteiro", bm["posicoes"][cp + 12, 1] > 0.5 and
         np.allclose(modelo_bola(Mp, cp, "D", 60.0, "passe_chapa")["posicoes"][:, 1], 0.11))
hc = olho_na_bola(Mp, cp, 60.0, bm["posicoes"])
oc = hc["medidas"]["olhar_x_bola_no_contato_graus"]
conferir("cabeça olha a bola no toque", oc["depois"] < oc["antes"] and oc["depois"] < 30, f"{oc['antes']}° → {oc['depois']}°")
conferir("cabeça: rosto do mesmo tamanho, corpo intacto", np.abs(np.linalg.norm(hc["mundo"][:, 7] - hc["mundo"][:, 8], axis=1)
                                                               - np.linalg.norm(Mp[:, 7] - Mp[:, 8], axis=1)).max() < 1e-9
         and np.array_equal(hc["mundo"][:, 11:], Mp[:, 11:]))
from olefoot_motion.bola import direcao_da_bola  # noqa: E402
from olefoot_motion.producao import coerencia_pe  # noqa: E402
lc = {"quadro_contato": cp, "pe_que_bate": "D", "pe_apoio": "E", "tipo": "passe_peito_pe"}
marcado = {"E": np.ones(len(Mp), bool), "D": np.ones(len(Mp), bool)}
Mparado = Mp.copy()
Mparado[cp - 4: cp + 1, 32] = Mp[cp - 4, 32]
conferir("pé rente ao chão mas andando não é 'plantado'; parado é",
         coerencia_pe({"fps": 60.0, "mundo": Mp, "contato": marcado}, lc)["motivos"][:1] != ["o pé que bate (D) está plantado no toque"]
         and "o pé que bate (D) está plantado no toque" in coerencia_pe({"fps": 60.0, "mundo": Mparado, "contato": marcado}, lc)["motivos"])
dcd, _ = direcao_da_bola(Mp, cp, "D", 60.0, "conducao")
pe_fr = Mp[cp, 32] - Mp[cp, 30]
pe_fr[1] = 0
conferir("condução: a bola vai para o rumo que pede menos giro do pé (nunca o pé para trás)",
         dcd @ (pe_fr / np.linalg.norm(pe_fr)) >= direcao_do_balanco(Mp, cp, "D", 60.0) @ (pe_fr / np.linalg.norm(pe_fr)) - 1e-9)

print("Pernas que trocam de rótulo (jogador de costas)")
from olefoot_motion.v4_reconstrucao import PERNA_BAIXA, continuidade_das_pernas  # noqa: E402
Ms, cs = passe_sintetico()
idx_t = np.arange(33)
for a_, b_ in PERNA_BAIXA:
    idx_t[a_], idx_t[b_] = b_, a_
verdade = [np.stack([Ms[i, :, 0] * 400 + 640, -Ms[i, :, 1] * 400 + 360], -1) for i in range(len(Ms))]
poses_t = []
for i, p2 in enumerate(verdade):
    errado = (cs + 4 <= i <= cs + 30) or i == 20  # troca que persiste depois do toque + uma piscada isolada
    j = idx_t if errado else np.arange(33)
    poses_t.append({"p2": p2[j].copy(), "p3": Ms[i][j].copy(), "vis": np.ones(33)[j]})
nt = continuidade_das_pernas(poses_t)
certos = sum(np.allclose(p["p2"], v) for p, v in zip(poses_t, verdade))
conferir("pernas destrocadas pela continuidade", certos == len(verdade), f"{certos}/{len(verdade)} quadros certos, {nt} destrocados")
poses_ok = [{"p2": v.copy(), "p3": Ms[i].copy(), "vis": np.ones(33)} for i, v in enumerate(verdade)]
conferir("sem troca, nada muda", continuidade_das_pernas(poses_ok) == 0)

print("Corpo plausível (perna à frente/atrás, perna impossível)")
from olefoot_motion.plausivel import consertar, flexao_quadril  # noqa: E402
from olefoot_motion.profundidade import escolher  # noqa: E402
Mc, cc = passe_sintetico()
Mc = Mc.copy()
# a captura erra o sinal da profundidade da perna de apoio por 15 quadros: joelho dobrado PARA TRÁS
# (atrás do quadril, canela para a frente) — o certo, com os mesmos ossos, é o joelho à frente e a canela para trás
inv = slice(10, 25)
ant = Mc[inv, 27, 2].copy()
Mc[inv, 25, 2] = Mc[inv, 23, 2] - 0.15
Mc[inv, 27, 2] = Mc[inv, 25, 2] + 0.20
for j in (29, 31):
    Mc[inv, j, 2] += Mc[inv, 27, 2] - ant
pr = escolher(Mc, 60.0, cc, "D", "passe")
conferir("perna invertida pela câmera: o corpo escolhe o lado plausível",
         pr["medidas"]["E"]["implausivel_depois"] < pr["medidas"]["E"]["implausivel_antes"],
         f"{pr['medidas']['E']['implausivel_antes']} → {pr['medidas']['E']['implausivel_depois']} quadros impossíveis")
Ms2, cs2 = passe_sintetico()
conferir("perna plausível não é mexida", escolher(Ms2, 60.0, cs2, "D", "passe")["medidas"]["E"]["quadros_trocados"] == 0)
Mk = Ms2.copy()
Mk[40, [25, 27, 29, 31]] += np.array([0, 0.45, 0.55])  # coxa na horizontal num quadro só (karatê)
ck = consertar(Mk, 60.0, cs2, "D", "passe")
conferir("coxa na horizontal fora do chute é refeita pela vizinhança",
         flexao_quadril(ck["mundo"], "E")[40] < 80 and sum(ck["medidas"]["quadros_refeitos"].values()) > 0,
         f"{flexao_quadril(Mk, 'E')[40]:.0f}° → {flexao_quadril(ck['mundo'], 'E')[40]:.0f}°")
from olefoot_motion.plausivel import bacia_no_peito, torcao  # noqa: E402
Mb = Ms2.copy()
Mb[30:40, 23], Mb[30:40, 24] = Ms2[30:40, 24].copy(), Ms2[30:40, 23].copy()  # a TV trocou os quadris (de costas)
Mb2, nb = bacia_no_peito(Mb, 60.0)
conferir("bacia trocada pela câmera volta para baixo do peito (coluna não gira 180°)",
         np.abs(torcao(Mb)).max() > 170 and np.abs(torcao(Mb2)).max() <= 40.5 and nb == 10,
         f"{np.abs(torcao(Mb)).max():.0f}° → {np.abs(torcao(Mb2)).max():.0f}°")
conferir("perna plausível segue igual", sum(consertar(Ms2, 60.0, cs2, "D", "passe")["medidas"]["quadros_refeitos"].values()) == 0)

print(f"\n{sum(ok_total)}/{len(ok_total)} ok")
sys.exit(0 if all(ok_total) else 1)
