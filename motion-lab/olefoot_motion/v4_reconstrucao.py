"""ETAPA 4 — 3D MOTION RECONSTRUCTION + portão de confiança.

Corpo: os pontos 3D métricos do MediaPipe (centro no quadril) convertidos para Y para cima.
Trajetória (o que o MediaPipe não dá): o pé de apoio é a âncora. Enquanto um pé está plantado (perto do chão e
parado no referencial do gramado — a homografia da etapa 2 tira a câmera), ele não se mexe no mundo; então a raiz
anda o contrário do que o pé anda em relação a ela. No ar (sem apoio), vale a velocidade do quadril na imagem
estabilizada, convertida em metros pela escala do corpo. Resultado: raiz sem deriva e já sem patinação.

Por que não GVHMR/WHAM/TRAM/4DHumans: todos saem no corpo SMPL/SMPL-X, cuja licença é só de pesquisa (uso
comercial exige contrato pago com a Meshcapade), e o GVHMR ainda tem código de uso não comercial e pede placa CUDA.
SAM 3D Body (Meta, nov/2025, licença SAM com uso comercial, rig MHR Apache-2.0) é o candidato para o
salto de qualidade quando houver placa de vídeo — ver docs/MOTION-LAB.md.
"""
from __future__ import annotations

import numpy as np

# MediaPipe 33
NARIZ, OLHO_E, OLHO_D, ORELHA_E, ORELHA_D = 0, 2, 5, 7, 8
OMBRO_E, OMBRO_D, COTOVELO_E, COTOVELO_D, PUNHO_E, PUNHO_D = 11, 12, 13, 14, 15, 16
MINDINHO_E, MINDINHO_D, INDICADOR_E, INDICADOR_D = 17, 18, 19, 20
QUADRIL_E, QUADRIL_D, JOELHO_E, JOELHO_D, TORNOZELO_E, TORNOZELO_D = 23, 24, 25, 26, 27, 28
CALCANHAR_E, CALCANHAR_D, PONTA_E, PONTA_D = 29, 30, 31, 32
CORPO = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]
OSSOS = [(11, 13), (13, 15), (12, 14), (14, 16), (23, 25), (25, 27), (24, 26), (26, 28), (27, 29), (28, 30), (27, 31), (28, 32),
         (11, 12), (23, 24), (11, 23), (12, 24)]
PES = {"E": (CALCANHAR_E, PONTA_E, TORNOZELO_E), "D": (CALCANHAR_D, PONTA_D, TORNOZELO_D)}


def para_y_cima(p3: np.ndarray) -> np.ndarray:
    """MediaPipe (x direita, y baixo, z longe da câmera) → (x direita, y cima, z para a câmera)."""
    return p3 * np.array([1.0, -1.0, -1.0])


def aplicar_H(H: np.ndarray, pts: np.ndarray) -> np.ndarray:
    p = np.c_[pts, np.ones(len(pts))] @ H.T
    return p[:, :2] / p[:, 2:3]


def preencher(seq: list[dict | None], max_buraco: int) -> tuple[list[int], list[dict]]:
    """Maior trecho contínuo com buracos ≤ max_buraco preenchidos por interpolação linear."""
    idx = [i for i, s in enumerate(seq) if s is not None]
    if not idx:
        return [], []
    grupos, atual = [], [idx[0]]
    for i in idx[1:]:
        if i - atual[-1] - 1 <= max_buraco:
            atual.append(i)
        else:
            grupos.append(atual)
            atual = [i]
    grupos.append(atual)
    g = max(grupos, key=len)
    out_i, out = [], []
    for a, b in zip(g, g[1:] + [None]):
        out_i.append(a)
        out.append(seq[a])
        if b is not None and b - a > 1:
            for k in range(a + 1, b):
                t = (k - a) / (b - a)
                m = {key: (1 - t) * seq[a][key] + t * seq[b][key] for key in ("p2", "vis", "p3")}
                m["vis"] = np.minimum(m["vis"], 0.3)  # buraco preenchido conta como baixa confiança
                m["q"] = seq[a]["q"] + (k - a)
                m["concordancia"] = None
                out_i.append(k)
                out.append(m)
    return out_i, out


ARVORE = [(23, 25), (25, 27), (27, 29), (27, 31), (24, 26), (26, 28), (28, 30), (28, 32),
          (11, 13), (13, 15), (15, 17), (15, 19), (12, 14), (14, 16), (16, 18), (16, 20)]
SIMETRICO = {(23, 25): (24, 26), (25, 27): (26, 28), (27, 29): (28, 30), (27, 31): (28, 32),
             (11, 13): (12, 14), (13, 15): (14, 16), (15, 17): (16, 18), (15, 19): (16, 20)}


def refinar_taylor(P: np.ndarray, p2: np.ndarray, V: np.ndarray) -> tuple[np.ndarray, dict]:
    """3D dos membros refeito a partir do 2D (preciso) + comprimento anatômico fixo (Taylor, 2000).

    Em projeção fraca, um osso de comprimento L cujo 2D mede d (em metros, pela escala do quadro) tem
    profundidade |Δz| = √(L² − d²). O MediaPipe só decide o SINAL (para frente ou para trás); quando o sinal dele é
    incerto (|Δz| pequeno), vale a continuidade com o quadro anterior. Tronco (quadris e ombros) fica com o 3D do
    MediaPipe, só com as larguras fixas. Resultado: ossos constantes por construção e 2D idêntico ao medido.
    """
    n = len(P)
    Q = P.copy()
    d_px = {k: np.linalg.norm(p2[:, k[1]] - p2[:, k[0]], axis=1) for k in ARVORE}
    # 1) escala inicial pelo tronco (jogador em pé: tronco quase de frente para a câmera da TV)
    tronco_m = float(np.median(np.linalg.norm(P[:, [11, 12]].mean(1) - P[:, [23, 24]].mean(1), axis=1)))
    tronco_px = np.linalg.norm(p2[:, [11, 12]].mean(1) - p2[:, [23, 24]].mean(1), axis=1)
    esc = _suavizar(tronco_px / max(tronco_m, 1e-6), 15)
    L: dict = {}
    for _ in range(3):
        # 2) comprimento de cada osso = o maior que ele aparece no 2D (quando está de lado para a câmera), simétrico
        for k in ARVORE:
            L[k] = float(np.percentile(d_px[k] / esc, 92))
        for e, d in SIMETRICO.items():
            L[e] = L[d] = 0.5 * (L[e] + L[d])
        # 3) escala = a menor que deixa todo osso dos membros caber no comprimento (Taylor), suavizada
        principais = [(23, 25), (25, 27), (24, 26), (26, 28), (11, 13), (13, 15), (12, 14), (14, 16)]
        r = np.stack([d_px[k] / L[k] for k in principais], 1)
        esc = _suavizar(np.percentile(r, 90, axis=1), 15)
    # unidade: a perna do MediaPipe (só a proporção importa; o retarget escala para o atleta)
    perna_mp = float(np.median(np.linalg.norm(P[:, 23] - P[:, 25], axis=1) + np.linalg.norm(P[:, 25] - P[:, 27], axis=1)))
    u = perna_mp / max(L[(23, 25)] + L[(25, 27)], 1e-6)
    L = {k: v * u for k, v in L.items()}
    esc = esc / u
    # sinal da profundidade com histerese: mediana de 7 quadros do Δz do MediaPipe (ele troca de lado quadro a quadro)
    dz_mp_suave = {}
    for a, b in ARVORE:
        z = P[:, b, 2] - P[:, a, 2]
        zp = np.pad(z, 3, mode="edge")
        dz_mp_suave[(a, b)] = np.array([np.median(zp[i:i + 7]) for i in range(n)])
    presos, flips = 0, 0
    filho_ant: dict = {}
    for i in range(n):
        for a, b in ARVORE:
            d2 = (p2[i, b] - p2[i, a]) / esc[i] * np.array([1, -1])  # metros, y para cima
            d = np.linalg.norm(d2)
            Lab = L[(a, b)]
            if d >= Lab:
                if d > Lab * 1.08:
                    presos += 1
                d2 = d2 / d * Lab
                dz = 0.0
            else:
                mag = np.sqrt(Lab * Lab - d * d)
                dz_mp = dz_mp_suave[(a, b)][i]
                if (a, b) in filho_ant and abs(dz_mp) < 0.5 * mag:
                    # MediaPipe em dúvida: o lado que muda menos em relação ao quadro anterior
                    ant = filho_ant[(a, b)]
                    c1 = np.array([d2[0], d2[1], mag])
                    sinal = 1.0 if np.linalg.norm(c1 - ant) <= np.linalg.norm(c1 * np.array([1, 1, -1]) - ant) else -1.0
                else:
                    sinal = np.sign(dz_mp) or 1.0
                if (a, b) in filho_ant and np.sign(filho_ant[(a, b)][2]) != sinal and abs(filho_ant[(a, b)][2]) > 0.3 * Lab:
                    flips += 1
                dz = sinal * mag
            filho_ant[(a, b)] = np.array([d2[0], d2[1], dz])
            Q[i, b] = Q[i, a] + np.array([d2[0], d2[1], dz])
    tot = n * len(ARVORE)
    return Q, {"fracao_ossos_presos": round(presos / tot, 3), "trocas_de_sinal_bruscas": flips, "comprimentos": L}


TROCA_PERNA = [(23, 24), (25, 26), (27, 28), (29, 30), (31, 32)]
TROCA_BRACO = [(11, 12), (13, 14), (15, 16), (17, 18), (19, 20), (21, 22)]
HALPE = {23: 11, 24: 12, 25: 13, 26: 14, 27: 15, 28: 16, 29: 24, 30: 25, 31: 20, 32: 21, 11: 5, 12: 6, 13: 7, 14: 8, 15: 9, 16: 10}


def corrigir_esquerda_direita(poses: list[dict | None]) -> int:
    """De costas, o MediaPipe troca esquerda e direita. Se a perna (ou o braço) bate melhor com o RTMPose trocada,
    troca os rótulos do MediaPipe naquele quadro (2D, 3D e visibilidade). Devolve quantos quadros foram corrigidos."""
    n = 0
    for p in poses:
        if p is None or p.get("rtm") is None or p.get("_lr_ok"):
            continue
        k, sc = p["rtm"], p["rtm_nota"]
        for pares in (TROCA_PERNA, TROCA_BRACO):
            direto = troca = 0.0
            usados = 0
            for a, b in pares:
                if a in HALPE and b in HALPE and sc[HALPE[a]] > 0.3 and sc[HALPE[b]] > 0.3:
                    direto += np.linalg.norm(p["p2"][a] - k[HALPE[a]]) + np.linalg.norm(p["p2"][b] - k[HALPE[b]])
                    troca += np.linalg.norm(p["p2"][a] - k[HALPE[b]]) + np.linalg.norm(p["p2"][b] - k[HALPE[a]])
                    usados += 1
            if usados >= 2 and troca < 0.6 * direto:
                idx = np.arange(33)
                for a, b in pares:
                    idx[a], idx[b] = b, a
                for chave in ("p2", "p3", "vis"):
                    p[chave] = p[chave][idx]
                n += 1
        p["_lr_ok"] = True
    return n


PERNA_BAIXA = [(25, 26), (27, 28), (29, 30), (31, 32)]  # joelho, tornozelo, calcanhar, ponta


def continuidade_das_pernas(poses: list[dict | None], custo_troca: float = 0.06) -> int:
    """De costas, quando a perna cruza o corpo o rótulo esquerda/direita pisca (o detector chama de "esquerda" o que
    está à esquerda da tela). O pé de verdade não salta. Para cada trecho contínuo escolhe, de uma vez (Viterbi),
    em quais quadros destrocar as pernas para que o salto total das pernas (relativo ao quadril, sem a câmera) seja o
    menor; cada destroca custa `custo_troca` troncos, então onde o detector está certo ele continua valendo.
    Devolve quantos quadros foram destrocados. (18/12: testado somar um custo de "coxas cruzadas" no 3D — conferido
    no vídeo, piorou: o chute cruza a perna na frente do corpo de verdade e a corrida de costas também. Ficou só o salto.)"""
    idx_t = np.arange(33)
    for a_, b_ in PERNA_BAIXA:
        idx_t[a_], idx_t[b_] = b_, a_
    pts = [j for par in PERNA_BAIXA for j in par]
    total = 0
    trechos, atual = [], []
    for p in poses + [None]:
        if p is None:
            if atual:
                trechos.append(atual)
            atual = []
        else:
            atual.append(p)
    for tr in trechos:
        if len(tr) < 3:
            continue
        X = []
        for p in tr:
            tronco = np.linalg.norm(p["p2"][[11, 12]].mean(0) - p["p2"][[23, 24]].mean(0)) + 1e-6
            r = (p["p2"] - p["p2"][[23, 24]].mean(0)) / tronco
            X.append((r[pts], r[idx_t][pts]))  # (como veio, destrocado)
        n = len(X)
        custo = np.array([0.0, custo_troca])
        volta = np.zeros((n, 2), int)
        for t in range(1, n):
            novo = np.zeros(2)
            for s in (0, 1):
                c = [custo[s0] + np.linalg.norm(X[t][s] - X[t - 1][s0], axis=1).sum() for s0 in (0, 1)]
                volta[t, s] = int(np.argmin(c))
                novo[s] = min(c) + (custo_troca if s else 0.0)
            custo = novo
        s = int(np.argmin(custo))
        for t in range(n - 1, -1, -1):
            if s:
                for chave in ("p2", "p3", "vis"):
                    tr[t][chave] = tr[t][chave][idx_t]
                total += 1
            s = volta[t, s] if t else s
    return total


def reconstruir(poses: list[dict | None], rastreio: dict) -> dict:
    fps = rastreio["fps"]
    trocas_lr = corrigir_esquerda_direita(poses)
    trocas_cont = continuidade_das_pernas(poses)
    ids, seq = preencher(poses, max_buraco=max(2, int(fps * 0.08)))
    if len(seq) < fps * 0.6:
        return {"ok": False, "motivo": f"trecho contínuo curto ({len(seq)} quadros)"}
    Hs = {f["q"]: np.array(f["H"]) for f in rastreio["quadros"]}
    n = len(seq)
    P_mp = np.stack([para_y_cima(s["p3"]) for s in seq])  # (n,33,3) centro no quadril, 3D cru do MediaPipe
    V = np.stack([s["vis"] for s in seq])
    P, taylor = refinar_taylor(P_mp, np.stack([s["p2"] for s in seq]), V)
    P2 = np.stack([aplicar_H(Hs.get(s["q"], np.eye(3)), s["p2"]) for s in seq])  # px no referencial do 1º quadro
    # escala px/m (projeção fraca) por quadro: p2 ≈ s·(x, -y) + t, só nos pontos visíveis do corpo
    esc = np.zeros(n)
    for i in range(n):
        m = V[i, CORPO] > 0.5
        if m.sum() < 6:
            m = np.ones(len(CORPO), bool)
        a = P[i, CORPO][m][:, :2] * np.array([1, -1])
        b = P2[i, CORPO][m]
        a, b = a - a.mean(0), b - b.mean(0)
        esc[i] = np.sqrt((b ** 2).sum() / max((a ** 2).sum(), 1e-9))
    esc = _suavizar(esc, int(fps * 0.3))
    # chão: o ponto do pé mais baixo de cada quadro
    pes_y = P[:, [CALCANHAR_E, PONTA_E, CALCANHAR_D, PONTA_D], 1]
    chao = _suavizar(pes_y.min(1), int(fps * 0.1))
    # pé no chão: perto do chão e parado na imagem estabilizada
    contato = {}
    for lado, (cal, pon, tor) in PES.items():
        pe2 = P2[:, [cal, pon]].mean(1)
        vel = np.r_[0, np.linalg.norm(np.diff(pe2, axis=0), axis=1)] * fps / esc  # m/s no gramado
        alt = P[:, [cal, pon], 1].min(1) - chao
        # sem câmera: o pé de apoio não anda para a frente em relação ao quadril (o do balanço anda, e rápido)
        frente = np.cross(np.array([0, 1.0, 0]), P[:, QUADRIL_D] - P[:, QUADRIL_E])
        frente /= np.linalg.norm(frente, axis=1, keepdims=True) + 1e-9
        rel = P[:, [cal, pon]].mean(1)
        v_rel = np.r_[0, np.sum(np.diff(rel, axis=0) * frente[1:], axis=1)] * fps
        c = (alt < 0.06) & ((_suavizar(vel, 3) < 0.9) | (_suavizar(v_rel, 3) < 0.5))
        contato[lado] = _limpar_binario(c, int(fps * 0.06))
    # trajetória da raiz no chão (x, z)
    raiz = np.zeros((n, 3))
    quad2 = P2[:, [QUADRIL_E, QUADRIL_D]].mean(1)
    v_img = np.r_[[np.zeros(2)], np.diff(quad2, axis=0)] * fps / esc[:, None] * np.array([1, -1])
    for i in range(1, n):
        dv = []
        for lado, (cal, pon, tor) in PES.items():
            if contato[lado][i] and contato[lado][i - 1]:
                pe = P[i, [cal, pon]].mean(0)
                pe_ant = P[i - 1, [cal, pon]].mean(0)
                dv.append(-(pe - pe_ant))
        if dv:
            d = np.mean(dv, 0)
            raiz[i] = raiz[i - 1] + np.array([d[0], 0, d[2]])
        else:
            raiz[i] = raiz[i - 1] + np.array([v_img[i, 0] / fps, 0, 0])
    raiz[:, 1] = -chao  # altura do quadril acima do chão
    mundo = P + raiz[:, None, :]  # P é relativo ao quadril; raiz y = −chão leva o chão para y = 0
    conf = confianca(seq, P_mp, V, fps, taylor, P)
    conf["medidas"]["quadros_esq_dir_corrigidos"] = trocas_lr
    conf["medidas"]["quadros_perna_destrocada_continuidade"] = trocas_cont
    return {"ok": True, "fps": fps, "q": [s["q"] for s in seq], "mundo": mundo, "rel": P, "vis": V, "p2": np.stack([s["p2"] for s in seq]),
            "p2_estavel": P2, "escala": esc, "contato": {k: v.tolist() for k, v in contato.items()}, "raiz": raiz, "confianca": conf}


def confianca(seq: list[dict], P: np.ndarray, V: np.ndarray, fps: float, taylor: dict | None = None,
              P_ref: np.ndarray | None = None) -> dict:
    """P = 3D cru do MediaPipe (diagnóstico); P_ref = 3D refinado (o que vai adiante)."""
    vis = float(V[:, CORPO].mean())
    baixa = float((V[:, CORPO].mean(1) < 0.5).mean())
    conc = [s.get("concordancia") for s in seq if s.get("concordancia") is not None]
    conc_med = float(np.median(conc)) if conc else None
    comp = np.stack([np.linalg.norm(P[:, a] - P[:, b], axis=1) for a, b in OSSOS], 1)
    cv_osso = float(np.median(comp.std(0) / (comp.mean(0) + 1e-9)))
    base = P if P_ref is None else P_ref
    acc = np.diff(base[:, CORPO], n=2, axis=0) * fps * fps
    tremor = float(np.median(np.linalg.norm(acc, axis=2)))
    # nota 0–1: cada critério vale 1 dentro da meta e cai linear até o limite de rejeição
    f = lambda x, bom, ruim: float(np.clip((ruim - x) / (ruim - bom), 0, 1))
    partes = {"visibilidade": f(1 - vis, 0.15, 0.5), "quadros_ruins": f(baixa, 0.05, 0.3),
              "concordancia_2d": f(conc_med, 0.12, 0.35) if conc_med is not None else 0.5, "tremor": f(tremor, 25, 120)}
    if taylor is None:
        partes["osso_constante"] = f(cv_osso, 0.04, 0.15)
    else:
        # com o 3D refeito pelo 2D, o que importa é: o 2D coube nos comprimentos (escala certa) e a profundidade
        # não ficou trocando de lado. O 3D cru do MediaPipe só reprova se estiver grosseiro (> 30% de variação).
        partes["2d_cabe_no_osso"] = f(taylor["fracao_ossos_presos"], 0.10, 0.35)
        # trocas por OSSO-quadro (16 ossos): até 0,5% é normal (perna cruzando o plano rápido), 3% é profundidade perdida
        partes["profundidade_estavel"] = f(taylor["trocas_de_sinal_bruscas"] / max(1, len(P) * len(ARVORE)), 0.005, 0.03)
        partes["3d_mediapipe_grosseiro"] = f(cv_osso, 0.15, 0.30)
    nota = float(np.mean(list(partes.values())))
    motivos = [k for k, v in partes.items() if v < 0.25]
    return {"nota": round(nota, 3), "aceita": nota >= 0.6 and not motivos, "motivos_rejeicao": motivos, "partes": partes,
            "medidas": {"visibilidade_media": round(vis, 3), "fracao_quadros_baixa_vis": round(baixa, 3),
                        "concordancia_mp_rtm_troncos": None if conc_med is None else round(conc_med, 3),
                        "variacao_comprimento_osso_mediapipe": round(cv_osso, 3), "aceleracao_mediana_m_s2": round(tremor, 1),
                        "taylor": None if taylor is None else {k: v for k, v in taylor.items() if k != "comprimentos"}}}


def _suavizar(x: np.ndarray, k: int) -> np.ndarray:
    k = max(1, k) | 1
    if k == 1 or len(x) < k:
        return x.copy()
    p = np.pad(x, (k // 2, k // 2), mode="edge")
    return np.convolve(p, np.ones(k) / k, "valid")


def _limpar_binario(c: np.ndarray, minimo: int) -> np.ndarray:
    """Tira trechos (de 1 ou 0) mais curtos que `minimo` quadros."""
    c = c.copy()
    for val in (True, False):
        i = 0
        while i < len(c):
            j = i
            while j < len(c) and c[j] == c[i]:
                j += 1
            if c[i] == val and j - i < minimo and i > 0 and j < len(c):
                c[i:j] = not val
            i = j
    return c
