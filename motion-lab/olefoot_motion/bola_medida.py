"""A BOLA MEDIDA NO VÍDEO — onde ela estava, quando foi tocada, com que pé e para onde saiu.

Até 18/12 a bola era inventada depois (pelo balanço da perna). No passe, na condução e no drible o gesto É a
relação pé ↔ bola, então ela passa a ser medida:

1. **Rastro 2D**: as caixas de bola do YOLOX (já guardadas no rastreio, ~20 Hz) viram uma trilha por Viterbi —
   cada quadro escolhe uma detecção ou "sem bola"; pular longe custa (na imagem estabilizada pela homografia da
   câmera), nota baixa custa, ficar sem bola custa um pouco. Buracos curtos são interpolados.
2. **Câmera pelo corpo**: em cada quadro, os 33 pontos 3D do jogador (relativos ao quadril) e os mesmos 33 na
   imagem dão uma câmera afim (2×3 + deslocamento, mínimos quadrados, pesada pela visibilidade). Ela traz a
   inclinação da câmera da TV sem calibrar o campo.
3. **Bola no chão**: com a câmera do quadro e a altura do gramado conhecida (centro da bola a 11 cm do chão),
   o ponto da imagem vira (x, z) no mundo do clipe — duas equações, duas incógnitas. Bola no alto (cruzamento,
   chute) só vale até o toque; depois dele, só a DIREÇÃO no chão, que a câmera afim dá igual.
4. **Toque**: o quadro em que a velocidade da bola muda mais, com um pé a menos de ~45 cm dela. O pé é o mais
   perto da bola nesse quadro.

Tudo no mundo do clipe (Y para cima, o mesmo de `rec["mundo"]`). Sem bola suficiente (< 40% dos quadros perto
do toque), devolve `ok: False` e o pipeline volta ao modelo antigo.
"""
from __future__ import annotations

import numpy as np

RAIO = 0.11
PES = {"E": (27, 29, 31), "D": (28, 30, 32)}


def _h(H: np.ndarray, p: np.ndarray) -> np.ndarray:
    q = np.r_[p, 1.0] @ np.asarray(H).T
    return q[:2] / q[2]


def rastro_2d(rastreio: dict, qs: list[int], p2: np.ndarray, esc: np.ndarray, fps: float = 30.0) -> np.ndarray:
    """Centro da bola (px, imagem do próprio quadro) por quadro da captura; NaN sem bola."""
    por_q = {f["q"]: f for f in rastreio["quadros"]}
    n = len(qs)
    cands, notas, est = [], [], []
    for i, q in enumerate(qs):
        f = por_q.get(q)
        cs, ns, es = [], [], []
        if f:
            H = np.array(f["H"])
            for b in f["bolas"]:
                x1, y1, x2, y2 = b["caixa"]
                c = np.array([(x1 + x2) / 2, (y1 + y2) / 2])
                # só bola perto do jogador (até ~3 alturas de perna do pé)
                pes = p2[i, [27, 28, 31, 32]]
                if np.min(np.linalg.norm(pes - c, axis=1)) > 3.5 * 0.9 * esc[i]:
                    continue
                cs.append(c)
                ns.append(b["nota"])
                es.append(_h(H, c))
        cands.append(cs)
        notas.append(ns)
        est.append(es)
    # Viterbi: estado 0 = sem bola; k ≥ 1 = a k-ésima detecção do quadro
    SEM = 0.6
    custo = [np.r_[SEM, [1 - x for x in notas[0]]]]
    volta = [np.zeros(len(custo[0]), int)]
    for i in range(1, n):
        u = np.r_[SEM, [1 - x for x in notas[i]]]
        ant = custo[-1]
        gate = 35.0 / fps * esc[i] + 1e-6  # chute passa de 30 m/s: o portão é de 35 m/s por quadro, em px
        T = np.full((len(ant), len(u)), 0.0)
        for a in range(1, len(ant)):
            for b in range(1, len(u)):
                d = np.linalg.norm(est[i][b - 1] - est[i - 1][a - 1])
                T[a, b] = (d / gate) ** 2
        tot = ant[:, None] + T
        volta.append(tot.argmin(0))
        custo.append(tot.min(0) + u)
    s = int(np.argmin(custo[-1]))
    caminho = [s]
    for i in range(n - 1, 0, -1):
        s = int(volta[i][s])
        caminho.append(s)
    caminho = caminho[::-1]
    B = np.full((n, 2), np.nan)
    for i, k in enumerate(caminho):
        if k > 0:
            B[i] = cands[i][k - 1]
    return B


def cameras(P: np.ndarray, p2: np.ndarray, V: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Câmera afim por quadro: p2 ≈ A @ X + t (X relativo ao quadril). Suavizada no tempo."""
    n = len(P)
    A = np.zeros((n, 2, 3))
    t = np.zeros((n, 2))
    for i in range(n):
        w = np.clip(V[i], 0.05, 1.0)
        X = np.c_[P[i], np.ones(len(P[i]))] * w[:, None]
        Y = p2[i] * w[:, None]
        sol, *_ = np.linalg.lstsq(X, Y, rcond=None)
        A[i] = sol[:3].T
        t[i] = sol[3]
    k = 3
    Ap = np.pad(A, ((k, k), (0, 0), (0, 0)), mode="edge")
    A = np.stack([Ap[i:i + 2 * k + 1].mean(0) for i in range(n)])
    return A, t


def no_chao(A: np.ndarray, t: np.ndarray, b2: np.ndarray, y_centro: float) -> np.ndarray:
    """Ponto da imagem → (x, y_centro, z) relativo ao quadril."""
    M = A[:, [0, 2]]
    r = b2 - t - A[:, 1] * y_centro
    xz = np.linalg.solve(M, r) if abs(np.linalg.det(M)) > 1e-9 else np.linalg.lstsq(M, r, rcond=None)[0]
    return np.array([xz[0], y_centro, xz[1]])


def toques_2d(rec: dict, rastreio: dict) -> dict:
    """Os toques medidos NA IMAGEM (o que a TV mostra de verdade, sem 3D no meio).

    Bola seguida na imagem estabilizada pela câmera e em metros pela escala do jogador. Um toque é o quadro em que
    a bola está COLADA num pé (folga < 20 cm entre a borda da bola e o pé, que a TV de 2007 borra) e, em volta dele, ou a velocidade da bola
    muda (> 1,5 m/s), ou a bola some logo depois com o pé andando rápido (chute: borrada, sai do recorte). Quadros
    vizinhos do mesmo toque se juntam e fica o que mais mudou a bola. O pé é o mais perto."""
    fps = rec["fps"]
    P, p2 = rec["rel"], rec["p2"]
    n = len(P)
    perna = np.linalg.norm(p2[:, 23] - p2[:, 27], axis=1) + np.linalg.norm(p2[:, 24] - p2[:, 28], axis=1)
    perna_m = float(np.median(np.linalg.norm(P[:, 23] - P[:, 27], axis=1) + np.linalg.norm(P[:, 24] - P[:, 28], axis=1)))
    esc = np.maximum(perna / max(perna_m, 1e-6), 1.0)
    esc = np.convolve(np.pad(esc, 4, mode="edge"), np.ones(9) / 9, "valid")
    B2 = rastro_2d(rastreio, rec["q"], p2, esc, fps)
    por_q = {f["q"]: f for f in rastreio["quadros"]}
    Bm = np.full((n, 2), np.nan)
    Fm = {l: np.full((n, 2), np.nan) for l in PES}
    for i, q in enumerate(rec["q"]):
        H = np.array(por_q[q]["H"]) if q in por_q else np.eye(3)
        if np.isfinite(B2[i]).all():
            Bm[i] = _h(H, B2[i]) / esc[i]
        for l, ix in PES.items():
            Fm[l][i] = _h(H, p2[i, list(ix)].mean(0)) / esc[i]
    tem = np.isfinite(Bm[:, 0])
    folga = {}
    for l, ix in PES.items():
        d = np.min(np.linalg.norm(p2[:, list(ix)] - B2[:, None], axis=2), axis=1) / esc - RAIO
        folga[l] = np.where(tem, d, np.nan)
    # velocidade do pé EM RELAÇÃO À BACIA, na imagem (a câmera da TV mexe e dá zoom; a bacia anda junto com ela)
    bac = p2[:, [23, 24]].mean(1)
    vel_pe = {l: np.r_[0, np.linalg.norm(np.diff((p2[:, list(ix)].mean(1) - bac) / esc[:, None], axis=0), axis=1) * fps]
              for l, ix in PES.items()}

    def vel(i, sentido):
        """Velocidade da bola saindo de i (sentido +1) ou chegando em i (−1), com o vizinho visto mais perto (≤ 5:
        a bola chutada fica borrada 2–3 quadros e o detector não a vê)."""
        for k in range(1, 6):
            j = i + sentido * k
            if 0 <= j < n and tem[j]:
                return (Bm[j] - Bm[i]) * fps / k * sentido
        return None

    cand = []
    for i in range(n):
        if not tem[i]:
            continue
        # o pé que toca é o que se MEXE: dos pés colados na bola, o mais rápido (o de apoio fica parado ao lado)
        colados = [x for x in PES if folga[x][i] <= 0.2]
        if not colados:
            continue
        l = max(colados, key=lambda x: vel_pe[x][i]) if len(colados) > 1 else colados[0]
        va, vd = vel(i, -1), vel(i, +1)
        motivo, forca = None, 0.0
        if va is not None and vd is not None:
            forca = float(np.linalg.norm(vd - va))
            if forca > 1.5:
                motivo = "muda"
        elif vd is None and i + 1 < n and vel_pe[l][min(n - 1, i + 1)] > 3.0:
            motivo, forca = "some_com_o_pe_rapido", 99.0
        if motivo:
            # peso: o pé parado ao lado da bola não é quem toca (o ruído do detector também "muda" a bola ali)
            peso = forca * float(np.clip(vel_pe[l][i] / 2.0, 0.2, 1.0)) * float(np.clip(1.0 - 3.0 * folga[l][i], 0.4, 1.0))
            cand.append({"q": i, "pe": l, "folga_m": round(float(folga[l][i]), 3), "mudanca_m_s": round(forca, 1), "como": motivo,
                         "peso": round(peso, 1), "vel_pe_m_s": round(float(vel_pe[l][i]), 1)})
    toques = []
    for c in cand:
        if toques and c["q"] - toques[-1]["q"] <= 3:
            ult = toques[-1]
            # mesmo toque: fica o que mais mudou a bola com o pé em movimento (é ali que ela sai)
            if c["peso"] > ult["peso"]:
                toques[-1] = c
        else:
            toques.append(c)
    return {"toques": toques, "candidatos": cand, "cobertura": round(float(tem.mean()), 2), "rastro_px": B2, "bola_m": Bm, "escala": esc}


def medir(rec: dict, rastreio: dict, contato_dica: int | None = None) -> dict:
    fps = rec["fps"]
    P, p2, V, raiz = rec["rel"], rec["p2"], rec["vis"], rec["raiz"]
    n = len(P)
    # px por metro do quadro (pela perna, que não muda de tamanho)
    perna = np.linalg.norm(p2[:, 23] - p2[:, 27], axis=1) + np.linalg.norm(p2[:, 24] - p2[:, 28], axis=1)
    perna_m = float(np.median(np.linalg.norm(P[:, 23] - P[:, 27], axis=1) + np.linalg.norm(P[:, 24] - P[:, 28], axis=1)))
    esc = np.maximum(perna / max(perna_m, 1e-6), 1.0)
    B2 = rastro_2d(rastreio, rec["q"], p2, esc, fps)
    A, t = cameras(P, p2, V)
    chao_rel = -raiz[:, 1]  # altura do gramado relativa ao quadril
    W = np.full((n, 3), np.nan)
    for i in range(n):
        if np.isfinite(B2[i]).all():
            W[i] = no_chao(A[i], t[i], B2[i], chao_rel[i] + RAIO) + raiz[i]
    tem = np.isfinite(W[:, 0])
    # buracos curtos (≤ 4 quadros) interpolados
    idx = np.arange(n)
    if tem.sum() >= 2:
        for c in range(3):
            Wi = np.interp(idx, idx[tem], W[tem, c])
            buraco = ~tem
            # só preenche buraco curto entre duas medidas
            lab = np.cumsum(np.r_[0, np.diff(buraco.astype(int)) == 1])
            for g in np.unique(lab[buraco]):
                m = buraco & (lab == g)
                ii = idx[m]
                if len(ii) <= 4 and ii[0] > idx[tem][0] and ii[-1] < idx[tem][-1]:
                    W[ii, c] = Wi[ii]
    tem = np.isfinite(W[:, 0])
    M = rec["mundo"]
    # toque: maior mudança de velocidade da bola com um pé perto
    v = np.full((n, 3), np.nan)
    v[1:-1] = (W[2:] - W[:-2]) * fps / 2
    dv = np.full(n, np.nan)
    dv[2:-2] = np.linalg.norm(v[3:-1] - v[1:-3], axis=1)
    dist = {lado: np.linalg.norm(M[:, list(ix)] - W[:, None], axis=2).min(1) for lado, ix in PES.items()}
    perto = np.minimum(dist["E"], dist["D"]) < 0.45
    cand = np.where(np.isfinite(dv) & perto)[0]
    if contato_dica is not None:
        jan = np.abs(cand - contato_dica) <= 0.4 * fps
        cand = cand[jan]
    janela = slice(max(0, (contato_dica or n // 2) - int(0.4 * fps)), min(n, (contato_dica or n // 2) + int(0.4 * fps)))
    cobertura = float(tem[janela].mean()) if n else 0.0
    if len(cand) == 0 or cobertura < 0.4:
        return {"ok": False, "motivo": f"bola pouco vista perto do toque ({cobertura:.0%})", "cobertura": round(cobertura, 2),
                "posicoes": W, "rastro_px": B2}
    c = int(cand[np.argmax(dv[cand])])
    pe = "E" if dist["E"][c] <= dist["D"][c] else "D"
    # direção de saída: deslocamento médio da bola nos quadros depois do toque (no chão)
    depois = [i for i in range(c + 1, min(n, c + int(0.35 * fps) + 1)) if tem[i]]
    antes = [i for i in range(max(0, c - int(0.35 * fps)), c) if tem[i]]
    def rumo(a, b):
        d = W[b] - W[a]
        d[1] = 0
        L = np.linalg.norm(d)
        return (d / L, L / max(1, (b - a)) * fps) if L > 0.05 else (None, 0.0)
    saida, vel = rumo(c, depois[-1]) if depois else (None, 0.0)
    chegada, vel0 = rumo(antes[0], c) if antes else (None, 0.0)
    return {"ok": saida is not None, "motivo": None if saida is not None else "bola não se afasta depois do toque",
            "contato": c, "pe": pe, "distancia_pe_bola_m": round(float(dist[pe][c]), 3),
            "direcao": None if saida is None else [round(float(x), 3) for x in saida], "vel_m_s": round(float(vel), 1),
            "chegada": None if chegada is None else [round(float(x), 3) for x in chegada], "vel_chegada_m_s": round(float(vel0), 1),
            "cobertura": round(cobertura, 2), "posicoes": W, "rastro_px": B2}


def redetectar(jogo: str, rec: dict, rastreio: dict, limiar: float = 0.08) -> dict:
    """Bola procurada em TODO quadro, num recorte em volta dos pés ampliado para o tamanho do detector.

    O rastreio original roda o detector na imagem inteira a ~20 Hz (a 30 fps, um quadro sim, outro não) — a bola,
    pequena e borrada no toque, some justamente onde importa. Aqui: recorte quadrado de ~1,4 altura do jogador
    centrado entre os pés, ampliado para 640 px, limiar baixo (o Viterbi do rastro limpa os falsos).
    Guarda também as caixas das PESSOAS do recorte (`f["gente"]`): é com elas que `contaminacao` acha o quadro em que
    o esqueleto pulou para a perna de outro jogador."""
    from .comum import JOGOS, Detector, Video

    det = Detector(limiar=0.5)
    v = Video(JOGOS / jogo / "video.mp4")
    p2 = rec["p2"]
    qs = rec["q"]
    idx = {q: i for i, q in enumerate(qs)}
    novos = {}
    for q, img in v.quadros(qs[0], qs[-1] + 1):
        i = idx.get(q)
        if i is None:
            continue
        pes = p2[i, [27, 28, 29, 30, 31, 32]]
        alt = float(np.ptp(p2[i, [0, 27, 28]][:, 1])) + 1.0
        lado = int(max(160, 1.4 * alt))
        cx, cy = pes.mean(0)
        x0 = int(np.clip(cx - lado / 2, 0, max(0, img.shape[1] - lado)))
        y0 = int(np.clip(cy - lado * 0.45, 0, max(0, img.shape[0] - lado)))
        rec_img = img[y0:y0 + lado, x0:x0 + lado]
        det.limiar_bola = limiar
        ds = det(rec_img)
        bolas = []
        for d in ds:
            if d.classe == Detector.BOLA and d.nota >= limiar:
                c = d.caixa + np.array([x0, y0, x0, y0])
                bolas.append({"caixa": c.round(1).tolist(), "nota": round(float(d.nota), 2)})
        gente = [(d.caixa + np.array([x0, y0, x0, y0])).round(1).tolist() for d in ds if d.classe == Detector.PESSOA]
        novos[q] = (bolas, gente)
    r2 = dict(rastreio)
    qd = []
    for f in rastreio["quadros"]:
        f2 = dict(f)
        if f["q"] in novos:
            # junta: as do recorte + as da imagem inteira que não estão no mesmo lugar
            bs = list(novos[f["q"]][0])
            f2["gente"] = novos[f["q"]][1]
            for b in f["bolas"]:
                cb = np.array(b["caixa"])
                if all(np.linalg.norm(cb[:2] - np.array(x["caixa"][:2])) > 10 for x in bs):
                    bs.append(b)
            f2["bolas"] = bs
        qd.append(f2)
    r2["quadros"] = qd
    return r2


PERNA_PTS = (25, 26, 27, 28, 29, 30, 31, 32)


def contaminacao(rec: dict, rastreio: dict) -> dict:
    """Quadros em que o esqueleto do nosso jogador pode estar na perna de OUTRO (marcador colado, pernas cruzadas
    na imagem). Precisa das caixas de gente do `redetectar`. O nosso jogador é a pessoa do recorte que mais contém
    o próprio esqueleto; um quadro está contaminado quando um ponto da perna (joelho, tornozelo, pé) cai dentro da
    caixa de outra pessoa que encosta na nossa (sobreposição > 15% da metade de baixo dela). Colados, o detector
    junta os dois numa caixa só (18/12, Messi × marcador do City) — então vale também o pé (tornozelo ou ponta) fora
    da caixa do jogador RASTREADO (folga de 8% da largura). Testado e largado: comprimento 2D da coxa/canela (a
    perna apontando pra câmera encurta de verdade; marcava metade do chute). Devolve os índices (da captura) e,
    por quadro, quantos pontos da perna caíram fora."""
    por_q = {f["q"]: f for f in rastreio["quadros"]}
    p2 = rec["p2"]
    marcados, pontos = [], {}
    for i, q in enumerate(rec["q"]):
        f = por_q.get(q)
        if not f:
            continue
        n = 0
        c = f.get("caixa")
        if c:
            mg = 0.08 * (c[2] - c[0])
            P = p2[i, [27, 28, 31, 32]]
            n = int(((P[:, 0] < c[0] - mg) | (P[:, 0] > c[2] + mg) | (P[:, 1] > c[3] + mg)).sum())
        if not f.get("gente"):
            if n:
                marcados.append(i)
                pontos[i] = n
            continue
        cx = np.array(f["gente"], float)
        dentro = lambda c, P: (P[:, 0] >= c[0]) & (P[:, 0] <= c[2]) & (P[:, 1] >= c[1]) & (P[:, 1] <= c[3])
        corpo = p2[i, [0, 11, 12, 23, 24] + list(PERNA_PTS)]
        meu = int(np.argmax([dentro(c, corpo).sum() - 1e-3 * (c[2] - c[0]) * (c[3] - c[1]) / 1e4 for c in cx]))
        m = cx[meu]
        meio = (m[1] + m[3]) / 2
        baixo = np.array([m[0], meio, m[2], m[3]])
        area = max((baixo[2] - baixo[0]) * (baixo[3] - baixo[1]), 1.0)
        for k, c in enumerate(cx):
            if k == meu:
                continue
            ix = max(0.0, min(c[2], baixo[2]) - max(c[0], baixo[0])) * max(0.0, min(c[3], baixo[3]) - max(c[1], baixo[1]))
            if ix / area > 0.15:
                n = max(n, int(dentro(c, p2[i, list(PERNA_PTS)]).sum()))
        if n:
            marcados.append(i)
            pontos[i] = n
    return {"quadros": marcados, "pontos": pontos}



def cor_das_pernas(jogo: str, rec: dict, limiar: float = 28.0) -> dict:
    """O esqueleto pulou para a perna de outro? A meia/canela do outro tem outra cor (18/12: Ronaldinho de meia escura,
    o zagueiro do Real de branco — a caixa dos dois vira uma só e o teste de caixa não vê). Para cada perna, a cor
    mediana (Lab) de uma faixa da canela (do joelho ao tornozelo, de 40% a 85%); a referência é a mediana da perna
    no lance inteiro; quadro contaminado = distância de cor > `limiar`. Devolve os quadros e a distância por perna."""
    import cv2

    from .comum import JOGOS, Video

    v = Video(JOGOS / jogo / "video.mp4")
    p2 = rec["p2"]
    idx = {q: i for i, q in enumerate(rec["q"])}
    n = len(rec["q"])
    cores = {l: np.full((n, 3), np.nan) for l in ("E", "D")}
    for q, img in v.quadros(rec["q"][0], rec["q"][-1] + 1):
        i = idx.get(q)
        if i is None:
            continue
        lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(float)
        for l, (jo, to) in (("E", (25, 27)), ("D", (26, 28))):
            a, b = p2[i, jo], p2[i, to]
            larg = max(2, int(0.12 * np.linalg.norm(b - a)))
            amostras = []
            for t in np.linspace(0.4, 0.85, 8):
                x, y = (a + t * (b - a)).astype(int)
                if 0 <= x < img.shape[1] and 0 <= y < img.shape[0]:
                    pe = lab[max(0, y - larg // 2): y + larg // 2 + 1, max(0, x - larg // 2): x + larg // 2 + 1].reshape(-1, 3)
                    amostras.append(pe)
            if amostras:
                cores[l][i] = np.median(np.concatenate(amostras), 0)
    dist, quadros = {}, set()
    for l, c in cores.items():
        ref = np.nanmedian(c, 0)
        d = np.linalg.norm(c - ref, axis=1)
        dist[l] = d
        quadros |= set(np.where(d > limiar)[0].tolist())
    return {"quadros": sorted(quadros), "distancia": dist}


def outro_perto(rec: dict, rastreio: dict) -> np.ndarray:
    """Por quadro: há outro jogador encostado no nosso? Outra caixa de gente a menos de meia largura da nossa, ou a
    nossa caixa (do rastreio) mais de 40% mais larga que a mediana do lance (os dois viraram uma caixa só)."""
    por_q = {f["q"]: f for f in rastreio["quadros"]}
    n = len(rec["q"])
    larg = np.array([(por_q[q]["caixa"][2] - por_q[q]["caixa"][0]) if por_q.get(q, {}).get("caixa") else np.nan for q in rec["q"]])
    med = np.nanmedian(larg)
    perto = np.zeros(n, bool)
    p2 = rec["p2"]
    for i, q in enumerate(rec["q"]):
        f = por_q.get(q) or {}
        if np.isfinite(larg[i]) and larg[i] > 1.4 * med:
            perto[i] = True
            continue
        cx = np.array(f.get("gente") or [], float)
        if len(cx) < 2:
            continue
        cen = p2[i, [23, 24, 27, 28]].mean(0)
        meu = int(np.argmin([np.linalg.norm(cen - [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2]) for c in cx]))
        m = cx[meu]
        w = m[2] - m[0]
        for k, c in enumerate(cx):
            if k == meu or (c[3] - c[1]) < 0.5 * (m[3] - m[1]):
                continue
            gap = max(c[0] - m[2], m[0] - c[2], 0.0)
            if gap < 0.5 * w and min(c[3], m[3]) > max(c[1], m[1]):
                perto[i] = True
    return perto


def perna_de_outro(jogo: str, rec: dict, rastreio: dict, limiar_cor: float = 60.0) -> dict:
    """Quadros em que a perna do esqueleto provavelmente está em OUTRO jogador: (cor da canela muito diferente da do
    lance E outro jogador encostado) OU (ponto da perna fora da nossa caixa / dentro da caixa do outro — `contaminacao`).
    Só a cor erra no chute (perna borrada sobre a grama, 18/12); só a caixa erra quando os dois viram uma caixa."""
    cor = cor_das_pernas(jogo, rec, limiar_cor)
    d = np.fmax(cor["distancia"]["E"], cor["distancia"]["D"])
    perto = outro_perto(rec, rastreio)
    por_cor = set(np.where((d > limiar_cor) & perto)[0].tolist())
    por_caixa = set(contaminacao(rec, rastreio)["quadros"])
    return {"quadros": sorted(por_cor | por_caixa), "por_cor": sorted(por_cor), "por_caixa": sorted(por_caixa)}


ANTES_MIN, DEPOIS_MIN, JANELA_OUTRO = 0.5, 0.3, 0.3  # segundos


def triar(jogo: str, rec: dict, rastreio_bola: dict, quadro_marcado: int | None = None) -> dict:
    """O lance serve para virar movimento? Decide pelo que foi MEDIDO no vídeo, não pelo que foi marcado:

    1. há um toque na bola medido (`toques_2d`) — sem toque não há gesto (o "passe" de 18/12 era o jogador andando);
       com vários (condução), o mais perto do quadro marcado; sem marca, o de maior peso;
    2. ≥ `ANTES_MIN` s antes do toque (o preparo) e ≥ `DEPOIS_MIN` s depois (a finalização) dentro da captura;
    3. a perna não está em outro jogador perto do toque (`perna_de_outro`, ±`JANELA_OUTRO` s, fora o toque ±1 quadro,
       onde a perna borrada engana a cor) — 2 quadros ou mais reprovam.
    O toque e o pé devolvidos são os medidos: é com eles que a produção roda."""
    fps = rec["fps"]
    n = len(rec["q"])
    t = toques_2d(rec, rastreio_bola)
    motivos = []
    if not t["toques"]:
        return {"ok": False, "motivos": ["nenhum toque na bola medido no vídeo"], "toque": None, "pe": None, "cobertura_bola": t["cobertura"]}
    if quadro_marcado is not None:
        tq = min(t["toques"], key=lambda x: abs(x["q"] - quadro_marcado))
    else:
        tq = max(t["toques"], key=lambda x: x["peso"])
    c = tq["q"]
    if c / fps < ANTES_MIN:
        motivos.append(f"só {c / fps:.2f} s antes do toque (mín. {ANTES_MIN})")
    if (n - 1 - c) / fps < DEPOIS_MIN:
        motivos.append(f"só {(n - 1 - c) / fps:.2f} s depois do toque (mín. {DEPOIS_MIN})")
    outro = perna_de_outro(jogo, rec, rastreio_bola)
    j = int(round(JANELA_OUTRO * fps))
    perto = [i for i in outro["quadros"] if abs(i - c) <= j and abs(i - c) > 1]
    if len(perto) >= 2:
        motivos.append(f"perna em outro jogador perto do toque (quadros {perto})")
    return {"ok": not motivos, "motivos": motivos, "toque": c, "pe": tq["pe"], "como": tq["como"],
            "cobertura_bola": t["cobertura"], "perna_de_outro": outro["quadros"], "toques": [(x["q"], x["pe"]) for x in t["toques"]]}
